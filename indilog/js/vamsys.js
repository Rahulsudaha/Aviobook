// VAMSYS connector. NOTE: endpoint paths/field names below are best-effort and UNVERIFIED against a live account —
// they are all configurable in Settings, and the mapper tries many common field names. Check the "Raw response" in
// Settings → Test connection and adjust. Browsers may block cross-origin calls (CORS); if so, set a proxy prefix.
export const DEFAULT_CFG = { baseUrl: 'https://vamsys.io/api/v3', pirepsPath: '/pilot/pireps', profilePath: '/pilot/profile', token: '', proxy: '' };

export const pick = (o, paths) => { for (const p of paths) { let v = o; for (const k of p.split('.')) { v = v == null ? undefined : v[k]; } if (v !== undefined && v !== null && v !== '') return v; } };
const iso = v => { if (v == null) return null; const d = new Date(typeof v === 'number' && v < 1e12 ? v * 1000 : v); return isNaN(d) ? null : d.toISOString(); };

export function mapPirep(p, i) {
  const out = iso(pick(p, ['block_off_time', 'blockOff', 'off_block', 'out_time', 'departure_time', 'times.out']));
  const off = iso(pick(p, ['takeoff_time', 'off_time', 'times.off', 'departed_at']));
  const on = iso(pick(p, ['landing_time', 'on_time', 'times.on', 'arrived_at']));
  const inn = iso(pick(p, ['block_on_time', 'blockOn', 'on_block', 'in_time', 'arrival_time', 'times.in']));
  let lr = Number(pick(p, ['landing_rate', 'landingRate', 'landing_rate_fpm', 'touchdown_rate', 'landing.rate']));
  if (isFinite(lr) && lr > 0) lr = -lr;
  return {
    id: String(pick(p, ['id', 'uuid', 'pirep_id']) ?? 'v' + i),
    date: (out || off || iso(pick(p, ['created_at', 'date'])) || '').slice(0, 10),
    flightNo: pick(p, ['flight_number', 'callsign', 'flight.number', 'flightNumber']) || '—',
    dep: pick(p, ['departure_airport.icao', 'departure.icao', 'departure_icao', 'dep', 'departure']) || '—',
    arr: pick(p, ['arrival_airport.icao', 'arrival.icao', 'arrival_icao', 'arr', 'arrival']) || '—',
    aircraft: pick(p, ['aircraft.type', 'aircraft.icao', 'aircraft_type', 'aircraft.name']) || '—',
    reg: pick(p, ['aircraft.registration', 'registration', 'aircraft.reg']) || '',
    out, off, on, in: inn,
    flightMinOverride: Number(pick(p, ['flight_length', 'flight_time', 'duration_minutes'])) || null,
    landingRate: isFinite(lr) ? Math.round(lr) : null,
    distNm: Number(pick(p, ['distance', 'distance_nm', 'flight_distance'])) || null,
    fuelKg: Number(pick(p, ['fuel_used', 'fuel_burn', 'fuel_used_kg'])) || null,
    pilotId: String(pick(p, ['pilot_id', 'pilot.id', 'user_id']) ?? ''),
    source: 'vamsys',
  };
}

export async function fetchPireps(cfg, signal) {
  if (!cfg.token) throw new Error('No API token set — add it in Settings.');
  const url = (cfg.proxy || '') + cfg.baseUrl.replace(/\/$/, '') + cfg.pirepsPath;
  const res = await fetch(url, { headers: { Authorization: 'Bearer ' + cfg.token, Accept: 'application/json' }, signal });
  const raw = await res.text();
  if (!res.ok) throw new Error('VAMSYS returned ' + res.status + ': ' + raw.slice(0, 200));
  let json; try { json = JSON.parse(raw); } catch { throw new Error('Response was not JSON: ' + raw.slice(0, 120)); }
  const list = Array.isArray(json) ? json : (json.data || json.pireps || json.results || []);
  return { flights: list.map(mapPirep), raw: raw.slice(0, 1500), count: list.length };
}
