// Globe module: touch moving map with route popups, legend, layers, weather, level selector, forecast time bar.
// Data: Esri imagery, world-atlas borders, RainViewer (radar), aviationweather.gov via /proxy (SIGMET, METAR),
// Open-Meteo (model layers and model-derived SIGWX). Planning aid for flight simulation only.
import { $, $$, icon, esc, hm, toast, pad, modal, store } from '../util.js';
import { S, active, ud, save } from '../state.js';
import { vatsimPilot } from '../wx.js';
import { noFlight } from './common.js';
import { hav, bearing, distToRoute, contour, chain, boundary, RAMPS, LEVELS, LAYERS, levelHpa, samplePoints, fetchModel, valuesAt, idw, regular, fieldImage } from './globe-wx.js';

const script = src => new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('Map library unavailable offline')); document.head.appendChild(s); });
async function leaflet() { if (!window.L) await script('https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js'); return window.L; }
let borderData = null;
async function borders() {
  if (borderData) return borderData;
  if (!window.topojson) await script('https://cdn.jsdelivr.net/npm/topojson-client@3.1.0/dist/topojson-client.min.js');
  const w = await fetch('https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/countries-50m.json').then(r => r.json());
  return borderData = window.topojson.mesh(w, w.objects.countries);
}
const ESRI = 'https://server.arcgisonline.com/ArcGIS/rest/services/';
const BASES = { dsat: ['Dark satellite', 'World_Imagery'], sat: ['Satellite', 'World_Imagery'], dark: ['Dark', 'Canvas/World_Dark_Gray_Base'], light: ['Light', 'Canvas/World_Light_Gray_Base'], topo: ['Terrain', 'World_Topo_Map'] };
const LYR = [['aircraft', 'Aircraft'], ['route', 'Route'], ['waypoints', 'Waypoints'], ['aerodromes', 'Aerodromes'], ['enroute', 'En-route airports'], ['names', 'Names'], ['altroute', 'Alternate route'], ['alttracks', 'Alternate tracks'], ['boundary', 'Flight boundary'], ['graticule', 'Graticule'], ['borders', 'Country borders'], ['strip', 'Flight data strip']];
const WXM = [['Wind', ['wind', 'gust', 'cat', 'vv']], ['Temperature', ['temp', 'dew', 'hum', 'frz', 'ice']], ['Precipitation', ['rain', 'ts', 'cape', 'snow']], ['Clouds', ['cloud', 'hi', 'mid', 'lo', 'top', 'base']], ['Visibility', ['fog', 'vis']], ['Pressure', ['pres']]];
const SGX = [['jet', 'JET', '#8be08b'], ['cb', 'CB', '#ff5a5a'], ['turb', 'TURB', '#f5a623'], ['ice', 'ICE', '#a77be8'], ['trop', 'TROP', '#9db4ff'], ['va', 'VA / TC', '#ff5a5a']];
const HAZ = { TS: ['Thunderstorm', '#e5524a'], TSGR: ['Thunderstorm', '#e5524a'], TC: ['Tropical cyclone', '#e5524a'], TURB: ['Turbulence', '#f0a030'], ICE: ['Icing', '#5ac8f0'], VA: ['Volcanic ash', '#a98be8'], MTW: ['Mountain wave', '#e8d040'] };
const CAT = { VFR: '#35d46a', MVFR: '#f0a030', IFR: '#ef4b5c', LIFR: '#ef4b5c', NONE: '#aab8c2' };
const MON = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const dstr = t => { const d = new Date(t); return `${pad(d.getUTCDate())} ${MON[d.getUTCMonth()]} ${pad(d.getUTCHours())}:00`; };
const p2 = (a, b) => `<path d="${a}"/>${b || ''}`;
const sv = d => `<svg class="i" viewBox="0 0 24 24">${d}</svg>`;
const IC = {
  direct: sv(p2('M5 19L18 6M12 6h6v6', '<circle cx="5" cy="19" r="1.6"/>')), divert: sv(p2('M12 21v-8M12 13L6 5M12 13l6-8M6 9V5h4M14 5h4v4')),
  edit: sv(p2('M12 3v5M12 16v5', '<path d="M12 8l4 4-4 4-4-4z"/>')), note: sv(p2('M4 20l1-5L15 5l4 4L9 19zM13 7l4 4')), watch: sv('<circle cx="12" cy="14" r="7"/><path d="M12 14v-4M10 3h4M12 3v4"/>')
};
const PLANE = '<svg viewBox="0 0 32 32"><path d="M16 2c1.3 0 2 1.6 2 4v6l11 7v3l-11-3.500V25l3.500 2.700V30L16 28.500 10.500 30v-2.300L14 25v-6.500L3 22v-3l11-7V6c0-2.400.7-4 2-4z"/></svg>';

function category(m) {
  if (!m) return 'NONE'; if (/CAVOK/.test(m)) return 'VFR';
  const sm = m.match(/\s(\d+)SM/), mt = m.match(/\s(\d{4})(?:\s|$)/); const vis = sm ? +sm[1] * 1609 : mt ? +mt[1] : 9999;
  const c = [...m.matchAll(/(?:BKN|OVC|VV)(\d{3})/g)].map(x => +x[1] * 100); const ceil = c.length ? Math.min(...c) : 99999;
  return vis < 5000 || ceil < 1000 ? 'IFR' : vis < 8000 || ceil < 3000 ? 'MVFR' : 'VFR';
}

export function globeView(host) {
  const f = active(); if (!f) { host.innerHTML = `<div class="page">${noFlight()}</div>`; return; }
  let T = f.navlog.filter(x => x.ident && (x.lat || x.lon));
  if (T.length < 2) { // an OFP without a navlog still gets a map: departure to destination
    const end = (a, ttot, fuel) => ({ ident: a.icao, lat: a.lat, lon: a.lon, ttot, alt: a.elev || 0, fplan: fuel || 0, wdir: 0, wspd: 0, mach: '' });
    T = [end(f.dep, 0, f.fuel.planTo), end(f.arr, f.times.ete || 3600, f.fuel.ldg)];
  }
  const line = T.map(x => [x.lat, x.lon]);
  const t0 = f.times.eOff || f.times.eOut, t1 = f.times.eOn || f.times.eIn;
  const saved = store.get('globe', {});
  const st = {
    base: saved.base || 'dsat', ly: { aircraft: 1, route: 1, waypoints: 1, aerodromes: 1, enroute: 1, names: 1, altroute: 1, alttracks: 1, boundary: 1, graticule: 1, borders: 1, strip: 0, ...saved.ly },
    set: { anim: 1, arrows: 0, iso: 1, op: 60, ...saved.set }, fl: 0, panel: null, obs: {}, model: null, sgx: { jet: 1, cb: 1, turb: 1, ice: 1, trop: 1, va: 1 },
    wxT: Math.floor(Date.now() / 36e5) * 36e5, hr: 0, tsel: Date.now() >= t0 && Date.now() <= t1 ? Date.now() : t0, timeline: false, vp: false, pop: null, edit: false, dead: false, seq: 0
  };
  const keep = () => store.set('globe', { base: st.base, ly: st.ly, set: st.set });
  const rt = () => (ud().route ||= { direct: null, divert: null, skip: [] });

  host.innerHTML = `<div class="page nopad"><div class="gv" id="gv">
    <div class="gv-stage" id="gv-stage"><div id="gv-map"></div>
      <div class="gv-strip hidden" id="gv-strip"></div><div id="gv-grat"></div><div class="gv-scale"><span id="gv-sct"></span><i id="gv-scb"></i></div>
      <div id="gv-pop"></div><div id="gv-ban"></div><div id="gv-card"></div><div id="gv-side"></div><div id="gv-pnl"></div>
      <div class="gv-prof hidden" id="gv-prof"><canvas id="gv-cv"></canvas><div class="gv-ft"><button id="gv-play">${icon('play')}</button><input type="range" id="gv-ft" min="${t0}" max="${t1}" step="60000" value="${st.tsel}"><b id="gv-ftl"></b></div></div></div>
    <div class="gv-rail" id="gv-rail"><button class="gv-fl" data-p="fl" title="Level"><b id="gv-fll">SFC</b></button><button data-p="wx" title="Weather">${icon('wx')}</button><button data-p="ly" title="Layers">${icon('layers')}</button><button data-p="lg" title="Legend">${icon('infoc')}</button><button data-p="st" title="Settings">${icon('gear')}</button></div>
    <div class="gv-bar"><button id="gv-list" title="Flight timeline">${icon('list')}</button><span></span><button id="gv-loc" title="Centre on aircraft">${icon('nav')}</button>
      <div class="gv-time hidden" id="gv-time"><span></span><button id="gv-prev">${icon('back')}</button><div class="gv-dt"><b id="gv-d"></b><small id="gv-ds"></small></div><button id="gv-next" class="fwd">${icon('back')}</button><input type="range" id="gv-tr" min="0" max="36" step="1" value="0"><button id="gv-now">NOW</button></div></div></div></div>`;

  let map, L, bnd = null, lyr = {}, wxl = {}, mk = [], enr = [], raf = 0, timer = null, aircraft = null, sigData = null, field = null;
  const P = $('#gv-pnl'), stage = $('#gv-stage');

  /* ---------------- position along the plan ---------------- */
  function at(t) {
    const sec = Math.max(0, Math.min((t - t0) / 1000, T[T.length - 1]?.ttot || 0)); let i = T.findIndex(x => x.ttot > sec); if (i < 0) i = T.length - 1; if (i === 0) i = 1; const a = T[i - 1], b = T[i] || a, span = (b.ttot - a.ttot) || 1, k = Math.min(1, Math.max(0, (sec - a.ttot) / span));
    return { lat: a.lat + (b.lat - a.lat) * k, lon: a.lon + (b.lon - a.lon) * k, alt: a.alt + (b.alt - a.alt) * k, hdg: bearing([a.lat, a.lon], [b.lat, b.lon]), vs: Math.round((b.alt - a.alt) / (span / 60)), fob: Math.round(a.fplan + (b.fplan - a.fplan) * k), mach: b.mach || a.mach, wdir: b.wdir, wspd: b.wspd, i };
  }
  const own = () => st.me ? { lat: st.me.latitude, lon: st.me.longitude, hdg: st.me.heading, i: nextIdx(st.me) } : at(st.tsel);
  const nextIdx = m => { let best = 1, d = 1e9; T.forEach((x, i) => { const k = hav([m.latitude, m.longitude], [x.lat, x.lon]); if (k < d) { d = k; best = i; } }); return best; };

  /* ---------------- map ---------------- */
  leaflet().then(async Lf => {
    if (st.dead) return; L = Lf;
    map = L.map('gv-map', { zoomControl: false, attributionControl: false, zoomSnap: 0, zoomDelta: .5, wheelPxPerZoomLevel: 90, touchZoom: true, bounceAtZoomLimits: false, inertia: true, tapHold: true, tapTolerance: 18, minZoom: 2.5, maxZoom: 12, worldCopyJump: false });
    [['gvwx', 250], ['gvline', 350], ['gvpart', 380]].forEach(([n, z]) => { map.createPane(n).style.zIndex = z; });
    map.getPane('gvwx').style.pointerEvents = 'none';
    map.fitBounds(L.latLngBounds(line).pad(.14));
    setBase(st.base); bnd = boundary(line, 250); buildRoute(); graticule(); view(); strip(); aircraftPos(); timer = setInterval(aircraftPos, 20000);
    map.on('click', () => { closePop(); });
    map.on('contextmenu', e => locationOverview(e.latlng));
    map.on('movestart zoomstart', () => stopParticles());
    map.on('move zoom', () => { placePop(); graticule(); });
    map.on('moveend zoomend', view);
    borders().then(b => { if (st.dead) return; lyr.borders = L.geoJSON(b, { pane: 'gvline', interactive: false, style: { color: '#000', weight: 1, opacity: .75 } }); sync(); }).catch(() => { });
    airports();
  }).catch(e => { $('#gv-map').innerHTML = `<div class="empty">${esc(e.message)}</div>`; });

  function setBase(b) {
    st.base = b; keep(); if (!map) return; if (lyr.base) map.removeLayer(lyr.base);
    lyr.base = L.tileLayer(ESRI + BASES[b][1] + '/MapServer/tile/{z}/{y}/{x}', { maxZoom: 13, keepBuffer: 4 }).addTo(map); lyr.base.bringToBack(); $('#gv-map').className = $('#gv-map').className.replace(/\s*b-\w+/g, '') + ' b-' + b;
  }
  function view() { if (!map) return; scale(); declutter(); placePop(); graticule(); startParticles(); clipRadar(); }
  function scale() { const y = map.getSize().y / 2, a = map.containerPointToLatLng([0, y]), b = map.containerPointToLatLng([150, y]); const nm = hav([a.lat, a.lng], [b.lat, b.lng]); const nice = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000].reduce((p, n) => n <= nm ? n : p, 1); $('#gv-scb').style.width = (150 * nice / nm) + 'px'; $('#gv-sct').textContent = nice + ' NM'; }
  function graticule() {
    if (!map) return; const G = $('#gv-grat'); if (lyr.grid) lyr.grid.remove(); G.innerHTML = ''; if (!st.ly.graticule) return;
    const z = map.getZoom(), step = z < 4 ? 30 : z < 5.2 ? 15 : z < 6.2 ? 10 : z < 7.5 ? 5 : z < 9 ? 2 : 1, b = map.getBounds(), segs = []; let h = '';
    for (let lo = Math.ceil(b.getWest() / step) * step; lo <= b.getEast(); lo += step) { segs.push([[-85, lo], [85, lo]]); const x = map.latLngToContainerPoint([b.getCenter().lat, lo]).x; h += `<span style="left:${x}px;top:8px;transform:translateX(-50%)">${Math.abs(Math.round(lo))}° ${lo < 0 ? 'W' : lo > 0 ? 'E' : ''}</span>`; }
    for (let la = Math.ceil(b.getSouth() / step) * step; la <= b.getNorth(); la += step) { segs.push([[la, b.getWest() - step], [la, b.getEast() + step]]); const y = map.latLngToContainerPoint([la, b.getCenter().lng]).y; if (y > 26) h += `<span style="left:8px;top:${y}px;transform:translateY(-50%)">${Math.abs(Math.round(la))}° ${la < 0 ? 'S' : 'N'}</span>`; }
    lyr.grid = L.polyline(segs, { pane: 'gvline', color: '#9fb4c2', weight: .6, opacity: .16, interactive: false }).addTo(map); G.innerHTML = h;
  }

  /* ---------------- route, airports, markers ---------------- */
  function marker(kind, name, lat, lon, color, prio, onTap, group) {
    const shape = kind === 'ap' ? `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9.5" fill="none" stroke="${color}" stroke-width="2.4"/><circle cx="12" cy="12" r="4.2" fill="none" stroke="${color}" stroke-width="2"/></svg>` : `<svg viewBox="0 0 24 24"><path d="M12 4L21.500 19.500h-19z" fill="${color}99" stroke="${color}" stroke-width="2.2" stroke-linejoin="round"/></svg>`;
    const m = L.marker([lat, lon], { icon: L.divIcon({ className: 'gv-mk', html: `<b style="color:${color}">${esc(name)}</b>${shape}`, iconSize: [34, 34], iconAnchor: [17, 17] }), keyboard: false, zIndexOffset: prio * 10, bubblingMouseEvents: false });
    m.on('click', () => onTap(m)); m.gv = { name, prio, group }; mk.push(m); return m;
  }
  const flightAirports = () => [[f.dep, 'DEP'], [f.arr, 'DEST'], ...f.alts.map((a, i) => [a, 'ALTN ' + (i + 1)]), ...(f.toAltn ? [[f.toAltn, 'T/O ALTN']] : [])].filter(x => x[0].lat);
  function buildRoute() {
    ['boundary', 'route', 'wps', 'apts', 'alt', 'tracks'].forEach(k => lyr[k]?.remove()); mk = mk.filter(m => m.gv.group === 'enr'); closePop();
    lyr.boundary = L.polyline(bnd.rings, { pane: 'gvline', color: '#fff', weight: 1.3, opacity: .85, interactive: false });
    const R = rt(), skip = new Set(R.skip), cur = own().i || 1, dTo = R.direct;
    const g = L.layerGroup(); const o = own();
    const flown = []; const planned = T.map((x, i) => ({ x, i })).filter(q => !skip.has(q.i));
    const style = { pane: 'gvline', color: '#e66bc8', weight: 2.2, interactive: false }, cut = { pane: 'gvline', color: '#b9a9b6', weight: 1.4, dashArray: '5 6', interactive: false };
    if (dTo != null && T[dTo]) {
      L.polyline(planned.filter(q => q.i < cur).map(q => [q.x.lat, q.x.lon]), style).addTo(g);
      L.polyline(T.slice(Math.max(0, cur - 1), dTo + 1).map(x => [x.lat, x.lon]), cut).addTo(g);
      L.polyline([[o.lat, o.lon], [T[dTo].lat, T[dTo].lon]], { ...style, weight: 3.4 }).addTo(g);
      L.polyline(planned.filter(q => q.i >= dTo).map(q => [q.x.lat, q.x.lon]), style).addTo(g);
    } else {
      if (skip.size) L.polyline(T.map(x => [x.lat, x.lon]), cut).addTo(g);
      L.polyline(planned.map(q => [q.x.lat, q.x.lon]).concat(flown), style).addTo(g);
    }
    if (R.divert) L.polyline([[o.lat, o.lon], [R.divert.lat, R.divert.lon]], { pane: 'gvline', color: '#ffd23a', weight: 3, dashArray: '10 6', interactive: false }).addTo(g);
    lyr.route = g;
    lyr.wps = L.layerGroup(T.map((x, i) => ({ x, i })).filter(q => q.x.ident !== f.dep.icao && q.x.ident !== f.arr.icao).map(({ x, i }) => marker('wp', x.ident, x.lat, x.lon, skip.has(i) ? '#8d8f99' : '#ee86d3', /^T[O]?[CD]$/.test(x.ident) ? 4 : 2, m => st.edit ? toggleSkip(i) : wpPop(m, x, i), 'wps')));
    lyr.apts = L.layerGroup(flightAirports().map(([a, k]) => marker('ap', a.icao, a.lat, a.lon, CAT[a.fltCat || category(a.metar)], k === 'DEP' || k === 'DEST' ? 9 : 7, m => apPop(m, { icao: a.icao, tag: k, name: a.name, metar: a.metar, cat: a.fltCat || category(a.metar), lat: a.lat, lon: a.lon }), 'apts')));
    const a1 = f.alts[0];
    lyr.alt = L.layerGroup(a1?.lat ? [L.polyline([[f.arr.lat, f.arr.lon], [a1.lat, a1.lon]], { pane: 'gvline', color: '#6fd3f7', weight: 2.2, interactive: false })] : []);
    lyr.tracks = L.layerGroup([...f.alts.slice(1), ...(f.toAltn ? [f.toAltn] : [])].filter(a => a.lat).map(a => L.polyline([[(a === f.toAltn ? f.dep : f.arr).lat, (a === f.toAltn ? f.dep : f.arr).lon], [a.lat, a.lon]], { pane: 'gvline', color: '#fff', weight: 1.8, dashArray: '5 5', interactive: false })));
    sync(); banner();
  }
  async function airports() { // en-route aerodromes with live flight category
    try {
      const bb = [bnd.s, bnd.w, bnd.n, bnd.e].map(v => v.toFixed(1)).join(',');
      const list = await fetch('proxy/metar?bbox=' + bb).then(r => { if (!r.ok) throw 0; return r.json(); }); if (st.dead) return;
      const mine = new Set(flightAirports().map(a => a[0].icao));
      list.forEach(m => { const a = flightAirports().find(q => q[0].icao === m.icaoId); if (a) { a[0].fltCat = m.fltCat || category(m.rawOb); a[0].metar ||= m.rawOb; } });
      const picked = []; list.filter(m => !mine.has(m.icaoId) && /^[A-Z]{4}$/.test(m.icaoId) && distToRoute([m.lat, m.lon], line) < 110).sort((a, b) => distToRoute([a.lat, a.lon], line) - distToRoute([b.lat, b.lon], line)).forEach(m => { if (picked.length < 24 && picked.every(q => hav([q.lat, q.lon], [m.lat, m.lon]) > 45)) picked.push(m); });
      enr = picked; lyr.enr = L.layerGroup(picked.map(m => { const c = m.fltCat || category(m.rawOb); return marker('ap', m.icaoId, m.lat, m.lon, CAT[c] || CAT.NONE, 3, k => apPop(k, { icao: m.icaoId, tag: 'EN-ROUTE', name: (m.name || '').split(',')[0].toUpperCase(), metar: m.rawOb, cat: c, lat: m.lat, lon: m.lon }), 'enr'); }));
      buildRoute();
    } catch { /* en-route airports need the local server */ }
  }
  function sync() {
    if (!map) return; const set = (o, on) => { if (!o) return; if (on && !map.hasLayer(o)) o.addTo(map); if (!on && map.hasLayer(o)) map.removeLayer(o); };
    const Y = st.ly; set(lyr.borders, Y.borders); set(lyr.boundary, Y.boundary); set(lyr.route, Y.route); set(lyr.wps, Y.waypoints); set(lyr.apts, Y.aerodromes); set(lyr.enr, Y.enroute); set(lyr.alt, Y.altroute); set(lyr.tracks, Y.alttracks);
    $('#gv-strip').classList.toggle('hidden', !Y.strip); declutter();
  }
  function declutter() {
    if (!map) return; const used = [], size = map.getSize();
    mk.filter(m => m._icon).sort((a, b) => b.gv.prio - a.gv.prio).forEach(m => {
      const el = m._icon.querySelector('b'); if (!st.ly.names) { el.style.display = 'none'; return; }
      const p = map.latLngToContainerPoint(m.getLatLng()), w = m.gv.name.length * 8 + 14, box = [p.x - w / 2, p.y - 32, p.x + w / 2, p.y - 10];
      const hit = p.x < -40 || p.y < -40 || p.x > size.x + 40 || p.y > size.y + 40 || used.some(u => box[0] < u[2] && box[2] > u[0] && box[1] < u[3] && box[3] > u[1]);
      el.style.display = hit ? 'none' : ''; if (!hit) used.push(box);
    });
  }
  async function aircraftPos() {
    if (!map) return; st.me = await vatsimPilot(S.profile.cid || f.callsign).catch(() => null); if (st.dead) return; drawAircraft(); strip();
  }
  function drawAircraft() {
    if (!map) return; if (!st.ly.aircraft) { aircraft?.remove(); aircraft = null; return; }
    const o = own(); if (!aircraft) aircraft = L.marker([o.lat, o.lon], { icon: L.divIcon({ className: 'gv-ac', html: PLANE, iconSize: [34, 34], iconAnchor: [17, 17] }), zIndexOffset: 2000, interactive: false }).addTo(map); else aircraft.setLatLng([o.lat, o.lon]);
    const s = aircraft._icon?.firstChild; if (s) s.style.transform = `rotate(${o.hdg}deg)`;
  }
  function strip() {
    const p = at(st.tsel), live = st.me, c = (l, v, s) => `<div><span>${l}</span><b>${v}</b>${s ? `<em>${s}</em>` : ''}</div>`;
    $('#gv-strip').innerHTML = c('TRUE HEADING', String(Math.round(live ? live.heading : p.hdg)).padStart(3, '0') + '°') + c('TOTAL FUEL ON BOARD', p.fob.toLocaleString('en-US') + ' KG') + c('VERTICAL SPEED', (p.vs >= 0 ? '+' : '') + p.vs + ' FT/MIN') + c('MACH', (+p.mach || 0).toFixed(2)) + c('CROSS TRACK ERROR', (live ? Math.round(distToRoute([live.latitude, live.longitude], line)) : 0) + ' NM') + c('WIND', String(Math.round(p.wdir)).padStart(3, '0') + '°', Math.round(p.wspd) + ' KT');
    $('#gv-ftl').textContent = hm(st.tsel) + 'Z';
  }

  /* ---------------- point popups and route actions ---------------- */
  function openPop(m, html) { st.pop = { ll: m.getLatLng(), el: $('#gv-pop') }; st.pop.el.innerHTML = `<div class="gv-pop"><i></i>${html}</div>`; closePanel(); placePop(); }
  function closePop() { st.pop = null; $('#gv-pop').innerHTML = ''; }
  function placePop() {
    if (!st.pop || !map) return; const el = st.pop.el.firstElementChild; if (!el) return; const p = map.latLngToContainerPoint(st.pop.ll), s = map.getSize(), w = el.offsetWidth, h = el.offsetHeight;
    let top = p.y + 24, up = false; if (top + h > s.y - 6 && p.y - 24 - h > 6) { top = p.y - 24 - h; up = true; } top = Math.max(6, Math.min(s.y - h - 6, top));
    const left = Math.max(6, Math.min(s.x - w - 6, p.x - w / 2)); el.style.left = left + 'px'; el.style.top = top + 'px'; el.classList.toggle('up', up); el.querySelector('i').style.left = Math.max(14, Math.min(w - 14, p.x - left)) + 'px';
  }
  const btn = (id, ic, label, pri) => `<button class="gv-act ${pri ? 'pri' : ''}" id="${id}">${ic}<span>${label}</span></button>`;
  function wpPop(m, x, i) {
    const when = f.times.eOff + x.ttot * 1000, n = ud().nav[i] || {};
    openPop(m, `<div class="gv-ph"><b>${esc(x.ident)}</b><button id="gp-nav">NAVLOG &rsaquo;</button></div>
      <div class="gv-pt"><span></span><span>FL</span><span>TIME</span><span>FOB</span><span>PLND</span><b>${Math.round(x.alt / 100)}</b><b>${hm(when)}</b><b>${x.fplan}</b>${n.t ? `<span>ACT</span><b>${esc(n.fl || '')}</b><b>${esc(n.t)}</b><b>${esc(n.f || '')}</b>` : ''}</div>
      ${n.note ? `<div class="gv-note">${esc(n.note)}</div>` : ''}${btn('gp-dir', IC.direct, 'DIRECT', true)}${btn('gp-div', IC.divert, 'DIVERT')}${btn('gp-edit', IC.edit, 'EDIT ROUTE')}${btn('gp-note', IC.note, 'ADD NOTE')}${btn('gp-ok', IC.watch, 'CONFIRM')}`);
    $('#gp-nav').onclick = () => window.__go('ofp', 'navlog');
    $('#gp-dir').onclick = () => { if (i < (own().i || 1)) return toast(x.ident + ' is behind the aircraft'); rt().direct = i; rt().divert = null; save(); closePop(); buildRoute(); toast('Direct to ' + x.ident); };
    $('#gp-div').onclick = () => divert({ icao: x.ident, lat: x.lat, lon: x.lon });
    $('#gp-edit').onclick = startEdit;
    $('#gp-note').onclick = () => { const md = modal(`<h3>Add note ${esc(x.ident)}</h3><div class="fld"><textarea id="nt" data-kb="atc">${esc(n.note || '')}</textarea></div><div class="acts"><button class="btn" id="c1">CANCEL</button><button class="btn pri" id="c2">CONFIRM</button></div>`); $('#c1', md.el).onclick = md.close; $('#c2', md.el).onclick = () => { (ud().nav[i] ||= {}).note = $('#nt', md.el).value; save(); md.close(); wpPop(m, x, i); }; import('../keyboard.js').then(k => k.attachKeyboard(md.el)); };
    $('#gp-ok').onclick = () => { const N = (ud().nav[i] ||= {}); N.t = hm(Date.now()); N.fl = String(Math.round(x.alt / 100)); N.f = String(x.fplan); save(); toast(`${x.ident} confirmed ${N.t}Z`); wpPop(m, x, i); };
  }
  function apPop(m, a) {
    openPop(m, `<div class="gv-ph"><b>${esc(a.icao)} <small>${esc(a.tag)}</small></b><em style="color:${CAT[a.cat] || CAT.NONE}">${a.cat === 'NONE' ? 'NO REPORT' : a.cat}</em></div><div class="gv-pn">${esc(a.name || '')}</div><div class="gv-met">${esc(a.metar || 'No METAR available')}</div>${btn('gp-div', IC.divert, 'DIVERT', true)}${btn('gp-edit', IC.edit, 'EDIT ROUTE')}`);
    $('#gp-div').onclick = () => divert(a); $('#gp-edit').onclick = startEdit;
  }
  function divert(a) { rt().divert = { icao: a.icao, lat: a.lat, lon: a.lon }; rt().direct = null; save(); closePop(); buildRoute(); toast('Diversion to ' + a.icao); }
  function startEdit() { st.edit = true; closePop(); banner(); toast('Tap a waypoint to remove or restore it'); }
  function toggleSkip(i) { const R = rt(), k = R.skip.indexOf(i); k < 0 ? R.skip.push(i) : R.skip.splice(k, 1); R.direct = null; save(); buildRoute(); }
  function banner() {
    const R = rt(), B = $('#gv-ban'), o = own(); let h = '';
    if (st.edit) h = `<span><b>EDIT ROUTE</b> tap waypoints to remove / restore · ${R.skip.length} removed</span><button id="bn-reset">RESET</button><button id="bn-done" class="pri">DONE</button>`;
    else if (R.divert) { const d = hav([o.lat, o.lon], [R.divert.lat, R.divert.lon]), gs = 420; h = `<span><b>DIVERT ${esc(R.divert.icao)}</b> ${Math.round(d)} NM · ${String(Math.round(bearing([o.lat, o.lon], [R.divert.lat, R.divert.lon]))).padStart(3, '0')}° · ~${Math.round(d / gs * 60)} MIN</span><button id="bn-x">CANCEL</button>`; }
    else if (R.direct != null && T[R.direct]) h = `<span><b>DIRECT ${esc(T[R.direct].ident)}</b> ${Math.round(hav([o.lat, o.lon], [T[R.direct].lat, T[R.direct].lon]))} NM</span><button id="bn-x">CANCEL</button>`;
    else if (R.skip.length) h = `<span><b>ROUTE EDITED</b> ${R.skip.length} waypoint(s) removed</span><button id="bn-reset">RESET</button>`;
    B.innerHTML = h ? `<div class="gv-ban">${h}</div>` : '';
    $('#bn-x') && ($('#bn-x').onclick = () => { R.direct = null; R.divert = null; save(); buildRoute(); });
    $('#bn-reset') && ($('#bn-reset').onclick = () => { R.skip = []; save(); buildRoute(); });
    $('#bn-done') && ($('#bn-done').onclick = () => { st.edit = false; banner(); });
  }

  /* ---------------- location overview (press and hold) ---------------- */
  const inPoly = (pt, ring) => { let c = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [xi, yi] = ring[i], [xj, yj] = ring[j]; if (((yi > pt[1]) !== (yj > pt[1])) && pt[0] < (xj - xi) * (pt[1] - yi) / (yj - yi) + xi) c = !c; } return c; };
  function locationOverview(ll) {
    closePop(); const SD = $('#gv-side');
    const c = (v, n, pos, neg) => `${v >= 0 ? pos : neg}${String(Math.floor(Math.abs(v))).padStart(n, '0')}°${((Math.abs(v) % 1) * 60).toFixed(1).padStart(4, '0')}'`;
    const apts = [...flightAirports().map(a => ({ icao: a[0].icao, name: a[0].name, lat: a[0].lat, lon: a[0].lon })), ...enr.map(m => ({ icao: m.icaoId, name: m.name, lat: m.lat, lon: m.lon }))].map(a => ({ ...a, d: hav([ll.lat, ll.lng], [a.lat, a.lon]) })).filter(a => a.d < 120).sort((a, b) => a.d - b.d).slice(0, 5);
    const sg = (sigData?.features || []).filter(ft => rings(ft).some(r => inPoly([ll.lng, ll.lat], r)));
    const row = (t, s, k) => `<div class="gv-lr" ${k}><div><b>${esc(t)}</b><small>${esc(s || '')}</small></div></div>`;
    SD.innerHTML = `<div class="gv-pnl gv-sd"><div class="gv-h"><span>Location overview</span><button id="sx">×</button></div><div class="gv-b"><div class="gv-g">${c(ll.lat, 2, 'N', 'S')} ${c(ll.lng, 3, 'E', 'W')}</div>
      <div class="gv-g">Airports</div>${apts.map((a, i) => row(a.icao, `${a.name || ''} · ${Math.round(a.d)} NM`, `data-a="${i}"`)).join('') || row('None within 120 NM', '', '')}
      <div class="gv-g">SIGMETs here</div>${sg.map((ft, i) => row(HAZ[ft.properties.hazard]?.[0] || ft.properties.hazard, ft.properties.firName, `data-s="${i}"`)).join('') || row(sigData ? 'None' : 'Turn on SIGMETs to load them', '', '')}</div></div>`;
    $('#sx', SD).onclick = () => SD.innerHTML = '';
    $$('[data-a]', SD).forEach(r => r.onclick = () => { const a = apts[r.dataset.a]; SD.innerHTML = ''; map.setView([a.lat, a.lon], Math.max(map.getZoom(), 7)); });
    $$('[data-s]', SD).forEach(r => r.onclick = () => sigDialog(sg[r.dataset.s].properties));
  }

  /* ---------------- panels ---------------- */
  const rail = () => $$('#gv-rail button').forEach(b => b.classList.toggle('on', b.dataset.p === st.panel));
  function closePanel() { st.panel = null; P.innerHTML = ''; rail(); }
  function panel(kind) { if (st.panel === kind) return closePanel(); closePop(); $('#gv-side').innerHTML = ''; st.panel = kind; rail(); render(); }
  function render() {
    const k = st.panel; if (!k) return; const scroll = $('.gv-b', P)?.scrollTop || 0;
    const shell = (title, body, cls = '') => { P.innerHTML = `<div class="gv-pnl ${cls}"><div class="gv-h"><span>${title}</span><button id="px">×</button></div><div class="gv-b">${body}</div></div>`; $('#px', P).onclick = closePanel; $('.gv-b', P).scrollTop = scroll; };
    const tg = (id, label, on) => `<button class="gv-row" data-t="${id}"><span>${label}</span><i class="gv-tg ${on ? 'on' : ''}"></i></button>`;
    if (k === 'wx') {
      const b = (id, label, on) => `<button data-w="${id}" class="${on ? 'on' : ''}">${label}</button>`;
      shell('Weather', `<div class="gv-g">Observed</div><div class="gv-gr">${b('radar', 'Rain radar', st.obs.radar)}${b('sigmet', 'SIGMETs', st.obs.sigmet)}${b('sigwx', 'SIGWX', st.obs.sigwx)}</div>
        ${st.obs.sigwx ? `<div class="gv-sgx">${SGX.map(([i, l, c]) => `<button data-x="${i}" class="${st.sgx[i] ? '' : 'off'}"><i style="background:${c}"></i>${l}</button>`).join('')}</div>` : ''}
        ${WXM.map(([g, ids]) => `<div class="gv-g">${g}</div><div class="gv-gr">${ids.map(i => b(i, LAYERS[i].n, st.model === i)).join('')}</div>`).join('')}`);
      $$('[data-w]', P).forEach(x => x.onclick = () => pickWx(x.dataset.w));
      $$('[data-x]', P).forEach(x => x.onclick = () => { st.sgx[x.dataset.x] ^= 1; render(); sigwx(); if (st.obs.sigmet) sigmets(); });
    }
    if (k === 'ly') {
      shell('Layers', LYR.map(([i, l]) => tg(i, l, st.ly[i])).join('') + `<div class="gv-g">Map style</div><div class="gv-gr">${Object.entries(BASES).map(([i, [l]]) => `<button data-base="${i}" class="${st.base === i ? 'on' : ''}">${l}</button>`).join('')}</div>`);
      $$('[data-t]', P).forEach(x => x.onclick = () => { st.ly[x.dataset.t] = st.ly[x.dataset.t] ? 0 : 1; x.querySelector('i').classList.toggle('on'); keep(); sync(); drawAircraft(); graticule(); });
      $$('[data-base]', P).forEach(x => x.onclick = () => { setBase(x.dataset.base); render(); });
    }
    if (k === 'lg') {
      const ring = c => `<i class="ring" style="border-color:${c}"></i>`, ln = (c, d) => `<i class="ln" style="border-top:2px ${d || 'solid'} ${c}"></i>`, sq = c => `<i class="sq" style="background:${c}"></i>`, sym = (t, c) => `<i class="sym" style="color:${c}">${t}</i>`;
      const rows = a => a.map(([i, t]) => `${i}<span>${t}</span>`).join('');
      shell('Legend', `<div class="gv-lg"><h5>Aerodromes</h5>${rows([[ring(CAT.VFR), 'VFR'], [ring(CAT.MVFR), 'MVFR'], [ring(CAT.IFR), 'IFR, LIFR'], [ring(CAT.NONE), 'No report']])}
        <h5>Route</h5>${rows([[ln('#e66bc8'), 'Planned track'], [ln('#b9a9b6', 'dashed'), 'Cut by a direct'], [ln('#6fd3f7'), 'Alternate route'], [ln('#fff', 'dashed'), 'To an alternate'], [ln('#fff'), 'Flight boundary, 250 NM']])}
        <h5>SIGMETs</h5>${rows(['TS', 'TURB', 'ICE', 'VA', 'MTW'].map(h => [sq(HAZ[h][1]), HAZ[h][0]]))}
        <h5>Rain radar</h5><div class="gv-ramp" style="background:linear-gradient(90deg,#8de88d,#1f9d3a,#f0d424,#f08a1d,#e0261c,#c13bd0)"></div><div class="gv-rl"><span>Light</span><span>Moderate</span><span>Heavy</span><span>Extreme</span></div>${rows([[sq('#c8f4ff'), 'Snow']])}
        <h5>SIGWX (model derived)</h5>${rows([[sym('&#10230;', '#8be08b'), 'Jet stream'], [sym('&#9714;', '#8be08b'), '50 kt / 10 kt / 5 kt'], [sym('&#8214;', '#8be08b'), '20 kt change'], [sym('&#9729;', '#ff5a5a'), 'CB area'], [sym('&#8963;&#8963;', '#f5a623'), 'Turbulence, mod / sev'], [sq('#7a5ab8'), 'Icing, mod / sev'], [ln('#9db4ff', 'dashed'), 'Tropopause FL'], [sym('&#9650;&#8624;', '#ff5a5a'), 'Volcano, cyclone']])}</div>`);
    }
    if (k === 'st') {
      shell('Settings', tg('anim', 'Wind animation', st.set.anim) + tg('arrows', 'Wind arrows', st.set.arrows) + tg('iso', 'Isobars', st.set.iso) + `<div class="gv-row col"><span>Weather opacity<em id="s-opv">${st.set.op}%</em></span><input type="range" id="s-op" min="20" max="100" step="5" value="${st.set.op}"></div><div class="gv-src">Weather: RainViewer, Open-Meteo, aviationweather.gov. For flight simulation only.</div>`, 'short');
      $$('[data-t]', P).forEach(x => x.onclick = () => { st.set[x.dataset.t] = st.set[x.dataset.t] ? 0 : 1; x.querySelector('i').classList.toggle('on'); keep(); drawModel(); });
      $('#s-op', P).oninput = e => { st.set.op = +e.target.value; $('#s-opv').textContent = st.set.op + '%'; keep(); opacity(); };
    }
    if (k === 'fl') {
      const def = LAYERS[st.model]; shell('Level', `<div class="gv-lv" id="gv-lv">${LEVELS.map(l => `<div data-fl="${l}" class="${l === st.fl ? 'sel' : ''} ${l < st.fl ? 'fill' : ''} ${def && !def.lv(l) ? 'dis' : ''}">${l ? 'FL' + String(l).padStart(3, '0') : 'SFC'}</div>`).join('')}</div>`, 'lvl');
      const box = $('#gv-lv', P); let down = false;
      const pick = e => { const el = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-fl]'); if (el && !el.classList.contains('dis')) setLevel(+el.dataset.fl, false); };
      box.onpointerdown = e => { down = true; box.setPointerCapture(e.pointerId); pick(e); };
      box.onpointermove = e => down && pick(e);
      box.onpointerup = box.onpointercancel = () => { if (!down) return; down = false; drawModel(); };
    }
  }
  function setLevel(fl, redraw = true) {
    st.fl = fl; $('#gv-fll').textContent = fl ? fl : 'SFC';
    $$('#gv-lv [data-fl]').forEach(d => { d.classList.toggle('sel', +d.dataset.fl === fl); d.classList.toggle('fill', +d.dataset.fl < fl); });
    if (redraw) drawModel();
  }
  $$('#gv-rail button').forEach(b => b.onclick = () => panel(b.dataset.p));

  /* ---------------- weather layers ---------------- */
  function pickWx(id) {
    if (!map) return;
    if (id === 'radar' || id === 'sigmet' || id === 'sigwx') { st.obs[id] = !st.obs[id]; render(); ({ radar, sigmet: sigmets, sigwx })[id](); }
    else {
      st.model = st.model === id ? null : id; const d = LAYERS[st.model];
      if (d && !d.lv(st.fl)) setLevel(d.def ?? 0, false);
      render(); drawModel();
    }
    timeBar();
  }
  const drop = (...k) => k.forEach(n => { wxl[n]?.remove?.(); delete wxl[n]; });
  const rings = ft => { const g = ft.geometry; return !g ? [] : g.type === 'Polygon' ? [g.coordinates[0]] : g.type === 'MultiPolygon' ? g.coordinates.map(x => x[0]) : []; };
  async function radar() {
    drop('radar'); if (!st.obs.radar) return;
    try {
      const j = await fetch('https://api.rainviewer.com/public/weather-maps.json').then(r => r.json());
      const all = [...j.radar.past, ...(j.radar.nowcast || [])], want = st.wxT / 1000 + 0, fr = st.hr ? all.reduce((a, b) => Math.abs(b.time - want) < Math.abs(a.time - want) ? b : a) : j.radar.past[j.radar.past.length - 1];
      if (st.dead || !st.obs.radar) return; drop('radar');
      if (!map.getPane('gvradar')) { map.createPane('gvradar').style.zIndex = 300; map.getPane('gvradar').style.pointerEvents = 'none'; }
      wxl.radar = L.tileLayer(`${j.host}${fr.path}/256/{z}/{x}/{y}/6/1_1.png`, { pane: 'gvradar', opacity: Math.min(1, st.set.op / 100 + .25), maxNativeZoom: 7 }).addTo(map); clipRadar();
    } catch { toast('Rain radar unavailable'); }
  }
  function clipRadar() { // keep radar inside the flight boundary, like the other layers
    const pane = map?.getPane('gvradar'); if (!pane || !bnd) return;
    const d = bnd.rings.map(r => 'M' + r.map(p => { const q = map.latLngToLayerPoint(p); return q.x.toFixed(0) + ' ' + q.y.toFixed(0); }).join('L') + 'Z').join('');
    pane.style.clipPath = d ? `path(evenodd, "${d}")` : '';
  }
  async function sigmets() {
    drop('sigmet'); if (!st.obs.sigmet) return;
    try {
      sigData ||= await fetch('proxy/sigmet').then(r => { if (!r.ok) throw 0; return r.json(); }); if (st.dead || !st.obs.sigmet) return; drop('sigmet');
      const g = L.layerGroup(); let n = 0;
      (sigData.features || []).forEach(ft => { const p = ft.properties || {}, c = HAZ[(p.hazard || '').toUpperCase()]?.[1] || '#f0a030'; rings(ft).forEach(r => { if (!r.some(q => distToRoute([q[1], q[0]], line) < 900)) return; n++; L.polygon(r.map(q => [q[1], q[0]]), { color: c, weight: 1.6, fillColor: c, fillOpacity: .22, bubblingMouseEvents: false }).on('click', () => sigDialog(p)).addTo(g); }); });
      wxl.sigmet = g.addTo(map); if (!n) toast('No active SIGMETs near this route');
    } catch { toast('SIGMETs need the local server (node server.js)'); }
  }
  function sigDialog(p) {
    closePop(); $('.gv-dim')?.remove(); const d = document.createElement('div'); d.className = 'gv-dim';
    const t = p.validTimeTo ? new Date(typeof p.validTimeTo === 'number' ? p.validTimeTo * 1000 : p.validTimeTo) : null;
    const fl = v => v ? 'FL' + String(Math.round(v / 100)).padStart(3, '0') : null;
    d.innerHTML = `<div class="gv-sig"><h4>SIGMET<small>${esc(p.firName || p.firId || '')}</small></h4><div class="gv-sg"><div><div class="c"><span>HAZARD</span>${esc(HAZ[(p.hazard || '').toUpperCase()]?.[0] || p.hazard || '—')}${p.qualifier ? ', ' + esc(p.qualifier) : ''}</div><div class="c"><span>LEVELS</span>${fl(p.base) || 'SFC'} - ${fl(p.top) || '—'}</div><div class="c"><span>UNTIL</span>${t && !isNaN(t) ? `${t.getUTCDate()} ${MON[t.getUTCMonth()]} ${pad(t.getUTCHours())}:${pad(t.getUTCMinutes())}` : '—'}</div></div><pre>${esc(p.rawSigmet || '')}</pre></div><button id="sg-x">CLOSE</button></div>`;
    $('#gv').appendChild(d); d.onclick = e => { if (e.target === d || e.target.id === 'sg-x') d.remove(); };
  }
  async function sigwx() { // derived from the forecast model: jet, CB, turbulence, icing, tropopause; VA/TC from SIGMETs
    drop('sigwx'); card(); if (!st.obs.sigwx) return; const seq = ++st.seq; card('SIGWX', 'LOADING');
    try {
      const pts = samplePoints(line), trop = [300, 250, 200, 150, 100];
      const sets = [['wind_speed_250hPa', 'wind_direction_250hPa'], ['cape', 'precipitation'], ['wind_speed_200hPa', 'wind_direction_200hPa', 'wind_speed_300hPa', 'wind_direction_300hPa'], ['temperature_500hPa', 'relative_humidity_500hPa'], trop.map(h => `temperature_${h}hPa`)], got = [];
      for (const v of sets) got.push(await fetchModel(pts, v)); // one after another, not in a burst
      const [jet, cb, turb, ice, tp] = got;
      if (st.dead || !st.obs.sigwx) return; drop('sigwx'); const g = L.layerGroup(), X = st.sgx;
      const area = (samples, level, style, label) => { if (!samples.length) return; const grid = regular(samples, bnd, 60); chain(contour(grid, level)).filter(r => r.length > 3).forEach(r => { L.polyline(r, { pane: 'gvline', interactive: false, ...style }).addTo(g); if (label && r.length > 8) tag(r[Math.floor(r.length / 2)], label, style.color).addTo(g); }); };
      const tag = (ll, html, c) => L.marker(ll, { interactive: false, icon: L.divIcon({ className: '', html: `<div class="gv-tag" style="border-color:${c}">${html}</div>`, iconSize: [58, 30], iconAnchor: [29, 15] }) });
      if (X.jet) { const w = valuesAt(jet, LAYERS.wind, 250, st.wxT); if (w.length) { const mx = w.reduce((a, b) => b.v > a.v ? b : a); if (mx.v >= 60) { const lvl = Math.max(60, Math.round(mx.v * .75)); area(w, lvl, { color: '#8be08b', weight: 2.2 }); tag(mx.ll, `${Math.round(mx.v / 5) * 5} KT<br>FL340`, '#8be08b').addTo(g); } } }
      if (X.cb) { const c = cb.length ? valuesAt(cb, LAYERS.ts, 0, st.wxT) : []; area(c, 700, { color: '#ff5a5a', weight: 2, dashArray: '2 4' }, 'CB'); }
      if (X.turb) area(valuesAt(turb, LAYERS.cat, 250, st.wxT), 4, { color: '#f5a623', weight: 1.8, dashArray: '8 6' }, 'MOD<br>TURB');
      if (X.ice) { const v = valuesAt(ice, LAYERS.ice, 180, st.wxT); area(v, 40, { color: '#a77be8', weight: 2, fill: true, fillOpacity: .2 }, 'ICE<br>FL180'); }
      if (X.trop) { const v = valuesAt(tp, { vars: () => trop.map(h => `temperature_${h}hPa`), val: x => { const fl = [301, 340, 386, 447, 532]; let k = x.indexOf(Math.min(...x)); return { v: fl[k] }; } }, 0, st.wxT); v.filter((q, i) => i % 17 === 4).forEach(q => tag(q.ll, 'TROP<br>' + Math.round(q.v), '#9db4ff').addTo(g)); }
      if (X.va) { sigData ||= await fetch('proxy/sigmet').then(r => r.ok ? r.json() : null).catch(() => null); (sigData?.features || []).filter(ft => /^(VA|TC)$/.test(ft.properties?.hazard)).forEach(ft => rings(ft).forEach(r => L.polygon(r.map(q => [q[1], q[0]]), { color: '#ff5a5a', weight: 2, fillOpacity: .15 }).on('click', () => sigDialog(ft.properties)).addTo(g))); }
      if (seq !== st.seq) return; wxl.sigwx = g.addTo(map); card('SIGWX', '', 'VT ' + dstr(st.wxT) + ' · MODEL');
    } catch (e) { console.warn('sigwx', e); card('SIGWX', 'WEATHER DATA UNAVAILABLE'); }
  }
  function card(title, status, right, ramp) {
    const C = $('#gv-card'); if (!title) { if (st.model) return; C.innerHTML = ''; return; }
    let bar = ''; if (ramp) { const r = RAMPS[ramp], lo = r.s[0][0], hi = r.s[r.s.length - 1][0]; bar = `<div class="gv-ramp" style="background:linear-gradient(90deg,${r.s.map(([v, c]) => `rgb(${c.slice(0, 3)}) ${(v - lo) / (hi - lo) * 100}%`).join(',')})"></div><div class="gv-rl">${r.t.map(v => `<span>${v > 0 && ramp === 'vv' ? '+' : ''}${v}</span>`).join('')}</div><div class="gv-u">${r.u}</div>`; }
    C.innerHTML = `<div class="gv-card"><div><b>${esc(title)}</b><span>${right || ''}</span></div>${status ? `<div class="gv-st">${status}</div>` : ''}${bar}</div>`;
  }
  async function drawModel() {
    stopParticles(); const id = st.model, seq = ++st.seq;
    if (!id) { drop('field', 'iso', 'arrows'); field = null; card(); if (st.obs.sigwx) sigwx(); return; }
    if (!map) return; const d = LAYERS[id], lv = levelHpa(st.fl), right = `${st.fl ? 'FL' + String(st.fl).padStart(3, '0') : 'SFC'} · GFS`, title = d.n.toUpperCase();
    card(title, 'LOADING', right, d.r);
    try {
      const pts = samplePoints(line), model = await fetchModel(pts, d.vars(lv)); if (st.dead || seq !== st.seq) return;
      const vals = valuesAt(model, d, lv, st.wxT); if (!vals.length) throw 0;
      drop('field', 'iso', 'arrows'); field = { id, vals, wind: id === 'wind' || id === 'gust' };
      const img = fieldImage(vals, d.r, bnd); wxl.field = L.imageOverlay(img.url, img.bounds, { pane: 'gvwx', opacity: st.set.op / 100, interactive: false }).addTo(map);
      if (id === 'pres' && st.set.iso) {
        const g = L.layerGroup(), grid = regular(vals, bnd, 80), lo = Math.min(...vals.map(v => v.v)), hi = Math.max(...vals.map(v => v.v)), step = hi - lo < 14 ? 2 : 4;
        for (let p = Math.ceil(lo / step) * step; p <= hi; p += step) chain(contour(grid, p)).forEach(r => { const inside = []; let cur = []; r.forEach(q => { if (distToRoute(q, line) <= 250) cur.push(q); else { if (cur.length > 1) inside.push(cur); cur = []; } }); if (cur.length > 1) inside.push(cur); inside.forEach(s => { L.polyline(s, { pane: 'gvline', color: '#fff', weight: p % 20 === 0 ? 1.8 : 1, opacity: .85, interactive: false }).addTo(g); if (s.length > 6) L.marker(s[Math.floor(s.length / 2)], { interactive: false, icon: L.divIcon({ className: '', html: `<div class="gv-iso">${p}</div>`, iconSize: [30, 14], iconAnchor: [15, 7] }) }).addTo(g); }); });
        wxl.iso = g.addTo(map);
      }
      card(title, '', right, d.r); startParticles();
    } catch { if (seq === st.seq) card(title, 'WEATHER DATA UNAVAILABLE', right, d.r); }
  }
  function opacity() { wxl.field?.setOpacity(st.set.op / 100); wxl.radar?.setOpacity(Math.min(1, st.set.op / 100 + .25)); }

  /* ---------------- wind animation / arrows ---------------- */
  function stopParticles() { cancelAnimationFrame(raf); raf = 0; wxl.cv?.remove(); delete wxl.cv; }
  function startParticles() {
    stopParticles(); if (!map || !field?.wind || !(st.set.anim || st.set.arrows)) return;
    const s = map.getSize(), cell = 24, nx = Math.ceil(s.x / cell) + 1, ny = Math.ceil(s.y / cell) + 1, G = [];
    const U = field.vals.filter(q => q.d != null).map(q => ({ ll: q.ll, v: -q.v * Math.sin(q.d * Math.PI / 180) })), V = field.vals.filter(q => q.d != null).map(q => ({ ll: q.ll, v: -q.v * Math.cos(q.d * Math.PI / 180) })); if (!U.length) return;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const ll = map.containerPointToLatLng([i * cell, j * cell]); G.push(distToRoute([ll.lat, ll.lng], line) <= 250 ? [idw(U, ll.lat, ll.lng), idw(V, ll.lat, ll.lng)] : null); }
    const wind = (x, y) => G[Math.round(y / cell) * nx + Math.round(x / cell)] || null;
    const cv = document.createElement('canvas'); cv.className = 'gv-cvs'; cv.width = s.x; cv.height = s.y; map.getPane('gvpart').appendChild(cv); L.DomUtil.setPosition(cv, map.containerPointToLayerPoint([0, 0])); wxl.cv = cv; const g = cv.getContext('2d');
    const arrows = () => { g.strokeStyle = '#fff'; g.lineWidth = 1.4; for (let y = 24; y < s.y; y += 48) for (let x = 24; x < s.x; x += 48) { const w = wind(x, y); if (!w) continue; const a = Math.atan2(-w[1], w[0]), l = Math.min(20, 6 + Math.hypot(...w) / 6); g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.moveTo(-l / 2, 0); g.lineTo(l / 2, 0); g.lineTo(l / 2 - 5, -4); g.moveTo(l / 2, 0); g.lineTo(l / 2 - 5, 4); g.stroke(); g.restore(); } };
    if (!st.set.anim) return arrows();
    const spawn = () => { for (let k = 0; k < 8; k++) { const x = Math.random() * s.x, y = Math.random() * s.y; if (wind(x, y)) return { x, y, a: 20 + Math.random() * 70 }; } return { x: -9, y: -9, a: 1 }; };
    const P2 = Array.from({ length: Math.min(900, Math.round(s.x * s.y / 700)) }, spawn); let last = 0;
    const step = t => {
      raf = requestAnimationFrame(step); if (t - last < 33) return; last = t;
      g.globalCompositeOperation = 'destination-in'; g.fillStyle = 'rgba(0,0,0,.88)'; g.fillRect(0, 0, s.x, s.y); g.globalCompositeOperation = 'source-over'; g.strokeStyle = 'rgba(255,255,255,.65)'; g.lineWidth = 1.1; g.beginPath();
      for (let i = 0; i < P2.length; i++) { const p = P2[i], w = wind(p.x, p.y); if (!w || --p.a < 0) { P2[i] = spawn(); continue; } const x = p.x + w[0] * .07, y = p.y - w[1] * .07; g.moveTo(p.x, p.y); g.lineTo(x, y); p.x = x; p.y = y; }
      g.stroke(); if (st.set.arrows) arrows();
    };
    raf = requestAnimationFrame(step);
  }

  /* ---------------- forecast time bar ---------------- */
  function timeBar() {
    const on = !!(st.model || st.obs.radar || st.obs.sigmet || st.obs.sigwx); $('#gv-time').classList.toggle('hidden', !on);
    $('#gv-d').textContent = dstr(st.wxT); $('#gv-ds').textContent = 'UTC, ' + (st.hr ? '+' + st.hr + ' H' : 'NOW'); $('#gv-tr').value = st.hr; $('#gv-prev').disabled = !st.hr; $('#gv-next').disabled = st.hr >= 36; $('#gv-now').disabled = !st.hr;
  }
  function setHour(h, now = true) { st.hr = Math.max(0, Math.min(36, h)); st.wxT = Math.floor(Date.now() / 36e5) * 36e5 + st.hr * 36e5; timeBar(); clearTimeout(st.tt); st.tt = setTimeout(() => { if (st.model) drawModel(); if (st.obs.sigwx) sigwx(); if (st.obs.radar) radar(); }, now ? 0 : 350); }
  $('#gv-prev').onclick = () => setHour(st.hr - 1); $('#gv-next').onclick = () => setHour(st.hr + 1); $('#gv-now').onclick = () => setHour(0); $('#gv-tr').oninput = e => setHour(+e.target.value, false);

  /* ---------------- flight timeline + vertical profile ---------------- */
  function drawProfile() {
    if (!st.vp) return; const cv = $('#gv-cv'), r = cv.getBoundingClientRect(), d = devicePixelRatio || 1; cv.width = r.width * d; cv.height = r.height * d; const g = cv.getContext('2d'); g.scale(d, d); const W = r.width, H = r.height, L0 = 44, B = 12, Tp = 34, maxT = T[T.length - 1]?.ttot || 1, maxA = Math.max(400, Math.ceil(Math.max(...T.map(x => x.alt)) / 10000) * 100);
    const X = s => L0 + (W - L0 - 24) * s / maxT, Y = a => Tp + (H - Tp - B) * (1 - a / 100 / maxA); g.font = '10px sans-serif'; g.textBaseline = 'middle';
    for (let a = 0; a <= maxA; a += 100) { g.strokeStyle = '#1f4f6e'; g.beginPath(); g.moveTo(L0, Y(a * 100)); g.lineTo(W - 10, Y(a * 100)); g.stroke(); g.fillStyle = '#9fc2d6'; g.textAlign = 'right'; g.fillText(a, L0 - 6, Y(a * 100)); }
    g.strokeStyle = '#e66bc8'; g.lineWidth = 2.5; g.beginPath(); T.forEach((x, i) => i ? g.lineTo(X(x.ttot), Y(x.alt)) : g.moveTo(X(x.ttot), Y(x.alt))); g.stroke();
    g.textAlign = 'center'; let last = -99; T.forEach(x => { const px = X(x.ttot); g.fillStyle = '#e66bc8'; g.beginPath(); g.moveTo(px, 20); g.lineTo(px - 4, 28); g.lineTo(px + 4, 28); g.fill(); if (px - last > 40) { g.fillStyle = '#fff'; g.fillText(x.ident.slice(0, 5), px, 10); last = px; } });
    g.fillStyle = '#ffd23a'; g.fillRect(X(Math.max(0, Math.min(maxT, (st.tsel - t0) / 1000))) - 2, 30, 4, H - 30 - B);
  }
  const setT = t => { st.tsel = t; $('#gv-ft').value = t; strip(); drawProfile(); if (!st.me) drawAircraft(); };
  $('#gv-ft').oninput = e => setT(+e.target.value);
  $('#gv-play').onclick = e => { const b = e.currentTarget; if (st.play) { clearInterval(st.play); st.play = null; b.innerHTML = icon('play'); return; } b.innerHTML = icon('pause'); st.play = setInterval(() => setT(st.tsel + 120000 > t1 ? t0 : st.tsel + 120000), 350); };
  $('#gv-list').onclick = () => { st.vp = !st.vp; $('#gv-prof').classList.toggle('hidden', !st.vp); $('#gv-list').classList.toggle('on', st.vp); drawProfile(); };
  $('#gv-loc').onclick = () => { if (!map) return; const o = own(); map.flyTo([o.lat, o.lon], Math.max(7, map.getZoom()), { duration: .8 }); if (!st.me) toast('Planned position — connect on VATSIM for live position'); };
  $('#gv-loc').ondblclick = () => map?.flyToBounds(L.latLngBounds(line).pad(.14));
  const onResize = () => { if (!map) return; map.invalidateSize(); view(); drawProfile(); };
  const ro = new ResizeObserver(() => { clearTimeout(st.rt); st.rt = setTimeout(onResize, 150); }); ro.observe(stage);
  timeBar(); strip();
  return () => { st.dead = true; ro.disconnect(); clearInterval(timer); clearInterval(st.play); clearTimeout(st.tt); clearTimeout(st.rt); stopParticles(); try { map?.remove(); } catch { } };
}
