# 99N — Clan War Stats

Clash of Clans clan dashboard for **99N (#2J0YP2LQL)**. A Python scraper runs on GitHub Actions, commits JSON snapshots to this repo, and the static frontend (GitHub Pages) renders them — no backend needed.

Live: https://fthyll.github.io/99N/

## Tabs

| Tab | What it shows | Data source |
|---|---|---|
| Overview | KPI strip, clan card (type, labels, league emblems), war record, capital, minimum-requirement pills, **CWL standings**, TH spread | latest member snapshot + indices |
| Members | Toolbar (search, TH, war preference, snapshot date, sort, role filter), sortable table on desktop, cards on mobile, **any archived date** | daily snapshots |
| Wars | Record overview (incl. CWL), history cards with result chip, stars and destruction, war detail with per-attack roster | war snapshots + warlog |
| Raids | Weekend metrics, sortable summary/attacks/defenses tables, per-district breakdown | raid logs |
| Stats | Stars trend, stars breakdown, conversion rates, war/raid analytics, **raid attendance** | war + raid snapshots |
| Rankings | Leaderboards with gold/silver/bronze for 1–3, rank deltas, our clan highlighted | daily API sync |
| Cards | **Card Studio**: 1200×630 clan card (badge, name, tag, level, members, clan points, war W-L-D, war league, capital league, Capital Hall) with a big clan badge on the art side, 20 designs + **Match Background** (colours from the chosen background, `js/card-palettes.js` via `python3 scripts/card_palettes.py`), loading-screen or gradient background; Download PNG (Canvas 2D) and Share (Web Share, else a `#cards?design=…` deep link); last choices kept in localStorage `coc-card-studio` | latest clan snapshot |

Clicking **Profile** on any member opens the player profile: XP, clan, league, donations, army tiles with level badges (gold at max), labels, **Player House**, an in-game style **Achievements** list, trends, battle log and league history.

## Screenshots (night theme)

| Overview | Members |
|---|---|
| ![Overview](demo-images/warroom_overview.png) | ![Members](demo-images/warroom_members.png) |
| **Wars** | **Stats** |
| ![Wars](demo-images/warroom_wars.png) | ![Stats](demo-images/warroom_stats.png) |
| **Raids** | **Rankings** |
| ![Raids](demo-images/warroom_raids.png) | ![Rankings](demo-images/warroom_rankings.png) |
| **Cards** | **Player profile** |
| ![Cards](demo-images/warroom_cards.png) | ![Profile](demo-images/warroom_profile.png) |

Captured on 2026-12-24 from the local dashboard at 1440×1000 using the
repository's archived JSON snapshots. Nothing synthetic was added for the
screenshots.

## Town Hall assets

Town Hall levels **1–19** use `assets/Town_Hall<level>.webp`, resolved by
`getTHImage()` in `js/constants.js`. TH19 is a 527×534 WebP (52,030 bytes),
converted from the supplied PNG with its aspect ratio preserved. Asset dimensions
vary across levels; the frontend controls their display size.

Members, war attacks/defenses, raid participants, and raid absentees share this
path convention. TH19 rendering is tested even though the current roster archive
only reaches TH18. See [CHANGELOG.md](CHANGELOG.md) for the latest changes.

## Typography

The dashboard uses the **Clash** face, self-hosted as WOFF2 in `assets/fonts/`
(`Clash-Regular.woff2`, `Clash-Bold.woff2`). Nothing is fetched from Google
Fonts, so the UI renders the same offline and in CI screenshots. Regular
covers weight `400 500`, Bold covers `600 900`; `font-display: swap` keeps
text visible while the files load. Chart.js text gets the family set
explicitly in `js/charts.js`, because canvas text does not inherit it.

Clash is a wide display face. Small labels are set in uppercase so its
mixed-case glyphs stay legible, and numbers use `tabular-nums` so columns line
up.

## Local assets — nothing is hotlinked

The browser loads only files from this repo. Every remote image the API hands out is downloaded once into
`assets/` by a script and mapped by a generated module:

| Folder | What | Source | Regenerate |
|---|---|---|---|
| `assets/coc/` | troop, spell, hero, pet, equipment icons | coc.guide, Fandom fallback | `python3 scripts/fetch_coc_assets.py` |
| `assets/clan-badges/` | war and raid opponent clan badges (72 px) | `api-assets.clashofclans.com` URLs in `data/war_stats`, `warlog_stats`, `raid_stats` | `python3 scripts/fetch_clan_badges.py` |
| `assets/clan/` | clan badge (160px + 512px `badge-large.webp` for Card Studio), clan label icons | `api-assets.clashofclans.com` | `python3 scripts/fetch_clan_assets.py` |
| `assets/labels/`, `assets/house/` | player label icons, Player House parts | API label URLs; house parts from ClashPerk's public asset host (frame 0 of animated WebPs) | `python3 scripts/fetch_profile_assets.py` |
| `assets/fankit/` | league emblems, resources, raid medals, HUD buttons, wood texture | official [Supercell Fan Kit](https://fankit.supercell.com/d/vkEdmkUCngKw/game-assets) | `manifest.json` lists each file's source |
| `assets/loading/` | 97 loading screens for the Overview clan card banner (user-picked, kept in localStorage `coc-loading-bg`, default Town Hall 19), 960px WebP | [Clash of Clans Wiki: Loading Screens](https://clashofclans.fandom.com/wiki/Loading_Screens) (Supercell game art) | `manifest.json` lists each wiki file + source URL; `python3 scripts/sync_loading_manifest.py` regenerates `js/loading-screens.js`; then `python3 scripts/card_palettes.py` for Card Studio's Match Background |
| `assets/builder-hall/` | Builder Hall 1-10 (`getBHImage`) | official [Supercell Fan Kit](https://fankit.supercell.com/d/vkEdmkUCngKw/game-assets) | `manifest.json` lists each Fan Kit id + URL; replace by hand |
| `assets/capital-hall/` | Capital Hall 1-10, District Hall 1-5 (Overview capital card, raid districts) | official [Supercell Fan Kit](https://fankit.supercell.com/d/vkEdmkUCngKw/game-assets) | `manifest.json` lists each Fan Kit id + URL; replace by hand |
| `assets/league-tier/` | per-tier league emblems (I/II/III, Legend, Unranked) for the Capital League | [Clash of Clans Wiki](https://clashofclans.fandom.com/wiki/Raid_Weekends) (Supercell game art) | `manifest.json` lists each wiki file + URL; replace by hand |
| `assets/ui/` | UI icons: war stars, trophy, donated, clan castle, defense, clock, search; P18: star/empty star, builder trophy, clan war, sword, district | official [Supercell Fan Kit](https://fankit.supercell.com/d/vkEdmkUCngKw/game-assets), supplied by the owner | `README.md` there; replace by hand |
| `assets/vendor/` | Chart.js 4.4.7, flatpickr 4.6.13 | jsDelivr (pinned versions) | replace by hand |
| `assets/fonts/` | Clash WOFF2 | self-hosted | — |
| `assets/clan-badges/` | 72px badges for every clan in an archived war (ours and opponents) | badge URLs from the API | `python3 scripts/fetch_clan_badges.py` (also writes `js/clan-badges.js`) |
| `assets/war-league/` | per-tier Clan War League trophies | [Clash of Clans Wiki](https://clashofclans.fandom.com/wiki/Clan_War_Leagues) | `README.md` + `manifest.json` there |
| `assets/xp/` | Experience level badge | Clash of Clans Wiki (`File:XP.png`) | `README.md` there |
| `assets/village/` | Fan Kit crest plates, village art (TH fallback crest) | official Supercell Fan Kit | `PROVENANCE.md` there |
| `assets/th/` | 96px Town Hall thumbnails (`getTHThumb`, used for 20-44px icons; the full-size `assets/Town_HallN.webp` remains for the profile) | resized from `assets/Town_HallN.webp` | `README.md` there |
| `assets/favicon.webp` | 64px favicon | resized from `assets/Town_Hall18.webp` | replace by hand |

Re-run the matching script when the roster brings a new item, label, badge or
house part; the generated module stops a name from rendering as a broken
`<img>` (it falls back to text). Most asset folders carry a README, manifest
or PROVENANCE file naming the source; for `assets/clan/`, `assets/coc/`,
`assets/fonts/` and `assets/vendor/` the table above is the record.

Game art is used under the
[Supercell Fan Content Policy](https://supercell.com/en/fan-content-policy/):
*This material is unofficial and is not endorsed by Supercell.* Non-commercial.

Tailwind is a local build (`tailwind.config.cjs` + `css/tailwind.src.css` ->
`css/tailwind.css`, committed). Re-run it after adding utility classes to
`index.html` or `js/**/*.js`:

```bash
npm install
npm run build:css
```

`css/tailwind.css` is linked after `css/style.css` (the Play CDN used to inject
its style last, so utilities win equal-specificity rules). `js/perf-shell.test.mjs`
fails if the committed output differs from a fresh build.

## Player profile item icons

Troops, spells, heroes, pets, siege machines and hero equipment show as
square tiles (minimum 56px) in the profile, with the level badge bottom-left
and a gold badge at max level. The images live in `assets/coc/` as WebP, and
`js/coc-assets.js` maps an item name to its file — 162 entries, which covers
every item the current roster snapshot carries.

`scripts/fetch_coc_assets.py` regenerates the pack: it reads coc.guide's game
data, resolves each display name to an image path the site serves (HTTP 200),
and falls back to the Clash of Clans wiki for the newest items coc.guide has
not published yet. Re-run it after the clan data changes to pick up new items:

```bash
python3 scripts/fetch_coc_assets.py
```

Not every image on the wiki is usable. Its newest revision of a file is
sometimes a flattened re-export with an opaque backdrop, which paints a grey
box on the night theme beside the transparent coc.guide art. The script
therefore collects every revision of a file and keeps the newest one that
still carries an alpha channel, and it checks PNG *and* WebP: the wiki CDN
content-negotiates WebP even for `.png` URLs, so sniffing the file extension
is wrong. An item with no usable image degrades to plain text rather than an
`<img src="">`.

## How it works

```
Supercell API ──(proxy)──► GitHub Actions (cron) ──► commit JSON to data/ ──► Pages serves js/ + data/
```

The browser never calls the API — it only reads committed JSON. That's why the API token lives solely in Actions secrets.

### Data layout

```
data/
  clan_stats/members_YYYYMMDD.json   + clan_stats_index.json   # daily roster
  war_stats/war_<startTime>.json     + war_stats_index.json    # live war, finalised on warEnded
  raid_stats/raid_<startTime>.json   + raid_stats_index.json   # per raid weekend
  warlog_stats/warlog.json                                      # last 50 results (no attacks)
  player_stats/players_YYYYMMDD.json + player_stats_index.json  # career stats per member
  meta.json                                                     # goldpass / country rank / CWL
  notify_state.json                                             # last-seen state for Discord alerts
```

**War history starts from the day you install this** — the CoC API only exposes full per-player attack data on the `currentwar` endpoint while a war is live; `warlog` has results but no attacks, so older wars cannot be backfilled (they still appear in the list, marked *summary only*).

### How a finished war gets its result

`currentwar` stops returning a war the moment the next one starts, so a war's
last snapshot is frozen at `state: inWar` with a **partial** score — 24 stars
where the final was 26. Scoring that frozen partial is wrong, and treating it as
undecided forever is worse: the card reads *Incomplete* long after the war is
over.

`warlog` carries the authoritative final result but no roster, and the two
endpoints stamp `endTime` **independently** — they land one to two seconds
apart for the same war (`...073745.000Z` vs `...073747.000Z`). Pairing on exact
equality therefore never matches, which is why this used to leave finished wars
permanently *Incomplete* and append the same war twice.

`mergeWarLog` in `js/warmerge.js` pairs each snapshot with the nearest warlog
entry inside a 60-second window and promotes the snapshot **in place**: final
stars, destruction and attack count from warlog, per-player roster kept. That is
why the war stops reading *Incomplete* without losing the only record of who
attacked. A war still live, or older than the 50-entry warlog window, is left
untouched — an unarchived war is never given a guessed result.

## Data freshness

| Dataset | Producer | D1 refresh |
|---|---|---|
| clan, war, raid, warlog | Worker `captureLive()` cron | every 15 minutes |
| players, player_profile, player_trends, meta, rankings | GitHub Actions scrapers + `scripts/sync_history.py` | workflow_run + every 15 minutes schedule |
| cwl | GitHub Actions `update_cwl.yml` | workflow_run + every 15 minutes schedule |

The frontend reads `/api/history/*` first and falls back to `data/` only when D1 is unavailable.

## Discord notifications

Two ways to reach the clan Discord, both driven by one secret:

```bash
# .env (local) or Settings -> Secrets -> Actions (repo)
DISCORD_WEBHOOK_URL=https://discord.com/api/webhooks/<id>/<token>
```

**Automatic** — `scrapers/notify.py` runs after each scrape and posts only on a
state *change* (state lives in `data/notify_state.json`, so restarts never spam):

| Event | Trigger | Embed |
|---|---|---|
| War preparation | new war enters `preparation` | opponent, size, battle-day time |
| War result | snapshot flips to `warEnded` | VICTORY/DEFEAT/DRAW, stars, destruction |
| Raid start / finish | raid weekend opens or closes | loot, districts, top looters |
| Roster change | a tag appears or disappears | who joined/left + new count |
| Donation week | weekly counters reset | last week's total + early leaders |

The step is `continue-on-error: true`: a missing webhook or a Discord outage
never fails the data pipeline. Test locally without sending anything:

```bash
PYTHONPATH=scrapers python3 scrapers/notify.py --event war --dry-run
```

**Manual** — send a one-off message to the clan Discord from the CLI. The
webhook URL is never stored in the repo; it lives in `.env`/Actions secrets:

```bash
PYTHONPATH=scrapers python3 scrapers/broadcast.py --text "War jam 20:00!" --title "War Reminder" --color gold
```

## Theme and layout

The skin is Clash wood (header) + parchment panels + gold accents,
one palette contract with two value sets selected by `<html data-theme="night|day">`:

- Every color is a CSS custom property in `css/style.css`. Token *names* are stable; only values swap, so no `dark:` variants exist anywhere in the markup. `js/shell.test.mjs` pins the wood/parchment values and fails on any purple token.
- Tailwind utilities resolve to those vars through `tailwind.config.cjs` (build output `css/tailwind.css`); Chart.js resolves them at draw time via `chartTheme()` in `js/charts.js` and re-renders on toggle.
- Text color goes through six semantic roles (`.t-ink`, `.t-soft`, `.t-mute`, `.t-dim`, `.b-line`, `.b-edge`), never raw `gray-*` classes — `js/semantic-tokens.test.mjs` enforces it.
- The player profile dialog has its own scoped `--pp-*` tokens: the in-game periwinkle "My Profile" look, darkened where the game's colors fail contrast.
- The theme follows the OS (`prefers-color-scheme`, live) until the user picks one; the choice persists in `localStorage.coc-theme`. A boot script in `<head>` applies it before first paint, so there is no flash.
- Contrast is measured per theme: every text pair ≥ 4.5:1.

**Layout**: no sidebar. A wood header (clan badge + name on the left; freshness
chip, refresh and theme toggle on the right) sits over a horizontal tab row
styled as the game's window tab bar, the same look as the player profile dialog
(shared `--gt-*` tokens in the `P12-TOPNAV` CSS block): taupe idle tabs, a cream
active tab that merges into the cream band above the content, white outlined
labels. The brand row scrolls away; the tab row stays stuck at the top. Below
640px the row scrolls sideways (scroll-snap, right-edge fade) and the active tab
is scrolled into view on every route change, so all six tabs stay reachable
without a menu. Tabs and header controls are ≥ 44px.

**Routing**: the hash is the source of truth. `js/route.js` (`parseRoute`)
maps it to a view, so deep links (`#rankings`, `#war/details/...`,
`#raids/attacks`), reload, and back/forward all land on the right view; an
unknown hash falls back to Overview and replaces the history entry.

**States**: every data host follows one rule — `undefined` = still loading
(skeleton), `[]` = loaded but empty (says what is empty), `null` = the fetch
failed (*Data unavailable* + a 44px Retry). Refresh reports its real outcome in
a toast (`js/toast.js`); nothing claims a live API sync, because the page only
re-reads committed JSON.

**Motion and print**: durations are tokens (180–600ms) and drop to zero under
`prefers-reduced-motion`. Print hides the header and tab bar, shows every section, resizes
the Stats charts to the page on `beforeprint`, and omits chart cards that never
drew.

The Overview KPI strip (`renderKpis` in `js/app.js`) is derived entirely from data the app already fetched — nothing extra hits the network. Its war record counts archive + warlog **including CWL** (the API's own `result` wins over a star comparison, so a CWL season tie is a draw), while the War Performance card shows the clan-profile counters, which exclude CWL; both say so in their captions.

## Setup

### 1. API token

Register at [developer.clashofclans.com](https://developer.clashofclans.com) and create a key. One key = one allowed IP:

| Where scrapers run | Base URL | IP to **include** when creating the key |
|---|---|---|
| GitHub Actions | `https://cocproxy.royaleapi.dev/v1` (default) | `45.79.218.79` (the RoyaleAPI proxy) |
| Your laptop | `COC_API_BASE_URL=https://api.clashofclans.com/v1` | your own IP ([ifconfig.me](https://ifconfig.me)) |

These can be two separate keys; the proxy key is only for Actions.

### 2. GitHub secrets

Settings → Secrets and variables → Actions:

- `COC_API_TOKEN` — the proxy-whitelisted key
- `CLAN_TAG` — e.g. `#2J0YP2LQL`

### 3. Permissions & Pages

- Settings → Actions → General → Workflow permissions → **Read and write** (the bots commit back).
- Settings → Pages → Deploy from a branch → `main`, root folder. This repo is public, so Pages is free; a private repo needs GitHub Premium, or a separate public repo for the rendered site (never commit `.env` or tokens there).
- Live here: https://fthyll.github.io/99N/
- `CNAME` (optional): put your own domain there and point DNS at GitHub Pages.

Every workflow states its own token scope rather than inheriting the repo
default: the four scrapers declare `contents: write` at the job level because
they commit back, and `tests.yml` and `health.yml` declare `contents: read`.
`tests.yml` matters most — it is the only workflow triggered by
`pull_request`, so its scope is the one that would widen if the default changed.

### 4. Automation

| Workflow | Schedule | What |
|---|---|---|
| `update_war.yml` | every 15 min | live war snapshots; finalises each war once |
| `update_raid.yml` | every 15 min | current raid weekend; new file each weekend |
| `update_cwl.yml` | every 15 min | league group + standings, during a season |
| `update_clan.yml` | every 3 h | roster snapshot for the Members history |
| `tests.yml` | on push / PR | Node + Python suites, HTML structure check |
| `health.yml` | every 2 h | alerts if snapshots or scheduled runs go stale |

Manual trigger: Actions tab → *Run workflow*.

### Local run (optional)

```bash
cd scrapers && pip install requests python-dotenv
cp ../.env.example ../.env   # fill COC_API_TOKEN, CLAN_TAG (+COC_API_BASE_URL)
PYTHONPATH=$PWD python3 ../scrapers/clan_scraper.py
```

Files land in `scrapers/data/` when run from that directory — run them from the repo root (like the workflows do) to write `data/` directly.

## Tests

Run from the repo root. The frontend tests use Node built-ins; Python scraper
tests also need the scraper dependencies (`requests` and `python-dotenv`).

```bash
npm test                       # all frontend test files, run in parallel
npm run check                  # syntax checks for frontend modules
node js/assets.test.mjs        # TH1–TH19 asset paths and WebP headers
node js/item-icons.test.mjs    # profile item icons: pack coverage, WebP headers, escaping
node js/fonts.test.mjs         # Clash WOFF2 faces, glyph coverage, profile tile sizing
node js/village-assets.test.mjs # Fan Kit art: files exist, no hotlinks, provenance recorded
node js/render-regression.test.mjs # real TH19 renders, dates, war-card click handler
node js/xss.test.mjs            # 27 checks: weaponised names render inert in every view
node js/warmerge.test.mjs       # warlog pairing, in-place promotion, no duplicates
node js/statsrange.test.mjs     # empty-range fallback (clock is pinned)
node js/warstate.test.mjs       # only warEnded wars get a Victory/Loss/Draw label
node --test js/p8-data.test.mjs # P8 data fixes vs real snapshots: API war result, stars double count, avg %, picker dates, raid state, WIB stamps, labels
node --test js/route.test.mjs   # hash -> view table: tabs, war detail, raid sub-views, cards deep-link query, unknown hash falls back to Overview
node --test js/api-live.test.mjs # live CoC Worker first, snapshot fallback; history stays snapshot-only
node --test js/cards.test.mjs   # Card Studio: clan card data from the newest clan snapshot, missing-field fallbacks, deep-link round-trip + rejects unknowns, draw ops (text, local images only, in bounds), PNG filename, escaped HTML card
node js/cwl.test.mjs            # league table, out-of-season vs failed-lookup wording
node js/chartdata.test.mjs      # chart text twins are labelled, sr-only, and actually filled
node js/refresh.test.mjs        # refresh outcome: changed, unchanged, no stamp, newest source wins
node js/syncbtn.test.mjs        # every tab in the nav has a working refresh button
node js/shell.test.mjs          # top tab bar shell (no sidebar/drawer, 7 tabs in order, P12-TOPNAV colours), wood/parchment/gold tokens in both themes, no purple
node js/freshness.test.mjs      # live/stale thresholds and the "3h ago" sub-label
node js/player-trends.test.mjs  # trend series order; zero and missing values stay distinct
node js/player-snapshots.test.mjs # archived snapshot dirs parse into dated trends
node js/profiles.test.mjs       # member filters, trend wording, rankings cap and escaping
node --test js/player-profile-ui.test.mjs # in-game profile dialog: header facts, level/max badges, pets/sieges split, no hotlinks, escaping
node --test js/p9-house.test.mjs # player labels as local-icon chips (max 3, text fallback), Player House layers in draw order, missing part degrades, escaping, generated paths exist
node --test js/achievements-ui.test.mjs # profile achievements: star arc, check vs progress bar, village tab counts from real data, space-grouped numbers, escaping
node js/warraid-analytics.test.mjs # war/raid aggregates exclude partial wars
node js/raidstats.test.mjs      # raid participation, absentees, attendance, dormancy; empty states
node --test js/ui-icons.test.mjs # Fan Kit UI icons: WebP files, decorative alt="", profile/members/war markup, local magnifier
node --test js/league-icons.test.mjs # league name -> Fan Kit emblem; unknown -> text only
node --test js/p18-assets.test.mjs # P18 art from the P17 audit: BB league emblems, capital tier art, Builder/Capital/District Hall, raid clan badges, official UI icons; unknown -> text
node --test js/html-ids.test.mjs # no duplicate ids; JS error/freshness hosts exist
node --test js/members-ui.test.mjs # members table/cards: header sort keys = #sortBy values, escaping, local images, empty state, clan type label
node --test js/motion.test.mjs # spec §6 motion tokens, no transition: all, reduced-motion zeroes them
node --test js/p9-states.test.mjs # loading/empty/error per host: [] says what is empty, null = Data unavailable + 44px Retry
node --test js/toast.test.mjs  # toasts: max 3, dismiss, 4s auto-dismiss + hover/focus pause, error=alert+Retry, inert text, honest refresh copy
node --test js/war-history.test.mjs # Wars tab: result/type derivation, overview metrics, search + sort, escaped card markup, local images
node --test js/raids-ui.test.mjs # Raids tab: weekend state chip, metric cards, loot shares, district breakdown, mobile-card labels
node --test js/raid-img-alt.test.mjs # every <img> from render-raid.js has alt (empty when the TH number is also text)
node --test js/rankings-ui.test.mjs # Rankings: gold/silver/bronze for 1-3, rank delta text, our clan/member highlight, local images, escaping
node --test js/chartscale.test.mjs # paddedDomain(): data-driven y-axis instead of a fixed 0-100 band
node --test js/claninfo.test.mjs # Overview clan card = in-game clan info: identity, member pill, label tiles, detail rows, requirement pills, one View War History, escaping, scoped CSS
node --test js/loading-screens.test.mjs # clan card banner loading screen: 97 local WebP in sync with manifest.json, Town Hall 19 default, coc-scenery migrated away, stored choice survives repaint, year-grouped picker tiles, throwing localStorage, no hotlinks
node --test js/semantic-tokens.test.mjs # six semantic text/border roles exist; no gray-* classes in js/ or live in style.css
node --test js/panel-head.test.mjs # every section header uses the single .panel-head pattern
node --test js/leftovers.test.mjs # TH spread bars, OS theme follow, no hotlinked clan art, one refresh per view on mobile, role filter row
node --test js/p18-bugs.test.mjs # P18 bug fixes: one freshness timer, CWL sort order, unknown war detail fallback, International location, clipped-name titles, Stats reload label
node --test js/perf-shell.test.mjs # local Tailwind build (no CDN), font preload, deferred vendor scripts, TH thumbnails + favicon
node --test js/perf-lazy.test.mjs # profiles fetched per tag on dialog open, rankings fetched on first view, war filter loads all profiles once
node js/importsmoke.test.mjs    # all modules parse without a DOM
node js/notifier.test.mjs       # embed shapes + state transitions
python3 scrapers/war_scraper_test.py    # 9 scenarios against a stubbed HTTP layer
python3 scrapers/raid_scraper_test.py   # raid scraper failure handling
python3 scrapers/player_scraper_test.py # career stats snapshot + index
python3 scrapers/meta_rankings_test.py  # leaderboard rankings in meta.json
python3 scrapers/watchdog_test.py      # 14 checks: thresholds, independent age checks, alerting
python3 scrapers/clan_scraper_test.py   # a failed fetch exits non-zero and writes nothing
python3 scrapers/cwl_scraper_test.py    # the 15m writer touches only the cwl key
python3 scrapers/meta_scraper_test.py   # CWL endpoint, league-table arithmetic, failure states
python3 scrapers/http_client_test.py    # retry/backoff on 429, 5xx and Cloudflare 5xx
python3 scrapers/retention_test.py      # pruning never orphans an index entry
python3 scripts/check_html.py            # index.html <div> balance + section nesting
```

The Python tests need `COC_API_TOKEN` and `CLAN_TAG` set to *any* value —
`config.py` refuses to import without them. No request is ever made.

`statsrange` pins its clock and generates valid CoC timestamps with the `T`
separator. `warstate` checks the archive against the current time. Render tests
import the real modules rather than injecting dependencies into a combined
probe, so missing imports fail and parallel runs share no temporary probe file.

All of the above run in CI on every push and PR (`.github/workflows/tests.yml`),
plus a check that `index.html` has balanced `<div>`s and keeps every
`[id^="section-"]` a sibling. That last one is not ceremony: a missing `</div>`
once nested one section panel inside another `display:none` section, so the tab
rendered completely blank and nothing complained.

## Clan War League (Overview tab)

`scrapers/meta_scraper.py` archives the live league group into
`data/meta.json`. Two things about it are worth knowing:

**The endpoint is `/clans/{tag}/currentwar/leaguegroup`.** It used to resolve
the league tag by scanning up to five members via `/players/{tag}` (reasonable
at the time), then fetch the group from **`/cwl/{tag}` — an endpoint that does
not exist in the Clash of Clans API**. Every one of those requests 404'd, so
`cwl` has been `null` in `meta.json` since the feature landed and the panel
rendered nothing. The tag lookup is unnecessary: the clan's own
`currentwar/leaguegroup` returns the group directly.

That endpoint returns `state`, `season`, the clans in the group (name, tag, level,
badge, member town hall levels) and `rounds[].warTags` — **but no scores**. So
the league table is derived rather than read: each finished war is fetched from
`/clanwarleagues/wars/{warTag}`, settled on stars, then on destruction
percentage, then drawn. Points are `wins*3 + draws`, with stars breaking ties.

Every clan in the group gets a row, even at 0-0-0 before the first war — a
missing row reads as "not in the group". A war still live, or a war tag that
404s, leaves the table intact rather than inventing a result. Outside a season
the panel says **Not in a season** in words rather than showing zeroes, which
read as a lost season.

Note there is a second, unrelated endpoint, `/leaguegroup/{tag}/{seasonId}`,
which serves ranked battle leagues. It is not what a clan war league group
resolves to, and swapping one for the other silently returns the wrong shape.

**A null `cwl` is not a valid state.** It cannot distinguish "not in a season"
from "the lookup broke", which is precisely how the dead `/cwl/` endpoint went
unnoticed for the panel's entire life. The key is now always an object:

| `cwl` | Meaning |
|---|---|
| `{state, season, standings}` | live group, standings derived from finished wars |
| `{state: "notInSeason"}` | 404 — 99N is between seasons, which is normal |
| `{state: "unavailable", httpStatus}` | the lookup failed and there was no good table to keep |
| `{state: "inWar", …, stale: true, error}` | the lookup failed but a good table was already held — it is kept, marked stale, with the error beside it |

So an endpoint that breaks again shows a named fault with its status instead of
quietly reading as a league that never started. A held table matters in
practice: a 500 from the proxy no longer erases a live standings table, and
the panel shows the last good numbers with a visible "last refresh failed"
warning instead of a dead end. The flag clears on the next successful
refresh, which writes a fresh group without `stale`.

`scrapers/cwl_scraper.py` owns the 15-minute refresh. It replaces **only** the
`cwl` key and writes nothing else, because the daily `meta_scraper.py` puts
`goldpass` and `countryRank` in the same file — a run that rewrote the whole
document from its own older view of those keys would roll them back. Country
rank alone can walk a thousand ranking rows, and none of it moves on battle day,
which is why it stays on the daily job while the league table moves every
15 minutes.

## Raid attendance (Stats tab)

Answers two different questions, kept apart because conflating them is
misleading:

- **Attacks left unused** — took part but did not spend every attack
  (`attacks` vs `attackLimit + bonusAttackLimit`, straight from the raid payload).
- **Did not raid at all** — on the roster but absent from the raid's member
  list. The raid API only lists *participants*, so this can only be computed by
  diffing against the current roster; a member who joined after that weekend
  therefore appears here too.

Attendance is measured against the **roster size**, not the participant count:
34 of 50 raiding is 68%, even though everyone who showed up attacked fully.
That distinction is why the card can show a low attendance figure next to zero
incomplete attacks.

Absentees are split by whether the account looks dormant — **zero trophies AND
zero donations** (`isDormant` in `js/raidstats.js`). In 99N's archive all 16
non-raiding members were low-experience TH8 accounts with no activity at all,
while every active member with zero trophies still had donations. Without this
split the report reads as "16 members skipped the raid" when the truth is
"16 unused alt accounts don't raid", which blames the wrong people. Dormant
accounts are listed for completeness and are excluded from the *most weekends
missed* ranking. The heuristic only labels — it never removes anyone from a
count.

The logic lives in `js/raidstats.js` (pure functions, `js/raidstats.test.mjs`),
separate from rendering, so the counting rules are testable.

## Data retention

Snapshots are pruned by `scrapers/retention.py`, called at the end of the war
and raid scrapers. It keeps the newest `WAR_KEEP` (150, ≈2 years) and
`RAID_KEEP` (104, ≈2 years) entries and deletes the file and its index row
together, so the index can never point at a file that is gone. Override
`WAR_KEEP`/`RAID_KEEP` as env vars.

`clan_stats` is deliberately **not** pruned: its index feeds the Members tab's
history date picker, so pruning it would silently remove dates the UI offers.

## Health check

`scrapers/watchdog.py` (`.github/workflows/health.yml`, every 2 hours) exists
because every failure mode here is silent — if the token expires or Actions
stops firing, the site keeps serving the last snapshot and looks fine. It
checks two independent things and posts a Discord alert plus a red run:

- **Snapshot age** — newest commit touching `data/` is under 24 h old.
- **Run age** — the 15-minute workflows actually ran in the last 3 h.

The two limits answer different questions. Snapshot age is the one that matters
for the dashboard: `data/` goes untouched when no war is live and no raid is
running, so a quiet week looks stale while nothing is wrong. Run age is the
faster signal that the scheduler itself has stopped.

**The run-age limit of 12 h clears the repo's normal scheduler gap.** Measured
over 100 war and 100 raid runs: the median gap was 3.8 h (war) and 4.4 h
(raid), and the worst ever observed was 8.1 h. The 12 h threshold leaves
~50% headroom above that worst case while still catching a full stop within
half a day.

The two checks answer different questions and are intentionally independent:

- **Run age** (12 h) — the 15-minute workflows actually executed. This is the
  faster liveness signal: a scheduler that has stopped entirely trips it
  within half a day.
- **Snapshot age** (24 h) — the newest commit touching `data/` is recent.
  This is the one that matters for the dashboard: `data/` goes untouched
  when no war is live and no raid is running, so a quiet week looks stale
  while nothing is wrong.

A red run is meaningful; it is no longer the expected normal state of the
repo.

Snapshot age keeps a 24 h limit for the same reason: an 11 h gap between
data commits has been observed in a quiet window, and the daily clan
snapshot is the only regular writer then.

They fail differently (a run can succeed while writing nothing), so both are
checked. Run it locally:

```bash
PYTHONPATH=scrapers GITHUB_REPOSITORY=fthyll/99N python3 scrapers/watchdog.py
```

## Adding a scraper

1. `import http_client` and call `http_client.get(url, HEADERS)` — never
   `requests.get` directly. The raw call had no retry, so a single 429 threw
   away that period's snapshot permanently (the next run only fetches the
   *current* war). 403 and 404 are returned immediately on purpose.
2. Write the snapshot, then update its index (oldest first — `app.js`
   `.reverse()`s it).
3. If the archive grows without bound, call `retention.prune(...)` **after**
   the write so the new snapshot is never the one pruned.
4. Add a `scrapers/<name>_test.py` with a `main()` returning 0/1 — CI globs
   `scrapers/*_test.py` and fails on a non-zero exit.

## Win probability — what it actually is

`calculateWinProbability` in `js/render-war.js` projects the remaining attacks of both sides from each attacker's month-to-date star average, with town-hall gap caps (4+ TH levels below target ≈ 1–2 stars max), a defense-insurance bonus when ahead, and volatility that grows as attacks run out. It uses finished wars only for the MTD input. Treat it as a weighted heuristic, not a calibrated model — no backtest exists.

## Stats — why the three bottom panels can go blank

The Stats tab filters war history by calendar range. On the 1st of a month the
default *This Month* range can contain **no finished wars at all** — October
opened on a war that began in September — and the three panels fed from that
same slice (*War Stars Achieved*, *Stars Earned Breakdown*, *Stars Conversion
Rates*) rendered empty with no explanation, which read as a broken dashboard
rather than an empty calendar.

`resolveStatsRange()` in `js/statsrange.js` resolves the range before the charts
draw, falling back `month → week → previous month` until it finds decided wars,
and only then renders. The label under the range selector says which range is
actually in use and why it fell back (`This Week — no wars in this month`), so a
fallback is legible instead of silent.

Changing the default range to *This Week* would also have stopped the blank
panels, but it hides the real state of the data rather than reporting it.

**CWL season rows are left out of the stars trend.** The warlog stores a CWL
season as one row with stars summed over every round (131★ across the season),
but the trend divides by a single war's maximum (team size × 3 = 90). That
plotted a 145.6% point and stretched the y-axis to 160. Those rows stay in the
win/loss record; the trend caption says *CWL season totals excluded*. The y-axis
itself comes from `paddedDomain()` in `js/chartscale.js`, so a 90–100% trend is
not flattened into a fixed 0–100 band.

## Scrapers must fail loudly

Every scraper raises `SystemExit` on an unexpected API status, so the workflow
goes red instead of reporting success while writing nothing. `clan_scraper.py`
used to `print` and return 0 — the one job that still writes in a quiet window,
so a dead token produced a passing run and no snapshot, and the first hint was
the 24-hour watchdog, a day later.

The other half is not overwriting good data with a bad fetch: a failed run
leaves the previous snapshot and the index untouched.

## Charts have a text twin

Both Stats canvases (`starsTrendChart`, `efficiencyChart`) are pictures. A
screen reader sees nothing, and a screenshot posted into the clan Discord loses
the graph entirely — which is how this dashboard is actually shared mid-war.

So `paintChartData()` in `js/charts.js` writes the same numbers into an
`sr-only` `<table>` beside each canvas, and each canvas carries `role="img"`
with an `aria-label`. `.sr-only` clips rather than `display:none`, so the tables
stay in the accessibility tree and take no layout space (1×1 px, verified in a
real browser). Copying a chart's numbers now works from the page, not just by
reading pixels.

The tradeoff: these are the numbers *as displayed*, rounded to one decimal. The
tables follow the charts rather than exposing raw attack data.

## The refresh button says what it did

One refresh button sits in the top bar (and in each section header on desktop);
all re-fetch everything with cache-busting. Re-downloading identical files cannot
change anything, so silence would read as a broken button — the page has to say
what actually happened.

So `js/refresh.js` (`refreshOutcome`) compares the newest sync heartbeat against
what this tab was already showing, and `js/toast.js` (`refreshToast`) reports
the reload as a toast:
*Data reloaded · snapshot <WIB time> · new data / no new data since last
check*, or *Reload failed — could not load <data sets>* with a Retry button. It
never says "synced": the page only re-reads committed JSON.

`js/syncbtn.test.mjs`
holds the invariant that every view has a reachable refresh control, so a new
tab cannot quietly ship without one.

The heartbeat stamp is the honest signal: the workflows write it only when real
data changed, so it cannot advance without a commit. The first load is not
reported as an update — there is nothing to compare against, and claiming one
would be a lie that fires on every fresh page load.

Toasts live in a `role="status"` region (errors use `role="alert"`), so they are
announced, auto-dismiss after 4 s, and pause while hovered or focused.

## Retries

`scrapers/http_client.py` retries 429, 500, 502, 503 and 504 with short
exponential backoff (3 attempts, 2s then 5s). It now also retries **521, 522,
524 and 525** — Cloudflare's "upstream unreachable" and "SSL handshake failed"
codes, which the proxy in front of the CoC API throws when a runner's TLS
session drops mid-run.

That mattered: one real run lost a full day of war snapshots to a single 525,
and it was unrecoverable. `/currentwar` only reports the current war, so the
next run had nothing to re-fetch and the day was simply gone. A retried 5xx is
cheap; a dropped day is not.
