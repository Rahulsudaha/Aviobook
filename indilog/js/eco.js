// Per-event savings taken from the IndiGo "Every Kilo Counts" slides (OET and Flaps 3). These are the slides' "up to" estimates, not measured values.
export const ECO = {
  flaps3: { fuel: 10, co2: 31 },
  oetOut: { fuel: 12, co2: 36, min: 2 },
  oetIn: { fuel: 18, co2: 54, min: 3 },
  treesPerOet: 2,
  inrPerKg: 6210000 / 54000, // slide: 54,000 kg/day ≈ ₹62,10,000/day
};
export const ecoOf = (f, over) => { const o = (over || {})[f.id] || {}; return { flap: o.flap ?? f.flap ?? null, oetOut: o.oetOut ?? f.oetOut ?? null, oetIn: o.oetIn ?? f.oetIn ?? null }; };
export function ecoTotals(fl, over, factor = 3.16) {
  const t = { n: fl.length, f3: 0, full: 0, flapUnset: 0, oetOut: 0, oetIn: 0, oetUnset: 0, fuel: 0, co2: 0, trees: 0, fuelUsed: 0, co2Emitted: 0, byMonth: {} };
  fl.forEach(f => {
    const e = ecoOf(f, over); let fuel = 0, co2 = 0;
    if (e.flap === 'F3') { t.f3++; fuel += ECO.flaps3.fuel; co2 += ECO.flaps3.co2; } else if (e.flap === 'FULL') t.full++; else t.flapUnset++;
    if (e.oetOut) { t.oetOut++; fuel += ECO.oetOut.fuel; co2 += ECO.oetOut.co2; }
    if (e.oetIn) { t.oetIn++; fuel += ECO.oetIn.fuel; co2 += ECO.oetIn.co2; }
    if (e.oetOut == null || e.oetIn == null) t.oetUnset++;
    t.fuel += fuel; t.co2 += co2; t.fuelUsed += f.fuelKg || 0;
    const m = (f.out || f.date || '').slice(0, 7); if (m) t.byMonth[m] = (t.byMonth[m] || 0) + fuel;
  });
  t.trees = (t.oetOut + t.oetIn) * ECO.treesPerOet; t.co2Emitted = t.fuelUsed * factor; t.inr = t.fuel * ECO.inrPerKg;
  return t;
}
