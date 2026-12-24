# Clan badges

One WebP per clan tag (`<tag without #>.webp`, 72 px) for every clan that
appears in an archived war (both sides) or raid weekend (`attackLog[].defender`,
`defenseLog[].attacker` in `data/raid_stats/`). Downloaded from the
badge URLs the Clash of Clans API returns (`api-assets.clashofclans.com`) by
`scripts/fetch_clan_badges.py`, which also writes `js/clan-badges.js`
(clan tag -> path). The dashboard never hotlinks; a clan without a local file
shows a lettered plate until the script is re-run.

Clan badges are Supercell game art, used non-commercially under the Supercell
Fan Content Policy (<https://supercell.com/en/fan-content-policy/>). This
material is unofficial and is not endorsed by Supercell.
