import { $, $$, icon, esc, toast } from '../util.js';
import { S, save, active } from '../state.js';
import { settingsView } from './login.js';

export function profileView(host, ctx) {
  const p = S.profile;
  host.innerHTML = `<div class="page"><div class="pgtitle">Profile</div>
  <div class="card"><div style="display:flex;gap:18px;align-items:center"><div style="width:76px;height:76px;border-radius:50%;background:#35729a;display:grid;place-items:center">${icon('profile')}</div><div><div style="font-size:22px;font-weight:600">${esc(p.name || p.pilotId || 'Pilot')}</div><div class="muted">${esc(p.rank)} · ${esc(p.pilotId)}</div></div></div></div>
  <div class="card"><div class="fld"><label>Full name</label><input type="text" id="nm" value="${esc(p.name)}" data-kb="std"></div>
  <div class="fld"><label>Rank</label><select id="rk">${['Captain', 'First Officer', 'Second Officer', 'Cadet'].map(r => `<option ${r === p.rank ? 'selected' : ''}>${r}</option>`).join('')}</select></div>
  <div class="fld"><label>SimBrief username</label><input type="text" id="sb" value="${esc(p.simbrief)}" autocapitalize="none" data-kb="std"></div>
  <div class="fld"><label>VATSIM CID (for live position on the Globe)</label><input type="text" id="cid" value="${esc(p.cid)}" data-kb="num"></div>
  <div class="row"><button class="btn pri" id="sv">${icon('check')}SAVE</button><button class="btn" id="st">${icon('sliders')}SETTINGS</button><button class="btn" id="lo">${icon('logout')}SIGN OUT</button></div></div>
  <div class="muted" style="font-size:12.5px">Data is stored on this device only (browser storage). Use Settings → Clear all data to wipe it.</div></div>`;
  $('#sv', host).onclick = () => { p.name = $('#nm', host).value.trim(); p.rank = $('#rk', host).value; p.simbrief = $('#sb', host).value.trim(); p.cid = $('#cid', host).value.trim(); save(); toast('Profile saved'); ctx.redraw(); };
  $('#st', host).onclick = () => settingsView(ctx.redraw);
  $('#lo', host).onclick = () => { S.session = null; save(); location.reload(); };
}
