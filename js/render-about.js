import { esc, errorState, getTHImage, getCapitalHallImage } from './constants.js';
import { uiIcon } from './ui-icons.js';
import { renderCwlPanel } from './cwl.js';
import { leagueIcon, warLeagueIcon, capitalLeagueIcon } from './league-icons.js';
import { CLAN_BADGE, clanLabelIcon } from './clan-assets.js';
import { LOADING_SCREENS, getLoadingScreen, loadLoadingId } from './loading-screens.js';

// League name with its Fan Kit emblem; unknown names stay text only.
const league = (name, icon = leagueIcon) => {
    const src = icon(name);
    const img = src ? `<img src="${esc(src)}" alt="" width="36" height="36" loading="lazy" class="league-icon">` : '';
    return `<span class="league-name">${img}<span>${esc(name || 'Unranked')}</span></span>`;
};
// Hall art beside its level text; no art for the level -> text alone.
const hallArt = src => src ? `<img src="${esc(src)}" alt="" width="36" height="36" loading="lazy" class="league-icon hall-icon">` : '';
// War League uses the per-tier CWL trophy; Capital League the per-tier wiki art.
const warLeague = name => league(name, warLeagueIcon);
// clan.type is an API enum; the description is free text and stays as written.
const CLAN_TYPES = { open: 'Open', inviteOnly: 'Invite only', closed: 'Closed' };
export const clanTypeLabel = type => CLAN_TYPES[type] || (type ? esc(type) : 'Unknown');
// meta: undefined = still loading, null = meta.json failed. Never let either
// read as "Not in a season".
const CWL_HEAD = '<h3 class="medieval text-xs md:text-sm font-bold gold mb-4">Clan War League</h3>';
const cwlBlock = (meta, tag) => meta === undefined
    ? `${CWL_HEAD}<div data-skeleton aria-busy="true" aria-label="Loading CWL standings"><div class="sk sk-line"></div><div class="sk sk-line sk-short"></div></div>`
    : meta === null ? CWL_HEAD + errorState('CWL standings') : renderCwlPanel(meta.cwl, tag);
// In-game "clan info" card (P13-CLANINFO). The game's subtitle strings differ
// from clanTypeLabel(), which other views and tests pin, so they live here.
const CARD_TYPES = { open: 'Anyone can join', inviteOnly: 'Invite only', closed: 'Closed' };
const WAR_FREQ = { always: 'Always', moreThanOncePerWeek: 'More than once per week', oncePerWeek: 'Once per week',
    lessThanOncePerWeek: 'Rarely', never: 'Never', unknown: 'Not set' };
const PEOPLE = '<svg class="ci-people" viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="7.5" r="3.6"/><path d="M2 20c0-4 3.1-6.6 7-6.6s7 2.6 7 6.6z"/><circle cx="16.5" cy="8.5" r="3"/><path d="M14.6 13.3c3.9-.6 7.4 1.8 7.4 5.7h-4.4c0-2.3-1.1-4.3-3-5.7z"/></svg>';
// Banner art (P15-LOADING): path comes from LOADING_SCREENS only, never from storage text.
// The url() is consumed in the same inline style: a url() inside a custom property
// resolves against the stylesheet that uses it (css/) in Chrome, not the page.
export const loadingStyle = ls => ls ? ` style="${esc(`--ci-loading:url('${ls.file}');background-image:var(--ci-overlay),var(--ci-loading)`)}"` : '';
const LANDSCAPE = '<svg class="lb-icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="4" width="20" height="16" rx="2.5"/><circle cx="8" cy="9" r="2"/><path d="M2.8 18.5 9 12l4 4 3-3 5.2 5.5z"/></svg>';
// Manifest order is newest year first, undated last; group without re-sorting.
export function loadingGroups(list = LOADING_SCREENS) {
    const groups = new Map();
    for (const s of list) { const k = s.year ?? 'Other'; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(s); }
    return [...groups].map(([label, items]) => ({ label: String(label), items }));
}
export function loadingDialog(currentId) {
    const tile = s => `<li><button type="button" class="lb-tile" data-loading="${esc(s.id)}" aria-pressed="${s.id === currentId}"><img src="${esc(s.file)}" alt="" loading="lazy" decoding="async" width="960" height="540"><span class="lb-name">${esc(s.name)}</span></button></li>`;
    const groups = loadingGroups().map((g, i) => `<section class="lb-group" aria-labelledby="lbYear${i}"><h3 id="lbYear${i}" class="lb-year">${esc(g.label)}</h3><ul class="lb-grid">${g.items.map(tile).join('')}</ul></section>`).join('');
    return `<dialog id="loadingDialog" class="lb-dialog" aria-labelledby="loadingTitle"><div class="lb-window">
        <div class="lb-bar"><h2 id="loadingTitle" class="lb-title">Choose loading screen</h2><button type="button" class="lb-close" data-loading-close aria-label="Close"><span aria-hidden="true">×</span></button></div>
        <div class="lb-scroll">${groups}</div>
    </div></dialog>`;
}
const row = (k, v) => `<div class="ci-row"><dt>${k}</dt><dd>${v}</dd></div>`;
const pill = (sr, icon, value) => `<li class="ci-pill"><span class="sr-only">${sr}</span>${icon}<span class="ci-pill-val">${esc(value)}</span></li>`;
function clanCard(c) {
    const loadingId = loadLoadingId();
    const count = Array.isArray(c.memberList) ? c.memberList.length : (c.members ?? 0);
    // Local copies only (scripts/fetch_clan_assets.py); unmapped labels stay a text tile.
    const tiles = (c.labels || []).map(l => { const src = clanLabelIcon(l.name);
        return src ? `<li class="ci-tile"><img src="${esc(src)}" alt="" width="64" height="64"><span class="sr-only">${esc(l.name)}</span></li>`
            : `<li class="ci-tile ci-tile-text">${esc(l.name)}</li>`; }).join('');
    const freq = WAR_FREQ[c.warFrequency] || esc(c.warFrequency || 'Not set');
    const th = c.requiredTownhallLevel;
    return `<div class="ci-card">
            <div class="ci-banner"${loadingStyle(getLoadingScreen(loadingId))}>
                <div class="ci-id">
                    <div class="ci-badge">${CLAN_BADGE ? `<img src="${esc(CLAN_BADGE)}" alt="" width="88" height="88">` : ''}<span class="ci-level" aria-label="Clan level ${esc(c.clanLevel)}">${esc(c.clanLevel)}</span></div>
                    <div class="ci-title">
                        <h2 class="ci-name">${esc(c.name)}</h2>
                        <p class="ci-type">${CARD_TYPES[c.type] || esc(c.type || 'Unknown')}</p>
                        <p class="ci-tag">${esc(c.tag)}</p>
                    </div>
                    <div class="ci-side">
                        <p class="ci-members" aria-label="${count} of 50 members"><span aria-hidden="true">${count}/50</span>${PEOPLE}</p>
                        <button id="loadingBtn" type="button" class="lb-btn" aria-haspopup="dialog" aria-controls="loadingDialog">${LANDSCAPE}<span>Loading screen</span></button>
                    </div>
                </div>
                <p class="ci-desc">${esc(c.description || '').replace(/\r?\n/g, '<br>')}</p>
            </div>
            <div class="ci-body">
                <div class="ci-details">
                    <ul class="ci-tiles" aria-label="Clan labels">${tiles}</ul>
                    <dl class="ci-rows">
                        ${row('Location:', esc(c.location?.name || 'Unknown'))}
                        ${row('Language:', esc(c.chatLanguage?.name || 'Not set'))}
                        ${row('War League:', warLeague(c.warLeague?.name))}
                        ${row('War Frequency:', freq)}
                    </dl>
                </div>
                <h3 class="ci-req-head">Minimum Requirements:</h3>
                <ul class="ci-pills">
                    ${pill('Home Village trophies:', uiIcon('trophy', 28, 'ci-pill-icon'), (c.requiredTrophies ?? 0).toLocaleString())}
                    ${pill('Builder Base trophies:', '<img class="ci-pill-icon" src="assets/fankit/league/icon-bb-league-wood.webp" alt="" width="26" height="26" decoding="async">', (c.requiredBuilderBaseTrophies ?? 0).toLocaleString())}
                    ${pill('Town Hall level:', th ? `<img class="ci-pill-icon ci-th" src="${esc(getTHImage(th))}" alt="" width="40" height="40">` : '', th ? th : 'Any')}
                </ul>
                <div class="ci-actions"><button id="viewWarHistoryBtn" type="button" class="ci-btn">View War History</button></div>
            </div>
        </div><!-- /ci-card -->
        ${loadingDialog(loadingId)}`;
}
export function renderAbout(clanData, meta) {
    const container = document.getElementById('aboutContent'); if (!container || !clanData) return;
    container.innerHTML = `<div class="panel p-4 md:p-6 stack">
        <!-- The topbar already shows "Overview" and the one refresh control;
             the heading stays for screen-reader structure only. -->
        <div class="sr-only"><div class="panel-head"><h2>Overview</h2></div></div>
        ${clanCard(clanData)}
        <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div class="bg-inset p-4 md:p-5 rounded-xl border b-edge flex flex-col justify-between min-h-[250px] md:min-h-[300px]">
                <div class="flex-1 flex flex-col">
                    <h3 class="medieval text-xs md:text-sm font-bold gold mb-4 flex items-center gap-2">
                        <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 10V3L4 14h7v7l9-11h-7z" /></svg>
                        War Performance
                    </h3>
                    <p class="text-[10px] t-mute -mt-3 mb-3">Clan profile counters · regular wars, CWL excluded</p>
                    <div class="space-y-3 md:space-y-4 flex-1">
                        <div class="p-3 bg-card rounded-lg h-[58px] flex flex-col justify-center"><p class="stat-label">War League</p><p class="stat-value text-white text-[11px] md:text-xs">${warLeague(clanData.warLeague?.name)}</p></div>
                        <div class="grid grid-cols-3 gap-2">
                            <div class="wdl-tile text-center bg-card rounded-lg flex flex-col justify-center"><p class="stat-label">Wins</p><p class="text-green-500 font-bold text-[11px] md:text-xs">${clanData.warWins}</p></div>
                            <div class="wdl-tile text-center bg-card rounded-lg flex flex-col justify-center"><p class="stat-label">Losses</p><p class="text-red-500 font-bold text-[11px] md:text-xs">${clanData.warLosses}</p></div>
                            <div class="wdl-tile text-center bg-card rounded-lg flex flex-col justify-center"><p class="stat-label">Draws</p><p class="t-mute font-bold text-[11px] md:text-xs">${clanData.warTies}</p></div>
                        </div>
                    </div>
                </div>
            </div>
            <div class="bg-inset p-4 md:p-5 rounded-xl border b-edge flex flex-col justify-between min-h-[250px] md:min-h-[300px]">
                <div>
                    <h3 class="medieval text-xs md:text-sm font-bold gold mb-4 flex items-center gap-2">
                        <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 21V5a2 2 0 00-2-2H5a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-10V4m0 10V4m-2 4h1m1 4h1m-3 10a1 1 0 011-1h2a1 1 0 011 1v3a1 1 0 01-1 1h-2a1 1 0 01-1-1v-3z" /></svg>
                        Clan Capital
                    </h3>
                    <div class="space-y-3 md:space-y-4">
                        <div class="p-3 bg-card rounded-lg h-[58px] flex flex-col justify-center"><p class="stat-label">Capital League</p><p class="stat-value text-white text-[11px] md:text-xs">${league(clanData.capitalLeague?.name, capitalLeagueIcon)}</p></div>
                        <div class="p-3 bg-card rounded-lg h-[58px] flex flex-col justify-center"><p class="stat-label">Capital Hall Level</p><p class="stat-value text-white text-[11px] md:text-xs league-name">${hallArt(getCapitalHallImage(clanData.clanCapital?.capitalHallLevel))}<span>Level ${esc(clanData.clanCapital?.capitalHallLevel || 'Unknown')}</span></p></div>
                        <div class="p-3 bg-card rounded-lg h-[58px] flex flex-col justify-center"><p class="stat-label">Districts Unlocked</p><p class="stat-value text-white text-[11px] md:text-xs">${(clanData.clanCapital?.districts || []).length} Districts</p></div>
                    </div>
                </div>
            </div>
        </div>
        <div class="bg-inset p-4 md:p-5 rounded-xl border b-edge flex flex-col">
            ${cwlBlock(meta, clanData.tag)}
        </div>
    </div>`;
}

