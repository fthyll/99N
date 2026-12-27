// Run: node --test js/api-live.test.mjs
// Live Worker first, committed snapshots as fallback; history stays snapshot-only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { liveUrl, fetchClanData, fetchWarData, fetchMembersIndex, fetchLive } from './api.js';

test('liveUrl builds the Worker URL from API_BASE (default /api)', () => {
    assert.equal(liveUrl('clan'), '/api/clan');
    assert.equal(liveUrl('player', '#9090VYJLJ'), '/api/player/%239090VYJLJ');
});

test('fetchClanData prefers the live Worker; falls back to the snapshot index when it fails', async () => {
    const real = global.fetch;
    const snapshot = async url => ({ ok: true, status: 200, json: async () => (url.includes('index') ? ['members_20261223.json'] : { name: 'SNAP', memberList: [] }) });
    try {
        global.fetch = async url => url.startsWith('/api/clan')
            ? { ok: true, status: 200, json: async () => ({ name: 'LIVE', memberList: [] }) } : snapshot(url);
        assert.equal((await fetchClanData()).name, 'LIVE');

        global.fetch = async url => url.startsWith('/api/clan')
            ? { ok: false, status: 502, json: async () => ({ error: 'upstream' }) } : snapshot(url);
        assert.equal((await fetchClanData()).name, 'SNAP');
    } finally { global.fetch = real; }
});

test('fetchLive returns null on failure and never throws', async () => {
    const real = global.fetch;
    try {
        global.fetch = async () => { throw new Error('offline'); };
        assert.equal(await fetchLive('clan'), null);
        global.fetch = async () => ({ ok: true, status: 200, json: async () => ({ a: 1 }) });
        assert.deepEqual(await fetchLive('clan'), { a: 1 });
    } finally { global.fetch = real; }
});

test('history index and dated snapshots keep reading the snapshot files', async () => {
    const real = global.fetch; const seen = [];
    try {
        global.fetch = async url => { seen.push(url); return { ok: true, status: 200, json: async () => [] }; };
        await fetchMembersIndex();
        await fetchWarData('war_20261211T001436.000Z.json');
        assert.ok(seen.every(u => u.startsWith('data/')));
    } finally { global.fetch = real; }
});
