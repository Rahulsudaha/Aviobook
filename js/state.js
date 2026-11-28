// App state: persisted in localStorage. One "user data" bucket per flight (revisions, journey log, bookmarks, notes).
import { store, toast } from './util.js';
import { fetchOFP, normalize } from './simbrief.js';
import { liveMetarTaf, vatsimAtis } from './wx.js';
import { demoOFP } from './demo.js';

const D = {
  profile: { name: '', pilotId: '', rank: 'Captain', simbrief: '', simbriefId: '', cid: '', airlineIata: '6E' },
  settings: { kbd: 'auto', utc: true, webhook: '', dispName: '', dispTel: '', liveWx: true, autoRefresh: true },
};
export const S = {
  profile: store.get('profile', D.profile), settings: { ...D.settings, ...store.get('settings', {}) },
  flights: store.get('flights', []), activeId: store.get('activeId', null), user: store.get('user', {}),
  session: store.get('session', null), read: store.get('read', {}), docs: [], messages: [], forms: [],
  lastSync: 0, busy: false, listeners: new Set()
};
if (!store.get('ffdReset3', 0)) { Object.values(S.user).forEach(u => { if (u) { u.signed = null; u.accepted = false; u.rev = {}; delete u.subId; u.reason = ''; u.reasonKey = ''; } }); store.set('user', S.user); store.set('ffdReset3', 1); } // one-time: stale test signatures cleared so FIT FOR DUTY shows
S.flights.forEach(f => { f.enNotams ||= []; f.charts ||= []; f.sigmets ||= []; f.alts ||= []; f.crew ||= []; }); // older saved flights
export const on = fn => { S.listeners.add(fn); return () => S.listeners.delete(fn); };
export const emit = () => S.listeners.forEach(f => f());
export const save = () => { store.set('profile', S.profile); store.set('settings', S.settings); store.set('flights', S.flights.map(f => ({ ...f, navlog: f.navlog }))); store.set('activeId', S.activeId); store.set('user', S.user); store.set('session', S.session); store.set('read', S.read); };
export const active = () => S.flights.find(f => f.id === S.activeId) || null;
export const ud = (id = S.activeId) => (S.user[id] ||= { rev: {}, jl: {}, bm: {}, signed: null, accepted: false, notes: '', draw: null, nav: {}, photos: {}, wb: {} });
export const bookmarks = () => ud().bm;

export function addFlightFromRaw(raw, silent) {
  const f = normalize(raw, { airlineIata: S.profile.airlineIata });
  if (!f.dep.icao || !f.arr.icao) throw new Error('This does not look like a SimBrief OFP');
  const i = S.flights.findIndex(x => x.id === f.id || (x.flight === f.flight && x.times.out === f.times.out && x.dep.icao === f.dep.icao));
  if (i >= 0) { const old = S.flights[i], keep = old.id; f.id = keep; S.flights[i] = f;
    // a NEW OFP release for the same flight must be accepted again
    if (old.generated && f.generated && old.generated !== f.generated && S.user[keep]) { const u = S.user[keep]; u.accepted = false; u.signed = null; u.rev = {}; delete u.subId; u.reason = ''; u.reasonKey = ''; }
  } else S.flights.push(f);
  S.flights.sort((a, b) => a.times.out - b.times.out);
  S.activeId = f.id; save(); emit();
  if (!silent) toast(`Loaded ${f.flight} ${f.dep.icao}–${f.arr.icao}`);
  return f;
}
export async function syncSimbrief() {
  const p = S.profile; if (!p.simbrief && !p.simbriefId) throw new Error('Set your SimBrief username or Pilot ID in Profile first');
  const raw = await fetchOFP({ username: p.simbrief, userid: p.simbriefId });
  return addFlightFromRaw(raw);
}
export function loadDemo() { return addFlightFromRaw(demoOFP(), false); }
export async function loadBrief(silent = false) { const m = await import('./brief6922.js'); return addFlightFromRaw(m.brief6922(), silent); }
export function removeFlight(id) { S.flights = S.flights.filter(f => f.id !== id); delete S.user[id]; if (S.activeId === id) S.activeId = S.flights[0]?.id || null; save(); emit(); }

// refresh live METAR/TAF/ATIS for the active flight (keeps SimBrief copy if live fetch fails)
export async function refreshWx() {
  const f = active(); if (!f || !S.settings.liveWx) return;
  const list = [f.dep, f.arr, ...f.alts, f.toAltn].filter(Boolean);
  const live = await liveMetarTaf(list.map(a => a.icao));
  list.forEach(a => { const l = live[a.icao]; if (l?.metar) { a.metar = l.metar; a.metarTime = l.metarTime; a.live = true; } if (l?.taf) a.taf = l.taf; });
  const [d, r] = await Promise.all([vatsimAtis(f.dep.icao), vatsimAtis(f.arr.icao)]);
  f.dep.atisList = d; f.arr.atisList = r;
  S.lastSync = Date.now(); save(); emit();
}

export async function loadConfig() {
  const j = async p => { try { const r = await fetch(p, { cache: 'no-cache' }); return r.ok ? await r.json() : null; } catch { return null; } };
  const [docs, msgs, forms, pilots, cfg] = await Promise.all([j('docs/manifest.json'), j('config/flightbox.json'), j('config/forms.json'), j('config/pilots.json'), j('config/app.json')]);
  S.docs = docs?.docs || []; S.messages = msgs?.messages || []; S.forms = forms?.forms || []; S.pilots = pilots?.pilots || null; S.cfg = cfg || {};
  if (cfg?.dispatcher && !S.settings.dispName) { S.settings.dispName = cfg.dispatcher.name || ''; S.settings.dispTel = cfg.dispatcher.tel || ''; }
  if (cfg?.airlineIata && !S.profile.airlineIata) S.profile.airlineIata = cfg.airlineIata;
}
