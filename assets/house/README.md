# Player House parts

`<id>.webp` = one Player House part (ground, walls, roof or decoration), keyed by
the Supercell API id in `players[].playerHouse.elements[].id`.

- Source images: `https://assets.clashperk.com/capital_house_parts/<id>.webp`
  (ClashPerk's public asset host; catalog at https://wiki.clashperk.com/house-parts).
  The Supercell API returns ids only, no image URLs.
- Names and types: `scripts/house_parts.json`, scraped from that catalog.
- Processing: first frame only (some sources are animated), trimmed, re-encoded
  with `cwebp`. Only parts used by the current snapshot are downloaded.
- Regenerate: `python3 scripts/fetch_profile_assets.py` (also writes `js/profile-assets.js`).

The artwork is Supercell game art. This content is not affiliated with, endorsed,
sponsored, or specifically approved by Supercell and Supercell is not responsible
for it. For more information see Supercell's Fan Content Policy:
https://www.supercell.com/fan-content-policy. Non-commercial fan use only.
