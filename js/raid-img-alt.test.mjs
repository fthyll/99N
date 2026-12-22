// Run: node --test js/raid-img-alt.test.mjs
// F4: every <img> rendered by render-raid.js carries an alt attribute.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const els = {};
global.document = {
    getElementById: id => els[id] ??= { innerHTML: '', textContent: '', className: '', title: '', classList: { add() {}, remove() {} }, setAttribute() {}, removeAttribute() {} },
    querySelectorAll: () => [],
};
global.window = {};
const R = await import('./render-raid.js');

const idx = JSON.parse(readFileSync(new URL('../data/raid_stats_index.json', import.meta.url), 'utf8'))[0];
const file = JSON.parse(readFileSync(new URL(`../data/raid_stats/${idx}`, import.meta.url), 'utf8'));
const raid = (file.items || [file])[0];

test('every <img> in render-raid output has alt; TH icon alt matches adjacent text', () => {
    const roster = [
        ...raid.members.map(m => ({ tag: m.tag, name: m.name, townHallLevel: 15, trophies: 1, donations: 1 })),
        { tag: '#ACTIVE', name: 'Active', townHallLevel: 17, trophies: 5000, donations: 10 },
        { tag: '#DORMANT', name: 'Dormant', townHallLevel: 12, trophies: 0, donations: 0 },
    ];
    R.renderRaidDashboard(raid, [raid, raid]);
    R.renderRaidSummary(raid, roster);
    R.renderRaidAttacks(raid);
    R.renderRaidDefenses(raid);
    R.renderRaidAttendance([raid], roster);
    const out = Object.values(els).map(e => e.innerHTML).join('\n');
    const imgs = out.match(/<img\b[^>]*>/g) || [];
    assert.ok(imgs.length > 0, 'expected rendered images');
    for (const tag of imgs) assert.match(tag, /\salt="[^"]*"/, tag);
    const absent = els.raidAbsentList.innerHTML;
    assert.match(absent, /alt=""[^>]*>\s*<span[^>]*>Active<\/span>\s*<span[^>]*>TH17</);
    assert.match(absent, /alt="Town Hall 12"[^>]*>\s*<span[^>]*>Dormant</);
});
