import { getTHImage, getCapitalHallImage, getDistrictHallImage, esc, parseCoCDate, errorState } from './constants.js';
import { clanBadge } from './clan-badges.js';
import { raidParticipation, raidAbsentees, raidAttendanceSummary, splitAbsentees } from './raidstats.js';
// Raid sorting state
let raidSort = { 
    summary: { col: 'loot', dir: -1 }, 
    attacks: { col: 'index', dir: -1 }, 
    defenses: { col: 'index', dir: -1 } 
};

export function setRaidSort(table, column) {
    if (raidSort[table].col === column) raidSort[table].dir *= -1;
    else { raidSort[table].col = column; raidSort[table].dir = -1; }
    updateSortHeaders(table);
}

export function resetRaidSort(table) {
    if (table === 'summary') raidSort.summary = { col: 'loot', dir: -1 };
    else if (table === 'attacks') raidSort.attacks = { col: 'index', dir: -1 };
    else if (table === 'defenses') raidSort.defenses = { col: 'index', dir: -1 };
    updateSortHeaders(table);
}

function updateSortHeaders(table) {
    const s = raidSort[table];
    document.querySelectorAll(`.raid-sort-btn[data-table="${table}"]`).forEach(th => {
        const isSelected = th.getAttribute('data-sort') === s.col;
        th.classList.toggle?.('text-gold', isSelected);
        if (isSelected) th.setAttribute('aria-sort', s.dir < 0 ? 'descending' : 'ascending');
        else th.removeAttribute?.('aria-sort');
        const arrow = th.querySelector('.th-arrow');
        if (arrow) arrow.textContent = isSelected ? (s.dir < 0 ? '▼' : '▲') : '';
    });
}

const num = v => v == null || !Number.isFinite(Number(v)) ? '—' : Number(v).toLocaleString('en-US');
const sum = (list, f) => (list || []).reduce((t, x) => t + (Number(f(x)) || 0), 0);
const ICON = {
    gold: 'assets/fankit/resource/icon-cc-resource-capital-gold-big.webp',
    medal: 'assets/fankit/raid/icon-hv-raid-medal.webp',
    district: 'assets/ui/district.webp',
    calendar: 'assets/ui/clock.webp',
    sword: 'assets/ui/sword.webp',
};
const fmtDay = d => d ? d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }) : '—';

/**
 * State of a weekend for the chip. The scraper stops refreshing a weekend once
 * the next starts, so most archived files still say "ongoing" after their end
 * time: those are labelled as an ended weekend whose last snapshot is partial.
 */
export function raidWeekendState(raid, now = Date.now()) {
    if (!raid) return null;
    if (raid.state === 'ended') return { key: 'ended', label: 'Ended', note: 'Final results' };
    if (raid.state === 'ongoing') {
        const end = parseCoCDate(raid.endTime);
        if (end && end.getTime() <= now) return { key: 'snapshot', label: 'Ended', note: 'Last snapshot was taken before the weekend closed; totals may be incomplete.' };
        return { key: 'ongoing', label: 'Ongoing', note: 'Live weekend, refreshed every 15 min' };
    }
    return { key: 'unknown', label: 'Unknown', note: '' };
}

/** Metric cards for one weekend; values come from the payload, logs as fallback. */
export function raidMetrics(raid, weekends = 0) {
    const r = raid || {};
    const members = r.members || [];
    const log = r.attackLog || [];
    const loot = r.capitalTotalLoot ?? sum(members, m => m.capitalResourcesLooted);
    const attacks = r.totalAttacks ?? sum(members, m => m.attacks);
    const districts = r.enemyDistrictsDestroyed ?? sum(log, e => e.districtsDestroyed);
    const final = r.state === 'ended';
    const medal = v => final && Number.isFinite(Number(v)) ? Number(v) : null;
    const pending = raidWeekendState(r)?.key === 'snapshot' ? 'not in the last snapshot' : 'set when the weekend ends';
    return [
        { key: 'weekends', label: 'Raid weekends', value: weekends, sub: 'archived', icon: ICON.calendar },
        { key: 'loot', label: 'Capital gold looted', value: loot, sub: attacks ? `${num(Math.round(loot / attacks))} per attack` : 'no attacks yet', icon: ICON.gold },
        { key: 'attacks', label: 'Attacks', value: attacks, sub: `${members.length} raiders`, icon: ICON.sword },
        { key: 'districts', label: 'Enemy districts destroyed', value: districts, sub: `${log.length} capitals, ${num(r.raidsCompleted ?? 0)} raids done`, icon: ICON.district },
        { key: 'offense', label: 'Offensive reward', value: medal(r.offensiveReward), sub: final ? 'raid medals earned' : pending, icon: ICON.medal },
        { key: 'defense', label: 'Defensive reward', value: medal(r.defensiveReward), sub: final ? 'raid medals earned' : pending, icon: ICON.medal },
    ];
}

/** Each member's loot as % of the top looter (bar width) and of the clan total. */
export function lootShares(members = []) {
    const loot = m => Number(m.capitalResourcesLooted) || 0;
    const top = Math.max(0, ...members.map(loot));
    const total = sum(members, loot);
    return new Map(members.map(m => [m.tag, { ofTop: top ? loot(m) / top * 100 : 0, ofTotal: total ? loot(m) / total * 100 : 0 }]));
}

/** Metric cards + state chip for the selected weekend. */
export function renderRaidDashboard(raid, history = []) {
    const host = document.getElementById('raidDashboard');
    const chip = document.getElementById('raidWeekendState');
    if (!raid) {
        // null = raid archive failed to load; undefined = nothing archived.
        if (host) host.innerHTML = raid === null ? errorState('raid history') : NO_RAID;
        if (chip) chip.innerHTML = '';
        return;
    }
    const st = raidWeekendState(raid);
    if (chip) chip.innerHTML = `<span class="raid-state raid-state-${st.key}" title="${esc(st.note)}">${esc(st.label)}</span><span class="raid-range">${esc(fmtDay(parseCoCDate(raid.startTime)))} – ${esc(fmtDay(parseCoCDate(raid.endTime)))}</span>${st.key === 'snapshot' ? `<span class="raid-state-note">${esc(st.note)}</span>` : ''}`;
    if (!host) return;
    host.innerHTML = raidMetrics(raid, history.length).map(m => `
        <div class="raid-metric kpi kpi-banner raid-metric-${m.key}">
            <p class="kpi-label">${esc(m.label)}</p>
            <span class="kpi-art" aria-hidden="true">${m.icon ? `<img class="kpi-icon raid-metric-icon" src="${esc(m.icon)}" alt="" width="52" height="52">` : ''}</span>
            <p class="kpi-value">${esc(num(m.value))}</p>
            <p class="kpi-sub">${esc(m.sub)}</p>
        </div>`).join('');
}

const td = (label, body, cls = '') => `<td data-label="${label}"${cls ? ` class="${cls}"` : ''}>${body}</td>`;
const emptyRow = (cols, text) => `<tr class="raid-empty"><td colspan="${cols}"><div class="empty-state" role="status">${text}</div></td></tr>`;
const NO_RAID = '<div class="empty-state" role="status"><strong>No raid weekend archived yet</strong>Raid weekends appear here after the next sync.</div>';
// Table hosts: null = failed load, undefined = nothing archived.
const noRaidRow = (cols, raid) => `<tr class="raid-empty"><td colspan="${cols}">${raid === null ? errorState('raid history') : NO_RAID}</td></tr>`;

/**
 * Renders the Raid Summary table.
 */
export function renderRaidSummary(raidData, membersLookup = []) {
    const tableBody = document.getElementById('raidSummaryTableBody');
    if (!tableBody) return;
    if (!raidData) { tableBody.innerHTML = noRaidRow(6, raidData); return; }
    if (!raidData.members) { tableBody.innerHTML = emptyRow(6, 'No raid data available.'); return; }

    updateSortHeaders('summary');

    const memberMap = {};
    membersLookup.forEach(m => memberMap[m.tag] = m);

    const playerStats = {};
    if (raidData.attackLog) {
        raidData.attackLog.forEach(logEntry => {
            (logEntry.districts || []).forEach(district => {
                (district.attacks || []).forEach(atk => {
                    const tag = atk.attacker.tag;
                    if (!playerStats[tag]) playerStats[tag] = { stars: 0, damage: 0, count: 0 };
                    playerStats[tag].stars += atk.stars;
                    playerStats[tag].damage += atk.destructionPercent;
                    playerStats[tag].count++;
                });
            });
        });
    }

    const members = raidData.members.map(m => {
        const stats = playerStats[m.tag] || { stars: 0, damage: 0, count: 0 };
        return { ...m, ...stats, avgStars: stats.count > 0 ? (stats.stars / stats.count) : 0 };
    });
    const shares = lootShares(raidData.members);

    const s = raidSort.summary;
    members.sort((a, b) => {
        let valA, valB;
        if (s.col === 'name') { valA = a.name.toLowerCase(); valB = b.name.toLowerCase(); }
        else if (s.col === 'attacks') { valA = a.attacks; valB = b.attacks; }
        else if (s.col === 'loot') { valA = a.capitalResourcesLooted || 0; valB = b.capitalResourcesLooted || 0; }
        else if (s.col === 'stars') { valA = a.stars; valB = b.stars; }
        else if (s.col === 'damage') { valA = a.damage; valB = b.damage; }
        else if (s.col === 'avgStars') { valA = a.avgStars; valB = b.avgStars; }
        return (valA < valB ? -1 : 1) * s.dir;
    });

    if (!members.length) { tableBody.innerHTML = emptyRow(6, 'Nobody has raided this weekend yet.'); return; }

    tableBody.innerHTML = members.map(member => {
        const totalPossible = member.attackLimit + member.bonusAttackLimit;
        const mInfo = memberMap[member.tag];
        const thLevel = mInfo?.townHallLevel || mInfo?.townhallLevel || 1;
        const share = shares.get(member.tag) || { ofTop: 0, ofTotal: 0 };
        const pct = Math.round(share.ofTotal * 10) / 10;
        const full = member.attacks >= totalPossible;

        return `<tr>
${td('Player', `<div class="raid-player"><img src="${esc(getTHImage(thLevel))}" class="raid-th" alt="" width="32" height="32" loading="lazy"><div class="mt-id"><span class="mt-name" dir="auto" title="${esc(member.name)}">${esc(member.name)}</span><span class="mt-tag">TH${esc(thLevel)}</span></div></div>`, 'raid-cell-player')}
${td('Attacks', `<span class="${full ? '' : 'raid-short'}">${esc(member.attacks)}/${esc(totalPossible)}</span>`, 'num')}
${td('Capital gold', `<span class="raid-loot">${esc(num(member.capitalResourcesLooted || 0))}</span><span class="raid-bar" role="img" aria-label="${pct}% of clan loot"><i style="width:${share.ofTop.toFixed(1)}%"></i></span>`, 'num raid-cell-loot')}
${td('Stars', esc(member.stars), 'num')}
${td('Damage', `${esc(member.damage)}%`, 'num')}
${td('Avg stars', esc(member.avgStars.toFixed(2)), 'num')}
</tr>`;
    }).join('');
}

// Capital Peak (district id 70000000) is the Capital Hall; its districtHallLevel
// is the Capital Hall level. Every other district has a District Hall.
const CAPITAL_PEAK = 70000000;
export const districtHallArt = d => (d?.id === CAPITAL_PEAK ? getCapitalHallImage : getDistrictHallImage)(d?.districtHallLevel);

/** Collapsible per-district breakdown for one attacked/defended capital. */
function districtList(districts = []) {
    if (!districts.length) return '';
    return `<details class="raid-districts"><summary>${districts.length} districts <span class="sr-only">(show details)</span></summary><ul>${districts.map(d => `
<li>${(src => src ? `<img class="rd-hall" src="${esc(src)}" alt="" width="32" height="32" loading="lazy" decoding="async">` : '')(districtHallArt(d))}<span class="rd-name" dir="auto">${esc(d.name)}</span><span class="rd-meta">Hall ${esc(d.districtHallLevel)} · ${esc(d.attackCount)} atk · ${esc(num(d.totalLooted))} gold</span><span class="rd-pct${d.destructionPercent >= 100 ? ' is-done' : ''}">${esc(d.destructionPercent)}%</span></li>`).join('')}</ul></details>`;
}

/** Clan name + capital level, with the local badge when one is mirrored. */
export function raidClanCell(clan = {}) {
    const src = clanBadge(clan.tag);
    const badge = src ? `<img class="raid-clan-badge" src="${esc(src)}" alt="" width="36" height="36" loading="lazy" decoding="async">` : '';
    return `<div class="raid-clan${badge ? ' has-badge' : ''}">${badge}<span class="raid-clan-name" dir="auto">${esc(clan.name)}</span><span class="mt-tag">Capital level ${esc(clan.level ?? '—')}</span></div>`;
}

function logRows(log, who, tone, emptyText) {
    if (!log.length) return emptyRow(5, emptyText);
    return log.map(r => `<tr>
${td('Raid #', `#${esc(r.index)}`, 'num raid-cell-index')}
${td(who === 'defender' ? 'Target clan' : 'Attacker clan', `${raidClanCell(r[who])}${districtList(r.districts)}`, 'raid-cell-clan')}
${td('Status', `<span class="raid-chip ${r.status === 'Defeated' ? tone : 'is-partial'}">${esc(r.status)}</span>`, 'raid-cell-status')}
${td(who === 'defender' ? 'Attacks used' : 'Attacks received', esc(r.attackCount), 'num')}
${td(who === 'defender' ? 'Destroyed' : 'Lost', `${esc(r.districtsDestroyed)} / ${esc(r.districtCount)}`, 'num raid-cell-districts')}
</tr>`).join('');
}

/**
 * Renders the Raid Attacks (Log) table.
 */
export function renderRaidAttacks(raidData) {
    const tableBody = document.getElementById('raidAttacksTableBody');
    if (!tableBody) return;
    if (!raidData) { tableBody.innerHTML = noRaidRow(5, raidData); return; }

    updateSortHeaders('attacks');

    const log = (raidData.attackLog || []).map((r, i) => {
        const isDefeated = r.districtsDestroyed === r.districtCount;
        return { ...r, index: i + 1, status: isDefeated ? 'Defeated' : 'In-Progress' };
    });

    const s = raidSort.attacks;
    log.sort((a, b) => {
        let valA, valB;
        if (s.col === 'index') { valA = a.index; valB = b.index; }
        else if (s.col === 'clan') { valA = a.defender.name.toLowerCase(); valB = b.defender.name.toLowerCase(); }
        else if (s.col === 'status') { valA = a.status; valB = b.status; }
        else if (s.col === 'attacks') { valA = a.attackCount; valB = b.attackCount; }
        else if (s.col === 'districts') { valA = a.districtsDestroyed; valB = b.districtsDestroyed; }
        return (valA < valB ? -1 : 1) * s.dir;
    });

    tableBody.innerHTML = logRows(log, 'defender', 'is-win', 'No capitals raided this weekend.');
}

/**
 * Renders the Raid Defenses (Log) table.
 */
export function renderRaidDefenses(raidData) {
    const tableBody = document.getElementById('raidDefensesTableBody');
    if (!tableBody) return;
    if (!raidData) { tableBody.innerHTML = noRaidRow(5, raidData); return; }

    updateSortHeaders('defenses');

    const log = (raidData.defenseLog || []).map((r, i) => {
        const isDefeated = r.districtsDestroyed === r.districtCount;
        return { ...r, index: i + 1, status: isDefeated ? 'Defeated' : 'In-Progress' };
    });

    const s = raidSort.defenses;
    log.sort((a, b) => {
        let valA, valB;
        if (s.col === 'index') { valA = a.index; valB = b.index; }
        else if (s.col === 'clan') { valA = a.attacker.name.toLowerCase(); valB = b.attacker.name.toLowerCase(); }
        else if (s.col === 'status') { valA = a.status; valB = b.status; }
        else if (s.col === 'attacks') { valA = a.attackCount; valB = b.attackCount; }
        else if (s.col === 'districts') { valA = a.districtsDestroyed; valB = b.districtsDestroyed; }
        return (valA < valB ? -1 : 1) * s.dir;
    });

    tableBody.innerHTML = logRows(log, 'attacker', 'is-lost', 'No defenses logged for this weekend.');
}

/**
 * Renders the Raid Attendance card (inside the Stats tab).
 *
 * Shows two distinct failures side by side, because the raids payload only
 * lists participants: "did not raid at all" comes from diffing against the
 * roster, while "left attacks unused" comes from the raid's own member list.
 * Presenting them as one number would understate the problem — a clan where
 * 34 of 50 raided has 16 members missing entirely, and that is invisible in
 * the participant data.
 */
export function renderRaidAttendance(raids, roster = []) {
    const latest = raids?.[0];
    const summaryEl = document.getElementById('raidAttendanceSummary');
    if (!summaryEl) return;

    if (!latest || !Array.isArray(latest.members) || !latest.members.length) {
        summaryEl.innerHTML = `<div class="col-span-full">${raids === null ? errorState('raid history') : NO_RAID}</div>`;
        ['raidAbsentList', 'raidIncompleteList', 'raidWorstAbsentees'].forEach(id => {
            const el = document.getElementById(id);
            if (el) el.innerHTML = '';
        });
        ['raidAbsentCount', 'raidIncompleteCount'].forEach(id => {
            const el = document.getElementById(id);
            if (el) el.textContent = '';
        });
        const weekend = document.getElementById('raidAttendanceWeekend');
        if (weekend) weekend.textContent = '';
        const note = document.getElementById('raidAttendanceNote');
        if (note) note.textContent = '';
        return;
    }

    const latestPart = raidParticipation(latest);
    const absent = raidAbsentees(latest, roster);
    const summary = raidAttendanceSummary(raids, roster);
    const fmtWeekend = (r) => {
        const from = String(r.startTime || '').slice(0, 8);
        return from.length === 8 ? `${from.slice(0, 4)}-${from.slice(4, 6)}-${from.slice(6, 8)}` : '—';
    };

    const weekendEl = document.getElementById('raidAttendanceWeekend');
    if (weekendEl) {
        // Derived from endTime, not the file's (often stale) `state`.
        const st = raidWeekendState(latest);
        const state = st.key === 'ended' ? 'final' : st.key === 'snapshot' ? 'ended (last snapshot)' : st.key === 'ongoing' ? 'in progress' : 'state unknown';
        weekendEl.textContent = `weekend of ${fmtWeekend(latest)} · ${state}`;
    }

    const statCard = (label, value, tone = '') => `
        <div class="bg-inset border b-edge rounded-lg p-3">
            <p class="text-[9px] font-bold uppercase tracking-widest t-mute">${esc(label)}</p>
            <p class="text-lg font-bold ${tone || 'text-white'}">${esc(value)}</p>
        </div>`;

    const attendancePct = Math.round((latestPart.participants / (roster.length || latestPart.participants)) * 100);

    const split = splitAbsentees(latest, roster);

    summaryEl.innerHTML = [
        statCard('Raided', `${latestPart.participants} / ${roster.length || '?'}`, 'gold'),
        statCard('Missed (active acct)', `${split.neglected.length}`, split.neglected.length > 0 ? 'text-red-400' : ''),
        statCard('Inactive accts', `${split.dormant.length}`, 't-mute'),
        statCard('Attacks left unused', `${latestPart.incomplete.length}`, latestPart.incomplete.length > 0 ? 'text-yellow-500' : ''),
        statCard('Attendance', `${attendancePct}%`),
        summary
            ? statCard('Avg attendance', `${Math.round(summary.avgAttendanceRate * 100)}% across ${summary.weekends}w`)
            : '',
        summary
            ? statCard('Avg did not raid', `${summary.avgAbsent.toFixed(1)} / weekend`, summary.avgAbsent > 0 ? 'text-red-400' : '')
            : '',
    ].join('');

    const absentCount = document.getElementById('raidAbsentCount');
    if (absentCount) {
        // Only the actionable group is highlighted gold; dormant accounts are
        // shown for completeness but must not read as an accusation.
        absentCount.textContent = split.neglected.length
            ? `(${split.neglected.length} active)`
            : '';
    }

    const absentRow = (m, tone) => `
        <div class="flex items-center gap-2 bg-inset border b-edge rounded-lg px-2.5 py-1.5">
            <img src="${esc(getTHImage(m.townHallLevel))}" alt="${tone ? `Town Hall ${esc(m.townHallLevel || '?')}` : ''}" class="w-5 h-5 object-contain ${tone || ''}">
            <span class="text-[11px] font-bold ${tone ? 't-mute' : 'text-white'} truncate">${esc(m.name)}</span>
            <span class="ml-auto text-[9px] uppercase tracking-wider t-mute">${tone ? 'inactive' : `TH${m.townHallLevel || '?'}`}</span>
        </div>`;

    const absentList = document.getElementById('raidAbsentList');
    if (absentList) {
        const blocks = [];
        if (split.neglected.length) {
            blocks.push(`<p class="text-[9px] font-bold uppercase tracking-widest text-red-400 mb-1">Active but did not raid (${split.neglected.length})</p>`);
            blocks.push(split.neglected.map(m => absentRow(m)).join(''));
        }
        if (split.dormant.length) {
            blocks.push(`<p class="text-[9px] font-bold uppercase tracking-widest t-dim mt-3 mb-1">Dormant accounts, not raiding (${split.dormant.length})</p>`);
            blocks.push(split.dormant.map(m => absentRow(m, 'opacity-60')).join(''));
        }
        absentList.innerHTML = blocks.length
            ? blocks.join('')
            : `<p class="text-[11px] text-green-500 italic">Everyone on the roster raided.</p>`;
    }

    const incompleteCount = document.getElementById('raidIncompleteCount');
    if (incompleteCount) incompleteCount.textContent = latestPart.incomplete.length ? `(${latestPart.incomplete.length})` : '';

    const incompleteList = document.getElementById('raidIncompleteList');
    if (incompleteList) {
        incompleteList.innerHTML = latestPart.incomplete.length === 0
            ? `<p class="text-[11px] text-green-500 italic">Every participant used all attacks.</p>`
            : latestPart.incomplete.map(m => `
                <div class="flex items-center gap-2 bg-inset border b-edge rounded-lg px-2.5 py-1.5">
                    <span class="text-[11px] font-bold text-white truncate">${esc(m.name)}</span>
                    <span class="ml-auto text-[10px] font-mono text-yellow-500">${m.attacks}/${m.allowance}</span>
                    <span class="text-[9px] t-mute">${m.attacksRemaining} left</span>
                </div>`).join('');
    }

    const worstEl = document.getElementById('raidWorstAbsentees');
    if (worstEl) {
        // Dormant alts would otherwise dominate this list forever, burying the
        // members who are actually active and skipping weekends.
        const worst = (summary?.worstAbsentees || []).filter(m => !m.inactive);
        worstEl.innerHTML = worst.length === 0
            ? `<p class="text-[11px] text-green-500 italic">No active member has missed a weekend.</p>`
            : worst.map(m => `
                <div class="flex items-center gap-2 bg-inset border b-edge rounded-lg px-2.5 py-1.5">
                    <span class="text-[11px] font-bold text-white truncate">${esc(m.name)}</span>
                    <span class="ml-auto text-[10px] text-red-400 font-bold">${m.missed}×</span>
                </div>`).join('');
    }

    const note = document.getElementById('raidAttendanceNote');
    if (note) {
        const joinedLater = absent.length > 0
            ? ' "Did not raid" compares the latest weekend against the current roster, so members who joined after that weekend appear here.'
            : '';
        note.textContent = `Attendance is measured against the ${roster.length}-member roster, not against the ${latestPart.participants} who took part — that is why a weekend everyone attacked can still show a lower attendance figure. The raid API only lists participants, so absence is inferred from the roster diff. Accounts shown as dormant have zero trophies and zero donations, which in this clan marks unused alts rather than members who skipped — they are listed for completeness, not as a warning.${joinedLater}`;
    }
}
