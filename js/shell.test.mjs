// Run: node js/shell.test.mjs
// Shell contract (P12 top tab bar): the header/nav markup js/app.js drives, and the
// spec §2.2 tokens in both themes. A renamed id or a dropped token fails here
// instead of silently un-styling the page.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const css = readFileSync(new URL('../css/style.css', import.meta.url), 'utf8');
const app = readFileSync(new URL('./app.js', import.meta.url), 'utf8');

const TABS = ['about', 'members', 'war', 'raids', 'stats', 'rankings'];
const header = html.slice(html.indexOf('<header class="topbar"'), html.indexOf('</header>'));
const live = css.replace(/\/\*[\s\S]*?\*\//g, '');

test('P12 shell: no sidebar, drawer or hamburger left anywhere', () => {
    assert.doesNotMatch(html, /<aside\b/);
    for (const id of ['sidebar', 'navToggle', 'drawerClose', 'drawerBackdrop'])
        assert.ok(!html.includes(`id="${id}"`) && !app.includes(`'${id}'`), `#${id} still present`);
    assert.doesNotMatch(app, /setDrawer|bindDrawer|drawer-open/);
    assert.doesNotMatch(live, /\.sidebar|\.drawer-|\.nav-toggle|--sidebar-w/);
    for (const id of ['viewTitle', 'crumbClan', 'pageTitle', 'clanBadge', 'themeToggle'])
        assert.ok(app.includes(`'${id}'`), `app.js no longer reads #${id}`);
});

test('P12 shell: header holds brand, actions and the 6-tab nav in order', () => {
    assert.match(header, /id="clanBadge"/);
    assert.match(header, /<h1 id="pageTitle"/);
    assert.match(header, /id="themeToggle"/);
    const nav = header.slice(header.indexOf('<nav class="nav"'), header.indexOf('</nav>'));
    assert.ok(nav.length > 0, 'nav.nav is not inside the header');
    assert.match(nav, /aria-label="Dashboard sections"/);
    const btns = [...nav.matchAll(/<button id="tab-([a-z]+)" class="tab-btn" aria-controls="section-([a-z]+)"/g)];
    assert.deepEqual(btns.map(m => m[1]), TABS);
    for (const m of btns) assert.equal(m[1], m[2]);
    // aria-current=page is the one active marker, set by markActiveTab().
    assert.match(app, /function markActiveTab[\s\S]*?setAttribute\('aria-current', 'page'\)/);
});

test('P12-TOPNAV block: in-game window tab colours, 44px tabs, print hides the bar', () => {
    const block = css.slice(css.indexOf('/* ===== P12-TOPNAV ===== */'), css.indexOf('/* ===== P12-TOPNAV END ===== */'));
    assert.ok(block.length > 100, 'P12-TOPNAV block missing');
    for (const hex of ['#857D72', '#756C63', '#9B9189', '#F2F1E7', '#E9E8E0', '#27251D'])
        assert.match(block, new RegExp(hex, 'i'), hex);
    // Trough is the shell's dark wood brown, not the grey #5E5955 of the dialog reference.
    assert.match(block, /--gt-trough:[^;]*#33291F/i);
    assert.doesNotMatch(block.match(/--gt-trough:[^;]*;/)[0], /#5E5955/i);
    // The cream band spans the content column only (aligned to the panel), not edge to edge.
    assert.doesNotMatch(block, /\.topbar \.nav\s*\{[^}]*inset 0 -8px 0 var\(--gt-sheet\)/, 'no full-bleed band on the nav');
    assert.match(block, /\.topbar::after\s*\{[^}]*left: var\(--band-inset\)[^}]*right: var\(--band-inset\)/, 'band on the non-scrolling header, panel-aligned');
    assert.match(block, /\.tab-btn[^{]*\{[^}]*min-height: 44px/);
    assert.match(block, /\.nav[^{]*\{[^}]*overflow-x: auto[^}]*scroll-snap-type: x/);
    // The profile dialog tabs read the same shared tokens.
    const pp = css.slice(css.indexOf('/* ===== P11-PP-TABS ===== */'), css.indexOf('/* ===== P11-PP-TABS END ===== */'));
    assert.match(pp, /var\(--gt-idle\)/);
    assert.match(pp, /var\(--gt-active\)/);
    const print = css.slice(css.indexOf('@media print'));
    assert.match(print, /\.topbar[^{]*\{[^}]*display: none/);
});

test('topbar carries the real freshness chip and a refresh control', () => {
    const top = html.slice(html.indexOf('<header class="topbar"'), html.indexOf('</header>'));
    assert.match(top, /id="freshness"[^>]*aria-live="polite"/);
    assert.match(top, /onclick="window\.syncData\(\)"[^>]*class="[^"]*sync-btn/);
});

test('game-material tokens are defined for both themes (no purple)', () => {
    const tokens = ['--bg-primary', '--bg-secondary', '--bg-card', '--bg-elevated', '--wood',
        '--accent-gold', '--accent-green', '--text-primary', '--text-secondary', '--border-color',
        '--success', '--danger', '--warning', '--rim'];
    for (const theme of ['night', 'day']) {
        const block = css.match(new RegExp(`html\\[data-theme="${theme}"\\] \\{([^}]*)\\}`))?.[1] || '';
        for (const t of tokens) assert.match(block, new RegExp(`${t}:\\s*\\d`), `${theme} lacks ${t}`);
    }
    const night = css.match(/html\[data-theme="night"\] \{([^}]*)\}/)[1];
    assert.match(night, /--wood:\s*51 41 31;/);        // #33291F
    assert.match(night, /--bg-card:\s*238 234 222;/);  // #EEEADE parchment
    assert.ok(!/accent-purple|139 92 246|167 139 250|124 58 237/.test(live), 'purple accent is back');
});

test('the wood shell uses the local Fan Kit material texture', () => {
    assert.match(css, /url\('\.\.\/assets\/fankit\/material\/material-wood\.webp'\)/);
});

test('legacy names read by tailwind.config and charts.js stay defined', () => {
    for (const t of ['--t-white', '--gold', '--gold-bright', '--gold-deep', '--gold-fill', '--g300', '--g400',
        '--g500', '--g600', '--g700', '--g800', '--g900', '--s-inset', '--s-card', '--s-hover', '--muted',
        '--bar0', '--bar1', '--bar2', '--bar3'])
        assert.match(css, new RegExp(`\\s${t}:`), `missing ${t}`);
});

test('no transition: all', () => {
    assert.ok(!/transition:\s*all\b/.test(css.replace(/\/\*[\s\S]*?\*\//g, '')));
});

test('brand = in-game identity plate: beige tile with the badge, clan-level star on its corner, white stroked name', () => {
    const top = html.slice(html.indexOf('<header class="topbar"'), html.indexOf('</header>'));
    assert.match(top, /class="brand-mark"[\s\S]*?id="clanBadge"/);
    assert.match(top, /id="brandLevel"[^>]*class="brand-level"[^>]*aria-hidden="true"/, 'level star slot on the tile');
    const block = css.slice(css.indexOf('/* ===== P12-BRAND ===== */'), css.indexOf('/* ===== P12-BRAND END ===== */'));
    assert.ok(block.length > 40, 'P12-BRAND block exists');
    assert.match(block, /\.brand-mark\s*\{[^}]*#E9E8E0/i, 'beige game tile');
    assert.match(block, /\.brand-level\s*\{[^}]*xp-badge\.webp/, 'level sits on the game XP star art');
    assert.match(block, /\.brand-title\s*\{[^}]*color: #fff[^}]*-webkit-text-stroke/i, 'white outlined name');
    assert.match(app, /brandLevel/, 'app.js fills the clan level');
});
