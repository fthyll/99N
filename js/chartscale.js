/**
 * Data-driven y-axis domain for trend charts.
 *
 * A fixed 0-100 axis flattens a stars trend that lives between 70 and 95%.
 * This pads the observed range by 10%, snaps both ends outward to `step`,
 * guarantees at least `minSpan`, and clamps to optional [floor, ceil] (for a
 * percentage: 0-100) by growing the opposite side instead of shrinking.
 *
 * @returns {{min:number,max:number,step:number}|null} null when no value is numeric.
 */
export function paddedDomain(values, { floor = -Infinity, ceil = Infinity, step = 5, minSpan = 10, maxSteps = Infinity } = {}) {
    // Number(null) and Number('') are 0, which would invent a data point.
    const nums = (values || []).map(v => (v == null || v === '' ? NaN : Number(v))).filter(Number.isFinite);
    if (!nums.length) return null;
    const lo = Math.min(...nums), hi = Math.max(...nums);
    // Bounds frame the axis; they never hide a point that lies outside them,
    // so a side with data past its bound is left unbounded.
    if (lo < floor) floor = -Infinity;
    if (hi > ceil) ceil = Infinity;
    // Coarser steps until the axis fits in maxSteps gaps: a wide range at
    // step 5 would print a wall of ticks, or Chart.js would thin them unevenly.
    // ponytail: fixed ladder up to 1000; extend it if a metric ever spans more.
    const ladder = [step, 10, 20, 25, 50, 100, 250, 500, 1000].filter(s => s >= step);
    let out;
    for (const s of ladder) {
        out = fit(lo, hi, s, minSpan, floor, ceil);
        if ((out.max - out.min) / s <= maxSteps) break;
    }
    return out;
}

function fit(lo, hi, step, minSpan, floor, ceil) {
    const pad = (hi - lo) * 0.1;
    let min = Math.floor((lo - pad) / step) * step;
    let max = Math.ceil((hi + pad) / step) * step;
    if (max - min < minSpan) {
        const mid = (lo + hi) / 2;
        min = Math.floor((mid - minSpan / 2) / step) * step;
        max = Math.ceil((mid + minSpan / 2) / step) * step;
    }
    const span = max - min;
    if (min < floor) { min = floor; max = Math.min(ceil, floor + span); }
    if (max > ceil) { max = ceil; min = Math.max(floor, ceil - span); }
    return { min, max, step };
}
