// Document viewer like Aviobook: toolbar (back / pan / pen / highlighter / eraser / colour | title | prev next / search / pages / dark / zoom),
// page strip, "1 of N", annotations kept per document. PDFs via pdf.js (cdnjs, pinned), images natively.
import { $, $$, icon, esc, toast, store } from '../util.js';
import { S } from '../state.js';
import { idbGet } from './idb.js';

let pdfjs = null;
async function lib() {
  if (pdfjs) return pdfjs;
  await new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js'; s.onload = res; s.onerror = () => rej(new Error('pdf.js unavailable offline')); document.head.appendChild(s); });
  pdfjs = window.pdfjsLib; pdfjs.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
  return pdfjs;
}
export const isImg = d => /\.(png|jpe?g|gif|webp|svg)$/i.test(d.file || d.url || d.title || '') || (d.mime || '').startsWith('image/');
const made = new Map(); // OFPs generated from the flight data, one per release
async function src(d) { if (d.ofp) { const f = S.flights.find(x => x.id === d.ofp); if (!f) return null; const k = f.id + ':' + f.fetchedAt; if (!made.has(k)) { const m = await import('../ofpdoc.js'); made.set(k, URL.createObjectURL(m.ofpPdf(f, S.settings))); } return made.get(k); } if (d.url) return d.url; if (d.local) { const b = await idbGet(d.local); return b ? URL.createObjectURL(b) : null; } return 'docs/' + encodeURI(d.file); }

export async function thumb(d, el) {
  try {
    const u = await src(d); if (!u) return;
    if (isImg(d)) { el.innerHTML = `<img src="${u}" alt="" loading="lazy">`; return; }
    const L = await lib(); const pdf = await L.getDocument(u).promise; const p = await pdf.getPage(1);
    const v = p.getViewport({ scale: 0.4 }); const c = document.createElement('canvas'); c.width = v.width; c.height = v.height;
    await p.render({ canvasContext: c.getContext('2d'), viewport: v }).promise; el.innerHTML = ''; el.appendChild(c);
  } catch { /* keep icon */ }
}

// Full-text pages of a PDF (cached) for Library search
const textCache = {};
export async function pdfPages(d) {
  const k = d.file || d.url || d.title; if (textCache[k]) return textCache[k]; if (isImg(d)) return (textCache[k] = []);
  try { const L = await lib(); const u = await src(d); const pdf = await L.getDocument(u).promise; const out = []; for (let i = 1; i <= Math.min(pdf.numPages, 300); i++) { const t = await (await pdf.getPage(i)).getTextContent(); out.push(t.items.map(x => x.str).join(' ').toLowerCase()); } return (textCache[k] = out); } catch { return (textCache[k] = []); }
}
const COLORS =['#7fd6ff', '#ffd23a', '#ff5a4a', '#37d67a', '#ffffff'];
export async function openDoc(d) {
  if (!d) return;
  document.querySelector('.dv')?.remove();
  const key = 'ink:' + (d.file || d.url || d.title), saved = store.get(key, {});
  const w = document.createElement('div'); w.className = 'dv dk';
  w.innerHTML = `<div class="tb"><button id="x" title="Back">${icon('back')}</button><button data-t="pan" class="on" title="Pan">${icon('hand')}</button><button data-t="pen" title="Pen">${icon('pencil')}</button><button data-t="hl" title="Highlighter">${icon('hl')}</button><button data-t="er" title="Eraser">${icon('eraser')}</button><button id="col" title="Colour"><span class="dot" style="background:${COLORS[0]}"></span></button>
    <div class="ttl">${esc(d.title)}</div><button id="pv" title="Previous">${icon('back')}</button><button id="nx" title="Next">${icon('fwd')}</button><span class="sw"></span><button id="sr" title="Search">${icon('search')}</button><button id="tn" title="Pages">${icon('list')}</button><button id="dk" class="on" title="Dark mode">${icon('moon')}</button><button id="zm" title="Zoom">${icon('zoom')}</button></div>
    <div class="vw" id="vw"><div class="empty" style="margin:auto">Loading…</div></div><div class="th" id="th"></div><div class="ft"><span>${esc(d.title)}</span><button id="ht">HIDE THUMBNAILS</button></div>`;
  document.body.appendChild(w);
  const vw = $('#vw', w), th = $('#th', w); let tool = 'pan', col = COLORS[0], page = 1, zoom = 1, total = 1, pages = [], mode = isImg(d) ? 'img' : 'pdf', pdf = null;
  const close = () => { store.set(key, saved); w.remove(); }; $('#x', w).onclick = close;
  const setTool = t => { tool = t; $$('[data-t]', w).forEach(b => b.classList.toggle('on', b.dataset.t === t)); $$('canvas.ink', w).forEach(c => c.style.pointerEvents = t === 'pan' ? 'none' : 'auto'); };
  $$('[data-t]', w).forEach(b => b.onclick = () => setTool(b.dataset.t));
  $('#col', w).onclick = () => { col = COLORS[(COLORS.indexOf(col) + 1) % COLORS.length]; $('#col .dot', w).style.background = col; };
  $('#dk', w).onclick = e => { w.classList.toggle('dk'); e.currentTarget.classList.toggle('on'); };
  $('#tn', w).onclick = $('#ht', w).onclick = () => { th.classList.toggle('hide'); $('#ht', w).textContent = th.classList.contains('hide') ? 'SHOW THUMBNAILS' : 'HIDE THUMBNAILS'; };
  $('#zm', w).onclick = () => { zoom = zoom >= 2.5 ? 1 : zoom + 0.5; show(page); };
  const u = await src(d); if (!u) { vw.innerHTML = '<div class="empty" style="margin:auto">File not found</div>'; return; }
  try {
    if (mode === 'pdf') { const L = await lib(); pdf = await L.getDocument(u).promise; total = pdf.numPages; } else total = 1;
  } catch (e) { vw.innerHTML = `<div class="empty" style="margin:auto">Could not open this document (${esc(e.message)}).<br><br><a class="btn" style="color:#fff" href="${u}" target="_blank">OPEN IN NEW TAB</a></div>`; return; }

  async function drawPage(n, host, scaleW) {
    const c = document.createElement('canvas'); c.className = 'pc';
    if (mode === 'img') { const im = await new Promise(r => { const i = new Image(); i.onload = () => r(i); i.src = u; }); const s = scaleW / im.width; c.width = im.width * s * devicePixelRatio; c.height = im.height * s * devicePixelRatio; c.style.width = im.width * s + 'px'; c.style.height = im.height * s + 'px'; c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); }
    else { const p = await pdf.getPage(n); const v0 = p.getViewport({ scale: 1 }); const s = (scaleW / v0.width) * devicePixelRatio; const v = p.getViewport({ scale: s }); c.width = v.width; c.height = v.height; c.style.width = v.width / devicePixelRatio + 'px'; c.style.height = v.height / devicePixelRatio + 'px'; await p.render({ canvasContext: c.getContext('2d'), viewport: v }).promise; }
    host.appendChild(c); return c;
  }
  async function show(n) {
    page = Math.max(1, Math.min(total, n)); vw.innerHTML = ''; const wrap = document.createElement('div'); wrap.className = 'pgw'; vw.appendChild(wrap);
    const maxW = Math.min(vw.clientWidth - 24, 900) * zoom; const c = await drawPage(page, wrap, maxW);
    const ink = document.createElement('canvas'); ink.className = 'ink'; ink.width = c.width; ink.height = c.height; wrap.appendChild(ink); const g = ink.getContext('2d');
    if (saved[page]) { const im = new Image(); im.onload = () => g.drawImage(im, 0, 0, ink.width, ink.height); im.src = saved[page]; }
    let dr = false, lx = 0, ly = 0; const P = e => { const b = ink.getBoundingClientRect(); return [(e.clientX - b.left) * ink.width / b.width, (e.clientY - b.top) * ink.height / b.height]; };
    ink.onpointerdown = e => { if (tool === 'pan') return; dr = true; ink.setPointerCapture(e.pointerId); [lx, ly] = P(e); };
    ink.onpointermove = e => { if (!dr) return; const [x, y] = P(e), k = devicePixelRatio; g.lineCap = g.lineJoin = 'round'; g.globalCompositeOperation = tool === 'er' ? 'destination-out' : 'source-over'; g.strokeStyle = col; g.globalAlpha = tool === 'hl' ? 0.35 : 1; g.lineWidth = (tool === 'er' ? 22 : tool === 'hl' ? 16 : 2.6) * k; g.beginPath(); g.moveTo(lx, ly); g.lineTo(x, y); g.stroke(); lx = x; ly = y; };
    ink.onpointerup = () => { if (!dr) return; dr = false; saved[page] = ink.toDataURL(); store.set(key, saved); };
    setTool(tool);
    const pn = document.createElement('div'); pn.className = 'pn'; pn.textContent = `${page} of ${total}`; vw.appendChild(pn);
    $$('#th > *', w).forEach((t, i) => t.classList.toggle('cur', i + 1 === page));
  }
  $('#pv', w).onclick = () => show(page - 1); $('#nx', w).onclick = () => show(page + 1);
  $('#sr', w).onclick = async () => {
    if (mode !== 'pdf') { toast('Search works on PDF text'); return; }
    const q = prompt('Search document'); if (!q) return;
    for (let i = 0; i < total; i++) { const n = ((page + i) % total) + 1; const t = await (await pdf.getPage(n)).getTextContent(); if (t.items.map(x => x.str).join(' ').toLowerCase().includes(q.toLowerCase())) { show(n); return; } }
    toast('No match');
  };
  await show(1);
  th.innerHTML = ''; for (let i = 1; i <= Math.min(total, 40); i++) { const h = document.createElement('div'); th.appendChild(h); h.onclick = () => show(i); if (mode === 'pdf') { const p = await pdf.getPage(i); const v = p.getViewport({ scale: 0.2 }); const c = document.createElement('canvas'); c.width = v.width; c.height = v.height; h.appendChild(c); p.render({ canvasContext: c.getContext('2d'), viewport: v }); } else { h.innerHTML = `<img src="${u}" style="height:50px">`; } }
  $$('#th > *', w).forEach((t, i) => t.classList.toggle('cur', i + 1 === page));
}
