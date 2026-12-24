// OS colour-scheme change -> theme, but only while the user has not picked
// one with the toggle (localStorage 'coc-theme'). null = leave it alone.
// Junk in storage counts as "not picked", same rule as the inline boot script.
export const osTheme = (stored, prefersLight) =>
    stored === 'day' || stored === 'night' ? null : (prefersLight ? 'day' : 'night');
// Storage can throw (Safari private mode, blocked cookies); never let that
// kill the toggle.
export const readTheme = () => { try { return globalThis.localStorage?.getItem('coc-theme') ?? null; } catch { return null; } };
export const saveTheme = (v) => { try { globalThis.localStorage?.setItem('coc-theme', v); } catch { /* not persisted */ } };
