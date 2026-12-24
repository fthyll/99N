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
        'memberTownHallFilter', 'memberWarPreferenceFilter', 'memberList', 'pageTitle', 'clanBadge', 'viewTitle', 'crumbClan', 'themeToggle'])
        assert.equal(ids.filter(x => x === id).length, 1, id);
});

test('Card Studio controls and preview exist once each, labelled', () => {
    for (const id of ['tab-cards', 'section-cards', 'cardPlayer', 'cardTypeGroup', 'cardDesigns', 'cardHero', 'cardBg',
        'cardPreview', 'cardDownload', 'cardShare'])
        assert.equal(ids.filter(x => x === id).length, 1, id);
    for (const id of ['cardPlayer', 'cardHero', 'cardBg'])
        assert.match(html, new RegExp(`<label[^>]*for="${id}"`), `label for #${id}`);
    assert.match(html, /id="cardPreview"[^>]*role="img"[^>]*aria-label=/);
});

test('archive analytics hosts exist once each', () => {
    for (const id of ['warAnalytics', 'raidAnalytics'])
        assert.equal(ids.filter(x => x === id).length, 1, id);
});

test('ids that JS writes into exist in index.html', () => {
    // The raid failure is painted by the render-raid hosts (null = failed load).
    const raid = read('./render-raid.js');
    for (const [, id] of raid.matchAll(/getElementById\('([^']+)'\)/g))
        assert.ok(ids.includes(id), `render-raid reads #${id}, not in index.html`);
    const rankings = read('./render-rankings.js');
    for (const [, id] of rankings.matchAll(/getElementById\('([^']+)'\)/g))
        assert.ok(ids.includes(id), `render-rankings reads #${id}, not in index.html`);
});
