/**
 * API Service Module
 * Handles all data fetching with cache-busting and index-aware fallback logic.
 */

// Live mode: the Cloudflare Worker in worker/ proxies the CoC API so the token stays
// server-side (see worker/README.md). Unreachable Worker or non-200 -> snapshot fallback.
export const API_BASE = (typeof globalThis !== 'undefined' && globalThis.API_BASE)
    || 'https://ninety9n-live.m-fatihyumna20.workers.dev/api';

/** URL of a live Worker route. `seg` is URL-encoded (player tags start with #). */
export function liveUrl(route, seg) {
    return `${API_BASE}/${route}${seg === undefined ? '' : `/${encodeURIComponent(seg)}`}`;
}

/** Live JSON or null; any failure (network, non-200, bad JSON) returns null. */
export async function fetchLive(route, seg) {
    try {
        const res = await fetch(liveUrl(route, seg), { cache: 'no-store' });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return await res.json();
    } catch (e) {
        console.warn(`Live ${route} unavailable, using snapshot.`, e);
        return null;
    }
}

export const fetchLivePlayer = tag => fetchLive('player', tag);

/** Live history JSON or null; the caller supplies the legacy static fallback. */
export async function fetchHistory(route) {
    try {
        const res = await fetch(`${API_BASE}/history/${route}`, { cache: 'no-store' });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const body = await res.json();
        if (body && body.error) throw new Error(body.error);
        return body;
    } catch (e) {
        console.warn(`Live history ${route} unavailable, using snapshot.`, e);
        return null;
    }
}

/** Lightweight change fingerprint for D1 history; null when unavailable. */
export const fetchHistoryUpdates = () => fetchHistory('updates');

const historyOrSnapshot = async (route, path, valid = value => value !== null && value !== undefined) => {
    const live = await fetchHistory(route);
    if (valid(live)) return live;
    return fetchData(path);
};

/**
 * Generic fetcher with cache-busting
 */
export async function fetchData(path) {
    const res = await fetch(`${path}?t=${Date.now()}`);
    if (!res.ok) throw new Error(`Failed to fetch ${path}`);
    return await res.json();
}

/**
 * Fetches the latest clan data: live Worker first, then the newest snapshot in the index.
 */
export async function fetchClanData() {
    const live = await fetchLive('clan');
    if (live && live.name) return live;
    const index = await fetchData('data/clan_stats_index.json');
    if (!index || index.length === 0) throw new Error("Clan index is empty");
    
    for (const filename of index) {
        try {
            return await fetchData(`data/clan_stats/${filename}`);
        } catch (e) {
            console.warn(`Could not load indexed file: ${filename}, trying next...`);
        }
    }
    throw new Error("No available clan data files found in index.");
}

export async function fetchMembersIndex() {
    return await historyOrSnapshot('members/index', 'data/clan_stats_index.json', Array.isArray);
}

export async function fetchHistoricalMembers(filename) {
    const key = encodeURIComponent(filename);
    return await historyOrSnapshot(`members/${key}`, `data/clan_stats/${filename}`, body => body && typeof body === 'object' && !Array.isArray(body));
}

export async function fetchWarIndex() {
    return await historyOrSnapshot('war/index', 'data/war_stats_index.json', Array.isArray);
}

export async function fetchWarData(filename) {
    const key = encodeURIComponent(filename);
    return await historyOrSnapshot(`war/${key}`, `data/war_stats/${filename}`, body => body && typeof body === 'object' && !Array.isArray(body));
}

export async function fetchRaidIndex() {
    return await historyOrSnapshot('raids/index', 'data/raid_stats_index.json', Array.isArray);
}

export async function fetchRaidData(filename) {
    const key = encodeURIComponent(filename);
    return await historyOrSnapshot(`raids/${key}`, `data/raid_stats/${filename}`, body => body && typeof body === 'object' && !Array.isArray(body));
}

// New sources are strictly optional: an absent file means an older archive,
// not a broken dashboard. Callers must handle null.
export async function fetchWarLog() {
    try {
        const live = await fetchHistory('warlog');
        if (live && Array.isArray(live.items)) return live;
        return await fetchData('data/warlog_stats/warlog.json');
    } catch (e) { console.warn('No war log available.', e); return null; }
}

// Fetch a specific dated player snapshot (players_YYYYMMDD.json). Falls back
// to the newest snapshot only when `filename` is omitted; a named snapshot
// that is not in the index returns null so the Members UI hides career-only
// fields rather than silently using today's career values for a historical
// roster.
export async function fetchPlayerCareers(filename) {
    try {
        const index = await historyOrSnapshot('players/index', 'data/player_stats_index.json', Array.isArray);
        if (!index || index.length === 0) return null;
        if (filename) {
            if (!index.includes(filename)) return null;
            const key = encodeURIComponent(filename);
            return await historyOrSnapshot(`players/${key}`, `data/player_stats/${filename}`, body => body && typeof body === 'object' && !Array.isArray(body));
        }
        const key = encodeURIComponent(index[0]);
        return await historyOrSnapshot(`players/${key}`, `data/player_stats/${index[0]}`, body => body && typeof body === 'object' && !Array.isArray(body));
    } catch (e) { console.warn('No player career data.', e); return null; }
}

// Map a clan roster date (YYYY-MM-DD) to its matching player snapshot, if one
// exists. Returns null for dates that predate player_stats — the Members UI
// then hides career-only fields for the historical view rather than silently
// using today's career values.
export async function fetchPlayerCareersForDate(dateYmd) {
    if (!dateYmd) return null;
    const snapshot = `players_${dateYmd.replace(/-/g, '')}.json`;
    return await fetchPlayerCareers(snapshot);
}

export async function fetchPlayerProfiles() {
    try {
        const live = await fetchHistory('player-profiles');
        if (live && live.players) return live;
        return await fetchData('data/player_profiles.json');
    } catch (e) { console.warn('No detailed player profiles.', e); return null; }
}

export const fetchPlayerProfile = tag => fetchHistory(`player-profiles/${encodeURIComponent(tag)}`);

export async function fetchPlayerTrend(tag) {
    try {
        const live = await fetchHistory('player-trends');
        if (live && live.players) return live.players[tag] || [];
        const snapshot = await fetchData('data/player_trends.json');
        return snapshot?.players?.[tag] || [];
    } catch (e) { console.warn('No player trend data.', e); return null; }  // null = failed, [] = no history
}

export async function fetchRankings() {
    try {
        const live = await fetchHistory('rankings');
        if (live && live.rankings) return live;
        return await fetchData('data/rankings.json');
    } catch (e) { console.warn('No ranking snapshots.', e); return null; }
}

export async function fetchSync(name) {
    // D1 is the source of truth; legacy heartbeat files written by the 15m
    // war/raid jobs remain as an offline fallback. Absent until the first
    // data-changing run, so a miss is normal, not an error.
    const updates = await fetchHistoryUpdates();
    const latest = updates?.datasets?.[name]?.latest;
    if (latest) return { fetchedAt: latest };
    try { return await fetchData(`data/sync_${name}.json`); }
    catch (e) { return null; }
}

export async function fetchMeta() {
    try {
        const live = await fetchHistory('meta');
        if (live && typeof live === 'object') return live;
        return await fetchData('data/meta.json');
    } catch (e) { console.warn('No meta data.', e); return null; }
}
