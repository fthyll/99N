// Run: node --test js/p18-bugs.test.mjs
// Regression pins for the six bugs in .hermes/plans/p17-audit-bugs.md.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { sortWars } from './war-history.js';
import { rankingsMarkup, renderRankings, setRankingOwners } from './render-rankings.js';

const src = f => readFileSync(new URL(f, import.meta.url), 'utf8');
const fnBody = (code, name) => {
    const start = code.indexOf(`function ${name}(`);
    assert.ok(start >= 0, `${name} exists`);
    return code.slice(start, code.indexOf('\n}\n', start));
};

test('bug 1: initFreshness reuses one freshness interval across re-inits', () => {
    const body = fnBody(src('./app.js'), 'initFreshness');
    assert.doesNotMatch(body, /^\s*setInterval\(paintFreshness/m, 'bare setInterval stacks per init()');
    assert.match(body, /freshTimer \|\|= setInterval\(paintFreshness, 60000\)/);
});

test('bug 2: stars/margin sorts put CWL season totals after single wars', () => {
    const now = new Date('2030-01-01T00:00:00Z');
    const war = (startTime, s, o, extra = {}) => ({ startTime, endTime: '20200101T000000.000Z', clan: { stars: s }, opponent: { stars: o }, ...extra });
    const season = war('20261201T000000.000Z', 428, 247, { summaryOnly: true, attacksPerMember: 1 });
    const a = war('20261202T000000.000Z', 104, 103), b = war('20261203T000000.000Z', 90, 60);
    for (const key of ['stars', 'margin']) {
        const out = sortWars([season, a, b], key, now);
        assert.equal(out.at(-1), season, key);
        assert.equal(out.length, 3, key);
    }
    assert.deepEqual(sortWars([season, a, b], 'stars', now).slice(0, 2), [a, b]);
    assert.deepEqual(sortWars([season, a, b], 'margin', now).slice(0, 2), [b, a]);
    assert.deepEqual(sortWars([a, season, b], 'newest', now), [b, a, season]);
    assert.deepEqual(sortWars([a, season, b], 'oldest', now), [season, a, b]);
});

test('bug 3: unknown war detail falls back to #war with a message', () => {
    const body = fnBody(src('./app.js'), 'loadWarDetail');
    assert.match(body, /else\s*{/);
    assert.match(body, /showWarList\(false\)/);
    assert.match(body, /history\.replaceState\(null, '', '#war'\)/);
    assert.match(body, /routedHash = '#war'/);
    assert.match(body, /War not found/);
});

test('bug 4: player location rankings explain International is not a country', () => {
    const els = {};
    const option = { disabled: false, title: '' };
    global.document = {
        getElementById: id => els[id] ??= { innerHTML: '', textContent: '', hidden: false, dataset: {} },
        querySelector: sel => (sel === '#rankingScope option[value="clanLocation"]' ? option : null),
    };
    const snap = { rankings: { players: { global: { items: [] } }, clans: { global: { items: [] }, clanLocation: { items: [] } } } };
    setRankingOwners({ tag: '#X', memberList: [], location: { id: 32000006, name: 'International', isCountry: false } });
    renderRankings(snap, 'players', 'clanLocation');
    assert.match(els.rankingsTable.innerHTML, /only available for countries/);
    assert.match(els.rankingsTable.innerHTML, /International/);
    assert.doesNotMatch(els.rankingsTable.innerHTML, /next successful daily API sync/);
    assert.equal(option.disabled, true);
    renderRankings(snap, 'clans', 'global');
    assert.equal(option.disabled, false, 'clan rankings exist for International');
    setRankingOwners({ tag: '#X', memberList: [], location: { id: 32000107, name: 'Indonesia', isCountry: true } });
    renderRankings(snap, 'players', 'global');
    assert.equal(option.disabled, false, 'country clans keep the option');
    delete global.document;
});

test('bugs 5+6: clipped names carry a title with the full escaped name', () => {
    const html = rankingsMarkup([{ rank: 1, name: 'A"<b>', tag: '#T' }], 'clans', {});
    assert.match(html, /<span class="rk-name" title="A&quot;&lt;b&gt;">/);
    assert.match(src('./render-war.js'), /<p class="wd-member-name" title="\$\{esc\(m\.name\)\}">/);
});

test('Stats reload button has an aria-label like the others', () => {
    const btns = src('../index.html').match(/<button[^>]*window\.syncData\(\)[^>]*>/g);
    assert.equal(btns.length, 8); // 7 + Cards tab (P16)
    for (const b of btns) assert.match(b, /aria-label="/, b);
});
