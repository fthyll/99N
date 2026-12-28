import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handle, apiBase, CACHE_SECONDS } from '../src/proxy.js';

const env = { COC_API_TOKEN: 'tok', CLAN_TAG: '#2J0YP2LQL' };
const req = p => new Request(`https://w.example${p}`);
const fake = (status, body) => { const calls = []; const f = async (url, init) => { calls.push({ url, init }); return new Response(body, { status }); }; f.calls = calls; return f; };

test('routes each endpoint to the CoC API with the encoded clan tag and bearer token', async () => {
    for (const [p, suffix] of [['/api/clan', '/clans/%232J0YP2LQL'], ['/api/war', '/clans/%232J0YP2LQL/currentwar'], ['/api/raid', '/clans/%232J0YP2LQL/capitalraidseasons?limit=1'], ['/api/warlog', '/clans/%232J0YP2LQL/warlog'], ['/api/player/%239090VYJLJ', '/players/%239090VYJLJ']]) {
        const f = fake(200, '{"ok":1}');
        const res = await handle(req(p), env, f);
        assert.equal(res.status, 200, p);
        assert.equal(f.calls.length, 1, p);
        assert.equal(f.calls[0].url, 'https://cocproxy.royaleapi.dev/v1' + suffix);
        assert.equal(f.calls[0].init.headers.Authorization, 'Bearer tok');
        assert.equal(res.headers.get('Cache-Control'), `public, max-age=${CACHE_SECONDS}`);
        assert.deepEqual(await res.json(), { ok: 1 });
    }
});

test('upstream 404 stays 404, other upstream errors become 502 without leaking the token', async () => {
    const r404 = await handle(req('/api/war'), env, fake(404, '{"reason":"notInWar"}'));
    assert.equal(r404.status, 404);
    const r403 = await handle(req('/api/clan'), env, fake(403, '{"message":"Access denied"}'));
    assert.equal(r403.status, 502);
    const body = await r403.text();
    assert.ok(!body.includes('tok'));
});

test('missing secrets -> 500, unknown route -> 404, non-GET -> 405', async () => {
    assert.equal((await handle(req('/api/clan'), { CLAN_TAG: '#X' }, fake(200, '{}'))).status, 500);
    assert.equal((await handle(req('/api/nope'), env, fake(200, '{}'))).status, 404);
    // /api/player/<tag> needs no CLAN_TAG: the player tag is the path segment.
    const p = fake(200, '{"tag":"#9090VYJLJ"}');
    assert.equal((await handle(req('/api/player/%239090VYJLJ'), { COC_API_TOKEN: 'tok' }, p)).status, 200);
    assert.equal(p.calls[0].url, 'https://cocproxy.royaleapi.dev/v1/players/%239090VYJLJ');
    assert.equal((await handle(new Request('https://w.example/api/clan', { method: 'POST' }), env, fake(200, '{}'))).status, 405);
});

test('COC_API_BASE_URL overrides the proxy base', () => {
    assert.equal(apiBase({ COC_API_BASE_URL: 'https://api.clashofclans.com/v1/' }), 'https://api.clashofclans.com/v1');
});

test('allowed browser origins get CORS headers and preflight; unknown origins do not', async () => {
    const allowed = await handle(new Request('https://w.example/api/health', { headers: { Origin: 'https://fthyll.github.io' } }), env, fake(200, '{}'));
    assert.equal(allowed.headers.get('Access-Control-Allow-Origin'), 'https://fthyll.github.io');
    const preflight = await handle(new Request('https://w.example/api/clan', { method: 'OPTIONS', headers: { Origin: 'http://127.0.0.1:8790' } }), env, fake(200, '{}'));
    assert.equal(preflight.status, 204);
    assert.equal(preflight.headers.get('Access-Control-Allow-Methods'), 'GET, OPTIONS');
    const unknown = await handle(new Request('https://w.example/api/health', { headers: { Origin: 'https://evil.example' } }), env, fake(200, '{}'));
    assert.equal(unknown.headers.get('Access-Control-Allow-Origin'), null);
});
