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
    const xp = await handle(new Request('https://w.example/api/player/%239090VYJLJ', { headers: { Origin: 'https://vey99n-xp.m-fatihyumna20.workers.dev' } }), env, fake(200, '{"name":"VEYx99N"}'));
    assert.equal(xp.headers.get('Access-Control-Allow-Origin'), 'https://vey99n-xp.m-fatihyumna20.workers.dev');
    const preflight = await handle(new Request('https://w.example/api/clan', { method: 'OPTIONS', headers: { Origin: 'http://127.0.0.1:8790' } }), env, fake(200, '{}'));
    assert.equal(preflight.status, 204);
    assert.equal(preflight.headers.get('Access-Control-Allow-Methods'), 'GET, OPTIONS');
    const unknown = await handle(new Request('https://w.example/api/health', { headers: { Origin: 'https://evil.example' } }), env, fake(200, '{}'));
    assert.equal(unknown.headers.get('Access-Control-Allow-Origin'), null);
});

test('D1 history routes preserve index order and raw snapshot shapes', async () => {
    const rows = {
        clan: [{ snapshot_key: 'members_20261227.json' }, { snapshot_key: 'members_20261226.json' }],
        war: [{ snapshot_key: 'war_20260916T041524.000Z.json' }],
        raid: [{ snapshot_key: 'raid_20261225T070000.000Z.json' }],
        players: [{ snapshot_key: 'players_20261227.json' }],
    };
    const payloads = {
        'war:war_20260916T041524.000Z.json': { payload_json: '{"state":"warEnded","startTime":"20260916T041524.000Z"}' },
        'raid:raid_20261225T070000.000Z.json': { payload_json: '{"state":"ongoing","startTime":"20261225T070000.000Z"}' },
    };
    const db = fakeD1(rows, payloads);
    const options = { COC_API_TOKEN: 'tok', CLAN_TAG: '#2J0YP2LQL', DB: db };
    assert.deepEqual(await (await handle(req('/api/history/members/index'), options)).json(), rows.clan.map(x => x.snapshot_key));
    assert.deepEqual(await (await handle(req('/api/history/war/index'), options)).json(), rows.war.map(x => x.snapshot_key));
    assert.deepEqual(await (await handle(req('/api/history/war/war_20260916T041524.000Z.json'), options)).json(), JSON.parse(payloads['war:war_20260916T041524.000Z.json'].payload_json));
    assert.deepEqual(await (await handle(req('/api/history/raid/raid_20261225T070000.000Z.json'), options)).json(), JSON.parse(payloads['raid:raid_20261225T070000.000Z.json'].payload_json));
});

test('D1 history missing rows return 404 and player profiles reconstruct the legacy shape', async () => {
    const db = fakeD1({}, {}, {
        'player_profile': [{ snapshot_key: 'profile:#A', fetched_at: '2026-12-27T00:00:00Z', payload_json: '{"tag":"#A","name":"A"}' }],
        'player_trends': [{ snapshot_key: 'trend:#A', fetched_at: '2026-12-27T00:00:00Z', payload_json: '[{"date":"2026-12-27","trophies":1}]' }],
    });
    const options = { DB: db };
    assert.equal((await handle(req('/api/history/war/missing.json'), options)).status, 404);
    assert.deepEqual(await (await handle(req('/api/history/player-profiles'), options)).json(), { fetchedAt: '2026-12-27T00:00:00Z', players: { '#A': { tag: '#A', name: 'A' } } });
    assert.deepEqual(await (await handle(req('/api/history/player-trends'), options)).json(), { fetchedAt: '2026-12-27T00:00:00Z', players: { '#A': [{ date: '2026-12-27', trophies: 1 }] } });
});

test('history updates route reports per-dataset counts and latest keys', async () => {
    const db = { prepare() { return { async all() { return { results: [
        { dataset: 'clan', n: 2, key: '20261228', latest: '2026-12-28T10:00:00Z' },
        { dataset: 'war', n: 1, key: '20261228T100000.000Z', latest: '2026-12-28T10:00:00Z' },
    ] }; } }; } };
    const res = await handle(req('/api/history/updates'), { DB: db });
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { datasets: {
        clan: { n: 2, key: '20261228', latest: '2026-12-28T10:00:00Z' },
        war: { n: 1, key: '20261228T100000.000Z', latest: '2026-12-28T10:00:00Z' },
    } });
});

test('history responses send Cache-Control public 120s, updates is no-store, CORS stays on', async () => {
    const db = fakeD1({}, { 'warlog:warlog.json': { payload_json: '{"items":[]}' } });
    const res = await handle(req('/api/history/warlog'), { DB: db });
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('Cache-Control'), `public, max-age=${CACHE_SECONDS}`);
    const updates = await handle(req('/api/history/updates'), { DB: { prepare() { return { async all() { return { results: [] }; } }; } } });
    assert.equal(updates.headers.get('Cache-Control'), 'no-store');
    const cors = await handle(new Request('https://w.example/api/history/warlog', { headers: { Origin: 'https://fthyll.github.io' } }), { DB: db });
    assert.equal(cors.headers.get('Cache-Control'), `public, max-age=${CACHE_SECONDS}`);
    assert.equal(cors.headers.get('Access-Control-Allow-Origin'), 'https://fthyll.github.io');
});

test('per-tag player profile route decodes the tag, serves the stored object, 404/503 otherwise', async () => {
    const rows = { 'profile:#9090VYJLJ': { fetched_at: '2026-12-27T00:00:00Z', payload_json: '{"tag":"#9090VYJLJ","name":"VEYx99N"}' } };
    const seen = [];
    const db = { prepare(sql) {
        assert.match(sql, /dataset = 'player_profile'/);
        assert.match(sql, /snapshot_key = \?/);
        return { bind(...args) { seen.push(args); return { first: async () => rows[args[0]] || null }; } };
    } };
    const res = await handle(req('/api/history/player-profiles/%239090VYJLJ'), { DB: db });
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('Cache-Control'), `public, max-age=${CACHE_SECONDS}`);
    assert.deepEqual(await res.json(), { tag: '#9090VYJLJ', name: 'VEYx99N' });
    assert.deepEqual(seen[0], ['profile:#9090VYJLJ']);
    const miss = await handle(req('/api/history/player-profiles/%23NOPE'), { DB: db });
    assert.equal(miss.status, 404);
    assert.deepEqual(await miss.json(), { error: 'not found' });
    assert.equal((await handle(req('/api/history/player-profiles/%239090VYJLJ'), {})).status, 503);
});

function fakeD1(index = {}, payloads = {}, lists = {}) {
    return { prepare(sql) {
        return { bind(...args) {
            return {
                all: async () => {
                    if (args[0] === 'player_profile' || args[0] === 'player_trends') return { results: lists[args[0] || 'player_profile'] || [] };
                    if (sql.includes('snapshot_key') && sql.includes('ORDER BY')) return { results: index[args[0]] || [] };
                    return { results: lists[args[0]] || [] };
                },
                first: async () => payloads[`${args[0]}:${args[1]}`] || null,
            };
        } };
    } };
}
