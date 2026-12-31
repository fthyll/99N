# assets/th — Town Hall thumbnails

Small icons for the 20–44px Town Hall slots (member rows, raid rows, war
attack rows, Overview requirement pill). The full-size `assets/Town_Hall<N>.webp`
art stays in `assets/` for the 140px player-profile figure.

Source: Supercell Clash of Clans Fan Kit Town Hall art, already shipped in
`assets/Town_Hall<N>.webp` (files 1–19), resized here with ImageMagick:

```bash
for n in $(seq 1 19); do
  magick "assets/Town_Hall$n.webp" -resize 96x96 -define webp:method=6 -quality 80 "assets/th/Town_Hall$n.webp"
done
```

Each file is at most 96px on its longest side (~2–5KB each, ~63KB total).
`getTHThumb(lv)` in `js/constants.js` resolves these; anything outside 1–19
falls back to `assets/village/army-crest.webp`.

Used under the Supercell Fan Content Policy:
<https://supercell.com/en/fan-content-policy/>

> This material is unofficial and is not endorsed by Supercell. For more
> information see Supercell's Fan Content Policy: www.supercell.com/fan-content-policy.

Regenerate these whenever the full-size Town Hall art changes.
