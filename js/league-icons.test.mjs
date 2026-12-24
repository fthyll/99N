// Run: node --test js/league-icons.test.mjs
// League name (from the API) -> local Fan Kit icon. Unknown names must give
// null so the renderer falls back to text, never a broken <img>.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { leagueIcon } from './league-icons.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

test('maps API league names to the family icon', () => {
    assert.equal(leagueIcon('Silver League II'), 'assets/fankit/league/icon-hv-league-silver-1.webp');
    assert.equal(leagueIcon('Crystal League III'), 'assets/fankit/league/icon-hv-league-crystal-1.webp');
    assert.equal(leagueIcon('Bronze League I'), 'assets/fankit/league/icon-hv-league-bronze-1.webp');
    assert.equal(leagueIcon('Gold League I'), 'assets/fankit/league/icon-hv-league-gold-1.webp');
    assert.equal(leagueIcon('Master League III'), 'assets/fankit/league/icon-hv-league-master-1.webp');
    assert.equal(leagueIcon('Champion League II'), 'assets/fankit/league/icon-hv-league-champion.webp');
    assert.equal(leagueIcon('Titan League I'), 'assets/fankit/league/icon-hv-league-titan-2.webp');
    assert.equal(leagueIcon('Legend League'), 'assets/fankit/league/icon-hv-league-legend-1.webp');
});

test('case and spacing do not matter', () => {
    assert.equal(leagueIcon('  silver league ii '), leagueIcon('Silver League II'));
});

test('unranked, unknown and empty give null', () => {
    for (const n of ['Unranked', 'Goblin League', '', null, undefined, 42, 'Silverware'])
        assert.equal(leagueIcon(n), null, String(n));
});

test('numbered league tiers map to the Fan Kit league badge', () => {
    assert.equal(leagueIcon('Dragon League 29'), 'assets/fankit/league/league-badge-dragon.webp');
    assert.equal(leagueIcon('P.E.K.K.A League 24'), 'assets/fankit/league/league-badge-pekka.webp');
    assert.equal(leagueIcon('Valkyrie League 10'), 'assets/fankit/league/league-badge-valyrie.webp');
    assert.equal(leagueIcon('Skeleton League 2'), 'assets/fankit/league/league-badge-skeleton.webp');
    assert.equal(leagueIcon('Titan League 31'), 'assets/fankit/league/league-badge-titan.webp');
    assert.equal(leagueIcon('Titan League I'), 'assets/fankit/league/icon-hv-league-titan-2.webp');
    assert.equal(leagueIcon('Goblin League 3'), null);
});

test('every returned path exists on disk', () => {
    const names = ['Bronze League III', 'Silver League I', 'Gold League II', 'Crystal League I',
        'Master League II', 'Champion League I', 'Titan League III', 'Legend League'];
    for (const n of names) {
        const p = leagueIcon(n);
        assert.ok(p, n);
        assert.ok(existsSync(join(ROOT, p)), p);
    }
});

test('war league names map to the per-tier CWL trophy (Fandom WarSilverII etc.)', async () => {
    const { warLeagueIcon } = await import('./league-icons.js');
    assert.equal(warLeagueIcon('Silver League II'), 'assets/war-league/silver-2.webp');
    assert.equal(warLeagueIcon('Bronze League III'), 'assets/war-league/bronze-3.webp');
    assert.equal(warLeagueIcon('Champion League I'), 'assets/war-league/champion-1.webp');
    assert.equal(warLeagueIcon('Titan League III'), 'assets/war-league/titan-3.webp');
    assert.equal(warLeagueIcon('Legend League'), 'assets/war-league/legend-1.webp');
    assert.equal(warLeagueIcon('Unranked'), null);
    assert.equal(warLeagueIcon(undefined), null);
    for (const t of ['bronze', 'silver', 'gold', 'crystal', 'master', 'champion', 'titan'])
        for (const r of ['I', 'II', 'III']) assert.ok(existsSync(join(ROOT, warLeagueIcon(`${t[0].toUpperCase()}${t.slice(1)} League ${r}`))), `${t} ${r}`);
});

test('the Overview shows the war-league trophy for War League, capital tier art for Capital League', async () => {
    const { readFileSync } = await import('node:fs');
    const src = readFileSync(join(ROOT, 'js/render-about.js'), 'utf8');
    assert.match(src, /warLeague\(c\.warLeague\?\.name\)/, 'clan card row');
    assert.match(src, /warLeague\(clanData\.warLeague\?\.name\)/, 'War Performance card');
    assert.match(src, /league\(clanData\.capitalLeague\?\.name, capitalLeagueIcon\)/, 'capital uses the per-tier art');
});
