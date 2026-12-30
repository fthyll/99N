#!/usr/bin/env python3
"""Download player label icons and Player House part images as local WebP.

The dashboard never hotlinks game art, so this script reads
data/player_profiles.json and downloads only what the snapshot uses:

  * players[].labels[].iconUrls.medium (api-assets.clashofclans.com only)
        -> assets/labels/<id>.webp
  * players[].playerHouse.elements[].id (the API has no image URL for these)
        -> assets/house/<id>.webp, from ClashPerk's public asset host
           https://assets.clashperk.com/capital_house_parts/<id>.webp
           Some of those files are animated: frame 0 is kept, trimmed.

Part names/types come from scripts/house_parts.json (scraped from
https://wiki.clashperk.com/house-parts). It writes js/profile-assets.js
(label name -> path, part id -> {name, type, path, w, h, cx}; cx = opaque body centre).

RE-RUN when members pick new labels or house parts (CI does not):

    python3 scripts/fetch_profile_assets.py
"""

import json
import re
import shutil
import subprocess
import sys
import tempfile
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LABEL_DIR = ROOT / "assets" / "labels"
HOUSE_DIR = ROOT / "assets" / "house"
OUT_MODULE = ROOT / "js" / "profile-assets.js"
CWEBP = shutil.which("cwebp") or "/opt/homebrew/bin/cwebp"
MAGICK = shutil.which("magick") or "/opt/homebrew/bin/magick"
LABEL_HOST = "https://api-assets.clashofclans.com/"
HOUSE_URL = "https://assets.clashperk.com/capital_house_parts/{}.webp"


def download(url, dest):
    req = urllib.request.Request(url, headers={"User-Agent": "99N-dashboard"})
    with urllib.request.urlopen(req, timeout=60) as res:
        dest.write_bytes(res.read())


def size_of(path):
    out = subprocess.run([MAGICK, "identify", "-format", "%w %h", str(path)],
                         check=True, capture_output=True, text=True).stdout
    return [int(v) for v in out.split()]


def body_cx(path):
    """Horizontal centre of the opaque body. Shadows and smoke are semi-transparent
    and skew the trimmed canvas, so layers are centred on this instead of w/2."""
    out = subprocess.run([MAGICK, str(path), "-alpha", "extract", "-threshold", "98%", "-format", "%@", "info:"],
                         check=True, capture_output=True, text=True).stdout   # e.g. 76x60+18+24
    size, x = out.split("+")[0], int(out.split("+")[1])
    return round(x + int(size.split("x")[0]) / 2)


def main():
    players = json.loads((ROOT / "data" / "player_profiles.json").read_text())["players"].values()
    catalog = json.loads((ROOT / "scripts" / "house_parts.json").read_text())
    labels, parts = {}, {}
    for p in players:
        for label in p.get("labels") or []:
            if label.get("name"):
                labels[label["name"]] = label
        for el in (p.get("playerHouse") or {}).get("elements") or []:
            parts[str(int(el["id"]))] = el.get("type")
    # Keep parts already shipped: a snapshot can drop a player (or a part) and
    # "Latest profiles" would otherwise lose the art for a part still shown on
    # Cards/profile history. The catalog is the source of names/types.
    existing_map = {}
    m = re.search(r"export const HOUSE_PARTS = (\{.*?\});", OUT_MODULE.read_text(), re.S)
    if m:
        try: existing_map = json.loads(m.group(1))
        except json.JSONDecodeError: existing_map = {}
    for pid, meta in existing_map.items():
        parts.setdefault(str(pid), meta.get("type"))
    LABEL_DIR.mkdir(parents=True, exist_ok=True)
    HOUSE_DIR.mkdir(parents=True, exist_ok=True)
    label_map, part_map, missing = {}, {}, []
    with tempfile.TemporaryDirectory() as tmp:
        tmp = Path(tmp)
        for name, label in sorted(labels.items()):
            icons = label.get("iconUrls") or {}
            url = icons.get("medium") or icons.get("small")
            if not url or not url.startswith(LABEL_HOST):
                print(f"skip label {name}: no Supercell icon URL")
                continue
            dest = LABEL_DIR / f"{int(label['id'])}.webp"
            download(url, tmp / "label.png")
            subprocess.run([CWEBP, "-quiet", "-q", "85", "-alpha_q", "100", "-resize", "64", "64",
                            str(tmp / "label.png"), "-o", str(dest)], check=True)
            label_map[name] = dest.relative_to(ROOT).as_posix()
        for pid, api_type in sorted(parts.items()):
            meta = catalog.get(pid)
            if not meta:
                missing.append(pid)
                continue
            if api_type and api_type != meta["type"]:
                raise ValueError(f"{pid}: API says {api_type}, catalog says {meta['type']}")
            dest = HOUSE_DIR / f"{pid}.webp"
            if pid in existing_map and dest.exists() and existing_map[pid].get("name") == meta["name"] and existing_map[pid].get("type") == meta["type"]:
                part_map[pid] = {**existing_map[pid], "path": dest.relative_to(ROOT).as_posix()}
                continue
            raw, png = tmp / f"{pid}.webp", tmp / f"{pid}.png"
            download(HOUSE_URL.format(pid), raw)
            subprocess.run([MAGICK, f"{raw}[0]", "-trim", "+repage", str(png)], check=True)
            subprocess.run([CWEBP, "-quiet", "-q", "88", "-alpha_q", "100", str(png), "-o", str(dest)], check=True)
            w, h = size_of(png)
            part_map[pid] = {"name": meta["name"], "type": meta["type"],
                             "path": dest.relative_to(ROOT).as_posix(), "w": w, "h": h, "cx": body_cx(png)}
    OUT_MODULE.write_text(
        "// Generated by scripts/fetch_profile_assets.py - do not edit by hand.\n"
        "// Local player label icons and Player House parts (never hotlinked).\n"
        "// Re-run the script when members pick new labels or house parts.\n"
        f"export const PLAYER_LABELS = {json.dumps(label_map, indent=4, sort_keys=True)};\n"
        f"export const HOUSE_PARTS = {json.dumps(part_map, indent=4, sort_keys=True)};\n"
        "export const playerLabelIcon = name => Object.hasOwn(PLAYER_LABELS, name) ? PLAYER_LABELS[name] : null;\n"
        "export const housePart = id => Object.hasOwn(HOUSE_PARTS, String(id)) ? HOUSE_PARTS[String(id)] : null;\n"
    )
    print(f"labels: {len(label_map)}; house parts: {len(part_map)}; not in catalog: {', '.join(missing) or 'none'}")


if __name__ == "__main__":
    sys.exit(main())
