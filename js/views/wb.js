import { $, $$, icon, esc, int, num, toast, hm, dmy, modal } from '../util.js';
import { S, active, ud, save } from '../state.js';
import { noFlight, acceptedStamp } from './common.js';

// W&B: PLANNED values come from the SimBrief OFP; ACTUAL values are typed/pasted from the loadsheet and flow into OFP -> Fuel and Weights (purple ACT column).
export function wbView(host, ctx) {
  const f = active(); if (!f) { host.innerHTML = `<div class="page">${noFlight()}</div>`; return; }
  const u = ud(), A = u.wb, W = f.weights, F = f.fuel;
  const dv = (k, d) => A[k] !== undefined && A[k] !== '' ? num(A[k]) : d;
  const calcAll = () => {
    const dow = dv('dow', W.oew), pay = dv('payload', W.payload), zfw = A.zfw ? num(A.zfw) : (A.dow || A.payload ? dow + pay : W.zfw), tof = dv('tof', F.planTo), tow = zfw + tof, lw = tow - F.trip;
    const under = Math.min(W.mtow - tow, W.mldw - lw, W.mzfw - zfw);
    const lim = [['TOW', W.mtow - tow], ['MLW', W.mldw - lw], ['ZFW', W.mzfw - zfw]].sort((a, b) => a[1] - b[1])[0][0];
    return { dow, pay, zfw, tof, tow, lw, under, lim };
  };
  const c = calcAll(), has = A.zfw || A.dow || A.payload;
  const inp = (k, v) => `<input data-w="${k}" inputmode="decimal" value="${A[k] !== undefined ? esc(A[k]) : ''}" placeholder="${v}" data-kb="num">`;
  const b = (k, l) => `<tr><td>${l}</td><td class="in">${inp('b_' + k, '')}</td></tr>`;
  const info = `${esc(f.typeName)} LOADSHEET ${A.final ? 'FINAL' : 'PRELIM'} EDN 0\n ${f.flight}/${new Date(f.times.out).getUTCDate()} ${dmy(f.times.out)} ${hm(f.times.out)}Z\n${f.dep.iata}-${f.arr.iata} ${esc(f.reg)} ${f.weights.paxN ? `Y${f.weights.paxN}` : ''}\n\nPAX ${f.weights.paxN} TTL ${f.weights.paxN} POB ${f.weights.paxN + f.crew.filter(x => /Capt|First|Cabin|Purser/.test(x.role)).length}\n\nAUTH/ACTUAL WEIGHTS USED FOR PAX/BAG\nALL WEIGHTS IN KILOGRAM AND CG IN INDEX UNITS & MAX IN %\nPREPARED BY ${esc(S.profile.name || S.profile.pilotId || 'CREW')} ${hm(Date.now())}Z\n\nOEW ${W.oew}\nPAX WT ${W.paxW} BAG WT ${W.bagW}\n${A.si ? 'SI: ' + esc(A.si) : 'SI:'}`;
  const wbBanner = A.final ? `<div class="green-b"><span class="ck">${icon('check')}</span><span class="tx">LOADSHEET ${esc(f.flight)} ACCEPTED ON ${acceptedStamp(+A.final || Date.now())}</span><span class="id">ZFW ${A.zfw || c.zfw} · TOW ${A.tow || c.tow} · LW ${A.lw || c.lw}</span></div>` : '';
  host.innerHTML = `<div class="page">${wbBanner}<div class="wb-hd"><span class="s">ALL WEIGHTS IN KG</span><div class="row"><button class="btn" id="rj">${icon('x')}REJECT</button><button class="btn pri" id="ac">${icon('send')}ACCEPT</button></div></div>
  <div class="twocol"><div><h3 class="sub">Weight</h3><table class="tbl wbt"><thead><tr><th></th><th>ACTUAL</th><th class="mx">MAX</th></tr></thead><tbody>
    <tr><td>DOW</td><td class="in">${inp('dow', W.oew)}</td><td></td></tr><tr><td>PAYLOAD</td><td class="in">${inp('payload', W.payload)}</td><td></td></tr>
    <tr><td>ZFW</td><td id="c-zfw">${c.zfw}</td><td class="mx">${W.mzfw}</td></tr><tr><td>TAKE OFF FUEL</td><td class="in">${inp('tof', F.planTo)}</td><td></td></tr>
    <tr><td>TOW</td><td id="c-tow">${c.tow}</td><td class="mx">${W.mtow}</td></tr><tr><td>TRIP FUEL</td><td>${F.trip}</td><td></td></tr>
    <tr><td>LW</td><td id="c-lw">${c.lw}</td><td class="mx">${W.mldw}</td></tr><tr><td>UNDERLOAD</td><td id="c-un">${c.under}</td><td></td></tr><tr><td>LIMIT</td><td id="c-lim">${c.lim}</td><td></td></tr></tbody></table></div>
  <div><h3 class="sub">Balance</h3><table class="tbl wbt"><thead><tr><th></th><th>&nbsp;</th></tr></thead><tbody>${[['doi', 'DOI'], ['zfcg', 'ZFCG'], ['tocg', 'TOCG'], ['lcg', 'LCG'], ['maczfw', 'MACZFW'], ['mactow', 'MACTOW'], ['maclw', 'MACLW'], ['ths', 'THS']].map(([k, l]) => `<tr><td>${l}</td><td class="in">${inp('b_' + k, '')}</td></tr>`).join('')}</tbody></table></div></div>
  <h3 class="sub" style="margin-top:22px">Information</h3><div class="info-box"><h5>INFORMATION</h5><div class="mono" id="info">${info}</div>
   <div class="fld" style="margin:14px 0 0"><label class="lbl">Special information (SI)</label><input type="text" data-w="si" value="${esc(A.si || '')}" data-kb="atc"></div></div>
  <div class="muted" style="font-size:12px;margin-top:10px">Planned values are from the SimBrief OFP. Type the actual figures from your loadsheet / MCDU into DOW, PAYLOAD, ZFW or TAKE OFF FUEL — they appear in the purple ACT column of OFP → Fuel and Weights. ${has ? '' : ''}</div></div>`;
  const upd = () => { const n = calcAll(); const s = (i, v) => { const e = $('#' + i, host); if (e) e.textContent = v; }; s('c-zfw', n.zfw); s('c-tow', n.tow); s('c-lw', n.lw); s('c-un', n.under); s('c-lim', n.lim); };
  $$('[data-w]', host).forEach(i => i.oninput = () => { A[i.dataset.w] = i.value; if (/^(dow|payload)$/.test(i.dataset.w)) A.zfw = ''; if (!A.zfw && (A.dow || A.payload)) { /* zfw derived */ } const n = calcAll(); A.zfw = (A.dow || A.payload) ? String(n.zfw) : A.zfw; A.tow = String(n.tow); A.lw = String(n.lw); save(); upd(); });
  // ACCEPT asks for confirmation first, like "Accept OFP RLS"
  $('#ac', host).onclick = () => {
    const n = calcAll(); const over = n.under < 0;
    const m = modal(`<h3>Accept loadsheet</h3><div class="card" style="text-align:center"><div class="lbl">ALL WEIGHTS IN KG</div><div class="grid g3" style="margin-top:6px"><div><div class="lbl">ZFW</div>${n.zfw}</div><div><div class="lbl">TOW</div>${n.tow}</div><div><div class="lbl">LW</div>${n.lw}</div></div></div>
      ${over ? `<div class="banner" style="margin:8px 0">${icon('warn')}Limit exceeded by ${-n.under} kg (${esc(n.lim)})</div>` : ''}
      <p style="font-size:12px;margin:10px 0">I confirm that this loadsheet is correct and I accept it for ${esc(f.flight)} ${esc(f.dep.icao)}–${esc(f.arr.icao)}.</p>
      <div class="acts"><button class="btn" id="cn">CANCEL</button><button class="btn pri" id="ok">ACCEPT</button></div>`);
    $('#cn', m.el).onclick = m.close;
    $('#ok', m.el).onclick = () => { A.zfw = String(n.zfw); A.tow = String(n.tow); A.lw = String(n.lw); A.final = Date.now(); save(); m.close(); toast('Loadsheet accepted — values sent to OFP'); ctx.redraw(); };
  };
  $('#rj', host).onclick = () => { if (A.final && !confirm('Reject the accepted loadsheet and clear its values?')) return; u.wb = {}; save(); ctx.redraw(); };
}
