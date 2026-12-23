# War league trophies

One WebP per Clan War League tier (`<tier>-<1|2|3>.webp`, 96 px wide, plus
`legend-1.webp`), downscaled with `cwebp -q 90` from the per-tier files on the
Clash of Clans Wiki page <https://clashofclans.fandom.com/wiki/Clan_War_Leagues>
(`File:WarBronzeI.png` … `File:WarTitanIII.png`, `File:WarLegendL.png`).
`manifest.json` lists each file's wiki name and source URL.

`warLeagueIcon(name)` in `js/league-icons.js` maps an API war league name
("Silver League II") to its file; unknown names render as text only.

The art is Supercell game art, used non-commercially under the Supercell Fan
Content Policy (<https://supercell.com/en/fan-content-policy/>). This material
is unofficial and is not endorsed by Supercell.
