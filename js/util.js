// Shared helpers + icon set
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const pad = (n, l = 2) => String(Math.trunc(Math.abs(n))).padStart(l, '0');
export const num = v => { const n = parseFloat(v); return Number.isFinite(n) ? n : 0; };

const MON = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const DOW = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
// time formatting: ms epoch -> "HH:MM" in UTC or with tz offset hours
export const hm = (ms, off = 0) => { if (!ms) return '--:--'; const d = new Date(ms + off * 3600e3); return pad(d.getUTCHours()) + ':' + pad(d.getUTCMinutes()); };
export const dm = (ms, off = 0) => { if (!ms) return ''; const d = new Date(ms + off * 3600e3); return pad(d.getUTCDate()) + ' ' + MON[d.getUTCMonth()]; };
export const dowDM = (ms, off = 0) => { const d = new Date(ms + off * 3600e3); return DOW[d.getUTCDay()] + ' ' + d.getUTCDate() + ' ' + MON[d.getUTCMonth()]; };
export const dmy = (ms, off = 0) => { const d = new Date(ms + off * 3600e3); return pad(d.getUTCDate()) + '-' + pad(d.getUTCMonth() + 1) + '-' + d.getUTCFullYear(); };
export const stamp = ms => { const d = new Date(ms); return pad(d.getUTCDate()) + ' ' + MON[d.getUTCMonth()] + ' ' + d.getUTCFullYear() + ' - ' + pad(d.getUTCHours()) + ':' + pad(d.getUTCMinutes()); };
export const dur = sec => { sec = Math.max(0, Math.round(sec || 0)); return pad(Math.floor(sec / 3600)) + ':' + pad(Math.floor(sec % 3600 / 60)); };
export const durDot = sec => { sec = Math.max(0, Math.round(sec || 0)); return pad(Math.floor(sec / 3600)) + '.' + pad(Math.floor(sec % 3600 / 60)); };
export const hmin = sec => { sec = Math.round(sec); const h = Math.floor(sec / 3600), m = Math.round(sec % 3600 / 60); return (h ? h + 'h' : '') + pad(m) + 'min'; };
export const zt = ms => pad(new Date(ms).getUTCHours()) + pad(new Date(ms).getUTCMinutes()) + 'Z';
export const dzt = ms => { const d = new Date(ms); return pad(d.getUTCDate()) + ' ' + pad(d.getUTCHours()) + ':' + pad(d.getUTCMinutes()) + 'Z'; };
export const MONTHS = MON;
export const int = v => Math.round(num(v)).toLocaleString('en-US', { useGrouping: false });

export const store = {
  get(k, d) { try { const v = localStorage.getItem('efb:' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('efb:' + k, JSON.stringify(v)); return true; } catch { toast('Storage full — could not save'); return false; } },
  del(k) { try { localStorage.removeItem('efb:' + k); } catch { } },
  clear() { try { Object.keys(localStorage).filter(k => k.startsWith('efb:')).forEach(k => localStorage.removeItem(k)); } catch { } }
};

export function toast(msg, ms = 2600) {
  const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg;
  document.getElementById('toast-root').appendChild(t); setTimeout(() => t.remove(), ms);
}
export function modal(inner, cls = '') {
  const root = document.getElementById('modal-root');
  const b = document.createElement('div'); b.className = 'mback';
  b.innerHTML = `<div class="modal ${cls}">${inner}</div>`;
  root.appendChild(b);
  const close = () => b.remove();
  b.addEventListener('mousedown', e => { if (e.target === b && !cls.includes('sticky')) close(); });
  return { el: b.firstChild, back: b, close };
}
export function debounce(fn, ms = 300) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }

const P = {
  plane: '<path d="M2.5 14.5l8-3.2V5.2a1.5 1.5 0 013 0v6.1l8 3.2v2l-8-1.6v3.7l2.3 1.6v1.5L12 20.6l-3.8 1.3v-1.5l2.3-1.6v-3.7l-8 1.6z"/>',
  wx: '<circle cx="9" cy="9" r="3.2"/><path d="M9 2.5v1.6M3 9H1.6M4.6 4.6l1 1M13.4 4.6l-1 1"/><path d="M8 20.5h9.5a3.4 3.4 0 00.4-6.8 5 5 0 00-9.6 1.2A2.9 2.9 0 008 20.5z"/>',
  ofp: '<path d="M17 4h-9a3.5 3.5 0 000 7h8a3.5 3.5 0 010 7H7"/><path d="M14.5 1.8L17 4l-2.5 2.2M9.5 15.8L7 18l2.5 2.2"/>',
  wb: '<path d="M12 3v17M7 20.5h10M4 7h16"/><path d="M5.5 7l-3 7a3.5 3.2 0 006 0zM18.5 7l-3 7a3.5 3.2 0 006 0z"/>',
  pencil: '<path d="M4 20l1-4L17 4l3 3L8 19z"/><path d="M14.5 6.5l3 3"/>',
  pencilplus: '<path d="M3 21l1-4L16 5l3 3L7 20z"/><path d="M13.5 7.5l3 3"/><circle cx="19" cy="19" r="3.6" fill="#0b2b43"/><path d="M19 17.2v3.6M17.2 19h3.6"/>',
  globe: '<circle cx="12" cy="12" r="9.5"/><path d="M2.5 12h19M12 2.5c3 3 3 16 0 19M12 2.5c-3 3-3 16 0 19M4.5 7h15M4.5 17h15"/>',
  send: '<path d="M21.5 2.5L2.5 10l7 3 3 7zM21.5 2.5l-12 10.5"/>',
  book: '<path d="M12 6C9.5 4.5 6 4.5 2.5 5v14c3.5-.5 7-.5 9.5 1 2.5-1.5 6-1.5 9.5-1V5c-3.500-.5-7-.5-9.500 1zM12 6v14"/>',
  forms: '<rect x="4" y="2.5" width="16" height="19" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>',
  tools: '<circle cx="9" cy="14.500" r="3.200"/><path d="M9 8.500v1.500M9 19v1.500M3.500 14.500H5M13 14.500h1.500M5 10.500l1 1M13 10.500l-1 1M5 18.500l1-1M13 18.500l-1-1"/><circle cx="17" cy="7" r="2.300"/><path d="M17 3v1.200M17 9.800V11M13 7h1.200M19.800 7H21"/>',
  dots: '<circle cx="5" cy="12" r="1.300"/><circle cx="12" cy="12" r="1.300"/><circle cx="19" cy="12" r="1.300"/>',
  profile: '<circle cx="12" cy="12" r="9.500"/><circle cx="12" cy="9.500" r="3.200"/><path d="M6.200 18.500c1.500-3 3.500-4 5.800-4s4.300 1 5.800 4"/>',
  bell: '<path d="M6 17V11a6 6 0 0112 0v6l2 2H4zM10 21a2 2 0 004 0"/>',
  refresh: '<path d="M20 11a8 8 0 00-14.500-3.500M4 4v4h4M4 13a8 8 0 0014.500 3.500M20 20v-4h-4"/>',
  headset: '<path d="M4 14v-2a8 8 0 0116 0v2"/><rect x="2.500" y="13" width="4" height="6.500" rx="1.500"/><rect x="17.500" y="13" width="4" height="6.500" rx="1.500"/><path d="M19.500 19.500c0 1.500-2 2-5 2"/>',
  fuel: '<path d="M4 21V5a2 2 0 012-2h7a2 2 0 012 2v16M3 21h13M15 9h2.500a2 2 0 012 2v6a1.500 1.500 0 003 0V9l-3-3"/><rect x="6.500" y="6" width="6" height="4"/>',
  clock: '<circle cx="12" cy="12" r="9.500"/><path d="M12 6v6l4 2.500"/>',
  route: '<path d="M17 4h-9a3.500 3.500 0 000 7h8a3.500 3.500 0 010 7H7"/><path d="M14.500 1.800L17 4l-2.500 2.200M9.500 15.800L7 18l2.500 2.200"/>',
  bookmark: '<path d="M6 3h12v18l-6-4.500L6 21z"/>',
  chev: '<path d="M5 9l7 7 7-7"/>',
  chevup: '<path d="M5 15l7-7 7 7"/>',
  search: '<circle cx="10.500" cy="10.500" r="6.500"/><path d="M15.500 15.500L21 21"/>',
  sort: '<path d="M3 5h8M3 10h6M3 15h4M16 5v14M12.500 15.500L16 19l3.500-3.500"/>',
  collapse: '<path d="M12 3v7M8.500 6.500L12 10l3.500-3.500M12 21v-7M8.500 17.500L12 14l3.500 3.500M4 12h16"/>',
  warn: '<path d="M12 3L1.500 21h21zM12 10v5M12 17.500v.5"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.500v.5"/>',
  eye: '<path d="M1.500 12S5.500 5 12 5s10.500 7 10.500 7-4 7-10.500 7S1.500 12 1.500 12z"/><circle cx="12" cy="12" r="3"/>',
  check: '<path d="M4 12.500l5 5L20 6.500"/>',
  x: '<path d="M5 5l14 14M19 5L5 19"/>',
  eraser: '<path d="M4 17l9-11 7 6-6 7H8zM8 21h12"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14M10 11v6M14 11v6"/>',
  copy: '<rect x="8" y="3" width="12" height="14" rx="1.500"/><path d="M4 7v14h12"/>',
  devices: '<rect x="2.500" y="5" width="11" height="14" rx="1.500"/><rect x="15" y="9" width="6.500" height="10" rx="1.200"/>',
  plus: '<circle cx="12" cy="12" r="10"/><path d="M12 7v10M7 12h10"/>',
  updown: '<path d="M12 3v7M9 6.500l3-3 3 3M12 21v-7M9 17.500l3 3 3-3M5 12h14"/>',
  sliders: '<path d="M4 7h16M4 12h16M4 17h16"/><circle cx="9" cy="7" r="2" fill="#12405a"/><circle cx="15" cy="12" r="2" fill="#12405a"/><circle cx="8" cy="17" r="2" fill="#12405a"/>',
  atc: '<circle cx="12" cy="9" r="2"/><path d="M12 11v10M7 5.500a7 7 0 000 7M17 5.500a7 7 0 010 7M4 3.500a11 11 0 000 11M20 3.500a11 11 0 010 11"/>',
  pdf: '<path d="M6 2.500h8l5 5V21.500H6z"/><path d="M14 2.500v5h5M9 13h6M9 17h6"/>',
  kbd: '<rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10"/>',
  logout: '<path d="M10 4H5v16h5M14 8l5 4-5 4M19 12H9"/>',
  apt: '<path d="M3 20h18M5 20V9l7-5 7 5v11M9 20v-6h6v6M12 4v-2"/>', hl: '<path d="M9 11l-5 8h6l1-2 7-7-3-3zM14 6l3 3"/>', moon: '<path d="M20 14.5A8.500 8.500 0 019.500 4 8.500 8.500 0 1020 14.500z"/>', zoom: '<circle cx="10.500" cy="10.500" r="6.500"/><path d="M15.500 15.500L21 21M10.500 8v5M8 10.500h5"/>', list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>', back: '<path d="M19 12H5M11 6l-6 6 6 6"/>', fwd: '<path d="M5 12h14M13 6l6 6-6 6"/>', hand: '<path d="M8 12V5.500a1.500 1.500 0 013 0V11m0-6.500a1.500 1.500 0 013 0V11m0-4.500a1.500 1.500 0 013 0V13m0-4a1.500 1.500 0 013 0v5a7 7 0 01-7 7h-1a6 6 0 01-5-3l-3-5 1.500-1 3 3"/>', layers: '<path d="M12 3l9 5-9 5-9-5zM3 13l9 5 9-5M3 17.500l9 5 9-5"/>', gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>', nav: '<path d="M3 11L21 3l-8 18-2-8z"/>', env: '<rect x="3" y="5" width="18" height="14" rx="1.500"/><path d="M3 7l9 6 9-6"/>', clip: '<path d="M20 12l-8 8a5 5 0 01-7-7l9-9a3.500 3.500 0 015 5l-9 9a2 2 0 01-3-3l8-8"/>', cal: '<rect x="3" y="5" width="18" height="16" rx="1.500"/><path d="M3 10h18M8 3v4M16 3v4"/>', pause: '<path d="M8 5v14M16 5v14"/>', play: '<path d="M7 4l13 8-13 8z"/>', infoc: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.500v.5"/>',
  bksp: '<path d="M21 5H9l-6 7 6 7h12zM12.500 9.500l5 5M17.500 9.500l-5 5"/>', undo: '<path d="M9 14L4 9l5-5M4 9h11a5 5 0 010 10h-3"/>', redo: '<path d="M15 14l5-5-5-5M20 9H9a5 5 0 000 10h3"/>', kbdown: '<rect x="2" y="5" width="20" height="11" rx="2"/><path d="M6 9h.01M10 9h.01M14 9h.01M18 9h.01M7 12.500h10M9 20l3 2.500 3-2.500"/>',
  map: '<path d="M3 5.500l6-2 6 2 6-2v15l-6 2-6-2-6 2zM9 3.500v15M15 5.500v15"/>',
  rocket: '<path d="M12 2c3 2 5 6 5 10l-2 4H9l-2-4c0-4 2-8 5-10zM9 16l-2 4 3-1M15 16l2 4-3-1M12 9.500v.5"/><circle cx="12" cy="9" r="1.500"/>', checks: '<path d="M3 6l2 2 3-3.500M3 13l2 2 3-3.500M3 20l2 2M11 7h10M11 14h10M11 21h10"/>', cam: '<path d="M4 7h3l2-3h6l2 3h3v13H4z"/><circle cx="12" cy="13" r="3.500"/>', img: '<rect x="3" y="4" width="18" height="16" rx="1.500"/><circle cx="9" cy="10" r="2"/><path d="M3 18l6-5 4 3 3-2 5 4"/>', folder: '<path d="M3 6h7l2 2h9v11H3z"/>', ext: '<path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6"/>',
  line: '<path d="M4 20L20 4"/>', text: '<path d="M5 6V4h14v2M12 4v16M9 20h6"/>', draw: '<path d="M3 17c4-8 6 4 9-3s5-6 9-4"/>'
};
export const icon = (n, cls = '') => `<svg class="i ${cls}" viewBox="0 0 24 24">${P[n] || ''}</svg>`;
