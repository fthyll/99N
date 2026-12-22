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

export function leagueIcon(name) {
    if (typeof name !== 'string') return null;
    const m = name.trim().toLowerCase().match(/^(\w+) league\b/);
    return m && FAMILY[m[1]] ? DIR + FAMILY[m[1]] : null;
}
