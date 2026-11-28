// Weather helpers: METAR/TAF colouring (Aviobook style), age, live fetch, VATSIM ATIS
import { esc, pad } from './util.js';

const PHEN = /^(\+|-|VC)?(MI|BC|PR|DR|BL|SH|TS|FZ)?(DZ|RA|SN|SG|IC|PL|GR|GS|UP|BR|FG|FU|VA|DU|SA|HZ|PO|SQ|FC|SS|DS)+$/;
const SEV = /^(\+)?(TS|FZ|SS|DS|FC|FG|FU|VA|GR|SN|SG|PL|IC)/;

function vis(tok) { // metres, or null
  if (/^\d{4}$/.test(tok)) return +tok;
  if (tok === 'CAVOK') return 9999;
  return null;
}

export function colorize(txt) {
  if (!txt) return '<span class="muted">NO DATA</span>';
  const lines = String(txt).split(/\n/);
  return lines.map((ln, li) => ln.split(/(\s+)/).map(t => {
    if (!t.trim()) return esc(t);
    const e = esc(t);
    if (/^(BECMG|TEMPO|FM\d{4,6}|PROB\d\d|INTER)$/.test(t)) return `<span class="r">${e}</span>`;
    if (/^(BKN|OVC|VV)(\d{3})/.test(t)) { const h = +t.match(/(\d{3})/)[1] * 100; return h <= 1500 ? `<span class="o">${e}</span>` : e; }
    if (/^(\d{4})$/.test(t)) { const v = +t; return v < 5000 ? `<span class="o">${e}</span>` : e; }
    if (/^R\d\d[LCR]?\/\S+/.test(t)) return `<span class="o">${e}</span>`;
    if (PHEN.test(t) && SEV.test(t.replace(/^(-|\+|VC)/, m => m === '+' ? '+' : ''))) return `<span class="o">${e}</span>`;
    if (PHEN.test(t) && /(TS|FG|FZ|SN|HZ|BR|FU|RA|DZ)/.test(t)) return `<span class="o">${e}</span>`;
    if (/^\d{3}\d{2}(G\d{2})?KT$/.test(t)) { const w = +t.slice(3, 5), g = t.includes('G') ? +t.split('G')[1].slice(0, 2) : 0; return (w >= 25 || g >= 30) ? `<span class="o">${e}</span>` : e; }
    return e;
  }).join('')).join('\n');
}
// TAF/METAR in the Aviobook layout: split TAF at change groups into indented lines
export function formatTaf(txt) {
  if (!txt) return '';
  return String(txt).replace(/\s+(BECMG|TEMPO|FM\d{6}|PROB\d\d(?:\s+TEMPO)?|INTER)\s/g, '\n$1 ').trim();
}
export function category(metar) { // 'ok' | 'bad' | null
  if (!metar) return null;
  const t = metar.split(/\s+/); let v = 9999, c = 99999;
  t.forEach(x => { const vv = vis(x); if (vv != null && /^\d{4}$|CAVOK/.test(x)) v = Math.min(v, vv); const m = x.match(/^(BKN|OVC|VV)(\d{3})/); if (m) c = Math.min(c, +m[2] * 100); });
  if (/\bTS\b|\+TS|FZFG|\bFG\b/.test(metar)) return 'bad';
  return (v < 1500 || c < 300) ? 'bad' : 'ok';
}
export function ageMin(metar, ref = Date.now()) {
  const m = String(metar || '').match(/\b(\d{2})(\d{2})(\d{2})Z\b/); if (!m) return null;
  const n = new Date(ref); let d = new Date(Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), +m[1], +m[2], +m[3]));
  if (d - ref > 3600e3) d = new Date(Date.UTC(n.getUTCFullYear(), n.getUTCMonth() - 1, +m[1], +m[2], +m[3]));
  return Math.max(0, Math.round((ref - d) / 60000));
}
export const ageTxt = a => a == null ? '' : a >= 120 ? Math.floor(a / 60) + ' HR OLD' : a + ' MIN OLD';

// ----- decode METAR (compact human readable) -----
export function decode(metar) {
  if (!metar) return '';
  const t = metar.split(/\s+/), o = [];
  for (const x of t) {
    let m;
    if (/^(METAR|SPECI)$/.test(x) || /^[A-Z]{4}$/.test(x) && o.length === 0) continue;
    if ((m = x.match(/^(\d{2})(\d{2})(\d{2})Z$/))) o.push(`Time: ${m[2]}:${m[3]}Z day ${m[1]}`);
    else if ((m = x.match(/^(VRB|\d{3})(\d{2,3})(G(\d{2,3}))?KT$/))) o.push(`Wind: ${m[1] === 'VRB' ? 'variable' : m[1] + '°'} ${+m[2]} kt${m[4] ? ' gusting ' + +m[4] : ''}`);
    else if (x === 'CAVOK') o.push('Visibility 10 km or more, no significant cloud (CAVOK)');
    else if (/^\d{4}$/.test(x)) o.push(`Visibility: ${+x >= 9999 ? '10 km or more' : x + ' m'}`);
    else if ((m = x.match(/^(FEW|SCT|BKN|OVC)(\d{3})(CB|TCU)?$/))) o.push(`Cloud: ${({ FEW: 'few', SCT: 'scattered', BKN: 'broken', OVC: 'overcast' })[m[1]]} at ${+m[2] * 100} ft${m[3] ? ' ' + m[3] : ''}`);
    else if ((m = x.match(/^(M?\d\d)\/(M?\d\d)$/))) o.push(`Temp ${m[1].replace('M', '-')}°C / Dew point ${m[2].replace('M', '-')}°C`);
    else if ((m = x.match(/^Q(\d{4})$/))) o.push(`QNH ${m[1]} hPa`);
    else if ((m = x.match(/^A(\d{4})$/))) o.push(`Altimeter ${m[1].slice(0, 2)}.${m[1].slice(2)} inHg`);
    else if (x === 'NOSIG') o.push('No significant change expected');
    else if (PHEN.test(x)) o.push('Weather: ' + x);
  }
  return o.join('<br>');
}

// ----- live data (all CORS enabled) -----
export async function liveMetarTaf(icaos) {
  const ids = [...new Set(icaos.filter(Boolean))].join(','); if (!ids) return {};
  const out = {};
  // METAR: metar.vatsim.net (browser-friendly CORS). TAF: same-origin proxy served by server.js (aviationweather.gov blocks browsers).
  await Promise.all(ids.split(',').map(async i => {
    try { const t = (await fetch('https://metar.vatsim.net/' + i).then(r => r.ok ? r.text() : '')).trim(); if (t) (out[i] ||= {}).metar = t; } catch { }
    try { const r = await fetch('proxy/taf?ids=' + i); if (r.ok && (r.headers.get('content-type') || '').includes('text/plain')) { const t = (await r.text()).trim(); if (t) (out[i] ||= {}).taf = t.replace(/^TAF\s+/, ''); } } catch { }
  }));
  return out;
}
let vatCache = { t: 0, d: null };
export async function vatsimAtis(icao) {
  try {
    if (Date.now() - vatCache.t > 30000) { vatCache = { t: Date.now(), d: await fetch('https://data.vatsim.net/v3/vatsim-data.json').then(r => r.json()) }; }
    const list = (vatCache.d.atis || []).filter(a => a.callsign.startsWith(icao));
    return list.map(a => ({ callsign: a.callsign, letter: a.atis_code, text: (a.text_atis || []).join(' '), kind: /_D_/.test(a.callsign) ? 'DEP' : /_A_/.test(a.callsign) ? 'ARR' : 'ATIS', freq: a.frequency }));
  } catch { return []; }
}
export async function vatsimPilot(cidOrCs) {
  try {
    if (Date.now() - vatCache.t > 15000) vatCache = { t: Date.now(), d: await fetch('https://data.vatsim.net/v3/vatsim-data.json').then(r => r.json()) };
    return (vatCache.d.pilots || []).find(p => String(p.cid) === String(cidOrCs) || p.callsign === cidOrCs) || null;
  } catch { return null; }
}
