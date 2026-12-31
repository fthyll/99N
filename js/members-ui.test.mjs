// Run: node --test js/members-ui.test.mjs
// Members tab: desktop table + mobile cards from one render, header sort keys
// that are exactly the #sortBy option values, escaping, local images only,
// and the zero-result empty state with a reset action.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { membersMarkup, SORTABLE_COLUMNS } from './render-members.js';
import { clanTypeLabel } from './render-about.js';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const sortSelect = html.slice(html.indexOf('id="sortBy"'), html.indexOf('</select>', html.indexOf('id="sortBy"')));
const sortValues = [...sortSelect.matchAll(/<option value="([^"]+)"/g)].map(m => m[1]);
const PAYLOAD = '<img src=x onerror=alert(1)>';
const member = {
    tag: '#P1', name: PAYLOAD, role: 'coLeader', townHallLevel: 18, expLevel: 237,
    trophies: 2049, builderBaseTrophies: 2854, donations: 80, donationsReceived: 3,
    leagueTier: { name: 'Dragon League 29', iconUrls: { small: 'https://api-assets.clashofclans.com/x.png' } },
};

test('every sortable header maps to an existing #sortBy option', () => {
    assert.ok(sortValues.length >= 10, 'sortBy options not found');
    for (const key of Object.values(SORTABLE_COLUMNS)) assert.ok(sortValues.includes(key), key);
});

test('table and cards both render, numbers right-aligned, active header has aria-sort', () => {
    const out = membersMarkup([member], { '#P1': { warStars: 732 } }, { sortKey: 'trophies', total: 1 });
    assert.match(out, /<table class="member-table"/);
    assert.match(out, /<ul class="member-cards"/);
    assert.match(out, /aria-sort="descending"[^>]*>\s*<button[^>]*data-sort-key="trophies"/);
    assert.equal((out.match(/aria-sort=/g) || []).length, 1);
    assert.match(out, /732/);
    assert.match(out, /role-chip role-coLeader">Co-Leader/);
    assert.match(out, /assets\/th\/Town_Hall18\.webp/);
});

test('no header is marked sorted for a sort without a column', () => {
    assert.doesNotMatch(membersMarkup([member], {}, { sortKey: 'league', total: 1 }), /aria-sort=/);
});

test('member strings are escaped and no remote image is emitted', () => {
    const out = membersMarkup([member], {}, { total: 1 });
    assert.ok(!out.includes(PAYLOAD));
    assert.match(out, /&lt;img src=x/);
    assert.doesNotMatch(out, /src="https?:/);
    assert.match(out, /assets\/fankit\/league\/league-badge-dragon\.webp/);
});

test('zero results render the empty state with a reset action', () => {
    const out = membersMarkup([], {}, { total: 49 });
    assert.match(out, /class="empty-state"/);
    assert.match(out, /data-members-reset/);
    assert.doesNotMatch(out, /<table/);
    assert.match(membersMarkup([], {}, { total: 0 }), /No members in this snapshot/);
});

test('clan type renders as a label, unknown values stay escaped text', () => {
    assert.equal(clanTypeLabel('open'), 'Open');
    assert.equal(clanTypeLabel('inviteOnly'), 'Invite only');
    assert.equal(clanTypeLabel('closed'), 'Closed');
    assert.equal(clanTypeLabel(undefined), 'Unknown');
    assert.equal(clanTypeLabel('<b>'), '&lt;b&gt;');
});

test('members markup keeps every hook app.js reads, plus a loading skeleton', () => {
    const app = readFileSync(new URL('./app.js', import.meta.url), 'utf8');
    for (const id of ['memberTitle', 'memberCount', 'memberDate', 'sortBy', 'resetMembersFilters', 'memberSearch',
        'memberTownHallFilter', 'memberWarPreferenceFilter', 'memberList']) {
        assert.equal((html.match(new RegExp(`id="${id}"`, 'g')) || []).length, 1, id);
        if (id !== 'memberTitle') assert.ok(app.includes(id), `app.js no longer reads #${id}`);
    }
    const list = html.slice(html.indexOf('id="memberList"'), html.indexOf('id="section-war"'));
    assert.match(list, /data-skeleton[^>]*aria-busy="true"/);
    for (const role of ['all', 'leader', 'coLeader', 'admin', 'member'])
        assert.match(html, new RegExp(`data-role="${role}"`));
    assert.doesNotMatch(html, /id="drawerClose"/, 'the drawer is gone (P12 top tab bar)');
});
