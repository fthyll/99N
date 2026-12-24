// Card Studio (P16, clan-only since P19): pure clan card data, the known option lists and deep-link
// state. No DOM here; js/card-render.js turns the data into draw ops.
import { getCapitalHallImage } from './constants.js';
import { warLeagueIcon, capitalLeagueIcon } from './league-icons.js';
import { CLAN_TAG, CLAN_BADGE_LARGE } from './clan-assets.js';
import { GAME_ICONS } from './ui-icons.js';
import { LOADING_SCREENS } from './loading-screens.js';
import { CARD_PALETTES } from './card-palettes.js';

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
// tokens vary plates, frame, accent and which side the art sits on (heroSide).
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
    // P20 presets: palettes named after game themes, all original token sets.
    D('legend', 'Legend', { heroSide: 'left', frame: '#b98cff', frameW: 12, plate: 'rgba(36,14,64,0.88)', plateStroke: '#d9b8ff', accent: '#ffd66b', stroke: '#14061f', scrim: 'rgba(24,8,44,0.84)', barBg: 'rgba(0,0,0,0.45)', bar: '#c9a2ff' }),
    D('builder-base', 'Builder Base', { frame: '#3fb8b0', plate: 'rgba(14,48,52,0.86)', plateStroke: '#7fe0d6', accent: '#9ff5e9', stroke: '#06201f', scrim: 'rgba(6,30,32,0.82)', barBg: 'rgba(0,0,0,0.40)', bar: '#5fd8cc' }),
    D('capital', 'Clan Capital', { frame: '#d8dde8', frameW: 12, plate: 'rgba(44,48,62,0.88)', plateStroke: '#d8dde8', accent: '#ffffff', stroke: '#10121a', scrim: 'rgba(22,24,34,0.82)', barBg: 'rgba(255,255,255,0.16)', bar: '#d8dde8' }),
    D('electro', 'Electro', { heroSide: 'left', frame: '#ffe23e', radius: 10, plate: 'rgba(30,16,66,0.88)', plateStroke: '#9a7bff', accent: '#fff36b', stroke: '#08041c', scrim: 'rgba(18,8,44,0.85)', barBg: 'rgba(255,255,255,0.14)', bar: '#ffe23e' }),
    D('lava', 'Lava', { frame: '#ff4d1f', frameW: 12, plate: 'rgba(36,10,6,0.90)', plateStroke: '#ff8a3d', accent: '#ff7a3a', stroke: '#140302', scrim: 'rgba(28,6,2,0.86)', barBg: 'rgba(0,0,0,0.50)', bar: '#ff6a2a' }),
    D('jungle', 'Jungle', { heroSide: 'left', frame: '#7cc443', plate: 'rgba(18,44,16,0.86)', plateStroke: '#b6e27a', accent: '#e6ff9a', stroke: '#071a05', scrim: 'rgba(10,30,8,0.82)', barBg: 'rgba(0,0,0,0.42)', bar: '#9ad85a' }),
    D('pekka', 'P.E.K.K.A', { frame: '#8fa3c4', frameW: 14, radius: 6, plate: 'rgba(26,32,46,0.90)', plateStroke: '#c2d0e8', accent: '#8ff0ff', stroke: '#080b12', scrim: 'rgba(14,18,28,0.86)', barBg: 'rgba(255,255,255,0.14)', bar: '#8fa3c4' }),
    D('spooky', 'Spooky', { heroSide: 'left', frame: '#ff8a1f', plate: 'rgba(20,12,28,0.90)', plateStroke: '#9bff5a', accent: '#ffb347', stroke: '#07040a', scrim: 'rgba(14,6,20,0.86)', barBg: 'rgba(0,0,0,0.50)', bar: '#9bff5a' }),
    D('clashmas', 'Clashmas', { frame: '#e8f4ff', frameW: 12, plate: 'rgba(120,16,24,0.86)', plateStroke: '#e8f4ff', accent: '#9bf08a', stroke: '#2a0408', scrim: 'rgba(60,6,12,0.80)', barBg: 'rgba(0,0,0,0.40)', bar: '#e8f4ff' }),
    D('sakura', 'Sakura', { frame: '#ffb3cf', radius: 22, plate: 'rgba(84,22,52,0.84)', plateStroke: '#ffd3e3', accent: '#ffe3ee', stroke: '#2a0618', scrim: 'rgba(56,12,34,0.78)', barBg: 'rgba(255,255,255,0.18)', bar: '#ff9cc2' }),
    D('desert', 'Desert', { heroSide: 'left', frame: '#e3b866', plate: 'rgba(58,36,14,0.90)', plateStroke: '#f4d79a', accent: '#fff0c2', stroke: '#1e1004', scrim: 'rgba(44,26,8,0.84)', barBg: 'rgba(0,0,0,0.45)', bar: '#f0c674' }),
    D('pirate', 'Pirate Cove', { frame: '#2fb3c9', frameW: 12, radius: 12, plate: 'rgba(10,44,58,0.88)', plateStroke: '#e0b36a', accent: '#ffd66b', stroke: '#03161e', scrim: 'rgba(4,28,38,0.84)', barBg: 'rgba(0,0,0,0.42)', bar: '#e0b36a' }),
    // Colours derived from the chosen background (resolveDesign); tokens filled per bg.
    D('match', 'Match Background', { match: true }),
];

const num = v => Number.isFinite(Number(v)) ? Number(v) : 0;
// "Silver League II" -> "Silver II": tile width fits ~10 glyphs.
const shortLeague = n => String(n || 'Unranked').replace(/ League\b/, '');

/** Clan snapshot (data/clan_stats/members_*.json) -> card data. */
export function clanCard(c = {}) {
    const hall = num(c.clanCapital?.capitalHallLevel);
    const tile = (key, label, value, icon) => ({ key, label, value: String(value), icon: icon || null });
    return {
        name: String(c.name ?? ''), tag: String(c.tag ?? ''), level: num(c.clanLevel),
        // One line on the card: newlines collapse, the renderer ellipsises past the plate.
        description: String(c.description ?? '').replace(/\s+/g, ' ').trim(),
        members: num(c.members ?? c.memberList?.length),
        badgeLarge: c.tag === CLAN_TAG ? CLAN_BADGE_LARGE : null,
        points: num(c.clanPoints),
        tiles: [
            tile('war', 'War W-L-D', `${num(c.warWins)}-${num(c.warLosses)}-${num(c.warTies)}`, GAME_ICONS.clanWar),
            tile('warLeague', 'War League', shortLeague(c.warLeague?.name), warLeagueIcon(c.warLeague?.name)),
            tile('capitalLeague', 'Capital League', shortLeague(c.capitalLeague?.name), capitalLeagueIcon(c.capitalLeague?.name)),
            tile('capitalHall', 'Capital Hall', hall ? `Lv ${hall}` : '-', getCapitalHallImage(hall)),
        ],
    };
}

// Gradient backgrounds have no image to sample: their hue is fixed here.
const GRADIENT_HUE = { 'grad-dusk': [262, 35], 'grad-forest': [135, 45], 'grad-oak': [30, 50] };
const hsl = (h, s, l, a = 1) => `hsla(${h}, ${s}%, ${l}%, ${a})`;

/** Design tokens for an id; 'match' builds them from the background's dominant hue. */
export function resolveDesign(id, bg) {
    const d = DESIGNS.find(x => x.id === id) || DESIGNS[0];
    if (!d.match) return d;
    const [h, sat] = CARD_PALETTES[bg] || GRADIENT_HUE[bg] || [35, 30];
    const s = Math.max(35, Math.min(70, sat));   // keep plates tinted but never neon
    return { ...d, heroSide: h >= 180 ? 'left' : 'right',
        frame: hsl(h, s, 58), plate: hsl(h, s, 16, 0.86), plateStroke: hsl(h, s, 66), accent: hsl(h, 95, 78),
        stroke: hsl(h, s, 8), scrim: hsl(h, s, 10, 0.80), barBg: 'rgba(0,0,0,0.45)', bar: hsl(h, 90, 70) };
}

// ---- state: deep links + localStorage share one validator ----
const KEYS = ['design', 'bg'];
const lists = () => ({ design: DESIGNS.map(d => d.id), bg: cardBackgrounds().map(b => b.id) });

/** Keeps only string values that are in a known list; everything else is dropped. */
export function validateState(raw) {
    if (!raw || typeof raw !== 'object') return {};
    const allowed = lists();
    const out = {};
    for (const k of KEYS) if (typeof raw[k] === 'string' && allowed[k].includes(raw[k])) out[k] = raw[k];
    return out;
}

export function parseCardQuery(query) {
    const params = new URLSearchParams(String(query || '').replace(/^\?/, ''));
    return validateState(Object.fromEntries(KEYS.filter(k => params.has(k)).map(k => [k, params.get(k)])));
}

export function cardQuery(state) {
    const params = new URLSearchParams();
    for (const k of KEYS) if (state[k]) params.set(k, state[k]);
    return params.toString();
}

export const defaultState = () => ({ design: 'wood-plaque', bg: 'town-hall-19' });

const slug = s => String(s || '').replace(/[^A-Za-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '');
export function cardFilename(name, tag) {
    return `99N-${slug(name) || slug(tag) || 'clan'}-clan.png`;
}
