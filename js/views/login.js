import { $, icon, esc, toast, store } from '../util.js';
import { S, save, emit } from '../state.js';

async function sha(s) { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''); }

export function loginView(root, done) {
  const t1 = esc(S.cfg?.title || '6E VIRTUAL'), t2 = esc(S.cfg?.subtitle || 'EFB');
  root.innerHTML = `<div class="login" id="lg">
    <img class="logo" id="lgo" alt="" src="img/logo.png" onerror="this.onerror=null;this.src='img/logo.svg';this.onerror=function(){this.style.visibility='hidden'}">
    <div class="ttl"><div class="t1">${t1.split('').join(' ')}</div><div class="t2">${t2.split('').join(' ')}</div></div>
    <div class="box">
      <label for="u">Username</label><input id="u" type="text" autocomplete="username" autocapitalize="none" spellcheck="false" data-kb="std" value="${esc(S.profile.pilotId || '')}">
      <label for="p">Password</label><input id="p" type="password" autocomplete="current-password" data-kb="std">
      <div class="err" id="err"></div>
      <button class="btn pri" id="go">SIGN IN</button>
    </div>
    <div class="foot">${esc(S.cfg?.footer || 'EFB 1.0.0')}<br>© 2026 ${esc(S.cfg?.title || '6E VIRTUAL')}</div>
    <button class="gear" id="gear">${icon('sliders')}</button></div>`;
  const bg = new Image(); bg.onload = () => { $('#lg').style.backgroundImage = 'linear-gradient(#0e3a58cc,#0e3a58cc),url(img/login-bg.jpg)'; $('#lg').style.backgroundSize = 'cover'; $('#lg').style.backgroundPosition = 'center'; }; bg.src = 'img/login-bg.jpg';
  const submit = async () => {
    const u = $('#u').value.trim(), p = $('#p').value; const err = $('#err');
    if (!u) { err.textContent = 'Enter your username'; return; }
    if (S.pilots) {
      const h = await sha(u.toLowerCase() + ':' + p);
      const m = S.pilots.find(x => x.id.toLowerCase() === u.toLowerCase() && x.sha256 === h);
      if (!m) { err.textContent = 'Invalid username or password'; return; }
      S.profile.name = m.name || S.profile.name; S.profile.rank = m.rank || S.profile.rank; if (m.simbrief) S.profile.simbrief = m.simbrief; if (m.cid) S.profile.cid = m.cid;
    }
    S.profile.pilotId = u; S.session = { user: u, at: Date.now() }; save(); done();
  };
  $('#go').onclick = submit; $('#p').onkeydown = e => { if (e.key === 'Enter') submit(); }; $('#u').onkeydown = e => { if (e.key === 'Enter') $('#p').focus(); };
  $('#gear').onclick = () => settingsView(() => { });
}

export function settingsView(done) {
  const w = document.createElement('div'); w.className = 'setpg';
  let id = store.get('deviceId', null); if (!id) { id = String(Math.floor(100000 + Math.random() * 900000)); store.set('deviceId', id); }
  const st = S.settings;
  const render = () => {
    w.innerHTML = `<div class="hd">SETTINGS<button class="ok" id="ok">${icon('check')}</button></div>
    <div class="bd">
      <div class="toolrow"><button class="btn" id="clr">${icon('trash')}CLEAR ALL<br>DATA</button></div>
      <div class="fld"><label>Device ID</label><input type="text" value="${id}" readonly></div>
      <div class="fld"><label>SimBrief username</label><input type="text" id="sb" value="${esc(S.profile.simbrief)}" autocapitalize="none" data-kb="std"><div class="hint">Your latest SimBrief OFP is fetched with this username (or the numeric Pilot ID below).</div></div>
      <div class="fld"><label>SimBrief Pilot ID (optional)</label><input type="text" id="sbid" value="${esc(S.profile.simbriefId)}" data-kb="std"></div>
      <div class="fld"><label>Airline IATA prefix (flight number)</label><input type="text" id="iata" value="${esc(S.profile.airlineIata)}" maxlength="3" data-kb="std"></div>
      <div class="fld"><label>Final submit webhook (Discord / VA backend, optional)</label><input type="url" id="wh" value="${esc(st.webhook)}" placeholder="https://…" data-kb="std"></div>
      <div class="fld"><label>Dispatcher name</label><input type="text" id="dn" value="${esc(st.dispName)}" data-kb="std"></div>
      <div class="fld"><label>Dispatch telephone</label><input type="text" id="dt" value="${esc(st.dispTel)}" data-kb="std"></div>
      <div class="fld"><label>Use EFB keyboard (auto = touch devices only)</label>
        <select id="kb"><option value="auto">Auto</option><option value="on">Always on</option><option value="off">Off (system keyboard)</option></select></div>
      <div class="fld"><label>Live weather &amp; ATIS (aviationweather.gov / VATSIM)</label><button class="tog ${st.liveWx ? 'on' : ''}" id="lw"></button></div>
      <div class="fld"><label>Auto refresh every 5 minutes</label><button class="tog ${st.autoRefresh ? 'on' : ''}" id="ar"></button></div>
      <div class="fld"><label>Version</label><div class="muted">6E Virtual EFB 1.0.0 — independent flight-simulation project</div></div>
      <div class="fld"><label>Notice</label><div class="muted">For flight simulation use only. Not affiliated with any airline or EFB vendor. Not for real-world navigation.</div></div>
    </div>`;
    $('#kb', w).value = st.kbd;
    $('#lw', w).onclick = e => { e.currentTarget.classList.toggle('on'); };
    $('#ar', w).onclick = e => { e.currentTarget.classList.toggle('on'); };
    $('#clr', w).onclick = () => { if (confirm('Clear ALL local data (flights, logs, notes, settings) on this device?')) { store.clear(); location.reload(); } };
    $('#ok', w).onclick = () => {
      S.profile.simbrief = $('#sb', w).value.trim(); S.profile.simbriefId = $('#sbid', w).value.trim(); S.profile.airlineIata = ($('#iata', w).value.trim() || '6E').toUpperCase();
      st.webhook = $('#wh', w).value.trim(); st.dispName = $('#dn', w).value.trim(); st.dispTel = $('#dt', w).value.trim(); st.kbd = $('#kb', w).value;
      st.liveWx = $('#lw', w).classList.contains('on'); st.autoRefresh = $('#ar', w).classList.contains('on');
      save(); w.remove(); document.getElementById('kb-root').innerHTML = ''; toast('Settings saved'); done?.(); emit();
    };
    import('../keyboard.js').then(k => k.attachKeyboard(w));
  };
  document.body.appendChild(w); render();
}
