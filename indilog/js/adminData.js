// Admin data layer. Talks to the serverless functions in /api. If they aren't there (static hosting, sandbox, local file), it falls
// back to clearly-labelled demo pilots so the screens still work. Real VAMSYS field names are UNVERIFIED — mapping is tolerant.
import { mapPirep, pick } from './vamsys.js';
import { demoFlights } from './demo.js';

const call = async (url, opt = {}) => {
  let r, t; try { r = await fetch(url, { credentials: 'same-origin', ...opt }); t = await r.text(); } catch { throw Object.assign(new Error('Backend not reachable'), { offline: true }); }
  let d; try { d = JSON.parse(t); } catch { throw Object.assign(new Error('Backend not available'), { offline: true }); }
  if (!r.ok) throw Object.assign(new Error(d.error || d.message || 'HTTP ' + r.status), { status: r.status });
  return d;
};
export async function probe() { try { const d = await call('/api/admin/session'); return { live: true, authed: !!d.authed, configured: d.configured !== false }; } catch { return { live: false, authed: false, configured: false }; } }
export const login = password => call('/api/admin/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password }) });
export const logout = () => call('/api/admin/logout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }).catch(() => {});

async function all(r) {
  let out = [], page = 1;
  for (;;) {
    const d = await call(`/api/admin/data?r=${r}&per_page=100&page=${page}`), arr = Array.isArray(d) ? d : (d.data || []);
    out = out.concat(arr); const last = d.meta?.last_page ?? d.last_page;
    if (!last || page >= last || page >= 40 || !arr.length) break; page++;
  }
  return out;
}
const mapPilot = (p, i) => ({ id: String(pick(p, ['id', 'pilot_id', 'uuid']) ?? i), name: pick(p, ['name', 'full_name', 'username']) || [p.first_name, p.last_name].filter(Boolean).join(' ') || 'Pilot', callsign: String(pick(p, ['username', 'callsign', 'pilot_number', 'callsign_number']) ?? ''), prior: 0, apiHours: Number(pick(p, ['flight_time_hours', 'total_hours', 'hours'])) || null });
export const mapRank = (x, i) => ({ id: pick(x, ['id', 'uuid']) ?? 'r' + i, name: pick(x, ['name', 'title']) || 'Rank', hours: Number(pick(x, ['hours', 'required_hours', 'min_hours', 'flight_hours', 'minimum_hours'])) || 0 });

const NAMES = [['Aarav Mehta', '6E-001', 4], ['Isha Rao', '6E-014', 9], ['Kabir Nair', '6E-023', 15], ['Meera Iyer', '6E-031', 22], ['Rohan Das', '6E-040', 31], ['Sana Qureshi', '6E-052', 12], ['Vikram Joshi', '6E-067', 38], ['Tara Menon', '6E-075', 6]];
export function demoPilots() { return NAMES.map(([name, callsign, n], i) => ({ id: 'dp' + i, name, callsign, prior: i * 40, flights: demoFlights(11 + i * 7, 8 + n * 4, 'dp' + i + '-') })); }

export async function loadLive() {
  const [pilots, pireps, ranks] = await Promise.all([all('pilots'), all('pireps'), all('ranks')]);
  const fl = pireps.map(mapPirep), by = {}; fl.forEach(f => (by[f.pilotId] = by[f.pilotId] || []).push(f));
  return { pilots: pilots.map(mapPilot).map(p => ({ ...p, flights: by[p.id] || [] })), ranks: ranks.map(mapRank) };
}
const rankBody = r => JSON.stringify({ name: r.name, hours: r.hours });
const H = { 'Content-Type': 'application/json' };
export const createRank = r => call('/api/admin/data?r=ranks', { method: 'POST', headers: H, body: rankBody(r) });
export const updateRank = r => call('/api/admin/data?r=ranks&id=' + encodeURIComponent(r.id), { method: 'PUT', headers: H, body: rankBody(r) });
export const deleteRank = r => call('/api/admin/data?r=ranks&id=' + encodeURIComponent(r.id), { method: 'DELETE', headers: H, body: '{}' });
export async function loadPublicRanks() { try { const d = await call('/api/ranks'); return Array.isArray(d) && d.length ? d : null; } catch { return null; } }
