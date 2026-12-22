// Run: node --test js/chartscale.test.mjs
// A fixed 0-100 axis squashes a 70-95% stars trend into a flat band at the
// top. paddedDomain() derives a data-driven axis instead; these pin its shape.
import test from 'node:test';
import assert from 'node:assert/strict';
import { paddedDomain } from './chartscale.js';

const pct = { floor: 0, ceil: 100 };

test('a 70-95% spread gets a tight, step-aligned axis, not 0-100', () => {
    assert.deepEqual(paddedDomain([72.5, 86.7, 93.3], pct), { min: 70, max: 100, step: 5 });
});

test('padding keeps the extremes off the frame', () => {
    const d = paddedDomain([40, 60], pct);
    assert.ok(d.min < 40 && d.max > 60, JSON.stringify(d));
    assert.deepEqual(d, { min: 35, max: 65, step: 5 });
});

test('a single value still gets a readable span around it', () => {
    assert.deepEqual(paddedDomain([80], pct), { min: 75, max: 85, step: 5 });
});

test('clamped at the ceiling, the span grows downward instead', () => {
    assert.deepEqual(paddedDomain([100, 100], pct), { min: 90, max: 100, step: 5 });
});

test('clamped at the floor, the span grows upward instead', () => {
    assert.deepEqual(paddedDomain([0], pct), { min: 0, max: 10, step: 5 });
});

test('values come in as Chart.js strings too ("86.7")', () => {
    assert.deepEqual(paddedDomain(['72.5', '86.7', '93.3'], pct), { min: 70, max: 100, step: 5 });
});

test('non-numeric values are ignored; nothing numeric gives null', () => {
    assert.deepEqual(paddedDomain([null, 'x', 50], pct), { min: 45, max: 55, step: 5 });
    assert.equal(paddedDomain([], pct), null);
    assert.equal(paddedDomain([NaN, undefined], pct), null);
});

test('without bounds the domain is free to go negative', () => {
    assert.deepEqual(paddedDomain([-3, 4], { step: 1, minSpan: 2 }), { min: -4, max: 5, step: 1 });
});

test('a bound never clips real data: a value past ceil widens the axis', () => {
    // CWL warlog summaries can compute above 100% with the existing formula.
    const d = paddedDomain([98.3, 100, 145.6], pct);
    assert.ok(d.max >= 145.6 && d.min <= 98.3, JSON.stringify(d));
    assert.deepEqual(d, { min: 90, max: 155, step: 5 });
});

test('maxSteps escalates the step so ticks stay regular', () => {
    // 98.3..145.6 at step 5 would need 13 gaps; step 10 needs 7; step 20 needs 4.
    const d = paddedDomain([145.6, 98.3, 98.3, 100], { ...pct, maxSteps: 6 });
    assert.deepEqual(d, { min: 80, max: 160, step: 20 });
    // A tight range keeps the fine step.
    assert.deepEqual(paddedDomain([72.5, 86.7, 93.3], { ...pct, maxSteps: 6 }), { min: 70, max: 100, step: 5 });
});

test('min is always below max and both are multiples of step', () => {
    for (const vals of [[1], [99.9], [33.3, 33.4], [0, 100], [12, 57, 88]]) {
        const d = paddedDomain(vals, pct);
        assert.ok(d.min < d.max, JSON.stringify([vals, d]));
        assert.ok(d.min >= 0 && d.max <= 100, JSON.stringify([vals, d]));
        assert.equal(d.min % 5, 0); assert.equal(d.max % 5, 0);
        assert.ok(vals.every(v => v >= d.min && v <= d.max));
    }
});
