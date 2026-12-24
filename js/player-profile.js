import { esc, getTHImage, getBHImage } from './constants.js';
import { COC_ITEM_IMAGES } from './coc-assets.js';
import { leagueIcon } from './league-icons.js';
import { CLAN_TAG, CLAN_BADGE } from './clan-assets.js';
import { playerLabelIcon, housePart } from './profile-assets.js';
import { formatWIB } from './freshness.js';
import { uiIcon, GAME_ICONS } from './ui-icons.js';

const number = value => value == null || value === '' || !Number.isFinite(Number(value))
    ? '—' : Number(value).toLocaleString();
const nameOf = value => {
    if (typeof value === 'string') return value;
    if (!value || typeof value !== 'object') return '';
    return value.name || value.en || value.language || Object.values(value).find(v => typeof v === 'string') || '';
};
const percent = (value, target) => target > 0 ? Math.max(0, Math.min(100, value / target * 100)) : 0;

export function filterMembers(members, { query = '', townHall = '', warPreference = '', profiles = {} } = {}) {
    const needle = query.trim().toLocaleLowerCase();
    return (members || []).filter(member => {
        const preference = String(profiles[member.tag]?.warPreference || '').toLowerCase();
        if (needle && !`${member.name || ''} ${member.tag || ''}`.toLocaleLowerCase().includes(needle)) return false;
        if (townHall && String(member.townHallLevel || '') !== String(townHall)) return false;
        if (warPreference === 'unknown' && preference) return false;
        if (warPreference && warPreference !== 'unknown' && preference !== warPreference) return false;
        return true;
    });
}

// The roster *is* a clan's member list, so the clan is known when app.js passes
// it; otherwise it is unknown, which is not the same as "Not in a clan" (B8).
export function memberProfileFallback(member, career = {}, clan = null) {
    if (!member) return null;
    const knownClan = member.clan || clan || null;
    return {
        ...career,
        ...member,
        tag: member.tag,
        name: member.name || career.name || 'Player',
        clan: knownClan,
        clanUnknown: !knownClan,
        profileArchiveAvailable: false,
    };
}

// points: undefined = fetch in flight, null = player_trends.json failed.
export function renderPlayerTrend(points, metric = 'trophies') {
    if (points === undefined) return '<div data-skeleton aria-busy="true" aria-label="Loading trend"><div class="sk sk-line"></div><div class="sk sk-line sk-short"></div></div>';
    if (points === null) return '<div class="empty-state" role="status"><strong>Data unavailable</strong>Could not load trend history. <button type="button" class="btn-reset" data-trend-retry>Retry</button></div>';
    const validPoints = (points || []).filter(point => point[metric] != null && point[metric] !== '' && Number.isFinite(Number(point[metric])));
    if (validPoints.length < 2) return '<p class="text-xs t-mute">Not enough archived snapshots for this trend.</p>';
    const values = validPoints.map(point => Number(point[metric]));
    const min = Math.min(...values), max = Math.max(...values), spread = max - min || 1;
    const coords = values.map((value, i) => `${(i / (values.length - 1) * 100).toFixed(2)},${(34 - (value - min) / spread * 28).toFixed(2)}`).join(' ');
    const firstDate = validPoints[0].date || 'unknown';
    const lastDate = validPoints.at(-1).date || 'unknown';
    const delta = values.at(-1) - values[0];
    return `<svg class="profile-history-chart" viewBox="0 0 100 40" role="img" aria-label="${esc(metric)} trend across ${values.length} archived snapshots from ${esc(firstDate)} to ${esc(lastDate)}, values ${number(values[0])} to ${number(values.at(-1))}"><polyline points="${coords}" fill="none" stroke="currentColor" stroke-width="1.8" vector-effect="non-scaling-stroke"/><text x="0" y="39" font-size="4" fill="currentColor">${number(min)}</text><text x="100" y="39" text-anchor="end" font-size="4" fill="currentColor">${number(max)}</text></svg><p class="text-xs t-mute">${values.length} valid snapshots · ${esc(firstDate)} to ${esc(lastDate)} · change ${delta > 0 ? '+' : ''}${number(delta)}</p>`;
}

// In-game profile shows at most 3 labels. Icons are local only; unmapped -> text chip.
export function labelChips(labels) {
    const list = (labels || []).filter(label => nameOf(label?.name)).slice(0, 3);
    if (!list.length) return '<p class="text-xs t-mute mb-3">No labels reported</p>';
    return `<ul class="pp-labels">${list.map(label => {
        const name = nameOf(label.name), src = playerLabelIcon(name);
        return src
            ? `<li class="pp-label-chip"><span class="pp-label-icon"><img src="${esc(src)}" alt="" width="32" height="32"></span><span class="pp-label-name">${esc(name)}</span></li>`
            : `<li class="pp-label-chip pp-label-text"><span class="pp-label-name">${esc(name)}</span></li>`;
    }).join('')}</ul>`;
}

const HOUSE_ORDER = ['ground', 'walls', 'roof', 'decoration'];
const PART_ACRONYMS = { Wwe: 'WWE', Lny: 'LNY', Ttrpg: 'TTRPG' };
// ClashPerk catalog names -> in-game wording. Raw name stays canonical in profile-assets.js.
export function displayPartName(name, type) {
    return String(name).split(' ').map(w =>
        PART_ACRONYMS[w] || (w === 'Deco' ? 'Decoration' : w === 'Foot' && type === 'walls' ? 'Walls' : w)).join(' ');
}
const HOUSE_TYPE = { ground: 'Ground', walls: 'Walls', roof: 'Roof', decoration: 'Decoration' };
// Anchor chain on a fixed 180px stage: walls stand on the ground centre, the
// roof eave sits on the walls' top face (+10 tuned by eye on the 11 wall/roof
// combos in the snapshot), decoration stands front-right.
// ponytail: per-type anchors tuned on the 25 parts in use; odd shapes may need per-id nudges.
function houseLayers(parts) {
    const g = parts.ground || { w: 140, h: 80 }, w = parts.walls || { w: 84, h: 88 };
    const gc = -g.h / 2, wb = gc + w.w / 4, wt = wb - w.h;
    const anchors = { ground: [0, 0], walls: [0, wb], roof: [0, wt + w.w / 2 + 10], decoration: [g.w * 0.26, -g.h * 0.16] };
    const placed = HOUSE_ORDER.filter(type => parts[type]).map(type => {
        const p = parts[type], [x, bottom] = anchors[type];
        // cx = opaque body centre (shadows skew the trimmed canvas); old manifests lack it.
        return { type, p, left: x - (p.cx ?? p.w / 2), top: bottom - p.h };
    });
    const minTop = Math.min(...placed.map(l => l.top)), height = Math.ceil(-minTop);
    return { height, layers: placed.map(l => ({ ...l, left: Math.round(90 + l.left), top: Math.round(l.top - minTop) })) };
}

export function houseMarkup(house) {
    const elements = (house?.elements || []).filter(Boolean);
    if (!elements.length) return '<p class="text-xs t-mute">No house elements reported</p>';
    const byType = {}, rows = [];
    for (const type of [...HOUSE_ORDER, ...elements.map(e => e.type).filter(t => !HOUSE_ORDER.includes(t))]) {
        const el = elements.find(e => e.type === type);
        if (!el) continue;
        const part = housePart(el.id);
        if (part && part.type === type && HOUSE_ORDER.includes(type)) byType[type] = part;
        rows.push({ type, label: HOUSE_TYPE[type] || type, raw: part?.name || '', name: part ? displayPartName(part.name, type) : `Part ${el.id}` });
    }
    const altOf = type => rows.find(r => r.type === type)?.name || `no ${type}`;
    const alt = `Player house: ${['roof', 'walls', 'ground', 'decoration'].map(altOf).join(', ')}`;
    const { height, layers } = Object.keys(byType).length ? houseLayers(byType) : { height: 0, layers: [] };
    const stage = layers.length
        ? `<div class="pp-house-stage" role="img" aria-label="${esc(alt)}" style="height:${height}px">${layers.map(l => `<img class="pp-house-layer pp-house-${l.type}" src="${esc(l.p.path)}" alt="" width="${l.p.w}" height="${l.p.h}" style="left:${l.left}px;top:${l.top}px">`).join('')}</div>`
        : '';
    return `<div class="pp-house">${stage}<ul class="pp-house-parts">${rows.map(r => `<li><span class="pp-house-type">${esc(r.label)}</span><span class="pp-house-name" title="${esc(r.name)}"${r.raw ? ` data-part-name="${esc(r.raw)}"` : ''}>${esc(r.name)}</span></li>`).join('')}</ul></div>`;
}

function panel(title, content, wide = false) {
    return `<section class="profile-panel pp-card${wide ? ' profile-wide' : ''}"><h3 class="pp-title">${title}</h3>${content}</section>`;
}

const PREFERENCE = { in: 'Opted in', out: 'Opted out' };
// leagueSeasonId is epoch seconds of the season start; show the UTC day.
const seasonDate = id => {
    const d = Number.isFinite(Number(id)) && Number(id) > 0 ? new Date(Number(id) * 1000) : null;
    return d ? d.toISOString().slice(0, 10) : (id ?? '—');
};

function metrics(profile) {
    const pref = String(profile.warPreference || '').toLowerCase();
    const bbLeague = nameOf(profile.builderBaseLeague?.name) || null;
    const rows = [
        ['Role', ROLES[profile.role] || profile.role], ['War preference', PREFERENCE[pref] || profile.warPreference || 'Not reported'],
        ['Trophies', profile.trophies], ['Best trophies', profile.bestTrophies],
        ['War stars', profile.warStars], ['Attack wins', profile.attackWins],
        ['Defense wins', profile.defenseWins], ['Builder Hall', profile.builderHallLevel ? `Level ${profile.builderHallLevel}` : null, getBHImage(profile.builderHallLevel)],
        ['Builder trophies', profile.builderBaseTrophies, GAME_ICONS.builderTrophy], ['Builder league', bbLeague, leagueIcon(bbLeague)],
        ['Capital contributed', profile.clanCapitalContributions, 'assets/fankit/resource/icon-cc-resource-capital-gold-big.webp'],
        ['Donated this season', profile.donations], ['Received this season', profile.donationsReceived],
    ];
    return `<dl class="grid grid-cols-2 gap-3">${rows.map(([label, value, icon]) => `<div><dt class="stat-label">${esc(label)}</dt><dd class="stat-value text-xs${icon ? ' pp-metric-art' : ''}">${icon ? `<img src="${esc(icon)}" alt="" width="28" height="28" loading="lazy" decoding="async">` : ''}${esc(typeof value === 'number' ? number(value) : value ?? '—')}</dd></div>`).join('')}</dl><p class="text-[10px] t-mute mt-3">Donation totals reset each League season.</p>`;
}

// In-game grouping. The API returns pets and siege machines inside `troops`,
// so they are split out by name; builder-base items go to their own group.
const PETS = new Set(['L.A.S.S.I', 'Electro Owl', 'Mighty Yak', 'Unicorn', 'Frosty', 'Diggy', 'Poison Lizard',
    'Phoenix', 'Spirit Fox', 'Angry Jelly', 'Sneezy', 'Greedy Raven']);
const SIEGES = new Set(['Wall Wrecker', 'Battle Blimp', 'Stone Slammer', 'Siege Barracks', 'Log Launcher',
    'Flame Flinger', 'Battle Drill', 'Troop Launcher']);
const SUPER = new Set(['Sneaky Goblin', 'Rocket Balloon', 'Inferno Dragon', 'Ice Hound']);
const isSuper = name => name.startsWith('Super ') || SUPER.has(name);

export function categoriseItems(profile = {}) {
    const home = item => (item.village || 'home') === 'home';
    const troops = Array.isArray(profile.troops) ? profile.troops : [];
    const heroes = Array.isArray(profile.heroes) ? profile.heroes : [];
    const name = item => nameOf(item.name);
    const homeTroops = troops.filter(home);
    return {
        heroes: heroes.filter(home),
        pets: homeTroops.filter(t => PETS.has(name(t))),
        troops: homeTroops.filter(t => !PETS.has(name(t)) && !SIEGES.has(name(t))),
        spells: (Array.isArray(profile.spells) ? profile.spells : []).filter(home),
        sieges: homeTroops.filter(t => SIEGES.has(name(t))),
        equipment: profile.heroEquipment?.length ? profile.heroEquipment : heroes.flatMap(hero => hero.equipment || []),
        builder: [...heroes, ...troops].filter(item => !home(item)),
    };
}

// One portrait tile per item, level badge bottom-left (gold at max level).
// No icon in the local pack: the tile shows the name instead of a broken <img>.
function tile(item) {
    const name = nameOf(item.name);
    const level = Number(item.level) || 0, max = Number(item.maxLevel) || 0;
    const src = COC_ITEM_IMAGES[name];
    const cls = ['pp-tile', max && level >= max ? 'pp-max' : '', isSuper(name) ? 'pp-super' : '', level ? '' : 'pp-locked'].filter(Boolean).join(' ');
    const label = `${name || 'Unknown item'}, level ${level}${max ? ` of ${max}` : ''}${level && level >= max && max ? ' (max)' : ''}${item.superTroopIsActive ? ', boost active' : ''}`;
    const art = src ? `<img class="item-icon" src="${esc(src)}" alt="" loading="lazy" decoding="async">` : `<span class="pp-noart" aria-hidden="true">${esc(name || '?')}</span>`;
    return `<li class="${cls}" title="${esc(label)}">${art}${level ? `<span class="pp-lvl" aria-hidden="true">${number(level)}</span>` : ''}<span class="sr-only">${esc(label)}</span></li>`;
}

function tiles(title, items) {
    const body = items.length ? `<ul class="pp-tiles" role="list">${items.map(tile).join('')}</ul>` : '<p class="pp-note">Not present in this snapshot.</p>';
    return `<section class="pp-group"><h3 class="pp-title">${title}</h3>${body}</section>`;
}

// ----- Achievements: in-game list (star arc, outlined title, check or bar) -----
// Game style groups thousands with a space; a no-break space keeps them on one line.
export const gameNumber = n => String(Math.trunc(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0');
const gameText = s => nameOf(s).replace(/\d{4,}/g, gameNumber);
const VILLAGES = [
    ['home', 'Home Village', 'assets/fankit/resource/bank-icon-gold.webp'],
    ['builderBase', 'Builder Base', 'assets/fankit/resource/icon-bb-resource-builder-gold.webp'],
    ['clanCapital', 'Clan Capital', 'assets/fankit/resource/icon-cc-resource-capital-gold-big.webp'],
];

// Fixed game order; an unknown village value is dropped from the tabs, not invented.
export function groupAchievements(items) {
    const list = Array.isArray(items) ? items : [];
    return VILLAGES.map(([village, label, icon]) => {
        const group = list.filter(a => (a.village || 'home') === village);
        return { village, label, icon, items: group,
            stars: group.reduce((s, a) => s + (Number(a.stars) || 0), 0),
            done: group.filter(a => Number(a.stars) === 3).length };
    }).filter(g => g.items.length);
}

// One shape + gradients per dialog; rows reference them with <use>.
const ACHV_DEFS = '<svg class="achv-defs" width="0" height="0" aria-hidden="true" focusable="false"><defs>'
    + '<radialGradient id="achv-gold" cx="45%" cy="35%" r="70%"><stop offset="0" stop-color="#FFE57A"/><stop offset="1" stop-color="#E8A92A"/></radialGradient>'
    + '<linearGradient id="achv-green" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8EDB3E"/><stop offset="1" stop-color="#3E9A1A"/></linearGradient>'
    + '<symbol id="achv-star-shape" viewBox="0 0 24 24"><path d="M12 1.9l3.05 6.4 7.05.95-5.15 4.85 1.3 7L12 17.7l-6.25 3.4 1.3-7L1.9 9.25l7.05-.95z" stroke-width="1.7" stroke-linejoin="round"/>'
    + '<ellipse cx="9.6" cy="8.4" rx="2.6" ry="1.5" transform="rotate(-28 9.6 8.4)" fill="currentColor" stroke="none"/></symbol>'
    + '</defs></svg>';
const star = earned => `<svg class="achv-star ${earned ? 'is-earned' : 'is-empty'}" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><use href="#achv-star-shape"/></svg>`;
const CHECK = '<svg class="achv-check" viewBox="0 0 24 24" role="img" aria-label="Completed"><path d="M3.5 12.5l5.5 5.5L20.5 5.5" fill="none" stroke="#1F4F0C" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M3.5 12.5l5.5 5.5L20.5 5.5" fill="none" stroke="url(#achv-green)" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';

function achievementRow(item) {
    const name = nameOf(item.name) || 'Achievement';
    const stars = Math.max(0, Math.min(3, Number(item.stars) || 0));
    const value = Number(item.value) || 0, target = Number(item.target) || 0;
    const shown = Math.min(Math.max(value, 0), target);
    const done = stars === 3;
    const info = gameText(item.completionInfo);
    const right = done ? CHECK : target ? `<div class="achv-progress"><span class="achv-bar" role="progressbar" aria-valuemin="0" aria-valuenow="${shown}" aria-valuemax="${target}" aria-valuetext="${esc(gameNumber(value))} of ${esc(gameNumber(target))}" aria-label="${esc(name)} progress"><span style="width:${percent(value, target).toFixed(1)}%"></span><span class="achv-count" aria-hidden="true">${esc(gameNumber(value))} / ${esc(gameNumber(target))}</span></span></div>` : '';
    return `<li class="achv-row${done ? ' is-done' : ''}" data-achv-name="${esc(name)}" data-value="${value}" data-target="${target}"><span class="achv-stars">${[0, 1, 2].map(i => star(i < stars)).join('')}<span class="sr-only">${stars} of 3 stars</span></span><div class="achv-main"><h5 class="achv-title">${esc(name)}</h5><p class="achv-info">${esc(gameText(item.info))}</p></div><div class="achv-side">${info ? `<p class="achv-done-info">${esc(info)}</p>` : ''}${right}</div></li>`;
}

export function achievementsMarkup(items) {
    const groups = groupAchievements(items);
    if (!groups.length) return '<p class="text-xs t-mute">Not present in this snapshot.</p>';
    const tabs = groups.map((g, i) => `<button type="button" class="achv-tab" role="tab" aria-selected="${i === 0}" aria-controls="achv-panel-${g.village}" id="achv-tab-${g.village}" tabindex="${i === 0 ? 0 : -1}" data-achv-tab><img src="${esc(g.icon)}" alt="" width="24" height="24"><span class="achv-tab-name">${esc(g.label)}</span><span class="achv-tab-count">${g.stars}★ · ${g.done}/${g.items.length}</span></button>`).join('');
    const panels = groups.map((g, i) => `<div class="achv-panel" role="tabpanel" id="achv-panel-${g.village}" aria-labelledby="achv-tab-${g.village}" tabindex="0"${i ? ' hidden' : ''}><h4 class="achv-head"><img src="${esc(g.icon)}" alt="" width="22" height="22">${esc(g.label)} Achievements</h4><ul class="achv-list" role="list">${g.items.map(achievementRow).join('')}</ul></div>`).join('');
    return `<div class="achv">${ACHV_DEFS}<div class="achv-tabs" role="tablist" aria-label="Achievements by village">${tabs}</div>${panels}</div>`;
}
const achievements = achievementsMarkup;

// Tab behaviour (WAI-ARIA tabs, automatic activation) for both tab rows in the
// dialog: the section tabs in the bar ([data-pp-tab]) and the achievements
// village tabs ([data-achv-tab]). Delegated once on the document because the
// dialog body is re-rendered with innerHTML on every open.
const TAB_SEL = '[data-achv-tab], [data-pp-tab]';
function selectAchvTab(tab, focus) {
    const list = tab.closest('[role="tablist"]');
    const scope = tab.closest('#playerProfileDialog') || list.parentElement;
    for (const t of list.querySelectorAll('[role="tab"]')) {
        const on = t === tab;
        t.setAttribute('aria-selected', String(on));
        t.tabIndex = on ? 0 : -1;
        scope.querySelector(`#${t.getAttribute('aria-controls')}`)?.toggleAttribute('hidden', !on);
    }
    if (focus) tab.focus();
}
if (typeof document !== 'undefined' && typeof document.addEventListener === 'function' && typeof Element !== 'undefined') {
    document.addEventListener('click', e => {
        const tab = e.target instanceof Element && e.target.closest(TAB_SEL);
        if (tab) selectAchvTab(tab, false);
    });
    document.addEventListener('keydown', e => {
        const tab = e.target instanceof Element && e.target.closest(TAB_SEL);
        if (!tab) return;
        const tabs = [...tab.parentElement.querySelectorAll('[role="tab"]')];
        const i = tabs.indexOf(tab);
        const next = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
        if (next === undefined) return;
        e.preventDefault();
        selectAchvTab(tabs[(next + tabs.length) % tabs.length], true);
    });
}

function battleLog(entries, available, stale = false) {
    if (!Array.isArray(entries) || !entries.length) {
        const reason = available === false ? 'The API did not provide this log during the latest sync.' : 'No battle-log snapshot is archived.';
        return `<p class="text-xs t-mute">${reason}</p>`;
    }
    const staleNote = stale ? '<p class="text-xs pp-warn mb-2">Showing the last successful battle-log snapshot.</p>' : '';
    return `${staleNote}<div class="profile-table-wrap"><table class="profile-table"><thead><tr><th>Mode</th><th>Side</th><th>Stars</th><th>Destruction</th><th>Opponent</th></tr></thead><tbody>${entries.slice(0, 20).map(b => `<tr><td>${esc(b.battleType || '—')}</td><td><span class="pp-side">${uiIcon(b.attack ? 'sword' : 'defense', 18)}${b.attack ? 'Attack' : 'Defense'}</span></td><td>${number(b.stars)}</td><td>${b.destructionPercentage == null ? '—' : `${number(b.destructionPercentage)}%`}</td><td>${esc(b.opponentName || b.opponentPlayerTag || '—')}</td></tr>`).join('')}</tbody></table></div>`;
}

function leagueHistory(entries, available, stale = false) {
    if (!Array.isArray(entries) || !entries.length) {
        const reason = available === false ? 'The API did not provide this history during the latest sync.' : 'No ranked-history snapshot is archived.';
        return `<p class="text-xs t-mute">${reason}</p>`;
    }
    const staleNote = stale ? '<p class="text-xs pp-warn mb-2">Showing the last successful ranked-history snapshot.</p>' : '';
    return `${staleNote}<div class="profile-table-wrap"><table class="profile-table"><thead><tr><th>Season</th><th>Trophies</th><th>Rank</th><th>Attack</th><th>Defense</th><th>Stars</th></tr></thead><tbody>${entries.map(row => `<tr><td>${esc(seasonDate(row.leagueSeasonId))}</td><td>${number(row.leagueTrophies)}</td><td>${number(row.placement)}</td><td>${number(row.attackWins)}W · ${number(row.attackLosses)}L</td><td>${number(row.defenseWins)}W · ${number(row.defenseLosses)}L</td><td>${number(row.attackStars)} / ${number(row.defenseStars)}</td></tr>`).join('')}</tbody></table></div>`;
}

function limitedProfile(profile, trend) {
    const trendMetrics = ['trophies', 'donations', 'warStars', 'clanCapitalContributions'];
    const trendView = `<label class="stat-label">Metric<select data-trend-metric class="control-base mt-1">${trendMetrics.map(metric => `<option value="${metric}">${metric === 'clanCapitalContributions' ? 'Capital contribution' : metric === 'warStars' ? 'War stars' : metric[0].toUpperCase() + metric.slice(1)}</option>`).join('')}</select></label><div data-profile-trend>${renderPlayerTrend(trend)}</div>`;
    return `<p class="text-xs t-mute mb-3">Detailed player profile was not archived. Showing only current roster and saved career fields.</p><div class="profile-grid">${panel('Available roster and career data', metrics(profile), true)}${panel('Archived trends', trendView, true)}</div><p class="text-xs t-mute mt-3">Heroes, troops, achievements and battle logs are unavailable for this snapshot.</p>`;
}

const ROLES = { leader: 'Leader', coLeader: 'Co-leader', admin: 'Elder', member: 'Member' };
// Dialog tabs, in order. The header plate stays visible above every tab.
const PP_TABS = [['profile', 'Profile'], ['achievements', 'Achievements'], ['battles', 'Battles'], ['trends', 'Trends']];
const ppPanel = (id, body, i) => `<div class="pp-panel" role="tabpanel" id="pp-panel-${id}" aria-labelledby="pp-tab-${id}" tabindex="0"${i ? ' hidden' : ''}>${body}</div>`;
const pill = (value, extra = '') => `<span class="pp-pill${extra}">${esc(number(value))}</span>`;

// Header plate modelled on the in-game "My Profile" screen: identity | clan +
// war stars | league, then the donation strip. Only fields the API returns;
// the game's league placement ("4th Place") is not in the data, so trophies
// and best trophies stand in for it.
function header(profile, playerName, lastSync) {
    const league = nameOf(profile.leagueTier?.name) || nameOf(profile.league?.name) || 'Unranked';
    const leagueSrc = leagueIcon(league);
    const role = ROLES[profile.role] || profile.role || '';
    const clan = profile.clan || null;
    // Only this clan's badge is stored locally; other clans stay text-only.
    const clanBadge = clan && clan.tag === CLAN_TAG && CLAN_BADGE ? `<img class="pp-clan-badge" src="${esc(CLAN_BADGE)}" alt="" width="40" height="40">` : '';
    const xp = profile.expLevel != null ? `<span class="pp-xp" aria-label="Experience level ${esc(profile.expLevel)}"><img src="assets/xp/xp-badge.webp" alt="" width="64" height="67" decoding="async"><span aria-hidden="true">${esc(number(profile.expLevel))}</span></span>` : '';
    const close = '<button type="button" class="pp-close" data-profile-close aria-label="Close player profile"><span aria-hidden="true">×</span></button>';
    const tabs = `<div class="pp-tabs" role="tablist" aria-label="Player profile sections">${PP_TABS.map(([id, label], i) => `<button type="button" role="tab" class="pp-tab" id="pp-tab-${id}" aria-controls="pp-panel-${id}" aria-selected="${i === 0}" tabindex="${i === 0 ? 0 : -1}" data-pp-tab>${label}</button>`).join('')}</div>`;
    return `<div class="pp-bar"><span class="pp-bar-title sr-only">Player Profile</span>${tabs}<span class="pp-sync">Synced ${esc(lastSync)}</span>${close}</div>
<header class="pp-head">
<div class="pp-plate">
<div class="pp-col pp-id">${xp}<div class="pp-id-text"><h2 id="playerProfileTitle" class="pp-name">${esc(playerName)}</h2><p class="pp-tag">${esc(profile.tag || '')}</p>${role ? `<p class="pp-role">${esc(role)}</p>` : ''}</div></div>
<div class="pp-col pp-clan">${clan ? `<p class="pp-clan-name">${clanBadge}<span>${esc(nameOf(clan.name))}</span></p>${clan.clanLevel ? `<p class="pp-sub">Clan level ${esc(number(clan.clanLevel))}</p>` : ''}` : profile.clanUnknown ? '<p class="pp-sub">—</p>' : '<p class="pp-sub">Not in a clan</p>'}<p class="pp-label">War Stars Won:</p><span class="pp-stars">${uiIcon('warStars', 32, 'ui-icon pp-star-icon')}${pill(profile.warStars)}</span></div>
<div class="pp-col pp-league">
<div class="pp-sub-panel pp-sub-lit">${leagueSrc ? `<img class="pp-league-icon" src="${esc(leagueSrc)}" alt="" width="56" height="56">` : ''}<div><p class="pp-label">Current League:</p><p class="pp-value">${esc(league)}</p><p class="pp-sub pp-trophy-line">${uiIcon('trophy', 20)}${esc(number(profile.trophies))} trophies</p></div></div>
<div class="pp-sub-panel pp-sub-deep"><div><p class="pp-label">All-time best:</p><p class="pp-value pp-trophy-line">${uiIcon('trophy', 20)}${esc(number(profile.bestTrophies))} trophies</p></div></div>
</div>
</div>
<div class="pp-strip"><p>${uiIcon('donated', 24, 'ui-icon pp-strip-icon')}<span class="pp-label">Troops donated:</span>${pill(profile.donations, ' pp-pill-deep')}</p><p>${uiIcon('received', 24, 'ui-icon pp-strip-icon')}<span class="pp-label">Troops received:</span>${pill(profile.donationsReceived, ' pp-pill-deep')}</p></div>
</header>`;
}

export function renderPlayerProfile(profile, { trend, fetchedAt = '' } = {}) {
    if (!profile) return '<div class="p-6"><p role="status">Player profile is not available in the roster or archive.</p><button type="button" class="member-profile-trigger mt-3" data-profile-close>Close</button></div>';
    const playerName = nameOf(profile.name) || 'Player';
    const parsedSync = fetchedAt ? new Date(fetchedAt) : null;
    const lastSync = parsedSync && !Number.isNaN(parsedSync.valueOf()) ? formatWIB(parsedSync) : 'Unknown';
    const head = header(profile, playerName, lastSync);
    if (profile.profileArchiveAvailable === false) return `<div class="player-profile-content">${head}<div class="pp-body">${limitedProfile(profile, trend)}</div></div>`;
    const legend = profile.legendStatistics || {};
    const legendContent = legend.currentSeason || legend.bestSeason || legend.legendTrophies
        ? `<dl class="grid grid-cols-2 gap-3">${[['Current season trophies', legend.currentSeason?.trophies], ['Current season rank', legend.currentSeason?.rank], ['Best season trophies', legend.bestSeason?.trophies], ['Best season rank', legend.bestSeason?.rank], ['Legend trophies', legend.legendTrophies], ['Previous season trophies', legend.previousSeason?.trophies]].map(([label, value]) => `<div><dt class="stat-label">${esc(label)}</dt><dd class="stat-value text-xs">${esc(number(value))}</dd></div>`).join('')}</dl>`
        : '<p class="text-xs t-mute">Legend League statistics not reported.</p>';
    const trendOptions = ['trophies', 'donations', 'warStars', 'clanCapitalContributions'];
    const c = categoriseItems(profile);
    const th = profile.townHallLevel ? `<figure class="pp-th"><img src="${esc(getTHImage(profile.townHallLevel))}" alt="" width="140" height="140"><figcaption>Town Hall ${esc(profile.townHallLevel)}${profile.townHallWeaponLevel ? ` · Weapon ${esc(profile.townHallWeaponLevel)}` : ''}</figcaption></figure>` : '';
    const army = `<div class="pp-army"><div class="pp-army-side">${th}${tiles('Heroes', c.heroes)}${tiles('Pets', c.pets)}</div><div class="pp-army-main">${tiles('Troops', c.troops)}${tiles('Spells', c.spells)}${tiles('Siege Machines', c.sieges)}</div></div>`;
    const extra = `<div class="pp-army pp-army-bb">${tiles('Hero Equipment', c.equipment)}</div>${c.builder.length ? `<div class="pp-army pp-army-bb">${tiles('Builder Base', c.builder)}</div>` : ''}`;
    const trendPanel = panel('Archived trends', `<label class="stat-label">Metric<select data-trend-metric class="control-base mt-1">${trendOptions.map(field => `<option value="${field}">${field === 'clanCapitalContributions' ? 'Capital contribution' : field === 'warStars' ? 'War stars' : field[0].toUpperCase() + field.slice(1)}</option>`).join('')}</select></label><div data-profile-trend>${renderPlayerTrend(trend)}</div>`, true);
    const bodies = {
        profile: `${army}${extra}<div class="profile-grid">${panel('Career and status', metrics(profile))}${panel('Legend League', legendContent)}${panel('Labels and Player House', `${labelChips(profile.labels)}${houseMarkup(profile.playerHouse)}`, true)}</div>`,
        achievements: `<div class="profile-grid">${panel('Achievements', achievements(profile.achievements), true)}</div>`,
        battles: `<div class="profile-grid">${panel('Recent battles', battleLog(profile.battleLog, profile.battleLogAvailable, profile.battleLogStale), true)}${panel('Ranked league history', leagueHistory(profile.leagueHistory, profile.leagueHistoryAvailable, profile.leagueHistoryStale), true)}</div>`,
        trends: `<div class="profile-grid">${trendPanel}</div>`,
    };
    return `<div class="player-profile-content">${head}<div class="pp-body">${PP_TABS.map(([id], i) => ppPanel(id, bodies[id], i)).join('')}</div></div>`;
}
