// Pure hash -> view mapping. app.js applies the result; tests pin the table.
const PLAIN = ['about', 'members', 'stats', 'rankings'];
const RAID_SUBS = ['summary', 'attacks', 'defenses'];

export function parseRoute(hash) {
    const h = String(hash || '').replace(/^#/, '');
    if (!h) return { view: 'about', fallback: false };
    if (PLAIN.includes(h)) return { view: h, fallback: false };
    if (h === 'cards' || h.startsWith('cards?')) return { view: 'cards', query: h.slice(6), fallback: false };
    const parts = h.split('/');
    if (parts[0] === 'war') {
        let detail = parts[1] === 'details' && parts[2] ? parts[2] : null;
        if (detail && !detail.endsWith('.json')) detail += '.json';
        return { view: 'war', detail, fallback: false };
    }
    if (parts[0] === 'raids') {
        return { view: 'raids', sub: RAID_SUBS.includes(parts[1]) ? parts[1] : 'summary', fallback: false };
    }
    return { view: 'about', fallback: true };
}
