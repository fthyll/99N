// P13-CLANINFO: the Overview clan card mirrors the in-game "clan info" popup,
// rendered from the real latest clan snapshot.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const els = {};
global.document = { getElementById: id => (els[id] ??= { innerHTML: '' }), querySelectorAll: () => [] };
const { renderAbout } = await import('./render-about.js');
const { warLeagueIcon } = await import('./league-icons.js');
const { clanLabelIcon } = await import('./clan-assets.js');
const { esc } = await import('./constants.js');
const reEsc = s => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// Expected copy is derived from the snapshot so CI data commits (level up,
// new location) do not break the test; the enum map mirrors render-about.js.
const WAR_FREQ = { always: 'Always', moreThanOncePerWeek: 'More than once per week', oncePerWeek: 'Once per week',
    lessThanOncePerWeek: 'Rarely', never: 'Never', unknown: 'Not set' };
const idx = JSON.parse(read('data/clan_stats_index.json'));
const snap = () => JSON.parse(read(`data/clan_stats/${idx[0]}`));
const render = clan => { renderAbout(clan, { cwl: { state: 'notInSeason' } }); return els.aboutContent.innerHTML; };
const card = html => html.slice(html.indexOf('class="ci-card'), html.indexOf('<!-- /ci-card -->'));

test('clan card shows identity, members, type and description from the snapshot', () => {
    const clan = snap();
    const c = card(render(clan));
    assert.ok(c.length > 200, 'ci-card missing');
    const count = Array.isArray(clan.memberList) ? clan.memberList.length : clan.members;
    assert.match(c, new RegExp(`<h2[^>]*class="ci-name"[^>]*>${reEsc(esc(clan.name))}</h2>`));
    assert.equal((c.match(/<h2/g) || []).length, 1, 'one h2 in the card');
    assert.ok(c.includes(clan.tag));
    assert.match(c, new RegExp(`>${count}/50<`));
    assert.match(c, new RegExp(`aria-label="${count} of 50 members"`));
    if (clan.type === 'open') assert.match(c, />Anyone can join</);
    assert.match(c, new RegExp(`class="ci-level"[^>]*>${reEsc(esc(clan.clanLevel))}<`));
});

test('details box: label tiles with local icons + key/value rows', () => {
    const clan = snap();
    const c = card(render(clan));
    for (const l of clan.labels) {
        const src = clanLabelIcon(l.name);
        assert.ok(src, l.name);
        assert.match(c, new RegExp(`<li class="ci-tile"[^>]*><img src="${src}" alt=""[^>]*><span class="sr-only">${l.name}</span>`));
    }
    const dd = (k, v) => assert.ok(c.includes(`${k}:</dt><dd>${esc(v)}</dd>`), `${k}: ${v}`);
    dd('Location', clan.location?.name || 'Unknown');
    dd('Language', clan.chatLanguage?.name || 'Not set');
    dd('War Frequency', WAR_FREQ[clan.warFrequency] || clan.warFrequency || 'Not set');
    assert.ok(c.includes(`src="${warLeagueIcon(clan.warLeague.name)}"`), 'war league = per-tier CWL trophy');
    assert.ok(c.includes(clan.warLeague.name));
});

test('minimum requirements pills, TH image, one View War History button', () => {
    const clan = snap();
    const html = render(clan);
    const c = card(html);
    assert.match(c, /Minimum Requirements:/);
    assert.match(c, new RegExp(`src="assets/Town_Hall${clan.requiredTownhallLevel}\\.webp"`));
    assert.equal((c.match(/class="ci-pill"/g) || []).length, 3);
    assert.equal((html.match(/id="viewWarHistoryBtn"/g) || []).length, 1);
    assert.match(c, /id="viewWarHistoryBtn"/, 'button lives in the clan card');
    assert.doesNotMatch(html, /Join Requirements/, 'duplicate requirements card removed');
    assert.doesNotMatch(html, /src="https?:/);
});

test('every renderAbout repaint in app.js re-binds #viewWarHistoryBtn', () => {
    const app = read('js/app.js');
    const calls = app.split('\n').filter(l => /renderAbout\(latestClanData/.test(l));
    assert.ok(calls.length >= 3);
    for (const [i, l] of calls.entries()) {
        const next = app.split('\n')[app.split('\n').indexOf(l) + 1] || '';
        assert.ok(/bindAboutPageEvents\(\)/.test(l + next), `repaint ${i} leaves the button unbound: ${l.trim()}`);
    }
});

test('war frequency enum is readable; unknown stays escaped text', () => {
    const clan = snap();
    clan.warFrequency = 'moreThanOncePerWeek';
    assert.match(card(render(clan)), /War Frequency:<\/dt><dd>More than once per week<\/dd>/);
    clan.warFrequency = '<x>';
    assert.match(card(render(clan)), /War Frequency:<\/dt><dd>&lt;x&gt;<\/dd>/);
});

test('description is escaped and keeps line breaks', () => {
    const clan = snap();
    clan.description = 'line1\n<img src=x onerror=alert(1)>';
    clan.name = '<b>n</b>';
    const c = card(render(clan));
    assert.doesNotMatch(c, /<img src=x/);
    assert.doesNotMatch(c, /<b>n<\/b>/);
    assert.match(c, /line1<br>&lt;img src=x onerror=alert\(1\)&gt;/);
});

test('P13-CLANINFO css block: scoped, 44px button, focus ring, no transition: all, reduced motion', () => {
    const css = read('css/style.css');
    const b = css.slice(css.indexOf('/* ===== P13-CLANINFO ===== */'), css.indexOf('/* ===== P13-CLANINFO END ===== */'));
    assert.ok(b.length > 500, 'block missing');
    for (const sel of b.match(/^[^@\s/*}][^{]*\{/gm) || []) {
        if (/^:root|^\s*(from|to|\d)/.test(sel)) continue;
        assert.match(sel, /#aboutContent/, `unscoped: ${sel}`);
    }
    const btn = b.match(/\.ci-btn \{[^}]*min-height: (\d+)px/);
    assert.ok(btn && +btn[1] >= 44, 'button min-height >= 44px');
    assert.match(b, /:focus-visible/);
    assert.doesNotMatch(b, /transition:\s*all/);
    assert.match(b, /prefers-reduced-motion/);
});
