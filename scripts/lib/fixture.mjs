// Single source of truth for the filter-output snapshot.
//
// generate-fixtures.mjs and check-fixtures.mjs both import buildFixture() from
// here, so the set of fields written can never drift from the set compared.
// They used to hand-maintain separate lists: the generator wrote 22 fields per
// locale and the checker rebuilt only 7 of them and iterated its own keys, so
// 15 fields — every raid counter, Rocket counter, PvP cup, Max-battle and
// shadow filter — sat in a 90 KB fixture that nothing ever read. Overwriting
// them with garbage did not fail CI.

import {
  bossBoxKeys, buildFilters, mergeImportedConfig,
  DEFAULT_CONFIG, DEFAULT_HUNDOS, DEFAULT_LUCKIES,
} from "../../src/App.jsx";
import { LOCALES } from "../../src/i18n/index.js";

// Mimic the in-app `t()` lookup so fixture output matches what users see.
export function makeTFn(locale) {
  const messages = LOCALES[locale]?.messages || LOCALES.en.messages;
  return (key, opts) => {
    let str = messages[key];
    if (str === undefined && locale !== "en") str = LOCALES.en.messages[key];
    if (str === undefined) return opts && "fallback" in opts ? opts.fallback : key;
    if (opts?.params) {
      for (const [k, v] of Object.entries(opts.params)) {
        str = str.replaceAll(`{${k}}`, String(v));
      }
    }
    return str;
  };
}

// One list of bosses as {key: clause}, one entry per boss.
//
// The key is bossBoxKeys', the one the raid and Max Battle panels give each
// box, because a boss's id is its species and one list can hold a species
// several times: four Deoxys formes stood in lvl5 from 2026-11-27, Mega
// Charizard X and Y shared an event on 2026-10-21. Keyed by the bare id, as
// this was, those collapsed into one entry. The app had built every boss, but
// D2 counts these keys, read the lost ones as bosses the app dropped, and
// failed the daily sync for seven days. Where no id repeats the keys are the
// bare ids, as before. Do not key a boss list by `id` anywhere: D20 runs a
// rotation that repeats species on purpose.
function bossClauses(list) {
  const keys = bossBoxKeys(list);
  return Object.fromEntries((list || []).map((b, i) => [keys[i], b.clause]));
}

// Flattens a tier→boss[] map to tier→{bossKey: clause} for compact snapshots.
function flattenBossMap(byTier) {
  const out = {};
  for (const [tier, list] of Object.entries(byTier || {})) out[tier] = bossClauses(list);
  return out;
}

// Flattens dated event groups to eventID→{bossKey: clause}, the same leaf shape.
function flattenEventGroups(groups) {
  return Object.fromEntries((groups || []).map(g => [g.eventID, bossClauses(g.bosses)]));
}

// The config every real user actually runs. App.jsx loads persisted config
// through mergeImportedConfig (and, since the resetAll fix, so does reset), so
// raw DEFAULT_CONFIG — regionalGroups {} and enabledTradeEvos [] — is a
// pre-migration blob no runtime path can produce. Snapshotting it pinned a
// 31-clause trash string while first-run users got 120 clauses, leaving the
// regional and trade-evo guards untested.
export const FIXTURE_CONFIG = mergeImportedConfig(DEFAULT_CONFIG);

// Raw buildFilters output for one locale, before the stable/volatile split.
//
// The generated skill reference wants the same call with empty hundo/lucky
// lists, so those are parameters rather than a second spelling of the call
// elsewhere. Keeping every caller on this one function is what lets
// check-meta-reference assert the generator's filter strings are byte-identical
// to the app's: two hand-written copies of the argument list would drift the
// moment buildFilters grows a parameter, and the failure would name a mismatch
// neither file caused.
//
// `uiLocale` defaults to the output locale; expert mode lets the two differ, and
// output that must follow the OUTPUT locale (names) is only testable when they do.
//
// `raidBosses` stands in for the raid-bosses.json snapshot, so a check can build
// event Max Battles on a day the committed snapshot has none. Left undefined,
// buildFilters reads the snapshot.
export function buildResult(locale, { hundos = DEFAULT_HUNDOS, luckies = DEFAULT_LUCKIES, uiLocale = locale, raidBosses } = {}) {
  return buildFilters(hundos, luckies, FIXTURE_CONFIG, [], locale, makeTFn(uiLocale), undefined, undefined, raidBosses);
}

// Exact-pinned fields: everything derived from config, species data and the
// locale glossary — inputs that only move when someone changes them on purpose.
// A diff here means the filter LOGIC changed, which is exactly the signal a
// snapshot is good at.
//
// Deliberately NOT pinned: raidFilters, maxBattleFilters,
// eventMaxBattleFilters, maxTank, rocketLeaders, rocketTypedGrunts,
// rocketGenericGrunts, pvpFilters, shadowSafe and shadowFrustration. Those
// are projections of data that syncs daily — 17 of the last 20 commits
// touching this fixture were automated raid/PvP syncs, one of them rewriting
// 126 lines.
// Pinning a daily-changing value cannot distinguish "the boss rotation moved"
// from "the counter logic broke": the sync regenerates the snapshot in the same
// job, so it always heals and nobody ever reviews it. That is churn, not a test.
// Their generators are covered by property assertions in
// scripts/check-data-filters.mjs, which hold no matter what the data does.
export function buildFixture() {
  const fixture = {};
  for (const locale of Object.keys(LOCALES)) {
    const result = buildResult(locale);
    fixture[locale] = {
      trash: result.trash,
      trade: result.trade,
      sort: result.sort,
      prestaged: result.prestaged,
      gift: result.gift,
      // Aux pro-tools — task-oriented filter strings. Config-derived and stable;
      // these were written to the fixture but never compared until now.
      shadowCheap: result.shadowCheap,
      shadowHundoCandidates: result.shadowHundoCandidates,
      // shadowSafe and shadowFrustration moved to buildDataFilters when
      // shadowKeeperSpecies stopped being a hand-curated constant and became a
      // daily sync off meta-rankings.json. Both are a keeper name per clause,
      // so pinning them would have rewritten 150 fixture lines every time the
      // game master shifted a species by one rank — churn that heals itself in
      // the sync job and that nobody reads. Their structure is asserted in
      // check-data-filters.mjs (D6) instead.
      cheapEvolve: result.cheapEvolve,
      dexPlus: result.dexPlus,
      megaEvolve: result.megaEvolve,
      pilotLong: result.pilotLong,
      trashClauseCount: result.trashClauses.length,
      tradeClauseCount: result.tradeClauses.length,
    };
  }
  return fixture;
}

// Every box a typed grunt card renders: each main-counter version and the
// backup. Keyed by position, so the key set is the same in every locale.
function typedGruntClauses(g) {
  const out = {};
  (g.main || []).forEach((box, i) => { out[`main${i + 1}`] = box.clause || ""; });
  if (g.backup) out.backup = g.backup.clause || "";
  return out;
}

// The data-derived filter families, exposed for the property checks. Shapes
// mirror what the UI consumes. `opts` are buildResult's, so a check can build
// the families off a stand-in for raid-bosses.json.
export function buildDataFilters(locale, opts) {
  const result = buildResult(locale, opts);
  return {
    raidFilters: flattenBossMap(result.raidFilters),
    maxBattleFilters: flattenBossMap(result.maxBattleFilters),
    eventMaxBattleFilters: flattenEventGroups(result.eventMaxBattleFilters),
    maxTank: result.maxTank?.clause || "",
    rocketLeaders: Object.fromEntries(
      (result.rocketLeaders || []).map(l => [l.name,
        Object.fromEntries(l.phases.map(p => [String(p.slot), p.clause || ""]))])
    ),
    rocketTypedGrunts: Object.fromEntries(
      (result.rocketTypedGrunts || []).map(g => [g.name, typedGruntClauses(g)])
    ),
    // A phased generic grunt maps counter key → clause, like a leader's phases.
    rocketGenericGrunts: Object.fromEntries(
      (result.rocketGenericGrunts || []).map(g => [g.name, g.phased
        ? Object.fromEntries(g.counters.map(c => [c.key, c.clause || ""]))
        : g.clause])
    ),
    pvpFilters: Object.fromEntries(
      Object.entries(result.pvpFilters || {}).map(([k, v]) => [k, v.clause || ""])
    ),
    shadowSafe: result.shadowSafe,
    shadowFrustration: result.shadowFrustration,
  };
}

// Recursive structural diff. Reports dotted paths so a failure names the exact
// boss/leader/cup that moved, and — critically — reports keys that exist on one
// side only, which is the shape a silently-dropped field takes.
export function diffFixture(expected, actual, path = "", out = []) {
  const isObj = (v) => v !== null && typeof v === "object";
  if (!isObj(expected) || !isObj(actual)) {
    if (expected !== actual) out.push({ path, expected, actual });
    return out;
  }
  for (const k of new Set([...Object.keys(expected), ...Object.keys(actual)])) {
    const p = path ? `${path}.${k}` : k;
    if (!(k in expected)) out.push({ path: p, expected: "(absent from fixture)", actual: actual[k] });
    else if (!(k in actual)) out.push({ path: p, expected: expected[k], actual: "(absent from build)" });
    else diffFixture(expected[k], actual[k], p, out);
  }
  return out;
}

// Number of leaf values a fixture pins — reported by the checker so a sudden
// drop in coverage is visible rather than silent.
export function countLeaves(node) {
  if (node === null || typeof node !== "object") return 1;
  return Object.values(node).reduce((n, v) => n + countLeaves(v), 0);
}
