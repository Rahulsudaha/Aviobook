import { $, $$, icon, esc, toast, hm, dm } from '../util.js';
import { S, active, ud, save } from '../state.js';
import { noFlight } from './common.js';
import { idbPut, idbGet, idbDel } from './idb.js';

// Notes: per-flight list of Scratchpad (ink), Text, camera/library images — same menu as the real app.
const PLANE = `<svg viewBox="0 0 300 220" fill="none"><path d="M60 190c-30-10-40-40-10-50s60 30 90 20 20-50 60-60" stroke="#6fa3c0" stroke-width="2" stroke-dasharray="6 6" stroke-linecap="round"/><path d="M200 70l80-30-35 85-18-30z" fill="#e8eef2"/><path d="M227 95l53-55-70 38z" fill="#b7c9d4"/></svg>`;
const notesOf = () => (ud().notesList ||= []);
const label = n => n.type === 'ink' ? 'Scratchpad' : n.type === 'img' ? 'Image' : 'Text';

function editor(box, n, f, redo) {
  box.innerHTML = '';
  const pap = document.createElement('div'); pap.className = 'paper2'; box.appendChild(pap);
  if (n.type === 'text') { const t = document.createElement('textarea'); t.value = n.text || ''; t.dataset.kb = 'atc'; t.placeholder = 'Type here…'; t.oninput = () => { n.text = t.value; n.title = (t.value.split('\n')[0] || 'Text').slice(0, 40); save(); }; pap.appendChild(t); import('../keyboard.js').then(k => k.attachKeyboard(pap)); }
  if (n.type === 'img') { idbGet(n.key).then(b => { if (b) { const i = document.createElement('img'); i.src = URL.createObjectURL(b); pap.appendChild(i); } }); }
  if (n.type === 'ink') {
    const cv = document.createElement('canvas'); pap.appendChild(cv); pap.style.touchAction = 'none'; let drawing = false, lx = 0, ly = 0, tool = 'pen';
    const bar = document.createElement('div'); bar.style.cssText = 'position:absolute;left:8px;top:8px;display:flex;gap:6px;z-index:3'; bar.innerHTML = `<button class="btn o sq" data-t="pen">${icon('draw')}</button><button class="btn o sq" data-t="erase">${icon('eraser')}</button><button class="btn o sq" data-t="clear">${icon('trash')}</button>`; pap.appendChild(bar);
    const size = () => { const r = pap.getBoundingClientRect(), d = devicePixelRatio || 1; cv.width = r.width * d; cv.height = r.height * d; if (n.draw) { const im = new Image(); im.onload = () => cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height); im.src = n.draw; } }; requestAnimationFrame(size);
    const g = () => cv.getContext('2d'), P = e => { const b = cv.getBoundingClientRect(), d = cv.width / b.width; return [(e.clientX - b.left) * d, (e.clientY - b.top) * d]; };
    pap.onpointerdown = e => { if (e.target.closest('button')) return; drawing = true; pap.setPointerCapture(e.pointerId); [lx, ly] = P(e); };
    pap.onpointermove = e => { if (!drawing) return; const [x, y] = P(e), c = g(); c.lineCap = c.lineJoin = 'round'; c.lineWidth = (tool === 'erase' ? 26 : 3.2) * (devicePixelRatio || 1); c.globalCompositeOperation = tool === 'erase' ? 'destination-out' : 'source-over'; c.strokeStyle = '#7fd6ff'; c.beginPath(); c.moveTo(lx, ly); c.lineTo(x, y); c.stroke(); lx = x; ly = y; };
    pap.onpointerup = () => { if (drawing) { drawing = false; n.draw = cv.toDataURL(); save(); } };
    $$('[data-t]', bar).forEach(b => b.onclick = () => { if (b.dataset.t === 'clear') { g().clearRect(0, 0, cv.width, cv.height); n.draw = null; save(); } else tool = b.dataset.t; });
  }
}
export function notesView(host, ctx) {
  const f = active(); if (!f) { host.innerHTML = `<div class="page">${noFlight()}</div>`; return; }
  const list = notesOf(); let sel = S.noteSel && list.find(x => x.id === S.noteSel);
  host.innerHTML = `<div class="nts"><div class="l"><div class="hd"><span>Notes</span><span class="sp"></span><button class="btn o sq" id="dv">${icon('devices')}</button></div>
    ${list.length ? list.slice().reverse().map(n => `<div class="it ${sel && sel.id === n.id ? 'on' : ''}" data-id="${n.id}">${esc(n.title || label(n))}<small>${label(n)} · ${dm(n.at)} ${hm(n.at)}Z</small></div>`).join('') : ''}</div>
    <div class="rp"><div class="tr">${sel ? `<button class="btn o sq" id="del" title="Delete">${icon('trash')}</button>` : ''}<button class="btn o sq fill" id="new" title="New note">${icon('forms')}</button></div>
    <div id="ed" style="flex:1;position:relative">${sel ? '' : `<div class="pp">${PLANE}</div>`}</div></div></div>`;
  $$('.nts .it', host).forEach(i => i.onclick = () => { S.noteSel = i.dataset.id; notesView(host, ctx); });
  if (sel) editor($('#ed', host), sel, f);
  $('#dv', host).onclick = () => toast('Single device — no sync partner');
  $('#del', host)?.addEventListener('click', async () => { if (!confirm('Delete this note?')) return; if (sel.key) await idbDel(sel.key); ud().notesList = list.filter(x => x.id !== sel.id); S.noteSel = null; save(); notesView(host, ctx); });
  $('#new', host).onclick = e => { e.stopPropagation(); if ($('.menu', host)) { $('.menu', host).remove(); return; } const m = document.createElement('div'); m.className = 'menu'; m.innerHTML = `<div class="lb">DEFAULT</div><div class="gr"><button data-n="cam">Use camera ${icon('cam')}</button><button data-n="ink">Scratchpad ${icon('pencil')}</button><button data-n="lib">Image from library ${icon('img')}</button><button data-n="text">Text <b>Aa</b></button></div>`; $('.rp', host).appendChild(m);
    $$('[data-n]', m).forEach(b => b.onclick = () => { m.remove(); create(b.dataset.n, host, ctx); }); setTimeout(() => document.addEventListener('click', function h() { m.remove(); document.removeEventListener('click', h); }), 0); };
}
function create(kind, host, ctx) {
  const n = { id: 'n' + Date.now(), type: kind === 'cam' || kind === 'lib' ? 'img' : kind, at: Date.now(), title: '' }; const push = () => { notesOf().push(n); S.noteSel = n.id; save(); notesView(host, ctx); };
  if (kind === 'ink' || kind === 'text') { n.title = kind === 'ink' ? 'Scratchpad' : 'Text'; push(); return; }
  const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*'; if (kind === 'cam') i.setAttribute('capture', 'environment');
  i.onchange = async () => { const file = i.files[0]; if (!file) return; n.key = `${S.activeId}:${n.id}`; n.title = file.name || 'Photo'; await idbPut(n.key, file); push(); }; i.click();
}
// Top-bar pencil: quick scratchpad = new ink note, then open Notes
export function scratchpad() {
  const f = active(); if (!f) { toast('Add a flight first'); return; }
  const n = { id: 'n' + Date.now(), type: 'ink', at: Date.now(), title: 'Scratchpad' }; notesOf().push(n); S.noteSel = n.id; save(); window.__go('notes');
}
