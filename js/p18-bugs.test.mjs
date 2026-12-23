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
