// P15-LOADING: the Overview clan card banner shows a local Clash of Clans loading
// screen the user picks in a dialog; the choice is kept in localStorage ('coc-loading-bg').
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = p => readFileSync(new URL(`../${p}`, import.meta.url));
const els = {};
global.document = { getElementById: id => (els[id] ??= { innerHTML: '' }), querySelectorAll: () => [] };
const store = new Map();
global.localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) };
const { LOADING_SCREENS, DEFAULT_LOADING, getLoadingScreen, loadingStorageKey, loadLoadingId, saveLoadingId } = await import('./loading-screens.js');
const { renderAbout, loadingGroups } = await import('./render-about.js');
const manifest = JSON.parse(read('assets/loading/manifest.json'));
const idx = JSON.parse(read('data/clan_stats_index.json'));
const clan = JSON.parse(read(`data/clan_stats/${idx[0]}`));
const render = () => { renderAbout(clan, { cwl: { state: 'notInSeason' } }); return els.aboutContent.innerHTML; };
const escHtml = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const DEF = 'assets/loading/town-hall-19.webp';

test('LOADING_SCREENS: 97 unique local WebP files, in sync with manifest.json', () => {
    assert.equal(LOADING_SCREENS.length, 97);
    assert.equal(new Set(LOADING_SCREENS.map(s => s.id)).size, 97, 'ids unique');
    assert.deepEqual(LOADING_SCREENS, manifest.map(({ id, name, file, year }) => ({ id, name, file, year })), 'run scripts/sync_loading_manifest.py');
    for (const s of LOADING_SCREENS) {
        assert.match(s.file, /^assets\/loading\/[a-z0-9-]+\.webp$/, s.id);
        assert.ok(s.year === null || Number.isInteger(s.year), s.id);
        const b = read(s.file);
        assert.equal(b.toString('latin1', 0, 4), 'RIFF', s.file);
        assert.equal(b.toString('latin1', 8, 12), 'WEBP', s.file);
    }
});

test('getLoadingScreen: known id, unknown id falls back to Town Hall 19', () => {
    assert.equal(loadingStorageKey, 'coc-loading-bg');
    assert.equal(DEFAULT_LOADING, 'town-hall-19');
    assert.equal(getLoadingScreen('town-hall-19').file, DEF);
    assert.equal(getLoadingScreen('pirate').id, 'town-hall-19', 'old scenery id');
    assert.equal(getLoadingScreen(undefined).id, 'town-hall-19');
    assert.equal(getLoadingScreen(LOADING_SCREENS[5].id), LOADING_SCREENS[5]);
});

test('storage helpers tolerate a throwing or missing localStorage; old coc-scenery is removed', () => {
    const boom = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('quota'); }, removeItem() { throw new Error('denied'); } };
    assert.equal(loadLoadingId(boom), 'town-hall-19');
    assert.equal(saveLoadingId(LOADING_SCREENS[0].id, boom), false);
    assert.equal(loadLoadingId(null), 'town-hall-19');
    const m = new Map(); const s = { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: k => m.delete(k) };
    m.set('coc-scenery', 'pirate');
    assert.equal(loadLoadingId(s), 'town-hall-19');
    assert.equal(m.has('coc-scenery'), false, 'legacy key removed');
    assert.equal(saveLoadingId(LOADING_SCREENS[3].id, s), true);
    assert.equal(m.get('coc-loading-bg'), LOADING_SCREENS[3].id);
    assert.equal(loadLoadingId(s), LOADING_SCREENS[3].id);
    m.set('coc-loading-bg', 'javascript:alert(1)');
    assert.equal(loadLoadingId(s), 'town-hall-19', 'unknown stored value is ignored');
    assert.equal(saveLoadingId('nope', s), false, 'unknown id is not stored');
});

test('banner carries --ci-loading = stored or default path, plus the picker button', () => {
    store.clear();
    store.set('coc-scenery', 'pirate');
    let html = render();
    assert.equal(store.has('coc-scenery'), false, 'render migrates the old key away');
    assert.match(html, /class="ci-banner" style="--ci-loading:url\(&#39;assets\/loading\/town-hall-19\.webp&#39;\);background-image:var\(--ci-overlay\),var\(--ci-loading\)"/);
    const pick = LOADING_SCREENS.find(s => s.id !== 'town-hall-19');
    store.set('coc-loading-bg', pick.id);
    html = render();
    assert.ok(html.includes(`--ci-loading:url(&#39;${pick.file}&#39;)`), 'stored choice survives a repaint');
    store.set('coc-loading-bg', "x');background:url(http://evil)");
    assert.ok(render().includes(DEF), 'garbage in storage -> default');
    assert.match(html, /<button[^>]*id="loadingBtn"[^>]*aria-haspopup="dialog"[^>]*aria-controls="loadingDialog"[^>]*>.*Loading screen<\/span><\/button>/);
    assert.ok(html.includes('id="viewWarHistoryBtn"'));
    assert.doesNotMatch(html, /scenery/i);
});

test('loadingGroups: year headings newest first, undated last as Other', () => {
    const labels = loadingGroups().map(g => g.label);
    const years = labels.filter(l => l !== 'Other').map(Number);
    assert.deepEqual(years, [...years].sort((a, b) => b - a));
    assert.equal(labels.at(-1), 'Other');
    assert.equal(new Set(labels).size, labels.length, 'each year once');
    assert.equal(loadingGroups().reduce((n, g) => n + g.items.length, 0), 97);
});

test('picker dialog lists all 97 tiles under year headings, escaped names, current one pressed', () => {
    store.set('coc-loading-bg', 'town-hall-19');
    const html = render();
    const d = html.slice(html.indexOf('<dialog id="loadingDialog"'), html.indexOf('</dialog>'));
    assert.match(d, /aria-labelledby="loadingTitle"/);
    assert.match(d, /id="loadingTitle"[^>]*>Choose loading screen</);
    assert.match(d, /class="lb-close"[^>]*aria-label="Close"/);
    const heads = [...d.matchAll(/<h3 id="(lbYear\d+)" class="lb-year">([^<]+)<\/h3>/g)];
    assert.deepEqual(heads.map(h => h[2]), loadingGroups().map(g => g.label));
    for (const h of heads) assert.ok(d.includes(`aria-labelledby="${h[1]}"`), h[1]);
    const tiles = [...d.matchAll(/<button type="button" class="lb-tile" data-loading="([^"]+)" aria-pressed="(true|false)">/g)];
    assert.equal(tiles.length, 97);
    assert.deepEqual(tiles.filter(t => t[2] === 'true').map(t => t[1]), ['town-hall-19']);
    for (const s of LOADING_SCREENS) {
        assert.ok(d.includes(`<img src="${s.file}" alt="" loading="lazy"`), s.id);
        assert.ok(d.includes(`<span class="lb-name">${escHtml(s.name)}</span>`), s.name);
    }
});

test('no hotlinks in the Overview markup', () => {
    const html = render();
    assert.doesNotMatch(html, /src="https?:/);
    assert.doesNotMatch(html, /url\((&#39;|'|")?https?:/);
});

test('CSS: overlay over the loading screen, gradient fallback, framing, focus ring, no transition: all', () => {
    const css = read('css/style.css').toString();
    assert.ok(!css.includes('P14-SCENERY') && !css.includes('sceneryDialog'), 'scenery CSS removed');
    const block = css.slice(css.indexOf('/* ===== P15-LOADING ====='), css.indexOf('/* ===== P15-LOADING END ====='));
    assert.ok(block.length > 100, 'P15-LOADING block');
    assert.match(block, /--ci-overlay: linear-gradient\(180deg, rgb\(0 0 0 \/ \.45\), rgb\(0 0 0 \/ \.7\)\);/);
    assert.match(block, /background: var\(--ci-overlay\), linear-gradient\(180deg, #19338A/, 'gradient fallback without a loading screen');
    assert.match(block, /background-size: cover; background-position: center 35%/);
    assert.match(block, /\.lb-tile img \{[^}]*aspect-ratio: 16 \/ 9;[^}]*object-fit: cover/);
    assert.match(block, /\.lb-tile:focus-visible[^{]*\{[^}]*outline:/);
    assert.match(block, /prefers-reduced-motion/);
    assert.doesNotMatch(block, /transition:\s*all/);
});
