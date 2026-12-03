# Upstream sources

Every snapshot in `src/data/` is derived, not hand-written. This page is the
inventory: which upstream supplies which fact, and — the part that turned out to
matter — how anyone would notice if one of them stopped moving.

## The current set

| Upstream | Supplies | Freshness signal |
|---|---|---|
| [alexelgt/game_masters](https://github.com/alexelgt/game_masters) | The Niantic game master: move mechanics, per-form types and stats, `evolutionBranch`, `pokemonClass`, temp-evolution (Mega/Primal) and Dynamax flags | `timestamp.json` → `batchId`, ms since epoch. Read on every fetch; a batch over 30 days old warns |
| [PokeMiners/game_masters](https://github.com/PokeMiners/game_masters) | The same dump, as fallback | `timestamp.txt`. Stalled at 2026-04-17 for at least 133 days; on 2026-10-13 it served 2026-08-28, still 43 days behind alexelgt. Kept because a second source costs one request. Never preferred, and never allowed to roll a snapshot back: every reader except `fetch-raid-bosses` passes a floor (`minBatchMs`), the batch its own snapshot was built from or, for the four that record none, `meta-rankings.json`'s. A fallback that is behind then fails like an outage and `--offline-ok` keeps the cache |
| [pvpoke/pvpoke](https://github.com/pvpoke/pvpoke) (MIT) | PvP rankings, cup formats, the PvP move stream for the rebalance watch, and the per-species `released` / `shadoweligible` roster | `timestamp` field in `gamemaster.min.json`, rebuilt daily |
| [sora10pls/holoholo-text](https://github.com/sora10pls/holoholo-text) | Niantic's own localized text export: UI strings, move and species names, Rocket grunt dialogue, evolution-quest wording (`fetch-evolution-costs` → `evolution-quests.json`, keyed by the game master's quest text key), seven locales | Tracks the client release |
| [mknepprath/lily-dex-api](https://github.com/mknepprath/lily-dex-api) | Type chart, current raid-boss and Max-Battle rotation | Refreshes every 6h; the rotation itself is the signal. **`maxbattles.json` has been an empty 200 since 2026-06-11**: it answers `{"currentList":[]}` while its `Last-Modified` keeps moving, so the Max Battle panel has had no standing tiers since. Event Max Battles now come from ScrapedDuck instead: the Max Mondays and Max Battle Days (`max-mondays`, `max-battles`) in the 7-day lookahead are listed by date above the tiers, as event raids are, so the tier ScrapedDuck does not give is not needed. The standing power-spot rotation still has no source; nothing else publishes it. `scripts/fetch-raid-bosses.mjs` refuses a raid or Max Battle family that comes back empty after holding bosses, so the next outage like this one turns the sync red instead of shipping the hole. The event lists are exempt: they empty between events by design |
| [bigfoott/ScrapedDuck](https://github.com/bigfoott/ScrapedDuck) | Events (GBL windows, raid days/hours, spotlight hours, Max Mondays and Max Battle Days), Rocket lineups | Event windows are dated; a stopped feed shows as an empty lookahead. Max Battle events carry no boss metadata, so their bosses are read from the title, and one that does not resolve warns in the sync log rather than being guessed. **Rocket lineups have no signal of their own**: on a failed scrape `pages/rocketLineups.js` re-publishes its previous file, so the `data` branch keeps committing "Data updated" while the lineup stays frozen. Seen 2026-10-02: still the 2026-06-27 lineup on the first day of a takeover. Covered by the takeover read below |
| [LeekDuck](https://leekduck.com/rocket-lineups/) (direct) | Rocket lineups, **only during a takeover** | Read by `scripts/fetch-rocket-lineups.mjs` at most once per UTC day while a takeover is live (detected from leak-duck's event feed, ScrapedDuck's as fallback; never from `src/data/events.json`, which keeps only events with a spawn pool), and not again for that takeover once it shows a lineup ScrapedDuck does not. A parse missing any trainer ScrapedDuck lists is refused. The snapshot then records `source: "leekduck"` and pins the ScrapedDuck content it replaced, so a still-frozen ScrapedDuck cannot roll it back; the pin lifts when ScrapedDuck changes. Build-time runs pass `--no-leekduck` and never read it |
| [pokelitee/leak-duck](https://github.com/pokelitee/leak-duck) (formerly zhenga8533/leak-duck) | Event wild-spawn and egg pools for the tidy-up card and its "best Mega" panel; each Community Day it lists, appended to `src/data/community-days.json` (the rolling half, see below) (each spawn's form and types are resolved against the game master, a soft dependency: on a mirror outage the previous snapshot's forms are carried by name); takeover detection for the Rocket fetcher (each event's bonus list), and the same test plus Community Days as `signals` in `events.json`, which float sorting piles up | Event windows are dated, and the feed **drops an event the moment it ends** — the just-ended events on the card are carried forward from the previous snapshot by `scripts/lib/event-window.mjs`, never read from the feed. A window is spelt two ways, and `is_local_time` says which: a naive local wall-clock string (`"2026-11-14T10:00:00"`) for an event that starts at the same local hour everywhere, **epoch seconds as a number** for a fixed instant (GO Battle League rotations, city Wild Area / GO Tour / Night Out events; verified against ScrapedDuck's zoned strings for the same events). `scripts/lib/feed-time.mjs` reads both and is the only parser of feed times; a number is written to the snapshot as its UTC ISO stamp (`"2026-11-06T01:00:00Z"`). `Date.parse` on the number is NaN, and until that helper the fetcher skipped every fixed-time event in silence. The feed does not say **where** an in-person event is held (city Wild Area, GO Tour, Night Out, City Safari), only the title does; `scripts/lib/event-venues.mjs` pins those cities (see below), every record carries `venue`, and a fixed-time event with no row is logged and keeps its bonuses out of the nudge strip. **A committing data branch is not a healthy scraper**: upstream's update job runs every scraper in turn and commits what was written before a failure, so from late November 2026 its EventScraper crashed on one page while the branch kept committing; ended events were pruned and no new event arrived for about ten days. Every sync now reads the job's README badge (through shields.io, `scripts/lib/leak-duck.mjs`) into `feedHealth` in `events.json`; a failing job prints a ⚠ line in the sync summary and a notice in the Sorting area |

Four facts are deliberately **not** fetched at all:

- **Generation boundaries** (`scripts/lib/generations.mjs`). A boundary is fixed
  the day a generation ships and never moves again. Pinning it costs one edit per
  new generation — and `scripts/check-friend-collect.mjs` fails if a named
  species falls outside the table, so the edit cannot be forgotten silently.
- **Trade-evolution and regional-polygon sets**, for the same reason: fixed game
  mechanics and hand-verified geography, neither of which any upstream publishes.
- **Past Community Days with a special background** (`scripts/lib/community-days.mjs`),
  the species behind the Community Day background pile. A Community Day that
  has happened never changes, and no feed lists ended ones: leak-duck drops an
  event when it ends, and the game master names the background assets
  (`LC_SPECIALBACKGROUND_2026_COMMUNITYDAY`, `…_2024_DECEMBERCDRECAP`) but not
  their species. So the list from the first one (December 2024) to 2026-10-29
  was researched once, each entry confirmed by LeekDuck and Pokémon GO Hub, and
  pinned. From then on `fetch-events` appends every Community Day the feed lists
  and never removes one. The feed does not say whether a background came with
  it, so those entries carry `background: null` and count towards the pile.
  `scripts/check-piles.mjs` holds the pinned names to their dex numbers and the
  merge to append-only.
- **Where an in-person event is held** (`scripts/lib/event-venues.mjs`). No
  feed carries coordinates: leak-duck and ScrapedDuck both name the city in the
  title only. The table has one row per host city on the feed (Wild Area
  Sendai and Mexico City, Night Out London, GO Tour Kaohsiung and Los Angeles,
  City Safari Boston), each coordinate from GeoNames with its record cited in
  the file. `src/bonus-nudges.js` shows such an event's bonuses only to a home
  pin within 150 km of the city, and the event card folds a far venue's row
  with its distance. A fixed-time event with no row is the signal: the sync
  log names it (`⚠ in-person event with no venue …`) and its bonuses stay out
  of the strip until the row is added. `scripts/check-event-venues.mjs` holds
  the table to the live titles.

Access to the game master goes through `scripts/lib/game-master.mjs`, which owns
the mirror preference list, the batch stamp, the staleness warning and
provenance helpers, the shared species parsers, and a download cache keyed on the
batch id — eight fetchers read the same 19 MB file, and `npm run prebuild` runs seven
of them back to back. The Rocket fetcher is the newest: it reads per-form base
stats to flag lineup tanks (base Defence × Stamina in the top eighth of all
species), and reuses the previous snapshot's figures when every mirror fails.

## Retired: pogoapi.net (August 2026)

Four fetchers read [pogoapi.net](https://pogoapi.net/) for species metadata:
`fetch-species-meta` (rarity, generations, evolutions, stats, released),
`fetch-evolution-costs` (evolutions), `fetch-regional-forms` (types) and
`fetch-raid-bosses` (types, for resolving bosses named in event titles).

It had stopped publishing. Measured 2026-08-28 on the feeds this repo actually
read — `Last-Modified` is the only freshness signal it offers:

| feed | `Last-Modified` | age |
|---|---|---|
| `pokemon_stats.json` | 2025-11-11 | 290d |
| `pokemon_types.json` | 2025-11-11 | 290d |
| `pokemon_evolutions.json` | 2025-11-11 | 290d |
| `pokemon_rarity.json` | 2025-11-11 | 290d |
| `pokemon_generations.json` | 2025-11-11 | 290d |
| `released_pokemon.json` | 2026-01-31 | 209d |

Nothing was visibly broken, which is the point. `api_hashes.json` answered 200
and well-formed, so a reachability check passed; the hashes simply never changed.
`released_pokemon.json` was missing seventeen species Pokémon GO had released
(Mimikyu, Zeraora, the Blipbug, Silicobra, Arrokuda, Toxel, Sinistea,
Squawkabilly, Flittle, Orthworm and Flamigo lines), and Gimmighoul's Coin
requirement never appeared in `pokemon_evolutions.json` at all. A stale mirror
that answers 200 is worse than one that answers 500.

Everything it supplied is published first-hand by feeds already in the tree:

| pogoapi feed | replacement |
|---|---|
| `pokemon_stats` | game master `pokemonSettings.stats` |
| `pokemon_types` | game master `type` / `type2` |
| `pokemon_evolutions` | game master `evolutionBranch` |
| `pokemon_rarity` | game master `pokemonClass` |
| `released_pokemon` | PvPoke game master `released` flag |
| `pokemon_generations` | `scripts/lib/generations.mjs` (a pinned constant) |

Three things were learned in the migration and are worth keeping in mind before
touching this code:

**Evolution data is form-granular, and collapsing it is wrong in both
directions.** Galarian Zigzagoon evolves for 25 candy and only that form goes on
to Obstagoon for 100; the Kanto form costs 50 and stops at Linoone. Antique
Sinistea costs 400 candy where the Phony form costs 50. Merge a step onto its
dex pair and keep the cheapest, and Sinistea drops out of the candy-heavy pool;
keep the dearest, and you invent a 150-candy Zigzagoon line no player can walk.
`evolutionStepsFromGameMaster` therefore keys steps by form node, and
`scripts/check-game-master.mjs` pins both cases.

**Rarity was never a like-for-like swap.** pogoapi's rarity feed follows
main-series taxonomy, where Ultra Beasts are not Legendaries; the game's own
`pokemonClass` is what the Special-Trade rule keys off. The old two-source union
existed because of that mismatch. Measured on the migration the two agreed on all
111 species, so the union was contributing nothing but a stale upstream — the
Nihilego assertion in `fetch-species-meta.mjs` is the guard that stays.

**The mirror mattered more than the migration.** `fetch-species-meta` had the
PokeMiners URL hardcoded, and moving it onto the shared mirror-preferring fetch
picked up eight Mega-capable species the stalled mirror was missing (Raichu,
Starmie, Mewtwo, Skarmory, Chesnaught, Delphox, Greninja, Falinks) — 48 → 56 —
with no change to the parser at all. That half landed separately, ahead of this
migration; the point survives it. Which mirror answers is worth more scrutiny
than which parser reads it.

The migration itself changed almost nothing about the derived pools, which is
the result to want: `specialTradeDex` (111), `starterDex` (27), `powerLineDex`,
`megaDex` (56) and `evoParentByDex` (478 steps) all come out byte-identical to
what the pogoapi-fed version produced on the same day. The only differences
anywhere are `evolution-costs` gaining Gimmighoul, and species names in
`regional-forms.json` now being spelled the way this repo's own dictionary
spells them.
