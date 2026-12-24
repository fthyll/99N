// Run: node --test js/p8-data.test.mjs
// P8 data-correctness fixes (B2..B10, L1..L4), pinned against the real
// snapshot files where the bug was observed. See .hermes/plans/p8-audit-data.md.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mergeWarLog } from './warmerge.js';
import { warResult, warOverview } from './war-history.js';
import { renderWarRaidAnalytics } from './warraid-analytics.js';
import * as RW from './render-war.js';
const { getWarSummaryHtml } = RW;
import { raidWeekendState, renderRaidAttendance, renderRaidSummary } from './render-raid.js';
import { memberProfileFallback, renderPlayerProfile } from './player-profile.js';
import { renderRankings } from './render-rankings.js';
import * as C from './constants.js';
import { renderCharts } from './charts.js';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const json = (p) => JSON.parse(read(p));
const app = read('js/app.js');
// Pinned copies of rows the scrapers prune: warlog.json keeps the last 50
// wars, raid retention drops old weekends. Live data still feeds the sweeps.
const CWL_ITEM = json('js/fixtures/warlog-cwl-20261209.json');
// One raid member + their attacks from raid_20261211.
const RAID = json('js/fixtures/raid-20261211-snapshot.json');

function loadWars() {
    const wars = json('data/war_stats_index.json').slice().reverse()
        .map(f => ({ ...json(`data/war_stats/${f}`), filename: f }));
    const items = json('data/warlog_stats/warlog.json').items;
    if (!items.some(i => i.endTime === CWL_ITEM.endTime)) items.push(CWL_ITEM);
    const leftovers = mergeWarLog(wars, items);
    return [...wars, ...leftovers];
}
const cwlRow = () => loadWars().find(w => w.filename === 'warlog_20261209T093640.000Z');

test('B2: warlog API result wins over the star rule (CWL season tie)', () => {
    const wars = loadWars();
    const cwl = cwlRow();
    assert.equal(cwl.result, 'tie');
    assert.equal(warResult(cwl), 'draw');
    const o = warOverview(wars);
    // Counts move with every CI data commit; pin the invariant, not the snapshot.
    assert.equal(o.wins + o.losses + o.draws, o.decided);
    assert.ok(o.draws >= 1, 'the CWL season tie counts as a draw');
    // KPI and the result filter must share the rule, not re-implement it.
    assert.match(app, /import \{[^}]*warResult[^}]*\} from '\.\/war-history\.js'/);
    assert.doesNotMatch(app, /cs > os \|\|/);
    assert.doesNotMatch(app, /if \(clanStars > oppStars\) result = 'victory'/);
});

test('B3: top war stars does not double count the first war', () => {
    const els = {};
    globalThis.document = { getElementById: id => els[id] ??= { innerHTML: '' } };
    try { renderWarRaidAnalytics(loadWars(), []); } finally { delete globalThis.document; }
    // Independent recount from the raw rosters: each ended war counted once.
    const tally = new Map();
    for (const w of loadWars()) {
        if (w.state !== 'warEnded' || !Array.isArray(w.clan?.members)) continue;
        for (const m of w.clan.members) {
            const a = m.attacks || [];
            if (!a.length) continue;
            const t = tally.get(m.tag) || { name: m.name, stars: 0, attacks: 0, wars: 0 };
            t.stars += a.reduce((s, x) => s + (x.stars || 0), 0); t.attacks += a.length; t.wars++;
            tally.set(m.tag, t);
        }
    }
    const top = [...tally.values()].sort((a, b) => b.stars - a.stars || b.attacks - a.attacks || a.name.localeCompare(b.name))[0];
    assert.match(els.warAnalytics.innerHTML, new RegExp(`${top.name} · ${top.stars}★`));
    assert.match(els.warAnalytics.innerHTML, new RegExp(`${top.attacks} attacks across ${top.wars} wars`));
});

test('B4: war detail Avg % = roster destruction / roster attacks', () => {
    // clan.attacks (final count) is deliberately larger than the frozen roster.
    const war = { clan: { attacks: 10, members: [
        { attacks: [{ destructionPercentage: 100 }, { destructionPercentage: 85.8 }] },
        { attacks: [{ destructionPercentage: 92.9 }] }, { attacks: [] }] } };
    assert.equal(RW.warAvgDestruction?.(war), '92.9');
    assert.equal(RW.warAvgDestruction?.({ clan: { attacks: 5, members: [] } }), '0.0');
});

test('B5: member picker offers only snapshot dates, newest first', () => {
    const index = json('data/clan_stats_index.json');
    const dates = C.memberSnapshotDates?.(index);
    const fromIndex = index.map(f => f.match(/(\d{4})(\d{2})(\d{2})/)).filter(Boolean).map(m => `${m[1]}-${m[2]}-${m[3]}`);
    assert.equal(dates[0], fromIndex[0], 'newest snapshot first');
    assert.ok(dates.every(d => fromIndex.includes(d)), 'only dates that have a snapshot');
    assert.equal(dates.length, index.length);
    assert.doesNotMatch(app, /availableMemberDates\.push\(todayStr\)/);
});

test('B6: an ended weekend never reads "in progress" / "this weekend"', () => {
    const latest = RAID;
    assert.equal(latest.state, 'ongoing');
    assert.equal(raidWeekendState(latest, Date.parse('2026-12-22T12:00:00Z')).key, 'snapshot');
    const els = {};
    globalThis.document = { getElementById: id => els[id] ??= { innerHTML: '', textContent: '' } };
    try { renderRaidAttendance([latest], latest.members); } finally { delete globalThis.document; }
    assert.doesNotMatch(els.raidAttendanceWeekend.textContent, /in progress/);
    assert.match(els.raidAttendanceWeekend.textContent, /ended/);
    assert.match(app, /raidWeekendState\(raid\)\?\.key === 'ongoing' \? 'this' : 'last'/);
});

test('B7: returning to the newest date restores the full profiles', () => {
    assert.match(app, /latestProfiles/);
    const body = app.slice(app.indexOf('async function handleMemberDateChange'), app.indexOf('function filterWarHistory'));
    assert.match(body, /dateValue === availableMemberDates\[0\]/);
});

test('B8: fallback profile never claims "Not in a clan"', () => {
    const fb = memberProfileFallback({ tag: '#A', name: 'n' }, {});
    const out = renderPlayerProfile(fb);
    assert.doesNotMatch(out, /Not in a clan/);
    const withClan = renderPlayerProfile(memberProfileFallback({ tag: '#A', name: 'n' }, {}, { tag: '#2J0YP2LQL', name: '99N' }));
    assert.match(withClan, /pp-clan-name[^]*99N/);
});

test('B9: missing war fields render "—", never NaN / undefined', () => {
    const w = { state: 'warEnded', startTime: '20260101T000000.000Z', endTime: '20260102T000000.000Z', clan: { name: '99N' }, opponent: {}, summaryOnly: true };
    const out = getWarSummaryHtml(w, new Date());
    assert.doesNotMatch(out, /NaN|undefined/);
    const cwl = cwlRow();
    const card = getWarSummaryHtml(cwl, new Date()).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
    assert.match(card, /— attacks/);
    assert.doesNotMatch(card, / 0 attacks/);
});

test('B10: finished war win probability follows the real result', () => {
    const w = { state: 'warEnded', teamSize: 5, endTime: '20200101T000000.000Z',
        clan: { stars: 10, destructionPercentage: 90, attacks: 10, members: [] },
        opponent: { stars: 10, destructionPercentage: 80, attacks: 10, members: [] } };
    assert.equal(RW.calculateWinProbability?.(w, []), 100);
    assert.equal(RW.calculateWinProbability?.({ ...w, result: 'tie' }, []), 0);
});

test('L1: profile and rankings stamps use the WIB freshness format', () => {
    const p = renderPlayerProfile({ tag: '#A', name: 'n' }, { fetchedAt: '2026-12-16T19:23:02Z' });
    assert.match(p, /Synced 17 Dec, 02:23 WIB/);
    const els = {};
    globalThis.document = { getElementById: id => els[id] ??= { innerHTML: '', textContent: '' } };
    try {
        renderRankings({ rankings: { players: { global: { locationName: 'Global', fetchedAt: '2026-12-16T19:23:07Z', items: [{ rank: 1, name: 'x' }] } } } }, 'players', 'global');
    } finally { delete globalThis.document; }
    assert.match(els.rankingFreshness.textContent, /synced 17 Dec, 02:23 WIB/);
});

test('L2: war card date is the WIB day; warlog-only rows say "ended"', () => {
    const late = { state: 'warEnded', teamSize: 5, attacksPerMember: 2, startTime: '20261128T235923.000Z', endTime: '20261129T235923.000Z',
        clan: { name: '99N', stars: 1, attacks: 1 }, opponent: { name: 'R', stars: 0, attacks: 0 } };
    assert.match(getWarSummaryHtml(late, new Date()), /datetime="2026-11-29"/);
    const out = getWarSummaryHtml({ ...late, summaryOnly: true }, new Date());
    assert.match(out, /ended 2026-11-30/);
});

test('L3: profile panel shows readable role, preference and season', () => {
    const out = renderPlayerProfile({ tag: '#A', name: 'n', role: 'coLeader', warPreference: 'out',
        leagueHistory: [{ leagueSeasonId: 1792990800, leagueTrophies: 1 }] });
    const text = out.replace(/<[^>]+>/g, ' ');
    assert.match(text, /Role\s+Co-leader/);
    assert.match(text, /War preference\s+Opted out/);
    assert.match(text, /2026-10-26/);
    assert.doesNotMatch(text, /1792990800/);
    assert.match(renderPlayerProfile({ tag: '#A', name: 'n', role: 'admin', warPreference: 'in' }).replace(/<[^>]+>/g, ' '), /Elder[^]*Opted in/);
});

test('L4: raid damage is labelled as a summed percentage', () => {
    const els = {};
    globalThis.document = { getElementById: id => els[id] ??= { innerHTML: '' }, querySelectorAll: () => [] };
    try { renderRaidSummary(RAID, []); } finally { delete globalThis.document; }
    assert.match(els.raidSummaryTableBody.innerHTML, /data-label="Damage"[^>]*>501%/);
    assert.match(read('index.html'), /data-sort="damage"[\s\S]{0,200}?aria-label="Total damage, sum of district destruction percent per attack"/);
});

test('Goldpass countdown parses the full CoC stamp (08:00 UTC)', () => {
    assert.match(app, /parseCoCDate\(clanMeta\.goldpass\.endTime\)/);
});

test('Stars trend excludes CWL season-summary rows and says so', () => {
    const hosts = {
        starsTrendData: { innerHTML: '' }, efficiencyData: { innerHTML: '' },
        statsRangeNote: { textContent: '', classList: { toggle() {} } },
        starsTrendScope: { textContent: '' },
        starsTrendChart: { getContext: () => null }, efficiencyChart: { getContext: () => null },
    };
    globalThis.document = { getElementById: id => hosts[id] ?? null, documentElement: {} };
    globalThis.getComputedStyle ??= () => ({ getPropertyValue: () => '0 0 0' });
    const Real = Date;
    globalThis.Date = class extends Real {
        constructor(...a) { return a.length ? new Real(...a) : new Real('2026-12-22T12:00:00Z'); }
        static now() { return new Real('2026-12-22T12:00:00Z').getTime(); }
    };
    try { renderCharts(loadWars(), 'month'); } finally { globalThis.Date = Real; delete globalThis.document; }
    // The season row would plot stars summed over 7 rounds (>100%).
    const cwl = cwlRow();
    const seasonPct = (cwl.clan.stars / (cwl.teamSize * 3) * 100).toFixed(1);
    assert.ok(Number(seasonPct) > 100);
    assert.ok(!hosts.starsTrendData.innerHTML.includes(`>${seasonPct}<`), 'CWL season row plotted');
    const m = hosts.starsTrendScope.textContent.match(/(\d+) finished wars? · CWL season totals excluded/);
    assert.ok(m, hosts.starsTrendScope.textContent);
    assert.equal((hosts.starsTrendData.innerHTML.match(/<tr><th scope="row"/g) || []).length, Number(m[1]), 'one row per counted war');
});
