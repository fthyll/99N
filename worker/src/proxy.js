// Pure request handling for the 99N live-data Worker: no Cloudflare-only APIs here,
// so node:test can run it with a fake fetch.
export const CACHE_SECONDS = 120;
const ROUTES = {
    clan: env => `/clans/${enc(env.CLAN_TAG)}`,
    war: env => `/clans/${enc(env.CLAN_TAG)}/currentwar`,
    raid: env => `/clans/${enc(env.CLAN_TAG)}/capitalraidseasons?limit=1`,
    warlog: env => `/clans/${enc(env.CLAN_TAG)}/warlog`,
};
const enc = tag => encodeURIComponent(String(tag || ''));
const allowedOrigins = new Set([
    'https://fthyll.github.io',
    'https://vey99n-xp.m-fatihyumna20.workers.dev',
    'http://127.0.0.1:8790',
    'http://localhost:8790',
    'http://127.0.0.1:8765',
]);
const corsHeaders = request => {
    const origin = request.headers.get('Origin');
    return origin && allowedOrigins.has(origin)
        ? { 'Access-Control-Allow-Origin': origin, 'Vary': 'Origin' }
        : {};
};
const PUBLIC_CACHE = `public, max-age=${CACHE_SECONDS}`;
const json = (body, status = 200, request, cacheControl = status === 200 ? PUBLIC_CACHE : 'no-store') => new Response(JSON.stringify(body), {
    status, headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': cacheControl,
        ...corsHeaders(request),
    } });
const dbJson = value => {
    try { return JSON.parse(value); } catch { return null; }
};
const HISTORY_INDEXES = {
    members: ['clan', 'DESC'], players: ['players', 'DESC'],
    war: ['war', 'ASC'], raids: ['raid', 'ASC'],
};
const HISTORY_ITEMS = {
    members: 'clan', players: 'players', war: 'war', raids: 'raid',
};

async function historyResponse(url, env, request) {
    if (!env.DB) return json({ error: 'history unavailable' }, 503, request);
    const parts = url.pathname.split('/').filter(Boolean).slice(2); // history/<route...>
    const route = parts[0] || '';
    if (route === 'clan' && parts[1] === 'latest') {
        const row = await env.DB.prepare(
            'SELECT payload_json FROM history_snapshots WHERE dataset = ? ORDER BY order_key DESC LIMIT 1'
        ).bind('clan').first();
        const body = row && dbJson(row.payload_json);
        return body ? json(body, 200, request) : json({ error: 'not found' }, 404, request);
    }
    if (route === 'updates') {
        const result = await env.DB.prepare(
            'SELECT dataset, COUNT(*) AS n, MAX(order_key) AS key, MAX(fetched_at) AS latest FROM history_snapshots GROUP BY dataset ORDER BY dataset'
        ).all();
        const datasets = {};
        for (const row of result.results || []) {
            datasets[row.dataset] = { n: Number(row.n), key: row.key, latest: row.latest };
        }
        return json({ datasets }, 200, request, 'no-store');
    }
    if (route === 'player-trends') {
        const result = await env.DB.prepare(
            'SELECT snapshot_key, fetched_at, payload_json FROM history_snapshots WHERE dataset = ? ORDER BY snapshot_key'
        ).bind('player_trends').all();
        const players = {};
        let fetchedAt = '';
        for (const row of result.results || []) {
            const body = dbJson(row.payload_json);
            if (body) players[row.snapshot_key.replace(/^trend:/, '')] = body;
            if (row.fetched_at && row.fetched_at > fetchedAt) fetchedAt = row.fetched_at;
        }
        return json({ fetchedAt, players }, 200, request);
    }
    if (route === 'warlog' || route === 'meta' || route === 'rankings') {
        const key = route === 'warlog' ? 'warlog.json' : `${route}.json`;
        const row = await env.DB.prepare(
            'SELECT payload_json FROM history_snapshots WHERE dataset = ? AND snapshot_key = ? LIMIT 1'
        ).bind(route, key).first();
        const body = row && dbJson(row.payload_json);
        return body ? json(body, 200, request) : json({ error: 'not found' }, 404, request);
    }
    if (route === 'player-profiles') {
        if (parts[1]) {
            const tag = decodeURIComponent(parts.slice(1).join('/'));
            const row = await env.DB.prepare(
                "SELECT fetched_at, payload_json FROM history_snapshots WHERE dataset = 'player_profile' AND snapshot_key = ? LIMIT 1"
            ).bind(`profile:${tag}`).first();
            const body = row && dbJson(row.payload_json);
            return body ? json(body, 200, request) : json({ error: 'not found' }, 404, request);
        }
        const result = await env.DB.prepare(
            'SELECT snapshot_key, fetched_at, payload_json FROM history_snapshots WHERE dataset = ? ORDER BY snapshot_key'
        ).bind('player_profile').all();
        const players = {};
        let fetchedAt = '';
        for (const row of result.results || []) {
            const body = dbJson(row.payload_json);
            if (body) players[row.snapshot_key.replace(/^profile:/, '')] = body;
            if (row.fetched_at && row.fetched_at > fetchedAt) fetchedAt = row.fetched_at;
        }
        return json({ fetchedAt, players }, 200, request);
    }
    if (route === 'members' || route === 'players' || route === 'war' || route === 'raid' || route === 'raids') {
        const indexRoute = route === 'raid' ? 'raids' : route;
        const [dataset, direction] = HISTORY_INDEXES[indexRoute] || [];
        if (parts[1] === 'index') {
            const result = await env.DB.prepare(
                `SELECT snapshot_key FROM history_snapshots WHERE dataset = ? ORDER BY order_key ${direction}`
            ).bind(dataset).all();
            return json((result.results || []).map(row => row.snapshot_key), 200, request);
        }
        if (!parts[1]) return json({ error: 'not found' }, 404, request);
        const key = decodeURIComponent(parts.slice(1).join('/'));
        const row = await env.DB.prepare(
            'SELECT payload_json FROM history_snapshots WHERE dataset = ? AND snapshot_key = ? LIMIT 1'
        ).bind(HISTORY_ITEMS[indexRoute], key).first();
        const body = row && dbJson(row.payload_json);
        return body ? json(body, 200, request) : json({ error: 'not found' }, 404, request);
    }
    return json({ error: 'not found' }, 404, request);
}

export function apiBase(env) {
    return (env.COC_API_BASE_URL || 'https://cocproxy.royaleapi.dev/v1').replace(/\/+$/, '');
}

export async function handle(request, env, fetchFn = fetch) {
    const url = new URL(request.url);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: {
        ...corsHeaders(request), 'Access-Control-Allow-Methods': 'GET, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
    } });
    if (request.method !== 'GET') return json({ error: 'method not allowed' }, 405, request);
    if (url.pathname === '/api/health') return json({ ok: true, clan: env.CLAN_TAG ? true : false, history: Boolean(env.DB) }, 200, request);
    if (url.pathname.startsWith('/api/history/')) return historyResponse(url, env, request);
    let path = ROUTES[url.pathname.replace(/^\/api\//, '')]?.(env);
    const player = url.pathname.match(/^\/api\/player\/(.+)$/);
    if (player) path = `/players/${player[1]}`;          // tag already URL-encoded by the caller
    if (!path) return json({ error: 'not found' }, 404, request);
    const needsClan = !player;
    if (!env.COC_API_TOKEN || (needsClan && !env.CLAN_TAG)) return json({ error: 'server not configured' }, 500, request);
    const apiUrl = `${apiBase(env)}${path}`;
    const res = await fetchFn(apiUrl, {
        headers: { Authorization: `Bearer ${env.COC_API_TOKEN}`, Accept: 'application/json' },
    });
    const text = await res.text();
    if (!res.ok) return json({ error: 'upstream', status: res.status, detail: text.slice(0, 200) }, res.status === 404 ? 404 : 502, request);
    return new Response(text, { status: 200, headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': `public, max-age=${CACHE_SECONDS}`,
        ...corsHeaders(request),
    } });
}
