import { esc, errorState } from './constants.js';
import { leagueIcon } from './league-icons.js';
import { formatWIB } from './freshness.js';

// Remote badge/league URLs in the snapshot are never rendered: league icons
// come from the local Fan Kit, clan badges fall back to a decorative shield.
const SHIELD = 'assets/fankit/shield/standard-shield.webp';
const PLAYER_TYPES = new Set(['players', 'builderBasePlayers']);

const format = value => value == null || !Number.isFinite(Number(value)) ? '—' : Number(value).toLocaleString();
const valueFor = (row, type) => {
    if (type === 'players') return format(row.trophies);
    if (type === 'builderBasePlayers') return format(row.builderBaseTrophies);
    if (type === 'clans') return format(row.clanPoints);
    if (type === 'builderBaseClans') return format(row.clanBuilderBasePoints ?? row.clanPoints);
    return format(row.clanCapitalPoints ?? row.clanPoints);
};
const metricFor = type => ({
    players: 'Trophies', builderBasePlayers: 'Builder trophies', clans: 'Clan points',
    builderBaseClans: 'Builder Base points', capitalClans: 'Capital points',
})[type] || 'Points';

export function rankMedal(rank) {
    const n = Number(rank);
    return Number.isInteger(n) ? (['', 'gold', 'silver', 'bronze'][n] || '') : '';
}

// The API reports previousRank -1 (or 0) for entries that were not ranked before.
export function rankDelta(rank, previousRank) {
    const r = rank == null ? NaN : Number(rank), p = previousRank == null ? NaN : Number(previousRank);
    if (!Number.isFinite(r) || !Number.isFinite(p)) return { dir: 'none', text: '—', label: 'no previous rank' };
    if (p <= 0) return { dir: 'new', text: 'New', label: 'new entry' };
    if (p === r) return { dir: 'same', text: '–', label: 'no change' };
    const n = Math.abs(p - r), places = `${n} place${n === 1 ? '' : 's'}`;
    return p > r ? { dir: 'up', text: `↑ ${n}`, label: `up ${places}` } : { dir: 'down', text: `↓ ${n}`, label: `down ${places}` };
}

export function oursKind(row, ours) {
    if (!ours || !row?.tag) return '';
    if (ours.clanTag && row.tag === ours.clanTag) return 'clan';
    if (ours.memberTags?.has(row.tag)) return 'member';
    if (ours.clanTag && row.clan?.tag === ours.clanTag) return 'member';
    return '';
}

// app.js hands over the loaded clan so our clan / members can be highlighted.
let owners = null;
export function setRankingOwners(clan) {
    const list = clan?.memberList || clan?.members || [];
    owners = { clanTag: clan?.tag || '', memberTags: new Set(list.map(m => m.tag).filter(Boolean)), location: clan?.location || null };
}

// The API ranks players only per country; a non-country clan location
// (e.g. International) has clan leaderboards but never player ones.
const noPlayerLocation = type => PLAYER_TYPES.has(type) && owners?.location?.isCountry === false;

const leagueName = row => row.leagueTier?.name || row.league?.name || row.builderBaseLeague?.name || '';
const emblem = (row, type) => {
    if (!PLAYER_TYPES.has(type)) return `<img class="rk-emblem rk-shield" src="${SHIELD}" alt="" width="32" height="32" loading="lazy">`;
    const name = leagueName(row), src = leagueIcon(name);
    return src ? `<img class="rk-emblem" src="${esc(src)}" alt="${esc(name)}" width="40" height="40" loading="lazy" title="${esc(name)}">` : '<span class="rk-emblem" aria-hidden="true"></span>';
};
const detailFor = (row, type) => {
    const parts = PLAYER_TYPES.has(type)
        // League shows as the emblem (alt/title); text only when no local icon exists.
        ? [row.clan?.name || 'No clan', leagueIcon(leagueName(row)) || leagueName(row) === 'Unranked' ? '' : leagueName(row)]
        : [row.clanLevel ? `Lv ${row.clanLevel}` : '', row.members ? `${row.members} members` : '', row.location?.name];
    return parts.filter(Boolean).map(esc).join(' · ') || '<span class="rk-none">—</span>';
};

export function rankingsMarkup(rows, type, ours) {
    const players = PLAYER_TYPES.has(type);
    const unit = esc(metricFor(type));
    return `<table class="rk-table"><thead><tr><th class="rk-rank" scope="col">Rank</th><th scope="col">${players ? 'Player' : 'Clan'}</th><th class="rk-detail" scope="col">${players ? 'Clan' : 'Details'}</th><th class="num" scope="col">${esc(metricFor(type))}</th><th class="num rk-chg" scope="col">Change</th></tr></thead><tbody>${rows.map(row => {
        const medal = rankMedal(row.rank), mine = oursKind(row, ours), delta = rankDelta(row.rank, row.previousRank);
        const cls = ['rk-row', medal && `rk-${medal}`, mine && 'rk-ours'].filter(Boolean).join(' ');
        const chip = mine ? `<span class="rk-ours-chip">${mine === 'clan' ? 'Our clan' : 'Our member'}</span>` : '';
        const change = delta.dir === 'none' ? '—' : `<span class="rk-delta rk-${delta.dir}" title="${delta.label}"><span aria-hidden="true">${delta.text}</span><span class="sr-only">${delta.label}</span></span>`;
        return `<tr class="${cls}"><td class="rk-rank"><span class="rk-pos">${format(row.rank)}</span></td><td class="rk-who"><div class="rk-id">${emblem(row, type)}<div class="rk-names"><span class="rk-name" title="${esc(row.name || '')}">${esc(row.name || '—')}</span><span class="rk-tag">${esc(row.tag || '')}</span>${chip}</div></div></td><td class="rk-detail">${detailFor(row, type)}</td><td class="rk-val num">${valueFor(row, type)}<span class="rk-unit">${unit}</span></td><td class="rk-chg num">${change}</td></tr>`;
    }).join('')}</tbody></table>`;
}

const notice = (title, body) => `<div class="empty-state rk-empty"><strong>${title}</strong>${body}</div>`;

export function renderRankings(snapshot, type, scope, limit = 50) {
    const host = document.getElementById('rankingsTable');
    if (!host) return;
    const toggle = document.getElementById('rankingWindowToggle');
    // undefined = still loading (skeleton stays); null = rankings.json failed.
    if (snapshot === undefined) return;
    if (snapshot === null) {
        if (toggle) toggle.hidden = true;
        const fresh = document.getElementById('rankingFreshness');
        if (fresh) fresh.textContent = 'Leaderboard snapshot could not be loaded.';
        host.innerHTML = errorState('leaderboards');
        return;
    }
    const group = snapshot?.rankings?.[type]?.[scope];
    const freshness = document.getElementById('rankingFreshness');
    const locOption = document.querySelector?.('#rankingScope option[value="clanLocation"]');
    if (locOption) {
        locOption.disabled = noPlayerLocation(type);
        locOption.title = locOption.disabled ? 'Player location rankings exist only for countries' : '';
    }
    if (!group && scope === 'clanLocation' && noPlayerLocation(type)) {
        if (toggle) toggle.hidden = true;
        if (freshness) freshness.textContent = 'Not available for this location.';
        host.innerHTML = notice('Not available for this location', `Location rankings are only available for countries; this clan's location is ${esc(owners.location.name || 'not a country')}.`);
        return;
    }
    if (!group) {
        if (toggle) toggle.hidden = true;
        if (freshness && snapshot) freshness.textContent = 'Not archived for this category and location.';
        host.innerHTML = notice('No leaderboard yet', 'Leaderboard data has not been archived yet. It appears after the next successful daily API sync.');
        return;
    }
    const rows = group.items || [];
    if (toggle) toggle.hidden = rows.length <= 50;
    const stale = group.stale ? ' · last successful snapshot held after a refresh failure' : '';
    const fetched = group.fetchedAt ? new Date(group.fetchedAt) : null;
    const stamp = fetched && !Number.isNaN(fetched.valueOf()) ? formatWIB(fetched) : 'Unknown';
    if (freshness) {
        freshness.textContent = `${group.locationName || scope} · ${rows.length} entries · synced ${stamp}${stale}`;
        freshness.dataset && (freshness.dataset.stale = String(Boolean(group.stale)));
    }
    if (!rows.length) {
        host.innerHTML = notice('No entries', 'The API returned no ranking entries for this category and location.');
        return;
    }
    const visibleRows = rows.slice(0, limit);
    host.innerHTML = rankingsMarkup(visibleRows, type, owners)
        + (rows.length > visibleRows.length ? `<p class="rk-more">Showing ${visibleRows.length} of ${rows.length} cached entries.</p>` : '');
}
