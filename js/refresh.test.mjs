// Run: node js/refresh.test.mjs
// The refresh button already existed; what it lacked was any way to tell the
// reader whether pressing it did anything. These checks pin the outcome that
// refreshToast() (js/toast.js, toast.test.mjs) turns into copy.
import { refreshOutcome } from './refresh.js';

const check = (name, cond, detail = '') => {
    if (cond) console.log('PASS  ' + name);
    else { console.log('FAIL  ' + name + (detail ? '   [' + detail + ']' : '')); process.exitCode = 1; }
};

const NOW = Date.now;
const AT = '2026-10-02T20:10:05Z';
const LATER = '2026-10-03T06:00:00Z';
const pin = () => { Date.now = () => new Date('2026-10-03T07:00:00Z').getTime(); };
pin();

console.log('a refresh that found new data');

{
    const o = refreshOutcome(null, { fetchedAt: LATER }, null, AT);
    check('reports changed', o.changed === true);
    check('carries the new timestamp', o.latest?.toISOString() === LATER.replace('Z', '.000Z'),
        String(o.latest));
}

console.log('a refresh that found nothing — the case worth reporting');

{
    // Same files re-downloaded. The button silently did nothing, which reads
    // as "the scrapers are broken" rather than "nothing has been committed yet".
    const o = refreshOutcome(null, { fetchedAt: AT }, null, AT);
    check('reports unchanged', o.changed === false);
    check('still carries the timestamp', o.latest?.toISOString() === AT.replace('Z', '.000Z'), String(o.latest));
    check('and the age, so the wait is legible', Math.abs(o.ageHours - 10.83) < 0.1, String(o.ageHours));
}

console.log('the first load is not an update');

{
    // Nothing to compare against yet. Claiming "updated" on first paint would
    // be a lie, and would fire every time the page is opened fresh.
    const o = refreshOutcome(null, { fetchedAt: AT }, null, null);
    check('does not claim a change', o.changed === false);
}

console.log('heartbeats missing entirely');

{
    const o = refreshOutcome(null, null, null, AT);
    check('reports no latest', o.latest === null);
    check('and no age', o.ageHours === null);
}

console.log('newest wins across the three sources');

{
    const o = refreshOutcome({ fetchedAt: LATER }, { fetchedAt: AT }, { fetchedAt: '2026-10-01T00:00:00Z' }, AT);
    check('takes the newest stamp, not the first', o.latest?.toISOString() === LATER.replace('Z', '.000Z'), String(o.latest));
    check('and compares that against the previous', o.changed === true);
}

console.log('an older commit is not a change');

{
    // e.g. a rollback, or a stale cached heartbeat. Time must not go backwards
    // into "updated".
    const o = refreshOutcome(null, { fetchedAt: AT }, null, LATER);
    check('a backwards stamp is not reported as new', o.changed === false, String(o.changed));
}

console.log('malformed input');

{
    const o = refreshOutcome({ fetchedAt: 'not-a-date' }, { fetchedAt: 'also bad' }, null, AT);
    check('garbage stamps yield no latest', o.latest === null, String(o.latest));
}

Date.now = NOW;
console.log('\n' + (process.exitCode ? 'FAILURES above' : 'All refresh-feedback checks passed.'));