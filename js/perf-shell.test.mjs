// Run: node js/perf-shell.test.mjs
// Page-load shell contracts from the 2026-12-31 web-perf audit: Tailwind is a
// local build instead of the 407KB Play CDN.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const ROOT = new URL('..', import.meta.url);
const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const html = read('index.html');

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
