// Run: node js/shell.test.mjs
// Phase 2 shell contract: the drawer/topbar markup js/app.js drives, and the
// spec §2.2 tokens in both themes. A renamed id or a dropped token fails here
// instead of silently un-styling the page.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const css = readFileSync(new URL('../css/style.css', import.meta.url), 'utf8');
const app = readFileSync(new URL('./app.js', import.meta.url), 'utf8');

test('drawer markup matches what setDrawer() reads', () => {
    assert.match(html, /<aside id="sidebar"/);
    assert.match(html, /id="navToggle"[^>]*aria-controls="sidebar"[^>]*aria-expanded="false"/);
    assert.match(html, /id="drawerBackdrop"[^>]*hidden/);
    for (const id of ['sidebar', 'navToggle', 'drawerBackdrop', 'viewTitle', 'crumbClan'])
        assert.ok(app.includes(`'${id}'`), `app.js no longer reads #${id}`);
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
    const live = css.replace(/\/\*[\s\S]*?\*\//g, '');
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
