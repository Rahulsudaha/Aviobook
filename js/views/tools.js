import { $, $$, icon, esc, toast } from '../util.js';
import { S } from '../state.js';
import { calcView } from './misc.js';

const TABS = [['grf', 'GRF DECODER'], ['motne', 'MOTNE DECODER'], ['hot', 'HOLDOVER TIME'], ['calc', 'CALCULATORS']];
export function toolsView(host, ctx) {
  const t = S.toolTab || 'grf';
  host.innerHTML = `<div style="flex:1;min-height:0;display:flex;flex-direction:column"><div class="tl-tabs">${TABS.map(([k, l]) => `<button data-t="${k}" class="${t === k ? 'on' : ''}">${l}</button>`).join('')}</div><div class="page" id="tp"></div></div>`;
  $$('.tl-tabs button', host).forEach(b => b.onclick = () => { S.toolTab = b.dataset.t; toolsView(host, ctx); });
  const p = $('#tp', host);
  ({ grf, motne, hot, calc: () => { p.className = 'page nopad'; calcView(p); } })[t](p);
}

/* ---- GRF (ICAO Global Reporting Format) runway condition decoder ---- */
const BRAKE = { 6: 'DRY', 5: 'GOOD', 4: 'GOOD TO MEDIUM', 3: 'MEDIUM', 2: 'MEDIUM TO POOR', 1: 'POOR', 0: 'NIL' };
const COV = { 100: '76-100%', 75: '51-75%', 50: '26-50%', 25: '11-25%', 10: '≤10%', NR: 'NOT REPORTED' };
function grfDecode(txt) {
  const tk = txt.trim().toUpperCase().split(/\s+/); const i = tk.findIndex(x => /^\d{2}[LCR]?$/.test(x)); if (i < 0) return null;
  const tri = x => (x || '').split('/'); const rcc = tri(tk[i + 1]), cov = tri(tk[i + 2]), dep = tri(tk[i + 3]), typ = tri(tk[i + 4]);
  if (rcc.length < 3) return null;
  return { icao: /^[A-Z]{4}$/.test(tk[0]) ? tk[0] : '', time: /^\d{8}$/.test(tk[1]) ? `${tk[1].slice(0, 2)}/${tk[1].slice(2, 4)} ${tk[1].slice(4, 6)}:${tk[1].slice(6)}Z` : '', rwy: tk[i], rest: tk.slice(i + 5).join(' '), thirds: [0, 1, 2].map(k => ({ rcc: rcc[k], cov: cov[k], dep: dep[k], typ: typ[k] })) };
}
function grf(p) {
  const sample = S.grfText ?? 'EBLG 11300120 04L 5/5/2 75/50/100 NR/06/06 WET/SLUSH/SLUSH RWY 04L SNOW BANK LR20 FM CL. TWY B POOR.';
  p.innerHTML = `<div class="hdr-row"><b style="font-size:20px">SNOWTAM</b><span class="sp"></span><button class="btn o" id="cl">${icon('trash')}CLEAR</button></div><div class="grf"><div><div class="lbl">Paste GRF / SNOWTAM text</div><textarea id="gt" class="raw" style="width:100%;min-height:230px;border:0;color:#fff" data-kb="atc">${esc(sample)}</textarea></div><div id="go"></div></div>`;
  const run = () => { S.grfText = $('#gt', p).value; const d = grfDecode(S.grfText); $('#go', p).innerHTML = d ? `<div style="font-size:18px;margin-bottom:6px">Runway surface condition <span class="muted" style="font-size:11px">${esc(d.icao)} ${esc(d.time)}</span></div>${d.thirds.map((t, i) => `<div class="rwd"><div class="bar">${i === 1 ? esc(d.rwy) : ''}</div><div class="g"><div><div class="l">Type</div>${esc(t.typ || '—')}</div><div><div class="l">Coverage</div>${COV[t.cov] || (t.cov ? t.cov + '%' : '—')}</div><div><div class="l">Depth</div>${/^\d+$/.test(t.dep || '') ? t.dep + ' MM' : 'NOT REPORTED'}</div><div><div class="l">RCC / Forecasted braking</div>${esc(t.rcc)} — ${BRAKE[+t.rcc] ?? '—'}</div></div></div>`).join('')}${d.rest ? `<div class="muted" style="font-size:11px;margin-top:8px">${esc(d.rest)}</div>` : ''}` : '<div class="empty-msg">Could not read the report. Expected: <code>ICAO MMDDhhmm RWY RCC/RCC/RCC cov/cov/cov depth/depth/depth type/type/type</code></div>'; };
  $('#gt', p).oninput = run; $('#cl', p).onclick = () => { S.grfText = ''; grf(p); }; run();
}

/* ---- MOTNE: runway-state group (METAR) decoder ---- */
const DEP = ['CLEAR AND DRY', 'DAMP', 'WET / WATER PATCHES', 'RIME / FROST (<1 mm)', 'DRY SNOW', 'WET SNOW', 'SLUSH', 'ICE', 'COMPACTED / ROLLED SNOW', 'FROZEN RUTS / RIDGES'];
const EXT = { 1: '10% OR LESS', 2: '11-25%', 5: '26-50%', 9: '51-100%' };
const depth = s => s === '//' ? 'NOT REPORTED' : s === '00' ? 'LESS THAN 1 MM' : +s <= 90 ? `${+s} MM` : ({ 92: '10 CM', 93: '15 CM', 94: '20 CM', 95: '25 CM', 96: '30 CM', 97: '35 CM', 98: '40 CM OR MORE', 99: 'RUNWAY NOT OPERATIONAL' })[s] || s;
const fric = s => s === '//' ? 'NOT REPORTED' : +s < 91 ? `COEFFICIENT 0.${s}` : ({ 91: 'BRAKING POOR', 92: 'MEDIUM/POOR', 93: 'MEDIUM', 94: 'MEDIUM/GOOD', 95: 'GOOD', 99: 'UNRELIABLE / NOT MEASURABLE' })[s] || s;
function motne(p) {
  const sample = S.motneText ?? 'EBLG 301320Z 28010KT 9999 SCT025 M02/M04 Q1021 R04L/629293 R22R/CLRD// NOSIG';
  p.innerHTML = `<div class="hdr-row"><b style="font-size:20px">MOTNE runway state</b></div><div class="lbl">Paste METAR / SNOWTAM group text</div><textarea id="mt" class="raw" style="width:100%;min-height:90px;border:0;color:#fff;background:#1d4d6b;padding:10px;font:600 12px var(--mono)" data-kb="atc">${esc(sample)}</textarea><div id="mo" style="margin-top:12px"></div>`;
  const run = () => { S.motneText = $('#mt', p).value; const out = []; S.motneText.toUpperCase().split(/\s+/).forEach(t => { let m;
    if (/^(R\/)?SNOCLO$/.test(t)) out.push(`<div class="rwd" style="grid-template-columns:1fr"><div class="g" style="grid-template-columns:1fr"><div><div class="l">${t}</div>AERODROME CLOSED DUE TO SNOW</div></div></div>`);
    else if ((m = t.match(/^R?(\d{2}[LCR]?|88|99)\/(CLRD|[\d/]{6})(\/\/)?$/))) { const r = m[1], g = m[2]; if (g.startsWith('CLRD')) out.push(`<div class="rwd"><div class="bar">${r}</div><div class="g" style="grid-template-columns:1fr"><div><div class="l">Contamination</div>CLEARED — NO LONGER CONTAMINATED${g.length > 4 ? ' · ' + fric(g.slice(4, 6)) : ''}</div></div></div>`); else out.push(`<div class="rwd"><div class="bar">${r === '88' ? 'ALL' : r}</div><div class="g"><div><div class="l">Deposit</div>${g[0] === '/' ? 'NOT REPORTED' : DEP[+g[0]]}</div><div><div class="l">Extent</div>${g[1] === '/' ? 'NOT REPORTED' : EXT[g[1]] || g[1]}</div><div><div class="l">Depth</div>${depth(g.slice(2, 4))}</div><div><div class="l">Friction / braking</div>${fric(g.slice(4, 6))}</div></div></div>`); } });
    $('#mo', p).innerHTML = out.join('') || '<div class="empty-msg">No runway-state group found (e.g. <code>R04L/629293</code> or <code>R22R/CLRD//</code>).</div>'; };
  $('#mt', p).oninput = run; run();
}

/* ---- Holdover time: table-driven from config/holdover.json (you supply the official figures) ---- */
let hot_ = null;
async function hotData() { if (hot_) return hot_; try { const r = await fetch('config/holdover.json', { cache: 'no-cache' }); hot_ = r.ok ? await r.json() : { fluids: [] }; } catch { hot_ = { fluids: [] }; } return hot_; }
function hot(p) {
  hotData().then(d => {
    if (!d.fluids.length) { p.innerHTML = '<div class="empty-msg">Add the official holdover tables to <code>config/holdover.json</code>.</div>'; return; }
    const fl = S.hotFluid || d.fluids[0].name, F = d.fluids.find(x => x.name === fl) || d.fluids[0], oat = S.hotOat ?? 0;
    const rows = F.rows.filter(r => oat >= r.min && oat <= r.max);
    p.innerHTML = `<div class="hdr-row"><b style="font-size:20px">Holdover time</b></div><div class="card" style="background:#9a6b2f;font-size:11px;font-weight:700">${esc(d.note || '')}</div>
      <div class="row" style="margin:12px 0"><div><div class="lbl">Fluid</div><select id="fl" class="cell left" style="width:230px">${d.fluids.map(f => `<option ${f.name === F.name ? 'selected' : ''}>${esc(f.name)}</option>`).join('')}</select></div><div><div class="lbl">OAT (°C)</div><input id="ot" class="cell left" style="width:110px" value="${oat}" inputmode="decimal" data-kb="num"></div></div>
      ${rows.length ? `<table class="tab2"><thead><tr><th>Condition</th><th>Holdover (min)</th></tr></thead><tbody>${rows.map(r => `<tr><td>${esc(r.cond)}</td><td><b>${esc(r.time)}</b></td></tr>`).join('')}</tbody></table>` : '<div class="empty-msg">No entry for this OAT.</div>'}`;
    $('#fl', p).onchange = e => { S.hotFluid = e.target.value; hot(p); }; $('#ot', p).oninput = e => { S.hotOat = +e.target.value || 0; clearTimeout(S.hotT); S.hotT = setTimeout(() => { const pos = 0; hot(p); const i = $('#ot', p); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }, 400); };
  });
}
