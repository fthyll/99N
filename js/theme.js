// OS colour-scheme change -> theme, but only while the user has not picked
// one with the toggle (localStorage 'coc-theme'). null = leave it alone.
export const osTheme = (stored, prefersLight) => stored ? null : (prefersLight ? 'day' : 'night');
