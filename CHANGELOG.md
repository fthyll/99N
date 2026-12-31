# Changelog

## Unreleased

### Added

- **Live CoC data via a Cloudflare Worker proxy.** New Worker in `worker/`
  (`worker/src/index.js`, `worker/src/proxy.js`, `worker/wrangler.toml`) that proxies
  the Clash of Clans API with routes `/api/clan`, `/api/war`, `/api/raid`,
  `/api/warlog`, `/api/player/<tag>` and `/api/health`. It keeps `COC_API_TOKEN`
  server-side and caches successful responses with the Workers Cache API for 120
  seconds (`Cache-Control: public, max-age=120`), so repeated visitors do not
  consume CoC API quota. `COC_API_BASE_URL` optionally overrides the upstream base
  (default `https://cocproxy.royaleapi.dev/v1`, same as `scrapers/config.py`).
  Docs in `worker/README.md`.
- **`js/api.js` live mode with snapshot fallback.** `fetchLive(route, seg)` /
  `liveUrl(route, seg)` try the Worker first (`API_BASE`, default `/api`, or
  `window.API_BASE`); `fetchClanData()` returns the live clan when the Worker answers
  200 with a clan object and falls back to the newest `data/clan_stats` snapshot on any
  network error, non-200, or invalid JSON (logging
  `Live <route> unavailable, using snapshot.`). History functions read
  `/api/history/*` from D1 first, then fall back to the same `data/` snapshots.
  The token never reaches the browser.
- **D1 history archive.** `worker/migrations/0001_history.sql` defines
  `history_snapshots`; `scripts/sync_history.py` upserts the committed snapshots and
  verifies each SHA-256. The Worker exposes `/api/history/*` indices and documents
  from D1. GitHub workflows deploy migrations and sync data commits into D1.
- **Scheduled live D1 capture.** Every 15 minutes the Worker runs `captureLive()`,
  pulling live clan, war, raid-season and warlog data from the CoC API and upserting
  the same snapshot shapes into D1 (source revision `worker-cron`). This makes the
  history archive refresh without waiting for a GitHub Actions data commit.
- **Auto-refresh in the browser.** `js/app.js` polls `/api/history/updates` every
  60 seconds (and when a hidden tab becomes visible) and reloads the dashboard in
  place when the D1 fingerprint changes.
- **CI:** `.github/workflows/tests.yml` runs the Worker tests (`cd worker && npm test`)
  after the Node test suites, and `.github/workflows/deploy_worker.yml` deploys the
  Worker with `cloudflare/wrangler-action@v3` (`workingDirectory: worker`) on pushes
  to `main` touching `worker/**` and on manual dispatch, using the
  `CLOUDFLARE_API_TOKEN` GitHub secret.

### Changed

- **Frontend performance (web-perf audit).**
  - Tailwind is a local build (`tailwind.config.cjs`, `css/tailwind.src.css` ->
    `css/tailwind.css`, `npm run build:css`, linked after `css/style.css`)
    instead of the 407KB Play CDN runtime. `index.html` no longer loads
    `cdn.tailwindcss.com`.
  - Clash fonts are preloaded (`<link rel="preload" as="font">`); flatpickr
    and Chart.js scripts are `defer`red.
  - 96px Town Hall thumbnails in `assets/th/` (`getTHThumb`) are used for the
    20-44px icons; the full-size art stays for the profile. A 64px
    `assets/favicon.webp` replaces the 85KB badge as the favicon.
  - Player profiles are fetched lazily per tag
    (`/api/history/player-profiles/<tag>`, `fetchPlayerProfile`) when the
    profile dialog opens; Rankings loads on first view (tab, deep link or
    controls). The war-preference filter still loads the aggregate once. Initial
    load no longer transfers the ~4.6MB profile aggregate or ~1MB rankings JSON.
  - Worker history responses send `Cache-Control: public, max-age=120`;
    `/api/history/updates` sends `Cache-Control: no-store`.
  - Measured on the local gzip server with the live Worker: desktop 1440 cold
    LCP 1192ms -> 920ms; mobile 390 Slow 4G FCP 2008ms -> 1292-1340ms, LCP
    2940ms -> 2264-2376ms, initial transfer 656KB -> 523KB, zero Tailwind CDN,
    profile or rankings requests on boot.
- D1 history sync now runs on a 15-minute schedule and after each scraper workflow,
  closing the gap where `GITHUB_TOKEN` data commits did not trigger the push-only
  sync workflow; `fetchSync()` now reads D1 `updates` before the legacy sync files.

### Fixed

- Player Profile no longer falls back to the limited "Detailed player profile was not
  archived" view when the newest roster snapshot date is newer than the archived
  player profiles. The newest roster uses the latest available profiles/careers;
  older historical dates still require an exact date match.

### Validation

- `cd worker && npm test` — Worker proxy/history suite (pure `handle()` with a fake fetch, no network): 13 tests, 13 pass, 0 fail.
- `npm test` — 262 tests, 0 fail.
- `python3 scripts/sync_history_test.py` — 2 tests, OK.
- `npm run check` — exit 0.
- `python3 scripts/check_html.py` — `OK: div nesting is balanced and all sections are siblings.`
- `COC_API_TOKEN=test-token-not-used CLAN_TAG='#2J0YP2LQL' sh -c 'for t in scrapers/*_test.py; do python3 "$t" || exit 1; done'` — all pass.
- Live Worker: `/api/health` returned `{"ok":true,"clan":true,"history":true}`;
  `/api/clan` returned 99N, level 5, 50 members; `/api/history/members/index`
  returned 99 snapshots and `/api/history/war/index` returned 17.
- D1 archive: migration applied and 367 history rows synced
  (99 clan, 99 players, 17 war, 12 raid, 1 warlog, 1 rankings, plus profile/trend rows).
- GitHub Actions: Deploy Live Worker, Sync History to D1, Tests and Pages deploy all
  succeeded for `4490e1c`.

## 2026-12-24

### Added

- **Card Studio is clan-only.** The 1200×630 card now shows the clan, not a
  player: big local clan badge (`assets/clan/badge-large.webp`, 512px, written
  by `scripts/fetch_clan_assets.py`), name, tag, level, members, clan
  description, Clan Points, and tiles for war W-L-D, War League, Capital League
  and Capital Hall. Data comes from the newest `data/clan_stats` snapshot.
- 12 new design presets (Legend, Builder Base, Clan Capital, Electro, Lava,
  Jungle, P.E.K.K.A, Spooky, Clashmas, Sakura, Desert, Pirate Cove), bringing
  the total to 20, plus **Match Background**. Match Background builds its
  frame, plate and accent colours from the chosen background's dominant hue.
  `scripts/card_palettes.py` writes `js/card-palettes.js` (97 loading screens);
  the 3 gradients have fixed hues.
- Overview War Performance has a **Win Streak** tile (`warWinStreak`).

### Changed

- The Overview KPI strip and the Raids summary metrics are in-game event
  banners: a dark purple title band, a magenta body, a gold chevron icon panel
  and the value on the right. There is 1 card per row on mobile. The War
  Performance, Clan Capital and Clan War League panels use the same skin, with
  their colour tokens re-scoped, so the Tailwind utilities inside them need no
  JS changes.
- The Wars Reset and Raids Reset sort buttons use the red game button that
  Members Reset already had. Card Studio Download PNG and Share use the green
  game button.
- Overview league emblems are 28px (were 36–40px). All Overview text is at
  least 11px. W/L/D values match the other stat values at 14px.
- The Raid weekends and Attacks metrics have icons (clock, sword). The raid
  Defenses sub-tab is text-only.
- KPI label "Goldpass Ends" is now "Gold Pass Ends".
- Raids Summary / Attacks / Defenses sub-tabs and the mobile sort chips are
  in-game tab buttons (green active, orange idle) with `aria-pressed`.
- Builder Base league names show their Fan Kit emblem in Rankings and the
  profile. The profile shows the Builder Hall image instead of "BH9". Raid
  attack and defense rows show the opponent clan badge; Capital Peak and
  districts show their hall art.
- Official icons replace the ★/☆ glyphs in war attacks, the 🎉 in the raid
  roster note, and generic SVGs on several headings and columns.
- CI runs `npm test` and `npm run check` on Node 24 (`actions/setup-node@v4`)
  with `contents: read`.
- Tests no longer pin live snapshot values (trophies, war records, clan level,
  file names); they derive expectations from the data or use `js/fixtures/`,
  so CI data commits don't break them.
- Generated screenshots in `.hermes/plans/` are untracked and ignored. The
  repo's tracked `.hermes` content went from 30 MB to 48 KB; the files stay on
  disk and in history.
- README screenshots were refreshed at 1440×1000 (night), and a Cards
  screenshot was added.

### Removed

- Dead JS (`refreshMessage`, `js/player-trends.mjs`) and dead CSS (unused
  `.profile-*` rules, unused colour remaps, 64 declarations a later block
  overrode). Computed styles on every tab were compared before and after:
  0 differences.
- The Card Studio player cards (Profile/Progress), the Player and Card type
  controls, the Hero picker with its 7 Fan Kit renders (`assets/card-heroes/`),
  and the small header badge on the card. Old `#cards?player=…&type=…&hero=…`
  links still open the tab; the unknown keys are ignored.
- The clan level number span over the Overview clan badge. The game prints the
  level inside the badge image, so it still shows.

### Fixed

- Reload no longer stacks freshness timers. Every Reload used to start another
  60-second `paintFreshness` interval; there is now one per tab
  (`freshTimer` in `js/app.js`).
- Wars "Most stars" and "Biggest margin" sort CWL season totals after single
  wars instead of ranking them first.
- An unknown `#war/details/<id>` falls back to `#war` (history replaced) with a
  "War not found" toast, instead of keeping the bad hash.
- Rankings: the player "Clan location" option explains that player rankings
  exist only for countries (the clan is International) and is disabled.
- Clipped names in war detail and Rankings carry a `title` with the full name.
  The Stats reload button has an `aria-label` like the other tabs.
- `getTHImage()` falls back to the Fan Kit crest for levels outside 1–19 or
  junk input (`TH_MAX = 19`), instead of a broken image.
- Junk in `coc-theme` storage is treated as "not chosen", and theme storage
  errors are caught.
- CI installs `brotli`, so `fonts.test.mjs` can read the WOFF2 font and its
  glyph check actually runs on GitHub Actions.
- The Player House roof now sits on the walls. Layers were centred on the
  trimmed canvas, so the semi-transparent shadows on parts such as WWE 2026
  Walls shifted them about 7px. `scripts/fetch_profile_assets.py` now records
  `cx`, the centre of the opaque body, and the roof eave is 6px lower, tuned
  on the 11 wall/roof combos in the snapshot.
- Overview league and Capital Hall icons no longer overlap their labels
  (about 6px before).

### Validation

- `npm test`: 256 tests, 0 failed (47 test files), run from the committed tree
  in a clean `git archive` copy.
- `npm run check`: all 36 `js/*.js` modules syntax-checked.
- `python3 scripts/check_html.py`: 7 sections, balanced nesting.
- Browser audit of Overview at 390px and 1280px, day and night: no text under
  11px, no clipped values, no element past the viewport. GitHub Actions Tests
  and the Pages deploy succeeded for `d4d7778`.

Known gaps: the Overview CWL standings table was not checked against the new
banner skin, because there was no live CWL season (`js/cwl.js` table header is
still 8px). The windmill roof on stone walls (049/044) still floats.

## 2026-12-14 – 2026-12-23: redesign

### Added

- An in-game window tab bar replaces the sidebar and mobile drawer. Hash
  routing (`js/route.js`) supports back/forward, deep links and an Overview
  fallback.
- Player profile: an in-game "My Profile" skin, Profile / Achievements /
  Battles / Trends tabs, an Achievements list, labels and an assembled Player
  House, and an XP badge.
- Overview clan card in the in-game clan-info layout, with a banner picker of
  97 Clash of Clans loading screens.
- Local art throughout, with Fan Content Policy notices: Fan Kit league, UI and
  resource icons; per-tier War League and Capital League emblems; Capital,
  District and Builder Hall art; clan badges for war and raid opponents.
- Toolbars for Members, Wars, Raids and Rankings. A Stats analytics dashboard.
- Loading, empty and error states with Retry on every tab. Toasts. Motion
  tokens with reduced-motion support. A print stylesheet.
- The first Card Studio (player cards).

### Changed

- The visual skin is Clash wood, parchment and gold, with in-game
  red/green/orange buttons on shared `--gb-*` tokens. All `gray-*` utilities
  were replaced by semantic roles.
- Chart.js and flatpickr are vendored. Only the Tailwind CDN stays remote.

### Fixed

- War records follow the API's warlog `result`. CWL season totals are labelled,
  and they are excluded from the stars trend.
- Top war stars no longer double count. An ended raid weekend is derived from
  `endTime`.
- Contrast fixes to at least 4.5:1, 44px touch targets, and accessible labels
  on icon buttons.

## 2026-11-24

### Added

- Small item icons in the player profile: 22×22 WebP art beside every troop,
  spell, hero and hero-equipment name. `js/coc-assets.js` maps 160 display
  names to files in `assets/coc/`, covering the whole current roster snapshot
  including the Miner Squad and Healer Squad pets.
- `scripts/fetch_coc_assets.py` generates the pack from coc.guide's game data
  and falls back to the Clash of Clans wiki for items coc.guide has not
  published. `js/item-icons.test.mjs` checks pack coverage, WebP headers and
  escaping.
- Rankings screenshot (`demo-images/warroom_rankings.png`) and a player-profile
  screenshot (`demo-images/warroom_profile.png`) showing the item icons, both
  refreshed alongside the five existing views.
- README lines for the five frontend test files that were on disk but missing
  from the test block: `freshness`, `player-trends`, `player-snapshots`,
  `profiles`, `warraid-analytics`.

### Fixed

- The Healer Squad icon painted an opaque grey box beside the transparent ones.
  The wiki's newest revision of that file is a flattened RGB re-export, so the
  downloader now walks every revision and keeps the newest that still has an
  alpha channel. The check covers PNG *and* WebP, because the wiki CDN
  content-negotiates WebP even for `.png` URLs.
- `npm run check` skipped five shipped modules (`coc-assets`, `player-profile`,
  `player-trends`, `render-rankings`, `warraid-analytics`). They are in the
  syntax-check list now, so they no longer ship unchecked.
- Regenerated the icon pack for 160 entries; the rebased snapshot added the
  Miner Squad and Healer Squad, which the previous 158-entry pack did not cover.

### Validation

- `npm test`: 20 test files passed, 0 failed.
- `npm run check`: 20 modules syntax-checked, including the five added above.
- `python3 scripts/check_html.py`: 6 sections, balanced nesting.
- Screenshots captured at 1440×1080 against the archived snapshots and audited
  in the browser: no broken visible images, no tofu glyphs, no horizontal
  overflow on any of the six tabs. The profile dialog reported 158 sized icons
  with none zero-width or clipped.

Screenshots show archived data, including its stale-data indicator. They do not
represent a live data refresh or a production deployment.

## 2026-11-16

### Added

- Town Hall 19 WebP asset at `assets/Town_Hall19.webp` (527×534, 52,030 bytes), converted from the supplied PNG.
- Asset regression checks for Town Hall levels 1–19.
- Regression tests exercising real TH19 member, war attack, raid participant, and raid absentee renders, date parsing, native war-card links, and summary-only card behavior.
- Current screenshots of Overview, Members, Wars, Raids, and Stats using the repository's actual archived snapshots.
- Self-hosted Clash font as WOFF2 (`assets/fonts/Clash-Regular.woff2`, `assets/fonts/Clash-Bold.woff2`) and `js/fonts.test.mjs` covering the font files, glyph coverage, and profile tile sizing.

### Changed

- Typography now uses the Clash face everywhere: body, headings, KPI values, and Chart.js labels. The Google Fonts request for Outfit/Fredoka was removed, so nothing depends on an external font host.
- Profile item tiles are 250px minimum with 13px names, so a Clash name fits on one line.
- Moved the Overview KPI grid into a right-hand sidebar on wide screens; tablet and phone layouts stack it above About content.
- Split rendering into `render-members.js`, `render-war.js`, `render-about.js`, and `render-raid.js`; `render.js` preserves the existing public imports.
- Render tests now import production modules directly instead of concatenating their source and injecting dependencies.
- README documents TH19 assets, current screenshots, frontend test commands, and the new typography.

### Fixed

- Profile item names no longer break mid-word (e.g. "Barbarian" rendered as "Barbaria/n") once Clash replaced the narrower Outfit/Fredoka faces.
- War cards now use native links with accessible labels and visible keyboard focus. Enter and ordinary clicks open the internal detail view; modified clicks retain browser navigation. Summary-only cards remain noninteractive.
- Added missing `getTHImage` imports in War and Raid render modules.
- Corrected Stats test timestamps to retain the CoC `T` separator.
- Removed the shared `.render.probe.mjs` file that caused intermittent failures during parallel tests.

### Validation

- `npm test`: 20 test files passed, 0 failed.
- `npm run check`: frontend syntax checks passed.
- Browser check: clicking a nested element inside a war card opened its detail view.
- All five screenshot views had no broken visible images. Both Stats charts were visually verified after bringing the browser tab to the foreground.
- Stats uses the built-in This Month filter, falling back to Previous War because the local archive has no November wars.
- Browser check at 1440/1280/1024/900/768/600/480/414/360/320px: no item name wraps mid-word, no horizontal overflow, no tofu glyphs.

Screenshots show archived data, including its stale-data indicator. They do not represent a live data refresh or a production deployment.
