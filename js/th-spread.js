// Overview "TH Spread" mini chart: real member counts per Town Hall.
// Bars are scaled to the largest count but never drawn below MIN_BAR_PCT,
// so a TH held by a single member still reads as a bar.
export const MIN_BAR_PCT = 12;
export function thSpread(members = []) {
    const count = {};
    for (const m of members) { const t = Number(m.townHallLevel); if (t > 0) count[t] = (count[t] || 0) + 1; }
    const max = Math.max(1, ...Object.values(count));
    return Object.entries(count).map(([th, c]) => ({ th: Number(th), count: c, pct: Math.max(MIN_BAR_PCT, Math.round(c / max * 100)) }))
        .sort((a, b) => a.th - b.th);
}
