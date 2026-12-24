import { getTHImage, parseCoCDate, esc, errorState } from './constants.js';
import { clanBadge } from './clan-badges.js';
import { warResult, warType, warOverview, sortWars } from './war-history.js';
import { uiIcon } from './ui-icons.js';

/**
 * Returns a simple string label for TH differentials.
 */
function getDifficultyLabel(targetTH, actorTH) {
    if (targetTH === "?" || actorTH === "?") return "Unknown";
    const diff = targetTH - actorTH;
    if (diff > 0) return "Hard";
    if (diff === 0) return "Normal";
    return "Easy";
}

// Local Town Hall art only; an unknown level degrades to a text plate.
function thIcon(th, cls = 'wd-th') {
    const n = Number(th);
    return Number.isInteger(n) && n > 0
        ? `<img src="${getTHImage(n)}" alt="" class="${cls}" loading="lazy" decoding="async">`
        : `<span class="${cls} wd-th-none" aria-hidden="true">?</span>`;
}

// Three Fan Kit stars, the earned ones gold; the label carries the number.
export function starGlyphs(n) {
    const k = Math.max(0, Math.min(3, Number(n) || 0));
    return `<span class="stars" role="img" aria-label="${k} of 3 stars">${[0, 1, 2].map(i =>
        `<span class="star${i < k ? ' on' : ''}" aria-hidden="true">${uiIcon(i < k ? 'star' : 'starEmpty', 15, 'star-art')}</span>`).join('')}</span>`;
}

/**
 * Renders one attack row: attacker TH -> defender TH, opponent name, stars
 * and a destruction bar. In defense mode the looked-up player is the attacker.
 */
export function renderAtkSmall(atk, infoMap, isDefense = false, memberTH = "?", labelOverride = null) {
    const label = labelOverride || `Attack #${atk?.order || '?'}`;
    if (!atk) return `
        <div class="wd-atk is-empty">
            <p class="wd-atk-label">${esc(label)}</p>
            <p class="wd-atk-none">Not used</p>
        </div>`;

    const lookupTag = isDefense ? atk.attackerTag : atk.defenderTag;
    const info = infoMap[lookupTag] || { name: "Unknown", th: "?", pos: "?" };
    const diffLabel = isDefense ? getDifficultyLabel(memberTH, info.th) : getDifficultyLabel(info.th, memberTH);
    const pct = Math.max(0, Math.min(100, Number(atk.destructionPercentage) || 0));
    const tier = ['s0', 's1', 's2', 's3'][Math.max(0, Math.min(3, atk.stars || 0))];
    const [fromTH, toTH] = isDefense ? [info.th, memberTH] : [memberTH, info.th];

    return `
        <div class="wd-atk" data-stars="${tier}">
            <p class="wd-atk-label">${esc(label)} <span class="wd-diff">${diffLabel}</span></p>
            <div class="wd-atk-main">
                <span class="wd-matchup" title="TH${esc(fromTH)} vs TH${esc(toTH)}">${thIcon(fromTH)}<span class="wd-arrow" aria-hidden="true">›</span>${thIcon(toTH)}</span>
                <div class="wd-atk-who">
                    <p class="wd-atk-name"><span class="wd-pos">#${esc(info.pos)}</span> ${esc(info.name)}</p>
                    <p class="wd-atk-th">${isDefense ? 'by' : 'on'} TH${esc(info.th)}</p>
                </div>
                ${starGlyphs(atk.stars)}
            </div>
            <div class="wd-bar-row">
                <div class="wd-bar" aria-hidden="true"><div class="wd-bar-fill" style="width: ${pct}%"></div></div>
                <span class="wd-pct">${pct}%</span>
            </div>
        </div>`;
}

function getCountdown(endTimeStr) {
    const end = parseCoCDate(endTimeStr);
    if (!end) return "00:00:00";
    const now = new Date();
    const diff = end - now;
    if (diff <= 0) return "00:00:00";
    const h = Math.floor(diff / 3600000);
    const m = Math.floor((diff % 3600000) / 60000);
    const s = Math.floor((diff % 60000) / 1000);
    return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
}

// Global state for war detail filters
let countdownInterval = null;
let currentWarFilters = {
    attacks: 'all',
    difficulty: 'all',
    performance: 'all',
    sortBy: 'mapPosition',
    selectedClan: 'clan',
    viewType: 'attacks', 
    strategy: 'Mirror'
};

// Clan crest: the clan's real badge, mirrored locally by
// scripts/fetch_clan_badges.py (never hotlinked). A clan with no local file
// (new opponent before the script re-runs) keeps the lettered plate.
function crest(name, cls = 'wr-crest', tag = null) {
    const src = tag ? clanBadge(tag) : null;
    if (src) return `<img class="${cls} is-badge" src="${esc(src)}" alt="" width="36" height="36" loading="lazy" decoding="async">`;
    const ch = [...String(name || '').replace(/[^\p{L}\p{N}]/gu, '')][0] || '?';
    return `<span class="${cls}" aria-hidden="true">${esc(ch.toUpperCase())}</span>`;
}

const RESULT_LABEL = { victory: 'Victory', loss: 'Loss', draw: 'Draw' };
const pct1 = (v) => (Number(v) || 0).toFixed(1);

/**
 * Reusable war summary card: history list and the detail header both use it.
 */
export function getWarSummaryHtml(war, now) {
    const totalPossibleAttacks = (war.teamSize || 0) * (war.attacksPerMember || 0);
    const clanAttacks = war.clan.attacks ?? null;
    const opponentAttacks = war.opponent.attacks ?? null;
    // WIB calendar day (spec §9). Warlog-only rows carry just endTime, so say so.
    const d = parseCoCDate(war.summaryOnly ? war.endTime : war.startTime);
    const formattedDate = d ? d.toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' }) : '—';
    const dateText = war.summaryOnly ? `ended ${formattedDate}` : formattedDate;
    const start = parseCoCDate(war.startTime);
    const end = parseCoCDate(war.endTime);
    // Only the API's own 'warEnded' verdict makes a score authoritative. A
    // snapshot frozen mid-war is incomplete, not a draw.
    const isPinned = war.state !== 'warEnded';
    let statusLabel = "";
    let countdownTarget = null;
    if (isPinned) {
        if (war.state === 'preparation' && now < start) { statusLabel = "Preparation Day"; countdownTarget = war.startTime; }
        else if (now < end) { statusLabel = "War Day"; countdownTarget = war.endTime; }
        else { statusLabel = "Incomplete"; }
    } else if (now < start) { statusLabel = "Preparation Day"; countdownTarget = war.startTime; }
    else if (now < end) { statusLabel = "War Day"; countdownTarget = war.endTime; }
    const result = isPinned ? null : warResult(war);
    const state = result || (countdownTarget ? 'live' : 'pending');
    const resultLabel = result ? RESULT_LABEL[result] : statusLabel;
    const type = warType(war);
    // CWL warlog rows are season totals across seven opponents, not one war.
    const season = war.summaryOnly && type === 'cwl';
    const oppName = war.opponent.name || (season ? 'CWL season' : 'Unknown clan');
    // A CWL warlog row sums the whole season, so per-war caps do not apply.
    // A missing count reads "—", never NaN or a fake 0.
    const atkLine = (n) => (n == null ? '— attacks' : season || !totalPossibleAttacks ? `${n} attacks` : `${n}/${totalPossibleAttacks} attacks`);
    const stars = (v) => esc(v ?? '—');

    return `
    <article class="war-row" data-result="${state}">
        <div class="wr-meta">
            <time class="wr-date" datetime="${esc(formattedDate)}">${esc(dateText)}</time>
            <span class="wr-type" data-type="${type}">${type === 'cwl' ? 'CWL' : 'Regular'}</span>
            ${war.summaryOnly ? `<span class="wr-flag" title="Result archived from warlog — per-player attacks need the live war snapshot">${type === 'cwl' ? 'season totals' : 'summary only'}</span>` : ''}
        </div>
        <div class="wr-body">
            <div class="wr-side is-us">
                ${crest(war.clan.name, 'wr-crest', war.clan.tag)}
                <div class="wr-side-text">
                    <p class="wr-name" title="${esc(war.clan.name)}">${esc(war.clan.name)}</p>
                    <p class="wr-sub">${atkLine(clanAttacks)}</p>
                </div>
            </div>
            <div class="wr-score">
                ${countdownTarget ? `<p class="wr-countdown">${uiIcon('clock', 16, 'ui-icon wr-clock')}<span id="cd-${esc(war.filename || 'detail')}">${getCountdown(countdownTarget)}</span></p>` : ''}
                <p class="wr-result uppercase tracking-widest leading-none">${resultLabel}</p>
                <p class="wr-stars" aria-label="Stars ${stars(war.clan.stars)} to ${stars(war.opponent.stars)}">${stars(war.clan.stars)}<span class="wr-dash">${uiIcon('warStars', 24, 'ui-icon wr-star-icon')}</span>${stars(war.opponent.stars)}</p>
                ${season ? '<p class="wr-dest">season star totals</p>' : `<p class="wr-dest">${pct1(war.clan.destructionPercentage)}% <span class="wr-vs">vs</span> ${pct1(war.opponent.destructionPercentage)}%</p>`}
            </div>
            <div class="wr-side is-them">
                <div class="wr-side-text">
                    <p class="wr-name" title="${esc(oppName)}">${esc(oppName)}</p>
                    <p class="wr-sub">${atkLine(opponentAttacks)}</p>
                </div>
                ${crest(oppName, 'wr-crest', war.opponent.tag)}
            </div>
        </div>
    </article>`;
}

/** Overview metrics row for the Wars tab (scope: everything loaded). */
export function warOverviewMarkup(o) {
    const tiles = [
        ['Total wars', o.total, `${o.decided} decided`],
        ['Wins', o.wins, '', 'win'],
        ['Losses', o.losses, '', 'loss'],
        ['Draws', o.draws, '', 'draw'],
        ['Win rate', o.winRate === null ? '—' : `${o.winRate}%`, `of ${o.decided} decided`],
        ['War stars', o.stars.toLocaleString('en-US'), 'won in decided wars'],
    ];
    return `<p class="wo-scope">War archive + warlog${o.cwl ? `, incl. ${o.cwl} CWL` : ''}</p>
        <div class="wo-grid">${tiles.map(([label, value, sub, tone]) => `
            <div class="wo-tile"${tone ? ` data-tone="${tone}"` : ''}>
                <p class="wo-label">${label}</p>
                <p class="wo-value">${esc(value)}</p>
                ${sub ? `<p class="wo-sub">${sub}</p>` : ''}
            </div>`).join('')}
        </div>`;
}

export function renderWarOverview(wars) {
    const host = document.getElementById('warOverview');
    if (!host) return;
    // null = the war archive failed to load; [] = loaded, nothing archived.
    if (!wars) { host.innerHTML = errorState('the war record'); return; }
    if (!wars.length) { host.innerHTML = '<div class="empty-state" role="status"><strong>No wars archived yet</strong>The record fills in after the first finished war.</div>'; return; }
    host.innerHTML = warOverviewMarkup(warOverview(wars));
}

export function renderWarHistory(warHistory, { sortKey = 'newest', filtered = false } = {}) {
    const container = document.getElementById('warHistoryList');
    if (!container) return;
    if (!warHistory) { container.innerHTML = errorState('war history'); return; }
    if (warHistory.length === 0) {
        container.innerHTML = filtered
            ? '<div class="empty-state" role="status"><strong>No wars match</strong>Try another date range, result or search. <button type="button" class="btn-reset" data-war-reset>Reset filters</button></div>'
            : '<div class="empty-state" role="status"><strong>No wars archived yet</strong>Finished wars appear here after the next sync.</div>';
        return;
    }
    const now = new Date();
    const sorted = sortWars(warHistory, sortKey, now);
    if (countdownInterval) clearInterval(countdownInterval);

    container.innerHTML = sorted.map(war => war.summaryOnly
        ? `<div class="war-card-static">${getWarSummaryHtml(war, now)}</div>`
        : `<a href="#war/details/${esc(encodeURIComponent(war.filename.replace(/\.json$/, '')))}" data-war-file="${esc(war.filename)}" class="block rounded-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 war-card group" aria-label="View war: ${esc(war.clan.name)} vs ${esc(war.opponent.name)}, ${esc(war.startTime.substring(0, 8))}">
            ${getWarSummaryHtml(war, now)}
            <span class="wr-open" aria-hidden="true">Details ›</span>
        </a>`
    ).join('');

    countdownInterval = setInterval(() => {
        document.querySelectorAll('[id^="cd-"]').forEach(el => {
            const warFile = el.id.replace('cd-', '');
            const warObj = (warFile === 'detail' && window.activeWarData) ? window.activeWarData : warHistory.find(w => w.filename === warFile);
            if (warObj) {
                const startT = parseCoCDate(warObj.startTime);
                const target = now < startT ? warObj.startTime : warObj.endTime;
                el.innerText = getCountdown(target);
            }
        });
    }, 1000);
}

/**
 * One roster row: member (pos, TH, name) + their attacks or the best enemy
 * attack against them + a total. Grid row >=768px, stacked card below.
 */
function renderMemberCard(m, infoMap, totalAttacks, warAttacksMap = {}) {
    const isDefMode = currentWarFilters.viewType === 'defenses';
    const defensesAgainst = warAttacksMap[m.tag] || [];
    const defensesWon = defensesAgainst.filter(a => a.stars === 0).length;
    const bestDef = m.bestOpponentAttack;
    const totalStars = (m.attacks || []).reduce((sum, a) => sum + a.stars, 0);
    const th = m.townhallLevel || m.townHallLevel;
    const total = isDefMode ? `${defensesWon}/${defensesAgainst.length}` : totalStars;

    return `
        <li class="wd-row${isDefMode ? ' is-def' : ''}">
            <div class="wd-member">
                <span class="wd-pos">#${esc(m.mapPosition)}</span>
                ${thIcon(th, 'wd-th-lg')}
                <div class="wd-member-text">
                    <p class="wd-member-name" title="${esc(m.name)}">${esc(m.name)}</p>
                    <p class="wd-member-th">TH${esc(th)}</p>
                </div>
            </div>
            <div class="wd-attacks">
                ${isDefMode
                    ? renderAtkSmall(bestDef, infoMap, true, th, 'Enemy best attack')
                    : `${renderAtkSmall(m.attacks ? m.attacks[0] : null, infoMap, false, th, 'Attack #1')}
                       ${renderAtkSmall(m.attacks && m.attacks[1] ? m.attacks[1] : null, infoMap, false, th, 'Attack #2')}`}
            </div>
            <div class="wd-total">
                <p class="wd-total-label">${isDefMode ? 'Defenses won' : 'Total stars'}</p>
                <p class="wd-total-value">${total}</p>
            </div>
        </li>`;
}

/**
 * MATH: Win Probability Logic with Resource-Weighted Simulation
 */
export function calculateWinProbability(warData, history) {
    const totalPossibleAtks = warData.teamSize * 2;
    const clanStars = warData.clan.stars || 0;
    const oppStars = warData.opponent.stars || 0;
    const clanAtksUsed = warData.clan.attacks || 0;
    const oppAtksUsed = warData.opponent.attacks || 0;
    const clanAtksRemaining = totalPossibleAtks - clanAtksUsed;
    const oppAtksRemaining = totalPossibleAtks - oppAtksUsed;

    const now = new Date();
    const isFinished = now > parseCoCDate(warData.endTime);

    // Settled: the real result (API verdict, then stars, then destruction).
    if (warData.state === 'warEnded' && isFinished) return warResult(warData) === 'victory' ? 100 : 0;
    if (isFinished || (clanAtksRemaining === 0 && oppAtksRemaining === 0)) {
        return clanStars > oppStars ? 100 : 0;
    }
    if (clanAtksRemaining === 0) return clanStars > oppStars ? 100 : 0;
    if (oppAtksRemaining === 0) return clanStars > oppStars ? 100 : 0;

    const playerMTDMap = {};
    history.forEach(w => {
        // Only finished snapshots with player rosters can supply attack averages.
        if (w.state !== 'warEnded' || w.summaryOnly || !Array.isArray(w.clan?.members)) return;
        w.clan.members.forEach(m => {
            if (!playerMTDMap[m.tag]) playerMTDMap[m.tag] = { sum: 0, count: 0 };
            (m.attacks || []).forEach(a => {
                playerMTDMap[m.tag].sum += a.stars;
                playerMTDMap[m.tag].count++;
            });
        });
    });

    const getPlayerMTDAvg = (playerTag) => {
        return playerMTDMap[playerTag] && playerMTDMap[playerTag].count > 0 
            ? playerMTDMap[playerTag].sum / playerMTDMap[playerTag].count 
            : 2.2;
    };

    let clanProjectedStars = clanStars;
    let clanMaxPotentialStars = clanStars;

    warData.clan.members.forEach(m => {
        const attackerTH = m.townhallLevel || m.townHallLevel;
        const atksUsed = m.attacks ? m.attacks.length : 0;
        const atksLeft = 2 - atksUsed;

        for (let i = 0; i < atksLeft; i++) {
            const targetIdx = (m.mapPosition - 1) % warData.opponent.members.length;
            const target = warData.opponent.members[targetIdx];
            const targetTH = target.townhallLevel || target.townHallLevel;
            const targetStars = target.bestOpponentAttack?.stars || 0;
            let maxStars = 3;
            if (targetTH - attackerTH >= 4) maxStars = 1.5;
            else if (targetTH - attackerTH === 3) maxStars = 2.5;

            const playerAvg = getPlayerMTDAvg(m.tag);
            const expectedStars = Math.min(playerAvg, maxStars);
            if (targetStars < 3) {
                clanProjectedStars += expectedStars;
                clanMaxPotentialStars += maxStars;
            }
        }
    });

    const oppAvgStarsPerAtk = oppAtksUsed > 0 ? (oppStars / oppAtksUsed) : 2.2;
    let oppProjectedStars = oppStars;
    let oppHighThreats = 0;
    warData.opponent.members.forEach(m => {
        const oppTH = m.townhallLevel || m.townHallLevel;
        const atksUsed = m.attacks ? m.attacks.length : 0;
        const atksLeft = 2 - atksUsed;
        if (oppTH >= 16 && atksLeft > 0) oppHighThreats += atksLeft;
        for (let i = 0; i < atksLeft; i++) oppProjectedStars += oppAvgStarsPerAtk;
    });

    let defenseBonus = 0;
    if (clanStars >= oppStars) {
        let clanHighDef = warData.clan.members.filter(m => {
            const th = m.townhallLevel || m.townHallLevel;
            const stars = m.bestOpponentAttack?.stars || 0;
            return th >= 16 && stars < 3;
        }).length;
        if (oppHighThreats === 0 && clanHighDef > 0) defenseBonus = 15;
        else if (oppHighThreats < clanHighDef / 2) defenseBonus = 8;
    }

    const attacksRemaining = Math.min(clanAtksRemaining, oppAtksRemaining);
    const totalAttacksPossible = totalPossibleAtks;
    const volatilityMultiplier = 1 + ((totalAttacksPossible - attacksRemaining) / totalAttacksPossible) * 0.5;
    const currentStarGap = clanStars - oppStars;
    const maxPossibleGap = clanMaxPotentialStars - oppProjectedStars;
    let winProbability = 50;
    if (maxPossibleGap > 0) {
        if (currentStarGap >= 0) winProbability = 50 + (Math.min(1, currentStarGap / Math.max(1, maxPossibleGap)) * 40);
        else winProbability = 50 + ((1 - (Math.abs(currentStarGap) / Math.max(1, Math.abs(maxPossibleGap)))) * 40);
    } else if (maxPossibleGap < 0) winProbability = Math.max(10, 50 + (maxPossibleGap / Math.max(1, Math.abs(maxPossibleGap)) * 40));
    winProbability = 50 + ((winProbability - 50) * volatilityMultiplier);
    winProbability += defenseBonus;
    return Math.max(0, Math.min(100, Math.round(winProbability)));
}

/**
 * Avg destruction per attack, from the roster only. A promoted war's
 * clan.attacks is the warlog final while the roster froze mid-war, so mixing
 * the two under-reports (B4).
 */
export function warAvgDestruction(warData) {
    let total = 0, n = 0;
    (warData.clan?.members || []).forEach(m => (m.attacks || []).forEach(a => { total += Number(a.destructionPercentage) || 0; n++; }));
    return n ? (total / n).toFixed(1) : '0.0';
}

/**
 * Main War Detail View
 */
export function renderWarDetail(warData, history = []) {
    const container = document.getElementById('warResults');
    const summaryContainer = document.getElementById('warDetailSummaryCard');
    const metricsContainer = document.getElementById('warMetrics');
    const controlsContainer = document.getElementById('warDetailControls');
    if (!container || !summaryContainer || !metricsContainer || !controlsContainer) return;

    window.activeWarData = warData; // For countdown interval
    if (currentWarFilters.selectedClan === 'map') currentWarFilters.selectedClan = 'clan';

    const clanAtksUsed = warData.clan.attacks || 0;
    const avgStarsAtk = clanAtksUsed > 0 ? (warData.clan.stars / clanAtksUsed).toFixed(2) : "0.00";
    const avgDestAtk = warAvgDestruction(warData);

    const winProb = calculateWinProbability(warData, history);
    
    // Dynamic Colors for Metrics
    const avgStarsVal = parseFloat(avgStarsAtk);
    let avgStarsColor = "text-white";
    if (avgStarsVal <= 1.0) avgStarsColor = "text-red-500";
    else if (avgStarsVal <= 2.0) avgStarsColor = "text-yellow-500";
    else if (avgStarsVal > 2.0) avgStarsColor = "text-green-500";

    const avgDestVal = parseFloat(avgDestAtk);
    let avgDestColor = "text-white";
    if (avgDestVal < 80) avgDestColor = "text-red-500";
    else if (avgDestVal < 90) avgDestColor = "text-yellow-500";
    else if (avgDestVal >= 90) avgDestColor = "text-green-500";

    let winProbColor = "text-gold";
    if (winProb < 50) winProbColor = "text-red-500";
    else if (winProb === 50) winProbColor = "text-yellow-500";
    else if (winProb > 50) winProbColor = "text-green-500";

    const cleanupNeeded = warData.opponent.members.filter(m => { const s = m.bestOpponentAttack?.stars || 0; return s > 0 && s < 3; }).length;
    let cleanupColor = "t-mute";
    if (cleanupNeeded === 0) cleanupColor = "text-green-500";
    else if (cleanupNeeded <= 2) cleanupColor = "text-yellow-500";
    else if (cleanupNeeded > 2) cleanupColor = "text-red-500";

    window.toggleStatInfo = (type, event) => {
        event.stopPropagation();
        const allTooltips = document.querySelectorAll('.info-tooltip');
        const target = document.getElementById(`tooltip-${type}`);
        const isActive = target.classList.contains('active');
        allTooltips.forEach(t => t.classList.remove('active'));
        if (!isActive) target.classList.add('active');
    };

    summaryContainer.innerHTML = getWarSummaryHtml(warData, new Date());

    const metric = (key, label, value, color, tip) => `
        <button type="button" onclick="window.toggleStatInfo('${key}', event)" class="wd-metric" aria-describedby="tooltip-${key}">
            <span class="wd-metric-label">${label} <span aria-hidden="true">ⓘ</span></span>
            <span class="wd-metric-value ${color}">${value}</span>
            <span id="tooltip-${key}" class="info-tooltip" role="tooltip">${tip}</span>
        </button>`;
    metricsContainer.innerHTML = [
        metric('avg', 'Avg stars', avgStarsAtk, avgStarsColor, 'Average Stars: The current efficiency of used attacks for your clan (Stars ÷ Attacks).'),
        metric('avgDest', 'Avg %', `${avgDestAtk}%`, avgDestColor, 'Average %: The average destruction percentage achieved per used attack (Total Destruction ÷ Used Attacks).'),
        metric('probWin', 'Win prob.', `${winProb}%`, winProbColor, 'Win Probability: A weighted calculation of the likelihood of victory factoring in score and resource exhaustion (Simulated Outcomes).'),
        metric('clean', 'Cleanup', cleanupNeeded, cleanupColor, 'Cleanup Needed: The count of enemy bases that have been attacked but not 3-starred (1-2 Star Bases Count).'),
    ].join('');

    const sel = (v, cur) => (v === cur ? ' selected' : '');
    const sideBtn = (id, key, name, tag) => `
        <button type="button" id="${id}" class="wd-side-btn" aria-pressed="${currentWarFilters.selectedClan === key}">
            ${crest(name, 'wr-crest is-sm', tag)}<span class="wd-side-name" title="${esc(name)}">${esc(name)}</span>
        </button>`;
    controlsContainer.innerHTML = `
        <div class="wd-ctl wd-ctl-side">
            <span class="wd-ctl-label" id="wdSideLabel">Side</span>
            <div class="wd-side-group" role="group" aria-labelledby="wdSideLabel">
                ${sideBtn('toggleClan', 'clan', warData.clan.name, warData.clan.tag)}
                ${sideBtn('toggleOpponent', 'opponent', warData.opponent.name, warData.opponent.tag)}
            </div>
        </div>
        <label class="wd-ctl"><span class="wd-ctl-label">Attacks</span>
            <select id="filterAttacks" class="control-base">
                <option value="all"${sel('all', currentWarFilters.attacks)}>All Members</option>
                <option value="atk1used"${sel('atk1used', currentWarFilters.attacks)}>Attack #1 Used</option>
                <option value="atk2used"${sel('atk2used', currentWarFilters.attacks)}>Attack #2 Used</option>
                <option value="atk1unused"${sel('atk1unused', currentWarFilters.attacks)}>Attack #1 Unused</option>
                <option value="atk2unused"${sel('atk2unused', currentWarFilters.attacks)}>Attack #2 Unused</option>
            </select>
        </label>
        <label class="wd-ctl"><span class="wd-ctl-label">Results</span>
            <select id="filterPerformance" class="control-base">
                <option value="all"${sel('all', currentWarFilters.performance)}>All Stars</option>
                <option value="0-2"${sel('0-2', currentWarFilters.performance)}>0-2 Stars</option>
                <option value="3-5"${sel('3-5', currentWarFilters.performance)}>3-5 Stars</option>
                <option value="6"${sel('6', currentWarFilters.performance)}>Perfect (6)</option>
            </select>
        </label>
        <label class="wd-ctl"><span class="wd-ctl-label">Sort</span>
            <select id="filterSort" class="control-base">
                <option value="mapPosition"${sel('mapPosition', currentWarFilters.sortBy)}>Map Position</option>
                <option value="stars"${sel('stars', currentWarFilters.sortBy)}>Total Stars</option>
            </select>
        </label>
        <button type="button" id="resetDetailFilters" class="btn-reset wd-ctl-reset">Reset</button>`;

    document.getElementById('toggleClan').onclick = () => { currentWarFilters.selectedClan = 'clan'; renderWarDetail(warData, history); };
    document.getElementById('toggleOpponent').onclick = () => { currentWarFilters.selectedClan = 'opponent'; renderWarDetail(warData, history); };
    document.getElementById('filterAttacks').onchange = (e) => { currentWarFilters.attacks = e.target.value; renderWarDetail(warData, history); };
    document.getElementById('filterPerformance').onchange = (e) => { currentWarFilters.performance = e.target.value; renderWarDetail(warData, history); };
    document.getElementById('filterSort').onchange = (e) => { currentWarFilters.sortBy = e.target.value; renderWarDetail(warData, history); };
    document.getElementById('resetDetailFilters').onclick = () => {
        const clan = currentWarFilters.selectedClan;
        const view = currentWarFilters.viewType;
        currentWarFilters = { attacks: 'all', difficulty: 'all', performance: 'all', sortBy: 'mapPosition', selectedClan: clan, viewType: view, strategy: 'Mirror' };
        renderWarDetail(warData, history);
    };

    const togglesContainer = document.getElementById('warDetailToggles');
    if (togglesContainer) {
        togglesContainer.innerHTML = `
            <button type="button" id="showAttacks" class="sub-tab-btn ${currentWarFilters.viewType === 'attacks' ? 'active' : ''}" aria-pressed="${currentWarFilters.viewType === 'attacks'}">Attacks</button>
            <button type="button" id="showDefenses" class="sub-tab-btn ${currentWarFilters.viewType === 'defenses' ? 'active' : ''}" aria-pressed="${currentWarFilters.viewType === 'defenses'}">${uiIcon('defense', 18, 'ui-icon sub-tab-icon')}Defenses</button>
        `;
        document.getElementById('showAttacks').onclick = () => { currentWarFilters.viewType = 'attacks'; renderWarDetail(warData, history); };
        document.getElementById('showDefenses').onclick = () => { currentWarFilters.viewType = 'defenses'; renderWarDetail(warData, history); };
    }

    const clanMap = {};
    warData.clan.members.forEach(m => clanMap[m.tag] = { pos: m.mapPosition, th: m.townhallLevel || m.townHallLevel, name: m.name });
    const opponentMap = {};
    warData.opponent.members.forEach(m => opponentMap[m.tag] = { pos: m.mapPosition, th: m.townhallLevel || m.townHallLevel, name: m.name });

    const warAttacksMap = {}; 
    warData.clan.members.forEach(m => warAttacksMap[m.tag] = []);
    warData.opponent.members.forEach(m => warAttacksMap[m.tag] = []);
    warData.clan.members.forEach(m => (m.attacks || []).forEach(a => { if (warAttacksMap[a.defenderTag]) warAttacksMap[a.defenderTag].push(a); }));
    warData.opponent.members.forEach(m => (m.attacks || []).forEach(a => { if (warAttacksMap[a.defenderTag]) warAttacksMap[a.defenderTag].push(a); }));

    const filterFunc = (m) => {
        const atks = m.attacks ? m.attacks.length : 0;
        const stars = (m.attacks || []).reduce((sum, a) => sum + a.stars, 0);
        if (currentWarFilters.attacks === 'atk1used' && atks < 1) return false;
        if (currentWarFilters.attacks === 'atk2used' && atks < 2) return false;
        if (currentWarFilters.attacks === 'atk1unused' && atks > 0) return false;
        if (currentWarFilters.attacks === 'atk2unused' && atks !== 1) return false;
        if (currentWarFilters.performance === '0-2' && stars > 2) return false;
        if (currentWarFilters.performance === '3-5' && (stars < 3 || stars > 5)) return false;
        if (currentWarFilters.performance === '6' && stars < 6) return false;
        return true;
    };

    const sideMembers = currentWarFilters.selectedClan === 'clan' ? warData.clan.members : warData.opponent.members;
    const infoInfoMap = currentWarFilters.selectedClan === 'clan' ? opponentMap : clanMap;
    const filtered = sideMembers.filter(filterFunc).sort((a,b) => {
        if (currentWarFilters.sortBy === 'stars') {
            const aS = (a.attacks || []).reduce((s,x)=>s+x.stars,0);
            const bS = (b.attacks || []).reduce((s,x)=>s+x.stars,0);
            return bS - aS || a.mapPosition - b.mapPosition;
        }
        return a.mapPosition - b.mapPosition;
    });

    container.className = "wd-results";
    const side = currentWarFilters.selectedClan === 'clan' ? warData.clan.name : warData.opponent.name;
    container.innerHTML = `
        <div class="wd-roster-head">
            <p class="wd-roster-title">War roster · ${esc(side)} · ${currentWarFilters.viewType === 'defenses' ? 'Defenses' : 'Attacks'}</p>
            <p class="wd-roster-count">${filtered.length} / ${sideMembers.length}</p>
        </div>
        ${filtered.length
            ? `<ol class="wd-roster">${filtered.map(m => renderMemberCard(m, infoInfoMap, warData.teamSize * 2, warAttacksMap)).join('')}</ol>`
            : `<div class="empty-state"><strong>No members match</strong>Change the attack or result filter.</div>`}`;
}
