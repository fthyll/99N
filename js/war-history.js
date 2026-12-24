/**
 * Wars tab pure logic: result/type derivation, overview metrics, search and
 * sort. No DOM — render-war.js and app.js consume these, war-history.test.mjs
 * pins them.
 */
import { parseCoCDate } from './constants.js';

// The warlog's own verdict wins when present (a CWL season row sums stars over
// seven rounds, so the star rule misreads it). Else stars, then destruction.
// Only an API-archived war ('warEnded') has a result. KPI strip and the result
// filter in app.js call this too.
const API_RESULT = { win: 'victory', lose: 'loss', tie: 'draw' };
export function warResult(w) {
    if (w?.state !== 'warEnded') return null;
    if (API_RESULT[w.result]) return API_RESULT[w.result];
    const cs = w.clan?.stars || 0, os = w.opponent?.stars || 0;
    if (cs !== os) return cs > os ? 'victory' : 'loss';
    const cd = w.clan?.destructionPercentage || 0, od = w.opponent?.destructionPercentage || 0;
    if (cd !== od) return cd > od ? 'victory' : 'loss';
    return 'draw';
}

// CWL is the only war with one attack per member. Friendly wars are not
// distinguishable in /currentwar or /warlog, so they read as regular.
export const warType = (w) => (w?.attacksPerMember === 1 ? 'cwl' : 'regular');

export function warOverview(wars) {
    const decided = wars.filter(w => warResult(w) !== null);
    const count = (r) => decided.filter(w => warResult(w) === r).length;
    const wins = count('victory');
    return {
        total: wars.length,
        decided: decided.length,
        wins,
        losses: count('loss'),
        draws: count('draw'),
        winRate: decided.length ? Math.round((wins / decided.length) * 100) : null,
        stars: decided.reduce((s, w) => s + (w.clan?.stars || 0), 0),
        cwl: decided.filter(w => warType(w) === 'cwl').length,
    };
}

export function matchesWarQuery(w, query) {
    const q = String(query || '').trim().toLowerCase();
    if (!q) return true;
    return [w.opponent?.name, w.opponent?.tag].some(v => String(v || '').toLowerCase().includes(q));
}

// Live wars stay pinned on top (existing behaviour), then the chosen order.
export function sortWars(wars, key = 'newest', now = new Date()) {
    const live = (w) => (now < parseCoCDate(w.endTime) ? 1 : 0);
    const cmp = {
        oldest: (a, b) => a.startTime.localeCompare(b.startTime),
        stars: (a, b) => (b.clan?.stars || 0) - (a.clan?.stars || 0),
        margin: (a, b) => ((b.clan?.stars || 0) - (b.opponent?.stars || 0)) - ((a.clan?.stars || 0) - (a.opponent?.stars || 0)),
    }[key];
    const byDate = (a, b) => b.startTime.localeCompare(a.startTime);
    // CWL season totals (summed over ~7 wars) would outrank every single war.
    const season = (w) => (w.summaryOnly && w.attacksPerMember === 1 ? 1 : 0);
    return [...wars].sort((a, b) => {
        if ((key === 'stars' || key === 'margin') && season(a) !== season(b)) return season(a) - season(b);
        if (key !== 'stars' && key !== 'margin' && live(a) !== live(b)) return live(b) - live(a);
        return (cmp ? cmp(a, b) : 0) || byDate(a, b);
    });
}
