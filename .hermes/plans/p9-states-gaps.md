# P9-STATES — loading / empty / error gap table (before fixes)

Worktree `99N-p9-states` @ c335c8b. Served with `python3 -m http.server 8821`.
Browser: session `p9-states`, `Fetch.enable` on `*/data/*`; `Fetch.failRequest
(errorReason=Failed)` for errors, `Fetch.fulfillRequest` with an empty shape for
empties, requests held un-answered for loading. Each row read via `innerText`,
skeleton count (`.sk,[data-skeleton]`), Retry button heights.

Legend: OK = correct state; GAP = wrong/missing (what was observed).

| Host | data file(s) | loading (skeleton?) | empty (data present but []) | error (fetch fails → Retry?) | how verified |
|---|---|---|---|---|---|
| Overview `#aboutContent` | clan_stats_index + clan_stats/* | OK — 8 `.sk` held while index paused | OK — memberList [] → `0 / 50`, avg 0, no NaN | OK — "Data unavailable … Retry" (44px <1024; **32px at ≥1024**, `.btn-reset` min-height 32) | fail-clan, empty-clan (memberList []), hold-all |
| KPI strip (in `#aboutContent`) | clan + war + raid + players + meta | n/a (part of overview skeleton) | OK — "no decided wars yet" / "no raids logged" for real [] | GAP — war index fails → "no decided wars yet"; raid index fails → "no raids logged" (failure reported as empty) | fail-war, fail-raid, empty-war-index |
| CWL panel (in `#aboutContent`) | meta.json | GAP — first paint (before meta) says "Not in a season" | OK — `cwl.state=notInSeason` → "Not in a season" (cwl.test) | GAP — meta.json fails → "Not in a season" (a failure read as a quiet season); also Overview tab click re-renders without meta | fail-meta, grep app.js:702 `renderAbout(latestClanData)` |
| Members `#memberList` | clan_stats/* | OK — 6 `.sk` | OK — "No members in this snapshot" / "No members match" + Reset | GAP — clan fails → "No members in this snapshot. Pick another date." + count `0 / 50`; no Retry | fail-clan |
| Wars `#warOverview` | war_stats_index + war_stats/* + warlog | GAP — empty `<section>` (0 `.sk`) | GAP — six tiles of 0 ("Total wars 0"), no message | GAP — same zero tiles; no Retry | hold-all, empty-war-index, fail-war |
| Wars `#warHistoryList` | war_stats_index + war_stats/* | GAP — blank (0 `.sk`) | GAP — "No wars match / No wars archived yet" (heading says "match" with no filter) | GAP — init writes emptyState, but the Wars tab click re-renders it to "No wars match"; count `0 / 0` | hold-all, empty-war-index, fail-war (tab click vs deep link) |
| War detail `#warDetailView` | war_stats/* | n/a (renders from loaded list) | OK — "No members match" for filtered roster | OK — unknown/failed file falls back to list (list carries the error/Retry) | deep link `#war/details/nope`, deep link + fail-war |
| Stats charts `#starsTrendContainer` / `#efficiencyContainer` | war_stats/* | OK — `data-state=loading` shimmer | GAP — no wars at all → `renderCharts` returns early: stays `loading` forever, range note blank | GAP — same as empty: shimmer never ends | empty-war-index, fail-war |
| Stats `#topPerformersContainer` | war_stats/* | OK — 7 `.sk` | GAP — 7 `.sk` forever when no wars | GAP — 7 `.sk` forever | empty-war-index, fail-war |
| Stats `#warAnalytics` | war_stats/* | OK — skeleton | OK — "No finished wars with attack snapshots are archived." | GAP — failure shown as that empty sentence, no Retry | fail-war |
| Stats `#raidAnalytics` | raid_stats/* | OK — skeleton | OK — "No raid snapshots are archived." | GAP — failure shown as empty sentence, no Retry | fail-raid |
| Stats `#raidAttendanceSummary` | raid_stats/* + clan | OK — 4 `.sk` | OK — "No raid weekend archived yet." | GAP — raid fails → same empty sentence. (clan fails → "31 / ?", attendance 0% — no NaN, left as is) | fail-raid, fail-clan |
| Raids `#raidDashboard` + `#raidWeekendState` | raid_stats/* | GAP — blank (0 `.sk`) | OK — "No raid weekend selected / No raid weekend archived yet." | GAP — failure shown as the empty message, no Retry | hold-all, empty-raid-index, fail-raid |
| Raids `#raidSummaryTableBody` | raid_stats/* | GAP — blank tbody | GAP — blank tbody (renderer skipped when no raid) | OK — "Data unavailable … Retry" row | hold-all, empty-raid-index, fail-raid |
| Raids `#raidAttacksTableBody` / `#raidDefensesTableBody` | raid_stats/* | GAP — blank | GAP — blank (renderer returns on null raid) | GAP — blank | fail-raid, empty-raid-index per sub-tab |
| Rankings `#rankingsTable` | rankings.json | OK — 5 `.sk` | OK — "No leaderboard yet" / "No entries" | GAP — rankings.json fails → "No leaderboard yet … after the next sync"; also never fetched when war index fails (fetch sits in the war try block) | fail-rankings, empty-rankings, fail-war |
| Profile dialog trend `[data-profile-trend]` | player_trends.json | GAP — shows "Not enough archived snapshots" while the fetch is in flight | OK — `{players:{}}` → "Not enough archived snapshots" | GAP — failure shown as "Not enough archived snapshots", no Retry | ok / fail-trends / empty-trends, dialog opened while pumping Fetch |
| Profile dialog body | player_profiles.json | n/a (sync render) | OK — fallback profile from roster | OK — fallback profile, "Synced unknown" (no NaN) | fail-profiles |

Cross-cutting: members/careers/meta/rankings enrichments are fetched inside the
war-history `try`, so one failed war index also blanks career stars, CWL meta
and rankings.

Grep basis: `rg -n 'catch|emptyState|empty-state|length === 0|if \(!' js/app.js js/render-*.js js/charts.js js/warraid-analytics.js js/cwl.js js/player-profile.js js/api.js`.


## After fixes (branch p9-states)

Contract in every renderer: `undefined` = still loading (skeleton stays),
`[]`/`{}` = loaded but empty (names what is empty), `null` = fetch failed
(`errorState()` in js/constants.js: "Data unavailable" + 44px Retry →
`window.syncData()`; the profile trend Retry re-runs its own fetch).
Pinned by `js/p9-states.test.mjs` (16 tests).

| Host | loading | empty | error | browser check (observed) |
|---|---|---|---|---|
| Overview `#aboutContent` | OK | OK | OK, Retry 44px at 756 and 1440 | fail-clan |
| KPI strip | raid tiles "Loading…" until raids arrive | OK | FIXED: "Data unavailable: war/raid history failed to load" | fail-war, fail-raid |
| CWL panel | FIXED: skeleton until meta | OK "Not in a season" | FIXED: "Could not load CWL standings" + Retry | fail-meta, meta held then released |
| Members `#memberList` | OK | OK | FIXED: error + Retry, count "— / 50" | fail-clan |
| Wars `#warOverview` | FIXED: skeleton | FIXED: "No wars archived yet" | FIXED: error + Retry | hold-all, empty-war, fail-war |
| Wars `#warHistoryList` | FIXED: skeleton | FIXED: "No wars archived yet" / filtered "No wars match" + Reset | FIXED: survives tab click, count "— / —" | hold-all, empty-war, fail-war, search "zzzzqqq" |
| War detail | n/a | OK | OK | unchanged |
| Stats charts | OK | FIXED: "No wars archived yet", state=empty | FIXED: error + Retry in both cards | empty-war, fail-war, week range fallback still OK |
| Stats `#topPerformersContainer` | OK | FIXED | FIXED | empty-war, fail-war |
| Stats `#warAnalytics` / `#raidAnalytics` | OK (skeleton kept until own data) | OK | FIXED: error + Retry | fail-war, fail-raid, empty-both |
| Stats `#raidAttendanceSummary` | OK | OK | FIXED: error + Retry | fail-raid, empty-raid |
| Raids `#raidDashboard` | FIXED: skeleton | OK | FIXED: error + Retry (chip cleared) | hold-all, empty-raid, fail-raid |
| Raids summary/attacks/defenses tables | FIXED: summary skeleton row | FIXED: all three "No raid weekend archived yet" | FIXED: all three error + Retry | each sub-tab under fail-raid, empty-raid |
| Rankings `#rankingsTable` | OK | OK | FIXED: error + Retry, caption "could not be loaded"; now fetched even when war index fails | fail-rankings, empty-rankings, fail-war |
| Profile trend | FIXED: skeleton while in flight | OK | FIXED: error + in-dialog Retry (44px after open transition), Retry recovers | held, fail→Retry, empty, metric switch |
| Profile body | n/a | OK | OK | unchanged |

Recovery: war+raid+rankings+meta failed at load → clicked a Retry with data
restored → every host repainted with real data. Clean load: 0 console errors
(1 pre-existing Tailwind CDN warning).
