import { DEFAULT_RANKS, rankProgress } from './ranks.js';
import { demoFlights } from './demo.js';
import { DEFAULT_CFG, fetchPireps } from './vamsys.js';

const LS = 'indilog.v1';
const S = Object.assign({ flights: [], cfg: { ...DEFAULT_CFG }, ranks: DEFAULT_RANKS, priorHours: 0, pilot: { name: 'Pilot', id: '' }, useDemo: true, lastSync: null }, JSON.parse(localStorage.getItem(LS) || '{}'));
const save = () => localStorage.setItem(LS, JSON.stringify(S));
let tab = 'dash', filter = '', selected = null, rawResp = '';

const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const ms = t => (t ? new Date(t).getTime() : NaN);
const hm = m => (m == null || !isFinite(m)) ? '—' : `${Math.floor(m / 60)}:${String(Math.round(m % 60)).padStart(2, '0')}`;
const hhmm = t => t ? new Date(t).toISOString().slice(11, 16) + 'Z' : '—';
const dmy = t => t ? new Date(t).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '—';
const airMin = f => isFinite(ms(f.on) - ms(f.off)) ? (ms(f.on) - ms(f.off)) / 6e4 : f.flightMinOverride;
const blockMin = f => isFinite(ms(f.in) - ms(f.out)) ? (ms(f.in) - ms(f.out)) / 6e4 : f.flightMinOverride;
const lrClass = r => r == null ? '' : r <= -600 ? 'bad' : r <= -400 ? 'warn' : 'good';
const lrLabel = r => r == null ? '' : r <= -600 ? 'Hard' : r <= -400 ? 'Firm' : r >= -150 ? 'Smooth' : 'Good';

const flights = () => (S.useDemo ? demoFlights() : S.flights).slice().sort((a, b) => ms(b.out || b.date) - ms(a.out || a.date));
function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('on'); setTimeout(() => t.classList.remove('on'), 3200); }

function totals(fl) {
  const block = fl.reduce((a, f) => a + (blockMin(f) || 0), 0) / 60;
  const air = fl.reduce((a, f) => a + (airMin(f) || 0), 0) / 60;
  const lr = fl.map(f => f.landingRate).filter(x => x != null);
  return { block, air, n: fl.length, avgLr: lr.length ? Math.round(lr.reduce((a, b) => a + b, 0) / lr.length) : null, best: lr.length ? Math.max(...lr) : null };
}

const NAV = [['dash', 'Dashboard'], ['log', 'Logbook'], ['stats', 'Stats'], ['set', 'Settings']];

function render() {
  const fl = flights(), T = totals(fl);
  const total = T.block + Number(S.priorHours || 0);
  $('#app').innerHTML = `
  <aside class="side"><div class="logo"><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="48" fill="url(#lg)"/><defs><linearGradient id="lg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7ea6ff"/><stop offset="1" stop-color="#1f3a8a"/></linearGradient></defs><path d="M24 58 L76 36 L65 62 L52 57 L45 70 L41 55 Z" fill="#fff"/></svg><b>INDILOG</b><small>Pilot Logbook</small></div>
  <nav>${NAV.map(([k, n]) => `<button data-tab="${k}" class="${tab === k ? 'on' : ''}">${n}</button>`).join('')}</nav>
  <div class="src">${S.useDemo ? '<span class="pill amber">DEMO DATA</span>' : `<span class="pill green">VAMSYS</span><small>${S.lastSync ? 'Synced ' + new Date(S.lastSync).toLocaleString() : 'Not synced'}</small>`}</div></aside>
  <main><header><h1>${NAV.find(n => n[0] === tab)[1]}</h1><div class="who">${esc(S.pilot.name)} ${S.pilot.id ? '· ' + esc(S.pilot.id) : ''}</div></header>
  <section class="page">${({ dash: () => dash(fl, T, total), log: () => logbook(fl), stats: () => stats(fl), set: settings })[tab]()}</section></main>`;
}

function leg(f) {
  if (!f) return '<div class="card muted">No flights yet. Connect VAMSYS in Settings or use demo data.</div>';
  const a = airMin(f), b = blockMin(f);
  const cell = (l, v, c = '') => `<div class="cell"><div class="lbl">${l}</div><div class="v ${c}">${v}</div></div>`;
  return `<div class="card"><div class="legHead"><div><div class="rt">${esc(f.dep)} <span>→</span> ${esc(f.arr)}</div><div class="muted">${esc(f.flightNo)} · ${esc(f.aircraft)} ${esc(f.reg)} · ${dmy(f.out || f.date)}</div></div>
    <div class="lr ${lrClass(f.landingRate)}"><div class="lbl">Landing rate</div><div class="big">${f.landingRate ?? '—'}<small> fpm</small></div><div class="tag">${lrLabel(f.landingRate)}</div></div></div>
    <div class="grid4">${cell('Out (off block)', hhmm(f.out))}${cell('Off (takeoff)', hhmm(f.off))}${cell('On (landing)', hhmm(f.on))}${cell('In (on block)', hhmm(f.in))}
    ${cell('Flight time', hm(a))}${cell('Block time', hm(b))}${cell('Distance', f.distNm ? f.distNm + ' nm' : '—')}${cell('Fuel used', f.fuelKg ? f.fuelKg + ' kg' : '—')}</div></div>`;
}

function dash(fl, T, total) {
  const P = rankProgress(total, S.ranks);
  const last5 = fl.slice(1, 6);
  return `<div class="two"><div>
    <h3>Last leg report</h3>${leg(fl[0])}
    <h3>Previous sectors</h3><div class="card nopad"><table><thead><tr><th>Date</th><th>Sector</th><th>Out</th><th>In</th><th>Block</th><th>LR</th></tr></thead><tbody>
    ${last5.map(f => `<tr data-id="${esc(f.id)}"><td>${dmy(f.out || f.date)}</td><td><b>${esc(f.dep)}–${esc(f.arr)}</b></td><td>${hhmm(f.out)}</td><td>${hhmm(f.in)}</td><td>${hm(blockMin(f))}</td><td class="${lrClass(f.landingRate)}">${f.landingRate ?? '—'}</td></tr>`).join('') || '<tr><td colspan=6 class="muted">No earlier sectors</td></tr>'}</tbody></table></div></div>
  <div><h3>Career progress</h3><div class="card"><div class="lbl">Current rank</div><div class="rank">${esc(P.cur.name)}</div>
    <div class="bar"><i style="width:${P.pct.toFixed(1)}%"></i></div>
    ${P.next ? `<div class="togo"><b>${P.remaining.toFixed(1)} h</b> to go for <b>${esc(P.next.name)}</b><div class="muted">${total.toFixed(1)} / ${P.next.hours} h · ${P.pct.toFixed(0)}%</div></div>` : '<div class="togo"><b>Top rank reached</b></div>'}</div>
    <div class="grid2"><div class="card stat"><div class="lbl">Total hours</div><div class="big2">${total.toFixed(1)}</div></div><div class="card stat"><div class="lbl">Sectors</div><div class="big2">${T.n}</div></div>
    <div class="card stat"><div class="lbl">Avg landing rate</div><div class="big2 ${lrClass(T.avgLr)}">${T.avgLr ?? '—'}</div></div><div class="card stat"><div class="lbl">Best landing</div><div class="big2 good">${T.best ?? '—'}</div></div></div></div></div>`;
}

function logbook(fl) {
  const q = filter.toLowerCase();
  const rows = fl.filter(f => !q || [f.dep, f.arr, f.flightNo, f.aircraft, f.reg].join(' ').toLowerCase().includes(q));
  const T = totals(rows);
  return `<div class="tools"><input id="q" placeholder="Filter by airport, flight no, aircraft…" value="${esc(filter)}"><button class="btn" id="csv">Export CSV</button></div>
  <div class="card nopad scroll"><table><thead><tr><th>Date</th><th>Flight</th><th>From</th><th>To</th><th>Type</th><th>Reg</th><th>Out</th><th>Off</th><th>On</th><th>In</th><th>Air</th><th>Block</th><th>LR (fpm)</th></tr></thead><tbody>
  ${rows.map(f => `<tr data-id="${esc(f.id)}"><td>${dmy(f.out || f.date)}</td><td>${esc(f.flightNo)}</td><td>${esc(f.dep)}</td><td>${esc(f.arr)}</td><td>${esc(f.aircraft)}</td><td>${esc(f.reg)}</td><td>${hhmm(f.out)}</td><td>${hhmm(f.off)}</td><td>${hhmm(f.on)}</td><td>${hhmm(f.in)}</td><td>${hm(airMin(f))}</td><td>${hm(blockMin(f))}</td><td class="${lrClass(f.landingRate)}">${f.landingRate ?? '—'}</td></tr>`).join('')}
  </tbody><tfoot><tr><td colspan=10>Totals · ${T.n} sectors</td><td>${hm(T.air * 60)}</td><td>${hm(T.block * 60)}</td><td>${T.avgLr ?? '—'}</td></tr></tfoot></table></div>`;
}

function stats(fl) {
  const byM = {}; fl.forEach(f => { const k = (f.out || f.date || '').slice(0, 7); if (k) byM[k] = (byM[k] || 0) + (blockMin(f) || 0) / 60; });
  const keys = Object.keys(byM).sort().slice(-12), max = Math.max(1, ...keys.map(k => byM[k]));
  const lrs = fl.slice(0, 20).reverse().map(f => f.landingRate).filter(x => x != null);
  const pts = lrs.map((v, i) => `${(i / Math.max(1, lrs.length - 1)) * 300},${60 - Math.min(60, Math.abs(v) / 700 * 60)}`).join(' ');
  const last30 = fl.filter(f => ms(f.out) > Date.now() - 30 * 864e5).reduce((a, f) => a + (blockMin(f) || 0), 0) / 60;
  const total = totals(fl).block + Number(S.priorHours || 0), P = rankProgress(total, S.ranks);
  const eta = P.next && last30 > 0 ? Math.ceil(P.remaining / (last30 / 30)) : null;
  return `<div class="two"><div><h3>Hours per month</h3><div class="card"><div class="bars">${keys.map(k => `<div><i style="height:${byM[k] / max * 100}%"></i><b>${byM[k].toFixed(0)}</b><small>${k.slice(5)}</small></div>`).join('') || '<span class="muted">No data</span>'}</div></div></div>
  <div><h3>Landing rate trend (last 20)</h3><div class="card"><svg viewBox="0 0 300 64" class="spark"><line x1="0" y1="${60 - 600 / 700 * 60}" x2="300" y2="${60 - 600 / 700 * 60}" stroke="#e5253d" stroke-dasharray="3"/><polyline fill="none" stroke="#1f3a8a" stroke-width="2" points="${pts}"/></svg><div class="muted">Red line = 600 fpm (hard landing)</div></div>
  <h3>Pace</h3><div class="card"><div class="lbl">Last 30 days</div><div class="big2">${last30.toFixed(1)} h</div>${eta != null ? `<div class="muted">At this pace: ~${eta} days to ${esc(P.next.name)}</div>` : ''}</div></div></div>`;
}

function settings() {
  const c = S.cfg;
  return `<div class="two"><div><h3>VAMSYS connection</h3><div class="card form">
    <label>API base URL<input data-cfg="baseUrl" value="${esc(c.baseUrl)}"></label><label>PIREPs path<input data-cfg="pirepsPath" value="${esc(c.pirepsPath)}"></label>
    <label>API token<input data-cfg="token" type="password" value="${esc(c.token)}" placeholder="Paste your VAMSYS pilot API token"></label>
    <label>CORS proxy prefix (optional)<input data-cfg="proxy" value="${esc(c.proxy)}" placeholder="https://your-proxy.example/?url="></label>
    <div class="row"><button class="btn primary" id="sync">Sync from VAMSYS</button><label class="chk"><input type="checkbox" id="demo" ${S.useDemo ? 'checked' : ''}> Use demo data</label></div>
    <p class="muted small">Endpoint paths and field mapping are unverified defaults — adjust them to your VAMSYS API docs. The token stays in this browser only.</p>${rawResp ? `<pre>${esc(rawResp)}</pre>` : ''}</div></div>
  <div><h3>Pilot</h3><div class="card form"><label>Name<input data-pilot="name" value="${esc(S.pilot.name)}"></label><label>Pilot ID<input data-pilot="id" value="${esc(S.pilot.id)}"></label>
    <label>Hours before this logbook (added to total)<input id="prior" type="number" step="0.1" value="${S.priorHours}"></label></div>
  <h3>Rank thresholds (hours)</h3><div class="card form">${S.ranks.map((r, i) => `<label>${esc(r.name)}<input type="number" data-rank="${i}" value="${r.hours}"></label>`).join('')}<p class="muted small">Defaults are placeholders — set your airline's real hour requirements.</p></div></div></div>`;
}

function modal(f) {
  $('#modal-root').innerHTML = `<div class="ov"><div class="sheet"><button class="x" id="close">✕</button><h3>Sector report</h3>${leg(f)}</div></div>`;
  $('#close').onclick = () => $('#modal-root').innerHTML = '';
}

function csv() {
  const h = ['date', 'flightNo', 'dep', 'arr', 'aircraft', 'reg', 'out', 'off', 'on', 'in', 'airMin', 'blockMin', 'landingRate'];
  const rows = flights().map(f => [f.date, f.flightNo, f.dep, f.arr, f.aircraft, f.reg, f.out, f.off, f.on, f.in, airMin(f), blockMin(f), f.landingRate].map(v => `"${v ?? ''}"`).join(','));
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([h.join(',') + '\n' + rows.join('\n')], { type: 'text/csv' })); a.download = 'indilog.csv'; a.click();
}

document.addEventListener('click', async e => {
  const t = e.target;
  if (t.dataset.tab) { tab = t.dataset.tab; render(); return; }
  const tr = t.closest('tr[data-id]'); if (tr) { modal(flights().find(f => f.id === tr.dataset.id)); return; }
  if (t.id === 'csv') csv();
  if (t.id === 'sync') {
    t.disabled = true; t.textContent = 'Syncing…';
    try { const r = await fetchPireps(S.cfg); S.flights = r.flights; S.useDemo = false; S.lastSync = Date.now(); rawResp = r.raw; save(); toast(`Synced ${r.count} sectors`); }
    catch (err) { rawResp = String(err.message); toast('Sync failed: ' + err.message.slice(0, 80)); }
    render();
  }
});
document.addEventListener('input', e => {
  const t = e.target;
  if (t.id === 'q') { filter = t.value; const p = t.selectionStart; render(); const q = $('#q'); q.focus(); q.setSelectionRange(p, p); return; }
  if (t.dataset.cfg) S.cfg[t.dataset.cfg] = t.value;
  if (t.dataset.pilot) S.pilot[t.dataset.pilot] = t.value;
  if (t.dataset.rank) S.ranks[+t.dataset.rank].hours = Number(t.value) || 0;
  if (t.id === 'prior') S.priorHours = Number(t.value) || 0;
  save();
});
document.addEventListener('change', e => { if (e.target.id === 'demo') { S.useDemo = e.target.checked; save(); render(); } });
render();
