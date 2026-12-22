// Run: node --test js/motion.test.mjs
// Spec §6 motion contract: spec-timed duration tokens, explicit transition
// properties only, and a reduced-motion block that collapses every token.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const read = p => readFileSync(new URL(p, import.meta.url), 'utf8');
const css = read('../css/style.css').replace(/\/\*[\s\S]*?\*\//g, '');
const raw = read('../css/style.css');
const BEGIN = '/* ===== P7-MOTION BEGIN ===== */', END = '/* ===== P7-MOTION END ===== */';
const block = raw.slice(Math.max(0, raw.indexOf(BEGIN)), raw.indexOf(END) + 1 || 0).replace(/\/\*[\s\S]*?\*\//g, '');

test('P7-MOTION block exists and closes the stylesheet', () => {
    assert.ok(raw.includes(BEGIN) && raw.includes(END), 'P7-MOTION block missing');
    const after = raw.slice(raw.indexOf(END) + END.length).trim();
    assert.ok(after === '' || after.startsWith('/* ===== P7-'), 'only later P7-* marker blocks may follow P7-MOTION');
});

const SPEC = { '--dur-btn': '180ms', '--dur-card': '200ms', '--dur-modal': '220ms',
    '--dur-dropdown': '160ms', '--dur-page': '250ms', '--dur-progress': '600ms' };

test('no `transition: all` in CSS, nor Tailwind transition-all in markup/JS', () => {
    assert.doesNotMatch(css, /transition\s*:\s*all\b/i);
    assert.doesNotMatch(css, /transition-property\s*:\s*all\b/i);
    const files = ['../index.html', ...readdirSync(new URL('.', import.meta.url))
        .filter(f => f.endsWith('.js')).map(f => `./${f}`)];
    for (const f of files) assert.doesNotMatch(read(f), /\btransition-all\b/, `${f} uses transition-all`);
});

test('every transition declaration names its properties', () => {
    for (const [, value] of css.matchAll(/(?<![-\w])transition\s*:\s*([^;}]+)/g)) {
        if (/^\s*none\b/.test(value)) continue;
        for (const part of value.split(/,(?![^(]*\))/))
            assert.match(part.trim(), /^[a-z-]+\s/, `transition part without a property: "${part.trim()}"`);
    }
});

test('motion tokens exist with spec §6 values', () => {
    const root = block.match(/:root\s*\{([^}]*)\}/);
    assert.ok(root, 'P7-MOTION :root token block missing');
    for (const [name, value] of Object.entries(SPEC))
        assert.match(root[1], new RegExp(`${name}\\s*:\\s*${value}\\s*;`), `${name} should be ${value}`);
    assert.match(root[1], /--ease-out\s*:\s*cubic-bezier\(/);
});

test('prefers-reduced-motion collapses every duration token', () => {
    const at = block.indexOf('@media (prefers-reduced-motion: reduce)');
    assert.ok(at >= 0, 'reduced-motion block missing from P7-MOTION');
    const rm = block.slice(at);
    for (const name of Object.keys(SPEC))
        assert.match(rm, new RegExp(`${name}\\s*:\\s*0?\\.01ms`), `${name} not zeroed under reduced motion`);
    assert.match(rm, /animation\s*:\s*none/);
});

test('page, dialog and progress motion consume the tokens', () => {
    assert.match(block, /\[id\^="section-"\][^{]*\{[^}]*animation\s*:[^;]*var\(--dur-page\)/);
    assert.match(block, /#playerProfileDialog[^{]*\{[^}]*var\(--dur-modal\)/);
    assert.match(block, /::backdrop[^{]*\{[^}]*var\(--dur-modal\)/);
    for (const sel of ['.wd-bar-fill', '.raid-bar i', '.kpi-bars li i', '.profile-progress > span'])
        assert.ok(block.includes(sel), `progress bar ${sel} has no grow animation`);
    assert.match(block, /var\(--dur-progress\)/);
});
