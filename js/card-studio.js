// Card Studio tab (P16): binds #section-cards controls to the pure builders in
// cards.js and the renderer in card-render.js. Called by app.js on route/tab.
import { esc } from './constants.js';
import {
    clanCard, DESIGNS, resolveDesign, cardBackgrounds, validateState,
    parseCardQuery, cardQuery, cardFilename, defaultState,
} from './cards.js';
import { layout, cardMarkup, paintCard } from './card-render.js';

const STORE = 'coc-card-studio';
let clan = null;
let state = null;
let notify = () => {};
let bound = false;
const $ = id => document.getElementById(id);

function loadStored() {
    try { return validateState(JSON.parse(localStorage.getItem(STORE) || 'null')); } catch { return {}; }
}
function save() {
    try { localStorage.setItem(STORE, JSON.stringify(state)); } catch { /* private mode: not remembered */ }
}

const design = id => resolveDesign(id, state.bg);
const ops = (designId = state.design) => layout(clanCard(clan), design(designId), { bg: state.bg });

function fillOptions() {
    const groups = new Map();
    for (const b of cardBackgrounds()) {
        const g = b.gradient ? 'Gradients' : (b.year ? String(b.year) : 'Other');
        groups.set(g, [...(groups.get(g) || []), b]);
    }
    $('cardBg').innerHTML = [...groups].map(([g, items]) => `<optgroup label="${esc(g)}">${items.map(b =>
        `<option value="${esc(b.id)}">${esc(b.name)}</option>`).join('')}</optgroup>`).join('');
}

function render() {
    $('cardBg').value = state.bg;
    const ready = Boolean(clan?.name);
    $('cardDownload').disabled = $('cardShare').disabled = !ready;
    const preview = $('cardPreview');
    if (!ready) {
        preview.setAttribute('aria-label', 'No clan data loaded');
        preview.innerHTML = '<div class="empty-state cs-empty"><strong>No clan data</strong>The clan snapshot did not load.</div>';
        $('cardDesigns').innerHTML = '';
        return;
    }
    const d = design(state.design);
    preview.setAttribute('aria-label', `Clan card for ${clan.name}, ${d.name} design`);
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
    state = { ...state, ...validateState(patch) };
    save();
    // A stale deep link in the address bar would override the new choice on reload.
    if (location.hash.startsWith('#cards')) history.replaceState(null, '', `#cards?${cardQuery(state)}`);
    render();
}

async function toBlob() {
    const canvas = await paintCard(ops());
    return new Promise((resolve, reject) => canvas.toBlob(b => b ? resolve(b) : reject(new Error('toBlob returned null')), 'image/png'));
}
const filename = () => cardFilename(clan?.name, clan?.tag);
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
                await navigator.share({ files: [file], title: `${clan.name} · Clan card`, url: link });
                return;
            }
        }
        await navigator.clipboard.writeText(link);
        notify({ text: 'Card link copied to clipboard.' });
    });
}

function bind() {
    bound = true;
    $('cardBg').addEventListener('change', e => update({ bg: e.target.value }));
    $('cardDesigns').addEventListener('click', e => {
        const b = e.target.closest('.cs-design');
        if (b) { update({ design: b.dataset.design }); $('cardDesigns').querySelector(`[data-design="${b.dataset.design}"]`)?.focus(); }
    });
    $('cardDownload').addEventListener('click', download);
    $('cardShare').addEventListener('click', share);
    if (typeof ResizeObserver === 'function') new ResizeObserver(fitPreview).observe($('cardPreview'));
}

/** Show the studio. A non-empty deep-link query wins over the remembered choices. */
export function openCardStudio(clanData, query = '', toast) {
    if (!$('section-cards')) return;
    clan = clanData || null;
    if (toast) notify = toast;
    if (!bound) bind();
    if (!state) fillOptions();
    const link = query ? parseCardQuery(query) : {};
    state = { ...defaultState(), ...(state ? validateState(state) : loadStored()), ...link };
    if (Object.keys(link).length) save();
    render();
}
