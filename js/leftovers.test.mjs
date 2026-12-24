// Run: node --test js/leftovers.test.mjs
// P5 leftovers: TH spread bars, OS theme follow, no hotlinked clan art,
// one refresh per view on mobile, and the role filter row.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { thSpread, MIN_BAR_PCT } from './th-spread.js';
import { osTheme } from './theme.js';
import { CLAN_BADGE, CLAN_LABELS, clanLabelIcon } from './clan-assets.js';

const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const css = read('css/style.css');
const block = css.slice(css.indexOf('/* ===== P5-LEFTOVERS BEGIN ===== */'), css.indexOf('/* ===== P5-LEFTOVERS END ===== */'));

test('thSpread: one bar per TH, ascending, real counts, minimum visible height', () => {
    const members = [18, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 13, 0].map(townHallLevel => ({ townHallLevel }));
    const bars = thSpread(members);
    assert.deepEqual(bars.map(b => b.th), [8, 13, 18], 'unknown TH (0/missing) is dropped, order ascending');
    assert.deepEqual(bars.map(b => b.count), [10, 1, 1]);
    assert.equal(bars[0].pct, 100);
    assert.equal(bars[1].pct, MIN_BAR_PCT, 'a count of 1 out of 10 is lifted to the minimum');
    assert.ok(MIN_BAR_PCT >= 10 && MIN_BAR_PCT <= 15, 'small counts read, scale still honest');
    assert.deepEqual(thSpread([]), []);
});

test('osTheme: follows the OS only when no theme is stored', () => {
    assert.equal(osTheme(null, true), 'day');
    assert.equal(osTheme(null, false), 'night');
    assert.equal(osTheme('night', true), null);
    assert.equal(osTheme('day', false), null);
    assert.equal(osTheme('junk', true), 'day', 'junk is not a user choice');
});

test('theme storage never throws', async () => {
    const { readTheme, saveTheme } = await import('./theme.js');
    const real = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw new Error('SecurityError'); } });
    try { assert.equal(readTheme(), null); assert.doesNotThrow(() => saveTheme('day')); }
    finally { if (real) Object.defineProperty(globalThis, 'localStorage', real); else delete globalThis.localStorage; }
});

test('app.js wires the OS listener and re-renders charts on it', () => {
    const app = read('js/app.js');
    assert.match(app, /matchMedia\('\(prefers-color-scheme: light\)'\)[\s\S]*?addEventListener\('change'/);
    assert.match(app, /osTheme\(readTheme\(\)/);
});

test('clan art is local: generated map points at existing WebP files', () => {
    assert.ok(CLAN_BADGE && existsSync(new URL(`../${CLAN_BADGE}`, import.meta.url)), String(CLAN_BADGE));
    assert.ok(Object.keys(CLAN_LABELS).length > 0);
    for (const p of Object.values(CLAN_LABELS)) {
        assert.match(p, /^assets\/clan\/[\w-]+\.webp$/);
        assert.ok(existsSync(new URL(`../${p}`, import.meta.url)), p);
    }
    assert.equal(clanLabelIcon('No such label'), null);
    assert.equal(clanLabelIcon('constructor'), null, 'prototype keys are not labels');
});

test('renderAbout emits no http(s) img src, unknown labels fall back to text', async () => {
    const els = {};
    global.document = { getElementById: id => (els[id] ??= { innerHTML: '' }), querySelectorAll: () => [] };
    const { renderAbout } = await import('./render-about.js');
    const index = JSON.parse(read('data/clan_stats_index.json'));
    const clan = JSON.parse(read(`data/clan_stats/${index[0]}`));
    clan.labels = [...(clan.labels || []), { id: 1, name: 'Brand New Label', iconUrls: { small: 'https://api-assets.clashofclans.com/x.png' } }];
    renderAbout(clan, { cwl: { state: 'inWar', season: 's', standings: [
        { tag: clan.tag, name: 'Us', position: 1, badgeUrls: { small: 'https://api-assets.clashofclans.com/a.png' } },
        { tag: '#OTHER', name: 'Them', position: 2, badgeUrls: { small: 'https://api-assets.clashofclans.com/b.png' } },
    ] } });
    const out = els.aboutContent.innerHTML;
    assert.doesNotMatch(out, /src="https?:/);
    assert.match(out, /src="assets\/clan\/badge\.webp"/);
    assert.match(out, /Brand New Label/);
    delete global.document;
});

test('app.js header badge uses the local file, not badgeUrls', () => {
    assert.doesNotMatch(read('js/app.js'), /updateHeader\([^)]*badgeUrls/);
});

test('mobile: section panel heads hide their refresh/title (topbar has the one), h2 stays for SR', () => {
    assert.ok(block.length > 100, 'P5-LEFTOVERS block missing');
    assert.match(block, /@media \(max-width: 1023px\)[\s\S]*?\.panel-head \.sync-btn[\s\S]*?display: none/);
    assert.match(block, /\.members-head h2[\s\S]*?clip: rect\(0,? 0,? 0,? 0\)/, 'h2 is visually hidden, not display:none');
});

test('role filter is one non-wrapping, horizontally scrollable row, 44px', () => {
    assert.match(block, /member-role-filters \{[^}]*flex-wrap: nowrap[^}]*overflow-x: auto/);
    assert.match(block, /member-role-filters \.sub-tab-btn[^{]*\{[^}]*white-space: nowrap/);
    assert.match(block, /member-role-filters \.sub-tab-btn[^{]*\{[^}]*min-height: 44px/);
});

test('#memberDate has a calendar affordance', () => {
    assert.match(block, /#memberDate[^{]*\{[^}]*background-image: url\("data:image\/svg\+xml/);
});

test('fonts test skips (not fails) without fontTools', () => {
    assert.match(read('js/fonts.test.mjs'), /skip/);
});

test('Profile button is the in-game green button (sampled from the reference)', () => {
    const rule = css.slice(css.indexOf('/* ===== P11-PROFILE-BTN ===== */'), css.indexOf('/* ===== P11-PROFILE-BTN END ===== */'));
    assert.ok(rule.length > 40, 'P11-PROFILE-BTN block exists');
    for (const hex of ['#DCF09F', '#86BC40', '#5F8A2F', '#27251D']) assert.match(rule, new RegExp(hex, 'i'), hex);
    assert.match(rule, /color: #fff/i, 'white label');
    assert.match(rule, /-webkit-text-stroke/, 'outlined label');
});

test('Members role filter = in-game tab buttons: green active, orange idle (sampled)', () => {
    const rule = css.slice(css.indexOf('/* ===== P11-ROLE-TABS ===== */'), css.indexOf('/* ===== P11-ROLE-TABS END ===== */'));
    assert.ok(rule.length > 40, 'P11-ROLE-TABS block exists');
    for (const hex of ['#F7CC76', '#E0883E', '#A15324', '#27251D', '#DCF09F', '#86BC40', '#5F8A2F']) assert.match(rule, new RegExp(hex, 'i'), hex);
    assert.match(rule, /member-role-filters \.sub-tab-btn\.active/);
    assert.match(rule, /-webkit-text-stroke/);
    assert.match(rule, /color: #fff/i);
});

test('Members/Wars/Raids Reset = in-game red button (sampled), scoped by id', () => {
    const rule = css.slice(css.indexOf('/* ===== P11-RESET-RED ===== */'), css.indexOf('/* ===== P11-RESET-RED END ===== */'));
    assert.ok(rule.length > 40, 'P11-RESET-RED block exists');
    for (const hex of ['#EE908C', '#E45956', '#D14644', '#912628', '#27251D']) assert.match(rule, new RegExp(hex, 'i'), hex);
    assert.match(rule, /#resetMembersFilters, #resetWarFilters, #resetRaidSort\s*\{/);
    assert.doesNotMatch(rule, /(^|[\s,}])\.btn-reset\s*\{/, 'shared .btn-reset (Retry etc.) untouched');
    assert.match(rule, /color: #fff/i);
});

test('Wars result filter = same in-game tab buttons as the role filter (green active, orange idle)', () => {
    const rule = css.slice(css.indexOf('/* ===== P12-WAR-RESULTS ===== */'), css.indexOf('/* ===== P12-WAR-RESULTS END ===== */'));
    assert.ok(rule.length > 40, 'P12-WAR-RESULTS block exists');
    assert.match(rule, /#section-war \.wt-results \.sub-tab-btn\s*\{/);
    assert.match(rule, /#section-war \.wt-results \.sub-tab-btn\.active\s*\{/);
    assert.match(rule, /var\(--gb-orange\)/); assert.match(rule, /var\(--gb-green\)/);
    // Role filter reads the same tokens: one source for both.
    const role = css.slice(css.indexOf('/* ===== P11-ROLE-TABS ===== */'), css.indexOf('/* ===== P11-ROLE-TABS END ===== */'));
    assert.match(role, /var\(--gb-orange\)/); assert.match(role, /var\(--gb-green\)/);
    const html = read('index.html');
    const bar = html.slice(html.indexOf('class="wt-results"'), html.indexOf('</div>', html.indexOf('class="wt-results"')));
    assert.match(bar, /data-war-filter="all"[^>]*aria-pressed="true"/);
    for (const f of ['victory', 'loss', 'draw']) assert.match(bar, new RegExp(`data-war-filter="${f}"[^>]*aria-pressed="false"`), f);
    const app = read('js/app.js');
    assert.match(app, /function setWarResultFilter[\s\S]*?\.wt-results \.sub-tab-btn[\s\S]*?aria-pressed/, 'scoped to the result bar, sets aria-pressed');
});

test('Raids sub-tabs + mobile sort buttons = the same in-game tab buttons (green active, orange idle)', () => {
    const rule = css.slice(css.indexOf('/* ===== P19-RAID-BUTTONS ===== */'), css.indexOf('/* ===== P19-RAID-BUTTONS END ===== */'));
    assert.ok(rule.length > 40, 'P19-RAID-BUTTONS block exists');
    assert.match(rule, /#section-raids \.raid-subtabs \.sub-tab-btn\s*[,{]/);
    assert.match(rule, /#section-raids \.raid-subtabs \.sub-tab-btn\.active/);
    assert.match(rule, /@media \(max-width: 767px\)[\s\S]*\.raid-table thead \.th-sort/, 'mobile sort chips');
    assert.match(rule, /\[aria-sort\] \.th-sort/, 'active sort = green');
    for (const t of ['--gb-orange', '--gb-green', '--gb-outline']) assert.match(rule, new RegExp(`var\\(${t}\\)`), t);
    const html = read('index.html');
    const bar = html.slice(html.indexOf('class="raid-subtabs"'), html.indexOf('</div>', html.indexOf('class="raid-subtabs"')));
    assert.match(bar, /id="raid-subtab-summary"[^>]*aria-pressed="true"/);
    for (const s of ['attacks', 'defenses']) assert.match(bar, new RegExp(`id="raid-subtab-${s}"[^>]*aria-pressed="false"`), s);
    assert.match(read('js/app.js'), /function switchRaidSubView[\s\S]*?aria-pressed/, 'switchRaidSubView keeps aria-pressed in sync');
});
