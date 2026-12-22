/**
 * Analytics & Charts Module
 * Handles all MTD statistical aggregations and Chart.js rendering.
 */
import { parseCoCDate, esc, errorBody } from './constants.js';
import { resolveStatsRange } from './statsrange.js';
import { paddedDomain } from './chartscale.js';

// Resolve theme tokens (css/style.css) at draw time so charts flip with
// day/night. Triplet vars need rgb(); --ink etc. are ready-made colors.
const tok = (n) => {
    const v = getComputedStyle(document.documentElement).getPropertyValue(n).trim();
    // Triplet ("57 47 36") needs rgb(); a finished colour is passed through.
    // --muted/--ink alias other tokens, so the computed value can already be
    // rgb(...) — wrapping that again yields rgb(rgb(...)), which Chart.js
    // silently drops and the axis falls back to its default grey.
    if (/^(rgb|hsl|#|color\()/i.test(v)) return v;
    return v.includes(' ') ? `rgb(${v})` : v;
};
// Same lookup, with alpha: only triplet tokens can take one.
const tokA = (n, a) => {
    const v = getComputedStyle(document.documentElement).getPropertyValue(n).trim();
    return /^\d/.test(v) ? `rgb(${v} / ${a})` : tok(n);
};
const chartTheme = () => ({
    gold: tok('--gold'), goldFill: tok('--gold-fill'),
    // Subtle grid: the paper line at half strength. Ticks use the secondary
    // ink (#4E4333, ~8:1 on the card paper), not the old muted grey.
    line: tokA('--border-color', 0.5), tick: tok('--text-secondary'), name: tok('--text-primary'),
    bar3: tok('--bar3'), bar2: tok('--bar2'), bar1: tok('--bar1'), bar0: tok('--bar0'),
    // Tooltip = a wood plate with plank ink and a gold rim, as in the shell.
    tipBg: tokA('--wood', 0.96), tipInk: 'rgb(255 246 223)', tipRim: tok('--accent-gold'),
    point: tok('--bg-elevated'),
});

// Chart.js does not inherit the page font, so name it per canvas. Without
// this the charts keep rendering in Helvetica while the rest of the dashboard
// moves to Clash.
const CHART_FONT = 'Clash, system-ui, sans-serif';

// Reduced motion: no tweening at all; data appears in place.
const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

const tooltipStyle = (th) => ({
    backgroundColor: th.tipBg, borderColor: th.tipRim, borderWidth: 1,
    titleColor: th.tipInk, bodyColor: th.tipInk, cornerRadius: 10, padding: 10,
    titleFont: { family: CHART_FONT, size: 12, weight: 'bold' },
    bodyFont: { family: CHART_FONT, size: 12 },
    boxPadding: 4, usePointStyle: true,
});
const tickFont = (size = 11, weight) => ({ size, family: CHART_FONT, ...(weight ? { weight } : {}) });

// One card = canvas box + empty state + scope caption. `state` drives the
// skeleton (loading) / chart (ready) / message (empty) swap in CSS.
function setCardState(boxId, emptyId, state) {
    const box = document.getElementById(boxId);
    if (box) box.dataset.state = state;
    const empty = document.getElementById(emptyId);
    if (empty) empty.hidden = state !== 'empty';
}
function setScope(id, text) {
    const el = document.getElementById(id);
    if (el) el.textContent = text;
}
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

let starsChart = null;      
let efficiencyChart = null; 

/**
 * Main entry point for rendering the Stats tab.
 * @param {Array} warHistory - Full list of war data.
 * @param {string} range - Filter type ('month', 'week', 'prev').
 */
// Static range copy from index.html; restored after a no-data/error paint.
const RANGE_EMPTY = {
    starsTrendEmpty: '<strong>No finished wars in this range</strong>Pick another time range above.',
    efficiencyEmpty: '<strong>No attacks in this range</strong>Pick another time range above.',
};
const CARDS = [['starsTrendContainer', 'starsTrendEmpty'], ['efficiencyContainer', 'efficiencyEmpty']];

// No wars at all (null = archive failed to load, [] = nothing archived):
// end every skeleton and say why, instead of shimmering forever.
function paintNoWars(failed) {
    const body = failed ? errorBody('war history')
        : '<strong>No wars archived yet</strong>Charts fill in after the first finished war.';
    if (starsChart) { starsChart.destroy(); starsChart = null; }
    if (efficiencyChart) { efficiencyChart.destroy(); efficiencyChart = null; }
    for (const [box, empty] of CARDS) {
        setCardState(box, empty, 'empty');
        const el = document.getElementById(empty);
        if (el) el.innerHTML = body;
    }
    const top = document.getElementById('topPerformersContainer');
    if (top) top.innerHTML = `<div class="empty-state chart-empty" role="status">${body}</div>`;
    const scope = failed ? 'Data unavailable' : 'No wars archived';
    ['starsTrendScope', 'topPerformersScope', 'efficiencyScope'].forEach(id => setScope(id, scope));
    paintStatsRangeNote('');
}

export function renderCharts(warHistory, range = 'month') {
    if (!warHistory || warHistory.length === 0) { paintNoWars(!warHistory); return; }
    for (const [, empty] of CARDS) {
        const el = document.getElementById(empty);
        if (el) el.innerHTML = RANGE_EMPTY[empty];
    }

    // An empty calendar range falls back to the nearest range that has data,
    // and reports it, so three blank panels never read as a broken tab.
    const { wars: filteredHistory, label } = resolveStatsRange(warHistory, range);
    paintStatsRangeNote(label);
    // Scope captions use the range name without the fallback suffix; the
    // note above the cards already says a fallback happened.
    const scope = label.split(' — ')[0];

    renderStarsTrend(filteredHistory, scope);
    renderTopPerformers(filteredHistory, scope);
    renderEfficiencyChart(filteredHistory, scope);
}

/**
 * Writes the text twin of a chart into `id`: a real <table> of the same numbers.
 *
 * The canvas itself is a picture — a screen reader gets nothing, and a shared
 * screenshot drops the graph entirely, which matters on a dashboard whose main
 * social life is posting results into a clan Discord. The host element carries
 * the `sr-only` class in index.html, so sighted layout is untouched.
 */
function paintChartData(id, caption, headers, rows) {
    const host = document.getElementById(id);
    if (!host) return;
    const th = headers.map(h => `<th scope="col" class="text-right py-1 pl-2">${esc(h)}</th>`).join('');
    const body = rows.map(r =>
        `<tr><th scope="row" class="text-left font-normal py-1 pr-2">${esc(r[0])}</th>${
            r.slice(1).map(v => `<td class="text-right py-1 pl-2 font-mono">${esc(String(v))}</td>`).join('')}</tr>`
    ).join('');
    host.innerHTML = `<table class="w-full text-[10px] border-collapse">
        <caption class="sr-only">${esc(caption)}</caption>
        <thead><tr>${th}</tr></thead><tbody>${body}</tbody></table>`;
}

// The note doubles as the empty state: when nothing resolves at all it is the
// only thing in the three panels, so it has to explain rather than sit silent.
function paintStatsRangeNote(label) {
    const note = document.getElementById('statsRangeNote');
    if (!note) return;
    note.textContent = label;
    note.classList.toggle('hidden-section', !/no wars in/i.test(label));
}

function renderStarsTrend(warHistory, scope = '') {
    const canvas = document.getElementById('starsTrendChart');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const now = new Date();

    // CWL warlog rows are season aggregates (stars summed over 7 rounds), not
    // one war, so they stay out of a per-war percentage. Records keep them.
    const isSeasonRow = w => w.summaryOnly && w.attacksPerMember === 1;
    const seasonRows = warHistory.filter(w => parseCoCDate(w.endTime) < now && isSeasonRow(w)).length;
    const excluded = seasonRows ? ' · CWL season totals excluded' : '';
    const finishedWars = warHistory.filter(w => parseCoCDate(w.endTime) < now && !isSeasonRow(w));
    if (finishedWars.length === 0) {
        if (starsChart) { starsChart.destroy(); starsChart = null; }
        paintChartData('starsTrendData', 'No finished wars in this range', [], []);
        setCardState('starsTrendContainer', 'starsTrendEmpty', 'empty');
        setScope('starsTrendScope', `${scope} · no finished wars${excluded}`);
        return;
    }

    const sortedHistory = finishedWars.sort((a, b) => a.startTime.localeCompare(b.startTime));
    const labels = sortedHistory.map(w => w.startTime.substring(4, 6) + '/' + w.startTime.substring(6, 8));
    const data = sortedHistory.map(w => {
        const totalPossibleStars = (w.teamSize || 0) * 3;
        return totalPossibleStars === 0 ? 0 : ((w.clan.stars / totalPossibleStars) * 100).toFixed(1);
    });

    setCardState('starsTrendContainer', 'starsTrendEmpty', 'ready');
    setScope('starsTrendScope', `${scope} · ${plural(sortedHistory.length, 'finished war')}${excluded}`);
    paintChartData('starsTrendData',
        'War stars achieved, as a percentage of the stars available in each war',
        ['War', 'Stars won (%)'], sortedHistory.map((w, i) => [labels[i], data[i]]));
    if (!ctx) return;

    // A percentage, so the domain stays inside 0-100 — but sized to the data,
    // so a 70-95% run reads as a trend instead of a flat band at the top.
    const domain = paddedDomain(data, { floor: 0, ceil: 100, step: 5, minSpan: 10, maxSteps: 6 }) || { min: 0, max: 100, step: 20 };
    const th = chartTheme();
    if (starsChart) starsChart.destroy();
    starsChart = new Chart(ctx, {
        type: 'line',
        data: {
            labels: labels,
            datasets: [{
                label: 'Stars won',
                data: data,
                borderColor: th.gold,
                backgroundColor: th.goldFill,
                borderWidth: 2,
                pointBackgroundColor: th.point,
                pointBorderColor: th.gold,
                pointBorderWidth: 2,
                pointRadius: 3,
                pointHoverRadius: 6,
                pointHitRadius: 12,
                fill: true,
                // Monotone: the curve never dips or peaks between two points.
                cubicInterpolationMode: 'monotone'
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            animation: reducedMotion() ? false : { duration: 400 },
            interaction: { mode: 'index', intersect: false },
            scales: {
                y: { min: domain.min, max: domain.max, border: { display: false }, grid: { color: th.line }, ticks: { color: th.tick, font: tickFont(), stepSize: domain.step, callback: (v) => v + '%' } },
                x: { grid: { display: false }, border: { color: th.line }, ticks: { color: th.tick, font: tickFont(), maxRotation: 0, autoSkipPadding: 12 } }
            },
            plugins: {
                legend: { display: false },
                tooltip: { ...tooltipStyle(th), callbacks: { label: (c) => ` Stars won: ${c.raw}%`, labelColor: () => ({ borderColor: th.gold, backgroundColor: th.gold }) } }
            }
        }
    });
}

function renderTopPerformers(warHistory, scope = '') {
    const container = document.getElementById('topPerformersContainer');
    if (!container) return;
    
    const statsMap = {}; 
    warHistory.forEach(war => {
        if (!war.clan || !war.clan.members) return;
        war.clan.members.forEach(m => {
            if (!statsMap[m.tag]) statsMap[m.tag] = { name: m.name, s3: 0, s2: 0, s1: 0, s0: 0, totalStars: 0 };
            (m.attacks || []).forEach(atk => {
                statsMap[m.tag].totalStars += atk.stars;
                if (atk.stars === 3) statsMap[m.tag].s3++;
                else if (atk.stars === 2) statsMap[m.tag].s2++;
                else if (atk.stars === 1) statsMap[m.tag].s1++;
                else statsMap[m.tag].s0++;
            });
        });
    });

    const topPerformers = Object.values(statsMap)
        .filter(p => (p.s3 + p.s2 + p.s1 + p.s0) > 0)
        .sort((a, b) => b.totalStars - a.totalStars || b.s3 - a.s3)
        .slice(0, 25);

    if (topPerformers.length === 0) {
        setScope('topPerformersScope', `${scope} · no attacks`);
        container.innerHTML = `<div class="empty-state chart-empty"><strong>No attacks in this range</strong>Pick another time range above.</div>`;
        return;
    }
    setScope('topPerformersScope', `${scope} · top ${topPerformers.length} by total stars`);

    let html = `<table class="stats-table w-full text-left border-collapse"><thead><tr class="border-b b-line t-mute uppercase font-black"><th class="py-2 pl-1">Player</th><th class="py-2 text-center text-green-500">3★</th><th class="py-2 text-center text-yellow-500">2★</th><th class="py-2 text-center text-red-500">1★</th><th class="py-2 text-center t-mute">0★</th><th class="py-2 text-right pr-1 gold">Total</th></tr></thead><tbody class="divide-y divide-gray-800/30">`;
    topPerformers.forEach(p => {
        html += `<tr class="hover:bg-white/5 transition-colors"><td class="py-2 pl-1 font-bold t-ink">${esc(p.name)}</td><td class="py-2 text-center font-mono">${p.s3}</td><td class="py-2 text-center font-mono">${p.s2}</td><td class="py-2 text-center font-mono">${p.s1}</td><td class="py-2 text-center font-mono">${p.s0}</td><td class="py-2 text-right pr-1 font-bold gold">${p.totalStars}</td></tr>`;
    });
    container.innerHTML = html + `</tbody></table>`;
}

function renderEfficiencyChart(warHistory, scope = '') {
    const canvas = document.getElementById('efficiencyChart');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const statsMap = {}; 

    warHistory.forEach(war => {
        if (!war.clan || !war.clan.members) return;
        war.clan.members.forEach(m => {
            if (!statsMap[m.tag]) statsMap[m.tag] = { name: m.name, s3: 0, s2: 0, s1: 0, s0: 0, total: 0 };
            (m.attacks || []).forEach(atk => {
                statsMap[m.tag].total++;
                if (atk.stars === 3) statsMap[m.tag].s3++;
                else if (atk.stars === 2) statsMap[m.tag].s2++;
                else if (atk.stars === 1) statsMap[m.tag].s1++;
                else statsMap[m.tag].s0++;
            });
        });
    });

    const top25 = Object.values(statsMap).filter(p => p.total > 0).sort((a, b) => (b.s3/b.total) - (a.s3/a.total) || b.total - a.total).slice(0, 25);
    const container = document.getElementById('efficiencyContainer');
    if (top25.length === 0) {
        if (efficiencyChart) { efficiencyChart.destroy(); efficiencyChart = null; }
        paintChartData('efficiencyData', 'No attack data in this range', [], []);
        setCardState('efficiencyContainer', 'efficiencyEmpty', 'empty');
        setScope('efficiencyScope', `${scope} · no attacks`);
        if (container) container.style.height = '';
        return;
    }
    setCardState('efficiencyContainer', 'efficiencyEmpty', 'ready');
    setScope('efficiencyScope', `${scope} · top ${top25.length} by 3-star rate`);

    const th = chartTheme();
    const labels = top25.map(p => p.name);
    const datasets = [
        { label: '3-Star %', data: top25.map(p => (p.s3/p.total*100).toFixed(1)), backgroundColor: th.bar3 },
        { label: '2-Star %', data: top25.map(p => (p.s2/p.total*100).toFixed(1)), backgroundColor: th.bar2 },
        { label: '1-Star %', data: top25.map(p => (p.s1/p.total*100).toFixed(1)), backgroundColor: th.bar1 },
        { label: 'Fail %', data: top25.map(p => (p.s0/p.total*100).toFixed(1)), backgroundColor: th.bar0 }
    ];

    paintChartData('efficiencyData', 'Stars conversion rates for the top 25 attackers',
        ['Player', '3-Star %', '2-Star %', '1-Star %', 'Fail %'],
        top25.map(p => [p.name,
            (p.s3 / p.total * 100).toFixed(1),
            (p.s2 / p.total * 100).toFixed(1),
            (p.s1 / p.total * 100).toFixed(1),
            (p.s0 / p.total * 100).toFixed(1)]));

    // Height follows the row count so 3 attackers and 25 attackers both read;
    // set before the chart is built so the first layout is already right.
    if (container) container.style.height = `${top25.length * 28 + 40}px`;
    if (!ctx) return;
    if (efficiencyChart) efficiencyChart.destroy();
    efficiencyChart = new Chart(ctx, {
        type: 'bar',
        data: { labels, datasets },
        options: {
            indexAxis: 'y', responsive: true, maintainAspectRatio: false,
            animation: reducedMotion() ? false : { duration: 400 },
            datasets: { bar: { barPercentage: 0.8, categoryPercentage: 0.9 } },
            scales: {
                // 0-100 here is real: the four bands of each row sum to 100%.
                x: { stacked: true, beginAtZero: true, max: 100, border: { display: false }, grid: { color: th.line }, ticks: { color: th.tick, font: tickFont(), stepSize: 25, maxRotation: 0, autoSkipPadding: 6, callback: (v) => v + '%' } },
                y: { stacked: true, grid: { display: false }, border: { color: th.line }, ticks: { color: th.name, font: tickFont(11, 'bold'),
                    // Narrow cards: cap the name column so the bars keep most of the width.
                    callback(v) { const n = this.getLabelForValue(v); return n.length > 12 && this.chart.width < 360 ? n.slice(0, 11) + '…' : n; } } }
            },
            plugins: {
                // The card header carries the legend as HTML (wraps, never clips).
                legend: { display: false },
                tooltip: { ...tooltipStyle(th), mode: 'index', callbacks: { label: (c) => ` ${c.dataset.label}: ${c.raw}%` } }
            }
        }
    });
}

// Print: the canvas keeps its screen pixel size, so re-fit charts to the
// print layout and back. Unrendered boxes are hidden by the print CSS.
if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    const refit = () => [starsChart, efficiencyChart].forEach(c => c?.resize());
    window.addEventListener('beforeprint', refit);
    window.addEventListener('afterprint', refit);
}
