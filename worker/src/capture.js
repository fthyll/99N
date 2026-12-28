// Cron capture: pull live clan/war/raid/warlog from the CoC API into the D1
// history archive, in the same snapshot shapes the GitHub scrapers commit.
// Pure functions that accept a fetchFn and D1 binding so node:test can run them.

const enc = value => encodeURIComponent(String(value || ''));

export function apiBase(env) {
    return (env.COC_API_BASE_URL || 'https://cocproxy.royaleapi.dev/v1').replace(/\/+$/, '');
}

export function canonicalJSON(value) {
    if (value === null || typeof value !== 'object') return JSON.stringify(value);
    if (Array.isArray(value)) return `[${value.map(canonicalJSON).join(',')}]`;
    return `{${Object.keys(value).sort().map(k => `${JSON.stringify(k)}:${canonicalJSON(value[k])}`).join(',')}}`;
}

export async function sha256(text) {
    const bytes = new TextEncoder().encode(text);
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('');
}

export function row(dataset, key, orderKey, payload, fetchedAt, sourceRevision = 'worker-cron') {
    const payloadJson = canonicalJSON(payload);
    return { dataset, snapshot_key: key, order_key: orderKey, fetched_at: fetchedAt,
        payload_json: payloadJson, payload_sha256: null, source_revision: sourceRevision };
}

async function upsert(db, r) {
    const hash = await sha256(r.payload_json);
    const existing = await db.prepare(
        'SELECT payload_sha256 FROM history_snapshots WHERE dataset = ? AND snapshot_key = ? LIMIT 1'
    ).bind(r.dataset, r.snapshot_key).first();
    if (existing && existing.payload_sha256 === hash) return 'unchanged';
    await db.prepare(
        'INSERT INTO history_snapshots (dataset, snapshot_key, order_key, fetched_at, payload_json, payload_sha256, source_revision) ' +
        'VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(dataset, snapshot_key) DO UPDATE SET ' +
        'order_key=excluded.order_key, fetched_at=excluded.fetched_at, payload_json=excluded.payload_json, ' +
        'payload_sha256=excluded.payload_sha256, source_revision=excluded.source_revision'
    ).bind(r.dataset, r.snapshot_key, r.order_key, r.fetched_at, r.payload_json, hash, r.source_revision).run();
    return existing ? 'updated' : 'inserted';
}

async function fetchJson(env, fetchFn, path) {
    const res = await fetchFn(`${apiBase(env)}${path}`, {
        headers: { Authorization: `Bearer ${env.COC_API_TOKEN}`, Accept: 'application/json' },
    });
    if (!res.ok) {
        let detail = '';
        try { detail = (await res.text()).slice(0, 120); } catch { /* ignore */ }
        throw new Error(`HTTP ${res.status}${detail ? ` ${detail}` : ''}`);
    }
    return res.json();
}

const isObject = value => value && typeof value === 'object' && !Array.isArray(value);

/** Capture the current state of every live dataset into D1. Returns per-dataset stats. */
export async function captureLive(env, fetchFn = fetch, now = new Date()) {
    if (!env.DB || !env.COC_API_TOKEN || !env.CLAN_TAG) {
        throw new Error('capture requires DB, COC_API_TOKEN and CLAN_TAG');
    }
    const fetchedAt = now.toISOString();
    const day = fetchedAt.slice(0, 10).replace(/-/g, '');
    const tag = enc(env.CLAN_TAG);
    const stats = { clan: 0, war: 0, raid: 0, warlog: 0, errors: [] };
    const save = async (dataset, key, orderKey, payload) => {
        const r = row(dataset, key, orderKey, payload, fetchedAt);
        const action = await upsert(env.DB, r);
        stats[dataset] += 1;
        return action;
    };
    const run = async (name, fn) => {
        try { await fn(); } catch (e) { stats.errors.push(`${name}: ${e.message}`); }
    };

    await run('clan', async () => {
        const clan = await fetchJson(env, fetchFn, `/clans/${tag}`);
        if (isObject(clan) && clan.tag) await save('clan', `members_${day}.json`, day, clan);
    });
    await run('war', async () => {
        const war = await fetchJson(env, fetchFn, `/clans/${tag}/currentwar`);
        if (isObject(war) && war.startTime && ['inWar', 'warEnded'].includes(war.state)) {
            await save('war', `war_${war.startTime}.json`, war.startTime, war);
        }
    });
    await run('raid', async () => {
        const raids = await fetchJson(env, fetchFn, `/clans/${tag}/capitalraidseasons?limit=10`);
        for (const raid of (raids.items || []).filter(r => r && r.startTime && ['ongoing', 'ended'].includes(r.state))) {
            await save('raid', `raid_${raid.startTime}.json`, raid.startTime, raid);
        }
    });
    await run('warlog', async () => {
        const log = await fetchJson(env, fetchFn, `/clans/${tag}/warlog`);
        if (isObject(log) && Array.isArray(log.items)) await save('warlog', 'warlog.json', 'warlog.json', log);
    });
    return stats;
}
