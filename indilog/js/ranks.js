// Rank ladder. Thresholds are PLACEHOLDERS — edit them in Settings to match your VA's real rules.
export const DEFAULT_RANKS = [
  { name: 'Junior First Officer', hours: 0 },
  { name: 'First Officer', hours: 100 },
  { name: 'Senior First Officer', hours: 300 },
  { name: 'Captain', hours: 600 },
  { name: 'Senior Captain', hours: 1000 },
  { name: 'Line Training Captain', hours: 1500 },
];

export function rankProgress(totalHours, ranks) {
  const r = [...ranks].sort((a, b) => a.hours - b.hours);
  let idx = 0;
  r.forEach((x, i) => { if (totalHours >= x.hours) idx = i; });
  const cur = r[idx], next = r[idx + 1] || null;
  if (!next) return { cur, next: null, pct: 100, remaining: 0 };
  const span = next.hours - cur.hours;
  return { cur, next, pct: Math.max(0, Math.min(100, ((totalHours - cur.hours) / span) * 100)), remaining: Math.max(0, next.hours - totalHours) };
}
