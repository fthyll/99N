// Run: node --test js/api-live.test.mjs
// Live Worker first, committed snapshots as fallback; history stays snapshot-only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { API_BASE, liveUrl, fetchClanData, fetchWarData, fetchMembersIndex, fetchLive, fetchHistoryUpdates, fetchSync, fetchPlayerProfile } from './api.js';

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

test('fetchHistoryUpdates reads the lightweight updates route and returns null on failure', async () => {
    const real = global.fetch;
    try {
        global.fetch = async url => ({ ok: true, status: 200, json: async () => ({ datasets: { clan: { n: 2, key: '20261228', latest: '2026-12-28T10:00:00Z' } } }) });
        assert.deepEqual(await fetchHistoryUpdates(), { datasets: { clan: { n: 2, key: '20261228', latest: '2026-12-28T10:00:00Z' } } });
        global.fetch = async () => ({ ok: false, status: 503, json: async () => ({ error: 'history unavailable' }) });
        assert.equal(await fetchHistoryUpdates(), null);
    } finally { global.fetch = real; }
});

test('app starts a 60s history update poll and skips hidden tabs', async () => {
    const { readFileSync } = await import('node:fs');
    const app = readFileSync(new URL('./app.js', import.meta.url), 'utf8');
    assert.match(app, /setInterval\(pollHistoryUpdates, 60000\)/);
    assert.match(app, /document\.hidden/);
    assert.match(app, /fetchHistoryUpdates/);
    assert.match(app, /const newestRoster = rosterDate === availableMemberDates\[0\]/);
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

test('fetchPlayerProfile requests the per-tag history route and returns null on failure', async () => {
    const real = global.fetch;
    const seen = [];
    try {
        global.fetch = async url => { seen.push(url); return { ok: true, status: 200, json: async () => ({ tag: '#9090VYJLJ', name: 'VEYx99N' }) }; };
        assert.deepEqual(await fetchPlayerProfile('#9090VYJLJ'), { tag: '#9090VYJLJ', name: 'VEYx99N' });
        assert.equal(seen[0], `${API_BASE}/history/player-profiles/%239090VYJLJ`);
        global.fetch = async () => ({ ok: false, status: 404, json: async () => ({ error: 'not found' }) });
        assert.equal(await fetchPlayerProfile('#9090VYJLJ'), null);
        global.fetch = async () => { throw new Error('offline'); };
        assert.equal(await fetchPlayerProfile('#9090VYJLJ'), null);
    } finally { global.fetch = real; }
});

test('fetchSync reads the latest war/raid timestamp from D1 updates', async () => {
    const real = global.fetch;
    try {
        global.fetch = async url => url.includes('/history/updates')
            ? { ok: true, status: 200, json: async () => ({ datasets: {
                war: { n: 17, key: '20261228T100000.000Z', latest: '2026-12-28T10:00:00Z' },
                raid: { n: 12, key: '20261225T070000.000Z', latest: '2026-12-28T10:05:00Z' },
            } }) }
            : { ok: false, status: 404, json: async () => ({}) };
        assert.equal((await fetchSync('war')).fetchedAt, '2026-12-28T10:00:00Z');
        assert.equal((await fetchSync('raid')).fetchedAt, '2026-12-28T10:05:00Z');
    } finally { global.fetch = real; }
});

test('fetchSync falls back to the legacy sync file when D1 is unavailable', async () => {
    const real = global.fetch;
    try {
        global.fetch = async url => url.includes('/history/updates')
            ? { ok: false, status: 503, json: async () => ({ error: 'history unavailable' }) }
            : { ok: true, status: 200, json: async () => ({ fetchedAt: '2026-12-28T09:00:00Z' }) };
        assert.equal((await fetchSync('war')).fetchedAt, '2026-12-28T09:00:00Z');
    } finally { global.fetch = real; }
});
