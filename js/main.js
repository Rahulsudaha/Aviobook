import { $, $$, icon, hm, dm, esc, toast, modal, store } from './util.js';
import { S, on, active, loadConfig, refreshWx, save, syncSimbrief, emit, loadBrief } from './state.js';
import { attachKeyboard } from './keyboard.js';
import { loginView, settingsView } from './views/login.js';
import { flightsView } from './views/flights.js';
import { briefingView } from './views/briefing.js';
import { ofpView } from './views/ofp.js';
import { wbView } from './views/wb.js';
import { notesView, scratchpad } from './views/notes.js';
import { globeView } from './views/globe.js';
import { libraryView, formsView } from './views/library.js';
import { toolsView } from './views/tools.js';
import { profileView } from './views/profile.js';

import { checklistsView } from './views/checklists.js';
// Order and behaviour follow the real app: main tabs | Links (rocket) | ⋯ | last slot (Checklists, or the overflow tab currently open)
const TABS = [
  { id: 'flight', ic: 'plane', lb: '', view: flightsView },
  { id: 'briefing', ic: 'wx', lb: 'Briefing', view: briefingView, badge: true },
  { id: 'ofp', ic: 'ofp', lb: 'OFP', view: ofpView },
  { id: 'wb', ic: 'wb', lb: 'W&B', view: wbView },
  { id: 'notes', ic: 'pencil', lb: 'Notes', view: notesView },
  { id: 'globe', ic: 'globe', lb: 'Globe', view: globeView },
  { id: 'checklists', ic: 'check', lb: 'Checklists', view: checklistsView, slot: true },
  { id: 'library', ic: 'book', lb: 'Library', view: libraryView, slot: true },
  { id: 'forms', ic: 'forms', lb: 'Forms', view: formsView, slot: true },
  { id: 'tools', ic: 'tools', lb: 'Tools', view: toolsView, slot: true },
  { id: 'profile', ic: 'profile', lb: 'Profile', view: profileView, slot: true }
];
const MAIN = ['flight', 'briefing', 'ofp', 'wb', 'notes', 'globe'];
const LINKS = () => (S.cfg?.links || [{ title: 'SimBrief', url: 'https://dispatch.simbrief.com' }, { title: 'VATSIM flight plan', url: 'https://my.vatsim.net/pilots/flightplan' }, { title: '6E Virtual website', url: '' }, { title: '6E Virtual Discord', url: '' }]);
export const nav = { tab: 'flight', sub: {} };
export function go(tab, sub) { nav.tab = tab; if (sub) nav.sub[tab] = sub; draw(); }
window.__go = go;

let cleanup = null, clockT = null;
const app = $('#app');

function topInfo() {
  const f = active();
  if (!f) return `<div class="fi"><span>No active flight</span></div>`;
  const t = f.times;
  return `<div class="fi"><div class="l1"><span>${icon('plane')}${esc(f.flight)} - ${esc(f.callsign)}</span><span>${icon('route')}${esc(f.reg)} - ${esc(f.typeName || f.typeIcao)}</span></div>
    <div class="l2"><span>${icon('plane')}${esc(f.dep.icao)}</span><span>${icon('plane')}${esc(f.arr.icao)}</span><span>${icon('clock')}${dm(t.out)} ${hm(t.out)} <b class="gt">&gt;</b> ${hm(t.in)}</span></div></div>`;
}
function shell() {
  const unread = unreadCount();
  app.innerHTML = `
  <div class="topbar">
    <div class="clock" id="clock"></div>
    <div id="topinfo" style="flex:1;min-width:0">${topInfo()}</div>
    <div class="acts">
      <button id="b-pad" title="Scratchpad">${icon('pencilplus')}</button>
      <button id="b-bell" title="Notifications">${icon('bell')}${unread ? `<span class="dot">${unread}</span>` : ''}</button>
      <button id="b-sync" title="Refresh">${icon('refresh')}</button>
    </div>
  </div>
  <div class="main" id="main"></div>
  <div class="tabbar" id="tabbar"></div>`;
  tick(); clearInterval(clockT); clockT = setInterval(tick, 1000 * 10);
  $('#b-pad').onclick = () => scratchpad();
  $('#b-bell').onclick = () => { go('briefing', 'flightbox'); };
  $('#b-sync').onclick = doSync;
  drawTabs();
}
function unreadCount() { return S.messages.filter(m => !S.read[m.id]).length; }
function tick() { const c = $('#clock'); if (c) { const d = new Date(); c.textContent = hm(d.getTime()) + ' UTC'; } }
export async function doSync(manual = true) {
  const b = $('#b-sync'); if (!b || S.busy) return; S.busy = true; b.querySelector('svg').classList.add('spin');
  try {
    if (manual && (S.profile.simbrief || S.profile.simbriefId)) { try { await syncSimbrief(); } catch (e) { toast('SimBrief: ' + e.message); } }
    await refreshWx(); toast('Updated ' + hm(Date.now()) + 'Z');
  } finally { S.busy = false; b.querySelector('svg')?.classList.remove('spin'); draw(); }
}
function drawTabs() {
  const tb = $('#tabbar'); if (!tb) return; const unread = unreadCount();
  const narrow = innerWidth < 700, mainIds = narrow ? MAIN.slice(0, 5) : MAIN;
  const slotTab = TABS.find(t => t.id === nav.tab && t.slot) || TABS.find(t => t.id === 'checklists');
  const btn = t => `<button class="tb ${nav.tab === t.id ? 'on' : ''}" data-t="${t.id}">${icon(t.ic)}${t.lb ? `<span>${t.lb}</span>` : ''}${t.badge && unread ? `<span class="bd">${unread}</span>` : ''}</button>`;
  tb.innerHTML = mainIds.map(id => btn(TABS.find(t => t.id === id))).join('') + `<button class="tb rkt" id="b-links" title="Links"><span class="circ">${icon('rocket')}</span></button><div class="sep"></div><button class="tb more" id="b-more"><span class="circ">${icon('dots')}</span></button>` + (narrow ? '' : btn(slotTab));
  $$('.tb[data-t]', tb).forEach(b => b.onclick = () => go(b.dataset.t));
  const pop = (items, cls, onPick) => { $('.morepop')?.remove(); const p = document.createElement('div'); p.className = 'morepop ' + cls; p.innerHTML = items.join(''); tb.appendChild(p); $$('[data-m]', p).forEach(b => b.onclick = () => { p.remove(); onPick(b.dataset.m); }); setTimeout(() => document.addEventListener('click', function h(e) { if (!p.contains(e.target)) { p.remove(); document.removeEventListener('click', h); } }), 0); };
  $('#b-links').onclick = e => { e.stopPropagation(); pop(LINKS().map((l, i) => `<button data-m="${i}">${l.title}<span class="ext">${icon('fwd')}</span></button>`), 'lnk', i => { const l = LINKS()[i]; if (l.url) window.open(l.url, '_blank', 'noopener'); else toast('Add this link URL in config/app.json'); }); };
  $('#b-more').onclick = e => {
    e.stopPropagation(); const over = TABS.filter(t => t.slot && (narrow || t.id !== slotTab.id)).map(t => `<button data-m="${t.id}">${icon(t.ic)}${t.lb}</button>`);
    const extra = narrow ? MAIN.slice(5).map(id => TABS.find(t => t.id === id)).map(t => `<button data-m="${t.id}">${icon(t.ic)}${t.lb || 'Flights'}</button>`) : [];
    pop([...extra, ...over, `<button data-m="settings">${icon('sliders')}Settings</button>`, `<button data-m="sync">${icon('refresh')}Sync SimBrief</button>`, `<button data-m="logout">${icon('logout')}Sign out</button>`], 'ovf', m => { if (m === 'settings') settingsView(draw); else if (m === 'sync') doSync(true); else if (m === 'logout') { S.session = null; save(); boot(); } else go(m); });
  };
}
export function draw() {
  if (!S.session) return;
  if (!$('#main')) shell();
  $('#topinfo').innerHTML = topInfo(); drawTabs();
  const t = TABS.find(x => x.id === nav.tab) || TABS[0];
  const host = $('#main'); if (cleanup) { try { cleanup(); } catch { } cleanup = null; }
  host.innerHTML = '';
  cleanup = t.view(host, { sub: nav.sub[t.id], setSub: s => { nav.sub[t.id] = s; draw(); }, redraw: draw }) || null;
  if (['ofp', 'wb', 'tools', 'forms', 'fdpro', 'library', 'profile', 'notes'].includes(t.id)) host.querySelectorAll('.page').forEach(p => p.classList.add('zl'));
  attachKeyboard(host);
}
export function boot() {
  if (!S.session) { app.innerHTML = ''; loginView(app, () => { shell(); draw(); }); return; }
  shell(); draw();
}
const rs = () => { if (S.session) { drawTabs(); } }; addEventListener('resize', rs); addEventListener('orientationchange', () => setTimeout(rs, 200));
// iPad: block pinch / double-tap zoom so the layout stays fixed like a native app
['gesturestart', 'gesturechange'].forEach(e => document.addEventListener(e, ev => ev.preventDefault()));
let lastTap = 0; document.addEventListener('touchend', e => { const n = Date.now(); if (n - lastTap < 300 && !e.target.closest('input,textarea,.gv')) e.preventDefault(); lastTap = n; }, { passive: false });

(async () => {
  await loadConfig();
  if (!store.get('seed6922c', 0)) { try { await loadBrief(true); store.set('seed6922c', 1); } catch (e) { console.warn('brief seed', e); } }
  boot();
  if (S.session && active()) refreshWx();
  setInterval(() => { if (S.session && S.settings.autoRefresh && active() && !document.hidden) refreshWx().then(() => { if (nav.tab !== 'notes' && !document.activeElement?.matches('input,textarea')) draw(); }); }, 5 * 60e3);
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => { });
})();


