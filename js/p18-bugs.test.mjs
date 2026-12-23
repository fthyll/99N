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
