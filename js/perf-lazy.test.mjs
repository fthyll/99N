// Run: node --test js/perf-lazy.test.mjs
// Lazy-loading contract for the two heavy history payloads: player profiles
// load per player when the dialog opens (the war-preference filter loads the
// aggregate once), rankings load on the first Rankings view. Nothing heavy at
// boot. See .hermes/plans/2026-12-31_web-perf-audit.md.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const app = readFileSync(new URL('./app.js', import.meta.url), 'utf8');

// Balanced-brace body of a top-level function declaration.
function fnBody(src, name) {
    const start = src.search(new RegExp(`(?:async\\s+)?function ${name}\\(`));
    assert.ok(start >= 0, `${name}() missing from app.js`);
    const open = src.indexOf('{', start);
    let depth = 0;
    for (let i = open; i < src.length; i++) {
        if (src[i] === '{') depth++;
        else if (src[i] === '}' && --depth === 0) return src.slice(start, i + 1);
    }
    throw new Error(`${name}() has unbalanced braces`);
}

test('boot: init() fetches neither player-profiles nor rankings', () => {
    const init = fnBody(app, 'init');
    assert.doesNotMatch(init, /fetchPlayerProfiles\(/, 'profiles must not load at boot');
    assert.doesNotMatch(init, /fetchRankings\(/, 'rankings must not load at boot');
    assert.match(init, /fetchPlayerCareers\(/, 'careers still load eagerly');
    assert.match(init, /fetchMeta\(/, 'meta still loads eagerly');
    assert.match(init, /resetLazyData\(\)/, 'a re-init drops the lazy caches');
});

test('profiles: ensurePlayerProfile tries the per-tag route first and falls back to the aggregate', () => {
    const one = fnBody(app, 'ensurePlayerProfile');
    const all = fnBody(app, 'ensureAllProfiles');
    assert.match(one, /fetchPlayerProfile\(/, 'per-tag route tried before the aggregate');
    assert.match(one, /ensureAllProfiles\(/, 'aggregate fallback on a null/failed per-tag fetch');
    assert.match(one, /profilePromises/, 'in-flight fetch cached per tag');
    assert.ok(one.indexOf('fetchPlayerProfile(') < one.indexOf('ensureAllProfiles('), 'per-tag first');
    assert.match(all, /fetchPlayerProfiles\(/, 'aggregate fetch used by the filter fallback');
    assert.match(all, /allProfilesPromise/, 'aggregate fetch cached once');
});

test('profiles: the dialog click handler awaits ensurePlayerProfile before rendering', () => {
    const start = app.indexOf("const button = event.target.closest('[data-player-tag]')");
    assert.ok(start > 0, 'profile button handler missing');
    const handler = app.slice(start, app.indexOf("document.getElementById('backToWarList')"));
    assert.match(handler, /ensurePlayerProfile\(tag\)/);
    assert.match(handler, /memberProfileFallback\(/, 'null profile keeps the fallback');
    assert.match(handler, /renderPlayerProfile\(/);
});

test('rankings: tab click, deep link and controls all go through ensureRankings', () => {
    const tab = app.slice(app.indexOf("getElementById('tab-rankings')?.addEventListener"), app.indexOf('if (!rankingsControlBound)'));
    assert.match(tab, /ensureRankings\(/, 'Rankings tab click loads rankings');
    assert.match(tab, /switchView\('rankings'\)/);
    const route = fnBody(app, 'handleInitialRoute');
    assert.match(route, /route\.view === 'rankings'[\s\S]*ensureRankings\(/, 'deep link #rankings loads rankings');
    const controls = app.slice(app.indexOf('if (!rankingsControlBound)'), app.indexOf("getElementById('raid-subtab-summary')"));
    assert.match(controls, /redrawRankings =[\s\S]*ensureRankings\(/, 'ranking type/scope/show-all all redraw through ensureRankings');
    assert.match(controls, /rankingType[\s\S]*rankingScope[\s\S]*rankingWindowToggle[\s\S]*redrawRankings\(\)/);
    const ensure = fnBody(app, 'ensureRankings');
    assert.match(ensure, /fetchRankings\(/);
    assert.match(ensure, /loadFailures\.push\('leaderboards'\)/);
    assert.match(ensure, /renderRankings\(/);
});

test('war preference filter: loads all profiles once on change, not on boot', () => {
    const listener = app.slice(app.indexOf("getElementById('memberWarPreferenceFilter')?.addEventListener"), app.indexOf("getElementById('playerProfileDialog')?.addEventListener"));
    assert.match(listener, /change[\s\S]*handleWarPreferenceChange/, 'filter change uses the lazy handler');
    const handler = fnBody(app, 'handleWarPreferenceChange');
    assert.match(handler, /ensureAllProfiles\(/);
    assert.match(handler, /updateDisplay\(/);
    assert.doesNotMatch(fnBody(app, 'init'), /ensureAllProfiles\(/, 'never on initial load');
});

// --- behavioral: exercise the exported lazy loaders against a stubbed fetch ---
const els = {};
const el = (id) => els[id] ??= { innerHTML: '', textContent: '', value: '', hidden: false, open: false,
    dataset: {}, style: {}, classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    setAttribute() {}, removeAttribute() {} };
globalThis.document = {
    getElementById: id => el(id) ?? null,
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener: () => {},
    documentElement: { dataset: {} },
    hidden: false,
};
globalThis.window = { location: { hash: '' }, addEventListener: () => {} };

const reply = (body, ok = true, status = 200) => ({ ok, status, json: async () => body });

test('behavior: ensurePlayerProfile fetches one tag, caches it, rejects an unexpected failure safely', async () => {
    const requests = [];
    const realFetch = globalThis.fetch;
    els.memberDate = { value: '2026-12-30' };
    globalThis.fetch = async url => {
        requests.push(String(url));
        if (url.includes('/history/player-profiles/%23A')) return reply({ tag: '#A', name: 'Alpha', warPreference: 'in' });
        throw new Error(`unexpected request ${url}`);
    };
    try {
        const { ensurePlayerProfile } = await import('./app.js?perf-lazy=per-tag');
        const p = await ensurePlayerProfile('#A');
        assert.equal(p?.name, 'Alpha');
        assert.equal(requests.length, 1);
        assert.match(requests[0], /\/history\/player-profiles\/%23A$/);
        await ensurePlayerProfile('#A');
        assert.equal(requests.length, 1, 'second open is served from the cache');
    } finally { globalThis.fetch = realFetch; delete els.memberDate; }
});

test('behavior: per-tag 404 falls back to one aggregate fetch, then caches', async () => {
    const requests = [];
    const realFetch = globalThis.fetch;
    els.memberDate = { value: '2026-12-30' };
    globalThis.fetch = async url => {
        requests.push(String(url));
        const u = String(url);
        if (u.endsWith('/history/player-profiles/%23B')) return reply({ error: 'not found' }, false, 404);
        if (u.endsWith('/history/player-profiles')) {
            return reply({ fetchedAt: '2026-12-30T00:00:00Z', players: { '#B': { tag: '#B', name: 'Beta', warPreference: 'out' } } });
        }
        throw new Error(`unexpected request ${url}`);
    };
    try {
        const { ensurePlayerProfile } = await import('./app.js?perf-lazy=fallback');
        const p = await ensurePlayerProfile('#B');
        assert.equal(p?.name, 'Beta');
        assert.match(requests[0], /\/history\/player-profiles\/%23B$/);
        assert.match(requests[1], /\/history\/player-profiles$/);
        await ensurePlayerProfile('#B');
        await ensurePlayerProfile('#B');
        assert.equal(requests.length, 2, 'aggregate fetched once and reused');
    } finally { globalThis.fetch = realFetch; delete els.memberDate; }
});

test('behavior: a per-tag response that is the whole aggregate is adopted, not refetched', async () => {
    const requests = [];
    const realFetch = globalThis.fetch;
    els.memberDate = { value: '2026-12-30' };
    globalThis.fetch = async url => {
        requests.push(String(url));
        if (String(url).endsWith('/history/player-profiles/%23C')) {
            return reply({ fetchedAt: '2026-12-30T00:00:00Z', players: { '#C': { tag: '#C', name: 'Gamma' } } });
        }
        throw new Error(`unexpected request ${url}`);
    };
    try {
        const { ensurePlayerProfile } = await import('./app.js?perf-lazy=aggregate-answer');
        const p = await ensurePlayerProfile('#C');
        assert.equal(p?.name, 'Gamma');
        assert.equal(requests.length, 1, 'aggregate payload reused, no second 4.6MB fetch');
    } finally { globalThis.fetch = realFetch; delete els.memberDate; }
});

test('behavior: ensureRankings fetches once, renders rows, and caches', async () => {
    const requests = [];
    const realFetch = globalThis.fetch;
    els.rankingsTable = { innerHTML: '', className: '' };
    els.rankingFreshness = { textContent: '', dataset: {} };
    els.rankingWindowToggle = { hidden: false, textContent: '' };
    els.rankingType = { value: 'players' };
    els.rankingScope = { value: 'global' };
    const snapshot = { rankings: { players: { global: {
        locationName: 'Global', fetchedAt: '2026-12-30T00:00:00Z',
        items: [{ rank: 1, name: 'Leader', tag: '#L', trophies: 12345 }],
    } } } };
    globalThis.fetch = async url => {
        requests.push(String(url));
        if (String(url).endsWith('/history/rankings')) return reply(snapshot);
        throw new Error(`unexpected request ${url}`);
    };
    try {
        const { ensureRankings } = await import('./app.js?perf-lazy=rankings');
        assert.equal(requests.length, 0, 'importing app.js does not fetch rankings');
        await ensureRankings();
        assert.equal(requests.length, 1);
        assert.match(requests[0], /\/history\/rankings$/);
        assert.match(els.rankingsTable.innerHTML, /Leader/);
        await ensureRankings();
        assert.equal(requests.length, 1, 'second view uses the cached snapshot');
    } finally { globalThis.fetch = realFetch; }
});

test('behavior: a failed rankings fetch renders the error state and does not refetch', async () => {
    const requests = [];
    const realFetch = globalThis.fetch;
    els.rankingsTable = { innerHTML: '' };
    els.rankingFreshness = { textContent: '', dataset: {} };
    els.rankingWindowToggle = { hidden: false, textContent: '' };
    els.rankingType = { value: 'players' };
    els.rankingScope = { value: 'global' };
    globalThis.fetch = async url => {
        requests.push(String(url));
        return url.includes('/history/') ? reply({ error: 'nope' }, false, 503) : reply({}, false, 503);
    };
    try {
        const { ensureRankings } = await import('./app.js?perf-lazy=rankings-fail');
        await ensureRankings();
        assert.equal(requests.filter(u => u.includes('/history/rankings')).length, 1);
        assert.match(els.rankingsTable.innerHTML, /Data unavailable/);
        await ensureRankings();
        assert.equal(requests.filter(u => u.includes('/history/rankings')).length, 1, 'the failed snapshot is cached, no refetch loop');
    } finally { globalThis.fetch = realFetch; }
});
