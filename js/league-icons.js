// League name -> local Supercell Fan Kit icon (assets/fankit/league).
// The Fan Kit ships ONE emblem per family; its _1/_2 files are the same art at
// two sizes (measured alpha bbox), not tiers I/II/III. So the roman numeral is
// ignored and the larger-art file is used. Unknown/Unranked -> null (text only).
const DIR = 'assets/fankit/league/';
const FAMILY = {
    bronze: 'icon-hv-league-bronze-1.webp',
    silver: 'icon-hv-league-silver-1.webp',
    gold: 'icon-hv-league-gold-1.webp',
    crystal: 'icon-hv-league-crystal-1.webp',
    master: 'icon-hv-league-master-1.webp',
    champion: 'icon-hv-league-champion.webp',
    titan: 'icon-hv-league-titan-2.webp',
    legend: 'icon-hv-league-legend-1.webp',
};

// The 2025 ranked ladder names tiers "<Unit> League <N>"; the Fan Kit ships one
// badge per unit (its file spells Valkyrie "valyrie").
const BADGE = {
    barbarian: 'league-badge-barbarian.webp', archer: 'league-badge-archer.webp',
    wizard: 'league-badge-wizard.webp', valkyrie: 'league-badge-valyrie.webp',
    witch: 'league-badge-witch.webp', golem: 'league-badge-golem.webp',
    'p.e.k.k.a': 'league-badge-pekka.webp', titan: 'league-badge-titan.webp',
    dragon: 'league-badge-dragon.webp', electro: 'league-badge-electro.webp',
    skeleton: 'league-badge-skeleton.webp', legend: 'league-badge-legend.webp',
};

// Builder Base leagues: the Fan Kit ships one emblem per family (no per-tier
// art exists, P17 audit), so "Brass League II" shows the brass emblem.
const BB_FAMILY = new Set(['wood', 'clay', 'stone', 'copper', 'brass', 'iron', 'steel',
    'titanium', 'platinum', 'emerald', 'ruby', 'diamond']);

export function leagueIcon(name) {
    if (typeof name !== 'string') return null;
    const n = name.trim().toLowerCase();
    const tier = n.match(/^([\w.]+) league \d+$/);
    if (tier) return BADGE[tier[1]] ? DIR + BADGE[tier[1]] : null;
    const m = n.match(/^(\w+) league\b/);
    if (m && BB_FAMILY.has(m[1])) return `${DIR}icon-bb-league-${m[1]}.webp`;
    return m && FAMILY[m[1]] ? DIR + FAMILY[m[1]] : null;
}

// Capital League name -> per-tier wiki art (assets/league-tier/, see README).
// The game reuses trophy-league tier art for capital leagues; numeral is used.
export function capitalLeagueIcon(name) {
    if (typeof name !== 'string') return null;
    const n = name.trim().toLowerCase();
    if (n === 'legend league') return 'assets/league-tier/legend.webp';
    if (n === 'unranked') return 'assets/league-tier/unranked.webp';
    const m = n.match(/^(bronze|silver|gold|crystal|master|champion|titan) league (i{1,3})$/);
    return m ? `assets/league-tier/${m[1]}-${m[2]}.webp` : null;
}

// Clan War League name -> the per-tier war trophy from the Clash of Clans Wiki
// (File:WarSilverII.png etc., mirrored to assets/war-league/). Unlike the Fan
// Kit home-league emblems, these DO differ per tier, so the numeral is used.
const ROMAN = { i: 1, ii: 2, iii: 3 };
export function warLeagueIcon(name) {
    if (typeof name !== 'string') return null;
    const n = name.trim().toLowerCase();
    if (n === 'legend league') return 'assets/war-league/legend-1.webp';
    const m = n.match(/^(bronze|silver|gold|crystal|master|champion|titan) league (i{1,3})$/);
    return m ? `assets/war-league/${m[1]}-${ROMAN[m[2]]}.webp` : null;
}
