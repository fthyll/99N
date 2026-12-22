import { esc, errorState } from './constants.js';
import { renderCwlPanel } from './cwl.js';
import { leagueIcon } from './league-icons.js';
import { CLAN_BADGE, clanLabelIcon } from './clan-assets.js';

// League name with its Fan Kit emblem; unknown names stay text only.
const league = name => {
    const src = leagueIcon(name);
    const img = src ? `<img src="${esc(src)}" alt="" width="36" height="36" loading="lazy" class="league-icon">` : '';
    return `<span class="league-name">${img}<span>${esc(name || 'Unranked')}</span></span>`;
};
// clan.type is an API enum; the description is free text and stays as written.
const CLAN_TYPES = { open: 'Open', inviteOnly: 'Invite only', closed: 'Closed' };
export const clanTypeLabel = type => CLAN_TYPES[type] || (type ? esc(type) : 'Unknown');
// meta: undefined = still loading, null = meta.json failed. Never let either
// read as "Not in a season".
const CWL_HEAD = '<h3 class="medieval text-xs md:text-sm font-bold gold mb-4">Clan War League</h3>';
const cwlBlock = (meta, tag) => meta === undefined
    ? `${CWL_HEAD}<div data-skeleton aria-busy="true" aria-label="Loading CWL standings"><div class="sk sk-line"></div><div class="sk sk-line sk-short"></div></div>`
    : meta === null ? CWL_HEAD + errorState('CWL standings') : renderCwlPanel(meta.cwl, tag);
export function renderAbout(clanData, meta) {
    const container = document.getElementById('aboutContent'); if (!container || !clanData) return;
    // Local copies only (scripts/fetch_clan_assets.py); unmapped labels stay text.
    const labelsHtml = (clanData.labels || []).map(l => { const src = clanLabelIcon(l.name); return `<div class="flex items-center gap-1.5 bg-card px-2 py-1 rounded border b-edge">${src ? `<img src="${esc(src)}" alt="" width="14" height="14" class="w-3.5 h-3.5">` : ''}<span class="text-[8px] md:text-[9px] font-bold t-soft uppercase">${esc(l.name)}</span></div>`; }).join('');
    container.innerHTML = `<div class="panel p-4 md:p-6 stack">
        <!-- The topbar already shows "Overview" and the one refresh control;
             the heading stays for screen-reader structure only. -->
        <div class="sr-only"><div class="panel-head"><h2>Overview</h2></div></div>
        <div class="bg-inset p-4 md:p-6 rounded-xl border b-edge">
            <div class="flex flex-col md:flex-row gap-6 md:gap-8 items-start">
                <div class="flex-1 space-y-4 w-full">
                    <div class="flex items-center gap-4">
                        ${CLAN_BADGE ? `<img src="${esc(CLAN_BADGE)}" alt="" width="80" height="80" class="w-16 h-16 md:w-20 md:h-20">` : ''}
                        <div>
                            <h2 class="medieval text-xl md:text-2xl font-bold gold">${esc(clanData.name)}</h2>
                            <div class="flex items-center gap-2 mt-1"><span class="text-[10px] md:text-xs font-mono t-mute">${esc(clanData.tag)}</span></div>
                        </div>
                    </div>
                    <p class="text-[11px] md:text-sm t-ink leading-relaxed italic">${esc(clanData.description)}</p>
                </div>
                <div class="grid grid-cols-2 gap-x-4 md:gap-x-8 gap-y-4 w-full md:w-auto md:min-w-[350px]">
                    <div><p class="stat-label">Location</p><p class="stat-value text-[11px] md:text-xs">${esc(clanData.location?.name || 'Unknown')}</p></div>
                    <div><p class="stat-label">Language</p><p class="stat-value text-[11px] md:text-xs">${esc(clanData.chatLanguage?.name || 'English')}</p></div>
                    <div><p class="stat-label">Clan Level</p><p class="stat-value text-gold text-[11px] md:text-xs">${clanData.clanLevel}</p></div>
                    <div><p class="stat-label">Type</p><p class="stat-value text-[11px] md:text-xs">${clanTypeLabel(clanData.type)}</p></div>
                    <div><p class="stat-label">Family Friendly</p><p class="stat-value text-[11px] md:text-xs">${clanData.isFamilyFriendly ? 'Yes' : 'No'}</p></div>
                    <div class="col-span-2"><p class="stat-label mb-2">Clan Labels</p><div class="flex flex-wrap gap-2">${labelsHtml}</div></div>
                </div>
            </div>
        </div>
        <div class="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div class="bg-inset p-4 md:p-5 rounded-xl border b-edge flex flex-col justify-between min-h-[250px] md:min-h-[300px]">
                <div class="flex-1 flex flex-col">
                    <h3 class="medieval text-xs md:text-sm font-bold gold mb-4 flex items-center gap-2">
                        <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 10V3L4 14h7v7l9-11h-7z" /></svg>
                        War Performance
                    </h3>
                    <p class="text-[10px] t-mute -mt-3 mb-3">Clan profile counters · regular wars, CWL excluded</p>
                    <div class="space-y-3 md:space-y-4 flex-1">
                        <div class="p-3 bg-card rounded-lg h-[58px] flex flex-col justify-center"><p class="stat-label">War League</p><p class="stat-value text-white text-[11px] md:text-xs">${league(clanData.warLeague?.name)}</p></div>
                        <div class="grid grid-cols-3 gap-2">
                            <div class="wdl-tile text-center bg-card rounded-lg flex flex-col justify-center"><p class="stat-label">Wins</p><p class="text-green-500 font-bold text-[11px] md:text-xs">${clanData.warWins}</p></div>
                            <div class="wdl-tile text-center bg-card rounded-lg flex flex-col justify-center"><p class="stat-label">Losses</p><p class="text-red-500 font-bold text-[11px] md:text-xs">${clanData.warLosses}</p></div>
                            <div class="wdl-tile text-center bg-card rounded-lg flex flex-col justify-center"><p class="stat-label">Draws</p><p class="t-mute font-bold text-[11px] md:text-xs">${clanData.warTies}</p></div>
                        </div>
                        <button id="viewWarHistoryBtn" class="w-full py-2 bg-card border b-edge rounded h-[58px] text-[9px] md:text-[10px] font-bold uppercase hover:border-gold transition-colors">View War History <span class="ml-1" aria-hidden="true">›</span></button>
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
                        <div class="p-3 bg-card rounded-lg h-[58px] flex flex-col justify-center"><p class="stat-label">Capital League</p><p class="stat-value text-white text-[11px] md:text-xs">${league(clanData.capitalLeague?.name)}</p></div>
                        <div class="p-3 bg-card rounded-lg h-[58px] flex flex-col justify-center"><p class="stat-label">Capital Hall Level</p><p class="stat-value text-white text-[11px] md:text-xs">Level ${clanData.clanCapital?.capitalHallLevel || 'Unknown'}</p></div>
                        <div class="p-3 bg-card rounded-lg h-[58px] flex flex-col justify-center"><p class="stat-label">Districts Unlocked</p><p class="stat-value text-white text-[11px] md:text-xs">${(clanData.clanCapital?.districts || []).length} Districts</p></div>
                    </div>
                </div>
            </div>
            <div class="bg-inset p-4 md:p-5 rounded-xl border b-edge flex flex-col justify-between min-h-[250px] md:min-h-[300px]">
                <div>
                    <h3 class="medieval text-xs md:text-sm font-bold gold mb-4 flex items-center gap-2">
                        <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                        Join Requirements
                    </h3>
                    <div class="space-y-3 md:space-y-4">
                        <div class="p-3 bg-card rounded-lg h-[58px] flex flex-col justify-center"><p class="stat-label">Required Trophies</p><p class="stat-value text-white text-[11px] md:text-xs">${clanData.requiredTrophies.toLocaleString()}</p></div>
                        <div class="p-3 bg-card rounded-lg h-[58px] flex flex-col justify-center"><p class="stat-label">Min. Town Hall</p><p class="stat-value text-white text-[11px] md:text-xs">TH${clanData.requiredTownhallLevel}</p></div>
                        <div class="p-3 bg-card rounded-lg h-[58px] flex flex-col justify-center"><p class="stat-label">Builder Trophies</p><p class="stat-value text-white text-[11px] md:text-xs">${clanData.requiredBuilderBaseTrophies.toLocaleString()}</p></div>
                    </div>
                </div>
            </div>
        </div>
        <div class="bg-inset p-4 md:p-5 rounded-xl border b-edge flex flex-col">
            ${cwlBlock(meta, clanData.tag)}
        </div>
    </div>`;
}

