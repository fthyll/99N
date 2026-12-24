# Changelog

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
- README screenshots were refreshed at 1440×1000 (night), and a Cards
  screenshot was added.

### Removed

- The Card Studio player cards (Profile/Progress), the Player and Card type
  controls, the Hero picker with its 7 Fan Kit renders (`assets/card-heroes/`),
  and the small header badge on the card. Old `#cards?player=…&type=…&hero=…`
  links still open the tab; the unknown keys are ignored.
- The clan level number span over the Overview clan badge. The game prints the
  level inside the badge image, so it still shows.

### Fixed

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
