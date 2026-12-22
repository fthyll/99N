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

test('spec §2.2 tokens are defined for both themes', () => {
    const tokens = ['--bg-primary', '--bg-secondary', '--bg-card', '--bg-elevated', '--accent-purple',
        '--accent-purple-hover', '--accent-gold', '--text-primary', '--text-secondary', '--border-color',
        '--success', '--danger', '--warning'];
    for (const theme of ['night', 'day']) {
        const block = css.match(new RegExp(`html\\[data-theme="${theme}"\\] \\{([^}]*)\\}`))?.[1] || '';
        for (const t of tokens) assert.match(block, new RegExp(`${t}:\\s*\\d`), `${theme} lacks ${t}`);
    }
    const night = css.match(/html\[data-theme="night"\] \{([^}]*)\}/)[1];
    assert.match(night, /--bg-primary:\s*9 11 16;/);
    assert.match(night, /--accent-purple:\s*139 92 246;/);
    assert.match(night, /--accent-gold:\s*232 180 79;/);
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
