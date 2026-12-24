// Run: node --test js/p9-house.test.mjs
// Player labels and Player House in the profile dialog: local icons only,
// text fallback for unmapped items, house layers in draw order, escaping.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { labelChips, houseMarkup, renderPlayerProfile, displayPartName } from './player-profile.js';
import { PLAYER_LABELS, HOUSE_PARTS, playerLabelIcon, housePart } from './profile-assets.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PAYLOAD = '<img src=x onerror=alert(1)>';
const players = Object.values(JSON.parse(readFileSync(join(ROOT, 'data/player_profiles.json'), 'utf8')).players);
// Pinned copy of #9090VYJLJ: live data may drop a label or the player.
const vey = JSON.parse(readFileSync(join(ROOT, 'js/fixtures/player-9090VYJLJ.json'), 'utf8'));
const srcs = html => [...html.matchAll(/\bsrc="([^"]*)"/g)].map(m => m[1]);

test('every generated path exists on disk and is a WebP', () => {
    const paths = [...Object.values(PLAYER_LABELS), ...Object.values(HOUSE_PARTS).map(p => p.path)];
    assert.ok(paths.length > 0);
    for (const p of paths) {
        assert.match(p, /^assets\/(labels|house)\/\d+\.webp$/);
        assert.ok(existsSync(join(ROOT, p)), `${p} missing`);
        assert.equal(readFileSync(join(ROOT, p)).subarray(8, 12).toString(), 'WEBP', `${p} not WebP`);
    }
});

test('every label and house part in the snapshot is mapped', () => {
    for (const p of players) {
        for (const l of p.labels || []) assert.ok(playerLabelIcon(l.name), `label ${l.name}`);
        for (const e of p.playerHouse?.elements || []) {
            assert.ok(housePart(e.id), `part ${e.id}`);
            assert.equal(housePart(e.id).type, e.type, `type of ${e.id}`);
        }
    }
    assert.equal(playerLabelIcon('constructor'), null, 'prototype keys are not labels');
    assert.equal(housePart('constructor'), null);
});

test('label chips use only local icons, max 3, unmapped -> text chip', () => {
    const html = labelChips(vey.labels);
    assert.equal((html.match(/class="pp-label-chip/g) || []).length, 3);
    for (const s of srcs(html)) assert.match(s, /^assets\/labels\//);
    assert.doesNotMatch(html, /https?:/);
    const many = labelChips([...vey.labels, { id: 1, name: 'Brand New', iconUrls: { small: 'https://api-assets.clashofclans.com/x.png' } }]);
    assert.equal((many.match(/class="pp-label-chip/g) || []).length, 3, 'in-game cap is 3');
    const unknown = labelChips([{ id: 1, name: 'Brand New', iconUrls: { small: 'https://api-assets.clashofclans.com/x.png' } }]);
    assert.match(unknown, /pp-label-chip pp-label-text/);
    assert.match(unknown, /Brand New/);
    assert.doesNotMatch(unknown, /<img|https?:/);
    assert.match(labelChips([]), /No labels reported/);
});

test('house renders layers ground -> walls -> roof -> decoration with local paths and alt', () => {
    const shuffled = { elements: [...vey.playerHouse.elements].reverse() };
    const html = houseMarkup(shuffled);
    const layers = [...html.matchAll(/class="pp-house-layer pp-house-(\w+)"[^>]*src="([^"]+)"/g)];
    assert.deepEqual(layers.map(m => m[1]), ['ground', 'walls', 'roof', 'decoration']);
    for (const [, , s] of layers) assert.match(s, /^assets\/house\/\d+\.webp$/);
    assert.doesNotMatch(html, /https?:/);
    const n = id => displayPartName(housePart(id).name, housePart(id).type);
    const [g, w, r, d] = [82000164, 82000163, 82000032, 82000066].map(n);
    assert.ok(html.includes(`aria-label="Player house: ${r}, ${w}, ${g}, ${d}"`));
    for (const name of [g, w, r, d]) assert.ok(html.includes(name));
    assert.doesNotMatch(html, />[^<]*(Wwe|Foot|Deco\b)[^<]*</, 'visible text uses display names');
});

test('house layers centre on the opaque body (cx), so the roof sits on off-centre walls', () => {
    for (const p of Object.values(HOUSE_PARTS)) assert.ok(Number.isInteger(p.cx) && p.cx > 0 && p.cx < p.w, `cx of ${p.path}`);
    const html = houseMarkup(vey.playerHouse);
    const left = type => Number(html.match(new RegExp(`pp-house-${type}"[^>]*style="left:(-?\\d+)px`))[1]);
    const ids = Object.fromEntries(vey.playerHouse.elements.map(e => [e.type, housePart(e.id)]));
    // Body centres of walls and roof line up on the stage (within rounding).
    assert.ok(Math.abs((left('walls') + ids.walls.cx) - (left('roof') + ids.roof.cx)) <= 1);
});

test('missing house part -> remaining layers plus name text, no broken img', () => {
    const html = houseMarkup({ elements: [{ type: 'ground', id: 82000164 }, { type: 'roof', id: 99999999 }] });
    const layers = [...html.matchAll(/pp-house-layer pp-house-(\w+)/g)].map(m => m[1]);
    assert.deepEqual(layers, ['ground']);
    assert.match(html, /Roof/);
    assert.match(html, /99999999/);
    assert.doesNotMatch(html, /src=""/);
    assert.match(houseMarkup(null), /No house elements reported/);
    assert.match(houseMarkup({ elements: [] }), /No house elements reported/);
});

test('XSS payloads in label names and house fields stay inert', () => {
    const html = labelChips([{ id: 1, name: PAYLOAD }]) +
        houseMarkup({ elements: [{ type: PAYLOAD, id: PAYLOAD }, { type: 'walls', id: 82000163 }] });
    assert.doesNotMatch(html, /<img src=x/);
    assert.ok(html.includes('&lt;img src=x onerror=alert(1)&gt;'));
});

test('profile dialog panel renders chips and the assembled house', () => {
    const html = renderPlayerProfile(vey);
    assert.match(html, /Labels and Player House/);
    assert.match(html, /<span class="pp-bar-title sr-only">Player Profile<\/span>/, 'bar title does not duplicate the village tab');
    assert.match(html, /class="pp-labels"/);
    assert.match(html, /class="pp-house"/);
    assert.doesNotMatch(html, /ground 82000164/, 'raw id text is gone');
    for (const s of srcs(html)) assert.doesNotMatch(s, /^https?:/);
});

test('displayPartName: acronyms upper-cased, walls Foot -> Walls, Deco -> Decoration', () => {
    assert.equal(displayPartName('Wwe 2026 Ground', 'ground'), 'WWE 2026 Ground');
    assert.equal(displayPartName('Wwe 2026 Foot', 'walls'), 'WWE 2026 Walls');
    assert.equal(displayPartName('Stone Foot 1', 'walls'), 'Stone Walls 1');
    assert.equal(displayPartName('Lny 2024 Foot', 'walls'), 'LNY 2024 Walls');
    assert.equal(displayPartName('Ttrpg Roof', 'roof'), 'TTRPG Roof');
    assert.equal(displayPartName('Mundane Deco 1', 'decoration'), 'Mundane Decoration 1');
    assert.equal(displayPartName('Football Foot', 'walls'), 'Football Walls', 'whole words only');
    assert.equal(displayPartName('Foot Ground', 'ground'), 'Foot Ground', 'Foot only rewritten for walls');
    const html = houseMarkup({ elements: [{ type: 'walls', id: 82000163 }] });
    assert.ok(html.includes(displayPartName(housePart(82000163).name, 'walls')));
    assert.ok(html.includes(`data-part-name="${housePart(82000163).name}"`), 'raw name kept');
});

test('labels + house panel is tidy: equal chips, caps labels, stacked parts rows (CSS contract)', async () => {
    const { readFileSync } = await import('node:fs');
    const css = readFileSync(new URL('../css/style.css', import.meta.url), 'utf8');
    const block = css.slice(css.indexOf('/* ===== P11-LABELS-HOUSE ===== */'), css.indexOf('/* ===== P11-LABELS-HOUSE END ===== */'));
    assert.ok(block.length > 40, 'P11-LABELS-HOUSE block exists');
    assert.match(block, /\.pp-labels\s*\{[^}]*grid-template-columns: repeat\(auto-fit, minmax\(/, 'chips share one width');
    assert.match(renderPlayerProfile(vey), /<section class="profile-panel pp-card profile-wide"><h3 class="pp-title">Labels and Player House/, 'full-width panel: chips on one row');
    assert.match(block, /\.pp-label-name\s*\{[^}]*text-transform: uppercase/, 'caps: Clash mixed-case glyphs');
    assert.match(block, /\.pp-house\s*\{[^}]*display: grid/, 'house + parts in a grid');
    assert.match(block, /\.pp-house-parts li\s*\{[^}]*flex-direction: column/, 'type above name, no clipping');
    assert.match(block, /\.pp-house-name\s*\{[^}]*white-space: normal/, 'part names wrap instead of ellipsis');
});
