# assets/village — Fan Kit art

Every file here is Supercell Clash of Clans art used under the
**Supercell Fan Content Policy** (<https://supercell.com/en/fan-content-policy/>).
Not third-party fan art: these are game assets.

| file | source | notes |
|---|---|---|
| `village-front.webp` | Supercell Fan Kit (village panorama) | resized to 1920w, q82 |
| `village-rear.webp` | Supercell Fan Kit (village panorama, rear) | resized to 1920w, q82 |
| `site-badge.webp` | Supercell Fan Kit (site badge / crest plate) | 384², q88 |
| `army-crest.webp` | Supercell Fan Kit (army crest strip) | 860w, q88 |
| `th-15.webp` | Supercell Fan Kit (Town Hall 15 art) | 410w, q88 |
| `ui-filigree.svg` | Supercell Fan Kit (guide filigree) | as-is |
| `ui-clock.webp` | Supercell Fan Kit (clock glyph) | 100×95, q88 |
| `ui-search.webp` | Supercell Fan Kit (search glyph) | 108×160, q88 |
| `ui-collection.webp` | Supercell Fan Kit (collection glyph) | 160², q88 |
| `level-flame.svg` | Supercell Fan Kit (level flame) | as-is |

Rules for using these:

- **Vendored, never hotlinked.** No rule in `css/style.css` may point at a
  third-party origin; a remote URL is an outage we cannot control.
- **Every one has a CSS fallback underneath it** (gradient, solid colour, or the
  real content layer), so a missing file degrades rather than blanks.
- Adding a file here means adding it to `js/village-assets.test.mjs`, or the
  build ships a reference to something that does not exist.

The Supercell Fan Content Policy permits fan sites to use game assets; it does
not permit selling them or implying Supercell endorsement. Keep the footer
disclaimer in `index.html` intact.
