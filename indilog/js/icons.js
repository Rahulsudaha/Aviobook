const p = d => `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
export const I = {
  home: p('<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>'),
  book: p('<path d="M4 4h12a4 4 0 014 4v12H8a4 4 0 01-4-4z"/><path d="M8 8h8M8 12h8"/>'),
  chart: p('<path d="M4 20V10M10 20V4M16 20v-8M22 20H2"/>'),
  leaf: p('<path d="M5 19c0-8 5-14 15-14 0 9-5 15-13 15"/><path d="M5 19c3-5 6-8 10-10"/>'),
  shield: p('<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/>'),
  plus: p('<path d="M12 5v14M5 12h14"/>'),
  trash: p('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>'),
  gear: p('<circle cx="12" cy="12" r="3"/><path d="M19 12a7 7 0 00-.1-1.2l2-1.5-2-3.4-2.3.9a7 7 0 00-2-1.2L14 3h-4l-.6 2.6a7 7 0 00-2 1.2l-2.3-.9-2 3.4 2 1.5A7 7 0 005 12c0 .4 0 .8.1 1.2l-2 1.5 2 3.4 2.3-.9a7 7 0 002 1.2L10 21h4l.6-2.6a7 7 0 002-1.2l2.3.9 2-3.4-2-1.5c.1-.4.1-.8.1-1.2z"/>'),
  plane: p('<path d="M10.5 13.5L3 11l1-2 8 1 5-6a2 2 0 013 3l-6 5 1 8-2 1-2.5-7.5z"/>'),
  sync: p('<path d="M20 11a8 8 0 00-14.5-3.5M4 4v4h4M4 13a8 8 0 0014.5 3.5M20 20v-4h-4"/>'),
  search: p('<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>'),
  x: p('<path d="M6 6l12 12M18 6L6 18"/>'),
  left: p('<path d="M15 5l-7 7 7 7"/>'), right: p('<path d="M9 5l7 7-7 7"/>'),
  down: p('<path d="M6 9l6 6 6-6"/>'), dl: p('<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>'),
  check: p('<path d="M5 12l5 5 9-10"/>'), lock: p('<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 018 0v3"/>'),
};
