/**
 * Constants & Utility Functions
 */

// Human-readable role names
export const roleMap = { 
    "leader": "Leader", 
    "coLeader": "Co-Leader", 
    "admin": "Elder", 
    "member": "Member" 
};

// Numerical weights for sorting logic (Leader > Co-Leader > Elder > Member)
export const roleWeight = { 
    "leader": 4, 
    "coLeader": 3, 
    "admin": 2, 
    "member": 1 
};

// Escapes untrusted Supercell strings (player/clan names, descriptions, tags,
// URLs) before they reach innerHTML. Player names are user input and may
// contain <, so every ${} in the render modules goes through this.
export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
));

// Failed-load state shared by every data host. Renderers take null to mean "the fetch failed".
export const errorBody = (label) =>
    `<strong>Data unavailable</strong>Could not load ${esc(label)}. <button type="button" class="btn-reset" onclick="window.syncData()">Retry</button>`;
export const errorState = (label) => `<div class="empty-state" role="status">${errorBody(label)}</div>`;

// Hall art by level; out-of-range -> null so the caller keeps text only.
const hallImage = (dir, max) => lv => {
    const n = Number(lv);
    return Number.isInteger(n) && n >= 1 && n <= max ? `assets/${dir}${n}.webp` : null;
};
export const getCapitalHallImage = hallImage('capital-hall/capital-hall-', 10);
export const getDistrictHallImage = hallImage('capital-hall/district-hall-', 5);
// Builder Hall art exists for levels 1-10 only; anything else -> null (text).
export const getBHImage = hallImage('builder-hall/BH', 10);

// Fan Kit crest plate: a TH level with no shipped art (unknown, or a new TH
// newer than TH_MAX) degrades to this generic crest instead of a broken <img>.
export const TH_FALLBACK = 'assets/village/army-crest.webp';
// ponytail: highest assets/Town_Hall<N>.webp shipped; bump with the new art.
export const TH_MAX = 19;

// Small (<=96px) thumbnails for 20-44px icons; same file names under assets/th/.
// ponytail: regenerate assets/th/ with magick -resize 96x96 whenever TH_MAX art changes.
export const getTHThumb = (lv) => {
    const n = Number(lv);
    return Number.isInteger(n) && n >= 1 && n <= TH_MAX ? `assets/th/Town_Hall${n}.webp` : TH_FALLBACK;
};

// Full-size art, kept for the 140px player-profile figure.
export const getTHImage = (lv) => {
    const n = Number(lv);
    return Number.isInteger(n) && n >= 1 && n <= TH_MAX ? `assets/Town_Hall${n}.webp` : TH_FALLBACK;
};

/**
 * Parses Clash of Clans ISO-style UTC date strings.
 * Format: 20260415T020302.000Z
 * @param {string} dateStr 
 * @returns {Date|null}
 */
export function parseCoCDate(dateStr) {
    if (!dateStr || typeof dateStr !== 'string') return null;
    if (!/^[0-9]{8}T[0-9]{6}/.test(dateStr)) return null;
    const year = dateStr.substring(0, 4);
    const month = parseInt(dateStr.substring(4, 6)) - 1; // JS months are 0-indexed
    const day = dateStr.substring(6, 8);
    const hour = dateStr.substring(9, 11);
    const min = dateStr.substring(11, 13);
    const sec = dateStr.substring(13, 15);
    if (![year, month, day, hour, min, sec].every(n => !Number.isNaN(Number(n)))) return null;
    if (month < 0 || month > 11 || day < 1 || day > 31 || hour > 23 || min > 59 || sec > 59) return null;
    return new Date(Date.UTC(year, month, day, hour, min, sec));
}

/**
 * Member-picker dates: one YYYY-MM-DD per clan snapshot, newest first (the
 * index order). Only these exist; today is never added (B5).
 */
export function memberSnapshotDates(index = []) {
    return (index || []).map(f => String(f).match(/members_(\d{4})(\d{2})(\d{2})\.json$/))
        .filter(Boolean).map(([, y, m, d]) => `${y}-${m}-${d}`).sort().reverse();
}
