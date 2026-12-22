// Run: node --test js/p9-states.test.mjs
// Loading / empty / error contract for every host that renders fetched data:
// undefined = still loading (skeleton stays), [] or {} = loaded but empty
// (say what is empty), null = the fetch failed ("Data unavailable" + Retry).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const els = {};
const el = () => ({ innerHTML: '', textContent: '', hidden: false, dataset: {}, style: {},
    classList: { add() {}, remove() {}, toggle() {} }, setAttribute() {}, removeAttribute() {}, getContext: () => null });
global.document = { getElementById: id => els[id] ??= el(), querySelectorAll: () => [], querySelector: () => null, documentElement: {} };
global.window = {};
global.getComputedStyle = () => ({ getPropertyValue: () => '' });

const { errorState } = await import('./constants.js');
const css = readFileSync(new URL('../css/style.css', import.meta.url), 'utf8');

const isError = html => /Data unavailable/.test(html) && /<button[^>]*onclick="window\.syncData\(\)"[^>]*>Retry<\/button>/.test(html);
const clean = html => assert.doesNotMatch(html.replace(/<[^>]+>/g, ' '), /NaN|undefined|null/);

test('errorState: Data unavailable, names the data, Retry calls syncData, escapes the label', () => {
    const html = errorState('<b>x</b>');
    assert.ok(isError(html), html);
    assert.match(html, /&lt;b&gt;x&lt;\/b&gt;/);
    assert.match(html, /class="empty-state"/);
});

test('P9-STATES css block gives the Retry button a 44px target', () => {
    const block = css.slice(css.indexOf('/* ===== P9-STATES ===== */'));
    assert.ok(css.includes('/* ===== P9-STATES ===== */'), 'block missing');
    assert.match(block, /\.empty-state \.btn-reset[^{]*\{[^}]*min-height: 44px/);
});

test('members: [] says the snapshot is empty, null is an error with Retry', async () => {
    const { membersMarkup, renderMembers } = await import('./render-members.js');
    assert.match(membersMarkup([], {}, { total: 0 }), /No members in this snapshot/);
    const err = membersMarkup(null);
    assert.ok(isError(err), err); clean(err);
    renderMembers(null);
    assert.ok(isError(els.memberList.innerHTML));
});
