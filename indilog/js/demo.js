// Sample sectors so the app is usable before VAMSYS is connected. Clearly labelled DEMO in the UI.
const R = [
  ['VIDP','VABB','A320','VT-IFA',148,1150],['VABB','VIDP','A320','VT-IFA',142,1150],
  ['VIDP','VOBL',null,'VT-ILB',178,1500],['VOBL','VIDP','A321','VT-ILB',182,1500],
  ['VABB','VOCI','A320','VT-IMC',118,720],['VOCI','VOBL','A320','VT-IMC',62,300],
  ['VOBL','VECC','A321','VT-ILD',140,970],['VECC','VOBL','A321','VT-ILD',138,970],
  ['VIDP','VEGT','A320','VT-IFK',125,820],['VEGT','VIDP','A320','VT-IFK',129,820],
  ['VOBL','VAAH','A320','VT-IJB',105,720],['VAAH','VOBL','A320','VT-IJB',108,720],
];
export function demoFlights(seed0 = 7, count = 36, prefix = 'demo') {
  let seed = seed0; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const out = []; const now = Date.now();
  for (let i = 0; i < count; i++) {
    const [dep, arr, ac, reg, air, dist] = R[i % R.length];
    const day = new Date(now - (count - i) * 2.2 * 864e5); day.setUTCHours(2 + Math.floor(rnd() * 16), Math.floor(rnd() * 60), 0, 0);
    const outT = day.getTime();
    const off = outT + (12 + Math.floor(rnd() * 10)) * 60e3;
    const a = air + Math.floor(rnd() * 14 - 6);
    const on = off + a * 60e3;
    const inn = on + (6 + Math.floor(rnd() * 8)) * 60e3;
    out.push({ id: prefix + i, date: new Date(outT).toISOString().slice(0, 10), flightNo: '6E' + (200 + Math.floor(rnd() * 900)),
      dep, arr, aircraft: ac || 'A320', reg, out: new Date(outT).toISOString(), off: new Date(off).toISOString(), on: new Date(on).toISOString(), in: new Date(inn).toISOString(),
      landingRate: -Math.round(90 + rnd() * rnd() * 620), distNm: dist, fuelKg: Math.round(dist * 3.1 + 600), flap: rnd() < 0.6 ? 'F3' : 'FULL', oetOut: rnd() < 0.5, oetIn: rnd() < 0.65, source: 'demo' });
  }
  return out;
}
