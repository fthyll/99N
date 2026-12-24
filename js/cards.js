// Card Studio (P16): pure card data, the known option lists and deep-link
// state. No DOM here; js/card-render.js turns the data into draw ops.
import { roleMap, getTHImage } from './constants.js';
import { COC_ITEM_IMAGES } from './coc-assets.js';
import { leagueIcon } from './league-icons.js';
import { CLAN_TAG, CLAN_BADGE } from './clan-assets.js';
import { UI_ICONS } from './ui-icons.js';
import { LOADING_SCREENS } from './loading-screens.js';
import { categoriseItems } from './player-profile.js';

export const CARD_TYPES = ['profile', 'progress'];
export const DEFAULT_PLAYER = '#9090VYJLJ';

// Fan Kit hero renders (assets/card-heroes/manifest.json). Ids are the base
// hero; names are the skin the render actually shows.
export const CARD_HEROES = [
    { id: 'barbarian-king', name: 'Barbarian King', file: 'assets/card-heroes/barbarian-king.webp' },
    { id: 'archer-queen', name: 'Royal Enchantress', file: 'assets/card-heroes/archer-queen.webp' },
    { id: 'grand-warden', name: 'Grand Warden (Lunar New Year)', file: 'assets/card-heroes/grand-warden.webp' },
    { id: 'royal-champion', name: 'Tempest Champion', file: 'assets/card-heroes/royal-champion.webp' },
    { id: 'minion-prince', name: 'Lich Prince', file: 'assets/card-heroes/minion-prince.webp' },
    { id: 'dragon-duke', name: 'Drakan Duke', file: 'assets/card-heroes/dragon-duke.webp' },
    { id: 'league-prince', name: 'League Prince', file: 'assets/card-heroes/league-prince.webp' },
    { id: 'none', name: 'None', file: null },
];

const GRADIENTS = [
    { id: 'grad-dusk', name: 'Dusk (gradient)', gradient: [[0, '#1d2b4f'], [0.55, '#4a3a6b'], [1, '#e08a4b']] },
    { id: 'grad-forest', name: 'Forest (gradient)', gradient: [[0, '#0f2e1d'], [0.6, '#2f6b3a'], [1, '#a8c25a']] },
    { id: 'grad-oak', name: 'Oak (gradient)', gradient: [[0, '#2a1d12'], [0.6, '#5b3a1e'], [1, '#c48a3a']] },
];

/** Loading screens (Overview banner set) plus plain gradients. */
export function cardBackgrounds() {
    return [...LOADING_SCREENS.map(({ id, name, file, year }) => ({ id, name, file, year })), ...GRADIENTS];
}

// Original design token sets. Text is always white with a dark stroke; the
// tokens vary plates, frame, accent and which side the hero stands on.
const D = (id, name, t) => ({ id, name, heroSide: 'right', frameW: 10, radius: 18, ...t });
export const DESIGNS = [
    D('wood-plaque', 'Wood Plaque', { frame: '#c48a3a', plate: 'rgba(74,46,22,0.88)', plateStroke: '#e0b36a', accent: '#ffd66b', stroke: '#2a1a0c', scrim: 'rgba(30,18,8,0.80)', barBg: 'rgba(0,0,0,0.45)', bar: '#ffd66b' }),
    D('night-raid', 'Night Raid', { heroSide: 'left', frame: '#4b5d8f', plate: 'rgba(16,24,44,0.86)', plateStroke: '#6f86c4', accent: '#8fd3ff', stroke: '#0b1020', scrim: 'rgba(8,12,28,0.85)', barBg: 'rgba(255,255,255,0.15)', bar: '#8fd3ff' }),
    D('royal-gold', 'Royal Gold', { frame: '#ffd34d', frameW: 14, plate: 'rgba(58,40,6,0.86)', plateStroke: '#ffd34d', accent: '#ffe27a', stroke: '#3a2604', scrim: 'rgba(40,26,2,0.80)', barBg: 'rgba(0,0,0,0.45)', bar: '#ffd34d' }),
    D('frost', 'Frost', { frame: '#bfe8ff', plate: 'rgba(24,72,104,0.82)', plateStroke: '#bfe8ff', accent: '#e6f7ff', stroke: '#0c2a40', scrim: 'rgba(10,40,64,0.78)', barBg: 'rgba(255,255,255,0.18)', bar: '#9fe0ff' }),
    D('ember', 'Ember', { heroSide: 'left', frame: '#ff7a2f', plate: 'rgba(72,18,8,0.86)', plateStroke: '#ff9a4f', accent: '#ffb347', stroke: '#2a0804', scrim: 'rgba(48,10,2,0.82)', barBg: 'rgba(0,0,0,0.45)', bar: '#ff8a3d' }),
    D('parchment', 'Parchment', { frame: '#8a6a3c', plate: 'rgba(150,118,72,0.90)', plateStroke: '#eeeade', accent: '#fff3c4', stroke: '#392f24', scrim: 'rgba(57,47,36,0.70)', barBg: 'rgba(57,47,36,0.55)', bar: '#eeeade' }),
    D('arena', 'Arena', { heroSide: 'left', frame: '#e23b3b', frameW: 12, radius: 8, plate: 'rgba(60,12,12,0.86)', plateStroke: '#ff6b6b', accent: '#ffffff', stroke: '#1a0404', scrim: 'rgba(40,6,6,0.82)', barBg: 'rgba(0,0,0,0.45)', bar: '#ff5252' }),
    D('minimal', 'Minimal', { frame: null, frameW: 0, radius: 6, plate: 'rgba(0,0,0,0.50)', plateStroke: null, accent: '#ffffff', stroke: '#000000', scrim: 'rgba(0,0,0,0.65)', barBg: 'rgba(255,255,255,0.20)', bar: '#ffffff' }),
];

const STAT_ICONS = { bestTrophies: UI_ICONS.trophy, warStars: UI_ICONS.warStars, donations: UI_ICONS.donated, expLevel: 'assets/xp/xp-badge.webp' };
const num = v => Number.isFinite(Number(v)) ? Number(v) : 0;

export function profileCard(p = {}) {
    const leagueName = p.leagueTier?.name || p.league?.name || 'Unranked';
    const stat = (key, label) => ({ key, label, value: num(p[key]), icon: STAT_ICONS[key] });
    return {
        type: 'profile', name: String(p.name ?? ''), tag: String(p.tag ?? ''), role: roleMap[p.role] || '',
        clan: p.clan ? { name: String(p.clan.name ?? ''), badge: p.clan.tag === CLAN_TAG ? CLAN_BADGE : null } : null,
        th: { level: num(p.townHallLevel), img: p.townHallLevel ? getTHImage(num(p.townHallLevel)) : null },
        trophies: num(p.trophies),
        league: { name: leagueName, icon: leagueIcon(leagueName) },
        stats: [stat('bestTrophies', 'Best'), stat('warStars', 'War Stars'), stat('donations', 'Donated'), stat('expLevel', 'XP Level')],
    };
}

const SUPER = new Set(['Sneaky Goblin', 'Rocket Balloon', 'Inferno Dragon', 'Ice Hound']);
const pct = items => {
    const max = items.reduce((s, i) => s + num(i.maxLevel), 0);
    return max > 0 ? Math.round(items.reduce((s, i) => s + Math.min(num(i.level), num(i.maxLevel)), 0) / max * 100) : 0;
};

export function progressCard(p = {}) {
    const g = categoriseItems(p);
    const troops = g.troops.filter(t => !String(t.name).startsWith('Super ') && !SUPER.has(t.name));
    const base = profileCard(p);
    return {
        type: 'progress', name: base.name, tag: base.tag, role: base.role, clan: base.clan, th: base.th,
        heroes: g.heroes.map(h => ({ name: String(h.name), level: num(h.level), max: num(h.maxLevel), icon: COC_ITEM_IMAGES[h.name] || null })),
        groups: [{ key: 'heroes', label: 'Heroes', pct: pct(g.heroes) }, { key: 'troops', label: 'Troops', pct: pct(troops) },
            { key: 'spells', label: 'Spells', pct: pct(g.spells) }],
    };
}

// ---- state: deep links + localStorage share one validator ----
const KEYS = ['player', 'type', 'design', 'hero', 'bg'];
const lists = () => ({ type: CARD_TYPES, design: DESIGNS.map(d => d.id), hero: CARD_HEROES.map(h => h.id), bg: cardBackgrounds().map(b => b.id) });

/** Keeps only string values that are in a known list; everything else is dropped. */
export function validateState(raw, known = {}) {
    if (!raw || typeof raw !== 'object') return {};
    const allowed = { ...lists(), player: known.players || [] };
    const out = {};
    for (const k of KEYS) if (typeof raw[k] === 'string' && allowed[k].includes(raw[k])) out[k] = raw[k];
    return out;
}

export function parseCardQuery(query, known) {
    const params = new URLSearchParams(String(query || '').replace(/^\?/, ''));
    return validateState(Object.fromEntries(KEYS.filter(k => params.has(k)).map(k => [k, params.get(k)])), known);
}

export function cardQuery(state) {
    const params = new URLSearchParams();
    for (const k of KEYS) if (state[k]) params.set(k, state[k]);
    return params.toString();
}

export function defaultState(known = {}) {
    const players = known.players || [];
    return { player: players.includes(DEFAULT_PLAYER) ? DEFAULT_PLAYER : (players[0] || ''), type: 'profile', design: 'wood-plaque', hero: 'barbarian-king', bg: 'town-hall-19' };
}

const slug = s => String(s || '').replace(/[^A-Za-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '');
export function cardFilename(name, tag, type) {
    const who = slug(name) || slug(tag) || 'player';
    return `99N-${who}-${CARD_TYPES.includes(type) ? type : 'profile'}.png`;
}
