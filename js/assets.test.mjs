import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { getTHImage, TH_FALLBACK, TH_MAX } from './constants.js';

for (let level = 1; level <= TH_MAX; level++) {
    const path = getTHImage(level);
    const bytes = readFileSync(new URL(`../${path}`, import.meta.url));
    assert.equal(bytes.toString('ascii', 0, 4), 'RIFF', path);
    assert.equal(bytes.toString('ascii', 8, 12), 'WEBP', path);
}
assert.throws(() => readFileSync(new URL(`../assets/Town_Hall${TH_MAX + 1}.webp`, import.meta.url)), 'TH_MAX is stale: art for the next TH exists');
for (const lv of [TH_MAX + 1, 0, undefined, null, '', 'x', 3.5]) assert.equal(getTHImage(lv), TH_FALLBACK, String(lv));
assert.equal(getTHImage('17'), 'assets/Town_Hall17.webp');
assert.equal(readFileSync(new URL(`../${TH_FALLBACK}`, import.meta.url)).toString('ascii', 8, 12), 'WEBP');
console.log('PASS: TH1–TH19 resolve to WebP assets');
