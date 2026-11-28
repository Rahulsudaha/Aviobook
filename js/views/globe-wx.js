// Globe weather + geometry helpers. Data: Open-Meteo (model grid), RainViewer (radar). Planning aid for simulation only.
export const NM = 1852, R = 6371000;
const rad = d => d * Math.PI / 180, deg = r => r * 180 / Math.PI;
export const hav = (a, b) => { const dl = rad(b[0] - a[0]), dn = rad(b[1] - a[1]); const x = Math.sin(dl / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dn / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(x)) / NM; };
export const bearing = (a, b) => { const y = Math.sin(rad(b[1] - a[1])) * Math.cos(rad(b[0])), x = Math.cos(rad(a[0])) * Math.sin(rad(b[0])) - Math.sin(rad(a[0])) * Math.cos(rad(b[0])) * Math.cos(rad(b[1] - a[1])); return (deg(Math.atan2(y, x)) + 360) % 360; };
export function distToRoute(p, route) { let best = 1e9; const k = Math.cos(rad(p[0])); for (let i = 0; i < route.length - 1; i++) { const a = route[i], b = route[i + 1]; const ax = (a[1] - p[1]) * k, ay = a[0] - p[0], bx = (b[1] - p[1]) * k, by = b[0] - p[0]; const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy; let t = L2 ? -(ax * dx + ay * dy) / L2 : 0; t = Math.max(0, Math.min(1, t)); const d = Math.hypot(ax + t * dx, ay + t * dy) * 60; if (d < best) best = d; } return best; }

/* ---- marching squares: segments [[lat,lon],[lat,lon]] where field crosses `level` ---- */
export function contour(g, level) {
  const { v, lats, lons } = g, out = [];
  for (let j = 0; j < lats.length - 1; j++) for (let i = 0; i < lons.length - 1; i++) {
    const c = [v[j][i], v[j][i + 1], v[j + 1][i + 1], v[j + 1][i]]; if (c.some(x => x == null || Number.isNaN(x))) continue;
    const p = [[lats[j], lons[i]], [lats[j], lons[i + 1]], [lats[j + 1], lons[i + 1]], [lats[j + 1], lons[i]]], hit = [];
    for (let e = 0; e < 4; e++) { const a = c[e], b = c[(e + 1) % 4]; if ((a < level) !== (b < level)) { const t = (level - a) / (b - a), P = p[e], Q = p[(e + 1) % 4]; hit.push([P[0] + (Q[0] - P[0]) * t, P[1] + (Q[1] - P[1]) * t]); } }
    for (let h = 0; h + 1 < hit.length; h += 2) out.push([hit[h], hit[h + 1]]);
  }
  return out;
}
export function chain(segs) { // join segments into polylines
  const key = p => p[0].toFixed(4) + ',' + p[1].toFixed(4), map = new Map(), used = new Array(segs.length).fill(false), lines = [];
  segs.forEach((s, i) => s.forEach(p => { const k = key(p); (map.get(k) || map.set(k, []).get(k)).push(i); }));
  for (let i = 0; i < segs.length; i++) {
    if (used[i]) continue; used[i] = true; const line = [...segs[i]];
    for (const end of [1, 0]) for (; ;) {
      const tip = end ? line[line.length - 1] : line[0]; const n = (map.get(key(tip)) || []).find(j => !used[j]); if (n == null) break; used[n] = true;
      const s = segs[n], other = key(s[0]) === key(tip) ? s[1] : s[0]; end ? line.push(other) : line.unshift(other);
    }
    lines.push(line);
  }
  return lines;
}
/* rounded flight boundary: contour of the distance-to-route field */
export function boundary(route, nm = 250) {
  const lat = route.map(p => p[0]), lon = route.map(p => p[1]), pad = nm / 60 + 1.5;
  const s = Math.min(...lat) - pad, n = Math.max(...lat) + pad, k = Math.cos(rad((s + n) / 2)) || 1, w = Math.min(...lon) - pad / k, e = Math.max(...lon) + pad / k;
  const step = Math.max(.18, Math.max(n - s, e - w) / 130), lats = [], lons = [];
  for (let a = s; a <= n + step; a += step) lats.push(a); for (let o = w; o <= e + step; o += step) lons.push(o);
  const v = lats.map(a => lons.map(o => distToRoute([a, o], route)));
  return { rings: chain(contour({ v, lats, lons }, nm)).filter(r => r.length > 8), s, n, w, e };
}

export const RAMPS = {
  wind: { u: 'KT', s: [[0, [52, 80, 160]], [17, [50, 150, 140]], [34, [150, 170, 70]], [51, [200, 130, 60]], [75, [170, 60, 80]], [99, [150, 70, 160]], [145, [130, 140, 200]], [194, [240, 240, 245]]], t: [0, 17, 51, 99, 194] },
  temp: { u: '°C', s: [[-70, [120, 60, 200]], [-40, [60, 110, 220]], [-10, [60, 190, 190]], [10, [120, 200, 90]], [25, [240, 200, 60]], [40, [230, 70, 50]]], t: [-70, -40, -10, 10, 40] },
  pct: { u: '%', s: [[0, [20, 40, 70, 0]], [30, [90, 120, 150, 120]], [70, [170, 190, 205, 210]], [100, [240, 246, 250, 240]]], t: [0, 30, 70, 100] },
  hum: { u: '%', s: [[0, [150, 110, 60]], [40, [120, 160, 90]], [70, [50, 150, 160]], [100, [60, 80, 190]]], t: [0, 40, 70, 100] },
  hpa: { u: 'HPA', s: [[960, [80, 70, 170]], [995, [70, 130, 190]], [1008, [80, 160, 140]], [1020, [150, 170, 90]], [1045, [200, 110, 60]]], t: [960, 995, 1020, 1045] },
  mm: { u: 'MM/H', s: [[0, [40, 90, 60, 0]], [.2, [50, 170, 80, 200]], [2, [240, 210, 60, 230]], [8, [230, 70, 50]], [25, [200, 60, 200]]], t: [0, 2, 8, 25] },
  cat: { u: 'KT/1000 FT', s: [[0, [60, 55, 25, 90]], [3, [150, 120, 40]], [5, [190, 140, 40]], [7, [200, 50, 70]], [12, [200, 70, 220]]], t: [0, 5, 7, 12] },
  vv: { u: 'FT/MIN', s: [[-150, [40, 50, 220]], [-30, [60, 90, 160, 120]], [0, [40, 60, 80, 0]], [30, [160, 80, 70, 120]], [150, [220, 40, 40]]], t: [-150, -30, 30, 150] },
  ice: { u: '%', s: [[0, [60, 120, 200, 0]], [20, [90, 180, 230, 150]], [60, [100, 110, 230]], [100, [170, 60, 220]]], t: [0, 20, 60, 100] },
  cape: { u: 'J/KG', s: [[0, [40, 60, 100, 0]], [300, [200, 190, 70, 180]], [1000, [230, 120, 50]], [2500, [200, 40, 120]]], t: [0, 300, 1000, 2500] },
  snow: { u: 'CM', s: [[0, [60, 90, 130, 0]], [2, [130, 190, 230]], [20, [220, 235, 250]], [100, [255, 255, 255]]], t: [0, 2, 20, 100] },
  vis: { u: 'KM', s: [[0, [220, 60, 60]], [1.5, [240, 120, 60]], [5, [240, 200, 60]], [10, [120, 180, 100, 140]], [30, [60, 100, 160, 0]]], t: [0, 5, 10, 30] },
  m: { u: 'M', s: [[0, [60, 70, 160]], [2000, [70, 160, 170]], [4000, [200, 190, 80]], [6000, [210, 80, 60]]], t: [0, 2000, 4000, 6000] },
  fl: { u: 'FL', s: [[0, [200, 90, 70]], [60, [220, 190, 80]], [180, [90, 180, 150]], [300, [90, 110, 200]], [450, [230, 235, 250]]], t: [0, 100, 250, 450] }
};
export function color(ramp, v) { const s = RAMPS[ramp].s; const f = c => c.length === 4 ? c : [...c, 255]; if (v <= s[0][0]) return f(s[0][1]); for (let i = 1; i < s.length; i++) if (v <= s[i][0]) { const t = (v - s[i - 1][0]) / (s[i][0] - s[i - 1][0]), a = f(s[i - 1][1]), b = f(s[i][1]); return a.map((c, j) => Math.round(c + (b[j] - c) * t)); } return f(s[s.length - 1][1]); }

export const LEVELS = [450, 410, 390, 360, 340, 320, 300, 270, 240, 180, 140, 100, 50, 0];
const HPA = [1000, 925, 850, 700, 600, 500, 400, 300, 250, 200, 150];
const hpaOf = fl => { const p = 1013.25 * Math.pow(1 - 0.0000068756 * fl * 100, 5.2559); return HPA.reduce((b, h) => Math.abs(h - p) < Math.abs(b - p) ? h : b, 1000); };
const ftOf = h => (1 - Math.pow(h / 1013.25, 1 / 5.2559)) / 0.0000068756;
const adj = h => { const i = HPA.indexOf(h); return [HPA[Math.max(0, i - 1)], HPA[Math.min(HPA.length - 1, i + 1)]]; };
const uv = (spd, dir) => [-spd * Math.sin(rad(dir)), -spd * Math.cos(rad(dir))];
const ALL = fl => true, SFC = fl => fl === 0, UP = fl => fl >= 50;
const CLD = [925, 850, 700, 600, 500, 400, 300, 250, 200];
const at = (a, h) => a == null ? null : a[h];
/* each layer: which levels, which Open-Meteo variables, and how to turn them into one value */
export const LAYERS = {
  wind: { n: 'Wind', r: 'wind', lv: ALL, vars: l => l ? [`wind_speed_${l}hPa`, `wind_direction_${l}hPa`] : ['wind_speed_10m', 'wind_direction_10m'], val: x => ({ v: x[0], d: x[1] }) },
  gust: { n: 'Wind gusts', r: 'wind', lv: SFC, vars: () => ['wind_gusts_10m', 'wind_direction_10m'], val: x => ({ v: x[0], d: x[1] }) },
  cat: { n: 'Turbulence (CAT)', r: 'cat', lv: fl => fl >= 180 && fl <= 410, def: 340, vars: l => adj(l).flatMap(h => [`wind_speed_${h}hPa`, `wind_direction_${h}hPa`]), val: (x, l) => { const [a, b] = adj(l); const p = uv(x[0], x[1]), q = uv(x[2], x[3]); return { v: Math.hypot(p[0] - q[0], p[1] - q[1]) / (Math.abs(ftOf(b) - ftOf(a)) / 1000 || 1) }; } },
  vv: { n: 'Vertical velocity', r: 'vv', lv: UP, def: 340, vars: l => [`vertical_velocity_${l}hPa`], val: (x, l, u) => ({ v: /pa/i.test(u[0] || '') ? -x[0] * 196.85 / (l * 100 / (287 * 230) * 9.81) : x[0] * 196.85 }) },
  temp: { n: 'Temperature', r: 'temp', lv: ALL, vars: l => [l ? `temperature_${l}hPa` : 'temperature_2m'], val: x => ({ v: x[0] }) },
  dew: { n: 'Dew point', r: 'temp', lv: ALL, vars: l => [l ? `dew_point_${l}hPa` : 'dew_point_2m'], val: x => ({ v: x[0] }) },
  hum: { n: 'Humidity', r: 'hum', lv: ALL, vars: l => [l ? `relative_humidity_${l}hPa` : 'relative_humidity_2m'], val: x => ({ v: x[0] }) },
  frz: { n: 'Freezing altitude', r: 'm', lv: SFC, vars: () => ['freezing_level_height'], val: x => ({ v: x[0] }) },
  ice: { n: 'Icing', r: 'ice', lv: fl => fl >= 50 && fl <= 300, def: 140, vars: l => [`temperature_${l}hPa`, `relative_humidity_${l}hPa`], val: x => ({ v: x[0] <= 0 && x[0] >= -22 ? Math.max(0, (x[1] - 65) / 35 * 100) : 0 }) },
  rain: { n: 'Rain, thunder', r: 'mm', lv: SFC, vars: () => ['precipitation'], val: x => ({ v: x[0] }) },
  ts: { n: 'Thunderstorm', r: 'cape', lv: SFC, vars: () => ['cape', 'precipitation'], val: x => ({ v: x[1] > .2 ? x[0] : 0 }) },
  cape: { n: 'CAPE index', r: 'cape', lv: SFC, vars: () => ['cape'], val: x => ({ v: x[0] }) },
  snow: { n: 'Snow depth', r: 'snow', lv: SFC, vars: () => ['snow_depth'], val: x => ({ v: x[0] * 100 }) },
  cloud: { n: 'Clouds', r: 'pct', lv: ALL, vars: l => [l ? `cloud_cover_${l}hPa` : 'cloud_cover'], val: x => ({ v: x[0] }) },
  hi: { n: 'High clouds', r: 'pct', lv: SFC, vars: () => ['cloud_cover_high'], val: x => ({ v: x[0] }) },
  mid: { n: 'Medium clouds', r: 'pct', lv: SFC, vars: () => ['cloud_cover_mid'], val: x => ({ v: x[0] }) },
  lo: { n: 'Low clouds', r: 'pct', lv: SFC, vars: () => ['cloud_cover_low'], val: x => ({ v: x[0] }) },
  top: { n: 'Cloud tops', r: 'fl', lv: SFC, vars: () => CLD.map(h => `cloud_cover_${h}hPa`), val: x => { for (let i = x.length - 1; i >= 0; i--) if (x[i] >= 50) return { v: ftOf(CLD[i]) / 100 }; return { v: null }; } },
  base: { n: 'Cloud base', r: 'fl', lv: SFC, vars: () => CLD.map(h => `cloud_cover_${h}hPa`), val: x => { const i = x.findIndex(c => c >= 50); return { v: i < 0 ? null : ftOf(CLD[i]) / 100 }; } },
  fog: { n: 'Fog', r: 'vis', lv: SFC, vars: () => ['visibility'], val: x => ({ v: x[0] > 1000 ? 30 : x[0] / 1000 }) },
  vis: { n: 'Visibility', r: 'vis', lv: SFC, vars: () => ['visibility'], val: x => ({ v: x[0] / 1000 }) },
  pres: { n: 'Pressure', r: 'hpa', lv: SFC, vars: () => ['pressure_msl'], val: x => ({ v: x[0] }) }
};

/* grid of sample points covering the corridor */
export function samplePoints(route) {
  const lat = route.map(p => p[0]), lon = route.map(p => p[1]), pad = 5.5;
  const s = Math.max(-80, Math.min(...lat) - pad), n = Math.min(80, Math.max(...lat) + pad), w = Math.min(...lon) - pad * 1.3, e = Math.max(...lon) + pad * 1.3;
  for (let step = 1.2; ; step *= 1.12) { const pts = []; for (let a = s; a <= n + step / 2; a += step) for (let o = w; o <= e + step / 2; o += step) if (distToRoute([a, o], route) < 250 + step * 55) pts.push([+a.toFixed(2), +o.toFixed(2)]); if (pts.length <= 140) return pts; }
}
const cache = new Map();
export async function fetchModel(pts, vars) {
  const key = vars.join() + pts.length + pts[0] + Math.floor(Date.now() / 18e5); if (cache.has(key)) return cache.get(key);
  const out = [];
  for (let i = 0; i < pts.length; i += 70) {
    const c = pts.slice(i, i + 70);
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${c.map(x => x[0]).join(',')}&longitude=${c.map(x => x[1]).join(',')}&hourly=${vars.join(',')}&forecast_days=3&wind_speed_unit=kn&timezone=UTC`;
    let r, j;
    for (let tries = 0; ; tries++) { // the free weather service sometimes refuses bursts: wait and try again
      try { r = await fetch(url); j = await r.json(); if (!r.ok || j.error) throw new Error(j.reason || 'weather service error'); break; }
      catch (e) { if (tries >= 2) throw e; await new Promise(res => setTimeout(res, 1500 * (tries + 1))); }
    }
    (Array.isArray(j) ? j : [j]).forEach((o, k) => out.push({ ll: c[k], h: o.hourly, u: o.hourly_units }));
  }
  cache.set(key, out); return out;
}
export function valuesAt(model, def, level, timeMs) {
  const vars = def.vars(level);
  return model.map(m => { const t0 = Date.parse(m.h.time[0] + 'Z'); const i = Math.max(0, Math.min(m.h.time.length - 1, Math.round((timeMs - t0) / 36e5))); const x = vars.map(v => m.h[v]?.[i]); if (x.some(q => q == null)) return null; const r = def.val(x, level, vars.map(v => m.u?.[v])); return r.v == null ? null : { ll: m.ll, v: r.v, d: r.d }; }).filter(Boolean);
}
export const levelHpa = fl => fl ? hpaOf(fl) : 0;
export function idw(samples, lat, lon) {
  const k = Math.cos(rad(lat)); let w = 0, s = 0; for (const q of samples) { const dy = q.ll[0] - lat, dx = (q.ll[1] - lon) * k, d = dx * dx + dy * dy + .04, g = 1 / (d * d * d); w += g; s += g * q.v; } return s / w;
}
export function regular(samples, b, nx = 70) { const ny = Math.max(20, Math.round(nx * (b.n - b.s) / (b.e - b.w))), lats = [], lons = []; for (let j = 0; j <= ny; j++) lats.push(b.s + (b.n - b.s) * j / ny); for (let i = 0; i <= nx; i++) lons.push(b.w + (b.e - b.w) * i / nx); return { lats, lons, v: lats.map(a => lons.map(o => idw(samples, a, o))) }; }

const mercY = lat => Math.log(Math.tan(Math.PI / 4 + rad(lat) / 2)), invY = y => deg(2 * Math.atan(Math.exp(y)) - Math.PI / 2);
/* colour field clipped to the boundary, as an image aligned to the web-mercator map */
export function fieldImage(samples, ramp, bnd) {
  const { s, n, w, e, rings } = bnd, y0 = mercY(n), y1 = mercY(s), W = 190, H = Math.max(40, Math.min(420, Math.round(W * (y0 - y1) / rad(e - w))));
  const small = document.createElement('canvas'); small.width = W; small.height = H; const sx = small.getContext('2d'), im = sx.createImageData(W, H);
  for (let j = 0; j < H; j++) { const lat = invY(y0 + (y1 - y0) * (j + .5) / H); for (let i = 0; i < W; i++) { const lon = w + (e - w) * (i + .5) / W; const c = color(ramp, idw(samples, lat, lon)); im.data.set(c, (j * W + i) * 4); } }
  sx.putImageData(im, 0, 0);
  const S = 6, big = document.createElement('canvas'); big.width = W * S; big.height = H * S; const g = big.getContext('2d');
  g.beginPath(); rings.forEach(r => { r.forEach((p, i) => { const px = (p[1] - w) / (e - w) * big.width, py = (y0 - mercY(p[0])) / (y0 - y1) * big.height; i ? g.lineTo(px, py) : g.moveTo(px, py); }); g.closePath(); }); g.clip('evenodd');
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(small, 0, 0, big.width, big.height);
  return { url: big.toDataURL(), bounds: [[s, w], [n, e]] };
}
