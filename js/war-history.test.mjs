// Run: node --test js/war-history.test.mjs
// Wars tab: result/type derivation, overview metrics, search + sort, and the
// card / attack-row markup (escaped, local images only, star glyphs, no
// transition-all, toolbar hooks present in index.html).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { warResult, warType, warOverview, matchesWarQuery, sortWars } from './war-history.js';
import { getWarSummaryHtml, renderAtkSmall, warOverviewMarkup } from './render-war.js';

const PAYLOAD = '<img src=x onerror=alert(1)>';
const side = (name, stars, dest, extra = {}) => ({
    tag: '#T' + name.length, name, stars, destructionPercentage: dest, attacks: 3,
    badgeUrls: { small: 'https://api-assets.clashofclans.com/badges/70/x.png' }, ...extra,
});
const war = (cs, os, cd = 90, od = 90, extra = {}) => ({
    state: 'warEnded', teamSize: 5, attacksPerMember: 2,
    startTime: '20261201T000000.000Z', endTime: '20261202T000000.000Z',
    clan: side('99N', cs, cd), opponent: side('Rivals', os, od), filename: 'war_a.json', ...extra,
});

test('warResult: stars first, destruction breaks ties, undecided is null', () => {
    assert.equal(warResult(war(30, 20)), 'victory');
    assert.equal(warResult(war(20, 30)), 'loss');
    assert.equal(warResult(war(30, 30, 99, 98)), 'victory');
    assert.equal(warResult(war(30, 30, 98, 99)), 'loss');
    assert.equal(warResult(war(30, 30, 99, 99)), 'draw');
    assert.equal(warResult(war(30, 20, 90, 90, { state: 'inWar' })), null);
});

test('warType: CWL when one attack per member, otherwise regular', () => {
    assert.equal(warType(war(1, 1, 1, 1, { attacksPerMember: 1 })), 'cwl');
    assert.equal(warType(war(1, 1)), 'regular');
});

test('warOverview counts only decided wars and names CWL scope', () => {
    const o = warOverview([war(30, 20), war(10, 20), war(5, 5, 50, 50), war(9, 1, 1, 1, { state: 'inWar' }),
        war(100, 90, 1, 1, { attacksPerMember: 1 })]);
    assert.deepEqual(o, { total: 5, decided: 4, wins: 2, losses: 1, draws: 1, winRate: 50, stars: 145, cwl: 1 });
    assert.equal(warOverview([]).winRate, null);
});

test('matchesWarQuery: opponent name or tag, case-insensitive, empty matches all', () => {
    const w = war(1, 1);
    assert.ok(matchesWarQuery(w, ''));
    assert.ok(matchesWarQuery(w, '  rIvA '));
    assert.ok(matchesWarQuery(w, w.opponent.tag.toLowerCase()));
    assert.ok(!matchesWarQuery(w, 'zzz'));
    assert.ok(matchesWarQuery({ ...w, opponent: {} }, ''));
});

test('sortWars: newest keeps live wars first; oldest, stars and margin', () => {
    const now = new Date('2026-12-10T00:00:00Z');
    const a = war(10, 0, 1, 1, { startTime: '20261101T000000.000Z', endTime: '20261102T000000.000Z', filename: 'a' });
    const b = war(30, 29, 1, 1, { startTime: '20261201T000000.000Z', endTime: '20261202T000000.000Z', filename: 'b' });
    const live = war(5, 5, 1, 1, { state: 'inWar', startTime: '20261009T000000.000Z', endTime: '20261211T000000.000Z', filename: 'live' });
    const ids = (k) => sortWars([a, b, live], k, now).map(w => w.filename);
    assert.deepEqual(ids('newest'), ['live', 'b', 'a']);
    assert.deepEqual(ids(undefined), ['live', 'b', 'a']);
    assert.deepEqual(ids('oldest'), ['live', 'a', 'b']);
    assert.deepEqual(ids('stars'), ['b', 'a', 'live']);
    assert.deepEqual(ids('margin'), ['a', 'b', 'live']);
});

test('war card: escaped names, no remote badge, result chip, type and date', () => {
    const w = war(30, 20);
    w.opponent.name = PAYLOAD;
    const out = getWarSummaryHtml(w, new Date('2026-12-10T00:00:00Z'));
    assert.ok(!out.includes(PAYLOAD));
    assert.match(out, /&lt;img src=x/);
    assert.doesNotMatch(out, /src="https?:/);
    assert.match(out, /data-result="victory"/);
    assert.match(out, /uppercase tracking-widest leading-none[^>]*>Victory<\/p>/);
    assert.match(out, /2026-12-01/);
    assert.match(out, />Regular</);
    const cwl = getWarSummaryHtml({ ...war(100, 90), attacksPerMember: 1, opponent: { stars: 90, destructionPercentage: 0, badgeUrls: {} }, summaryOnly: true }, new Date());
    assert.match(cwl, />CWL</);
    assert.match(cwl, /CWL season/);
});

test('war card crests: local clan badges, letter plate only when no local badge', async () => {
    const { CLAN_BADGES } = await import('./clan-badges.js');
    const { existsSync } = await import('node:fs');
    const tags = Object.keys(CLAN_BADGES);
    assert.ok(tags.includes('#2J0YP2LQL'), 'our clan badge is mapped');
    for (const t of tags) assert.ok(existsSync(new URL(`../${CLAN_BADGES[t]}`, import.meta.url)), `${t} badge file exists`);
    const opp = tags.find(t => t !== '#2J0YP2LQL');
    const w = war(30, 20);
    w.clan.tag = '#2J0YP2LQL';
    w.opponent.tag = opp;
    const out = getWarSummaryHtml(w, new Date('2026-12-10T00:00:00Z'));
    assert.match(out, new RegExp(`<img[^>]*class="wr-crest[^"]*"[^>]*src="${CLAN_BADGES['#2J0YP2LQL']}"`));
    assert.match(out, new RegExp(`src="${CLAN_BADGES[opp]}"`));
    assert.doesNotMatch(out, /src="https?:/);
    // Unknown tag (no local file) keeps the lettered plate.
    const u = war(30, 20); u.opponent.tag = '#NOPE'; u.opponent.name = 'Zeta';
    assert.match(getWarSummaryHtml(u, new Date()), /<span class="wr-crest" aria-hidden="true">Z<\/span>/);
});

test('attack row: local TH icon, star glyphs with label, destruction bar, no transition-all', () => {
    const out = renderAtkSmall({ defenderTag: '#D', stars: 2, destructionPercentage: 87, order: 3 },
        { '#D': { name: PAYLOAD, th: 17, pos: 4 } }, false, 16);
    assert.match(out, /assets\/th\/Town_Hall17\.webp/);
    assert.match(out, /aria-label="2 of 3 stars"/);
    assert.equal((out.match(/class="star on"/g) || []).length, 2);
    assert.match(out, /style="width: 87%"/);
    assert.ok(!out.includes(PAYLOAD));
    assert.doesNotMatch(out, /transition-all|ponytail/);
    const unknown = renderAtkSmall({ defenderTag: '#X', stars: 0, destructionPercentage: 0 }, {});
    assert.doesNotMatch(unknown, /Town_Hall\?/);
});

test('overview markup renders six metrics with scope note', () => {
    const out = warOverviewMarkup({ total: 5, decided: 4, wins: 2, losses: 1, draws: 1, winRate: 50, stars: 145, cwl: 1 });
    for (const label of ['Total wars', 'Wins', 'Losses', 'Draws', 'Win rate', 'War stars']) assert.match(out, new RegExp(`>${label}<`));
    assert.match(out, /50%/);
    assert.match(out, /incl\. 1 CWL/);
    assert.match(warOverviewMarkup(warOverview([])), /—/);
});

test('index.html wars toolbar has search, sort and overview hosts inside #section-war', () => {
    const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
    const war = html.slice(html.indexOf('id="section-war"'), html.indexOf('id="section-rankings"'));
    for (const id of ['warOverview', 'warSearch', 'warSort', 'warStartDate', 'warEndDate', 'resetWarFilters', 'warHistoryControls', 'backToWarList'])
        assert.match(war, new RegExp(`id="${id}"`), id);
    const sort = war.slice(war.indexOf('id="warSort"'), war.indexOf('</select>', war.indexOf('id="warSort"')));
    assert.deepEqual([...sort.matchAll(/value="([^"]+)"/g)].map(m => m[1]), ['newest', 'oldest', 'stars', 'margin']);
    assert.doesNotMatch(war, /transition-all/);
});
