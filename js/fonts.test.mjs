// Run: node js/fonts.test.mjs
// The Clash face is self-hosted (assets/fonts/*.woff2) instead of pulled from
// a font CDN, so a broken font silently degrades the whole dashboard to a
// fallback face. These checks pin the files, their binary header, and the
// fact that nothing still asks Google Fonts for Outfit/Fredoka.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../css/style.css', import.meta.url), 'utf8');
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

const faces = [
    { file: 'assets/fonts/Clash-Regular.woff2', weight: '400 500' },
    { file: 'assets/fonts/Clash-Bold.woff2', weight: '600 900' },
];

for (const face of faces) {
    const bytes = readFileSync(new URL(`../${face.file}`, import.meta.url));
    assert.equal(bytes.toString('ascii', 0, 4), 'wOF2', `${face.file} is not WOFF2`);
    assert.ok(bytes.length > 10000, `${face.file} is suspiciously small (${bytes.length} bytes)`);

    const name = face.file.split('/').pop();
    assert.ok(
        css.includes(`url('../${face.file}')`),
        `style.css does not load ${face.file}`
    );
    assert.ok(css.includes(`font-weight: ${face.weight};`), `no @font-face weight range ${face.weight} for ${name}`);
}

assert.ok(css.includes("font-family: 'Clash'"), 'body does not use the Clash face');
assert.ok(html.includes('Clash'), 'index.html does not name the Clash face');
assert.ok(!/fonts\.googleapis\.com/.test(html), 'index.html still loads Google Fonts');
assert.ok(!/fonts\.googleapis\.com/.test(css), 'style.css still loads Google Fonts');
assert.ok(!/Outfit|Fredoka/.test(html + css), 'the old Outfit/Fredoka faces are still referenced');

const mustCover = ['·', '—', '–', '’', '“', '”', '€', '£', '¥', '°', '×'];
// Every non-ASCII glyph the dashboard renders must exist in the shipped font,
// otherwise the browser silently substitutes a different face mid-sentence.
// Needs python3 + fontTools; skipped (not failed) on machines without it.
const hasFontTools = (() => {
    try { execFileSync('python3', ['-c', 'import fontTools'], { stdio: 'ignore' }); return true; }
    catch { return false; }
})();
test('Clash covers the glyphs the UI uses', { skip: hasFontTools ? false : 'python3 fontTools not installed (pip install fonttools)' }, () => {
    const missing = execFileSync(
        'python3',
        ['-c', `
import sys, json
from fontTools.ttLib import TTFont
font = TTFont('assets/fonts/Clash-Regular.woff2')
cmap = set(font.getBestCmap())
chars = set()
for path in ['index.html', 'css/style.css']:
    chars |= set(open(path, encoding='utf-8').read())
for path in __import__('glob').glob('js/*.js'):
    chars |= set(open(path, encoding='utf-8').read())
print(json.dumps(sorted(c for c in chars if ord(c) > 127 and ord(c) not in cmap)))
`],
        { cwd: new URL('..', import.meta.url), encoding: 'utf8' }
    ).trim();
    // Arrows and emoji are intentionally left to the system fallback; only flag
    // characters that carry meaning in the copy.
    const uncovered = mustCover.filter(c => JSON.parse(missing).includes(c));
    assert.deepEqual(uncovered, [], `Clash is missing glyphs the UI uses: ${uncovered.join(' ')}`);
});

// Profile item tiles are portrait squares (in-game "My Profile" grid): they
// must stay fluid and never shrink below a 56px tap-sized tile.
const tilesGrid = css.match(/#playerProfileDialog \.pp-tiles \{[^}]*\}/);
assert.ok(tilesGrid, 'no #playerProfileDialog .pp-tiles grid rule');
const tileMin = tilesGrid[0].match(/auto-fill, (?:minmax\()?(\d+)px/);
assert.ok(tileMin && Number(tileMin[1]) >= 56, `profile tiles must be >= 56px: ${tilesGrid[0]}`);

console.log(`PASS: 2 WOFF2 faces loaded, ${mustCover.length} required glyphs covered`);
