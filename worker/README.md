# 99N Live Data Worker

Cloudflare Worker that proxies the Clash of Clans API for the 99N dashboard so the
API token stays server-side. The static site on GitHub Pages calls it from `js/api.js`
and falls back to the committed `data/` snapshots when it is unreachable.

## Routes

All routes are `GET` and return JSON. Anything else is `405`; unknown paths are `404`.

| Route | Upstream CoC API call | Purpose |
| --- | --- | --- |
| `/api/clan` | `GET /clans/{CLAN_TAG}` | Current clan info and member list |
| `/api/war` | `GET /clans/{CLAN_TAG}/currentwar` | Current war state |
| `/api/raid` | `GET /clans/{CLAN_TAG}/capitalraidseasons?limit=1` | Latest raid weekend |
| `/api/warlog` | `GET /clans/{CLAN_TAG}/warlog` | War log |
| `/api/player/<tag>` | `GET /players/<tag>` | Player by tag; the tag is URL-encoded, e.g. `/api/player/%239090VYJLJ` |
| `/api/health` | none | `{"ok":true,"clan":true,"history":true}` when `CLAN_TAG` and the D1 binding are set |
| `/api/history/members/index` | D1 `history_snapshots` (dataset `clan`) | Snapshot filenames, newest first |
| `/api/history/war/index` | D1 `history_snapshots` (dataset `war`) | War snapshot filenames, oldest first |
| `/api/history/raids/index` | D1 `history_snapshots` (dataset `raid`) | Raid snapshot filenames, oldest first |
| `/api/history/members/<file>`, `/api/history/war/<file>`, `/api/history/raids/<file>`, `/api/history/players/<file>` | D1 `history_snapshots` | One original snapshot JSON |
| `/api/history/warlog`, `/api/history/rankings`, `/api/history/meta` | D1 `history_snapshots` | Fixed archive documents |
| `/api/history/player-profiles/<tag>` | D1 `history_snapshots` (dataset `player_profile`, key `profile:<tag>`) | One player's profile object (the `players[tag]` entry of `data/player_profiles.json`); tag URL-encoded, e.g. `/api/history/player-profiles/%239090VYJLJ`. `404` when the tag has no row |
| `/api/history/player-profiles`, `/api/history/player-trends` | D1 `history_snapshots` | Legacy aggregate shapes rebuilt from per-player rows |
| `/api/history/updates` | D1 `history_snapshots` | Per-dataset count / latest key / latest fetch for lightweight polling |

The Worker's D1 binding is `DB` (`worker/wrangler.toml`), with the schema in
`worker/migrations/0001_history.sql`. `scripts/sync_history.py` upserts the committed
`data/` snapshots into `history_snapshots` and verifies the stored SHA-256 after each
row. `.github/workflows/sync_history.yml` runs it after data commits; the deploy
workflow applies pending migrations before deploying.

## Scheduled live capture

`wrangler.toml` sets a `*/15 * * * *` cron trigger. `worker/src/index.js` handles it
with `scheduled()`, which calls `captureLive()` in `worker/src/capture.js`: it pulls
`/clans/{tag}`, `/currentwar`, `/capitalraidseasons?limit=10` and `/warlog` with the
Worker's `COC_API_TOKEN` and upserts the same snapshot shapes into D1 (`clan`, `war`,
`raid`, `warlog` datasets, source revision `worker-cron`). Unchanged payloads are
skipped by SHA-256. Per-dataset failures are logged and the other datasets still save.

Upstream `404` is passed through as `404`. Other upstream errors (including a bad
token, which the CoC API answers with `403`) become `502` with
`{"error":"upstream","status":<code>,"detail":"<first 200 chars>"}`. Missing
`COC_API_TOKEN` or `CLAN_TAG` returns `500 {"error":"server not configured"}`.

## Configuration

Worker secrets and vars (not GitHub secrets):

| Name | Kind | Required | Notes |
| --- | --- | --- | --- |
| `COC_API_TOKEN` | secret | yes | CoC API bearer token. Set with `wrangler secret put`, never committed. |
| `CLAN_TAG` | var | yes | Clan tag, default `#2J0YP2LQL` in `wrangler.toml`. |
| `COC_API_BASE_URL` | var | no | Overrides the upstream base. Default `https://cocproxy.royaleapi.dev/v1` (same default as `scrapers/config.py`). Trailing slashes are stripped. |

GitHub secret used by `.github/workflows/deploy_worker.yml`:
`CLOUDFLARE_API_TOKEN` (Cloudflare dashboard, "Edit Cloudflare Workers" template).
Optionally `CLOUDFLARE_ACCOUNT_ID` when the token can see more than one account.

## Deploy

```bash
cd worker
npx wrangler login
npx wrangler secret put COC_API_TOKEN   # paste the CoC API token
npx wrangler deploy
```

`wrangler.toml` sets `name = "ninety9n-live"`, `main = "src/index.js"` and
`compatibility_date = "2026-12-01"`. The deploy workflow runs `wrangler deploy`
with `workingDirectory: worker` on pushes that touch `worker/**` on `main`, and on
manual dispatch. Deploying requires no custom domain; the Worker is served from
`ninety9n-live.<subaccount>.workers.dev`.

Verify after deploying (replace `<subaccount>` with your Cloudflare subdomain):

```bash
curl -s https://ninety9n-live.<subaccount>.workers.dev/api/health
curl -s https://ninety9n-live.<subaccount>.workers.dev/api/clan
```

## Caching

`worker/src/index.js` uses the Workers Cache API (`caches.default`) and looks up each
request URL before calling the CoC API. Successful (`200`) responses are stored with
`Cache-Control: public, max-age=120`, so each route is fetched from the CoC API at
most once per 120 seconds per Cloudflare colo. Every `200` JSON response also carries
`Cache-Control: public, max-age=120` (the same `CACHE_SECONDS`), while
`/api/history/updates` and non-`200` responses send `Cache-Control: no-store` so the
60-second poll sees fresh data. Non-200 responses are never cached.
This keeps the dashboard well inside the Cloudflare Workers free tier
(100,000 requests/day) and the CoC API rate limit.

## Fallback behavior

`js/api.js` tries the live Worker first (`fetchLive`). Any network error, non-200
response, or invalid JSON returns `null`, logs
`Live <route> unavailable, using snapshot.` and the function falls through to the
existing snapshot fetch from `data/`. A broken or unconfigured Worker therefore still
renders the dashboard, and the scrapers that produce `data/` remain the archive and
the fallback. History-based functions (members index, war/raid index, player career
archives) always read snapshots because the CoC API returns only current state.

The dashboard currently points to `https://ninety9n-live.m-fatihyumna20.workers.dev/api`.
For another deployment, set `window.API_BASE` before `js/app.js` loads. The Worker
allows CORS from `https://fthyll.github.io` and the local `http://127.0.0.1:8790`
/ `http://localhost:8790` preview origins; other origins receive no CORS header.

## Token safety

`COC_API_TOKEN` is only read inside `worker/src/proxy.js` and sent as an
`Authorization: Bearer` header to the CoC API. The token is never returned in any
response body, header, or error message; upstream error details are truncated to 200
characters and contain no request headers. The browser only ever sees the JSON the
CoC API returns, so the token never reaches the browser.

## Tests

```bash
cd worker && npm test
```

Runs `node --test test/*.test.mjs` (pure proxy logic with a fake `fetch`, no network).
