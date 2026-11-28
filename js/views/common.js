import { $, icon, modal, esc, toast } from '../util.js';
import { S, ud, save } from '../state.js';

export const noFlight = () => `<div class="empty">${icon('plane')}<br><br>No active flight.<br>Go to the <b>Flight</b> tab and tap <b>ADD FLIGHTS</b> to fetch your SimBrief OFP.<br><br><button class="btn pri" onclick="__go('flight')">OPEN FLIGHT LIST</button></div>`;

const MON = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const stampTxt = ms => { const d = new Date(ms); return `${MON[d.getUTCMonth()]} ${String(d.getUTCDate()).padStart(2, '0')}, ${d.getUTCFullYear()} - ${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`; };
const newId = () => (crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => (Math.random() * 16 | 0).toString(16))).toUpperCase();
// Blue "RELEASED" bar until the pilot accepts the release; green "ACCEPTED ON … / SUBMISSION ID" bar only after that.
export function ofpBanner(f) {
  const rls = `OFP RLS ${esc(f.seq || f.id.slice(-5))} ${String(new Date(f.generated).getUTCHours()).padStart(2, '0')}${String(new Date(f.generated).getUTCMinutes()).padStart(2, '0')}Z`;
  const u = ud();
  if (u.accepted) { if (!u.subId || !/-/.test(u.subId)) { u.subId = newId(); save(); } return `<div class="green-b"><span class="ck">${icon('check')}</span><span class="tx">${rls} ACCEPTED ON ${stampTxt(u.accepted)}</span><span class="id">SUBMISSION ID: ${esc(u.subId)}</span></div>`; }
  return `<div class="banner info">${icon('info')}<span>${rls} RELEASED</span></div>`;
}
export const acceptedStamp = stampTxt;

// Handwritten signature pad (FIT FOR DUTY) — like the Aviobook certification dialog
export function signDialog(done) {
  const m = modal(`<h3>Please Provide Signature</h3>
    <p>I certify my licenses, ratings, training &amp; recency are valid. I confirm a self-briefing including ATS &amp; WX. I have read all current notices &amp; manuals.<br>SIGNATURE, LICENSE NO &amp; MED PG NO. (1ST SECTOR ONLY)</p>
    <div class="lbl" style="margin-top:10px">HANDWRITTEN SIGNATURE</div>
    <div class="sigpad"><canvas id="sg"></canvas><button class="er" id="er">${icon('eraser')}</button></div>
    <div class="acts"><button class="btn" id="cn">CANCEL</button><button class="btn pri" id="ok">SIGN</button></div>`, 'sticky');
  const cv = $('#sg', m.el), r = cv.getBoundingClientRect(), dpr = devicePixelRatio || 1;
  cv.width = r.width * dpr; cv.height = r.height * dpr; const c = cv.getContext('2d'); c.scale(dpr, dpr); c.strokeStyle = '#fff'; c.lineWidth = 2.6; c.lineCap = c.lineJoin = 'round';
  let d = false, any = false, lx = 0, ly = 0;
  const pos = e => { const b = cv.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
  cv.onpointerdown = e => { d = true; cv.setPointerCapture(e.pointerId); [lx, ly] = pos(e); c.beginPath(); c.moveTo(lx, ly); c.lineTo(lx + .1, ly + .1); c.stroke(); };
  cv.onpointermove = e => { if (!d) return; const [x, y] = pos(e); c.beginPath(); c.moveTo(lx, ly); c.lineTo(x, y); c.stroke(); lx = x; ly = y; any = true; };
  cv.onpointerup = () => d = false;
  $('#er', m.el).onclick = () => { c.clearRect(0, 0, r.width, r.height); any = false; };
  $('#cn', m.el).onclick = m.close;
  $('#ok', m.el).onclick = () => { if (!any) { toast('Please sign first'); return; } ud().signed = { at: Date.now(), img: cv.toDataURL('image/png') }; save(); m.close(); toast('Signed — fit for duty'); done?.(); };
}
