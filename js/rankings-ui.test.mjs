// Run: node --test js/rankings-ui.test.mjs
// Rankings tab: medal classes for 1/2/3, previous-rank delta text, our-clan /
// our-member highlight, local images only, escaping, empty state.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rankMedal, rankDelta, oursKind, rankingsMarkup } from './render-rankings.js';

const PAYLOAD = '<img src=x onerror=alert(1)>';
const REMOTE = 'https://api-assets.clashofclans.com/badges/70/x.png';

test('rankMedal: gold/silver/bronze for 1/2/3, empty otherwise', () => {
    assert.equal(rankMedal(1), 'gold');
    assert.equal(rankMedal(2), 'silver');
    assert.equal(rankMedal('3'), 'bronze');
    for (const r of [0, 4, 50, null, undefined, 'x', -1, 1.5]) assert.equal(rankMedal(r), '', String(r));
});

test('rankDelta: up/down/same/new/none with text', () => {
    assert.deepEqual(rankDelta(1, 3), { dir: 'up', text: '↑ 2', label: 'up 2 places' });
    assert.deepEqual(rankDelta(5, 4), { dir: 'down', text: '↓ 1', label: 'down 1 place' });
    assert.deepEqual(rankDelta(7, 7), { dir: 'same', text: '–', label: 'no change' });
    assert.deepEqual(rankDelta(9, -1), { dir: 'new', text: 'New', label: 'new entry' });
    assert.deepEqual(rankDelta(9, 0), { dir: 'new', text: 'New', label: 'new entry' });
    for (const prior of [null, undefined, 'x']) assert.equal(rankDelta(9, prior).dir, 'none');
    assert.equal(rankDelta(null, 3).dir, 'none');
});

test('oursKind: our clan row, our member row, row of a player in our clan', () => {
    const ours = { clanTag: '#2J0YP2LQL', memberTags: new Set(['#P1']) };
    assert.equal(oursKind({ tag: '#2J0YP2LQL' }, ours), 'clan');
    assert.equal(oursKind({ tag: '#P1' }, ours), 'member');
    assert.equal(oursKind({ tag: '#PX', clan: { tag: '#2J0YP2LQL' } }, ours), 'member');
    assert.equal(oursKind({ tag: '#PX', clan: { tag: '#OTHER' } }, ours), '');
    assert.equal(oursKind({ tag: '#P1' }, undefined), '');
    assert.equal(oursKind({ tag: '' }, { clanTag: '', memberTags: new Set(['']) }), '');
});

test('markup: medals, delta, ours highlight, local league icon, numbers right-aligned', () => {
    const rows = [
        { rank: 1, previousRank: 3, name: 'A', tag: '#A', trophies: 6000, leagueTier: { name: 'Legend League', iconUrls: { small: REMOTE } }, clan: { name: 'C', tag: '#C', badgeUrls: { small: REMOTE } } },
        { rank: 2, previousRank: 2, name: 'B', tag: '#P1', trophies: 5900 },
        { rank: 3, previousRank: -1, name: 'C', tag: '#X', trophies: 5800 },
        { rank: 4, previousRank: 1, name: 'D', tag: '#Y', trophies: 5700 },
    ];
    const out = rankingsMarkup(rows, 'players', { memberTags: new Set(['#P1']) });
    assert.match(out, /<tr class="rk-row rk-gold"/);
    assert.match(out, /<tr class="rk-row rk-silver rk-ours"/);
    assert.match(out, /<tr class="rk-row rk-bronze"/);
    assert.match(out, /rk-delta rk-up[^>]*><span aria-hidden="true">↑ 2/);
    assert.match(out, /rk-delta rk-new[^>]*><span aria-hidden="true">New/);
    assert.match(out, /rk-delta rk-down[^>]*><span aria-hidden="true">↓ 3/);
    assert.match(out, /assets\/fankit\/league\/icon-hv-league-legend-1\.webp/);
    assert.match(out, /<td class="rk-val num">6,000/);
    assert.match(out, /Our member/);
    assert.match(out, /alt="Legend League"/);
    assert.match(out, /<td class="rk-detail">C<\/td>/, 'league text dropped when its emblem shows');
    assert.match(out, /No clan/);
});

test('markup: clan rows get the local decorative shield, never a remote badge', () => {
    const out = rankingsMarkup([{ rank: 1, name: 'K', tag: '#K', clanPoints: 50000, clanLevel: 20, members: 50, location: { name: 'France' }, badgeUrls: { small: REMOTE } }], 'clans', { clanTag: '#K' });
    assert.match(out, /src="assets\/fankit\/shield\/standard-shield\.webp" alt=""/);
    assert.match(out, /Lv 20 · 50 members · France/);
    assert.match(out, /Our clan/);
    assert.doesNotMatch(out, /api-assets|https?:/);
});

test('markup escapes every snapshot string', () => {
    const out = rankingsMarkup([{ rank: 1, name: PAYLOAD, tag: PAYLOAD, trophies: 1, clan: { name: PAYLOAD, tag: PAYLOAD }, builderBaseLeague: { name: PAYLOAD } }], 'builderBasePlayers', {});
    assert.doesNotMatch(out, /<img src=x/);
    assert.match(out, /&lt;img src=x/);
    const clan = rankingsMarkup([{ rank: 1, name: PAYLOAD, tag: PAYLOAD, location: { name: PAYLOAD } }], 'capitalClans', {});
    assert.doesNotMatch(clan, /<img src=x/);
});
