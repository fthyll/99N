import { test } from 'node:test'; import assert from 'node:assert';
import { readFileSync } from 'node:fs';
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const about = readFileSync(new URL('./render-about.js', import.meta.url), 'utf8');
test('section headers use .panel-head', () => {
  assert.match(html, /class="panel-head"/);
  assert.match(about, /class="panel-head"/);
});
