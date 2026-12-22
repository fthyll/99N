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

test('wars: overview + list say "No wars archived yet" for [], error + Retry for null', async () => {
    const { renderWarOverview, renderWarHistory } = await import('./render-war.js');
    renderWarOverview([]);
    assert.match(els.warOverview.innerHTML, /No wars archived yet/);
    assert.doesNotMatch(els.warOverview.innerHTML, /wo-tile/);
    renderWarOverview(null);
    assert.ok(isError(els.warOverview.innerHTML)); clean(els.warOverview.innerHTML);
    renderWarHistory([]);
    assert.match(els.warHistoryList.innerHTML, /<strong>No wars archived yet<\/strong>/);
    renderWarHistory([], { filtered: true });
    assert.match(els.warHistoryList.innerHTML, /No wars match[\s\S]*data-war-reset/);
    renderWarHistory(null);
    assert.ok(isError(els.warHistoryList.innerHTML)); clean(els.warHistoryList.innerHTML);
});

test('wars: list and overview start with a skeleton in index.html', () => {
    const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
    assert.match(html, /id="warOverview"[^>]*>\s*<div data-skeleton/);
    assert.match(html, /id="warHistoryList"[^>]*>\s*<div data-skeleton/);
});

test('stats charts: [] says no wars archived, null is an error; skeletons end either way', async () => {
    const { renderCharts } = await import('./charts.js');
    const cards = ['starsTrendContainer', 'efficiencyContainer'];
    for (const id of cards) document.getElementById(id).dataset.state = 'loading';
    document.getElementById('topPerformersContainer').innerHTML = '<div data-skeleton></div>';
    renderCharts([]);
    for (const id of cards) assert.equal(els[id].dataset.state, 'empty', id);
    assert.match(els.starsTrendEmpty.innerHTML, /No wars archived yet/);
    assert.match(els.efficiencyEmpty.innerHTML, /No wars archived yet/);
    assert.match(els.topPerformersContainer.innerHTML, /No wars archived yet/);
    assert.equal(els.starsTrendEmpty.hidden, false);
    renderCharts(null);
    for (const id of cards) assert.equal(els[id].dataset.state, 'empty', id);
    for (const id of ['starsTrendEmpty', 'efficiencyEmpty', 'topPerformersContainer']) {
        assert.ok(isError(els[id].innerHTML), id); clean(els[id].innerHTML);
    }
    assert.doesNotMatch(els.topPerformersContainer.innerHTML, /data-skeleton/);
    for (const id of ['starsTrendScope', 'topPerformersScope', 'efficiencyScope']) assert.doesNotMatch(els[id].textContent, /Loading/);
});

test('archive analytics: undefined keeps the skeleton, [] says empty, null is an error', async () => {
    const { renderWarRaidAnalytics } = await import('./warraid-analytics.js');
    document.getElementById('warAnalytics').innerHTML = 'SK';
    document.getElementById('raidAnalytics').innerHTML = 'SK';
    renderWarRaidAnalytics([], undefined);
    assert.match(els.warAnalytics.innerHTML, /No finished wars/);
    assert.equal(els.raidAnalytics.innerHTML, 'SK');
    renderWarRaidAnalytics(undefined, []);
    assert.match(els.raidAnalytics.innerHTML, /No raid snapshots/);
    renderWarRaidAnalytics(null, null);
    assert.ok(isError(els.warAnalytics.innerHTML)); clean(els.warAnalytics.innerHTML);
    assert.ok(isError(els.raidAnalytics.innerHTML)); clean(els.raidAnalytics.innerHTML);
});

test('raids tab: undefined = no weekend archived, null = error, in every host', async () => {
    const R = await import('./render-raid.js');
    const hosts = { renderRaidSummary: 'raidSummaryTableBody', renderRaidAttacks: 'raidAttacksTableBody', renderRaidDefenses: 'raidDefensesTableBody' };
    for (const [fn, id] of Object.entries(hosts)) {
        document.getElementById(id).innerHTML = '';
        R[fn](undefined);
        assert.match(els[id].innerHTML, /No raid weekend archived yet/, fn);
        R[fn](null);
        assert.ok(isError(els[id].innerHTML), fn); clean(els[id].innerHTML);
        assert.match(els[id].innerHTML, /<tr[^>]*><td colspan="\d"/, fn);
    }
    R.renderRaidDashboard(undefined);
    assert.match(els.raidDashboard.innerHTML, /No raid weekend archived yet/);
    R.renderRaidDashboard(null);
    assert.ok(isError(els.raidDashboard.innerHTML));
    assert.equal(els.raidWeekendState.innerHTML, '');
});

test('raid attendance: [] says none archived, null is an error', async () => {
    const R = await import('./render-raid.js');
    R.renderRaidAttendance([], []);
    assert.match(els.raidAttendanceSummary.innerHTML, /No raid weekend archived yet/);
    R.renderRaidAttendance(null, []);
    assert.ok(isError(els.raidAttendanceSummary.innerHTML)); clean(els.raidAttendanceSummary.innerHTML);
});

test('raids tab: dashboard and summary table start with a skeleton in index.html', () => {
    const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
    assert.match(html, /id="raidDashboard"[^>]*>\s*<div data-skeleton/);
    assert.match(html, /id="raidSummaryTableBody"[^>]*>\s*<tr[^>]*>\s*<td colspan="6">\s*<div data-skeleton/);
});

test('rankings: undefined keeps the skeleton, {} = not archived, null = error', async () => {
    const { renderRankings } = await import('./render-rankings.js');
    document.getElementById('rankingsTable').innerHTML = 'SK';
    renderRankings(undefined, 'players', 'global');
    assert.equal(els.rankingsTable.innerHTML, 'SK');
    renderRankings({}, 'players', 'global');
    assert.match(els.rankingsTable.innerHTML, /No leaderboard yet/);
    renderRankings(null, 'players', 'global');
    assert.ok(isError(els.rankingsTable.innerHTML)); clean(els.rankingsTable.innerHTML);
    assert.equal(els.rankingWindowToggle.hidden, true);
    assert.match(els.rankingFreshness.textContent, /could not be loaded/);
});

test('rankings fetch does not depend on the war archive loading', () => {
    const app = readFileSync(new URL('./app.js', import.meta.url), 'utf8');
    const warTry = app.slice(app.indexOf('const warIndex = await fetchWarIndex()'), app.indexOf('Could not load war history'));
    assert.doesNotMatch(warTry, /fetchRankings\(/);
});

test('overview CWL: meta undefined = skeleton, null = error, notInSeason stays a season message', async () => {
    const { renderAbout } = await import('./render-about.js');
    const idx = JSON.parse(readFileSync(new URL('../data/clan_stats_index.json', import.meta.url), 'utf8'));
    const clan = JSON.parse(readFileSync(new URL(`../data/clan_stats/${idx[0]}`, import.meta.url), 'utf8'));
    renderAbout(clan, undefined);
    assert.match(els.aboutContent.innerHTML, /aria-label="Loading CWL standings"/);
    assert.doesNotMatch(els.aboutContent.innerHTML, /Not in a season/);
    renderAbout(clan, null);
    assert.ok(isError(els.aboutContent.innerHTML));
    assert.match(els.aboutContent.innerHTML, /Could not load CWL standings/);
    assert.doesNotMatch(els.aboutContent.innerHTML, /Not in a season/);
    renderAbout(clan, { cwl: { state: 'notInSeason' } });
    assert.match(els.aboutContent.innerHTML, /Not in a season/);
    clean(els.aboutContent.innerHTML);
});

test('overview: tab click and init repaint pass the loaded meta, KPI tiles flag failed war/raid loads', () => {
    const app = readFileSync(new URL('./app.js', import.meta.url), 'utf8');
    assert.doesNotMatch(app, /renderAbout\(latestClanData\)/);
    const warTry = app.slice(app.indexOf('const warIndex = await fetchWarIndex()'), app.indexOf('Could not load war history'));
    assert.doesNotMatch(warTry, /fetchMeta\(/, 'meta must load even when the war archive fails');
    const kpis = app.slice(app.indexOf('function renderKpis('), app.indexOf('function updateHeader('));
    assert.match(kpis, /warsFailed/);
    assert.match(kpis, /raidsFailed/);
    assert.match(kpis, /Data unavailable/);
});

test('profile trend: undefined = loading skeleton, [] = not enough snapshots, null = error', async () => {
    const { renderPlayerTrend, renderPlayerProfile } = await import('./player-profile.js');
    assert.match(renderPlayerTrend(undefined), /data-skeleton[^>]*aria-label="Loading trend"/);
    assert.match(renderPlayerTrend([]), /Not enough archived snapshots/);
    const err = renderPlayerTrend(null);
    // Retry re-runs the dialog's own trend fetch (app.js [data-trend-retry]).
    assert.match(err, /Data unavailable/); assert.match(err, /trend history/); clean(err);
    assert.match(err, /<button type="button" class="btn-reset" data-trend-retry>Retry<\/button>/);
    const app = readFileSync(new URL('./app.js', import.meta.url), 'utf8');
    assert.match(app, /closest\('\[data-trend-retry\]'\)/);
    // The dialog opens before the trend fetch resolves: it must show loading.
    assert.match(renderPlayerProfile({ tag: '#A', name: 'n' }, { trend: undefined }), /Loading trend/);
});

test('fetchPlayerTrend: null when player_trends.json fails, [] when the player has none', async () => {
    const { fetchPlayerTrend } = await import('./api.js');
    const realFetch = global.fetch;
    try {
        global.fetch = async () => { throw new Error('offline'); };
        assert.equal(await fetchPlayerTrend('#A'), null);
        global.fetch = async () => ({ ok: true, json: async () => ({ players: {} }) });
        assert.deepEqual(await fetchPlayerTrend('#A'), []);
    } finally { global.fetch = realFetch; }
});
