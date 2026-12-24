// Run: node --test js/p18-assets.test.mjs
// P18: art the P17 audit found missing, wired from local files only.
// Unknown names/levels must stay text (null), never a broken <img>.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { leagueIcon } from './league-icons.js';
import { rankingsMarkup } from './render-rankings.js';
import { renderPlayerProfile } from './player-profile.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = p => readFileSync(join(ROOT, p), 'utf8');
const isWebp = p => { const b = readFileSync(join(ROOT, p)); return b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP'; };
const profiles = Object.values(JSON.parse(read('data/player_profiles.json')).players);

test('BB league names map to the Fan Kit BB family emblem, numeral ignored', () => {
    for (const f of ['wood', 'clay', 'stone', 'copper', 'brass', 'iron', 'steel', 'titanium', 'platinum', 'emerald', 'ruby', 'diamond']) {
        const name = `${f[0].toUpperCase()}${f.slice(1)} League`;
        const want = `assets/fankit/league/icon-bb-league-${f}.webp`;
        for (const n of [name, `${name} I`, `${name} III`, `${name} V`]) assert.equal(leagueIcon(n), want, n);
        assert.ok(isWebp(want), want);
    }
    assert.equal(leagueIcon('Titan League I'), 'assets/fankit/league/icon-hv-league-titan-2.webp', 'titan != titanium');
    assert.equal(leagueIcon('Unranked'), null);
});

test('every BB league in the data resolves', () => {
    const rk = JSON.parse(read('data/rankings.json')).rankings.builderBasePlayers.global.items;
    const names = new Set([...rk, ...profiles].map(p => p.builderBaseLeague?.name).filter(Boolean));
    assert.ok(names.size >= 5);
    for (const n of names) assert.ok(leagueIcon(n), n);
});

test('Rankings builder-base players show the BB emblem, not the league text', () => {
    const out = rankingsMarkup([{ rank: 1, previousRank: 1, name: 'A', tag: '#A', builderBaseTrophies: 6000, clan: { name: 'C', tag: '#C' }, builderBaseLeague: { name: 'Ruby League II' } }], 'builderBasePlayers', {});
    assert.match(out, /src="assets\/fankit\/league\/icon-bb-league-ruby\.webp" alt="Ruby League II"/);
    assert.match(out, /<td class="rk-detail">C<\/td>/);
});

test('profile shows the Builder Base league with its emblem, text kept', () => {
    const p = profiles.find(x => x.builderBaseLeague?.name);
    const html = renderPlayerProfile(p);
    assert.ok(html.includes(`src="${leagueIcon(p.builderBaseLeague.name)}"`));
    assert.match(html, />Builder league</);
    assert.ok(html.includes(p.builderBaseLeague.name));
    const bare = renderPlayerProfile({ ...p, builderBaseLeague: { name: '<img src=x onerror=alert(1)> League' } });
    assert.ok(!bare.includes('<img src=x'));
});

test('capital league names map to the per-tier wiki art; unknown -> null', async () => {
    const { capitalLeagueIcon } = await import('./league-icons.js');
    assert.equal(capitalLeagueIcon('Silver League II'), 'assets/league-tier/silver-ii.webp');
    assert.equal(capitalLeagueIcon('Crystal League III'), 'assets/league-tier/crystal-iii.webp');
    assert.equal(capitalLeagueIcon('Legend League'), 'assets/league-tier/legend.webp');
    assert.equal(capitalLeagueIcon('Unranked'), 'assets/league-tier/unranked.webp');
    for (const n of ['Wood League', 'Silver League IV', 'Dragon League 3', '', null]) assert.equal(capitalLeagueIcon(n), null, String(n));
    for (const f of ['bronze', 'silver', 'gold', 'crystal', 'master', 'champion', 'titan'])
        for (const r of ['I', 'II', 'III']) assert.ok(isWebp(capitalLeagueIcon(`${f} League ${r}`)), `${f} ${r}`);
});

test('Overview Clan Capital card renders the capital tier art', async () => {
    const src = read('js/render-about.js');
    assert.match(src, /league\(clanData\.capitalLeague\?\.name, capitalLeagueIcon\)/);
    const doc = read('assets/league-tier/README.md');
    assert.match(doc, /This material is unofficial and is not endorsed by Supercell\./);
    assert.match(doc, /clashofclans\.fandom\.com/);
});

test('getBHImage mirrors getTHImage for BH1-10; anything else -> null', async () => {
    const { getBHImage } = await import('./constants.js');
    for (let n = 1; n <= 10; n++) assert.ok(isWebp(getBHImage(n)), `BH${n}`), assert.equal(getBHImage(n), `assets/builder-hall/BH${n}.webp`);
    for (const n of [0, 11, -1, 2.5, '9; x', null, undefined]) assert.equal(getBHImage(n), null, String(n));
    assert.equal(getBHImage('9'), 'assets/builder-hall/BH9.webp');
});

test('profile Builder Hall row shows the BH image, not the "BH9" text', () => {
    const p = profiles.find(x => x.builderHallLevel);
    const html = renderPlayerProfile(p);
    assert.ok(html.includes(`src="assets/builder-hall/BH${p.builderHallLevel}.webp"`));
    assert.doesNotMatch(html, new RegExp(`>BH${p.builderHallLevel}<`));
    assert.match(html, new RegExp(`>Level ${p.builderHallLevel}<`));
    const doc = read('assets/builder-hall/README.md');
    assert.match(doc, /This material is unofficial and is not endorsed by Supercell\./);
    assert.match(doc, /fankit\.supercell\.com/);
});

test('capital/district hall images: Capital Hall 1-10, District Hall 1-5, else null', async () => {
    const { getCapitalHallImage, getDistrictHallImage } = await import('./constants.js');
    for (let n = 1; n <= 10; n++) assert.ok(isWebp(getCapitalHallImage(n)), `CH${n}`);
    for (let n = 1; n <= 5; n++) assert.ok(isWebp(getDistrictHallImage(n)), `DH${n}`);
    assert.equal(getCapitalHallImage(5), 'assets/capital-hall/capital-hall-5.webp');
    assert.equal(getDistrictHallImage(2), 'assets/capital-hall/district-hall-2.webp');
    for (const n of [0, 11, 'x', null]) assert.equal(getCapitalHallImage(n), null, String(n));
    for (const n of [0, 6, null]) assert.equal(getDistrictHallImage(n), null, String(n));
    const doc = read('assets/capital-hall/README.md');
    assert.match(doc, /This material is unofficial and is not endorsed by Supercell\./);
});

test('Overview Clan Capital card shows the Capital Hall image beside the level text', async () => {
    const src = read('js/render-about.js');
    assert.match(src, /getCapitalHallImage\(clanData\.clanCapital\?\.capitalHallLevel\)/);
});

test('Raids district breakdown: Capital Peak -> Capital Hall art, other districts -> District Hall art', async () => {
    const { districtHallArt } = await import('./render-raid.js');
    assert.equal(districtHallArt({ id: 70000000, name: 'Capital Peak', districtHallLevel: 4 }), 'assets/capital-hall/capital-hall-4.webp');
    assert.equal(districtHallArt({ id: 70000002, name: 'Wizard Valley', districtHallLevel: 3 }), 'assets/capital-hall/district-hall-3.webp');
    assert.equal(districtHallArt({ id: 70000002, districtHallLevel: 9 }), null);
    // every district in the archive resolves
    const dir = join(ROOT, 'data/raid_stats');
    const { readdirSync } = await import('node:fs');
    let n = 0;
    for (const f of readdirSync(dir).filter(f => f.endsWith('.json'))) {
        const raid = JSON.parse(readFileSync(join(dir, f), 'utf8'));
        for (const e of [...(raid.attackLog || []), ...(raid.defenseLog || [])])
            for (const d of e.districts || []) { n++; assert.ok(districtHallArt(d), `${f} ${d.name} ${d.districtHallLevel}`); }
    }
    assert.ok(n > 100, `checked ${n}`);
});

test('every raid opponent clan has a local badge (generated from data/raid_stats)', async () => {
    const { clanBadge } = await import('./clan-badges.js');
    const { readdirSync } = await import('node:fs');
    const dir = join(ROOT, 'data/raid_stats');
    const tags = new Set();
    for (const f of readdirSync(dir).filter(f => f.endsWith('.json'))) {
        const raid = JSON.parse(readFileSync(join(dir, f), 'utf8'));
        (raid.attackLog || []).forEach(e => e.defender?.tag && tags.add(e.defender.tag));
        (raid.defenseLog || []).forEach(e => e.attacker?.tag && tags.add(e.attacker.tag));
    }
    assert.ok(tags.size >= 190, `${tags.size} raid clans`);
    for (const t of tags) { const p = clanBadge(t); assert.ok(p, t); assert.ok(isWebp(p), p); }
    assert.match(read('scripts/fetch_clan_badges.py'), /raid_stats/);
});

test('Raids attack/defense rows render the clan badge beside the name; unknown clan -> no img', async () => {
    const { raidClanCell } = await import('./render-raid.js');
    const known = raidClanCell({ tag: '#2C2LCJJVQ', name: 'X<b>', level: 7 });
    assert.match(known, /<img class="raid-clan-badge" src="assets\/clan-badges\/2C2LCJJVQ\.webp" alt="" width="36" height="36"/);
    assert.ok(known.includes('X&lt;b&gt;') && !known.includes('X<b>'));
    assert.doesNotMatch(raidClanCell({ tag: '#NOPE', name: 'Y' }), /<img/);
});

// ---- Section 6: placeholders swapped for official art (text labels kept) ----
test('new UI icons are local WebP, documented, and decorative', async () => {
    const { GAME_ICONS, uiIcon } = await import('./ui-icons.js');
    assert.deepEqual(Object.keys(GAME_ICONS).sort(), ['builderTrophy', 'clanWar', 'district', 'star', 'starEmpty', 'sword']);
    const doc = read('assets/ui/README.md');
    for (const [k, p] of Object.entries(GAME_ICONS)) {
        assert.ok(isWebp(p), p);
        assert.ok(doc.includes(p.split('/').pop()), `README lists ${p}`);
        assert.equal(uiIcon(k, 16), `<img class="ui-icon" src="${p}" alt="" width="16" height="16" decoding="async">`);
    }
});

test('war stars render the Fan Kit star art, filled vs empty, aria-label kept', async () => {
    const { starGlyphs } = await import('./render-war.js');
    const { GAME_ICONS } = await import('./ui-icons.js');
    const html = starGlyphs(2);
    assert.match(html, /role="img" aria-label="2 of 3 stars"/);
    assert.equal(html.split(`src="${GAME_ICONS.star}"`).length - 1, 2);
    assert.equal(html.split(`src="${GAME_ICONS.starEmpty}"`).length - 1, 1);
    assert.doesNotMatch(html, /[★☆]/);
    assert.equal((html.match(/class="star on"/g) || []).length, 2);
});

test('members Builder column header and profile Builder trophies / Capital contributed carry icons', async () => {
    const { GAME_ICONS } = await import('./ui-icons.js');
    const { membersMarkup } = await import('./render-members.js');
    const out = membersMarkup([{ tag: '#P1', name: 'A', role: 'member', townHallLevel: 17, trophies: 1, builderBaseTrophies: 2 }], {}, { total: 1 });
    assert.ok(out.slice(out.indexOf('<thead'), out.indexOf('</thead>')).includes(`src="${GAME_ICONS.builderTrophy}"`));
    const p = profiles.find(x => x.builderBaseTrophies && x.clanCapitalContributions);
    const html = renderPlayerProfile(p);
    assert.ok(html.includes(`src="${GAME_ICONS.builderTrophy}"`), 'builder trophies');
    assert.ok(html.includes('src="assets/fankit/resource/icon-cc-resource-capital-gold-big.webp"'), 'capital gold');
});

test('battle log Side column shows sword / shield art beside Attack / Defense', () => {
    const log = [{ battleType: 'ranked', attack: true, stars: 2, destructionPercentage: 80, opponentName: 'o' },
        { battleType: 'ranked', attack: false, stars: 1, destructionPercentage: 40, opponentName: 'p' }];
    const html = renderPlayerProfile({ ...profiles[0], battleLog: log, battleLogAvailable: true });
    assert.match(html, /src="assets\/ui\/sword\.webp"[^>]*>Attack/);
    assert.match(html, /src="assets\/ui\/defense\.webp"[^>]*>Defense/);
});

test('raid KPI "Enemy districts destroyed" gets the district icon; roster note has no emoji', async () => {
    const src = read('js/render-raid.js');
    assert.match(src, /label: 'Enemy districts destroyed'[^\n]*icon: ICON\.district/);
    assert.doesNotMatch(src, /🎉/);
    assert.match(src, /Everyone on the roster raided\./);
});

test('section heads use official art instead of generic heroicons (titles kept)', () => {
    const about = read('js/render-about.js'), cwl = read('js/cwl.js');
    assert.doesNotMatch(cwl, /<svg[^>]*class="h-4 w-4"/, 'CWL heading svg gone');
    assert.equal(cwl.split("uiIcon('clanWar'").length - 1, 2);
    assert.match(about, /uiIcon\('clanWar'[^\n]*\n\s*War Performance/);
    assert.match(about, /uiIcon\('district'[^\n]*\n\s*Clan Capital/);
    assert.match(cwl, /Clan War League/);
});
