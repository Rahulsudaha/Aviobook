// On-screen EFB keyboard (Aviobook style): rounded keys, QWERTY + numpad, context quick-key rows (ATC / WX / General).
import { icon } from './util.js';
import { S } from './state.js';

const QUICK = {
  WX: [['RVR', 'CAVOK', 'FEW', 'SCT', 'BKN', 'OVC', 'VV', 'QNH', 'QFE', 'BECMG', 'TEMPO'], ['ILS', 'BIRDS', 'WIP', 'TWY', 'RWY', 'CLSD', 'NOSIG'], ['MI', 'SH', 'BC', 'VC', 'FZ', 'TS', 'RA', 'DZ', 'SN', 'SG', 'FG', 'BR', 'HZ']],
  ATC: [['CLEARED', 'SQUAWK', 'SID', 'STAR', 'QNH', 'RWY', 'HDG', 'FL', 'DCT', 'CLIMB', 'DESCEND'], ['PUSHBACK', 'TAXI', 'HOLD', 'LINE UP', 'CONTACT', 'MAINTAIN', 'EXPECT'], ['ILS', 'VOR', 'RNAV', 'TRANS', 'ALT', 'FREQ', '121.5']],
  General: [['NA', 'NIL', 'N/A', 'OK', 'YES', 'NO']]
};
const R1 = 'QWERTYUIOP', R2 = 'ASDFGHJKL', R3 = 'ZXCVBNM,.';
let cur = null, ctxName = 'ATC', mode = 'efb', shift = false, sym = false, spacer = null;
const useKb = () => S.settings.kbd === 'on' || (S.settings.kbd !== 'off' && matchMedia('(pointer:coarse)').matches);

export function attachKeyboard(root) {
  if (!useKb()) return;
  root.querySelectorAll('input[data-kb],textarea[data-kb]').forEach(el => {
    el.setAttribute('inputmode', 'none');
    el.addEventListener('focus', () => { cur = el; const k = el.dataset.kb; ctxName = k === 'atc' ? 'ATC' : k === 'wx' ? 'WX' : 'General'; if (k === 'num' || k === 'std') mode = 'std'; else if (mode === 'std' && k === 'atc') mode = 'efb'; show(); setTimeout(() => el.scrollIntoView({ block: 'center', behavior: 'smooth' }), 150); });
  });
}
function hide() { const r = document.getElementById('kb-root'); r.innerHTML = ''; if (spacer) { spacer.style.paddingBottom = spacer._old || ''; spacer = null; } cur = null; }
function ins(t) {
  if (!cur) return; const s = cur.selectionStart ?? cur.value.length, e = cur.selectionEnd ?? s;
  cur.value = cur.value.slice(0, s) + t + cur.value.slice(e); const p = s + t.length; cur.setSelectionRange(p, p);
  cur.dispatchEvent(new Event('input', { bubbles: true })); cur.dispatchEvent(new Event('change', { bubbles: true }));
}
function back() { if (!cur) return; const s = cur.selectionStart, e = cur.selectionEnd; if (s !== e) ins(''); else if (s > 0) { cur.value = cur.value.slice(0, s - 1) + cur.value.slice(e); cur.setSelectionRange(s - 1, s - 1); cur.dispatchEvent(new Event('input', { bubbles: true })); cur.dispatchEvent(new Event('change', { bubbles: true })); } }
const q = s => String(s).replace(/"/g, '&quot;');
function show() {
  const root = document.getElementById('kb-root');
  const k = (c, cls = '', d = c) => `<button class="kbk ${cls}" data-k="${q(d)}">${c}</button>`;
  const L = x => shift ? x.toUpperCase() : x.toLowerCase();
  const rows = sym ? ['[]{}#%^*+=', '_/:;()€&@', '.,?!\'"'] : [R1, R2, R3];
  const letters = rows.map((r, i) => `<div class="kbr ${i === 1 ? 'ind' : ''}">${i === 2 ? k(icon('chevup'), 'fn w2', '__shift') : ''}${[...r].map(c => k(sym ? c : L(c), '', sym ? c : L(c))).join('')}${i === 0 ? k(icon('bksp'), 'fn w2', '__bs') : i === 1 ? k('return', 'fn w2', '\n') : k(icon('chevup'), 'fn w2', '__shift')}</div>`).join('');
  root.innerHTML = `<div class="kb"><div class="kbt"><button data-k="__mode" title="Keyboard">${icon('kbd')}</button><button data-k="__undo" title="Undo">${icon('undo')}</button><button data-k="__redo" title="Redo">${icon('redo')}</button><button data-k="__paste" title="Paste">${icon('copy')}</button>
    ${mode === 'efb' ? `<select id="kc" class="kbsel">${Object.keys(QUICK).map(x => `<option ${x === ctxName ? 'selected' : ''}>${x}</option>`).join('')}</select>` : ''}
    <div class="kbtg"><button data-m="efb" class="${mode === 'efb' ? 'on' : ''}">EFB keyboard</button><button data-m="std" class="${mode === 'std' ? 'on' : ''}">Standard keyboard</button></div><button class="kbdone" data-k="__done">Done</button></div>
    ${mode === 'efb' ? `<div class="kbq">${(QUICK[ctxName] || []).map(row => `<div>${row.map(w => `<button data-k="${q(w + ' ')}">${w}</button>`).join('')}</div>`).join('')}</div>` : ''}
    <div class="kbm"><div class="kbl">${letters}<div class="kbr">${k(sym ? 'ABC' : '.?123', 'fn w15', '__sym')}${k('&nbsp;', 'sp', ' ')}${k('+', '', '+')}${k('-', '', '-')}${k('/', '', '/')}${k(icon('kbdown'), 'fn', '__done')}</div></div>
    <div class="kbn">${'789456123'.split('').map(n => k(n, '', n)).join('')}${k('0', 'z', '0')}${k('.', '', '.')}</div></div></div>`;
  const h = root.firstChild.offsetHeight; const sc = cur && cur.closest('.page,.bd,.modal'); if (sc && sc !== spacer) { if (spacer) spacer.style.paddingBottom = spacer._old || ''; spacer = sc; sc._old = sc.style.paddingBottom; } if (spacer) spacer.style.paddingBottom = (h + 24) + 'px';
  root.querySelectorAll('[data-k]').forEach(b => { b.onpointerdown = e => { e.preventDefault(); const v = b.dataset.k;
    if (v === '__done') { cur?.blur(); hide(); } else if (v === '__bs') back(); else if (v === '__shift') { shift = !shift; show(); } else if (v === '__sym') { sym = !sym; show(); }
    else if (v === '__undo') document.execCommand?.('undo'); else if (v === '__redo') document.execCommand?.('redo'); else if (v === '__mode') { mode = mode === 'efb' ? 'std' : 'efb'; show(); }
    else if (v === '__paste') navigator.clipboard?.readText().then(t => ins(t)).catch(() => { }); else { ins(v); if (shift && !sym) { shift = false; show(); } } }; });
  root.querySelectorAll('[data-m]').forEach(b => b.onpointerdown = e => { e.preventDefault(); mode = b.dataset.m; show(); });
  const kc = root.querySelector('#kc'); if (kc) kc.onchange = () => { ctxName = kc.value; show(); };
}
document.addEventListener('pointerdown', e => { if (cur && !e.target.closest('.kb') && e.target !== cur && !e.target.closest('input,textarea')) hide(); });
