// Card Studio tab (P16): binds #section-cards controls to the pure builders in
// cards.js and the renderer in card-render.js. Called by app.js on route/tab.
import { esc } from './constants.js';
import {
    profileCard, progressCard, DESIGNS, CARD_HEROES, cardBackgrounds, validateState,
    parseCardQuery, cardQuery, cardFilename, defaultState,
} from './cards.js';
import { layout, cardMarkup, paintCard } from './card-render.js';

const STORE = 'coc-card-studio';
let players = {};
let state = null;
let notify = () => {};
let bound = false;
const $ = id => document.getElementById(id);
const known = () => ({ players: Object.keys(players) });

function loadStored() {
    try { return validateState(JSON.parse(localStorage.getItem(STORE) || 'null'), known()); } catch { return {}; }
}
function save() {
    try { localStorage.setItem(STORE, JSON.stringify(state)); } catch { /* private mode: not remembered */ }
}

const cardData = () => {
    const p = players[state.player];
    return state.type === 'progress' ? progressCard(p) : profileCard(p);
};
const design = id => DESIGNS.find(d => d.id === id) || DESIGNS[0];
const ops = (designId = state.design) => layout(cardData(), design(designId), { hero: state.hero, bg: state.bg });

function fillOptions() {
    const list = Object.values(players).sort((a, b) => String(a.name).localeCompare(String(b.name)));
    $('cardPlayer').innerHTML = list.map(p =>
        `<option value="${esc(p.tag)}">${esc(p.name)} (TH${esc(p.townHallLevel)})</option>`).join('');
    $('cardHero').innerHTML = CARD_HEROES.map(h => `<option value="${h.id}">${esc(h.name)}</option>`).join('');
    const groups = new Map();
    for (const b of cardBackgrounds()) {
        const g = b.gradient ? 'Gradients' : (b.year ? String(b.year) : 'Other');
        groups.set(g, [...(groups.get(g) || []), b]);
    }
    $('cardBg').innerHTML = [...groups].map(([g, items]) => `<optgroup label="${esc(g)}">${items.map(b =>
        `<option value="${esc(b.id)}">${esc(b.name)}</option>`).join('')}</optgroup>`).join('');
}

function render() {
    $('cardPlayer').value = state.player;
    $('cardHero').value = state.hero;
    $('cardBg').value = state.bg;
    document.querySelectorAll('#cardTypeGroup input').forEach(r => { r.checked = r.value === state.type; });
    const ready = Boolean(players[state.player]);
    $('cardDownload').disabled = $('cardShare').disabled = !ready;
    const preview = $('cardPreview');
    if (!ready) {
        preview.setAttribute('aria-label', 'No player data loaded');
        preview.innerHTML = '<div class="empty-state cs-empty"><strong>No player data</strong>Player profiles did not load.</div>';
        $('cardDesigns').innerHTML = '';
        return;
    }
    const d = design(state.design);
    const p = players[state.player];
    preview.setAttribute('aria-label', `${state.type === 'progress' ? 'Progress' : 'Profile'} card for ${p.name}, ${d.name} design`);
    preview.innerHTML = `<div class="cs-card">${cardMarkup(ops())}</div>`;
    $('cardDesigns').innerHTML = DESIGNS.map(x => `<button type="button" class="cs-design" data-design="${x.id}" aria-pressed="${x.id === d.id}">
        <span class="cs-thumb" aria-hidden="true"><span class="cs-card">${cardMarkup(ops(x.id))}</span></span>
        <span class="cs-design-name">${esc(x.name)}</span></button>`).join('');
    fitPreview();
}

function fitPreview() {
    const frame = $('cardPreview');
    if (frame?.clientWidth) frame.style.setProperty('--cs-scale', String(frame.clientWidth / 1200));
}

function update(patch) {
    state = { ...state, ...validateState(patch, known()) };
    save();
    // A stale deep link in the address bar would override the new choice on reload.
    if (location.hash.startsWith('#cards')) history.replaceState(null, '', `#cards?${cardQuery(state)}`);
    render();
}

async function toBlob() {
    const canvas = await paintCard(ops());
    return new Promise((resolve, reject) => canvas.toBlob(b => b ? resolve(b) : reject(new Error('toBlob returned null')), 'image/png'));
}
const filename = () => cardFilename(players[state.player]?.name, state.player, state.type);
export const shareLink = () => `${location.href.split('#')[0]}#cards?${cardQuery(state)}`;

async function busy(btn, fn) {
    btn.disabled = true; btn.setAttribute('aria-busy', 'true');
    try { await fn(); } catch (e) {
        if (e?.name !== 'AbortError') { console.error('Card Studio:', e); notify({ text: `Card failed: ${e.message}`, tone: 'error' }); }
    } finally { btn.disabled = false; btn.removeAttribute('aria-busy'); }
}

function download() {
    return busy($('cardDownload'), async () => {
        const url = URL.createObjectURL(await toBlob());
        const a = document.createElement('a');
        a.href = url; a.download = filename();
        document.body.append(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 10000);
    });
}

function share() {
    return busy($('cardShare'), async () => {
        const link = shareLink();
        if (navigator.canShare) {
            const file = new File([await toBlob()], filename(), { type: 'image/png' });
            if (navigator.canShare({ files: [file] })) {
                await navigator.share({ files: [file], title: `${players[state.player].name} · 99N`, url: link });
                return;
            }
        }
        await navigator.clipboard.writeText(link);
        notify({ text: 'Card link copied to clipboard.' });
    });
}

function bind() {
    bound = true;
    $('cardPlayer').addEventListener('change', e => update({ player: e.target.value }));
    $('cardHero').addEventListener('change', e => update({ hero: e.target.value }));
    $('cardBg').addEventListener('change', e => update({ bg: e.target.value }));
    $('cardTypeGroup').addEventListener('change', e => update({ type: e.target.value }));
    $('cardDesigns').addEventListener('click', e => {
        const b = e.target.closest('.cs-design');
        if (b) { update({ design: b.dataset.design }); $('cardDesigns').querySelector(`[data-design="${b.dataset.design}"]`)?.focus(); }
    });
    $('cardDownload').addEventListener('click', download);
    $('cardShare').addEventListener('click', share);
    if (typeof ResizeObserver === 'function') new ResizeObserver(fitPreview).observe($('cardPreview'));
}

/** Show the studio. A non-empty deep-link query wins over the remembered choices. */
export function openCardStudio(profiles, query = '', toast) {
    if (!$('section-cards')) return;
    const fresh = profiles || {};
    const changed = fresh !== players;
    players = fresh;
    if (toast) notify = toast;
    if (!bound) bind();
    if (changed || !state) fillOptions();
    const link = query ? parseCardQuery(query, known()) : {};
    state = { ...defaultState(known()), ...(state ? validateState(state, known()) : loadStored()), ...link };
    if (Object.keys(link).length) save();
    render();
}
