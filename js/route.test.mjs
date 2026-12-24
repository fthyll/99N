import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseRoute } from './route.js';

const cases = [
    ['', { view: 'about', fallback: false }],
    ['#', { view: 'about', fallback: false }],
    ['#about', { view: 'about', fallback: false }],
    ['#members', { view: 'members', fallback: false }],
    ['#war', { view: 'war', detail: null, fallback: false }],
    ['#war/details/war_20261201', { view: 'war', detail: 'war_20261201.json', fallback: false }],
    ['#war/details/war_20261201.json', { view: 'war', detail: 'war_20261201.json', fallback: false }],
    ['#raids', { view: 'raids', sub: 'summary', fallback: false }],
    ['#raids/attacks', { view: 'raids', sub: 'attacks', fallback: false }],
    ['#raids/defenses', { view: 'raids', sub: 'defenses', fallback: false }],
    ['#raids/nope', { view: 'raids', sub: 'summary', fallback: false }],
    ['#stats', { view: 'stats', fallback: false }],
    ['#rankings', { view: 'rankings', fallback: false }],
    ['#cards', { view: 'cards', query: '', fallback: false }],
    ['#cards?player=%239090VYJLJ&type=progress', { view: 'cards', query: 'player=%239090VYJLJ&type=progress', fallback: false }],
    ['#cardsx', { view: 'about', fallback: true }],
    ['#bogus', { view: 'about', fallback: true }],
    ['#warzone', { view: 'about', fallback: true }],
];
for (const [hash, want] of cases) {
    test(`parseRoute(${JSON.stringify(hash)})`, () => assert.deepEqual(parseRoute(hash), want));
}
