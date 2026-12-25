import { DEFAULT_RANKS, rankProgress } from './ranks.js';
import { demoFlights } from './demo.js';
import { DEFAULT_CFG, fetchPireps } from './vamsys.js';
import { I } from './icons.js';
import { ECO, ecoOf, ecoTotals } from './eco.js';

const LS = 'indilog.v1';
const load = () => { try { return JSON.parse(localStorage.getItem(LS) || '{}'); } catch { return {}; } };
const S = Object.assign({ flights: [], cfg: { ...DEFAULT_CFG }, ranks: DEFAULT_RANKS, priorHours: 0, pilot: { name: 'Pilot', id: '' }, useDemo: true, lastSync: null, hideBanner: false, eco: {}, ecoFactor: 3.16 }, load());
const save = () => { try { localStorage.setItem(LS, JSON.stringify(S)); } catch {} };

const ROUTES = { home: 'Home', logbook: 'Logbook', stats: 'Stats', eco: 'Eco', setup: 'Settings' };
const NAV = [['home', I.home], ['logbook', I.book], ['stats', I.chart], ['eco', I.leaf], ['setup', I.gear]];
let tab = ROUTES[location.hash.slice(1)] ? location.hash.slice(1) : 'home';
let filter = '', chip = 'all', sort = { k: 'date', dir: -1 }, rawResp = '', syncing = false, openId = null;

const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const ms = t => (t ? new Date(t).getTime() : NaN);
const hm = m => (m == null || !isFinite(m)) ? '—' : `${Math.floor(m / 60)}:${String(Math.round(m % 60)).padStart(2, '0')}`;
const hhmm = t => t ? new Date(t).toISOString().slice(11, 16) + 'Z' : '—';
const dmy = t => t ? new Date(t).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '—';
const dm = t => t ? new Date(t).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', timeZone: 'UTC' }) : '—';
const airMin = f => isFinite(ms(f.on) - ms(f.off)) ? (ms(f.on) - ms(f.off)) / 6e4 : f.flightMinOverride;
const blockMin = f => isFinite(ms(f.in) - ms(f.out)) ? (ms(f.in) - ms(f.out)) / 6e4 : f.flightMinOverride;
const diff = (a, b) => isFinite(ms(b) - ms(a)) ? (ms(b) - ms(a)) / 6e4 : null;
const lrClass = r => r == null ? '' : r <= -600 ? 'bad' : r <= -400 ? 'warn' : 'good';
const lrLabel = r => r == null ? 'No data' : r <= -600 ? 'Hard' : r <= -400 ? 'Firm' : r >= -150 ? 'Butter' : 'Good';
const num = n => n == null ? '—' : Number(n).toLocaleString('en-IN');
const flights = () => (S.useDemo ? demoFlights() : S.flights).slice().sort((a, b) => ms(b.out || b.date) - ms(a.out || a.date));
const greet = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'; };

function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 3200); }
function totals(fl) {
  const block = fl.reduce((a, f) => a + (blockMin(f) || 0), 0) / 60, air = fl.reduce((a, f) => a + (airMin(f) || 0), 0) / 60;
  const lr = fl.map(f => f.landingRate).filter(x => x != null);
  return { block, air, n: fl.length, avgLr: lr.length ? Math.round(lr.reduce((a, b) => a + b, 0) / lr.length) : null, best: lr.length ? Math.max(...lr) : null };
}

/* ---------- shell ---------- */
function shell() {
  $('#app').innerHTML = `
  <aside class="side"><div class="logo"><img src="badge.png" alt="IndiLog"></div>
    <nav aria-label="Main">${NAV.map(([k, ic]) => `<a href="#${k}" data-tab="${k}">${ic}<span>${ROUTES[k]}</span></a>`).join('')}</nav>
    <div class="src" id="src"></div></aside>
  <main><header><div><h1 id="ttl"></h1><div class="sub" id="sub"></div></div>
    <button class="btn ghost" id="hdrSync" title="Sync from VAMSYS">${I.sync}<span>Sync</span></button></header>
    <div id="banner"></div><section class="page" id="page" tabindex="-1"></section></main>`;
  paint();
}

function paint() {
  const fl = flights(), T = totals(fl), total = T.block + Number(S.priorHours || 0);
  document.querySelectorAll('[data-tab]').forEach(a => { const on = a.dataset.tab === tab; a.classList.toggle('on', on); on ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'); });
  $('#ttl').textContent = tab === 'home' ? `${greet()}, ${S.pilot.name || 'Pilot'}` : ROUTES[tab];
  $('#sub').textContent = tab === 'home' ? 'Your latest flight and career progress' : tab === 'logbook' ? `${fl.length} sectors · ${T.block.toFixed(1)} block hours` : tab === 'stats' ? 'Trends across your flying' : tab === 'eco' ? 'Flaps 3 landings, one-engine taxi, fuel and CO₂' : 'Connection, pilot profile and ranks';
  $('#src').innerHTML = S.useDemo ? '<span class="pill amber">DEMO DATA</span>' : `<span class="pill green">VAMSYS</span><small>${S.lastSync ? 'Synced ' + new Date(S.lastSync).toLocaleString([], { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'Not synced yet'}</small>`;
  $('#banner').innerHTML = S.useDemo && !S.hideBanner && tab !== 'setup' ? `<div class="demo"><span>You're viewing <b>demo data</b>. Connect VAMSYS to see your real flights.</span><a class="btn small primary" href="#setup">Connect</a><button class="icon" data-act="hideBanner" aria-label="Dismiss">${I.x}</button></div>` : '';
  $('#hdrSync').classList.toggle('spin', syncing);
  $('#page').innerHTML = `<div class="view">${({ home: () => home(fl, T, total), logbook: logbook, stats: () => stats(fl), eco: () => ecoView(fl), setup: settings })[tab](fl)}</div>`;
  if (tab === 'logbook') logRows();
}

/* ---------- home ---------- */
function gauge(r) {
  const v = r == null ? 0 : Math.min(800, Math.abs(r)), a = Math.PI * (1 - v / 800), cx = 80, cy = 78, R = 62;
  const arc = (f, t, c) => { const p = x => [cx + R * Math.cos(Math.PI * (1 - x)), cy - R * Math.sin(Math.PI * (1 - x))]; const [x1, y1] = p(f), [x2, y2] = p(t); return `<path d="M${x1} ${y1} A${R} ${R} 0 0 1 ${x2} ${y2}" stroke="${c}" stroke-width="11" fill="none" stroke-linecap="butt"/>`; };
  return `<svg viewBox="0 0 160 92" class="gauge" role="img" aria-label="Landing rate ${r ?? 'unknown'} feet per minute">${arc(0, .5, '#22c55e')}${arc(.5, .75, '#f59e0b')}${arc(.75, 1, '#ef4444')}
  ${r == null ? '' : `<line x1="${cx}" y1="${cy}" x2="${cx + (R - 14) * Math.cos(a)}" y2="${cy - (R - 14) * Math.sin(a)}" stroke="#14263a" stroke-width="3.5" stroke-linecap="round"/><circle cx="${cx}" cy="${cy}" r="5.5" fill="#14263a"/>`}</svg>`;
}
function timeline(f) {
  const to = diff(f.out, f.off), air = diff(f.off, f.on), ti = diff(f.on, f.in), tot = (to || 0) + (air || 0) + (ti || 0) || 1;
  const seg = (m, l, c) => `<div class="seg ${c}" style="flex:${Math.max(.12, (m || 0) / tot)}"><i></i><span>${l}<b>${hm(m)}</b></span></div>`;
  const node = (l, t) => `<div class="node"><div class="nt">${hhmm(t)}</div><u></u><div class="nl">${l}</div></div>`;
  return `<div class="tl">${node('OUT', f.out)}${seg(to, 'Taxi out', 'g')}${node('OFF', f.off)}${seg(air, 'Airborne', 'b')}${node('ON', f.on)}${seg(ti, 'Taxi in', 'g')}${node('IN', f.in)}</div>`;
}
function leg(f, big = true) {
  if (!f) return `<div class="card empty">${I.plane}<h3>No flights yet</h3><p>Connect VAMSYS in Settings to import your flights.</p><a class="btn primary" href="#setup">Open Settings</a></div>`;
  return `<div class="card hero"><div class="heroTop"><div>
      <div class="lbl">${big ? 'Last leg' : 'Sector'} · ${dmy(f.out || f.date)}</div>
      <div class="rt"><b>${esc(f.dep)}</b><span class="path"><i></i>${I.plane}<i></i></span><b>${esc(f.arr)}</b></div>
      <div class="muted">${esc(f.flightNo)} · ${esc(f.aircraft)} ${esc(f.reg)}</div></div>
    <div class="lr ${lrClass(f.landingRate)}">${gauge(f.landingRate)}<div class="lrv">${f.landingRate ?? '—'}<small>fpm</small></div><div class="tag">${lrLabel(f.landingRate)} landing</div></div></div>
    ${timeline(f)}
    <div class="chips"><div><span class="lbl">Block</span><b>${hm(blockMin(f))}</b></div><div><span class="lbl">Flight</span><b>${hm(airMin(f))}</b></div><div><span class="lbl">Distance</span><b>${f.distNm ? num(f.distNm) + ' nm' : '—'}</b></div><div><span class="lbl">Fuel</span><b>${f.fuelKg ? num(f.fuelKg) + ' kg' : '—'}</b></div></div></div>`;
}
function ladder(total) {
  const r = [...S.ranks].sort((a, b) => a.hours - b.hours), P = rankProgress(total, S.ranks);
  const R = 46, C = 2 * Math.PI * R;
  return `<div class="card"><div class="lbl">Career progress</div><div class="ringRow">
    <div class="ring"><svg viewBox="0 0 110 110"><circle cx="55" cy="55" r="${R}" fill="none" stroke="#e4ecf5" stroke-width="10"/><circle cx="55" cy="55" r="${R}" fill="none" stroke="url(#rg)" stroke-width="10" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - P.pct / 100)}" transform="rotate(-90 55 55)"/><defs><linearGradient id="rg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4d7df0"/><stop offset="1" stop-color="#293798"/></linearGradient></defs></svg><div class="rc"><b>${P.next ? P.remaining.toFixed(1) : '✓'}</b><small>${P.next ? 'h to go' : 'top rank'}</small></div></div>
    <div><div class="rank">${esc(P.cur.name)}</div>${P.next ? `<div class="muted">Next: ${esc(P.next.name)}<br>${total.toFixed(1)} of ${P.next.hours} h · ${P.pct.toFixed(0)}%</div>` : '<div class="muted">You have reached the top rank.</div>'}</div></div>
    <ol class="ladder">${r.map(x => { const st = x.name === P.cur.name ? 'cur' : total >= x.hours ? 'done' : 'todo'; return `<li class="${st}"><span class="dot">${st === 'done' ? I.check : st === 'todo' ? I.lock : ''}</span><span>${esc(x.name)}</span><em>${x.hours} h</em></li>`; }).join('')}</ol></div>`;
}
function home(fl, T, total) {
  const rows = fl.slice(1, 6);
  return `<div class="two"><div>${leg(fl[0])}
    <div class="secHead"><h3>Previous sectors</h3><a href="#logbook">View all ${I.right}</a></div>
    <div class="list">${rows.map(f => `<button class="item" data-id="${esc(f.id)}"><div><b>${esc(f.dep)} → ${esc(f.arr)}</b><small>${dm(f.out || f.date)} · ${esc(f.flightNo)} · ${esc(f.aircraft)}</small></div><div class="mid"><small>OUT ${hhmm(f.out)}</small><small>IN ${hhmm(f.in)}</small></div><div class="r"><b>${hm(blockMin(f))}</b><span class="pill ${lrClass(f.landingRate)}">${f.landingRate ?? '—'}</span></div></button>`).join('') || '<div class="card muted">No earlier sectors.</div>'}</div></div>
    <div>${ladder(total)}<div class="grid2"><div class="card stat"><div class="lbl">Total hours</div><div class="big2">${total.toFixed(1)}</div></div><div class="card stat"><div class="lbl">Sectors</div><div class="big2">${T.n}</div></div>
    <div class="card stat"><div class="lbl">Avg landing</div><div class="big2 ${lrClass(T.avgLr)}">${T.avgLr ?? '—'}</div></div><div class="card stat"><div class="lbl">Best landing</div><div class="big2 good">${T.best ?? '—'}</div></div></div>${ecoMini(fl)}</div></div>`;
}

/* ---------- logbook ---------- */
const COLS = [['date', 'Date', f => ms(f.out || f.date)], ['flightNo', 'Flight', f => f.flightNo], ['dep', 'From', f => f.dep], ['arr', 'To', f => f.arr], ['aircraft', 'Type', f => f.aircraft], ['reg', 'Reg', f => f.reg], ['out', 'Out', f => ms(f.out) % 864e5], ['off', 'Off', f => ms(f.off) % 864e5], ['on', 'On', f => ms(f.on) % 864e5], ['in', 'In', f => ms(f.in) % 864e5], ['air', 'Air', airMin], ['block', 'Block', blockMin], ['lr', 'LR (fpm)', f => f.landingRate]];
function logbook() {
  return `<div class="tools"><label class="search">${I.search}<input id="q" type="search" placeholder="Search airport, flight, aircraft…" value="${esc(filter)}" aria-label="Search logbook"></label>
    <div class="seg2" role="group" aria-label="Filter">${[['all', 'All'], ['30d', 'Last 30 days'], ['hard', 'Hard landings']].map(([k, l]) => `<button data-chip="${k}" class="${chip === k ? 'on' : ''}">${l}</button>`).join('')}</div>
    <button class="btn" data-act="csv">${I.dl}<span>CSV</span></button></div><div id="logWrap"></div>`;
}
function logRows() {
  const q = filter.toLowerCase(), all = flights(), now = Date.now();
  let rows = all.filter(f => (!q || [f.dep, f.arr, f.flightNo, f.aircraft, f.reg].join(' ').toLowerCase().includes(q)) && (chip === 'all' || (chip === '30d' && ms(f.out || f.date) > now - 30 * 864e5) || (chip === 'hard' && f.landingRate != null && f.landingRate <= -600)));
  const c = COLS.find(x => x[0] === sort.k); rows.sort((a, b) => { const x = c[2](a), y = c[2](b); return ((x ?? -Infinity) > (y ?? -Infinity) ? 1 : (x ?? -Infinity) < (y ?? -Infinity) ? -1 : 0) * sort.dir; });
  const T = totals(rows);
  const row = f => `<tr tabindex="0" data-id="${esc(f.id)}"><td>${dmy(f.out || f.date)}</td><td>${esc(f.flightNo)}</td><td><b>${esc(f.dep)}</b></td><td><b>${esc(f.arr)}</b></td><td>${esc(f.aircraft)}</td><td>${esc(f.reg)}</td><td>${hhmm(f.out)}</td><td>${hhmm(f.off)}</td><td>${hhmm(f.on)}</td><td>${hhmm(f.in)}</td><td>${hm(airMin(f))}</td><td>${hm(blockMin(f))}</td><td class="${lrClass(f.landingRate)}">${f.landingRate ?? '—'}</td></tr>`;
  let body = '', last = '';
  rows.forEach(f => { if (sort.k === 'date') { const m = (f.out || f.date || '').slice(0, 7); if (m !== last) { last = m; const mr = rows.filter(x => (x.out || x.date || '').slice(0, 7) === m), mt = totals(mr); body += `<tr class="mon"><td colspan="13">${new Date(m + '-01').toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' })} · ${mr.length} sectors · ${mt.block.toFixed(1)} h</td></tr>`; } } body += row(f); });
  $('#logWrap').innerHTML = rows.length ? `<div class="count muted">Showing ${rows.length} of ${all.length}</div><div class="card nopad tbl"><table><thead><tr>${COLS.map(([k, l]) => `<th><button data-sort="${k}" aria-label="Sort by ${l}">${l}${sort.k === k ? `<span class="arr">${sort.dir > 0 ? '▲' : '▼'}</span>` : ''}</button></th>`).join('')}</tr></thead><tbody>${body}</tbody><tfoot><tr><td colspan="10">Totals</td><td>${hm(T.air * 60)}</td><td>${hm(T.block * 60)}</td><td>${T.avgLr ?? '—'}</td></tr></tfoot></table></div>`
    : `<div class="card empty">${I.search}<h3>No sectors match</h3><p>Try a different search or filter.</p><button class="btn" data-act="clear">Clear filters</button></div>`;
}

/* ---------- stats ---------- */
function stats(fl) {
  const byM = {}; fl.forEach(f => { const k = (f.out || f.date || '').slice(0, 7); if (k) byM[k] = (byM[k] || 0) + (blockMin(f) || 0) / 60; });
  const keys = Object.keys(byM).sort().slice(-12), max = Math.max(1, ...keys.map(k => byM[k]));
  const lrs = fl.slice(0, 20).reverse().map(f => f.landingRate).filter(x => x != null);
  const pts = lrs.map((v, i) => `${(i / Math.max(1, lrs.length - 1)) * 300},${64 - Math.min(64, Math.abs(v) / 800 * 64)}`).join(' ');
  const all = fl.map(f => f.landingRate).filter(x => x != null), n = all.length || 1;
  const bk = [['Butter', all.filter(x => x >= -150).length, '#22c55e'], ['Good', all.filter(x => x < -150 && x > -400).length, '#84cc16'], ['Firm', all.filter(x => x <= -400 && x > -600).length, '#f59e0b'], ['Hard', all.filter(x => x <= -600).length, '#ef4444']];
  const last30 = fl.filter(f => ms(f.out) > Date.now() - 30 * 864e5).reduce((a, f) => a + (blockMin(f) || 0), 0) / 60;
  const total = totals(fl).block + Number(S.priorHours || 0), P = rankProgress(total, S.ranks), eta = P.next && last30 > 0 ? Math.ceil(P.remaining / (last30 / 30)) : null;
  return `<div class="grid3"><div class="card stat"><div class="lbl">Last 30 days</div><div class="big2">${last30.toFixed(1)} h</div></div><div class="card stat"><div class="lbl">Pace to next rank</div><div class="big2">${eta != null ? '~' + eta + ' d' : '—'}</div><small class="muted">${P.next ? esc(P.next.name) : ''}</small></div><div class="card stat"><div class="lbl">Hard landings</div><div class="big2 ${bk[3][1] ? 'bad' : 'good'}">${bk[3][1]}</div></div></div>
  <div class="two"><div><h3>Hours per month</h3><div class="card"><div class="bars">${keys.map(k => `<div title="${k}: ${byM[k].toFixed(1)} h"><b>${byM[k].toFixed(0)}</b><i style="height:${byM[k] / max * 100}%"></i><small>${new Date(k + '-01').toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' })}</small></div>`).join('') || '<span class="muted">No data yet</span>'}</div></div></div>
  <div><h3>Landing quality</h3><div class="card"><div class="stack">${bk.map(([l, c, col]) => `<i style="flex:${c};background:${col}" title="${l}: ${c}"></i>`).join('')}</div><div class="legend">${bk.map(([l, c, col]) => `<span><i style="background:${col}"></i>${l} <b>${c}</b> <small>${Math.round(c / n * 100)}%</small></span>`).join('')}</div></div>
  <h3>Last 20 landings</h3><div class="card"><svg viewBox="0 0 300 64" class="spark" preserveAspectRatio="none"><line x1="0" y1="${64 - 600 / 800 * 64}" x2="300" y2="${64 - 600 / 800 * 64}" stroke="#ef4444" stroke-dasharray="4" vector-effect="non-scaling-stroke"/><polyline fill="none" stroke="#293798" stroke-width="2.5" vector-effect="non-scaling-stroke" points="${pts}"/></svg><div class="muted small">Lower is smoother · dashed line = 600 fpm (hard)</div></div></div></div>`;
}

/* ---------- eco ---------- */
const kg = n => Math.round(n).toLocaleString('en-IN');
function ecoMini(fl) {
  const E = ecoTotals(fl, S.eco, S.ecoFactor);
  return `<a class="card ecoMini" href="#eco">${I.leaf}<div><div class="lbl">Eco · fuel saved</div><div class="big2">${kg(E.fuel)} kg</div><small class="muted">${kg(E.co2)} kg CO₂ saved · ${E.f3} Flaps 3 · ${E.oetOut + E.oetIn} OET</small></div>${I.right}</a>`;
}
function ecoControls(f) {
  const e = ecoOf(f, S.eco), b = (k, v, l, on) => `<button class="opt ${on ? 'on' : ''}" data-eco="${k}:${v}" aria-pressed="${!!on}">${l}</button>`;
  return `<div class="card ecoCtl"><div class="lbl">Efficiency · tap to log</div>
   <div class="ctl"><span>Landing flaps</span><div class="seg2">${b('flap', 'F3', 'Flaps 3', e.flap === 'F3')}${b('flap', 'FULL', 'Flaps Full', e.flap === 'FULL')}</div></div>
   <div class="ctl"><span>One engine taxi</span><div class="seg2">${b('oetOut', 'x', 'OET out', !!e.oetOut)}${b('oetIn', 'x', 'OET in', !!e.oetIn)}</div></div>
   <small class="muted">Slide estimates: Flaps 3 saves up to ${ECO.flaps3.fuel} kg fuel · OET out ${ECO.oetOut.fuel} kg · OET in ${ECO.oetIn.fuel} kg.</small></div>`;
}
function ecoView(fl) {
  const E = ecoTotals(fl, S.eco, S.ecoFactor), land = E.f3 + E.full, p3 = land ? Math.round(E.f3 / land * 100) : 0;
  const keys = Object.keys(E.byMonth).sort().slice(-12), max = Math.max(1, ...keys.map(k => E.byMonth[k]));
  const tile = (l, v, s, c = '') => `<div class="card stat"><div class="lbl">${l}</div><div class="big2 ${c}">${v}</div><small class="muted">${s}</small></div>`;
  return `<div class="card ecoHero"><div><div class="lbl">Fuel saved</div><div class="huge">${kg(E.fuel)}<small>kg</small></div><div class="muted">≈ ₹${kg(E.inr)} at the slides' rate</div></div>
    <div><div class="lbl">CO₂ saved</div><div class="huge g">${kg(E.co2)}<small>kg</small></div><div class="muted">≈ ${E.trees} trees planted</div></div>
    <div><div class="lbl">CO₂ emitted (est.)</div><div class="huge">${kg(E.co2Emitted)}<small>kg</small></div><div class="muted">${kg(E.fuelUsed)} kg fuel × ${S.ecoFactor}</div></div></div>
  <div class="grid4">${tile('Flaps 3 landings', E.f3, `${p3}% of logged landings`, 'good')}${tile('Flaps Full landings', E.full, `${land ? 100 - p3 : 0}% of logged landings`)}${tile('OET out', E.oetOut, `${E.oetOut * ECO.oetOut.fuel} kg fuel saved`, 'good')}${tile('OET in', E.oetIn, `${E.oetIn * ECO.oetIn.fuel} kg fuel saved`, 'good')}</div>
  ${(E.flapUnset || E.oetUnset) && !S.useDemo ? `<div class="demo"><span><b>${Math.max(E.flapUnset, E.oetUnset)}</b> sectors have no flaps / OET logged. Open a sector in the Logbook and tap to log it.</span><a class="btn small primary" href="#logbook">Open Logbook</a></div>` : ''}
  <div class="two"><div><h3>Landing flaps split</h3><div class="card"><div class="stack big"><i style="flex:${E.f3};background:#22c55e" title="Flaps 3: ${E.f3}"></i><i style="flex:${E.full};background:#4d7df0" title="Flaps Full: ${E.full}"></i><i style="flex:${E.flapUnset};background:#d3dde8" title="Not logged: ${E.flapUnset}"></i></div>
    <div class="legend"><span><i style="background:#22c55e"></i>Flaps 3 <b>${E.f3}</b></span><span><i style="background:#4d7df0"></i>Flaps Full <b>${E.full}</b></span><span><i style="background:#d3dde8"></i>Not logged <b>${E.flapUnset}</b></span></div></div>
    <h3>Fuel saved per month</h3><div class="card"><div class="bars">${keys.map(k => `<div title="${k}: ${E.byMonth[k]} kg"><b>${E.byMonth[k]}</b><i style="height:${E.byMonth[k] / max * 100}%;background:linear-gradient(#4ade80,#16a34a)"></i><small>${new Date(k + '-01').toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' })}</small></div>`).join('') || '<span class="muted">No data yet</span>'}</div></div></div>
  <div><h3>How savings are counted</h3><div class="card nopad"><table class="ref"><thead><tr><th>Action</th><th>Fuel</th><th>CO₂</th></tr></thead><tbody>
    <tr><td>OET out · ~${ECO.oetOut.min} min</td><td>${ECO.oetOut.fuel} kg</td><td>${ECO.oetOut.co2} kg</td></tr><tr><td>OET in · ~${ECO.oetIn.min} min</td><td>${ECO.oetIn.fuel} kg</td><td>${ECO.oetIn.co2} kg</td></tr><tr><td>Flaps 3 landing</td><td>${ECO.flaps3.fuel} kg</td><td>${ECO.flaps3.co2} kg</td></tr></tbody></table></div>
    <p class="muted small">Figures come from IndiGo's "Every Kilo Counts" slides and are "up to" estimates per event, not measured burn. Each OET instance is counted as ${ECO.treesPerOet} trees. The CO₂-emitted figure uses your fuel-used data × ${S.ecoFactor} kg CO₂ per kg fuel (editable in Settings).</p></div></div>`;
}

/* ---------- settings ---------- */
function settings() {
  const c = S.cfg, ok = !S.useDemo && S.lastSync;
  return `<div class="two"><div><h3>VAMSYS connection</h3><div class="card form">
    <div class="status ${ok ? 'on' : ''}"><i></i>${ok ? 'Connected · last sync ' + new Date(S.lastSync).toLocaleString() : S.cfg.token ? 'Token saved · not synced yet' : 'Not connected'}</div>
    <label>API token<input data-cfg="token" type="password" autocomplete="off" value="${esc(c.token)}" placeholder="Paste your VAMSYS API token"></label>
    <div class="row"><button class="btn primary" data-act="sync" ${syncing ? 'disabled' : ''}>${I.sync}<span>${syncing ? 'Syncing…' : 'Sync now'}</span></button><label class="chk"><input type="checkbox" id="demo" ${S.useDemo ? 'checked' : ''}> Show demo data</label></div>
    ${rawResp ? `<pre>${esc(rawResp)}</pre>` : ''}
    <details><summary>Advanced</summary><label>API base URL<input data-cfg="baseUrl" value="${esc(c.baseUrl)}"></label><label>PIREPs path<input data-cfg="pirepsPath" value="${esc(c.pirepsPath)}"></label><label>CORS proxy prefix<input data-cfg="proxy" value="${esc(c.proxy)}" placeholder="https://your-proxy.example/?url="></label>
    <p class="muted small">Endpoint paths and field mapping are unverified defaults. Your token stays in this browser only.</p></details></div></div>
  <div><h3>Pilot</h3><div class="card form"><label>Name<input data-pilot="name" value="${esc(S.pilot.name)}"></label><label>Pilot ID<input data-pilot="id" value="${esc(S.pilot.id)}"></label>
    <label>Hours before this logbook<input id="prior" type="number" inputmode="decimal" step="0.1" value="${S.priorHours}"></label>
    <label>CO₂ per kg of fuel (for emissions estimate)<input id="ecof" type="number" inputmode="decimal" step="0.01" value="${S.ecoFactor}"></label></div>
  <h3>Rank thresholds (hours)</h3><div class="card form">${S.ranks.map((r, i) => `<label>${esc(r.name)}<input type="number" inputmode="numeric" data-rank="${i}" value="${r.hours}"></label>`).join('')}<p class="muted small">Defaults are placeholders — set your airline's real requirements.</p></div></div></div>`;
}

/* ---------- sector sheet ---------- */
function sheet(id) {
  const fl = flights(), i = fl.findIndex(f => f.id === id); if (i < 0) return;
  openId = id; const f = fl[i];
  $('#modal-root').innerHTML = `<div class="ov" data-act="close"><div class="sheet" role="dialog" aria-modal="true" aria-label="Sector report"><div class="shTop"><button class="icon" data-nav="${i + 1}" ${i + 1 >= fl.length ? 'disabled' : ''} aria-label="Older sector">${I.left}</button><span class="muted">${i + 1} of ${fl.length}</span><button class="icon" data-nav="${i - 1}" ${i === 0 ? 'disabled' : ''} aria-label="Newer sector">${I.right}</button><span class="sp"></span><button class="icon" data-act="close" aria-label="Close">${I.x}</button></div>${leg(f, false)}${ecoControls(f)}</div></div>`;
  $('.sheet .icon:last-child').focus();
}
const closeSheet = () => { $('#modal-root').innerHTML = ''; openId = null; };

function csv() {
  const h = ['date', 'flightNo', 'dep', 'arr', 'aircraft', 'reg', 'out', 'off', 'on', 'in', 'airMin', 'blockMin', 'landingRate', 'flaps', 'oetOut', 'oetIn'];
  const rows = flights().map(f => [f.date, f.flightNo, f.dep, f.arr, f.aircraft, f.reg, f.out, f.off, f.on, f.in, airMin(f), blockMin(f), f.landingRate, ecoOf(f, S.eco).flap, ecoOf(f, S.eco).oetOut, ecoOf(f, S.eco).oetIn].map(v => `"${v ?? ''}"`).join(','));
  const text = h.join(',') + '\n' + rows.join('\n');
  try { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv' })); a.download = 'indilog.csv'; a.click(); toast('CSV exported'); }
  catch { navigator.clipboard?.writeText(text).then(() => toast('CSV copied to clipboard')).catch(() => toast('Export not available here')); }
}

async function doSync() {
  if (syncing) return; syncing = true; paint();
  try { const r = await fetchPireps(S.cfg); S.flights = r.flights; S.useDemo = false; S.lastSync = Date.now(); rawResp = r.raw; save(); toast(`Synced ${r.count} sectors`); }
  catch (err) { rawResp = String(err.message); toast('Sync failed — ' + err.message.slice(0, 70)); if (tab !== 'setup') location.hash = '#setup'; }
  syncing = false; paint();
}

/* ---------- events ---------- */
document.addEventListener('click', e => {
  const t = e.target.closest('button,a,tr[data-id],[data-act]'); if (!t) return;
  const d = t.dataset;
  if (d.eco) { const [k, v] = d.eco.split(':'), id = openId, f = flights().find(x => x.id === id); if (!f) return; const cur = ecoOf(f, S.eco), o = S.eco[id] = { ...(S.eco[id] || {}) };
    if (k === 'flap') o.flap = cur.flap === v ? null : v; else o[k] = !cur[k]; save(); paint(); return sheet(id); }
  if (d.id) return sheet(d.id);
  if (d.nav !== undefined) return sheet(flights()[+d.nav]?.id);
  if (d.chip) { chip = d.chip; document.querySelectorAll('[data-chip]').forEach(b => b.classList.toggle('on', b.dataset.chip === chip)); return logRows(); }
  if (d.sort) { sort = { k: d.sort, dir: sort.k === d.sort ? -sort.dir : (d.sort === 'date' ? -1 : 1) }; return logRows(); }
  if (d.act === 'close') { if (e.target === t || t.matches('button')) closeSheet(); return; }
  if (d.act === 'csv') return csv();
  if (d.act === 'sync' || t.id === 'hdrSync') return doSync();
  if (d.act === 'hideBanner') { S.hideBanner = true; save(); return paint(); }
  if (d.act === 'clear') { filter = ''; chip = 'all'; return paint(); }
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && openId) closeSheet();
  if (openId && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { const fl = flights(), i = fl.findIndex(f => f.id === openId), j = i + (e.key === 'ArrowLeft' ? 1 : -1); if (fl[j]) sheet(fl[j].id); }
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('tr[data-id]')) { e.preventDefault(); sheet(e.target.dataset.id); }
});
document.addEventListener('input', e => {
  const t = e.target;
  if (t.id === 'q') { filter = t.value; return logRows(); }
  if (t.dataset.cfg) S.cfg[t.dataset.cfg] = t.value.trim();
  if (t.dataset.pilot) S.pilot[t.dataset.pilot] = t.value;
  if (t.dataset.rank) S.ranks[+t.dataset.rank].hours = Number(t.value) || 0;
  if (t.id === 'prior') S.priorHours = Number(t.value) || 0;
  if (t.id === 'ecof') S.ecoFactor = Number(t.value) || 3.16;
  save();
});
document.addEventListener('change', e => { if (e.target.id === 'demo') { S.useDemo = e.target.checked; save(); paint(); } if (e.target.dataset.cfg === 'token') paint(); });
addEventListener('hashchange', () => { const h = location.hash.slice(1); if (ROUTES[h] && h !== tab) { tab = h; closeSheet(); paint(); $('#page').scrollTop = 0; } });
shell();
