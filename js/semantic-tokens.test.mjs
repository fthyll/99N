import { test } from 'node:test'; import assert from 'node:assert';
import { readFileSync, readdirSync } from 'node:fs';
const css = readFileSync(new URL('../css/style.css', import.meta.url), 'utf8');
test('semantic text/border utilities exist', () => {
  for (const c of ['t-ink', 't-soft', 't-mute', 't-dim', 'b-line', 'b-edge'])
    assert.match(css, new RegExp(`\\.${c}\\s*{`), `missing .${c}`);
});
test('no new gray-* classes outside the allowlist', () => {
  const allow = new Set(); // legacy dikurangi tiap commit; target: kosong
  for (const f of readdirSync(new URL('../js/', import.meta.url)).filter(f => f.endsWith('.js'))) {
    if (allow.has(f)) continue;
    const src = readFileSync(new URL(`../js/${f}`, import.meta.url), 'utf8');
    assert.ok(!/text-gray-\d|border-gray-\d|bg-gray-\d/.test(src), `${f} still uses gray-* classes`);
  }
});
test('css/style.css has no live gray-* selectors (comments only)', () => {
  // strip block comments, then any remaining gray-* token is a live selector
  const stripped = css.replace(/\/\*[\s\S]*?\*\//g, '');
  assert.ok(!/text-gray-\d|border-gray-\d|bg-gray-\d/.test(stripped),
    'style.css still carries gray-* selectors');
});
