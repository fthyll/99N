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

/** Unknown name -> '' (text label alone, never a broken img). */
export function uiIcon(name, size, cls = 'ui-icon') {
    const src = UI_ICONS[name];
    return src ? `<img class="${cls}" src="${src}" alt="" width="${size}" height="${size}" decoding="async">` : '';
}
