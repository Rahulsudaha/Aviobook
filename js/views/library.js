import { $, $$, icon, esc, toast, store } from '../util.js';
import { S, active } from '../state.js';
import { openDoc, thumb, pdfPages } from './docs.js';
import { idbPut } from './idb.js';

/* ================= LIBRARY ================= */
const read = () => store.get('docread', {}), bms = () => store.get('docbm', {});
const key = d => d.file || d.url || d.title;
const folderOf = d => d.folder || d.category || 'Documents';
export function libraryView(host, ctx) {
  const all = [...S.docs, ...store.get('localdocs', [])]; const tab = S.libTab || 'all', q = (S.lq || '').trim().toLowerCase(), fo = S.libFolder;
  const rd = read(), bm = bms(); const open = S.openDocs ||= [];
  let docs = all.filter(d => tab === 'unread' ? !rd[key(d)] : tab === 'bm' ? bm[key(d)] : true);
  const folders = [...new Set(all.map(folderOf))].sort();
  const showFolders = tab === 'all' && !q && !fo;
  if (fo) docs = docs.filter(d => folderOf(d) === fo);
  if (q) docs = docs.filter(d => (d.title + ' ' + folderOf(d)).toLowerCase().includes(q) || S.libHits?.[key(d)]?.length);
  host.innerHTML = `<div style="flex:1;min-height:0;position:relative;display:flex;flex-direction:column"><div class="lib-tabs">${[['all', 'ALL'], ['unread', 'UNREAD'], ['bm', 'BOOKMARKS']].map(([k, l]) => `<button data-t="${k}" class="${tab === k ? 'on' : ''}">${l}</button>`).join('')}</div>
    <div class="lib-s"><input id="q" placeholder="Type to search" value="${esc(S.lq || '')}" data-kb="std">${q ? `<span id="cx" style="cursor:pointer">${icon('x')}</span>` : icon('search')}</div>
    <div class="page" style="padding-bottom:${open.length ? 52 : 20}px">${fo ? `<div class="hdr-row"><button class="btn o" id="bk">${icon('back')}BACK</button><b>${esc(fo)}</b></div>` : ''}
    ${showFolders ? `<div class="lib-h">Folders</div>${folders.length ? `<div class="folders">${folders.map(f => `<div class="f" data-f="${esc(f)}">${icon('folder')}<div>${esc(f)}<small>${all.filter(d => folderOf(d) === f).length} file${all.filter(d => folderOf(d) === f).length > 1 ? 's' : ''}</small></div></div>`).join('')}</div>` : '<div class="empty-msg">Library is empty. Put PDFs in <code>docs/</code> and list them in <code>docs/manifest.json</code> (use <code>"folder": "00 - Company Manuals"</code>), or tap Import.</div>'}` : ''}
    ${!showFolders || q ? `<div class="lib-h">Documents</div>` : ''}${(!showFolders || q) ? (docs.length ? `<div class="docs">${docs.map((d, i) => `<div class="d" data-i="${i}"><div class="th" data-th="${i}">${icon('pdf')}</div><div class="nm">${esc(d.title)}<small>${hitText(d, q)}</small></div></div>`).join('')}</div>` : '<div class="empty-msg">No documents.</div>') : ''}
    <div class="row" style="margin-top:14px"><button class="btn o" id="imp">${icon('plus')}IMPORT</button><input type="file" id="fi" accept="application/pdf,image/*" multiple class="hidden"></div></div>
    ${open.length ? `<div class="openbar">${open.map((d, i) => `<div class="o" data-o="${i}">${esc(d.title).slice(0, 20)} ${icon('x')}</div>`).join('')}<span class="sp"></span><button id="ca">CLOSE ALL</button></div>` : ''}</div>`;
  $$('.lib-tabs button', host).forEach(b => b.onclick = () => { S.libTab = b.dataset.t; S.libFolder = null; libraryView(host, ctx); });
  $('#q', host).oninput = e => { S.lq = e.target.value; clearTimeout(S.lt); S.lt = setTimeout(() => { const p = e.target.selectionStart; searchAll(all, S.lq.trim().toLowerCase(), () => { libraryView(host, ctx); const i = $('#q', host); i.focus(); i.setSelectionRange(p, p); }); }, 350); };
  $('#cx', host)?.addEventListener('click', () => { S.lq = ''; S.libHits = {}; libraryView(host, ctx); });
  $$('.f', host).forEach(f => f.onclick = () => { S.libFolder = f.dataset.f; libraryView(host, ctx); }); $('#bk', host)?.addEventListener('click', () => { S.libFolder = null; libraryView(host, ctx); });
  $$('.d', host).forEach(c => c.onclick = () => { const d = docs[c.dataset.i]; const r = read(); r[key(d)] = 1; store.set('docread', r); if (!open.find(x => key(x) === key(d))) open.push(d); openDoc(d); });
  $$('[data-th]', host).forEach(e => thumb(docs[e.dataset.th], e));
  $$('.openbar .o', host).forEach(o => o.onclick = e => { const i = +o.dataset.o; if (e.target.closest('svg')) { open.splice(i, 1); libraryView(host, ctx); } else openDoc(open[i]); });
  $('#ca', host)?.addEventListener('click', () => { S.openDocs = []; libraryView(host, ctx); });
  $('#imp', host).onclick = () => $('#fi', host).click();
  $('#fi', host).onchange = async e => { const arr = store.get('localdocs', []); for (const f of e.target.files) { const k = 'doc:' + Date.now() + f.name; await idbPut(k, f); arr.push({ title: f.name.replace(/\.[^.]+$/, ''), file: f.name, local: k, mime: f.type, folder: 'Imported' }); } store.set('localdocs', arr); libraryView(host, ctx); };
}
const hitText = (d, q) => { const h = S.libHits?.[key(d)]; return q && h ? `Results on ${h.length} page${h.length > 1 ? 's' : ''}` : esc(folderOf(d)); };
async function searchAll(all, q, done) {
  S.libHits = {}; if (q.length < 3) { done(); return; }
  for (const d of all.slice(0, 40)) { const pages = await pdfPages(d); const hits = pages.map((t, i) => t.includes(q) ? i + 1 : 0).filter(Boolean); if (hits.length) S.libHits[key(d)] = hits; }
  done();
}

/* ================= FORMS ================= */
const prefill = (fl, f) => !f ? '' : ({ flight: f.flight, callsign: f.callsign, reg: f.reg, dep: f.dep.icao, arr: f.arr.icao, pilot: S.profile.name || S.profile.pilotId, date: new Date().toISOString().slice(0, 10) })[fl.pre] || '';
const DEFAULT_FORMS = [
  { id: 'lightning', title: 'Lightning / Static Discharge', desc: 'Report a lightning strike or static discharge', fields: [
    { k: 'when', label: 'Time of occurrence relative to the event', type: 'radio', opts: ['Before', 'After', 'None'] },
    { k: 'comm', label: 'Static in Comm/Nav', type: 'radio', opts: ['Before', 'After', 'None'] },
    { k: 'elmo', label: "Was St. Elmo's fire (bluish electrical discharge or corona) visible before strike?", type: 'radio', opts: ['Yes', 'No'] },
    { k: 'sys', label: 'Interference (I) or Outage (O) report', hint: 'Check all the following which apply and list affected systems, such as dimming of cabin lights, total system outage, etc.', type: 'checkgrid', rows: ['Engines', 'Navigation', 'Communication', 'Flight Instruments', 'Flight Control', 'AC Power Sys', 'DC Power Sys'], cols: ['Interference', 'Outage'] },
    { k: 'desc', label: 'Additional Comments and descriptions', type: 'textarea' }] },
  { id: 'asr', title: 'Air Safety Report', desc: 'Report an occurrence or hazard', fields: [{ k: 'flight', label: 'Flight', pre: 'flight', req: 1 }, { k: 'reg', label: 'Registration', pre: 'reg' }, { k: 'date', label: 'Date', pre: 'date' }, { k: 'phase', label: 'Phase of flight', type: 'select', opts: ['Pre-flight', 'Taxi', 'Take-off', 'Climb', 'Cruise', 'Descent', 'Approach', 'Landing', 'Taxi-in'] }, { k: 'desc', label: 'Description', type: 'textarea', req: 1 }] },
  { id: 'feedback', title: 'Flight Feedback', desc: 'Route, OFP, scenery or EFB feedback', fields: [{ k: 'flight', label: 'Flight', pre: 'flight' }, { k: 'text', label: 'Feedback', type: 'textarea', req: 1 }] }
];
export function formsView(host, ctx) {
  const forms = S.forms.length ? S.forms : DEFAULT_FORMS; const fm = forms.find(x => x.id === S.formOpen);
  const subs = store.get('forms:all', []);
  if (!fm) { host.innerHTML = `<div class="page"><div class="pg-title">Forms</div><div class="list">${forms.map(x => `<div class="it" data-f="${x.id}">${icon('forms')}<b>${esc(x.title)}</b><small>${esc(x.desc || '')}</small>${icon('chev')}</div>`).join('')}</div>${subs.length ? `<div class="lib-h" style="margin-top:16px">Submitted (${subs.length})</div><div class="list">${subs.slice(-8).reverse().map(s => `<div class="it"><b>${esc(s.title)} <span class="muted">${esc(s.flight || '')}</span></b><small>${new Date(s.at).toUTCString().slice(5, 22)}Z</small></div>`).join('')}</div>` : ''}</div>`; $$('[data-f]', host).forEach(e => e.onclick = () => { S.formOpen = e.dataset.f; formsView(host, ctx); }); return; }
  const f = active(), draft = (S.formDraft ||= {})[fm.id] ||= {};
  host.innerHTML = `<div style="flex:1;overflow:auto"><div class="cl-t" style="border-bottom:1px solid #1d4d6b"><span id="bk">${icon('back')}</span><div style="flex:1;text-align:center;text-transform:none"><div>${esc(fm.title)}</div><small style="font-size:9px;color:#a9c7d8;font-weight:600">${new Date().toUTCString().slice(5, 22)}</small></div></div>
  <div class="cl-b" style="padding-top:10px"><button id="dl">${icon('trash')}DELETE</button><button id="sv" style="background:var(--blue);color:#06324a;border-color:var(--blue)">${icon('send')}SUBMIT</button></div>
  <div style="padding:6px 18px 40px">${fm.fields.map(fl => field(fl, draft, f)).join('')}</div></div>`;
  $$('[data-f]', host).forEach(i => { const k = i.dataset.f; i.oninput = i.onchange = () => { if (i.type === 'radio') { if (i.checked) draft[k] = i.value; } else if (i.type === 'checkbox') { draft[k] = $$(`[data-f="${k}"]:checked`, host).map(x => x.value); } else draft[k] = i.value; }; });
  $('#bk', host).onclick = () => { S.formOpen = null; formsView(host, ctx); };
  $('#dl', host).onclick = () => { delete S.formDraft[fm.id]; S.formOpen = null; formsView(host, ctx); };
  $('#sv', host).onclick = async () => {
    const miss = fm.fields.filter(x => x.req && !draft[x.k] && !prefill(x, f)); if (miss.length) { toast('Missing: ' + miss.map(m => m.label).join(', ')); return; }
    const d = { ...Object.fromEntries(fm.fields.filter(x => x.pre).map(x => [x.k, prefill(x, f)])), ...draft };
    const rec = { at: Date.now(), form: fm.id, title: fm.title, flight: f?.flight, pilot: S.profile.pilotId, data: d }; subs.push(rec); store.set('forms:all', subs); delete S.formDraft[fm.id];
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(rec, null, 2)], { type: 'application/json' })); a.download = `${fm.id}_${Date.now()}.json`; a.click();
    if (S.settings.webhook) { try { await fetch(S.settings.webhook, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(/discord/.test(S.settings.webhook) ? { content: `**${fm.title}** from ${S.profile.pilotId}\n` + Object.entries(d).map(([k, v]) => `${k}: ${v}`).join('\n') } : rec) }); } catch { } }
    toast('Form submitted'); S.formOpen = null; formsView(host, ctx);
  };
  import('../keyboard.js').then(k => k.attachKeyboard(host));
}
function field(fl, d, f) {
  const lbl = `<div style="font-size:${fl.type === 'radio' || fl.type === 'checkgrid' || fl.type === 'textarea' ? 17 : 12}px;margin:18px 0 8px">${esc(fl.label)}${fl.req ? ' *' : ''}</div>${fl.hint ? `<div style="font-size:10px;color:#cfe3ef;margin-bottom:8px">${esc(fl.hint)}</div>` : ''}`;
  if (fl.type === 'radio') return lbl + `<div class="row" style="gap:70px">${fl.opts.map(o => `<label class="radio ${d[fl.k] === o ? 'on' : ''}" style="font-size:12px"><input type="radio" name="${fl.k}" data-f="${fl.k}" value="${esc(o)}" ${d[fl.k] === o ? 'checked' : ''} style="display:none" onclick="this.parentNode.parentNode.querySelectorAll('.radio').forEach(r=>r.classList.remove('on'));this.parentNode.classList.add('on')"><i></i>${esc(o)}</label>`).join('')}</div>`;
  if (fl.type === 'checkgrid') return lbl + `<table style="width:100%;font-size:11px">${fl.rows.map(r => `<tr><td style="padding:9px 0;width:150px">${esc(r)}</td>${fl.cols.map(c => `<td><label style="display:flex;gap:8px;align-items:center"><input type="checkbox" data-f="${fl.k}" value="${esc(r + ':' + c)}" ${(d[fl.k] || []).includes(r + ':' + c) ? 'checked' : ''}>${esc(c)}</label></td>`).join('')}<td><input class="cell left" style="width:100%" data-kb="atc"></td></tr>`).join('')}</table>`;
  if (fl.type === 'textarea') return lbl + `<div class="fld"><textarea data-f="${fl.k}" data-kb="atc" style="min-height:90px">${esc(d[fl.k] ?? prefill(fl, f))}</textarea></div>`;
  if (fl.type === 'select') return lbl + `<div class="fld"><select data-f="${fl.k}">${fl.opts.map(o => `<option ${d[fl.k] === o ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select></div>`;
  return lbl + `<div class="fld"><input type="text" data-f="${fl.k}" value="${esc(d[fl.k] ?? prefill(fl, f))}" data-kb="atc"></div>`;
}
