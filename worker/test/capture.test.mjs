import { test } from 'node:test';
import assert from 'node:assert/strict';
import { captureLive, canonicalJSON, sha256 } from '../src/capture.js';
import worker from '../src/index.js';

const env = { COC_API_TOKEN: 'tok', CLAN_TAG: '#2J0YP2LQL' };

function fakeDb() {
    const rows = new Map();
    return {
        rows,
        prepare(sql) {
            return { bind(...args) {
                return {
                    async first() {
                        if (!sql.includes('SELECT payload_sha256')) return null;
                        return rows.get(`${args[0]}:${args[1]}`) || null;
                    },
                    async run() {
                        const [dataset, key, order_key, fetched_at, payload_json, payload_sha256, source_revision] = args;
                        rows.set(`${dataset}:${key}`, { dataset, snapshot_key: key, order_key, fetched_at, payload_json, payload_sha256, source_revision });
                        return { success: true };
                    },
                };
            } };
        },
    };
}

function fakeFetch(responses) {
    const calls = [];
    const fn = async (url, init) => {
        calls.push({ url, init });
        const key = Object.keys(responses).find(k => url.endsWith(k));
        if (!key) return new Response('{}', { status: 404 });
        const item = responses[key];
        if (item instanceof Error) throw item;
        return new Response(JSON.stringify(item), { status: 200 });
    };
    fn.calls = calls;
    return fn;
}

test('captureLive writes canonical clan, war, raid and warlog rows', async () => {
    const db = fakeDb();
    const fetchFn = fakeFetch({
        '/clans/%232J0YP2LQL': { tag: '#2J0YP2LQL', name: '99N', memberList: [] },
        '/clans/%232J0YP2LQL/currentwar': { state: 'inWar', startTime: '20261228T100000.000Z', opponent: { tag: '#X' } },
        '/clans/%232J0YP2LQL/capitalraidseasons?limit=10': { items: [
            { state: 'ongoing', startTime: '20261226T070000.000Z', members: [] },
            { state: 'ended', startTime: '20261219T070000.000Z', members: [] },
        ] },
        '/clans/%232J0YP2LQL/warlog': { items: [{ result: 'win' }], paging: {} },
    });
    const now = new Date('2026-12-28T10:05:00Z');
    const stats = await captureLive({ ...env, DB: db }, fetchFn, now);
    assert.deepEqual(stats, { clan: 1, war: 1, raid: 2, warlog: 1, errors: [] });
    assert.equal(db.rows.get('clan:members_20261228.json').order_key, '20261228');
    assert.equal(db.rows.get('war:war_20261228T100000.000Z.json').order_key, '20261228T100000.000Z');
    assert.equal(db.rows.get('raid:raid_20261226T070000.000Z.json').snapshot_key, 'raid_20261226T070000.000Z.json');
    assert.equal(db.rows.get('warlog:warlog.json').dataset, 'warlog');
    assert.deepEqual(JSON.parse(db.rows.get('warlog:warlog.json').payload_json), { items: [{ result: 'win' }], paging: {} });
    assert.equal(fetchFn.calls[0].init.headers.Authorization, 'Bearer tok');
});

test('captureLive skips non-savable wars and is idempotent for unchanged payloads', async () => {
    const db = fakeDb();
    const fetchFn = fakeFetch({
        '/clans/%232J0YP2LQL': { tag: '#2J0YP2LQL', name: '99N' },
        '/clans/%232J0YP2LQL/currentwar': { state: 'preparation', startTime: '20261228T100000.000Z' },
        '/clans/%232J0YP2LQL/capitalraidseasons?limit=10': { items: [] },
        '/clans/%232J0YP2LQL/warlog': { items: [] },
    });
    const first = await captureLive({ ...env, DB: db }, fetchFn, new Date('2026-12-28T10:05:00Z'));
    assert.equal(first.war, 0);
    const before = db.rows.size;
    const second = await captureLive({ ...env, DB: db }, fetchFn, new Date('2026-12-28T10:05:00Z'));
    assert.equal(second.clan, 1);
    assert.equal(db.rows.size, before);
});

test('captureLive records one dataset failure and still saves the others', async () => {
    const db = fakeDb();
    const fetchFn = fakeFetch({
        '/clans/%232J0YP2LQL': new Error('boom'),
        '/clans/%232J0YP2LQL/currentwar': { state: 'notInWar' },
        '/clans/%232J0YP2LQL/capitalraidseasons?limit=10': { items: [] },
        '/clans/%232J0YP2LQL/warlog': { items: [] },
    });
    const stats = await captureLive({ ...env, DB: db }, fetchFn, new Date('2026-12-28T10:05:00Z'));
    assert.equal(stats.clan, 0);
    assert.equal(stats.errors.length, 1);
    assert.match(stats.errors[0], /clan: boom/);
});

test('worker exports a scheduled handler alongside fetch', () => {
    assert.equal(typeof worker.scheduled, 'function');
    assert.equal(typeof worker.fetch, 'function');
});

test('canonicalJSON sorts keys recursively and sha256 is stable', async () => {
    assert.equal(canonicalJSON({ b: 1, a: [{ d: 2, c: 3 }] }), '{"a":[{"c":3,"d":2}],"b":1}');
    assert.equal(await sha256('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
});
