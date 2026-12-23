# Supercell Fan Kit scenery

Source: official Supercell Fan Kit for Clash of Clans
<https://fankit.supercell.com/d/vkEdmkUCngKw/game-assets> (search "scenery").

Used under the Supercell Fan Content Policy:
<https://supercell.com/en/fan-content-policy/>

> This material is unofficial and is not endorsed by Supercell. For more
> information see Supercell's Fan Content Policy: www.supercell.com/fan-content-policy.

- Non-commercial fan project. Do not sell or put these files behind a paywall.
- 74 in-game scenery panoramas, downscaled to 960px wide WebP (`cwebp -q 72`,
  ~77 KB each).
- `manifest.json` lists every file with its id, display name, Fan Kit asset id
  and title, and source URL, so each asset can be traced back.
- Used as the Overview clan card banner; the user picks one in the Scenery
  dialog. `js/scenery.js` is generated from `manifest.json` by
  `python3 scripts/sync_scenery_manifest.py`; `js/scenery.test.mjs` fails if
  the two disagree.
