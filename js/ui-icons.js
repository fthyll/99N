// Fan Kit UI icons (assets/ui/, see its README). Decorative only: the text
// label next to each icon stays, so the img carries alt="".
export const UI_ICONS = {
    warStars: 'assets/ui/war-stars.webp',
    trophy: 'assets/ui/home-village-trophy.webp',
    donated: 'assets/ui/donated.webp',
    received: 'assets/ui/clan-castle.webp',
    defense: 'assets/ui/defense.webp',
    clock: 'assets/ui/clock.webp',
    search: 'assets/ui/search.webp',
};

// P18: official art replacing glyph/SVG placeholders (P17 audit section 6).
// Fan Kit except district.webp (CoC Wiki File:District.png); see README.
export const GAME_ICONS = {
    star: 'assets/ui/bb-star.webp',
    starEmpty: 'assets/ui/bb-star-neutral.webp',
    builderTrophy: 'assets/ui/builder-trophy.webp',
    clanWar: 'assets/ui/clan-war.webp',
    sword: 'assets/ui/sword.webp',
    district: 'assets/ui/district.webp',
};

/** Unknown name -> '' (text label alone, never a broken img). */
export function uiIcon(name, size, cls = 'ui-icon') {
    const src = UI_ICONS[name] || GAME_ICONS[name];
    return src ? `<img class="${cls}" src="${src}" alt="" width="${size}" height="${size}" decoding="async">` : '';
}
