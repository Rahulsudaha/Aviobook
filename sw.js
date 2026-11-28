// App-shell cache: the EFB opens offline once visited. Data calls (SimBrief, weather, VATSIM) always go to the network.
const V = 'efb-live', SHELL = ['./', 'index.html', 'css/app.css', 'css/ui2.css', 'css/ui3.css', 'css/ui4.css', 'css/ui5.css', 'js/views/library.js', 'js/views/tools.js', 'js/views/checklists.js', 'manifest.webmanifest', 'icons/icon-180.png', 'js/main.js', 'js/util.js', 'js/state.js', 'js/simbrief.js', 'js/wx.js', 'js/demo.js', 'js/keyboard.js', 'js/views/login.js', 'js/views/flights.js', 'js/views/briefing.js', 'js/views/ofp.js', 'js/views/wb.js', 'js/views/notes.js', 'js/ofpdoc.js', 'js/views/globe.js', 'js/views/globe-wx.js', 'css/ui6.css', 'js/views/misc.js', 'js/views/profile.js', 'js/views/common.js', 'js/views/docs.js', 'js/views/idb.js', 'css/ui5.css'];
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== V).map(x => caches.delete(x)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  const own = u.origin === location.origin, cdn = /cdnjs|cdn\.jsdelivr|fonts\.(googleapis|gstatic)|basemaps\.cartocdn/.test(u.host);
  if (!own && !cdn) return;
  if (own && /version\.json$/.test(u.pathname)) return; // always live
  if (own && /^\/(config|docs)\//.test(u.pathname)) { e.respondWith(fetch(e.request).catch(() => caches.match(e.request))); return; }
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const c = r.clone(); caches.open(V).then(x => x.put(e.request, c)); } return r; }).catch(() => caches.match(e.request)));
});



