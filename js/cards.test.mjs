// Run: node --test js/cards.test.mjs
// Card Studio (clan-only): clan card data, deep links, draw-op layout and the HTML card.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import {
    clanCard, DESIGNS, resolveDesign, cardBackgrounds, validateState,
    parseCardQuery, cardQuery, cardFilename, defaultState,
} from './cards.js';
import { layout, cardMarkup, CARD_W, CARD_H } from './card-render.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const dir = join(ROOT, 'data/clan_stats');
const newest = readdirSync(dir).filter(f => /^members_\d{8}\.json$/.test(f)).sort().at(-1);
const clan = JSON.parse(readFileSync(join(dir, newest), 'utf8'));

test('clan card from the newest real snapshot', () => {
    const c = clanCard(clan);
    // Values move with every CI data commit: derive expectations from the snapshot.
    assert.equal(c.name, clan.name);
    assert.equal(c.tag, '#2J0YP2LQL');
    assert.equal(c.badgeLarge, 'assets/clan/badge-large.webp');
    assert.equal(c.level, clan.clanLevel);
    assert.equal(c.description, String(clan.description || '').replace(/\s+/g, ' ').trim());
    assert.equal(c.members, clan.members);
    assert.equal(c.points, clan.clanPoints);
    const tiles = Object.fromEntries(c.tiles.map(t => [t.key, t]));
    assert.equal(tiles.war.value, `${clan.warWins}-${clan.warLosses}-${clan.warTies}`);
    assert.equal(tiles.warLeague.value, clan.warLeague.name.replace(' League', ''));
    assert.equal(tiles.capitalLeague.value, clan.capitalLeague.name.replace(' League', ''));
    assert.equal(tiles.capitalHall.value, `Lv ${clan.clanCapital.capitalHallLevel}`);
    for (const t of c.tiles) assert.ok(t.icon && existsSync(join(ROOT, t.icon)), t.key);
});

test('clan card degrades: missing fields -> zeros, no badge for other clans, no icon for unknown leagues', () => {
    const c = clanCard({ name: 'Other', tag: '#OTHER', warLeague: { name: 'Mystery' } });
    assert.equal(c.badgeLarge, null);
    assert.equal(c.points, 0);
    assert.equal(c.description, '');
    assert.equal(clanCard({ description: 'a\n\n b ' }).description, 'a b');
    assert.equal(c.members, 0);
    const tiles = Object.fromEntries(c.tiles.map(t => [t.key, t]));
    assert.equal(tiles.war.value, '0-0-0');
    assert.equal(tiles.warLeague.icon, null);
    assert.equal(tiles.capitalLeague.value, 'Unranked');
    assert.deepEqual([tiles.capitalHall.value, tiles.capitalHall.icon], ['-', null]);
});

test('deep link round-trips and rejects unknown values; old player links are ignored', () => {
    const state = { design: 'royal-gold', bg: 'town-hall-19' };
    assert.deepEqual(parseCardQuery(cardQuery(state)), state);
    assert.deepEqual(parseCardQuery('player=%239090VYJLJ&type=progress&hero=barbarian-king&art=clan-castle&design=x&bg=../../etc'), {});
    assert.deepEqual(validateState({ hero: 'none', bg: 'grad-dusk', player: '#X' }), { bg: 'grad-dusk' });
    assert.deepEqual(validateState('garbage'), {});
    assert.deepEqual(validateState({ design: ['wood-plaque'] }), {});
    assert.deepEqual(defaultState(), { design: 'wood-plaque', bg: 'town-hall-19' });
});

test('known lists: 21 designs (20 presets + Match Background), loading screens + gradients', () => {
    assert.equal(DESIGNS.length, 21);
    assert.equal(new Set(DESIGNS.map(d => d.id)).size, 21);
    assert.equal(DESIGNS.at(-1).id, 'match');
    for (const d of DESIGNS.filter(d => !d.match)) for (const k of ['plate', 'accent', 'stroke', 'scrim', 'bar']) assert.ok(d[k], `${d.id}.${k}`);
    const bgs = cardBackgrounds();
    assert.ok(bgs.some(b => b.id === 'town-hall-19' && b.file));
    assert.ok(bgs.filter(b => b.gradient).length >= 2);
});

const SAFE = /^assets\/[\w./-]+\.webp$/;
test('draw ops: name/points text, only local relative image paths, in bounds', () => {
    const data = clanCard(clan);
    for (const design of DESIGNS) {
        const ops = layout(data, design, { bg: 'town-hall-19' });
        const texts = ops.filter(o => o.op === 'text').map(o => o.text);
        assert.ok(texts.includes(clan.name), design.id);
        if (clan.description) assert.ok(texts.includes(clanCard(clan).description), design.id);
        assert.ok(texts.some(t => t.replace(/[,.\s]/g, '') === String(clan.clanPoints)), design.id);
        assert.ok(texts.includes(`${clan.warWins}-${clan.warLosses}-${clan.warTies}`), design.id);
        const imgs = ops.filter(o => o.op === 'image').map(o => o.src);
        for (const want of ['assets/clan/badge-large.webp', 'assets/loading/town-hall-19.webp'])
            assert.ok(imgs.includes(want), want);
        assert.ok(!imgs.includes('assets/clan/badge.webp'), 'no small header badge');
        for (const src of imgs) {
            assert.match(src, SAFE);
            assert.ok(existsSync(join(ROOT, src)), src);
        }
        for (const o of ops) assert.ok(o.x >= 0 && o.y >= 0 && o.x + (o.w || 0) <= CARD_W && o.y + (o.h || 0) <= CARD_H, JSON.stringify(o));
    }
    const other = layout(clanCard({ ...clan, tag: '#OTHER' }), DESIGNS[0], { bg: 'grad-dusk' });
    assert.ok(!other.some(o => o.op === 'image' && o.src.startsWith('assets/clan/')));
    assert.ok(other.some(o => o.op === 'gradient'));
});

test('Match Background: every background gets its own tokens; presets pass through', async () => {
    const { CARD_PALETTES } = await import('./card-palettes.js');
    const bgs = cardBackgrounds();
    for (const b of bgs.filter(b => b.file)) assert.ok(Array.isArray(CARD_PALETTES[b.id]), `palette for ${b.id}`);
    const tokens = new Set(bgs.map(b => resolveDesign('match', b.id).frame));
    assert.ok(tokens.size >= 10, `distinct frames: ${tokens.size}`);
    for (const b of bgs) {
        const d = resolveDesign('match', b.id);
        for (const k of ['frame', 'plate', 'plateStroke', 'accent', 'stroke', 'scrim', 'bar']) assert.match(d[k], /^hsla\(\d+, \d+%, \d+%, [\d.]+\)$/, `${b.id} ${k}`);
    }
    assert.equal(resolveDesign('royal-gold', 'pixel'), DESIGNS.find(d => d.id === 'royal-gold'));
    assert.equal(resolveDesign('nope', 'pixel'), DESIGNS[0]);
    const ops = layout(clanCard(clan), resolveDesign('match', 'pixel'), { bg: 'pixel' });
    assert.ok(ops.some(o => o.op === 'rect' && String(o.stroke).startsWith('hsla(')));
});

test('filename sanitising', () => {
    assert.equal(cardFilename('99N', '#2J0YP2LQL'), '99N-99N-clan.png');
    assert.equal(cardFilename('../<b>a/b?', '#T'), '99N-b-a-b-clan.png');
    assert.equal(cardFilename('★★', '#2J0YP2LQL'), '99N-2J0YP2LQL-clan.png');
    assert.equal(cardFilename('', ''), '99N-clan-clan.png');
});

test('HTML card escapes the clan name', () => {
    const evil = { ...clan, name: '<img src=x onerror=alert(1)>' };
    const html = cardMarkup(layout(clanCard(evil), DESIGNS[0], { bg: 'town-hall-19' }));
    assert.ok(html.includes('&lt;img src=x onerror=alert(1)&gt;'));
    assert.ok(!/<img src=x/.test(html));
    assert.doesNotMatch(html, /https?:\/\//);
});
