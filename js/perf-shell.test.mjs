// Run: node js/perf-shell.test.mjs
// Page-load shell contracts from the 2026-12-31 web-perf audit: Tailwind is a
// local build instead of the 407KB Play CDN, the Clash fonts are preloaded, the
// vendored flatpickr/chart scripts are deferred, Town Hall icons have small
// thumbnails, and the favicon is a small file instead of the 85KB TH18 art.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { getTHThumb, getTHImage, TH_FALLBACK, TH_MAX } from './constants.js';

const ROOT = new URL('..', import.meta.url);
const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const bytes = f => readFileSync(new URL(`../${f}`, import.meta.url));
const size = f => statSync(new URL(`../${f}`, import.meta.url)).size;
const html = read('index.html');

const isWebp = b => b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP';
// Largest pixel dimension from the WebP container headers (VP8X/VP8 /VP8L).
function webpDims(b) {
    const fmt = b.toString('latin1', 12, 16);
    if (fmt === 'VP8X') return { w: 1 + b.readUIntLE(24, 3), h: 1 + b.readUIntLE(27, 3) };
    if (fmt === 'VP8 ') return { w: b.readUInt16LE(26) & 0x3fff, h: b.readUInt16LE(28) & 0x3fff };
    if (fmt === 'VP8L') {
        const n = b.readUInt32LE(21);
        return { w: 1 + (n & 0x3fff), h: 1 + ((n >> 14) & 0x3fff) };
    }
    throw new Error(`unknown WebP chunk ${fmt}`);
}

test('Tailwind is a local build: no Play CDN, config + built css shipped', () => {
    assert.doesNotMatch(html, /cdn\.tailwindcss\.com/, 'index.html still loads the Play CDN');
    assert.doesNotMatch(html, /tailwind\.config\s*=/, 'inline tailwind.config still in index.html');
    assert.match(html, /<link rel="stylesheet" href="css\/tailwind\.css">/);
    // Play CDN injected its <style> after the <link>s; local build keeps that order
    // (tailwind.css last) so utilities still beat the equal-specificity rules in style.css.
    assert.ok(html.indexOf('css/tailwind.css') > html.indexOf('css/style.css'),
        'tailwind.css must load after style.css (utilities win ties, as with the Play CDN)');
    const css = read('css/tailwind.css');
    assert.ok(css.length > 1000, `css/tailwind.css is suspiciously small (${css.length})`);
    assert.match(css, /\.bg-card|\.text-gold|\.sr-only/, 'built css lacks the utility classes');
    const cfg = read('tailwind.config.cjs');
    assert.match(cfg, /content:\s*\[[^\]]*'\.\/index\.html'[^\]]*'\.\/js\/\*\*\/\*\.js'/);
    for (const token of ['--t-white', '--gold', '--s-card', '--s-hover', 'Clash'])
        assert.ok(cfg.includes(token), `tailwind.config.cjs lost token ${token}`);
    const pkg = JSON.parse(read('package.json'));
    assert.match(pkg.scripts['build:css'] || '', /tailwindcss -i css\/tailwind\.src\.css -o css\/tailwind\.css --minify/);
    assert.ok(pkg.devDependencies?.tailwindcss, 'tailwindcss devDependency missing');
    assert.match(read('css/tailwind.src.css'), /@tailwind base;[\s\S]*@tailwind components;[\s\S]*@tailwind utilities;/);
});

test('Clash fonts are preloaded before the stylesheets', () => {
    for (const f of ['assets/fonts/Clash-Regular.woff2', 'assets/fonts/Clash-Bold.woff2']) {
        const tag = `<link rel="preload" href="${f}" as="font" type="font/woff2" crossorigin>`;
        assert.ok(html.includes(tag), `missing preload for ${f}`);
        assert.ok(html.indexOf(tag) < html.indexOf('css/tailwind.css'), `${f} preload must precede the stylesheets`);
    }
});

test('vendored flatpickr and chart scripts are deferred', () => {
    assert.match(html, /<script src="assets\/vendor\/flatpickr\.min\.js" defer><\/script>/);
    assert.match(html, /<script src="assets\/vendor\/chart\.umd\.min\.js" defer><\/script>/);
    // defer scripts run before any type=module script (modules are deferred too, in order).
    assert.ok(html.indexOf('assets/vendor/chart.umd.min.js') < html.indexOf('type="module"'));
});

test('getTHThumb: small WebP thumbnails for TH1..TH_MAX, fallback otherwise', () => {
    let total = 0;
    for (let lv = 1; lv <= TH_MAX; lv++) {
        const path = getTHThumb(lv);
        assert.equal(path, `assets/th/Town_Hall${lv}.webp`, String(lv));
        const b = bytes(path);
        assert.ok(isWebp(b), `${path} is not WebP`);
        const { w, h } = webpDims(b);
        assert.ok(Math.max(w, h) <= 128, `${path} is ${w}x${h}, expected <= 128px`);
        total += b.length;
    }
    assert.ok(total < 90 * 1024, `TH thumbnails total ${total} bytes, expected < 90KB`);
    for (const lv of [TH_MAX + 1, 0, -1, undefined, null, '', 'x', 3.5])
        assert.equal(getTHThumb(lv), TH_FALLBACK, String(lv));
    assert.equal(getTHThumb('17'), 'assets/th/Town_Hall17.webp');
    // Full-size art stays untouched for the 140px profile figure.
    assert.equal(getTHImage('17'), 'assets/Town_Hall17.webp');
    assert.ok(size('assets/Town_Hall18.webp') > 40 * 1024, 'full-size TH18 art should stay full size');
});

test('small WebP favicon shipped and linked from index.html', () => {
    assert.match(html, /<link rel="icon" type="image\/webp" href="assets\/favicon\.webp">/);
    const b = bytes('assets/favicon.webp');
    assert.ok(isWebp(b), 'assets/favicon.webp is not WebP');
    assert.ok(b.length < 4 * 1024, `favicon is ${b.length} bytes, expected < 4KB`);
    const { w, h } = webpDims(b);
    assert.equal(Math.max(w, h), 64, `favicon is ${w}x${h}, expected 64x64`);
});

test('thumbnails are used for small TH icons, not the full-size art', () => {
    const uses = {
        'js/render-members.js': /getTHThumb/,
        'js/render-raid.js': /getTHThumb/,
        'js/render-war.js': /getTHThumb/,
        'js/render-about.js': /getTHThumb/,
        'js/player-profile.js': /getTHImage/,
    };
    for (const [file, re] of Object.entries(uses)) assert.match(read(file), re, file);
    // render-members/raid/war/about should no longer import the full-size getter.
    for (const file of ['js/render-members.js', 'js/render-raid.js', 'js/render-war.js', 'js/render-about.js'])
        assert.doesNotMatch(read(file), /\bgetTHImage\b/, `${file} still uses full-size getTHImage`);
});

test('build:css output is reproducible (committed css matches a fresh build)', () => {
    // ponytail: skip when devDependencies are not installed (e.g. CI without npm ci).
    const root = fileURLToPath(ROOT);
    if (!existsSync(join(root, 'node_modules/.bin/tailwindcss'))) return;
    const built = execFileSync(join(root, 'node_modules/.bin/tailwindcss'),
        ['-i', 'css/tailwind.src.css', '-o', '/dev/stdout', '--minify'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    assert.equal(built.trim(), read('css/tailwind.css').trim(), 'css/tailwind.css is stale: run npm run build:css');
});
