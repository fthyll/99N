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
