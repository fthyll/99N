/**
 * Main Application Module
 * Orchestrates the data loading flow, global event listeners, and view switching.
 */
import { roleWeight, parseCoCDate, esc, memberSnapshotDates, errorState } from './constants.js';
import { mergeWarLog } from './warmerge.js';
import {
    fetchClanData,
    fetchMembersIndex,
    fetchHistoricalMembers,
    fetchWarIndex,
    fetchWarData,
    fetchRaidIndex,
    fetchRaidData,
    fetchWarLog,
    fetchPlayerCareers,
    fetchPlayerCareersForDate,
    fetchPlayerProfiles,
    fetchPlayerTrend,
    fetchRankings,
    fetchHistory,
    fetchSync,
    fetchMeta,
    fetchHistoryUpdates,
} from './api.js';
// Namespace import for the per-tag profile route (added by the worker change):
// a plain named import would fail to link against an older api.js.
import * as api from './api.js';
import { 
    renderMembers, 
    renderWarHistory, 
    renderWarDetail, 
    renderAbout,
    renderRaidSummary,
    renderRaidAttacks,
    renderRaidDefenses,
    renderRaidAttendance,
    renderRaidDashboard,
    setRaidSort,
    resetRaidSort
} from './render.js';
import { renderCharts } from './charts.js';
import { raidParticipation, raidAbsentees, raidAttendanceSummary } from './raidstats.js';
import { freshness, newestTimestamp } from './freshness.js';
import { refreshOutcome } from './refresh.js';
import { getLoadingScreen, saveLoadingId } from './loading-screens.js';
import { createToaster, refreshToast } from './toast.js';
import { filterMembers, memberProfileFallback, renderPlayerProfile, renderPlayerTrend } from './player-profile.js';
import { renderRankings, setRankingOwners } from './render-rankings.js';
import { renderWarRaidAnalytics } from './warraid-analytics.js';
import { CLAN_BADGE } from './clan-assets.js';
import { UI_ICONS, GAME_ICONS } from './ui-icons.js';
import { thSpread } from './th-spread.js';
import { osTheme, readTheme, saveTheme } from './theme.js';
import { renderWarOverview } from './render-war.js';
import { raidWeekendState } from './render-raid.js';
import { matchesWarQuery, warResult } from './war-history.js';
import { parseRoute } from './route.js';
import { openCardStudio } from './card-studio.js';

// Data-freshness indicator (spec §10): the chip tracks whichever pipeline
// synced last — the daily clan job (meta.fetchedAt) or the 15m war/raid
// heartbeats — shown in WIB. Re-rendered on a 60s tick so "X ago" stays honest
// in a tab left open, without any extra network or commits.
let freshnessAt = null;   // newest sync timestamp across sources
let freshTimer = null;    // one 60s tick for the tab's life; init() reruns on every Reload
let autoRefreshTimer = null;
let historyFingerprint = null;
let autoRefreshBusy = false;

async function pollHistoryUpdates() {
    if (document.hidden || autoRefreshBusy) return;
    const updates = await fetchHistoryUpdates();
    if (!updates?.datasets) return;
    const fp = JSON.stringify(updates.datasets);
    if (historyFingerprint === null) { historyFingerprint = fp; return; }
    if (fp === historyFingerprint) return;
    autoRefreshBusy = true;
    try {
        await init();
        historyFingerprint = fp;
        await refreshLazyViews();
        if (activeWarFilename) {
            const warData = fullWarHistory.find(w => w.filename === activeWarFilename);
            if (warData) renderWarDetail(warData, fullWarHistory);
        }
    } catch (e) {
        console.warn('Auto refresh failed', e);
    } finally { autoRefreshBusy = false; }
}
function paintFreshness() {
    const el = document.getElementById('freshness');
    if (!el) return;
    const f = freshness(freshnessAt);
    el.dataset.state = f.state;
    el.querySelector('.fresh-label').textContent = f.label;
    el.querySelector('.fresh-sub').textContent = f.sub;
    el.title = f.state === 'stale'
        ? `Last successful API sync ${f.sub} — data may be outdated`
        : `Last successful API sync ${f.sub}`;
}
async function initFreshness(meta) {
    const [w, r] = await Promise.all([fetchSync('war'), fetchSync('raid')]);
    freshnessAt = newestTimestamp(meta?.fetchedAt, w?.fetchedAt, r?.fetchedAt);
    paintFreshness();
    freshTimer ||= setInterval(paintFreshness, 60000);
}

// Refresh feedback goes to a toast (js/toast.js). syncReport() reads the
// heartbeats again so the toast states what the reload actually saw.
let toaster = null;
const toast = msg => {
    const host = document.getElementById('toastHost');
    if (!host) return;
    toaster ||= createToaster(host);
    toaster.show(msg);
};
async function syncReport(previous) {
    const [meta, w, r] = await Promise.all([
        fetchMeta(), fetchSync('war'), fetchSync('raid'),
    ]);
    const outcome = refreshOutcome(meta, w, r, previous);
    // Whatever the outcome, the chip's own age reading must follow it.
    freshnessAt = outcome.latest ? outcome.latest.toISOString() : freshnessAt;
    paintFreshness();
    return outcome;
}

// Global state variables
let allMembers = [];
let playerCareers = {};        // tag -> career fields from /players
let playerCareerSnapshotAt = '';
let playerProfiles = {};       // tag -> rich profile plus current-only battle/ranked logs
let playerProfileSnapshotAt = '';
let latestProfiles = { players: {}, at: '' };  // kept so the newest date can restore them (B7)
let playerTrendCache = new Map();
// Lazy data: profiles and rankings are ~550KB gzipped and only needed when the
// profile dialog or Rankings view opens. See .hermes/plans/2026-12-31_web-perf-audit.md.
let profilePromises = new Map();   // tag -> in-flight ensurePlayerProfile()
let allProfilesPromise = null;     // aggregate fetch (war-preference filter), once per init
let rankingPromise = null;         // rankings fetch, once per init
let rankingSnapshots;          // data/rankings.json: undefined = loading, null = failed
let currentRankingType = 'players';
let currentRankingScope = 'global';
let rankingShowAll = false;
let rankingsControlBound = false;
let clanMeta;                  // goldpass / country rank / CWL group: undefined = loading, null = failed
let warLogHistory = [];        // summary-only pseudo-wars from /warlog           
let latestClanData = null;     
let currentRoleFilter = 'all'; 
let currentWarFilter = 'all';  
let fullWarHistory = [];       
let fullRaidHistory = [];      
let availableMemberDates = []; 
let fp = null;                 
let raidFp = null;             
let activeWarFilename = null;  
let warHistoryPickers = []; 
let currentRaidIndex = 0;      
let loadFailures = [];         // labels of data sets the last init() could not load
let warsFailed = false;        // war index fetch failed: Wars hosts show the error state
let raidsFailed = false;
let raidsLoaded = false;       // KPI raid tiles say Loading until the raid archive arrives       // raid index fetch failed: raid hosts show the error state
let clanFailed = false;        // clan snapshot fetch failed: members host shows the error state

/**
 * UI View Controllers
 */
/**
 * The active tab is the only one that owns its section. `aria-current="page"`
 * is what a screen reader announces; the .active class is only paint. Both are
 * set here so they can never disagree.
 */
function markActiveTab(tab) {
    document.querySelectorAll('.tab-btn').forEach(b => {
        const on = b === tab;
        b.classList.toggle('active', on);
        if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
    // Topbar title mirrors the active nav label, so it can never name a view
    // that is not on screen.
    const title = document.getElementById('viewTitle');
    if (title && tab) title.textContent = tab.textContent.trim();
    // Narrow screens scroll the tab row sideways. A tab that is cut off (or
    // under the 32px right fade) is scrolled to the row's start, which is a
    // scroll-snap point, so snapping cannot pull it back. scrollIntoView would
    // also scroll the window, so the row is scrolled directly.
    const nav = tab?.closest?.('.nav');
    if (nav && nav.scrollWidth > nav.clientWidth) {
        const n = nav.getBoundingClientRect(), r = tab.getBoundingClientRect();
        const pad = parseFloat(getComputedStyle(nav).scrollPaddingInlineStart) || 0;
        if (r.left < n.left + pad || r.right > n.right - 32) nav.scrollLeft += r.left - n.left - pad;
    }
}

function switchView(viewId, updateHash = true) {
    document.querySelectorAll('[id^="section-"]').forEach(s => s.classList.add('hidden-section'));
    const target = document.getElementById(`section-${viewId}`);
    if (target) target.classList.remove('hidden-section');
    markActiveTab(document.getElementById(`tab-${viewId}`));
    if (updateHash) setHash(viewId);
}

function switchRaidSubView(subviewId, updateHash = true) {
    document.getElementById('raidSummaryView')?.classList.toggle('hidden', subviewId !== 'summary');
    document.getElementById('raidAttacksView')?.classList.toggle('hidden', subviewId !== 'attacks');
    document.getElementById('raidDefensesView')?.classList.toggle('hidden', subviewId !== 'defenses');
    document.querySelectorAll('#section-raids .raid-subtabs .sub-tab-btn').forEach(b => { b.classList.remove('active'); b.setAttribute('aria-pressed', 'false'); });
    const activeTab = document.getElementById(`raid-subtab-${subviewId}`);
    activeTab?.classList.add('active'); activeTab?.setAttribute('aria-pressed', 'true');
    // null tells each host the raid archive failed; undefined = none archived.
    const raid = raidsFailed ? null : fullRaidHistory[currentRaidIndex];
    renderRaidDashboard(raid, fullRaidHistory);
    if (subviewId === 'summary') renderRaidSummary(raid, allMembers);
    else if (subviewId === 'attacks') renderRaidAttacks(raid);
    else if (subviewId === 'defenses') renderRaidDefenses(raid);
    if (updateHash) setHash(`raids/${subviewId}`);
}

function updateMemberCount(count) {
    const el = document.getElementById('memberCount');
    if (el) el.innerText = `${count} / 50`;
}

function updateWarCount(filtered, total) {
    const el = document.getElementById('warCount');
    if (el) el.innerText = `${filtered} / ${total}`;
}

/**
 * A war result is only authoritative once the API has archived it as
 * 'warEnded'. Files frozen at 'inWar'/'preparation' are stale partial
 * snapshots from the old scraper and must never be scored or aggregated.
 * ponytail: read-only guard; upgrade path is a one-off purge of dead files.
 */
function isWarDecided(w) {
    return w.state === 'warEnded';
}

/*
 * KPI strip on Overview — the dashboard's focal numbers. Every value is
 * derived from data already fetched by init(); nothing here hits the network.
 * ponytail: donations are the API's per-season totals, reset on each new
 * League season (~28-day cycle); upgrade path is a diff against an older
 * snapshot for a real delta.
 */
// Fan Kit resource art, only where the KPI is literally that resource.
const CAPITAL_GOLD = 'assets/fankit/resource/icon-cc-resource-capital-gold-big.webp';
function renderKpis(clan) {
    const host = document.getElementById('aboutContent');
    if (!host || !clan) return;
    // Idempotent: init, repaint and the Overview tab click all call this;
    // drop any previously rendered strip so exactly one exists.
    host.querySelector('.kpi-grid')?.remove();
    const members = clan.memberList || clan.members || [];
    const totalTrophies = members.reduce((s, m) => s + (m.trophies || 0), 0);
    const avgTrophy = members.length ? Math.round(totalTrophies / members.length) : 0;
    const donations = members.reduce((s, m) => s + (m.donations || 0), 0);
    const decided = fullWarHistory.filter(isWarDecided);
    const wins = decided.filter(w => warResult(w) === 'victory').length;
    const winRate = decided.length ? Math.round((wins / decided.length) * 100) : null;
    // Warlog also lists CWL season summaries (1 attack/member, no opponent);
    // the clan-profile W/L/D counters exclude them, so name the scope here.
    const cwl = decided.filter(w => w.attacksPerMember === 1).length;
    const raid = raidsFailed ? null : fullRaidHistory[0];
    const raidNote = raidsFailed ? 'Data unavailable: raid history failed to load' : raidsLoaded ? '' : 'Loading…';
    // #4 — raid efficiency: districts per attack + best attacker, straight
    // from the weekend's attackLog (stars credited per district attack).
    let ra = 0; const byTag = {};
    (raid?.attackLog || []).forEach(e => (e.districts || []).forEach(d => (d.attacks || []).forEach(a => {
        ra++;
        byTag[a.attacker.tag] = byTag[a.attacker.tag] || { name: a.attacker.name, stars: 0, n: 0 };
        byTag[a.attacker.tag].stars += a.stars; byTag[a.attacker.tag].n++;
    })));
    const destroyed = (raid?.attackLog || []).reduce((s, e) => s + (e.districtsDestroyed || 0), 0);
    const best = Object.values(byTag).sort((a, b) => b.stars - a.stars || b.n - a.n)[0];
    const dpa = ra ? (destroyed / ra).toFixed(2) : null;

    // #3 — town hall spread: counts per TH, a labelled mini bar chart.
    const spread = thSpread(members).map(({ th, count, pct }) =>
        `<li title="TH${th}: ${count} member${count === 1 ? '' : 's'}"><span class="kpi-bar-track" aria-hidden="true"><span class="kpi-bar-n">${count}</span><i style="--h:${pct}"></i></span><span class="kpi-bar-th" aria-hidden="true">${th}</span><span class="sr-only">Town Hall ${th}: ${count}</span></li>`).join('');

    const kpis = [
        ['Members', `${members.length}/50`, clan.clanLevel ? `Clan level ${clan.clanLevel}` : '', UI_ICONS.received],
        warsFailed ? ['War Win Rate', '—', 'Data unavailable: war history failed to load', GAME_ICONS.clanWar]
            : ['War Win Rate', winRate === null ? '—' : `${winRate}%`, decided.length ? `${wins}W of ${decided.length} wars${cwl ? `, incl. ${cwl} CWL` : ''}` : 'no decided wars yet', GAME_ICONS.clanWar],
        ['Total Trophies', totalTrophies.toLocaleString(), `avg ${avgTrophy.toLocaleString()}`, UI_ICONS.trophy],
        ['Donations', donations.toLocaleString(), 'this season', UI_ICONS.donated],
        // Enemy districts destroyed across every capital raided that weekend
        // (sum of attackLog[].districtsDestroyed), not this clan's districts.
        ['Raid Districts', raid ? String(raid.enemyDistrictsDestroyed ?? destroyed) : '—', raidNote || (raid ? `enemy, ${raidWeekendState(raid)?.key === 'ongoing' ? 'this' : 'last'} weekend` : 'no raids logged'), GAME_ICONS.district],
        ['Raid Efficiency', dpa === null ? '—' : `${dpa} d/a`, raidNote || (best ? `top: ${best.name} (${best.stars}★)` : 'attack log empty'), GAME_ICONS.sword],
    ];
    // Career totals from /players — lifetime, unlike the season donations total.
    const careers = Object.values(playerCareers);
    if (careers.length) {
        const stars = careers.reduce((s, p) => s + (p.warStars || 0), 0);
        const cap = careers.reduce((s, p) => s + (p.clanCapitalContributions || 0), 0);
        kpis.push(['War Stars (career)', stars.toLocaleString(), `${careers.length} members tracked`, UI_ICONS.warStars]);
        kpis.push(['Capital Gold', cap.toLocaleString(), 'donated to capital, lifetime', CAPITAL_GOLD]);
    }
    if (clanMeta?.countryRank?.rank) {
        kpis.push(['National Rank', `#${clanMeta.countryRank.rank}`, clanMeta.countryRank.locationName || '']);
    }
    if (clanMeta?.goldpass?.endTime) {
        const end = parseCoCDate(clanMeta.goldpass.endTime);
        const days = end ? Math.max(0, Math.ceil((end - new Date()) / 86400000)) : null;
        if (end) kpis.push(['Gold Pass Ends', `${days}d`, end.toISOString().slice(0,10), UI_ICONS.clock]);
    }
    const grid = document.createElement('div');
    grid.className = 'kpi-grid';
    grid.innerHTML = kpis.map(([label, value, sub, icon]) => `
        <div class="kpi kpi-banner">
            <p class="kpi-label">${esc(label)}</p>
            <span class="kpi-art" aria-hidden="true">${icon ? `<img class="kpi-icon" src="${esc(icon)}" alt="" width="56" height="56" loading="lazy">` : ''}</span>
            <p class="kpi-value">${esc(String(value))}</p>
            <p class="kpi-sub" title="${esc(sub)}">${esc(sub)}</p>
        </div>`).join('') + `
        <div class="kpi kpi-banner kpi-banner-chart">
            <p class="kpi-label">TH Spread <span class="kpi-axis">members / TH level</span></p>
            <ul class="kpi-bars" role="list" aria-label="Members per Town Hall level">${spread}</ul>
            <p class="kpi-sub">avg ${(members.length ? members.reduce((s, m) => s + (m.townHallLevel || 0), 0) / members.length : 0).toFixed(1)} · max TH${Math.max(0, ...members.map(m => m.townHallLevel || 0))}</p>
        </div>`;
    host.insertBefore(grid, host.firstChild);
    host.classList.add('about-with-kpis');
}

function updateHeader(name, badgeUrl) {
    const title = document.getElementById('pageTitle');
    const badge = document.getElementById('clanBadge');
    if (title) title.innerText = name;
    const crumb = document.getElementById('crumbClan');
    if (crumb && name) crumb.textContent = name;
    if (badge && badgeUrl) {
        badge.src = badgeUrl;
        badge.classList.remove('hidden');
    }
}

window.syncData = async () => {
    const btns = document.querySelectorAll('.sync-btn');
    btns.forEach(b => b.classList.add('syncing'));
    // Captured before the reload so the comparison is against what this tab was
    // already showing, not against the state it is about to have.
    const previous = freshnessAt;
    try {
        await init();
        historyFingerprint = null;
        await refreshLazyViews();
        if (activeWarFilename) {
            const warData = fullWarHistory.find(w => w.filename === activeWarFilename);
            if (warData) renderWarDetail(warData, fullWarHistory);
        }
        showRefreshToast(refreshToast(await syncReport(previous), loadFailures));
    } catch (e) {
        console.error("Sync failed", e);
        showRefreshToast(refreshToast(null, ['dashboard data']));
    } finally {
        setTimeout(() => btns.forEach(b => b.classList.remove('syncing')), 500);
    }
};
function showRefreshToast(msg) {
    toast(msg.retry ? { ...msg, action: { label: 'Retry', onClick: () => window.syncData() } } : msg);
}

// --- Lazy profile / rankings loading ------------------------------------
// Profiles (~4.6MB decoded) and rankings (~960KB) are fetched only when the
// profile dialog or the Rankings view needs them.

function resetLazyData() {
    playerProfiles = {};
    playerProfileSnapshotAt = '';
    latestProfiles = { players: playerProfiles, at: '' };
    profilePromises = new Map();
    allProfilesPromise = null;
    rankingSnapshots = undefined;
    rankingPromise = null;
}

// Merge an aggregate `{fetchedAt, players}` payload into the lazy profile
// state; null when the payload has no players map.
function adoptProfiles(payload) {
    if (!payload?.players) return null;
    const at = payload.fetchedAt || '';
    playerProfiles = { ...playerProfiles, ...payload.players };
    latestProfiles = { players: playerProfiles, at: at || latestProfiles.at || playerProfileSnapshotAt };
    if (at) playerProfileSnapshotAt = at;
    return playerProfiles;
}

// One aggregate profiles fetch (war-preference filter / per-tag fallback),
// cached for this init().
async function ensureAllProfiles() {
    if (allProfilesPromise) return allProfilesPromise;
    allProfilesPromise = (async () => {
        let profiles = null;
        try { profiles = await fetchPlayerProfiles(); } catch (e) { console.warn('Could not load player profiles.', e); }
        return adoptProfiles(profiles);
    })();
    return allProfilesPromise;
}

// Per-tag profile for the dialog: the single-tag history route first, the
// aggregate file as fallback (older Worker, or static snapshot). Never throws.
export async function ensurePlayerProfile(tag) {
    if (!tag) return null;
    if (playerProfiles[tag]) return playerProfiles[tag];
    if (profilePromises.has(tag)) return profilePromises.get(tag);
    const pending = (async () => {
        let profile = null;
        try {
            profile = typeof api.fetchPlayerProfile === 'function'
                ? await api.fetchPlayerProfile(tag)
                : await fetchHistory(`player-profiles/${encodeURIComponent(tag)}`);
        } catch (e) { console.warn('Could not load player profile.', e); }
        // A Worker without the per-tag route answers with the whole aggregate;
        // that already is the fallback, so adopt it instead of fetching twice.
        if (profile?.players && !profile.tag) {
            adoptProfiles(profile);
            allProfilesPromise ||= Promise.resolve(playerProfiles);
            profile = playerProfiles[tag] || null;
        }
        if (!profile) profile = (await ensureAllProfiles())?.[tag] || null;
        if (profile) {
            playerProfiles[tag] = profile;
            latestProfiles.players[tag] = profile;
            latestProfiles.at ||= playerProfileSnapshotAt;
        }
        return profile || null;
    })().catch(() => null).finally(() => profilePromises.delete(tag));
    profilePromises.set(tag, pending);
    return pending;
}

// Rankings snapshot, fetched once per init(); undefined = loading, null = failed.
export async function ensureRankings() {
    if (rankingPromise) return rankingPromise;
    rankingPromise = (async () => {
        let snap = null;
        try { snap = await fetchRankings(); } catch (e) { console.warn('Could not load rankings.', e); }
        rankingSnapshots = snap;
        if (snap === null && !loadFailures.includes('leaderboards')) loadFailures.push('leaderboards');
        currentRankingType = document.getElementById('rankingType')?.value || currentRankingType;
        currentRankingScope = document.getElementById('rankingScope')?.value || currentRankingScope;
        renderRankings(rankingSnapshots, currentRankingType, currentRankingScope, rankingShowAll ? 200 : 50);
        return snap;
    })();
    return rankingPromise;
}

async function handleWarPreferenceChange() {
    // Profiles are lazy: the filter needs them for every member before it can
    // match anything. Load the aggregate once, then redraw.
    if (document.getElementById('memberWarPreferenceFilter')?.value) await ensureAllProfiles();
    updateDisplay();
}

// Re-init (sync button / poll): refetch the lazy data the screen is showing.
async function refreshLazyViews() {
    if (document.getElementById('memberWarPreferenceFilter')?.value) {
        await ensureAllProfiles();
        updateDisplay();
    }
    if (parseRoute(window.location.hash).view === 'rankings') await ensureRankings();
    const dialog = document.getElementById('playerProfileDialog');
    if (!dialog?.open) return;
    const tag = dialog.dataset.playerTag;
    const profile = tag ? await ensurePlayerProfile(tag) : null;
    const content = document.getElementById('playerProfileContent');
    if (profile && content && dialog.dataset.playerTag === tag) content.innerHTML = renderPlayerProfile(profile, {fetchedAt: playerProfileSnapshotAt});
}

function preRoute() {
    const hash = window.location.hash.replace('#', '');
    const names = ['about', 'members', 'war', 'stats', 'raids', 'rankings', 'cards'];
    if (!document.getElementById('tab-about')) return;
    let target = 'about';
    if (hash.startsWith('war')) target = 'war';
    else if (hash.startsWith('raids')) target = 'raids';
    else if (hash.startsWith('cards')) target = 'cards';
    else if (names.includes(hash)) target = hash;
    markActiveTab(document.getElementById(`tab-${target}`));
}

async function init() {
    loadFailures = [];
    resetLazyData();
    try {
        const clanData = await fetchClanData();
        latestClanData = clanData;
        clanFailed = false;
        setRankingOwners(clanData);
        allMembers = clanData.memberList || clanData.members || [];
        populateMemberTownHallFilter();
        updateDisplay();
        renderAbout(latestClanData, clanMeta);
        bindAboutPageEvents();
        updateHeader(clanData.name, CLAN_BADGE);
    } catch (e) { loadFailures.push("clan data"); console.error("Could not load latest clan data.", e); clanFailed = true; latestClanData = null; updateDisplay(); const h = document.getElementById("aboutContent"); if (h) h.innerHTML = errorState("overview"); }

    try {
        const memberIndex = await fetchMembersIndex();
        // Only dates with a snapshot are pickable; default = newest snapshot.
        availableMemberDates = memberSnapshotDates(memberIndex);
        const bestDefaultDate = availableMemberDates[0];
        if (fp) fp.destroy();
        fp = flatpickr("#memberDate", {
            defaultDate: bestDefaultDate, enable: availableMemberDates, dateFormat: "Y-m-d",
            disableMobile: true,
            onChange: function(selectedDates, dateStr) { handleMemberDateChange(dateStr); }
        });
    } catch (e) { console.warn("Could not setup member date filters.", e); }

    // Optional enrichments, independent of the war archive. Each fetch
    // resolves null on failure; a null meta renders as a CWL error state.
    // Profiles are lazy (profile dialog / war-preference filter): see ensurePlayerProfile.
    const [careers, meta] = await Promise.all([
        fetchPlayerCareers(), fetchMeta()]);
    playerCareers = careers?.players || {};
    playerCareerSnapshotAt = careers?.fetchedAt || '';
    clanMeta = meta;
    initFreshness(meta);
    updateDisplay();
    // The About page renders before meta arrives, so repaint it now that the
    // CWL group and league table are known.
    if (latestClanData) { renderAbout(latestClanData, clanMeta); bindAboutPageEvents(); }
    try {
        const warIndex = await fetchWarIndex();
        warsFailed = false;
        const warDataPromises = warIndex.reverse().map(async (filename) => {
            try {
                const data = await fetchWarData(filename);
                return { ...data, filename };
            } catch (e) { return null; }
        });
        fullWarHistory = (await Promise.all(warDataPromises)).filter(w => w !== null);
        renderWarRaidAnalytics(fullWarHistory, undefined);

        const warlog = await fetchWarLog();

        // Warlog = last ~50 finished wars with the authoritative result but no
        // per-player data. A snapshot frozen mid-war is promoted in place from
        // its warlog entry (same war, endTime a second or two apart), which
        // keeps the roster and finally settles the score.
        warLogHistory = mergeWarLog(fullWarHistory, warlog?.items);
        fullWarHistory = [...fullWarHistory, ...warLogHistory];
        filterWarHistory();
        // Clan/KPI pass ran before these arrived — repaint members & KPIs.
        updateDisplay();
        if (latestClanData) { const g = document.querySelector('#aboutContent .kpi-grid'); g?.remove(); renderKpis(latestClanData); }
        setupWarHistoryPickers();
    } catch (e) { loadFailures.push("war history"); console.error("Could not load war history.", e); warsFailed = true; filterWarHistory(); renderWarRaidAnalytics(null, undefined); }

    // The Rankings view renders its skeleton; the fetch itself happens in
    // ensureRankings() the first time the view is opened (undefined = loading).
    rankingSnapshots = undefined;
    rankingPromise = null;
    renderRankings(rankingSnapshots,
        document.getElementById('rankingType')?.value || 'players',
        document.getElementById('rankingScope')?.value || 'global', rankingShowAll ? 200 : 50);

    try {
        const raidIndex = await fetchRaidIndex();
        raidsFailed = false;
        const raidDataPromises = raidIndex.reverse().map(async (filename) => {
            try {
                const data = await fetchRaidData(filename);
                const items = data.items || [data];
                return items.map(item => ({ ...item, filename }));
            } catch (e) { return null; }
        });
        const raidResults = await Promise.all(raidDataPromises);
        fullRaidHistory = raidResults.flat().filter(r => r !== null);
        raidsLoaded = true;
        renderWarRaidAnalytics(warsFailed ? null : fullWarHistory, fullRaidHistory);
        setupRaidCalendar();
        handleInitialRoute();
    } catch (e) { loadFailures.push("raid history"); console.error("Could not load raid history.", e); raidsFailed = true; renderWarRaidAnalytics(warsFailed ? null : fullWarHistory, null); switchRaidSubView(document.querySelector('#section-raids .sub-tab-btn.active')?.id.replace('raid-subtab-', '') || 'summary', false); handleInitialRoute(); }
}

function setupRaidCalendar() {
    const calendarEl = document.getElementById('raidWeekendCalendar');
    if (!calendarEl || fullRaidHistory.length === 0) return;

    const getDateStr = (d) => {
        const year = d.getUTCFullYear();
        const month = String(d.getUTCMonth() + 1).padStart(2, '0');
        const day = String(d.getUTCDate()).padStart(2, '0');
        return `${year}-${month}-${day}`;
    };

    const enabledDates = [];
    fullRaidHistory.forEach(r => {
        let current = parseCoCDate(r.startTime);
        const end = parseCoCDate(r.endTime);
        while (current <= end) {
            enabledDates.push(getDateStr(current));
            current.setUTCDate(current.getUTCDate() + 1);
        }
    });

    if (raidFp) raidFp.destroy();
    raidFp = flatpickr(calendarEl, {
        enable: enabledDates,
        dateFormat: "Y-m-d",
        defaultDate: enabledDates[0],
        disableMobile: true,
        onChange: (selectedDates) => {
            if (selectedDates.length === 0) return;
            const sel = selectedDates[0];
            const selectedStr = `${sel.getFullYear()}-${String(sel.getMonth() + 1).padStart(2, '0')}-${String(sel.getDate()).padStart(2, '0')}`;
            
            const idx = fullRaidHistory.findIndex(r => {
                let check = parseCoCDate(r.startTime);
                const rEnd = parseCoCDate(r.endTime);
                while (check <= rEnd) {
                    if (getDateStr(check) === selectedStr) return true;
                    check.setUTCDate(check.getUTCDate() + 1);
                }
                return false;
            });

            if (idx !== -1) {
                currentRaidIndex = idx;
                const activeSubTab = document.querySelector('#section-raids .sub-tab-btn.active')?.id.replace('raid-subtab-', '') || 'summary';
                switchRaidSubView(activeSubTab);
            }
        }
    });

    currentRaidIndex = 0;
    switchRaidSubView('summary', false);
}

function setupWarHistoryPickers() {
    warHistoryPickers.forEach(p => p.destroy());
    const startEl = document.getElementById('warStartDate');
    const endEl = document.getElementById('warEndDate');
    if (!startEl || !endEl) return;
    const sP = flatpickr(startEl, { 
        dateFormat: "Y-m-d", 
        disableMobile: true,
        onChange: (selectedDates) => {
            if (selectedDates.length > 0) eP.set('minDate', selectedDates[0]);
            filterWarHistory(); 
        } 
    });
    const eP = flatpickr(endEl, { 
        dateFormat: "Y-m-d", 
        disableMobile: true,
        onChange: (selectedDates) => {
            if (selectedDates.length > 0) sP.set('maxDate', selectedDates[0]);
            filterWarHistory(); 
        } 
    });
    warHistoryPickers = [sP, eP];
}

function handleInitialRoute() {
    if (latestClanData) renderKpis(latestClanData);
    const route = parseRoute(window.location.hash);
    routedHash = window.location.hash;
    // Unknown hash: show Overview and replace the bad entry (replaceState fires no hashchange).
    if (route.fallback) { history.replaceState(null, '', '#about'); routedHash = '#about'; }
    switchView(route.view, false);
    if (route.view === 'stats') {
        renderCharts(warsFailed ? null : fullWarHistory, document.getElementById('statsTimeRange')?.value || 'month');
        renderRaidAttendance(raidsFailed ? null : fullRaidHistory, allMembers);
    } else if (route.view === 'raids') switchRaidSubView(route.sub, false);
    else if (route.view === 'rankings') ensureRankings();
    else if (route.view === 'cards') openCardStudio(latestClanData, route.query, toast);
    else if (route.view === 'war') {
        if (route.detail) loadWarDetail(route.detail, false);
        else showWarList(false);
    }
}

// Every programmatic hash write goes through here so the hashchange listener
// can skip the echo of a view the click handler already rendered.
let routedHash = null;
function setHash(h) {
    routedHash = `#${h}`;
    window.location.hash = h;
}
window.addEventListener('hashchange', () => {
    if (window.location.hash !== routedHash) handleInitialRoute();
});

function bindAboutPageEvents() {
    const btn = document.getElementById('viewWarHistoryBtn');
    if (btn) btn.onclick = () => { switchView('war'); };
    // Loading screen picker (P15-LOADING): both nodes are re-created by every renderAbout().
    const pick = document.getElementById('loadingBtn');
    const dialog = document.getElementById('loadingDialog');
    if (!pick || !dialog) return;
    pick.onclick = () => {
        dialog.showModal();
        dialog.querySelector('.lb-tile[aria-pressed="true"]')?.focus();
    };
    dialog.onclose = () => pick.focus();
    dialog.onclick = event => {
        if (event.target === dialog || event.target.closest('[data-loading-close]')) { dialog.close(); return; }
        const tile = event.target.closest('.lb-tile');
        if (!tile) return;
        const ls = getLoadingScreen(tile.dataset.loading);
        if (!ls) return;
        saveLoadingId(ls.id);
        document.querySelector('#aboutContent .ci-banner')?.style.setProperty('--ci-loading', `url('${ls.file}')`);
        dialog.querySelectorAll('.lb-tile').forEach(t => t.setAttribute('aria-pressed', String(t === tile)));
        dialog.close();
    };
}

async function handleMemberDateChange(dateValue, shouldFetch = true) {
    if (!dateValue) return;
    const snapshotName = `members_${dateValue.replace(/-/g, '')}.json`;
    try {
        let data = await fetchHistoricalMembers(snapshotName);
        allMembers = data.memberList || data.members || [];
        // Pin career data to the same date as the roster, so the historical
        // view never silently mixes "Roster: Sept 16, Careers: Oct 5". A
        // missing player snapshot hides career-only fields instead.
        const careers = await fetchPlayerCareersForDate(dateValue);
        playerCareers = (careers && careers.players) || {};
        playerCareerSnapshotAt = careers?.fetchedAt || '';
        // Profiles exist only for the newest snapshot: restore them there,
        // clear them for any older date.
        const newest = dateValue === availableMemberDates[0];
        playerProfiles = newest ? latestProfiles.players : {};
        playerProfileSnapshotAt = newest ? latestProfiles.at : '';
        populateMemberTownHallFilter();
        updateDisplay();
    } catch (e) {
        // The roster falls back to the newest snapshot, so the picker must say so.
        const fb = await fetchClanData(); allMembers = fb.memberList || fb.members || [];
        if (fp && availableMemberDates[0]) fp.setDate(availableMemberDates[0], false);
        playerProfiles = latestProfiles.players; playerProfileSnapshotAt = latestProfiles.at;
        updateDisplay();
    }
}

function filterWarHistory() {
    if (warsFailed) { updateWarCount('—', '—'); renderWarOverview(null); renderWarHistory(null); return; }
    const startVal = document.getElementById('warStartDate')?.value.replace(/-/g, '') || '';
    const endVal = document.getElementById('warEndDate')?.value.replace(/-/g, '') || '';
    const query = document.getElementById('warSearch')?.value || '';
    let filtered = fullWarHistory.filter(w => {
        const warDate = w.startTime.substring(0, 8);
        if (startVal && warDate < startVal) return false;
        if (endVal && warDate > endVal) return false;
        
        if (currentWarFilter !== 'all') {
            // Victory/Defeat/Draw filters describe outcomes; an undecided
            // snapshot has no outcome and must not appear under any of them.
            if (!isWarDecided(w)) return false;
            if (warResult(w) !== currentWarFilter) return false;
        }
        
        return matchesWarQuery(w, query);
    });
    updateWarCount(filtered.length, fullWarHistory.length);
    renderWarOverview(fullWarHistory);
    const sortKey = document.getElementById('warSort')?.value || 'newest';
    renderWarHistory(filtered, { sortKey, filtered: filtered.length !== fullWarHistory.length || sortKey !== 'newest' || !!query });
}

function populateMemberTownHallFilter() {
    const select = document.getElementById('memberTownHallFilter');
    if (!select) return;
    const selected = select.value;
    const levels = [...new Set(allMembers.map(m => Number(m.townHallLevel)).filter(Number.isFinite))].sort((a, b) => b - a);
    select.innerHTML = '<option value="">All TH</option>' + levels.map(level => `<option value="${level}">TH${level}</option>`).join('');
    if (levels.includes(Number(selected))) select.value = selected;
}

function updateDisplay() {
    if (clanFailed) { updateMemberCount('—'); renderMembers(null); return; }
    const sortKey = document.getElementById('sortBy')?.value || 'league';
    const shownPlayers = new Set(allMembers.map(member => member.tag));
    const activeProfiles = Object.fromEntries(Object.entries(playerProfiles).filter(([tag]) => shownPlayers.has(tag)));
    const rosterDate = document.getElementById('memberDate')?.value;
    const newestRoster = rosterDate === availableMemberDates[0];
    const careersMatchRoster = newestRoster || playerCareerSnapshotAt.slice(0, 10) === rosterDate;
    const profilesMatchRoster = newestRoster || playerProfileSnapshotAt.slice(0, 10) === rosterDate;
    let filtered = allMembers.filter(m => currentRoleFilter === 'all' || m.role === currentRoleFilter);
    filtered = filterMembers(filtered, {
        query: document.getElementById('memberSearch')?.value || '',
        townHall: document.getElementById('memberTownHallFilter')?.value || '',
        warPreference: document.getElementById('memberWarPreferenceFilter')?.value || '',
        profiles: profilesMatchRoster ? activeProfiles : {},
    });
    updateMemberCount(filtered.length);
    const careersForRoster = careersMatchRoster ? playerCareers : {};
    filtered.sort((a, b) => {
        if (sortKey === 'role') return (roleWeight[b.role] || 0) - (roleWeight[a.role] || 0);
        if (sortKey === 'net') return ((b.donations||0)-(b.donationsReceived||0)) - ((a.donations||0)-(a.donationsReceived||0));
        // /players fields live outside the clan snapshot; join via careers map.
        if (sortKey === 'warStars') return (careersForRoster[b.tag]?.warStars || 0) - (careersForRoster[a.tag]?.warStars || 0);
        if (sortKey === 'bestTrophies') return (careersForRoster[b.tag]?.bestTrophies || 0) - (careersForRoster[a.tag]?.bestTrophies || 0);
        if (sortKey === 'league') {
            const lA = a.leagueTier?.id || a.league?.id || 0; const lB = b.leagueTier?.id || b.league?.id || 0;
            return lA !== lB ? lB - lA : (b.trophies || 0) - (a.trophies || 0);
        }
        return (b[sortKey] || 0) - (a[sortKey] || 0);
    });
    renderMembers(filtered, careersForRoster, { sortKey, total: allMembers.length });
}

function setRoleFilter(role, btn) {
    currentRoleFilter = role;
    document.querySelectorAll('#section-members .sub-tab-btn').forEach(b => { b.classList.remove('active'); b.setAttribute('aria-pressed', 'false'); });
    btn.classList.add('active'); btn.setAttribute('aria-pressed', 'true'); updateDisplay();
}

function setWarResultFilter(filter, btn) {
    currentWarFilter = filter;
    document.querySelectorAll('#section-war .wt-results .sub-tab-btn').forEach(b => { b.classList.remove('active'); b.setAttribute('aria-pressed', 'false'); });
    btn.classList.add('active'); btn.setAttribute('aria-pressed', 'true');
    filterWarHistory();
}

async function loadWarDetail(filename, updateHash = true) {
    const warData = fullWarHistory.find(w => w.filename === filename);
    if (warData) {
        activeWarFilename = filename;
        document.getElementById('warMainHeader')?.classList.add('hidden');
        document.getElementById('warListView')?.classList.add('hidden');
        document.getElementById('warDetailView')?.classList.remove('hidden');
        document.getElementById('warHistoryControls')?.classList.add('hidden');
        renderWarDetail(warData, fullWarHistory);
        if (updateHash) setHash(`war/details/${filename.replace('.json', '')}`);
    } else {
        // Stale or mistyped deep link: show the list and drop the bad hash.
        showWarList(false);
        history.replaceState(null, '', '#war');
        routedHash = '#war';
        if (!warsFailed) toast('War not found · showing war history');
    }
}

function showWarList(updateHash = true) {
    activeWarFilename = null;
    switchView('war', false);
    document.getElementById('warMainHeader')?.classList.remove('hidden');
    document.getElementById('warListView')?.classList.remove('hidden');
    document.getElementById('warDetailView')?.classList.add('hidden');
    document.getElementById('warHistoryControls')?.classList.remove('hidden');
    if (updateHash) setHash('war');
}

window.loadWarDetail = loadWarDetail;

// Profile dialog trend: loading skeleton, then the series, [] or null (error).
async function loadPlayerTrend(tag) {
    const host = () => document.querySelector('#playerProfileContent [data-profile-trend]');
    const metric = () => document.querySelector('#playerProfileContent [data-trend-metric]')?.value;
    if (host()) host().innerHTML = renderPlayerTrend(undefined);
    const trend = await fetchPlayerTrend(tag);
    playerTrendCache.set(tag, trend);
    if (host() && document.getElementById('playerProfileDialog')?.dataset.playerTag === tag) host().innerHTML = renderPlayerTrend(trend, metric());
}

document.addEventListener('DOMContentLoaded', () => {
    preRoute();
    init().then(pollHistoryUpdates).catch(e => console.warn('Initial load failed', e));
    autoRefreshTimer ||= setInterval(pollHistoryUpdates, 60000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) pollHistoryUpdates(); });
    document.getElementById('tab-about')?.addEventListener('click', () => { switchView('about'); if (latestClanData) { renderAbout(latestClanData, clanMeta); renderKpis(latestClanData); } bindAboutPageEvents(); });
    document.getElementById('tab-members')?.addEventListener('click', () => {
        switchView('members');
        const all = document.querySelector('#section-members [data-role="all"]');
        if (all) setRoleFilter('all', all); else { currentRoleFilter = 'all'; updateDisplay(); }
    });
    document.getElementById('tab-war')?.addEventListener('click', () => { 
        showWarList();
        const all = document.querySelector('#section-war .wt-results [data-war-filter="all"]');
        if (all) setWarResultFilter('all', all); else { currentWarFilter = 'all'; filterWarHistory(); }
    });
    document.getElementById('tab-stats')?.addEventListener('click', () => { 
        switchView('stats'); 
        renderCharts(warsFailed ? null : fullWarHistory, document.getElementById('statsTimeRange')?.value || 'month');
        renderRaidAttendance(raidsFailed ? null : fullRaidHistory, allMembers);
    });
    document.getElementById('tab-cards')?.addEventListener('click', () => { switchView('cards'); openCardStudio(latestClanData, '', toast); });
    document.getElementById('tab-raids')?.addEventListener('click', () => { switchView('raids'); switchRaidSubView('summary'); });
    document.getElementById('tab-rankings')?.addEventListener('click', () => {
        switchView('rankings');
        currentRankingType = document.getElementById('rankingType')?.value || 'players';
        currentRankingScope = document.getElementById('rankingScope')?.value || 'global';
        // Skeleton stays until the lazy fetch resolves; ensureRankings caches.
        renderRankings(rankingSnapshots, currentRankingType, currentRankingScope, rankingShowAll ? 200 : 50);
        ensureRankings();
    });
    if (!rankingsControlBound) {
        const redrawRankings = () => {
            currentRankingType = document.getElementById('rankingType')?.value || 'players';
            currentRankingScope = document.getElementById('rankingScope')?.value || 'global';
            renderRankings(rankingSnapshots, currentRankingType, currentRankingScope, rankingShowAll ? 200 : 50);
            ensureRankings();
        };
        document.getElementById('rankingType')?.addEventListener('change', redrawRankings);
        document.getElementById('rankingScope')?.addEventListener('change', redrawRankings);
        document.getElementById('rankingWindowToggle')?.addEventListener('click', event => {
            rankingShowAll = !rankingShowAll;
            event.currentTarget.setAttribute('aria-expanded', String(rankingShowAll));
            event.currentTarget.textContent = rankingShowAll ? 'Show top 50' : 'See 200-entry preview';
            redrawRankings();
        });
        rankingsControlBound = true;
    }
    document.getElementById('raid-subtab-summary')?.addEventListener('click', () => switchRaidSubView('summary'));
    document.getElementById('raid-subtab-attacks')?.addEventListener('click', () => switchRaidSubView('attacks'));
    document.getElementById('raid-subtab-defenses')?.addEventListener('click', () => switchRaidSubView('defenses'));
    
    document.addEventListener('click', (e) => {
        const card = e.target.closest('a.war-card[data-war-file]');
        if (card && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey && e.button === 0) {
            e.preventDefault();
            loadWarDetail(card.getAttribute('data-war-file'));
        }
        const btn = e.target.closest('.raid-sort-btn');
        if (btn) {
            const table = btn.getAttribute('data-table');
            const sortKey = btn.getAttribute('data-sort');
            setRaidSort(table, sortKey);
            switchRaidSubView(table, false);
        }
    });

    document.getElementById('resetRaidSort')?.addEventListener('click', () => {
        const activeSubTab = document.querySelector('#section-raids .sub-tab-btn.active')?.id.replace('raid-subtab-', '') || 'summary';
        resetRaidSort(activeSubTab);
        switchRaidSubView(activeSubTab, false);
    });

    document.getElementById('statsTimeRange')?.addEventListener('change', (e) => { renderCharts(warsFailed ? null : fullWarHistory, e.target.value); });
    document.getElementById('sortBy')?.addEventListener('change', updateDisplay);
    document.getElementById('memberSearch')?.addEventListener('input', updateDisplay);
    document.getElementById('memberTownHallFilter')?.addEventListener('change', updateDisplay);
    document.getElementById('memberWarPreferenceFilter')?.addEventListener('change', handleWarPreferenceChange);
    document.getElementById('playerProfileDialog')?.addEventListener('click', event => {
        if (event.target === event.currentTarget || event.target.closest('[data-profile-close]')) event.currentTarget.close();
        if (event.target.closest('[data-trend-retry]')) loadPlayerTrend(event.currentTarget.dataset.playerTag);
    });
    document.getElementById('playerProfileDialog')?.addEventListener('change', event => {
        if (event.target.matches('[data-trend-metric]')) {
            const points = playerTrendCache.get(document.getElementById('playerProfileDialog').dataset.playerTag);
            document.querySelector('[data-profile-trend]').innerHTML = renderPlayerTrend(points, event.target.value);
        }
    });
    document.getElementById('memberList')?.addEventListener('click', async event => {
        // Column headers drive the same state as #sortBy, so the two never disagree.
        const sortBtn = event.target.closest('[data-sort-key]');
        if (sortBtn) {
            const key = sortBtn.dataset.sortKey;
            document.getElementById('sortBy').value = key;
            updateDisplay();
            document.querySelector(`#memberList [data-sort-key="${key}"]`)?.focus();
            return;
        }
        if (event.target.closest('[data-members-reset]')) {
            document.getElementById('resetMembersFilters')?.click();
            document.getElementById('memberSearch')?.focus();
            return;
        }
        const button = event.target.closest('[data-player-tag]');
        if (!button) return;
        const tag = button.dataset.playerTag;
        const rosterDate = document.getElementById('memberDate')?.value;
        const newestRoster = rosterDate === availableMemberDates[0];
        const dialog = document.getElementById('playerProfileDialog');
        const content = document.getElementById('playerProfileContent');
        if (!dialog || !content) return;
        button.disabled = true;
        // Profiles are lazy: the newest roster loads just this one player; older
        // dates never have full profiles and use the limited fallback.
        let matchingProfile = null;
        if (newestRoster || playerProfileSnapshotAt.slice(0, 10) === rosterDate) {
            matchingProfile = await ensurePlayerProfile(tag);
        }
        const profile = matchingProfile || memberProfileFallback(
            allMembers.find(member => member.tag === tag), playerCareers[tag],
            latestClanData ? { tag: latestClanData.tag, name: latestClanData.name } : null);
        dialog.dataset.playerTag = tag;
        content.innerHTML = renderPlayerProfile(profile, {fetchedAt: playerProfileSnapshotAt});
        dialog.showModal();
        if (!profile) {
            button.disabled = false;
            return;
        }
        try { await loadPlayerTrend(tag); } finally { button.disabled = false; }
    });
    document.getElementById('backToWarList')?.addEventListener('click', () => showWarList());
    document.getElementById('resetMembersFilters')?.addEventListener('click', () => {
        document.getElementById('sortBy').value = 'league';
        document.getElementById('memberSearch').value = '';
        document.getElementById('memberTownHallFilter').value = '';
        document.getElementById('memberWarPreferenceFilter').value = '';
        const all = document.querySelector('#section-members [data-role="all"]');
        if (all) setRoleFilter('all', all); else { currentRoleFilter = 'all'; updateDisplay(); }
    });
    document.getElementById('resetWarFilters')?.addEventListener('click', () => {
        const start = document.getElementById('warStartDate');
        const end = document.getElementById('warEndDate');
        if (start) start.value = '';
        if (end) end.value = '';
        const search = document.getElementById('warSearch'); if (search) search.value = '';
        const sort = document.getElementById('warSort'); if (sort) sort.value = 'newest';
        warHistoryPickers.forEach(p => { p.clear(); p.set('minDate', null); p.set('maxDate', null); });
        currentWarFilter = 'all';
        const allWar = document.querySelector('#section-war .wt-results [data-war-filter="all"]');
        if (allWar) setWarResultFilter('all', allWar); else filterWarHistory();
    });
    document.querySelectorAll('#section-members .sub-tab-btn').forEach(btn => { 
        if (btn.hasAttribute('data-role')) {
            btn.addEventListener('click', () => setRoleFilter(btn.getAttribute('data-role'), btn)); 
        }
    });
    document.getElementById('warSearch')?.addEventListener('input', filterWarHistory);
    document.getElementById('warSort')?.addEventListener('change', filterWarHistory);
    document.getElementById('warHistoryList')?.addEventListener('click', (e) => {
        if (e.target.closest('[data-war-reset]')) document.getElementById('resetWarFilters')?.click();
    });
    document.querySelectorAll('#section-war .sub-tab-btn').forEach(btn => {
        if (btn.hasAttribute('data-war-filter')) {
            btn.addEventListener('click', () => setWarResultFilter(btn.getAttribute('data-war-filter'), btn));
        }
    });
    document.addEventListener('click', () => { document.querySelectorAll('.info-tooltip').forEach(t => t.classList.remove('active')); });

    document.getElementById('themeToggle')?.addEventListener('click', () => {
        const html = document.documentElement;
        const next = html.dataset.theme === 'day' ? 'night' : 'day';
        html.dataset.theme = next;
        saveTheme(next);
        // Chart.js colors are computed once at build time — re-render them.
        renderCharts(warsFailed ? null : fullWarHistory, document.getElementById('statsTimeRange')?.value || 'month');
    });
    // Follow live OS scheme changes until the user picks a theme with the toggle.
    window.matchMedia('(prefers-color-scheme: light)').addEventListener('change', e => {
        const next = osTheme(readTheme(), e.matches);
        if (!next || document.documentElement.dataset.theme === next) return;
        document.documentElement.dataset.theme = next;
        renderCharts(warsFailed ? null : fullWarHistory, document.getElementById('statsTimeRange')?.value || 'month');
    });
});
