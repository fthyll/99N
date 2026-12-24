// Run: node --test js/achievements-ui.test.mjs
// In-game Achievements list inside the player profile: star arc, completion
// check vs progress bar, village tabs, number formatting, escaping.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { achievementsMarkup, groupAchievements, gameNumber } from './player-profile.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PAYLOAD = '<img src=x onerror=alert(1)>';
const players = JSON.parse(readFileSync(join(ROOT, 'data', 'player_profiles.json'), 'utf8')).players;
// Pinned copy of #9090VYJLJ (battleLog dropped) so live data commits cannot
// flip a star count or remove the player; the live sweep below stays live.
const vey = JSON.parse(readFileSync(join(ROOT, 'js', 'fixtures', 'player-9090VYJLJ.json'), 'utf8'));
const pick = name => vey.achievements.find(a => a.name === name);
const row = (html, name) => {
    const at = html.indexOf(`data-achv-name="${name}"`);
    assert.ok(at > 0, `row for ${name}`);
    return html.slice(html.lastIndexOf('<li', at), html.indexOf('</li>', at));
};
const count = (s, re) => (s.match(re) || []).length;

test('3-star row: 3 earned stars, Completed check, no progress bar', () => {
    const r = row(achievementsMarkup([pick('Gold Grab')]), 'Gold Grab');
    assert.equal(count(r, /achv-star is-earned/g), 3);
    assert.equal(count(r, /achv-star is-empty/g), 0);
    assert.match(r, /class="achv-check"[^>]*aria-label="Completed"/);
    assert.doesNotMatch(r, /role="progressbar"/);
    assert.match(r, /class="sr-only">3 of 3 stars</);
    assert.match(r, /Total Gold looted: 2\u00a0000\u00a0000\u00a0000/);
});

test('2-star row: 2 earned + 1 empty, progress % and value / target', () => {
    const a = pick('War Hero');
    const r = row(achievementsMarkup([a]), 'War Hero');
    assert.equal(count(r, /achv-star is-earned/g), 2);
    assert.equal(count(r, /achv-star is-empty/g), 1);
    assert.doesNotMatch(r, /achv-check/);
    const pct = (Math.min(a.value, a.target) / a.target * 100).toFixed(1);
    assert.match(r, new RegExp(`role="progressbar"[^>]*aria-valuenow="${Math.min(a.value, a.target)}"[^>]*aria-valuemax="${a.target}"`));
    assert.match(r, new RegExp(`style="width:${pct}%"`));
    assert.match(r, new RegExp(`class="achv-bar"[^>]*><span style="width:${pct}%"></span><span class="achv-count" aria-hidden="true">${gameNumber(a.value)} / ${gameNumber(a.target)}</span></span>`), 'count sits inside the bar');
    assert.equal(count(r, /achv-count/g), 1, 'no duplicate count below the bar');
    assert.match(r, /class="sr-only">2 of 3 stars</);
    assert.match(r, new RegExp(`data-value="${a.value}" data-target="${a.target}"`));
});

test('0-star "Keep Your Account Safe!" renders what the data says', () => {
    const a = pick('Keep Your Account Safe!');
    assert.equal(a.stars, 0);
    const r = row(achievementsMarkup([a]), 'Keep Your Account Safe!');
    assert.equal(count(r, /achv-star is-earned/g), 0);
    assert.equal(count(r, /achv-star is-empty/g), 3);
    assert.doesNotMatch(r, /achv-check/);
    assert.match(r, /Completed!/);
    assert.match(r, />0 \/ 1</);
    assert.match(r, /style="width:0.0%"/);
});

test('village tabs: counts for #9090VYJLJ match the raw data', () => {
    const groups = groupAchievements(vey.achievements);
    assert.deepEqual(groups.map(g => g.village), ['home', 'builderBase', 'clanCapital']);
    for (const g of groups) {
        const raw = vey.achievements.filter(a => a.village === g.village);
        assert.equal(g.items.length, raw.length, g.village);
        assert.equal(g.stars, raw.reduce((s, a) => s + a.stars, 0), g.village);
        assert.equal(g.done, raw.filter(a => a.stars === 3).length, g.village);
        assert.deepEqual(g.items.map(a => a.name), raw.map(a => a.name), 'API order kept');
    }
    assert.equal(groups.reduce((s, g) => s + g.items.length, 0), vey.achievements.length);
    const html = achievementsMarkup(vey.achievements);
    assert.match(html, /role="tablist"/);
    assert.equal(count(html, /role="tab"/g), 3);
    assert.match(html, /role="tab" aria-selected="true"[^>]*tabindex="0"[^>]*>[\s\S]*?Home Village/);
    assert.equal(count(html, /aria-selected="false"[^>]*tabindex="-1"/g), 2);
    assert.equal(count(html, /role="tabpanel"[^>]*hidden/g), 2, 'only Home Village visible by default');
    const icons = [...html.matchAll(/data-achv-tab><img src="([^"]+)" alt="" width="(\d+)" height="(\d+)"/g)].map(m => m.slice(1));
    assert.deepEqual(icons, [
        ['assets/fankit/resource/bank-icon-gold.webp', '24', '24'],
        ['assets/fankit/resource/icon-bb-resource-builder-gold.webp', '24', '24'],
        ['assets/fankit/resource/icon-cc-resource-capital-gold-big.webp', '24', '24'],
    ]);
    const home = groups[0];
    assert.match(html, new RegExp(`${home.stars}★ · ${home.done}/${home.items.length}`));
});

test('gameNumber groups thousands with a no-break space', () => {
    assert.equal(gameNumber(2000000000), '2\u00a0000\u00a0000\u00a0000');
    assert.equal(gameNumber(999), '999');
    assert.equal(gameNumber(1000), '1\u00a0000');
    assert.equal(gameNumber(0), '0');
    const r = row(achievementsMarkup([pick('Gold Grab')]), 'Gold Grab');
    assert.match(r, /Steal 100\u00a0000\u00a0000 Gold/);
});

test('XSS payload in name/info/completionInfo stays inert', () => {
    const html = achievementsMarkup([{ name: PAYLOAD, info: PAYLOAD, completionInfo: PAYLOAD, stars: 1, value: 1, target: 2, village: 'home' }]);
    assert.doesNotMatch(achievementsMarkup([{ name: 'x', village: PAYLOAD }]), /<img src=x/);
    assert.doesNotMatch(html, /<img src=x/);
    assert.match(html, /&lt;img src=x onerror=alert\(1\)&gt;/);
});

test('no remote images in the achievements markup', () => {
    for (const p of Object.values(players)) {
        const html = achievementsMarkup(p.achievements);
        assert.doesNotMatch(html, /(src|href)="https?:/, p.tag);
    }
});

test('empty input degrades to text', () => {
    assert.match(achievementsMarkup([]), /Not present in this snapshot/);
    assert.match(achievementsMarkup(undefined), /Not present in this snapshot/);
});
