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
    'http://127.0.0.1:8790',
    'http://localhost:8790',
]);
const corsHeaders = request => {
    const origin = request.headers.get('Origin');
    return origin && allowedOrigins.has(origin)
        ? { 'Access-Control-Allow-Origin': origin, 'Vary': 'Origin' }
        : {};
};
const json = (body, status = 200, request) => new Response(JSON.stringify(body), {
    status, headers: { 'Content-Type': 'application/json; charset=utf-8', ...corsHeaders(request) } });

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
    if (url.pathname === '/api/health') return json({ ok: true, clan: env.CLAN_TAG ? true : false }, 200, request);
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
