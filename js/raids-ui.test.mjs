// Run: node --test js/raids-ui.test.mjs
// Raids tab: weekend state chip, metric cards from the raid payload, loot
// shares for contribution bars, district breakdown, mobile-card labels,
// escaping and no remote images.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const els = {};
global.document = {
    getElementById: id => els[id] ??= { innerHTML: '', textContent: '', className: '', title: '', classList: { add() {}, remove() {} }, setAttribute() {}, removeAttribute() {} },
    querySelectorAll: () => [],
};
global.window = {};
const R = await import('./render-raid.js');

const PAYLOAD = '<img src=x onerror=alert(1)>';
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const raidFile = JSON.parse(readFileSync(new URL('../data/raid_stats_index.json', import.meta.url), 'utf8'))[0];
const real = JSON.parse(readFileSync(new URL(`../data/raid_stats/${raidFile}`, import.meta.url), 'utf8'));
const clone = o => JSON.parse(JSON.stringify(o));

test('weekend state: ended, live, and stale "ongoing" snapshot', () => {
    const now = Date.UTC(2026, 11, 22);
    assert.equal(R.raidWeekendState({ state: 'ended', endTime: '20261214T070000.000Z' }, now).key, 'ended');
    assert.equal(R.raidWeekendState({ state: 'ongoing', endTime: '20261225T070000.000Z' }, now).key, 'ongoing');
    const stale = R.raidWeekendState({ state: 'ongoing', endTime: '20261214T070000.000Z' }, now);
    assert.equal(stale.key, 'snapshot');
    assert.match(stale.note, /before the weekend closed/);
    assert.equal(R.raidWeekendState(null, now), null);
});

test('metrics come from the payload, with log fallbacks', () => {
    const raid = { state: 'ended', capitalTotalLoot: 1000, totalAttacks: 12, enemyDistrictsDestroyed: 7, raidsCompleted: 2,
        offensiveReward: 66, defensiveReward: 22, members: [{ tag: '#A' }, { tag: '#B' }] };
    const m = Object.fromEntries(R.raidMetrics(raid, 10).map(x => [x.key, x]));
    assert.equal(m.weekends.value, 10);
    assert.equal(m.loot.value, 1000);
    assert.equal(m.attacks.value, 12);
    assert.equal(m.districts.value, 7);
    assert.equal(m.offense.value, 66);
    assert.equal(m.defense.value, 22);
    assert.equal(m.loot.icon, 'assets/fankit/resource/icon-cc-resource-capital-gold-big.webp');
    assert.equal(m.offense.icon, 'assets/fankit/raid/icon-hv-raid-medal.webp');

    const bare = { state: 'ongoing', endTime: '20991231T000000.000Z', members: [{ tag: '#A', attacks: 4, capitalResourcesLooted: 300 }, { tag: '#B', attacks: 2, capitalResourcesLooted: 200 }],
        attackLog: [{ districtsDestroyed: 3 }, { districtsDestroyed: 2 }], offensiveReward: 0, defensiveReward: 0 };
    const b = Object.fromEntries(R.raidMetrics(bare, 1).map(x => [x.key, x]));
    assert.equal(b.loot.value, 500);
    assert.equal(b.attacks.value, 6);
    assert.equal(b.districts.value, 5);
    // Medals are only final once the weekend has ended; 0 mid-weekend is not a real reward.
    assert.equal(b.offense.value, null);
    assert.equal(b.defense.value, null);
});

test('loot shares relative to top looter and to the clan total', () => {
    const s = R.lootShares([{ tag: '#A', capitalResourcesLooted: 300 }, { tag: '#B', capitalResourcesLooted: 100 }, { tag: '#C' }]);
    assert.equal(s.get('#A').ofTop, 100);
    assert.ok(Math.abs(s.get("#B").ofTop - 100 / 3) < 1e-9);
    assert.equal(s.get('#B').ofTotal, 25);
    assert.equal(s.get('#C').ofTop, 0);
    assert.equal(R.lootShares([{ tag: '#A' }]).get('#A').ofTotal, 0);
});

test('dashboard renders escaped cards, local icons only, state chip', () => {
    const raid = clone(real);
    raid.state = PAYLOAD;
    R.renderRaidDashboard(raid, [raid, raid]);
    const out = els.raidDashboard.innerHTML + els.raidWeekendState.innerHTML;
    assert.ok(!out.includes(PAYLOAD));
    assert.match(els.raidDashboard.innerHTML, /class="raid-metric/);
    assert.match(els.raidDashboard.innerHTML, /icon-cc-resource-capital-gold-big\.webp/);
    assert.doesNotMatch(out, /src="https?:/);
    R.renderRaidDashboard(null, []);
    assert.match(els.raidDashboard.innerHTML, /empty-state/);
});

test('tables: data-labels for mobile cards, contribution bar, districts, no remote badges', () => {
    const raid = clone(real);
    raid.members[0].name = PAYLOAD;
    raid.attackLog[0].defender.name = PAYLOAD;
    raid.attackLog[0].districts[0].name = PAYLOAD;
    raid.defenseLog = clone(raid.attackLog).map(e => ({ ...e, attacker: e.defender }));
    R.renderRaidSummary(raid, []);
    R.renderRaidAttacks(raid);
    R.renderRaidDefenses(raid);
    const sum = els.raidSummaryTableBody.innerHTML, atk = els.raidAttacksTableBody.innerHTML, def = els.raidDefensesTableBody.innerHTML;
    for (const out of [sum, atk, def]) {
        assert.ok(!out.includes(PAYLOAD));
        assert.doesNotMatch(out, /src="https?:/);
        assert.match(out, /data-label="/);
        assert.match(out, /class="num"/);
    }
    assert.match(sum, /class="raid-bar"[^>]*role="img"[^>]*aria-label="[\d.]+% of clan loot"/);
    assert.match(atk, /<details class="raid-districts">/);
    assert.match(atk, /Capital Peak|&lt;img/);
    assert.match(def, /<details class="raid-districts">/);
    R.renderRaidAttacks({ attackLog: [] });
    assert.match(els.raidAttacksTableBody.innerHTML, /No capitals raided/);
    R.renderRaidDefenses({ defenseLog: [] });
    assert.match(els.raidDefensesTableBody.innerHTML, /No defenses/);
});

test('markup hooks: dashboard host, state chip, keyboard sort buttons, all old IDs kept', () => {
    const sec = html.slice(html.indexOf('id="section-raids"'), html.indexOf('<dialog'));
    for (const id of ['raidWeekendCalendar', 'resetRaidSort', 'raid-subtab-summary', 'raid-subtab-attacks', 'raid-subtab-defenses',
        'raidSummaryView', 'raidSummaryTableBody', 'raidAttacksView', 'raidAttacksTableBody', 'raidDefensesView', 'raidDefensesTableBody',
        'raidDashboard', 'raidWeekendState'])
        assert.match(sec, new RegExp(`id="${id}"`), id);
    const ths = sec.match(/<th\b[^>]*raid-sort-btn[^>]*>/g) || [];
    assert.equal(ths.length, 16);
    assert.equal((sec.match(/<button type="button" class="th-sort"/g) || []).length, 16);
    assert.equal((sec.match(/class="raid-table"/g) || []).length, 3);
});
