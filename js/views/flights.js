import { $, $$, icon, esc, hm, dm, dowDM, hmin, modal, toast, dmy } from '../util.js';
import { S, active, save, emit, syncSimbrief, loadDemo, loadBrief, addFlightFromRaw, removeFlight, refreshWx } from '../state.js';
import { settingsView } from './login.js';
const flightCard = (f, utc, prev) => {
  const t = f.times, o = utc ? 0 : f.dep.tz, oa = utc ? 0 : f.arr.tz, sel = f.id === S.activeId;
  const delay = Math.round((t.eOut - t.out) / 60000), cls = delay > 15 ? 'd' : delay < -15 ? 'e' : '';
  const gap = prev && prev.arr.icao === f.dep.icao ? t.out - prev.times.in : 0;
  const gh = Math.floor(gap / 3600e3), gm = Math.round(gap % 3600e3 / 60000);
  const tr = gap > 0 && gap < 86400e3 ? `<div class="turn2">${icon('clock')}<span>TURNAROUND TIME</span><b>${gh ? gh + 'HR ' : ''}${gm}MIN</b></div>` : '';
  const rls = `OFP RLS ${esc(f.seq || f.id.slice(-5))} ${hm(f.generated).replace(':', '')}Z`;
  const dur = hmin(t.ete).replace('h', 'HR ').replace('min', 'MIN').toUpperCase();
  const gc = cls === 'd' ? 'o' : 'g';
  if (!sel) return tr + `<div class="fl2 c" data-id="${f.id}"><div class="n"><b>${esc(f.flight)} - ${esc(f.reg)}</b><small>${rls}</small></div>
    <div class="cm"><div class="ic">${esc(f.dep.icao)}<br>${esc(f.dep.iata)}</div><span>${hm(t.out, o)}</span><div class="ln"><i></i>${icon('plane')}</div><span>${hm(t.in, oa)}</span><div class="ic">${esc(f.arr.icao)}<br>${esc(f.arr.iata)}</div></div>
    <button class="sq2 g" data-rf="${f.id}">${icon('refresh')}</button></div>`;
  return tr + `<div class="fl2 sel" data-id="${f.id}">
    <div class="t"><div class="n"><b>${esc(f.flight)} - ${esc(f.reg)}</b><small>${rls}</small></div>
      <span class="pill ${cls}">${cls === 'd' ? 'DELAYED' : cls === 'e' ? 'EARLY' : 'ON TIME'}</span><div class="acts2"><button class="sq2 g" data-rf="${f.id}">${icon('refresh')}</button></div></div>
    <div class="b"><div class="ap">${esc(f.dep.icao)} - ${esc(f.dep.iata)}</div>
      <div class="mid"><div class="t2">${hm(t.out, o)}<small class="${gc}">${hm(t.eOut, o)}</small></div>
        <div class="tline"><i></i><span>${icon('plane')}</span><i></i><em>${dur}</em></div>
        <div class="t2">${hm(t.in, oa)}<small class="${gc}">${hm(t.eIn, oa)}</small></div></div>
      <div class="ap rt">${esc(f.arr.iata)} - ${esc(f.arr.icao)}</div></div></div>`;
};

export function flightsView(host, ctx) {
  if (S.prevOpen) return previous(host, ctx);
  const utc = S.settings.utc, now = Date.now();
  const list = S.flights.filter(f => f.times.in > now - 12 * 3600e3 || f.id === S.activeId);
  const render = () => {
    let last = '', html = '';
    list.forEach((f, i) => {
      const day = dowDM(f.times.out, utc ? 0 : f.dep.tz).toUpperCase(); if (day !== last) { html += `<div class="daylbl">${day}</div>`; last = day; }
      html += flightCard(f, utc, list[i - 1]);
    });
    host.innerHTML = `<div class="page"><div class="hdr-row" style="justify-content:flex-end"><div class="seg segs" id="tz"><button data-u="1" class="${utc ? 'on' : ''}">UTC</button><button data-u="0" class="${utc ? '' : 'on'}">LT</button></div>
      <button class="btn o sq" id="pv" title="Previous flights">${icon('updown')}</button><button class="btn o sq" id="st" title="Settings">${icon('sliders')}</button><button class="btn o add2" id="add">${icon('plus')}<span>ADD<br>FLIGHTS</span></button></div>
      ${html || `<div class="empty-msg">No upcoming flights or flights from the last 48 hours. Earlier flights are under the clock button — previous flights.<br><br>Tap <b>ADD FLIGHTS</b> to fetch your SimBrief OFP.</div>`}</div>`;
    $$('.fl2', host).forEach(c => c.onclick = e => { if (e.target.closest('[data-rf]')) return; if (c.dataset.id !== S.activeId && !e.target.closest('[data-open]')) { S.activeId = c.dataset.id; save(); emit(); render(); ctx.redraw(); return; } S.activeId = c.dataset.id; save(); emit(); window.__go('briefing', 'overview'); });
    $$('[data-rf]', host).forEach(b => b.onclick = async e => { e.stopPropagation(); b.querySelector('svg').classList.add('spin'); try { await syncSimbrief(); await refreshWx(); } catch (err) { toast(err.message); } ctx.redraw(); });
    $$('#tz button', host).forEach(b => b.onclick = () => { S.settings.utc = b.dataset.u === '1'; save(); ctx.redraw(); });
    $('#add', host).onclick = () => addDialog(ctx);
    $('#pv', host).onclick = () => { S.prevOpen = true; ctx.redraw(); };
    $('#st', host).onclick = () => settingsView(ctx.redraw);
  };
  render();
}

function previous(host, ctx) {
  const utc = S.settings.utc; let range = S.prevRange || 'all', q = (S.prevQ || '').toLowerCase(); const now = Date.now();
  const days = { today: 1, '7': 7, '14': 14, all: 9999 }[range];
  const list = S.flights.filter(f => f.times.in < now - 12 * 3600e3 && now - f.times.in < days * 86400e3 && (!q || (f.flight + f.dep.icao + f.arr.icao + f.reg).toLowerCase().includes(q))).reverse();
  let last = '', html = '';
  list.forEach(f => { const day = dowDM(f.times.out, utc ? 0 : f.dep.tz).toUpperCase(); if (day !== last) { html += `<div class="daylbl">${day}</div>`; last = day; } html += flightCard(f, utc).replace(/^<div class="turn2".*?<\/div>/, ''); });
  host.innerHTML = `<div class="page"><div class="hdr-row"><button class="btn o sq" id="bk">${icon('back')}</button><div class="pg-title" style="margin:0">Previous flights</div><span class="sp"></span>
    <div class="seg" style="border-width:1px"><button data-u="1" class="${utc ? 'on' : ''}" style="padding:7px 14px;font-size:11px;min-height:34px">UTC</button><button data-u="0" class="${utc ? '' : 'on'}" style="padding:7px 14px;font-size:11px;min-height:34px">LT</button></div></div>
    <div class="search2"><div class="in"><input id="q" placeholder="Flight, airport or registration" value="${esc(S.prevQ || '')}" data-kb="std"></div>
      <div class="seg" id="rg" style="border-width:1px">${[['today', 'TODAY'], ['7', '7 DAYS'], ['14', '14 DAYS'], ['all', 'ALL']].map(([k, l]) => `<button data-r="${k}" class="${range === k ? 'on' : ''}" style="padding:7px 12px;font-size:10px;min-height:34px">${l}</button>`).join('')}</div></div>
    ${html || '<div class="empty-msg">No previous flights.</div>'}<div class="hint-u" style="margin-top:14px">Flights are kept for one month after submission. A flight that is not submitted within 48 hours is delayed.</div></div>`;
  $('#bk', host).onclick = () => { S.prevOpen = false; ctx.redraw(); };
  $('#q', host).oninput = e => { S.prevQ = e.target.value; const p = e.target.selectionStart; previous(host, ctx); const i = $('#q', host); i.focus(); i.setSelectionRange(p, p); };
  $$('#rg button', host).forEach(b => b.onclick = () => { S.prevRange = b.dataset.r; previous(host, ctx); });
  $$('.seg button[data-u]', host).forEach(b => b.onclick = () => { S.settings.utc = b.dataset.u === '1'; save(); previous(host, ctx); });
  $$('.fl2', host).forEach(c => c.onclick = () => { S.activeId = c.dataset.id; S.prevOpen = false; save(); emit(); window.__go('briefing', 'overview'); });
}

function addDialog(ctx) {
  const m = modal(`<h3>Add flights</h3>
    <p style="font-weight:400">Fetch the latest OFP from SimBrief for <b>${esc(S.profile.simbrief || S.profile.simbriefId || 'your account')}</b>, paste an OFP JSON, or try the demo flight.</p>
    <div class="acts" style="flex-direction:column;align-items:stretch">
      <button class="btn pri" id="a-sb">${icon('refresh')}FETCH LATEST SIMBRIEF OFP</button>
      <button class="btn" id="a-js">${icon('copy')}PASTE / IMPORT OFP JSON</button>
      <button class="btn" id="a-demo">${icon('plane')}LOAD DEMO FLIGHT</button><button class="btn" id="a-brief">${icon('plane')}LOAD IGO6922 BRIEF</button></div>
    <div id="a-ex" class="hidden" style="margin-top:14px"><div class="fld"><textarea id="a-ta" data-kb="std" placeholder="Paste the SimBrief JSON here"></textarea></div>
      <div class="acts"><button class="btn" id="a-file">CHOOSE FILE</button><button class="btn pri" id="a-go">IMPORT</button></div><input type="file" id="a-f" accept=".json,application/json" class="hidden"></div>`);
  const el = m.el;
  const fin = f => { m.close(); ctx.redraw(); refreshWx().then(ctx.redraw); };
  $('#a-sb', el).onclick = async () => {
    if (!S.profile.simbrief && !S.profile.simbriefId) { m.close(); settingsView(ctx.redraw); toast('Enter your SimBrief username first'); return; }
    $('#a-sb', el).textContent = 'FETCHING…'; try { fin(await syncSimbrief()); } catch (e) { m.close(); toast('SimBrief: ' + e.message, 4500); }
  };
  $('#a-demo', el).onclick = () => fin(loadDemo());
  $('#a-brief', el).onclick = async () => { try { fin(await loadBrief()); } catch (e) { toast('Brief: ' + e.message); } };
  $('#a-js', el).onclick = () => $('#a-ex', el).classList.toggle('hidden');
  $('#a-file', el).onclick = () => $('#a-f', el).click();
  $('#a-f', el).onchange = async e => { const t = await e.target.files[0]?.text(); if (t) $('#a-ta', el).value = t; };
  $('#a-go', el).onclick = () => { try { fin(addFlightFromRaw(JSON.parse($('#a-ta', el).value))); } catch (e) { toast('Import failed: ' + e.message, 4500); } };
}
