import { $, $$, icon, esc, hm, dm, dmy, dur, durDot, int, num, toast, modal, pad } from '../util.js';
import { S, active, ud, save } from '../state.js';
import { sideNav, subNavM, wire } from './briefing.js';
import { ofpBanner, signDialog, noFlight } from './common.js';
import { idbPut, idbGet, idbDel } from './idb.js';
import { colorize, formatTaf, ageMin, ageTxt } from '../wx.js';
import { ofpText } from '../ofpdoc.js';
import { openDoc } from './docs.js';

const SUBS = [['fuel', 'Fuel and Weights'], ['navlog', 'Navlog'], ['journey', 'Journey Log'], ['extra', 'Extra Info']];
export function ofpView(host, ctx) {
  const f = active(); const sub = ctx.sub || 'fuel';
  if (!f) { host.innerHTML = `<div class="page">${noFlight()}</div>`; return; }
  host.innerHTML = sideNav(SUBS, sub) + `<div style="flex:1;min-width:0;display:flex;flex-direction:column">${subNavM(SUBS, sub)}<div class="page" id="pg"></div></div>`;
  wire(host, ctx.setSub);
  ({ fuel, navlog, journey, extra })[sub]($('#pg', host), f, ctx);
}
const fitBar = (f, ctx) => ud().signed ? '' : `<div class="banner">${icon('warn')}FIT FOR DUTY<span class="sp"></span><button class="sg" id="sign">SIGN</button></div>`;
const wsign = (pg, ctx) => $('#sign', pg)?.addEventListener('click', () => signDialog(ctx.redraw));

/* ---------- calculations ---------- */
export function calc(f, zfw, block, ad = 0) {
  const F = f.fuel, W = f.weights, min = F.trip + F.cont + F.altn + F.fin + F.etops + ad;
  const to = block - F.taxi, extra = to - min, tow = zfw + to, lw = tow - F.trip;
  const u = [['MTOW', W.mtow - tow], ['MLW', W.mldw - lw], ['MZFW', W.mzfw - zfw]].sort((a, b) => a[1] - b[1])[0];
  return { min, to, extra, tow, lw, ldgFuel: to - F.trip, rmpw: zfw + block, under: u[1], limit: u[0].replace(/^M/, '') === 'ZFW' ? 'ZFW' : u[0].replace(/^M/, '') };
}
const T = (s) => s ? dur(s) : '00:00';

/* ---------- FUEL & WEIGHTS ---------- */
function fuel(pg, f, ctx) {
  const u = ud(); const rv = u.rev; const W = f.weights, F = f.fuel, t = f.times;
  const plnd = calc(f, W.zfw, F.ramp), has = k => rv[k] !== undefined && rv[k] !== '';
  const selA = u.altSel || 0, ad = f.alts.length ? (f.alts[selA]?.burn || 0) - f.alts[0].burn : 0;
  const bz = has('zfw') ? num(rv.zfw) : W.zfw, bb = has('block') ? num(rv.block) : F.ramp, rvd = calc(f, bz, bb, ad);
  const act = u.wb || {}; const A = k => act[k] ? int(act[k]) : '';
  const imp = (act.zfw || act.dow) ? 'IMPORTED VALUES FROM W&B' : 'WEIGHTS FROM OFP';
  const alt1 = f.alts[0];
  const R = (lb, p, r, ti, o = {}) => `<tr class="${o.cls || ''}"><td>${lb}${o.sub ? `<small>${o.sub}</small>` : ''}</td><td class="dim">${p ?? ''}</td><td>${r ?? ''}</td><td class="tm">${ti ?? ''}</td></tr>`;
  const inp = (k, v) => `<input class="cell" data-rev="${k}" inputmode="numeric" value="${has(k) ? esc(rv[k]) : ''}" placeholder="" data-kb="num">`;
  const row2 = (lb, p, rvd_, a, mx, o = {}) => `<tr><td>${lb}</td><td class="dim">${p}</td><td>${o.input || rvd_}</td><td class="pu">${a ?? ''}</td><td class="mx">${mx ?? ''}</td></tr>`;
  const rsvRule = f.contRule ? `<small>${esc(f.contRule).slice(0, 36)}…</small>` : '';
  const accB = ofpBanner(f);
  pg.innerHTML = `${fitBar(f, ctx)}${accB}
  <div class="toolrow" style="justify-content:space-between"><div class="sub-note">${imp}<br><span style="color:#d3e5f0">ALL WEIGHTS IN KG</span></div>
    <div class="row"><button class="btn sq" id="dv">${icon('devices')}</button><button class="btn" id="clr">${icon('eraser')}CLEAR<br>REVISIONS</button><button class="btn" id="va">${icon('eye')}${f.alts.length > 1 ? 'CHANGE<br>ALTERNATES' : 'VIEW<br>ALTERNATES'}</button><button class="btn pri" id="acc">${icon('check')}${u.accepted ? 'OFP RLS<br>ACCEPTED' : 'ACCEPT<br>OFP RLS'}</button></div></div>
  ${u.reason ? `<div class="card" style="font-size:12px"><div class="lbl">Reason for revision</div>${esc(u.reason)}</div>` : ''}
  <div class="twocol"><div><h3 class="sub">Fuel</h3><table class="tbl" id="ft"><thead><tr><th></th><th>PLND (KG)</th><th>RVSD (KG)</th><th>TIME</th></tr></thead><tbody>
    ${R('TRIP FUEL', F.trip, '', T(t.ete))}
    ${R('RTE RSV', F.cont, '', T(t.contT), { sub: esc(f.contRule).slice(0, 34) })}
    ${R('ALTN 1', F.altn, '', T(f.alts[0]?.ete), { sub: esc(f.alts[0]?.icao || '') })}
    ${R('FINAL FUEL', F.fin, '', T(t.resT))}
    ${F.etops ? R('DISPATCH FUEL', F.etops, '', T(t.etopsT)) : ''}
    ${R('MIN FUEL REQD', plnd.min, `<span id="v-min">${rvd.min}</span>`, dur(t.ete + t.contT + t.resT + (f.alts[0]?.ete || 0)))}
    ${R('EXTRA FUEL (DELAY/HOLD)', plnd.extra, `<span id="v-extra">${rvd.extra}</span>`, dur(t.extraT))}
    ${R('TO FUEL', plnd.to, `<span id="v-to">${rvd.to}</span>`, dur(F.ff ? plnd.to / F.ff * 3600 : 0))}
    ${R('TAXI', F.taxi, '', `(${dur(t.taxiOut)})`)}
    <tr class="sel"><td>BLOCK</td><td class="dim">${F.ramp}</td><td>${inp('block')}</td><td class="tm" id="v-bt">${dur(F.ff ? bb / F.ff * 3600 : 0)}</td></tr>
    ${R('LDG', F.ldg, `<span id="v-ldg">${rvd.ldgFuel}</span>`, '( - )')}
  </tbody></table></div>
  <div><h3 class="sub">Weights</h3><table class="tbl"><thead><tr><th></th><th>PLND (KG)</th><th>RVSD (KG)</th><th>ACT (KG)</th><th>MAX (KG)</th></tr></thead><tbody>
    ${row2('DOW', W.oew, '', A('dow'))}${row2('PAYLOAD', W.payload, '', A('payload'))}
    <tr><td>ZFW</td><td class="dim">${W.zfw}</td><td>${inp('zfw')}</td><td class="pu">${A('zfw')}</td><td class="mx">${W.mzfw}</td></tr>
    ${row2('BLOCK FUEL', F.ramp, '')}${row2('RMPW', plnd.rmpw, `<span id="v-rmpw">${rvd.rmpw}</span>`)}${row2('TAXI', F.taxi, '')}
    ${row2('TOW', plnd.tow, `<span id="v-tow">${rvd.tow}</span>`, A('tow'), W.mtow)}${row2('TRIP FUEL', F.trip, '')}
    ${row2('LW', plnd.lw, `<span id="v-lw">${rvd.lw}</span>`, A('lw'), W.mldw)}${row2('LDG FUEL', plnd.ldgFuel, `<span id="v-ldgf">${rvd.ldgFuel}</span>`)}
    ${row2('UNDERLOAD', plnd.under, `<span id="v-un">${rvd.under}</span>`, act.zfw ? W.mzfw - num(act.zfw) : '')}${row2('LIMITED BY', plnd.limit, `<span id="v-lim">${rvd.limit}</span>`, '', '')}
  </tbody></table></div></div>
  <h4 class="cap">Alternate summary</h4><div class="pre">${altSummary(f)}</div>
  <h4 class="cap">Supplemental fuel data</h4><div class="pre">${supp(f)}</div>`;
  wsign(pg, ctx);
  const upd = () => {
    const z = has('zfw') ? num(rv.zfw) : W.zfw, b = has('block') ? num(rv.block) : F.ramp, c = calc(f, z, b, ad);
    const set = (id, v) => { const e = $('#' + id, pg); if (e) e.textContent = v; };
    set('v-min', c.min); set('v-extra', c.extra); set('v-to', c.to); set('v-ldg', c.ldgFuel); set('v-rmpw', c.rmpw); set('v-tow', c.tow); set('v-lw', c.lw); set('v-ldgf', c.ldgFuel); set('v-un', c.under); set('v-lim', c.limit);
    set('v-bt', dur(F.ff ? b / F.ff * 3600 : 0));
  };
  $$('[data-rev]', pg).forEach(i => i.oninput = () => { rv[i.dataset.rev] = i.value.replace(/\D/g, ''); u.accepted = false; save(); upd(); });
  $('#clr', pg).onclick = () => { u.rev = {}; u.accepted = false; save(); ctx.redraw(); };
  $('#acc', pg).onclick = () => acceptDialog(f, u, bz, bb, rvd, ctx);
  $('#dv', pg).onclick = () => toast('Single device — no sync partner');
  $('#va', pg).onclick = () => f.alts.length > 1 ? changeAlts(f, u, ctx) : viewAlternates(f);
}
function altSummary(f) {
  if (!f.alts.length) return 'NO ALTERNATE';
  const h = 'DEST ALTN  DIST   TIME   FUEL   MDF    FL    W/C\n';
  return h + f.alts.map(a => `${a.icao.padEnd(10)} ${String(a.gcd).padEnd(6)} ${durDot(a.ete).padEnd(6)} ${String(a.burn).padEnd(6)} ${String(a.burn + f.fuel.fin).padEnd(6)} ${String(Math.round(a.cruiseAlt / 100)).padEnd(5)} ${a.wc < 0 ? 'M' : 'P'}${pad(a.wc, 3)}`).join('\n')
    + (f.toAltn ? `\n\nTAKE-OFF ALTN ${f.toAltn.icao} DIST ${f.toAltn.gcd} TIME ${durDot(f.toAltn.ete)} FUEL ${f.toAltn.burn}` : '');
}
function supp(f) {
  const m = fullText(f).match(/WEIGHT AND LEVEL VARIATION ANALYSIS[\s\S]*?(?=\n\s*\n\s*\n|$)/i);
  const mdf = f.alts[0] ? `<<MIN DIVERSION FUEL>>\n${f.alts[0].icao} ${f.alts[0].burn + f.fuel.fin}\n\n` : '';
  const imp = f.impacts ? `\n\n<<COST INDEX IMPACT>>\n` + ['higher_ci', 'lower_ci'].map(k => f.impacts[k] ? `CI ${f.impacts[k].cost_index}: TRIP ${f.impacts[k].enroute_burn} (${f.impacts[k].burn_difference > 0 ? '+' : ''}${f.impacts[k].burn_difference}) TIME ${dur(f.impacts[k].time_enroute)}` : '').filter(Boolean).join('\n') : '';
  return mdf + (m ? '<<' + esc(m[0].replace(/^WEIGHT AND LEVEL VARIATION ANALYSIS\s*[-/]*/i, 'WEIGHT AND LEVEL VARIATION ANALYSIS').replace(/\s*[-/]+\s*$/, '')) + '>>' : '<<WEIGHT AND LEVEL VARIATION ANALYSIS>>\nNOT PROVIDED IN THIS OFP') + imp;
}
const REASONS = [['MISC RND', 'Rounding of minimum block fuel'], ['MISC FOB', 'Fuel remaining from previous flight'], ['MISC TNK', 'Tankering not precalculated'], ['MISC LWR', 'Lower block fuel due to optimising fuel elements'], ['MISC PER', 'Increased consumption due to A/C performance'], ['WX', 'Weather / holding expected'], ['ATC', 'ATC delays / routing'], ['CMD', 'Commander discretion']];
function acceptDialog(f, u, zfw, block, c, ctx) {
  const revised = u.rev && (u.rev.block || u.rev.zfw); let pick = u.reasonKey || '';
  const m = modal(`<h3>Accept OFP RLS</h3><div class="card" style="text-align:center"><div class="lbl">ALL WEIGHTS IN KG</div><div class="grid g3" style="margin-top:6px"><div><div class="lbl">TRIP</div>${f.fuel.trip}</div><div><div class="lbl">ZFW</div>${zfw}</div><div><div class="lbl">BLOCK</div>${block}</div></div></div>
    <p style="font-size:12px;margin:8px 0">I confirm that this flight can be safely executed.</p>
    ${revised ? `<div class="lbl">REASON FOR REVISION</div><div class="search2"><div class="in"><input id="rs" placeholder="Search reasons" data-kb="atc"></div></div><div id="rl" style="max-height:190px;overflow:auto"></div>` : '<div class="muted" style="text-align:center;font-size:12px">No revisions — OFP will be accepted as planned.</div>'}
    <div class="acts"><button class="btn" id="cn">CANCEL</button><button class="btn pri" id="ok">ACCEPT</button></div>`);
  const draw = () => { const q = ($('#rs', m.el)?.value || '').toLowerCase(); const l = $('#rl', m.el); if (l) l.innerHTML = REASONS.filter(r => !q || (r[0] + r[1]).toLowerCase().includes(q)).map(r => `<div class="opt ${pick === r[0] ? 'on' : ''}" data-k="${r[0]}" style="padding:8px 12px"><i></i><b style="font-size:11.5px"><span class="muted">${r[0]}</span> ${esc(r[1])}</b></div>`).join(''); $$('[data-k]', m.el).forEach(o => o.onclick = () => { pick = o.dataset.k; draw(); }); };
  if (revised) { draw(); $('#rs', m.el).oninput = draw; }
  $('#cn', m.el).onclick = m.close;
  $('#ok', m.el).onclick = () => { if (revised && !pick) { toast('Select a reason for revision'); return; } u.accepted = Date.now(); u.subId = (crypto.randomUUID ? crypto.randomUUID() : String(u.accepted)).toUpperCase(); u.reasonKey = pick; u.reason = pick ? `${pick}: ${REASONS.find(r => r[0] === pick)[1]}` : ''; save(); m.close(); toast('OFP RLS accepted'); ctx.redraw(); };
}
function changeAlts(f, u, ctx) {
  let sel = u.altSel || 0; const base = f.alts[0].burn;
  const m = modal(`<h3>Change Alternates</h3><div id="al"></div><div class="acts"><button class="btn pri" id="dn">DONE</button></div>`);
  const draw = () => { $('#al', m.el).innerHTML = f.alts.map((a, i) => { const d = a.burn - base; return `<div class="opt ${sel === i ? 'on' : ''}" data-i="${i}"><i></i><b>${esc(a.icao)} <small>OFP ALTN ${i + 1}</small></b><span>${a.burn} <small>${Math.floor(a.ete / 3600)}:${String(Math.round(a.ete % 3600 / 60)).padStart(2, '0')}</small></span>${sel === i ? '<span class="ex" style="color:var(--blue)">SELECTED</span>' : `<span class="ex">${d >= 0 ? '+' : ''}${d} KG</span>`}</div>`; }).join(''); $$('[data-i]', m.el).forEach(o => o.onclick = () => { sel = +o.dataset.i; draw(); }); };
  draw(); $('#dn', m.el).onclick = () => { u.altSel = sel; u.accepted = false; save(); m.close(); ctx.redraw(); };
}
function viewAlternates(f) {
  const list = [...(f.toAltn ? [['T/O ALTN', f.toAltn]] : []), ...f.alts.map((a, i) => ['ALTN ' + (i + 1), a])];
  const m = modal(`<h3 style="text-align:left">View alternates</h3><table class="tbl"><thead><tr><th>ICAO</th><th>FUEL (KG)</th><th>GDIS</th><th>EET</th></tr></thead></table>
  ${list.map(([l, a]) => `<div class="card"><div style="display:flex;gap:20px;align-items:center"><b style="font-size:18px;flex:1">${esc(a.icao)} <small class="muted">${l}</small></b><span style="width:100px;text-align:right">${a.burn}</span><span style="width:80px;text-align:right">${a.gcd}</span><span style="width:80px;text-align:right">${dur(a.ete)}</span></div>
   <div class="mono" style="font-size:12px;margin-top:6px">RWY ${esc(a.rwy)} / FL ${Math.round(a.cruiseAlt / 100)} ${esc(a.route || '')}</div><div class="lbl" style="margin-top:8px">${esc(a.iata)} - ${esc(a.name)}</div>
   <div class="lbl" style="color:var(--accent)">METAR - ${ageTxt(ageMin(a.metar))}</div><div class="mono" style="font-size:12.5px">${colorize(a.metar)}</div><div class="lbl" style="color:var(--accent);margin-top:6px">TAF</div><div class="mono" style="font-size:12.5px">${colorize(formatTaf(a.taf))}</div></div>`).join('') || '<div class="empty">No alternates in OFP</div>'}
  <div class="acts"><button class="btn" id="cx">CLOSE</button></div>`);
  $('#cx', m.el).onclick = m.close;
}

/* ---------- NAVLOG ---------- */
function navlog(pg, f, ctx) {
  const u = ud(), N = u.nav, t0 = f.times.eOff || f.times.eOut;
  const rows = f.navlog.filter(x => x.ident);
  const trend = (a, p, isTime) => { if (a === '' || a == null) return ''; const d = isTime ? Math.round((a - p) / 60000) : num(a) - p; if (!d) return isTime ? '00:00' : '0'; return `<span class="trend ${d > 0 ? 'p' : 'n'}">${isTime ? (d > 0 ? '+' : '-') + dur(Math.abs(d) * 60) : (d > 0 ? '+ ' : '- ') + Math.abs(d)}</span>`; };
  const body = rows.map((x, i) => {
    const at = t0 + x.ttot * 1000, n = N[i] || {}; const flp = i === 0 || i === rows.length - 1 ? 0 : Math.round(x.alt / 100);
    return `<tr data-i="${i}"><td class="id">${esc(x.ident)}</td><td class="dim">${x.mora ? Math.round(x.mora / 100) : '-'}</td><td>${flp || '-'}</td><td class="inp"><input data-k="fl" value="${esc(n.fl ?? '')}" placeholder="${flp || '-'}" inputmode="numeric" data-kb="num"></td>
    <td>${hm(at)}</td><td class="inp"><input data-k="t" value="${esc(n.t ?? '')}" placeholder="${hm(at)}" data-kb="num"></td><td class="tr-t">${n.t ? trend(parseHM(n.t, at), at, true) : ''}</td>
    <td>${x.fplan}</td><td class="inp"><input data-k="f" value="${esc(n.f ?? '')}" placeholder="${x.fplan}" inputmode="numeric" data-kb="num"></td><td class="tr-f">${n.f ? trend(n.f, x.fplan) : ''}</td></tr>`;
  }).join('');
  pg.innerHTML = `${fitBar(f, ctx)}${ofpBanner(f)}
  <div class="card" style="display:flex;gap:40px;align-items:center;margin-bottom:6px"><div class="sub-note" style="color:#d3e5f0">ALL WEIGHTS<br>IN KG</div>
   <div><div class="lbl">Est LDG Time</div>${hm(f.times.eOn)}</div><div><div class="lbl">Est LDG Fuel</div>${f.fuel.ldg}</div><div><div class="lbl">Est LDG Weight</div>${f.weights.ldw}</div><span style="flex:1"></span><button class="btn sq" id="clrn">${icon('eraser')}</button></div>
  <div style="overflow-x:auto"><table class="tbl navtbl"><thead><tr><th></th><th colspan="3" class="grp" style="color:var(--accent)">FLIGHT LEVEL</th><th colspan="3" class="grp">OVERFLIGHT</th><th colspan="3" class="grp">FUEL ON BOARD</th></tr>
   <tr><th></th><th>MA</th><th>PLND</th><th>ACT/EST</th><th>PLND</th><th>ACT/EST</th><th>TREND</th><th>PLND</th><th>ACT/EST</th><th>TREND</th></tr></thead><tbody>${body}</tbody></table></div>
   <div class="muted" style="font-size:12px;margin-top:8px">Tap ACT/EST cells to record actual FL, overflight time (HHMM, UTC) and fuel on board; trends update automatically.</div>`;
  wsign(pg, ctx);
  $$('tbody tr', pg).forEach(tr => { const i = +tr.dataset.i; $$('input', tr).forEach(inp => inp.onchange = () => { (N[i] ||= {})[inp.dataset.k] = inp.value.trim(); save(); navlog(pg, f, ctx); }); });
  $('#clrn', pg).onclick = () => { u.nav = {}; save(); navlog(pg, f, ctx); };
  $$('tbody td.id', pg).forEach(td => td.onclick = () => {
    const tr = td.parentNode, nx = tr.nextElementSibling; if (nx && nx.classList.contains('dt')) { nx.remove(); return; }
    const x = rows[+tr.dataset.i], mm = (v) => v ?? '—', fq = x.freq ? ` ${x.freq}` : '';
    const d = document.createElement('tr'); d.className = 'dt'; d.innerHTML = `<td colspan="10" style="height:auto;padding:0;text-align:left"><div class="nvx"><div class="g"><div><div class="l">TT</div>${x.trk ? String(x.trk).padStart(3, '0') : '—'}</div><div><div class="l">GDIS</div>${x.dist}</div><div><div class="l">GS</div>${x.gs}</div><div><div class="l">WV</div>${String(x.wdir).padStart(3, '0')}/${String(x.wspd).padStart(3, '0')}</div><div><div class="l">TEMP</div>${x.oat}</div><div><div class="l">ISA</div>${x.dev >= 0 ? 'P' : 'M'}${Math.abs(x.dev)}</div></div>
      <div class="m">MN ${esc(x.mach || '—')} · TAS ${x.tas} · SHR ${x.shear} · AWY ${esc(x.via || '—')}${fq} · FUEL USED ${x.fused} · LEG ${x.fleg} · COORD ${x.lat.toFixed(3)} ${x.lon.toFixed(3)}</div>${(N[+tr.dataset.i] || {}).note ? `<div class="m" style="color:var(--blue)">NOTE: ${esc(N[+tr.dataset.i].note)}</div>` : ''}<div style="margin-top:8px"><button class="btn o sm" data-note>${icon('pencil')}ADD NOTE</button></div></div></td>`;
    tr.after(d); d.querySelector('[data-note]').onclick = () => { const m = modal(`<h3>Add note ${esc(x.ident)}</h3><div class="fld"><textarea id="nt" data-kb="atc">${esc((N[+tr.dataset.i] || {}).note || '')}</textarea></div><div class="acts"><button class="btn" id="c1">CANCEL</button><button class="btn pri" id="c2">CONFIRM</button></div>`); $('#c1', m.el).onclick = m.close; $('#c2', m.el).onclick = () => { (N[+tr.dataset.i] ||= {}).note = $('#nt', m.el).value; save(); m.close(); navlog(pg, f, ctx); }; };
  });
  const cur = rows.findIndex((x, i) => t0 + x.ttot * 1000 > Date.now()); if (cur > 0) $$('tbody tr', pg)[cur]?.classList.add('cur');
}
function parseHM(s, ref) { const m = String(s).replace(':', '').match(/^(\d{2})(\d{2})$/); if (!m) return ref; const d = new Date(ref); d.setUTCHours(+m[1], +m[2], 0, 0); return d.getTime(); }

/* ---------- JOURNEY LOG ---------- */
const lt = ms => ms ? `${hm(ms)} ${dmy(ms)}` : '';
function journey(pg, f, ctx) {
  const u = ud(), J = u.jl;
  const ph = (k, l) => `<div class="ph"><div class="t">${l}</div><div class="drop"><div class="z" data-ph="${k}">${J['_img_' + k] ? '' : '+'}</div>${J['_img_' + k] ? `<button class="del" data-del="${k}">${icon('trash')}</button>` : ''}</div></div>`;
  const tx = (k, ph_ = '', cls = '') => `<input class="${cls}" data-j="${k}" value="${esc(J[k] ?? '')}" placeholder="${esc(ph_)}" data-kb="atc">`;
  pg.innerHTML = `${fitBar(f, ctx)}${ofpBanner(f)}
  <div class="toolrow" style="justify-content:space-between"><div class="sub-note">IMPORTED VALUES FROM LEG, OFP</div><div class="row"><button class="btn sq" id="dv">${icon('devices')}</button><button class="btn" id="clj">${icon('trash')}CLEAR<br>JOURNEY LOG</button><button class="btn pri" id="fs">${icon('send')}FINAL<br>SUBMIT</button></div></div>
  ${u.submitted ? `<div class="banner info" style="border-color:var(--green)">${icon('check')}Journey log submitted ${new Date(u.submitted).toUTCString().slice(5, 22)}Z</div>` : ''}
  <div class="jl-sec">Departure times</div>
  <div class="jl"><div class="k">STD*</div><div class="v"><input class="pf" data-j="std" value="${esc(J.std ?? lt(f.times.out))}" data-kb="num"></div><div class="k">STA*</div><div class="v"><input class="pf" data-j="sta" value="${esc(J.sta ?? lt(f.times.in))}" data-kb="num"></div>
   <div class="k">CHOCKS OFF*</div><div class="v"><input data-j="coff" value="${esc(J.coff ?? '')}" placeholder="HH:MM DD-MM-YYYY" data-kb="num"></div><div class="k">TAKEOFF*</div><div class="v"><input data-j="to" value="${esc(J.to ?? '')}" placeholder="HH:MM DD-MM-YYYY" data-kb="num"></div></div>
  <div class="jl-sec">Departure info</div>
  <div class="jl-row"><span class="k">BAY NO:*</span>${tx('bay', '', 't')}<span class="k">DEP RWY:*</span>${tx('drwy', f.dep.rwy, 't')}<span class="k">DEP SID:*</span>${tx('sid', '', 't w')}<span class="muted" style="font-size:12px">('NA' for no SID)</span></div>
  <div class="jl-row"><span class="k">OET OUT:*</span><span class="radio ${J.oet === 'Y' ? 'on' : ''}" data-r="Y"><i></i>YES</span><span class="radio ${J.oet === 'N' ? 'on' : ''}" data-r="N"><i></i>NO</span><span class="k" style="margin-left:30px">REASON: (IF NO)</span>${tx('oetr', '', 't w')}</div>
  <div class="jl-sec">ATIS &amp; clearance</div>
  <div class="jl-row"><span class="k">DEP ATIS</span>${tx('datis', f.dep.atisList?.[0] ? `INFO ${f.dep.atisList[0].letter}` : '', 't w')}<span class="k">CLEARANCE</span>${tx('clr', '', 't w')}<span class="k">SQUAWK</span>${tx('sq', '', 't')}</div>
  <div class="jl-sec">Weights and speeds</div>
  <div class="photos">${ph('trim', 'TRIM SHEET IMAGE*')}${ph('perf', 'T/O PERF SCREENSHOT*')}</div>
  <div class="jl-row" style="margin-top:8px"><span class="k">TO PERF:</span>${tx('v1', 'V1', 't')}${tx('vr', 'VR', 't')}${tx('v2', 'V2', 't')}${tx('flex', 'FLEX/TOGA', 't')}${tx('flap', 'FLAPS', 't')}</div>
  <div class="jl-sec">Arrival info</div>
  <div class="jl-row"><span class="k">ARR STAR:*</span>${tx('star', '', 't w')}<span class="muted" style="font-size:12px">('NA' for no STAR)</span><span class="k">ARR RWY:*</span>${tx('arwy', f.arr.rwy, 't')}<span class="k">BAY NO:*</span>${tx('abay', '', 't')}</div>
  <div class="jl-row"><span class="k">ARR ATIS</span>${tx('aatis', f.arr.atisList?.[0] ? `INFO ${f.arr.atisList[0].letter}` : '', 't w')}<span class="k">LANDING*</span>${tx('ldg', 'HH:MM DD-MM-YYYY', 't')}<span class="k">CHOCKS ON*</span>${tx('con', 'HH:MM DD-MM-YYYY', 't')}</div>
  <div class="jl-row"><span class="k">FUEL ON CHOCKS (KG)</span>${tx('fcon', '', 't')}<span class="k">FUEL USED (KG)</span>${tx('fused', '', 't')}<span class="k">LANDING RATE (FPM)</span>${tx('lrate', '', 't')}</div>
  <div class="jl-sec">Remarks</div><div class="jl-row"><input class="t w" data-j="rmk" value="${esc(J.rmk ?? '')}" placeholder="Delays, tech log, passenger / cargo notes…" data-kb="atc"></div>
  <div class="jl-sec">Paper documentation</div><div class="muted" style="font-size:12px;margin-bottom:8px">ATTACH PICTURES OF PAPER SCRATCHPAD / CREW ALLOCATION / INTERACTION LOG / NOTOC / CARGO MANIFEST / ETC BELOW</div>
  <div class="attach-grid">${[0, 1, 2, 3, 4, 5, 6, 7].map(i => `<div class="z ${i === 0 && !J['_img_p0'] ? 'red' : ''}" data-ph="p${i}">${J['_img_p' + i] ? '' : '+'}</div>`).join('')}</div>`;
  wsign(pg, ctx);
  $$('[data-j]', pg).forEach(i => i.oninput = () => { J[i.dataset.j] = i.value; save(); });
  $$('[data-r]', pg).forEach(r => r.onclick = () => { J.oet = r.dataset.r; save(); journey(pg, f, ctx); });
  $$('[data-ph]', pg).forEach(z => { const k = z.dataset.ph; showImg(z, `${u === ud() ? S.activeId : ''}:${k}`, J['_img_' + k]); z.onclick = () => { if (!J['_img_' + k]) pick(`${S.activeId}:${k}`, () => { J['_img_' + k] = 1; save(); journey(pg, f, ctx); }); else viewImg(`${S.activeId}:${k}`); }; });
  $$('[data-del]', pg).forEach(b => b.onclick = async e => { e.stopPropagation(); const k = b.dataset.del; await idbDel(`${S.activeId}:${k}`); delete J['_img_' + k]; save(); journey(pg, f, ctx); });
  $('#clj', pg).onclick = () => { if (confirm('Clear the journey log for this flight?')) { u.jl = {}; u.submitted = null; save(); journey(pg, f, ctx); } };
  $('#dv', pg).onclick = () => toast('Single device — no sync partner');
  $('#fs', pg).onclick = () => finalSubmit(f, ctx);
}
async function showImg(z, key, has) { if (!has) return; const b = await idbGet(key); if (b) { const u = URL.createObjectURL(b); z.innerHTML = `<img src="${u}" alt="" style="max-width:100%;max-height:100%;object-fit:contain">`; } }
async function viewImg(key) { const b = await idbGet(key); if (!b) return; const m = modal(`<img src="${URL.createObjectURL(b)}" style="width:100%"><div class="acts"><button class="btn" id="cx">CLOSE</button></div>`); $('#cx', m.el).onclick = m.close; }
function pick(key, done) {
  const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*'; i.onchange = async () => { const f = i.files[0]; if (!f) return; await idbPut(key, await shrink(f)); done(); }; i.click();
}
async function shrink(file, max = 1400) {
  try {
    const bmp = await createImageBitmap(file); const s = Math.min(1, max / Math.max(bmp.width, bmp.height)); const c = document.createElement('canvas'); c.width = bmp.width * s; c.height = bmp.height * s;
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height); return await new Promise(r => c.toBlob(r, 'image/jpeg', 0.82));
  } catch { return file; }
}
const REQ = [['coff', 'Chocks off'], ['to', 'Takeoff'], ['bay', 'Departure bay'], ['drwy', 'Departure runway'], ['sid', 'Departure SID'], ['oet', 'OET out'], ['star', 'Arrival STAR'], ['arwy', 'Arrival runway'], ['abay', 'Arrival bay'], ['ldg', 'Landing'], ['con', 'Chocks on']];
async function finalSubmit(f, ctx) {
  const u = ud(), J = u.jl; const miss = REQ.filter(([k]) => !J[k]).map(x => x[1]);
  if (!J['_img_trim']) miss.push('Trim sheet image'); if (!J['_img_perf']) miss.push('T/O perf screenshot');
  if (J.oet === 'N' && !J.oetr) miss.push('OET reason');
  if (miss.length) { const m = modal(`<h3>Journey log incomplete</h3><p>Please complete:<br>${miss.map(esc).join(' · ')}</p><div class="acts"><button class="btn" id="cx">OK</button></div>`); $('#cx', m.el).onclick = m.close; return; }
  const rep = { type: '6E-VIRTUAL-EFB-JOURNEY-LOG', version: 1, submittedAt: new Date().toISOString(), pilot: { id: S.profile.pilotId, name: S.profile.name, cid: S.profile.cid }, flight: f.flight, callsign: f.callsign, reg: f.reg, aircraft: f.typeIcao, dep: f.dep.icao, arr: f.arr.icao, route: f.route, ofp: { rls: f.seq, ci: f.ci, fl: f.fl, block: f.fuel.ramp, tow: f.weights.tow, ldw: f.weights.ldw }, revisions: u.rev, accepted: u.accepted, journey: Object.fromEntries(Object.entries(J).filter(([k]) => !k.startsWith('_'))), signed: !!u.signed };
  const blob = new Blob([JSON.stringify(rep, null, 2)], { type: 'application/json' }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `JL_${f.flight}_${f.dep.icao}${f.arr.icao}_${new Date().toISOString().slice(0, 10)}.json`; a.click();
  let msg = 'Journey log saved to a file';
  if (S.settings.webhook) {
    try { const hook = /discord(app)?\.com\/api\/webhooks/.test(S.settings.webhook); const body = hook ? { content: `**${f.flight} (${f.callsign})** ${f.dep.icao}-${f.arr.icao} — journey log from ${S.profile.pilotId || 'pilot'}\nOUT ${J.coff} · OFF ${J.to} · ON ${J.ldg} · IN ${J.con}\nBlock ${f.fuel.ramp} kg · Fuel used ${J.fused || '—'} · LDG rate ${J.lrate || '—'} fpm`, } : rep;
      const r = await fetch(S.settings.webhook, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); msg += r.ok ? ' and sent to your webhook' : ` (webhook replied ${r.status})`; } catch { msg += ' (webhook unreachable)'; }
  }
  u.submitted = Date.now(); save(); toast(msg, 4000); journey($('#pg'), f, ctx);
}

/* ---------- EXTRA INFO ---------- */
// a real OFP file attached to the flight wins; otherwise the OFP generated in the airline layout
const attached = f => S.docs.find(d => d.category === 'OFP' && d.flight === f.flight);
const fullText = f => attached(f) && f.planText ? f.planText : ofpText(f, S.settings);
function extra(pg, f, ctx) {
  const rows = f.navlog.filter(x => x.ident && x.stage !== undefined && !/^(TOC|TOD)$/.test(x.ident));
  const wt = rows.map(x => `${esc(x.ident).padEnd(6)} ${String(Math.round(x.tas ? x.ttot / 60 : 0)).padStart(3)}   F${String(Math.round(x.alt / 100)).padStart(3, '0')}/${String(x.wdir).padStart(3, '0')}/${String(x.wspd).padStart(2, '0')}/${x.oat < 0 ? 'M' : 'P'}${String(Math.abs(x.oat)).padStart(2, '0')}`).join('\n');
  const e = f.etops;
  const etp = e ? `RULE ${esc(e.rule || '')}\nENTRY ${esc(e.entry?.icao_code || '')}  ELAPSED ${esc(e.entry?.elapsed_time || '')}  MIN FOB ${esc(e.entry?.min_fob || '')}  EST FOB ${esc(e.entry?.est_fob || '')}\nEXIT  ${esc(e.exit?.icao_code || '')}  ELAPSED ${esc(e.exit?.elapsed_time || '')}  MIN FOB ${esc(e.exit?.min_fob || '')}  EST FOB ${esc(e.exit?.est_fob || '')}\nSUITABLE: ${(e.suitable_airport || []).map(a => a.icao_code).join(' ')}` : '';
  pg.innerHTML = `${fitBar(f, ctx)}${ofpBanner(f)}<h4 class="cap" style="margin-top:20px">Wind and temperature summary</h4>
  <div class="pre">WPT    TRP   FL/WIND/SPEED/OAT\n${wt || 'NO DATA'}</div>
  ${e ? `<h4 class="cap">ETP / EDTO summary</h4><div class="pre">${etp}</div>` : ''}
  ${f.sigmets.length ? `<h4 class="cap">En-route SIGMETs</h4><div class="pre" style="white-space:pre-wrap">${f.sigmets.map(s => esc((s.title || s.hazard) + ' ' + s.fir + '\n' + s.text)).join('\n\n')}</div>` : ''}
  <h4 class="cap">Full OFP text</h4><div class="pre">${esc(fullText(f))}</div>
  <p><button class="btn" id="ofpdoc" style="color:#fff">${icon('pdf')}OPEN OFP</button></p>`;
  wsign(pg, ctx);
  pg.querySelector('#ofpdoc').onclick = () => openDoc(attached(f) || { title: `OFP ${f.flight} ${f.dep.icao}-${f.arr.icao}`, ofp: f.id, file: `ofp-${f.id}-${f.fetchedAt}.pdf` });
}
