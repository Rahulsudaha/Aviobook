// Checklists: challenge/response lists loaded from config/checklists.json (placeholder content — replace with your own SOP).
import { $, $$, icon, esc, toast } from '../util.js';
import { S, active, ud, save } from '../state.js';

let data = null;
async function load() { if (data) return data; try { const r = await fetch('config/checklists.json', { cache: 'no-cache' }); data = r.ok ? await r.json() : { title: 'NORMALS', lists: [] }; } catch { data = { title: 'NORMALS', lists: [] }; } return data; }

export function checklistsView(host, ctx) {
  host.innerHTML = `<div style="flex:1;overflow:auto"><div class="empty">Loading…</div></div>`;
  load().then(d => render(host, ctx, d));
}
function render(host, ctx, d) {
  const f = active(), u = f ? ud() : { cl: {} }; u.cl ||= {}; const sel = S.clSel;
  const title = `${esc((f && f.baseType) || 'A320')} ${esc(d.title || 'NORMALS')}`;
  if (!sel) {
    host.innerHTML = `<div style="flex:1;overflow:auto"><div class="cl-h">${title}</div><div class="cl-l" style="padding-top:6px">${d.lists.map((l, i) => { const st = u.cl[l.id] || { done: {} }; const n = l.items.length, k = Object.keys(st.done).filter(x => st.done[x]).length; return `<div class="it ${k === n ? 'done' : ''}" data-i="${i}">${esc(l.name)}<span class="pc">${k}/${n}${k === n ? ' ✓' : ''}</span></div>`; }).join('') || '<div class="empty">No checklists. Add them in <code>config/checklists.json</code>.</div>'}</div>
      <div class="muted" style="padding:14px 18px;font-size:11px;line-height:1.6">${esc(d.note || '')}</div></div>`;
    $$('.cl-l .it', host).forEach(i => i.onclick = () => { S.clSel = d.lists[+i.dataset.i].id; render(host, ctx, d); });
    return;
  }
  const l = d.lists.find(x => x.id === sel), st = (u.cl[l.id] ||= { done: {}, ovr: {} }); st.done ||= {}; st.ovr ||= {};
  const cur = l.items.findIndex((x, i) => !st.done[i]);
  host.innerHTML = `<div style="flex:1;overflow:auto"><div class="cl-h">${title}</div>
    <div class="cl-t"><span id="bk">${icon('back')}</span><span>${esc(l.name)}</span><span class="sp"></span></div>
    <div class="cl-b"><button id="nx">${icon('checks')}NEXT<br>CHECKLIST</button><button id="io">${icon('x')}ITEM<br>OVERRIDE</button><button id="co">${icon('checks')}CHECKLIST<br>OVERRIDE</button><button id="rs">${icon('refresh')}CHECKLIST<br>RESET</button></div>
    <div class="cl-c"><span>CHALLENGE [F]</span><span>RESPONSE</span></div>
    ${l.items.map((it, i) => `<div class="cl-i ${st.done[i] ? 'done' : ''} ${i === cur ? 'cur' : ''}" data-i="${i}"><span class="ck">${st.done[i] ? '✓' : ''}</span><span>${esc(it[0])}</span><span class="rs">${esc(it[1])}${st.ovr[i] ? ' (OVR)' : ''}</span></div>`).join('')}
    ${cur < 0 ? `<div class="cl-t" style="justify-content:center;color:#37e07a">${icon('check')} CHECKLIST COMPLETE</div>` : ''}</div>`;
  const done = (i, v, ov) => { st.done[i] = v; if (ov) st.ovr[i] = true; else delete st.ovr[i]; save(); render(host, ctx, d); };
  $('#bk', host).onclick = () => { S.clSel = null; render(host, ctx, d); };
  $$('.cl-i', host).forEach(r => r.onclick = () => { const i = +r.dataset.i; if (st.done[i]) done(i, false); else if (i === cur) done(i, true); else toast('Complete items in order — or use ITEM OVERRIDE'); });
  $('#io', host).onclick = () => { if (cur >= 0) done(cur, true, true); };
  $('#co', host).onclick = () => { l.items.forEach((x, i) => { if (!st.done[i]) { st.done[i] = true; st.ovr[i] = true; } }); save(); render(host, ctx, d); };
  $('#rs', host).onclick = () => { u.cl[l.id] = { done: {}, ovr: {} }; save(); render(host, ctx, d); };
  $('#nx', host).onclick = () => { const i = d.lists.findIndex(x => x.id === l.id); S.clSel = d.lists[(i + 1) % d.lists.length].id; render(host, ctx, d); };
}
