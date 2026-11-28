import { $, $$, icon, esc, hm, dur, toast, num, store } from '../util.js';
import { S, active, ud, save } from '../state.js';
import { openDoc, thumb } from './docs.js';
import { idbPut } from './idb.js';

/* ---------------- LIBRARY ---------------- */
export function libraryView(host, ctx) {
  const local = store.get('localdocs', []); const all = [...S.docs, ...local]; const q = (S.lq || '').toLowerCase(), cat = S.lcat || 'All';
  const cats = ['All', ...new Set(all.map(d => d.category || 'Documents'))];
  const list = all.filter(d => (cat === 'All' || (d.category || 'Documents') === cat) && (!q || (d.title + (d.icao || '')).toLowerCase().includes(q)));
  host.innerHTML = `<div class="page"><div class="search"><div class="in"><input id="q" placeholder="Search library…" value="${esc(S.lq || '')}" data-kb="std">${icon('search')}</div><button class="btn" id="imp">${icon('plus')}IMPORT</button><input type="file" id="fi" accept="application/pdf,image/*" multiple class="hidden"></div>
  <div class="chips">${cats.map(c => `<button class="chip ${c === cat ? 'on' : ''}" data-c="${esc(c)}">${esc(c)}</button>`).join('')}</div>
  ${list.length ? `<div class="atts">${list.map((d, i) => `<div class="att" data-i="${i}"><div class="th" data-th="${i}">${icon('pdf')}</div><div class="nm">${icon('pdf')}<span>${esc(d.title)}<small>${esc(d.icao || d.category || '')}</small></span></div></div>`).join('')}</div>` : `<div class="empty">Library is empty.<br>Put PDFs in <code>docs/</code> and list them in <code>docs/manifest.json</code>, or tap IMPORT to add files on this device.</div>`}</div>`;
  $('#q', host).oninput = e => { S.lq = e.target.value; const p = e.target.selectionStart; libraryView(host, ctx); const i = $('#q', host); i.focus(); i.setSelectionRange(p, p); };
  $$('.chip', host).forEach(c => c.onclick = () => { S.lcat = c.dataset.c; libraryView(host, ctx); });
  $$('.att', host).forEach(a => a.onclick = () => openDoc(list[a.dataset.i])); $$('[data-th]', host).forEach(e => thumb(list[e.dataset.th], e));
  $('#imp', host).onclick = () => $('#fi', host).click();
  $('#fi', host).onchange = async e => { const arr = store.get('localdocs', []); for (const f of e.target.files) { const key = 'doc:' + Date.now() + f.name; await idbPut(key, f); arr.push({ title: f.name.replace(/\.[^.]+$/, ''), file: f.name, local: key, mime: f.type, category: 'Imported' }); } store.set('localdocs', arr); libraryView(host, ctx); };
}

/* ---------------- FORMS ---------------- */
export function formsView(host, ctx) {
  const forms = S.forms.length ? S.forms : DEFAULT_FORMS; const id = S.formOpen; const fm = forms.find(x => x.id === id);
  if (!fm) { host.innerHTML = `<div class="page"><div class="pgtitle">Forms</div><div class="list">${forms.map(x => `<div class="it" data-f="${x.id}">${icon('forms')}<b>${esc(x.title)}</b><small>${esc(x.desc || '')}</small>${icon('chev')}</div>`).join('')}</div></div>`; $$('[data-f]', host).forEach(e => e.onclick = () => { S.formOpen = e.dataset.f; formsView(host, ctx); }); return; }
  const f = active(), saved = store.get('forms:' + fm.id, []);
  host.innerHTML = `<div class="page"><div class="toolrow" style="justify-content:space-between"><button class="btn" id="bk">${icon('chev')}BACK</button><button class="btn pri" id="sv">${icon('send')}SUBMIT</button></div><div class="pgtitle">${esc(fm.title)}</div>
  ${fm.fields.map(fl => `<div class="fld"><label>${esc(fl.label)}${fl.req ? ' *' : ''}</label>${fl.type === 'textarea' ? `<textarea data-f="${fl.k}" data-kb="atc">${esc(prefill(fl, f))}</textarea>` : fl.type === 'select' ? `<select data-f="${fl.k}">${fl.opts.map(o => `<option>${esc(o)}</option>`).join('')}</select>` : `<input type="text" data-f="${fl.k}" value="${esc(prefill(fl, f))}" data-kb="atc">`}</div>`).join('')}
  ${saved.length ? `<h3 class="sub">Previous submissions (${saved.length})</h3><div class="list">${saved.slice(-5).reverse().map(s => `<div class="it"><b>${esc(s.flight || '')} ${esc(s.title || '')}</b><small>${new Date(s.at).toUTCString().slice(5, 22)}Z</small></div>`).join('')}</div>` : ''}</div>`;
  $('#bk', host).onclick = () => { S.formOpen = null; formsView(host, ctx); };
  $('#sv', host).onclick = async () => {
    const d = {}; $$('[data-f]', host).forEach(e => d[e.dataset.f] = e.value); const miss = fm.fields.filter(x => x.req && !d[x.k]); if (miss.length) { toast('Missing: ' + miss.map(m => m.label).join(', ')); return; }
    const rec = { at: Date.now(), form: fm.id, title: fm.title, flight: f?.flight, pilot: S.profile.pilotId, data: d }; saved.push(rec); store.set('forms:' + fm.id, saved);
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(rec, null, 2)], { type: 'application/json' })); a.download = `${fm.id}_${Date.now()}.json`; a.click();
    if (S.settings.webhook) { try { await fetch(S.settings.webhook, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(/discord/.test(S.settings.webhook) ? { content: `**${fm.title}** from ${S.profile.pilotId}\n` + Object.entries(d).map(([k, v]) => `${k}: ${v}`).join('\n') } : rec) }); } catch { } }
    toast('Form submitted'); S.formOpen = null; formsView(host, ctx);
  };
}
const prefill = (fl, f) => !f ? '' : ({ flight: f.flight, callsign: f.callsign, reg: f.reg, dep: f.dep.icao, arr: f.arr.icao, pilot: S.profile.name || S.profile.pilotId, date: new Date().toISOString().slice(0, 10) })[fl.pre] || '';
const DEFAULT_FORMS = [
  { id: 'asr', title: 'Air Safety Report', desc: 'Report an occurrence or hazard', fields: [{ k: 'flight', label: 'Flight', pre: 'flight', req: 1 }, { k: 'reg', label: 'Registration', pre: 'reg' }, { k: 'date', label: 'Date', pre: 'date' }, { k: 'phase', label: 'Phase of flight', type: 'select', opts: ['Pre-flight', 'Taxi', 'Take-off', 'Climb', 'Cruise', 'Descent', 'Approach', 'Landing', 'Taxi-in'] }, { k: 'desc', label: 'Description', type: 'textarea', req: 1 }] },
  { id: 'techlog', title: 'Technical Log Entry', desc: 'Defects / snags', fields: [{ k: 'reg', label: 'Registration', pre: 'reg', req: 1 }, { k: 'ata', label: 'ATA chapter' }, { k: 'defect', label: 'Defect', type: 'textarea', req: 1 }, { k: 'action', label: 'Action taken', type: 'textarea' }] },
  { id: 'feedback', title: 'Flight Feedback', desc: 'Route, OFP, scenery or EFB feedback', fields: [{ k: 'flight', label: 'Flight', pre: 'flight' }, { k: 'text', label: 'Feedback', type: 'textarea', req: 1 }] }
];

/* ---------------- TOOLS ---------------- */
export function calcView(host) {
  const calc = (id, title, fields, fn) => `<div class="calc" id="${id}"><h4>${title}</h4><div class="row">${fields.map(([k, l, v]) => `<div><label>${l}</label><input data-k="${k}" inputmode="decimal" value="${v ?? ''}" data-kb="num"></div>`).join('')}</div><div class="res"></div></div>`;
  host.innerHTML = `<div class="page"><div class="pgtitle">Tools</div><div class="twocol">
  ${calc('xw', 'Crosswind / headwind', [['rwy', 'Runway HDG (°)', 270], ['wd', 'Wind dir (°)', 300], ['ws', 'Wind speed (kt)', 20], ['g', 'Gust (kt)', '']], v => { const a = (v.wd - v.rwy) * Math.PI / 180, s = v.g > v.ws ? v.g : v.ws; return `HW ${(Math.cos(a) * s).toFixed(0)} kt · XW ${Math.abs(Math.sin(a) * s).toFixed(0)} kt ${Math.sin(a) > 0 ? 'from right' : 'from left'}`; })}
  ${calc('qnh', 'QNH conversion', [['hpa', 'hPa', 1013], ['inhg', 'inHg', '']], v => v.hpa ? `${(v.hpa * 0.02953).toFixed(2)} inHg` : v.inhg ? `${(v.inhg / 0.02953).toFixed(0)} hPa` : '')}
  ${calc('fuel', 'Fuel / mass', [['kg', 'kg', 5000], ['lb', 'lb', ''], ['l', 'litres (SG 0.8)', '']], v => v.kg ? `${(v.kg * 2.20462).toFixed(0)} lb · ${(v.kg / 0.8).toFixed(0)} L` : v.lb ? `${(v.lb / 2.20462).toFixed(0)} kg` : v.l ? `${(v.l * 0.8).toFixed(0)} kg` : '')}
  ${calc('tod', 'Top of descent (3° rule)', [['alt', 'Altitude (ft)', 36000], ['tgt', 'Target (ft)', 3000], ['gs', 'Groundspeed (kt)', 450]], v => { const d = (v.alt - v.tgt) / 1000 * 3; return `TOD ${d.toFixed(0)} NM before · V/S ≈ ${(v.gs * 5).toFixed(0)} fpm · ${(d / v.gs * 60).toFixed(0)} min`; })}
  ${calc('isa', 'ISA deviation', [['alt', 'Altitude (ft)', 36000], ['oat', 'OAT (°C)', -50]], v => { const isa = 15 - 1.98 * Math.min(v.alt, 36089) / 1000; return `ISA ${isa.toFixed(0)}°C → ISA ${v.oat - isa >= 0 ? '+' : ''}${(v.oat - isa).toFixed(0)}`; })}
  ${calc('tas', 'Mach ↔ TAS', [['m', 'Mach', 0.78], ['oat', 'OAT (°C)', -50]], v => `TAS ${(v.m * 38.9679 * Math.sqrt(v.oat + 273.15)).toFixed(0)} kt`)}
  <div class="calc" id="ctc" style="grid-column:1/-1"><h4>Cold temperature correction (ICAO Doc 8168 approximation)</h4><div class="row" id="ctc-ap" style="margin-bottom:10px"></div>
    <div class="row"><div><label>Elevation (ft)</label><input data-k="el" inputmode="decimal" value="" data-kb="num"></div><div><label>Aerodrome temp (°C)</label><input data-k="t" inputmode="decimal" value="" data-kb="num"></div><div><label>IAF/IF alt (ft)</label><input data-k="a1" inputmode="decimal" data-kb="num"></div><div><label>FAF/FDP alt (ft)</label><input data-k="a2" inputmode="decimal" data-kb="num"></div><div><label>DA/MDA (ft)</label><input data-k="a3" inputmode="decimal" data-kb="num"></div></div><div class="res"></div></div>
  ${calc('wca', 'Drift / heading', [['trk', 'Track (°)', 180], ['tas', 'TAS (kt)', 450], ['wd', 'Wind dir (°)', 270], ['ws', 'Wind spd (kt)', 40]], v => { const r = Math.PI / 180, wta = (v.wd - v.trk) * r, sin = v.ws * Math.sin(wta) / v.tas; if (Math.abs(sin) > 1) return 'Wind too strong'; const wca = Math.asin(sin) / r, hdg = (v.trk + wca + 360) % 360, gs = v.tas * Math.cos(wca * r) - v.ws * Math.cos(wta); return `HDG ${hdg.toFixed(0)}° · WCA ${wca.toFixed(0)}° · GS ${gs.toFixed(0)} kt`; })}
  </div></div>`;
  { // cold temperature correction: H*(15-T)/(273+T-0.5*L*(H+h0)), L = 0.00198 K/ft
    const el = $('#ctc', host), fl = active(); const ap = fl ? [[fl.dep, 'DEP'], [fl.arr, 'DEST'], ...fl.alts.map((a, i) => [a, 'ALTN ' + (i + 1)])] : [];
    $('#ctc-ap', host).innerHTML = ap.map(([a, t], i) => `<button class="chip" data-a="${i}">${t} ${a.icao}</button>`).join('');
    const run = () => { const g = k => { const v = $(`[data-k=${k}]`, el).value; return v === '' ? null : num(v); }; const h0 = g('el') ?? 0, T = g('t'); const out = [];
      if (T == null) { $('.res', el).textContent = 'Enter the aerodrome temperature'; return; }
      [['IAF/IF', 'a1'], ['FAF/FDP', 'a2'], ['DA/MDA', 'a3']].forEach(([n, k]) => { const a = g(k); if (a == null) return; const H = a - h0, c = H * (15 - T) / (273 + T - 0.5 * 0.00198 * (H + h0)); const corr = Math.max(0, Math.ceil(c / 10) * 10); out.push(`${n}: ${a} → ${a + corr} ft (+${corr})`); });
      $('.res', el).innerHTML = (T >= 0 ? 'Temperature ≥ 0°C — correction normally not required.<br>' : '') + (out.join('<br>') || 'Enter approach altitudes'); };
    $$('input', el).forEach(i => i.oninput = run); $$('[data-a]', el).forEach(b => b.onclick = () => { const a = ap[b.dataset.a][0]; $('[data-k=el]', el).value = a.elev; const m = (a.metar || '').match(/\s(M?\d\d)\/(M?\d\d)\s/); if (m) $('[data-k=t]', el).value = m[1].replace('M', '-'); run(); });
    run(); }
  $$('.calc', host).forEach(el => { if (el.id === 'ctc') return; const fn = CALC[el.id]; const run = () => { const v = {}; $$('input', el).forEach(i => v[i.dataset.k] = num(i.value)); try { $('.res', el).textContent = fn(v); } catch { } }; $$('input', el).forEach(i => i.oninput = run); run(); });
}
const CALC = {
  xw: v => { const a = (v.wd - v.rwy) * Math.PI / 180, s = v.g > v.ws ? v.g : v.ws; return `HW ${(Math.cos(a) * s).toFixed(0)} kt · XW ${Math.abs(Math.sin(a) * s).toFixed(0)} kt ${Math.sin(a) > 0 ? 'from right' : 'from left'}`; },
  qnh: v => v.hpa ? `${(v.hpa * 0.02953).toFixed(2)} inHg` : v.inhg ? `${(v.inhg / 0.02953).toFixed(0)} hPa` : '',
  fuel: v => v.kg ? `${(v.kg * 2.20462).toFixed(0)} lb · ${(v.kg / 0.8).toFixed(0)} L` : v.lb ? `${(v.lb / 2.20462).toFixed(0)} kg` : v.l ? `${(v.l * 0.8).toFixed(0)} kg` : '',
  tod: v => { const d = (v.alt - v.tgt) / 1000 * 3; return `TOD ${d.toFixed(0)} NM before · V/S ≈ ${(v.gs * 5).toFixed(0)} fpm · ${(d / v.gs * 60).toFixed(0)} min`; },
  isa: v => { const isa = 15 - 1.98 * Math.min(v.alt, 36089) / 1000; return `ISA ${isa.toFixed(0)}°C → ISA ${v.oat - isa >= 0 ? '+' : ''}${(v.oat - isa).toFixed(0)}`; },
  tas: v => `TAS ${(v.m * 38.9679 * Math.sqrt(v.oat + 273.15)).toFixed(0)} kt`,
  wca: v => { const r = Math.PI / 180, wta = (v.wd - v.trk) * r, sin = v.ws * Math.sin(wta) / v.tas; if (Math.abs(sin) > 1) return 'Wind too strong'; const wca = Math.asin(sin) / r, hdg = (v.trk + wca + 360) % 360, gs = v.tas * Math.cos(wca * r) - v.ws * Math.cos(wta); return `HDG ${hdg.toFixed(0)}° · WCA ${wca.toFixed(0)}° · GS ${gs.toFixed(0)} kt`; }
};

/* ---------------- FDPRO (flight duty period) ---------------- */
// Reference table modelled on EASA ORO.FTL.205 Table 1 (acclimatised crew). For simulation/planning only — NOT for real-world use.
const fdpBase = m => { // m = report time, minutes of day (local)
  const t = [[300, 314, 12.0], [315, 329, 12.25], [330, 344, 12.5], [345, 359, 12.75], [360, 809, 13.0], [810, 839, 12.75], [840, 869, 12.5], [870, 899, 12.25], [900, 929, 12.0], [930, 959, 11.75], [960, 989, 11.5], [990, 1019, 11.25]];
  const r = t.find(x => m >= x[0] && m <= x[1]); return r ? r[2] : 11.0;
};
export function dutyView(host) {
  const f = active(); const d = store.get('duty', { sectors: f ? 2 : 2 }); const now = Date.now();
  const rep = d.report || 0, base = d.rep ? fdpBase(d.rep) : 0, sec = Math.max(1, d.sectors || 2), maxH = d.custom ? d.custom : Math.max(9, base - 0.5 * Math.max(0, sec - 2)) + (d.ext ? 2 : 0), max = maxH * 3600e3;
  const end = rep + max, left = end - now;
  host.innerHTML = `<div class="page"><div class="pgtitle">FDPro — Flight duty period</div>
  <div class="card"><div class="grid g4"><div><div class="lbl">Report time (UTC)</div><input class="cell left" id="rp" placeholder="HH:MM" value="${rep ? hm(rep) : f ? hm(f.times.out - 3600e3) : ''}" data-kb="num"></div>
  <div><div class="lbl">Local time offset (h)</div><input class="cell left" id="of" value="${d.off ?? (f ? f.dep.tz : 0)}" inputmode="decimal" data-kb="num"></div>
  <div><div class="lbl">Number of sectors</div><input class="cell left" id="sc" value="${sec}" inputmode="numeric" data-kb="num"></div>
  <div><div class="lbl">Commander's discretion (+2h)</div><button class="tog ${d.ext ? 'on' : ''}" id="ex" style="margin-top:6px"></button></div></div>
  <div class="row" style="margin-top:12px"><button class="btn pri" id="sv">START / UPDATE</button><button class="btn" id="cl">CLEAR</button></div></div>
  ${rep ? `<div class="card"><div class="grid g4"><div><div class="lbl">Max FDP</div><div class="val" style="font-size:26px">${dur(max / 1000)}</div></div><div><div class="lbl">Elapsed</div><div class="val" style="font-size:26px">${dur(Math.max(0, now - rep) / 1000)}</div></div>
   <div><div class="lbl">Remaining</div><div class="val" style="font-size:26px;color:${left < 3600e3 ? 'var(--orange)' : 'var(--green)'}">${dur(Math.max(0, left) / 1000)}</div></div><div><div class="lbl">FDP ends</div><div class="val" style="font-size:26px">${hm(end)}Z</div></div></div>
   ${f ? `<div class="lbl">Planned block-in</div><div class="val">${hm(f.times.in)}Z ${f.times.in + 15 * 60e3 > end ? '<span style="color:var(--orange);font-weight:700"> — exceeds FDP (incl. 15 min post-flight)</span>' : '<span style="color:var(--green)"> — within FDP</span>'}</div>` : ''}</div>` : ''}
  <div class="muted" style="font-size:12.5px;line-height:1.6">Basic maximum FDP follows the EASA ORO.FTL.205 table for acclimatised crew (reduced 30 min per sector beyond two, floor 9 h). Indian DGCA limits differ — treat this as a planning aid for simulation, not an operational document.</div></div>`;
  $('#ex', host).onclick = e => { e.currentTarget.classList.toggle('on'); };
  $('#sv', host).onclick = () => { const m = $('#rp', host).value.match(/(\d{1,2}):?(\d{2})/); if (!m) { toast('Enter report time as HH:MM'); return; } const t = new Date(); t.setUTCHours(+m[1], +m[2], 0, 0); const off = num($('#of', host).value); const loc = ((+m[1] * 60 + +m[2]) + off * 60 + 1440) % 1440; store.set('duty', { report: t.getTime(), rep: loc, off, sectors: Math.max(1, num($('#sc', host).value) || 2), ext: $('#ex', host).classList.contains('on') }); dutyView(host); };
  $('#cl', host).onclick = () => { store.del('duty'); dutyView(host); };
}
export function fdproViewOld(host) {
  const f = active(); const d = store.get('duty', {}); const now = Date.now();
  const rep = d.report || 0, max = d.max || 13 * 3600e3;
  host.innerHTML = `<div class="page"><div class="pgtitle">FDPro — Duty time tracker</div>
  <div class="card"><div class="grid g3"><div><div class="lbl">Report time (UTC)</div><input class="cell left" id="rp" placeholder="HH:MM" value="${rep ? hm(rep) : ''}" data-kb="num"></div>
  <div><div class="lbl">Max FDP (hours)</div><input class="cell left" id="mx" value="${max / 3600e3}" inputmode="decimal" data-kb="num"></div>
  <div><div class="lbl">Sector STD</div><div class="val" style="margin-top:8px">${f ? hm(f.times.out) + 'Z' : '—'}</div></div></div>
  <div class="row" style="margin-top:12px"><button class="btn pri" id="sv">START / UPDATE</button><button class="btn" id="cl">CLEAR</button></div></div>
  ${rep ? `<div class="card"><div class="grid g3"><div><div class="lbl">Elapsed</div><div class="val" style="font-size:28px">${dur((now - rep) / 1000)}</div></div><div><div class="lbl">Remaining</div><div class="val" style="font-size:28px;color:${max - (now - rep) < 3600e3 ? 'var(--orange)' : 'var(--green)'}">${dur(Math.max(0, max - (now - rep)) / 1000)}</div></div>
  <div><div class="lbl">Expected landing</div><div class="val" style="font-size:28px">${f ? hm(f.times.in) + 'Z' : '—'}</div></div></div>
  ${f && f.times.in > rep + max ? `<div class="banner" style="margin-top:8px">${icon('warn')}Planned arrival exceeds your maximum FDP</div>` : ''}</div>` : ''}
  <div class="muted" style="font-size:12.5px">Simple tracker for your own duty limits — enter the maximum FDP that applies to you. It is not a regulatory FDP calculator.</div></div>`;
  $('#sv', host).onclick = () => { const m = $('#rp', host).value.match(/(\d{1,2}):?(\d{2})/); if (!m) { toast('Enter report time as HH:MM'); return; } const t = new Date(); t.setUTCHours(+m[1], +m[2], 0, 0); store.set('duty', { report: t.getTime(), max: num($('#mx', host).value) * 3600e3 || 13 * 3600e3 }); fdproView(host); };
  $('#cl', host).onclick = () => { store.del('duty'); fdproView(host); };
}
