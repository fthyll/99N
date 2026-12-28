// Run: node --test js/api-live.test.mjs
// Live Worker first, committed snapshots as fallback; history stays snapshot-only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { API_BASE, liveUrl, fetchClanData, fetchWarData, fetchMembersIndex, fetchLive } from './api.js';

test('liveUrl builds the Worker URL from the deployed API_BASE', () => {
    assert.equal(API_BASE, 'https://ninety9n-live.m-fatihyumna20.workers.dev/api');
    assert.equal(liveUrl('clan'), `${API_BASE}/clan`);
    assert.equal(liveUrl('player', '#9090VYJLJ'), `${API_BASE}/player/%239090VYJLJ`);
});

test('fetchClanData prefers the live Worker; falls back to the snapshot index when it fails', async () => {
    const real = global.fetch;
    const snapshot = async url => ({ ok: true, status: 200, json: async () => (url.includes('index') ? ['members_20261223.json'] : { name: 'SNAP', memberList: [] }) });
    try {
        global.fetch = async url => url === `${API_BASE}/clan`
            ? { ok: true, status: 200, json: async () => ({ name: 'LIVE', memberList: [] }) } : snapshot(url);
        assert.equal((await fetchClanData()).name, 'LIVE');

        global.fetch = async url => url === `${API_BASE}/clan`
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

test('history reads D1 through the Worker and falls back to snapshot files', async () => {
    const real = global.fetch;
    const seen = [];
    try {
        global.fetch = async url => {
            seen.push(url);
            if (url.includes('/history/')) return { ok: true, status: 200, json: async () => ['members_20261223.json'] };
            return { ok: true, status: 200, json: async () => [] };
        };
        await fetchMembersIndex();
        assert.ok(seen.some(u => u.endsWith('/history/members/index')), 'live history index requested');
        assert.ok(!seen.some(u => u.startsWith('data/')), 'no snapshot fetch when live history answers');

        seen.length = 0;
        global.fetch = async url => {
            seen.push(url);
            if (url.includes('/history/')) return { ok: false, status: 503, json: async () => ({ error: 'history unavailable' }) };
            return { ok: true, status: 200, json: async () => [] };
        };
        await fetchWarData('war_20261211T001436.000Z.json');
        assert.ok(seen.some(u => u.includes('/history/war/')), 'live history requested first');
        assert.ok(seen.some(u => u.startsWith('data/war_stats/war_20261211T001436.000Z.json')), 'snapshot fallback used');
    } finally { global.fetch = real; }
});
