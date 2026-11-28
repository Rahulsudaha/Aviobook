// SimBrief OFP fetch + normalisation into the flight model used by every view.
import { num } from './util.js';

const arr = v => v == null || v === '' ? [] : Array.isArray(v) ? v : [v];
const ms = v => { if (v == null || v === '') return 0; if (/^\d+$/.test(String(v))) return +v * 1000; const t = Date.parse(v); return Number.isNaN(t) ? 0 : t; };
const dtg = v => { if (!v) return 0; const s = String(v); let m; if ((m = s.match(/^(\d{4})-(\d\d)-(\d\d)[T ](\d\d):(\d\d)/))) return Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]); if ((m = s.match(/^(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)$/))) return Date.UTC(2000 + +m[1], +m[2] - 1, +m[3], +m[4], +m[5]); return ms(v); };
// SimBrief's two JSON shapes: json=v2 gives lists as plain arrays, older exports wrap them ({ fix: [...] }). Accept both.
const list = (v, ...keys) => { if (Array.isArray(v)) return v; for (const k of keys) if (v && v[k] != null) return arr(v[k]); return []; };
// empty XML elements arrive as {} — treat them as empty text
const clean = v => Array.isArray(v) ? v.map(clean) : v && typeof v === 'object' ? (Object.keys(v).length ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, clean(x)])) : '') : v;
const stripTags =h => String(h || '').replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

export async function fetchOFP({ username, userid, staticId }) {
  const q = new URLSearchParams({ json: 'v2' });
  if (userid) q.set('userid', userid); else q.set('username', username);
  if (staticId) q.set('static_id', staticId);
  const r = await fetch('https://www.simbrief.com/api/xml.fetcher.php?' + q);
  let j; try { j = await r.json(); } catch { throw new Error('SimBrief returned an unreadable response'); }
  const st = j?.fetch?.status;
  if (st && !/^success/i.test(st)) throw new Error(st.replace(/^Error:\s*/i, ''));
  return j;
}

function airport(a, extra = {}) {
  a = a || {};
  const atis = arr(a.atis)[0];
  return {
    icao: a.icao_code || '', iata: a.iata_code || '', name: (a.name || '').toUpperCase(), rwy: a.plan_rwy || '',
    lat: num(a.pos_lat), lon: num(a.pos_long), elev: num(a.elevation), tz: num(a.timezone),
    transAlt: num(a.trans_alt), transLvl: num(a.trans_level),
    metar: a.metar || '', taf: a.taf || '', metarTime: ms(a.metar_time), tafTime: ms(a.taf_time),
    atis: atis ? { letter: atis.letter || '', msg: atis.message || '', net: atis.network || '' } : null,
    notams: arr(a.notam).map(n => ({
      id: n.notam_id || n.id || '', text: n.notam_text || n.text || n.raw || stripTags(n.html), raw: n.notam_raw || n.raw || '',
      start: ms(n.date_effective), end: ms(n.date_expire), created: ms(n.date_created), qcode: n.notam_qcode || n.qcode || '',
      cat: n.notam_qcode_category || n.qcode_category || '', sched: n.schedule || ''
    })),
    gcd: num(a.gc_distance), airDist: num(a.air_distance), burn: num(a.burn), ete: num(a.ete), cruiseAlt: num(a.cruise_altitude),
    wc: num(a.avg_wind_comp), tdv: a.avg_tdv, route: a.route || '', track: num(a.track_true), ...extra
  };
}

export function normalize(input, cfg = {}) {
  const raw = clean(input) || {};
  const g = raw.general || {}, T = raw.times || {}, F = raw.fuel || {}, W = raw.weights || {}, A = raw.aircraft || {}, ATC = raw.atc || {};
  const wx = raw.weather || {};
  const dep = airport(raw.origin), arr_ = airport(raw.destination);
  if (!dep.metar && wx.orig_metar) dep.metar = wx.orig_metar; if (!dep.taf && wx.orig_taf) dep.taf = wx.orig_taf;
  if (!arr_.metar && wx.dest_metar) arr_.metar = wx.dest_metar; if (!arr_.taf && wx.dest_taf) arr_.taf = wx.dest_taf;
  const altRaw = arr(raw.alternate); const altM = arr(wx.altn_metar), altT = arr(wx.altn_taf);
  const alts = altRaw.map((a, i) => { const x = airport(a); if (!x.metar) x.metar = altM[i] || ''; if (!x.taf) x.taf = altT[i] || ''; return x; });
  const toAltn = raw.takeoff_altn && raw.takeoff_altn.icao_code ? airport(raw.takeoff_altn) : null;
  if (toAltn) { if (!toAltn.metar) toAltn.metar = wx.toaltn_metar || ''; if (!toAltn.taf) toAltn.taf = wx.toaltn_taf || ''; }
  const enAltn = raw.enroute_altn && raw.enroute_altn.icao_code ? airport(raw.enroute_altn) : null;

  const rawFix = list(raw.navlog, 'fix', 'fixes');
  const fixes = rawFix.map(f => ({
    ident: f.ident, name: f.name, stage: f.stage, fir: f.fir || '', type: f.type || f.variant || '', via: f.via_airway, sidstar: f.is_sid_star === '1' || f.is_sid_star === true,
    dist: num(f.distance), trk: num(f.track_mag || f.track_true), alt: num(f.altitude_feet), ias: num(f.ind_airspeed), tas: num(f.true_airspeed),
    mach: f.mach, wdir: num(f.wind_dir), wspd: num(f.wind_spd), oat: num(f.oat), dev: num(f.oat_isa_dev ?? f.isa_dev), wc: num(f.wind_component), gs: num(f.groundspeed),
    tleg: num(f.time_leg), ttot: num(f.time_total), fleg: num(f.fuel_leg), fused: num(f.fuel_totalused), fmin: num(f.fuel_min_onboard), fplan: num(f.fuel_plan_onboard),
    lat: num(f.pos_lat), lon: num(f.pos_long), mora: num(f.mora), shear: num(f.shear), freq: f.frequency,
    trop: num(f.tropopause_feet), winds: list(f.wind_data, 'level').map(w => [Math.round(num(w.altitude) / 100), num(w.wind_dir), num(w.wind_spd), num(w.oat)]) // [FL, dir, kt, °C]
  }));

  // SimBrief's navlog starts at the first waypoint; the EFB navlog and Globe start at the departure airport
  if (fixes.length && fixes[0].ident !== dep.icao) fixes.unshift({ ident: dep.icao, name: dep.name, stage: 'CLB', fir: fixes[0].fir, type: 'apt', via: fixes[0].via, sidstar: false, dist: 0, trk: 0, alt: dep.elev, ias: 0, tas: 0, mach: '', wdir: 0, wspd: 0, oat: 0, dev: 0, wc: 0, gs: 0, tleg: 0, ttot: 0, fleg: 0, fused: 0, fmin: num(F.plan_takeoff), fplan: num(F.plan_takeoff), lat: dep.lat, lon: dep.lon, mora: 0, shear: 0 });

  const fplText = ATC.flightplan_text || '';
  const planText = stripTags(raw.text?.plan_html || '');
  const alt1 = alts[0];
  const ff = String(A.fuelfactor ?? '');
  let perf = '+0.0%';
  if (/^[PM]/i.test(ff)) { const n = num(ff.slice(1)); perf = (/^M/i.test(ff) ? '-' : '+') + n.toFixed(1) + '%'; }
  else if (ff && !isNaN(parseFloat(ff))) { const n = parseFloat(ff); perf = (n >= 0 ? '+' : '') + n.toFixed(1) + '%'; }

  const out = ms(T.sched_out), off = ms(T.sched_off), on = ms(T.sched_on), inn = ms(T.sched_in);
  const iata = cfg.airlineIata || '6E';
  const fno = String(g.flight_number || '').replace(/\D/g, '') || g.flight_number || '';
  const fl = Math.round(num(g.initial_altitude) / 100);
  const eoe = Math.max(0, W.pax_count_actual ? 0 : 0);

  const f = {
    id: String(raw.params?.request_id || raw.params?.time_generated || Date.now()),
    source: 'simbrief', fetchedAt: Date.now(), generated: ms(raw.params?.time_generated), seq: raw.params?.sequence_id || '',
    airlineIcao: g.icao_airline || 'IGO', airlineIata: iata, fltNo: fno, flight: `${iata}${fno}`, icaoFlt: `${g.icao_airline || ''}${fno}`,
    callsign: ATC.callsign || `${g.icao_airline || ''}${fno}`,
    reg: A.reg || '', typeIcao: A.icaocode || A.icao_code || '', typeName: (A.name || A.base_type || A.icaocode || '').replace(/^Airbus\s+/i, '').replace(/^Boeing\s+/i, ''),
    baseType: A.base_type || '', selcal: A.selcal || '', equip: A.equip || '', airac: raw.params?.airac || '',
    dep, arr: arr_, alts, toAltn, enAltn,
    route: g.route || '', routeIfps: g.route_ifps || ATC.route_ifps || '', atcRoute: ATC.route || g.route || '',
    ci: num(g.costindex), fl, initAlt: num(g.initial_altitude), stepclimb: g.stepclimb_string || '', cruiseProfile: g.cruise_profile || '',
    gdis: num(g.gc_distance), adis: num(g.air_distance), rdis: num(g.route_distance), wc: num(g.avg_wind_comp), tdv: num(g.avg_temp_dev), isa: num(g.avg_temp_dev),
    trop: num(g.avg_tropopause), pax: num(g.passengers), isEtops: g.is_etops === '1' || g.is_etops === true, contRule: g.cont_rule || '',
    dxRmk: arr(g.dx_rmk).map(stripTags).join('\n') || stripTags(g.dx_rmk || ''), sysRmk: stripTags(g.sys_rmk || ''),
    perf, coRoute: (g.route_navigraph && /^[A-Z0-9]{6,8}$/.test(g.route_navigraph)) ? g.route_navigraph : (raw.origin?.icao_code && raw.destination?.icao_code ? `${dep.iata || dep.icao.slice(-3)}${arr_.iata || arr_.icao.slice(-3)}01` : ''),
    times: {
      out, off, on, in: inn, eOut: ms(T.est_out) || out, eOff: ms(T.est_off) || off, eOn: ms(T.est_on) || on, eIn: ms(T.est_in) || inn,
      ete: num(T.est_time_enroute), sbl: num(T.sched_block), ebl: num(T.est_block), taxiOut: num(T.taxi_out), taxiIn: num(T.taxi_in),
      contT: num(T.contfuel_time), resT: num(T.reserve_time), altT: num(T.alternate_time ?? T.altn_time), etopsT: num(T.etopsfuel_time), extraT: num(T.extrafuel_time), endur: num(T.endurance)
    },
    fuel: {
      taxi: num(F.taxi), trip: num(F.enroute_burn), cont: num(F.contingency), altn: num(F.alternate_burn), fin: num(F.reserve), etops: num(F.etops),
      extra: num(F.extra), extraReq: num(F.extra_required), minTo: num(F.min_takeoff), planTo: num(F.plan_takeoff), ramp: num(F.plan_ramp), ldg: num(F.plan_landing), ff: num(F.avg_fuel_flow), tanks: num(F.max_tanks)
    },
    weights: {
      oew: num(W.oew), payload: num(W.payload), cargo: num(W.cargo), zfw: num(W.est_zfw), mzfw: num(W.max_zfw), tow: num(W.est_tow), mtow: num(W.max_tow), ldw: num(W.est_ldw), mldw: num(W.max_ldw),
      ramp: num(W.est_ramp), paxN: num(W.pax_count_actual || W.pax_count), bagN: num(W.bag_count_actual || W.bag_count), paxW: num(W.pax_weight), bagW: num(W.bag_weight), limit: W.tow_limit_code || ''
    },
    navlog: fixes,
    firX: rawFix.flatMap(fx => list(fx.fir_crossing, 'fir').map(x => ({ after: fx.ident, icao: x.icao || '', name: x.name || '', lat: num(x.pos_lat_entry), lon: num(x.pos_long_entry) }))).filter(x => x.lat || x.lon),
    atc: parseFpl(fplText, { callsign: ATC.callsign, route: ATC.route, alt: ATC.initial_alt, spd: ATC.initial_spd, spdUnit: ATC.initial_spd_unit, altUnit: ATC.initial_alt_unit, dep, arr: arr_, alts, T }),
    fplText, planText,
    crew: normCrew(raw.crew),
    etops: raw.etops || null, tlr: raw.tlr || null, impacts: raw.impacts || null,
    sigmets: list(raw.sigmets, 'sigmet').map(s => ({ title: s.title, fir: s.fir_name || s.fir, text: s.text, hazard: s.hazard, start: ms(s.start), end: ms(s.end) })),
    charts: list(raw.images?.map).concat(Array.isArray(raw.images?.map) || !raw.images?.map ? [] : [raw.images.map]).map(m => ({ name: m.name || 'Chart', url: (raw.images.directory || '') + (m.link || '') })).filter(c => c.url),
    enNotams: list(raw.notams, 'notamdrec').map(n => ({ id: n.id || n.notam_id || '', loc: n.icao_id || n.cns_location_id || '', text: n.text || n.report || '', start: dtg(n.effective_dtg), end: dtg(n.expire_dtg), created: dtg(n.created_dtg) })),
    fuelBuckets: list(raw.fuel_extra, 'bucket').map(b => ({ label: b.label, fuel: num(b.fuel), time: num(b.time) })),
    files: raw.files || {}, pdfUrl: raw.files?.pdf?.link ? (raw.files.directory || 'https://www.simbrief.com/ofp/flightplans/') + raw.files.pdf.link : ''
  };
  f.alt1 = alt1 || null;
  return f;
}

function normCrew(c) {
  c = c || {}; const out = [];
  if (c.cpt) out.push({ role: 'Captain', name: c.cpt }); if (c.fo) out.push({ role: 'First Officer', name: c.fo });
  if (c.dx) out.push({ role: 'Dispatcher', name: c.dx }); if (c.pu) out.push({ role: 'Purser', name: c.pu });
  arr(c.fa).forEach((n, i) => n && out.push({ role: 'Cabin Crew ' + (i + 1), name: n }));
  return out;
}

// Parse an ICAO FPL message (item 7..19) into the fields Aviobook shows on the ATC tab.
export function parseFpl(txt, ctx = {}) {
  const t = String(txt || '').replace(/\r/g, '').replace(/\n+/g, ' ').trim();
  const R = { id: ctx.callsign || '', rules: 'I', type: 'S', acft: '', wake: '', equip: '', ssr: '', dep: ctx.dep?.icao || '', time: '', speed: '', level: '', route: ctx.route || '', dest: ctx.arr?.icao || '', eet: '', alt1: ctx.alts?.[0]?.icao || '', alt2: ctx.alts?.[1]?.icao || '', info: '', endur: '', pob: '' };
  if (!t) return R;
  const body = t.replace(/^\(/, '').replace(/\)$/, '');
  const parts = body.split(/\s+-/);
  let m;
  // parts: [0] "FPL-ID-IS"  [1] "A21N/M-SDE3FGHIRWXY/LB1"  [2] "VIDP1430"  [3] "N0449F340 route"  [4] "VABB0154 VAAH"  [5] "PBN/... other info"
  if ((m = parts[0].match(/^(?:FPL-)?([A-Z0-9]+)(?:-([IVYZ])([SNGMX]))?/))) { R.id = m[1] || R.id; if (m[2]) { R.rules = m[2]; R.type = m[3]; } }
  if (parts[1]) { const p = parts[1].match(/^(?:\d+)?([A-Z0-9]+)\/([LMHJ])(?:-([^/\s]*)(?:\/(\S*))?)?/); if (p) { R.acft = p[1]; R.wake = p[2]; R.equip = p[3] || ''; R.ssr = p[4] || ''; } }
  if (parts[2] && (m = parts[2].match(/^([A-Z]{4})(\d{4})/))) { R.dep = m[1]; R.time = m[2].slice(0, 2) + ':' + m[2].slice(2); }
  if (parts[3]) { const p = parts[3].match(/^([NKM]\d{3,4})([FAMS]\d{3,4})\s*(.*)$/); if (p) { R.speed = p[1]; R.level = p[2]; R.route = p[3] || R.route; } }
  if (parts[4] && (m = parts[4].match(/^([A-Z]{4})(\d{4})\s*([A-Z]{4})?\s*([A-Z]{4})?/))) { R.dest = m[1]; R.eet = m[2].slice(0, 2) + ':' + m[2].slice(2); R.alt1 = m[3] || R.alt1; R.alt2 = m[4] || ''; }
  if (parts[5]) R.info = parts.slice(5).join(' -').trim();
  const e = t.match(/E\/(\d{4})/); if (e) R.endur = e[1].slice(0, 2) + ':' + e[1].slice(2);
  const p = t.match(/P\/(\w+)/); if (p) R.pob = p[1];
  return R;
}

// ---- derived helpers ----
export function planBlock(f) {
  const x = f.fuel; const min = x.trip + x.cont + x.altn + x.fin + x.etops;
  return { min, to: x.planTo, extra: x.planTo - min };
}
export function wcLabel(n) { return (n < 0 ? 'M' : 'P') + String(Math.abs(Math.round(n))).padStart(3, '0'); }
