// Run: cd worker && npm test
// The Worker Cache API key must carry a version so responses cached before a
// contract change (e.g. Cache-Control headers) are bypassed, and the origin
// so CORS headers stay correct per origin.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/index.js';

test('Worker cache key includes a cache version and the origin', async () => {
    const seen = [];
    const store = new Map();
    const realCaches = globalThis.caches, realFetch = globalThis.fetch;
    try {
        globalThis.caches = { default: {
            async match(key) { seen.push(new URL(key.url)); return store.get(key.url); },
            async put(key, res) { store.set(key.url, res); },
        } };
        globalThis.fetch = async () => new Response('{"name":"99N","tag":"#2J0YP2LQL"}', { status: 200 });
        const env = { CLAN_TAG: '#2J0YP2LQL', COC_API_TOKEN: 't' };
        const ctx = { waitUntil(p) { return p; } };
        const req = new Request('https://w.example/api/clan', { headers: { Origin: 'https://fthyll.github.io' } });
        const first = await worker.fetch(req, env, ctx);
        assert.equal(first.status, 200);
        assert.match(seen[0].searchParams.get('__cache_v') || '', /^v\d+$/);
        assert.equal(seen[0].searchParams.get('__cors_origin'), 'https://fthyll.github.io');

        await new Promise(r => setTimeout(r, 0));
        const second = await worker.fetch(req, env, ctx);
        assert.equal(second.status, 200);
        assert.equal(seen.length, 2);
        assert.equal(seen[1].toString(), seen[0].toString(), 'second request reuses the same versioned key');
        // /api/history/updates is never cached.
        const before = seen.length;
        const updates = await worker.fetch(new Request('https://w.example/api/history/updates'), env, ctx);
        assert.notEqual(updates.status, 200);
        assert.equal(seen.length, before, 'updates bypasses the Cache API');
    } finally {
        globalThis.caches = realCaches; globalThis.fetch = realFetch;
    }
});
