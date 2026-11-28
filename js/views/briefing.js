import { $, $$, icon, esc, hm, dm, hmin, stamp, modal, toast, dmy } from '../util.js';
import { S, active, ud, save, emit, refreshWx } from '../state.js';
import { colorize, formatTaf, category, ageMin, ageTxt, decode } from '../wx.js';
import { openDoc, thumb, isImg } from './docs.js';
import { signDialog, noFlight } from './common.js';

const SUBS = [['overview', 'Overview'], ['flightbox', 'Flightbox'], ['weather', 'Weather'], ['notams', 'NOTAMs'], ['atc', 'ATC'], ['bookmarks', 'Bookmarks']];
const unread = () => S.messages.filter(m => !S.read[m.id]).length;
export function sideNav(subs, cur) { return `<div class="side">${(subs || []).map(([k, l]) => `<button data-s="${k}" class="${cur === k ? 'on' : ''}">${l}${k === 'flightbox' && unread() ? `<span class="bdg">${unread()}</span>` : ''}</button>`).join('')}</div>`; }
export function subNavM() { return ''; }
export function wire(host, set) { $$('[data-s]', host).forEach(b => b.onclick = () => set(b.dataset.s)); }

export function briefingView(host, ctx) {
  const f = active(); const sub = ctx.sub || 'overview';
  if (!f) { host.innerHTML = `<div class="page">${noFlight()}</div>`; return; }
  host.innerHTML = sideNav(SUBS, sub) + `<div style="flex:1;min-width:0;display:flex;flex-direction:column">${subNavM(SUBS, sub)}<div class="page" id="pg"></div></div>`;
  wire(host, ctx.setSub);
  ({ overview, flightbox, weather, notams, atc, bookmarks })[sub]($('#pg', host), f, ctx);
}
const fit = f => ud().signed ? '' : `<div class="banner">${icon('warn')}FIT FOR DUTY<span class="sp"></span><button class="sg" id="sign">SIGN</button></div>`;
const wsign = (pg, ctx) => $('#sign', pg)?.addEventListener('click', () => signDialog(ctx.redraw));
const lastUpd = () => `<div class="hint-u">PULL TO UPDATE - LAST UPDATED ${S.lastSync ? Math.max(0, Math.round((Date.now() - S.lastSync) / 60000)) + 'M' : '—'} AGO</div>`;
const bm = (k, on) => `<button class="bk ${on ? 'on' : ''}" data-bm="${esc(k)}" title="Bookmark">${icon('bookmark')}</button>`;
const isBm = k => !!ud().bm[k];
export function toggleBm(k, re, meta) { const u = ud(); if (u.bm[k]) delete u.bm[k]; else u.bm[k] = meta || Date.now(); save(); re(); }

/* ================= OVERVIEW ================= */
function overview(pg, f, ctx) {
  const t = f.times, delay = Math.round((t.eOut - t.out) / 60000), late = delay > 15, g = late ? 'o' : 'g';
  // Three dots on the ground leg before the climb = STD, ETD, ETOT; three after the descent = ELDT, ETA, STA — each label sits exactly under its dot.
  const XL = [6, 17, 28], XR = [72, 83, 94];
  const dots = [...XL, ...XR].map(p => `<i class="dt" style="left:${p}%"></i>`).join('');
  const curve = `<svg viewBox="0 0 1000 84" preserveAspectRatio="none"><path d="M60 66 H290 C322 66 326 12 362 12 H638 C674 12 678 66 710 66 H940" fill="none" stroke="#4aaee8" stroke-width="3.5" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg>${dots}`;
  const lab = (x, k, v, cl) => `<div class="pt" style="left:${x}%"><b>${k}</b><span class="${cl || ''}">${v}</span></div>`;
  const dh = Math.floor(t.ete / 3600), dmn = Math.round(t.ete % 3600 / 60);
  const sch = `<div class="sec2" style="margin-top:6px">${icon('clock')}Schedule<span style="flex:1"></span><button class="cdm" id="cdm">${icon('clock')}CDM INFO</button></div>
  <div class="sch3"><span class="pill badge2 ${late ? 'd' : ''}">${late ? 'DELAYED' : 'ON TIME'}</span>
   <div class="ap"><div><b>${esc(f.dep.icao)}</b><small>${esc(f.dep.iata)} - ${esc(f.dep.name)}</small></div><div><b>${esc(f.arr.icao)}</b><small>${esc(f.arr.iata)} - ${esc(f.arr.name)}</small></div></div>
   <div class="cv"><div class="top">${esc(f.flight)}</div>${curve}
     <div class="mid"><span class="rls">OFP RLS ${esc(f.seq || f.id.slice(-5))} ${hm(f.generated).replace(':', '')}Z</span><div><b>FLIGHT TIME</b> ${dh}h ${dmn}m</div><div><b>GROUND DISTANCE</b> ${f.gdis} NM</div><div><b>BLOCK</b> ${f.fuel.ramp} KG</div><div><b>FL</b> ${f.fl}</div></div>
     ${lab(XL[0], 'STD', hm(t.out))}${lab(XL[1], 'ETD', hm(t.eOut), g)}${lab(XL[2], 'ETOT', hm(t.eOff), g)}${lab(XR[0], 'ELDT', hm(t.eOn), g)}${lab(XR[1], 'ETA', hm(t.eIn), g)}${lab(XR[2], 'STA', hm(t.in))}</div></div>`;
  const disp = `<div class="sec2">${icon('headset')}Dispatch</div><div class="card"><div class="grid g2"><div><div class="lbl">Name</div><div class="val">${esc(S.settings.dispName || f.crew.find(c => c.role === 'Dispatcher')?.name || 'AUTO CALCULATED')}</div></div><div><div class="lbl">Telephone</div><div class="val">${esc(S.settings.dispTel || '—')}</div></div></div>
    <div class="lbl">OFP RLS</div><div class="val">${esc(f.seq || f.id.slice(-5))} ${hm(f.generated).replace(':', '')}Z</div>
    <div class="lbl">OFP Remarks</div><div class="mono val" style="font-size:12px">${esc(f.dxRmk || 'No Dispatcher Remarks')}${f.sysRmk ? '\n' + esc(f.sysRmk) : ''}\n\nOFP VALIDITY: ${String(new Date(t.out).getUTCDate()).padStart(2, '0')} ${hm(t.out + 6 * 3600e3)}Z\n\nGENERAL\nPERF FACTOR: ${f.perf}\n\nCO ROUTE: ${esc(f.coRoute)}</div></div>`;
  const rte = `<div class="sec2">${icon('route')}Route</div><div class="card"><div class="lbl">ATC Route</div><div class="val">${esc(f.route || f.atcRoute)}</div>
    ${f.toAltn ? `<div class="lbl">T/O ALT</div><div class="val">${esc(f.toAltn.icao)} - ${esc(f.toAltn.iata)} - ${esc(f.toAltn.name)}</div>` : ''}
    ${f.alts.map((a, i) => `<div class="lbl">DEST ALT ${i + 1}</div><div class="val">${esc(a.icao)} - ${esc(a.iata)} - ${esc(a.name)}</div>`).join('')}
    <div class="grid g5"><div><div class="lbl">GDIS</div><div class="val">${f.gdis}</div></div><div><div class="lbl">ADIS</div><div class="val">${f.adis}</div></div><div><div class="lbl">A/WC</div><div class="val">${f.wc}</div></div><div><div class="lbl">ALT/FL</div><div class="val">${f.fl}</div></div><div><div class="lbl">T° DEV</div><div class="val">${f.tdv.toFixed(1)}</div></div></div></div>`;
  const fuel = `<div class="sec2">${icon('fuel')}Fuel</div><div class="card"><div class="grid g3"><div><div class="lbl">Plan gate</div><div class="val">${f.fuel.ramp} KG</div></div><div><div class="lbl">CI</div><div class="val">${f.ci || '-'}</div></div><div><div class="lbl">RTE RSV</div><div class="val">${esc(f.contRule || '—')}</div></div></div></div>`;
  const ac = `<div class="sec2">${icon('plane')}Aircraft</div><div class="card"><div class="grid g3"><div><div class="lbl">Type</div><div class="val">${esc(f.typeName || f.typeIcao)}</div></div><div><div class="lbl">Registration</div><div class="val">${esc(f.reg)}</div></div><div><div class="lbl">SELCAL</div><div class="val">${esc(f.selcal || '—')}</div></div>
    <div><div class="lbl">Equipment</div><div class="val">${esc(f.equip || '—')}</div></div><div><div class="lbl">Passengers</div><div class="val">${f.pax}</div></div><div><div class="lbl">AIRAC</div><div class="val">${esc(f.airac || '—')}</div></div></div></div>`;
  const ROLE = { Captain: 'COMM', 'First Officer': 'COPILOT', Purser: 'SCCM', Dispatcher: 'DISPATCH' };
  const crew = `<div class="sec2">${icon('profile')}Crew</div><div class="card">${f.crew.length ? `<div class="crew">${f.crew.map(c => `<div class="p"><span class="av"></span><div><div class="rl">${esc(ROLE[c.role] || (/Cabin/.test(c.role) ? 'CCM' : c.role))}</div><div class="n">${esc(c.name)}</div></div></div>`).join('')}</div>` : '<div class="muted" style="font-size:12px">No crew defined in SimBrief (Options → Crew)</div>'}</div>`;
  const ac2 = `<div class="sec2">${icon('plane')}Aircraft</div><div class="card"><div class="grid g3"><div><div class="lbl">Type</div><div class="val">${esc(f.baseType || f.typeName || f.typeIcao)}</div></div><div><div class="lbl">Registration</div><div class="val">${esc(f.reg)}</div></div></div></div>`;
  const prevF = S.flights.filter(x => x.times.in < f.times.out).pop();
  pg.innerHTML = fit(f) + sch + disp + rte + fuel + crew + ac2 + (prevF ? `<div class="prev-flight">Previous flight - ${esc(prevF.callsign)}</div>` : ''); wsign(pg, ctx);
  $('#cdm', pg).onclick = () => { const m = modal(`<h3>CDM info</h3><div class="card"><div class="grid g3"><div><div class="lbl">STD</div><div class="val">${hm(t.out)}Z</div></div><div><div class="lbl">ETD</div><div class="val">${hm(t.eOut)}Z</div></div><div><div class="lbl">ETOT</div><div class="val">${hm(t.eOff)}Z</div></div><div><div class="lbl">Taxi out</div><div class="val">${Math.round(t.taxiOut / 60)} min</div></div><div><div class="lbl">Taxi in</div><div class="val">${Math.round(t.taxiIn / 60)} min</div></div><div><div class="lbl">TOBT/TSAT</div><div class="val">No CDM data</div></div></div></div><div class="acts"><button class="btn" id="cx">CLOSE</button></div>`); $('#cx', m.el).onclick = m.close; };
}

/* ================= FLIGHTBOX ================= */
export function flightbox(pg, f, ctx) {
  const q = (S.fbq || '').toLowerCase();
  const msgs = S.messages.filter(m => !q || (m.title + m.body).toLowerCase().includes(q));
  const apts = [f.dep.icao, f.arr.icao, ...f.alts.map(a => a.icao), f.toAltn?.icao];
  const docs = S.docs.filter(d => (!d.icao || apts.includes(d.icao)) && (d.scope !== 'flight' || d.flight === f.flight) && (!q || d.title.toLowerCase().includes(q)));
  // the OFP is generated in the airline layout from the SimBrief data (unless a real OFP file is already attached to this flight)
  if (!docs.some(d => d.category === 'OFP' && d.flight === f.flight)) docs.unshift({ title: `OFP ${f.flight} ${f.dep.icao}-${f.arr.icao}`, ofp: f.id, file: `ofp-${f.id}-${f.fetchedAt}.pdf`, category: 'OFP' });
  pg.innerHTML = `${fit(f)}<div class="search2"><div class="in"><input id="q" placeholder="Search..." value="${esc(S.fbq || '')}" data-kb="std"></div><button class="btn o sq" id="cl">${icon('updown')}</button><button class="btn o" id="mr">${icon('env')}MARK ALL<br>AS READ</button></div>${lastUpd()}
  <div class="sec2" style="margin-top:6px">${icon('env')}Messages</div>
  ${msgs.length ? msgs.map(m => `<div class="msg2 ${S.read[m.id] ? '' : 'unread'}" data-m="${m.id}"><div class="h">${icon('warn', 'ic')}<b>${esc(m.title)}</b><span class="d">${esc(m.date || '')}</span><span class="chev">${icon(S.read[m.id] ? 'chev' : 'chev')}</span></div><div class="bd2 hidden"><div class="tx">${esc(m.body).replace(/\n/g, '<br>')}</div>${m.image ? `<div class="im" data-im="${esc(m.image)}" data-t="${esc(m.title)}"><img src="${esc(m.image)}" alt=""></div>` : ''}</div></div>`).join('') : '<div class="empty-msg">No messages. Company notices come from <code>config/flightbox.json</code>.</div>'}
  <div class="sec2">${icon('clip')}Attachments</div>
  ${docs.length ? `<div class="att2">${docs.map((d, i) => `<div class="a" data-d="${i}"><div class="th" data-th="${i}">${icon('pdf')}</div><div class="nm">${icon('pdf')}<span>${esc(d.title)}</span></div></div>`).join('')}</div>` : `<div class="empty-msg">No documents for ${esc(f.dep.icao)} / ${esc(f.arr.icao)}. Put briefing PDFs in <code>docs/</code> and list them in <code>docs/manifest.json</code>.</div>`}`;
  wsign(pg, ctx);
  $('#q', pg).oninput = e => { S.fbq = e.target.value; const p = e.target.selectionStart; flightbox(pg, f, ctx); const i = $('#q', pg); i.focus(); i.setSelectionRange(p, p); };
  $('#mr', pg).onclick = () => { S.messages.forEach(m => S.read[m.id] = 1); save(); ctx.redraw(); };
  $('#cl', pg).onclick = () => { const all = $$('.msg2 .bd2', pg); const open = all.some(x => !x.classList.contains('hidden')); all.forEach(x => x.classList.toggle('hidden', open)); };
  $$('.msg2 .h', pg).forEach(h => h.onclick = () => { const m = h.parentNode; m.querySelector('.bd2').classList.toggle('hidden'); if (!S.read[m.dataset.m]) { S.read[m.dataset.m] = 1; save(); m.classList.remove('unread'); const b = document.querySelector('.side .bdg'); if (b) { const n = unread(); if (n) b.textContent = n; else b.remove(); } } });
  $$('.im', pg).forEach(i => i.onclick = () => openDoc({ title: i.dataset.t, url: i.dataset.im, file: i.dataset.im }));
  $$('.att2 .a', pg).forEach(a => a.onclick = () => openDoc(docs[a.dataset.d])); $$('[data-th]', pg).forEach(el => thumb(docs[el.dataset.th], el));
}

/* ================= WEATHER ================= */
const OKI = `<svg class="i ok" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M7.500 12.500l3 3 6-6.500"/></svg>`, BADI = `<svg class="i bad" viewBox="0 0 24 24"><path d="M12 3.500L2 20.500h20zM12 10v5M12 17.500v.5"/></svg>`;
function apHead(label, a, stat) { return `<div class="apl">${stat ? (stat === 'ok' ? OKI : BADI) : ''}<span>${label}</span><span class="nm">${esc(a.icao)} - ${esc(a.iata)} - ${esc(a.name)}</span></div>${a.rwy ? `<div class="rwy" ${stat ? '' : 'style="margin-left:0"'}>RWY <span>${esc(a.rwy)}</span></div>` : ''}`; }
function taf2(t) { return colorize(formatTaf(t)).split('\n').map((l, i) => i ? `<span class="cont">${l}</span>` : l).join(''); }
export function wxCards(a) {
  const age = ageMin(a.metar), kM = `wx:${a.icao}:metar`, kT = `wx:${a.icao}:taf`;
  const atis = (a.atisList || []).map(x => `<div class="wxc"><div class="tx"><span class="k">${esc(x.kind)} ATIS ${esc(x.callsign)} — INFO ${esc(x.letter)} ${esc(x.freq || '')}</span>${esc(x.text)}</div></div>`).join('');
  return `<div class="wxc"><div class="tx"><span class="k">METAR${age != null ? ' · ' + ageTxt(age) : ''}${a.live ? ' · LIVE' : ''}</span>${colorize(a.metar)}</div><div class="ic">${bm(kM, isBm(kM))}<button class="ex" data-dec="${a.icao}">${icon('chev')}</button></div></div>
  <div class="wxc dec hidden" id="dec-${a.icao}"><div class="tx" style="font-family:inherit">${decode(a.metar) || 'No decode'}</div></div>
  <div class="wxc"><div class="tx"><span class="k">TAF</span>${a.taf ? taf2(a.taf) : '<span class="muted">NO DATA</span>'}</div><div class="ic">${bm(kT, isBm(kT))}</div></div>${atis}`;
}
function weather(pg, f, ctx) {
  const mode = S.wxMode || 'wx';
  let body = '';
  if (mode === 'wx') {
    body += `<div class="wxh">Departure airport</div>${apHead('DEP', f.dep, category(f.dep.metar))}${wxCards(f.dep)}`;
    body += `<div class="wxh">Destination airport</div>${apHead('DEST', f.arr, category(f.arr.metar))}${wxCards(f.arr)}`;
    if (f.toAltn) body += `<div class="wxh">Take-off alternate</div>${apHead('T/O ALT', f.toAltn, category(f.toAltn.metar))}${wxCards(f.toAltn)}`;
    f.alts.forEach((a, i) => body += `<div class="wxh">Alternate airport ${i + 1}</div>${apHead('ALTN', a, category(a.metar))}${wxCards(a)}`);
    if (f.sigmets.length) body += `<div class="wxh">SIGMETs</div>${f.sigmets.map(s => `<div class="wxc"><div class="tx"><span class="k">${esc(s.title || s.hazard)} · ${esc(s.fir)}</span>${esc(s.text)}</div></div>`).join('')}`;
  } else {
    const ch = [...f.charts, ...S.docs.filter(d => d.category === 'Charts').map(d => ({ name: d.title, url: d.url || 'docs/' + d.file }))];
    body = ch.length ? `<div class="chart-grid">${ch.map((c, i) => `<div class="c" data-c="${i}"><div class="p" data-p="${i}">NO PREVIEW</div><div class="n">${esc(c.name)}</div></div>`).join('')}</div>` : `<div class="empty-msg">No charts in this OFP. In SimBrief enable map images under Options → OFP, or add chart images/PDFs to <code>docs/manifest.json</code> with <code>"category":"Charts"</code>.</div>
      <div class="list" style="margin-top:10px">${[['SIGWX / GFA', 'https://aviationweather.gov/gfa/'], ['Satellite', 'https://aviationweather.gov/satellite/'], ['Winds & temps aloft', 'https://aviationweather.gov/windtemp/'], ['IMD aviation (India)', 'https://mausam.imd.gov.in/imd_latest/contents/aviation.php']].map(([n, u]) => `<a class="it" style="color:#fff;text-decoration:none;font-size:13px" href="${u}" target="_blank" rel="noopener"><b style="font-size:13px">${n}</b>${icon('chev')}</a>`).join('')}</div>`;
    pg.dataset.ch = JSON.stringify(ch);
  }
  pg.innerHTML = `${fit(f)}<div style="display:flex;justify-content:center;position:relative"><div class="seg" id="wxs" style="border-width:1px"><button data-m="wx" class="${mode === 'wx' ? 'on' : ''}" style="padding:7px 20px;font-size:12px;min-height:34px">WX</button><button data-m="charts" class="${mode !== 'wx' ? 'on' : ''}" style="padding:7px 20px;font-size:12px;min-height:34px">CHARTS</button></div><button class="btn o sq" id="cl" style="position:absolute;right:0;top:0">${icon('updown')}</button></div>${lastUpd()}${body}`;
  wsign(pg, ctx);
  $$('#wxs button', pg).forEach(b => b.onclick = () => { S.wxMode = b.dataset.m; weather(pg, f, ctx); });
  $$('[data-dec]', pg).forEach(b => b.onclick = () => { $('#dec-' + b.dataset.dec, pg).classList.toggle('hidden'); b.classList.toggle('on'); });
  $$('[data-bm]', pg).forEach(b => b.onclick = () => toggleBm(b.dataset.bm, () => weather(pg, f, ctx)));
  $('#cl', pg).onclick = async () => { await refreshWx(); weather(pg, f, ctx); toast('Weather updated'); };
  if (mode !== 'wx') { const ch = JSON.parse(pg.dataset.ch || '[]'); $$('[data-p]', pg).forEach(p => { const c = ch[p.dataset.p]; if (c && !/\.pdf$/i.test(c.url)) { const im = new Image(); im.onload = () => { p.innerHTML = ''; p.appendChild(im); }; im.src = c.url; } else if (c) thumb({ title: c.name, url: c.url, file: c.url }, p); }); $$('.chart-grid .c', pg).forEach(c => c.onclick = () => { const x = ch[c.dataset.c]; openDoc({ title: x.name, url: x.url, file: x.url }); }); }
}

/* ================= NOTAMS ================= */
const AMBER = /\b(WINGSPAN|PARKING|APRON|STANDS?|STAND|PPR|MANDATORY|RESTRICTED|RWY|TWY|TXL|ILS|VOR|DME|NDB|GP|LOC|PAPI|SID|STAR|WIP|OBST|CRANE|BIRD|TAXIWAY|RUNWAY|FREQ|CTR|TMA|NAV|FUEL|CAUTION|WARNING|PERM)\b/g;
const RED = /\b(U\/S|CLSD|CLOSED|SUSPENDED|UNSERVICEABLE|NOT AVBL|PROHIBITED|NOT AVAILABLE|UNAVAILABLE)\b/g;
export const hlN = t => esc(t).replace(RED, '<span class="hlr">$1</span>').replace(AMBER, (m, a, off, s) => `<span class="hl">${m}</span>`);
const daysAgo = n => { const d = Math.floor((Date.now() - (n.created || n.start)) / 86400e3); return d < 1 ? 'today' : d + (d === 1 ? ' day' : ' days'); };
export function nCard(n, a, bmk, raw) {
  const k = `notam:${a.icao}:${n.id}`;
  return `<div class="nc" data-id="${esc(n.id)}"><div class="m"><div><div class="l">Age</div><div class="v">${daysAgo(n)}</div></div><div><div class="l">NOTAM Number</div><div class="v">${esc(a.icao)} - ${esc(n.id.replace(/^\S+\s/, ''))}</div></div><div><div class="l">Start</div><div class="v">${stamp(n.start)}</div></div><div><div class="l">End</div><div class="v">${n.end ? stamp(n.end) : 'PERM'}</div></div>
    <div class="x">${bm(k, isBm(k))}<button class="raw">RAW</button></div></div><div class="tx" data-t="${esc(n.text)}" data-raw="${esc(n.raw || n.text)}">${hlN(n.text)}</div></div>`;
}
export function wireN(pg, re) {
  $$('.nc .raw', pg).forEach(b => b.onclick = () => { const tx = b.closest('.nc').querySelector('.tx'); const isRaw = tx.dataset.on === '1'; tx.dataset.on = isRaw ? '0' : '1'; tx.innerHTML = isRaw ? hlN(tx.dataset.t) : esc(tx.dataset.raw); b.textContent = isRaw ? 'RAW' : 'DECODED'; });
  $$('.nc [data-bm]', pg).forEach(b => b.onclick = () => toggleBm(b.dataset.bm, re));
}
function ntGroups(f) { return [['dep', 'DEP', 'Departure airport', f.dep], ['dest', 'DEST', 'Destination airport', f.arr], ...(f.toAltn ? [['to', 'T/O ALT', 'Take-off alternate', f.toAltn]] : []), ...f.alts.map((a, i) => ['alt' + i, 'ALTN ' + (i + 1), 'Alternate airport ' + (i + 1), a])]; }
function notams(pg, f, ctx) {
  const sel = S.ntSel, q = (S.nq || '').toLowerCase();
  const filt = list => list.filter(n => !q || (n.text + n.id).toLowerCase().includes(q));
  const grp = ntGroups(f);
  if (!sel) {
    const all = [...grp.map(([k, tg, tt, a]) => `<div class="nt-tile" data-k="${k}"><div class="top"><span class="tag ${k.startsWith('alt') ? 'al' : ''}">${tg}</span><span class="ct">${filt(a.notams).length} ›</span></div><b>${esc(a.icao)}</b><small>${esc(a.iata)} - ${esc(a.name)}</small><div class="rw">RWY ${esc(a.rwy || '—')}</div></div>`),
      `<div class="nt-tile" data-k="en"><div class="top"><span class="tag en">ENROUTE</span><span class="ct">${filt(f.enNotams).length} ›</span></div><b>ENROUTE</b><small>Along the route</small></div>`].join('');
    pg.innerHTML = `${fit(f)}<div class="nt-search"><input id="q" placeholder="Search NOTAMS..." value="${esc(S.nq || '')}" data-kb="std">${icon('search')}</div>${lastUpd()}<div class="nt-grid">${all}</div>`;
    $$('.nt-tile', pg).forEach(t => t.onclick = () => { S.ntSel = t.dataset.k; notams(pg, f, ctx); });
  } else {
    let title, tg, a, list;
    if (sel === 'en') { title = 'Enroute'; a = { icao: 'ENROUTE', iata: '', name: 'Along the route', rwy: '' }; list = filt(f.enNotams).map(n => ({ ...n, id: n.id || '—' })); }
    else { const g = grp.find(x => x[0] === sel) || grp[0]; title = g[2]; tg = g[1]; a = g[3]; list = filt(a.notams); }
    list = list.slice().sort((x, y) => y.start - x.start);
    pg.innerHTML = `${fit(f)}<div class="nt-search"><input id="q" placeholder="Search NOTAMS..." value="${esc(S.nq || '')}" data-kb="std">${icon('search')}</div>
      <div class="nt-hd"><button class="btn o" id="bk">${icon('back')}BACK</button><h3>${title}</h3></div>
      <div class="nt-ap">${tg ? `<b>${tg}</b> ` : ''}<span class="nm">${esc(a.icao)}${a.iata ? ' - ' + esc(a.iata) : ''}${a.name && sel !== 'en' ? ' - ' + esc(a.name) : ''}</span><small>${list.length} notams</small></div>${a.rwy ? `<div class="rwy" style="margin:0 0 8px">RWY <span>${esc(a.rwy)}</span></div>` : ''}
      ${list.length ? list.map(n => nCard(n, a)).join('') : '<div class="empty-msg">No NOTAMs</div>'}`;
    $('#bk', pg).onclick = () => { S.ntSel = null; notams(pg, f, ctx); };
    wireN(pg, () => notams(pg, f, ctx));
  }
  wsign(pg, ctx);
  $('#q', pg).oninput = e => { S.nq = e.target.value; const p = e.target.selectionStart; notams(pg, f, ctx); const i = $('#q', pg); i.focus(); i.setSelectionRange(p, p); };
}

/* ================= ATC ================= */
function atc(pg, f, ctx) {
  const a = f.atc, kR = 'atc:route'; const c = (l, v) => `<div><div class="l">${l}</div><div class="v">${esc(v || '—')}</div></div>`;
  pg.innerHTML = `${fit(f)}<div class="hdr-row"><div style="font-size:22px">ATC flight plan</div><span class="sp"></span><button class="btn o" id="cp">${icon('atc')}COPY ROUTE</button><button class="btn o" id="pf">${icon('send')}PREFILE</button></div>
  <div class="atcg" style="grid-template-columns:repeat(4,1fr)">${c('ATC ID', a.id)}${c('Rules', a.rules)}${c('Type of flight', a.type)}<span></span>${c('Aircraft type', a.acft)}${c('Wake', a.wake)}${c('Equipment', a.equip)}${c('ATC SSR', a.ssr)}${c('DEP', a.dep)}${c('Time', a.time)}${c('Speed', a.speed)}${c('Level', a.level)}</div>
  <div class="atcg" style="grid-template-columns:1fr auto"><div><div class="l">Route</div><div class="v" style="font-size:12.5px;margin-top:3px">${esc(a.route)}</div></div>${bm(kR, isBm(kR))}</div>
  <div class="atcg" style="grid-template-columns:repeat(4,1fr)">${c('Dest', a.dest)}${c('EET', a.eet)}${c('ALT 1', a.alt1)}${c('ALT 2', a.alt2)}<div style="grid-column:1/-1"><div class="l">Info</div><div class="v" style="font-size:11px">${esc(a.info)}</div></div>${c('Endurance', a.endur)}${c('POB', a.pob)}</div>
  ${f.fplText ? `<div class="wxh" style="font-size:15px">Raw flight plan</div><div class="pre" style="white-space:pre-wrap;font-size:11px">${esc(f.fplText)}</div>` : ''}`;
  wsign(pg, ctx);
  $('#cp', pg).onclick = () => navigator.clipboard?.writeText(a.route).then(() => toast('Route copied'), () => toast('Copy failed'));
  $('#pf', pg).onclick = () => { navigator.clipboard?.writeText(a.route).catch(() => { }); window.open('https://my.vatsim.net/pilots/flightplan', '_blank', 'noopener'); toast('Route copied — paste it in the VATSIM flight plan form'); };
  $$('[data-bm]', pg).forEach(b => b.onclick = () => toggleBm(b.dataset.bm, () => atc(pg, f, ctx)));
}

/* ================= BOOKMARKS ================= */
function bookmarks(pg, f, ctx) {
  const bmx = ud().bm, q = (S.bq || '').toLowerCase(); const keys = Object.keys(bmx);
  const apt = i => [f.dep, f.arr, f.toAltn, ...f.alts].find(a => a && a.icao === i);
  const sec = (title, arr) => arr.length ? `<div class="bm-sec">${title}<span>${arr.length}</span></div>${arr.join('')}` : '';
  const notam = [], taf = [], metar = [], atcc = [];
  keys.forEach(k => {
    const [kind, i, ...r] = k.split(':'); const a = apt(i);
    if (kind === 'notam' && a) { const n = a.notams.find(x => x.id === r.join(':')); if (n && (!q || (n.text + n.id).toLowerCase().includes(q))) notam.push(`<div class="bmc"><div class="h"><span class="tag">NOTAM</span><span class="tt">${esc(i)} - ${esc(n.id.replace(/^\S+\s/, ''))}</span><button data-bm="${esc(k)}">${icon('trash')}</button></div><div class="sub">${stamp(n.start)} TO ${n.end ? stamp(n.end) : 'PERM'}</div><div class="tx">${hlN(n.text)}</div></div>`); }
    if (kind === 'wx' && a) { const w = r[0]; const txt = w === 'taf' ? a.taf : a.metar; if (!q || txt.toLowerCase().includes(q) || i.toLowerCase().includes(q)) (w === 'taf' ? taf : metar).push(`<div class="bmc"><div class="h"><span class="tag">${w.toUpperCase()}</span><span class="tt">${esc(i)} ${w.toUpperCase()}</span><button data-bm="${esc(k)}">${icon('trash')}</button></div><div class="sub">${esc(a === f.dep ? 'DEP' : a === f.arr ? 'DEST' : 'ALTN')} - ${esc(a.name)}</div><div class="tx">${w === 'taf' ? taf2(txt) : colorize(txt)}</div><div class="ab"><button data-up="${i}">UPDATE</button></div></div>`); }
    if (kind === 'atc') atcc.push(`<div class="bmc"><div class="h"><span class="tag">ATC</span><span class="tt">${esc(f.dep.icao)} → ${esc(f.arr.icao)} route</span><button data-bm="${esc(k)}">${icon('trash')}</button></div><div class="tx">${esc(f.atc.route)}</div></div>`);
  });
  const n = notam.length + taf.length + metar.length + atcc.length;
  pg.innerHTML = `${fit(f)}<div class="bm-h"><h2>Bookmarks</h2><span>${keys.length} PINNED</span></div><div class="nt-search"><input id="q" placeholder="Search bookmarks..." value="${esc(S.bq || '')}" data-kb="std"></div>
  ${sec('NOTAMs', notam)}${sec('TAFs', taf)}${sec('METARs', metar)}${sec('ATC', atcc)}${n ? '' : '<div class="empty-msg" style="text-align:center;padding:50px 0">No bookmarks yet.<br>Tap the bookmark icon on a METAR, TAF, NOTAM or the ATC route to keep it here.</div>'}`;
  wsign(pg, ctx);
  $('#q', pg).oninput = e => { S.bq = e.target.value; const p = e.target.selectionStart; bookmarks(pg, f, ctx); const i = $('#q', pg); i.focus(); i.setSelectionRange(p, p); };
  $$('[data-bm]', pg).forEach(b => b.onclick = () => toggleBm(b.dataset.bm, () => bookmarks(pg, f, ctx)));
  $$('[data-up]', pg).forEach(b => b.onclick = async () => { b.textContent = '…'; await refreshWx(); bookmarks(pg, active(), ctx); toast('Updated'); });
}
