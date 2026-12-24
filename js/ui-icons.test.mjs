// Run: node --test js/ui-icons.test.mjs
// Fan Kit UI icons (assets/ui/): files exist and are WebP, uiIcon() is
// decorative and sized, and each view that uses them renders local paths only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { UI_ICONS, uiIcon } from './ui-icons.js';
import { renderPlayerProfile } from './player-profile.js';
import { membersMarkup } from './render-members.js';
import { getWarSummaryHtml } from './render-war.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = p => readFileSync(join(ROOT, p), 'utf8');

test('every UI_ICONS path exists and is WebP', () => {
    assert.deepEqual(Object.keys(UI_ICONS).sort(),
        ['clock', 'defense', 'donated', 'received', 'search', 'trophy', 'warStars']);
    for (const [name, path] of Object.entries(UI_ICONS)) {
        assert.match(path, /^assets\/ui\/[a-z-]+\.webp$/, name);
        assert.ok(existsSync(join(ROOT, path)), path);
        const head = readFileSync(join(ROOT, path)).subarray(0, 12);
        assert.equal(head.toString('latin1', 0, 4), 'RIFF', path);
        assert.equal(head.toString('latin1', 8, 12), 'WEBP', path);
    }
});

test('uiIcon() is decorative, sized, local', () => {
    const html = uiIcon('trophy', 22);
    assert.equal(html, `<img class="ui-icon" src="${UI_ICONS.trophy}" alt="" width="22" height="22" decoding="async">`);
    assert.match(uiIcon('clock', 16, 'x y'), /^<img class="x y" /);
    assert.equal(uiIcon('nope', 16), '');
});

test('player profile header uses war stars, trophy, donated, received icons', () => {
    const players = JSON.parse(read('data/player_profiles.json')).players;
    const p = players['#9090VYJLJ'] || Object.values(players).find(x => x.tag === '#9090VYJLJ') || Object.values(players)[0];
    assert.ok(p, 'a player in data/player_profiles.json');
    const html = renderPlayerProfile(p);
    const header = html.slice(html.indexOf('<header'), html.indexOf('</header>'));
    for (const k of ['warStars', 'trophy', 'donated', 'received']) assert.ok(header.includes(`src="${UI_ICONS[k]}"`), k);
    assert.doesNotMatch(html, /class="pp-star"/);
    assert.match(header, /War Stars Won:/);
    assert.match(header, /Troops donated:/);
    assert.match(header, /Troops received:/);
});

test('overview KPIs pass war stars, trophy, donated, clock icons like Capital Gold', () => {
    const app = read('js/app.js');
    for (const [label, key] of [['Total Trophies', 'trophy'], ['Donations', 'donated'], ['War Stars \\(career\\)', 'warStars'], ['Goldpass Ends', 'clock']]) {
        assert.match(app, new RegExp(`\\['${label}',[^\\n]*UI_ICONS\\.${key}\\]`), label);
    }
    assert.match(app, /\['Capital Gold',[^\n]*CAPITAL_GOLD\]/);
});

test('members table headers and cards carry the stat icons once per header', () => {
    const m = { tag: '#P1', name: 'A', role: 'member', townHallLevel: 17, trophies: 1, donations: 2, donationsReceived: 3 };
    const out = membersMarkup([m, { ...m, tag: '#P2' }], { '#P1': { warStars: 5 } }, { total: 2 });
    const thead = out.slice(out.indexOf('<thead'), out.indexOf('</thead>'));
    const tbody = out.slice(out.indexOf('<tbody'), out.indexOf('</tbody>'));
    const cards = out.slice(out.indexOf('<ul class="member-cards"'));
    for (const k of ['trophy', 'warStars', 'donated', 'received']) {
        assert.ok(thead.includes(`src="${UI_ICONS[k]}"`), `th ${k}`);
        assert.ok(!tbody.includes(UI_ICONS[k]), `no row icon ${k}`);
        assert.equal(cards.split(`src="${UI_ICONS[k]}"`).length - 1, 2, `card ${k}`);
    }
});

test('war card score uses the war stars icon and keeps the aria-label', () => {
    const war = { state: 'inWar', endTime: '20991231T000000.000Z', teamSize: 15,
        clan: { name: 'Us', tag: '#A', stars: 10, destructionPercentage: 50, members: [] },
        opponent: { name: 'Them', tag: '#B', stars: 7, destructionPercentage: 40, members: [] } };
    const html = getWarSummaryHtml(war, new Date('2026-01-01T00:00:00Z'));
    assert.match(html, /aria-label="Stars 10 to 7"/);
    assert.ok(html.includes(`src="${UI_ICONS.warStars}"`));
    assert.doesNotMatch(html, /wr-dash[^>]*>★/);
    assert.ok(html.includes(`src="${UI_ICONS.clock}"`), 'countdown clock');
    assert.doesNotMatch(html, /src="https?:/);
});

test('search inputs use the local magnifier; raid defenses tab has the shield', () => {
    const css = read('css/style.css');
    const block = css.slice(css.indexOf('/* ===== P12-ICONS ===== */'), css.indexOf('/* ===== P12-ICONS END ===== */'));
    assert.ok(block.length > 30, 'P12-ICONS block');
    assert.match(block, /#memberSearch[^{]*\{[^}]*url\(['"]?\.\.\/assets\/ui\/search\.webp/);
    assert.match(block, /#warSearch[^{]*\{[^}]*url\(['"]?\.\.\/assets\/ui\/search\.webp/);
    const html = read('index.html');
    assert.match(html, /id="raid-subtab-defenses"[^>]*><img class="ui-icon[^"]*" src="assets\/ui\/defense\.webp" alt=""/);
    assert.match(read('js/render-war.js'), /id="showDefenses"[^`]*\$\{uiIcon\('defense'/);
});

test('assets/ui is documented with the Fan Content Policy notice', () => {
    const doc = read('assets/ui/README.md');
    assert.match(doc, /This material is unofficial and is not endorsed by Supercell\./);
    assert.match(doc, /fankit\.supercell\.com/);
    for (const p of Object.values(UI_ICONS)) assert.ok(doc.includes(p.split('/').pop()), p);
});
