// Run: node --test js/cards.test.mjs
// Card Studio (P16): pure card data, deep links, draw-op layout and the HTML card.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import {
    profileCard, progressCard, DESIGNS, CARD_HEROES, cardBackgrounds, validateState,
    parseCardQuery, cardQuery, cardFilename, defaultState,
} from './cards.js';
import { layout, cardMarkup, CARD_W, CARD_H } from './card-render.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const players = JSON.parse(readFileSync(join(ROOT, 'data/player_profiles.json'), 'utf8')).players;
const vey = players['#9090VYJLJ'];
const known = { players: Object.keys(players) };

test('profile card from real #9090VYJLJ data', () => {
    const c = profileCard(vey);
    assert.equal(c.type, 'profile');
    assert.equal(c.name, 'VEYx99N');
    assert.equal(c.tag, '#9090VYJLJ');
    assert.equal(c.role, 'Leader');
    assert.equal(c.clan.name, '99N');
    assert.equal(c.clan.badge, 'assets/clan/badge.webp');
    // Values move with every CI data commit: derive expectations from the snapshot.
    assert.equal(c.th.level, vey.townHallLevel);
    assert.equal(c.th.img, `assets/Town_Hall${vey.townHallLevel}.webp`);
    assert.equal(c.trophies, vey.trophies);
    assert.equal(c.league.name, vey.leagueTier?.name || vey.league?.name);
    assert.match(c.league.icon || '', /^assets\/fankit\/league\/[\w-]+\.webp$/);
    assert.deepEqual(c.stats.map(s => [s.key, s.value]),
        [['bestTrophies', vey.bestTrophies], ['warStars', vey.warStars], ['donations', vey.donations], ['expLevel', vey.expLevel]]);
});

test('progress card: % of max per group from level/maxLevel, home village only', () => {
    const c = progressCard({
        name: 'Fix', tag: '#FIX', townHallLevel: 12,
        heroes: [{ name: 'Barbarian King', level: 50, maxLevel: 100, village: 'home' },
            { name: 'Battle Machine', level: 10, maxLevel: 35, village: 'builderBase' }],
        troops: [{ name: 'Barbarian', level: 5, maxLevel: 10, village: 'home' },
            { name: 'Super Barbarian', level: 10, maxLevel: 10, village: 'home' },
            { name: 'L.A.S.S.I', level: 15, maxLevel: 15, village: 'home' },
            { name: 'Wall Wrecker', level: 5, maxLevel: 5, village: 'home' }],
        spells: [{ name: 'Lightning Spell', level: 3, maxLevel: 12, village: 'home' }],
    });
    assert.equal(c.type, 'progress');
    assert.deepEqual(c.groups.map(g => [g.key, g.pct]), [['heroes', 50], ['troops', 50], ['spells', 25]]);
    assert.deepEqual(c.heroes.map(h => [h.name, h.level, h.max, h.icon]),
        [['Barbarian King', 50, 100, 'assets/coc/barbarian-king.webp']]);
    assert.equal(progressCard({ name: 'Empty', tag: '#E' }).groups[0].pct, 0);
});

test('deep link round-trips and rejects unknown values', () => {
    const state = { player: '#9090VYJLJ', type: 'progress', design: 'royal-gold', hero: 'barbarian-king', bg: 'town-hall-19' };
    const q = cardQuery(state);
    assert.match(q, /player=%239090VYJLJ/);
    assert.deepEqual(parseCardQuery(q, known), state);
    assert.deepEqual(parseCardQuery('player=%23NOPE&type=evil&design=x&hero=<b>&bg=../../etc&extra=1', known), {});
    assert.deepEqual(validateState({ hero: 'none', bg: 'grad-dusk', type: 'profile' }, known), { hero: 'none', bg: 'grad-dusk', type: 'profile' });
    assert.deepEqual(validateState('garbage', known), {});
    assert.deepEqual(validateState({ type: ['profile'] }, known), {});
    assert.equal(defaultState(known).player, '#9090VYJLJ');
});

test('known lists: 8 designs, 7 heroes + None, loading screens + gradients', () => {
    assert.equal(DESIGNS.length, 8);
    assert.equal(new Set(DESIGNS.map(d => d.id)).size, 8);
    assert.deepEqual(CARD_HEROES.map(h => h.id).slice(-1), ['none']);
    assert.equal(CARD_HEROES.length, 8);
    for (const h of CARD_HEROES.filter(h => h.file)) assert.ok(existsSync(join(ROOT, h.file)), h.file);
    const bgs = cardBackgrounds();
    assert.ok(bgs.some(b => b.id === 'town-hall-19' && b.file));
    assert.ok(bgs.filter(b => b.gradient).length >= 2);
});

const SAFE = /^assets\/[\w./-]+\.webp$/;
for (const type of ['profile', 'progress']) {
    test(`draw ops (${type}): name/trophy text, only local relative image paths`, () => {
        const data = type === 'profile' ? profileCard(vey) : progressCard(vey);
        for (const design of DESIGNS) {
            const ops = layout(data, design, { hero: 'barbarian-king', bg: 'town-hall-19' });
            const texts = ops.filter(o => o.op === 'text').map(o => o.text);
            assert.ok(texts.includes('VEYx99N'), design.id);
            if (type === 'profile') assert.ok(texts.some(t => t.replace(/[,.\s]/g, '') === String(vey.trophies)), design.id);
            else assert.ok(texts.some(t => /%$/.test(t)), design.id);
            const imgs = ops.filter(o => o.op === 'image').map(o => o.src);
            assert.ok(imgs.includes('assets/card-heroes/barbarian-king.webp'));
            assert.ok(imgs.includes('assets/loading/town-hall-19.webp'));
            for (const src of imgs) {
                assert.match(src, SAFE);
                assert.ok(existsSync(join(ROOT, src)), src);
            }
            for (const o of ops) assert.ok(o.x >= 0 && o.y >= 0 && o.x + (o.w || 0) <= CARD_W && o.y + (o.h || 0) <= CARD_H, JSON.stringify(o));
        }
        const none = layout(data, DESIGNS[0], { hero: 'none', bg: 'grad-dusk' });
        assert.ok(!none.some(o => o.op === 'image' && o.src.includes('card-heroes')));
        assert.ok(none.some(o => o.op === 'gradient'));
    });
}

test('filename sanitising', () => {
    assert.equal(cardFilename('VEYx99N', '#9090VYJLJ', 'profile'), '99N-VEYx99N-profile.png');
    assert.equal(cardFilename('../<b>a/b?', '#T', 'progress'), '99N-b-a-b-progress.png');
    assert.equal(cardFilename('★★', '#9090VYJLJ', 'profile'), '99N-9090VYJLJ-profile.png');
    assert.equal(cardFilename('', '', 'evil'), '99N-player-profile.png');
});

test('HTML card escapes the player name', () => {
    const evil = { ...vey, name: '<img src=x onerror=alert(1)>' };
    const html = cardMarkup(layout(profileCard(evil), DESIGNS[0], { hero: 'none', bg: 'town-hall-19' }));
    assert.ok(html.includes('&lt;img src=x onerror=alert(1)&gt;'));
    assert.ok(!/<img src=x/.test(html));
    assert.doesNotMatch(html, /https?:\/\//);
});
