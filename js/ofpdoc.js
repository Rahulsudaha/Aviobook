// Builds the airline-style operational flight plan (monospaced "brief" layout) from the flight model of a SimBrief OFP,
// and writes it as a PDF. For flight simulation only: every page says so.
const MON = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const WIDTH = 78, PER_PAGE = 54;
const z = (n, w) => String(Math.max(0, Math.round(n || 0))).padStart(w, '0');
const L = (s, w) => String(s ?? '').slice(0, w).padEnd(w);
const Rt = (s, w) => String(s ?? '').slice(0, w).padStart(w);
const D = t => new Date(t || 0);
const day = t => `${z(D(t).getUTCDate(), 2)}${MON[D(t).getUTCMonth()]}${String(D(t).getUTCFullYear()).slice(2)}`;
const hhmm = t => t ? z(D(t).getUTCHours(), 2) + z(D(t).getUTCMinutes(), 2) : '....';
const dhm = t => z(D(t).getUTCDate(), 2) + hhmm(t);
const dur = (s, sep = '.') => z(Math.floor((s || 0) / 3600), 2) + sep + z(Math.round((s || 0) / 60) % 60, 2);
const wc = n => (n < 0 ? 'M' : 'P') + z(Math.abs(n), 3);
const temp = n => (n < 0 ? 'M' : 'P') + z(Math.abs(n), 2);
const ll = (v, deg, pos, neg) => { const a = Math.abs(v), d = Math.floor(a); return (v >= 0 ? pos : neg) + z(d, deg) + ((a - d) * 60).toFixed(1).padStart(4, '0'); };
const dash = (n = WIDTH - 5) => '-'.repeat(n);
function wrap(text, width, indent = '') {
  const out = [];
  String(text || '').replace(/\r/g, '').split('\n').forEach(line => {
    let s = line.replace(/\s+$/, ''); if (!s) return;
    while (s.length > width) { let i = s.lastIndexOf(' ', width); if (i < width * .5) i = width; out.push(indent + s.slice(0, i)); s = s.slice(i).replace(/^\s+/, ''); }
    out.push(indent + s);
  });
  return out;
}

export function ofpPages(f, opt = {}) {
  const pages = []; let cur = [];
  const brk = () => { if (cur.length) pages.push(cur); cur = []; };
  const put = (...lines) => lines.flat().forEach(l => { if (cur.length >= PER_PAGE) brk(); cur.push(l); });
  const block = lines => { if (cur.length + lines.length > PER_PAGE && lines.length <= PER_PAGE) brk(); put(lines); };

  const t = f.times, F = f.fuel, W = f.weights, a1 = f.alts[0], a2 = f.alts[1];
  const crew = r => (f.crew || []).find(c => c.role === r)?.name || '';
  const dispatcher = crew('Dispatcher') || opt.dispName || '';
  const num = String(f.fltNo || f.flight.replace(/^\D+/, '')), fltNo = `${f.airlineIcao} ${num}`, callsign = f.callsign || `${f.airlineIcao}${num}`;
  const std = t.out, etd = t.eOut || t.out, valid = etd + 6 * 36e5;
  const minReq = F.taxi + F.trip + F.cont + F.altn + F.fin + F.etops, total = F.ramp || minReq + F.extra;
  const tank = Math.max(0, total - minReq - F.extra);
  const dateLong = `${z(D(std).getUTCDate(), 2)}-${MON[D(std).getUTCMonth()]}-${D(std).getUTCFullYear()}`;

  /* 1 — flight release */
  const sep = '+------+-------+----+----+---------+------+------+------+----+----+---+---+';
  put(B('                        INDIGO FLIGHT RELEASE'), B('                        ---------------------'),
    B(`                                     FLIGHT DATE: ${dateLong}`), B(`TYPE OF FLIGHT - ${L(f.atc?.rules === 'V' ? 'VFR' : 'IFR', 19)} FLIGHT RELEASE VALID UPTO: ${dhm(valid)} UTC`),
    B(sep), B('|      |       |    |    |         |      |      |MIN   |TANKERING|   |   |'), B('|REGN# |FLT NO.|DEPT|DEST|ALT1/ALT2| PZFW | TRIP |FUEL  |----|----|PAX|FIC|'),
    B('|      |/OPS   |    |    |         |      | FUEL |REQD +|REC |FUEL|   |ADC|'), B('|      |CALL   |    |    |         |      |      |EXTRA |    |    |   |   |'), B(sep),
    B(`|${L(f.reg, 6)}|${L(callsign, 7)}|${L(f.dep.icao, 4)}|${L(f.arr.icao, 4)}|${L((a1?.icao || 'NIL') + '/' + (a2?.icao || 'NIL'), 9)}|${z(W.zfw, 6)}|${Rt(F.trip, 5)} |${Rt(minReq + F.extra, 6)}|${L(tank ? 'Y' : 'N', 4)}|${Rt(tank, 4)}|${Rt(f.pax, 3)}|   |`), B(sep),
    '', 'BAY NO: ________', 'REMARK:',
    '    * CREW TO REFER TO THE CFP FLIGHT LEVEL IN CASE OF RADIO FAILURE.', '    * WEATHER BRIEFING AND NOTAMS ARE ATTACHED.', '    * TANKERING IS SUBJECT TO PAYLOAD.', '    * USE THE OPS CALL SIGN FOR RADIO TELEPHONY.', '',
    '//MEL-CDL AND DISPATCH REMARKS//', wrap(f.dxRmk || 'NIL', 72), '', 'DISP BY:', ' ' + (dispatcher || '....................').toUpperCase(), 'ID CODE:', ' ........', '',
    `DISPATCH TELEPHONE: ${opt.dispTel || '....................'}`);

  /* 2 — acceptance */
  brk();
  put('FLIGHT CREW DECLARATION', dash(),
    wrap('I CONFIRM THAT MY LICENCE, RATINGS, TRAINING AND RECENCY FOR THIS FLIGHT ARE CURRENT, THAT I AM FIT AND RESTED FOR DUTY, THAT I HAVE COMPLETED A SELF BRIEFING INCLUDING ATC AND WEATHER, HAVE READ THE CURRENT NOTICES AND MANUALS, AND THAT MY EFB AND ITS APPLICATIONS ARE UP TO DATE.', 74), '',
    `CAPT NAME: ${L((crew('Captain') || '..................').toUpperCase(), 20)} LIC NO:         SIGN.................`,
    `FO NAME  : ${L((crew('First Officer') || '..................').toUpperCase(), 20)} LIC NO:         SIGN.................`,
    'SIC/ACM/SNY/OBS: AS PER CREW MANIFEST', '', `ACCEPT THE FLIGHT RELEASE: ${z(D(std).getUTCDate(), 2)}${z(D(std).getUTCMonth() + 1, 2)}${D(std).getUTCFullYear()} _____________ UTC.`, '', 'PIC SIGNATURE.........................................', '', 'REMARKS:',
    `  EFB NAVIGATION DATA (AIRAC): ${f.airac || '----'}`, '  CREW TO CROSS CHECK THE LATEST MEL/CDL STATUS BEFORE DEPARTURE.');

  /* 3 — computed flight plan summary */
  brk();
  const loc = (u, tz) => u ? hhmm(u + (tz || 0) * 36e5) + 'L' : '....L';
  const shear = f.navlog.reduce((m, x) => x.shear > (m?.shear || 0) ? x : m, null);
  const fl = (label, kg, sec, note = '') => `${L(label, 25)}${Rt(Math.round(kg), 6)}   ${sec == null ? '     ' : dur(sec)} ${note}`;
  put(`INDIGO ${L(fltNo, 10)}/ ${day(std)} / ${f.dep.icao}-${f.arr.icao} ALTN ${f.alts.map(a => a.icao).join(' ') || 'NIL'}`,
    'AC TYPE/VAR AC/REG   PERF FACTOR         CRZ       TYPE FL  RECALL PROG   COMPUTED VALID',
    '----------- -------- -----------         ------    ---- --- ------ ------ -------- ------',
    `${L(f.typeName || f.typeIcao, 11)} ${L(f.reg, 8)} ${L(f.perf, 19)} ${L('CI' + z(f.ci, 3), 9)} ${L('IFR', 4)} ${z(f.fl, 3)} ${L(String(f.id).replace(/\D/g, '').slice(-5), 6)} ${dhm(f.generated)} ${dhm(f.generated)}   ${dhm(valid)}`,
    `STD ${L(hhmm(std) + 'Z/' + loc(std, f.dep.tz), 17)}  ETD ${L(hhmm(etd) + 'Z', 14)} OUT ....Z    OFF ....Z    ADC..........`,
    `STA ${L(hhmm(t.in) + 'Z/' + loc(t.in, f.arr.tz), 17)}  ETA ${L(hhmm(t.eIn) + 'Z', 14)} ON  ....Z    IN  ....Z    FIC..........`,
    `SBLK ${dur(t.sbl, '').padEnd(33)} ABLK ....`, dash(),
    '   GND-DIST(NM/KM) AIR-DIST TRIP-WIND CRZ ISA    CORTE        MAX SHEAR',
    `      ${L(z(f.rdis || f.gdis, 4) + '/' + z((f.rdis || f.gdis) * 1.852, 4), 12)}  ${L(z(f.adis, 4) + 'NM', 8)} ${L(wc(f.wc), 9)} ${L(temp(f.tdv), 9)} ${L(f.coRoute, 12)} ${shear ? z(shear.shear, 2) + '/' + shear.ident : '--'}`, dash(),
    '                         FUEL     TIME      ALL WEIGHTS IN KGS',
    fl('TAXI FUEL', F.taxi), fl('TRIP FUEL', F.trip, t.ete), fl('RTE RSV', F.cont, t.contT, f.contRule ? String(f.contRule).slice(0, 34) : ''), fl('ALTN FUEL', F.altn, t.altT), fl('FINAL FUEL', F.fin, t.resT),
    fl('DISPATCH FUEL (ETP)', F.etops, t.etopsT), fl('MIN FUEL REQD', minReq, t.ete + t.contT + t.altT + t.resT + t.etopsT), fl('EXTRA FUEL (DELAY/HOLD)', F.extra - tank > 0 ? F.extra - tank : F.extra, t.extraT), fl('TNKG FUEL', tank, null, '.......KGS (Max)'), fl('TOTAL FUEL', total, t.endur),
    `BLOCK FUEL       (+00)   ${Rt(Math.round(total), 6)}    MIN DIVERSION FUEL ${Rt(Math.round(F.altn + F.fin), 7)} (ALTN ${a1?.icao || 'NIL'})`, dash(),
    `MZFW ${Rt(W.mzfw, 8)}    PZFW ${L(W.zfw, 9)} AZFW   .....    PAX    ${f.pax || '...'}`,
    `MTOW ${Rt(W.mtow, 8)}    PTOW ${L(W.tow, 9)} ATOW   .....    CREW   ...`,
    `MLW  ${Rt(W.mldw, 8)}    PLWT ${L(W.ldw, 9)} UNDRLD .....    TNB    ...`,
    `                 OEW  ${L(W.oew, 9)} ALWT   .....`, dash(),
    'DEPARTURE ATIS:.......................................................', dash(), 'TAKE OFF DATA:', 'R/W.........       INT...........      SHIFT.........    DRY/WET........', 'CONFIG......    TOGA/FLEX..... V1/VR/V2......', dash());
  const toa = f.toAltn;
  block(['TAKE-OFF ALTERNATES            DIST    TIME   FUEL', toa ? `${L(toa.icao, 31)}${L(z(toa.gcd, 4), 8)}${L(dur(toa.ete), 7)}${Rt(toa.burn, 4)}` : 'NONE',
    'DEST ALTN   DIST    TIME     FUEL  MDF  TR(T)  FL     W/C',
    ...(f.alts.length ? f.alts.map(a => `${L(a.icao, 11)} ${L(z(a.gcd || a.airDist, 4), 7)} ${L(dur(a.ete), 8)} ${Rt(a.burn, 4)} ${Rt(Math.round(a.burn + F.fin), 5)} ${L(z(a.track, 3), 6)} ${L(z(a.cruiseAlt / 100, 3), 6)} ${wc(a.wc)}`) : ['NONE']), dash()]);
  const imp = f.impacts || {}, il = (k, label) => { const x = imp[k]; return x && x.enroute_burn ? `${label} TRIP ${z(x.enroute_burn, 4)} TIME ${dur(+x.time_enroute)}` : null; };
  const zl = (k, w) => { const x = imp[k]; return x && x.burn_difference !== undefined && x.burn_difference !== '' ? `ZFW CHG ${w} BURN ${+x.burn_difference < 0 ? 'LESS' : 'MORE'} ${Math.abs(+x.burn_difference)} KGS` : null; };
  const analysis = [zl('zfw_plus_1000', 'P1000KGS'), zl('zfw_minus_1000', 'M1000KGS'), `FL${z(f.fl, 3)} TRIP ${z(F.trip, 4)} TIME ${dur(t.ete)} W/C ${wc(f.wc)}`, ...['plus_4000ft', 'plus_2000ft', 'minus_2000ft', 'minus_4000ft'].map(k => il(k, 'FL' + z(f.fl + (k[0] === 'p' ? 1 : -1) * parseInt(k.split('_')[1], 10) / 100, 3))), il('lower_ci', 'LOWER CI '), il('higher_ci', 'HIGHER CI')].filter(Boolean);
  block(['/// WEIGHT AND LEVEL VARIATION ANALYSIS ///', ...analysis]);

  /* 4 — navigation log */
  brk();
  const nav = f.navlog, mora = Math.max(0, ...nav.map(x => x.mora || 0));
  const head = ['TO WPT  TRK  DIST TAS/GS  FL  W/V     SR ZT/EET  ET/AT     MOR  FOB    AFOB', dash()];
  put(`                        ///FLIGHT PLAN ${f.dep.icao}-${f.arr.icao}///`, `CORTE ${f.coRoute || '--------'}`, wrap(`${f.dep.icao}${f.dep.rwy ? '/' + f.dep.rwy : ''} ${f.route} ${f.arr.icao}${f.arr.rwy ? '/' + f.arr.rwy : ''}`, WIDTH - 4),
    'ATC CLEARANCE/PDC No.....................................................',
    `CLMB ISA DEV: ${L(temp(f.tdv), 9)} FLT NO     : ${L(fltNo, 14)} ROUTE MORA : ${mora ? mora + 'FT' : '----'}`,
    `DEP AIRFIELD: ${L(f.dep.icao, 9)} A/C REG    : ${L(f.reg, 14)} ARR AIRFIELD: ${f.arr.icao}`,
    `ELEVATION   : ${L(f.dep.elev + ' FT', 36)} ELEVATION   : ${f.arr.elev} FT`, dash(), 'BAY NO..... TAXY CLEARANCE...........................................', 'P/B............FACING................................................', dash(), head,
    `TAXI   ${L(f.dep.icao, 33)}00/0000 ..../....      ${z(total, 5)}  ....`);
  nav.filter((x, i) => !(i === 0 && x.ident === f.dep.icao)).forEach(x => {
    if (cur.length >= PER_PAGE - 2) { brk(); put(head); }
    const cruise = x.stage === 'CRZ' && x.ident !== 'TOD' && x.ident !== f.arr.icao, lvl = cruise ? z(x.alt / 100, 3) : x.stage === 'DSC' || x.ident === f.arr.icao ? 'DSC' : x.stage === 'CLB' ? 'CLB' : z(x.alt / 100, 3);
    put(`${L(x.ident, 7)} ${z(x.trk, 3)}  ${z(x.dist, 3)}  ${cruise ? z(x.tas, 3) : '---'}/${x.gs ? z(x.gs, 3) : '---'} ${lvl} ${x.wspd || x.wdir ? z(x.wdir, 3) + '/' + z(x.wspd, 3) : '---/---'} ${x.shear ? z(x.shear, 2) : '--'} ${z(x.tleg / 60, 2)}/${dur(x.ttot, '')} ..../.... ${x.mora ? z(x.mora / 100, 3) : '---'}  ${z(x.fplan, 5)}  ....`);
    (f.firX || []).filter(c => c.after === x.ident && c.icao).forEach(c => put(`-${L(c.icao, 6)} ---  ---  ---/--- --- ---/--- -- --/${dur(x.ttot, '')} ..../.... ---  -----  ....`, `${c.icao} ${c.name || ''}`));
  });
  put(`APPROACH AND LAND                        00/${dur(t.ete, '')} ..../....      ${z(F.ldg, 5)}  ....`, dash(), 'TAXI IN....................................................', 'BAY NO ......', dash(), 'DESTINATION ATIS........................................................', 'ALTERNATE ATIS..........................................................', dash());

  /* 5 — alternates */
  if (f.alts.length) {
    brk();
    put('                         /////ALTERNATE SUMMARIES/////', '               DIST   TIME     FUEL   TR(T)   FL    W/C', f.alts.map((a, i) => `ALTN${i + 1}   ${L(a.icao, 6)} ${L(z(a.gcd || a.airDist, 4), 6)} ${L(dur(a.ete), 8)} ${L(Math.round(a.burn), 6)} ${L(z(a.track, 3), 7)} ${L(z(a.cruiseAlt / 100, 3), 5)} ${wc(a.wc)}`), dash());
    f.alts.forEach((a, i) => { if (a.route) put(`ALTN${i + 1} ROUTE`, wrap(`${f.arr.icao} ${a.route} ${a.icao}`, WIDTH - 4)); });
    f.alts.forEach((a, i) => block([dash(), `ALTN${i + 1}`, `FLT NO : ${L(fltNo, 14)} A/C REG : ${f.reg}`, `DEP AIRFIELD: ${L(f.arr.icao, 36)} ALT AIRFIELD: ${a.icao}`, `ELEVATION   : ${L(f.arr.elev + ' FT', 36)} ELEVATION   : ${a.elev} FT`, ...head,
      `MISSED APPROACH ${L(f.arr.icao, 25)}00/0000 ..../....      ${z(F.ldg, 5)}  ....`,
      `${L(a.icao, 7)} ${z(a.track, 3)}  ${z(a.gcd || a.airDist, 3)}  ---/--- ${z(a.cruiseAlt / 100, 3)} ---/--- -- ${z(a.ete / 60, 2)}/${dur(a.ete, '')} ..../.... ---  ${z(F.ldg - a.burn, 5)}  ....`,
      `APPROACH AND LAND                        00/${dur(a.ete, '')} ..../....      ${z(F.ldg - a.burn, 5)}  ....`, 'TAXI IN....................................................', 'BAY NO ......']));
  }

  /* 6 — winds, navaids, ATC flight plan */
  brk();
  const crz = nav.filter(x => x.winds?.length && x.stage === 'CRZ' && !/^TO[CD]$/.test(x.ident));
  if (crz.length) {
    put('WIND AND TEMPERATURE SUMMARY', 'WPT        TRP  ABOVE / BELOW CRUISE LEVEL  (FL/WIND/SPEED OAT)');
    const cell = w => w ? `FL${z(w[0], 3)}/${z(w[1], 3)}/${z(w[2], 3)} ${temp(w[3])}` : 'FL---/---/--- ---';
    crz.forEach(x => {
      const up = x.winds.filter(w => w[0] >= f.fl).sort((p, q) => p[0] - q[0]).slice(0, 3).reverse(), dn = x.winds.filter(w => w[0] < f.fl).sort((p, q) => q[0] - p[0]).slice(0, 3).reverse();
      block([`${L(x.ident, 10)} ${L(x.trop ? Math.round(x.trop / 1000) : '--', 4)} ${[0, 1, 2].map(i => cell(up[i])).join('  ')}`, `${' '.repeat(16)}${[0, 1, 2].map(i => cell(dn[i])).join('  ')}`]);
    });
  } else {
    put('WIND AND TEMPERATURE SUMMARY', 'WPT        FL    WIND/SPEED   OAT');
    nav.filter(x => x.alt).forEach(x => put(`${L(x.ident, 10)} ${z(x.alt / 100, 3)}   ${z(x.wdir, 3)}/${z(x.wspd, 3)}      ${temp(x.oat)}`));
  }
  const last = [...nav].reverse().find(x => x.winds?.length);
  if (last) {
    const want = [350, 310, 200, 150, 100], pick = n => last.winds.reduce((b, w) => Math.abs(w[0] - n) < Math.abs(b[0] - n) ? w : b, last.winds[0]);
    block(['DESCENT FORECAST', 'WPT      ' + want.map(n => L('FL' + n, 13)).join(''), L(f.arr.icao, 9) + want.map(n => { const w = pick(n); return L(`${z(w[1], 3)}/${z(w[2], 3)} ${temp(w[3])}`, 13); }).join('')]);
  }
  const pts = nav.filter(x => (x.lat || x.lon) && !/^TO[CD]$/.test(x.ident)), half = Math.ceil(pts.length / 2);
  const pt = x => x ? `${L(x.ident, 8)} ${ll(x.lat, 2, 'N', 'S')} ${ll(x.lon, 3, 'E', 'W')}` : '';
  block(['NAVAID SUMMARY', 'PRIMARY:']); for (let i = 0; i < half; i++) put(`${L(pt(pts[i]), 38)}${pt(pts[i + half])}`);
  block([dash(), `Date: ${day(std)}             Dispatcher: ${dispatcher.toUpperCase()}`, '_'.repeat(69), ...wrap(f.fplText || `(FPL-${callsign}  ${f.dep.icao} ${f.route} ${f.arr.icao})`, WIDTH - 4), 'COMPANY NOTAMS:', 'NIL']);

  /* 7 — weather */
  brk();
  put(`              WEATHER BRIEFING  ${f.dep.icao}-${f.arr.icao}  ${fltNo} / ${day(std)}`, `         TAFs AND METARs   ${day(f.generated)}  ${hhmm(f.generated)} UTC`);
  const wx = (title, a) => { if (!a) return; const m = a.metar ? wrap('METAR ' + a.metar.replace(/^METAR /, ''), 72) : [`METAR ${a.icao} NOT AVAILABLE`]; const tf = a.taf ? wrap((/^TAF/.test(a.taf) ? '' : 'TAF ') + a.taf.replace(/\s+(?=(BECMG|TEMPO|FM\d|PROB\d))/g, '\n    '), 72) : [`TAF ${a.icao} NOT AVAILABLE`]; block([title, ...m, ...tf]); };
  wx('DEPARTURE', f.dep); wx('DESTINATION', f.arr); f.alts.forEach(a => wx('DESTINATION ALTERNATE', a)); wx('TAKE-OFF ALTERNATE', f.toAltn);
  if (f.sigmets?.length) { put('SIGMETS'); f.sigmets.forEach(s => block([s.fir || '', ...wrap(s.text, 72, '  ')])); }

  /* 8 — NOTAMs */
  brk();
  const notice = (title, list) => {
    block([title]); if (!list.length) return put('  NIL');
    list.slice(0, 150).forEach(n => block([`  - ${n.id}`, ...wrap(n.text, 70, '     ')].slice(0, PER_PAGE)));
  };
  [['DEPARTURE', f.dep], ['DESTINATION', f.arr], ...f.alts.map(a => ['DESTINATION ALTERNATE', a]), ...(f.toAltn ? [['TAKE-OFF ALTERNATE', f.toAltn]] : [])].forEach(([k, a]) => notice(`${k}  ${a.icao}/${a.iata} ${a.name}`, a.notams || []));
  if (f.enNotams?.length) notice('ENROUTE', f.enNotams);
  put('', '                            *** END OF BRIEF ***');
  brk();
  return pages;
}
const B = s => ({ b: true, s });
export const ofpText = (f, opt) => ofpPages(f, opt).map(p => p.map(l => l.s ?? l).join('\n')).join('\n\n');

/* minimal PDF writer: US Letter, Courier */
export function ofpPdf(f, opt) {
  const pages = ofpPages(f, opt), n = pages.length;
  const esc = s => String(s).replace(/[‘’]/g, "'").replace(/[–—]/g, '-').replace(/[“”]/g, '"').replace(/°/g, ' DEG ').replace(/\t/g, ' ').replace(/[^\x20-\x7e]/g, '?').replace(/[\\()]/g, '\\$&');
  const text = (font, size, x, y, s) => `BT /${font} ${size} Tf ${x} ${y} Td (${esc(s)}) Tj ET\n`;
  const obj = ['<< /Type /Catalog /Pages 2 0 R >>', '', '<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>', '<< /Type /Font /Subtype /Type1 /BaseFont /Courier-Bold /Encoding /WinAnsiEncoding >>'];
  const kids = [];
  pages.forEach((p, i) => {
    let c = text('F1', 7, 505, 768, 'INDIGO BRIEF');
    p.forEach((l, j) => { const s = l.s ?? l; if (!s) return; const size = Math.min(10.4, 540 / (Math.max(1, s.length) * .6)); c += text(l.b ? 'F2' : 'F1', +size.toFixed(2), 40, +(738 - j * 12.7).toFixed(1), s); });
    c += text('F1', 7, 505, 26, `PAGE ${i + 1} OF ${n}`) + text('F1', 7, 40, 26, 'FOR FLIGHT SIMULATION USE ONLY - 6E VIRTUAL - NOT FOR REAL-WORLD OPERATIONS');
    const id = obj.length + 1; kids.push(`${id} 0 R`);
    obj.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${id + 1} 0 R >>`, `<< /Length ${c.length} >>\nstream\n${c}endstream`);
  });
  obj[1] = `<< /Type /Pages /Count ${n} /Kids [${kids.join(' ')}] >>`;
  let out = '%PDF-1.4\n'; const at = [];
  obj.forEach((o, i) => { at.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = out.length;
  out += `xref\n0 ${obj.length + 1}\n0000000000 65535 f \n${at.map(a => String(a).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size ${obj.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return new Blob([out], { type: 'application/pdf' });
}
