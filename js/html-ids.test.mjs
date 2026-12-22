// Run: node --test js/html-ids.test.mjs
// getElementById returns the FIRST match, so a duplicated id silently leaves
// every later copy empty. Also pins the hosts that JS writes error/freshness
// text into, so a renamed element fails here instead of showing nothing.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = f => readFileSync(new URL(f, import.meta.url), 'utf8');
const html = read('../index.html');
const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]);

test('index.html has no duplicate ids', () => {
    const dupes = [...new Set(ids.filter((v, i) => ids.indexOf(v) !== i))];
    assert.deepEqual(dupes, []);
});

test('members toolbar and list hooks exist once each', () => {
    for (const id of ['memberTitle', 'memberCount', 'memberDate', 'sortBy', 'resetMembersFilters', 'memberSearch',
        'memberTownHallFilter', 'memberWarPreferenceFilter', 'memberList', 'drawerClose'])
        assert.equal(ids.filter(x => x === id).length, 1, id);
});

test('archive analytics hosts exist once each', () => {
    for (const id of ['warAnalytics', 'raidAnalytics'])
        assert.equal(ids.filter(x => x === id).length, 1, id);
});

test('ids that JS writes into exist in index.html', () => {
    const app = read('./app.js');
    const raidCatch = app.slice(app.indexOf('Could not load raid history'));
    const host = raidCatch.match(/getElementById\("([^"]+)"\)/)?.[1];
    assert.ok(host && ids.includes(host), `raid failure host #${host} missing`);
    const rankings = read('./render-rankings.js');
    for (const [, id] of rankings.matchAll(/getElementById\('([^']+)'\)/g))
        assert.ok(ids.includes(id), `render-rankings reads #${id}, not in index.html`);
});
