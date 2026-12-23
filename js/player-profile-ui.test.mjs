// Run: node --test js/player-profile-ui.test.mjs
// In-game "My Profile" layout of the player dialog: header facts, item tiles
// with level badges, category split, no hotlinked images, escaping.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { renderPlayerProfile, categoriseItems } from './player-profile.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PAYLOAD = '<img src=x onerror=alert(1)>';

const profile = {
    tag: '#9090VYJLJ', name: 'VEY&x', expLevel: 302, role: 'leader', townHallLevel: 17,
    warStars: 732, donations: 1649, donationsReceived: 146, trophies: 574, bestTrophies: 4810,
    leagueTier: { name: 'Dragon League 29', iconUrls: { small: 'https://api-assets.clashofclans.com/x.png' } },
    clan: { name: '99N', clanLevel: 5, badgeUrls: { small: 'https://api-assets.clashofclans.com/b.png' } },
    heroes: [
        { name: 'Barbarian King', level: 99, maxLevel: 115, village: 'home' },
        { name: 'Battle Machine', level: 24, maxLevel: 35, village: 'builderBase' },
    ],
    troops: [
        { name: 'Barbarian', level: 12, maxLevel: 14, village: 'home' },
        { name: 'Ice Golem', level: 9, maxLevel: 9, village: 'home' },
        { name: 'Super Barbarian', level: 1, maxLevel: 10, village: 'home', superTroopIsActive: true },
        { name: 'L.A.S.S.I', level: 15, maxLevel: 15, village: 'home' },
        { name: 'Wall Wrecker', level: 5, maxLevel: 6, village: 'home' },
        { name: 'Night Witch', level: 18, maxLevel: 20, village: 'builderBase' },
    ],
    spells: [{ name: 'Lightning Spell', level: 12, maxLevel: 14, village: 'home' }],
    heroEquipment: [{ name: 'Giant Gauntlet', level: 14, maxLevel: 27, village: 'home' }],
};

test('categoriser splits pets, sieges and builder base out of troops', () => {
    const c = categoriseItems(profile);
    const names = list => list.map(i => i.name);
    assert.deepEqual(names(c.heroes), ['Barbarian King']);
    assert.deepEqual(names(c.pets), ['L.A.S.S.I']);
    assert.deepEqual(names(c.sieges), ['Wall Wrecker']);
    assert.deepEqual(names(c.troops), ['Barbarian', 'Ice Golem', 'Super Barbarian']);
    assert.deepEqual(names(c.spells), ['Lightning Spell']);
    assert.deepEqual(names(c.builder), ['Battle Machine', 'Night Witch']);
    assert.deepEqual(names(c.equipment), ['Giant Gauntlet']);
});

test('header carries name, tag, XP, role, war stars and donations', () => {
    const html = renderPlayerProfile(profile);
    const header = html.slice(html.indexOf('<header'), html.indexOf('</header>'));
    assert.match(header, /id="playerProfileTitle"[^>]*>VEY&amp;x</);
    assert.match(header, /#9090VYJLJ/);
    assert.match(header, /class="pp-xp"[^>]*>[\s\S]*?302/);
    // The XP badge is the game's own blue starburst art (local file), number drawn on top.
    assert.match(header, /class="pp-xp"[^>]*>\s*<img[^>]*src="assets\/xp\/xp-badge\.webp"[^>]*alt=""/);
    assert.ok(existsSync(join(ROOT, 'assets/xp/xp-badge.webp')), 'xp badge art exists');
    assert.match(header, /Leader/);
    assert.match(header, /War Stars Won:[\s\S]*?732/);
    assert.match(header, /Troops donated:[\s\S]*?1,649/);
    assert.match(header, /Troops received:[\s\S]*?146/);
    assert.match(header, /All-time best:[\s\S]*?4,810/);
    assert.match(header, /Dragon League 29/);
    assert.doesNotMatch(header, /Place/, 'no fabricated placement');
});

test('item tiles render a level badge; max level gets the gold badge', () => {
    const html = renderPlayerProfile(profile);
    assert.match(html, /<li class="pp-tile"[^>]*>[\s\S]*?barbarian\.webp[\s\S]*?<span class="pp-lvl"[^>]*>12<\/span>/);
    assert.match(html, /<li class="pp-tile pp-max"[^>]*>[\s\S]*?ice-golem\.webp[\s\S]*?<span class="pp-lvl"[^>]*>9<\/span>/);
    assert.match(html, /<li class="pp-tile pp-super"/);
    assert.match(html, /Barbarian, level 12 of 14/);
});

test('all categories are present as sections', () => {
    const html = renderPlayerProfile(profile);
    for (const title of ['Heroes', 'Pets', 'Troops', 'Spells', 'Siege Machines', 'Hero Equipment', 'Builder Base'])
        assert.match(html, new RegExp(`<h3 class="pp-title">${title}</h3>`), title);
    for (const hook of ['data-trend-metric', 'data-profile-trend', 'data-profile-close', 'id="playerProfileTitle"'])
        assert.ok(html.includes(hook), hook);
});

test('no remote image is referenced', () => {
    const html = renderPlayerProfile(profile);
    assert.doesNotMatch(html, /src="https?:/);
    assert.match(html, /src="assets\/fankit\/league\/league-badge-dragon\.webp"/);
    assert.match(html, /src="assets\/Town_Hall17\.webp"/);
});

test('real archive profiles render without remote images', () => {
    const players = JSON.parse(readFileSync(join(ROOT, 'data', 'player_profiles.json'), 'utf8')).players;
    for (const p of Object.values(players)) assert.doesNotMatch(renderPlayerProfile(p), /src="https?:/, p.tag);
});

test('XSS payloads stay escaped', () => {
    const html = renderPlayerProfile({ ...profile, name: PAYLOAD, role: PAYLOAD, clan: { name: PAYLOAD },
        troops: [{ name: PAYLOAD, level: 1, maxLevel: 2, village: 'home' }] });
    assert.doesNotMatch(html, /<img src=x/);
    assert.match(html, /&lt;img src=x onerror=alert\(1\)&gt;/);
});

test('limited fallback profile still renders the game header', () => {
    const html = renderPlayerProfile({ tag: '#P1', name: 'Old', warStars: 22, profileArchiveAvailable: false });
    assert.match(html, /War Stars Won:[\s\S]*?22/);
    assert.match(html, /Detailed player profile was not archived/);
});

test('dialog tabs: Profile / Achievements / Battles / Trends, in-game tab bar, one panel visible', () => {
    const html = renderPlayerProfile(profile);
    const bar = html.slice(html.indexOf('<div class="pp-tabs"'), html.indexOf('</div>', html.indexOf('<div class="pp-tabs"')));
    const tabs = [...bar.matchAll(/role="tab"[^>]*id="pp-tab-([a-z]+)"/g)].map(m => m[1]);
    assert.deepEqual(tabs, ['profile', 'achievements', 'battles', 'trends']);
    assert.match(bar, /role="tablist"/);
    assert.match(bar, /id="pp-tab-profile"[^>]*aria-selected="true"/);
    assert.match(html, /data-profile-close/, 'close button stays in the bar');
    for (const t of tabs) assert.match(html, new RegExp(`role="tabpanel" id="pp-panel-${t}" aria-labelledby="pp-tab-${t}"`), t);
    // Only Profile is visible on open; the others carry hidden.
    assert.doesNotMatch(html, /id="pp-panel-profile"[^>]*hidden/);
    for (const t of ['achievements', 'battles', 'trends']) assert.match(html, new RegExp(`id="pp-panel-${t}"[^>]*hidden`), t);
    // Content lands in the right panel.
    const panel = id => { const s = html.indexOf(`id="pp-panel-${id}"`); return html.slice(s, html.indexOf('id="pp-panel-', s + 10) > 0 ? html.indexOf('id="pp-panel-', s + 10) : undefined); };
    assert.match(panel('profile'), /<h3 class="pp-title">Troops<\/h3>/);
    assert.match(panel('achievements'), /<h3 class="pp-title">Achievements<\/h3>/);
    assert.match(panel('battles'), /Recent battles/);
    assert.match(panel('battles'), /Ranked league history/);
    assert.match(panel('trends'), /data-trend-metric/);
});
