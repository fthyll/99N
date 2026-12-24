import { roleMap, getTHImage, esc, errorState } from './constants.js';
import { leagueIcon } from './league-icons.js';
import { uiIcon } from './ui-icons.js';

// Header -> #sortBy option value. Only columns with an existing sort are
// clickable; every sort is descending, as in the select.
export const SORTABLE_COLUMNS = {
    townHall: 'townHallLevel', trophies: 'trophies', builder: 'builderBaseTrophies',
    donations: 'donations', received: 'donationsReceived', warStars: 'warStars',
};

const num = v => v == null || !Number.isFinite(Number(v)) ? '—' : Number(v).toLocaleString();
const ROLE_KEYS = new Set(['leader', 'coLeader', 'admin', 'member']);
const roleChip = role => `<span class="role-chip role-${ROLE_KEYS.has(role) ? role : 'member'}">${esc(roleMap[role] || role || 'Member')}</span>`;
const leagueName = m => m.leagueTier?.name || m.league?.name || 'Unranked';
// Remote iconUrls are never used: local Fan Kit badge or nothing.
const leagueImg = m => {
    const src = leagueIcon(leagueName(m));
    return src ? `<img class="league-icon" src="${esc(src)}" alt="" width="36" height="36" loading="lazy" title="${esc(leagueName(m))}">` : '';
};
const thImg = lv => `<img class="th-icon" src="${esc(getTHImage(lv))}" alt="" width="44" height="44" loading="lazy">`;
const profileBtn = m => `<button type="button" class="member-profile-trigger" data-player-tag="${esc(m.tag)}" aria-haspopup="dialog" aria-label="Open profile for ${esc(m.name)}">Profile</button>`;

// Header/stat icons are decorative (alt=""); the text label stays.
const COL_ICONS = { trophies: 'trophy', builder: 'builderTrophy', warStars: 'warStars', donations: 'donated', received: 'received' };
const TITLES = { townHall: 'Town Hall', warStars: 'Career war stars', builder: 'Builder Base trophies' };
function head(label, col, sortKey, cls = '') {
    const key = SORTABLE_COLUMNS[col];
    if (COL_ICONS[col]) label = uiIcon(COL_ICONS[col], 18, 'ui-icon mt-th-icon') + label;
    const active = key && key === sortKey;
    const inner = key
        ? `<button type="button" class="th-sort" data-sort-key="${key}"${TITLES[col] ? ` aria-label="${TITLES[col]}"` : ''}>${label}<span class="th-arrow" aria-hidden="true">${active ? '▼' : ''}</span></button>`
        : label;
    return `<th scope="col"${cls ? ` class="${cls}"` : ''}${active ? ' aria-sort="descending"' : ''}>${inner}</th>`;
}

function row(m, career) {
    return `<tr>
<td><div class="mt-player">${leagueImg(m)}<div class="mt-id"><span class="mt-name">${esc(m.name)}</span><span class="mt-tag">${esc(m.tag)} · XP ${num(m.expLevel)}</span></div>${roleChip(m.role)}</div></td>
<td><span class="mt-th">${thImg(m.townHallLevel)}<span>${num(m.townHallLevel)}</span></span></td>
<td class="num">${num(m.trophies)}</td>
<td class="num">${num(m.builderBaseTrophies)}</td>
<td class="num">${num(m.donations)}</td>
<td class="num">${num(m.donationsReceived)}</td>
<td class="num">${num(career?.warStars)}</td>
<td class="mt-action">${profileBtn(m)}</td>
</tr>`;
}

function card(m, career) {
    const stat = (label, value, icon) => `<div><dt>${uiIcon(icon, 16, 'ui-icon mc-stat-icon')}${label}</dt><dd>${value}</dd></div>`;
    return `<li class="member-card">
<div class="mc-top">${thImg(m.townHallLevel)}<div class="mt-id"><p class="mt-name">${esc(m.name)}</p><p class="mt-tag">${esc(m.tag)} · TH${num(m.townHallLevel)}</p></div>${roleChip(m.role)}</div>
<dl class="mc-stats">${stat('Trophies', num(m.trophies), 'trophy')}${stat('War stars', num(career?.warStars), 'warStars')}${stat('Donated', num(m.donations), 'donated')}${stat('Received', num(m.donationsReceived), 'received')}</dl>
${profileBtn(m)}
</li>`;
}

/** Table (>=1024px) and cards (<1024px) from the same list; CSS shows one. */
export function membersMarkup(list, careers = {}, { sortKey = '', total = list?.length } = {}) {
    if (!list) return errorState('the member roster');
    if (!list.length) {
        return total
            ? '<div class="empty-state" role="status"><strong>No members match</strong>Try another name, Town Hall, role or war preference.<button type="button" class="btn-reset" data-members-reset>Reset filters</button></div>'
            : '<div class="empty-state" role="status"><strong>No members in this snapshot</strong>Pick another date.</div>';
    }
    const thead = `<thead><tr>${head('Player', 'player', sortKey)}${head('TH', 'townHall', sortKey)}${head('Trophies', 'trophies', sortKey, 'num')}${head('Builder', 'builder', sortKey, 'num')}${head('Donated', 'donations', sortKey, 'num')}${head('Received', 'received', sortKey, 'num')}${head('Stars', 'warStars', sortKey, 'num')}<th scope="col"><span class="sr-only">Profile</span></th></tr></thead>`;
    return `<table class="member-table"><caption class="sr-only">Clan members</caption>${thead}<tbody>${list.map(m => row(m, careers[m.tag])).join('')}</tbody></table>
<ul class="member-cards" role="list">${list.map(m => card(m, careers[m.tag])).join('')}</ul>`;
}

export function renderMembers(list, careers = {}, opts = {}) {
    const container = document.getElementById('memberList');
    if (!container) return;
    container.innerHTML = membersMarkup(list, careers, opts);
    container.removeAttribute?.('aria-busy');
}
