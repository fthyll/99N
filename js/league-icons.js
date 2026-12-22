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

export function leagueIcon(name) {
    if (typeof name !== 'string') return null;
    const n = name.trim().toLowerCase();
    const tier = n.match(/^([\w.]+) league \d+$/);
    if (tier) return BADGE[tier[1]] ? DIR + BADGE[tier[1]] : null;
    const m = n.match(/^(\w+) league\b/);
    return m && FAMILY[m[1]] ? DIR + FAMILY[m[1]] : null;
}
