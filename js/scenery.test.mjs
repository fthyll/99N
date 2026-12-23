// P14-SCENERY: the Overview clan card banner shows a local Fan Kit scenery the
// user picks in a dialog; the choice is kept in localStorage ('coc-scenery').
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = p => readFileSync(new URL(`../${p}`, import.meta.url));
const els = {};
global.document = { getElementById: id => (els[id] ??= { innerHTML: '' }), querySelectorAll: () => [] };
const store = new Map();
global.localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)) };
const { SCENERIES, DEFAULT_SCENERY, getScenery, sceneryStorageKey, loadSceneryId, saveSceneryId } = await import('./scenery.js');
const { renderAbout } = await import('./render-about.js');
const manifest = JSON.parse(read('assets/scenery/manifest.json'));
const idx = JSON.parse(read('data/clan_stats_index.json'));
const clan = JSON.parse(read(`data/clan_stats/${idx[0]}`));
const render = () => { renderAbout(clan, { cwl: { state: 'notInSeason' } }); return els.aboutContent.innerHTML; };
const escHtml = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

test('SCENERIES: 74 unique local WebP files, in sync with manifest.json', () => {
    assert.equal(SCENERIES.length, 74);
    assert.equal(new Set(SCENERIES.map(s => s.id)).size, 74, 'ids unique');
    assert.deepEqual(SCENERIES, manifest.map(({ id, name, file }) => ({ id, name, file })), 'run scripts/sync_scenery_manifest.py');
    for (const s of SCENERIES) {
        assert.match(s.file, /^assets\/scenery\/[a-z0-9-]+\.webp$/, s.id);
        const b = read(s.file);
        assert.equal(b.toString('latin1', 0, 4), 'RIFF', s.file);
        assert.equal(b.toString('latin1', 8, 12), 'WEBP', s.file);
    }
});

test('getScenery: known id, unknown id falls back to Classic', () => {
    assert.equal(sceneryStorageKey, 'coc-scenery');
    assert.equal(DEFAULT_SCENERY, 'classic');
    assert.equal(getScenery('classic').file, 'assets/scenery/classic.webp');
    assert.equal(getScenery('nope').id, 'classic');
    assert.equal(getScenery(undefined).id, 'classic');
    assert.equal(getScenery(SCENERIES[5].id), SCENERIES[5]);
});

test('storage helpers tolerate a throwing or missing localStorage', () => {
    const boom = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('quota'); } };
    assert.equal(loadSceneryId(boom), 'classic');
    assert.equal(saveSceneryId('lunar-new-year', boom), false);
    assert.equal(loadSceneryId(null), 'classic');
    const m = new Map(); const s = { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) };
    assert.equal(saveSceneryId(SCENERIES[3].id, s), true);
    assert.equal(m.get('coc-scenery'), SCENERIES[3].id);
    assert.equal(loadSceneryId(s), SCENERIES[3].id);
    m.set('coc-scenery', 'javascript:alert(1)');
    assert.equal(loadSceneryId(s), 'classic', 'unknown stored value is ignored');
    assert.equal(saveSceneryId('nope', s), false, 'unknown id is not stored');
});

test('banner carries --ci-scenery = stored or default path, plus the picker button', () => {
    store.clear();
    let html = render();
    assert.match(html, /class="ci-banner" style="--ci-scenery:url\(&#39;assets\/scenery\/classic\.webp&#39;\);background-image:var\(--ci-overlay\),var\(--ci-scenery\)"/);
    const pick = SCENERIES.find(s => s.id !== 'classic');
    store.set('coc-scenery', pick.id);
    html = render();
    assert.ok(html.includes(`--ci-scenery:url(&#39;${pick.file}&#39;)`), 'stored choice survives a repaint');
    store.set('coc-scenery', "x');background:url(http://evil)");
    assert.ok(render().includes('assets/scenery/classic.webp'), 'garbage in storage -> default');
    assert.match(html, /<button[^>]*id="sceneryBtn"[^>]*aria-haspopup="dialog"[^>]*aria-controls="sceneryDialog"/);
    assert.ok(html.includes('id="viewWarHistoryBtn"'));
});

test('picker dialog lists all 74 tiles, escaped names, current one pressed', () => {
    store.set('coc-scenery', 'classic');
    const html = render();
    const d = html.slice(html.indexOf('<dialog id="sceneryDialog"'), html.indexOf('</dialog>'));
    assert.match(d, /aria-labelledby="sceneryTitle"/);
    assert.match(d, /id="sceneryTitle"[^>]*>Choose scenery</);
    assert.match(d, /class="sc-close"[^>]*aria-label="Close"/);
    const tiles = [...d.matchAll(/<button type="button" class="sc-tile" data-scenery="([^"]+)" aria-pressed="(true|false)">/g)];
    assert.equal(tiles.length, 74);
    assert.deepEqual(tiles.filter(t => t[2] === 'true').map(t => t[1]), ['classic']);
    for (const s of SCENERIES) {
        assert.ok(d.includes(`<img src="${s.file}" alt="" loading="lazy"`), s.id);
        assert.ok(d.includes(`<span class="sc-name">${escHtml(s.name)}</span>`), s.name);
    }
});

test('no hotlinks in the Overview markup', () => {
    const html = render();
    assert.doesNotMatch(html, /src="https?:/);
    assert.doesNotMatch(html, /url\((&#39;|'|")?https?:/);
});

test('CSS: overlay over the scenery, gradient fallback, focus ring, no transition: all', () => {
    const css = read('css/style.css').toString();
    const block = css.slice(css.indexOf('/* ===== P14-SCENERY ====='), css.indexOf('/* ===== P14-SCENERY END ====='));
    assert.ok(block.length > 100, 'P14-SCENERY block');
    assert.match(block, /--ci-overlay: linear-gradient\(180deg, rgb\(0 0 0 \/ \.15\), rgb\(0 0 0 \/ \.55\)\);/);
    assert.match(block, /background: var\(--ci-overlay\), linear-gradient\(180deg, #19338A/, 'gradient fallback without a scenery');
    assert.match(block, /background-size: cover/);
    assert.match(block, /\.sc-tile:focus-visible[^{]*\{[^}]*outline:/);
    assert.match(block, /prefers-reduced-motion/);
    assert.doesNotMatch(block, /transition:\s*all/);
});
