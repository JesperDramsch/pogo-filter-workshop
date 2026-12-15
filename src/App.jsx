import React, { useState, useEffect, useMemo, useRef, useId, Fragment, createContext, useContext } from 'react';
import { flushSync } from 'react-dom';
import { motion, animate, useMotionValue, useReducedMotion } from 'motion/react';
import { Dialog } from './Dialog.jsx';
import * as d3 from 'd3';
import {
	X,
	Plus,
	Copy,
	Check,
	ChevronDown,
	ChevronRight,
	RotateCcw,
	Sparkles,
	Sparkle,
	Settings,
	CircleQuestionMark,
	ArrowLeft,
	Download,
	Upload,
	Link2,
	Share2,
	Award,
	Clover,
	Gift,
	Shirt,
	Image,
	Maximize2,
	Minimize2,
	Swords,
	Telescope,
	Flame,
	Zap,
	Sprout,
	Dna,
	Package,
	Leaf,
	Rocket,
	Target,
	Trophy,
	ArrowLeftRight,
	Heart,
	Handshake,
	Sigma,
	List,
	BadgeCheck,
	Tag,
	Egg,
	Candy,
	Crown,
	Medal,
	BottleWine,
	ListPlus,
	Disc3,
	ChevronsUp,
	Sun,
} from 'lucide-react';
import {
	POKEMON_NAMES_DICT,
	resolveSpecies,
	resolveSpeciesInfo,
	resolveRegionalSpecies,
	pokemonNameFor,
	splitSpeciesInput,
} from './data/species.js';
import { regionForForm } from './data/form-region.js';
import SpeciesInput from './SpeciesInput.jsx';
import { liveSpawnPool, megaPlans, rankMegaGroups } from './mega-boost.js';
import { pickMissingPack } from './missing-pack.js';
import { cleanReleaseStamp, latestReleaseStamp, newReleasesSince } from './release-watch.js';
import { raidLines, topMegas } from './raid-plan.js';
import { bonusAppliesAtHome, bonusNudges, roundDistanceKm, venueReach } from './bonus-nudges.js';
import { outingBuddyQuests } from './buddy-quests.js';
import {
	wishTargetsFromConfig,
	wishLinkFor,
	newShareId,
	cleanShareName,
	isWishHash,
	parseWishHash,
	wishDialogOptions,
	applyWishToBuddies,
	droppedWishSpecies,
	freeTagPrefix,
	clashingPrefixes,
	buddyPrefixClashPairs,
	bareTagPrefix,
	WISH_MAX_NAME,
} from './share-link.js';
import {
	isSyncHash,
	syncHashCandidates,
	parseSyncHash,
	syncLinkFor,
	diffSyncState,
	linkIsOlderThan,
	nextChangeStamp,
	envelopeStamp,
} from './sync-link.js';
import { pogoKeywords, typeKeyFromKeyword, flagKeyFromKeyword, moveKeyFromKeyword, moveKeywordFor, moveDisplayName } from './i18n/pogo-keywords.js';
import {
	silverCapFilters,
	goldCapFilter,
	rerollTradeFilter,
	thirdMoveFilter,
	eliteTmFilter,
	maxMoveUpgradeFilter,
} from './one-off-filters.js';
import RAID_BOSSES from './data/raid-bosses.json';
import EVENTS from './data/events.json';
import COMMUNITY_DAYS from './data/community-days.json';
import WATCH_MOVES from './data/watch-moves.json';
import ROCKET_LINEUPS from './data/rocket-lineups.json';
import ROCKET_GRUNT_QUOTES from './data/rocket-grunt-quotes.json';
import RocketQuoteLookup from './explain/RocketQuoteLookup.jsx';
import PVP_RANKINGS from './data/pvp-rankings.json';
import META_RANKINGS from './data/meta-rankings.json';
import EVOLUTION_COSTS from './data/evolution-costs.json';
import EVOLUTION_QUESTS from './data/evolution-quests.json';
import SPECIES_META from './data/species-meta.json';
import CHANGELOG from './data/changelog.json';
// Species refinement axes (regional forms / gender slots / un-searchable
// slots) and the shared badge row every chip surface renders. Re-exported
// below so the offline checks keep importing them from App.jsx.
import {
	AXIS_FORM,
	AXIS_GENDER,
	AXIS_SLOT,
	GENDER_LOCK_AXIS,
	RefinementBadges,
	annotationCovers,
	formGuardHides,
	formRegionLabel,
	genderSlotsFor,
	CHIP_REMOVE_TARGET,
	CHIP_BADGE_TARGET,
	INVISIBLE_SLOT_DEX,
	invisibleSlotsFor,
	keptOptions,
	optionPicked,
	refinementAxisFor,
	refinementComplete,
	regionalFormsFor,
	togglePickedOption,
} from './refinements.jsx';
import { lookup as lookupMessage, useTranslation } from './i18n/I18nProvider.jsx';
import { LOCALES } from './i18n/index.js';
import { useAnnounce } from './Announcer.jsx';
import Landing from './Landing.jsx';
import General from './explain/General.jsx';
import Regional from './explain/Regional.jsx';
import Trade from './explain/Trade.jsx';
import Rules from './explain/Rules.jsx';
import Algebra from './explain/Algebra.jsx';
import SwipeOnboarding from './SwipeOnboarding.jsx';
import { AppCredit, WorkshopNav, WORKSHOP_STEPS, STEP_KEY_BY_NUMBER, STEP_NUMBER_BY_KEY } from './explain/Shell.jsx';

// Hash-driven routing.
//   ""                    → landing  (the marketing front door)
//   "#workshop"           → workshop (the actual tool)
//   "#explain/general"    → General  (storage triage chapter)
//   "#explain/regional"   → Regional
//   "#explain/trade"      → Trade
//   "#rules"              → Rules
//   "#explain/algebra"    → Algebra  (set-theory deep dive)
// Hash routing avoids the GitHub Pages 404-on-direct-load problem real paths
// would have without a 404.html shim. Everything is shareable/bookmarkable
// and the browser back/forward buttons work for free.
const VIEW_BY_HASH = {
	'': 'landing',
	'#workshop': 'workshop',
	'#explain/general': 'general',
	'#explain/regional': 'regional',
	'#explain/trade': 'trade',
	'#rules': 'rules',
	'#explain/algebra': 'algebra',
	'#onboard': 'onboard',
};
const HASH_BY_VIEW = {
	landing: '',
	workshop: '#workshop',
	general: '#explain/general',
	regional: '#explain/regional',
	trade: '#explain/trade',
	rules: '#rules',
	algebra: '#explain/algebra',
	onboard: '#onboard',
};
// Step-keyed workshop hashes (#workshop/where, #workshop/what, ...) all map
// to the workshop view; the specific step is parsed by `stepFromHash`.
function viewFromHash() {
	if (typeof window === 'undefined') return 'landing';
	const hash = window.location.hash;
	if (hash.startsWith('#workshop/')) return 'workshop';
	return VIEW_BY_HASH[hash] || 'landing';
}
function stepFromHash() {
	if (typeof window === 'undefined') return null;
	// An area hash (#workshop/sort) is the filter step with that tab open.
	if (areaFromHash()) return STEP_NUMBER_BY_KEY.filter;
	const m = window.location.hash.match(/^#workshop\/(\w+)$/);
	if (!m) return null;
	return STEP_NUMBER_BY_KEY[m[1]] ?? null;
}

// The filter step splits by what the user is doing at that moment (see
// docs/sorting-workflow-spec.md, "Areas"). Keys are deliberately disjoint from
// the wizard step keys, so #workshop/<key> stays unambiguous.
// Upgrades sits between keeping (Sorting) and fighting (Battle): what to
// spend candy, stardust, TMs, caps and Max Particles on.
export const FILTER_AREAS = ['catch', 'sort', 'upgrade', 'battle', 'trade'];
// Landing spots inside the Trade settings for the filter side's edit buttons.
const TRADE_ANCHOR_COLLECT = 'trade-settings-friend-collect';
const TRADE_ANCHOR_BUDDIES = 'trade-settings-buddy-wishes';
const buddyFiltersAnchor = (prefix) => `buddy-filters-${String(prefix).replace(/[^\p{L}\p{N}_-]/gu, '_')}`;
// #workshop/<area>/settings flips that area to its settings; the flip stays
// on while switching tabs, so every area's settings are one view.
const AREA_HASH = /^#workshop\/(\w+)(\/settings)?$/;
export function areaFromHash(hash = typeof window === 'undefined' ? '' : window.location.hash) {
	const m = hash.match(AREA_HASH);
	return m && FILTER_AREAS.includes(m[1]) ? m[1] : null;
}
export function areaSettingsFromHash(hash = typeof window === 'undefined' ? '' : window.location.hash) {
	const m = hash.match(AREA_HASH);
	return !!(m && FILTER_AREAS.includes(m[1]) && m[2]);
}
export function areaHash(area, settings) {
	return `#workshop/${area}${settings ? '/settings' : ''}`;
}
function navigateView(target) {
	if (typeof window === 'undefined') return;
	const hash = HASH_BY_VIEW[target] ?? '';
	if (hash === '') {
		if (window.location.hash) {
			window.history.pushState(null, '', window.location.pathname + window.location.search);
			// pushState doesn't fire hashchange, so dispatch a popstate-equivalent.
			window.dispatchEvent(new HashChangeEvent('hashchange'));
		}
	} else if (window.location.hash !== hash) {
		window.location.hash = hash;
	}
}

// ─── DATA ──────────────────────────────────────────────────────────────────

// What the in-game search bar takes before it truncates, empirically verified
// and documented in the pokemon-go-filters skill. Two places need it: FilterBox
// flags a filter that crosses it, and the intelligent-PvP panel prices its
// carve-out against it — a filter is over budget for reasons that are decided
// several screens away from where the number is shown.
export const SEARCH_CHAR_BUDGET = 5000;
// The one fast move of the Smeargle moveset protection, as a canonical EN move
// name (`move.lock-on`). Lock-On is the max-energy Smeargle set and the only
// fast move in scope; a fast-move list times a charged list would match
// crosses nobody asked for (docs/smeargle-pvp-movesets.md).
export const SMEARGLE_FAST_MOVE = 'lock-on';
// Share of that budget at which the PvP meta carve-out is worth warning about.
// 20% is ~18 species: past there the list is the single biggest thing in the
// filter and every further tap costs another ~56 characters.
const PVP_META_COST_WARN = 0.2 * SEARCH_CHAR_BUDGET;
// How many "best Mega" groups the wild-spawn card lists per spawn pool. Each
// group is a set of interchangeable Megas (src/mega-boost.js), so three groups
// usually name a dozen Megas, enough that one of them is likely charged.
const MEGA_BOOST_GROUPS_SHOWN = 3;
// Megas named per group before the rest fold into "+N more".
const MEGA_BOOST_NAMES_SHOWN = 6;

export const DEFAULT_HUNDOS = [];
// Personal "lucky Pokémon" roster — species the user has at least one
// lucky of. Where this overlaps with DEFAULT_HUNDOS, duplicate copies
// have no remaining purpose (neither IV-chasing nor lucky-friend
// trading) and get swept into trash, never trade. L \ H still keeps
// the standard trash/trade behaviour. Stored as lowercase species
// names; canonicalized on load via `resolveSpecies`.
export const DEFAULT_LUCKIES = [];
// Personal "top raid attackers" — species the user trusts to bring to a raid
// regardless of typing. Used as an OR-allowlist alongside the type-resistor /
// SE-move clauses, so e.g. Mewtwo always surfaces even when its Psychic
// typing isn't a strict resistor for the boss. Stored as lowercase species
// names; canonicalized to the user's locale on load via `resolveSpecies`.
// Forms (Shadow / Mega / Primal) fold into the base species via family
// search — `mewtwo` covers Shadow Mewtwo and Mega Mewtwo Y both.
//
// Seed source: `src/data/meta-rankings.json` (regenerated daily by
// scripts/fetch-meta-rankings.mjs). Mechanics come from the game master —
// alexelgt primary, PokeMiners fallback, because the better-known mirror
// stalls — overlaid with PvPoke for which species are released; the snapshot's
// `sources` block records which mirror answered and how fresh each half is.
// Each species is scored by simulating a raid against a generic tier-5 boss —
// cycle DPS from its real fast/charged moveset, mixed with the total damage
// it lives long enough to deal — and the top N of each type are unioned.
// A data feed beats manual curation because the meta drifts every move
// rebalance; a *simulated* feed beats the previous scoring because that one
// multiplied base attack by charged-move power and looked at nothing else,
// which put Komala and Octillery in the list next to Mewtwo.
export const DEFAULT_TOP_ATTACKERS = META_RANKINGS.topAttackers;

// Personal "top Max Battle attackers" — same idea but only relevant to
// Dynamax/Gigantamax encounters. Seed source: same meta-rankings.json,
// restricted to species the game master marks Dynamax-capable and ordered by
// the same raid rating. Eligibility used to be a hand-maintained set, because
// no pre-parsed feed carried a Dynamax flag; the game master does carry one, under
// Niantic's internal name for the mechanic ("bread"), so the roster is now
// derived too — and the hand-maintained one turned out to be wrong about
// Zacian, Zamazenta, Urshifu and Eternatus. Forms fold into base species —
// `charizard` covers Gigantamax Charizard.
export const DEFAULT_TOP_MAX_ATTACKERS = META_RANKINGS.topMaxAttackers;

// Mythical dex numbers that can NEVER be traded — used to keep untradeable
// species out of the friend-collect suggestion sets (they'd be inert against
// the `!mythical` trade guard anyway, just noise in the chips). Meltan (808)
// and Melmetal (809) are mythical but tradeable, so they're deliberately NOT
// in this set — mirrors the `!mythical,808,809` guard carve-out.
const UNTRADEABLE_MYTHICAL_DEX = new Set([
	151, // Mew
	251, // Celebi
	385, // Jirachi
	386, // Deoxys
	489, // Phione
	490, // Manaphy
	491, // Darkrai
	492, // Shaymin
	493, // Arceus
	494, // Victini
	647, // Keldeo
	648, // Meloetta
	649, // Genesect
	719, // Diancie
	720, // Hoopa
	721, // Volcanion
	801, // Magearna
	802, // Marshadow
	807, // Zeraora
	893, // Zarude
	1025, // Pecharunt
]);

// Species that only move in a Special Trade (legendaries, mythicals, Ultra
// Beasts) — they never belong in a regular-trade friend-collect pack. Derived
// snapshot from the game master's own `pokemonClass` (LEGENDARY ∪ MYTHIC ∪
// ULTRA_BEAST — the classes the Special-Trade rule actually keys off),
// regenerated daily by scripts/fetch-species-meta.mjs — no hand-maintained
// list here. Note Meltan/Melmetal ARE in this set: tradeable (unlike other
// mythicals, hence the `!mythical,808,809` wishlist guard keeps them), but
// only as a Special Trade — so packs never suggest them. The same snapshot
// supplies the starter, "power line" and mega pack pools below.
const SPECIAL_TRADE_DEX = new Set(SPECIES_META.specialTradeDex);

// Baby stages (Pichu, Riolu, Toxel & co.) — the fixed 19-species game
// mechanic, hand-maintained like TRADE_EVO_FAMILIES (no feed carries a baby
// flag). Used by collectibleBaseDex below: a friend-collect pack should ask
// for the stage ABOVE the baby (Pikachu, not Pichu) — babies are egg-centric
// rare catches, and a lucky/hundo baby still has to be evolved out of the
// baby stage before it's the thing the user actually wanted.
const BABY_DEX = new Set([
	172, // Pichu
	173, // Cleffa
	174, // Igglybuff
	175, // Togepi
	236, // Tyrogue
	238, // Smoochum
	239, // Elekid
	240, // Magby
	298, // Azurill
	360, // Wynaut
	406, // Budew
	433, // Chingling
	438, // Bonsly
	439, // Mime Jr.
	440, // Happiny
	446, // Munchlax
	447, // Riolu
	458, // Mantyke
	848, // Toxel
]);

// Child dex → parent dex for every evolution step (species-meta feed, from the
// game master's form-granular `evolutionBranch`). Old snapshots without the
// field degrade gracefully: every species counts as its own base and the packs
// behave as before.
const EVO_PARENT_BY_DEX = SPECIES_META.evoParentByDex || {};
// Inverse (parent → children), for the one walk the parent map can't do:
// hopping DOWN from a baby that is itself the candidate.
const EVO_CHILDREN_BY_DEX = (() => {
	const m = new Map();
	for (const [child, parent] of Object.entries(EVO_PARENT_BY_DEX)) {
		const key = String(parent);
		if (!m.has(key)) m.set(key, []);
		m.get(key).push(parseInt(child, 10));
	}
	return m;
})();

// Evolution lines whose branch is decided by an UNCONTROLLABLE 50:50 roll, so
// owning one tip says nothing about the other. PoGo's `+` is the CANDY family,
// which makes the usual `!+family` exclusion far too coarse here: `!+Schaloko`
// also hides the friend's whole Panekon/Pudox branch — the very thing the
// wishlist still wants. Members get bare (non-`+`) selectors instead, and the
// line only collapses back to `!+base` once every branch is covered.
//
// Tyrogue is deliberately absent: its three-way split is decided by the highest
// IV, which the player controls. (A hundo Tyrogue ties on all three and does
// roll randomly — a rounding error against the cost of a wrong exclusion.)
// Maushold and Dudunsparce are same-dex FORM splits rather than separate
// species, so they cannot be enumerated by name at all.
const SPLIT_FAMILIES = [
	// Waumpel → Schaloko → Papinella | Panekon → Pudox
	{ baseDex: 265, branches: [[266, 267], [268, 269]] },
	// Perlu → Aalabyss | Saganabyss (both pure Water — no type predicate exists)
	{ baseDex: 366, branches: [[367], [368]] },
];
// dex → its SPLIT_FAMILIES entry, for the base and every branch member alike.
const SPLIT_FAMILY_BY_DEX = (() => {
	const m = new Map();
	for (const fam of SPLIT_FAMILIES) {
		m.set(fam.baseDex, fam);
		for (const branch of fam.branches) for (const d of branch) m.set(d, fam);
	}
	return m;
})();

// Baby stages whose `eggsonly` membership is NOT confirmed against the live
// Game Master: its baby flag lists 18 species, and Toxel is absent even though
// the species debuted egg-only. Widening an exclusion with `eggsonly` here
// would risk HIDING the friend's copy — the exact failure the widening exists
// to prevent — so these fall back to exact-name enumeration instead.
const EGGSONLY_UNVERIFIED_DEX = new Set([848]); // Toxel

// The stage a friend-collect pack should actually suggest for a species:
// the base of its evolution line — trades re-roll IVs and luckiness sticks,
// so the base covers the whole line by evolving, while an evolved copy can
// never become the base (a lucky Greedent is not a lucky Skwovet). Two
// exceptions. Per the babies rule above: when the line bottoms out in a baby,
// the collectible base is the stage directly above it (Raichu → Pikachu, not
// Pichu). A candidate that IS a baby hops down to its child when that child
// is unambiguous; Tyrogue (three children) stays put — the pack preview
// toggles let the user drop it by hand. And per SPLIT_FAMILIES: the walk stops
// at the branch's own base, so a pack that wants Papinella asks for Schaloko
// rather than a 50/50 Waumpel. Exported for the offline checks in
// scripts/check-friend-collect.mjs.
export function collectibleBaseDex(dex) {
	const path = [dex];
	let cur = dex;
	// Cycle-guarded walk to the root of the line (real lines are ≤4 hops).
	while (EVO_PARENT_BY_DEX[String(cur)] !== undefined && path.length < 10) {
		const parent = EVO_PARENT_BY_DEX[String(cur)];
		// Don't walk down INTO a coin flip — the branch base is as low as a
		// suggestion can go and still be the thing the user asked for.
		const fam = SPLIT_FAMILY_BY_DEX.get(parent);
		if (fam && fam.baseDex === parent) break;
		cur = parent;
		if (path.includes(cur)) break;
		path.push(cur);
	}
	if (!BABY_DEX.has(cur)) return cur;
	if (path.length >= 2) return path[path.length - 2];
	const children = EVO_CHILDREN_BY_DEX.get(String(cur)) || [];
	return children.length === 1 ? children[0] : cur;
}

// Species a regular trade can deliver: what the friend-collect packs offer.
function regularTradeDex(dex) {
	return !UNTRADEABLE_MYTHICAL_DEX.has(dex) && !SPECIAL_TRADE_DEX.has(dex) && !!pokemonNameFor(String(dex));
}

// Runs the "add new releases automatically" option over a merged config, on
// both of its lists: the user's own friend-collect list (friendCollectAutoNew)
// and every trade buddy that came from a wish link with the option on
// (buddy.autoNewSeen, the sender's watermark). Returns { config, notices }:
// the config with the additions and the moved watermarks, or the same object
// when nothing changed, and one notice per list that gained species
// ({ buddyId: null | id, name: null | buddy name, species: [stored names] }).
//
// The user's own list only takes species while it is in use (not empty): a
// list nobody curated stays empty rather than starting with whatever came out
// this week. Its watermark moves either way, so a list started later does not
// receive the backlog. A buddy's list follows the sender's rule exactly,
// because the sender's own app added the same species to their list.
// `releasedSince` defaults to the deployed snapshot; the checks pass their own.
export function applyNewReleases(cfg, releasedSince = SPECIES_META.releasedSince || {}) {
	if (!cfg || typeof cfg !== 'object') return { config: cfg, notices: [] };
	const rules = { baseOf: collectibleBaseDex, tradeable: regularTradeDex };
	const notices = [];
	let next = cfg;
	const patch = (partial) => {
		next = next === cfg ? { ...cfg, ...partial } : { ...next, ...partial };
	};
	if (cfg.friendCollectAutoNew !== false) {
		const seen = cleanReleaseStamp(cfg.friendCollectAutoNewSeen);
		const { add, through } = newReleasesSince(seen, releasedSince, rules);
		const list = Array.isArray(cfg.friendCollectSpecies) ? cfg.friendCollectSpecies : [];
		const have = new Set(list);
		const added =
			list.length > 0 ? add.map((dex) => pokemonNameFor(String(dex))).filter((sp) => sp && !have.has(sp)) : [];
		if (added.length > 0) {
			patch({ friendCollectSpecies: [...list, ...added] });
			notices.push({ buddyId: null, name: null, species: added });
		}
		if (through !== seen) patch({ friendCollectAutoNewSeen: through });
	}
	const buddies = Array.isArray(cfg.buddies) ? cfg.buddies : [];
	let buddiesChanged = false;
	const nextBuddies = buddies.map((b) => {
		const seen = cleanReleaseStamp(b?.autoNewSeen);
		if (!seen) return b;
		const { add, through } = newReleasesSince(seen, releasedSince, rules);
		const targets = Array.isArray(b.targetSpecies) ? b.targetSpecies : [];
		const have = new Set(targets.map((tg) => (typeof tg === 'string' ? tg : tg?.species)));
		const added = add.map((dex) => pokemonNameFor(String(dex))).filter((sp) => sp && !have.has(sp));
		if (added.length === 0 && through === seen) return b;
		buddiesChanged = true;
		if (added.length > 0) notices.push({ buddyId: b.id, name: b.name || '', species: added });
		return {
			...b,
			autoNewSeen: through,
			targetSpecies: [...targets, ...added.map((species) => normalizeBuddyTarget(species))],
		};
	});
	if (buddiesChanged) patch({ buddies: nextBuddies });
	return { config: next, notices };
}

// The baby stage at the root of a line, when the line HAS one and it isn't the
// species itself. Babies only hatch from eggs and can never be de-evolved, so
// an owned adult says nothing about the baby slot: a lucky Magmar is not a
// lucky Magby. Returns null for lines without a baby, and for a baby itself
// (evolving a lucky baby upward IS free, so the relation is directional).
// Exported for the offline checks in scripts/check-lucky-logic.mjs.
export function babyStageDex(dex) {
	let cur = dex;
	const seen = new Set([cur]);
	while (EVO_PARENT_BY_DEX[String(cur)] !== undefined && seen.size < 10) {
		cur = EVO_PARENT_BY_DEX[String(cur)];
		if (seen.has(cur)) break;
		seen.add(cur);
	}
	return cur !== dex && BABY_DEX.has(cur) ? cur : null;
}

// The root of a species' evolution line — the plain walk, with none of
// collectibleBaseDex's baby / coin-flip special-casing. Two species share a
// PoGo candy family exactly when they share this root, which is what `+name`
// expands to.
function lineRootDex(dex) {
	let cur = dex;
	const seen = new Set([cur]);
	while (EVO_PARENT_BY_DEX[String(cur)] !== undefined && seen.size < 10) {
		cur = EVO_PARENT_BY_DEX[String(cur)];
		if (seen.has(cur)) break;
		seen.add(cur);
	}
	return cur;
}

// An event's catch list grouped by class, per candy family: a spawn is meta
// when any member of its family is in `metaDex`, watchlist when one is in
// `watchDex` (and none is meta), non-meta otherwise. `+name` and the
// standalone meta, watchlist and non-meta piles read the class per family
// too, so the groups' `+name` heads never share a Pokémon. Returns a Map in
// meta, watchlist, non_meta order, holding only the classes that occur.
// Exported for scripts/check-piles.mjs.
export function eventClassGroups(spawnDex, metaDex, watchDex) {
	const roots = (dexes) => new Set([...dexes].map(lineRootDex));
	const metaRoots = roots(metaDex);
	const watchRoots = roots(watchDex);
	const groups = new Map([['meta', []], ['watchlist', []], ['non_meta', []]]);
	for (const dex of spawnDex) {
		const root = lineRootDex(dex);
		groups.get(metaRoots.has(root) ? 'meta' : watchRoots.has(root) ? 'watchlist' : 'non_meta').push(dex);
	}
	for (const [cls, dexes] of groups) if (dexes.length === 0) groups.delete(cls);
	return groups;
}

// The species plus everything it can still evolve into — exactly the set one
// owned lucky/hundo genuinely covers, since luckiness and IVs both survive
// evolution but nothing can ever be de-evolved.
function selfAndDescendants(dex) {
	const out = [dex];
	for (let i = 0; i < out.length && out.length < 10; i++)
		for (const child of EVO_CHILDREN_BY_DEX.get(String(out[i])) || [])
			if (!out.includes(child)) out.push(child);
	return out;
}

// What one owned copy stands for once its have-list scope says "not the
// whole line". The have-list scopes (cfg.luckyScope / cfg.hundoScope, see
// DEFAULT_CONFIG) are per owned species:
//
//   'family'  (the default, absent key) the line is done — the lucky Bibor
//             came out of a lucky Hornliu, so nothing in the line is still
//             wanted. Decided by the LINE rules in lineSlotOwnerIn below.
//   'upward'  this copy and what it can still become — the physically true
//             coverage, since luckiness and IVs survive evolution and nothing
//             de-evolves. A lucky Kokuna fills Kokuna and Bibor, not Hornliu.
//   'exact'   this copy only — a lucky Bibor from a trade says nothing about
//             the Hornliu still wanted for the line. The default for BABIES
//             (haveScopeDefault): a lucky Pichu is kept as a Pichu.
//
// 'upward' from a coin-flip base (SPLIT_FAMILIES) reaches only the base
// itself: one Waumpel becomes exactly one branch, and which one is unknown
// until it evolves. Exported for the offline checks.
export function upwardReach(dex) {
	const fam = SPLIT_FAMILY_BY_DEX.get(dex);
	if (fam && fam.baseDex === dex) return [dex];
	return selfAndDescendants(dex);
}

// The scope a have-list copy has when nothing is stored for it. Babies default
// to 'exact': a lucky Pichu is kept AS a Pichu — evolving it would spend the
// one copy that fills the baby slot, which only eggs refill — so it says
// nothing about the Pikachu and Raichu still wanted. Everything else defaults
// to 'family' (you evolved it, the line is done). Exported for the checks.
export function haveScopeDefault(dex) {
	return BABY_DEX.has(dex) ? 'exact' : 'family';
}

const HAVE_SCOPES = ['family', 'upward', 'exact'];

// The order the badge cycles through, starting from the species' default:
// family → upward → exact for most lines, exact → upward → family for a
// baby. Both step through 'upward' in the middle, so one tap from either
// default is always the narrower-or-wider neighbour, never the far end.
// Exported for the checks.
export function haveScopeCycle(dflt) {
	return dflt === 'exact' ? ['exact', 'upward', 'family'] : ['family', 'upward', 'exact'];
}

// Resolve one have-list copy's scope: the stored value when it is one of the
// three, else the species' default. Only a value that differs from the default
// is ever stored (see mergeImportedConfig), so absence always means default.
// Shared by the merge path and every reader.
export function haveScopeOf(scopeMap, species, dex) {
	const v = scopeMap?.[species];
	return HAVE_SCOPES.includes(v) ? v : haveScopeDefault(dex);
}

// Does this species have anything to scope — a parent or a child in the
// evolution graph? A single-stage species (Lapras, Kangama) has no line, so
// every scope means the same thing and the badge stays off its chip.
// Exported for the offline checks.
export function lineHasStages(dex) {
	return (
		EVO_PARENT_BY_DEX[String(dex)] !== undefined ||
		(EVO_CHILDREN_BY_DEX.get(String(dex)) || []).length > 0
	);
}

// Does the owned copy `owner` (with scope `scope`) fill the slot for `dex`
// under an EXPLICIT scope? Family-scoped owners answer via the line rules in
// lineSlotOwnerIn instead, so this returns false for them.
function explicitScopeReaches(owner, scope, dex) {
	if (scope === 'exact') return owner === dex;
	if (scope === 'upward') return upwardReach(owner).includes(dex);
	return false;
}

// Canonical have-list key for a species string in any locale — the shape the
// annotation maps are keyed by after mergeImportedConfig.
function canonSpeciesKey(s) {
	return resolveSpecies(s) || String(s).toLowerCase();
}

// Every dex a have-list actually holds.
function ownedDexSetOf(names) {
	return new Set((names || []).map((n) => resolveSpeciesInfo(n)?.dex).filter(Boolean));
}

// dex → line scope for one have-list (cfg.luckyScope / cfg.hundoScope, keyed by
// the have-list entry). Two entries resolving to one dex — a locale duplicate
// — keep the wider scope, so a stray narrow twin cannot silently re-open a
// line the other entry closed.
const SCOPE_WIDTH = { exact: 0, upward: 1, family: 2 };
function ownedScopeByDexOf(names, scopeMap) {
	const out = new Map();
	for (const n of names || []) {
		const dex = resolveSpeciesInfo(n)?.dex;
		if (!dex) continue;
		const scope = haveScopeOf(scopeMap, canonSpeciesKey(n), dex);
		const prev = out.get(dex);
		if (!prev || SCOPE_WIDTH[scope] > SCOPE_WIDTH[prev]) out.set(dex, scope);
	}
	return out;
}

// One have-list, partitioned ONCE into what the coverage question needs:
//   familyOwned  the family-scoped copies, as a dex Set — the only ones the
//                line rules read
//   roots        their line roots, for the constant-time "same family" test
//   explicit     the 'upward' / 'exact' copies as [dex, scope] pairs — a short
//                list, scanned per candidate, since it is literal by design
// Callers asking for hundreds of candidates build this once; the wrappers
// below build it on the spot for a single question.
export function ownedLinePartition(ownedDex, scopeOf = null) {
	const familyOwned = new Set();
	const explicit = [];
	for (const d of ownedDex) {
		const scope = scopeOf ? scopeOf(d) : 'family';
		if (scope === 'family') familyOwned.add(d);
		else explicit.push([d, scope]);
	}
	return { familyOwned, explicit, roots: new Set([...familyOwned].map(lineRootDex)) };
}

// Is the collection slot an evolution line stands for already filled by the
// have-list, and by WHICH member? This is the LINE-level question the friend-
// collect packs and the curated chips ask, one level coarser than "do I own
// this exact species": a pack entry is a proxy for its whole line (that is
// what the collectible-base remap makes it), so a lucky Meganie fills the slot
// the pack's Endivie ask exists to fill, and the ask is spent. It is the same
// identity the fallback wishlists' `!+family` exclusions already use — PoGo's
// `+` IS the candy family — with the same two carve-outs those exclusions
// widen for:
//
//   babies      a lucky Magmar is not a lucky Magby: babies only hatch from
//               eggs and nothing de-evolves, so a baby ask is filled by an
//               exact copy alone. (The reverse is free and stays covered: a
//               lucky Magby evolves into a lucky Magmar.) This mirrors the
//               `,eggsonly` widening on the wishlist clause.
//   coin flips  a lucky Papinella says nothing about the Panekon branch
//               (SPLIT_FAMILIES), so a branch is filled only by its own
//               members, and the shared base only once EVERY branch is —
//               owning the base itself settles nothing, since that one
//               specimen evolves into exactly one of the two branches. The
//               split rules therefore run BEFORE the plain "I own this dex"
//               shortcut, or a lucky Waumpel would fill its own slot and
//               retire an ask the line has not finished.
//
// Explicitly scoped copies (see upwardReach) are literal: they fill exactly
// the dex they name, split rules or not (an 'exact' Waumpel DOES fill the
// Waumpel slot — the user said this copy is just a Waumpel), and they take no
// part in the line rules, so an 'exact' Bibor leaves Hornliu on the ask.
//
// Returns the member's dex, the species itself when owned outright, or null.
// The member is what the caller's annotation gates have to read — a Kanto-only
// lucky Vulpix fills the Vulnona slot only for the Kanto ask — and what the
// curated chip names as the reason it is dimmed. Exported for the checks.
export function lineSlotOwnerIn(dex, { familyOwned, explicit, roots }) {
	// The species itself under an explicit scope: a literal match, named first
	// so an exact copy always reads as itself.
	if (explicit.some(([d]) => d === dex)) return dex;
	for (const [d, scope] of explicit) if (explicitScopeReaches(d, scope, dex)) return d;
	const fam = SPLIT_FAMILY_BY_DEX.get(dex);
	if (fam) {
		const branch = fam.branches.find((b) => b.includes(dex));
		if (branch) return branch.find((d) => familyOwned.has(d)) ?? null;
		if (!fam.branches.every((b) => b.some((d) => familyOwned.has(d)))) return null;
		return fam.branches.flat().find((d) => familyOwned.has(d)) ?? null;
	}
	if (familyOwned.has(dex)) return dex;
	if (BABY_DEX.has(dex)) return null;
	const root = lineRootDex(dex);
	if (!roots.has(root)) return null;
	for (const d of familyOwned) if (lineRootDex(d) === root) return d;
	return null;
}

// The boolean form, for one-off questions on a plain dex Set. `scopeOf`
// (dex → 'family' | 'upward' | 'exact') narrows what each copy stands for;
// omitted, every copy is family-scoped. `ownedRoots` is accepted for callers
// that hoisted the family roots themselves and pass no scope lookup.
// Exported for the offline checks in scripts/check-friend-collect.mjs.
export function lineSlotCovered(dex, ownedDex, ownedRoots = null, scopeOf = null) {
	const part = ownedLinePartition(ownedDex, scopeOf);
	if (ownedRoots && !scopeOf) part.roots = ownedRoots;
	return lineSlotOwnerIn(dex, part) !== null;
}

// The same answer with the culprit named. Exported for the offline checks.
export function lineSlotOwner(dex, ownedDex, scopeOf = null) {
	return lineSlotOwnerIn(dex, ownedLinePartition(ownedDex, scopeOf));
}

// Un-searchable slots (Burmy cloaks, Sesokitz seasons, …): is this species'
// annotation started but unfinished? Absent or empty = unknown = complete.
function invisibleSlotsIncomplete(canonSpecies, slotAnn) {
	const entry = invisibleSlotsFor(canonSpecies);
	if (!entry) return false;
	const owned = slotAnn?.[canonSpecies];
	if (!Array.isArray(owned) || owned.length === 0) return false;
	return !entry.slots.every((s) => owned.includes(s));
}

// Evolution-line ROOTS with an un-searchable slot still unfilled, each mapped
// to the unfinished species' catalog entries. Keyed by root rather than by
// species name because family-wide reasoning is what every caller does:
// `!+X` expands to the whole candy family, so owning a Kronjuwild would
// otherwise emit `!+kronjuwild` and hide the Sesokitz whose seasons are still
// incomplete, defeating the withholding entirely — and the packs' line-level
// coverage would drop the same ask by the other route. One unfilled slot
// suppresses both for every member of that family. The callers that only ask
// "is this line unfinished?" read it as a plain `.has(root)`; the entries are
// there for the one caller that also needs their types (see
// formsSafeDespiteSlots).
function incompleteSlotsByRoot(slotAnn) {
	const roots = new Map();
	for (const key of Object.keys(slotAnn || {})) {
		if (!invisibleSlotsIncomplete(key, slotAnn)) continue;
		const d = resolveSpeciesInfo(key)?.dex;
		if (!d) continue;
		const root = lineRootDex(d);
		if (!roots.has(root)) roots.set(root, []);
		roots.get(root).push(invisibleSlotsFor(key));
	}
	return roots;
}

// One have-list, prepared for the line-coverage question: the partition above
// plus the roots whose un-searchable slots are still unticked. Built once per
// list per rebuild — the packs ask the question for hundreds of species.
// Exported so the "target covered" notice reads the have-lists exactly as the
// filter does.
export function buildOwnedLine(names, slotAnn, scopeMap) {
	const dexSet = ownedDexSetOf(names);
	const scopeByDex = ownedScopeByDexOf(names, scopeMap);
	const scopeOf = (dex) => scopeByDex.get(dex) || 'family';
	return {
		dexSet,
		scopeOf,
		...ownedLinePartition(dexSet, scopeOf),
		slotGaps: incompleteSlotsByRoot(slotAnn),
	};
}

// WHICH member of a prepared have-list fills the slot for `dex` — the species
// itself, another stage of its line, or null. A coin-flip line is never
// settled by one specimen (its own base included), so the split rules decide
// before exact ownership does; and a line with an un-searchable slot still
// unticked keeps being asked for unless the exact species is owned, the same
// gate that withholds the fallback wishlists' `!+family` exclusion.
// Exported for the checks.
export function lineCoverageOwner(dex, line) {
	if (!dex) return null;
	if (SPLIT_FAMILY_BY_DEX.has(dex)) return lineSlotOwnerIn(dex, line);
	if (line.dexSet.has(dex)) return dex;
	if (line.slotGaps.has(lineRootDex(dex))) return null;
	return lineSlotOwnerIn(dex, line);
}

// Everything a curated collect target restricts itself to, from the config:
// a gender lock, the regional forms still asked for, the un-searchable slots
// still asked for (each null = unrestricted, see keptOptions). Shared by the
// filter and the "target covered" notice so the two never disagree on what a
// target wants. Exported for the checks.
export function friendCollectWantsFor(cfg, canonName) {
	const g = (cfg.friendCollectGenders || {})[canonName];
	return {
		gender: g === 'male' || g === 'female' ? g : null,
		forms: keptOptions(
			(regionalFormsFor(canonName) || []).map((f) => f.key),
			(cfg.friendCollectDropForms || {})[canonName],
		),
		slots: keptOptions(invisibleSlotsFor(canonName)?.slots || [], (cfg.friendCollectDropSlots || {})[canonName]),
	};
}

// Does the have-list member that fills a target's slot satisfy the target's
// own restrictions? The gates (annotationCovers) read the OWNER's annotations
// — form, gender and slot keys are shared along a line, so a Kanto-only lucky
// Vulpix fills a Vulnona ask that still wants Kanto, and not one narrowed to
// Alola. null owner = not covered. Exported for the checks.
export function lineOwnerCovers(ownerDex, ann, want) {
	if (!ownerDex) return false;
	const owner = pokemonNameFor(String(ownerDex));
	return !!owner && annotationCovers(owner, ann, want);
}

// The "not on the list yet" finder for one have-list: `head` (`4*` for the
// hundos, `lucky` for the luckies) minus every species the list already
// accounts for, so what is left in the game is a hundo or lucky the app has
// not been told about. "Accounts for" is lineCoverageOwner, the same answer
// every coverage question in the app reads: a 'family'-scoped Lichtel hides
// the whole line (`!+lichtel`), an 'exact' one only itself, an 'upward' one
// itself and what it can become, and a coin-flip split line is never settled
// by one specimen, though a listed species always hides itself (a listed
// split base too). A family the list covers whole collapses to one `!+root`;
// a partly covered one names its covered members bare. Species-level only:
// a search term cannot tell regional forms or genders apart, so an owned
// Kanto Sandan also hides a new Alolan one. Entries that do not resolve to a
// species cannot be excluded and are skipped. Exported for check-lucky-logic.
export function missingHaveFinder(names, line, head, outputLocale = 'de') {
	return [head, ...missingHaveClauses(names, line, outputLocale)].join('&');
}

// The clauses alone: one `!+root` per fully listed line, one `!name` per
// listed member of a partly listed one. The bottle-cap strings append them to
// drop every family the hundo list already accounts for.
export function missingHaveClauses(names, line, outputLocale = 'de') {
	const name = (dex) => speciesForOutput(pokemonNameFor(String(dex), 'de') || String(dex), outputLocale);
	const roots = new Set();
	for (const n of names || []) {
		const dex = resolveSpeciesInfo(n)?.dex;
		if (dex) roots.add(lineRootDex(dex));
	}
	const clauses = [];
	for (const root of [...roots].sort((a, b) => a - b)) {
		const members = selfAndDescendants(root);
		// A listed species is recorded whatever the line rules say about it:
		// lineCoverageOwner asks "is this ask settled?", and for a coin-flip
		// base (Waumpel, Perlu) that stays no until every branch is owned, but
		// this finder asks "is it on the list?", and a listed Waumpel is.
		const covered = members.filter((d) => line.dexSet.has(d) || lineCoverageOwner(d, line) !== null);
		if (covered.length === 0) continue;
		if (covered.length === members.length) clauses.push(`!+${name(root)}`);
		else for (const d of covered) clauses.push(`!${name(d)}`);
	}
	return clauses;
}

// Every name that `+X` could use to select this species — i.e. the species plus
// every other member of its candy family, lowercased in the output locale.
// `+name` selects on the candy family, so owning a hundo Pikachu makes the
// filter's `+pikachu` term match a Raichu too; anything modelling a mon for
// evalFilter has to know that. Returns [] for unresolvable input.
// Exported for VerifyPanel and scripts/check-verify.mjs.
export function candyFamilyNames(species, outputLocale = 'de') {
	const info = resolveSpeciesInfo(species);
	if (!info) return [];
	return [
		...new Set(
			selfAndDescendants(lineRootDex(info.dex))
				.map((d) => pokemonNameFor(String(d), outputLocale))
				.filter(Boolean)
				.map((n) => n.toLowerCase()),
		),
	];
}

// Does any hundo sit in the same candy family as `species`? A raw string
// compare gets this wrong twice over: hundos are stored in whatever output
// locale was active when they were typed (an imported "Charizard" and a typed
// "glurak" are the same mon), and the filter's `+name` term selects the whole
// candy family, so a hundo Pikachu covers a Raichu. Compare on the line root —
// the same identity `+name` itself uses. Mirrors the canonKey idea in
// buildFilters, one level up from names to families.
// Exported for scripts/check-verify.mjs.
export function hundoFamilyMatch(hundos, species) {
	const info = resolveSpeciesInfo(species);
	if (!info) return false;
	const root = lineRootDex(info.dex);
	return (hundos || []).some((h) => {
		const hi = resolveSpeciesInfo(h);
		return !!hi && lineRootDex(hi.dex) === root;
	});
}

// Trade-evo families: dex-keyed identity, German base name as the user-facing
// config key (kept stable so persisted localStorage state ["abra", "machollo"]
// keeps working across locale changes). `baseDex` is the family head for
// `+Family` rendering; `memberDex` is the full evolution line for hundo-overlap
// detection.
const TRADE_EVO_FAMILIES = {
	abra: { baseDex: 63, memberDex: [63, 64, 65] },
	machollo: { baseDex: 66, memberDex: [66, 67, 68] },
	kleinstein: { baseDex: 74, memberDex: [74, 75, 76] },
	nebulak: { baseDex: 92, memberDex: [92, 93, 94] },
	kiesling: { baseDex: 524, memberDex: [524, 525, 526] },
	praktibalk: { baseDex: 532, memberDex: [532, 533, 534] },
	laukaps: { baseDex: 588, memberDex: [588, 589] },
	schnuthelm: { baseDex: 616, memberDex: [616, 617] },
	paragoni: { baseDex: 708, memberDex: [708, 709] },
	irrbis: { baseDex: 710, memberDex: [710, 711] },
};

// Capitalized base species name in the user's PoGo *output* language —
// used in `+Family` filter syntax. Falls back to the German config key if
// the locale dictionary is missing the entry.
export function teDisplay(baseKey, outputLocale = 'de') {
	const family = TRADE_EVO_FAMILIES[baseKey];
	const fallback = baseKey.charAt(0).toUpperCase() + baseKey.slice(1);
	if (!family) return fallback;
	const name = pokemonNameFor(String(family.baseDex), outputLocale);
	if (!name) return fallback;
	return name.charAt(0).toUpperCase() + name.slice(1);
}

export const DEFAULT_CONFIG = {
	// Mode
	expertMode: false, // hides niche toggles in normal mode
	// Sorting-pile budgets: only the numbers the user changed in expert mode.
	// Effective budgets are BUDGET_DEFAULTS overlaid with these, so a budget
	// added later reaches every saved config without a migration. Simple mode
	// ignores them and uses the defaults (docs/sorting-workflow-spec.md).
	budgets: {},
	// Job tag names the user renamed (docs/sorting-workflow-spec.md, "Tagging
	// scheme"); JOB_TAG_DEFAULTS for the rest. Tradebait is basarTagName and
	// "promised" is each trade buddy's prefix, so neither is in here.
	jobTags: {},
	// Sorting piles the user hid (ids); hidden piles sit in a "hidden" list.
	hiddenPiles: [],

	// PvP
	pvpMode: 'strict', // "loose" | "intelligent" | "strict" | "none"
	// "Intelligent" splits the PvP carve-out in two: everything gets the base
	// tier (strict by default — a perfect 0/3-4/3-4 spread is cheap insurance
	// against a future buff), and the species you actually play get the wider
	// meta tier. The list starts EMPTY on purpose; one tap seeds it from the
	// Superliga/Hyperliga packs (pvpMetaPacks), and it is curated from there.
	// With an empty list, intelligent is byte-identical to the base tier.
	pvpMetaSpecies: [],
	pvpMetaTier: 'loose', // IV tier for the curated list — "loose" | "strict"
	pvpBaseTier: 'strict', // IV tier for everything else — "loose" | "strict" | "none"

	// Universal protections (most always-on in normal mode; visible in expert)
	protectFavorites: true,
	protectFourStar: true, // never toss any 4★ hundo (Regel 1) — expert can disable with confirmation
	// Treat 0/0/0 IV catches as collectibles: AND-guards in trash/trade/shadow
	// keep them safe, and an nundoSort FilterBox surfaces them for browsing.
	// Default off — most users don't care; expert opt-in only.
	protectNundos: false,
	protectTradeEvos: true, // protect trade-evolution candidates from trash (free evos via tausch)
	// Once a regional has been traded, the "keep it for trade" rationale is
	// spent — bad-IV traded Alolan Raichu (Psychic) etc. fall into trash like
	// any other dupe. Mirrors the trade-evo carve-out above (`,traded` token).
	// Trade-buddy stockpiles tagged with a configured buddy's prefix (e.g.
	// #Auri:abra) are still auto-protected by the per-buddy `!#${prefix}`
	// clause; ad-hoc keepers use #Trade / #Fern-Tausch / custom tags. Off =
	// legacy unconditional protection for every regional form.
	trashTradedRegionals: true,
	protectAnyTag: true, // protects ANY tagged Pokémon (catch-all !# clause)
	protectShinies: true,
	protectLuckies: true,
	protectLegendaries: true,
	protectMythicals: true,
	// Species you have spares of, carved OUT of `!mythical` as `!mythical,<name>`
	// (comma = OR, so a listed species stops being protected). Ships EMPTY on
	// purpose: a non-empty default silently strips mythical protection from
	// someone else's limited research/Mystery-Box catch. Opt in per account.
	mythTooManyOf: [], // (canonicalized on load)
	protectUltraBeasts: true,
	protectShadows: true, // Crypto in trash; trade ALWAYS excludes (untradeable)
	// The shadow gradient: five independent rules that decide what still stays
	// out of the trash once protectShadows is OFF. Each is its own scoped clause
	// (or clause set) in the trash builder, so any combination is valid; all on
	// by default, and all suppressed while the broad flag is on, so default
	// output stays byte-identical. They replaced the bundled
	// `protectShadowPurifyOnly` floor (dropped on import, see mergeImportedConfig).
	protectShadowThreeStar: true, // keep 3★ and better
	protectShadowAttack: true, // keep attack IV 11+ (bucket 3-4)
	protectShadowCheapPurify: true, // keep candy-km < 3 (cheap event-task purify)
	protectShadowChargeTm: true, // keep Charge-TM'd (no Frustration any more)
	protectShadowKeepers: true, // keep the shadowKeeperSpecies families
	protectPurified: true,
	protectCostumes: true,
	protectBackgrounds: true,
	protectLegacyMoves: true,
	// Smeargle's Sketched moveset always carries the @special flag — without
	// a carve-out, every single Smeargle gets auto-protected. False (default)
	// adds `,smeargle` to the legacy-moves trash clause so regular Smeargles
	// still go in the bin. Expert users can flip this on to revert.
	protectSmeargleLegacy: false,
	// Smeargle with a PvP moveset (docs/smeargle-pvp-movesets.md). Smeargle
	// copies the fast move and the FIRST charged move of the Pokémon it
	// photobombs and never holds a second charged move, so a set is one fast
	// move and one charged move. The fast move is fixed to Lock-On
	// (SMEARGLE_FAST_MOVE, the max-energy set); the charged list is the user's,
	// stored as canonical lowercase EN move names (the `move.*` keys, the way
	// species lists store canonical names) and rendered in the output locale.
	// A Smeargle with Lock-On AND any listed charged move stays out of trash,
	// trade and buddy-catch; the Sorting piles' ③ reads the list as a value.
	// Emits nothing while the list is empty.
	protectSmeargleMovesets: true,
	smeargleChargedMoves: ['flying press', 'techno blast'], // (canonicalized on load)
	protectBabies: true,
	protectXXL: true,
	protectXL: true,
	protectXXS: true,
	// Irrbis (Pumpkaboo, 710) spawns in four sizes, and two of them fix the
	// size flag: a Super Irrbis is always XXL and a Small one always XXS, so
	// the two size guards protect nothing for that species and a costume week
	// leaves hundreds of "XXL" Irrbis nobody can release. On, the trash, trade
	// and buddy catch filters carve Irrbis out of `!xxl` and `!xxs` (an Irrbis
	// the trash would release is better handed to a friend who gets the free
	// evolution), and the trash alone lets an XXL or XXS Irrbis past the
	// family's untraded trade-evo guard (`!+Irrbis,traded,xxl,xxs`); an
	// Average or Large Irrbis keeps that guard, and `!xl` and Pumpdjinn are
	// untouched.
	// Hardcoded to the one species whose size flags carry no rarity;
	// expert-only, default off so the default output stays byte-identical
	// (docs/sorting-workflow-spec.md, "Areas").
	irrbisSizes: false,
	protectDoubleMoved: true,
	protectDynamax: true,
	// Gigantamax floor. Default ON but suppressed (never emitted) whenever
	// protectDynamax is on, since Gigantamax-capable is a subset of Dynamax-
	// capable. Only bites when broad Dynamax protection is off: keeps the rare
	// Giga species while ordinary Dynamax commons become releasable.
	protectGigantamax: true,
	protectNewEvolutions: true, // (was protectMegaConditional — name simplified, mega0 logic preserved)
	protectBuddies: false,

	// Trade tags (both protected as TAGS in PoGo via #name syntax)
	basarTagName: 'Tradebait', // bulk trade tag; not `Trade`, which would prefix-match the `Trade-<Name>` buddy tags
	fernTauschTagName: 'Fern-Tausch', // Niantic's official long-distance trade tag (Dec 2025)
	// EvoSwap tag — used by the trade-buddy purified-dex coordination filter
	// in the Team Rocket aux section. Renaming lets you run multiple parallel
	// swap campaigns ("EvoSwap-Maja", "EvoSwap-Tom") without overlap.
	evoSwapTagName: 'EvoSwap',

	// Custom tag protections — comma-separated list of additional #tags to protect
	customProtectedTags: '', // e.g. "pvpiv,keep,shiny-hunting"

	// League tags — configurable for users with different naming conventions
	leagueTags: 'ⓤ,ⓖ,ⓛ', // comma-separated; my default uses Unicode circles

	// Regional groups (populated by App init)
	regionalGroups: {},
	enabledTradeEvos: [],
	customCollectibles: [], // user-added species to protect (lowercase German names)
	// "Have friends collect for me" — curated species list for the positive
	// friend-collect wishlist (lowercase German names, like customCollectibles).
	// Entries stay stored even once found; the string just stops emitting them
	// (mode switches or resets bring them back without retyping).
	friendCollectSpecies: [],
	// Which goal prunes the curated wishlist: 'lucky' (default) | 'hundo' |
	// 'both' ('both' = covered only once lucky AND hundo are owned).
	friendCollectMode: 'lucky',
	// Restrict the curated wishlist string to guaranteed-lucky old catches
	// (lucky mode only). Persisted config rather than per-session UI state —
	// it's a curation setting like the mode above.
	friendCollectGuaranteedOnly: false,
	// Coverage overrides: curated species that stay in the string even though
	// the current focus counts them as owned (e.g. keep hunting the hundo on a
	// species whose lucky already landed). Subset of friendCollectSpecies.
	friendCollectForced: [],
	// Per-target refinements — click-only (chip pickers; typed input never
	// sets these). Keys are canonical storage-locale species names, kept a
	// subset of friendCollectSpecies on merge.
	//   friendCollectGenders:   { species: 'male' | 'female' } — emits a
	//     scoped `!species,<gender>` guard (Combee/Salandit gender locks).
	//   friendCollectDropForms: { species: [formKey, …] } — regional forms
	//     the friend should NOT collect, buddy dropForms semantics; emits one
	//     `!species,<De Morgan types>` guard per dropped form. Only species
	//     in the regional-forms catalog.
	//   friendCollectDropSlots: { species: [slotKey, …] } — the un-searchable
	//     slots (INVISIBLE_FORM_SLOTS: Burmy cloaks, Sesokitz seasons, …) the
	//     friend should NOT hunt. The have-list mirror of this is
	//     hundoSlots/luckySlots, and like those it can never become a guard —
	//     PoGo search cannot name these forms at all. Its whole effect is on
	//     COVERAGE: the target only counts as done once every slot still
	//     asked for is ticked on the matching have-list. Only species in the
	//     INVISIBLE_FORM_SLOTS catalog.
	friendCollectGenders: {},
	friendCollectDropForms: {},
	friendCollectDropSlots: {},
	// "Add new releases automatically": species Pokémon GO releases from now on
	// join friendCollectSpecies by themselves (src/release-watch.js), and a
	// wish link carries the option to the friend's buddy for this list. On by
	// default. friendCollectAutoNewSeen is the watermark: the newest release
	// stamp (species-meta releasedSince) this list has already looked at. Null
	// until the first load, which sets it without adding anything, so turning
	// the option on never back-fills the species released before.
	friendCollectAutoNew: true,
	friendCollectAutoNewSeen: null,
	// Form annotations for the have-lists: which regional form(s) the owned
	// lucky/hundo actually is ({ species: [formKey, …] }). Click-only badges
	// on the step-3 chips; absent key = form unknown → exactly today's
	// species-level behavior everywhere. Consumed by (a) the friend-collect
	// coverage predicate and (b) form-scoped `!+family` exclusions in the
	// fallback wishlists. hundos/luckies live outside config, so stale keys
	// are pruned in the chip handlers and ignored by consumers, not in merge.
	hundoForms: {},
	luckyForms: {},
	// Gender annotations for the have-lists, the exact sibling of the form maps
	// above ({ species: ['female' | 'male', …] }). Only for GENDER_SLOT_DEX
	// species, where the wrong gender is a dead end (a ♂ Wadribie never becomes
	// Honweisel) or where gender picks a distinct dex entry (Psiaugon). Absent
	// key = gender unknown → exactly today's species-level behavior. Same
	// stale-key rule as the form maps: pruned in the chip handlers, not in merge.
	hundoGenders: {},
	luckyGenders: {},
	// Un-searchable slot annotations ({ species: [slotKey, …] }) for the
	// INVISIBLE_FORM_SLOTS species. PoGo search cannot express these, so they
	// never become a guard — their ONLY effect is that the friend wishlists
	// keep asking for the species until every slot is ticked, instead of
	// excluding the whole family the moment one copy lands.
	hundoSlots: {},
	luckySlots: {},
	// Line-scope annotations for the have-lists
	// ({ species: 'family' | 'upward' | 'exact' }), the fourth axis beside
	// forms/genders/slots. What one owned copy stands for when a wishlist, a
	// pack or a curated chip asks "is this line done?":
	//   'family' the line is done (the lucky Bibor was a lucky Hornliu once).
	//            The default for every non-baby line.
	//   'upward' this copy and what it can still evolve into (a lucky Kokuna
	//            covers Kokuna and Bibor, not Hornliu).
	//   'exact'  this copy only (a traded lucky Bibor leaves Hornliu wanted).
	//            The default for babies: a lucky Pichu is kept as a Pichu.
	// Only a value that differs from the species' default (haveScopeDefault) is
	// stored; absence is the default, so an untouched config changes nothing.
	// Same stale-key rule as the other maps.
	// Consumed by lineSlotCovered (packs + curated chips) and the fallback
	// wishlists' owned-line exclusions (exclusionPlanFor).
	hundoScope: {},
	luckyScope: {},
	// Sesokitz / Kronjuwild spawn in the season matching your hemisphere. The
	// app infers it from your home pin plus the live in-game Season window and
	// highlights the slot you can actually fill right now. Purely a UI hint —
	// it never reaches buildFilters, because a clock inside a pure function
	// would make the golden fixture non-deterministic. seasonAuto turns the
	// inference off; seasonOverride pins a season by hand and wins over both.
	seasonAuto: true,
	seasonOverride: null,
	// Trade buddies — list of { id, name, tagPrefix, events: [event-names] }
	// tagPrefix matches any sub-tag (e.g. #Auri matches #Auri:hat-pika via PoGo prefix match).
	buddies: [],
	// Wish-list share links (src/share-link.js): the name a friend's app files
	// this user's list under, and a per-install id generated on the first share
	// so a later link updates that friend's buddy instead of adding another.
	// Empty until the user shares; never part of any filter string.
	shareName: '',
	shareId: '',

	// Scope safety
	cpCap: 2000,
	ageScopeDays: 30, // "Vor wie vielen Tagen gefangen — Filterumfang"
	distanceProtect: 100, // km — Pilot medal protection
	// Lucky-trade protection: catches from this year or earlier are likely
	// guaranteed-lucky candidates (PoGo's lucky-trade window grows with age).
	// Emits `year{N}-` as an AND-clause so old untraded mons stay out of the
	// bulk trash/trade/gift/cheap-evolve outputs. Disable in expert mode by
	// flipping `protectLuckyEligible` off or setting the year to 0.
	protectLuckyEligible: true,
	luckyEligibleYear: 21, // 2-digit year cutoff; mons caught in this year or later are still trashable

	// Shadows you'd never purify, even during take-over events. Acts as
	// belt-and-suspenders alongside !legendär — the legendary entries here
	// duplicate that protection so the list stays complete if the global
	// flag is ever toggled off. Resolved via `resolveSpecies` so users can
	// type in any locale; expanded family-wide (+species) by shadowSafe, and
	// used as the fourth floor clause of the trash crypto guard.
	//
	// Seed source: `src/data/meta-rankings.json` (regenerated daily by
	// scripts/fetch-meta-rankings.mjs; see DEFAULT_TOP_ATTACKERS above for the
	// upstream split and the snapshot's `sources` block for what answered). It
	// is the top-N-per-type cut of every species that HAS a Shadow form — a
	// union of the game master's own shadow blocks with PvPoke's roster, so
	// neither a stalled mirror nor a flat list can drop a keeper alone — scored
	// with the Shadow multipliers the game master itself publishes (×1.2 attack,
	// ×0.8333333 defence) — so it answers "is Shadow the form worth keeping"
	// rather than "is this species good", which is the question this list is
	// actually asking. Killing the prior hand-curated tier-list constant: it
	// had drifted, and not only by being out of date. It named Espeon, Sylveon,
	// Glaceon, Togekiss and Roserade as shadow keepers, and none of the five
	// has a Shadow form at all — neither the Eevee, Togepi nor Budew line
	// carries a shadow entry anywhere in the game master, which the Rocket
	// lineup snapshot independently agrees with. Five of its fifty-nine entries
	// could never have matched a single Pokémon.
	shadowKeeperSpecies: META_RANKINGS.shadowKeepers,
	// The feed as it stood at the last merge, for each seeded roster. Not user
	// settings — bookkeeping that lets reconcileSeededList tell "new since your
	// last visit" from "you deleted this". topAttackers / topMaxAttackers live
	// in their own storage keys, but their fingerprints ride here so the whole
	// set travels together through export/import.
	shadowKeeperSeen: META_RANKINGS.shadowKeepers,
	topAttackerSeen: META_RANKINGS.topAttackers,
	topMaxAttackerSeen: META_RANKINGS.topMaxAttackers,

	// Optional tag bookkeepers can use to manually flag a non-keeper shadow
	// for Frustration removal during a take-over (e.g. a high-IV gem they
	// want to keep but isn't on the meta-attacker list). Empty by default.
	removeFrustrationTagName: '',

	// Raid + max-battle counter filters. When true, appends `&!@3move` to
	// every per-boss filter, narrowing the result to attackers whose second
	// charge move is already unlocked. Default off so newer accounts still
	// see candidates worth investing in.
	raidRequireSecondMove: false,

	// Team Rocket lenient fallback. When true, each leader phase / typed grunt
	// gets a SECOND "broad" counter FilterBox next to the strict one: any
	// super-effective move in ANY slot OR a high-CP bulky pick, still guarded
	// against the lineup's weaknesses. The strict filter often collapses to a
	// handful of mons (it demands an SE fast AND SE charge move on one species),
	// so this surfaces more of the user's box. Default on; toggle visible in
	// normal mode too.
	rocketLenientCounters: true,

};

// ─── REGIONAL FORM CHECKS ───────────────────────────────────────────────────
//
// Each entry is grouped by collection theme. Type-checked entries protect a
// regional FORM (e.g. Hisui Typhlosion) without touching the regular form.
// Pure-name entries protect the species outright; if all members of a known
// "form trio" (e.g. all 3 Vivillon patterns) are enabled, we auto-collapse
// to "+Family" syntax to save chars and protect the whole evolution line.
//
// `tier` controls the "Recommended" default:
//   "S" — genuinely chase-worthy (regional locks, sub-1% spawns, evolution-gated rares)
//   "A" — worth keeping good ones (event-locked starters, soft regionals, meta attackers)
//   "C" — common base-form Alolan/Galarian junk most collectors don't bother with
// Entries without a tier are treated as "A" (default-on).

const REGIONAL_GROUPS = {
	alolan: {
		labelKey: 'app.regional.alolan.label',
		descriptionKey: 'app.regional.alolan.description',
		typeChecks: [
			{ species: 'Raichu', type: 'psychic', tier: 'A', noteKey: 'app.regional.alolan.notes.raichu_psychic' },
			{ species: 'Sandan', type: 'ice', tier: 'C', noteKey: 'app.regional.alolan.notes.sandan_ice' },
			{ species: 'Vulpix', type: 'ice', tier: 'C', noteKey: 'app.regional.alolan.notes.vulpix_ice' },
			{ species: 'Digda', type: 'steel', tier: 'C', noteKey: 'app.regional.alolan.notes.digda_steel' },
			{ species: 'Mauzi', type: 'dark', tier: 'C', noteKey: 'app.regional.alolan.notes.mauzi_dark' },
			{
				species: 'Kleinstein',
				type: 'electric',
				tier: 'C',
				noteKey: 'app.regional.alolan.notes.kleinstein_electric',
			},
			{ species: 'Kokowei', type: 'dragon', tier: 'A', noteKey: 'app.regional.alolan.notes.kokowei_dragon' },
			{ species: 'Knogga', type: 'ghost', tier: 'A', noteKey: 'app.regional.alolan.notes.knogga_ghost' },
		],
		collectors: [],
	},
	galarian: {
		labelKey: 'app.regional.galarian.label',
		descriptionKey: 'app.regional.galarian.description',
		typeChecks: [
			{ species: 'Smogmog', type: 'fairy', tier: 'A', noteKey: 'app.regional.galarian.notes.smogmog_fairy' },
			{ species: 'Pantimos', type: 'ice', tier: 'S', noteKey: 'app.regional.galarian.notes.pantimos_ice' },
			{ species: 'Makabaja', type: 'ground', tier: 'C', noteKey: 'app.regional.galarian.notes.makabaja_ground' },
			{
				species: 'Porenta',
				type: 'fighting',
				tier: 'A',
				noteKey: 'app.regional.galarian.notes.porenta_fighting',
			},
			{ species: 'Corasonn', type: 'ghost', tier: 'A', noteKey: 'app.regional.galarian.notes.corasonn_ghost' },
		],
		collectors: [],
	},
	hisuian: {
		labelKey: 'app.regional.hisuian.label',
		descriptionKey: 'app.regional.hisuian.description',
		typeChecks: [
			{ species: 'Tornupto', type: 'ghost', tier: 'A', noteKey: 'app.regional.hisuian.notes.tornupto_ghost' },
			{ species: 'Admurai', type: 'dark', tier: 'S', noteKey: 'app.regional.hisuian.notes.admurai_dark' },
			{
				species: 'Dressella',
				type: 'fighting',
				tier: 'A',
				noteKey: 'app.regional.hisuian.notes.dressella_fighting',
			},
			{ species: 'Arktilas', type: 'rock', tier: 'A', noteKey: 'app.regional.hisuian.notes.arktilas_rock' },
			{
				species: 'Silvarro',
				type: 'fighting',
				tier: 'A',
				noteKey: 'app.regional.hisuian.notes.silvarro_fighting',
			},
			{ species: 'Voltobal', type: 'grass', tier: 'A', noteKey: 'app.regional.hisuian.notes.voltobal_grass' },
			{ species: 'Lektrobal', type: 'grass', tier: 'A', noteKey: 'app.regional.hisuian.notes.lektrobal_grass' },
			{ species: 'Sichlor', type: 'rock', tier: 'A', noteKey: 'app.regional.hisuian.notes.sichlor_rock' },
		],
		collectors: [],
	},
	paldean: {
		labelKey: 'app.regional.paldean.label',
		descriptionKey: 'app.regional.paldean.description',
		typeChecks: [
			{
				species: 'Tauros',
				type: 'fighting',
				excludeTypes: ['fire', 'water'],
				tier: 'S',
				noteKey: 'app.regional.paldean.notes.tauros_fighting',
			},
			{ species: 'Tauros', type: 'fire', tier: 'S', noteKey: 'app.regional.paldean.notes.tauros_fire' },
			{ species: 'Tauros', type: 'water', tier: 'S', noteKey: 'app.regional.paldean.notes.tauros_water' },
		],
		collectors: [],
	},
	regionals: {
		labelKey: 'app.regional.regionals.label',
		descriptionKey: 'app.regional.regionals.description',
		// Base Tauros uses a typeCheck (Normal type) instead of a bare-species
		// collector so it doesn't umbrella-protect the Paldean forms (which the
		// paldean group handles with their own Fighting/Fire/Water typeChecks).
		// Auto-drops for US/Canada users via the Tauros KMZ polygon's typeChecks.
		typeChecks: [
			{ species: 'Tauros', type: 'normal', tier: 'S', noteKey: 'app.regional.regionals.notes.tauros_normal' },
		],
		collectors: [
			// Kontinent-exklusiv (Type 1 polygons in KMZ)
			'Kangama',
			'Skaraborn',
			'Corasonn',
			'Qurtel',
			'Tropius',
			'Relicanth',
			'Pachirisu',
			'Plaudagei',
			'Venuflibis',
			'Maracamba',
			'Symvolara',
			'Bisofank',
			'Humanolith',
			'Resladero',
			'Clavion',
			'Curelei',
			'Pantimos',
			'Pantimimi',
			'Porenta', // Mr. Mime / Mime Jr. / Farfetch'd
			'Volbeat',
			'Illumise', // Type 3 paired (E/W)
			'Muramura',
			'Kopplosio', // Stakataka / Blacephalon (E/W)
			'Katagami',
			'Kaguron', // Kartana / Celesteela (N/S)
			// Type 3 paired (Zangoose/Seviper, Lunatone/Solrock — swap regions periodically)
			'Sengo',
			'Vipitis', // Zangoose / Seviper
			'Lunastein',
			'Sonnfel', // Lunatone / Solrock
			// Type 4 hemispheric (Throh/Sawk, Heatmor/Durant)
			'Karadonis',
			'Jiutesto', // Sawk / Throh
			'Furnifraß',
			'Fermicula', // Heatmor / Durant
			// Type 5 Big-Three trios (3 continents — Lake Guardians, Elemental Monkeys)
			'Selfe',
			'Vesprit',
			'Tobutz', // Uxie / Mesprit / Azelf
			'Vegimak',
			'Grillmak',
			'Sodamak', // Pansage / Pansear / Panpour
		],
	},
	collectibles: {
		labelKey: 'app.regional.collectibles.label',
		descriptionKey: 'app.regional.collectibles.description',
		typeChecks: [],
		// Per-collector notes. Used as the tooltip on the editor toggle so the user
		// can see WHY this species is in collectibles (typically: forms can't be
		// distinguished in PoGo's search syntax, so we protect the whole species
		// and the user trades local-form duplicates to friends).
		collectorNotes: {
			Coiffwaff: 'app.regional.collectibles.notes.furfrou_forms',
			Nigiragi: 'app.regional.collectibles.notes.tatsugiri_forms',
			Schalellos: 'app.regional.collectibles.notes.shellos_forms',
			Gastrodon: 'app.regional.collectibles.notes.shellos_forms',
			Barschuft: 'app.regional.collectibles.notes.basculin_forms',
			Flabébé: 'app.regional.collectibles.notes.flabebe_forms',
			Floette: 'app.regional.collectibles.notes.flabebe_forms',
			Florges: 'app.regional.collectibles.notes.flabebe_forms',
			Choreogel: 'app.regional.collectibles.notes.oricorio_forms',
			Krawalloro: 'app.regional.collectibles.notes.squawkabilly_forms',
			Sesokitz: 'app.regional.collectibles.notes.deerling_forms',
			Kronjuwild: 'app.regional.collectibles.notes.deerling_forms',
			Kikugi: 'app.regional.collectibles.notes.cherrim_forms',
			Kinoso: 'app.regional.collectibles.notes.cherrim_forms',
			Burmy: 'app.regional.collectibles.notes.burmy_forms',
		},
		collectors: [
			// Vivillon-line — flat collectors; collapses to +Purmel if all 3 selected
			'Purmel',
			'Puponcho',
			'Vivillon',
			// Letter / pattern collections
			'Icognito',
			// Rare research/PokéStop encounters with multiple forms
			'Pandir', // Spinda — 9 patterns, monthly Field Research
			'Kecleon', // PokéStop hide encounter (rare)
			// Multi-form Pokémon (forms aren't search-distinguishable, so we protect the species)
			'Coiffwaff', // Furfrou — multiple trims
			'Nigiragi', // Tatsugiri — Curly/Droopy/Stretchy
			'Schalellos',
			'Gastrodon', // West/Ost forms not separately searchable
			// Basculin — red / blue / white stripes are all pure Water in the game
			// master, so no type predicate separates them. Tracked as un-searchable
			// slots (INVISIBLE_FORM_SLOTS, dex 550) so the wishlists keep asking
			// until you own all three; the collector protection is what keeps the
			// stripes you already have out of the trash pile meanwhile.
			'Barschuft',
			// Regional-by-form species we *can't* distinguish in PoGo's search syntax —
			// even when home is in the region of one form, the bag holds all forms under
			// the same name. Better to keep the whole species and trade duplicates to
			// friends than to trash a rare remote form by accident. (Bring flowers.)
			'Flabébé',
			'Floette',
			'Florges', // Red/Yellow/Blue flowers
			'Choreogel', // Oricorio (Pom-Pom/Sensu/Baile/Pa'u)
			'Krawalloro', // Squawkabilly (Green E / Blue W / Yellow + White worldwide)
			// Same-dex, same-type multi-form species — invisible to search, so the
			// slot badges on the step-3 chips are the only way to track them.
			'Sesokitz',
			'Kronjuwild', // Deerling / Sawsbuck — form locked at catch, 4 seasons
			'Kikugi',
			'Kinoso', // Cherubi / Cherrim — Overcast vs Sunny fixed at evolution
			'Burmy', // three cloaks, all pure Bug (Burmadame's DO differ by type)
		],
	},
};

// Re-exported so scripts/check-lucky-logic.mjs (and anything else that already
// treats App.jsx as the public surface) keeps importing them from here after
// the move into refinements.jsx.
export { formGuardHides, genderSlotsFor, invisibleSlotsFor, regionalFormsFor, INVISIBLE_SLOT_DEX };

// Family expansion: when collectors include all members of a +family,
// collapse to "+Family" instead of repeated entries (saves chars + protects whole line).
const FAMILY_COLLAPSES = {
	'+Purmel': ['Purmel', 'Puponcho', 'Vivillon'],
};

// Tier filter: which typeCheck species count as "recommended" defaults.
// "C" tier (common Alolan/Galarian base-form junk like Diglett/Yamask) is
// off by default — collectors typically don't bother. Entries without a
// `tier` field are treated as "A" (default-on).
function recommendedTypeCheckSpecies(group) {
	return group.typeChecks.filter((tc) => (tc.tier || 'A') !== 'C').map((tc) => tc.species);
}

// Default: all groups enabled, typeChecks default to the "recommended" set
// (S + A tier — S = chase-worthy regional locks; A = worth-keeping rares).
// Collectors default to all (null) — the regionals/collectibles groups
// don't have tiering since those are uniformly worth protecting.
function defaultRegionalToggles() {
	const out = {};
	for (const [key, group] of Object.entries(REGIONAL_GROUPS)) {
		const recommended = recommendedTypeCheckSpecies(group);
		const allSpecies = group.typeChecks.map((tc) => tc.species);
		// If every typeCheck is recommended (no C-tier entries), use null
		// sentinel so "select all" stays the canonical "all on" state.
		const typeChecksEnabled = recommended.length === allSpecies.length ? null : recommended;
		out[key] = {
			enabled: true,
			// null = all species in group are protected; if array, only listed species
			typeChecksEnabled,
			collectorsEnabled: null,
		};
	}
	return out;
}

// Flat fingerprint of the regional catalog: every group key plus one token per
// typeCheck / collector species ("alolan", "alolan>tc>Kokowei",
// "collectibles>col>Coiffwaff"). Stored on the config as `regionalCatalogSeen`
// at every merge, so the NEXT load can tell a genuinely-new catalog entry
// apart from one the user deselected.
export function regionalCatalogTokens() {
	const out = [];
	for (const [key, group] of Object.entries(REGIONAL_GROUPS)) {
		out.push(key);
		for (const tc of group.typeChecks) out.push(`${key}>tc>${tc.species}`);
		for (const sp of group.collectors) out.push(`${key}>col>${sp}`);
	}
	return out.sort();
}

// Which enabled regional groups currently protect this species (as a typeCheck
// or collector)? Used by the hundo adder to warn that a freshly-added hundo of
// a regional does NOT surface its duplicates — regional protection wins over
// the hundo carve-out, and unchecking the species in the regionals step is the
// explicit opt-out. Species is matched canonically, so any input locale works.
export function regionalProtectionsFor(species, cfg) {
	const canon = resolveSpecies(species) || String(species).toLowerCase();
	const same = (sp) => (resolveSpecies(sp) || String(sp).toLowerCase()) === canon;
	const groups = cfg?.regionalGroups || {};
	const out = [];
	for (const [key, group] of Object.entries(REGIONAL_GROUPS)) {
		const state = groups[key];
		if (!state || !state.enabled) continue;
		const tcOn = group.typeChecks.some(
			(tc) => same(tc.species) && (state.typeChecksEnabled === null || state.typeChecksEnabled.includes(tc.species)),
		);
		const colOn = group.collectors.some(
			(sp) => same(sp) && (state.collectorsEnabled === null || state.collectorsEnabled.includes(sp)),
		);
		if (tcOn || colOn) out.push(key);
	}
	return out;
}

// Pokémon name dictionary, resolvers, and reverse-lookup helpers live in
// src/data/species.js (multi-locale, generated from the published Google
// Sheet via scripts/fetch-translations.mjs at build time). Imported above.

// The 18 semantic type keys ("dark", "normal", …). Keys are locale-independent;
// only the localized value (kw.type.dark = "unlicht") changes by locale.
const BUDDY_TYPE_KEYS = new Set(Object.keys(pogoKeywords('de').type));

// Normalize one buddy target onto the structured shape
//   { species, expand, dropForms, gender }
// where `species` is a canonical lowercase name, `expand` toggles +family
// expansion (default off → exact species), `dropForms` is an array of
// regional-form keys to EXCLUDE from the catch list (default [] → catch every
// form), `dropSlots` is the same for un-searchable slot keys (default [] → ask
// for every slot; emits nothing, see below), and `gender` is
// 'male' | 'female' | 'any' (default 'any' → both).
// Legacy string entries become exact, catch-all targets. Legacy `{type}`
// entries (the old single-form picker) migrate by keeping only the form whose
// predicate includes that type and dropping the rest. Idempotent — a
// normalized target re-runs unchanged. Returns null for junk so the caller
// can drop it.
export function normalizeBuddyTarget(entry) {
	if (typeof entry === 'string') {
		const species = resolveSpecies(entry) || entry.toLowerCase();
		return species ? { species, expand: false, dropForms: [], dropSlots: [], gender: 'any' } : null;
	}
	if (entry && typeof entry === 'object' && entry.species != null) {
		const species = resolveSpecies(entry.species) || String(entry.species).toLowerCase();
		if (!species) return null;
		let dropForms = [];
		if (Array.isArray(entry.dropForms)) {
			// Keep only keys that still exist in the catalog (it can change over time).
			const valid = new Set((regionalFormsFor(species) || []).map((f) => f.key));
			dropForms = entry.dropForms.filter((k) => typeof k === 'string' && valid.has(k));
		} else if (typeof entry.type === 'string' && entry.type) {
			const key = BUDDY_TYPE_KEYS.has(entry.type) ? entry.type : typeKeyFromKeyword(entry.type, 'de');
			const forms = regionalFormsFor(species) || [];
			const keep = key && forms.find((f) => (f.include || []).includes(key));
			if (keep) dropForms = forms.filter((f) => f.key !== keep.key).map((f) => f.key);
		}
		// Un-searchable slots (Burmy cloaks, Sesokitz seasons, …). Nothing here can
		// ever reach the filter string — that is the definition of the axis — so
		// unlike dropForms this never changes which species the catch filter
		// selects. It records WHICH copy the buddy is still short of, and it is
		// what tells the spare carve-out in buildFilters whether the hundo you
		// already own is really the one they asked for.
		let dropSlots = [];
		if (Array.isArray(entry.dropSlots)) {
			const catalog = invisibleSlotsFor(species)?.slots || [];
			const valid = new Set(catalog);
			const keep = [...new Set(entry.dropSlots.filter((k) => typeof k === 'string' && valid.has(k)))];
			// Dropping every slot asks for nothing at all. The picker cannot produce
			// that (it refuses to drop the last kept slot), so a full drop is import
			// junk and clears the restriction rather than emptying the ask — the same
			// rule the friend-collect merge applies to its own dropSlots map.
			dropSlots = keep.length < catalog.length ? keep : [];
		}
		const gender = entry.gender === 'male' || entry.gender === 'female' ? entry.gender : 'any';
		return { species, expand: !!entry.expand, dropForms, dropSlots, gender };
	}
	return null;
}

// Normalize a raw config blob (from localStorage on load OR from a JSON
// import file) onto the current DEFAULT_CONFIG shape. Single source of
// truth so any future field rename / removal automatically migrates both
// returning users AND old export files.
//
// Pattern: spread DEFAULT_CONFIG first so missing fields back-fill, then
// the raw blob so user values win, then explicit cleanup for legacy keys
// and renames. Unknown forward-compat keys are preserved.
//
// `notices` (optional) collects catalog-sync events the caller may surface to
// the user: one { kind: 'group'|'typeCheck'|'collector', group, species? }
// entry per regional that was newly added to their protections (see the
// catalog-sync block below).
// ── Seeded-list reconciliation ─────────────────────────────────────────────
// The attacker and keeper rosters are SEEDS from a daily sync, not user data,
// but they are persisted like user data — the moment a first-run visitor's
// state is written to localStorage, the saved copy shadows the shipped default
// forever (`{ ...DEFAULT_CONFIG, ...raw }` lets the saved array win whole). So
// without this, every returning user is frozen on the roster from their first
// visit and the daily sync reaches nobody. That is the exact failure the
// regional catalog sync above already fixes for regionals, in the same words:
// "a stored config is a snapshot".
//
// The `seen` fingerprint — the feed as it stood at the user's last merge — is
// what separates "new to this user" from "the user deleted it":
//
//   in feed, not in seen, not in saved  → new since last visit    → add
//   in saved, in seen, not in feed      → dropped out of the feed → prune
//   in saved, not in seen               → the user added it       → keep
//   in seen, not in saved               → the user deleted it     → stay deleted
//
// A config predating the field is grandfathered to the current feed, so nobody
// gets a retroactive pile of additions on the upgrade that introduces this.
// Never-saved (undefined) means first run: take the feed whole.
export function reconcileSeededList(saved, feed, seen) {
	const feedList = Array.isArray(feed) ? feed : [];
	if (!Array.isArray(saved)) {
		return { list: [...feedList], seen: [...feedList], added: [], removed: [] };
	}
	const seenSet = new Set(Array.isArray(seen) ? seen : feedList);
	const feedSet = new Set(feedList);
	const savedSet = new Set(saved);
	const removed = saved.filter((sp) => seenSet.has(sp) && !feedSet.has(sp));
	const removedSet = new Set(removed);
	const added = feedList.filter((sp) => !seenSet.has(sp) && !savedSet.has(sp));
	return {
		// User order is preserved and new entries append, so a curated list keeps
		// the shape its owner gave it.
		list: [...saved.filter((sp) => !removedSet.has(sp)), ...added],
		seen: [...feedList],
		added,
		removed,
	};
}

// topAttackers / topMaxAttackers live in their own storage keys rather than in
// the config blob, so they cannot be reconciled inside mergeImportedConfig —
// but their `seen` fingerprints ride the config, which is the thing that gets
// merged and exported. This threads the two together for the load and import
// paths. Returns the reconciled lists plus the config carrying the bumped
// fingerprints; pass `undefined` for a list that was never saved.
export function reconcileAttackerLists(config, savedTop, savedMax) {
	const canon = (arr) => (Array.isArray(arr) ? arr.map((sp) => resolveSpecies(sp) || sp) : arr);
	const top = reconcileSeededList(canon(savedTop), canon(META_RANKINGS.topAttackers), canon(config?.topAttackerSeen));
	const max = reconcileSeededList(canon(savedMax), canon(META_RANKINGS.topMaxAttackers), canon(config?.topMaxAttackerSeen));
	return {
		topAttackers: top.list,
		topMaxAttackers: max.list,
		config: { ...config, topAttackerSeen: top.seen, topMaxAttackerSeen: max.seen },
		added: { topAttackers: top.added, topMaxAttackers: max.added },
		removed: { topAttackers: top.removed, topMaxAttackers: max.removed },
	};
}

// The shadow gradient's five rows, in the order the shadow group lists them.
// They only shape the trash filter while protectShadows is off, so the page
// dims them while the blanket toggle is on (their values still apply the
// moment it goes off, same as any expert-only row in normal mode).
export const SHADOW_GRADIENT_KEYS = Object.freeze([
	'protectShadowThreeStar',
	'protectShadowAttack',
	'protectShadowCheapPurify',
	'protectShadowChargeTm',
	'protectShadowKeepers',
]);

export function mergeImportedConfig(raw, notices = []) {
	const merged = { ...DEFAULT_CONFIG, ...(raw || {}) };
	if (!merged.regionalGroups || Object.keys(merged.regionalGroups).length === 0) {
		merged.regionalGroups = defaultRegionalToggles();
	}
	// ── Regional catalog sync ─────────────────────────────────────────────
	// The regional catalog grows over time (new game generations, synced form
	// data). A stored config is a snapshot: without this block a returning
	// user's filter silently skips every regional added after their last visit
	// (missing group key → whole group skipped in buildFilters; a
	// typeChecksEnabled/collectorsEnabled ARRAY never gains new species).
	// New entries become protected BY DEFAULT — same rules as a fresh install
	// (C-tier stays off) — and each addition lands in `notices` so the UI can
	// tell the user their state was updated. `regionalCatalogSeen` (the
	// fingerprint from the last merge) distinguishes "new to this user" from
	// "user turned it off"; configs predating the field are grandfathered to
	// the current catalog so nobody gets a retroactive popup.
	{
		const seen = new Set(
			Array.isArray(raw?.regionalCatalogSeen) ? raw.regionalCatalogSeen : regionalCatalogTokens(),
		);
		const defaults = defaultRegionalToggles();
		const groups = { ...merged.regionalGroups };
		for (const [key, group] of Object.entries(REGIONAL_GROUPS)) {
			if (!groups[key]) {
				groups[key] = defaults[key];
				if (!seen.has(key)) notices.push({ kind: 'group', group: key });
				continue;
			}
			const state = { ...groups[key] };
			// Prune species that left the catalog (renames, delistings) so stale
			// selections can't linger in the editor or the share/export payload.
			const tcSpecies = new Set(group.typeChecks.map((tc) => tc.species));
			if (Array.isArray(state.typeChecksEnabled)) {
				state.typeChecksEnabled = state.typeChecksEnabled.filter((sp) => tcSpecies.has(sp));
			}
			const colSpecies = new Set(group.collectors);
			if (Array.isArray(state.collectorsEnabled)) {
				state.collectorsEnabled = state.collectorsEnabled.filter((sp) => colSpecies.has(sp));
			}
			for (const tc of group.typeChecks) {
				if (seen.has(`${key}>tc>${tc.species}`)) continue;
				// null = "all on" already covers it; an array only gains
				// recommended-tier entries (C-tier stays off, like fresh defaults).
				const protects =
					state.typeChecksEnabled === null ||
					((tc.tier || 'A') !== 'C' && !state.typeChecksEnabled.includes(tc.species));
				if (Array.isArray(state.typeChecksEnabled) && protects) {
					state.typeChecksEnabled = [...state.typeChecksEnabled, tc.species];
				}
				// A notice claims "this is now protected" — only true if the group
				// itself is on. Disabled groups still get the array updated above so
				// re-enabling later picks the new species up.
				if (protects && state.enabled) notices.push({ kind: 'typeCheck', group: key, species: tc.species });
			}
			for (const sp of group.collectors) {
				if (seen.has(`${key}>col>${sp}`)) continue;
				if (Array.isArray(state.collectorsEnabled) && !state.collectorsEnabled.includes(sp)) {
					state.collectorsEnabled = [...state.collectorsEnabled, sp];
				}
				if (state.enabled) notices.push({ kind: 'collector', group: key, species: sp });
			}
			groups[key] = state;
		}
		merged.regionalGroups = groups;
		merged.regionalCatalogSeen = regionalCatalogTokens();
	}
	if (!merged.enabledTradeEvos || merged.enabledTradeEvos.length === 0) {
		merged.enabledTradeEvos = Object.keys(TRADE_EVO_FAMILIES);
	}
	// Drop legacy keys (replaced or split)
	delete merged.protectRegionals;
	delete merged.protectSizes; // split into XXL/XL/XXS
	delete merged.protectLeagueTags; // replaced with leagueTags string
	delete merged.protectMegaConditional; // renamed to protectNewEvolutions
	delete merged.yearMin;
	delete merged.lastAppliedPreset; // presets are gone; the swipe deck replaced them
	// Migrate old field names (read from raw, write to merged)
	if (raw?.mythCarveOuts && !raw.mythTooManyOf) merged.mythTooManyOf = raw.mythCarveOuts;
	if (raw?.protectMegaConditional !== undefined && raw.protectNewEvolutions === undefined) {
		merged.protectNewEvolutions = raw.protectMegaConditional;
	}
	// Old `protectTagged` (catch-all !#) → new `protectAnyTag`
	if (raw?.protectTagged !== undefined && raw.protectAnyTag === undefined) {
		merged.protectAnyTag = raw.protectTagged;
	}
	delete merged.protectTagged;
	// protectGigantamax is new: a config that predates it back-fills the default
	// (true). For the one cohort that explicitly saved protectDynamax:false, that
	// would newly emit `!gigadynamax` (strictly safer, but a behavior change), so
	// pin the floor off to keep their output byte-identical until they opt in.
	if (raw?.protectGigantamax === undefined && raw?.protectDynamax === false) {
		merged.protectGigantamax = false;
	}
	// The shadow gradient replaced the bundled purify floor. A saved
	// `protectShadowPurifyOnly: false` meant "release every shadow", and so did
	// the legacy pin that set it false for a saved protectShadows:false from
	// before the floor existed: both map to all five gradient rules off, so the
	// output those users had stays byte-identical until they opt back in. A
	// config that never carried any gradient key otherwise back-fills the
	// defaults (all on), and the retired key is dropped — never reuse its name.
	{
		const floorOff =
			raw?.protectShadowPurifyOnly === false ||
			(raw?.protectShadowPurifyOnly === undefined && raw?.protectShadows === false);
		if (floorOff && SHADOW_GRADIENT_KEYS.every((k) => raw?.[k] === undefined)) {
			for (const k of SHADOW_GRADIENT_KEYS) merged[k] = false;
		}
		delete merged.protectShadowPurifyOnly;
	}
	// Canonicalize seeded defaults to the storage locale so chips render
	// consistently. Idempotent on already-canonical user input.
	const canonicalize = (arr) => (arr || []).map((s) => resolveSpecies(s) || s);
	merged.mythTooManyOf = canonicalize(merged.mythTooManyOf);
	// Charged moves are stored as canonical EN move names; a list typed or
	// imported in another locale's spelling resolves here, once. The fast move
	// is fixed, so it never sits in the list.
	merged.smeargleChargedMoves = [
		...new Set(
			(Array.isArray(merged.smeargleChargedMoves) ? merged.smeargleChargedMoves : [])
				.map((m) => moveKeyFromKeyword(m) || String(m).toLowerCase().trim())
				.filter((m) => m && m !== SMEARGLE_FAST_MOVE),
		),
	];
	// Seeded roster, not user data — see reconcileSeededList. `raw` is consulted
	// rather than `merged` so a config that never carried the field reads as
	// never-saved (take the feed) instead of as "saved, identical to default".
	{
		// `canonicalize` maps a missing array to [], which for the FINGERPRINT
		// would mean "this user has seen nothing" and dump the entire feed over
		// their curated roster — the retroactive pile-on that grandfathering
		// exists to prevent, and what every existing user would have got on the
		// upgrade that introduces the field. Absent has to stay absent.
		const rec = reconcileSeededList(
			Array.isArray(raw?.shadowKeeperSpecies) ? canonicalize(raw.shadowKeeperSpecies) : undefined,
			canonicalize(META_RANKINGS.shadowKeepers),
			Array.isArray(raw?.shadowKeeperSeen) ? canonicalize(raw.shadowKeeperSeen) : undefined,
		);
		merged.shadowKeeperSpecies = rec.list;
		merged.shadowKeeperSeen = rec.seen;
	}
	// Deduped as well as canonicalized: an import carrying the same species under
	// two locale names ("Medicham" + "meditalis") collapses to one entry, so it
	// cannot emit the same carve-out clause twice.
	merged.pvpMetaSpecies = [...new Set(canonicalize(merged.pvpMetaSpecies))];
	// PvP knobs: coerce junk (and hand-edited imports) to the defaults. A config
	// predating `intelligent` simply never selects it, so the two tier fields stay
	// inert — no back-fill pin needed the way the shadow gradient needed one.
	if (!['loose', 'intelligent', 'strict', 'none'].includes(merged.pvpMode)) merged.pvpMode = 'strict';
	if (!['loose', 'strict'].includes(merged.pvpMetaTier)) merged.pvpMetaTier = 'loose';
	if (!['loose', 'strict', 'none'].includes(merged.pvpBaseTier)) merged.pvpBaseTier = 'strict';
	merged.friendCollectSpecies = canonicalize(merged.friendCollectSpecies);
	if (!['lucky', 'hundo', 'both'].includes(merged.friendCollectMode)) merged.friendCollectMode = 'lucky';
	// Legacy configs (and junk values) coerce to the off default.
	merged.friendCollectGuaranteedOnly = merged.friendCollectGuaranteedOnly === true;
	// New-release option: on unless explicitly switched off (configs predating
	// it get the default). A junk watermark reads as "never looked", which only
	// re-baselines; it never adds anything.
	merged.friendCollectAutoNew = merged.friendCollectAutoNew !== false;
	merged.friendCollectAutoNewSeen = cleanReleaseStamp(merged.friendCollectAutoNewSeen);
	// Coverage overrides ride on the curated list: canonicalize, then drop
	// anything no longer curated (junk / hand-edited imports included).
	const friendCollectSet = new Set(merged.friendCollectSpecies);
	merged.friendCollectForced = canonicalize(
		Array.isArray(merged.friendCollectForced) ? merged.friendCollectForced : [],
	).filter((sp) => friendCollectSet.has(sp));
	// Species-keyed side-band maps: canonicalize keys, validate values, and
	// never let a hand-edited import smuggle junk into the emitters. Maps are
	// opaque to the resolver on purpose — annotations are click-only, so no
	// name parsing happens here beyond plain species canonicalization.
	const canonMapKeys = (obj, validate) => {
		const out = {};
		if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return out;
		for (const [rawKey, rawVal] of Object.entries(obj)) {
			const key = resolveSpecies(rawKey) || String(rawKey).toLowerCase();
			const val = validate(key, rawVal);
			if (val !== undefined && !(key in out)) out[key] = val;
		}
		return out;
	};
	// Regional-form annotation values: dedupe against the species' catalog
	// forms; unknown keys drop, empty results drop the entry entirely.
	const validFormKeys = (species, rawVal) => {
		const catalog = (regionalFormsFor(species) || []).map((f) => f.key);
		if (catalog.length === 0 || !Array.isArray(rawVal)) return undefined;
		const keep = [...new Set(rawVal.filter((k) => catalog.includes(k)))];
		return keep.length > 0 ? keep : undefined;
	};
	merged.friendCollectGenders = canonMapKeys(merged.friendCollectGenders, (key, v) =>
		friendCollectSet.has(key) && (v === 'male' || v === 'female') ? v : undefined,
	);
	merged.friendCollectDropForms = canonMapKeys(merged.friendCollectDropForms, (key, v) => {
		if (!friendCollectSet.has(key)) return undefined;
		const keep = validFormKeys(key, v);
		if (!keep) return undefined;
		// Dropping every form would make the target catch nothing — the picker
		// blocks it, so a full drop here can only be import junk.
		const catalog = (regionalFormsFor(key) || []).map((f) => f.key);
		return keep.length < catalog.length ? keep : undefined;
	});
	// Un-searchable slot annotation values: dedupe against the species' own slot
	// list. Declared here (rather than beside hundoSlots below) because the
	// friend-collect drop map validates against it too.
	const validSlotKeys = (species, rawVal) => {
		const entry = invisibleSlotsFor(species);
		if (!entry || !Array.isArray(rawVal)) return undefined;
		const keep = [...new Set(rawVal.filter((k) => entry.slots.includes(k)))];
		return keep.length > 0 ? keep : undefined;
	};
	merged.friendCollectDropSlots = canonMapKeys(merged.friendCollectDropSlots, (key, v) => {
		if (!friendCollectSet.has(key)) return undefined;
		const keep = validSlotKeys(key, v);
		if (!keep) return undefined;
		// Dropping every slot would ask for nothing at all — the picker blocks
		// it, so a full drop here can only be import junk.
		return keep.length < (invisibleSlotsFor(key)?.slots.length || 0) ? keep : undefined;
	});
	merged.hundoForms = canonMapKeys(merged.hundoForms, validFormKeys);
	merged.luckyForms = canonMapKeys(merged.luckyForms, validFormKeys);
	// Gender annotation values. The map records which genders you OWN, so both
	// are valid for any gender-slot species — owning the ♂ Wadribie is exactly
	// the state worth recording. Which genders COUNT as filling a slot is
	// GENDER_SLOT_DEX's job, applied at emission time. Species outside the
	// catalog drop entirely.
	const validGenderKeys = (species, rawVal) => {
		if (!genderSlotsFor(species) || !Array.isArray(rawVal)) return undefined;
		const keep = [...new Set(rawVal.filter((g) => g === 'male' || g === 'female'))];
		return keep.length > 0 ? keep : undefined;
	};
	merged.hundoGenders = canonMapKeys(merged.hundoGenders, validGenderKeys);
	merged.luckyGenders = canonMapKeys(merged.luckyGenders, validGenderKeys);
	merged.hundoSlots = canonMapKeys(merged.hundoSlots, validSlotKeys);
	merged.luckySlots = canonMapKeys(merged.luckySlots, validSlotKeys);
	// Line-scope values: only a scope that differs from the species' default is
	// worth storing — absence IS the default, 'family' for most lines and
	// 'exact' for babies (haveScopeDefault) — and only for species that have a
	// line to scope.
	const validScope = (species, rawVal) => {
		if (!['family', 'upward', 'exact'].includes(rawVal)) return undefined;
		const dex = resolveSpeciesInfo(species)?.dex;
		if (!dex || !lineHasStages(dex)) return undefined;
		return rawVal === haveScopeDefault(dex) ? undefined : rawVal;
	};
	merged.hundoScope = canonMapKeys(merged.hundoScope, validScope);
	merged.luckyScope = canonMapKeys(merged.luckyScope, validScope);
	if (typeof merged.seasonAuto !== 'boolean') merged.seasonAuto = true;
	if (!['spring', 'summer', 'autumn', 'winter'].includes(merged.seasonOverride))
		merged.seasonOverride = null;
	// Buddy targets: migrate legacy string[] → structured Target[] and backfill
	// the per-buddy raw escape hatch. `rawAppend` first so an existing value wins.
	// Dedupe by species|type so a hand-edited import can't yield colliding lines.
	// Drop non-object junk entries (null holes / scalars from a corrupt config or
	// hand-edited import) up front so the map below can't throw on `b.targetSpecies`.
	merged.buddies = (merged.buddies || [])
		.filter((b) => b && typeof b === 'object')
		.map((b) => {
			const seen = new Set();
			const targetSpecies = (b.targetSpecies || [])
				.map(normalizeBuddyTarget)
				.filter(Boolean)
				.filter((t) => {
					// One target per species now (form selection lives in dropForms).
					if (seen.has(t.species)) return false;
					seen.add(t.species);
					return true;
				});
			const out = { rawAppend: '', ...b, targetSpecies };
			// The sender's new-release watermark, from their wish link. Junk drops
			// the field, which switches the auto-add off for this buddy.
			const autoNewSeen = cleanReleaseStamp(b.autoNewSeen);
			if (autoNewSeen) out.autoNewSeen = autoNewSeen;
			else delete out.autoNewSeen;
			return out;
		});
	merged.hiddenPiles = Array.isArray(merged.hiddenPiles) ? merged.hiddenPiles.filter((x) => typeof x === 'string') : [];
	// Job tag renames: non-empty strings, without a leading #.
	merged.jobTags = Object.fromEntries(
		Object.entries(merged.jobTags && typeof merged.jobTags === 'object' ? merged.jobTags : {})
			.map(([k, v]) => [k, typeof v === 'string' ? v.trim().replace(/^#+/, '') : ''])
			.filter(([, v]) => v),
	);
	// Budget overrides: whole numbers ≥ 0 only; anything else falls back to the
	// default by being dropped. Unknown keys stay (a newer export).
	merged.budgets = Object.fromEntries(
		Object.entries(merged.budgets && typeof merged.budgets === 'object' ? merged.budgets : {}).filter(
			([, v]) => Number.isInteger(v) && v >= 0,
		),
	);
	return merged;
}

// Pure validator for import envelopes. Returns an error code (not a
// localized string) so the React consumer can render messages from the
// i18n bundle. Code is one of: "invalid_json" (parsed isn't an object),
// "wrong_schema" (no schema field or unrecognized prefix),
// "unsupported_version" (right prefix but unknown version).
//
// Kept module-scope + pure so it's directly testable without React state.
export const SCHEMA_PREFIX = 'pogo-filter-workshop/';
export const SCHEMA_CURRENT = 'pogo-filter-workshop/v1';
export function validateImportEnvelope(parsed) {
	if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
		return { ok: false, error: { code: 'invalid_json' } };
	}
	if (typeof parsed.schema !== 'string' || !parsed.schema.startsWith(SCHEMA_PREFIX)) {
		return { ok: false, error: { code: 'wrong_schema' } };
	}
	if (parsed.schema !== SCHEMA_CURRENT) {
		return { ok: false, error: { code: 'unsupported_version', params: { schema: parsed.schema } } };
	}
	return { ok: true, envelope: parsed };
}

// Pure "what state should the setters receive" computation. Mirrors the
// shape filtering inline in the previous applyImportEnvelope: only
// includes a key in the result if the envelope has a recognizable value.
// Caller uses `if ("hundos" in prepared)` etc. to gate setter calls.
export function prepareImport(envelope) {
	const d = (envelope && envelope.data) || {};
	const canonicalize = (arr) => (arr || []).map((s) => resolveSpecies(s) || s);
	const out = {};
	if (Array.isArray(d.hundos)) out.hundos = d.hundos;
	if (Array.isArray(d.luckies)) out.luckies = canonicalize(d.luckies);
	if (d.config && typeof d.config === 'object') out.config = mergeImportedConfig(d.config);
	// An imported roster is somebody's saved roster, so it reconciles against the
	// current feed exactly like a loaded one — an export taken months ago must
	// not drag its owner back to that month's meta. The fingerprints travel in
	// the envelope's config; an envelope carrying rosters but no config falls
	// back to DEFAULT_CONFIG's, which reads as "seen everything current" and so
	// adds nothing the importer did not ask for.
	if (Array.isArray(d.topAttackers) || Array.isArray(d.topMaxAttackers)) {
		const rosters = reconcileAttackerLists(
			out.config || DEFAULT_CONFIG,
			Array.isArray(d.topAttackers) ? d.topAttackers : undefined,
			Array.isArray(d.topMaxAttackers) ? d.topMaxAttackers : undefined,
		);
		if (Array.isArray(d.topAttackers)) out.topAttackers = rosters.topAttackers;
		if (Array.isArray(d.topMaxAttackers)) out.topMaxAttackers = rosters.topMaxAttackers;
		if (out.config) out.config = rosters.config;
	}
	if (d.homeLocation === null || (Array.isArray(d.homeLocation) && d.homeLocation.length === 2)) {
		out.homeLocation = d.homeLocation;
	}
	if (Array.isArray(d.bazaarTags)) out.bazaarTags = d.bazaarTags;
	return out;
}

// ─── FILTER GENERATION (set-theoretic) ────────────────────────────────────

function deduppedTradeEvos(hundos, enabled) {
	// Locale-independent overlap detection: convert each hundo to its dex# (via
	// multi-locale resolver) and check intersection with each family's memberDex.
	// This way the function works regardless of which language the hundos are
	// stored in.
	const hundoDex = new Set();
	for (const h of hundos) {
		const info = resolveSpeciesInfo(h);
		if (info) hundoDex.add(info.dex);
	}
	const trimmed = [];
	const full = [];
	for (const base of enabled) {
		const family = TRADE_EVO_FAMILIES[base];
		if (!family) continue;
		full.push(base);
		const overlapsH = family.memberDex.some((d) => hundoDex.has(d));
		if (!overlapsH) trimmed.push(base);
	}
	return { full, trimmed };
}

// Object copy without one key — the species-keyed side-band maps (forced /
// gender / form annotations) shed entries this way when a chip is removed.
function omitKey(obj, key) {
	const { [key]: _dropped, ...rest } = obj || {};
	return rest;
}

// Helper: split comma-separated tag list, returning array of trimmed tag names.
function parseTagList(s) {
	return (s || '')
		.split(',')
		.map((t) => t.trim())
		.filter(Boolean);
}

// Helper: collapse collectors to family names where possible.
function collapseFamilies(speciesList, familyCollapses) {
	const remaining = new Set(speciesList);
	const out = [];
	for (const [familyTag, members] of Object.entries(familyCollapses)) {
		if (members.every((m) => remaining.has(m))) {
			out.push(familyTag);
			members.forEach((m) => remaining.delete(m));
		}
	}
	for (const sp of speciesList) {
		if (remaining.has(sp)) out.push(sp);
	}
	return out;
}

// Resolves a species name (in any locale) to its lowercase form in the output
// locale, ready for filter syntax. Falls back to the input lowercased if no
// match — keeps user-typed names working even if the dictionary is incomplete.
export function speciesForOutput(name, outputLocale) {
	const resolved = resolveSpecies(name, outputLocale);
	if (resolved) return resolved;
	return String(name).toLowerCase();
}

// Capitalizes for + filter syntax (PoGo accepts case-insensitive but
// capitalized reads better in copy-pasted filters). Also sentence-cases panel,
// pile and accordion titles: the bundles keep them lowercase mid-phrase ("mega
// raids", "check a Pokémon"); caseless scripts (ja, zh-TW) pass through.
export function capFirst(s) {
	if (!s) return s;
	return s.charAt(0).toUpperCase() + s.slice(1);
}

// The protection tail: step ③ ("release") of every sorting pile is the pile
// ANDed with these clauses, never with the trash filter. The trash filter only
// matches the lowest common denominator, which steps ① and ② have already
// handled, so `pile & trash` came up empty and the dupes it was meant to clear
// stayed. The tail keeps only what is ALWAYS protected; shinies, luckies,
// shadows, costumes and the rest are the user's call in ① and ②, and the ones
// worth keeping are starred or tagged by the time ③ runs.
//
// The tail reads exactly two settings and nothing else: protectNundos (the
// nundo clause is emitted only when it is on; a nundo is a collectible only to
// the user who said so) and mythTooManyOf (the species carved out of
// `!mythical`, as the trash carves them: a listed mythical is a spare). The
// lucky-trade year floor's VALUE is read too, but not its trash toggle
// (protectLuckyEligible): the floor is the user's, the toggle is the habit
// the piles replace. Every other trash toggle (protectBuddies,
// protectLegacyMoves, protectSmeargleLegacy and friends) leaves the tail as
// it is: switching a protection off to clear a category is exactly what ①
// and ② are for.
//
// `opts.mythCarve` is the carve already resolved to the output locale
// (speciesForOutput), `opts.smeargle` the localised Smeargle name for the
// legacy-move clause and `opts.smeargleMovesets` the Smeargle moveset clauses
// (one per charged move in smeargleChargedMoves, spelled as the trash spells
// them); buildFilters resolves all three once and passes them to every
// buildPile call. The moveset list is read as a value, like the carve: its
// trash toggle (protectSmeargleMovesets) does not reach the tail. Without the
// options the tail protects every mythical and every Smeargle, which is the
// safe direction, and no moveset Smeargle, which is not: pass them.
//
// Spelling notes, all checked in scripts/check-data-filters.mjs:
//   - nundos use the positive contrapositive: PoGo ignores `!N` on IV tokens
//   - invested Dynamax is three clauses (De Morgan), and negated ranges, so a
//     fresh Dynamax with no Guard or Spirit value still passes
//   - shiny / background legendaries are one OR-clause each: ¬(A ∩ L) = ¬A ∪ ¬L
//   - the legacy-move clause is the trash's shape (legacyMovesClause): keep
//     `@special` unless it is purified Return, a shadow's Frustration or a
//     Smeargle, whose Sketched moves all carry the flag
export function protectionTail(kw, cfg, { mythCarve = [], smeargle, smeargleMovesets = [] } = {}) {
	const clauses = [`!${kw.flag.favorite}`, '!#', '!4*'];
	if (cfg.protectNundos) clauses.push(`1-4${kw.iv.atk},1-4${kw.iv.def},1-4${kw.iv.hp}`);
	// The year floor's value, not its trash toggle (protectLuckyEligible): the
	// tail ignores that toggle, and step ③'s hint calls lucky-trade stock
	// always protected. A year of 0 means the user set no floor at all.
	if (cfg.luckyEligibleYear > 0) {
		// Traded ones can't be traded again, so they are no lucky-trade stock.
		clauses.push(`${kw.numeric.year}${cfg.luckyEligibleYear}-,${kw.flag.traded}`);
	}
	const carve = mythCarve.filter(Boolean).join(',');
	clauses.push(
		`!${kw.flag.dynamax_move}2-`,
		`!${kw.flag.dynamax_wall}1-`,
		`!${kw.flag.dynamax_spirit}1-`,
		`!${kw.numeric.buddy}2-`,
		carve ? `!${kw.flag.mythical},${carve}` : `!${kw.flag.mythical}`,
		`!${kw.flag.shiny},!${kw.flag.legendary}`,
		`!${kw.flag.background},!${kw.flag.legendary}`,
		`!@${kw.flag.special_move},@${kw.flag.return},@${kw.flag.frustration}${smeargle ? `,${smeargle}` : ''}`,
		// A Smeargle with Lock-On and a listed charged move is a keeper the
		// legacy clause just showed; one clause per charged move, the trash's
		// shape (smeargleMovesetClause in buildFilters).
		...smeargleMovesets.filter(Boolean),
	);
	return clauses;
}

// How many Pokémon each job holds per species (docs/sorting-workflow-spec.md,
// "Budgets (defaults)"). The pile card reads these; expert mode edits them.
export const BUDGET_DEFAULTS = {
	raidMeta: 6,
	pvpNormal: 1,
	pvpShadow: 1,
	watchMegaNormal: 1,
	watchShadow: 2,
	watchNormal: 1,
	standIn: 1,
	shadowStandIn: 2,
	evolve: 1,
	luckyPerForm: 1,
	xxlScore: 1000,
	dynaBuild: 1,
	dynaBuildTop: 3,
	dynaParkers: 35,
	cheapPurify: 23,
	costumePerStage: 1,
	costumeTradeable: 3,
	evolveShadow: 2,
	pvpOffMeta: 1,
	shinyPerStage: 1,
	shinyTradeable: 3,
	backgroundPerSpecies: 1,
	backgroundTradeable: 3,
};

// ── Showcase score (spec: "XXL score calculator") ─────────────────────────
// score = H × scaled height + W × scaled weight + I × (IV sum / 45), with the
// coefficients from the game master's CONTEST_SETTINGS (800 / 150 / 50) and
//   scaled height = (height / species mean height) / class height max
//   scaled weight = (weight / species mean weight) / class weight max
// (Pokémon GO Hub, July 2023). An XXL scores a further 178 (PokémonDB;
// confirmed: it is the game's internal calculation), so a single-species
// showcase tops out at 1,178. The class (the XXL's maximum height, 1.55,
// 1.75 or 2.00× the mean) is not published per species, so every class the
// entered size still fits is scored and the result is a range. The game
// shows height and weight rounded to 0.01, so each class is scored at both
// ends of that rounding.
export const SHOWCASE_CLASSES = [
	{ height: 1.55, weight: 2.05 },
	{ height: 1.75, weight: 2.25 },
	{ height: 2.0, weight: 2.5 },
];
export const SHOWCASE_XXL_BONUS = 178;
// `ivs` null means unknown: the IV part (at most 50 of the score) then spans
// its whole range instead of narrowing it.
// `form` is a form suffix from `sizeByForm` (Pumpkaboo's SUPER, Marowak's
// ALOLA); a species' forms can differ in mean size a lot.
export function showcaseScoreRange({ dex, form = null, heightM, weightKg, ivs = null, xxl = true }, showcase = SPECIES_META.showcase) {
	const mean = (form && showcase?.sizeByForm?.[dex]?.[form]) || showcase?.sizeByDex?.[dex];
	const c = showcase?.coefficients;
	if (!mean || !c || !(heightM > 0) || !(weightKg > 0)) return null;
	const ivSum = ivs ? ivs.reduce((a, v) => a + Math.max(0, Math.min(15, Number(v) || 0)), 0) : null;
	const ivLow = ivs ? c.iv * (ivSum / 45) : 0;
	const ivHigh = ivs ? ivLow : c.iv;
	const bonus = xxl ? SHOWCASE_XXL_BONUS : 0;
	const round = 0.005;
	const scored = [];
	for (const cls of SHOWCASE_CLASSES) {
		const hr = heightM / mean[0];
		const wr = weightKg / mean[1];
		// The entered size has to fit the class (within the display rounding).
		if ((heightM - round) / mean[0] > cls.height || (weightKg - round) / mean[1] > cls.weight) continue;
		// Each scaled term tops out at 1: the class maximum is the biggest an XXL
		// of the class gets, so rounding up can't push past it.
		const at = (h, w, iv) =>
			c.height * Math.min(1, h / mean[0] / cls.height) + c.weight * Math.min(1, w / mean[1] / cls.weight) + iv + bonus;
		scored.push({ cls: cls.height, low: at(heightM - round, weightKg - round, ivLow), high: at(heightM + round, weightKg + round, ivHigh), hr, wr });
	}
	if (scored.length === 0) return { fits: false };
	return {
		fits: true,
		min: Math.floor(Math.min(...scored.map((x) => x.low))),
		max: Math.ceil(Math.max(...scored.map((x) => x.high))),
		classes: scored.map((x) => x.cls),
	};
}

// ── Which piles show first (spec: "Which piles show first") ──────────────
// A pile floats up while an event of its kind is running or ended at most
// FLOAT_ENDED_DAYS ago (the events snapshot's own carry-over window, see
// scripts/lib/event-window.mjs). Upcoming events don't float a category pile:
// those piles are for the tidy-up. The event's own spawn pile is listed ahead
// of time instead, see sortingEventRows.
//   wild-spawn event → event spawns, and both costume piles if it had costumed spawns
//   Community Day   → the C-Day pile and the shiny pile
//   takeover        → shadows
//   Max Battle event (Max Monday, Max Battle Day) → Dynamax
// A weekly event (Max Monday) floats only while it runs and for
// RECURRING_FLOAT_ENDED_DAYS after: with the full week, last Monday's would
// still be floating when the next one starts, and Dynamax would never leave
// the top.
// A double transfer candy day has no source yet, so its Crush reminder card
// always shows (agreed deferral).
export const FLOAT_ENDED_DAYS = 7;
export const RECURRING_FLOAT_ENDED_DAYS = 2;
const WEEKLY_EVENT = /\bMax Mondays?\b/i;
export const isWeeklyEvent = (title) => WEEKLY_EVENT.test(String(title || ''));
// How far ahead an event's own spawn pile shows on the Sorting tab, so the
// bag can be readied before it starts. Same horizon as the Mega planner.
export const EVENT_LOOKAHEAD_DAYS = 3;
const DAY_MS = 86400000;

// Every species an event puts in the bag: its wild spawns (incense, habitat
// hours and mighty encounters included, see scripts/fetch-events.mjs) plus its
// Field Research encounters. The Mega planner reads spawnForms instead, which
// is the wild pool only.
export function eventCatchDex(ev) {
	return [...new Set([...(ev?.spawnDex || []), ...(ev?.researchDex || [])].map(Number).filter(Number.isFinite))];
}

// The Sorting tab's per-event rows: every event running now, starting within
// EVENT_LOOKAHEAD_DAYS, or ended at most FLOAT_ENDED_DAYS ago, as
// { ev, state } with state 'running' | 'upcoming' | 'ended'. Running first,
// then upcoming (soonest first), then ended (most recent first), so a live
// event never sits under last week's leftovers. Pure in (events, now).
export function sortingEventRows(events = [], now = Date.now()) {
	const rows = [];
	for (const ev of events || []) {
		const s = Date.parse(ev?.start), e = Date.parse(ev?.end);
		if (!Number.isFinite(s) || !Number.isFinite(e)) continue;
		let state = null;
		if (s <= now && now <= e) state = 'running';
		else if (s > now && s - now <= EVENT_LOOKAHEAD_DAYS * DAY_MS) state = 'upcoming';
		else if (e < now && now - e <= FLOAT_ENDED_DAYS * DAY_MS) state = 'ended';
		if (state) rows.push({ ev, state, s, e });
	}
	const rank = { running: 0, upcoming: 1, ended: 2 };
	rows.sort((a, b) => rank[a.state] - rank[b.state] || (a.state === 'ended' ? b.e - a.e : a.s - b.s));
	return rows.map(({ ev, state }) => ({ ev, state }));
}
// Irrbis (Pumpkaboo): the species whose size flags carry no rarity, see
// DEFAULT_CONFIG.irrbisSizes.
export const IRRBIS_DEX = 710;
export function floatingPiles({ events = [], signals = [], eventMaxBattles = [] } = {}, now = Date.now()) {
	const recent = (start, end, title) => {
		const s = Date.parse(start), e = Date.parse(end);
		const days = isWeeklyEvent(title) ? RECURRING_FLOAT_ENDED_DAYS : FLOAT_ENDED_DAYS;
		return Number.isFinite(s) && Number.isFinite(e) && s <= now && now - e <= days * DAY_MS;
	};
	const out = [];
	const add = (pile, kind, title) => {
		if (!out.some((f) => f.pile === pile)) out.push({ pile, kind, title });
	};
	for (const sg of signals) {
		if (!recent(sg.start, sg.end, sg.title)) continue;
		if (sg.kind === 'takeover') add('shadows', 'takeover', sg.title);
		if (sg.kind === 'community_day') {
			add('cday', 'community_day', sg.title);
			add('shiny', 'community_day', sg.title);
		}
		if (sg.kind === 'max') add('dynamax', 'max', sg.title);
	}
	for (const mb of eventMaxBattles) if (recent(mb.start, mb.end, mb.name)) add('dynamax', 'max', mb.name);
	for (const ev of events) {
		if (!recent(ev.start, ev.end)) continue;
		if (ev.category === 'Community Day') {
			add('cday', 'community_day', ev.title);
			add('shiny', 'community_day', ev.title);
		}
		add('event_spawns', 'wild', ev.title);
		if (ev.hasCostumes) {
			add('costumes_evolve', 'costumes', ev.title);
			add('costumes_final', 'costumes', ev.title);
		}
		// A Super Irrbis (710) is always XXL and a Small one always XXS, so an
		// event that spawns it fills both size piles with Pokémon whose size flag
		// means nothing. The float is about the spawn, not the irrbisSizes
		// setting: the piles surface whether or not the trash carve is on.
		if (eventCatchDex(ev).includes(IRRBIS_DEX)) {
			add('xxl', 'irrbis', ev.title);
			add('xxs', 'irrbis', ev.title);
		}
	}
	return out;
}

// The event the costume string (buildFilters, "EVENT COSTUME STRING") is
// scoped to: every wild-spawn event with costumed spawns that is running or
// ended at most FLOAT_ENDED_DAYS ago, merged into one — the union of their
// spawn species and the days since the earliest start, so two overlapping
// costume events (a two-part Halloween) share one box and nothing is missed.
// Null when there is none. Pure in (events, now): the component resolves it
// on the 5-minute clock tick, like floatingPiles, and hands the result to the
// builder, which never reads the clock itself.
export function costumeEventFor(events = [], now = Date.now()) {
	const live = (events || []).filter((ev) => {
		if (!ev.hasCostumes) return false;
		const s = Date.parse(ev.start), e = Date.parse(ev.end);
		return Number.isFinite(s) && Number.isFinite(e) && s <= now && now - e <= FLOAT_ENDED_DAYS * DAY_MS;
	});
	if (live.length === 0) return null;
	const start = Math.min(...live.map((ev) => Date.parse(ev.start)));
	const spawnDex = [...new Set(live.flatMap((ev) => eventCatchDex(ev)))];
	return {
		ids: live.map((ev) => ev.id),
		title: live.map((ev) => ev.title).join(' · '),
		spawnDex,
		start: new Date(start).toISOString(),
		daysSinceStart: Math.max(0, Math.floor((now - start) / DAY_MS)),
	};
}

// Protection toggles hide and show category piles (spec: "Which piles show
// first"). The Sorting tab is stateful: config.hiddenPiles is the user's own
// list, and a protect* toggle only edits it on the edge. Turning a category's
// protection off (swipe deck or ConfigPanel toggle) hides its piles;
// turning it back on shows them again. Between those edges the user's own
// hide/unhide under "N hidden" is the truth, and the toggle never gates the
// render. Piles without a category (meta, watchlist, non_meta, hundo, cday,
// traded, evolve, the event piles) are never touched; nundos have no pile.
export const PROTECTION_PILES = {
	protectXXL: ['xxl'],
	protectXXS: ['xxs'],
	protectCostumes: ['costumes_evolve', 'costumes_final'],
	protectBackgrounds: ['backgrounds'],
	protectLuckies: ['luckies'],
	protectShinies: ['shiny'],
	protectShadows: ['shadows'],
	protectDynamax: ['dynamax'],
};
// The legendaries pile also holds the Ultra Beasts, so it follows the pair:
// hidden on the edge that leaves both off, shown when either comes back on.
export function hiddenPileTransitions(prevCfg = {}, nextCfg = {}) {
	const hide = [], show = [];
	for (const [key, ids] of Object.entries(PROTECTION_PILES)) {
		const was = !!prevCfg[key], is = !!nextCfg[key];
		if (was === is) continue;
		(is ? show : hide).push(...ids);
	}
	const legWas = !!prevCfg.protectLegendaries || !!prevCfg.protectUltraBeasts;
	const legIs = !!nextCfg.protectLegendaries || !!nextCfg.protectUltraBeasts;
	if (legWas !== legIs) (legIs ? show : hide).push('legendaries');
	return { hide, show };
}
// nextCfg with its hiddenPiles edited for the protect* edges between prevCfg
// and nextCfg; the same object back when no protection changed, so a plain
// config write never rewrites the list.
export function withPileTransitions(prevCfg, nextCfg) {
	const { hide, show } = hiddenPileTransitions(prevCfg, nextCfg);
	if (hide.length === 0 && show.length === 0) return nextCfg;
	const now = new Set(nextCfg.hiddenPiles || []);
	for (const id of show) now.delete(id);
	for (const id of hide) now.add(id);
	return { ...nextCfg, hiddenPiles: [...now] };
}

// The tagging scheme's suggested job tags. Every tag is a job; Dex-Evolve and
// Crush are temporary (off once the line is evolved through / emptied on a
// double transfer candy day). Names avoid the search keywords of every locale:
// `Raid` and `Evolve` are keywords in some (en/de/fr, en).
export const JOB_TAG_DEFAULTS = {
	evolve: 'Dex-Evolve',
	pvp: 'PvP',
	raid: 'PvE-Raid',
	show: 'Show',
	souvenir: 'Souvenir',
	shadow_keep: 'ShadowKeep',
	parker: 'Parker',
	crush: 'Crush',
};
// The scheme's rows in the spec's order; `trade` edits basarTagName and
// `promised` shows the trade buddies' prefixes.
export const JOB_TAG_ORDER = ['evolve', 'trade', 'promised', 'pvp', 'raid', 'show', 'souvenir', 'shadow_keep', 'parker', 'crush'];
export function jobTagsOf(cfg) {
	return { ...JOB_TAG_DEFAULTS, ...(cfg?.jobTags || {}), trade: cfg?.basarTagName || 'Tradebait' };
}

// What goes wrong with a tag name in this game language: `keyword` when the
// name is a search keyword (searching #shiny also lists every shiny), and
// `prefixOf`, the other tags it prefix-matches (PoGo matches #tags by prefix,
// so #Trade would also find #Trade-Julia).
export function tagClashes(tag, otherTags, outputLocale) {
	const name = String(tag || '').trim().toLowerCase();
	if (!name) return { keyword: false, prefixOf: [] };
	const messages = LOCALES[outputLocale]?.messages || LOCALES.en.messages;
	const keyword = Object.entries(messages).some(
		([k, v]) => k.startsWith('ingame.') && String(v).toLowerCase().trim() === name,
	);
	const prefixOf = [...new Set(otherTags)].filter(
		(o) => o && o.toLowerCase() !== name && o.toLowerCase().startsWith(name),
	);
	return { keyword, prefixOf };
}

// The budgets in force: the user's overrides in expert mode, the defaults in
// simple mode.
export function effectiveBudgets(cfg) {
	return cfg?.expertMode ? { ...BUDGET_DEFAULTS, ...(cfg.budgets || {}) } : { ...BUDGET_DEFAULTS };
}

// The spec's budget table, one row per job, in its order. `keys` are the
// numbers the row's rule reads (and expert mode edits); each key's input is
// named by `BUDGET_KEY_WORD`. XXS and tradebait have rules but no number.
export const BUDGET_ROWS = [
	{ job: 'evolve', group: 'collection', keys: ['evolve', 'evolveShadow'] },
	{ job: 'stand_in', group: 'collection', keys: ['standIn'] },
	{ job: 'shadow_stand_in', group: 'collection', keys: ['shadowStandIn'] },
	{ job: 'shinies', group: 'collection', keys: ['shinyPerStage', 'shinyTradeable'] },
	{ job: 'costumes', group: 'collection', keys: ['costumePerStage', 'costumeTradeable'] },
	{ job: 'backgrounds', group: 'collection', keys: ['backgroundPerSpecies', 'backgroundTradeable'] },
	{ job: 'luckies', group: 'collection', keys: ['luckyPerForm'] },
	{ job: 'xxl', group: 'collection', keys: ['xxlScore'] },
	{ job: 'xxs', group: 'collection', keys: [] },
	{ job: 'raid_meta', group: 'battle', keys: ['raidMeta'] },
	{ job: 'raid_watch_mega', group: 'battle', keys: ['watchMegaNormal'] },
	{ job: 'raid_watch', group: 'battle', keys: ['watchShadow', 'watchNormal'] },
	{ job: 'pvp', group: 'battle', keys: ['pvpNormal', 'pvpShadow'] },
	{ job: 'pvp_off_meta', group: 'battle', keys: ['pvpOffMeta'] },
	{ job: 'dyna_builds', group: 'battle', keys: ['dynaBuild', 'dynaBuildTop'] },
	{ job: 'dyna_parkers', group: 'stock', keys: ['dynaParkers'] },
	{ job: 'cheap_purify', group: 'stock', keys: ['cheapPurify'] },
	{ job: 'tradebait', group: 'stock', keys: [] },
];
export const BUDGET_GROUPS = ['collection', 'battle', 'stock'];
const BUDGET_KEY_WORD = {
	evolve: 'count', evolveShadow: 'shadow_line', standIn: 'count', shadowStandIn: 'count', raidMeta: 'count',
	watchMegaNormal: 'normal', watchShadow: 'shadow', watchNormal: 'normal', pvpNormal: 'normal', pvpShadow: 'shadow', pvpOffMeta: 'count',
	shinyPerStage: 'per_stage', shinyTradeable: 'tradeable', costumePerStage: 'per_stage', costumeTradeable: 'tradeable',
	backgroundPerSpecies: 'per_stage', backgroundTradeable: 'tradeable',
	luckyPerForm: 'count', xxlScore: 'score', dynaBuild: 'count', dynaBuildTop: 'top', dynaParkers: 'count',
	cheapPurify: 'count',
};

// The watchlist's move tier looks back this far (watch-moves.json has every
// qualifying entry; see scripts/fetch-game-master-watch.mjs for which qualify).
export const WATCH_MOVE_DAYS = 90;

// A move id as the move dictionary keys it: DOUBLE_IRON_BASH → "double iron
// bash", OMINOUS_WIND_PLUS → "ominous wind+". English title case if unknown.
function moveLabel(id, tFn) {
	const en = id.replace(/_FAST$/, '').replace(/_PLUS$/, '+').toLowerCase().replace(/_/g, ' ');
	// The dictionary keys some moves hyphenated (V-Create, X-Scissor, Lock-On),
	// so that spelling goes first, as the charger list does.
	const fallback = en.replace(/\b\w/g, (c) => c.toUpperCase());
	return tFn(`move.${en.replace(/ /g, '-')}`, { fallback: tFn(`move.${en}`, { fallback }) });
}

// Species whose Community Day came with a special background. Same rule as
// communityDayBackgroundDex in scripts/lib/community-days.mjs (check-piles
// holds the two equal): legacy entries with a background, every rolling one.
export const COMMUNITY_DAY_BG_DEX = [
	...new Set([
		...(COMMUNITY_DAYS.legacy || []).filter((cd) => cd.background).flatMap((cd) => cd.dex),
		...(COMMUNITY_DAYS.rolling || []).flatMap((cd) => cd.dex),
	]),
].sort((a, b) => a - b);

// Every Community Day species, background or not: the C-Day pile's list.
export const COMMUNITY_DAY_DEX = [
	...new Set([...(COMMUNITY_DAYS.legacy || []), ...(COMMUNITY_DAYS.rolling || [])].flatMap((cd) => cd.dex)),
].sort((a, b) => a - b);

// One sorting pile in the spec's three steps. `head` is the pile itself, a
// CNF chain (`+a,+b` or `+a&!+a,alola`); each ① lens is ANDed onto it, as are
// ② (not starred, not tagged) and ③ (the protection tail). Every pile goes
// through here, so all of them share one shape and scripts/check-piles.mjs can
// hold them all to it.
//   lenses: [{ key, filter, text?, not? }] where `filter` is a CNF chain (may
//   hold `&`), `text` ([label, hint, params]) names a lens the pile's wording
//   table can't know in advance, such as one per active GBL cup, and `not` is
//   the clause that negates the lens (`!shiny` for the shiny lens); a lens
//   without one (a species list, a PvP pattern) does not narrow ③a
//   tail: protectionTail's options ({ mythCarve, smeargle, smeargleMovesets }),
//   resolved once per buildFilters call so every pile carves the same
//   mythicals and keeps the same moveset Smeargle
//   release: false makes a pile with no ③ at all (the evolve pile: what can
//   still evolve is never a leftover); neither `release` nor `safe` is set
// ③ comes out twice: `release` (③b) is head & tail, everything not starred
// or tagged; `safe` (③a) is release & every lens's `not`, the leftovers no ①
// step would have kept, so it always starts with release&. Identical `not`
// clauses (the `4*,3*` and `3*` steps both negate to `0*,1*,2*`) are joined once.
export function buildPile({ id, head, lenses = [], kw, cfg, tail = {}, release = true }) {
	if (!head) return null;
	const lensesOn = lenses.filter((l) => l.filter);
	const pile = {
		id,
		overview: head,
		keep: lensesOn.map((l) => ({
			key: l.key,
			filter: `${head}&${l.filter}`,
			...(l.text ? { text: l.text } : {}),
			...(l.not ? { not: l.not } : {}),
		})),
		sort: `${head}&!${kw.flag.favorite}&!#`,
	};
	if (release) {
		pile.release = `${head}&${protectionTail(kw, cfg, tail).join('&')}`;
		pile.safe = [pile.release, ...new Set(lensesOn.map((l) => l.not).filter(Boolean))].join('&');
	}
	return pile;
}

export function buildFilters(
	hundos,
	luckies,
	cfg,
	homeLocals = [],
	outputLocale = 'de',
	tFn = (k) => k,
	homeLocalTypeChecks = [],
	bazaarSpecies = [],
	// The raid-bosses.json snapshot. A parameter so check-data-filters.mjs can
	// run synthetic event Max Battles through this builder on a day the
	// committed snapshot has none.
	raidBosses = RAID_BOSSES,
	// The wild-spawn event with costumed spawns that is running or just ended,
	// already resolved against the clock by the caller (costumeEventFor): this
	// builder never reads Date.now(). `{ title, spawnDex, daysSinceStart }` or
	// null; see the event costume string under TRASH.
	costumeEvent = null,
) {
	const kw = pogoKeywords(outputLocale);

	// Hundos are stored in the user's output-locale lowercase form. Re-render in
	// case the locale changed since they were typed (resolveSpecies normalizes).
	const hundosOut = hundos.map((h) => speciesForOutput(h, outputLocale));
	const H = hundosOut.map((h) => `+${h}`).join(',');

	// Lucky-hundo intersection: species the user has BOTH a hundo AND a lucky
	// of. Duplicates of these families have no remaining purpose — neither
	// IV-chasing nor lucky-friend-trading — so they belong in trash but NOT
	// in trade. Members of L \ H stay tradeable (the user might still chase
	// a hundo). Members of H \ L stay tradeable for lucky-friend trades.
	// Canonicalize both sides before the H/L set math — matching how hundoOutSet
	// and the regional drops resolve via resolveSpecies. Plain lowercasing breaks
	// when a hundo and its lucky were stored in different locales (e.g. imported
	// hundo "Charizard" + lucky "glurak" are the same species): they'd no longer
	// match and the lucky-hundo would leak into trade. luckyHundoSet still holds
	// raw `hundos` entries so the identity filter on the next line stays correct.
	const canonKey = (s) => resolveSpecies(s) || String(s).toLowerCase();
	const luckySet = new Set((luckies || []).map(canonKey));
	// The two have-lists' per-species annotations, bundled in the shape
	// annotationCovers() reads. Both coverage questions in this builder run
	// through them: the buddy spare carve-out below asks whether the hundo you
	// own is really the copy a buddy asked for, and the friend-collect gates
	// further down ask whether an owned copy retires a wishlist target. One
	// list, one answer, wherever the question is asked.
	const luckyAnn = { forms: cfg.luckyForms, genders: cfg.luckyGenders, slots: cfg.luckySlots };
	const hundoAnn = { forms: cfg.hundoForms, genders: cfg.hundoGenders, slots: cfg.hundoSlots };
	const luckyHundoSet = new Set(hundos.filter((h) => luckySet.has(canonKey(h))));
	const hundosForTrade = hundos.filter((h) => !luckyHundoSet.has(h));
	const H_trade = hundosForTrade.map((h) => `+${speciesForOutput(h, outputLocale)}`).join(',');

	// Shared De Morgan encoding for a form predicate's NEGATION — same idiom as the
	// buddy drop-form guards: ¬(inc₁∧inc₂∧¬exc) = ¬inc₁ ∨ ¬inc₂ ∨ exc, rendered as
	// comma-OR type terms in the output locale. Empty string means the form carries no
	// type predicate (shouldn't happen with catalog data). Hoisted above the sort
	// blocks so the browse-sort form-scoping (below) can reuse it.
	const formDropTerms = (f) =>
		[
			...(f.include || []).map((ty) => `!${kw.type[ty] || ty}`),
			...(f.exclude || []).map((ty) => kw.type[ty] || ty),
		].join(',');

	// Non-owned regional forms to HIDE from a `+family` browse-sort member, so the
	// sort surfaces only the annotated form's duplicates. Returns [] for the
	// whole-family cases (unannotated, every form owned, or no type-separable forms).
	// Forms whose predicate renders empty are skipped (can't be isolated in search).
	// Gender is the same shape of refinement as a regional form, one axis over:
	// the "predicate" isolating a gender is just the keyword, so its De Morgan
	// negation is a single `!male` / `!female` term. Both call sites below keep
	// the exact shape of their form-scoped twins — note they iterate OPPOSITE
	// sets, which is correct and easy to misread:
	//   wishlist → the genders you OWN   (hide those, keep what you lack visible)
	//   sorts    → the genders you LACK  (hide those, surface your duplicates)
	const genderDropTerms = (g) => (kw.flag[g] ? `!${kw.flag[g]}` : '');
	// Slot genders still missing (i.e., still chase-worthy) to HIDE from a `+family`
	// browse-sort member. [] when the species has no gender slots, is unannotated,
	// or all slot genders are already owned.
	const genderScopedSortGuards = (canonName, ownedGenders) => {
		const slots = genderSlotsFor(canonName);
		if (!slots) return [];
		if (!Array.isArray(ownedGenders) || ownedGenders.length === 0) return [];
		const owned = new Set(ownedGenders);
		return slots.filter((g) => !owned.has(g) && genderDropTerms(g));
	};

	const formScopedSortGuards = (canonName, ownedKeys) => {
		const catalog = regionalFormsFor(canonName) || [];
		if (catalog.length === 0 || !Array.isArray(ownedKeys) || ownedKeys.length === 0) return [];
		const ownedSet = new Set(ownedKeys);
		const owned = catalog.filter((f) => ownedSet.has(f.key));
		if (owned.length === 0 || owned.length >= catalog.length) return [];
		return catalog.filter((f) => !ownedSet.has(f.key) && formDropTerms(f).length > 0);
	};

	// Lucky-hundo-sort intersection: the regional forms where BOTH the hundo and the
	// lucky chase are done (an unannotated side counts as every form). null → keep the
	// whole family (no separable forms, or every form jointly done); a non-empty Form[]
	// → scope the union to those forms; [] → NO jointly-done form → drop the species.
	const jointlyDoneForms = (canonName) => {
		const catalog = regionalFormsFor(canonName) || [];
		if (catalog.length === 0) return null;
		const allKeys = catalog.map((f) => f.key);
		const annSet = (ann) =>
			new Set(Array.isArray(ann?.[canonName]) && ann[canonName].length > 0 ? ann[canonName] : allKeys);
		const hSet = annSet(cfg.hundoForms);
		const lSet = annSet(cfg.luckyForms);
		const done = catalog.filter((f) => hSet.has(f.key) && lSet.has(f.key));
		return done.length >= catalog.length ? null : done;
	};

	// Personal allowlists for the two PvE-counter contexts. Different rosters
	// because most raid meta attackers (Mewtwo, Rayquaza, Garchomp, …) aren't
	// Dynamax-capable, so a separate Max-Battle list avoids polluting the
	// Max filter with species that get filtered out by `dynaattacke1-`
	// anyway. Both emit bare-name OR-prefixes into each counter clause.
	const topAttackersList = (cfg.topAttackers || []).map((s) => speciesForOutput(s, outputLocale)).filter(Boolean);
	const topMaxAttackersList = (cfg.topMaxAttackers || [])
		.map((s) => speciesForOutput(s, outputLocale))
		.filter(Boolean);
	// EvoSwap candidate pools — base species only (the +species operator
	// expands to the whole family in PoGo's search). Filtered through
	// speciesForOutput so the resulting clause reads in the user's PoGo locale.
	const evoCandyList = (EVOLUTION_COSTS.candyHeavy || [])
		.map((s) => speciesForOutput(s, outputLocale))
		.filter(Boolean);
	const evoItemList = (EVOLUTION_COSTS.itemGated || []).map((s) => speciesForOutput(s, outputLocale)).filter(Boolean);

	const { full: TE_full, trimmed: TE_trim } = deduppedTradeEvos(hundos, cfg.enabledTradeEvos);
	const TE_full_str = TE_full.map((b) => `+${teDisplay(b, outputLocale)}`).join(',');
	const TE_trim_str = TE_trim.map((b) => `+${teDisplay(b, outputLocale)}`).join(',');

	// PoGo's IV-bucket filter accepts ranges like `0-2{atk}` but SILENTLY
	// IGNORES `!N` negation on IV tokens — so `!4{atk}` is a no-op. We encode
	// "atk ≠ 4" as the positive range `0-3{atk}` instead.
	// Buckets: 0 = 0 IV, 1 = 1-5, 2 = 6-10, 3 = 11-14, 4 = 15
	const ivK1Bad = `0-3${kw.iv.atk},0-3${kw.iv.def},0-2${kw.iv.hp}`;
	const ivK2Bad = `0-3${kw.iv.atk},0-2${kw.iv.def},0-3${kw.iv.hp}`;
	const ivK3Bad = `0-2${kw.iv.atk},0-3${kw.iv.def},0-3${kw.iv.hp}`;
	const ivPvPLoose = `2-4${kw.iv.atk},0-2${kw.iv.def},0-2${kw.iv.hp}`;
	const ivPvPStrict = `1-4${kw.iv.atk},0-2${kw.iv.def},0-2${kw.iv.hp}`;
	const IV_PVP_TIER = { loose: ivPvPLoose, strict: ivPvPStrict, none: null };
	// Protection width, so we can tell when a carve-out would be redundant.
	const PVP_TIER_RANK = { none: 0, strict: 1, loose: 2 };

	// `intelligent` splits the carve-out into two configurable tiers; the legacy
	// modes collapse onto the same two knobs with both tiers equal, which keeps
	// their output byte-identical.
	const pvpBaseTier =
		cfg.pvpMode === 'intelligent'
			? cfg.pvpBaseTier || 'strict'
			: cfg.pvpMode === 'loose' || cfg.pvpMode === 'strict'
				? cfg.pvpMode
				: 'none';
	const pvpMetaTier = cfg.pvpMode === 'intelligent' ? cfg.pvpMetaTier || 'loose' : pvpBaseTier;
	const notP = IV_PVP_TIER[pvpBaseTier];

	// Meta shadow attackers, rendered into the user's PoGo locale. Hoisted up
	// here because two very different filters need the same list: the trash
	// crypto floor below, and the shadowSafe / shadowFrustration pro-tools
	// further down.
	const keeperResolved = [
		...new Set(
			(cfg.shadowKeeperSpecies || [])
				.map((sp) => speciesForOutput(sp, outputLocale))
				.filter(Boolean),
		),
	];

	// The same roster minus the keepers the trash filter's own blanket clauses
	// already protect. `!legendär` covers Shadow Latios on its own, so the
	// floor's `!crypto,!+latios` beside it buys nothing and costs ~20
	// characters — and the floor is the longest thing in that filter. Only the
	// trash floor gets the trimmed list: the shadowSafe / shadowFrustration
	// pro-tools carry no blanket clauses to inherit from and keep the full one.
	//
	// The classes are DERIVED, never typed — `shadowKeeperClasses` is emitted
	// by the meta-rankings sync from the game master's own `pokemonClass`, and
	// only for keepers whose WHOLE evolution family shares the class, since
	// `!+species` protects the family and the blanket clause has to cover all
	// of it. A keeper with no entry keeps its clause; silence costs characters,
	// never protection. Same rule as everywhere else here: a hand-written list
	// of legendaries would be wrong the first time a species is reclassified.
	const keeperClassOf = new Map(
		Object.entries(META_RANKINGS.shadowKeeperClasses || {}).map(([sp, bucket]) => [
			resolveSpecies(sp) || sp,
			bucket,
		]),
	);
	// A mythical carved out of `!mythical` via mythTooManyOf has spent that
	// protection, so its floor clause is load-bearing again.
	const mythCarvedOut = new Set(
		(cfg.mythTooManyOf || []).map((sp) => resolveSpecies(sp) || sp),
	);
	const blanketCoveredClasses = new Set(
		[
			cfg.protectLegendaries ? 'legendary' : null,
			cfg.protectMythicals ? 'mythical' : null,
			cfg.protectUltraBeasts ? 'ultraBeast' : null,
		].filter(Boolean),
	);
	const floorKeeperResolved = [
		...new Set(
			(cfg.shadowKeeperSpecies || [])
				.filter((sp) => {
					const canonical = resolveSpecies(sp) || sp;
					const bucket = keeperClassOf.get(canonical);
					if (!bucket || !blanketCoveredClasses.has(bucket)) return true;
					return bucket === 'mythical' && mythCarvedOut.has(canonical);
				})
				.map((sp) => speciesForOutput(sp, outputLocale))
				.filter(Boolean),
		),
	];

	// The curated "relevant now" list — species you actually battle with, seeded
	// one tap at a time from the league packs. Rendered into the user's PoGo
	// locale, same as shadowKeeperSpecies (`keeperResolved`).
	const pvpMetaList =
		cfg.pvpMode === 'intelligent'
			? [
					...new Set(
						(cfg.pvpMetaSpecies || [])
							.map((sp) => speciesForOutput(sp, outputLocale))
							.filter(Boolean),
					),
				]
			: [];
	// Widening a tier for SOME species needs one clause per species, not one
	// clause listing them all: clauses are comma-OR, so `!+a,!+b,…` is satisfied
	// by any species you are NOT and would go vacuously true for everyone. The
	// per-species shape mirrors the trade-evo carve-out below. Skipped entirely
	// when the meta tier is not strictly wider than the base tier — then the base
	// clause already implies every carve-out (`2-4atk` ⟹ `1-4atk`).
	//
	// This is why a long meta list is expensive (~56 characters per species in
	// German), and there is no cleverer encoding to find. What the filter has to
	// say is `strict_bad ∧ (loose_bad ∨ ¬meta)`, and ¬meta is a negated union,
	// so De Morgan spreads it over one clause per member — a grammar with only
	// comma-OR and &-AND and no parentheses cannot factor the shared
	// `loose_bad` tail back out. Each `loose_bad ∨ ¬mᵢ` is an essential prime
	// implicate. Nor can the tail be trimmed: dropping `0-2def` would wrongly
	// protect a listed species with attack bucket 1 and junk defence, and
	// widening `2-4atk` to `!1atk` only costs more. The only lever is how many
	// species are on the list — the packs seed a whole league (30 each), and
	// trimming that list is the intended way to buy characters back. FilterBox
	// flags the ~5000-character in-game ceiling when a filter crosses it.
	const pvpMetaWidens =
		pvpMetaList.length > 0 && PVP_TIER_RANK[pvpMetaTier] > PVP_TIER_RANK[pvpBaseTier];
	const pushPvPMetaClauses = (arr) => {
		if (!pvpMetaWidens) return;
		for (const name of pvpMetaList) {
			push(
				arr,
				`!+${name},${IV_PVP_TIER[pvpMetaTier]}`,
				tFn('app.clause_why.not_p_meta', { params: { name } }),
			);
		}
	};

	const S012 = '0*,1*,2*';

	// Configurable lists
	const leagueTags = parseTagList(cfg.leagueTags);
	const customTags = parseTagList(cfg.customProtectedTags);
	const basarTag = (cfg.basarTagName || '').trim();
	const fernTauschTag = (cfg.fernTauschTagName || '').trim();

	const trashClauses = [];
	const tradeClauses = [];
	const push = (arr, clause, why) => arr.push({ clause, why });

	// Legacy-move protection clause, shared by trash / trade / buddy-catch so the
	// Smeargle carve-out stays consistent across all three (it used to live only
	// in trash, so trade/buddy over-protected every Smeargle). Each Smeargle has
	// @special-flagged Sketched moves, so without the trailing species name the
	// clause umbrella-protects all of them. With OR-binding-tighter precedence,
	// `!@special,smeargle` parses as (!@special ∪ smeargle) — keep is "@special
	// AND NOT smeargle". The same OR trick peels off purified-Return junk and
	// still-Frustration shadows. protectSmeargleLegacy (default false) keeps
	// regular Smeargles releasable/tradeable.
	const smeargleName = pokemonNameFor('235', outputLocale)?.toLowerCase() || 'smeargle';
	// Irrbis in the output locale, for the size carve-out (cfg.irrbisSizes):
	// appended as `,irrbis` to `!xxl` and `!xxs` in the trash, trade and buddy
	// catch filters, so the three never disagree on it. Comma binds
	// tighter than `&`, so each clause reads "keep unless it is an Irrbis",
	// the shape of the Smeargle carve above. The family's trade-evo guard gets
	// the size terms instead (`,xxl,xxs`): only an XXL or XXS Irrbis loses it,
	// an Average or Large one is still untraded stock for the free evolution.
	const irrbisName = pokemonNameFor('710', outputLocale)?.toLowerCase() || 'irrbis';
	const irrbisCarve = cfg.irrbisSizes ? `,${irrbisName}` : '';
	const irrbisSizeCarve = cfg.irrbisSizes ? `,${kw.flag.xxl},${kw.flag.xxs}` : '';
	// The mythicals carved out of `!mythical`, in the output locale, resolved
	// once: the trash and every pile's protection tail read this one list.
	const mythCarve = (cfg.mythTooManyOf || []).map((s) => speciesForOutput(s, outputLocale)).filter(Boolean);
	// Smeargle with a PvP moveset (docs/smeargle-pvp-movesets.md): Lock-On plus
	// any ONE listed charged move. One clause per charged move,
	// `!smeargle,!@lock-on,!@<move>` = keep unless (Smeargle ∧ Lock-On ∧ move),
	// OR binding tighter than `&` as in legacyMovesClause. A single clause
	// naming every charged move would demand all of them, which a Smeargle can
	// never carry (it has one charged slot). Move names in the output locale,
	// spelled as the Max-tank charger clause spells `@1mudshot`: lowercased,
	// whitespace collapsed, hyphen kept. No slot prefix: Lock-On is only ever
	// a fast move and the listed moves only charged, and the app already ships
	// bare `@frustration` / `@return`. Resolved once: the trash, trade and
	// buddy-catch sites, every pile's protection tail and the finder tile in
	// the Battle area read this one list. An empty list emits nothing.
	const smeargleLockOn = moveKeywordFor(SMEARGLE_FAST_MOVE, outputLocale);
	// [{ canonical, keyword, clause }] per charged move, deduplicated on the
	// output spelling; the fast move never sits in the charged list.
	const smeargleSets = [];
	for (const m of cfg.smeargleChargedMoves || []) {
		const canonical = String(m || '').toLowerCase().trim();
		if (!canonical || canonical === SMEARGLE_FAST_MOVE) continue;
		const keyword = moveKeywordFor(canonical, outputLocale);
		if (!keyword || smeargleSets.some((s) => s.keyword === keyword)) continue;
		smeargleSets.push({ canonical, keyword, clause: `!${smeargleName},!@${smeargleLockOn},!@${keyword}` });
	}
	const smeargleChargers = smeargleSets.map((s) => s.keyword);
	const smeargleMovesets = smeargleSets.map((s) => s.clause);
	// What every buildPile call hands protectionTail (see its comment).
	const pileTail = { mythCarve, smeargle: smeargleName, smeargleMovesets };
	// The finder: every Smeargle that already carries one of the sets
	// (comma-OR inside the charged clause). Expert-only in the UI.
	const smeargleFinder = {
		clause: smeargleChargers.length > 0 ? `${smeargleName}&@${smeargleLockOn}&${smeargleChargers.map((c) => `@${c}`).join(',')}` : '',
		moveCount: smeargleChargers.length,
	};
	// The shared ① steps of docs/pile-purposes.md, for every pile from the
	// hundo sort and the event piles down to the sorting piles. A pile's ①
	// reads best first: each step must find something no earlier step found
	// (check-piles P9). Each step's `not` is what ③a ANDs on so a leftover is
	// something no step would have kept: a hundo needs none (the tail's `!4*`
	// holds it), the 3-4 step fails when any stat is below three bars, the
	// star steps when the star is below their floor.
	const atk = kw.iv.atk, def = kw.iv.def, hp = kw.iv.hp;
	const strongIv = `3-4${atk}&3-4${def}&3-4${hp}`;
	const notStrong = `0-2${atk},0-2${def},0-2${hp}`;
	const topIv = '4*,3*';
	const notTop = '0*,1*,2*';
	const notShiny = `!${kw.flag.shiny}`;
	// `prefix` narrows every step (the evolve pile's new Pokédex entries); a
	// narrowed step carries no `not`, since negating it would need the prefix
	// too, and the one pile that narrows has no ③.
	const ivLadder = (prefix = '', keyPrefix = '', hint) =>
		[
			['hundo', '4*', ''],
			['shiny', kw.flag.shiny, notShiny],
			['strong', strongIv, notStrong],
			['three', '3*', notTop],
		].map(([key, filter, not]) => ({
			key: `${keyPrefix}${key}`,
			filter: `${prefix}${filter}`,
			...(keyPrefix ? { text: [`app.pile.lens.${key}_label`, hint] } : {}),
			...(not && !prefix ? { not } : {}),
		}));
	const [hundoStep, shinyStep, strongStep, threeStep] = ivLadder();
	const stillToEvolve = { key: 'evolve', filter: kw.flag.evolvable, not: `!${kw.flag.evolvable}` };
	const highIvStep = { key: 'high_iv', filter: topIv, not: notTop };
	const legacyMovesClause = () => {
		const suffix = `,@${kw.flag.return},@${kw.flag.frustration}`;
		return cfg.protectSmeargleLegacy
			? `!@${kw.flag.special_move}${suffix}`
			: `!@${kw.flag.special_move}${suffix},${smeargleName}`;
	};
	// The Smeargle moveset clauses, pushed right after the legacy clause at
	// its three sites (trash, trade, buddy-catch; check-carveouts pins the
	// parity). The why names the set in the UI locale, as the Max-tank hint
	// names its chargers.
	const pushSmeargleMovesetClauses = (arr) => {
		if (!cfg.protectSmeargleMovesets) return;
		const fast = tFn(`move.${SMEARGLE_FAST_MOVE}`, { fallback: SMEARGLE_FAST_MOVE });
		for (const s of smeargleSets) {
			push(
				arr,
				s.clause,
				tFn('app.clause_why.smeargle_moveset', {
					params: { fast, charged: tFn(`move.${s.canonical}`, { fallback: s.canonical }) },
				}),
			);
		}
	};

	// Single source of truth for the Max-protection clause shared by trash /
	// trade / gift, so the three sites can never diverge. Broad Dynamax
	// protection emits the collision-safe `!dynaattacke1-` (the leveled Max-move
	// keyword — NOT bare `!dynamax`, which self-expands and breaks `@Dynamax
	// Cannon` searches). The Gigantamax floor is a strict subset, so the else-if
	// is suppressed whenever broad protection is on — keeping the compact
	// combined default byte-identical — and only emits the narrow `!gigadynamax`
	// when broad is off, protecting rare Gigas while ordinary Dynamax commons
	// stay releasable. Returns [clause, why] or null.
	const maxProtectClause = () => {
		if (cfg.protectDynamax) return [`!${kw.flag.dynamax_move}1-`, tFn('app.clause_why.dynamax')];
		if (cfg.protectGigantamax && kw.flag.gigantamax)
			return [`!${kw.flag.gigantamax}`, tFn('app.clause_why.gigantamax')];
		return null;
	};

	// ── TRASH ──────────────────────────────────────────────────────────────
	push(trashClauses, [S012, H].filter(Boolean).join(','), tFn('app.clause_why.h_union_s012'));
	push(trashClauses, `${S012},${ivK1Bad}`, tFn('app.clause_why.not_k1'));
	push(trashClauses, `${S012},${ivK2Bad}`, tFn('app.clause_why.not_k2'));
	push(trashClauses, `${S012},${ivK3Bad}`, tFn('app.clause_why.not_k3'));
	if (notP) push(trashClauses, notP, tFn('app.clause_why.not_p', { params: { mode: cfg.pvpMode } }));
	pushPvPMetaClauses(trashClauses);

	if (cfg.protectTradeEvos && TE_full.length > 0) {
		for (const base of TE_full) {
			const display = teDisplay(base, outputLocale);
			// The Irrbis size carve-out has to reach this guard too: `!+Irrbis,
			// traded` keeps every untraded Irrbis, so without a carve the size
			// carve below would free nothing. It carves by size, not by species:
			// `!+Irrbis,traded,xxl,xxs` frees an untraded XXL or XXS Irrbis and
			// still keeps an Average or Large one. An XXL Pumpdjinn (711) passes
			// this clause but stays protected by the bare `!xxl,irrbis` below.
			const carve = base === 'irrbis' ? irrbisSizeCarve : '';
			push(
				trashClauses,
				`!+${display},${kw.flag.traded}${carve}`,
				tFn('app.clause_why.trade_evo_family', { params: { name: display } }),
			);
		}
	}

	if (cfg.protectFourStar) {
		push(trashClauses, '!4*', tFn('app.clause_why.rule1_no_4star'));
	}
	if (cfg.protectNundos) {
		// ANDed into trash → must have at least one non-zero IV bucket → 0/0/0
		// slips past every trash clause. Uses positive contrapositive because
		// PoGo silently ignores !N negation on IV tokens (see line 646 comment).
		push(
			trashClauses,
			`1-4${kw.iv.atk},1-4${kw.iv.def},1-4${kw.iv.hp}`,
			tFn('app.clause_why.protect_nundos_trash'),
		);
	}

	// Tag protections
	const activeBuddies = (cfg.buddies || []).filter((b) => b.active !== false && b.tagPrefix);
	if (cfg.protectAnyTag) {
		push(trashClauses, '!#', tFn('app.clause_why.any_tag_trash'));
	} else {
		if (basarTag)
			push(trashClauses, `!#${basarTag}`, tFn('app.clause_why.bazaar_tag', { params: { tag: basarTag } }));
		if (fernTauschTag)
			push(
				trashClauses,
				`!#${fernTauschTag}`,
				tFn('app.clause_why.fern_tausch_tag', { params: { tag: fernTauschTag } }),
			);
		for (const t of customTags)
			push(trashClauses, `!#${t}`, tFn('app.clause_why.custom_tag', { params: { tag: t } }));
		for (const b of activeBuddies) {
			const prefix = bareTagPrefix(b.tagPrefix);
			push(trashClauses, `!#${prefix}`, tFn('app.clause_why.buddy_tag', { params: { name: b.name, prefix } }));
		}
	}

	// Universal protections
	if (cfg.protectFavorites) push(trashClauses, `!${kw.flag.favorite}`, tFn('app.clause_why.favorites'));
	if (cfg.protectShinies) push(trashClauses, `!${kw.flag.shiny}`, tFn('app.clause_why.shinies'));
	if (cfg.protectLegendaries) push(trashClauses, `!${kw.flag.legendary}`, tFn('app.clause_why.legendaries'));
	if (cfg.protectMythicals) {
		const carve = mythCarve.join(',');
		push(
			trashClauses,
			carve ? `!${kw.flag.mythical},${carve}` : `!${kw.flag.mythical}`,
			carve ? tFn('app.clause_why.mythicals_carved', { params: { carve } }) : tFn('app.clause_why.mythicals'),
		);
	}
	if (cfg.protectUltraBeasts) push(trashClauses, `!${kw.flag.ultra_beast}`, tFn('app.clause_why.ultra_beasts'));
	// Shadow carve-out (trash-only; trade always excludes crypto). protectShadows
	// keeps ALL shadows out of trash. When it is off, the shadow gradient takes
	// over: five independent rules, each its own clause (or clause set), any
	// combination valid, so switching the blanket off is a gradient and not "all
	// your crypto are trash now". Each clause is a scoped implication
	// `!crypto,X` = keep unless X (OR binds tighter than `&`, same trick as
	// legacyMovesClause), and the game ignores `!N` on IV and star tokens, so
	// X is always the positive contrapositive: a shadow is releasable only if it
	// is 0-2★ AND its attack bucket is 0-2 AND it costs ≥3km-candy to purify AND
	// it still has Frustration AND it is not a keeper family — for whichever of
	// the five rules are on. With all five off, no `!crypto` clause is emitted
	// and every shadow is releasable.
	if (cfg.protectShadows) {
		push(trashClauses, `!${kw.flag.shadow}`, tFn('app.clause_why.shadows'));
	} else {
		// Keep 3★ and better: the same `0*,1*,2*` tokens as the Shadows pile's
		// three-star step (notTop).
		if (cfg.protectShadowThreeStar)
			push(trashClauses, `!${kw.flag.shadow},${notTop}`, tFn('app.clause_why.shadow_keep_three_star'));
		// Keep attack 11+: bucket 3-4 on attack alone. `3-4` rather than `4` on
		// purpose — the gradient's job is to lose less, and attack 11+ keeps
		// more. This subsumes the old "no weak stat" floor clause (every
		// all-3-bar shadow has attack 3+), so that clause is gone.
		if (cfg.protectShadowAttack)
			push(trashClauses, `!${kw.flag.shadow},0-2${kw.iv.atk}`, tFn('app.clause_why.shadow_keep_attack'));
		// Keep cheap purifies: candy-km below 3, i.e. the 1km tier, which the
		// purify tasks of a takeover are cleared with.
		if (cfg.protectShadowCheapPurify)
			push(
				trashClauses,
				`!${kw.flag.shadow},${kw.numeric.candy_km}3-`,
				tFn('app.clause_why.shadow_keep_cheap_purify'),
			);
		// Keep Charge-TM'd: a shadow that no longer knows Frustration had a
		// Charge TM spent on it during a takeover; releasing it wastes that.
		if (cfg.protectShadowChargeTm && kw.flag.frustration)
			push(
				trashClauses,
				`!${kw.flag.shadow},@${kw.flag.frustration}`,
				tFn('app.clause_why.shadow_keep_charge_tm'),
			);
		// Keep keeper families: the meta shadow attackers themselves. The four
		// rules above all reason about IVs and the PURIFY decision, which says
		// nothing about a shadow whose whole value is staying a shadow, and those
		// are exactly the ones this list names. Without it a keeper that is
		// cheap-to-purify, 0-2★ with a low attack and already Charge-TM'd passes
		// all four and gets released: a Charge-TM'd Shadow Metagross is the
		// single most expensive Pokémon in the box to have thrown away.
		//
		// ONE CLAUSE PER KEEPER, not one clause listing them all. The rule asks
		// for "releasable only if this is NOT a keeper family", i.e. `!crypto ∨
		// ¬(k₁ ∨ … ∨ kₙ)` — and De Morgan turns that negated union into an AND
		// of negations, which in this grammar is separate clauses:
		// `!crypto,!+k₁ & !crypto,!+k₂ & …`. The compact `!crypto,+k₁,+k₂,…`
		// this replaced says the opposite of what it reads like: comma is OR, so
		// it is satisfied by a shadow that IS a keeper and fails for every
		// shadow that is not — it protected all the junk and released exactly
		// the Metagross the clause was added for. The same trap is called out in
		// the pvpMetaWidens comment above ("`!+a,!+b,…` … would go vacuously
		// true") and in the skill's failure modes; this is its mirror image.
		//
		// n clauses is not a shape we can compress away: each `!crypto,!+kᵢ` is
		// an essential prime implicate of the function, so any correct encoding
		// in a parenthesis-free comma-OR/&-AND grammar costs one clause per
		// keeper. The levers are the length of shadowKeeperSpecies
		// (user-editable, seeded from the daily feed) and dropping the keepers a
		// blanket clause already covers — see floorKeeperResolved above.
		if (cfg.protectShadowKeepers)
			for (const sp of floorKeeperResolved) {
				push(
					trashClauses,
					`!${kw.flag.shadow},!+${sp}`,
					tFn('app.clause_why.shadow_keep_keepers', { params: { name: sp } }),
				);
			}
	}
	if (cfg.protectCostumes) push(trashClauses, `!${kw.flag.costume}`, tFn('app.clause_why.costumes'));
	if (cfg.protectLuckies) push(trashClauses, `!${kw.flag.lucky}`, tFn('app.clause_why.luckies'));
	if (cfg.protectBackgrounds) push(trashClauses, `!${kw.flag.background}`, tFn('app.clause_why.backgrounds'));
	// Purification costs stardust + candy, so the toggle sits with the other
	// universal protections in ConfigPanel. It used to reach only trade/buddy,
	// which left the trash filter free to release purified mons — and the age
	// safety net below ORs `purified` in, so the flag the user believed was
	// protective was the one widening scope. The age clause keeps its `purified`
	// term for the protectPurified:false case.
	if (cfg.protectPurified) push(trashClauses, `!${kw.flag.purified}`, tFn('app.clause_why.purified'));
	{
		const mp = maxProtectClause();
		if (mp) push(trashClauses, mp[0], mp[1]);
	}
	if (cfg.protectNewEvolutions)
		push(trashClauses, `!${kw.flag.new_evo},${kw.flag.mega}0`, tFn('app.clause_why.new_evolutions'));
	if (cfg.protectLegacyMoves) push(trashClauses, legacyMovesClause(), tFn('app.clause_why.legacy_moves'));
	pushSmeargleMovesetClauses(trashClauses);
	if (cfg.protectBabies) push(trashClauses, `!${kw.flag.baby}`, tFn('app.clause_why.babies'));
	if (cfg.distanceProtect && cfg.distanceProtect > 0)
		push(
			trashClauses,
			`!${kw.numeric.distance}${cfg.distanceProtect}-,${kw.flag.traded}`,
			tFn('app.clause_why.distance', { params: { km: cfg.distanceProtect } }),
		);
	if (cfg.protectXXL) push(trashClauses, `!${kw.flag.xxl}${irrbisCarve}`, tFn('app.clause_why.xxl'));
	if (cfg.protectXL) push(trashClauses, `!${kw.flag.xl}`, tFn('app.clause_why.xl'));
	if (cfg.protectXXS) push(trashClauses, `!${kw.flag.xxs}${irrbisCarve}`, tFn('app.clause_why.xxs'));
	for (const t of leagueTags) push(trashClauses, `!${t}`, tFn('app.clause_why.league_tag', { params: { tag: t } }));
	if (cfg.protectBuddies) push(trashClauses, `!${kw.numeric.buddy}1-`, tFn('app.clause_why.buddies_were'));
	if (cfg.protectDoubleMoved) push(trashClauses, '@3move', tFn('app.clause_why.double_moved_trash'));

	// Regional groups
	const groups = cfg.regionalGroups || {};
	for (const [key, group] of Object.entries(REGIONAL_GROUPS)) {
		const state = groups[key];
		if (!state || !state.enabled) continue;
		for (const tc of group.typeChecks) {
			if (state.typeChecksEnabled !== null && !state.typeChecksEnabled.includes(tc.species)) continue;
			// Auto-drop type-form protection when home is in this form's region —
			// e.g. Madrid user catches Paldean Tauros (Combat = Fighting) locally,
			// so the fighting clause shouldn't sit in trash. Mirrors the
			// homeLocals-based auto-drop for bare collectors.
			if (homeLocalTypeChecks.some((l) => l.species === tc.species && l.type === tc.type)) continue;
			const speciesOut = speciesForOutput(tc.species, outputLocale);
			// NO hundo carve-out here (deliberately): a regional stays excluded from
			// trash even once you own its hundo — a regional dupe is trade bait for
			// friends, not junk. The user opts OUT explicitly by unchecking the
			// species in the regionals step; the hundo adder tells them so when they
			// add a protected regional (HundoRegionalNotice).
			const speciesDisplay = capFirst(speciesOut);
			const typeOut = kw.type[tc.type] || tc.type;
			// Optional excludeTypes carves additional negative-type modifiers into the
			// clause, e.g. Paldean Combat = Fighting only (not Fire, not Water):
			//   !Tauros,!fighting,fire,water  →  protect (Tauros AND Fighting AND NOT Fire AND NOT Water)
			// Without this, the bare !Tauros,!fighting clause would umbrella-protect
			// Blaze and Aqua too (both have Fighting), defeating their own region-aware drops.
			const excludeParts = (tc.excludeTypes || []).map((t) => kw.type[t] || t);
			const excludePart = excludeParts.length > 0 ? `,${excludeParts.join(',')}` : '';
			// OR-binds-tighter: appending `,traded` keeps anything that isn't this
			// regional form OR has already been traded — i.e. the clause only
			// protects *untraded* regionals. Traded duplicates fall through to the
			// rest of the trash pipeline (bad-IV checks, etc.).
			const tradedCarve = cfg.trashTradedRegionals ? `,${kw.flag.traded}` : '';
			const whyCarve = cfg.trashTradedRegionals ? ` (${tFn('app.clause_why.except_traded_short')})` : '';
			push(
				trashClauses,
				`!${speciesDisplay},!${typeOut}${excludePart}${tradedCarve}`,
				`${tFn(group.labelKey)}: ${tFn(tc.noteKey)}${whyCarve}`,
			);
		}
		// Collectors — resolve each to outputLocale, then collapse families.
		// Same as the typeChecks above: hundo ownership does NOT drop the
		// protection — unchecking the collector chip is the explicit opt-out.
		const enabledCollectorsOut = group.collectors
			.filter((sp) => state.collectorsEnabled === null || state.collectorsEnabled.includes(sp))
			.map((sp) => speciesForOutput(sp, outputLocale));
		const collapsed = collapseFamilies(enabledCollectorsOut, FAMILY_COLLAPSES);
		for (const entry of collapsed) {
			const groupLabel = tFn(group.labelKey);
			push(
				trashClauses,
				`!${entry}`,
				entry.startsWith('+')
					? `${groupLabel}: ${entry} (${tFn('app.regional_editor.all_family_members')})`
					: `${groupLabel}: ${entry}`,
			);
		}
	}
	// Custom collectibles
	const allRegionalCollectorsOut = new Set(
		Object.values(REGIONAL_GROUPS)
			.flatMap((g) => g.collectors)
			.map((sp) => speciesForOutput(sp, outputLocale)),
	);
	for (const sp of cfg.customCollectibles || []) {
		const lower = speciesForOutput(sp, outputLocale);
		// No hundo gate here either — a custom collectible is explicit user
		// intent; removing it from the list is the opt-out.
		if (allRegionalCollectorsOut.has(lower)) continue;
		const display = capFirst(lower);
		push(trashClauses, `!${display}`, tFn('app.clause_why.custom_collectible', { params: { name: display } }));
	}
	// Map-marked trade candidates (the RegionalMap bazaar list). The !#<basarTag>
	// clause above only protects mons the user has ALREADY tagged in-game — a
	// fresh travel catch is untagged until they get around to it, and the species
	// may carry no collector protection at all (form-regionals like Choreogel are
	// auto-dropped from collectibles when home has a local form). Protecting the
	// species here makes marking on the map immediately safe. Deliberately NOT
	// gated on hundos/homeLocals: the mark is explicit user intent (bring these
	// back for friends), which outranks every redundancy carve-out. Region names
	// may carry a form suffix PoGo search can't express ("Choreogel (Buyo)") —
	// strip it and protect the whole species.
	const bazaarSpeciesSeen = new Set();
	for (const raw of bazaarSpecies || []) {
		const base = String(raw).replace(/\s*\(.*?\)\s*$/, '');
		const lower = speciesForOutput(base, outputLocale);
		if (!lower || bazaarSpeciesSeen.has(lower)) continue;
		bazaarSpeciesSeen.add(lower);
		const display = capFirst(lower);
		// Skip if an identical species clause already exists (enabled collector or
		// custom collectible) — clause case differs between the two, so compare
		// case-insensitively.
		if (trashClauses.some((c) => c.clause.toLowerCase() === `!${lower}`)) continue;
		push(trashClauses, `!${display}`, tFn('app.clause_why.bazaar_species', { params: { name: display } }));
	}
	if (cfg.cpCap && cfg.cpCap > 0)
		push(
			trashClauses,
			`${kw.numeric.cp}-${cfg.cpCap}`,
			tFn('app.clause_why.cp_cap', { params: { cp: cfg.cpCap } }),
		);
	if (cfg.ageScopeDays && cfg.ageScopeDays > 0)
		push(
			trashClauses,
			`${kw.numeric.age}-${cfg.ageScopeDays},${kw.flag.traded},${kw.flag.purified}`,
			tFn('app.clause_why.age_traded', { params: { days: cfg.ageScopeDays } }),
		);
	if (cfg.protectLuckyEligible && cfg.luckyEligibleYear && cfg.luckyEligibleYear > 0)
		push(
			trashClauses,
			`${kw.numeric.year}${cfg.luckyEligibleYear}-,${kw.flag.traded}`,
			tFn('app.clause_why.lucky_eligible', { params: { year: cfg.luckyEligibleYear } }),
		);

	const trash = trashClauses.map((c) => c.clause).join('&');

	// ── EVENT COSTUME STRING ──────────────────────────────────────────────
	// The second named exception to "a guard never comes out of a trash
	// string" (docs/sorting-workflow-spec.md, "Areas"): while a wild-spawn
	// event with costumed spawns runs or has just ended, the Catching area
	// shows a second, scoped, time-boxed copy of the trash string. It differs
	// in exactly two clauses: `!costume` becomes `!costume,<species…>` with the
	// event's spawn species as EXACT bare names (no `+` family prefix: a
	// costumed Pikachu is not a costumed Raichu), and a second clause
	// `!costume,age-N` (N = whole days since the event started) ANDed after it.
	// Comma is OR and `&` is AND, so a costume is released only if it is one of
	// the event's species AND was caught during the event; every other guard
	// is the saved trash string's own. Nothing is persisted: the caller
	// resolves the event against the clock and this builder stays clock-free.
	// Empty when there is no such event, or when costumes are not protected
	// (then the trash string already releases them and there is nothing to
	// carve).
	const eventCostumeClauses = [];
	let eventCostumeTrash = '';
	if (costumeEvent && cfg.protectCostumes) {
		const costumeClause = `!${kw.flag.costume}`;
		const species = [...new Set((costumeEvent.spawnDex || []).map(String))]
			.map((d) => pokemonNameFor(d, outputLocale)?.toLowerCase())
			.filter(Boolean);
		const days = Math.max(0, Math.floor(Number(costumeEvent.daysSinceStart) || 0));
		if (species.length > 0 && trashClauses.some((c) => c.clause === costumeClause)) {
			for (const c of trashClauses) {
				if (c.clause !== costumeClause) {
					push(eventCostumeClauses, c.clause, c.why);
					continue;
				}
				push(eventCostumeClauses, `${costumeClause},${species.join(',')}`, tFn('app.events.costume_relief.why_species'));
				push(
					eventCostumeClauses,
					`${costumeClause},${kw.numeric.age}-${days}`,
					tFn('app.events.costume_relief.why_age', { params: { days } }),
				);
			}
			eventCostumeTrash = eventCostumeClauses.map((c) => c.clause).join('&');
		}
	}

	// "Traded trash review" — narrows the trash filter to traded mons only,
	// so the user can flip through traded candidates before bulk-trashing
	// them. Effectively `trash & traded`. Mostly useful with
	// trashTradedRegionals on (otherwise the only traded mons in trash come
	// through the age/distance/lucky scope clauses).
	const tradedTrashSort = trash ? `${trash}&${kw.flag.traded}` : '';

	// ── TRADE ──────────────────────────────────────────────────────────────
	// H_trade = H − (H ∩ L). Species the user has both a hundo and a lucky of
	// fall out here: trash still surfaces them via the full H clause, but
	// trade skips them — every duplicate is already redundant.
	push(
		tradeClauses,
		[S012, TE_trim_str, H_trade].filter(Boolean).join(','),
		luckyHundoSet.size > 0 ? tFn('app.clause_why.h_s012_te_lucky_excluded') : tFn('app.clause_why.h_s012_te'),
	);
	push(tradeClauses, [S012, TE_full_str, ivK1Bad].filter(Boolean).join(','), tFn('app.clause_why.not_k1_te'));
	push(tradeClauses, [S012, TE_full_str, ivK2Bad].filter(Boolean).join(','), tFn('app.clause_why.not_k2_te'));
	push(tradeClauses, [S012, TE_full_str, ivK3Bad].filter(Boolean).join(','), tFn('app.clause_why.not_k3_te'));
	// The trade filter's keeps that mean "never trade THIS Pokémon" (tags,
	// favourites, nundos, league tags, former buddies, PvP keepers, invested
	// moves), mirrored as they are pushed so the re-roll trade string honours
	// the same choices. Category protections (shiny, costume, legendary, ...)
	// are left out: they exclude exactly what re-roll trades look for.
	const rerollKeeps = [];
	const keepPush = (clause, why) => {
		push(tradeClauses, clause, why);
		rerollKeeps.push(clause);
	};
	if (notP) keepPush(notP, tFn('app.clause_why.not_p', { params: { mode: cfg.pvpMode } }));
	{
		const before = tradeClauses.length;
		pushPvPMetaClauses(tradeClauses);
		rerollKeeps.push(...tradeClauses.slice(before).map((c) => c.clause));
	}

	// Mandatory trade constraints (physical game rules — always apply)
	push(tradeClauses, `!${kw.flag.traded}`, tFn('app.clause_why.must_traded'));
	push(tradeClauses, `!${kw.flag.shadow}`, tFn('app.clause_why.must_shadow'));
	push(tradeClauses, `!${kw.flag.lucky}`, tFn('app.clause_why.must_lucky_long'));
	push(tradeClauses, `!${kw.flag.mythical},808,809`, tFn('app.clause_why.must_mythical_long'));

	if (cfg.protectAnyTag) {
		keepPush('!#', tFn('app.clause_why.any_tag_trade'));
	} else {
		if (basarTag) keepPush(`!#${basarTag}`, tFn('app.clause_why.bazaar_tag_trade', { params: { tag: basarTag } }));
		if (fernTauschTag)
			keepPush(`!#${fernTauschTag}`, tFn('app.clause_why.fern_tausch_tag_trade', { params: { tag: fernTauschTag } }));
		for (const t of customTags) keepPush(`!#${t}`, tFn('app.clause_why.custom_tag', { params: { tag: t } }));
		// Buddy stockpiles are staged for a *specific* friend — keep them out of the
		// general trade filter (mirrors the trash protection at L711-714 and makes
		// buddy tags behave exactly like the basar/fern trade tags above). The
		// prestaged filter surfaces them for the actual hand-off.
		for (const b of activeBuddies) {
			const prefix = bareTagPrefix(b.tagPrefix);
			keepPush(`!#${prefix}`, tFn('app.clause_why.buddy_tag', { params: { name: b.name, prefix } }));
		}
	}

	if (cfg.protectLegendaries) push(tradeClauses, `!${kw.flag.legendary}`, tFn('app.clause_why.legendaries'));
	if (cfg.protectUltraBeasts) push(tradeClauses, `!${kw.flag.ultra_beast}`, tFn('app.clause_why.ultra_beasts'));
	if (cfg.protectShinies) push(tradeClauses, `!${kw.flag.shiny}`, tFn('app.clause_why.shinies_trade'));
	if (cfg.protectCostumes) push(tradeClauses, `!${kw.flag.costume}`, tFn('app.clause_why.costumes_trade'));
	if (cfg.protectPurified) push(tradeClauses, `!${kw.flag.purified}`, tFn('app.clause_why.purified'));
	if (cfg.protectBackgrounds) push(tradeClauses, `!${kw.flag.background}`, tFn('app.clause_why.backgrounds_trade'));
	if (cfg.protectFavorites) keepPush(`!${kw.flag.favorite}`, tFn('app.clause_why.favorites'));
	push(tradeClauses, '!4*', tFn('app.clause_why.rule1_no_4star_trade'));
	if (cfg.protectNundos) {
		keepPush(`1-4${kw.iv.atk},1-4${kw.iv.def},1-4${kw.iv.hp}`, tFn('app.clause_why.protect_nundos_trade'));
	}
	for (const t of leagueTags) keepPush(`!${t}`, tFn('app.clause_why.league_tag', { params: { tag: t } }));
	// Trading away a former buddy forfeits the walked-distance/affection history;
	// mirror the trash protection (search for cfg.protectBuddies above).
	if (cfg.protectBuddies) keepPush(`!${kw.numeric.buddy}1-`, tFn('app.clause_why.buddies_were'));
	if (cfg.protectDoubleMoved) keepPush('@3move', tFn('app.clause_why.double_moved_trade'));
	{
		// A trade resets Max Move levels (the game's own trade warning), so an
		// invested Dynamax is a keep for re-roll trades too.
		const mp = maxProtectClause();
		if (mp) keepPush(mp[0], mp[1]);
	}
	// Trading away a would-be new-dex evolution costs you the registration; mirror
	// the trash protection (L738) so it isn't bulk-traded.
	if (cfg.protectNewEvolutions)
		push(tradeClauses, `!${kw.flag.new_evo},${kw.flag.mega}0`, tFn('app.clause_why.new_evolutions'));
	if (cfg.protectXXL) push(tradeClauses, `!${kw.flag.xxl}${irrbisCarve}`, tFn('app.clause_why.xxl_trade'));
	if (cfg.protectXL) push(tradeClauses, `!${kw.flag.xl}`, tFn('app.clause_why.xl_trade'));
	// XXS completes the size-medal triplet — trash (L760) and buddyCatch already
	// protect it; trade protected only XXL/XL. Reuses the shared `xxs` why-key.
	if (cfg.protectXXS) push(tradeClauses, `!${kw.flag.xxs}${irrbisCarve}`, tFn('app.clause_why.xxs'));
	if (cfg.protectLegacyMoves) push(tradeClauses, legacyMovesClause(), tFn('app.clause_why.legacy_moves'));
	pushSmeargleMovesetClauses(tradeClauses);
	if (cfg.ageScopeDays && cfg.ageScopeDays > 0)
		push(
			tradeClauses,
			`${kw.numeric.age}-${cfg.ageScopeDays},${kw.flag.purified}`,
			tFn('app.clause_why.age_only', { params: { days: cfg.ageScopeDays } }),
		);
	if (cfg.protectLuckyEligible && cfg.luckyEligibleYear && cfg.luckyEligibleYear > 0)
		push(
			tradeClauses,
			`${kw.numeric.year}${cfg.luckyEligibleYear}-`,
			tFn('app.clause_why.lucky_eligible', { params: { year: cfg.luckyEligibleYear } }),
		);
	push(tradeClauses, `${kw.numeric.distance}0-`, tFn('app.clause_why.distance_zero'));
	// Deliberate trash/trade asymmetry: babies (cfg.protectBabies) and regional
	// collectibles/customCollectibles are protected in trash but intentionally
	// NOT mirrored here — trading duplicates away (including regional dupes to a
	// friend who needs the dex entry) is a feature, not a loss. Size medals,
	// new-dex evolutions, and the other keepers above ARE mirrored because
	// trading them away forfeits something unrecoverable.

	const trade = tradeClauses.map((c) => c.clause).join('&');

	// ── PRE-STAGED TRADES ──────────────────────────────────────────────────
	const prestagedClauses = [];
	const tagList = [];
	if (basarTag) tagList.push(`#${basarTag}`);
	if (fernTauschTag) tagList.push(`#${fernTauschTag}`);
	// Buddy stockpiles are the hand-off pile: once a mon is tagged #buddyname the
	// buddy *catch* filter (which gates on `!#`) no longer surfaces it, so without
	// this it would never appear in any filter for the actual meet-up trade.
	// Including the prefixes here makes #buddyname behave like the basar/fern
	// trade tags — protected in trade, surfaced here when staged.
	for (const b of activeBuddies) tagList.push(`#${bareTagPrefix(b.tagPrefix)}`);
	if (tagList.length > 0) {
		push(
			prestagedClauses,
			tagList.join(','),
			tFn('app.clause_why.prestaged_marked', { params: { tags: tagList.join(', ') } }),
		);
		push(prestagedClauses, `!${kw.flag.traded}`, tFn('app.clause_why.must_traded_short'));
		push(prestagedClauses, `!${kw.flag.shadow}`, tFn('app.clause_why.must_shadow_short'));
		push(prestagedClauses, `!${kw.flag.lucky}`, tFn('app.clause_why.must_lucky_short'));
		push(prestagedClauses, `!${kw.flag.mythical},808,809`, tFn('app.clause_why.must_mythical_short'));
	}
	const prestaged = prestagedClauses.map((c) => c.clause).join('&');

	// ── BUDDY FILTERS ──────────────────────────────────────────────────────
	const buddyCatchFilters = [];
	// Per buddy: what is tagged for them but no longer wished for (see below).
	const buddyCleanupFilters = [];
	// One combined catch filter per buddy: a single species OR-list selects every
	// wished species, and form-restricted targets add per-species type guards.
	// The guard clauses below are shared by that filter, so factor them out.
	const pushBuddyGuards = (clauses) => {
		push(clauses, '!#', tFn('app.clause_why.not_tagged'));
		push(clauses, `!${kw.flag.favorite}`, tFn('app.clause_why.favorites_protected'));
		push(clauses, `!${kw.flag.traded}`, tFn('app.clause_why.must_traded_short'));
		push(clauses, `!${kw.flag.shadow}`, tFn('app.clause_why.must_shadow_short'));
		push(clauses, `!${kw.flag.lucky}`, tFn('app.clause_why.must_lucky_short'));
		push(clauses, `!${kw.flag.mythical},808,809`, tFn('app.clause_why.must_mythical_short'));
		push(clauses, `!${kw.flag.shiny}`, tFn('app.clause_why.shinies_keep'));
		push(clauses, `!${kw.flag.legendary}`, tFn('app.clause_why.legendaries_keep'));
		if (cfg.protectUltraBeasts) push(clauses, `!${kw.flag.ultra_beast}`, tFn('app.clause_why.ultra_beasts'));
		if (cfg.protectCostumes) push(clauses, `!${kw.flag.costume}`, tFn('app.clause_why.costumes_trade'));
		if (cfg.protectPurified) push(clauses, `!${kw.flag.purified}`, tFn('app.clause_why.purified'));
		if (cfg.protectBackgrounds) push(clauses, `!${kw.flag.background}`, tFn('app.clause_why.backgrounds_trade'));
		if (cfg.protectNundos) {
			push(clauses, `1-4${kw.iv.atk},1-4${kw.iv.def},1-4${kw.iv.hp}`, tFn('app.clause_why.protect_nundos_trade'));
		}
		if (cfg.protectDoubleMoved) push(clauses, '@3move', tFn('app.clause_why.double_moved_trade'));
		{
			const mp = maxProtectClause();
			if (mp) push(clauses, mp[0], mp[1]);
		}
		if (cfg.protectXXL) push(clauses, `!${kw.flag.xxl}${irrbisCarve}`, tFn('app.clause_why.xxl_trade'));
		if (cfg.protectXL) push(clauses, `!${kw.flag.xl}`, tFn('app.clause_why.xl_trade'));
		if (cfg.protectXXS) push(clauses, `!${kw.flag.xxs}${irrbisCarve}`, tFn('app.clause_why.xxs'));
		if (cfg.protectLegacyMoves) push(clauses, legacyMovesClause(), tFn('app.clause_why.legacy_moves'));
		pushSmeargleMovesetClauses(clauses);
		// Guaranteed-lucky floor. Old untraded stock is the pool that makes a
		// lucky trade a certainty, and this filter stages a REGULAR trade —
		// handing one of those over burns it for nothing. trash, trade, gift and
		// cheap-evolve all carry the floor; the buddy catch filter was the one
		// hand-off surface without it, even though the `!traded` guard above
		// means everything it surfaces is still lucky-eligible by construction.
		// Plain `jahr{N}-`, without the `,traded` escape trash and cheap-evolve
		// use: the traded half of that OR is already excluded here.
		if (cfg.protectLuckyEligible && cfg.luckyEligibleYear && cfg.luckyEligibleYear > 0)
			push(
				clauses,
				`${kw.numeric.year}${cfg.luckyEligibleYear}-`,
				tFn('app.clause_why.lucky_eligible', { params: { year: cfg.luckyEligibleYear } }),
			);
	};
	// Stars-to-trash line, with the spare-hundo carve-out: if the buddy wants a
	// species you already own a hundo of, surface its 3★+ copies too (you don't
	// need them once the 4★ is in the bag), guarded by `!4*` so you never give
	// away the hundo itself. Lucky copies stay protected by the `!lucky` guard.
	// `spareSelectors` are the species selectors (bare or +family, matching the
	// target's own expand flag) to OR into the stars line.
	const pushStarsOrSpare = (clauses, spareSelectors) => {
		if (spareSelectors.length > 0) {
			push(clauses, ['0*,1*,2*', ...spareSelectors].join(','), tFn('app.clause_why.buddy_catch_or_spare'));
		} else {
			push(clauses, '0*,1*,2*', tFn('app.clause_why.trashable_stars'));
		}
		// Unconditional. Without the carve-out the plain `0*,1*,2*` line already
		// cannot match a 4★, so this guard is redundant there — but a safety
		// clause that appears and disappears with an unrelated have-list
		// annotation reads like a bug on the one filter that hands Pokémon AWAY,
		// and four characters is a cheap price for never having to re-derive
		// that. The carve-out's own signal is the widened stars line above, which
		// is what check-buddy-catch asserts on.
		push(clauses, '!4*', tFn('app.clause_why.never_gift_4star'));
	};
	// Does the hundo I already own actually cover what this buddy asked for?
	//
	// Owning the species alone answers at species level, and that is the same
	// whole-species-counts-as-done assumption the friend wishlist carried until
	// its coverage gate learned to read the have-list annotations. It is worse
	// on this side, because this branch hands Pokémon OVER: a hundo Kanto
	// Sandan offers up the 3★ Alolan ones a buddy asked for while the Alolan
	// hundo is still open, and a hundo Burmy with one cloak ticked does the same
	// for the other three. The `!4*` guard beside it only protects a 4★ that
	// exists — it says nothing about the form or the slot.
	//
	// So run the target's ask through the same gate the wishlist uses. Opt-in as
	// everywhere else: an unannotated hundo covers the species exactly as it did
	// before, so this only ever narrows the carve-out for someone who clicked a
	// badge in step 3.
	//
	// Ownership is asked of the evolution line, not the exact name. A raw
	// exact-name compare against the hundo list missed every cross-stage pair: a hundo
	// Lichtel never released the 3★ Lichtel to a buddy asking for +Skelabra,
	// nor a hundo Skelabra the ones for +Lichtel, although the hundo sort
	// pile has always treated the whole `+family` as covered. lineCoverageOwner
	// is the friend-collect side's answer to the same question: it honours the
	// per-hundo scope (cfg.hundoScope), never lets one specimen settle a
	// coin-flip split line, and names the MEMBER that fills the slot, so the
	// form / gender / slot gates read that member's annotations.
	const buddyHundoLine = buildOwnedLine(hundos, cfg.hundoSlots, cfg.hundoScope);
	const hundoCoversTarget = (t) => {
		const canon = canonKey(t.species);
		const owner = lineCoverageOwner(resolveSpeciesInfo(canon)?.dex, buddyHundoLine);
		return lineOwnerCovers(owner, hundoAnn, {
			gender: t.gender === 'any' ? null : t.gender,
			forms: keptOptions(
				(regionalFormsFor(canon) || []).map((f) => f.key),
				t.dropForms,
			),
			slots: keptOptions(invisibleSlotsFor(canon)?.slots || [], t.dropSlots),
		});
	};

	for (const b of activeBuddies) {
		const prefix = bareTagPrefix(b.tagPrefix);
		// targetSpecies entries are structured Targets { species, expand, dropForms,
		// dropSlots, gender } (legacy strings / typed targets are migrated to this
		// shape on load). Resolve each to an output-locale display name. Whole-species
		// targets (dropForms empty) and form-restricted targets both feed ONE
		// combined filter: every species joins the union OR-list, and each dropped
		// form / gender pick adds a per-species guard below.
		const allTargets = (b.targetSpecies || [])
			.filter((t) => t && t.species)
			.map((t) => ({
				species: t.species,
				display: speciesForOutput(t.species, outputLocale),
				expand: !!t.expand,
				dropForms: Array.isArray(t.dropForms) ? t.dropForms : [],
				dropSlots: Array.isArray(t.dropSlots) ? t.dropSlots : [],
				gender: t.gender === 'male' || t.gender === 'female' ? t.gender : 'any',
			}));
		// Split on dropForms alone. dropSlots deliberately does NOT participate:
		// an un-searchable slot has no keyword, so it can never become a guard and
		// never changes which species the union selects. Its only effect is on the
		// spare carve-out (hundoCoversTarget above).
		const plainTargets = allTargets.filter((t) => t.dropForms.length === 0);
		const formTargets = allTargets.filter((t) => t.dropForms.length > 0);
		const wantsTE = !!b.wantsTradeEvos && TE_full.length > 0;
		const rawAppend = (b.rawAppend || '').trim();
		const hasRaw = !!cfg.expertMode && rawAppend.length > 0;

		// ── Cleanup: tagged for this buddy, no longer on their wish list ───────
		// `#<prefix>` and NOT any wished species. Stateless on purpose: it reads
		// the buddy's CURRENT list, so every species a share link (or a hand edit)
		// ever dropped shows up, not only the last diff, and nothing is stored that
		// could drift. It errs towards keeping: a form-restricted target hides the
		// whole species (a tagged copy in a dropped form is a judgement call the
		// player makes, not a filter), while a gender lock is exact
		// (`!species,!gender`: the wrong gender is a dead end, never a trade).
		// Trade-evo families stay hidden while the buddy takes them. An empty
		// list shows every tag: the friend has everything.
		if (prefix) {
			const cleanupClauses = [];
			push(cleanupClauses, `#${prefix}`, tFn('app.clause_why.buddy_cleanup_tag', { params: { name: b.name } }));
			const csel = (t) => (t.expand ? `+${t.display}` : t.display);
			for (const t of allTargets) {
				const g = t.gender === 'male' || t.gender === 'female' ? `,!${kw.flag[t.gender]}` : '';
				push(
					cleanupClauses,
					`!${csel(t)}${g}`,
					tFn('app.clause_why.buddy_cleanup_wanted', { params: { species: capFirst(t.display) } }),
				);
			}
			if (wantsTE) {
				for (const base of TE_full) {
					push(cleanupClauses, `!+${teDisplay(base, outputLocale)}`, tFn('app.clause_why.buddy_cleanup_te'));
				}
			}
			buddyCleanupFilters.push({
				buddyName: b.name,
				prefix,
				wanted: allTargets.length,
				filter: cleanupClauses.map((c) => c.clause).join('&'),
				clauses: cleanupClauses,
			});
		}

		if (plainTargets.length === 0 && formTargets.length === 0 && !wantsTE && !hasRaw) continue;

		// Selector string for one target, honoring its +family expansion toggle.
		// expand=false → bare name (only that species); expand=true → +family.
		const sel = (t) => (t.expand ? `+${t.display}` : t.display);

		// Form-restricted targets that still keep ≥1 form. They join the union AND
		// contribute drop guards. (A target with every form dropped catches nothing,
		// so it's omitted entirely; the UI's picker won't let you drop the last form,
		// but a hand-edited import could.) dropForms keys are pre-validated against
		// the catalog in normalizeBuddyTarget, so any non-empty dropForms here means
		// ≥1 real dropped form.
		const liveFormTargets = formTargets.filter((t) => {
			const forms = regionalFormsFor(t.species) || [];
			return forms.some((f) => !new Set(t.dropForms).has(f.key));
		});

		// ── One combined catch filter per buddy ────────────────────────────────
		// The species OR-list selects the union of every wished species (whole-
		// species + form-restricted + trade-evo families). Each form-restricted
		// target then adds, per dropped form, a guard of the shape
		// `!<species>,<drop-types>` = "NOT this species OR NOT the dropped form" —
		// an implication that constrains ONLY that species and leaves the rest of
		// the union untouched (same `!+name,…` idiom the trash filter uses at L790).
		// PoGo's comma-tighter-than-& precedence keeps each guard self-contained.
		// Examples: drop Galar Mauzi {include:[steel]} → `!mauzi,!stahl`; drop Paldea
		// combat Tauros {include:[fighting],exclude:[fire,water]} → `!tauros,!kampf,feuer,wasser`.
		const unionTargets = [...plainTargets, ...liveFormTargets];
		const speciesParts = [
			...unionTargets.map(sel),
			...(wantsTE ? TE_full.map((base) => `+${teDisplay(base, outputLocale)}`) : []),
		];
		if (speciesParts.length > 0 || hasRaw) {
			const catchClauses = [];
			if (speciesParts.length > 0) {
				const why = [
					unionTargets.length > 0
						? tFn('app.clause_why.buddy_targets_count', { params: { count: unionTargets.length } })
						: null,
					wantsTE ? tFn('app.clause_why.buddy_te_count', { params: { count: TE_full.length } }) : null,
				]
					.filter(Boolean)
					.join(' + ');
				push(catchClauses, speciesParts.join(','), `${b.name}: ${why}`);
			}
			pushStarsOrSpare(catchClauses, unionTargets.filter(hundoCoversTarget).map(sel));
			// Per-species form guards — one comma-OR `&`-clause per dropped form.
			for (const t of liveFormTargets) {
				const forms = regionalFormsFor(t.species) || [];
				const dropSet = new Set(t.dropForms);
				for (const f of forms.filter((x) => dropSet.has(x.key))) {
					const deMorgan = [
						...(f.include || []).map((ty) => `!${kw.type[ty] || ty}`),
						...(f.exclude || []).map((ty) => kw.type[ty] || ty),
					].join(',');
					if (!deMorgan) continue;
					push(
						catchClauses,
						`!${sel(t)},${deMorgan}`,
						tFn('app.clause_why.buddy_drop_form', {
							params: { species: capFirst(t.display), region: formRegionLabel(f, tFn) },
						}),
					);
				}
			}
			// Per-species gender guards — same scoped implication as the form
			// guards: `!<species>,<gender-kw>` = "NOT this species OR the wanted
			// gender" constrains only that species and leaves the union untouched.
			for (const t of unionTargets) {
				if (t.gender !== 'male' && t.gender !== 'female') continue;
				push(
					catchClauses,
					`!${sel(t)},${kw.flag[t.gender]}`,
					tFn(`app.clause_why.buddy_gender_${t.gender}`, { params: { species: capFirst(t.display) } }),
				);
			}
			pushBuddyGuards(catchClauses);
			// ── Expert raw append — extra `&`-clauses on the SAME filter ─────────
			// Verbatim, split on `&` only so each piece shows up as its own clause
			// in the explain panel; the `&`-join below reconstructs the input
			// exactly. Comma binds tighter than `&`, so each comma-group (e.g.
			// `!361,weiblich,female`) stays a self-contained guard.
			if (hasRaw) {
				for (const part of rawAppend.split('&')) {
					push(catchClauses, part, tFn('app.clause_why.buddy_raw_append'));
				}
			}
			buddyCatchFilters.push({
				buddyName: b.name,
				prefix,
				filter: catchClauses.map((c) => c.clause).join('&'),
				clauses: catchClauses,
			});
		}
	}

	// ── HUNDO-SORT ─────────────────────────────────────────────────────────
	const sortClauses = [];
	let sortPileHead = '';
	if (hundos.length > 0) {
		push(sortClauses, H, tFn('app.clause_why.all_hundo_families'));
		// Regional form-scoping: when a hundo is annotated to specific form(s),
		// narrow its `+family` term to only the owned form's duplicates so the
		// other regional forms (still chase-worthy) stay hidden.
		for (const h of hundos) {
			const key = canonKey(h);
			const hide = formScopedSortGuards(key, cfg.hundoForms?.[key]);
			const hideGenders = genderScopedSortGuards(key, cfg.hundoGenders?.[key]);
			if (hide.length === 0 && hideGenders.length === 0) continue;
			const out = speciesForOutput(h, outputLocale);
			for (const f of hide)
				push(
					sortClauses,
					`!+${out},${formDropTerms(f)}`,
					tFn('app.clause_why.sort_form_scope', {
						params: { species: capFirst(out), region: formRegionLabel(f, tFn) },
					}),
				);
			for (const g of hideGenders)
				push(
					sortClauses,
					`!+${out},${genderDropTerms(g)}`,
					tFn('app.clause_why.sort_gender_scope', { params: { species: capFirst(out) } }),
				);
		}
		sortPileHead = sortClauses.map((c) => c.clause).join('&');
		if (cfg.protectAnyTag) push(sortClauses, '!#', tFn('app.clause_why.all_tags_protected'));
		if (cfg.protectFavorites) push(sortClauses, `!${kw.flag.favorite}`, tFn('app.clause_why.favorites_protected'));
		if (cfg.protectShinies) push(sortClauses, `!${kw.flag.shiny}`, tFn('app.clause_why.shinies_protected'));
		if (cfg.protectLuckies) push(sortClauses, `!${kw.flag.lucky}`, tFn('app.clause_why.luckies_protected'));
	}
	const sort = sortClauses.map((c) => c.clause).join('&');

	// ── LUCKY-HUNDO-SORT ───────────────────────────────────────────────────
	// Narrower variant of HUNDO-SORT for the H ∩ L set: species where both
	// the IV chase and the lucky-friend chase are done. Surface duplicates
	// so the user can bulk-review and trash. Same protections — the original
	// hundo/lucky copies stay hidden (they carry favorite / lucky / shiny flags).
	// Regional forms: a species qualifies only for the form(s) where BOTH a hundo
	// AND a lucky are owned (jointlyDoneForms); a mismatched form (e.g. Alolan
	// hundo + Kanto lucky) drops out entirely. Derives a SEPARATE member list —
	// luckyHundoSet itself feeds hundosForTrade/the trade filter and must stay
	// species-level. Gates on the surviving members, not luckyHundoSet.size, so an
	// all-mismatched set emits nothing (not a guards-only string over the whole box).
	const luckySortClauses = [];
	const luckySortMembers = [];
	const luckySortGuards = [];
	for (const h of luckyHundoSet) {
		const key = canonKey(h);
		const done = jointlyDoneForms(key); // null | Form[] | []
		if (Array.isArray(done) && done.length === 0) continue; // no jointly-done form → drop
		const out = speciesForOutput(h, outputLocale);
		luckySortMembers.push(out);
		if (Array.isArray(done)) {
			const doneSet = new Set(done.map((f) => f.key));
			for (const f of regionalFormsFor(key) || [])
				if (!doneSet.has(f.key) && formDropTerms(f)) luckySortGuards.push({ out, form: f });
		}
	}
	if (luckySortMembers.length > 0) {
		push(
			luckySortClauses,
			luckySortMembers.map((o) => `+${o}`).join(','),
			tFn('app.clause_why.all_lucky_hundo_families'),
		);
		for (const g of luckySortGuards)
			push(
				luckySortClauses,
				`!+${g.out},${formDropTerms(g.form)}`,
				tFn('app.clause_why.lucky_hundo_form_scope', {
					params: { species: capFirst(g.out), region: formRegionLabel(g.form, tFn) },
				}),
			);
		if (cfg.protectAnyTag) push(luckySortClauses, '!#', tFn('app.clause_why.all_tags_protected'));
		if (cfg.protectFavorites)
			push(luckySortClauses, `!${kw.flag.favorite}`, tFn('app.clause_why.favorites_protected'));
		if (cfg.protectShinies) push(luckySortClauses, `!${kw.flag.shiny}`, tFn('app.clause_why.shinies_protected'));
		if (cfg.protectLuckies) push(luckySortClauses, `!${kw.flag.lucky}`, tFn('app.clause_why.luckies_protected'));
	}
	const luckySort = luckySortClauses.map((c) => c.clause).join('&');
	// The same families as a pile: ① the hundos themselves, ② what is not yet
	// starred or tagged, ③ the rest. Once a hundo exists the family's stand-in
	// has no job, so ③ releases it; the hundo is in the protection tail.
	const hundoPile = buildPile({
		id: 'hundo',
		head: sortPileHead,
		// docs/pile-purposes.md: best first, as every pile. The shared ladder,
		// with its first step under this pile's own wording key.
		lenses: [{ ...hundoStep, key: 'hundos' }, shinyStep, strongStep, threeStep],
		kw,
		cfg,
		tail: pileTail,
	});

	// ── LUCKY-SORT ─────────────────────────────────────────────────────────
	// Lucky analogue of HUNDO-SORT keyed on the luckies list: surface every member
	// of your lucky families so you can pin/review them. Unlike the two sorts above
	// it emits NO !lucky guard — the whole point is to see the lucky copies. Regional
	// form-scoped via cfg.luckyForms, exactly like the hundo-sort.
	const luckyFamilySortClauses = [];
	let luckyFamilyPileHead = '';
	if (luckies.length > 0) {
		const L = luckies.map((l) => `+${speciesForOutput(l, outputLocale)}`).join(',');
		push(luckyFamilySortClauses, L, tFn('app.clause_why.all_lucky_families'));
		for (const l of luckies) {
			const key = canonKey(l);
			const hide = formScopedSortGuards(key, cfg.luckyForms?.[key]);
			const hideGenders = genderScopedSortGuards(key, cfg.luckyGenders?.[key]);
			if (hide.length === 0 && hideGenders.length === 0) continue;
			const out = speciesForOutput(l, outputLocale);
			for (const f of hide)
				push(
					luckyFamilySortClauses,
					`!+${out},${formDropTerms(f)}`,
					tFn('app.clause_why.sort_form_scope', {
						params: { species: capFirst(out), region: formRegionLabel(f, tFn) },
					}),
				);
			for (const g of hideGenders)
				push(
					luckyFamilySortClauses,
					`!+${out},${genderDropTerms(g)}`,
					tFn('app.clause_why.sort_gender_scope', { params: { species: capFirst(out) } }),
				);
		}
		luckyFamilyPileHead = luckyFamilySortClauses.map((c) => c.clause).join('&');
		if (cfg.protectAnyTag) push(luckyFamilySortClauses, '!#', tFn('app.clause_why.all_tags_protected'));
		if (cfg.protectFavorites)
			push(luckyFamilySortClauses, `!${kw.flag.favorite}`, tFn('app.clause_why.favorites_protected'));
		if (cfg.protectShinies)
			push(luckyFamilySortClauses, `!${kw.flag.shiny}`, tFn('app.clause_why.shinies_protected'));
	}
	const luckyFamilySort = luckyFamilySortClauses.map((c) => c.clause).join('&');


	// ── GIFT FILTER ────────────────────────────────────────────────────────
	const giftClauses = [];
	const valuables = [kw.flag.shiny, kw.flag.legendary, kw.flag.ultra_beast, kw.flag.costume, kw.flag.background];
	const homeLocalsList = (homeLocals || []).map((n) => speciesForOutput(n, outputLocale)).filter(Boolean);
	const valueParts = [...valuables, ...homeLocalsList];
	if (valueParts.length > 0) {
		const valueWhy =
			homeLocalsList.length > 0
				? tFn('app.clause_why.valuables_with_locals', { params: { count: homeLocalsList.length } })
				: tFn('app.clause_why.valuables_no_locals');
		push(giftClauses, valueParts.join(','), valueWhy);
	}
	push(giftClauses, `!${kw.flag.traded}`, tFn('app.clause_why.gift_must_traded'));
	push(giftClauses, `!${kw.flag.shadow}`, tFn('app.clause_why.gift_must_shadow'));
	push(giftClauses, `!${kw.flag.mythical},808,809`, tFn('app.clause_why.must_mythical_short'));
	push(giftClauses, `!${kw.flag.lucky}`, tFn('app.clause_why.gift_must_lucky'));
	push(giftClauses, '!4*', tFn('app.clause_why.never_gift_4star'));
	push(giftClauses, `!${kw.flag.favorite}`, tFn('app.clause_why.favorites_protected'));
	// Unconditional (unlike trash/trade which gate on cfg.protectLegacyMoves):
	// gifting transfers the mon away, so the legacy move is unrecoverable.
	// Same family as the mandatory !traded / !shadow / !lucky constraints above.
	push(
		giftClauses,
		`!@${kw.flag.special_move},@${kw.flag.return},@${kw.flag.frustration}`,
		tFn('app.clause_why.never_gift_legacy'),
	);
	if (cfg.protectLuckyEligible && cfg.luckyEligibleYear && cfg.luckyEligibleYear > 0)
		push(
			giftClauses,
			`${kw.numeric.year}${cfg.luckyEligibleYear}-`,
			tFn('app.clause_why.lucky_eligible', { params: { year: cfg.luckyEligibleYear } }),
		);
	const tagAllowList = [];
	if (basarTag) tagAllowList.push(`#${basarTag}`);
	if (fernTauschTag) tagAllowList.push(`#${fernTauschTag}`);
	if (tagAllowList.length > 0) {
		push(
			giftClauses,
			`!#,${tagAllowList.join(',')}`,
			tFn('app.clause_why.untagged_or_marked', { params: { tags: tagAllowList.join(', ') } }),
		);
	} else {
		push(giftClauses, '!#', tFn('app.clause_why.other_tags_protected'));
	}
	const gift = giftClauses.map((c) => c.clause).join('&');

	// ── FRIEND WISHLIST ──────────────────────────────────────────────────────
	// A search string the user hands to a FRIEND. The friend pastes it into
	// THEIR OWN storage; it surfaces their tradeable Pokémon of species the user
	// still lacks as a lucky / as a hundo, so the friend can trade them over.
	//
	// Encoded as a BLACKLIST (exclude the species the user already owns) using
	// family-expanded NAME selectors (`!+glurak`) rendered in outputLocale — the
	// share panel's locale picker sets that to the FRIEND's PoGo language.
	// Family expansion because lucky status and IVs both survive evolution: one
	// family member covers the whole line, and `+name` is the only family
	// syntax PoGo has (there is no `+dex`). Only the species names and the flag
	// keywords (!traded / !shadow / !mythical) are locale-sensitive. Blacklist
	// also scales with the (smaller) owned set rather than the ~1000 missing
	// species, keeping the string well under PoGo's ~5000-char box.
	//
	// Trade guards mirror the GIFT filter (the proven inverse pattern), in two
	// tiers:
	//   can't be traded AT ALL —
	//   !traded            — a mon can be traded only ONCE; already-traded = dead end
	//   !shadow            — shadows can never be traded
	//   !mythical,808,809  — mythicals untradeable except Meltan / Melmetal
	//   copy would be a SPECIAL trade (wishlists are regular-trade workflows) —
	//   !shiny             — shinies always trigger a Special Trade
	//   !costume           — costumes do when the exact costume is unregistered
	//   !background        — special/location backgrounds always do
	//   !purified          — purified always do
	// Species-level special trades (a curated legendary, blacklist-style
	// legendaries in the fallbacks) deliberately remain — those are the user's
	// explicit asks; the suggestion packs already filter them via
	// SPECIAL_TRADE_DEX.
	// The HUNDO list has NO 4* clause on purpose: trading re-rolls IVs, so a
	// friend can't send a finished hundo — any untraded specimen is a valid roll
	// (best odds in a lucky trade: 12/12/12 floor). The LUCKY list has an
	// optional "guaranteed-lucky" variant restricting to old catches (jahr-N)
	// that are guaranteed Lucky on trade.

	// Canonical-name HAVE-list → sorted, de-duplicated output-locale species
	// names to negate. resolveSpeciesInfo collapses forms (mega/regional) to
	// their base dex; unresolvable entries are dropped rather than emitting a
	// broken selector.
	// Each entry carries its dex as well as its name, so the exclusion planner
	// below can reason about the LINE (baby stage, coin-flip branch) rather than
	// just the string.
	const ownedSpeciesNames = (names) => {
		const seen = new Map();
		for (const n of names || []) {
			const dex = resolveSpeciesInfo(n)?.dex;
			const out = dex ? pokemonNameFor(String(dex), outputLocale) : null;
			if (out) seen.set(out.toLowerCase(), dex);
		}
		return [...seen]
			.map(([out, dex]) => ({ out, dex }))
			.sort((a, b) => a.out.localeCompare(b.out));
	};
	// Every dex the have-list actually holds — the lookup the planner needs to
	// answer "is the baby stage / the other branch already covered?".
	const ownedDexSet = (names) =>
		new Set((names || []).map((n) => resolveSpeciesInfo(n)?.dex).filter(Boolean));
	// dex → line scope for one have-list; see ownedScopeByDexOf.
	const ownedScopeByDex = ownedScopeByDexOf;
	const scopeLookup = (scopeByDex) => (dex) => scopeByDex.get(dex) || 'family';

	// Shared trade-eligibility guards appended to every friend wishlist.
	const pushFriendTradeGuards = (clauses) => {
		push(clauses, `!${kw.flag.traded}`, tFn('app.clause_why.gift_must_traded'));
		push(clauses, `!${kw.flag.shadow}`, tFn('app.clause_why.gift_must_shadow'));
		push(clauses, `!${kw.flag.mythical},808,809`, tFn('app.clause_why.must_mythical_short'));
		push(clauses, `!${kw.flag.shiny}`, tFn('app.clause_why.friend_no_shiny'));
		push(clauses, `!${kw.flag.costume}`, tFn('app.clause_why.friend_no_costume'));
		push(clauses, `!${kw.flag.background}`, tFn('app.clause_why.friend_no_background'));
		push(clauses, `!${kw.flag.purified}`, tFn('app.clause_why.friend_no_purified'));
	};

	// Form-scoped exclusion plans for the fallback wishlists. An owned entry
	// annotated to specific regional form(s) (cfg.luckyForms / cfg.hundoForms,
	// click-only badges on the step-3 chips) excludes only those forms — the
	// un-owned forms stay visible to the friend: a lucky Kanto Vulpix must not
	// hide their Alolan one. Keyed by OUTPUT-locale name to match
	// ownedSpeciesNames; annotation covering every catalog form (or any form
	// without a usable type predicate) falls back to the plain `!+family`
	// exclusion — same clause as today, safe over-exclusion.
	const formScopedExclusions = (ann) => {
		const map = new Map();
		for (const [key, ownedKeys] of Object.entries(ann || {})) {
			if (!Array.isArray(ownedKeys) || ownedKeys.length === 0) continue;
			const catalog = regionalFormsFor(key) || [];
			if (catalog.length === 0) continue;
			const owned = catalog.filter((f) => ownedKeys.includes(f.key));
			if (owned.length === 0 || owned.length >= catalog.length) continue;
			if (owned.some((f) => !formDropTerms(f))) continue;
			const out = speciesForOutput(key, outputLocale);
			if (out) map.set(out, owned);
		}
		return map;
	};
	const luckyScopedExclusions = formScopedExclusions(cfg.luckyForms);
	const hundoScopedExclusions = formScopedExclusions(cfg.hundoForms);
	// PoGo's `+` expands to the CANDY family, which is coarser than a collection
	// slot in two ways — so a flat `!+family` over-excludes:
	//
	//   babies      `+Magmar` includes Magby, but a lucky Magmar is NOT a lucky
	//               Magby: babies only hatch from eggs and can never be
	//               de-evolved. Widen the clause with the `eggsonly` keyword so
	//               the friend's baby survives it — `!+magmar,nurauseiern` reads
	//               ¬(Magmar family) ∨ eggsonly, since comma binds tighter
	//               than `&`. The reverse needs nothing: a lucky Magby evolves
	//               into a lucky Magmar, so the relation is directional.
	//   coin flips  `+Schaloko` includes the Panekon branch, which a lucky
	//               Schaloko says nothing about (SPLIT_FAMILIES). Enumerate the
	//               owned branch's members with bare selectors instead, and
	//               collapse back to `!+base` only once EVERY branch is covered
	//               — otherwise a finished line starts being offered again.
	//
	// Both are pure widenings of a clause that already exists, so a have-list
	// with neither a baby line nor a split line emits byte-identical output.
	//
	// The keyword is only embeddable in a comma group when it is a single
	// token. The hi locale ships `eggsonly` with a space in it, and a spaced
	// term has never been proven inside an OR group (it works standalone today
	// via cfg.protectBabies). Those locales take the enumeration path instead —
	// the same safe fallback Toxel uses.
	const babyKeyword = kw.flag.baby && !/\s/.test(kw.flag.baby) ? kw.flag.baby : null;
	//
	// An explicit have-list scope (see upwardReach) short-circuits all of it:
	// 'exact' excludes the one species, 'upward' the species and what it can
	// still become — both as bare member selectors, since `+` is the family
	// and the family is precisely what the user said this copy does NOT
	// settle. `familyOwned` is the have-list minus its explicitly scoped
	// copies: only family-scoped copies may collapse a split line to `!+base`
	// (two 'exact' branch finals are two exclusions, not a finished line),
	// whereas the baby check reads the whole have-list — a baby owned under
	// any scope is a baby owned.
	const exclusionPlanFor = (dex, ownedDex, familyOwned = ownedDex, scope = 'family') => {
		if (scope === 'exact') return { kind: 'members', members: [dex], scoped: true };
		if (scope === 'upward') return { kind: 'members', members: upwardReach(dex), scoped: true };
		const fam = SPLIT_FAMILY_BY_DEX.get(dex);
		if (fam) {
			if (fam.branches.every((b) => b.some((d) => familyOwned.has(d))))
				return { kind: 'family', collapseTo: fam.baseDex };
			const branch = fam.branches.find((b) => b.includes(dex));
			// Only the coin-flip base is owned: one specimen fills ONE branch at
			// random, so nothing in the line is settled and nothing is excluded.
			return branch ? { kind: 'members', members: branch } : { kind: 'none' };
		}
		const baby = babyStageDex(dex);
		if (baby === null || ownedDex.has(baby)) return { kind: 'family' };
		if (!babyKeyword || EGGSONLY_UNVERIFIED_DEX.has(baby))
			return { kind: 'members', members: selfAndDescendants(dex) };
		return { kind: 'family', extra: `,${babyKeyword}` };
	};

	// Emit the owned-line exclusions for one whole have-list. Deduplicated by
	// clause text: a fully-covered split family collapses to a single `!+base`
	// that every member would otherwise repeat, and two owned members of one
	// branch enumerate that branch once.
	// Gender widening for the wishlists, the mirror of the baby one above: an
	// annotation that does not yet cover every slot for the species keeps the
	// still-wanted gender visible to the friend. Emits the negation of each
	// gender you OWN — `!+wadribie,!männlich` reads ¬(family) ∨ ¬male, so your
	// friend's ♀ Wadribie survives while their ♂ (a dead end) is hidden.
	// Unannotated, or every slot gender owned → '' → exactly today's clause.
	const genderExtraFor = (canonSpecies, genderAnn) => {
		const slots = genderSlotsFor(canonSpecies);
		if (!slots) return '';
		const owned = genderAnn?.[canonSpecies];
		if (!Array.isArray(owned) || owned.length === 0) return '';
		if (slots.every((g) => owned.includes(g))) return '';
		return owned
			.map(genderDropTerms)
			.filter(Boolean)
			.map((term) => `,${term}`)
			.join('');
	};

	// Output-locale-keyed plan, built exactly like formScopedExclusions so the
	// lookup key matches ownedSpeciesNames' entries.
	const genderScopedExclusions = (ann) => {
		const map = new Map();
		for (const key of Object.keys(ann || {})) {
			const extra = genderExtraFor(key, ann);
			if (!extra) continue;
			const out = speciesForOutput(key, outputLocale);
			if (out) map.set(out, extra);
		}
		return map;
	};

	// Un-searchable slots can't be expressed as a guard, so the only honest
	// move is to withhold the exclusion entirely: keep asking the friend for
	// Sesokitz until all four seasons are ticked. Unannotated behaves exactly
	// as before — one owned copy still excludes the family — so this only bites
	// once the user has opted in by clicking a slot badge.
	const pushOwnedExclusions = (clauses, names, scopedMap, genderAnn, slotAnn, scopeMap, whyKeys) => {
		const genderExtras = genderScopedExclusions(genderAnn);
		const ownedDex = ownedDexSet(names);
		const scopeByDex = ownedScopeByDex(names, scopeMap);
		const familyOwned = new Set([...ownedDex].filter((d) => scopeLookup(scopeByDex)(d) === 'family'));
		// Form-scoped member exclusion for an explicitly scoped copy: the owned
		// forms carry over by key (a Kanto Vulpix becomes a Kanto Vulnona, and
		// both catalogs key it 'base'), so `!vulnona,!eis` hides only the Kanto
		// Vulnona and the friend keeps being asked for the Alolan one. Falls
		// back to the bare selector — exactly the species' own rule in
		// formScopedExclusions — when the member has no catalog, every form is
		// owned, or an owned form has no searchable drop terms.
		const memberFormsFor = (memberDex, ownedForms) => {
			if (!ownedForms) return null;
			const catalog = regionalFormsFor(pokemonNameFor(String(memberDex))) || [];
			if (catalog.length === 0) return null;
			const keys = new Set(ownedForms.map((f) => f.key));
			const owned = catalog.filter((f) => keys.has(f.key));
			if (owned.length === 0 || owned.length >= catalog.length) return null;
			if (owned.some((f) => !formDropTerms(f))) return null;
			return owned;
		};
		const emitted = new Set();
		const once = (clause, why) => {
			if (emitted.has(clause)) return;
			emitted.add(clause);
			push(clauses, clause, why);
		};
		const slotIncompleteByRoot = incompleteSlotsByRoot(slotAnn);
		// A form-scoped clause is NOT the blunt `!+family` the withholding guards
		// against: `!+burmadame,!pflanze` hides only the grass-typed members of the
		// Burmy family, and every Burmy slot is pure Bug. So an unfinished sibling
		// suppresses only the guards that could actually hide it — Burmadame's
		// plant cloak stays excluded while the friend keeps being asked for Burmy.
		// Per form, not per species: a guard that WOULD reach the unfinished
		// species drops out on its own and the rest still emit.
		const formsSafeDespiteSlots = (root, forms) => {
			const blocked = slotIncompleteByRoot.get(root);
			if (!blocked) return forms;
			return forms.filter((f) => !blocked.some((entry) => formGuardHides(f, entry?.types)));
		};
		for (const { out: sp, dex } of ownedSpeciesNames(names)) {
			// Search can't separate these forms, so no guard can be written —
			// withhold the exclusion instead and keep the species on the ask. The
			// form-scoped branch below re-earns its clauses one guard at a time.
			const slotBlocked = slotIncompleteByRoot.has(lineRootDex(dex));
			const plan = exclusionPlanFor(dex, ownedDex, familyOwned, scopeLookup(scopeByDex)(dex));
			if (plan.kind === 'none') continue;
			if (plan.kind === 'members') {
				if (slotBlocked) continue;
				const whyKey = plan.scoped
					? whyKeys.scope
					: SPLIT_FAMILY_BY_DEX.has(dex)
						? whyKeys.branch
						: whyKeys.baby;
				const ownedForms = plan.scoped ? scopedMap.get(sp) : null;
				for (const d of plan.members) {
					const name = pokemonNameFor(String(d), outputLocale);
					if (!name) continue;
					const forms = memberFormsFor(d, ownedForms);
					if (!forms) {
						once(`!${name.toLowerCase()}`, tFn(whyKey, { params: { species: capFirst(name) } }));
						continue;
					}
					for (const f of forms)
						once(
							`!${name.toLowerCase()},${formDropTerms(f)}`,
							tFn(whyKeys.scopeForm, {
								params: { species: capFirst(name), region: formRegionLabel(f, tFn) },
							}),
						);
				}
				continue;
			}
			const target = plan.collapseTo
				? (pokemonNameFor(String(plan.collapseTo), outputLocale) || sp).toLowerCase()
				: sp;
			// Baby and gender widenings are independent comma terms on the same
			// clause. No species carries both today (no GENDER_SLOT_DEX line
			// bottoms out in a baby), but they compose if that ever changes.
			const babyExtra = plan.extra || '';
			const genderExtra = genderExtras.get(target) || '';
			const extra = `${babyExtra}${genderExtra}`;
			const whyPlain = babyExtra ? whyKeys.baby : genderExtra ? whyKeys.gender : whyKeys.plain;
			const scoped = scopedMap.get(target);
			if (!scoped) {
				if (slotBlocked) continue;
				once(`!+${target}${extra}`, tFn(whyPlain, { params: { species: capFirst(target) } }));
				continue;
			}
			// Gender and regional forms are disjoint catalogs, so the form
			// branch only ever carries the baby widening.
			for (const f of slotBlocked ? formsSafeDespiteSlots(lineRootDex(dex), scoped) : scoped)
				once(
					`!+${target},${formDropTerms(f)}${extra}`,
					tFn(babyExtra ? whyKeys.babyForm : whyKeys.form, {
						params: { species: capFirst(target), region: formRegionLabel(f, tFn) },
					}),
				);
		}
	};

	// Lucky wishlist — exclude every family the user already has a lucky in
	// (form-scoped where the lucky is annotated to specific regional forms).
	const friendLuckyClauses = [];
	pushOwnedExclusions(friendLuckyClauses, luckies, luckyScopedExclusions, cfg.luckyGenders, cfg.luckySlots, cfg.luckyScope, {
		plain: 'app.clause_why.friend_have_lucky',
		form: 'app.clause_why.friend_have_lucky_form',
		baby: 'app.clause_why.friend_have_lucky_baby',
		babyForm: 'app.clause_why.friend_have_lucky_baby_form',
		branch: 'app.clause_why.friend_have_lucky_branch',
		gender: 'app.clause_why.friend_have_lucky_gender',
		scope: 'app.clause_why.friend_have_lucky_scope',
		scopeForm: 'app.clause_why.friend_have_lucky_scope_form',
	});
	pushFriendTradeGuards(friendLuckyClauses);
	const friendLuckyWishlist = friendLuckyClauses.map((c) => c.clause).join('&');

	// Guaranteed-lucky variant: AND an "old enough" year floor. luckyEligibleYear
	// is the first NON-eligible (still-trashable) 2-digit year, so the guaranteed
	// window is everything caught in the year BEFORE it (e.g. 21 → jahr-20).
	const oldLuckyYear = cfg.luckyEligibleYear > 1 ? cfg.luckyEligibleYear - 1 : 0;
	const friendLuckyGuaranteedClauses = friendLuckyClauses.slice();
	if (oldLuckyYear > 0)
		push(
			friendLuckyGuaranteedClauses,
			`${kw.numeric.year}-${oldLuckyYear}`,
			tFn('app.clause_why.friend_guaranteed_lucky', { params: { year: oldLuckyYear } }),
		);
	const friendLuckyWishlistGuaranteed = friendLuckyGuaranteedClauses.map((c) => c.clause).join('&');

	// Hundo wishlist — exclude every family the user already has a hundo in
	// (form-scoped where annotated, same as the lucky wishlist above).
	// No 4* clause: IVs re-roll on trade, so any untraded specimen is fair game.
	const friendHundoClauses = [];
	pushOwnedExclusions(friendHundoClauses, hundos, hundoScopedExclusions, cfg.hundoGenders, cfg.hundoSlots, cfg.hundoScope, {
		plain: 'app.clause_why.friend_have_hundo',
		form: 'app.clause_why.friend_have_hundo_form',
		baby: 'app.clause_why.friend_have_hundo_baby',
		babyForm: 'app.clause_why.friend_have_hundo_baby_form',
		branch: 'app.clause_why.friend_have_hundo_branch',
		gender: 'app.clause_why.friend_have_hundo_gender',
		scope: 'app.clause_why.friend_have_hundo_scope',
		scopeForm: 'app.clause_why.friend_have_hundo_scope_form',
	});
	pushFriendTradeGuards(friendHundoClauses);
	const friendHundoWishlist = friendHundoClauses.map((c) => c.clause).join('&');

	// ── FRIEND COLLECT — curated "have friends collect for me" list ─────────
	// The blacklist wishlists above are the "everything I still lack" fallback.
	// This is the deliberate version: the user curates a target list (suggested
	// sets + manual input), picks a trading focus (lucky by default, or hundo),
	// and hands the friend ONE positive filter.
	//
	// Shape: `target,… & trade guards` — a singular string driven purely by
	// the selection, with each target a bare EXACT-species term (same
	// convention as buddy unions and what the verify-tab evaluator resolves).
	// No `+` family expansion: a curated Pichu asks for Pichu, not the whole
	// Pikachu line — friends should collect exactly what was picked, and egg
	// babies must never fan out into their evolved families. The
	// have-collection is NOT encoded as `!+owned` guards: that's the fallback
	// wishlists' job, and it would make the string scale with the collection
	// instead of the selection (hundreds of luckies ≈ thousands of chars,
	// toward PoGo's ~5000 cap). Ownership is pruned app-side instead (the
	// dimmed ✓ chip and the drop from the positives below), so the string
	// still shrinks as new luckies / hundos land in the have-lists. The
	// pruning is LINE-level, the same question the packs ask (see ownedLine
	// below): a lucky Bibor retires a curated Hornliu, unless the Bibor's
	// have-list scope says that copy did not finish the line.
	// cfg.friendCollectForced overrides that pruning per species: a forced
	// target stays in the string although the focus counts it as owned (the
	// lucky landed, the hundo hunt continues).
	// Focus: 'lucky' | 'hundo' | 'both'. 'both' means the user wants each
	// species as a lucky AND as a hundo — a target only counts as covered
	// (and drops from the string / prunes the packs) once BOTH goals are met.
	const friendCollectMode = ['hundo', 'both'].includes(cfg.friendCollectMode)
		? cfg.friendCollectMode
		: 'lucky';
	const friendCollectHundoSet = new Set((hundos || []).map(canonKey));
	// luckySet (canonKey'd luckies) already exists above for the lucky/hundo
	// intersection logic — reuse it here.
	//
	// Form-aware ownership: a target restricted to specific regional forms
	// (friendCollectDropForms) only counts as covered when the owned lucky's /
	// hundo's form annotation overlaps the forms the target still wants.
	// Unannotated ownership stays species-level (covers everything — exactly
	// today's behavior), so annotations opt IN to finer pruning and absence
	// changes nothing.
	//
	// Gender works the same way now that the have-lists carry it: a target
	// gender-locked to ♀ is NOT covered by a have-entry annotated ♂-only,
	// because that specimen can never become the thing the target is after (a
	// ♂ Wadribie never becomes Honweisel). An UNannotated have-entry still
	// counts as covered — same opt-in rule as forms — so this only ever
	// narrows coverage for users who clicked a badge. The two checks AND
	// together; neither can override the other.
	//
	// Un-searchable slots (Burmy cloaks, Sesokitz seasons, …) join on the same
	// terms, and close the last gap between the have-list chips and these ones:
	// the have-lists could already say "my lucky Burmy is the plant cloak", but
	// the curated wishlist then counted the whole species as done and stopped
	// asking friends for the other three. Now a target whose slots are only
	// partly owned stays on the ask — which is exactly what the automatic lucky
	// wishlist has always done (see invisibleSlotsIncomplete, where withholding
	// the `!+family` exclusion achieves the same thing by the only means a
	// filter string has). Opt-in as ever: an unannotated have-entry covers the
	// species as before, and dropping slots narrows what has to be owned.
	// Does one have-list (luckies or hundos) already satisfy a target? `ann`
	// carries that list's three annotation maps; `want` the target's own
	// restrictions. The three gates live in annotationCovers (refinements.jsx),
	// which the buddy spare carve-out reads too — same question, other
	// direction.
	const friendCollectGoalOwned = (canonName, ownedSpecies, ann, want) =>
		!!ownedSpecies && annotationCovers(canonName, ann, want);
	// Everything a target restricts itself to, derived once per species and
	// shared with the "target covered" notice (friendCollectWantsFor).
	const friendCollectWants = (canonName) => friendCollectWantsFor(cfg, canonName);
	// Which un-searchable slots the ACTIVE focus already holds — the chip marks
	// those, so a partly-collected Burmy reads as "these three are still open"
	// rather than four undifferentiated tags. In 'both' mode that is the
	// INTERSECTION of the two have-lists, because that is what coverage demands
	// there: a slot the lucky list holds but the hundo list does not is not done,
	// and marking it so would promise a hundo hunt was over before it started.
	// null for species with no slot axis, so the chip can tell "no axis" from
	// "axis, nothing owned".
	const friendCollectSlotsOwned = (canonName) => {
		if (!invisibleSlotsFor(canonName)) return null;
		const l = cfg.luckySlots?.[canonName] || [];
		const h = cfg.hundoSlots?.[canonName] || [];
		if (friendCollectMode === 'lucky') return l;
		if (friendCollectMode === 'hundo') return h;
		return l.filter((slot) => h.includes(slot));
	};
	// The two goals run through the same form/gender/slot gates — read on the
	// have-list member that actually fills the slot (lineOwnerCovers) — then
	// the focus decides how they combine.
	const friendCollectCoveredBy = (canonName, want, luckyOwner, hundoOwner) => {
		const w = want || friendCollectWants(canonName);
		const l = lineOwnerCovers(luckyOwner, luckyAnn, w);
		const h = lineOwnerCovers(hundoOwner, hundoAnn, w);
		if (friendCollectMode === 'lucky') return l;
		if (friendCollectMode === 'hundo') return h;
		return l && h;
	};
	// LINE-level ownership (lineSlotCovered), for the curated chips and the
	// suggested packs alike. A pack entry is a proxy for its evolution line —
	// that is what the collectible-base remap below makes it — and the only
	// reason a pack asks a friend for an Endivie is the lucky Meganie at the
	// end of that line, so once that Meganie is in the have-list the ask is
	// spent. The curated list used to keep an EXACT-species rule on top of that
	// ("a lucky Raichu must not cancel a curated Pikachu"), which meant a pack
	// entry switched rules the moment it was added: the pack flagged Hornliu
	// as covered by the lucky Bibor, the chip then insisted it was not. One
	// rule now feeds both surfaces, and the exception moved to where the fact
	// lives — the have-list scope on the Bibor itself ('exact' or 'upward',
	// see upwardReach) says whether that copy finished the line. The per-target
	// override (cfg.friendCollectForced) stays as the second way to keep an
	// explicit pick in the string.
	// Babies and coin-flip branches keep their own slots (see lineSlotCovered),
	// and a line with an un-searchable slot still unticked keeps being asked
	// for: the widening stops at the roots incompleteSlotsByRoot names, while
	// EXACT-species coverage there stays as it was.
	// Both have-lists are partitioned once here (buildOwnedLine), not once per
	// candidate — the packs ask this question for hundreds of species on every
	// rebuild — and the answer names the MEMBER that fills a slot
	// (lineCoverageOwner), because the form / gender / slot gates have to read
	// that member's annotations, not the target's: a Kanto-only lucky Vulpix
	// does not retire a Vulnona ask narrowed to Alola.
	const friendCollectLuckyLine = buildOwnedLine(luckies, cfg.luckySlots, cfg.luckyScope);
	const friendCollectHundoLine = buildOwnedLine(hundos, cfg.hundoSlots, cfg.hundoScope);
	// Have-list upkeep: every hundo / lucky in storage the lists do not
	// account for yet (missingHaveFinder). Read off the same two lines the
	// friend-collect gates use, so "missing" and "covered" never disagree.
	const missingHaves = {
		hundo: missingHaveFinder(hundos, friendCollectHundoLine, '4*', outputLocale),
		lucky: missingHaveFinder(luckies, friendCollectLuckyLine, kw.flag.lucky, outputLocale),
	};
	// One-off tools (src/one-off-filters.js). The custom collectibles count as
	// one special property; "not on the hundo list" is the same clause set the
	// upkeep finder above uses, so a family it calls covered is never a cap
	// target.
	const oneOffCollectibles = [
		...new Set((cfg.customCollectibles || []).map((sp) => speciesForOutput(sp, outputLocale)).filter(Boolean)),
	];
	const hundoGaps = missingHaveClauses(hundos, friendCollectHundoLine, outputLocale);
	const bottleCaps = [
		...silverCapFilters(kw, { collectibles: oneOffCollectibles, hundoGaps }).map((f) => ({
			key: `silver_${f.key}`,
			filter: f.clauses.join('&'),
		})),
		{ key: 'gold', filter: goldCapFilter(kw, { collectibles: oneOffCollectibles }).join('&') },
	];
	const rerollTrade = rerollTradeFilter(kw, { collectibles: oneOffCollectibles, keeps: rerollKeeps }).join('&');
	// Display-only mirror for the curated chips: the have-list member that fills
	// a target's line, when it isn't the target species itself — named in the
	// output locale so the dimmed chip says WHY it is done.
	const friendCollectLineOwner = (dex, line) => {
		const owner = lineCoverageOwner(dex, line);
		return owner && owner !== dex ? pokemonNameFor(String(owner), outputLocale) : null;
	};
	const friendCollectCovered = (canonName, want = null) => {
		const dex = resolveSpeciesInfo(canonName)?.dex;
		return friendCollectCoveredBy(
			canonName,
			want,
			lineCoverageOwner(dex, friendCollectLuckyLine),
			lineCoverageOwner(dex, friendCollectHundoLine),
		);
	};
	const friendCollectPackCovered = (canonName) => friendCollectCovered(canonName);
	// Coverage overrides: a curated species the user explicitly re-activated
	// even though the focus counts it as owned — the lucky Furfrou is in, but
	// the hundo hunt on it continues. Overrides keep the target in the string;
	// pack pruning is untouched (a forced species is curated, so packs skip it
	// via the curated set anyway).
	const friendCollectForcedSet = new Set((cfg.friendCollectForced || []).map(canonKey));
	const friendCollectTargets = (cfg.friendCollectSpecies || []).map((sp) => {
		const key = canonKey(sp);
		const want = friendCollectWants(key);
		return {
			species: sp,
			display: speciesForOutput(sp, outputLocale),
			ownedLucky: friendCollectGoalOwned(key, luckySet.has(key), luckyAnn, want),
			ownedHundo: friendCollectGoalOwned(key, friendCollectHundoSet.has(key), hundoAnn, want),
			owned: friendCollectCovered(key, want),
			// Family have-badges: the lucky/hundo elsewhere in this target's line
			// that fills its slot — named so the dimmed chip says WHY it is done.
			lineLucky: friendCollectLineOwner(resolveSpeciesInfo(key)?.dex, friendCollectLuckyLine),
			lineHundo: friendCollectLineOwner(resolveSpeciesInfo(key)?.dex, friendCollectHundoLine),
			forced: friendCollectForcedSet.has(key),
			gender: want.gender,
			keptForms: want.forms,
			keptSlots: want.slots,
			slotsOwned: friendCollectSlotsOwned(key),
		};
	});
	const friendCollectClauses = [];
	const friendCollectActive = friendCollectTargets.filter((tg) => !tg.owned || tg.forced);
	if (friendCollectActive.length > 0) {
		push(
			friendCollectClauses,
			friendCollectActive.map((tg) => tg.display).join(','),
			tFn('app.clause_why.friend_collect_targets'),
		);
		// Per-target refinement guards — the same scoped implication the buddy
		// filters use: `!<species>,<terms>` constrains only that species inside
		// the OR-union. One clause per dropped form, one per gender pick.
		//
		// Dropped SLOTS emit nothing, and can't: PoGo search has no keyword for
		// a Burmy cloak or a Sesokitz season. They have already done their work
		// upstream, in friendCollectGoalOwned — narrowing what must be owned
		// before the target leaves the string at all.
		for (const tg of friendCollectActive) {
			const key = canonKey(tg.species);
			if (tg.keptForms) {
				const catalog = regionalFormsFor(key) || [];
				const keptSet = new Set(tg.keptForms);
				for (const f of catalog.filter((x) => !keptSet.has(x.key))) {
					const terms = formDropTerms(f);
					if (!terms) continue;
					push(
						friendCollectClauses,
						`!${tg.display},${terms}`,
						tFn('app.clause_why.friend_collect_drop_form', {
							params: { species: capFirst(tg.display), region: formRegionLabel(f, tFn) },
						}),
					);
				}
			}
			if (tg.gender)
				push(
					friendCollectClauses,
					`!${tg.display},${kw.flag[tg.gender]}`,
					tFn(`app.clause_why.friend_collect_gender_${tg.gender}`, {
						params: { species: capFirst(tg.display) },
					}),
				);
		}
		pushFriendTradeGuards(friendCollectClauses);
	}
	const friendCollectWishlist = friendCollectClauses.map((c) => c.clause).join('&');
	// Guaranteed-lucky variant — lucky mode only (a hundo hunt gains nothing
	// from the age floor; IVs re-roll on every trade regardless of catch year).
	let friendCollectWishlistGuaranteed = friendCollectWishlist;
	if (friendCollectMode === 'lucky' && friendCollectWishlist && oldLuckyYear > 0) {
		const guaranteed = friendCollectClauses.slice();
		push(
			guaranteed,
			`${kw.numeric.year}-${oldLuckyYear}`,
			tFn('app.clause_why.friend_guaranteed_lucky', { params: { year: oldLuckyYear } }),
		);
		friendCollectWishlistGuaranteed = guaranteed.map((c) => c.clause).join('&');
	}

	// Suggested sets for the curated list. Candidates resolve to the storage
	// locale, then — unless the pack opts out via keepStages — collapse to
	// their COLLECTIBLE BASE (collectibleBaseDex: base of the line, or the
	// stage above a baby). Friends collect toward luckies/hundos, and only the
	// base can grow into the whole line — a meta-pack Greedent must arrive as
	// Skwovet, and then prune against an already-lucky Skwovet instead of
	// sneaking in beside it. Egg pools keep their stages: eggs hatch exactly
	// what they hatch, and a "hatch it for me" ask for Pichu can't be
	// fulfilled with a Pikachu filter. After the remap, drop what's already
	// curated or already owned in the current mode, so the "add" counts stay
	// honest. Untradeable mythicals AND special-trade-only species
	// (legendaries / Ultra Beasts) are skipped — these packs are strictly
	// regular-trade material. `display` mirrors `species` in the output
	// locale for the pack-preview chips in the editor.
	const friendCollectCuratedSet = new Set((cfg.friendCollectSpecies || []).map(canonKey));
	const friendCollectSuggestions = [];
	// timeLimited (event/egg packs): covered and curated species stay in the
	// pack, flagged via parallel `owned` / `curated` arrays, instead of pruning
	// it — a roster that owns or already hunts every spawn would otherwise
	// silently swallow an event pack, indistinguishable from "no event". Owned
	// entries queue behind the addable ones and curated ones last, so a cap
	// never costs an addable species its slot; curated entries are purely
	// informational (an Add never touches them — re-adding is a no-op union).
	// Evergreen/meta packs keep prune-to-vanish: consumed means done.
	// Every species any pack's pool holds, before pruning — the "missing"
	// packs below stay out of what another pack already asks for.
	const friendCollectPackPoolDex = new Set();
	const pushFriendCollectSuggestion = (kind, id, title, meta, inputs, { cap = Infinity, keepStages = false, timeLimited = false } = {}) => {
		const seen = new Set();
		const picked = [];
		const ownedQueue = [];
		const curatedQueue = [];
		for (const input of inputs || []) {
			const info = resolveSpeciesInfo(input);
			if (!info) continue;
			const dex = keepStages ? info.dex : collectibleBaseDex(info.dex);
			friendCollectPackPoolDex.add(dex);
			friendCollectPackPoolDex.add(collectibleBaseDex(info.dex));
			if (UNTRADEABLE_MYTHICAL_DEX.has(dex)) continue;
			if (SPECIAL_TRADE_DEX.has(dex)) continue;
			const stored = pokemonNameFor(String(dex));
			if (!stored || seen.has(stored)) continue;
			seen.add(stored);
			const curated = friendCollectCuratedSet.has(stored);
			const covered = !curated && friendCollectPackCovered(stored);
			if ((curated || covered) && !timeLimited) continue;
			const entry = { stored, disp: pokemonNameFor(String(dex), outputLocale) || stored, covered, curated };
			if (curated) curatedQueue.push(entry);
			else if (covered) ownedQueue.push(entry);
			else {
				picked.push(entry);
				if (picked.length >= cap) break;
			}
		}
		for (const entry of [...ownedQueue, ...curatedQueue]) {
			if (picked.length >= cap) break;
			picked.push(entry);
		}
		if (picked.length === 0) return;
		const suggestion = {
			kind,
			id,
			title,
			...meta,
			species: picked.map((e) => e.stored),
			display: picked.map((e) => e.disp),
		};
		if (timeLimited) {
			suggestion.owned = picked.map((e) => e.covered);
			suggestion.curated = picked.map((e) => e.curated);
		}
		friendCollectSuggestions.push(suggestion);
	};
	// Event spawns — running or upcoming events only; one suggestion per event
	// so the set can be refreshed for the latest event as feeds update.
	const friendCollectNowMs = Date.now();
	for (const ev of EVENTS.events || []) {
		const endMs = Date.parse(ev.end);
		if (Number.isFinite(endMs) && endMs < friendCollectNowMs) continue;
		pushFriendCollectSuggestion(
			'event',
			ev.id,
			ev.title,
			{ start: ev.start, end: ev.end },
			eventCatchDex(ev).map(String),
			{ timeLimited: true },
		);
	}
	// Egg pools — Season pools run for months, event pools for days; hatched
	// Pokémon trade fine, so "hatch it for me" is a legit friend-collect ask.
	// Deliberately NOT part of the rare-set gate below: a Season pool is
	// near-always live and would otherwise permanently suppress the rare set,
	// which exists to cover WILD-spawn lulls.
	// keepStages: eggs hatch exactly what they hatch — babies included — so
	// the collectible-base remap must not touch these pools.
	for (const pool of EVENTS.eggPools || []) {
		const endMs = Date.parse(pool.end);
		if (Number.isFinite(endMs) && endMs < friendCollectNowMs) continue;
		pushFriendCollectSuggestion(
			'eggs',
			pool.id,
			pool.title,
			{ start: pool.start, end: pool.end },
			(pool.eggDex || []).map(String),
			{ cap: 25, keepStages: true, timeLimited: true },
		);
	}
	// Evergreen packs — always on offer (no event gate: they shrink as they're
	// consumed and re-fill as the feeds drift). All pools are data-derived:
	// trade-evo lines are the fixed game mechanic, everything else comes from
	// the synced snapshots.
	//
	// Trade evolutions: the family bases — the trade discount sticks to the
	// traded mon through every later evolution, so a traded base finishes
	// Machamp/Gengar/Alakazam & co. with the 0-candy final step intact. (Mids
	// like Machoke would collapse to the base in the remap anyway.)
	pushFriendCollectSuggestion(
		'tradeevo',
		'trade-evos',
		null,
		{ hintKey: 'app.filter.friend_collect_hint_tradeevo' },
		Object.values(TRADE_EVO_FAMILIES).map((f) => String(f.baseDex)),
	);
	// Candy-heavy lines (evolution-costs feed): 400-single-jump and
	// high-cumulative chains — every traded copy is transfer+trade candy
	// toward an expensive evolution.
	pushFriendCollectSuggestion(
		'candy',
		'candy-heavy',
		null,
		{ hintKey: 'app.filter.friend_collect_hint_candy' },
		EVOLUTION_COSTS.candyHeavy || [],
		{ cap: 25 },
	);
	// Power lines (species-meta feed): pseudo-legendary-style strong 3-stage
	// lines — rare spawns whose finals carry raids and Master League.
	pushFriendCollectSuggestion(
		'powerlines',
		'power-lines',
		null,
		{ hintKey: 'app.filter.friend_collect_hint_powerlines' },
		(SPECIES_META.powerLineDex || []).map(String),
		{ cap: 25 },
	);
	// Starter bases (species-meta feed): Community-Day royalty — their
	// exclusive-move finals are prime regular trades.
	pushFriendCollectSuggestion(
		'starters',
		'starters',
		null,
		{ hintKey: 'app.filter.friend_collect_hint_starters' },
		(SPECIES_META.starterDex || []).map(String),
	);
	// Mega-capable species (species-meta feed, derived from the game master's
	// own temporary-evolution data): everything that can Mega Evolve. Mega
	// Energy is per-species and a Mega is only worth building on a good copy,
	// so spare copies from friends are exactly the supply this needs. The pool
	// updates itself — a Mega released upstream joins this pack on the next
	// species-meta sync, no code change. Uncapped: "all the ones that can
	// mega" is the whole point, and the preview toggles handle the rest.
	// The collectible-base remap runs as everywhere else, so the pack asks for
	// the Charmander that becomes a Mega Charizard, not the Charizard itself.
	pushFriendCollectSuggestion(
		'mega',
		'mega-evos',
		null,
		{ hintKey: 'app.filter.friend_collect_hint_mega' },
		(SPECIES_META.megaDex || []).map(String),
	);
	// Valuable keepers — the user's raid-meta roster (score-sorted, so the cap
	// keeps the strongest) and the current PvP league metas, split per league
	// because the lucky-trade IV floor cuts opposite ways in each (see hints).
	pushFriendCollectSuggestion(
		'raids',
		'meta-raids',
		null,
		{ hintKey: 'app.filter.friend_collect_hint_raids' },
		cfg.topAttackers || [],
		{ cap: 25 },
	);
	pushFriendCollectSuggestion(
		'pvp-great',
		'meta-pvp-great',
		null,
		{ hintKey: 'app.filter.friend_collect_hint_gl', warn: true },
		(PVP_RANKINGS.leagues?.great?.species || []).map((s) => String(s.dex)),
		{ cap: 25 },
	);
	pushFriendCollectSuggestion(
		'pvp-ultra',
		'meta-pvp-ultra',
		null,
		{ hintKey: 'app.filter.friend_collect_hint_ul' },
		(PVP_RANKINGS.leagues?.ultra?.species || []).map((s) => String(s.dex)),
		{ cap: 25 },
	);
	// Missing luckies / hundos: the long tail no pack above suggests, picked by
	// src/missing-pack.js. One per goal the focus covers. The pool is every
	// released regular-trade collectible base; "missing" is the same
	// line-level question the packs and chips ask, on that goal's list alone.
	const friendCollectReleased = new Set(SPECIES_META.releasedDex || []);
	const friendCollectBasePool = [
		...new Set(
			[...friendCollectReleased]
				.map((d) => collectibleBaseDex(d))
				.filter(
					(d) =>
						friendCollectReleased.has(d) &&
						!UNTRADEABLE_MYTHICAL_DEX.has(d) &&
						!SPECIAL_TRADE_DEX.has(d) &&
						pokemonNameFor(String(d)),
				),
		),
	].sort((a, b) => a - b);
	const friendCollectCuratedDex = (cfg.friendCollectSpecies || [])
		.map((sp) => resolveSpeciesInfo(sp)?.dex)
		.filter(Boolean);
	const missingGoals = [
		{ goal: 'lucky', line: friendCollectLuckyLine, ann: luckyAnn },
		{ goal: 'hundo', line: friendCollectHundoLine, ann: hundoAnn },
	].filter(({ goal }) => friendCollectMode === goal || friendCollectMode === 'both');
	for (const { goal, line, ann } of missingGoals) {
		const missingDex = friendCollectBasePool.filter((dex) => {
			const stored = pokemonNameFor(String(dex));
			return !lineOwnerCovers(lineCoverageOwner(dex, line), ann, friendCollectWants(stored));
		});
		const picks = pickMissingPack({
			missingDex,
			otherPackDex: friendCollectPackPoolDex,
			curatedDex: friendCollectCuratedDex,
			kmByDex: SPECIES_META.buddyKmByDex || {},
		});
		if (picks.length === 0) continue;
		friendCollectSuggestions.push({
			kind: `missing-${goal}`,
			id: `missing-${goal}`,
			title: null,
			hintKey: `app.filter.friend_collect_hint_missing_${goal}`,
			species: picks.map((d) => pokemonNameFor(String(d))),
			display: picks.map((d) => pokemonNameFor(String(d), outputLocale) || pokemonNameFor(String(d))),
		});
	}

	// ── AUX FILTERS — task-oriented pro tools, paste these into the search
	//    box to *find* candidates (positive search filters, not the inverted
	//    trash style). Grouped by game aspect: shadows / evos / trades.

	// -- SHADOW · cheap purify --------------------------------------------
	// Common-rarity shadows for level-up-task fodder. Cost on purify scales
	// with species rarity, not IV — so we filter by 1km-buddy-walk (the
	// common pool: Pidgey, Magikarp, Eevee line, ...). 1km walks naturally
	// exclude legendaries / mythicals / pseudo-legendaries (5km+).
	//
	// Investment gate: `@frustration` (positive) — only match shadows that
	// STILL have the default Frustration charged move. A shadow whose
	// Frustration was Charge-TM'd off (during a Rocket take-over) is a real
	// TM investment; purifying it loses the move and the +20% atk boost.
	// `!@special` would NOT catch this case: a TM'd shadow with no other
	// legacy (e.g. Tyranitar with Crunch+Stone Edge) has no @special flag
	// and would slip through. `@frustration` is the surgical positive gate.
	const shadowCheapClauses = [];
	push(shadowCheapClauses, kw.flag.shadow, tFn('app.clause_why.shadow_cheap_pool'));
	push(shadowCheapClauses, `${kw.numeric.candy_km}1`, tFn('app.clause_why.shadow_cheap_common'));
	push(shadowCheapClauses, `!${kw.flag.shiny}`, tFn('app.clause_why.shinies_protected'));
	push(
		shadowCheapClauses,
		`@${kw.flag.frustration}`,
		tFn('app.clause_why.frustration_unmoved', { params: { move: kw.flag.frustration } }),
	);
	push(shadowCheapClauses, `!${kw.flag.favorite}`, tFn('app.clause_why.favorites'));
	push(shadowCheapClauses, '!#', tFn('app.clause_why.tags_protected_short'));
	if (cfg.protectNundos) {
		push(
			shadowCheapClauses,
			`1-4${kw.iv.atk},1-4${kw.iv.def},1-4${kw.iv.hp}`,
			tFn('app.clause_why.protect_nundos_shadow'),
		);
	}
	const shadowCheap = shadowCheapClauses.map((c) => c.clause).join('&');

	// -- SHADOW · safe purify (mass purify, keep raid attackers) ---------
	// Excludes legendaries / mythicals / UBs / 4★ / shinies / costumes,
	// plus a user-curated list of top raid-attacker species
	// (`shadowKeeperSpecies`) family-wide via `+`.
	//
	// Investment gate: `@frustration` (same reasoning as shadowCheap above)
	// — only purify shadows still in default state. A Charge-TM'd shadow
	// is an investment; purifying it loses the TM and the +20% boost.
	const shadowSafeClauses = [];
	push(shadowSafeClauses, kw.flag.shadow, tFn('app.clause_why.shadow_safe_pool'));
	push(shadowSafeClauses, `!${kw.flag.legendary}`, tFn('app.clause_why.legendaries'));
	push(shadowSafeClauses, `!${kw.flag.mythical}`, tFn('app.clause_why.mythicals_short'));
	push(shadowSafeClauses, `!${kw.flag.ultra_beast}`, tFn('app.clause_why.ultra_beasts'));
	push(shadowSafeClauses, '!4*', tFn('app.clause_why.never_4star'));
	push(shadowSafeClauses, `!${kw.flag.shiny}`, tFn('app.clause_why.shinies_protected'));
	push(shadowSafeClauses, `!${kw.flag.costume}`, tFn('app.clause_why.costumes'));
	push(
		shadowSafeClauses,
		`@${kw.flag.frustration}`,
		tFn('app.clause_why.frustration_unmoved', { params: { move: kw.flag.frustration } }),
	);
	push(shadowSafeClauses, `!${kw.flag.favorite}`, tFn('app.clause_why.favorites'));
	push(shadowSafeClauses, '!#', tFn('app.clause_why.tags_protected_short'));
	for (const sp of keeperResolved) {
		push(shadowSafeClauses, `!+${sp}`, tFn('app.clause_why.shadow_keeper_species', { params: { species: sp } }));
	}
	if (cfg.protectNundos) {
		push(
			shadowSafeClauses,
			`1-4${kw.iv.atk},1-4${kw.iv.def},1-4${kw.iv.hp}`,
			tFn('app.clause_why.protect_nundos_shadow'),
		);
	}
	const shadowSafe = shadowSafeClauses.map((c) => c.clause).join('&');

	// -- SHADOW · TM Frustration (take-over event) ------------------------
	// During take-over events, Charge TM removes Frustration. Surface the
	// shadows worth saving the TMs for: keeper-species attackers + anything
	// the user manually tagged for removal.
	const removeTag = (cfg.removeFrustrationTagName || '').trim();
	const keeperFamilyTerms = keeperResolved.map((sp) => `+${sp}`);
	const tagTerm = removeTag ? `#${removeTag}` : null;
	const includePool = [...keeperFamilyTerms, tagTerm].filter(Boolean).join(',');
	const shadowFrustrationClauses = [];
	if (includePool && kw.flag.frustration) {
		push(shadowFrustrationClauses, kw.flag.shadow, tFn('app.clause_why.shadow_only'));
		push(
			shadowFrustrationClauses,
			`@${kw.flag.frustration}`,
			tFn('app.clause_why.frustration_move', { params: { move: kw.flag.frustration } }),
		);
		push(
			shadowFrustrationClauses,
			includePool,
			removeTag
				? tFn('app.clause_why.frustration_pool_with_tag', { params: { tag: removeTag } })
				: tFn('app.clause_why.frustration_pool_keepers_only'),
		);
	}
	const shadowFrustration = shadowFrustrationClauses.map((c) => c.clause).join('&');

	// -- SHADOW · purify-to-hundo candidates ------------------------------
	// PoGo's appraisal search is bucket-based: bucket 3 = IV 11-14, bucket
	// 4 = IV 15. `3-4{atk}&3-4{def}&3-4{hp}` matches IV ≥11 in every stat.
	// Purify adds +2 (capped at 15), so IV 13/14/15 → 15 (hundo) but IV
	// 11/12 → 13/14 (NOT hundo). This is therefore a *candidate* set —
	// review each match before purifying, since PoGo's bucket syntax can't
	// isolate IV ≥13. Excludes already-4★ shadows.
	//
	// Investment gate: `@frustration` — a high-IV shadow whose Frustration
	// was Charge-TM'd off is doubly valuable (TM investment + Shadow boost).
	// Purifying it would lose both. Only surface default-state shadows.
	const shadowHundoClauses = [];
	push(shadowHundoClauses, kw.flag.shadow, tFn('app.clause_why.shadow_only'));
	push(
		shadowHundoClauses,
		`@${kw.flag.frustration}`,
		tFn('app.clause_why.frustration_unmoved', { params: { move: kw.flag.frustration } }),
	);
	push(shadowHundoClauses, `3-4${kw.iv.atk}`, tFn('app.clause_why.iv_bucket_high_atk'));
	push(shadowHundoClauses, `3-4${kw.iv.def}`, tFn('app.clause_why.iv_bucket_high_def'));
	push(shadowHundoClauses, `3-4${kw.iv.hp}`, tFn('app.clause_why.iv_bucket_high_hp'));
	push(shadowHundoClauses, '!4*', tFn('app.clause_why.exclude_already_4star'));
	const shadowHundoCandidates = shadowHundoClauses.map((c) => c.clause).join('&');

	// -- EVOSWAP · candy-heavy / item-gated trade-buddy candidates ---------
	// Surfaces shadows of species worth coordinating with a trade buddy:
	// each player evolves+purifies *one* expensive species, then special-
	// trades the result. Candy-heavy = chains with a 400-jump or cumulative
	// ≥150 candy (Magikarp, Wailmer, Swablu, Larvesta, Noibat, Stufful,
	// Wimpod, Meltan, Toxel, Sinistea, Snom, Poltchageist, Roggenrola,
	// Timburr, Karrablast, Shelmet, Phantump, Pumpkaboo, Type:Null, Poipole,
	// Kubfu, Mankey, Teddiursa, Pawniard, Applin). Item-gated = chains
	// requiring Sinnoh/Unova/Sun Stone, King's Rock, Metal Coat, Dragon
	// Scale, Up-Grade, an Apple variant, or any of the four lure modules.
	// Whole-family inclusion via +species so an already-evolved trash Crypto
	// Garados surfaces too (offer to buddy as their purified-dex pickup).
	// !traded covers !lucky (lucky requires trade by definition).
	const evoSwapBaseClauses = (familyList, poolWhyKey) => {
		const clauses = [];
		// Shadow OR purified — both states are valid swap material. A user who
		// already evolved+purified a candidate themselves still wants to find
		// the resulting (now-purified) mon to ship to their buddy.
		push(clauses, `${kw.flag.shadow},${kw.flag.purified}`, tFn('app.clause_why.shadow_or_purified'));
		if (familyList.length > 0) {
			push(clauses, familyList.map((sp) => `+${sp}`).join(','), tFn(poolWhyKey));
		}
		push(clauses, `!${kw.flag.traded}`, tFn('app.clause_why.evo_swap_not_traded'));
		push(clauses, '!4*', tFn('app.clause_why.never_4star'));
		push(clauses, `!${kw.flag.shiny}`, tFn('app.clause_why.shinies_protected'));
		push(clauses, `!${kw.flag.favorite}`, tFn('app.clause_why.favorites'));
		push(clauses, '!#', tFn('app.clause_why.tags_protected_short'));
		return clauses;
	};
	const evoSwapCandyClauses =
		evoCandyList.length > 0 ? evoSwapBaseClauses(evoCandyList, 'app.clause_why.evo_swap_candy_pool') : [];
	const evoSwapCandy = evoSwapCandyClauses.map((c) => c.clause).join('&');
	const evoSwapItemClauses =
		evoItemList.length > 0 ? evoSwapBaseClauses(evoItemList, 'app.clause_why.evo_swap_item_pool') : [];
	const evoSwapItem = evoSwapItemClauses.map((c) => c.clause).join('&');

	// -- EVOS · cheap full-evolve -----------------------------------------
	// Two paths combined via distribution to CNF (see Algebra chapter §8):
	//   cheap = (early ∪ TE_basics) ∩ (early ∪ traded) ∩ (modifiers)
	// `early` = low-candy XP lines; `TE_basics` = pre-final members of every
	// trade-evo family (drop the final form — Alakazam/Machamp/etc. — since
	// it doesn't evolve further). Resolved to locale-specific species names
	// so the filter reads naturally in the user's PoGo client.
	const dexToName = (d) => pokemonNameFor(String(d), outputLocale)?.toLowerCase();
	const earlyDexes = [10, 13, 16, 265, 293, 519];
	const teBasicsDexes = Object.values(TRADE_EVO_FAMILIES).flatMap((f) => f.memberDex.slice(0, -1));
	const earlyList = earlyDexes.map(dexToName).filter(Boolean).join(',');
	const teBasicsList = [...earlyDexes, ...teBasicsDexes].map(dexToName).filter(Boolean).join(',');
	const cheapEvolveClauses = [];
	push(cheapEvolveClauses, teBasicsList, tFn('app.clause_why.cheap_evolve_either'));
	push(cheapEvolveClauses, `${earlyList},${kw.flag.traded}`, tFn('app.clause_why.cheap_evolve_traded_path'));
	push(cheapEvolveClauses, '0*,1*,2*', tFn('app.clause_why.cheap_evolve_low_iv'));
	push(cheapEvolveClauses, `!${kw.flag.shiny}`, tFn('app.clause_why.shinies_protected'));
	push(cheapEvolveClauses, `!${kw.flag.costume}`, tFn('app.clause_why.costumes_trade'));
	push(
		cheapEvolveClauses,
		`!@${kw.flag.special_move},@${kw.flag.return},@${kw.flag.frustration}`,
		tFn('app.clause_why.legacy_moves'),
	);
	if (cfg.protectLuckyEligible && cfg.luckyEligibleYear && cfg.luckyEligibleYear > 0)
		push(
			cheapEvolveClauses,
			`${kw.numeric.year}${cfg.luckyEligibleYear}-,${kw.flag.traded}`,
			tFn('app.clause_why.lucky_eligible', { params: { year: cfg.luckyEligibleYear } }),
		);
	push(cheapEvolveClauses, '!#', tFn('app.clause_why.tags_protected_short'));
	const cheapEvolve = cheapEvolveClauses.map((c) => c.clause).join('&');

	// -- EVOS · Pokédex++ — pure new-dex pushes ---------------------------
	// Anything that can evolve into a new dex entry and is candy-evolvable
	// right now. Excludes evolve-quest species (those need quest completion,
	// not just candy — surfacing them is misleading for a "ready to evolve"
	// pile).
	const dexPlusClauses = [];
	push(dexPlusClauses, kw.flag.evolvable, tFn('app.clause_why.dex_plus_evolvable'));
	push(dexPlusClauses, kw.flag.new_evo, tFn('app.clause_why.dex_plus_new_evo'));
	push(dexPlusClauses, `!${kw.flag.evolve_quest}`, tFn('app.clause_why.dex_plus_skip_quest'));
	const dexPlus = dexPlusClauses.map((c) => c.clause).join('&');

	// -- MEGAS · mega-evolve candidates -----------------------------------
	// User's pattern: mega-eligible Pokémon that have either prior mega
	// history (mega1-2, cheaper subsequent mega cost) OR are new evolutions
	// (filling the medal/dex). Skips already-mega3 entries (already maxed).
	const megaEvolveClauses = [];
	push(megaEvolveClauses, kw.flag.mega_evolve, tFn('app.clause_why.mega_eligible'));
	push(megaEvolveClauses, `${kw.flag.mega}1-2,${kw.flag.new_evo}`, tFn('app.clause_why.mega_progress_or_new'));
	const megaEvolve = megaEvolveClauses.map((c) => c.clause).join('&');

	// -- TRADES · Pilot 1000+ stash --------------------------------------
	// Extreme-distance catches not yet traded. The regular trade filter
	// covers ≥100km; this one is the ≥1000km deep stash.
	const pilotLongClauses = [];
	push(pilotLongClauses, `${kw.numeric.distance}1000-`, tFn('app.clause_why.pilot_1000'));
	push(pilotLongClauses, `!${kw.flag.traded}`, tFn('app.clause_why.not_yet_traded'));
	push(pilotLongClauses, '!4*', tFn('app.clause_why.never_4star'));
	push(pilotLongClauses, `!${kw.flag.legendary}`, tFn('app.clause_why.legendaries'));
	push(pilotLongClauses, `!${kw.flag.mythical}`, tFn('app.clause_why.mythicals_short'));
	push(pilotLongClauses, `!${kw.flag.shiny}`, tFn('app.clause_why.shinies_protected'));
	const pilotLong = pilotLongClauses.map((c) => c.clause).join('&');

	// -- RAIDS / MAX BATTLES · per-boss counter filters ------------------
	// Each boss yields one filter: defenders that resist the boss's STAB
	// ANDed with attackers that carry a super-effective move type. The
	// `@<type>` syntax matches Pokémon with a move of that type — distinct
	// from `@<move-name>`. No IV gate — raid DPS is dominated by level +
	// moveset, so an IV cut would hide already-built workhorses.
	// Per-slot SE-move clauses. PoGo's `@1`/`@2`/`@3` prefixes target the
	// fast / first-charge / second-charge move slots respectively. `,` binds
	// tighter than `&` so we can drop the parens — the join order is what
	// matters. Result e.g. `@1ground,@1poison & @2ground,@2poison,@3ground,@3poison`
	// = "fast move is one of [ground/poison] AND at least one charge move
	// (slot 2 or 3) is one of [ground/poison]".
	const fastMoveClause = (typeKws) => typeKws.map((t) => `@1${t}`).join(',');
	const chargeMoveClause = (typeKws) => [...typeKws.map((t) => `@2${t}`), ...typeKws.map((t) => `@3${t}`)].join(',');
	// `,` binds tighter than `&`, so prepending the personal-attacker list to
	// a clause makes it an OR-allowlist alongside the existing terms.
	const prependList = (list, clause) => (list.length > 0 ? `${list.join(',')},${clause}` : clause);
	const withAllowlist = (c) => prependList(topAttackersList, c);
	const withMaxAllowlist = (c) => prependList(topMaxAttackersList, c);

	// `!<TYPE` matches "not weak to TYPE attacks" — De Morgan'd into one
	// `&`-joined clause per boss-STAB type so an attacker can't sneak through
	// the allowlist with a chassis that takes SE from what the boss throws.
	// Returns "" when bossTypes is empty so callers can skip the push().
	const weaknessGuard = (bossTypes) =>
		(bossTypes || [])
			.map((t) => kw.type[t])
			.filter(Boolean)
			.map((t) => `!<${t}`)
			.join('&');
	const unionTypesOf = (pokemons) => {
		const set = new Set();
		for (const p of pokemons || []) for (const t of p.types || []) set.add(t);
		return [...set];
	};

	// Lenient fallback pool for the Rocket counter boxes. The strict builders
	// AND a super-effective FAST move with a super-effective CHARGE move; for a
	// single-seMoveType trainer that collapses to the ~6 species carrying that
	// type on both slots. This relaxes it to "an SE move in ANY slot OR a
	// high-CP bulky pick", still gated by the SAME lineup weakness guard so
	// nothing surfaced loses the matchup. Rendered as a second FilterBox when
	// cfg.rocketLenientCounters is on. `,` binds tighter than `&`, so the move
	// tokens + CP floor form one OR group, then each `!<type` is ANDed.
	const ROCKET_LENIENT_CP_FLOOR = 3500; // user-chosen "WP over 3500" escape hatch
	const buildLenientCounters = (seMoveList, lineupTypes) => {
		const clauses = [];
		const pool = [
			fastMoveClause(seMoveList),
			chargeMoveClause(seMoveList),
			`${kw.numeric.cp}${ROCKET_LENIENT_CP_FLOOR}-`,
		].join(',');
		push(clauses, pool, tFn('app.clause_why.rocket_lenient_pool'));
		const wGuard = weaknessGuard(lineupTypes);
		if (wGuard) push(clauses, wGuard, tFn('app.clause_why.rocket_not_weak_to_lineup'));
		return { clause: clauses.map((c) => c.clause).join('&'), clauses };
	};

	// ScrapedDuck stores Pokémon names in EN ("Persian", "Kangaskhan"), in its
	// Rocket lineups and in the event titles the raid and Max Battle event
	// bosses are named from; the teaser/hint render layer surfaces these
	// directly. Resolve to the user's outputLocale via the existing species
	// dictionary so a DE user sees "Snobilikat, Kangama" instead of "Persian,
	// Kangaskhan". Falls back to the EN name if the dictionary doesn't have
	// the entry. Capitalized for display (resolveSpecies returns lowercase per
	// the filter convention).
	// Regional forms arrive as "Alolan Vulpix"; they render as the localized
	// base name plus the region label, "Vulpix (Alola)", the parenthetical
	// style formRegionLabel uses. The label is part of the NAME, so it comes
	// from the output locale's bundle, not tFn (the UI locale) — otherwise an
	// English UI with Japanese output renders "ロコン (Alola)".
	const outputMessage = (key, params) => lookupMessage(LOCALES[outputLocale]?.messages ?? {}, key, outputLocale, params);
	const outputRegionLabel = (region) => outputMessage(`app.buddy_targets.form_region.${region}`) ?? region;
	const localizePokemonName = (name) => {
		const hit = resolveRegionalSpecies(name, outputLocale);
		if (!hit?.name) return name;
		const base = hit.name.charAt(0).toUpperCase() + hit.name.slice(1);
		return hit.region ? `${base} (${outputRegionLabel(hit.region)})` : base;
	};

	// A boss's display name: lily-dex-api's own for its standing tiers, else
	// the EN name through the species dictionary. Event bosses carry only an EN
	// name, and lily-dex-api has no zh-TW or hi one.
	const bossName = (boss) => boss.names?.[outputLocale] || localizePokemonName(boss.names?.en) || boss.id;
	// An event boss is named by its species, so an event listing Paldean
	// Tauros's three breeds would read "Tauros" three times. Its form enum says
	// which battle each one is (TAUROS_PALDEA_BLAZE), and a regional one is
	// named the way localizePokemonName names "Alolan Vulpix": "Marowak
	// (Alola)". A breed joins its region inside the same brackets, in the output
	// locale's list punctuation ("Tauros (Paldea, Blaze)", "パルデア、ブレイズ"),
	// rather than nesting formRegionLabel's "Paldea (Blaze)" in a second pair.
	// A suffix regionForForm does not know is read by its head, so
	// DARMANITAN_GALARIAN_ZEN is still Galar. The species' default form, a
	// forme that is no region (LANDORUS_INCARNATE, GIRATINA_ORIGIN), an axis
	// form and a Mega (form null) keep the bare name.
	// Standing bosses never come through here: lily-dex-api's names already
	// carry the region ("Alola-Knogga"), and so does the EN name the dictionary
	// fallback reads ("Alolan Marowak").
	const eventBossName = (boss) => {
		const name = bossName(boss);
		const prefix = `${boss.id}_`;
		if (typeof boss.form !== 'string' || !boss.form.startsWith(prefix)) return name;
		const suffix = boss.form.slice(prefix.length);
		const isRegion = (form) => form?.region && form.region !== 'base';
		const form = [regionForForm(suffix), regionForForm(suffix.split('_')[0])].find(isRegion);
		if (!form) return name;
		const outputT = (key, params) => outputMessage(key, params) ?? key;
		const label = form.variant
			? outputT('app.filter.boss_form_variant', {
					region: outputT(`app.buddy_targets.form_region.${form.region}`),
					variant: outputT(`app.buddy_targets.form_variant.${form.variant}`),
				})
			: formRegionLabel(form, outputT);
		return `${name} (${label})`;
	};
	const buildBossEntry = (boss, { requiresDynamax = false, name = bossName(boss) } = {}) => {
		const resistorList = (boss.resistorTypes || []).map((t) => kw.type[t]).filter(Boolean);
		const seMoveList = (boss.seMoveTypes || []).map((t) => kw.type[t]).filter(Boolean);
		if (resistorList.length === 0 || seMoveList.length === 0) {
			return {
				id: boss.id,
				name,
				names: boss.names || {},
				types: boss.types || [],
				seMoveTypes: boss.seMoveTypes || [],
				clause: '',
				clauses: [],
				skipped: true,
			};
		}
		// Per-context allowlist — different rosters for raids vs Max Battles.
		// Rocket builders use `withAllowlist` directly on their resistor clause
		// (same soft-bypass shape as raids).
		const wrap = requiresDynamax ? withMaxAllowlist : withAllowlist;
		const clauses = [];
		// Resistor-type allowlist is *soft* (top attackers bypass) so picks like
		// Machamp/Lucario surface even though Fighting/Steel aren't resistant
		// typings vs e.g. Steel bosses. The SE-move clauses are *hard* (no wrap)
		// — without them, top attackers like Mewtwo (psychic) get OR-allowed
		// into a Steel-boss filter where their STAB is fully resisted.
		push(clauses, wrap(resistorList.join(',')), tFn('app.clause_why.raid_resistor_types'));
		push(clauses, fastMoveClause(seMoveList), tFn('app.clause_why.raid_se_fast'));
		push(clauses, chargeMoveClause(seMoveList), tFn('app.clause_why.raid_se_charge'));
		// Max battles only let you bring Dynamax-capable Pokémon, so narrow to
		// species that have at least one Max move unlocked. PoGo's keyword is
		// `<dynamax-move>1-` — locale-aware via kw.flag.dynamax_move.
		if (requiresDynamax && kw.flag.dynamax_move) {
			push(clauses, `${kw.flag.dynamax_move}1-`, tFn('app.clause_why.max_battle_dynamax_only'));
		}
		if (cfg.raidRequireSecondMove) {
			push(clauses, `!@${kw.flag.three_move}`, tFn('app.clause_why.raid_second_move'));
		}
		// Boss-STAB weakness guardrail — applies to allowlisted top attackers
		// too (a Mewtwo shouldn't be raid-recommended into a fairy boss).
		const wGuard = weaknessGuard(boss.types);
		if (wGuard) push(clauses, wGuard, tFn('app.clause_why.raid_not_weak_to_boss'));
		return {
			id: boss.id,
			name,
			// What src/raid-plan.js reads for the Mega and buddy line under the
			// counter filter.
			names: boss.names || {},
			types: boss.types || [],
			seMoveTypes: boss.seMoveTypes || [],
			clause: clauses.map((c) => c.clause).join('&'),
			clauses,
			skipped: false,
		};
	};
	// One box per battle the player prepares differently. A list can hold a
	// species several times: Deoxys stood in 5-star raids as its Normal, Attack,
	// Defense and Speed formes, all Psychic. Those built four boxes with the
	// same species, the same label and the same string. Entries that agree on
	// all three are one box, the first one's. Formes that differ in anything a
	// reader can see stay apart: Tauros's breeds by their types, an event's
	// regional forms by their label, Mega Charizard X and Y by their name.
	// The snapshot keeps every boss: the fetcher dedupes events by form.
	const foldSameBoxes = (entries) => {
		const seen = new Set();
		return entries.filter((e) => {
			const box = JSON.stringify([e.id, e.name, e.clause]);
			if (seen.has(box)) return false;
			seen.add(box);
			return true;
		});
	};
	const buildBossTiers = (tieredBosses, opts) => {
		const out = {};
		for (const [tier, list] of Object.entries(tieredBosses || {})) {
			out[tier] = foldSameBoxes(list.map((b) => buildBossEntry(b, opts)));
		}
		return out;
	};
	const raidFilters = buildBossTiers(raidBosses.raids);
	const maxBattleFilters = buildBossTiers(raidBosses.maxBattles, { requiresDynamax: true });
	const raidBossesFetchedAt = raidBosses.fetchedAt || null;

	// Event raids — short-window bosses (Raid Day / Raid Hour / etc.) sourced
	// from ScrapedDuck's events feed. Each entry carries its own start/end
	// window plus a parallel boss list with the same shape as the standing
	// tiers, so the UI can reuse FilterBox for each derived counter.
	const eventBossGroup = (event, opts) => ({
		eventID: event.eventID,
		name: event.name,
		eventType: event.eventType,
		start: event.start,
		end: event.end,
		bosses: foldSameBoxes((event.bosses || []).map((b) => buildBossEntry(b, { ...opts, name: eventBossName(b) }))),
	});
	const eventRaidFilters = (raidBosses.eventRaids || []).map((event) => ({
		...eventBossGroup(event),
		isShadow: !!event.isShadow,
		isMega: !!event.isMega,
	}));
	// Event Max Battles: Max Mondays and Max Battle Days from the same feed,
	// built like the standing Max Battle tiers. lily-dex-api's standing list
	// has been empty since 2026-06-11, so these are what the Max Battle panel
	// has to show.
	const eventMaxBattleFilters = (raidBosses.eventMaxBattles || []).map((event) =>
		eventBossGroup(event, { requiresDynamax: true }),
	);

	// -- EVENT WILD SPAWNS · per-event curation workflow -----------------
	// Each event's spawn species render as family-expanded names (+taubsi,
	// +habitak,…) and become a comma-OR clause that intersects the user's
	// collection: the head of a pile like every other (see buildPile), with the
	// ladder of docs/pile-purposes.md as its ① steps.
	const eventsFetchedAt = EVENTS.fetchedAt || null;

	// -- MEGA BOOST · which Mega to have active for a spawn pool ---------
	// Ranks every released Mega/Primal form by how many of the pool's spawn
	// species share a boosted type with it (src/mega-boost.js). The top
	// groups are shown; the filter finds your Pokémon of the first group's
	// species that can Mega Evolve, i.e. "do I have one of these ready?".
	//
	// A Primal's species is OR'd into the mega-evolve clause: whether the
	// in-game mega-evolve key matches a Pokémon that can Primal Revert is
	// unverified, and if it does not, a Primal-topped pool would get a filter
	// that matches nothing. `a,b&k,b` is (a OR b) AND (k OR b), i.e. Megas that
	// can evolve plus every Primal-capable one; PoGo binds `,` tighter than `&`.
	//
	// Exposed as a function rather than a precomputed live panel: the card
	// decides what is live at render time, as it already does for an event's
	// active highlight, so a tab left open across an event's start or end does
	// not keep the old pool until something else invalidates buildFilters.
	const megaBoostFor = (spawnForms) => {
		const pool = spawnForms || [];
		const groups = rankMegaGroups(pool, SPECIES_META.megaForms || []).slice(0, MEGA_BOOST_GROUPS_SHOWN);
		const top = groups[0]?.megas || [];
		return {
			poolSize: pool.length,
			groups: groups.map((g) => ({
				megaKeys: g.megas.map((m) => m.key),
				spawns: g.matched.map((f) => ({ dex: f.dex, region: f.region })),
				types: g.types,
			})),
			filter: megaFilterFor(top),
		};
	};
	// "Which of these Megas can I evolve": the species in the output locale AND
	// the Mega-evolvable flag, with any Primal's species OR'd into that clause
	// (a Primal is not matched by the Mega keyword). Shared by the wild-spawn
	// Mega panel and the raid lines (src/raid-plan.js).
	function megaFilterFor(megas) {
		const namesOf = (list) =>
			[...new Set(list.map((m) => m.dex))].map((d) => pokemonNameFor(String(d), outputLocale)).filter(Boolean);
		const names = namesOf(megas || []);
		if (names.length === 0 || !kw.flag.mega_evolve) return '';
		const primalNames = namesOf((megas || []).filter((m) => m.kind === 'primal'));
		return `${names.join(',')}&${[kw.flag.mega_evolve, ...primalNames].join(',')}`;
	}

	// "Which of these quest-evolution species do I own": the species in the
	// output locale, ANDed with the in-game evolve-with-quest flag so a
	// regular Slowpoke stays out of a Galarian Slowpoke quest (src/buddy-quests.js).
	const buddyQuestFilterFor = (dexes) => {
		const names = [...new Set(dexes)].map((d) => pokemonNameFor(String(d), outputLocale)).filter(Boolean);
		if (names.length === 0 || !kw.flag.evolve_quest) return '';
		return `${names.join(',')}&${kw.flag.evolve_quest}`;
	};

	const eventFilters = (EVENTS.events || [])
		.map((ev) => {
			// "+name" expands to the whole evolution family; names localised from dex.
			const fams = eventCatchDex(ev)
				.map((d) => pokemonNameFor(String(d), outputLocale))
				.filter(Boolean)
				.map((n) => `+${n}`)
				.join(',');
			if (!fams) return null;
			// The shared ladder, best first (docs/pile-purposes.md). The shiny step
			// is the only shiny guard: the tail protects shiny legendaries, not
			// plain shinies, and a costume or background here goes to ③ like any
			// other catch.
			const pile = buildPile({
				id: `event_${ev.id}`,
				head: fams,
				lenses: ivLadder(),
				kw,
				cfg,
				tail: pileTail,
			});
			return {
				id: ev.id,
				title: ev.title,
				category: ev.category,
				start: ev.start,
				end: ev.end,
				isLocalTime: !!ev.isLocalTime,
				// The city of an in-person event, or null (scripts/lib/event-venues.mjs).
				venue: ev.venue || null,
				spawnDex: eventCatchDex(ev),
				spawnForms: ev.spawnForms || [],
				megaBoost: megaBoostFor(ev.spawnForms),
				// The event's spawn families as a pile (see buildPile): ① best IVs
				// first, ② not yet starred or tagged, ③ the protection tail, as
				// the leftovers (safe) and everything not starred or tagged (release).
				pile,
				overview: pile.overview,
				sort: pile.sort,
				release: pile.release,
				safe: pile.safe,
			};
		})
		.filter(Boolean);

	// -- MAX BATTLE TANKS / CHARGERS · universal 0.5s-fast-move filter ---
	// Max Battle meta hinges on Max Meter charging speed: only the 0.5s-tier
	// fast moves fill the meter optimally (per Pokémon GO Hub's per-attack
	// rounding floor — every fast-move tick generates 1 Max Energy regardless
	// of damage, so faster ticks win). This filter surfaces every Max-eligible
	// Pokémon that carries a 0.5s fast move, irrespective of typing — the user
	// can layer their own type/CP filter on top in-game. Move names are pulled
	// from META_RANKINGS.chargerMoves (data-derived from pogoapi fast_moves
	// duration ≤ 500ms) and localized via the move-name dictionary that the
	// existing fetch-translations sheet already populates.
	const localizedChargers = (META_RANKINGS.chargerMoves || [])
		.map((m) => {
			// Sheet keys use the move's canonical lowercase EN name; pogoapi
			// sometimes drops the hyphen ("Lock On" vs "Lock-On") — try the
			// hyphenated variant first since that's what the sheet usually has.
			const lower = m.name.toLowerCase();
			const hyphen = lower.replace(/\s+/g, '-');
			const localized = tFn(`move.${hyphen}`, {
				fallback: tFn(`move.${lower}`, { fallback: m.name }),
			});
			// PoGo's search treats spaces as token boundaries; collapse whitespace
			// so a multi-word move like "Mud Shot" matches as the substring
			// `@1mudshot`. Lowercase + leave hyphens (`@1lock-on` is valid).
			return localized.toLowerCase().replace(/\s+/g, '');
		})
		.filter(Boolean);
	const maxTankClauses = [];
	if (localizedChargers.length > 0) {
		push(maxTankClauses, localizedChargers.map((n) => `@1${n}`).join(','), tFn('app.clause_why.max_tank_chargers'));
		if (kw.flag.dynamax_move) {
			push(maxTankClauses, `${kw.flag.dynamax_move}1-`, tFn('app.clause_why.max_battle_dynamax_only'));
		}
	}
	const maxTank = {
		clause: maxTankClauses.map((c) => c.clause).join('&'),
		clauses: maxTankClauses,
		moveCount: localizedChargers.length,
	};

	// -- TEAM ROCKET · per-trainer counter filters -----------------------
	// Three trainer kinds, each with its own filter shape:
	//   leader        → 3 phase clauses (you swap Pokémon between phases)
	//   typed_grunt   → 1 aggregated clause across the whole lineup
	//   generic_grunt → the lineup is too varied for a universal resistor, so
	//                   unthemed lineups get the leader shape: one clause per
	//                   phase. Themed lineups (`themeTypes`, e.g. the
	//                   Grass/Fire/Water starter trio) get the typed shape.
	//                   Snapshots without per-phase counters fall back to an
	//                   offensive-only clause (top-3 SE move types).

	const localizePokemons = (list) => (list || []).map((pk) => ({ ...pk, name: localizePokemonName(pk.name) }));
	const localizePhases = (phases) => (phases || []).map((p) => ({ ...p, pokemons: localizePokemons(p.pokemons) }));

	const buildSecondMoveAndAppraise = () => {
		if (!cfg.raidRequireSecondMove) return null;
		return { clause: `!@${kw.flag.three_move}`, why: tFn('app.clause_why.raid_second_move') };
	};
	const buildLeaderPhase = (phase) => {
		const resistorList = (phase.resistorTypes || []).map((t) => kw.type[t]).filter(Boolean);
		const seMoveList = (phase.seMoveTypes || []).map((t) => kw.type[t]).filter(Boolean);
		const localizedPokemons = localizePokemons(phase.pokemons);
		if (resistorList.length === 0 || seMoveList.length === 0) {
			return {
				slot: phase.slot,
				pokemons: localizedPokemons,
				clause: '',
				clauses: [],
				lenient: null,
				skipped: true,
			};
		}
		const clauses = [];
		// Soft resistor allowlist — narrow lineups like Landorus (resistorTypes:
		// ["flying"]) would otherwise gate the filter to Flying-only attackers,
		// which leaves Gyarados as the lone real candidate and gets melted by
		// Stone Edge. Letting top attackers OR-bypass surfaces Glaceon, Galarian
		// Darmanitan, Kyogre etc. who still have to clear the SE-move and
		// weakness-guard hard gates below.
		push(clauses, withAllowlist(resistorList.join(',')), tFn('app.clause_why.rocket_resistor_types'));
		push(clauses, fastMoveClause(seMoveList), tFn('app.clause_why.rocket_se_fast'));
		push(clauses, chargeMoveClause(seMoveList), tFn('app.clause_why.rocket_se_charge'));
		const second = buildSecondMoveAndAppraise();
		if (second) push(clauses, second.clause, second.why);
		// Per-phase weakness guard from the union of types across the phase's
		// possible Pokémon — covers secondary types like flying on Charizard.
		const wGuard = weaknessGuard(unionTypesOf(phase.pokemons));
		if (wGuard) push(clauses, wGuard, tFn('app.clause_why.rocket_not_weak_to_lineup'));
		return {
			slot: phase.slot,
			pokemons: localizedPokemons,
			clause: clauses.map((c) => c.clause).join('&'),
			clauses,
			lenient: buildLenientCounters(seMoveList, unionTypesOf(phase.pokemons)),
			skipped: false,
		};
	};
	// ScrapedDuck names are like "Ice-type Female Grunt" / "Male Grunt" — pull
	// gender out of the EN string regardless of the user's outputLocale.
	const gruntGender = (rawName) => (/female/i.test(rawName) ? 'female' : 'male');
	// Resolve a quote entry (locale-keyed; each value is either a plain string
	// or a `{female, male}` object when the locale's grunt speech diverges by
	// speaker). Falls back: outputLocale → en → null.
	const resolveQuote = (entry, gender) => {
		if (!entry) return null;
		const localized = entry[outputLocale] ?? entry.en;
		if (!localized) return null;
		if (typeof localized === 'string') return localized;
		return localized[gender] ?? localized.male ?? localized.female ?? null;
	};

	// Localize the EN ScrapedDuck name "Fire-type Female Grunt" via existing
	// type-name i18n. Gender stays as a symbol (♂/♀) since it's universal.
	// Falls back to the raw EN name if either token is missing.
	const localizedGruntName = (trainer) => {
		const typeKw = kw.type[trainer.type];
		if (!typeKw) return trainer.name;
		const typeCap = typeKw.charAt(0).toUpperCase() + typeKw.slice(1);
		const isFemale = /female/i.test(trainer.name);
		const key = isFemale ? 'app.filter.rocket_grunt_female' : 'app.filter.rocket_grunt_male';
		return tFn(key, { params: { type: typeCap }, fallback: trainer.name });
	};
	// Typed grunt boxes. scripts/lib/rocket-cover.mjs explains the battle they
	// are built for. Box 1, the main counter: a fast move super-effective
	// against every Pokémon that can lead, with one version per group of leads
	// when no single fast-move type covers them all, and not weak to anything in
	// slots 2 and 3 except the types that would rule out too many counters. The
	// Pokémon carrying those are handed over to Box 2, the backup, which is then
	// built for them; otherwise it is the general backup for slots 2 and 3.
	// Either way: a move in either slot from the fetcher's move types, the soft
	// allowlist of types resisting anything in slots 2 and 3 (top attackers
	// bypass it) and not weak to the types that recur there or that the
	// handed-over Pokémon carry.
	// Box 1 also needs a charged move: its bar fills on slot 1 and the move
	// lands in slot 2 or 3, so the fetcher's `chargeTypes` are the types
	// super-effective against most of what is offered there (handed-over
	// Pokémon aside) and resisted by none of it. Without that clause a
	// Pokémon got through whose charged move hit nothing for extra damage.
	const buildMainBox = (version, main) => {
		const fastList = (version.fastTypes || []).map((t) => kw.type[t]).filter(Boolean);
		if (fastList.length === 0) return null;
		// The displayed types are the ones the clause asks for: a type without a
		// keyword in this locale stays out of both.
		const chargeTypes = (main?.chargeTypes || []).filter((t) => kw.type[t]);
		const chargeList = chargeTypes.map((t) => kw.type[t]);
		const handedOver = (main?.handedOver || []).map(localizePokemonName);
		const clauses = [];
		push(clauses, fastMoveClause(fastList), tFn('app.clause_why.rocket_main_fast'));
		if (chargeList.length > 0) {
			push(
				clauses,
				chargeMoveClause(chargeList),
				handedOver.length > 0
					? tFn('app.clause_why.rocket_main_charge_handover', { params: { names: handedOver.join(', ') } })
					: tFn('app.clause_why.rocket_main_charge'),
			);
		}
		const second = buildSecondMoveAndAppraise();
		if (second) push(clauses, second.clause, second.why);
		const wGuard = weaknessGuard(main?.guardTypes);
		if (wGuard) push(clauses, wGuard, tFn('app.clause_why.rocket_main_not_weak'));
		return {
			fastTypes: (version.fastTypes || []).map(localizedTypeDisplay),
			chargeTypes: chargeTypes.map(localizedTypeDisplay),
			leads: (version.leads || []).map(localizePokemonName),
			clause: clauses.map((c) => c.clause).join('&'),
			clauses,
		};
	};
	const buildBackupBox = (backup) => {
		const moveList = (backup?.moveTypes || []).map((t) => kw.type[t]).filter(Boolean);
		if (moveList.length === 0) return null;
		const resistorList = (backup.resistorTypes || []).map((t) => kw.type[t]).filter(Boolean);
		const handedOver = (backup.handedOver || []).map(localizePokemonName);
		// The handover variants name the Pokémon the backup is built for.
		const why = (key) =>
			handedOver.length > 0
				? tFn(`app.clause_why.${key}_handover`, { params: { names: handedOver.join(', ') } })
				: tFn(`app.clause_why.${key}`);
		const clauses = [];
		if (resistorList.length > 0) {
			push(clauses, withAllowlist(resistorList.join(',')), tFn('app.clause_why.rocket_backup_resists'));
		}
		push(clauses, `${fastMoveClause(moveList)},${chargeMoveClause(moveList)}`, why('rocket_backup_moves'));
		const second = buildSecondMoveAndAppraise();
		if (second) push(clauses, second.clause, second.why);
		const wGuard = weaknessGuard(backup.guardTypes);
		if (wGuard) push(clauses, wGuard, why('rocket_backup_not_weak'));
		return {
			moveTypes: (backup.moveTypes || []).map(localizedTypeDisplay),
			targets: (backup.targets || []).map(localizePokemonName),
			clause: clauses.map((c) => c.clause).join('&'),
			clauses,
		};
	};
	const buildTypedGrunt = (trainer) => {
		const gender = gruntGender(trainer.name);
		const boxes = trainer.boxes || {};
		const mainSpec = { ...(boxes.main || {}), handedOver: boxes.backup?.handedOver || [] };
		const main = (boxes.main?.versions || []).map((v) => buildMainBox(v, mainSpec)).filter(Boolean);
		const backup = buildBackupBox(boxes.backup);
		return {
			name: localizedGruntName(trainer),
			type: trainer.type,
			phases: localizePhases(trainer.phases),
			quote: resolveQuote(ROCKET_GRUNT_QUOTES.typed?.[trainer.type], gender),
			main,
			uncoveredLeads: (boxes.main?.uncoveredLeads || []).map(localizePokemonName),
			killerTypes: (boxes.main?.killerTypes || []).map(localizedTypeDisplay),
			handedOver: (boxes.backup?.handedOver || []).map(localizePokemonName),
			backup,
			// The first main box doubles as the grunt's one filter wherever only
			// one fits.
			clause: main[0]?.clause || '',
			clauses: main[0]?.clauses || [],
			skipped: main.length === 0 && !backup,
		};
	};
	// Capitalized localized type name for display ("Feuer", "Wasser"). The
	// raw kw.type value is lowercase since filter syntax wants it that way.
	const localizedTypeDisplay = (typeKey) => {
		const v = kw.type[typeKey];
		if (!v) return typeKey;
		return v.charAt(0).toUpperCase() + v.slice(1);
	};
	// A themed generic grunt (fetcher sets `themeTypes` when every phase offers
	// the same primary types, e.g. the Grass/Fire/Water starter trio) is named
	// after its theme through the typed-grunt keys: "Pflanze/Feuer/Wasser-Rüpel ♂".
	const localizedThemedGruntName = (trainer) => {
		const typeNames = trainer.themeTypes.map((t) => kw.type[t]);
		if (typeNames.some((n) => !n)) return trainer.name;
		const types = typeNames.map((n) => n.charAt(0).toUpperCase() + n.slice(1)).join('/');
		const key = /female/i.test(trainer.name) ? 'app.filter.rocket_grunt_female' : 'app.filter.rocket_grunt_male';
		return tFn(key, { params: { type: types }, fallback: trainer.name });
	};
	// Themed lineups get the typed-grunt filter shape: resistor allowlist, SE
	// moves (pre-filtered by the fetcher to types no theme type resists) and
	// a whole-lineup weakness guard. Null when the data is missing a piece, so
	// the caller falls back to the generic top-coverage filter.
	const buildThemedGruntFilter = (trainer) => {
		const resistorList = (trainer.resistorTypes || []).map((t) => kw.type[t]).filter(Boolean);
		const seMoveList = (trainer.seMoveTypes || []).map((t) => kw.type[t]).filter(Boolean);
		if (resistorList.length === 0 || seMoveList.length === 0) return null;
		const clauses = [];
		push(clauses, withAllowlist(resistorList.join(',')), tFn('app.clause_why.rocket_resistor_types'));
		push(clauses, fastMoveClause(seMoveList), tFn('app.clause_why.rocket_theme_se_fast'));
		push(clauses, chargeMoveClause(seMoveList), tFn('app.clause_why.rocket_theme_se_charge'));
		const second = buildSecondMoveAndAppraise();
		if (second) push(clauses, second.clause, second.why);
		const allLineup = (trainer.phases || []).flatMap((p) => p.pokemons || []);
		const wGuard = weaknessGuard(unionTypesOf(allLineup));
		if (wGuard) push(clauses, wGuard, tFn('app.clause_why.rocket_not_weak_to_lineup'));
		return {
			clause: clauses.map((c) => c.clause).join('&'),
			clauses,
			lenient: buildLenientCounters(seMoveList, unionTypesOf(allLineup)),
		};
	};
	const buildGenericGrunt = (trainer) => {
		const seMoveList = (trainer.topOffensiveTypes || []).map((t) => kw.type[t]).filter(Boolean);
		const localizedPhases = localizePhases(trainer.phases);
		// Attach localizedType so render-side teaser/hint helpers (which don't
		// see kw) can show "Kampf, Elektro" in DE instead of raw "fighting,
		// electric". Original h.type is preserved for keys / data lookups.
		const localizedTopHits = (trainer.topHits || []).map((h) => ({
			...h,
			localizedType: localizedTypeDisplay(h.type),
		}));
		// Generic grunts have 3 numbered pre-battle quotes (any of which may
		// appear). Surface all 3 in the matching speaker gender so the user can
		// recognize the encounter regardless of which line was rolled.
		const gender = gruntGender(trainer.name);
		const quotes = (ROCKET_GRUNT_QUOTES.generic || []).map((e) => resolveQuote(e, gender)).filter(Boolean);
		// Snapshots from before line counters still get the single themed box.
		const themed =
			trainer.themeTypes?.length && !trainer.counters?.length ? buildThemedGruntFilter(trainer) : null;
		if (themed) {
			return {
				name: trainer.name,
				displayName: localizedThemedGruntName(trainer),
				themeTypes: trainer.themeTypes,
				phases: localizedPhases,
				topHits: localizedTopHits,
				quotes,
				...themed,
				skipped: false,
			};
		}
		// The fetcher attaches counter groups to unthemed lineups (see
		// genericCountersOf in scripts/lib/rocket-derive.mjs): one per phase,
		// one per typing that recurs across phases, identical ones merged.
		// Each builds like a leader phase; `slot` is the display label.
		if (trainer.counters?.length) {
			// Tanks (bulkiest eighth of all species, from the fetcher) get no box
			// of their own here: the recurring-typing groups already counter
			// Snorlax. They are only marked, so the hint says which pick is tanky.
			const tankNames = new Set((trainer.tanks || []).map((k) => k.name));
			const markTanky = (localized, raw) =>
				localized.map((p, i) => (tankNames.has(raw?.[i]?.name) ? { ...p, tanky: true } : p));
			const counters = trainer.counters.map((c, index) => {
				const built = buildLeaderPhase({ ...c, slot: c.phases.join(' + ') });
				return {
					...built,
					pokemons: markTanky(built.pokemons, c.pokemons),
					key: `${c.line ? `line_${c.line}` : c.recurring ? 'recurring' : 'phase'}_${c.phases.join('_')}_${index}`,
					line: c.line ? localizedTypeDisplay(c.line) : null,
					recurring: !!c.recurring,
					alsoPhases: c.alsoPhases || [],
					alsoPokemons: markTanky(localizePokemons(c.alsoPokemons), c.alsoPokemons),
				};
			});
			// Themed lineups (the starter trio) get one counter per line.
			const themedName = trainer.themeTypes?.length
				? { displayName: localizedThemedGruntName(trainer), themeTypes: trainer.themeTypes }
				: {};
			return {
				name: trainer.name,
				...themedName,
				phased: true,
				phases: localizedPhases,
				counters,
				topHits: localizedTopHits,
				quotes,
				clause: '',
				clauses: [],
				skipped: counters.every((c) => c.skipped),
			};
		}
		if (seMoveList.length === 0) {
			return {
				name: trainer.name,
				phases: localizedPhases,
				topHits: localizedTopHits,
				quotes,
				clause: '',
				clauses: [],
				skipped: true,
			};
		}
		const clauses = [];
		push(clauses, fastMoveClause(seMoveList), tFn('app.clause_why.rocket_top_offensive_fast'));
		push(clauses, chargeMoveClause(seMoveList), tFn('app.clause_why.rocket_top_offensive_charge'));
		const second = buildSecondMoveAndAppraise();
		if (second) push(clauses, second.clause, second.why);
		// Partial weakness guard: only STAB types that show up on enough of the
		// lineup to be worth excluding defenders weak to them. Rare lineup pulls
		// (e.g. a single Charizard's flying STAB) intentionally slip through so
		// we don't drop solid counters that happen to have one minority weakness.
		const wGuard = weaknessGuard(trainer.commonStabTypes || []);
		if (wGuard) push(clauses, wGuard, tFn('app.clause_why.rocket_not_weak_to_common_stab'));
		return {
			name: trainer.name,
			phases: localizedPhases,
			topHits: localizedTopHits,
			quotes,
			clause: clauses.map((c) => c.clause).join('&'),
			clauses,
			skipped: false,
		};
	};
	const rocketLeaders = [];
	const rocketTypedGrunts = [];
	const rocketGenericGrunts = [];
	for (const trainer of ROCKET_LINEUPS.trainers || []) {
		if (trainer.kind === 'leader') {
			rocketLeaders.push({
				name: trainer.name,
				phases: (trainer.phases || []).map(buildLeaderPhase),
			});
		} else if (trainer.kind === 'typed_grunt') {
			rocketTypedGrunts.push(buildTypedGrunt(trainer));
		} else if (trainer.kind === 'generic_grunt') {
			rocketGenericGrunts.push(buildGenericGrunt(trainer));
		}
	}
	const rocketLineupsFetchedAt = ROCKET_LINEUPS.fetchedAt || null;
	// Localized, capitalized type names — used by the quote-lookup widget to
	// render match labels like "{type}-Rüpel" / "{type}-type grunt".
	const rocketTypeLabels = Object.fromEntries(Object.keys(kw.type || {}).map((k) => [k, localizedTypeDisplay(k)]));

	// -- PVP · per-league meta filters ------------------------------------
	// For each league: family-search the top-N meta picks (deduped by base
	// dex), AND the league's CP cap, AND the loose PvP rank-1 IV pattern
	// (atk 0-1 OR'd, def 3-4, HP 3-4). Loose mirrors the pvpMode `loose`
	// semantic — wider than strict so the user keeps an attack-IV-1 candidate
	// they might still prefer for the bait power.
	// Master League has no CP cap, so rank-1 IV math doesn't apply — there
	// a high-attack hundo wins. Skip the IV clauses entirely for capless
	// leagues; the user filters Master picks by what they have.
	const buildLeagueFilter = (league) => {
		const speciesList = (league?.species || [])
			.map((s) => pokemonNameFor(String(s.dex), outputLocale) || s.name?.toLowerCase())
			.filter(Boolean);
		if (speciesList.length === 0) return { clause: '', clauses: [], skipped: true };
		const familyPool = speciesList.map((n) => `+${n}`).join(',');
		const clauses = [];
		push(clauses, familyPool, tFn('app.clause_why.pvp_meta_pool'));
		if (league.cpCap) {
			push(
				clauses,
				`${kw.numeric.cp}-${league.cpCap}`,
				tFn('app.clause_why.pvp_cp_cap', { params: { cap: league.cpCap } }),
			);
			push(clauses, `0-1${kw.iv.atk}`, tFn('app.clause_why.pvp_loose_atk'));
			push(clauses, `3-4${kw.iv.def}`, tFn('app.clause_why.pvp_loose_def'));
			push(clauses, `3-4${kw.iv.hp}`, tFn('app.clause_why.pvp_loose_hp'));
		}
		return { clause: clauses.map((c) => c.clause).join('&'), clauses, skipped: false };
	};
	const pvpFilters = {};
	for (const [key, league] of Object.entries(PVP_RANKINGS.leagues || {})) {
		pvpFilters[key] = buildLeagueFilter(league);
	}
	const pvpRankingsFetchedAt = PVP_RANKINGS.fetchedAt || null;

	// -- ONE-OFF TOOLS · third move / Elite TM / Max Move upgrades ----------
	// Every roster from data (CLAUDE.md: PvP species lists are data): the raid
	// and shadow-keeper rosters of meta-rankings.json, each standing league of
	// pvp-rankings.json. Exact species names, not `+family`: the move is
	// bought on the ranked species itself. A capped league narrows to its CP
	// cap and loose rank-1 IV pattern (buildLeagueFilter's own clauses, minus
	// its family pool); the raid roster and Master League to three stars and up.
	const nameOfDexOut = (dex) => pokemonNameFor(String(dex), outputLocale)?.toLowerCase() || null;
	const highStars = '3*,4*';
	const raidEntries = [
		...Object.values(META_RANKINGS.perType || {}).flat(),
		...Object.values(META_RANKINGS.shadowPerType || {}).flat(),
	];
	const oneOffSources = [
		{ key: 'raids', entries: raidEntries, extra: [highStars] },
		...['great', 'ultra', 'master'].map((id) => {
			const league = PVP_RANKINGS.leagues?.[id];
			const leagueClauses = league?.cpCap ? buildLeagueFilter(league).clauses.slice(1).map((c) => c.clause) : [highStars];
			return { key: id, entries: league?.species || [], extra: leagueClauses };
		}),
	];
	const thirdMove = oneOffSources
		.map((src) => ({
			key: src.key,
			filter: thirdMoveFilter(kw, src.entries.map((e) => nameOfDexOut(e.dex)), src.extra).join('&'),
		}))
		.filter((x) => x.filter);
	// Elite TM: `eliteMoves` on each entry are the canonical (EN, lowercase)
	// names of the moves in its best moveset that only an Elite TM teaches,
	// written by the fetchers. Moves of one ranked form are unioned (a raid
	// species sits in one bucket per type); eliteTmFilter then keeps only the
	// moves every form of a species shares, since a name search can't tell
	// the forms apart.
	const eliteTargetsOf = (entries) => {
		const byForm = new Map();
		for (const e of entries) {
			const name = nameOfDexOut(e.dex);
			if (!name || !(e.eliteMoves || []).length) continue;
			const key = `${e.dex}|${e.form || ''}`;
			const prev = byForm.get(key) || { name, moves: [] };
			prev.moves = [...new Set([...prev.moves, ...e.eliteMoves.map((m) => moveKeywordFor(m, outputLocale))])];
			byForm.set(key, prev);
		}
		return [...byForm.values()];
	};
	const eliteTm = oneOffSources
		.map((src) => ({ key: src.key, filter: eliteTmFilter(eliteTargetsOf(src.entries), src.extra).join('&') }))
		.filter((x) => x.filter);
	const maxMoveUpgrade = maxMoveUpgradeFilter(kw, topMaxAttackersList, [highStars]).join('&');

	// One-tap seeds for the intelligent-mode list. `species` holds STORAGE-locale
	// names (what resolveSpecies produces) so they compare against the curated
	// list directly; `display` is the same set rendered for the user's PoGo
	// locale. pokemonNameFor(dex) collapses form suffixes ("Mimikyu (Busted)",
	// "Quagsire (Shadow)") to the base species, which is what a +family search
	// wants anyway — the Set drops the dupes that fall out of that.
	//
	// Meisterliga is deliberately NOT offered: it has no CP cap, so a low-attack
	// PvP spread is actively WORSE there than a hundo. Seeding it would protect
	// spreads the user would never play. Hand-adding a Master species still works.
	const PVP_META_PACK_LEAGUES = ['great', 'ultra'];
	// How deep each pack seeds. The snapshot carries 30 per league, ranked by
	// PvPoke score, and a pack used to seed all of them — one tap on each put 47
	// deduped species in the list and 2.6 kB of carve-out clauses in the trash
	// filter, more than doubling it. The carve-out costs ~56 characters PER
	// SPECIES and cannot be made cheaper (see pushPvPMetaClauses), so depth is
	// the only knob, and the top of a rank-ordered list is where the value is:
	// the 30th pick is a fraction of a rating point from the 40th and you are
	// unlikely to be playing it. Ten each, deduped, is ~15 species and ~840
	// characters. Anyone who wants the 11th can add it by name — the pack is a
	// seed, not a cap.
	const PVP_META_PACK_DEPTH = 10;
	const pvpMetaPacks = PVP_META_PACK_LEAGUES.flatMap((key) => {
		const league = PVP_RANKINGS.leagues?.[key];
		if (!league?.species?.length) return [];
		const stored = [
			...new Set(league.species.map((sp) => pokemonNameFor(String(sp.dex))).filter(Boolean)),
		].slice(0, PVP_META_PACK_DEPTH);
		if (stored.length === 0) return [];
		return [
			{
				id: key,
				labelKey: `app.pvp.meta_pack_${key}`,
				species: stored,
				display: stored.map((sp) => speciesForOutput(sp, outputLocale) || sp),
			},
		];
	});

	// Active GBL cups — pair lily-dex's cup rankings with the ScrapedDuck
	// event windows that mention each cup. Filter clauses reuse the league
	// pipeline (species OR-list + cup CP cap + loose IV pattern), so the
	// user's existing buildLeagueFilter machinery handles the math. Card is
	// emitted with start/end metadata so the UI can hide itself outside the
	// active window.
	const nowMs = Date.now();
	const cupFilters = [];
	// Deduped by cup id: the same cup legitimately appears in the `cups` array of
	// more than one gblEvent (a season-spanning entry and the weekly rotation
	// both name it), so two overlapping active events would push it twice —
	// duplicate React keys, and a shared `copied` flag that lights up both cards
	// when you copy either one.
	const seenCups = new Set();
	for (const event of PVP_RANKINGS.gblEvents || []) {
		const startMs = Date.parse(event.start);
		const endMs = Date.parse(event.end);
		if (!(startMs <= nowMs && nowMs <= endMs)) continue;
		for (const cupId of event.cups || []) {
			if (seenCups.has(cupId)) continue;
			const cup = PVP_RANKINGS.cups?.[cupId];
			if (!cup) continue;
			const filter = buildLeagueFilter(cup);
			if (filter.skipped) continue;
			seenCups.add(cupId);
			cupFilters.push({
				id: cup.id,
				name: cup.name,
				cpCap: cup.cpCap,
				eventName: event.name,
				start: event.start,
				end: event.end,
				clause: filter.clause,
				clauses: filter.clauses,
			});
		}
	}

	// ── SORTING PILES ──────────────────────────────────────────────────────
	// docs/sorting-workflow-spec.md, "Piles". Each is a head plus ① lenses,
	// run through buildPile. Every species list comes from data: the raid, Max
	// and shadow-keeper rosters are seeded from meta-rankings.json (and editable
	// under Battle → settings), the PvP pools are pvp-rankings.json's Great
	// League and today's active cups, exactly as the PvP card reads them.
	const famOf = (names) => [...new Set(names)].map((n) => `+${n}`).join(',');
	const pvpNamesOf = (league) =>
		(league?.species || []).map((sp) => pokemonNameFor(String(sp.dex), outputLocale)).filter(Boolean);
	const pvpPools = [
		{ key: 'pvp_great', league: PVP_RANKINGS.leagues?.great, text: ['app.pile.lens.pvp_great_label', 'app.pile.lens.pvp_hint'] },
		...cupFilters.map((c) => ({
			key: `pvp_cup_${c.id}`,
			league: PVP_RANKINGS.cups?.[c.id],
			text: ['app.pile.lens.pvp_cup_label', 'app.pile.lens.pvp_hint', { cup: c.name }],
		})),
	];
	// The loose rank-1 pattern under each capped league, for piles whose
	// species aren't in a league's top 30 (the meta pile uses those pools).
	const pvpLoose = ['great', 'ultra']
		.map((id) => [id, PVP_RANKINGS.leagues?.[id]?.cpCap])
		.filter(([, cap]) => cap)
		.map(([id, cap]) => ({
			key: `pvp_${id}_loose`,
			filter: `${kw.numeric.cp}-${cap}&0-1${atk}&3-4${def}&3-4${hp}`,
			text: [`app.pile.lens.pvp_${id}_label`, 'app.pile.lens.pvp_loose_hint'],
		}));
	const metaHead = famOf([
		...topAttackersList,
		...topMaxAttackersList,
		...keeperResolved,
		...pvpPools.flatMap((pool) => pvpNamesOf(pool.league)),
	]);
	const sortingPiles = [
		// Meta: species on any meta list. Best IVs first, then each league's own
		// clauses: pool, CP cap, loose rank-1 pattern. Only a capped league has
		// a rank-1 pattern; buildLeagueFilter drops the CP and IV clauses for a
		// capless one (a Master League cup), which would keep every member.
		buildPile({
			id: 'meta',
			head: metaHead,
			lenses: [
				...ivLadder(),
				...pvpPools.map((pool) => ({
					key: pool.key,
					filter: pool.league?.cpCap ? buildLeagueFilter(pool.league).clause : '',
					text: pool.text,
				})),
			],
			kw,
			cfg,
			tail: pileTail,
		}),
		// Shadows. Never cleared by switching off shadow protection: the keepers
		// are tagged here and ③ takes the rest. Attack matters most on a shadow.
		// "Still to evolve" keeps two: one stays shadow, the second is purified
		// and evolved up the line (one filter, so one step with its count).
		buildPile({
			id: 'shadows',
			head: kw.flag.shadow,
			lenses: [
				hundoStep,
				shinyStep,
				{ key: 'meta', filter: metaHead },
				threeStep,
				{ key: 'atk34', filter: `3-4${atk}`, not: `0-2${atk}` },
				...pvpLoose,
				{ ...stillToEvolve, key: 'evolve_shadow' },
			],
			kw,
			cfg,
			tail: pileTail,
		}),
		// Received trades can't be traded again, so they are never tradebait. A
		// trade re-rolls IVs, which makes the PvP step worth having here.
		buildPile({
			id: 'traded',
			head: kw.flag.traded,
			lenses: [
				hundoStep,
				shinyStep,
				{ key: 'luckies', filter: kw.flag.lucky, not: `!${kw.flag.lucky}` },
				strongStep,
				threeStep,
				...pvpLoose,
				stillToEvolve,
			],
			kw,
			cfg,
			tail: pileTail,
		}),
		buildPile({
			id: 'luckies',
			head: kw.flag.lucky,
			lenses: [stillToEvolve, highIvStep, shinyStep],
			kw,
			cfg,
			tail: pileTail,
		}),
		// Everything that can evolve right now: new Pokédex entries best first,
		// then the ones already tagged to evolve through. No ③: what can still
		// evolve is never a leftover, so this pile has nothing to transfer.
		buildPile({
			id: 'evolve',
			head: kw.flag.evolvable,
			lenses: [
				...ivLadder(`${kw.flag.new_evo}&`, 'new_dex_', 'app.pile.lens.new_dex_ladder_hint'),
				{ key: 'tagged_evolve', filter: `#${jobTagsOf(cfg).evolve}` },
			],
			kw,
			cfg,
			tail: pileTail,
			release: false,
		}),
		// Dynamax-capable through the levelled Max-move token: bare `dynamax` is
		// a search shortcut that silently drops the rest of the string.
		buildPile({
			id: 'dynamax',
			head: `${kw.flag.dynamax_move}1-`,
			lenses: [
				{ key: 'gigantamax', filter: kw.flag.gigantamax, not: `!${kw.flag.gigantamax}` },
				{ key: 'builds', filter: topMaxAttackersList.length ? famOf(topMaxAttackersList) : '' },
				...ivLadder(),
			],
			kw,
			cfg,
			tail: pileTail,
		}),
		// XXL: the showcase verdict is the calculator under the steps.
		buildPile({ id: 'xxl', head: kw.flag.xxl, lenses: [stillToEvolve, highIvStep, shinyStep], kw, cfg, tail: pileTail }),
		buildPile({ id: 'xxs', head: kw.flag.xxs, lenses: [stillToEvolve, highIvStep, shinyStep], kw, cfg, tail: pileTail }),
		buildPile({ id: 'backgrounds', head: kw.flag.background, lenses: ivLadder(), kw, cfg, tail: pileTail }),
		// Costumes split by whether the line can still evolve: one per stage for
		// those, one for the rest (the costume budget either way).
		buildPile({ id: 'costumes_evolve', head: `${kw.flag.costume}&${kw.flag.evolvable}`, lenses: ivLadder(), kw, cfg, tail: pileTail }),
		buildPile({ id: 'costumes_final', head: `${kw.flag.costume}&!${kw.flag.evolvable}`, lenses: ivLadder(), kw, cfg, tail: pileTail }),
		// Community Days leave hundreds of one species behind, shinies and
		// backgrounds among them: every Community Day species, all days at once,
		// so old ones can be gone through too. Backgrounds get their own step
		// after the shinies; the last step is the untraded ones, to tag for trades.
		buildPile({
			id: 'cday',
			head: COMMUNITY_DAY_DEX.length
				? famOf(COMMUNITY_DAY_DEX.map((d) => pokemonNameFor(String(d), outputLocale)).filter(Boolean))
				: '',
			lenses: [
				hundoStep,
				shinyStep,
				{ key: 'background', filter: kw.flag.background, not: `!${kw.flag.background}` },
				strongStep,
				threeStep,
				{ key: 'to_trade', filter: `!${kw.flag.traded}` },
			],
			kw,
			cfg,
			tail: pileTail,
		}),
		// Shinies: one per evolution stage is the living shiny dex, a few
		// untraded ones are trades, the rest is a plain stack with a sparkle.
		// The head is the shiny step, so the ladder has none; the tail holds
		// shiny legendaries only, so ③ offers every plain shiny left unstarred.
		buildPile({
			id: 'shiny',
			head: kw.flag.shiny,
			lenses: [hundoStep, strongStep, threeStep, ...pvpLoose, stillToEvolve],
			kw,
			cfg,
			tail: pileTail,
		}),
		// Legendaries and Ultra Beasts, wherever one came from (raid, research,
		// GBL): keep the good ones.
		buildPile({ id: 'legendaries', head: `${kw.flag.legendary},${kw.flag.ultra_beast}`, lenses: ivLadder(), kw, cfg, tail: pileTail }),
	].filter(Boolean);
	// The purify tools, for the Upgrades area: cheap purify stock (common
	// 1 km-candy shadows, never meta), safe mass purify, purify-to-hundo
	// candidates and which shadows to Charge-TM off Frustration. They used to
	// ride the shadow pile; purifying spends stardust and candy, which is an
	// upgrade decision, while the pile keeps the keep-or-transfer one.
	const purifyTools = [
		{
			key: 'cheap_purify',
			label: 'app.pile.lens.cheap_purify_label',
			hint: 'app.pile.lens.cheap_purify_hint',
			filter: shadowSafe ? `${shadowSafe}&${kw.numeric.candy_km}1` : '',
		},
		{ key: 'safe_purify', label: 'app.filter.shadow_safe_label', hint: 'app.filter.shadow_safe_hint', filter: shadowSafe },
		{
			key: 'purify_hundo',
			label: 'app.filter.shadow_hundo_candidates_label',
			hint: 'app.filter.shadow_hundo_candidates_hint',
			filter: shadowHundoCandidates,
		},
		{ key: 'shadow_frustration', label: 'app.filter.shadow_frustration_label', hint: 'app.filter.shadow_frustration_hint', filter: shadowFrustration },
	].filter((x) => x.filter);
	// Filters that belong with a pile but aren't keep steps: cheap XP evolves
	// (it names the trade evolutions species by species).
	const PILE_EXTRAS = {
		evolve: [
			{ key: 'cheap_evolve', label: 'app.filter.cheap_evolve_label', hint: 'app.filter.cheap_evolve_hint', filter: cheapEvolve },
		],
	};
	for (const pile of sortingPiles) pile.extras = (PILE_EXTRAS[pile.id] || []).filter((x) => x.filter);

	// ── META / WATCHLIST / NON-META ────────────────────────────────────────
	// Each species' class, with its reasons in words, for the pile card and the
	// watchlist piles. All from data: raid and shadow-keeper ranks per type
	// (meta-rankings.json), the Max roster, PvP ranks (pvp-rankings.json),
	// Megas the game master carries ahead of release (species-meta.json), the
	// move tier (watch-moves.json) and ranks just past the meta cut.
	const budgets = effectiveBudgets(cfg);
	const dexOfName = (n) => resolveSpeciesInfo(n)?.dex;
	const typeWord = (type) => capFirst(kw.type[type] || type);
	const reasonsOf = (map, dex) => map.get(dex) || map.set(dex, []).get(dex);
	const metaWhy = new Map();
	// Which jobs a meta species holds, for its keep lines: PvE (raid, shadow
	// keeper, Max, or your own attacker rosters) and PvP (a league or cup pool).
	const pveDex = new Set();
	const pvpDex = new Set();
	for (const [type, entries] of Object.entries(META_RANKINGS.perType || {}))
		entries.forEach((e, i) => {
			pveDex.add(e.dex);
			reasonsOf(metaWhy, e.dex).push(tFn('app.card.reason.raid', { params: { type: typeWord(type), rank: i + 1 } }));
		});
	for (const [type, entries] of Object.entries(META_RANKINGS.shadowPerType || {}))
		entries.forEach((e, i) => {
			pveDex.add(e.dex);
			reasonsOf(metaWhy, e.dex).push(tFn('app.card.reason.shadow_keeper', { params: { type: typeWord(type), rank: i + 1 } }));
		});
	for (const name of topMaxAttackersList) {
		const dex = dexOfName(name);
		if (!dex) continue;
		pveDex.add(dex);
		reasonsOf(metaWhy, dex).push(tFn('app.card.reason.max'));
	}
	for (const pool of pvpPools) {
		const league = pool.key === 'pvp_great' ? tFn('app.pile.lens.pvp_great_label') : pool.text[2].cup;
		const seen = new Set();
		(pool.league?.species || []).forEach((sp, i) => {
			if (seen.has(sp.dex)) return;
			seen.add(sp.dex);
			pvpDex.add(sp.dex);
			reasonsOf(metaWhy, sp.dex).push(tFn('app.card.reason.pvp', { params: { league, rank: i + 1 } }));
		});
	}
	const metaDex = new Set(
		[...topAttackersList, ...topMaxAttackersList, ...keeperResolved].map(dexOfName).filter(Boolean),
	);
	for (const pool of pvpPools) for (const sp of pool.league?.species || []) metaDex.add(sp.dex);
	for (const name of [...topAttackersList, ...keeperResolved]) {
		const dex = dexOfName(name);
		if (dex) pveDex.add(dex);
	}
	for (const dex of metaDex) if (!metaWhy.has(dex)) reasonsOf(metaWhy, dex).push(tFn('app.card.reason.roster'));

	const watchWhy = new Map();
	for (const dex of SPECIES_META.upcomingMegaDex || []) reasonsOf(watchWhy, dex).push(tFn('app.card.reason.mega'));
	// Watchlist species whose only reason is an upcoming Mega (see the card).
	const watchOtherDex = new Set();
	const moveCutoff = Date.now() - WATCH_MOVE_DAYS * 86400000;
	for (const m of WATCH_MOVES.moves || []) {
		if (Date.parse(m.at) < moveCutoff) continue;
		// A temporary-evolution entry is the game master touching a species' Mega
		// (new or existing: Mega Beedrill has been out for years), so it reads as
		// a Mega change, and only when no upcoming-Mega reason already says more.
		const temp = /^VM_MOVE_TEMP_EVOLUTION_/.test(m.move);
		for (const dex of m.learners || []) {
			if (temp && (SPECIES_META.upcomingMegaDex || []).includes(dex)) continue;
			if (!temp) watchOtherDex.add(dex);
			reasonsOf(watchWhy, dex).push(
				temp
					? tFn('app.card.reason.mega_changed')
					: tFn(m.change === 'added' ? 'app.card.reason.move_added' : 'app.card.reason.move_changed', {
							params: { move: moveLabel(m.move, tFn) },
						}),
			);
		}
	}
	// A meta species keeps its class, and its card still says a Mega or a move
	// change is coming; the rank tier below only means something off the meta.
	for (const dex of metaDex) {
		if (!watchWhy.has(dex)) continue;
		reasonsOf(metaWhy, dex).unshift(...watchWhy.get(dex));
		watchWhy.delete(dex);
	}
	for (const [type, entries] of Object.entries(META_RANKINGS.watchPerType || {}))
		for (const e of entries)
			if (!metaDex.has(e.dex)) {
				watchOtherDex.add(e.dex);
				reasonsOf(watchWhy, e.dex).push(tFn('app.card.reason.rank', { params: { type: typeWord(type), rank: e.rank } }));
			}
	const watchMegaOnly = new Set([...watchWhy.keys()].filter((dex) => !watchOtherDex.has(dex)));

	const nameOfDex = (dex) => pokemonNameFor(String(dex), outputLocale);
	const watchNames = [...watchWhy.keys()].sort((a, b) => a - b).map(nameOfDex).filter(Boolean);
	const classifiedNames = [...new Set([...metaDex, ...watchWhy.keys()])].map(nameOfDex).filter(Boolean);
	const watchPile = buildPile({
		id: 'watchlist',
		head: famOf(watchNames),
		lenses: [...ivLadder(), ...pvpLoose],
		kw,
		cfg,
		tail: pileTail,
	});
	// Everything else, as one De Morgan chain: not any meta or watchlist family.
	const nonMetaPile = buildPile({
		id: 'non_meta',
		head: [...new Set(classifiedNames)].map((n) => `!+${n}`).join('&'),
		lenses: [...ivLadder(), ...pvpLoose],
		kw,
		cfg,
		tail: pileTail,
	});
	sortingPiles.splice(1, 0, ...[watchPile, nonMetaPile].filter(Boolean));

	// ── PILE CARD ──────────────────────────────────────────────────────────
	// Per species in a pile with a species list: class, reasons, keep N, why.
	// The workshop never sees the storage, so it says "keep up to N".
	const cardRow = (dex) => {
		// Class from the same set as the meta pile's head, so a species trimmed
		// from the roster under Battle → settings stops reading as meta here too.
		const meta = metaDex.has(dex) ? metaWhy.get(dex) : null;
		const watch = !meta && watchWhy.get(dex);
		const cls = meta ? 'meta' : watch ? 'watchlist' : 'non_meta';
		const keep = [];
		if (meta) {
			if (pveDex.has(dex)) keep.push(tFn('app.card.keep.raid', { params: { n: budgets.raidMeta } }));
			if (pvpDex.has(dex))
				keep.push(tFn('app.card.keep.pvp', { params: { normal: budgets.pvpNormal, shadow: budgets.pvpShadow } }));
		} else if (watch) {
			// By tier: a Mega needs one normal copy (shadows can't Mega Evolve); a
			// move or rank reason makes it a plain attacker, where shadows are the
			// scarce part.
			if (watchMegaOnly.has(dex)) keep.push(tFn('app.card.keep.watch_mega', { params: { normal: budgets.watchMegaNormal } }));
			else keep.push(tFn('app.card.keep.watch', { params: { shadow: budgets.watchShadow, normal: budgets.watchNormal } }));
		} else {
			keep.push(tFn('app.card.keep.standin', { params: { n: budgets.standIn } }));
		}
		return {
			dex,
			name: capFirst(nameOfDex(dex) || String(dex)),
			cls,
			reasons: (meta || watch || []).slice(0, 3),
			keep,
			why: tFn(`app.card.why.${cls}`),
		};
	};
	const cardFor = (dexList) => ({ rows: [...new Set(dexList)].filter(Boolean).sort((a, b) => a - b).map(cardRow) });
	const RULE_PARAMS = {
		shadows: { standin: budgets.shadowStandIn, cheap: budgets.cheapPurify },
		luckies: { n: budgets.luckyPerForm },
		dynamax: { build: budgets.dynaBuild, top: budgets.dynaBuildTop, parkers: budgets.dynaParkers },
		xxl: { score: budgets.xxlScore },
		xxs: { n: budgets.evolve },
		costumes_evolve: { n: budgets.costumePerStage, tradeable: budgets.costumeTradeable },
		costumes_final: { n: budgets.costumePerStage, tradeable: budgets.costumeTradeable },
		backgrounds: { n: budgets.backgroundPerSpecies, tradeable: budgets.backgroundTradeable },
		cday: { n: budgets.shinyPerStage, tradeable: budgets.shinyTradeable },
		shiny: { n: budgets.shinyPerStage, tradeable: budgets.shinyTradeable },
		legendaries: { meta: budgets.raidMeta, standin: budgets.standIn },
		non_meta: { standin: budgets.standIn, evolve: budgets.evolve },
		traded: {},
	};
	const SPECIES_OF_PILE = {
		meta: [...metaDex],
		watchlist: [...watchWhy.keys()],
	};
	for (const pile of sortingPiles) {
		pile.card = SPECIES_OF_PILE[pile.id] ? cardFor(SPECIES_OF_PILE[pile.id]) : { rows: [] };
		if (RULE_PARAMS[pile.id]) pile.card.rule = tFn(`app.card.rule.${pile.id}`, { params: RULE_PARAMS[pile.id] });
	}
	if (hundoPile) hundoPile.card = { ...cardFor(hundos.map(dexOfName)), rule: tFn('app.card.rule.hundo') };
	// ── EVENT ② BY CLASS ───────────────────────────────────────────────────
	// ① stays one list over the whole event, so every hundo and shiny of it
	// is found in one go, and ③ stays one clean-up. ②, where you go through
	// what's left and decide what stays, is split into meta, watchlist and
	// non-meta, because each class has its own budget (the card says which).
	// The class is per candy family, as `+name` and the standalone piles read
	// it: a pre-evolution is meta when its evolution is. So the class heads
	// never share a Pokémon and together are the event pile; each class's ②
	// is its head with the event's own ② clauses. Whether there is anything
	// to split depends on the spawns alone (the workshop never sees the
	// storage): with fewer than two classes, one ② as before.
	// The card reads the class the same way, so a row and the ② box its
	// Pokémon lands in always agree: a meta or watchlist family shows the
	// members that make it so, with their budgets, instead of the spawn
	// itself; rows run meta, watchlist, non-meta, in the order of the boxes.
	const CLASS_DEX = { meta: [...metaDex], watchlist: [...watchWhy.keys()] };
	for (const ev of eventFilters) {
		const pile = ev.pile;
		if (!pile) continue;
		const byClass = eventClassGroups(ev.spawnDex, metaDex, watchWhy.keys());
		pile.card = {
			rows: [...byClass].flatMap(([cls, dexes]) => {
				const roots = new Set(dexes.map(lineRootDex));
				return cardFor(cls === 'non_meta' ? dexes : CLASS_DEX[cls].filter((d) => roots.has(lineRootDex(d)))).rows;
			}),
		};
		if (byClass.size < 2) continue;
		const sortTail = pile.sort.slice(pile.overview.length);
		const parts = [...byClass]
			.map(([cls, dexes]) => {
				const head = famOf(dexes.map(nameOfDex).filter(Boolean));
				return head ? { cls, spawnDex: dexes, head, sort: `${head}${sortTail}` } : null;
			})
			.filter(Boolean);
		if (parts.length >= 2) pile.sortByClass = parts;
	}

	return {
		trash,
		tradedTrashSort,
		eventCostumeTrash,
		eventCostumeClauses,
		trade,
		sort,
		luckySort,
		luckyFamilySort,
		prestaged,
		gift,
		buddyCatchFilters,
		buddyCleanupFilters,
		TE_full,
		TE_trim,
		luckyHundoSet,
		// Friend wishlists (blacklist of owned dex numbers + trade guards)
		friendLuckyWishlist,
		friendLuckyWishlistGuaranteed,
		friendHundoWishlist,
		friendLuckyClauses,
		friendHundoClauses,
		// Curated friend-collect wishlist (positive targets − owned families)
		friendCollectMode,
		friendCollectTargets,
		friendCollectWishlist,
		friendCollectWishlistGuaranteed,
		friendCollectClauses,
		friendCollectSuggestions,
		trashClauses,
		tradeClauses,
		sortingPiles,
		hundoPile,
		sortClauses,
		luckySortClauses,
		luckyFamilySortClauses,
		prestagedClauses,
		giftClauses,
		// Aux pro-tools
		shadowCheap,
		shadowSafe,
		shadowHundoCandidates,
		shadowFrustration,
		evoSwapCandy,
		evoSwapItem,
		cheapEvolve,
		dexPlus,
		megaEvolve,
		pilotLong,
		shadowCheapClauses,
		shadowSafeClauses,
		shadowHundoClauses,
		shadowFrustrationClauses,
		evoSwapCandyClauses,
		evoSwapItemClauses,
		cheapEvolveClauses,
		dexPlusClauses,
		megaEvolveClauses,
		pilotLongClauses,
		// Per-boss raid + max-battle counters
		raidFilters,
		eventRaidFilters,
		maxBattleFilters,
		eventMaxBattleFilters,
		raidBossesFetchedAt,
		maxTank,
		// Event wild-spawn curation filters
		eventFilters,
		eventsFetchedAt,
		megaBoostFor,
		buddyQuestFilterFor,
		megaFilterFor,
		// Team Rocket counters (leaders / typed grunts / generic grunts)
		rocketLeaders,
		rocketTypedGrunts,
		rocketGenericGrunts,
		rocketLineupsFetchedAt,
		rocketTypeLabels,
		// PvP league meta filters
		pvpFilters,
		pvpRankingsFetchedAt,
		pvpMetaPacks,
		cupFilters,
		// Smeargle moveset finder (Battle area, expert)
		smeargleFinder,
		// Have-list upkeep finders (have-lists step)
		missingHaves,
		// One-off tools: bottle caps (Sorting → Collection), re-roll trades
		// (Trade), third move / Elite TM / Max Move upgrades (Sorting → Battle)
		bottleCaps,
		rerollTrade,
		thirdMove,
		eliteTm,
		maxMoveUpgrade,
		purifyTools,
	};
}

// ─── PARSER (for verification panel) ──────────────────────────────────────
//
// Locale-aware: parses filter syntax in whatever language the filter was
// generated in (matches the user's PoGo output locale).

function escapeRegex(s) {
	return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Maps a semantic flag key (kw.flag.*) → the property on `mon.flags`.
const FLAG_TO_MON = {
	favorite: 'favorite',
	shiny: 'shiny',
	lucky: 'lucky',
	legendary: 'legendary',
	mythical: 'mythical',
	ultra_beast: 'ultrabeast',
	shadow: 'shadow',
	purified: 'purified',
	costume: 'costume',
	background: 'background',
	special_background: 'specialBackground',
	traded: 'traded',
	hatched: 'hatched',
	female: 'female',
	male: 'male',
	baby: 'eggOnly',
	new_evo: 'newDexEvo',
	special_move: 'legacyMove',
	xxl: 'xxl',
	xl: 'xl',
	xxs: 'xxs',
	gigantamax: 'gigantamaxCapable',
	hyper_training: 'hyperTraining',
};

// Boolean façade over evalFilterDetailed — "is this mon DEFINITELY a match".
// Indeterminate collapses to false here, which is what the offline checks in
// scripts/check-carveouts.mjs already assume. UI that shows a verdict to a human
// about to mass-transfer must use evalFilterDetailed instead, so it can say
// "I don't know" rather than a confident, wrong "not in trash".
export function evalFilter(filterStr, mon, outputLocale = 'de') {
	return evalFilterDetailed(filterStr, mon, outputLocale).verdict === true;
}

// Three-valued evaluation: true / false / null (= can't tell).
//
// This evaluator only models the slice of PoGo's search grammar that
// buildFilters emits, so it WILL meet terms it cannot parse. It used to treat
// those as "skip", which quietly turned an all-unknown clause into `false` and,
// through the AND across clauses, made the whole filter false for every
// conceivable Pokémon. A single `!#Trade` clause was enough to make the verify
// panel report "not in trash" for a shiny, a lucky and a hundo alike.
//
// Returns { verdict, unknown } where `unknown` lists the terms that forced an
// indeterminate result (empty whenever the verdict is definite).
export function evalFilterDetailed(filterStr, mon, outputLocale = 'de') {
	const kw = pogoKeywords(outputLocale);
	const unknown = [];
	let indeterminate = false;
	for (const c of String(filterStr).split('&')) {
		const v = evalClause(c, mon, kw, outputLocale, unknown);
		// Clauses are ANDed: one clause that is definitely false settles the whole
		// filter, no matter what the other clauses could not parse.
		if (v === false) return { verdict: false, unknown: [] };
		if (v === null) indeterminate = true;
	}
	return indeterminate ? { verdict: null, unknown } : { verdict: true, unknown: [] };
}

// A clause is a comma-OR. One satisfied term settles it as true even if siblings
// were unparseable. Only when NOTHING known matched does an unknown term matter:
// it might have been the term that matched, so the clause is null, not false.
function evalClause(c, mon, kw, outputLocale, unknown) {
	const unresolved = [];
	for (const raw of c.split(',')) {
		const t = raw.trim();
		if (!t) continue; // dangling/doubled separators carry no predicate
		const negated = t.startsWith('!');
		const term = negated ? t.slice(1) : t;
		const v = evalTerm(term, mon, kw, outputLocale);
		if (v === null) {
			unresolved.push(t);
			continue;
		}
		if (negated ? !v : v) return true;
	}
	if (unresolved.length === 0) return false;
	if (unknown) unknown.push(...unresolved);
	return null;
}
function evalTerm(t, mon, kw, outputLocale) {
	if (t.startsWith('+')) {
		const name = t.slice(1).toLowerCase();
		return mon.families.includes(name);
	}
	// Universal: stars, year, dex#
	let m = t.match(/^(\d+)(?:-(\d+))?\*$/);
	if (m) {
		const lo = +m[1],
			hi = m[2] ? +m[2] : lo;
		return mon.star >= lo && mon.star <= hi;
	}

	// Locale-driven IV ranges
	const ivAtkRe = new RegExp(`^(\\d+)(?:-(\\d+))?${escapeRegex(kw.iv.atk)}$`);
	m = t.match(ivAtkRe);
	if (m) {
		const lo = +m[1],
			hi = m[2] ? +m[2] : lo;
		return mon.atk >= lo && mon.atk <= hi;
	}
	const ivDefRe = new RegExp(`^(\\d+)(?:-(\\d+))?${escapeRegex(kw.iv.def)}$`);
	m = t.match(ivDefRe);
	if (m) {
		const lo = +m[1],
			hi = m[2] ? +m[2] : lo;
		return mon.def >= lo && mon.def <= hi;
	}
	const ivHpRe = new RegExp(`^(\\d+)?(-)?(\\d+)?${escapeRegex(kw.iv.hp)}$`);
	m = t.match(ivHpRe);
	if (m && (m[1] || m[3])) {
		const lo = m[1] ? +m[1] : 0;
		const hi = m[3] ? +m[3] : m[2] ? 99 : lo;
		return mon.hp >= lo && mon.hp <= hi;
	}

	// Locale-driven numeric (distance, age, year, cp, buddy, mega, dynamax move)
	const distRe = new RegExp(`^${escapeRegex(kw.numeric.distance)}(\\d+)-?$`);
	m = t.match(distRe);
	if (m) return (mon.distance || 0) >= +m[1];
	const cpRe = new RegExp(`^${escapeRegex(kw.numeric.cp)}-?(\\d+)$`);
	m = t.match(cpRe);
	if (m) return (mon.wp || 9999) <= +m[1];
	// CP floor (>= N) — trailing dash. Disjoint from cpRe (which ends in a
	// digit), so ordering is safe. Used by the Rocket lenient pool (cp3500-).
	// Default 0 so an unknown-CP fixture FAILS the floor (mirror of the <= 9999).
	const cpFloorRe = new RegExp(`^${escapeRegex(kw.numeric.cp)}(\\d+)-$`);
	m = t.match(cpFloorRe);
	if (m) return (mon.wp || 0) >= +m[1];
	const ageRe = new RegExp(`^${escapeRegex(kw.numeric.age)}-(\\d+)$`);
	m = t.match(ageRe);
	if (m) return (mon.ageDays || 9999) <= +m[1];
	const yearRe = new RegExp(`^${escapeRegex(kw.numeric.year)}(\\d+)-$`);
	m = t.match(yearRe);
	if (m) return (mon.year || 0) >= 2000 + +m[1];
	m = t.match(/^(\d+)$/);
	if (m) return mon.dex === +m[1];

	// Locale-driven keyword tokens
	// Levelled tokens read `mon.buddyLevel` / `mon.dyna{Atk,Wall,Spirit}` when the
	// mon carries them, else the boolean flags the older fixtures set: a buddy
	// counts as level 1, a Dynamax-capable mon has Max Attack 1. Guard and
	// Spirit have no value until unlocked, so a missing one is level 0.
	// `word2-` is "level 2 or more", `word1-2` a range (the Max Move upgrade
	// tool), `word3` one exact level.
	const levelOf = (n, re) => {
		const lm = t.match(re);
		if (!lm) return undefined;
		const lo = +lm[1];
		if (!lm[2]) return n === lo;
		return lm[3] ? n >= lo && n <= +lm[3] : n >= lo;
	};
	const buddyLevel = mon.buddyLevel ?? (mon.flags?.buddy ? 1 : 0);
	const dynaAtk = mon.dynaAtk ?? (mon.flags?.dynamaxCapable ? 1 : 0);
	for (const [n, word] of [
		[buddyLevel, kw.numeric.buddy],
		[dynaAtk, kw.flag.dynamax_move],
		[mon.dynaWall || 0, kw.flag.dynamax_wall],
		[mon.dynaSpirit || 0, kw.flag.dynamax_spirit],
	]) {
		if (!word) continue;
		const v = levelOf(n, new RegExp(`^${escapeRegex(word)}([0-5])(?:(-)([0-5])?)?$`));
		if (v !== undefined) return v;
	}
	if (t === `${kw.flag.mega}1-`) return !!mon.flags?.megaEvolved;
	if (t === `${kw.flag.mega}0`) return !mon.flags?.megaEvolved;
	// `#` = carries ANY tag; `#name` = carries a tag starting with `name`. The
	// prefix semantics are what buildFilters itself banks on when it emits a
	// per-buddy `!#<prefix>` guard. Without this branch every named-tag clause
	// (`!#Trade`, league tags, custom protected tags, buddy prefixes) was
	// unparseable — see evalFilterDetailed.
	if (t === '#') return !!mon.flags?.tagged || (mon.tags || []).length > 0;
	if (t.startsWith('#')) {
		const want = t.slice(1).toLowerCase();
		if (!want) return !!mon.flags?.tagged || (mon.tags || []).length > 0;
		return (mon.tags || []).some((tag) => String(tag).toLowerCase().startsWith(want));
	}
	if (t === '@3move') return !mon.flags?.doubleMoved; // INVERTED per game
	if (t === `@${kw.flag.special_move}`) return !!mon.flags?.legacyMove;
	// A named move (`@frustration`), the common-candy tier (`candykm1`) and
	// "can evolve now" are answered only for a mon that carries the field
	// (`moves`, `candyKm`, `flags.canEvolve`); otherwise they stay unknown, as
	// before, so the verify panel never turns "can't tell" into a confident no.
	// Not the slot forms (`@1mudshot`, `@3move`) or a move type (`@ground`): those
	// mean something else in the game and stay unknown here.
	if (t.startsWith('@') && Array.isArray(mon.moves) && !/^@\d/.test(t) && !typeKeyFromKeyword(t.slice(1), outputLocale)) {
		const want = t.slice(1).toLowerCase();
		return mon.moves.some((mv) => String(mv).toLowerCase() === want);
	}
	// `candykm1` is the exact tier; `candykm3-` (trailing dash) is "3 km or
	// more", the shape the shadow gradient's cheap-purify clause emits.
	const candyKmRe = new RegExp(`^${escapeRegex(kw.numeric.candy_km)}(\\d+)(-)?$`);
	m = t.match(candyKmRe);
	if (m) return mon.candyKm == null ? null : m[2] ? mon.candyKm >= +m[1] : mon.candyKm === +m[1];
	if (t === kw.flag.evolvable) return mon.flags && 'canEvolve' in mon.flags ? !!mon.flags.canEvolve : null;

	// Universal league tags
	if (t === 'ⓤ') return !!mon.flags?.leagueU;
	if (t === 'ⓖ') return !!mon.flags?.leagueG;
	if (t === 'ⓛ') return !!mon.flags?.leagueL;

	// Locale-driven flag tokens (favorite, shiny, lucky, legendary, mythical, ...)
	const flagKey = flagKeyFromKeyword(t, outputLocale);
	if (flagKey && FLAG_TO_MON[flagKey]) {
		return !!mon.flags?.[FLAG_TO_MON[flagKey]];
	}

	// Locale-driven type checks (psychic, ice, dark, ...)
	const typeKey = typeKeyFromKeyword(t, outputLocale);
	if (typeKey) {
		return (mon.types || []).includes(typeKey);
	}

	// Bare species-name literal — the EXACT-species selector that buddy unions
	// ("corasonn,dratini"), regional collector protections ("!corasonn"), and
	// scoped guards ("!Corasonn,!geist") emit. Went unrecognized (→ null-skip,
	// clause always false) since exact targets stopped being +family selectors.
	// Resolve in any locale, then compare identity: dex when the mon carries
	// one, else canonical name against the mon's own species (families[0] in
	// the verify tester). Checked LAST so localized flag/type keywords that
	// shadow a species name keep their filter meaning.
	const speciesInfo = resolveSpeciesInfo(t);
	if (speciesInfo) {
		if (mon.dex) return mon.dex === speciesInfo.dex;
		const own = mon.species || (mon.families || [])[0] || '';
		return own !== '' && (resolveSpecies(own) || String(own).toLowerCase()) === (resolveSpecies(t) || t.toLowerCase());
	}

	return null;
}

// ─── STORAGE ──────────────────────────────────────────────────────────────

const KEY_HUNDOS = 'pogo:hundos';
const KEY_LUCKIES = 'pogo:luckies';
const KEY_TOP_ATTACKERS = 'pogo:topAttackers';
const KEY_TOP_MAX_ATTACKERS = 'pogo:topMaxAttackers';
const KEY_CONFIG = 'pogo:config';
// When the data a sync link or backup carries last changed on this device, as
// an ISO timestamp. Read when a sync link arrives, to warn that the device has
// changes newer than the link (src/sync-link.js). Absent until the first change.
const KEY_CHANGED_AT = 'pogo:changedAt';
function readChangedAt() {
	try {
		const raw = localStorage.getItem(KEY_CHANGED_AT);
		return raw ? JSON.parse(raw) : null;
	} catch {
		return null;
	}
}
const KEY_ONBOARDED = 'pogo:onboarded';
const KEY_CHANGELOG_SEEN = 'pogo:changelogSeen';
// One flag per filter area: which area's help sheet opened on its own. Only
// the first area a user reaches ever does, so at most one is true. Lives
// beside pogo:onboarded rather than in the config, so an export
// never carries it and a reset of the filters leaves it alone.
const KEY_HELP_SEEN = 'pogo:helpSeen';
const HELP_SEEN_DEFAULT = Object.freeze(Object.fromEntries(FILTER_AREAS.map((area) => [area, false])));
// Storage may hold anything (an old shape, a foreign write): keep exactly the
// four area booleans, every other value reads as "not seen".
export function helpSeenFrom(value) {
	const src = value && typeof value === 'object' ? value : {};
	return Object.fromEntries(FILTER_AREAS.map((area) => [area, src[area] === true]));
}

// iOS Safari (regular tab) refuses Storage API persistence at the WebKit
// level: navigator.storage.persist() resolves with false immediately, no
// prompt. The only durable-storage path on iOS is Add to Home Screen
// (standalone), which switches WebKit to a different storage policy.
// iPadOS in desktop-mode reports as "Macintosh" but exposes touch — that's
// why we also probe maxTouchPoints.
function isIOSNonStandalone() {
	if (typeof navigator === 'undefined') return false;
	const ua = navigator.userAgent || '';
	const isIOS = /iPad|iPhone|iPod/.test(ua) || (ua.includes('Macintosh') && navigator.maxTouchPoints > 1);
	if (!isIOS) return false;
	const standalone =
		window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true;
	return !standalone;
}

// Storage shim: was window.storage in the Claude.ai artifact runtime.
// In the standalone app we use localStorage directly. Same async API for
// minimal code change.
async function loadJSON(key, fallback) {
	try {
		const raw = localStorage.getItem(key);
		return raw == null ? fallback : JSON.parse(raw);
	} catch {
		return fallback;
	}
}
async function saveJSON(key, value) {
	try {
		localStorage.setItem(key, JSON.stringify(value));
	} catch {}
}

// ─── REGIONAL MAP DATA (from KMZ — u/zoglandboy / u/Mattman243 / pokemoncalendar.com) ───

const VIEW_W = 800,
	VIEW_H = 400;

// Real polygon geometry from PoGo Regional Map KMZ. NOT rendered visually —
// used only for point-in-polygon hit testing when the user taps the map.
const POGO_REGIONS_KMZ = JSON.parse(
	`[{"folder":"Type 5 [Trios (Big Three Regions)]","name":"Pom-Pom Oricorio/Yellow Flabébé/Panpour/Azelf","english":["Pom-Pom Oricorio","Yellow Flabébé","Panpour","Azelf"],"german":["Choreogel (Cheerleading)","Flabébé (gelb)","Sodamak","Tobutz"],"geometry":{"type":"Polygon","coordinates":[[[179.9788423,85.0371116],[179.4930617,-84.9676454],[-26.1197931,-85.0824329],[-23.203125,85.0207077],[179.9788423,85.0371116]]]}},{"folder":"Type 5 [Trios (Big Three Regions)]","name":"Sensu Oricorio/Blue Flabébé/Pansage/Uxie","english":["Sensu Oricorio","Blue Flabébé","Pansage","Uxie"],"german":["Choreogel (Buyo)","Flabébé (blau)","Vegimak","Selfe"],"geometry":{"type":"Polygon","coordinates":[[[90.9771923,85.0570722],[90.1036767,64.613503],[90.0457357,54.6777412],[89.9924066,48.9758687],[89.9896598,48.7599692],[89.9855392,48.6085576],[89.9842279,48.3717998],[90.0020807,22.0296934],[86.8261326,-85.0575818],[179.4930617,-84.9676454],[179.9788423,85.0371116],[90.9771923,85.0570722]]]}},{"folder":"Type 5 [Trios (Big Three Regions)]","name":"Baile Oricorio/Red Flabébé/Pansear/Mesprit","english":["Baile Oricorio","Red Flabébé","Pansear","Mesprit"],"german":["Choreogel (Flamenco)","Flabébé (rot)","Grillmak","Vesprit"],"geometry":{"type":"Polygon","coordinates":[[[86.8261326,-85.0575818],[89.9918303,48.9656349],[90.0462269,56.2339545],[90.9771923,85.0570722],[-23.203125,85.0207077],[-23.1787953,84.9056643],[-24.2386427,65.8003482],[-26.1197931,-85.0824329],[86.8261326,-85.0575818]]]}},{"folder":"Type 4 [Hemispheric Regionals]","name":"Chatot - Type 4 [Hemispheric Regional]","english":["Chatot"],"german":["Plaudagei"],"geometry":{"type":"Polygon","coordinates":[[[78.4737327,-0.0655574],[77.0587661,-65.8269101],[83.4967544,-65.9536888],[92.0660904,-65.9536888],[102.4371841,-65.9536888],[114.7858169,-65.9536888],[125.6403091,-65.9536888],[137.4933308,-65.9705568],[171.7706746,-65.9705568],[-152.1941692,-65.9705568],[-114.4012004,-65.9705568],[-85.0457317,-65.9705568],[-49.0105754,-65.9705568],[-12.9754192,-65.9705568],[12.9523152,-65.7909809],[27.4542683,-65.7909809],[50.8331746,-65.718798],[77.0245808,-65.8269967],[78.4692215,-0.066183],[-28.6095949,-0.0750637],[-120.5886795,-0.0690087],[145.7979514,-0.0655574],[78.4737327,-0.0655574]]]}},{"folder":"Type 3 [Paired Regional Line]","name":"Type 3 [Paired Regional Line]","english":["Type 3 [Paired Regional Line]"],"german":["Type 3 [Paired Regional Line]"],"geometry":{"type":"LineString","coordinates":[[-29.0478436,85.0397427],[-29.1357322,33.3213485],[-21.3835305,33.3385554],[-14.5557243,33.3327905],[-6.5154841,33.496424],[1.1645508,33.5413946],[9.3965509,33.5230259],[17.5122071,33.3947592],[26.916504,33.3764123],[36.2400056,33.3935447],[43.59375,33.4497766],[49.5074177,33.4598794],[54.5800781,33.4864354],[53.437502,-85.0207077]]}},{"folder":"Type 3 [Paired Regional Line]","name":"Type 3 [Paired Meridian Line]","english":["Type 3 [Paired Meridian Line]"],"german":["Type 3 [Paired Meridian Line]"],"geometry":{"type":"LineString","coordinates":[[-0.0015,-85.051],[-0.0015,51.4779],[-0.0015,85.05]]}},{"folder":"Type 1 [Geographical Regionals]","name":"Maractus/Heracross","english":["Maractus","Heracross"],"german":["Maracamba","Skaraborn"],"geometry":{"type":"Polygon","coordinates":[[[-28.7126839,-60.8079488],[-29.0003358,28.8387285],[-31.0039204,28.8426785],[-33.0184819,28.8445857],[-35.0099838,28.8333665],[-37.0025528,28.8387736],[-39.0055406,28.8446463],[-41.002899,28.8384495],[-43.0042338,28.8359558],[-45.0014522,28.8457198],[-46.9920227,28.8428544],[-49.0138632,28.8378503],[-51.0134117,28.8391466],[-53.0015012,28.8433519],[-56.9979247,28.8399738],[-57.9907668,28.8371582],[-59.0015822,28.8384688],[-60.005754,28.8350249],[-60.9975612,28.8427744],[-61.9998994,28.8399356],[-62.9998658,28.839383],[-63.9996692,28.8398557],[-65.0000689,28.8399257],[-65.9992077,28.8401876],[-67.0000958,28.8401086],[-68.0000649,28.8399587],[-68.9999796,28.8402988],[-70.0003426,28.8401009],[-71.4878807,28.844786],[-72.4378771,28.8476871],[-73.4042996,28.8390047],[-76.3887972,28.8366705],[-79.2558588,28.8595511],[-81.0000026,28.8405108],[-82.0008589,28.8382549],[-83.5955598,28.8437688],[-85.5989242,28.8407351],[-87.1683985,28.8478368],[-88.7602735,28.8450618],[-90.2696907,28.8437939],[-91.5015451,28.8435616],[-92.7155388,28.8431238],[-93.7681432,28.8423097],[-95.1296132,28.8414159],[-96.9952763,28.8486886],[-99.5711717,28.8373746],[-100.7334133,28.8302342],[-101.8403142,28.83693],[-103.0372329,28.8386833],[-104.0691416,28.8168433],[-106.1237099,28.838453],[-107.9099433,28.8397707],[-108.4255453,28.8395984],[-108.8930633,28.8433065],[-109.811583,28.8412668],[-111.6679274,28.8419586],[-113.4914062,28.8465438],[-116.0492626,28.8602196],[-117.6440143,28.8458629],[-119.1353522,28.845896],[-120.9994904,28.8407632],[-123.9999279,28.8391765],[-125.0000215,28.8373549],[-125.9963467,28.8409241],[-127.0080506,28.8337881],[-128.0006884,28.8302599],[-128.9933704,28.8288623],[-129.2406481,-60.4394174],[-123.3079167,-60.5951658],[-115.2413217,-60.6442764],[-106.8736263,-60.6542888],[-97.5777026,-60.6538503],[-91.1512129,-60.8224591],[-86.1420809,-60.8023277],[-78.4595209,-60.8445596],[-68.6119016,-60.8928151],[-61.8343977,-60.8234963],[-50.4218225,-60.7841079],[-40.5706879,-60.9342487],[-28.7126839,-60.8079488]]]}},{"folder":"Type 1 [Geographical Regionals]","name":"Kangaskhan","english":["Kangaskhan"],"german":["Kangama"],"geometry":{"type":"Polygon","coordinates":[[[154.6435546,-50.0359736],[154.2480469,-0.3955047],[139.7460938,-0.5273363],[139.7460938,-10.9196178],[124.9907865,-11.1567369],[118.1733601,-10.983058],[111.6210938,-11.0921659],[111.4453125,-50.0641917],[120.7617188,-50.0641917],[124.994723,-50.1057947],[129.3750001,-50.0641917],[136.7578125,-49.9512199],[144.6679688,-50.0641917],[150.6445313,-50.0641917],[154.6435546,-50.0359736]]]}},{"folder":"Type 1 [Geographical Regionals]","name":"Relicanth","english":["Relicanth"],"german":["Relicanth"],"geometry":{"type":"Polygon","coordinates":[[[154.6435546,-50.0359736],[158.0273438,-50.0641917],[162.3779297,-50.1768981],[165.1068748,-50.2661105],[168.0029297,-50.1768982],[171.5185547,-50.2893392],[175.78125,-50.2893393],[-179.1142346,-50.2654442],[-172.6369959,-50.3012819],[-167.1034055,-50.2131875],[-162.4912283,-50.2328883],[-156.4453165,-50.0641918],[-156.7749163,-13.132979],[-163.0334483,-13.1266564],[-167.4799992,-13.0095058],[-175.1374124,-13.0690463],[175.7153341,-12.9403221],[169.2334025,-12.8867798],[162.1911662,-12.8867798],[154.2919942,-12.8010882],[154.6435546,-50.0359736]]]}},{"folder":"Type 1 [Geographical Regionals]","name":"Torkoal","english":["Torkoal"],"german":["Qurtel"],"geometry":{"type":"Polygon","coordinates":[[[52.7453632,1.9661667],[60.3815883,1.8864211],[71.2804828,1.9915931],[79.7167969,1.845384],[91.3472203,1.8333542],[98.5787908,1.7590192],[100.4509769,1.7386207],[102.4442077,1.711366],[103.5193966,1.7166697],[104.4545042,1.7215441],[106.5938691,1.7132064],[109.9302184,1.7321508],[111.9561768,1.7067483],[112.1704141,44.4494676],[112.1173677,50.5577109],[105.4840983,50.5324609],[99.148713,50.5162291],[92.1655657,50.5085978],[86.3053298,50.4299745],[79.371408,50.3882202],[73.5753126,50.416405],[67.9900495,50.3808714],[62.567102,50.3851389],[57.6802124,50.3430302],[53.2122924,50.3769995],[52.7453632,1.9661667]]]}},{"folder":"Type 1 [Geographical Regionals]","name":"Tropius","english":["Tropius"],"german":["Tropius"],"geometry":{"type":"Polygon","coordinates":[[[-29.1432522,36.7850711],[-28.8147581,-49.4355627],[-21.433732,-49.5437028],[-12.8320312,-49.6107099],[-3.5617921,-49.7415299],[4.921875,-49.6107099],[15.6445313,-49.6107099],[23.203125,-49.2678046],[31.1132813,-49.2678046],[39.6936035,-49.3752201],[46.6918945,-49.4109732],[52.157406,-49.2734073],[53.0914729,36.6774152],[52.097168,36.7300795],[50.690918,36.7036596],[46.7028809,36.7388841],[43.2476807,36.7432861],[39.7595215,36.7388841],[36.0351563,36.7212739],[32.1459961,36.7212739],[29.0017068,36.7002903],[25.452919,36.7245761],[21.9946289,36.7388841],[17.7319336,36.7388841],[13.458252,36.7124672],[10.8764648,36.7476877],[7.0000631,36.7002758],[3.3837891,36.7124672],[-0.3405762,36.7300795],[-2.2638135,36.7122808],[-4.0934758,36.722256],[-5.6855589,36.7460958],[-7.2729492,36.7608913],[-10.5194092,36.7608913],[-13.5406494,36.782892],[-16.8035888,36.7960895],[-20.5718994,36.782892],[-24.3951416,36.7916906],[-29.1432522,36.7850711]]]}},{"folder":"Type 1 [Geographical Regionals]","name":"Farfetch'd","english":["Farfetch'd"],"german":["Porenta"],"geometry":{"type":"Polygon","coordinates":[[[112.2363707,21.0724084],[116.267753,21.041066],[120.2716707,21.0755242],[124.1547096,21.0782104],[128.3788226,21.0698857],[132.7239722,21.0913307],[137.2781571,21.1321598],[141.227315,21.1515131],[146.3094692,21.1897179],[149.8515658,21.2484025],[152.4695452,21.2458494],[154.7355133,21.2638365],[154.5874152,48.478032],[150.1594106,48.4052644],[145.6498147,48.3771996],[139.770296,48.3925578],[134.487265,48.3680023],[129.748832,48.367673],[124.9151903,48.3664688],[119.8363995,48.3635568],[116.0626359,48.3723472],[112.0959005,48.3707026],[112.2363707,21.0724084]]]}},{"folder":"Type 1 [Geographical Regionals]","name":"Sigilyph","english":["Sigilyph"],"german":["Symvolara"],"geometry":{"type":"Polygon","coordinates":[[[19.3452587,39.811537],[19.332032,38.8462217],[25.1577296,31.6611084],[25.0973048,31.6260348],[25.0780787,31.5535073],[24.8583521,31.4012506],[24.885818,31.2651819],[24.8693385,31.1712268],[25.0286402,30.7708791],[24.9297633,30.487273],[24.7100367,30.1458518],[24.9901881,29.2487944],[24.9943556,21.9964122],[31.3005079,22.0065984],[31.4488234,22.2406793],[31.5092482,22.1898253],[31.4048781,22.0065984],[37.0247159,21.9759484],[36.1375357,27.3199596],[35.9178091,29.5035957],[35.945275,31.5709639],[35.891936,31.9680917],[34.8616611,32.3582582],[31.5425417,33.8918277],[26.9118043,37.1918091],[26.4271827,37.8239696],[26.6455318,39.0216347],[26.4342401,40.1524457],[25.9672679,40.6711027],[26.3435497,40.9164648],[26.354536,41.2477097],[26.6182079,41.3302599],[26.6291942,41.5937186],[26.2227001,41.7496405],[26.0579051,41.729146],[25.816206,41.7332454],[25.4756298,41.7250464],[24.9592724,41.7332455],[24.6846142,41.7414435],[24.3330517,41.7250463],[23.5475292,41.7209464],[22.7674999,41.7209465],[22.2181835,41.7332455],[21.6242351,42.053723],[21.4222728,42.0567402],[20.8256664,41.8970075],[20.4977198,41.7584865],[20.0813427,41.7004428],[19.2024364,41.6963413],[19.1914501,41.3385092],[19.2024365,41.0988561],[19.1914501,40.8500155],[19.2134227,40.6335948],[19.2463817,40.5000631],[19.2683544,40.316022],[19.323286,40.0726541],[19.3452587,39.811537]]]}},{"folder":"Type 1 [Geographical Regionals]","name":"Tauros","english":["Tauros"],"german":["Tauros"],"geometry":{"type":"Polygon","coordinates":[[[-62.6981825,28.8445398],[-62.8481171,52.0054047],[-63.2573713,52.0037827],[-63.7378819,51.9994762],[-64.4194369,51.9990793],[-64.9109279,52.0016288],[-65.429802,52.0062566],[-66.4145651,51.9994221],[-67.6554899,51.9969],[-68.4822449,52.0026605],[-69.5116346,52.0133904],[-69.9579592,52.0137245],[-70.6946856,51.9932767],[-71.8748781,51.9975447],[-73.9580435,51.9804658],[-75.3060432,51.9804309],[-76.1178445,51.9878938],[-77.1583682,51.9957354],[-77.9075456,52.0016725],[-78.3071278,52.0001727],[-78.6905126,51.9981522],[-79.45816,52.0049625],[-80.3506581,52.0192006],[-81.0746939,52.0267377],[-82.0307286,52.0174783],[-82.8914443,52.0089162],[-83.7152743,52.0184946],[-84.9422433,52.0146625],[-85.924956,52.0034694],[-87.1295952,52.0017378],[-88.2514299,52.0117435],[-89.4583413,52.0204869],[-90.7548885,52.0101238],[-92.1496536,51.9931606],[-93.2990015,51.9993943],[-93.9371159,52.0044191],[-94.551186,51.9950674],[-94.9074249,51.9904954],[-95.582477,51.9973399],[-96.0395531,51.994354],[-96.6505118,51.9965269],[-97.5041855,52.0078736],[-98.6142635,52.0231562],[-99.9904715,52.0284745],[-100.5386593,52.0183937],[-100.9741831,52.0159875],[-101.5111785,52.0178867],[-101.7818663,52.0141983],[-102.5375993,52.0091147],[-103.478188,52.0134692],[-103.9638903,52.0104674],[-104.3410526,52.0128156],[-104.7649122,52.017303],[-105.1346408,52.0228441],[-105.4455277,52.0226371],[-105.8277341,52.0216675],[-106.3306878,52.0185641],[-106.663113,52.0182406],[-107.4608763,52.0178845],[-107.8954091,52.0197334],[-109.0594264,52.0064121],[-109.7367911,52.0090744],[-110.7663496,52.0099515],[-111.3946285,52.0068604],[-112.6145388,52.0085099],[-113.8198416,52.0185119],[-115.409954,52.0228131],[-116.9985247,52.0108539],[-118.9132609,52.0096775],[-120.9591053,52.0103634],[-124.1664122,52.0220991],[-126.4804707,52.0083551],[-129.406906,52.0470712],[-128.9843308,28.8320727],[-127.9916179,28.8335311],[-126.9989489,28.8371191],[-125.9872129,28.844315],[-124.9908547,28.8408038],[-123.9907278,28.8426825],[-120.9901869,28.8444342],[-119.9917111,28.8444044],[-118.9895013,28.8437919],[-117.9900646,28.8439095],[-116.9919012,28.8452754],[-115.9932549,28.8480304],[-114.9942208,28.8458381],[-113.9912996,28.8458027],[-109.9919722,28.8445069],[-105.9911669,28.8441653],[-103.9907051,28.8432564],[-99.990369,28.8417632],[-98.0287243,28.8486587],[-97.0061875,28.8470795],[-95.9901076,28.8452835],[-91.9897197,28.8446589],[-87.9894034,28.84468],[-83.9896595,28.8446139],[-82.0008589,28.8382549],[-81.0000026,28.8405108],[-77.9885192,28.8449496],[-73.9886869,28.8447182],[-70.0003426,28.8401009],[-65.9992077,28.8401876],[-65.9875305,28.8447962],[-63.9879039,28.8444177],[-62.6981825,28.8445398]]]}},{"folder":"Type 1 [Geographical Regionals]","name":"Pachirisu","english":["Pachirisu"],"german":["Pachirisu"],"geometry":{"type":"Polygon","coordinates":[[[-51.2465545,70.2484435],[-64.318617,70.3891648],[-73.3124088,70.4963258],[-83.0549535,70.498633],[-92.9226511,70.5052488],[-100.2965151,70.5568918],[-114.2409737,70.3642874],[-126.9825731,70.2723088],[-139.1951946,70.1513385],[-152.8194494,70.2245787],[-164.3310537,70.2225052],[-177.2391023,70.2155618],[169.8505556,70.2061816],[157.6624196,70.2417241],[146.9690404,70.2415726],[137.3397908,70.2083194],[129.301766,70.1948432],[119.8298713,70.1754445],[108.1946569,70.0935009],[97.1380316,69.9378562],[86.9395483,70.0742043],[79.1749259,70.1927158],[68.6184122,70.2211917],[60.8457833,70.2036538],[53.6408717,70.2347072],[53.2232787,51.7372346],[61.8584701,51.7334294],[69.8364621,51.720933],[76.9254962,51.6799256],[83.1343521,51.7040547],[89.4013995,51.6432551],[96.4844281,51.7116091],[101.0014975,51.657683],[106.3918914,51.6283886],[111.8448624,51.6665148],[116.5778169,51.7157428],[120.8849629,51.7813005],[125.7690167,51.72023],[130.5228836,51.7631141],[138.7502881,51.7933421],[144.3377356,51.8291829],[150.9179817,51.826963],[157.5879027,51.6997998],[166.25318,51.7300823],[175.249209,51.912705],[-176.4702637,51.9280344],[-168.7749605,52.031642],[-160.7222092,52.1029519],[-150.5437768,52.0746591],[-142.9613354,52.0542054],[-136.2307457,52.003468],[-129.406906,52.0470712],[-125.2192777,52.0625262],[-120.8680013,52.0422204],[-117.3698897,52.0471706],[-113.3858473,52.0687081],[-110.1157983,52.0559769],[-105.7257016,52.054004],[-100.5252026,52.0435328],[-94.4411182,52.0262978],[-88.5626004,52.0575712],[-84.542311,52.0543008],[-79.3380562,52.0328387],[-73.4900913,52.0057617],[-69.9579592,52.0137245],[-66.3853772,52.0143383],[-63.2573713,52.0037827],[-60.3623456,51.9494106],[-54.8736641,51.9172342],[-51.0543203,51.90911],[-51.2465545,70.2484435]]]}},{"folder":"Type 1 [Geographical Regionals]","name":"Mr Mime/Mime Jr.","english":["Mr Mime","Mime Jr."],"german":["Pantimos","Pantimimi"],"geometry":{"type":"Polygon","coordinates":[[[-29.1405056,36.7850711],[-24.1671733,36.7784924],[-19.404602,36.7784924],[-14.6200562,36.7784924],[-10.5743409,36.7718924],[-7.9623413,36.7608913],[-6.7513612,36.7485787],[-5.5674779,36.7399849],[-4.79987,36.7291205],[-3.9561467,36.7178529],[-2.2391428,36.7040322],[-0.1730346,36.7124672],[4.2214966,36.7036596],[7.5723267,36.6948509],[12.9336548,36.6948509],[17.5369263,36.7124672],[21.0025277,36.7000656],[24.9964148,36.7326622],[28.7539673,36.7124672],[36.6531372,36.6948509],[43.1130982,36.7179913],[48.8699341,36.6948509],[53.0942195,36.6774152],[53.5557277,67.5813142],[47.9251099,67.6008493],[42.3220825,67.5547538],[37.0156861,67.5463631],[31.1929321,67.5337716],[25.8425904,67.5421667],[19.4155884,67.6050353],[12.9666138,67.6426763],[4.6060181,67.6593864],[-3.3082463,67.7418725],[-12.2909546,67.7261082],[-19.6847534,67.7011097],[-27.2323608,67.6802573],[-29.012146,67.7261082],[-29.1405056,36.7850711]]]}},{"folder":"Type 1 [Geographical Regionals]","name":"Bouffalant","english":["Bouffalant"],"german":["Bisofank"],"geometry":{"type":"Polygon","coordinates":[[[-73.8062973,42.7501784],[-77.7804633,42.7497062],[-77.7805706,38.299451],[-69.6122202,38.2765677],[-69.5682748,42.7692939],[-73.8062973,42.7501784]]]}},{"folder":"Type 1 [Geographical Regionals]","name":"Klefki","english":["Klefki"],"german":["Clavion"],"geometry":{"type":"Polygon","coordinates":[[[4.9043716,51.1396041],[2.5811475,51.1555567],[0.2602515,51.1479171],[-0.327061,51.139914],[-0.3253782,51.0626544],[-0.3194154,50.5075184],[-1.0124062,50.4947919],[-2.3486183,50.0100913],[-4.9414772,48.7116759],[-4.9854226,42.1948049],[-2.7442117,42.1948049],[-0.2832742,42.2110815],[0.8072301,42.2147195],[1.2569872,42.2171207],[1.4637488,42.5194975],[1.5735335,42.5176965],[1.9020399,42.2095219],[2.7709251,42.1948049],[8.5497337,42.3249009],[8.359721,49.6485873],[4.9043716,51.1396041]]]}},{"folder":"Type 1 [Geographical Regionals]","name":"Comfey","english":["Comfey"],"german":["Curelei"],"geometry":{"type":"Polygon","coordinates":[[[-160.9057817,23.0554244],[-161.015645,23.0503699],[-161.0376177,22.2239737],[-161.0705767,20.772501],[-161.0705767,19.0682984],[-161.081563,17.5560065],[-160.0598345,17.5036259],[-158.4887896,17.493148],[-156.4343462,17.493148],[-154.4018755,17.5350561],[-152.7539263,17.5560065],[-152.7978716,18.9020792],[-152.7868853,20.4434354],[-152.8198442,22.0204229],[-152.8198442,23.0857474],[-154.116231,23.0857474],[-155.2697954,23.0958536],[-156.5112505,23.0857474],[-158.1042681,23.0958536],[-159.4775591,23.0655328],[-160.9057817,23.0554244]]]}},{"folder":"Type 2 [Habitat-Based Regionals]","name":"Corsola/Pa’u Oricorio","english":["Corsola","Pa’u Oricorio"],"german":["Corasonn","Choreogel (Hula)"],"geometry":{"type":"Polygon","coordinates":[[[-9.8730602,31.1405201],[-15.9403397,30.9844594],[-20.189579,30.8801952],[-23.802537,30.9342908],[-28.64567,31.0092758],[-34.0963484,30.8901409],[-39.426738,30.828582],[-44.6014742,30.9156176],[-49.6031406,30.8120615],[-53.3472016,30.8296243],[-55.8638853,30.818043],[-58.8068607,30.7929712],[-61.8283727,30.7815837],[-64.1057336,30.8240551],[-66.2843656,30.8256618],[-68.3964003,30.8415856],[-71.1216886,30.8648288],[-73.8922327,30.9036423],[-76.6061928,30.9021854],[-79.6780482,30.930443],[-82.1168898,30.932255],[-84.2487434,30.9835443],[-86.8523484,30.9883056],[-89.2438965,31.0050124],[-91.0297149,31.0043649],[-92.8164803,31.0011573],[-94.2435175,30.9957742],[-95.4522558,30.9903655],[-97.4799473,30.9876793],[-98.7757055,30.9959298],[-100.9234648,27.0096587],[-100.0400649,22.3826332],[-101.2687294,20.9937268],[-104.2592833,24.474896],[-106.8102442,27.8625293],[-111.2273666,31.0519459],[-115.3513697,31.081647],[-117.3939438,31.0874676],[-119.1984618,31.1222558],[-122.3722559,31.1319945],[-126.1960924,31.1624648],[-131.4947178,31.1922318],[-139.8822028,31.2843323],[-145.4591375,31.2839777],[-155.2020422,31.312575],[-162.7126005,31.3995877],[-167.4612609,31.3617441],[-171.4315472,31.2318951],[-176.4400706,31.2135856],[179.1692626,31.173936],[174.0524992,31.2160826],[165.4890964,31.0286072],[160.4342741,30.9597223],[155.5141738,30.8661785],[150.0901759,30.8175575],[145.3815998,30.8292284],[141.4061321,30.8501124],[137.6676859,30.8552472],[133.9763724,30.866859],[130.1320517,30.895796],[126.6151981,30.9277537],[123.9974778,30.9565044],[121.7315405,30.9774533],[119.9762153,30.9791843],[119.4822065,29.2348055],[117.928279,27.1142978],[116.4967885,25.9576725],[115.2193979,24.7522335],[113.7492959,24.1417649],[111.7776431,23.7140653],[109.8817007,23.561248],[92.7431808,24.0928872],[90.3978269,24.4591837],[87.6307239,24.7685212],[85.6999548,24.1574274],[73.7226059,24.2159078],[72.0647136,24.9659701],[67.6514684,27.1955854],[62.3471546,27.9932575],[60.1037347,27.9522144],[57.2315282,28.561835],[54.176727,29.1549615],[52.5606432,31.0079201],[49.7380794,30.8439855],[44.7438127,30.7820179],[45.9741178,27.5570092],[48.768518,23.3022446],[52.2153465,21.1561647],[55.5309196,22.2955058],[54.6632579,20.3844527],[51.0451227,18.8237121],[45.8143578,16.948764],[44.8821521,18.0995502],[41.6638374,22.5410451],[38.6189052,26.0933813],[36.8434551,28.4869537],[35.258142,29.7517315],[33.5406249,31.1790328],[30.3539301,31.0598979],[27.6323001,31.1174246],[26.362672,31.192921],[23.704193,31.2472629],[21.0012214,31.2715175],[18.3919199,31.2726521],[15.8626621,31.2437797],[13.82018,31.2426341],[9.9582717,31.0975627],[11.8449804,30.8195168],[13.3757519,30.502565],[14.3954242,29.6490472],[16.1912139,29.0631292],[18.7789897,28.0479114],[20.6440146,28.0554983],[22.2545047,29.2621584],[22.8185884,30.4967223],[25.1016404,29.5437103],[28.9783511,28.8947811],[30.1158967,28.0202289],[32.0642181,23.9313349],[34.230276,20.1698059],[36.2115913,16.0309512],[41.2219555,8.5632616],[43.3809818,7.3593591],[44.090565,5.6629187],[40.0646189,2.7352649],[36.3951438,0.2568017],[35.8592962,-2.3905462],[36.8831946,-11.1572569],[37.0007472,-13.8184392],[33.8380723,-16.7348841],[31.7758851,-19.553338],[32.6872899,-22.6865188],[30.9055821,-23.9340014],[30.0281674,-25.7798741],[33.9431073,-25.8378162],[37.2509118,-25.8407001],[40.8028922,-25.8473073],[43.9081896,-25.8941862],[45.6245026,-25.9193263],[47.6947949,-25.9561292],[49.4898176,-25.9353591],[53.3486982,-25.9739475],[55.2132596,-26.0123918],[59.2452843,-26.0220039],[62.6465338,-26.011137],[66.299694,-25.8854081],[69.3405539,-25.9684893],[72.9738702,-25.7732303],[77.8478919,-25.7889412],[87.2241138,-25.9011762],[92.5305345,-26.1447776],[97.3919282,-26.2469562],[101.4153377,-26.0607277],[105.6521469,-26.1545034],[109.3609172,-26.1413373],[113.6090926,-26.0635771],[114.9633694,-26.0691184],[114.8896323,-22.9591519],[119.7889378,-21.3915166],[123.6841364,-17.9149865],[126.9228351,-15.9903977],[130.6806572,-15.9714886],[134.9236675,-15.5879592],[138.1647282,-17.6821249],[141.3681879,-18.4767463],[145.5715547,-18.7497148],[148.0921879,-21.7502209],[150.6500166,-24.1988793],[151.853642,-25.8026412],[153.0472339,-27.0721797],[156.873194,-27.0393387],[160.3934371,-27.0391951],[164.3315572,-27.1710527],[168.1206229,-27.1942641],[172.1627062,-27.0857387],[176.9902805,-26.9382684],[-172.2956982,-27.2560217],[-165.4342248,-27.0839054],[-157.1180891,-27.3828246],[-147.7651953,-27.2019117],[-133.7622327,-26.9706395],[-119.5669501,-26.7038461],[-106.9411339,-26.5642586],[-92.7051728,-26.6555626],[-82.2009483,-26.491401],[-77.0479595,-26.3582221],[-74.4724702,-26.3506146],[-70.4805681,-26.2021512],[-67.730384,-26.0516216],[-67.2426696,-22.0095771],[-67.699906,-16.22921],[-70.7117075,-13.7030529],[-74.6058639,-8.351967],[-76.3632214,-4.3242599],[-75.0591351,0.4602624],[-72.9448494,5.2373984],[-69.6291923,6.7288898],[-65.9274051,6.6565043],[-62.3645572,5.0828222],[-59.3131786,3.5354593],[-55.7854924,1.0547215],[-53.7318478,-1.1392688],[-50.8845203,-3.4198878],[-46.2468024,-4.6854824],[-37.4326971,-5.0147754],[-31.4062199,-5.0241429],[-25.30721,-5.0119669],[-18.7225409,-4.987044],[-13.3548468,-5.0002811],[-9.8725249,-4.8987376],[1.5368346,-4.5982864],[11.3112549,-4.4354411],[12.3565641,-4.4150876],[10.1557311,-1.0447361],[11.0848511,2.5290932],[10.1852768,5.8438644],[7.0741069,7.6479433],[2.7268913,9.0455965],[-4.4269965,6.9624321],[-10.0933303,9.2060823],[-12.0053514,11.0537785],[-12.8358667,13.4404954],[-13.1039698,14.3954109],[-13.110911,16.2011545],[-13.2036401,21.3364108],[-13.0046678,22.6730186],[-12.0904078,24.3326327],[-11.6732044,25.3200941],[-9.7877374,26.3047469],[-9.8730602,31.1405201]]]}},{"folder":"Type 2 [Habitat-Based Regionals]","name":"Carnivine","english":["Carnivine"],"german":["Venuflibis"],"geometry":{"type":"Polygon","coordinates":[[[-87.0406486,36.638558],[-87.2245764,24.8972135],[-79.8857092,24.777572],[-75.0956701,24.7775719],[-75.0216056,36.5591767],[-79.6907951,36.5503515],[-84.4039299,36.576824],[-87.0406486,36.638558]]]}},{"folder":"Type 1 [Geographical Regionals] (Future Region Predictions)","name":"Indian Ocean","english":["Indian Ocean"],"german":["Indian Ocean"],"geometry":{"type":"Polygon","coordinates":[[[52.8222675,1.9332268],[52.03125,-61.7731229],[59.765625,-61.7731229],[66.796875,-61.9389504],[74.53125,-61.9389504],[82.7929688,-61.9389505],[91.7578125,-61.7731229],[101.25,-61.7731229],[108.6328125,-61.6063964],[111.796875,-61.522695],[111.9561768,1.7067483],[103.0078125,1.7575368],[92.109375,1.9771466],[83.3203125,2.1088987],[76.3561664,2.0794282],[69.8737758,2.1060142],[61.2597656,1.9771466],[52.8222675,1.9332268]]]}},{"folder":"Type 1 [Geographical Regionals] (Future Region Predictions)","name":"Malay Archipelago","english":["Malay Archipelago"],"german":["Malay Archipelago"],"geometry":{"type":"Polygon","coordinates":[[[112.0222351,20.8938841],[111.6210938,-11.0921659],[118.1733601,-10.983058],[123.75,-11.0059045],[130.078125,-10.833306],[135.703125,-10.660608],[139.7460938,-10.9196178],[139.7460978,20.9614396],[133.7695333,20.9614396],[128.5620178,20.9409197],[123.0249063,20.9203969],[117.8173868,20.8177411],[112.0222351,20.8938841]]]}},{"folder":"Type 1 [Geographical Regionals] (Future Region Predictions)","name":"Greenland","english":["Greenland"],"german":["Greenland"],"geometry":{"type":"Polygon","coordinates":[[[-62.8899613,29.0921022],[-56.8652344,29.0753752],[-48.8671875,28.9216313],[-37.8768593,29.0766214],[-28.1397269,29.1436267],[-28.0780564,67.6930404],[-22.2964334,67.6464554],[-13.2877821,67.6968464],[-0.4255646,67.7617242],[9.4021206,67.6848782],[19.0294378,67.6281471],[27.8880865,67.5133968],[36.5751531,67.5613206],[44.9819703,67.5219765],[53.5529811,67.5813142],[51.9433614,85.0288468],[41.2207071,85.0359415],[29.8828125,85.0511288],[21.4453125,85.0207077],[11.6015625,85.0511288],[4.1524615,85.0806101],[-5.625,85.0511288],[-15.46875,85.0511288],[-23.203125,85.0207077],[-31.640625,85.0511288],[-39.2983701,85.0620929],[-49.5703125,85.0207077],[-56.25,85.0435409],[-62.9296875,85.0511288],[-62.8899613,29.0921022]]]}},{"folder":"Type 1 [Geographical Regionals] (Future Region Predictions)","name":"Eastern Pacific","english":["Eastern Pacific"],"german":["Eastern Pacific"],"geometry":{"type":"Polygon","coordinates":[[[-129.7049052,51.9163929],[-139.0429687,51.7270282],[-147.7001953,51.9442648],[-156.796875,52.0524905],[-172.7929687,51.5087425],[-177.1899046,51.6927994],[178.7695373,51.3443387],[179.4726563,-12.8546489],[-156.7749163,-13.132979],[-156.4453165,-50.0641918],[-143.0859375,-50.7364551],[-129.0234375,-50.7364552],[-129.7049052,51.9163929]]]}},{"folder":"Type 1 [Geographical Regionals] (Future Region Predictions)","name":"Western Pacific","english":["Western Pacific"],"german":["Western Pacific"],"geometry":{"type":"Polygon","coordinates":[[[178.7695373,51.3443387],[173.2763793,51.2344073],[167.3437521,51.3443387],[159.8730489,51.179343],[154.2476615,50.6799],[154.4676551,21.0836313],[139.7460958,20.9614396],[139.7460958,-0.5273363],[154.2480489,-0.3955047],[154.2919962,-12.8010882],[166.7147588,-12.8679333],[179.4726563,-12.8546489],[178.7695373,51.3443387]]]}},{"folder":"Type 1 [Geographical Regionals] (Future Region Predictions)","name":"Arctic","english":["Arctic"],"german":["Arctic"],"geometry":{"type":"Polygon","coordinates":[[[59.5656778,67.66648],[87.206391,67.5169917],[105.1411255,67.9642187],[123.4321834,67.9628762],[144.7952752,67.9310079],[154.8191355,68.0714537],[169.1494251,68.0950643],[-179.3346701,68.0662897],[-163.0147619,67.9028756],[-145.1916138,67.9678554],[-122.2691713,67.8123225],[-99.0510473,67.8127055],[-87.3749088,67.8100953],[-71.3334416,68.0944105],[-54.1980242,68.1040319],[-34.9641471,67.9635529],[-16.1833516,68.0693841],[-3.3109929,67.7418725],[6.8686002,68.0725594],[19.4128418,67.6050353],[37.0129395,67.5463631],[59.5656778,67.66648]]]}},{"folder":"Geoblock Region","name":"China Geoblock","english":["China Geoblock"],"german":["China Geoblock"],"geometry":{"type":"Polygon","coordinates":[[[118.599704,24.325883],[120.228212,24.0531],[120.395501,26.623242],[124.833977,26.249418],[124.361565,38.044059],[124.85595,38.044059],[125.482171,37.357356],[128.811028,39.550936],[98.408684,46.114308],[97.771477,44.975614],[96.431145,45.037754],[96.079582,43.877239],[94.255852,43.924735],[94.124016,42.693673],[85.12409,31.214182],[84.992254,28.624521],[87.27741,28.605232],[87.299382,27.811356],[92.682683,28.04432],[94.748113,29.316549],[96.37409,29.220711],[96.615789,28.566643],[97.714422,28.508734],[97.604558,23.676191],[100.59284,21.127004],[101.581609,22.939646],[104.503972,22.838434],[104.679754,23.625874],[106.789129,23.162048],[106.613347,21.842603],[114.090645,20.859728],[114.137337,21.872605],[113.474257,22.046109],[113.482031,22.258102],[113.592581,22.330529],[113.773842,22.469042],[113.94825,22.448102],[113.95855,22.515989],[114.041671,22.504941],[114.049224,22.502245],[114.055233,22.503118],[114.05755,22.505734],[114.057722,22.509382],[114.059352,22.513346],[114.062013,22.515329],[114.065189,22.516994],[114.068966,22.517152],[114.072055,22.517945],[114.074459,22.520244],[114.077841,22.529056],[114.079472,22.530563],[114.082004,22.531038],[114.084364,22.532109],[114.086896,22.534011],[114.088398,22.536192],[114.091531,22.537064],[114.093806,22.536271],[114.096123,22.534289],[114.097968,22.534289],[114.102346,22.534804],[114.104105,22.535121],[114.107667,22.533694],[114.109126,22.531356],[114.111787,22.529492],[114.114276,22.530523],[114.115993,22.531554],[114.116036,22.532902],[114.116422,22.534091],[114.117237,22.534447],[114.119297,22.534527],[114.120628,22.535478],[114.121786,22.537262],[114.125134,22.538926],[114.130687,22.541551],[114.138841,22.543216],[114.144248,22.54171],[114.14545,22.540838],[114.14854,22.542027],[114.148368,22.543374],[114.1506,22.546228],[114.151716,22.546704],[114.151458,22.547497],[114.150342,22.54718],[114.14957,22.548448],[114.149827,22.550905],[114.151544,22.550905],[114.15163,22.554948],[114.15635,22.554393],[114.159354,22.560576],[114.161586,22.562002],[114.163474,22.559228],[114.166049,22.559307],[114.167508,22.561368],[114.169654,22.561051],[114.170942,22.559387],[114.176521,22.560179],[114.177551,22.558515],[114.177722,22.555582],[114.181156,22.554234],[114.181842,22.555582],[114.18682,22.554551],[114.187078,22.555978],[114.195747,22.55582],[114.196433,22.557326],[114.201412,22.557564],[114.201669,22.556216],[114.207248,22.556533],[114.20905,22.557246],[114.213428,22.554948],[114.217977,22.555978],[114.221238,22.553045],[114.222097,22.55146],[114.227247,22.547814],[114.225616,22.545673],[114.226474,22.544167],[114.23716,22.545356],[114.246601,22.556097],[114.24952,22.5536],[114.299461,22.563223],[114.312164,22.578916],[114.426035,22.561983],[114.430155,22.389402],[114.511179,22.381783],[114.512553,21.760733],[114.144511,21.870378],[114.100848,20.857276],[118.451434,20.033746],[118.599704,24.325883]]]}},{"folder":"Confirmed Spawn Points","name":"Pansage Spawn","english":["Pansage Spawn"],"german":["Pansage Spawn"],"geometry":{"type":"Point","coordinates":[90.4858278,56.2348717]}},{"folder":"Confirmed Spawn Points","name":"Pansear Spawn","english":["Pansear Spawn"],"german":["Pansear Spawn"],"geometry":{"type":"Point","coordinates":[82.9378939,55.009464]}},{"folder":"Type 1 [Geographical Regionals]","name":"Hawlucha","english":["Hawlucha"],"german":["Resladero"],"geometry":{"type":"Polygon","coordinates":[[[-117.4,32.7],[-114.8,32.7],[-110.5,31.4],[-106.5,31.8],[-103.0,29.0],[-100.0,28.7],[-99.5,27.5],[-97.4,25.9],[-97.2,21.5],[-94.8,18.5],[-92.0,18.5],[-90.4,21.5],[-86.7,21.5],[-86.7,19.5],[-87.5,17.8],[-88.3,17.8],[-89.2,17.5],[-91.4,16.0],[-92.2,14.5],[-95.5,16.2],[-100.0,16.7],[-104.3,19.5],[-105.5,20.0],[-106.5,23.2],[-108.5,22.5],[-110.3,22.7],[-110.5,23.5],[-112.5,27.0],[-114.5,29.5],[-115.5,30.5],[-116.5,31.5],[-117.4,32.7]]]}},{"folder":"Type 1 [Geographical Regionals]","name":"Stonjourner","english":["Stonjourner"],"german":["Humanolith"],"geometry":{"type":"Polygon","coordinates":[[[-7.6,55.2],[-5.5,54.3],[-6.0,50.0],[-3.0,50.6],[0.5,50.9],[1.8,52.5],[0.0,53.7],[-1.5,55.0],[-1.7,56.0],[-2.0,57.7],[-3.5,58.7],[-5.0,58.6],[-6.5,58.0],[-7.5,57.0],[-6.4,55.9],[-5.3,54.8],[-7.6,55.2]]]}}]`,
);

// Hemispheric regionals not covered by a KMZ polygon. Two families:
//   - Type 3 paired (Zangoose/Seviper, Lunatone/Solrock) + Type 4 hemispheric
//     (Sawk/Throh, Heatmor/Durant) — KMZ ships only a LineString. Species
//     assignments here track the current Niantic rotation; update when Niantic
//     announces a swap (Leek Duck / GO Hub post the day-of). Last verified May 2026.
//   - Fixed hemispheric (Volbeat/Illumise + Ultra Beasts). No rotation —
//     Volbeat/Illumise + Stakataka/Blacephalon ride the same E/W L-line,
//     Celesteela/Kartana ride a N/S split at the equator.
// Polygons add intermediate vertices along the top/bottom edges so every
// consecutive lon step stays under 180° — otherwise unwrapRing flips the
// polygon inside-out across the antimeridian.

// Exact KMZ "Type 3 [Paired Regional Line]" vertices, traced top→south so the
// polygons below can splice them in either order without resampling. Source:
// POGO_REGIONS_KMZ entry of the same name (community KMZ by u/zoglandboy /
// u/Mattman243 / pokemoncalendar.com). DO NOT round — these are the canonical
// dividing-line coordinates and anyone right on the Mediterranean coast or in
// eastern Iran lands differently for a tenth of a degree.
const PAIRED_LINE_VERTICES = [
	[-29.0478436, 85.0397427],
	[-29.1357322, 33.3213485],
	[-21.3835305, 33.3385554],
	[-14.5557243, 33.3327905],
	[-6.5154841, 33.496424],
	[1.1645508, 33.5413946],
	[9.3965509, 33.5230259],
	[17.5122071, 33.3947592],
	[26.916504, 33.3764123],
	[36.2400056, 33.3935447],
	[43.59375, 33.4497766],
	[49.5074177, 33.4598794],
	[54.5800781, 33.4864354],
	[53.437502, -85.0207077],
];
const PAIRED_LINE_REV = [...PAIRED_LINE_VERTICES].reverse();
const PAIRED_LINE = {
	// Europe (above the line from -29°W to +54°E) + Asia + Oceania (east of the
	// line from +54°E south). Traces the KMZ vertices, then wraps back via the
	// antimeridian. Intermediate vertices on the top edge keep every consecutive
	// lon step under 180°.
	east: [...PAIRED_LINE_VERTICES, [180, -85], [180, 85], [90, 85], [0, 85], PAIRED_LINE_VERTICES[0]],
	// Complement: Americas + Greenland (west of the line above 33°N) + Africa +
	// S. Atlantic (west of the line below 33°N). Walks the KMZ line bottom→top
	// (so winding stays consistent), then wraps back via the antimeridian.
	west: [...PAIRED_LINE_REV, [-180, 85], [-180, -85], [-100, -85], [-30, -85], PAIRED_LINE_REV[0]],
};
// KMZ Chatot polygon top edge, traced verbatim. Used as the canonical N/S
// boundary for hemispheric Ultra Beasts (Celesteela south / Kartana north)
// so the dividing line matches the same KMZ source as everything else.
// Slight variation (±0.01°) — DO NOT round.
const EQUATOR_KMZ_VERTICES = [
	[-180, -0.0655574],
	[-120.5886795, -0.0690087],
	[-28.6095949, -0.0750637],
	[78.4737327, -0.0655574],
	[145.7979514, -0.0655574],
	[180, -0.0655574],
];
const EQUATOR_KMZ_VERTICES_REV = [...EQUATOR_KMZ_VERTICES].reverse();
const EQUATOR_SPLIT = {
	// Northern hemisphere — above the Chatot top edge to lat 85.
	north: [...EQUATOR_KMZ_VERTICES, [180, 85], [90, 85], [0, 85], [-90, 85], [-180, 85], EQUATOR_KMZ_VERTICES[0]],
	// Southern hemisphere — below the Chatot top edge to lat -85.
	south: [
		...EQUATOR_KMZ_VERTICES_REV,
		[-180, -85],
		[-90, -85],
		[0, -85],
		[90, -85],
		[180, -85],
		EQUATOR_KMZ_VERTICES_REV[0],
	],
};
// Iberian Peninsula ring — used standalone for Paldean Combat AND as a hole in
// the "Eastern minus Iberian" polygon below so Paldean Blaze auto-drops for
// Europe/Asia/Oceania users except in Iberian (where Combat takes priority).
const IBERIAN_RING = [
	[-9.6, 43.8], // NW Spain (Galicia)
	[-1.8, 43.5], // Bay of Biscay (Bilbao)
	[0.5, 42.9], // Pyrenees / Andorra
	[3.3, 42.5], // NE Spain (Costa Brava)
	[0.2, 39.0], // Valencia
	[-0.9, 37.6], // SE Spain
	[-2.0, 36.7], // Almeria
	[-5.4, 36.0], // Gibraltar
	[-7.4, 37.0], // S Portugal (Faro)
	[-9.0, 37.0], // SW Portugal (Sagres)
	[-9.6, 38.5], // Lisbon coast (Cabo Espichel)
	[-9.6, 41.0], // W Portugal coast
	[-9.0, 43.0], // NW Portugal
	[-9.6, 43.8], // close
];

// Squawkabilly's Green/Blue plumage split runs along the LITERAL prime
// meridian (0° longitude) — NOT the paired/hemispheric KMZ L-line above.
// London straddles it; Madrid and Lisbon land WEST (Blue side). Intermediate
// vertices keep every consecutive lon step under 180° for the antimeridian
// unwrap in pointInRegionGeom.
const PRIME_MERIDIAN_SPLIT = {
	east: [
		[0, 85],
		[90, 85],
		[180, 85],
		[180, -85],
		[90, -85],
		[0, -85],
		[0, 85],
	],
	west: [
		[0, 85],
		[0, -85],
		[-90, -85],
		[-180, -85],
		[-180, 85],
		[-90, 85],
		[0, 85],
	],
};

const POGO_REGIONS_ROTATING = [
	{
		folder: 'Type 4 [Hemispheric E/W, prime meridian] (manually maintained)',
		name: 'Eastern Hemisphere (0° meridian) — Green Plumage Squawkabilly',
		english: ['Green Plumage Squawkabilly'],
		german: ['Krawalloro (Grünfedrig)'],
		// Yellow + White Plumage spawn worldwide, so they carry no polygon —
		// only the two region-locked plumages appear on the map.
		geometry: { type: 'Polygon', coordinates: [PRIME_MERIDIAN_SPLIT.east] },
	},
	{
		folder: 'Type 4 [Hemispheric E/W, prime meridian] (manually maintained)',
		name: 'Western Hemisphere (0° meridian) — Blue Plumage Squawkabilly',
		english: ['Blue Plumage Squawkabilly'],
		german: ['Krawalloro (Blaufedrig)'],
		geometry: { type: 'Polygon', coordinates: [PRIME_MERIDIAN_SPLIT.west] },
	},
	{
		folder: 'Type 3/4 [Paired/Hemispheric] (E side, manually maintained)',
		name: 'Eastern paired/hemispheric (Europe + Asia + Oceania)',
		english: ['Zangoose', 'Sawk', 'Solrock', 'Heatmor', 'Volbeat', 'Stakataka'],
		german: ['Sengo', 'Karadonis', 'Sonnfel', 'Furnifraß', 'Volbeat', 'Muramura'],
		// Paired/hemispheric species DO cover Iberian per the canonical table —
		// Madrid catches Sengo/Karadonis/etc. locally. No Iberian carve-out here.
		geometry: { type: 'Polygon', coordinates: [PAIRED_LINE.east] },
	},
	{
		folder: 'Type 4 [Paldean Blaze region] (manually maintained)',
		name: 'Eastern Hemisphere minus Iberian — Paldean Tauros (Blaze)',
		english: [],
		german: [],
		// Paldean Blaze (Fighting/Fire) is locally caught throughout Eastern
		// Hemisphere EXCEPT Iberian Peninsula, where Combat takes priority. The
		// Iberian ring sits as an inner ring (hole) so Madrid/Lisbon land in the
		// outer-but-not-inner band and don't drop Blaze protection.
		typeChecks: [{ species: 'Tauros', type: 'fire' }],
		geometry: { type: 'Polygon', coordinates: [PAIRED_LINE.east, IBERIAN_RING] },
	},
	{
		folder: 'Type 3/4 [Paired/Hemispheric] (W side, manually maintained)',
		name: 'Western paired/hemispheric (Americas + Africa)',
		english: ['Seviper', 'Throh', 'Lunatone', 'Durant', 'Illumise', 'Blacephalon'],
		german: ['Vipitis', 'Jiutesto', 'Lunastein', 'Fermicula', 'Illumise', 'Kopplosio'],
		// Paldean Tauros (Aqua, Fighting/Water) — western hemisphere local. No
		// sub-regional carve-out for the Americas (the base Tauros region IS
		// inside, but base Tauros uses {Tauros, normal} not {Tauros, water}, so
		// there's no typeCheck conflict — both drop independently for a NY user).
		typeChecks: [{ species: 'Tauros', type: 'water' }],
		geometry: { type: 'Polygon', coordinates: [PAIRED_LINE.west] },
	},
	{
		folder: 'Ultra Beast [Hemispheric N/S] (manually maintained)',
		name: 'Northern Hemisphere Ultra Beast',
		english: ['Kartana'],
		german: ['Katagami'],
		geometry: { type: 'Polygon', coordinates: [EQUATOR_SPLIT.north] },
	},
	{
		folder: 'Ultra Beast [Hemispheric N/S] (manually maintained)',
		name: 'Southern Hemisphere Ultra Beast',
		english: ['Celesteela'],
		german: ['Kaguron'],
		geometry: { type: 'Polygon', coordinates: [EQUATOR_SPLIT.south] },
	},
	{
		folder: 'Type 1 [Sub-regional] (manually maintained)',
		name: 'Iberian Peninsula — Paldean Tauros (Combat)',
		english: [],
		german: [],
		// Paldean Tauros (Combat, Fighting only) — Iberian-local. No bare-species
		// entry: the base "Tauros" lives as a typeCheck {Tauros, normal} in the
		// regionals group, region-aware via the Tauros KMZ polygon below.
		typeChecks: [{ species: 'Tauros', type: 'fighting' }],
		geometry: { type: 'Polygon', coordinates: [IBERIAN_RING] },
	},
];

// Inject form-by-type typeChecks onto specific KMZ entries so the bare-species
// collector for that region can be replaced with a region-aware typeCheck.
// Keyed by KMZ "name" field — see POGO_REGIONS_KMZ above.
const KMZ_TYPE_CHECKS = {
	// Base Tauros (Normal type) is local in the US+Canada Tauros polygon; this
	// lets us protect it via a typeCheck {Tauros, normal} in the regionals group
	// instead of a bare "Tauros" collector that would over-protect Paldean forms.
	Tauros: [{ species: 'Tauros', type: 'normal' }],
};
const POGO_REGIONS_KMZ_TAGGED = POGO_REGIONS_KMZ.map((r) =>
	KMZ_TYPE_CHECKS[r.name] ? { ...r, typeChecks: KMZ_TYPE_CHECKS[r.name] } : r,
);
// Exported for scripts/check-a11y-keyboard.mjs, which asserts the map's
// keyboard region-jump can produce a valid centroid for every region.
export const POGO_REGIONS = [...POGO_REGIONS_KMZ_TAGGED, ...POGO_REGIONS_ROTATING];

// ─── Coiffwaff (Furfrou) trim regions ──────────────────────────────────────
// The in-game form change (25 candy + 10,000 stardust) offers the
// region-locked trims only while you are PHYSICALLY inside the region — but
// the cut sticks when you fly home, which makes it a travel to-do just like
// tagging regionals for trade. Debutante/Diamond/Star ride the same Big-Three
// trio polygons as the lake guardians; La Reine reuses the Klefki (France)
// polygon. Japan (Kabuki) and Egypt (Pharaoh) have no KMZ polygon, so they
// get hand-drawn coastal rings — loose traces that stay clear of Busan,
// Ulleungdo, and Sakhalin on the Japan side and hug Egypt's borders + Sinai
// on the other. Good enough for a travel tip, not a border treaty.
// (Natural/Matron/Dandy are global and Heart is event-only — no polygons.)
const JAPAN_MAIN_RING = [
	[129.2, 32.0], // west of Kyushu
	[129.5, 34.75], // Tsushima Strait — east of Busan
	[131.2, 38.3], // Sea of Japan — east of Ulleungdo
	[136.0, 41.5],
	[139.4, 44.3],
	[141.9, 45.65], // La Pérouse Strait — south of Sakhalin
	[145.9, 44.4], // NE Hokkaido — inside the Kuril line
	[146.3, 42.3],
	[142.5, 35.5], // Pacific side
	[140.5, 32.5], // Izu Islands
	[136.0, 32.5],
	[130.8, 30.0], // south of Kyushu
	[129.2, 32.0],
];
const RYUKYU_RING = [
	[122.6, 23.9], // east of Taiwan (Yonaguni)
	[130.5, 26.5],
	[131.0, 28.6], // Amami Islands
	[128.0, 28.6],
	[122.6, 25.3],
	[122.6, 23.9],
];
const EGYPT_RING = [
	[24.7, 31.9], // Mediterranean coast, Libyan border
	[34.25, 31.3], // Sinai Mediterranean coast, short of Gaza
	[34.9, 29.6], // Gulf of Aqaba
	[34.9, 27.7],
	[36.9, 22.0], // Red Sea coast down to the Sudan line
	[24.7, 22.0], // southern border
	[24.7, 31.9],
];
const kmzGeometry = (name) => POGO_REGIONS_KMZ.find((r) => r.name === name)?.geometry || null;
const FURFROU_TRIM_REGIONS = [
	{ trim: 'debutante', geometry: kmzGeometry('Pom-Pom Oricorio/Yellow Flabébé/Panpour/Azelf') },
	{ trim: 'diamond', geometry: kmzGeometry('Baile Oricorio/Red Flabébé/Pansear/Mesprit') },
	{ trim: 'star', geometry: kmzGeometry('Sensu Oricorio/Blue Flabébé/Pansage/Uxie') },
	{ trim: 'lareine', geometry: kmzGeometry('Klefki') },
	{ trim: 'kabuki', geometry: { type: 'MultiPolygon', coordinates: [[JAPAN_MAIN_RING], [RYUKYU_RING]] } },
	{ trim: 'pharaoh', geometry: { type: 'Polygon', coordinates: [EGYPT_RING] } },
].filter((e) => e.geometry);

// Trim keys locally unlockable at a location. Exported so
// scripts/verify-regionals.mjs can pin the boundaries (Paris vs Berlin,
// Cairo vs Athens, Tokyo vs Seoul).
export function computeFurfrouTrims(lonLat) {
	if (!lonLat) return [];
	return FURFROU_TRIM_REGIONS.filter((e) => pointInRegionGeom(lonLat, e.geometry)).map((e) => e.trim);
}

// Which hemisphere home sits in — 'north' | 'south', or null with no home set.
// Reuses the EQUATOR_SPLIT polygons rather than a bare `lat >= 0` so it agrees
// with the app's own equator (PoGo's Chatot KMZ line sits a hair below 0°).
// Exported for the city-table checks in scripts/verify-regionals.mjs.
export function computeHomeHemisphere(homeLocation) {
	if (!homeLocation) return null;
	if (pointInRegionGeom(homeLocation, { type: 'Polygon', coordinates: [EQUATOR_SPLIT.north] })) return 'north';
	if (pointInRegionGeom(homeLocation, { type: 'Polygon', coordinates: [EQUATOR_SPLIT.south] })) return 'south';
	return null;
}

// Which seasonal form Sesokitz / Kronjuwild currently SPAWN as. The form is
// locked at catch and never re-rolls, so this only tells you which slot is
// fillable right now — it is a hint, never a filter term.
//
// Driven by the live in-game Season window from the events feed rather than
// hardcoded month bands: PoGo rotates Deerling with its Season, whose
// boundaries (e.g. 2 Jun – 8 Sep) don't line up with calendar months. The
// window's midpoint month names the season; the southern hemisphere is six
// months out of phase. Falls back to a plain meteorological band when no
// Season entry covers the date, so a stale feed degrades to roughly-right
// rather than to nothing.
const SEASON_BY_MONTH = [
	'winter', 'winter', 'spring', 'spring', 'spring', 'summer',
	'summer', 'summer', 'autumn', 'autumn', 'autumn', 'winter',
];
const OPPOSITE_SEASON = { spring: 'autumn', summer: 'winter', autumn: 'spring', winter: 'summer' };

// Exported for the offline table checks in scripts/verify-regionals.mjs.
export function currentSeasonWindow(now, pools = EVENTS.eggPools || []) {
	const t = now.getTime();
	for (const pool of pools) {
		if (pool.category !== 'Season' || !pool.start || !pool.end) continue;
		const start = new Date(pool.start).getTime();
		const end = new Date(pool.end).getTime();
		if (Number.isNaN(start) || Number.isNaN(end) || t < start || t > end) continue;
		return { title: pool.title || null, start, end, mid: new Date((start + end) / 2) };
	}
	return null;
}

export function deerlingSeasonFor(now, hemisphere, pools = EVENTS.eggPools || []) {
	if (hemisphere !== 'north' && hemisphere !== 'south') return null;
	const window = currentSeasonWindow(now, pools);
	const northern = SEASON_BY_MONTH[(window ? window.mid : now).getMonth()];
	return hemisphere === 'north' ? northern : OPPOSITE_SEASON[northern];
}

// Exported so scripts/verify-regionals.mjs can run the exact production code
// path against the canonical regional table.
export function computeHomeLocals(homeLocation) {
	if (!homeLocation) return [];
	const out = new Set();
	for (const r of POGO_REGIONS) {
		if (r.geometry.type !== 'Polygon' && r.geometry.type !== 'MultiPolygon') continue;
		if (pointInRegionGeom(homeLocation, r.geometry)) {
			r.german.forEach((n) => out.add(n));
		}
	}
	return [...out];
}

// Locally-active typeCheck identities ({species, type} pairs) at home.
// Used to auto-drop region-specific form protections — e.g. Paldean Tauros
// (Combat = Fighting) is local on the Iberian Peninsula but remote elsewhere,
// so a Spanish user keeps protection on Blaze/Aqua but lets Combat go to trash.
export function computeHomeLocalTypeChecks(homeLocation) {
	if (!homeLocation) return [];
	const out = [];
	const seen = new Set();
	for (const r of POGO_REGIONS) {
		if (!r.typeChecks || r.typeChecks.length === 0) continue;
		if (r.geometry.type !== 'Polygon' && r.geometry.type !== 'MultiPolygon') continue;
		if (!pointInRegionGeom(homeLocation, r.geometry)) continue;
		for (const tc of r.typeChecks) {
			const key = `${tc.species}|${tc.type}`;
			if (seen.has(key)) continue;
			seen.add(key);
			out.push({ species: tc.species, type: tc.type });
		}
	}
	return out;
}

const KEY_LASTPIN = 'pogo:lastpin';
const KEY_BAZAARTAGS = 'pogo:bazaartags';
const KEY_HOME = 'pogo:home';
const KEY_STEP = 'pogo:step';

// Module-level point-in-polygon (handles antimeridian via unwrap).
// Used by both the App (homeLocals computation) and RegionalMap (matches).
function unwrapRing(ring) {
	if (!ring || ring.length === 0) return ring;
	const out = [[ring[0][0], ring[0][1]]];
	for (let i = 1; i < ring.length; i++) {
		const prevLon = out[out.length - 1][0];
		let curLon = ring[i][0];
		const curLat = ring[i][1];
		while (curLon - prevLon > 180) curLon -= 360;
		while (curLon - prevLon < -180) curLon += 360;
		out.push([curLon, curLat]);
	}
	return out;
}
function shiftPointToRing(pt, ring) {
	if (!ring.length) return pt;
	let lonMin = ring[0][0],
		lonMax = ring[0][0];
	for (const p of ring) {
		if (p[0] < lonMin) lonMin = p[0];
		if (p[0] > lonMax) lonMax = p[0];
	}
	let [x, y] = pt;
	while (x < lonMin - 0.5 && x + 360 <= lonMax + 0.5) x += 360;
	while (x > lonMax + 0.5 && x - 360 >= lonMin - 0.5) x -= 360;
	return [x, y];
}
function pointInRing(pt, ring) {
	const [x, y] = pt;
	let inside = false;
	for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
		const [xi, yi] = ring[i];
		const [xj, yj] = ring[j];
		if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-12) + xi) {
			inside = !inside;
		}
	}
	return inside;
}
function pointInRegionGeom(pt, geom) {
	// GeoJSON Polygon: coordinates[0] is the outer ring, coordinates[1..] are holes.
	// Point is "inside" iff it's inside the outer ring AND not inside any hole.
	if (geom.type === 'Polygon') {
		const rings = geom.coordinates;
		if (!rings.length) return false;
		const outer = unwrapRing(rings[0]);
		if (!pointInRing(shiftPointToRing(pt, outer), outer)) return false;
		for (let i = 1; i < rings.length; i++) {
			const hole = unwrapRing(rings[i]);
			if (pointInRing(shiftPointToRing(pt, hole), hole)) return false;
		}
		return true;
	}
	if (geom.type === 'MultiPolygon') {
		for (const poly of geom.coordinates) {
			if (!poly.length) continue;
			const outer = unwrapRing(poly[0]);
			if (!pointInRing(shiftPointToRing(pt, outer), outer)) continue;
			let inHole = false;
			for (let i = 1; i < poly.length; i++) {
				const hole = unwrapRing(poly[i]);
				if (pointInRing(shiftPointToRing(pt, hole), hole)) {
					inHole = true;
					break;
				}
			}
			if (!inHole) return true;
		}
		return false;
	}
	return false;
}

// Inline TopoJSON → GeoJSON decoder (avoids needing topojson-client as a dep)
function decodeTopo(topology, objectName) {
	const obj = topology.objects[objectName];
	const { scale, translate } = topology.transform;
	const arcs = topology.arcs.map((arc) => {
		let x = 0,
			y = 0;
		return arc.map((d) => {
			x += d[0];
			y += d[1];
			return [x * scale[0] + translate[0], y * scale[1] + translate[1]];
		});
	});
	const resolveArc = (i) => (i >= 0 ? arcs[i] : arcs[~i].slice().reverse());
	const ringPoints = (refs) => {
		const out = [];
		refs.forEach((r, i) => {
			const seg = resolveArc(r);
			if (i === 0) out.push(...seg);
			else out.push(...seg.slice(1));
		});
		return out;
	};
	const procGeom = (g) => {
		if (g.type === 'Polygon') return { type: 'Polygon', coordinates: g.arcs.map(ringPoints) };
		if (g.type === 'MultiPolygon')
			return { type: 'MultiPolygon', coordinates: g.arcs.map((rs) => rs.map(ringPoints)) };
		return null;
	};
	return {
		type: 'FeatureCollection',
		features: obj.geometries
			.map((g) => ({ type: 'Feature', id: g.id, properties: g.properties || {}, geometry: procGeom(g) }))
			.filter((f) => f.geometry),
	};
}

// ─── UI ───────────────────────────────────────────────────────────────────

export default function App() {
	const { t, locale, outputLocale } = useTranslation();
	const announce = useAnnounce();
	const [hundos, setHundos] = useState(DEFAULT_HUNDOS);
	const [luckies, setLuckies] = useState(DEFAULT_LUCKIES);
	const [topAttackers, setTopAttackers] = useState(DEFAULT_TOP_ATTACKERS);
	const [topMaxAttackers, setTopMaxAttackers] = useState(DEFAULT_TOP_MAX_ATTACKERS);
	const [config, setConfig] = useState(DEFAULT_CONFIG);
	// The one setter every protect* change goes through (ConfigPanel toggles
	// and the swipe deck): it edits hiddenPiles on a protection's
	// on/off edge, see withPileTransitions. Load, import, the cross-tab echo
	// and reset write the config as it is, so a saved list is never re-hidden.
	const setConfigWithPiles = (next) =>
		setConfig((prev) => withPileTransitions(prev, typeof next === 'function' ? next(prev) : next));
	const [newHundo, setNewHundo] = useState('');
	const [newLucky, setNewLucky] = useState('');
	const [newTopAttacker, setNewTopAttacker] = useState('');
	const [newTopMaxAttacker, setNewTopMaxAttacker] = useState('');
	const [newMyth, setNewMyth] = useState('');
	const [newKeeper, setNewKeeper] = useState('');
	const [loaded, setLoaded] = useState(false);
	const [onboarded, setOnboarded] = useState(false);
	const [helpSeen, setHelpSeen] = useState(HELP_SEEN_DEFAULT);
	// The area whose help sheet is open right now, or null. One sheet at a
	// time, session-only: a reload starts closed, and only the seen flags
	// above persist.
	const [helpArea, setHelpArea] = useState(null);
	const helpPillRef = useRef(null);
	// True while the open sheet is the one the app opened itself (first visit),
	// so closing it knows there is no opener to hand focus back to.
	const helpAutoOpenedRef = useRef(false);
	const [showSetTheory, setShowSetTheory] = useState(false);
	const [showHiddenPiles, setShowHiddenPiles] = useState(false);
	// A 5-minute tick, so "right now" and the Mega planner notice an event that
	// starts or ends while the tab (or the installed app) stays open.
	const [clockTick, setClockTick] = useState(0);
	useEffect(() => {
		const id = setInterval(() => setClockTick((n) => n + 1), 5 * 60 * 1000);
		return () => clearInterval(id);
	}, []);
	// The costume event the Catching area's event costume string is scoped
	// to, resolved here against the clock (buildFilters stays clock-free).
	const costumeEvent = useMemo(() => costumeEventFor(EVENTS.events, Date.now()), [clockTick]);
	const [showAuxTrades, setShowAuxTrades] = useState(false);
	const [showFriendWishlist, setShowFriendWishlist] = useState(false);
	// Friend lucky wishlist: restrict to old catches guaranteed Lucky on trade.
	// (The curated friend-collect list's equivalent toggle lives in config as
	// `friendCollectGuaranteedOnly` — it's a persisted curation setting.)
	const [friendGuaranteedLucky, setFriendGuaranteedLucky] = useState(false);
	const [showAuxRaidsLegendary, setShowAuxRaidsLegendary] = useState(false);
	const [showAuxRaidsMega, setShowAuxRaidsMega] = useState(false);
	const [showAuxRaidsOther, setShowAuxRaidsOther] = useState(false);
	const [showAuxMaxBattles, setShowAuxMaxBattles] = useState(false);
	const [showAuxRocketBosses, setShowAuxRocketBosses] = useState(false);
	const [showAuxRocketGrunts, setShowAuxRocketGrunts] = useState(false);
	const [showAuxPvp, setShowAuxPvp] = useState(false);
	const [showRawClauses, setShowRawClauses] = useState(false);
	const [showVerify, setShowVerify] = useState(false);
	const [currentStep, setCurrentStep] = useState(1);
	const [filterArea, setFilterArea] = useState(() => areaFromHash() || FILTER_AREAS[0]);
	const [areaSettings, setAreaSettings] = useState(areaSettingsFromHash);
	const [view, setView] = useState(() => {
		const hash = typeof window === 'undefined' ? '' : window.location.hash;
		return isWishHash(hash) || isSyncHash(hash) ? 'workshop' : viewFromHash();
	});
	// A #wish/ link (src/share-link.js) parses once, then the hash is swapped
	// for the Trade area in place: the token leaves the history, a reload does
	// not reopen the dialog, and the first-run redirect to #onboard (which only
	// fires on an empty hash) does not swallow the link.
	const [wishLink, setWishLink] = useState(null);
	// A #sync/ link (src/sync-link.js) is handled the same way: the token leaves
	// the address bar at once and the review dialog takes over. null, or
	// { ok: false, code }, or { ok: true, envelope, changedAt }, or { applied: true }.
	const [syncLink, setSyncLink] = useState(null);
	async function readSyncHash(hash) {
		const parsed = await parseSyncHash(hash);
		if (!parsed.ok) return parsed;
		const valid = validateImportEnvelope(parsed.envelope);
		if (!valid.ok) return { ok: false, code: valid.error.code === 'unsupported_version' ? 'unsupported_version' : 'garbled' };
		return { ok: true, envelope: valid.envelope, changedAt: readChangedAt() };
	}
	// `hashes` is one hash (a tapped link) or several readings of pasted text
	// (syncHashCandidates): the first that reads wins, else the first error shows.
	async function openSyncHash(hashes) {
		let firstError = null;
		for (const hash of [].concat(hashes)) {
			const result = await readSyncHash(hash);
			if (result.ok) return setSyncLink(result);
			firstError = firstError || result;
		}
		return setSyncLink(firstError);
	}
	useEffect(() => {
		const onHashChange = () => {
			if (isWishHash(window.location.hash)) {
				setWishLink(parseWishHash(window.location.hash));
				window.history.replaceState(null, '', areaHash('trade', false));
			} else if (isSyncHash(window.location.hash)) {
				const hash = window.location.hash;
				window.history.replaceState(null, '', HASH_BY_VIEW.workshop);
				openSyncHash(hash);
			}
			setView(viewFromHash());
			// If the hash points at a specific workshop step, sync currentStep.
			const step = stepFromHash();
			if (step !== null) setCurrentStep(step);
			const area = areaFromHash();
			if (area) {
				setFilterArea(area);
				setAreaSettings(areaSettingsFromHash());
			}
		};
		window.addEventListener('hashchange', onHashChange);
		// Run once on mount so #workshop/<key> on initial load picks up the step.
		onHashChange();
		return () => window.removeEventListener('hashchange', onHashChange);
	}, []);
	// Quietly request persistent storage the first time the user enters the
	// workshop in a session. Skip the call when already-persisted (don't burn
	// a prompt on a no-op) and skip the landing-page view (the user hasn't
	// committed to using the app yet — no point asking). Failures stay
	// silent; the Settings → "browser storage" row is the visible fallback
	// for retry. The browser caches its decision per-origin, so subsequent
	// sessions won't re-prompt once granted or denied.
	const persistRequestedRef = useRef(false);
	useEffect(() => {
		if (view !== 'workshop') return;
		if (persistRequestedRef.current) return;
		persistRequestedRef.current = true;
		if (!navigator.storage?.persist || !navigator.storage?.persisted) return;
		if (isIOSNonStandalone()) return;
		(async () => {
			try {
				const already = await navigator.storage.persisted();
				if (already) return;
				await navigator.storage.persist();
			} catch {
				/* user can retry via Settings */
			}
		})();
	}, [view]);
	const [homeLocation, setHomeLocation] = useState(null); // [lon, lat] — drives defaults
	const [lastPin, setLastPin] = useState(null); // [lon, lat] — inspector
	const [bazaarTags, setBazaarTags] = useState([]);
	const [copied, setCopied] = useState({
		trash: false,
		trade: false,
		sort: false,
		luckySort: false,
		luckyFamilySort: false,
		prestaged: false,
		gift: false,
		// Aux pro-tools
		tradedTrashSort: false,
		shadowCheap: false,
		shadowSafe: false,
		shadowHundoCandidates: false,
		shadowFrustration: false,
		evoSwapCandy: false,
		evoSwapItem: false,
		cheapEvolve: false,
		dexPlus: false,
		megaEvolve: false,
		pilotLong: false,
	});
	const [resetArmed, setResetArmed] = useState(false);
	const [showSettings, setShowSettings] = useState(false);
	// Regionals added to the user's protections by the catalog sync in
	// mergeImportedConfig on this load — non-empty triggers the one-time popup.
	const [regionalNotices, setRegionalNotices] = useState([]);
	// Hundos just added via the adder that are ALSO protected regionals — the
	// popup explains that protection wins and where the opt-out lives.
	const [hundoRegionalNotice, setHundoRegionalNotice] = useState([]);
	// Curated friend-collect targets newly covered by a step-3 hundo/lucky add.
	const [friendCollectCoveredNotice, setFriendCollectCoveredNotice] = useState([]);
	// New releases the "add new releases automatically" option put on a wish
	// list this load (applyNewReleases) — non-empty shows the one-time popup.
	const [releaseNotices, setReleaseNotices] = useState([]);
	const [showChangelog, setShowChangelog] = useState(false);
	// Number of changelog entries the user has already opened the panel for —
	// drives the "new" dot on the footer link.
	const [changelogSeen, setChangelogSeen] = useState(CHANGELOG.length);
	useEffect(() => {
		if (!resetArmed) return;
		const t = setTimeout(() => setResetArmed(false), 3000);
		return () => clearTimeout(t);
	}, [resetArmed]);

	// Load from storage once
	useEffect(() => {
		(async () => {
			const h = await loadJSON(KEY_HUNDOS, DEFAULT_HUNDOS);
			const l = await loadJSON(KEY_LUCKIES, DEFAULT_LUCKIES);
			// null, not the default: reconcileAttackerLists needs to tell a
			// never-saved roster (take the feed) from a saved one (reconcile it).
			const ta = await loadJSON(KEY_TOP_ATTACKERS, null);
			const tma = await loadJSON(KEY_TOP_MAX_ATTACKERS, null);
			const c = await loadJSON(KEY_CONFIG, DEFAULT_CONFIG);
			const home = await loadJSON(KEY_HOME, null);
			const p = await loadJSON(KEY_LASTPIN, null);
			const b = await loadJSON(KEY_BAZAARTAGS, []);
			const step = await loadJSON(KEY_STEP, 1);
			const ob = await loadJSON(KEY_ONBOARDED, false);
			const hs = await loadJSON(KEY_HELP_SEEN, HELP_SEEN_DEFAULT);
			const clSeen = await loadJSON(KEY_CHANGELOG_SEEN, 0);
			setHundos(h);
			const catalogNotices = [];
			const mergedConfig = mergeImportedConfig(c, catalogNotices);
			// Roster reconciliation rides on the merged config's fingerprints and
			// hands back the config with them bumped, so the three seeded lists
			// and their bookkeeping are always written as one consistent set.
			const rosters = reconcileAttackerLists(mergedConfig, ta, tma);
			const releases = applyNewReleases(rosters.config);
			setConfig(releases.config);
			if (catalogNotices.length > 0) setRegionalNotices(catalogNotices);
			if (releases.notices.length > 0) setReleaseNotices(releases.notices);
			setChangelogSeen(clSeen);
			const canonicalize = (arr) => (arr || []).map((s) => resolveSpecies(s) || s);
			setLuckies(canonicalize(l));
			setTopAttackers(rosters.topAttackers);
			setTopMaxAttackers(rosters.topMaxAttackers);
			setHomeLocation(home);
			setLastPin(p);
			setBazaarTags(b);
			// A deep link (#workshop/filter, #workshop/sort) beats the stored
			// wizard position; the stored one is only the fallback for a bare
			// #workshop.
			setCurrentStep(stepFromHash() ?? step);
			setOnboarded(ob);
			setHelpSeen(helpSeenFrom(hs));
			setLoaded(true);
			// First-run: nudge brand-new visitors into the swipe onboarding instead
			// of the marketing landing. Only when they actually arrived at "" (not a
			// shared deep link), and only once — we flip the flag immediately so a
			// reload or a later visit goes straight to the normal front door.
			if (!ob && viewFromHash() === 'landing') {
				setOnboarded(true);
				if (typeof window !== 'undefined') window.location.hash = '#onboard';
			}
		})();
	}, []);

	// Persist on change
	useEffect(() => {
		if (loaded) saveJSON(KEY_HUNDOS, hundos);
	}, [hundos, loaded]);
	useEffect(() => {
		if (loaded) saveJSON(KEY_LUCKIES, luckies);
	}, [luckies, loaded]);
	useEffect(() => {
		if (loaded) saveJSON(KEY_TOP_ATTACKERS, topAttackers);
	}, [topAttackers, loaded]);
	useEffect(() => {
		if (loaded) saveJSON(KEY_TOP_MAX_ATTACKERS, topMaxAttackers);
	}, [topMaxAttackers, loaded]);
	useEffect(() => {
		if (loaded) saveJSON(KEY_CONFIG, config);
	}, [config, loaded]);
	useEffect(() => {
		if (loaded) saveJSON(KEY_HOME, homeLocation);
	}, [homeLocation, loaded]);
	useEffect(() => {
		if (loaded) saveJSON(KEY_LASTPIN, lastPin);
	}, [lastPin, loaded]);
	useEffect(() => {
		if (loaded) saveJSON(KEY_BAZAARTAGS, bazaarTags);
	}, [bazaarTags, loaded]);
	useEffect(() => {
		if (loaded) saveJSON(KEY_STEP, currentStep);
	}, [currentStep, loaded]);
	useEffect(() => {
		if (loaded) saveJSON(KEY_ONBOARDED, onboarded);
	}, [onboarded, loaded]);
	useEffect(() => {
		if (loaded) saveJSON(KEY_HELP_SEEN, helpSeen);
	}, [helpSeen, loaded]);
	useEffect(() => {
		if (loaded) saveJSON(KEY_CHANGELOG_SEEN, changelogSeen);
	}, [changelogSeen, loaded]);
	// Stamp the moment the data a sync link carries last changed here; the rules
	// are nextChangeStamp's (src/sync-link.js). `importStamp` is a fresh object
	// per applied import, so the effect runs even when the import changed nothing.
	const [importStamp, setImportStamp] = useState(null);
	const syncedFingerprint = useRef(null);
	const seenImportStamp = useRef(null);
	useEffect(() => {
		if (!loaded) return;
		const fingerprint = JSON.stringify([hundos, luckies, topAttackers, topMaxAttackers, config, homeLocation, bazaarTags]);
		const adopted = importStamp !== seenImportStamp.current ? importStamp : null;
		seenImportStamp.current = importStamp;
		const stamp = nextChangeStamp({
			previous: syncedFingerprint.current,
			fingerprint,
			importedAt: adopted?.at ?? null,
			now: new Date().toISOString(),
		});
		syncedFingerprint.current = fingerprint;
		if (stamp) saveJSON(KEY_CHANGED_AT, stamp);
	}, [hundos, luckies, topAttackers, topMaxAttackers, config, homeLocation, bazaarTags, importStamp, loaded]);

	// ── Multi-instance safety ────────────────────────────────────────────────
	// Every persist effect above writes its slice whole, and state is read from
	// localStorage exactly once at mount — so a second tab or a suspended PWA
	// window holds stale state in memory, and its next save silently reverts
	// anything changed elsewhere since it loaded ("XL and costumed came back").
	// Two listeners close the gap:
	//   - 'storage' applies keys as OTHER live tabs write them (a tab never
	//     receives events for its own writes, so these are genuinely remote)
	//   - visibility/pageshow re-hydrates a waking instance from disk before
	//     the user can interact — suspended pages don't get storage events
	// Per-key last-write-wins remains, which is fine: the failure mode was
	// whole-slice clobber from stale memory, not field-level races.
	// KEY_STEP is deliberately NOT synced — wizard position is per-tab.
	useEffect(() => {
		if (!loaded) return undefined;
		const canonicalize = (arr) => (arr || []).map((s) => resolveSpecies(s) || s);
		const apply = (key, value) => {
			switch (key) {
				case KEY_HUNDOS:
					setHundos(Array.isArray(value) ? value : DEFAULT_HUNDOS);
					break;
				case KEY_LUCKIES:
					setLuckies(canonicalize(Array.isArray(value) ? value : DEFAULT_LUCKIES));
					break;
				case KEY_TOP_ATTACKERS:
					setTopAttackers(canonicalize(Array.isArray(value) ? value : DEFAULT_TOP_ATTACKERS));
					break;
				case KEY_TOP_MAX_ATTACKERS:
					setTopMaxAttackers(canonicalize(Array.isArray(value) ? value : DEFAULT_TOP_MAX_ATTACKERS));
					break;
				case KEY_CONFIG:
					// mergeImportedConfig is idempotent, so the echo write settles:
					// re-merging an already-merged config emits the same JSON and
					// same-value setItem calls fire no further storage events.
					setConfig(mergeImportedConfig(value));
					break;
				case KEY_HOME:
					setHomeLocation(value ?? null);
					break;
				case KEY_LASTPIN:
					setLastPin(value ?? null);
					break;
				case KEY_BAZAARTAGS:
					setBazaarTags(Array.isArray(value) ? value : []);
					break;
				case KEY_ONBOARDED:
					setOnboarded(value === true);
					break;
				case KEY_HELP_SEEN:
					setHelpSeen(helpSeenFrom(value));
					break;
				case KEY_CHANGELOG_SEEN:
					setChangelogSeen(typeof value === 'number' ? value : 0);
					break;
				default:
					break;
			}
		};
		const onStorage = (e) => {
			if (e.storageArea !== localStorage || !e.key || e.newValue == null) return;
			try {
				apply(e.key, JSON.parse(e.newValue));
			} catch {
				/* foreign or corrupt value — ignore */
			}
		};
		// Full re-hydrate for a waking instance. The tab was idle while
		// suspended, so there are no in-flight local edits to race with.
		const rehydrate = async () => {
			apply(KEY_HUNDOS, await loadJSON(KEY_HUNDOS, DEFAULT_HUNDOS));
			apply(KEY_LUCKIES, await loadJSON(KEY_LUCKIES, DEFAULT_LUCKIES));
			apply(KEY_TOP_ATTACKERS, await loadJSON(KEY_TOP_ATTACKERS, DEFAULT_TOP_ATTACKERS));
			apply(KEY_TOP_MAX_ATTACKERS, await loadJSON(KEY_TOP_MAX_ATTACKERS, DEFAULT_TOP_MAX_ATTACKERS));
			apply(KEY_CONFIG, await loadJSON(KEY_CONFIG, DEFAULT_CONFIG));
			apply(KEY_HOME, await loadJSON(KEY_HOME, null));
			apply(KEY_LASTPIN, await loadJSON(KEY_LASTPIN, null));
			apply(KEY_BAZAARTAGS, await loadJSON(KEY_BAZAARTAGS, []));
			apply(KEY_ONBOARDED, await loadJSON(KEY_ONBOARDED, false));
			apply(KEY_HELP_SEEN, await loadJSON(KEY_HELP_SEEN, HELP_SEEN_DEFAULT));
			apply(KEY_CHANGELOG_SEEN, await loadJSON(KEY_CHANGELOG_SEEN, 0));
		};
		const onVisibility = () => {
			if (document.visibilityState === 'visible') rehydrate();
		};
		const onPageShow = (e) => {
			if (e.persisted) rehydrate(); // restored from bfcache with old memory
		};
		window.addEventListener('storage', onStorage);
		document.addEventListener('visibilitychange', onVisibility);
		window.addEventListener('pageshow', onPageShow);
		return () => {
			window.removeEventListener('storage', onStorage);
			document.removeEventListener('visibilitychange', onVisibility);
			window.removeEventListener('pageshow', onPageShow);
		};
	}, [loaded]);

	// Locals at home location (drives auto-drop from Regionals protection + bazaar suggestions)
	const homeLocals = useMemo(() => computeHomeLocals(homeLocation), [homeLocation]);
	const homeLocalTypeChecks = useMemo(() => computeHomeLocalTypeChecks(homeLocation), [homeLocation]);

	// Build effective config: home-locals get auto-removed from collector protections
	// across ALL regional groups (so e.g. Sengo in collectibles also gets dropped if Bonn is home).
	const effectiveConfig = useMemo(() => {
		if (!homeLocals.length || !config.regionalGroups) return config;
		const newGroups = { ...config.regionalGroups };
		let changed = false;
		for (const [groupKey, groupDef] of Object.entries(REGIONAL_GROUPS)) {
			const groupState = newGroups[groupKey];
			if (!groupState || !groupState.enabled) continue;
			const baseList = groupDef.collectors;
			const explicitlyEnabled = groupState.collectorsEnabled === null ? baseList : groupState.collectorsEnabled;
			const filtered = explicitlyEnabled.filter((sp) => !homeLocals.includes(sp));
			if (filtered.length !== explicitlyEnabled.length) {
				newGroups[groupKey] = { ...groupState, collectorsEnabled: filtered };
				changed = true;
			}
		}
		if (!changed) return config;
		return { ...config, regionalGroups: newGroups };
	}, [config, homeLocals]);

	// Season inference lives HERE, not in buildFilters: it reads the clock, and a
	// clock inside the pure filter function would make the golden fixture
	// non-deterministic. It only ever highlights a slot and renders a note.
	const homeHemisphere = useMemo(() => computeHomeHemisphere(homeLocation), [homeLocation]);
	const seasonWindow = useMemo(() => currentSeasonWindow(new Date()), []);
	// The note only appears when a seasonal species is actually on a have-list.
	const seasonRelevant = useMemo(
		() => [...(hundos || []), ...(luckies || [])].some((sp) => invisibleSlotsFor(sp)?.axis === 'season'),
		[hundos, luckies],
	);
	const activeSeason = useMemo(() => {
		if (effectiveConfig.seasonOverride) return effectiveConfig.seasonOverride;
		if (effectiveConfig.seasonAuto === false) return null;
		return deerlingSeasonFor(new Date(), homeHemisphere);
	}, [effectiveConfig.seasonOverride, effectiveConfig.seasonAuto, homeHemisphere]);

	// Output locale: follows UI locale unless expert mode is on and the user
	// explicitly picked a different one (e.g. their PoGo client is set to a
	// different language than their browser).
	const effectiveOutputLocale = effectiveConfig.expertMode ? outputLocale : locale;
	const {
		trash,
		tradedTrashSort,
		eventCostumeTrash,
		trade,
		sort,
		luckySort,
		sortingPiles,
		hundoPile,
		luckyFamilySort,
		prestaged,
		gift,
		buddyCatchFilters,
		buddyCleanupFilters,
		TE_full,
		TE_trim,
		luckyHundoSet,
		friendLuckyWishlist,
		friendLuckyWishlistGuaranteed,
		friendHundoWishlist,
		friendCollectMode,
		friendCollectTargets,
		friendCollectWishlist,
		friendCollectWishlistGuaranteed,
		friendCollectSuggestions,
		trashClauses,
		tradeClauses,
		sortClauses,
		luckySortClauses,
		luckyFamilySortClauses,
		prestagedClauses,
		giftClauses,
		shadowCheap,
		shadowSafe,
		shadowHundoCandidates,
		shadowFrustration,
		evoSwapCandy,
		evoSwapItem,
		cheapEvolve,
		dexPlus,
		megaEvolve,
		pilotLong,
		shadowCheapClauses,
		shadowSafeClauses,
		shadowHundoClauses,
		shadowFrustrationClauses,
		evoSwapCandyClauses,
		evoSwapItemClauses,
		cheapEvolveClauses,
		dexPlusClauses,
		megaEvolveClauses,
		pilotLongClauses,
		raidFilters,
		eventRaidFilters,
		maxBattleFilters,
		eventMaxBattleFilters,
		raidBossesFetchedAt,
		maxTank,
		eventFilters,
		eventsFetchedAt,
		megaBoostFor,
		buddyQuestFilterFor,
		megaFilterFor,
		rocketLeaders,
		rocketTypedGrunts,
		rocketGenericGrunts,
		rocketLineupsFetchedAt,
		rocketTypeLabels,
		pvpFilters,
		pvpRankingsFetchedAt,
		pvpMetaPacks,
		cupFilters,
		smeargleFinder,
		missingHaves,
		bottleCaps,
		rerollTrade,
		thirdMove,
		eliteTm,
		maxMoveUpgrade,
		purifyTools,
	} = useMemo(
		() =>
			buildFilters(
				hundos,
				luckies,
				{ ...effectiveConfig, topAttackers, topMaxAttackers },
				homeLocals,
				effectiveOutputLocale,
				t,
				homeLocalTypeChecks,
				bazaarTags,
				RAID_BOSSES,
				costumeEvent,
			),
		[
			hundos,
			luckies,
			effectiveConfig,
			homeLocals,
			homeLocalTypeChecks,
			effectiveOutputLocale,
			topAttackers,
			topMaxAttackers,
			bazaarTags,
			costumeEvent,
			t,
		],
	);

	// Newly-added haves that touch curated friend-collect targets → purple
	// popup (mirrors the regional-hundo notice pattern below). `added` holds
	// canonical storage-locale names, same shape as config.friendCollectSpecies,
	// so plain equality works. Under 'both' focus a one-goal add is reported as
	// partial progress (target stays in the string until the other goal lands).
	function detectFriendCollectCovered(added, goal) {
		const curated = new Set(config.friendCollectSpecies || []);
		if (curated.size === 0) return [];
		const mode = ['hundo', 'both'].includes(config.friendCollectMode) ? config.friendCollectMode : 'lucky';
		if (goal === 'hundo' && mode === 'lucky') return [];
		if (goal === 'lucky' && mode === 'hundo') return [];
		// Read both have-lists exactly as buildFilters does — same line
		// partition, same scopes, same form / gender / slot gates on the member
		// that fills the slot — so the popup can never claim coverage the filter
		// itself won't grant. A freshly typed entry is unannotated, but an
		// IMPORTED config can carry annotations (a scope included) before its
		// have-entry exists, which is why the maps are read rather than assumed.
		const annFor = (g) =>
			g === 'hundo'
				? { forms: config.hundoForms, genders: config.hundoGenders, slots: config.hundoSlots }
				: { forms: config.luckyForms, genders: config.luckyGenders, slots: config.luckySlots };
		const lineFor = (g, names) =>
			g === 'hundo'
				? buildOwnedLine(names, config.hundoSlots, config.hundoScope)
				: buildOwnedLine(names, config.luckySlots, config.luckyScope);
		const other = goal === 'hundo' ? 'lucky' : 'hundo';
		const thisNames = goal === 'hundo' ? hundos : luckies;
		const before = lineFor(goal, thisNames);
		const after = lineFor(goal, [...thisNames, ...added]);
		const otherLine = lineFor(other, goal === 'hundo' ? luckies : hundos);
		const thisAnn = annFor(goal);
		const otherAnn = annFor(other);
		const notices = [];
		for (const target of curated) {
			const tdex = resolveSpeciesInfo(target)?.dex;
			if (!tdex) continue;
			const want = friendCollectWantsFor(config, target);
			// Newly covered by this add: not before, covered now.
			if (lineOwnerCovers(lineCoverageOwner(tdex, before), thisAnn, want)) continue;
			const owner = lineCoverageOwner(tdex, after);
			if (!lineOwnerCovers(owner, thisAnn, want)) continue;
			const nowFullyCovered =
				mode === 'both' ? lineOwnerCovers(lineCoverageOwner(tdex, otherLine), otherAnn, want) : true;
			notices.push({
				species: target,
				via: owner === tdex ? null : pokemonNameFor(String(owner)),
				goal,
				nowFullyCovered,
			});
		}
		return notices;
	}

	function addHundo() {
		const res = addHundoText(newHundo);
		if (!res) return;
		if (res.covered.length > 0) setFriendCollectCoveredNotice(res.covered);
		setNewHundo(res.unresolved.join(', '));
	}
	// Add a free-text species list to the hundos. Returns the tokens that did
	// not resolve plus the friend-collect coverage notices (null when the text
	// was empty), so each caller decides what stays in its own input and which
	// notices to show — the per-list editor and the quick-add bar, which may
	// add to both lists in one go.
	function addHundoText(text) {
		// Accept comma/space/semicolon-separated lists. Each token can be:
		// - a dex number (e.g. "1", "201", "0666")
		// - an English name (e.g. "Bulbasaur", "venusaur")
		// - a German name (e.g. "bisasam", "Bisaflor")
		// Resolves each to canonical lowercase German via resolveSpecies().
		const tokens = splitSpeciesInput(text);
		if (tokens.length === 0) return null;
		const set = new Set(hundos);
		const unresolved = [];
		const added = [];
		for (const tok of tokens) {
			const resolved = resolveSpecies(tok);
			if (resolved) {
				if (!set.has(resolved)) added.push(resolved);
				set.add(resolved);
			} else {
				unresolved.push(tok);
			}
		}
		setHundos([...set].sort());
		// A hundo of a protected regional does NOT surface its duplicates (the
		// regional clauses win) — tell the user right away instead of letting
		// them wonder why the dupes never showed up in trash.
		const regionalAdds = added
			.map((sp) => ({ species: sp, groups: regionalProtectionsFor(sp, config) }))
			.filter((x) => x.groups.length > 0);
		if (regionalAdds.length > 0) setHundoRegionalNotice(regionalAdds);
		// Unresolved tokens go back to the caller's input so the user sees what
		// didn't match.
		return { added, unresolved, covered: detectFriendCollectCovered(added, 'hundo') };
	}
	function removeHundo(h) {
		setHundos(hundos.filter((x) => x !== h));
		// Shed the form annotation with the entry (config map keys must not
		// outlive their have-list species).
		// Shed EVERY annotation with the entry, in ONE setConfig: each call
		// spreads the closure's `config`, so two sequential calls would drop the
		// first one's edit on the floor.
		setConfig((prev) => {
			const next = { ...prev };
			if (prev.hundoForms?.[h]) next.hundoForms = omitKey(prev.hundoForms, h);
			if (prev.hundoGenders?.[h]) next.hundoGenders = omitKey(prev.hundoGenders, h);
			if (prev.hundoSlots?.[h]) next.hundoSlots = omitKey(prev.hundoSlots, h);
			// Scope keys are canonical (see HaveScopeBadge); shed both spellings.
			for (const k of new Set([h, canonSpeciesKey(h)]))
				if (prev.hundoScope?.[k]) next.hundoScope = omitKey(next.hundoScope || prev.hundoScope, k);
			return next;
		});
	}
	function addLucky() {
		const res = addLuckyText(newLucky);
		if (!res) return;
		if (res.covered.length > 0) setFriendCollectCoveredNotice(res.covered);
		setNewLucky(res.unresolved.join(', '));
	}
	function addLuckyText(text) {
		// Same parser as addHundoText: comma/space/semicolon-split, multi-locale
		// species resolution, dupes silently ignored, unresolved tokens returned
		// so the input can keep them for the user to fix typos.
		const tokens = splitSpeciesInput(text);
		if (tokens.length === 0) return null;
		const set = new Set(luckies);
		const unresolved = [];
		const added = [];
		for (const tok of tokens) {
			const resolved = resolveSpecies(tok);
			if (resolved) {
				if (!set.has(resolved)) added.push(resolved);
				set.add(resolved);
			} else unresolved.push(tok);
		}
		setLuckies([...set].sort());
		return { added, unresolved, covered: detectFriendCollectCovered(added, 'lucky') };
	}
	// The quick-add bar above both have-lists: one field that feeds the hundos,
	// the luckies, or both (a lucky hundo), so adding to a long list never means
	// scrolling past it to that list's own input. Both lists resolve the same
	// text identically, so either result's `unresolved` stands for both.
	function quickAddHave(text, target) {
		const h = target === 'lucky' ? null : addHundoText(text);
		const l = target === 'hundo' ? null : addLuckyText(text);
		const res = h || l;
		if (!res) return null;
		const covered = [...(h?.covered || []), ...(l?.covered || [])];
		if (covered.length > 0) setFriendCollectCoveredNotice(covered);
		return {
			added: [...new Set([...(h?.added || []), ...(l?.added || [])])].sort(),
			unresolved: res.unresolved,
		};
	}
	function removeLucky(s) {
		setLuckies(luckies.filter((x) => x !== s));
		// Same single-call rule as removeHundo above.
		setConfig((prev) => {
			const next = { ...prev };
			if (prev.luckyForms?.[s]) next.luckyForms = omitKey(prev.luckyForms, s);
			if (prev.luckyGenders?.[s]) next.luckyGenders = omitKey(prev.luckyGenders, s);
			if (prev.luckySlots?.[s]) next.luckySlots = omitKey(prev.luckySlots, s);
			for (const k of new Set([s, canonSpeciesKey(s)]))
				if (prev.luckyScope?.[k]) next.luckyScope = omitKey(next.luckyScope || prev.luckyScope, k);
			return next;
		});
	}
	function addTopAttacker() {
		// Same parser as addHundo: comma/space/semicolon-split, multi-locale
		// species resolution, dupes silently ignored, unresolved tokens kept
		// in the input so the user can fix typos.
		const tokens = splitSpeciesInput(newTopAttacker);
		if (tokens.length === 0) return;
		const set = new Set(topAttackers);
		const unresolved = [];
		for (const tok of tokens) {
			const resolved = resolveSpecies(tok);
			if (resolved) set.add(resolved);
			else unresolved.push(tok);
		}
		setTopAttackers([...set].sort());
		setNewTopAttacker(unresolved.length > 0 ? unresolved.join(', ') : '');
	}
	function removeTopAttacker(s) {
		setTopAttackers(topAttackers.filter((x) => x !== s));
	}
	function addTopMaxAttacker() {
		const tokens = splitSpeciesInput(newTopMaxAttacker);
		if (tokens.length === 0) return;
		const set = new Set(topMaxAttackers);
		const unresolved = [];
		for (const tok of tokens) {
			const resolved = resolveSpecies(tok);
			if (resolved) set.add(resolved);
			else unresolved.push(tok);
		}
		setTopMaxAttackers([...set].sort());
		setNewTopMaxAttacker(unresolved.length > 0 ? unresolved.join(', ') : '');
	}
	function removeTopMaxAttacker(s) {
		setTopMaxAttackers(topMaxAttackers.filter((x) => x !== s));
	}
	// Generic add/remove for config-held species lists (mythTooManyOf,
	// shadowKeeperSpecies). Mirrors addHundo/addTopAttacker but writes back
	// through setConfig so the value persists alongside other config.
	function addToConfigList(fieldKey, raw, setRaw) {
		const tokens = splitSpeciesInput(raw);
		if (tokens.length === 0) return;
		const next = new Set(config[fieldKey] || []);
		const unresolved = [];
		for (const tok of tokens) {
			const r = resolveSpecies(tok);
			if (r) next.add(r);
			else unresolved.push(tok);
		}
		setConfig({ ...config, [fieldKey]: [...next].sort() });
		setRaw(unresolved.length > 0 ? unresolved.join(', ') : '');
	}
	function removeFromConfigList(fieldKey, item) {
		setConfig({ ...config, [fieldKey]: (config[fieldKey] || []).filter((x) => x !== item) });
	}
	function copyToClipboard(which, text) {
		// Robust copy: try modern clipboard API, fall back to legacy execCommand,
		// surface errors so user knows to manually select.
		// Every copy in the app funnels through here, so announcing at this one
		// point covers all 35 call sites. The visible feedback is a 2s icon+label
		// swap on the button, which a screen reader never reports: pressing Copy
		// used to produce complete silence either way.
		const flash = (state) => {
			setCopied((p) => ({ ...p, [which]: state }));
			setTimeout(() => setCopied((p) => ({ ...p, [which]: false })), 2000);
			announce(
				state === 'ok' ? t('app.a11y.announce.copied') : t('app.a11y.announce.copy_failed'),
				// A failed copy needs acting on (select the text manually), so it
				// interrupts; a success is a confirmation and can wait.
				{ assertive: state !== 'ok' },
			);
		};

		// Modern clipboard API — but it can throw or reject in iframes without permission
		if (navigator.clipboard && navigator.clipboard.writeText) {
			navigator.clipboard
				.writeText(text)
				.then(() => flash('ok'))
				.catch(() => (fallbackCopy(text) ? flash('ok') : flash('err')));
			return;
		}
		// Legacy fallback
		if (fallbackCopy(text)) flash('ok');
		else flash('err');
	}
	function fallbackCopy(text) {
		try {
			const ta = document.createElement('textarea');
			ta.value = text;
			ta.style.position = 'fixed';
			ta.style.left = '-9999px';
			ta.style.opacity = '0';
			document.body.appendChild(ta);
			ta.focus();
			ta.select();
			const ok = document.execCommand('copy');
			document.body.removeChild(ta);
			return ok;
		} catch {
			return false;
		}
	}
	function resetAll() {
		if (!resetArmed) {
			setResetArmed(true);
			// The most destructive action in the app — it drops the hundo list, every
			// protection, tags and home location. Arming it only turned the button
			// red and swapped its label, which a screen reader never reported.
			announce(`${t('app.modal.danger.reset_button')} — ${t('app.modal.danger.reset_armed')}`, {
				assertive: true,
			});
			return;
		}
		setHundos(DEFAULT_HUNDOS);
		setLuckies(DEFAULT_LUCKIES);
		setTopAttackers(DEFAULT_TOP_ATTACKERS);
		setTopMaxAttackers(DEFAULT_TOP_MAX_ATTACKERS);
		// DEFAULT_CONFIG is a PRE-migration blob: regionalGroups is {} and
		// enabledTradeEvos is []. Only mergeImportedConfig back-fills them, and it
		// runs on the load and import paths — not here. Assigning it raw left the
		// app in a state the load path can never produce, dropping every regional
		// and trade-evo guard from the filter (89 clauses) while ConfigPanel still
		// rendered them as active, until the next reload.
		setConfig(mergeImportedConfig(DEFAULT_CONFIG));
		setHomeLocation(null);
		setLastPin(null);
		setBazaarTags([]);
		setResetArmed(false);
		setShowSettings(false);
	}

	// Build the export envelope from current React state. Reads from React
	// (not localStorage) so a mid-edit export captures the live values.
	function buildExportEnvelope() {
		return {
			schema: 'pogo-filter-workshop/v1',
			exportedAt: new Date().toISOString(),
			data: {
				hundos,
				luckies,
				topAttackers,
				topMaxAttackers,
				config,
				homeLocation,
				bazaarTags,
			},
		};
	}
	// Trigger a JSON file download. Synchronous — no preview, no confirm,
	// since exporting is non-destructive. Returns the filename used.
	function exportState() {
		const envelope = buildExportEnvelope();
		const today = new Date().toISOString().slice(0, 10);
		const filename = `pogo-filter-workshop-${today}.json`;
		const blob = new Blob([JSON.stringify(envelope, null, 2)], { type: 'application/json' });
		const url = URL.createObjectURL(blob);
		const a = document.createElement('a');
		a.href = url;
		a.download = filename;
		document.body.appendChild(a);
		a.click();
		document.body.removeChild(a);
		URL.revokeObjectURL(url);
		return filename;
	}
	// Apply a previously-validated import envelope to React state. The
	// pure prepareImport helper does the migration / canonicalization and
	// returns only the keys it could parse; we then thread each one to its
	// setter. Keeping the shape filtering pure keeps the import path
	// testable without a React tree.
	function applyImportEnvelope(envelope) {
		const prepared = prepareImport(envelope);
		// See the change-stamp effect: the imported data is as old as its envelope.
		setImportStamp({ at: envelopeStamp(envelope?.exportedAt, new Date().toISOString()) });
		if ('hundos' in prepared) setHundos(prepared.hundos);
		if ('luckies' in prepared) setLuckies(prepared.luckies);
		if ('topAttackers' in prepared) setTopAttackers(prepared.topAttackers);
		if ('topMaxAttackers' in prepared) setTopMaxAttackers(prepared.topMaxAttackers);
		if ('config' in prepared) setConfig(prepared.config);
		if ('homeLocation' in prepared) setHomeLocation(prepared.homeLocation);
		if ('bazaarTags' in prepared) setBazaarTags(prepared.bazaarTags);
	}
	// This device's sync link (src/sync-link.js), built while the Settings modal
	// is open. Building is async (compression), and both the clipboard and the
	// share sheet refuse a call that first waits on a promise, so the buttons
	// need the finished link in hand when they are tapped.
	// null while building, then { ok: true, link } or { ok: false, code }.
	const [syncOut, setSyncOut] = useState(null);
	useEffect(() => {
		if (!showSettings || !loaded) {
			setSyncOut(null);
			return undefined;
		}
		let live = true;
		const base = `${window.location.origin}${window.location.pathname}${window.location.search}`;
		syncLinkFor(buildExportEnvelope(), base).then(
			(result) => live && setSyncOut(result),
			() => live && setSyncOut({ ok: false, code: 'failed' }),
		);
		return () => {
			live = false;
		};
	}, [showSettings, loaded, hundos, luckies, topAttackers, topMaxAttackers, config, homeLocation, bazaarTags]);
	// A link pasted into Settings: false when the text holds no sync link, else
	// the modal closes and the review dialog opens, as for a tapped link.
	function openPastedSyncLink(text) {
		const hashes = syncHashCandidates(text);
		if (hashes.length === 0) return false;
		setShowSettings(false);
		setResetArmed(false);
		openSyncHash(hashes);
		return true;
	}

	// Onboarding → workshop hand-off. completeOnboarding applies the swipe
	// decisions (a patch of protect* booleans) onto the live config and drops
	// the user straight on the filter-output step; skip just bails to the
	// workshop with defaults. Both set the first-run flag so it won't re-show.
	// The patch goes through setConfigWithPiles, so a category tossed in the
	// deck hides its Sorting piles (and one kept again shows them); skip
	// changes no protection and so touches no pile.
	function completeOnboarding(patch, dest = 'filter') {
		if (patch && Object.keys(patch).length) {
			setConfigWithPiles((prev) => ({ ...prev, ...patch }));
		}
		setOnboarded(true);
		// Drop into the workshop on the chosen step — "filter" for instant payoff,
		// or "where" to pin the home location on the map. The hashchange listener
		// resolves the hash to view=workshop + the matching currentStep.
		const stepKey = dest === 'where' ? 'where' : 'filter';
		if (typeof window !== 'undefined') window.location.hash = `#workshop/${stepKey}`;
	}
	function skipOnboarding() {
		setOnboarded(true);
		navigateView('workshop');
	}

	// Step navigation helpers — labels/descs translated at render time
	const steps = [
		{ n: 1, key: 'where', label: t('app.step.where.label'), desc: t('app.step.where.desc') },
		{ n: 2, key: 'what', label: t('app.step.what.label'), desc: t('app.step.what.desc') },
		{ n: 3, key: 'have', label: t('app.step.have.label'), desc: t('app.step.have.desc') },
		{ n: 4, key: 'filter', label: t('app.step.filter.label'), desc: t('app.step.filter.desc') },
	];
	// On the filter step the hash always names the area (and the settings flip),
	// so back and forward restore the tab even when the workshop was entered on
	// #workshop or #workshop/filter.
	useEffect(() => {
		if (view !== 'workshop' || currentStep !== STEP_NUMBER_BY_KEY.filter || areaFromHash()) return;
		if (typeof window !== 'undefined') window.history.replaceState(null, '', areaHash(filterArea, areaSettings));
	}, [view, currentStep, filterArea, areaSettings]);
	function goToArea(area, settings) {
		setFilterArea(area);
		setAreaSettings(settings);
		const desired = areaHash(area, settings);
		if (typeof window !== 'undefined' && window.location.hash !== desired) window.location.hash = desired;
	}
	const selectArea = (area) => goToArea(area, areaSettings);
	// The card the four panels render on. It trails filterArea/areaSettings by
	// one animation (slide between areas, flip to settings), so the panels read
	// the staged settings while the tab strip and URL read the real ones.
	const reducedMotion = useReducedMotion();
	const stage = useAreaStage({ area: filterArea, settings: areaSettings, areas: FILTER_AREAS, reduced: reducedMotion });
	// "Edit" buttons on the filter side jump into the Trade settings and land on
	// the block they edit. The scroll waits for the flip to settle on the
	// settings face, otherwise it measures the card mid-rotation.
	const [pendingAnchor, setPendingAnchor] = useState(null);
	// What the last accepted wish link dropped from an existing buddy's list,
	// shown beside that buddy's cleanup filter until dismissed. Session-only.
	const [wishDropped, setWishDropped] = useState(null);
	function openTradeSettingsAt(anchor) {
		setPendingAnchor({ id: anchor, settings: true });
		goToArea('trade', true);
	}
	useEffect(() => {
		if (!pendingAnchor || stage.active || stage.settings !== pendingAnchor.settings || stage.area !== 'trade') return;
		const frame = requestAnimationFrame(() => {
			const el = document.getElementById(pendingAnchor.id);
			if (el) {
				const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
				el.scrollIntoView({ block: 'start', behavior: reduce ? 'auto' : 'smooth' });
				el.focus({ preventScroll: true });
			}
			setPendingAnchor(null);
		});
		return () => cancelAnimationFrame(frame);
	}, [pendingAnchor, stage.active, stage.settings, stage.area]);
	// The first area that ever shows its filters opens its help sheet on its
	// own and is marked seen; from then on only the pill opens one. Nothing
	// fires before storage has loaded, on another step, on another view or
	// while the area shows its settings, so the first-run redirect to #onboard
	// and a shared #workshop/<area>/settings link leave every flag alone.
	// A pending wish-link dialog goes first: a friend's first visit lands on the
	// Trade area, and its help sheet stacked under the dialog would be two
	// modals at once. The sheet opens once the dialog is answered.
	const helpCanShow = loaded && view === 'workshop' && currentStep === STEP_NUMBER_BY_KEY.filter && !areaSettings && !wishLink;
	// The sheet belongs to the page it opened over. When that page moves under
	// it (browser Back, a pasted hash, a tab change while another area's sheet
	// is up) it closes rather than sitting over a page it does not describe.
	// Declared before the auto-open effect so that, when both fire in one
	// commit for an unseen area, the auto-open's setHelpArea runs last.
	useEffect(() => {
		setHelpArea((open) => (open && (!helpCanShow || open !== filterArea) ? null : open));
	}, [helpCanShow, filterArea]);
	// Once per user, not once per area: the first area ever reached opens
	// its sheet; every later area waits for the pill. Four sheets on four
	// first clicks was the owner's call to drop. The flag is still stored per
	// area so the record says which one it was.
	const helpEverShown = Object.values(helpSeen).some(Boolean);
	useEffect(() => {
		if (!helpCanShow || helpEverShown) return;
		// Where focus is now is where the Dialog will hand it back on close. A
		// real tab stop (the tab the user just arrowed or clicked to) is a good
		// place to land; the step heading (tabIndex -1) or <body> is not, so
		// only then does the close hand focus on to the pill.
		const el = document.activeElement;
		helpAutoOpenedRef.current = !(el && el !== document.body && el.tabIndex >= 0);
		setHelpArea(filterArea);
		setHelpSeen((seen) => ({ ...seen, [filterArea]: true }));
	}, [helpCanShow, filterArea, helpEverShown]);
	const openHelp = (area) => {
		helpAutoOpenedRef.current = false;
		setHelpArea(area);
	};
	const closeHelp = () => setHelpArea(null);
	// The Dialog hands focus back to whatever had it when the sheet opened.
	// That is the pill when the pill opened it. When the app opened the sheet
	// itself (first visit) over the step heading or nothing in particular,
	// land on the pill that reopens the help instead. Runs after the Dialog's
	// cleanup has released #root, which is inert until then.
	useEffect(() => {
		if (helpArea || !helpAutoOpenedRef.current) return;
		helpAutoOpenedRef.current = false;
		helpPillRef.current?.focus({ preventScroll: true });
	}, [helpArea]);
	function gotoStep(n) {
		setCurrentStep(n);
		// When in the workshop view, push the step-specific hash so the URL
		// is shareable. Other views (e.g. landing) just update internal state.
		if (view === 'workshop') {
			const key = n === STEP_NUMBER_BY_KEY.filter ? filterArea : STEP_KEY_BY_NUMBER[n];
			if (n === STEP_NUMBER_BY_KEY.filter) setAreaSettings(false);
			if (key) {
				const desired = `#workshop/${key}`;
				if (typeof window !== 'undefined' && window.location.hash !== desired) {
					window.location.hash = desired;
				}
			}
		}
	}

	// Settings pieces shared by the first-run wizard (steps ① and ③) and the
	// per-area settings flip, so both render the same editors.
	const homeMapSettings = (
		<RegionalMap
			lastPin={lastPin}
			setLastPin={setLastPin}
			bazaarTags={bazaarTags}
			setBazaarTags={setBazaarTags}
			homeLocation={homeLocation}
			setHomeLocation={setHomeLocation}
			homeLocals={homeLocals}
			tradeTagName={config.basarTagName || 'Tradebait'}
		/>
	);
	const haveListSettings = (
		<div>
			<h3 className='mono text-xs uppercase tracking-widest text-[#5EAFC5] font-semibold mb-4'>
				{t('app.step.have.section_completions')}
			</h3>
			<QuickHaveAdd onAdd={quickAddHave} />
			<HundosEditor
				hundos={hundos}
				setHundos={setHundos}
				newHundo={newHundo}
				setNewHundo={setNewHundo}
				addHundo={addHundo}
				removeHundo={removeHundo}
				formsAnn={config.hundoForms || {}}
				onFormsAnnChange={(next) => setConfig({ ...config, hundoForms: next })}
				gendersAnn={config.hundoGenders || {}}
				onGendersAnnChange={(next) => setConfig({ ...config, hundoGenders: next })}
				slotsAnn={config.hundoSlots || {}}
				onSlotsAnnChange={(next) => setConfig({ ...config, hundoSlots: next })}
				scopeAnn={config.hundoScope || {}}
				onScopeAnnChange={(next) => setConfig({ ...config, hundoScope: next })}
				activeSlot={activeSeason}
			/>
			{/* Have-list upkeep: hundos in storage the list doesn't know yet. */}
			{missingHaves?.hundo && (
				<div className='mt-4'>
					<FilterBox
						label={t('app.have_missing.hundo_label')}
						accent='#E74C3C'
						filterStr={missingHaves.hundo}
						copied={copied.missing_hundo}
						onCopy={() => copyToClipboard('missing_hundo', missingHaves.hundo)}
						hint={t('app.have_missing.hundo_hint')}
					/>
				</div>
			)}
			<hr className='my-8 border-[#1F2933]' />
			<SpeciesListEditor
				items={luckies}
				newItem={newLucky}
				setNewItem={setNewLucky}
				addItem={addLucky}
				removeItem={removeLucky}
				titleKey='app.luckies'
				accent='#F5B82E'
				formsAnn={config.luckyForms || {}}
				onFormsAnnChange={(next) => setConfig({ ...config, luckyForms: next })}
				gendersAnn={config.luckyGenders || {}}
				onGendersAnnChange={(next) => setConfig({ ...config, luckyGenders: next })}
				slotsAnn={config.luckySlots || {}}
				onSlotsAnnChange={(next) => setConfig({ ...config, luckySlots: next })}
				scopeAnn={config.luckyScope || {}}
				onScopeAnnChange={(next) => setConfig({ ...config, luckyScope: next })}
				activeSlot={activeSeason}
			/>
			{/* Have-list upkeep: luckies in storage the list doesn't know yet. */}
			{missingHaves?.lucky && (
				<div className='mt-4'>
					<FilterBox
						label={t('app.have_missing.lucky_label')}
						accent='#F5B82E'
						filterStr={missingHaves.lucky}
						copied={copied.missing_lucky}
						onCopy={() => copyToClipboard('missing_lucky', missingHaves.lucky)}
						hint={t('app.have_missing.lucky_hint')}
					/>
				</div>
			)}
			<SeasonNote
				hemisphere={homeHemisphere}
				season={activeSeason}
				window={seasonWindow}
				auto={config.seasonAuto !== false}
				overridden={!!config.seasonOverride}
				relevant={seasonRelevant}
				onAuto={() => setConfig({ ...config, seasonAuto: true, seasonOverride: null })}
				onOverride={(sn) =>
					setConfig({
						...config,
						seasonOverride: config.seasonOverride === sn ? null : sn,
					})
				}
				t={t}
			/>
		</div>
	);
	// Event-driven ordering: piles of a running or just-ended event's kind float
	// to a "right now" block; the rest stay in "piles", minus the hidden ones.
	const floats = useMemo(
		() => floatingPiles({ events: EVENTS.events, signals: EVENTS.signals, eventMaxBattles: RAID_BOSSES.eventMaxBattles }),
		[clockTick],
	);
	const floatIds = new Set(floats.map((f) => f.pile));
	const hiddenIds = new Set(effectiveConfig.hiddenPiles || []);
	// Only Sorting's piles can be hidden; the evolve pile in Upgrades always shows.
	const sortPileIds = new Set(PILE_GROUPS.flatMap((g) => g.piles));
	const hiddenPileList = [hundoPile, ...sortingPiles].filter(
		(p) => p && sortPileIds.has(p.id) && !floatIds.has(p.id) && hiddenIds.has(p.id),
	);
	const toggleHiddenPile = (id) => {
		setConfig((prev) => {
			const now = new Set(prev.hiddenPiles || []);
			if (now.has(id)) now.delete(id);
			else now.add(id);
			return { ...prev, hiddenPiles: [...now] };
		});
		// The hidden card is gone from under the keyboard; hand focus to the
		// "N hidden" toggle instead of letting it fall back to <body>.
		requestAnimationFrame(() => document.getElementById('hidden-piles-toggle')?.focus());
	};
	// Sorting, top to bottom: what's going on right now (each running, soon
	// starting or just-ended event as its own pile, plus the piles an event
	// floats up), then every other pile as a card, grouped, then the Crush strip.
	const nowMs = Date.now();
	const recentEvents = sortingEventRows(
		eventFilters.filter((ev) => ev.pile),
		nowMs,
	);
	const fmtWhen = new Intl.DateTimeFormat(locale, { weekday: 'short', hour: '2-digit', minute: '2-digit' });
	const eventChip = ({ ev, state }) =>
		state === 'upcoming'
			? t('app.sort.starts', { params: { when: fmtWhen.format(Date.parse(ev.start)) } })
			: state === 'running'
				? t('app.sort.ends', { params: { when: fmtWhen.format(Date.parse(ev.end)) } })
				: t('app.sort.ended', { params: { when: fmtWhen.format(Date.parse(ev.end)) } });
	const eventHook = (state) =>
		t(state === 'upcoming' ? 'app.sort.hook.event_upcoming' : state === 'running' ? 'app.sort.hook.event_running' : 'app.sort.hook.event');
	const venueNote = (venue) => venueNoteFor(venue, homeLocation, t, locale);
	const pileById = Object.fromEntries([hundoPile, ...sortingPiles].filter(Boolean).map((p) => [p.id, p]));
	const accentOf = (id) => [...PILE_GROUPS, ...UPGRADE_GROUPS].find((g) => g.piles.includes(id))?.accent || '#5EAFC5';
	const tile = (pile, extra = {}) => (
		<PileTile
			key={pile.id}
			pile={pile}
			title={t(`app.pile.${pile.id}.title`)}
			hook={t(`app.sort.hook.${pile.id}`)}
			icon={PILE_ICON[pile.id] || Package}
			accent={accentOf(pile.id)}
			text={pile.id === 'hundo' ? HUNDO_PILE_TEXT : undefined}
			copied={copied}
			copyToClipboard={copyToClipboard}
			t={t}
			{...extra}
		>
			{pile.id === 'xxl' && <XxlCalculator threshold={effectiveBudgets(effectiveConfig).xxlScore} t={t} />}
		</PileTile>
	);
	const floatedHere = floats.filter((f) => pileById[f.pile]);
	// Each tool is a list of boxes, best first. Copy keys are `${tool}_${box}`,
	// except Mega-evolve's single box, which keeps its old key.
	const sourceBoxes = (tool, list) =>
		(list || []).map((x) => ({
			key: x.key,
			label: `app.tool.source.${x.key}`,
			hint: `app.tool.${tool}.${x.key === 'raids' || x.key === 'master' ? 'hint_stars' : 'hint_league'}`,
			filter: x.filter,
		}));
	const toolFilters = {
		mega_evolve: [
			{ key: 'mega_evolve', copyKey: 'mega_evolve', label: 'app.filter.mega_evolve_label', hint: 'app.filter.mega_evolve_hint', filter: megaEvolve },
		],
		bottle_caps: (bottleCaps || []).map((x) => ({
			key: x.key,
			label: `app.tool.bottle_caps.${x.key}_label`,
			hint: `app.tool.bottle_caps.${x.key}_hint`,
			filter: x.filter,
		})),
		third_move: sourceBoxes('third_move', thirdMove),
		elite_tm: sourceBoxes('elite_tm', eliteTm),
		max_upgrade: [{ key: 'max_upgrade', label: 'app.filter.max_upgrade_label', hint: 'app.filter.max_upgrade_hint', filter: maxMoveUpgrade }],
		purify: purifyTools || [],
	};
	for (const id of Object.keys(toolFilters)) toolFilters[id] = toolFilters[id].filter((x) => x.filter);
	// A takeover or a Max Battle event floats its pile up in Sorting; the tool
	// that spends on it (purify, Max Move upgrades) gets the same chip and
	// opens on its own in Upgrades.
	const toolFloat = { purify: 'shadows', max_upgrade: 'dynamax' };
	const toolChip = (id) => {
		const f = toolFloat[id] && floats.find((x) => x.pile === toolFloat[id]);
		return f ? t(`app.float.${f.kind}`, { params: { title: f.title } }) : null;
	};
	// One group of piles and tool tiles. `area` names the id and string
	// namespaces: Sorting's piles hide, skip floated ones and read
	// app.sort.group.*; Upgrades' always show and read app.upgrade.group.*.
	const renderGroup = (group, area) => {
		const sort = area === 'sort';
		const piles = group.piles
			.map((id) => pileById[id])
			.filter((p) => p && (!sort || (!floatIds.has(p.id) && !hiddenIds.has(p.id))));
		const tools = (group.tools || []).filter((id) => toolFilters[id]?.length > 0);
		if (piles.length === 0 && tools.length === 0) return null;
		return (
			<AreaGroup
				key={group.id}
				id={`${area}-${group.id}`}
				title={t(`app.${area}.group.${group.id}`)}
				hint={t(`app.${area}.group_hint.${group.id}`)}
				accent={group.accent}
			>
				{piles.map((pile) => tile(pile, sort ? { onHide: () => toggleHiddenPile(pile.id) } : {}))}
				{tools.map((id) => {
					const chip = toolChip(id);
					return (
						<ToolTile
							key={id}
							title={t(`app.filter.${id}_label`)}
							hook={t(`app.sort.hook.${id}`)}
							chip={chip}
							open={!!chip}
							icon={PILE_ICON[id]}
							accent={group.accent}
						>
							<div className='space-y-3'>
								{toolFilters[id].map((box) => {
									const copyKey = box.copyKey || `${id}_${box.key}`;
									return (
										<FilterBox
											key={box.key}
											label={t(box.label)}
											accent={group.accent}
											filterStr={box.filter}
											copied={copied[copyKey]}
											onCopy={() => copyToClipboard(copyKey, box.filter)}
											hint={t(box.hint)}
										/>
									);
								})}
							</div>
						</ToolTile>
					);
				})}
			</AreaGroup>
		);
	};
	const sortingView = (
		<div className='space-y-8'>
			<p className='mono text-xs text-[#8B98A5] leading-relaxed'>{t('app.sort.intro')}</p>
			<EventFeedStatus fetchedAt={eventsFetchedAt} health={EVENTS.feedHealth} t={t} locale={locale} />
			{(recentEvents.length > 0 || floatedHere.length > 0) && (
				<section aria-labelledby='sort-now' className='rounded-lg p-3 sm:p-4 space-y-3 border border-[#5EAFC5]/30 bg-gradient-to-br from-[#5EAFC5]/10 via-transparent to-[#27AE60]/10'>
					<h3 id='sort-now' className='mono text-xs uppercase tracking-widest text-[#5EAFC5] font-semibold'>
						{t('app.float.title')}
					</h3>
					{recentEvents.map((row) => {
						const { ev, state } = row;
						// An in-person event far from the home pin (or with no pin) keeps
						// its row for the traveller, folded, with the city and distance.
						const where = venueNote(ev.venue);
						return (
							<PileTile
								key={ev.id}
								pile={ev.pile}
								title={ev.title}
								hook={where?.hook || eventHook(state)}
								icon={PILE_ICON.event}
								chip={where ? `${eventChip(row)} · ${where.chip}` : eventChip(row)}
								accent='#27AE60'
								text={EVENT_PILE_TEXT}
								copied={copied}
								copyToClipboard={copyToClipboard}
								t={t}
							/>
						);
					})}
					{floatedHere.map((f) =>
						tile(pileById[f.pile], { chip: t(`app.float.${f.kind}`, { params: { title: f.title } }) }),
					)}
				</section>
			)}
			{PILE_GROUPS.map((group) => renderGroup(group, 'sort'))}
			{hiddenPileList.length > 0 && (
				<div className='space-y-2'>
					<button
						type='button'
						id='hidden-piles-toggle'
						onClick={() => setShowHiddenPiles((v) => !v)}
						aria-expanded={showHiddenPiles}
						className='mono text-xs text-[#5EAFC5] hover:text-[#E6EDF3] min-h-[32px]'
					>
						{t('app.pile.hidden', { params: { count: hiddenPileList.length } })}
					</button>
					{showHiddenPiles && hiddenPileList.map((pile) => tile(pile, { onHide: () => toggleHiddenPile(pile.id), hidden: true }))}
				</div>
			)}
			<CrushCard tag={jobTagsOf(effectiveConfig).crush} copied={copied} copyToClipboard={copyToClipboard} t={t} />
		</div>
	);
	const upgradeView = (
		<div className='space-y-8'>
			<p className='mono text-xs text-[#8B98A5] leading-relaxed'>{t('app.upgrade.intro')}</p>
			{UPGRADE_GROUPS.map((group) => renderGroup(group, 'upgrade'))}
		</div>
	);
	// What src/raid-plan.js needs for a raid line: the Mega forms, the quest
	// evolutions, and what is spawning around the home pin right now (a raid
	// Mega that also boosts these pays twice).
	const raidPlanOpts = useMemo(() => {
		const wildPool = liveSpawnPool((EVENTS.events || []).filter((ev) => bonusAppliesAtHome(ev, homeLocation)), Date.now()).spawnForms;
		return { megaForms: SPECIES_META.megaForms || [], quests: EVOLUTION_QUESTS.quests, wildPool };
	}, [clockTick, homeLocation]);
	// Candy or damage: one choice for every raid panel, kept only for this visit.
	const [raidMegaMode, setRaidMegaMode] = useState('candy');
	// The Battle area's raid panels: a Mega and buddy line under every boss.
	const raidPlan = useMemo(
		() => ({
			mode: raidMegaMode,
			setMode: setRaidMegaMode,
			lineFor: (boss) => raidLines([boss], raidPlanOpts)[0] || null,
			megaFilterFor,
			buddyFilterFor: buddyQuestFilterFor,
			typeLabels: rocketTypeLabels,
		}),
		[raidMegaMode, raidPlanOpts, megaFilterFor, buddyQuestFilterFor, rocketTypeLabels],
	);
	const megaPlanRows = useMemo(() => {
		const now = Date.now();
		return megaPlans({ events: EVENTS.events, eventRaids: RAID_BOSSES.eventRaids }, now, (n) => resolveSpeciesInfo(n)?.dex)
			.map((p) => {
				if (p.kind === 'raid') {
					// A raid day or raid hour: per boss, the Mega for candy or for
					// damage and the buddy quests the boss counts for.
					const lines = raidLines(p.bosses, raidPlanOpts);
					const dexes = [...new Set(lines.flatMap((l) => l.buddies.map((b) => b.quest.dex)))];
					return { ...p, lines, buddyFilter: buddyQuestFilterFor(dexes) };
				}
				// Quest evolutions this outing helps (src/buddy-quests.js), best first.
				const buddies = outingBuddyQuests(EVOLUTION_QUESTS.quests, p);
				return { ...p, boost: megaBoostFor(p.spawnForms), buddies, buddyFilter: buddyQuestFilterFor(buddies.map((b) => b.quest.dex)) };
			})
			.filter((p) => (p.lines ? p.lines.length > 0 : p.boost.groups.length > 0 || p.buddies.length > 0));
	}, [megaBoostFor, buddyQuestFilterFor, raidPlanOpts]);
	// Event bonuses that make an existing filter worth opening now (src/bonus-nudges.js).
	// An in-person event's bonuses nudge only a home pin within reach of its venue.
	const bonusNudgeRows = useMemo(() => bonusNudges(EVENTS.bonuses, Date.now(), { homeLocation }), [clockTick, homeLocation]);
	// A nudge opens its area and brings its group into view, focus included, so
	// a keyboard or screen-reader user lands where a sighted user is scrolled to.
	const openNudge = (nudge) => {
		goToArea(nudge.area, false);
		if (typeof window === 'undefined') return;
		window.requestAnimationFrame(() => {
			const target = document.getElementById(`area-group-${nudge.group}`) || document.getElementById(`area-panel-${nudge.area}`);
			if (!target) return;
			target.setAttribute('tabindex', '-1');
			target.scrollIntoView({ behavior: 'smooth', block: 'start' });
			target.focus({ preventScroll: true });
		});
	};
	const jobTagSettings = (
		<JobTagsPanel config={config} setConfig={setConfig} copied={copied} copyToClipboard={copyToClipboard} t={t} />
	);
	const mythCarveOutSettings = effectiveConfig.expertMode && effectiveConfig.protectMythicals && (
		<div>
			<h3 className='mono text-xs uppercase tracking-widest text-[#5EAFC5] font-semibold mb-4'>
				{t('app.step.have.section_carve_outs')}
			</h3>
			<SpeciesListEditor
				items={config.mythTooManyOf || []}
				newItem={newMyth}
				setNewItem={setNewMyth}
				addItem={() => addToConfigList('mythTooManyOf', newMyth, setNewMyth)}
				removeItem={(s) => removeFromConfigList('mythTooManyOf', s)}
				titleKey='app.protect.myth_carve'
				accent='#E91E63'
			/>
		</div>
	);
	const smeargleMovesetSettings = effectiveConfig.expertMode && (
		<div>
			<h3 className='mono text-xs uppercase tracking-widest text-[#5EAFC5] font-semibold mb-4'>
				{t('app.step.have.section_smeargle_movesets')}
			</h3>
			<SmeargleMovesetEditor config={config} setConfig={setConfig} />
		</div>
	);
	const shadowKeeperSettings = effectiveConfig.expertMode && (
		<div>
			<h3 className='mono text-xs uppercase tracking-widest text-[#5EAFC5] font-semibold mb-4'>
				{t('app.step.have.section_purify_policy')}
			</h3>
			<SpeciesListEditor
				items={config.shadowKeeperSpecies || []}
				newItem={newKeeper}
				setNewItem={setNewKeeper}
				addItem={() =>
					addToConfigList('shadowKeeperSpecies', newKeeper, setNewKeeper)
				}
				removeItem={(s) => removeFromConfigList('shadowKeeperSpecies', s)}
				titleKey='app.protect.shadow_keepers'
				accent='#9B59B6'
			/>
		</div>
	);
	const raidRosterSettings = effectiveConfig.expertMode && (
		<div>
			<h3 className='mono text-xs uppercase tracking-widest text-[#5EAFC5] font-semibold mb-4'>
				{t('app.step.have.section_raid_roster')}
			</h3>
			<SpeciesListEditor
				items={topAttackers}
				newItem={newTopAttacker}
				setNewItem={setNewTopAttacker}
				addItem={addTopAttacker}
				removeItem={removeTopAttacker}
				titleKey='app.top_attackers'
				accent='#5EAFC5'
			/>
			<hr className='my-8 border-[#1F2933]' />
			<SpeciesListEditor
				items={topMaxAttackers}
				newItem={newTopMaxAttacker}
				setNewItem={setNewTopMaxAttacker}
				addItem={addTopMaxAttacker}
				removeItem={removeTopMaxAttacker}
				titleKey='app.top_max_attackers'
				accent='#F39C12'
			/>
		</div>
	);
	const configPanelProps = {
		config,
		setConfig: setConfigWithPiles,
		homeLocals,
		homeLocalTypeChecks,
		friendCollectTargets,
		friendCollectSuggestions,
		pvpMetaPacks,
	};
	// Same setter the settings modal used for the blocks that moved out of it.
	const setConfigKey = (k, v) => setConfig((prev) => ({ ...prev, [k]: v }));
	const areaSettingsFor = {
		catch: (
			<div className='space-y-10'>
				{homeMapSettings}
				<ConfigPanel
					{...configPanelProps}
					onRunCards={() => navigateView('onboard')}
					sections={['locals', 'cards', 'protections', 'regional', 'collectibles', 'tradeEvo']}
				/>
				{mythCarveOutSettings}
				<ExpertProtectionSettings config={config} set={setConfigKey} />
			</div>
		),
		sort: (
			<div className='space-y-10'>
				{haveListSettings}
				{jobTagSettings}
				<BudgetsEditor config={config} setConfig={setConfig} t={t} />
			</div>
		),
		battle: (
			<div className='space-y-10'>
				<ConfigPanel {...configPanelProps} sections={['pvp', 'raid', 'rocket']} />
				<LeagueTagSettings config={config} set={setConfigKey} />
				{raidRosterSettings}
			</div>
		),
		upgrade: (
			<div className='space-y-10'>
				<UpgradeSources onOpen={(area) => goToArea(area, true)} expertMode={!!effectiveConfig.expertMode} t={t} />
				{shadowKeeperSettings}
			</div>
		),
		trade: (
			<div className='space-y-10'>
				{/* Your own "let friends collect for you" list leads: it is the one
				    block here people come back to (event packs, share link). Open by
				    default on this page; the anchors are where the "edit" buttons on
				    the filter side land (openTradeSettingsAt). */}
				<div id={TRADE_ANCHOR_COLLECT} tabIndex={-1} className='scroll-mt-4 outline-none'>
					<ConfigPanel {...configPanelProps} sections={['friendCollect']} friendCollectInitiallyOpen />
				</div>
				<div id={TRADE_ANCHOR_BUDDIES} tabIndex={-1} className='scroll-mt-4 outline-none'>
					<ConfigPanel {...configPanelProps} sections={['buddyEvents']} />
				</div>
				<TradeTagSettings config={config} set={setConfigKey} />
				<BuddyManager buddies={config.buddies || []} onChange={(list) => setConfigKey('buddies', list)} />
			</div>
		),
	};

	return (
		<div
			className='min-h-screen bg-[#0F1419] text-[#E6EDF3]'
			style={{
				fontFamily:
					"'IBM Plex Sans', 'IBM Plex Sans Devanagari', 'IBM Plex Sans JP', 'Noto Sans TC', sans-serif",
			}}
		>
			<style>{`
        @import url('https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;500;600&family=IBM+Plex+Sans+Devanagari:wght@400;500;600&family=IBM+Plex+Sans+JP:wght@400;500;600&family=Noto+Sans+TC:wght@400;500;600&family=JetBrains+Mono:wght@400;500;700&display=swap');
        /* Browser glyph fallback walks the family list until it finds one with
           the requested codepoint. Latin text stays in IBM Plex Sans; HI/JA/
           zh-TW fall through to the script-specific Plex/Noto faces. */
        body { font-family: 'IBM Plex Sans', 'IBM Plex Sans Devanagari', 'IBM Plex Sans JP', 'Noto Sans TC', sans-serif; }
        .mono { font-family: 'JetBrains Mono', 'IBM Plex Sans Devanagari', 'IBM Plex Sans JP', 'Noto Sans TC', monospace; }
        .grid-bg {
          background-image:
            linear-gradient(rgba(94,175,197,0.04) 1px, transparent 1px),
            linear-gradient(90deg, rgba(94,175,197,0.04) 1px, transparent 1px);
          background-size: 24px 24px;
        }
        details > summary { list-style: none; cursor: pointer; }
        details > summary::-webkit-details-marker { display: none; }
        .chip-enter { animation: chipIn 0.18s ease-out; }
        @keyframes chipIn { from { transform: scale(0.85); opacity: 0; } to { transform: scale(1); opacity: 1; } }
      `}</style>

			{view === 'landing' && <Landing onNavigate={navigateView} />}
			{view === 'onboard' && (
				<SwipeOnboarding
					onComplete={completeOnboarding}
					onSkip={skipOnboarding}
					onNavigate={navigateView}
					expert={!!config.expertMode}
				/>
			)}
			{view === 'general' && <General onNavigate={navigateView} />}
			{view === 'regional' && <Regional onNavigate={navigateView} />}
			{view === 'trade' && <Trade onNavigate={navigateView} />}
			{view === 'rules' && <Rules onNavigate={navigateView} />}
			{view === 'algebra' && <Algebra onNavigate={navigateView} />}

			{view === 'workshop' && (
				<div className='grid-bg min-h-screen'>
					{/* Container matches the explainer's ChapterShell (max-w-4xl,
            px-4 sm:px-6, py-6 sm:py-8) so the brand mark + nav-bar sit at
            the same X/Y across landing, every chapter, and the workshop. */}
					<div className='max-w-4xl mx-auto px-4 sm:px-6 py-6 sm:py-8'>
						{/* HEADER — same brand mark as the explainer chapters, but tabs
              are workshop steps and the primary action returns to the
              explainer landing. */}
						<WorkshopNav
							currentStepKey={STEP_KEY_BY_NUMBER[currentStep]}
							showSteps={currentStep !== STEP_NUMBER_BY_KEY.filter}
							onStepClick={(key) => gotoStep(STEP_NUMBER_BY_KEY[key])}
							onSettingsClick={() => setShowSettings(true)}
							onNavigate={navigateView}
						/>
						<div className='mb-6' />

						{/* STEP 1 — WHERE */}
						{currentStep === 1 && (
							<StepWrapper
								title={t('app.step.where.title')}
								hint={t('app.step.where.hint')}
								onNext={() => gotoStep(2)}
								nextLabel={t('app.step.where.next_label')}
							>
									{homeMapSettings}
							</StepWrapper>
						)}

						{/* STEP 2 — WHAT */}
						{currentStep === 2 && (
							<StepWrapper
								title={t('app.step.what.title')}
								hint={t('app.step.what.hint')}
								onBack={() => gotoStep(1)}
								onNext={() => gotoStep(3)}
								nextLabel={t('app.step.what.next_label')}
							>
								<ConfigPanel
									config={config}
									setConfig={setConfigWithPiles}
									homeLocals={homeLocals}
									homeLocalTypeChecks={homeLocalTypeChecks}
									friendCollectTargets={friendCollectTargets}
									friendCollectSuggestions={friendCollectSuggestions}
									pvpMetaPacks={pvpMetaPacks}
								/>
							</StepWrapper>
						)}

						{/* STEP 3 — HAVE */}
						{currentStep === 3 && (
							<StepWrapper
								title={t('app.step.have.title')}
								hint={t('app.step.have.hint')}
								onBack={() => gotoStep(2)}
								onNext={() => gotoStep(4)}
								nextLabel={t('app.step.have.next_label')}
							>
								<div className='space-y-12'>
										{haveListSettings}
										{jobTagSettings}
										{mythCarveOutSettings}
										{smeargleMovesetSettings}
										{shadowKeeperSettings}
										{raidRosterSettings}
								</div>
							</StepWrapper>
						)}

						{/* STEP 4 — FILTER */}
						{currentStep === 4 && (
							<StepWrapper
								title={t('app.step.filter.title')}
								hint={t('app.step.filter.hint')}
							>
								<div className='space-y-6'>
									{/* Summary stats */}
									<div className='grid grid-cols-2 md:grid-cols-4 gap-2 mono text-xs'>
										<StatBox
											label={t('app.stats.location')}
											value={
												homeLocation
													? `${homeLocation[1].toFixed(1)}°,${homeLocation[0].toFixed(1)}°`
													: '—'
											}
										/>
										<StatBox label={t('app.stats.hundos')} value={hundos.length} />
										<StatBox label={t('app.filter.trash_label')} value={`${trash.length}c`} />
										<StatBox label={t('app.filter.trade_label')} value={`${trade.length}c`} />
									</div>
									<AreaTabs
										areas={FILTER_AREAS}
										current={filterArea}
										onSelect={selectArea}
										settings={areaSettings}
										onToggleSettings={() => goToArea(filterArea, !areaSettings)}
										onOpenHelp={() => openHelp(filterArea)}
										openHelpRef={helpPillRef}
										t={t}
									/>
									<SwipeAreas areas={FILTER_AREAS} current={filterArea} onSelect={selectArea} stage={stage}>
									<AreaPanel area='catch' current={filterArea}>
										{stage.settings ? (
											areaSettingsFor.catch
										) : (
											<>
												<BonusNudges nudges={bonusNudgeRows} onOpen={openNudge} t={t} locale={locale} />
												<AreaGroup id='clean' title={t('app.group.clean')} hint={t('app.group_hint.clean')} accent='#E74C3C'>
												<FilterBox
													label={t('app.filter.trash_label')}
													accent='#E74C3C'
													filterStr={trash}
													copied={copied.trash}
													onCopy={() => copyToClipboard('trash', trash)}
													hint={t('app.filter.trash_hint')}
												/>
												</AreaGroup>
												{eventCostumeTrash && costumeEvent && (
													<AreaGroup
														id='event-costumes'
														title={t('app.events.costume_relief.title', { params: { title: costumeEvent.title } })}
														accent='#FF6B5B'
													>
														<EventCostumeRelief
															filterStr={eventCostumeTrash}
															days={costumeEvent.daysSinceStart}
															copied={copied.event_costumes}
															onCopy={() => copyToClipboard('event_costumes', eventCostumeTrash)}
															t={t}
														/>
													</AreaGroup>
												)}
												<div className='pt-4'>
												<MegaPlanner
													plans={megaPlanRows}
													megaFilterFor={megaFilterFor}
													homeLocation={homeLocation}
													copied={copied}
													copyToClipboard={copyToClipboard}
													typeLabels={rocketTypeLabels}
													t={t}
													locale={locale}
												/>
												</div>
											</>
										)}
									</AreaPanel>
									<AreaPanel area='sort' current={filterArea}>
										{stage.settings ? (
											areaSettingsFor.sort
										) : (
											<>
												{sortingView}
											</>
										)}
									</AreaPanel>
									<AreaPanel area='upgrade' current={filterArea}>
										{stage.settings ? (
											areaSettingsFor.upgrade
										) : (
											<>
												{upgradeView}
											</>
										)}
									</AreaPanel>
									<AreaPanel area='battle' current={filterArea}>
										{stage.settings ? (
											areaSettingsFor.battle
										) : (
											<>
												{/* Team Rocket section — encounters & their post-fight cleanup */}
												<div className='pt-4'>
													<AreaGroup id='rocket' title={t('app.collapsible.aux_section_team_rocket')} hint={t('app.group_hint.rocket')} accent='#E74C3C'>
													<RocketCollapsible
														part='bosses'
														fetchedAt={rocketLineupsFetchedAt}
														leaders={rocketLeaders}
														typedGrunts={rocketTypedGrunts}
														genericGrunts={rocketGenericGrunts}
														typeLabels={rocketTypeLabels}
														lenientCounters={effectiveConfig.rocketLenientCounters !== false}
														open={showAuxRocketBosses}
														onToggle={() => setShowAuxRocketBosses((s) => !s)}
														copied={copied}
														copyToClipboard={copyToClipboard}
														t={t}
														outputLocale={effectiveOutputLocale}
													/>

													<RocketCollapsible
														part='grunts'
														fetchedAt={rocketLineupsFetchedAt}
														leaders={rocketLeaders}
														typedGrunts={rocketTypedGrunts}
														genericGrunts={rocketGenericGrunts}
														typeLabels={rocketTypeLabels}
														lenientCounters={effectiveConfig.rocketLenientCounters !== false}
														open={showAuxRocketGrunts}
														onToggle={() => setShowAuxRocketGrunts((s) => !s)}
														copied={copied}
														copyToClipboard={copyToClipboard}
														t={t}
														outputLocale={effectiveOutputLocale}
													/>
													</AreaGroup>
												</div>
												{/* Raids section — current bosses pulled from lily-dex-api;
			                    run `npm run fetch-raid-bosses` to refresh the snapshot. */}
												<div className='pt-4'>
													<AreaGroup id='raids' title={t('app.collapsible.aux_section_raids')} hint={t('app.group_hint.raids')} accent='#F5B82E'>
													<BossCollapsible
														icon={Target}
														hook={t('app.hook.raids_legendary')}
														titleKey='app.collapsible.aux_raids_legendary'
														fetchedAt={raidBossesFetchedAt}
														bossesByTier={raidFilters}
														eventGroups={eventRaidFilters.filter((e) => raidEventPanel(e) === 'legendary')}
														tierOrder={RAID_PANEL_TIERS.legendary}
														accent='#E74C3C'
														open={showAuxRaidsLegendary}
														onToggle={() => setShowAuxRaidsLegendary((s) => !s)}
														copied={copied}
														copyToClipboard={copyToClipboard}
														keyPrefix='raid'
														raidPlan={raidPlan}
														t={t}
														locale={locale}
													/>

													<BossCollapsible
														icon={Target}
														hook={t('app.hook.raids_mega')}
														titleKey='app.collapsible.aux_raids_mega'
														fetchedAt={raidBossesFetchedAt}
														bossesByTier={raidFilters}
														eventGroups={eventRaidFilters.filter((e) => raidEventPanel(e) === 'mega')}
														tierOrder={RAID_PANEL_TIERS.mega}
														accent='#E74C3C'
														open={showAuxRaidsMega}
														onToggle={() => setShowAuxRaidsMega((s) => !s)}
														copied={copied}
														copyToClipboard={copyToClipboard}
														keyPrefix='raid'
														raidPlan={raidPlan}
														t={t}
														locale={locale}
													/>

													<BossCollapsible
														icon={Target}
														hook={t('app.hook.raids_other')}
														titleKey='app.collapsible.aux_raids_other'
														fetchedAt={raidBossesFetchedAt}
														bossesByTier={raidFilters}
														eventGroups={eventRaidFilters.filter((e) => raidEventPanel(e) === 'other')}
														tierOrder={RAID_PANEL_TIERS.other}
														accent='#E74C3C'
														open={showAuxRaidsOther}
														onToggle={() => setShowAuxRaidsOther((s) => !s)}
														copied={copied}
														copyToClipboard={copyToClipboard}
														keyPrefix='raid'
														raidPlan={raidPlan}
														t={t}
														locale={locale}
													/>

													<MaxBattleCollapsible
														fetchedAt={raidBossesFetchedAt}
														maxTank={maxTank}
														bossesByTier={maxBattleFilters}
														eventGroups={eventMaxBattleFilters}
														tierOrder={['tier_3', 'tier_2', 'tier_1']}
														accent='#F39C12'
														open={showAuxMaxBattles}
														onToggle={() => setShowAuxMaxBattles((s) => !s)}
														copied={copied}
														copyToClipboard={copyToClipboard}
														t={t}
														locale={locale}
													/>
													</AreaGroup>
												</div>
												{/* PvP section — top-30 meta picks per league with loose
			                    PvP rank-1 IVs. Rankings pulled from lily-dex-api;
			                    daily sync via .github/workflows/sync-data.yml. */}
												<div className='pt-4'>
													<AreaGroup id='pvp' title={t('app.collapsible.aux_section_pvp')} hint={t('app.group_hint.pvp')} accent='#5EAFC5'>
													<PvpCollapsible
														fetchedAt={pvpRankingsFetchedAt}
														leagues={pvpFilters}
														cupFilters={cupFilters}
														open={showAuxPvp}
														onToggle={() => setShowAuxPvp((s) => !s)}
														copied={copied}
														copyToClipboard={copyToClipboard}
														t={t}
														locale={locale}
													/>
													{/* Smeargle moveset finder (expert): the Smeargle the
													    protection keeps, as one search. The hint says the
													    photographed Pokémon decides the moves. */}
													{effectiveConfig.expertMode && smeargleFinder?.clause && (
														<div className='mt-4'>
															<FilterBox
																label={t('app.filter.smeargle_finder_label')}
																accent='#5EAFC5'
																filterStr={smeargleFinder.clause}
																copied={copied.smeargle_finder}
																onCopy={() => copyToClipboard('smeargle_finder', smeargleFinder.clause)}
																hint={t('app.filter.smeargle_finder_hint', {
																	params: { fast: moveDisplayName(SMEARGLE_FAST_MOVE, locale) },
																})}
															/>
														</div>
													)}
													</AreaGroup>
												</div>
											</>
										)}
									</AreaPanel>
									<AreaPanel area='trade' current={filterArea}>
										{stage.settings ? (
											areaSettingsFor.trade
										) : (
											<>
												<AreaGroup id='trades' title={t('app.group.trades')} hint={t('app.group_hint.trades')} accent='#5EAFC5'>
												<FilterBox
													label={t('app.filter.trade_label')}
													accent='#5EAFC5'
													filterStr={trade}
													copied={copied.trade}
													onCopy={() => copyToClipboard('trade', trade)}
													hint={t('app.filter.trade_hint')}
												/>
													<Collapsible
														icon={ArrowLeftRight}
														hook={t('app.hook.trades')}
														label={t('app.collapsible.aux_trades')}
														open={showAuxTrades}
														onToggle={() => setShowAuxTrades((s) => !s)}
													>
														<div className='space-y-4'>
															{prestaged && (
																<FilterBox
																	label={t('app.filter.prestaged_label')}
																	accent='#9B59B6'
																	filterStr={prestaged}
																	copied={copied.prestaged}
																	onCopy={() => copyToClipboard('prestaged', prestaged)}
																	hint={t('app.filter.prestaged_hint', {
																		params: {
																			tags: [
																				effectiveConfig.basarTagName,
																				effectiveConfig.fernTauschTagName,
																			]
																				.filter(Boolean)
																				.map((tag) => `#${tag}`)
																				.join(', '),
																		},
																	})}
																/>
															)}
															{gift && (
																<FilterBox
																	label={t('app.filter.gift_label')}
																	accent='#27AE60'
																	filterStr={gift}
																	copied={copied.gift}
																	onCopy={() => copyToClipboard('gift', gift)}
																	hint={t('app.filter.gift_hint')}
																/>
															)}
															{rerollTrade && (
																<FilterBox
																	label={t('app.filter.reroll_trade_label')}
																	accent='#F5B82E'
																	filterStr={rerollTrade}
																	copied={copied.reroll_trade}
																	onCopy={() => copyToClipboard('reroll_trade', rerollTrade)}
																	hint={t('app.filter.reroll_trade_hint')}
																/>
															)}
															<FilterBox
																label={t('app.filter.pilot_long_label')}
																accent='#5EAFC5'
																filterStr={pilotLong}
																copied={copied.pilotLong}
																onCopy={() => copyToClipboard('pilotLong', pilotLong)}
																hint={t('app.filter.pilot_long_hint')}
															/>
															{evoSwapCandy && (
																<FilterBox
																	label={t('app.filter.evo_swap_candy_label')}
																	accent='#9B59B6'
																	filterStr={evoSwapCandy}
																	copied={copied.evoSwapCandy}
																	onCopy={() => copyToClipboard('evoSwapCandy', evoSwapCandy)}
																	hint={t('app.filter.evo_swap_candy_hint', {
																		params: {
																			tag: effectiveConfig.evoSwapTagName || 'EvoSwap',
																		},
																	})}
																/>
															)}
															{evoSwapItem && (
																<FilterBox
																	label={t('app.filter.evo_swap_item_label')}
																	accent='#9B59B6'
																	filterStr={evoSwapItem}
																	copied={copied.evoSwapItem}
																	onCopy={() => copyToClipboard('evoSwapItem', evoSwapItem)}
																	hint={t('app.filter.evo_swap_item_hint', {
																		params: {
																			tag: effectiveConfig.evoSwapTagName || 'EvoSwap',
																		},
																	})}
																/>
															)}
														</div>
													</Collapsible>
												</AreaGroup>
												<div className='pt-4'>
												<AreaGroup id='friends' title={t('app.group.friends')} hint={t('app.group_hint.friends')} accent='#E91E63'>
												{/* "Let friends collect for you" leads the group: your own
												    curated string, the way to its list and event packs, and the
												    share link. It used to sit inside the collapsed fallback
												    wishlists below, where nobody looked for it. */}
												<div className='space-y-3 border border-[#27AE60]/30 rounded-sm p-3 bg-[#27AE60]/5'>
													<div className='mono text-[10.5px] uppercase tracking-wider text-[#27AE60] flex items-center gap-1.5'>
														<Handshake size={12} aria-hidden='true' />
														{t('app.filter.friend_collect_section')}
													</div>
													{friendCollectTargets.length > 0 &&
														(friendCollectWishlist ? (
															<div>
																<FilterBox
																	label={t('app.filter.friend_collect_label')}
																	accent='#27AE60'
																	filterStr={
																		friendCollectMode === 'lucky' &&
																		effectiveConfig.friendCollectGuaranteedOnly
																			? friendCollectWishlistGuaranteed
																			: friendCollectWishlist
																	}
																	copied={copied.friendCollect}
																	onCopy={() =>
																		copyToClipboard(
																			'friendCollect',
																			friendCollectMode === 'lucky' &&
																				effectiveConfig.friendCollectGuaranteedOnly
																				? friendCollectWishlistGuaranteed
																				: friendCollectWishlist,
																		)
																	}
																	hint={
																		friendCollectMode === 'lucky' &&
																		effectiveConfig.friendCollectGuaranteedOnly
																			? `${t('app.filter.friend_collect_hint')} (${t('app.filter.friend_guaranteed_label')})`
																			: t('app.filter.friend_collect_hint')
																	}
																/>
															</div>
														) : (
															<p className='mono text-xs text-[#27AE60]'>
																{t('app.filter.friend_collect_all_owned')}
															</p>
														))}
													{/* The way back to the list and its event packs, for
	                            first-time setup too (no targets yet). */}
													<EditCollectListButton
														empty={friendCollectTargets.length === 0}
														onClick={() => openTradeSettingsAt(TRADE_ANCHOR_COLLECT)}
														t={t}
													/>
													{/* Outside the branch above on purpose: once the last
	                            target lands, an empty link is what clears the list on
	                            friends' side. */}
													<ShareWishLink
														config={config}
														targets={friendCollectTargets}
														onConfigChange={(patch) => setConfig((prev) => ({ ...prev, ...patch }))}
													/>

												</div>
												{(buddyCatchFilters.length > 0 || buddyCleanupFilters.length > 0) && (
													<BuddyCatchSection
														buddyCatchFilters={buddyCatchFilters}
														buddyCleanupFilters={buddyCleanupFilters}
														copied={copied}
														onCopy={(key, text) => copyToClipboard(key, text)}
														onEdit={() => openTradeSettingsAt(TRADE_ANCHOR_BUDDIES)}
														dropped={wishDropped}
														onDismissDropped={() => setWishDropped(null)}
													/>
												)}
													<Collapsible
														icon={Heart}
														hook={t('app.hook.friend_wishlist')}
														label={t('app.collapsible.friend_wishlist')}
														open={showFriendWishlist}
														onToggle={() => setShowFriendWishlist((s) => !s)}
													>
														<div className='space-y-4'>
															{/* Fallback wishlists — blacklist of everything already owned. */}
															<p className='mono text-xs text-[#8B98A5] leading-relaxed'>
																{t('app.filter.friend_wishlist_intro')}
															</p>
															<div>
																<FilterBox
																	label={t('app.filter.friend_lucky_label')}
																	accent='#F5B82E'
																	filterStr={
																		friendGuaranteedLucky
																			? friendLuckyWishlistGuaranteed
																			: friendLuckyWishlist
																	}
																	copied={copied.friendLucky}
																	onCopy={() =>
																		copyToClipboard(
																			'friendLucky',
																			friendGuaranteedLucky
																				? friendLuckyWishlistGuaranteed
																				: friendLuckyWishlist,
																		)
																	}
																	hint={t('app.filter.friend_lucky_hint')}
																/>
																<label className='flex items-start gap-2 cursor-pointer mono text-xs mt-2'>
																	<input
																		type='checkbox'
																		checked={friendGuaranteedLucky}
																		onChange={(e) => setFriendGuaranteedLucky(e.target.checked)}
																		className='mt-0.5'
																	/>
																	<div>
																		<span className='text-[#E6EDF3]'>
																			{t('app.filter.friend_guaranteed_label')}
																		</span>
																		<p className='text-[#8B98A5] mt-0.5'>
																			{t('app.filter.friend_guaranteed_help')}
																		</p>
																	</div>
																</label>
															</div>
															<FilterBox
																label={t('app.filter.friend_hundo_label')}
																accent='#5EAFC5'
																filterStr={friendHundoWishlist}
																copied={copied.friendHundo}
																onCopy={() => copyToClipboard('friendHundo', friendHundoWishlist)}
																hint={t('app.filter.friend_hundo_hint')}
															/>
														</div>
													</Collapsible>
												</AreaGroup>
												</div>
											</>
										)}
									</AreaPanel>
									</SwipeAreas>
									{areaSettings && (
										<SettingsExitBar area={filterArea} onExit={() => goToArea(filterArea, false)} t={t} />
									)}

									{/* Internals — set theory / raw clauses / verify */}
									<div className='pt-4'>
										<AreaGroup id='nerd' title={t('app.collapsible.aux_section_nerd_stuff')} hint={t('app.group_hint.nerd')} accent='#8090A0'>
										<Collapsible
											icon={Sigma}
											hook={t('app.hook.set_theory')}
											label={t('app.collapsible.set_theory')}
											open={showSetTheory}
											onToggle={() => setShowSetTheory((s) => !s)}
										>
											<SetTheory
												hundos={hundos}
												luckies={luckies}
												luckyHundoSet={luckyHundoSet}
												TE_full={TE_full}
												TE_trim={TE_trim}
												cfg={effectiveConfig}
											/>
										</Collapsible>

										<Collapsible
											icon={List}
											hook={t('app.hook.raw_clauses')}
											label={t('app.collapsible.raw_clauses')}
											open={showRawClauses}
											onToggle={() => setShowRawClauses((s) => !s)}
										>
											<RawClausesPanel
												trashClauses={trashClauses}
												tradeClauses={tradeClauses}
												sortClauses={sortClauses}
												luckySortClauses={luckySortClauses}
												prestagedClauses={prestagedClauses}
												giftClauses={giftClauses}
												buddyCatchFilters={buddyCatchFilters}
												buddyCleanupFilters={buddyCleanupFilters}
											/>
										</Collapsible>

										<Collapsible
											icon={BadgeCheck}
											hook={t('app.hook.verify')}
											label={t('app.collapsible.verify')}
											open={showVerify}
											onToggle={() => setShowVerify((s) => !s)}
										>
											<VerifyPanel
												trash={trash}
												trade={trade}
												hundos={hundos}
												outputLocale={effectiveOutputLocale}
											/>
										</Collapsible>
										</AreaGroup>
									</div>
								</div>
							</StepWrapper>
						)}

						{/* FOOTER */}
						<footer className='mt-12 pt-6 border-t border-[#1F2933] mono text-xs text-[#8090A0] flex items-center gap-2 flex-wrap'>
							<Sparkles size={11} className='text-[#5EAFC5]' />
							{t('app.footer.saved_locally')} · {t('app.stats.hundos')} {hundos.length} · {t('app.filter.trash_label')} {trash.length}c · {t('app.filter.trade_label')} {trade.length}c
							{homeLocation && (
								<span>
									{' '}
									· {t('app.stats.location')} {homeLocation[1].toFixed(1)}°,{homeLocation[0].toFixed(1)}°
								</span>
							)}
							<button
								onClick={() => {
									setShowChangelog(true);
									setChangelogSeen(CHANGELOG.length);
								}}
								className='ml-auto flex items-center gap-1.5 hover:text-[#E6EDF3] transition underline decoration-dotted underline-offset-2'
							>
								{t('app.changelog.footer_link')}
								{changelogSeen < CHANGELOG.length && (
									<span className='w-1.5 h-1.5 rounded-full bg-[#E67E22] inline-block' aria-hidden='true' />
								)}
							</button>
						</footer>
						<AppCredit />
					</div>
				</div>
			)}

			<SettingsModal
				open={showSettings}
				onClose={() => {
					setShowSettings(false);
					setResetArmed(false);
				}}
				config={config}
				setConfig={setConfigWithPiles}
				onResetAll={resetAll}
				resetArmed={resetArmed}
				onExport={exportState}
				onImport={applyImportEnvelope}
				syncOut={syncOut}
				onPasteSyncLink={openPastedSyncLink}
				onRunSetup={() => {
					setShowSettings(false);
					// The hashchange listener resolves this to view=workshop, step ①.
					if (typeof window !== 'undefined') window.location.hash = '#workshop/where';
				}}
			/>
			{/* Waits for storage: accepting before the saved buddies have loaded
			    would write over them. */}
			{loaded && (
				<WishLinkDialog
					result={wishLink}
					buddies={config.buddies || []}
					outputLocale={effectiveOutputLocale}
					onClose={() => setWishLink(null)}
					onAccept={(choice) => {
						if (wishLink?.ok) {
							const before = (config.buddies || []).find((b) => b?.id === choice.buddyId);
							const applied = applyWishToBuddies(config.buddies || [], wishLink.wish, normalizeBuddyTarget, choice);
							// The friend's app may read a newer snapshot than the sender's
							// did when they made the link: run the new-release rule at once
							// rather than on the next load.
							const releases = applyNewReleases({ ...config, buddies: applied.buddies });
							setConfig((prev) => ({
								...prev,
								buddies: releases.config.buddies,
								friendCollectSpecies: releases.config.friendCollectSpecies,
								friendCollectAutoNewSeen: releases.config.friendCollectAutoNewSeen,
							}));
							if (releases.notices.length > 0) setReleaseNotices(releases.notices);
							// Land on that friend's filters, and say what the link dropped:
							// those copies are what the cleanup filter there now shows.
							const landed = applied.buddies.find((b) => b?.id === applied.buddyId);
							if (landed && choice.mode !== 'remove') {
								const prefix = bareTagPrefix(landed.tagPrefix);
								const dropped =
									choice.mode === 'update' && before
										? droppedWishSpecies(before.targetSpecies, landed.targetSpecies).map((sp) =>
												capFirst(speciesForOutput(sp, effectiveOutputLocale)),
											)
										: [];
								setWishDropped(dropped.length ? { prefix, species: dropped } : null);
								setPendingAnchor({ id: buddyFiltersAnchor(prefix), settings: false });
							}
							announce(
								t(choice.mode === 'remove' ? 'app.share.receive.removed' : 'app.share.receive.done', {
									params: { name: wishLink.wish.name },
								}),
							);
						}
						setWishLink(null);
					}}
				/>
			)}
			{/* Waits for storage too: the review compares the link with what is here. */}
			{loaded && (
				<SyncLinkDialog
					result={syncLink}
					current={{ hundos, luckies, topAttackers, topMaxAttackers, config, homeLocation, bazaarTags }}
					outputLocale={effectiveOutputLocale}
					onClose={() => setSyncLink(null)}
					onAccept={() => {
						if (!syncLink?.ok) return;
						applyImportEnvelope(syncLink.envelope);
						// A device set up from a link is past the first-run cards.
						setOnboarded(true);
						announce(t('app.modal.sync.review.done'));
						setSyncLink({ applied: true });
					}}
				/>
			)}
			<HundoRegionalNotice notices={hundoRegionalNotice} onClose={() => setHundoRegionalNotice([])} />
			{/* Sequential, not stacked: the regional notice (if any) shows first. */}
			{hundoRegionalNotice.length === 0 && (
				<FriendCollectCoveredNotice
					notices={friendCollectCoveredNotice}
					onClose={() => setFriendCollectCoveredNotice([])}
				/>
			)}
			<RegionalSyncNotice
				notices={regionalNotices}
				onClose={() => setRegionalNotices([])}
				onShowChangelog={() => {
					setRegionalNotices([]);
					setShowChangelog(true);
					setChangelogSeen(CHANGELOG.length);
				}}
			/>
			{regionalNotices.length === 0 && (
				<NewReleaseNotice
					notices={releaseNotices}
					outputLocale={effectiveOutputLocale}
					onClose={() => setReleaseNotices([])}
				/>
			)}
			<ChangelogModal open={showChangelog} onClose={() => setShowChangelog(false)} />
			{helpArea && <HelpSheet area={helpArea} onClose={closeHelp} t={t} />}
		</div>
	);
}

// ── Stepper-internal subcomponents ─────────────────────────────────────────

// Each step is its own conditionally-rendered <StepWrapper>, so moving between
// steps UNMOUNTS one and MOUNTS another — which means a "skip the first render"
// guard inside the component would never fire. Module-level instead: the first
// step mounted in a session is a page load, where stealing focus would be
// hostile; every later mount is the result of a deliberate navigation.
let stepMountedOnce = false;

function StepWrapper({ title, hint, children, onBack, onNext, nextLabel }) {
	const { t } = useTranslation();
	const headingRef = useRef(null);
	useEffect(() => {
		// Navigating swapped the whole panel and unmounted the control that was
		// activated (Next / Back / a nav tab), so focus fell to <body>: a keyboard
		// user restarted from the top of the document and a screen-reader user was
		// told nothing had happened. Send focus to the new step's heading instead.
		if (!stepMountedOnce) {
			stepMountedOnce = true;
			return;
		}
		headingRef.current?.focus({ preventScroll: false });
	}, []);
	return (
		<section className='space-y-5'>
			<div>
				<h2 ref={headingRef} tabIndex={-1} className='mono text-xl font-bold text-[#E6EDF3]'>
					{title}
				</h2>
				{hint && <p className='text-sm text-[#8B98A5] mt-1.5 max-w-2xl'>{hint}</p>}
			</div>
			<div>{children}</div>
			<div className='flex items-center gap-2 pt-4 border-t border-[#1F2933]'>
				{onBack && (
					<button
						onClick={onBack}
						className='mono text-sm bg-[#1F2933] hover:bg-[#2D3A47] text-[#E6EDF3] px-4 py-2 rounded-sm transition'
					>
						{t('app.step.back_button')}
					</button>
				)}
				<div className='flex-1' />
				{onNext && (
					<button
						onClick={onNext}
						className='mono text-sm bg-[#E74C3C] hover:bg-[#FF5A4A] text-white px-4 py-2 rounded-sm transition'
					>
						{nextLabel || t('app.step.next_default')}
					</button>
				)}
			</div>
		</section>
	);
}

function StatBox({ label, value }) {
	return (
		<div className='border border-[#1F2933] rounded-sm px-3 py-2'>
			<div className='text-[10px] uppercase tracking-wider text-[#8090A0]'>{label}</div>
			<div className='text-[#E6EDF3] mt-0.5'>{value}</div>
		</div>
	);
}

// The filter side's way into the curated "collect for me" list and its event
// packs, which live in the Trade settings. Replaces a hint that pointed at a
// wizard step the app no longer has.
function EditCollectListButton({ onClick, empty = false, t }) {
	return (
		<button
			type='button'
			onClick={onClick}
			className='mono text-xs min-h-[32px] px-3 rounded-sm border border-[#27AE60]/50 text-[#27AE60] hover:bg-[#27AE60]/10 inline-flex items-center gap-1.5 transition'
		>
			<Settings size={12} aria-hidden='true' />
			{t(empty ? 'app.filter.friend_collect_setup_button' : 'app.filter.friend_collect_edit_button')}
		</button>
	);
}

function BuddyCatchSection({ buddyCatchFilters, buddyCleanupFilters = [], copied, onCopy, onEdit, dropped = null, onDismissDropped }) {
	const { t } = useTranslation();
	// One block per buddy, in buddy order. A buddy whose list is empty has no
	// catch filter but can still have tags to clean up, so the two lists are
	// merged on the tag prefix rather than read off the catch filters alone.
	const byPrefix = new Map();
	for (const b of buddyCatchFilters) byPrefix.set(b.prefix, { name: b.buddyName, catchF: b });
	for (const c of buddyCleanupFilters) {
		const row = byPrefix.get(c.prefix) || { name: c.buddyName };
		byPrefix.set(c.prefix, { ...row, cleanup: c });
	}
	return (
		<div className='space-y-3'>
			<div className='mono text-[10.5px] uppercase tracking-wider text-[#E67E22] flex items-baseline gap-2'>
				<span>{t('app.buddy_catch.section_title')}</span>
				<span className='text-[#8090A0] normal-case'>· {t('app.buddy_catch.section_subtitle')}</span>
			</div>
			{[...byPrefix.entries()].map(([prefix, row]) => {
				const key = `buddyCatch:${prefix}`;
				const cleanKey = `buddyCleanup:${prefix}`;
				return (
					<div key={prefix} id={buddyFiltersAnchor(prefix)} tabIndex={-1} className='space-y-2 scroll-mt-4 outline-none'>
						{dropped?.prefix === prefix && (
							<div role='status' className='mono text-xs text-[#E6EDF3] border border-[#E67E22]/40 bg-[#E67E22]/10 rounded-sm px-3 py-2 flex items-start gap-2'>
								<span className='flex-1 leading-relaxed'>
									{t('app.buddy_cleanup.dropped', {
										params: { name: row.name, count: dropped.species.length, species: dropped.species.join(', ') },
									})}
								</span>
								{onDismissDropped && (
									<button
										type='button'
										onClick={onDismissDropped}
										aria-label={t('app.buddy_cleanup.dropped_dismiss')}
										className='shrink-0 min-h-[24px] min-w-[24px] text-[#8B98A5] hover:text-[#E6EDF3]'
									>
										<X size={14} aria-hidden='true' />
									</button>
								)}
							</div>
						)}
						{row.catchF && (
							<FilterBox
								label={t('app.buddy_catch.filter_label', { params: { name: row.name } })}
								accent='#E67E22'
								filterStr={row.catchF.filter}
								copied={copied[key]}
								onCopy={() => onCopy(key, row.catchF.filter)}
							/>
						)}
						{row.cleanup && (
							<FilterBox
								label={t('app.buddy_cleanup.filter_label', { params: { name: row.name } })}
								accent='#8B98A5'
								filterStr={row.cleanup.filter}
								copied={copied[cleanKey]}
								onCopy={() => onCopy(cleanKey, row.cleanup.filter)}
								hint={t(
									row.cleanup.wanted > 0 ? 'app.buddy_cleanup.hint' : 'app.buddy_cleanup.hint_empty',
									{ params: { name: row.name, tag: `#${prefix}` } },
								)}
							/>
						)}
						{onEdit && (
							<button
								type='button'
								onClick={onEdit}
								className='mono text-xs min-h-[32px] px-3 rounded-sm border border-[#E67E22]/40 text-[#E67E22] hover:bg-[#E67E22]/10 inline-flex items-center gap-1.5 transition'
							>
								<Settings size={12} aria-hidden='true' />
								{t('app.buddy_catch.edit_list', { params: { name: row.name } })}
							</button>
						)}
					</div>
				);
			})}
		</div>
	);
}

// The have-list chip add-on: one refinement row per chip, whatever axis the
// species happens to carry. Click-only — typed input never sets an annotation,
// and no badge active = unknown = species-level behaviour everywhere (exactly
// the pre-annotation semantics).
//
// All three axes record what you OWN, additively, into their own config map:
//   form   → hundoForms   / luckyForms   — which regional form(s) this copy is.
//            Feeds the friend-collect coverage predicate and the form-scoped
//            `!+family` exclusions in the fallback wishlists.
//   gender → hundoGenders / luckyGenders — for GENDER_SLOT_DEX species, where
//            the wrong gender is a dead end. Which genders CLOSE the slot is
//            the catalog's call, so a recorded-but-not-closing pick stays blue
//            and only a complete set turns amber.
//   slot   → hundoSlots   / luckySlots   — un-searchable slots. These can never
//            become a guard; ticking every one of them is what finally lets a
//            wishlist exclude the family, which is the whole mechanism.
// The catalogs are disjoint, so a chip always renders at most one axis row.
//
// A fourth, line-level control sits before the row on every species that has
// a line at all:
//   scope  → hundoScope   / luckyScope   — what this copy stands for when a
//            wishlist, a pack or a curated chip asks "is this line done?":
//            the whole family (default), this copy and what it can still
//            become ('upward'), or this copy alone ('exact'). See upwardReach.
function HaveRefinementBadges({
	species,
	formsAnn,
	onFormsAnnChange,
	gendersAnn,
	onGendersAnnChange,
	slotsAnn,
	onSlotsAnnChange,
	scopeAnn,
	onScopeAnnChange,
	accent,
	activeSlot,
	t,
}) {
	return (
		<>
			<HaveScopeBadge
				species={species}
				scopeAnn={scopeAnn}
				onScopeAnnChange={onScopeAnnChange}
				accent={accent}
				t={t}
			/>
			<HaveAxisBadges
				species={species}
				formsAnn={formsAnn}
				onFormsAnnChange={onFormsAnnChange}
				gendersAnn={gendersAnn}
				onGendersAnnChange={onGendersAnnChange}
				slotsAnn={slotsAnn}
				onSlotsAnnChange={onSlotsAnnChange}
				activeSlot={activeSlot}
				t={t}
			/>
		</>
	);
}

// The line-scope toggle. Cycles family → upward → exact → family on click, the
// way the buddy targets' exact / +family toggle does, and renders only for
// species with a line to scope (a Lapras has nothing above or below it). The
// default is stored as absence and reads quiet — grey, like an unset axis —
// so an untouched chip looks exactly as it did; the two explicit scopes light
// up in the list's accent.
function HaveScopeBadge({ species, scopeAnn, onScopeAnnChange, accent = '#5EAFC5', t }) {
	if (!onScopeAnnChange) return null;
	const dex = resolveSpeciesInfo(species)?.dex;
	if (!dex || !lineHasStages(dex)) return null;
	// The map is keyed canonically (mergeImportedConfig), while an imported
	// hundo entry keeps its typed spelling — so resolve before reading or
	// writing, or an imported "Beedrill" would never find its own scope.
	const key = canonSpeciesKey(species);
	const dflt = haveScopeDefault(dex);
	const scope = haveScopeOf(scopeAnn, key, dex);
	// Cycle from the species' default (haveScopeCycle). Landing back on the
	// default clears the key, so absence keeps meaning default.
	const order = haveScopeCycle(dflt);
	const next = order[(order.indexOf(scope) + 1) % order.length];
	const cycle = () => {
		if (next === dflt) onScopeAnnChange(omitKey(omitKey(scopeAnn, species), key));
		else onScopeAnnChange({ ...omitKey(scopeAnn, species), [key]: next });
	};
	const explicit = scope !== dflt;
	return (
		<button
			onClick={cycle}
			title={t('app.have_scope.help')}
			aria-label={t('app.have_scope.aria', {
				params: {
					species: capFirst(species),
					scope: t(`app.have_scope.${scope}_long`),
					next: t(`app.have_scope.${next}_long`),
				},
			})}
			className={`${CHIP_BADGE_TARGET} text-[9px] px-1 py-px [@media(pointer:coarse)]:text-[11px] [@media(pointer:coarse)]:px-2.5 ${
				explicit ? '' : 'bg-transparent border-[#2D3A47] text-[#5A6673] hover:text-[#E6EDF3]'
			}`}
			style={explicit ? { background: `${accent}40`, borderColor: `${accent}80`, color: accent } : undefined}
		>
			{t(`app.have_scope.${scope}`)}
		</button>
	);
}

function HaveAxisBadges({
	species,
	formsAnn,
	onFormsAnnChange,
	gendersAnn,
	onGendersAnnChange,
	slotsAnn,
	onSlotsAnnChange,
	activeSlot,
	t,
}) {
	const entry = refinementAxisFor(species);
	if (!entry) return null;
	const [ann, onChange, helpKey] = {
		[AXIS_FORM]: [formsAnn, onFormsAnnChange, 'app.have_forms.help'],
		[AXIS_GENDER]: [gendersAnn, onGendersAnnChange, 'app.have_genders.help'],
		[AXIS_SLOT]: [slotsAnn, onSlotsAnnChange, 'app.have_slots.help'],
	}[entry.axis];
	if (!onChange) return null;
	const owned = new Set(ann?.[species] || []);
	// Amber = this axis is finished, so "done" reads differently from "recorded
	// but still hunting". Forms stay blue: a species-level lucky is never
	// "complete" just because every catalog form is ticked — the wishlists
	// scope by form rather than closing a slot.
	const complete = entry.axis !== AXIS_FORM && refinementComplete(entry, owned);
	const toggle = (key) => {
		const next = new Set(owned);
		if (next.has(key)) next.delete(key);
		else next.add(key);
		if (next.size > 0) onChange({ ...(ann || {}), [species]: [...next] });
		else onChange(omitKey(ann, species));
	};
	return (
		<RefinementBadges
			entry={entry}
			t={t}
			title={t(helpKey)}
			tint={complete ? '#E2B93B' : '#5EAFC5'}
			stateFor={(key) => (owned.has(key) ? 'on' : 'off')}
			onToggle={toggle}
			ringFor={entry.axis === AXIS_SLOT ? (key) => key === activeSlot : undefined}
			titleFor={
				entry.axis === AXIS_SLOT
					? (key) => (key === activeSlot ? t('app.have_slots.spawning_now') : undefined)
					: undefined
			}
		/>
	);
}

// Explains the inferred Sesokitz season and lets the user override or switch
// it off. Rendered once under the have-list editors rather than per chip.
function SeasonNote({ hemisphere, season, window, auto, onAuto, onOverride, overridden, relevant, t }) {
	const { locale } = useTranslation();
	// Show it exactly when a seasonal species is on a have-list — otherwise it is
	// noise for the ~everyone who owns no Sesokitz. Crucially it must NOT hide
	// when auto is on but no season could be derived (no home pin): the auto
	// toggle and the manual override live in here, so hiding then strands the
	// user with no way to reach either.
	if (!relevant) return null;
	const until =
		window && window.end
			? new Date(window.end).toLocaleDateString(locale, { day: 'numeric', month: 'short' })
			: null;
	return (
		<div className='mt-4 rounded-sm border border-[#2D3A47] bg-[#141C24] px-3 py-2'>
			<p className='mono text-[10px] leading-relaxed text-[#8B98A5]'>
				{season
					? t(overridden ? 'app.have_slots.season_note_manual' : 'app.have_slots.season_note', {
							params: {
								hemisphere: t(`app.have_slots.hemisphere.${hemisphere || 'unknown'}`),
								season: t(`app.have_slots.season.${season}`),
								until: until || '—',
							},
						})
					: auto
						? t('app.have_slots.season_note_unknown')
						: t('app.have_slots.season_note_off')}
			</p>
			<div className='mt-1.5 flex flex-wrap items-center gap-1'>
				<button
					onClick={onAuto}
					aria-pressed={auto && !overridden}
					className={`text-[9px] px-1 py-px rounded-sm border transition ${
						auto && !overridden
							? 'bg-[#5EAFC5]/25 border-[#5EAFC5]/50 text-[#5EAFC5]'
							: 'bg-transparent border-[#2D3A47] text-[#5A6673] hover:text-[#E6EDF3]'
					}`}
				>
					{t('app.have_slots.season_auto')}
				</button>
				{['spring', 'summer', 'autumn', 'winter'].map((sn) => (
					<button
						key={sn}
						onClick={() => onOverride(sn)}
						aria-pressed={overridden && season === sn}
						className={`text-[9px] px-1 py-px rounded-sm border transition ${
							overridden && season === sn
								? 'bg-[#E2B93B]/25 border-[#E2B93B]/50 text-[#E2B93B]'
								: 'bg-transparent border-[#2D3A47] text-[#5A6673] hover:text-[#E6EDF3]'
						}`}
					>
						{t(`app.have_slots.season.${sn}`)}
					</button>
				))}
			</div>
		</div>
	);
}

// One field at the top of the have step that adds to the hundos, the luckies
// or both. The per-list inputs sit below their chips, so with a few hundred
// entries they are a long scroll away; this one never moves. Same free-text
// parser and suggestions as the list inputs; unrecognised tokens stay in the
// field, and the outcome is shown and announced because the chips it changed
// are usually off-screen.
const QUICK_ADD_TARGETS = [
	{ id: 'hundo', accent: '#5EAFC5' },
	{ id: 'lucky', accent: '#F5B82E' },
	{ id: 'both', accent: '#E6EDF3' },
];
function QuickHaveAdd({ onAdd }) {
	const { t } = useTranslation();
	const announce = useAnnounce();
	const [text, setText] = useState('');
	const [target, setTarget] = useState('hundo');
	const [result, setResult] = useState(null);
	const canAdd = splitSpeciesInput(text).length > 0;

	function submit() {
		const res = onAdd(text, target);
		if (!res) return;
		setText(res.unresolved.join(', '));
		const list = t(`app.quick_add.target.${target}`);
		const parts = [
			res.added.length > 0
				? t('app.quick_add.added', { params: { count: res.added.length, list, names: res.added.join(', ') } })
				: t('app.quick_add.nothing_new', { params: { list } }),
		];
		if (res.unresolved.length > 0)
			parts.push(t('app.quick_add.unresolved', { params: { count: res.unresolved.length } }));
		const message = parts.join(' · ');
		setResult({ message, ok: res.added.length > 0 });
		announce(message);
	}

	return (
		<div className='mb-8 border border-[#1F2933] rounded-sm p-3 bg-[#0B0F14] space-y-2.5'>
			<div className='flex flex-wrap items-center justify-between gap-2'>
				<span className='mono text-[10.5px] uppercase tracking-wider text-[#8090A0]'>
					{t('app.quick_add.title')}
				</span>
				<div role='group' aria-label={t('app.quick_add.target_label')} className='flex gap-1'>
					{QUICK_ADD_TARGETS.map((opt) => (
						<button
							key={opt.id}
							onClick={() => setTarget(opt.id)}
							aria-pressed={target === opt.id}
							style={target === opt.id ? { color: opt.accent, borderColor: opt.accent } : undefined}
							className={`mono text-xs px-2 py-0.5 rounded-sm border transition ${
								target === opt.id
									? 'bg-[#1F2933]'
									: 'bg-transparent border-[#2D3A47] text-[#8090A0] hover:text-[#E6EDF3]'
							}`}
						>
							{t(`app.quick_add.target.${opt.id}`)}
						</button>
					))}
				</div>
			</div>
			<div className='flex gap-2'>
				<SpeciesInput
					value={text}
					onChange={(v) => {
						setText(v);
						setResult(null);
					}}
					onSubmit={submit}
					aria-label={t('app.quick_add.input_label')}
					placeholder={t('app.hundos.input_placeholder')}
					className='mono text-sm flex-1 bg-[#1F2933] border border-[#2D3A47] focus:border-[#5EAFC5] outline-hidden px-3 py-2 rounded-sm text-[#E6EDF3] placeholder:text-[#8090A0]'
				/>
				<button
					onClick={submit}
					disabled={!canAdd}
					className='mono text-sm bg-[#E74C3C] hover:bg-[#FF5A4A] disabled:bg-[#2D3A47] disabled:text-[#8090A0] text-white px-4 py-2 rounded-sm transition flex items-center gap-1.5'
				>
					<Plus size={14} /> {t('app.hundos.add_button')}
				</button>
			</div>
			{result && (
				<p className={`mono text-xs ${result.ok ? 'text-[#27AE60]' : 'text-[#8B98A5]'}`}>{result.message}</p>
			)}
		</div>
	);
}

function HundosEditor({
	hundos,
	setHundos,
	newHundo,
	setNewHundo,
	addHundo,
	removeHundo,
	formsAnn,
	onFormsAnnChange,
	gendersAnn,
	onGendersAnnChange,
	slotsAnn,
	onSlotsAnnChange,
	scopeAnn,
	onScopeAnnChange,
	activeSlot,
}) {
	const { t } = useTranslation();
	// Live preview of what's about to be added: parse the input, resolve each token,
	// show a green chip for each resolved one + a red marker for unresolved tokens.
	const previewTokens = useMemo(() => {
		return splitSpeciesInput(newHundo)
			.map((tok) => {
				const info = resolveSpeciesInfo(tok);
				return { input: tok, info };
			});
	}, [newHundo]);

	const resolved = previewTokens.filter((p) => p.info);
	const unresolved = previewTokens.filter((p) => !p.info);
	const newResolved = resolved.filter((p) => !hundos.includes(p.info.names.de.toLowerCase()));
	const dupes = resolved.filter((p) => hundos.includes(p.info.names.de.toLowerCase()));

	return (
		<div className='space-y-4'>
			<div className='mono text-[10.5px] uppercase tracking-wider text-[#8090A0]'>
				{t('app.hundos.count', { params: { count: hundos.length } })}
			</div>

			<div className='flex flex-wrap gap-1.5'>
				{hundos.map((h) => (
					<span
						key={h}
						className='chip-enter mono text-xs bg-[#1F2933] hover:bg-[#2D3A47] text-[#E6EDF3] pl-2.5 pr-1.5 py-1 rounded-sm flex items-center gap-1.5 transition group'
					>
						<span className='text-[#5EAFC5]'>+</span>
						{h}
						<HaveRefinementBadges
							species={h}
							formsAnn={formsAnn}
							onFormsAnnChange={onFormsAnnChange}
							gendersAnn={gendersAnn}
							onGendersAnnChange={onGendersAnnChange}
							slotsAnn={slotsAnn}
							onSlotsAnnChange={onSlotsAnnChange}
							scopeAnn={scopeAnn}
							onScopeAnnChange={onScopeAnnChange}
							accent='#5EAFC5'
							activeSlot={activeSlot}
							t={t}
						/>
						<button
							onClick={() => removeHundo(h)}
							aria-label={t('app.a11y.remove_species', { params: { name: h } })}
							className={`${CHIP_REMOVE_TARGET} opacity-40 group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100 hover:text-[#E74C3C] transition`}
						>
							<X size={12} />
						</button>
					</span>
				))}
				{hundos.length === 0 && (
					<span className='mono text-xs text-[#8B98A5] italic'>{t('app.hundos.empty')}</span>
				)}
			</div>

			<div className='flex gap-2'>
				<SpeciesInput
					value={newHundo}
					onChange={setNewHundo}
					onSubmit={addHundo}
					aria-label={t('app.a11y.species_input')}
					placeholder={t('app.hundos.input_placeholder')}
					className='mono text-sm flex-1 bg-[#1F2933] border border-[#2D3A47] focus:border-[#5EAFC5] outline-hidden px-3 py-2 rounded-sm text-[#E6EDF3] placeholder:text-[#8090A0]'
				/>
				<button
					onClick={addHundo}
					disabled={previewTokens.length === 0 || newResolved.length === 0}
					className='mono text-sm bg-[#E74C3C] hover:bg-[#FF5A4A] disabled:bg-[#2D3A47] disabled:text-[#8090A0] text-white px-4 py-2 rounded-sm transition flex items-center gap-1.5'
				>
					<Plus size={14} /> {t('app.hundos.add_button')}
				</button>
			</div>

			{/* Live preview of what would be added */}
			{previewTokens.length > 0 && (
				<div className='border border-[#1F2933] rounded-sm p-2.5 bg-[#0B0F14] space-y-1.5'>
					<div className='mono text-[10px] uppercase tracking-wider text-[#8090A0]'>
						{t('app.hundos.preview_summary', {
							params: { new: newResolved.length, dupes: dupes.length, unresolved: unresolved.length },
						})}
					</div>
					<div className='flex flex-wrap gap-1.5'>
						{previewTokens.map((tok, i) => {
							if (!tok.info) {
								return (
									<span
										key={i}
										className='mono text-[11px] bg-[#E74C3C]/15 text-[#E74C3C] px-2 py-0.5 rounded-sm'
										title={t('app.hundos.unresolved_title')}
									>
										✗ {tok.input}
									</span>
								);
							}
							const isDupe = hundos.includes(tok.info.names.de.toLowerCase());
							const labelByType = {
								number: '#',
								en: 'EN',
								de: 'DE',
								es: 'ES',
								fr: 'FR',
								'zh-TW': 'ZH',
								hi: 'HI',
								ja: 'JA',
							};
							return (
								<span
									key={i}
									className={`mono text-[11px] px-2 py-0.5 rounded-sm flex items-center gap-1 ${
										isDupe ? 'bg-[#8090A0]/15 text-[#8B98A5]' : 'bg-[#27AE60]/15 text-[#27AE60]'
									}`}
									title={`#${tok.info.dex} · EN: ${tok.info.names.en} · DE: ${tok.info.names.de}${isDupe ? ` (${t('app.hundos.dupe_marker')})` : ''}`}
								>
									<span className='text-[9px] opacity-60'>{labelByType[tok.info.inputLocale]}</span>
									{tok.info.names.de}
									{isDupe && <span className='opacity-60'>✓</span>}
								</span>
							);
						})}
					</div>
				</div>
			)}

			<p className='mono text-xs text-[#8090A0]'>
				{t('app.hundos.input_help', {
					params: {
						numbers: t('app.hundos.input_help_numbers'),
						english: t('app.hundos.input_help_english'),
						german: t('app.hundos.input_help_german'),
					},
				})}
			</p>
		</div>
	);
}

// Generic species-list editor — same multi-locale chip + preview UX as the
// hundos editor, but parameterized by `titleKey` so the i18n strings live
// under any namespace (e.g. `app.top_attackers.*`). Used for personal
// roster lists. Accent color drives the add-button hue.
// One-tap seeds for a curated species list. Plain actions, not toggles — the
// label IS the accessible name, so no aria-pressed here. The counter reports
// what an Add would actually add, so a second tap on an exhausted pack reads as
// "0/30" and disables rather than silently no-opping.
function PackAddButtons({ packs, items, onAddPack, accent }) {
	const { t } = useTranslation();
	if (!packs?.length || !onAddPack) return null;
	return (
		<div className='flex flex-wrap gap-1.5'>
			{packs.map((pack) => {
				const fresh = pack.species.filter((sp) => !items.includes(sp));
				return (
					<button
						key={pack.id}
						onClick={() => onAddPack(pack)}
						disabled={fresh.length === 0}
						title={pack.display?.join(', ')}
						className='mono text-xs bg-[#1F2933] hover:bg-[#2D3A47] disabled:opacity-40 disabled:hover:bg-[#1F2933] text-[#E6EDF3] px-2.5 py-1 rounded-sm flex items-center gap-1.5 transition'
					>
						<Plus size={12} style={{ color: accent }} />
						{t(pack.labelKey)}
						<span className='text-[#8090A0]'>
							{fresh.length}/{pack.species.length}
						</span>
					</button>
				);
			})}
		</div>
	);
}

// The charged moves of the Smeargle moveset protection (smeargleChargedMoves).
// Not SpeciesListEditor: that resolves species names, this resolves MOVE names
// typed in any of the seven locales to their canonical EN name
// (moveKeyFromKeyword) and shows each chip in the UI locale. The fast move is
// fixed (SMEARGLE_FAST_MOVE) and shown as a chip without a remove button.
// Input splits on commas, semicolons and newlines only: move names have
// spaces ("Flying Press").
function SmeargleMovesetEditor({ config, setConfig, accent = '#5EAFC5' }) {
	const { t, locale } = useTranslation();
	const [raw, setRaw] = useState('');
	const items = config.smeargleChargedMoves || [];
	const fastName = moveDisplayName(SMEARGLE_FAST_MOVE, locale);
	const tokens = useMemo(
		() =>
			String(raw)
				.split(/[,;\n]+/)
				.map((s) => s.trim())
				.filter(Boolean)
				.map((input) => {
					const key = moveKeyFromKeyword(input);
					return { input, key: key === SMEARGLE_FAST_MOVE ? null : key };
				}),
		[raw],
	);
	const resolved = tokens.filter((x) => x.key);
	const unresolved = tokens.filter((x) => !x.key);
	const fresh = resolved.filter((x) => !items.includes(x.key));
	const dupes = resolved.filter((x) => items.includes(x.key));
	const add = () => {
		if (fresh.length === 0) return;
		const keys = fresh.map((x) => x.key);
		setConfig((prev) => ({
			...prev,
			smeargleChargedMoves: [...new Set([...(prev.smeargleChargedMoves || []), ...keys])],
		}));
		setRaw(unresolved.map((x) => x.input).join(', '));
	};
	const remove = (m) =>
		setConfig((prev) => ({ ...prev, smeargleChargedMoves: (prev.smeargleChargedMoves || []).filter((x) => x !== m) }));
	return (
		<div className='space-y-4'>
			<div className='mono text-[10.5px] uppercase tracking-wider text-[#8090A0]'>
				{t('app.protect.smeargle_moves.count', { params: { count: items.length, fast: fastName } })}
			</div>
			<div className='flex flex-wrap gap-1.5'>
				<span className='mono text-xs bg-[#1F2933] text-[#E6EDF3] px-2.5 py-1 rounded-sm flex items-center gap-1.5'>
					<span style={{ color: accent }}>@</span>
					{fastName}
					<span className='text-[10px] text-[#8090A0]'>{t('app.protect.smeargle_moves.fast_fixed')}</span>
				</span>
				{items.map((m) => {
					const name = moveDisplayName(m, locale);
					return (
						<span
							key={m}
							className='chip-enter mono text-xs bg-[#1F2933] hover:bg-[#2D3A47] text-[#E6EDF3] pl-2.5 pr-1.5 py-1 rounded-sm flex items-center gap-1.5 transition group'
						>
							<span style={{ color: accent }}>@</span>
							{name}
							<button
								onClick={() => remove(m)}
								aria-label={t('app.a11y.remove_move', { params: { name } })}
								className={`${CHIP_REMOVE_TARGET} opacity-40 group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100 hover:text-[#E74C3C] transition`}
							>
								<X size={12} />
							</button>
						</span>
					);
				})}
				{items.length === 0 && (
					<span className='mono text-xs text-[#8B98A5] italic'>{t('app.protect.smeargle_moves.empty')}</span>
				)}
			</div>
			<div className='flex gap-2'>
				<input
					type='text'
					value={raw}
					onChange={(e) => setRaw(e.target.value)}
					onKeyDown={(e) => {
						if (e.key === 'Enter') {
							e.preventDefault();
							add();
						}
					}}
					aria-label={t('app.a11y.move_input')}
					placeholder={t('app.protect.smeargle_moves.input_placeholder')}
					className='mono text-sm flex-1 bg-[#1F2933] border border-[#2D3A47] focus:border-[#5EAFC5] outline-hidden px-3 py-2 rounded-sm text-[#E6EDF3] placeholder:text-[#8090A0]'
				/>
				<button
					onClick={add}
					disabled={fresh.length === 0}
					style={{ backgroundColor: fresh.length === 0 ? undefined : accent }}
					className='mono text-sm hover:brightness-110 disabled:bg-[#2D3A47] disabled:text-[#8090A0] text-white px-4 py-2 rounded-sm transition flex items-center gap-1.5'
				>
					<Plus size={14} /> {t('app.protect.smeargle_moves.add_button')}
				</button>
			</div>
			{tokens.length > 0 && (
				<div className='border border-[#1F2933] rounded-sm p-2.5 bg-[#0B0F14] space-y-1.5'>
					<div className='mono text-[10px] uppercase tracking-wider text-[#8090A0]'>
						{t('app.protect.smeargle_moves.preview_summary', {
							params: { new: fresh.length, dupes: dupes.length, unresolved: unresolved.length },
						})}
					</div>
					<div className='flex flex-wrap gap-1.5'>
						{tokens.map((tok, i) =>
							tok.key ? (
								<span
									key={i}
									className={`mono text-[11px] px-2 py-0.5 rounded-sm flex items-center gap-1 ${
										items.includes(tok.key) ? 'bg-[#8090A0]/15 text-[#8B98A5]' : 'bg-[#27AE60]/15 text-[#27AE60]'
									}`}
									title={`EN: ${moveDisplayName(tok.key, 'en')}${items.includes(tok.key) ? ` (${t('app.protect.smeargle_moves.dupe_marker')})` : ''}`}
								>
									{moveDisplayName(tok.key, locale)}
									{items.includes(tok.key) && <span className='opacity-60'>✓</span>}
								</span>
							) : (
								<span
									key={i}
									className='mono text-[11px] bg-[#E74C3C]/15 text-[#E74C3C] px-2 py-0.5 rounded-sm'
									title={t('app.protect.smeargle_moves.unresolved_title')}
								>
									✗ {tok.input}
								</span>
							),
						)}
					</div>
				</div>
			)}
			<p className='mono text-xs text-[#8090A0]'>{t('app.protect.smeargle_moves.input_help', { params: { fast: fastName } })}</p>
		</div>
	);
}

function SpeciesListEditor({
	items,
	newItem,
	setNewItem,
	addItem,
	removeItem,
	titleKey,
	accent,
	formsAnn,
	onFormsAnnChange,
	gendersAnn,
	onGendersAnnChange,
	slotsAnn,
	onSlotsAnnChange,
	scopeAnn,
	onScopeAnnChange,
	activeSlot,
	packs = [],
	onAddPack,
}) {
	const { t } = useTranslation();
	const previewTokens = useMemo(() => {
		return splitSpeciesInput(newItem)
			.map((tok) => ({
				input: tok,
				info: resolveSpeciesInfo(tok),
			}));
	}, [newItem]);

	const resolved = previewTokens.filter((p) => p.info);
	const unresolved = previewTokens.filter((p) => !p.info);
	const newResolved = resolved.filter((p) => !items.includes(p.info.names.de.toLowerCase()));
	const dupes = resolved.filter((p) => items.includes(p.info.names.de.toLowerCase()));

	return (
		<div className='space-y-4'>
			<div className='mono text-[10.5px] uppercase tracking-wider text-[#8090A0]'>
				{t(`${titleKey}.count`, { params: { count: items.length } })}
			</div>

			<PackAddButtons packs={packs} items={items} onAddPack={onAddPack} accent={accent} />

			<div className='flex flex-wrap gap-1.5'>
				{items.map((s) => (
					<span
						key={s}
						className='chip-enter mono text-xs bg-[#1F2933] hover:bg-[#2D3A47] text-[#E6EDF3] pl-2.5 pr-1.5 py-1 rounded-sm flex items-center gap-1.5 transition group'
					>
						<span style={{ color: accent }}>+</span>
						{s}
						<HaveRefinementBadges
							species={s}
							formsAnn={formsAnn}
							onFormsAnnChange={onFormsAnnChange}
							gendersAnn={gendersAnn}
							onGendersAnnChange={onGendersAnnChange}
							slotsAnn={slotsAnn}
							onSlotsAnnChange={onSlotsAnnChange}
							scopeAnn={scopeAnn}
							onScopeAnnChange={onScopeAnnChange}
							accent={accent}
							activeSlot={activeSlot}
							t={t}
						/>
						<button
							onClick={() => removeItem(s)}
							aria-label={t('app.a11y.remove_species', { params: { name: s } })}
							className={`${CHIP_REMOVE_TARGET} opacity-40 group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100 hover:text-[#E74C3C] transition`}
						>
							<X size={12} />
						</button>
					</span>
				))}
				{items.length === 0 && (
					<span className='mono text-xs text-[#8B98A5] italic'>{t(`${titleKey}.empty`)}</span>
				)}
			</div>

			<div className='flex gap-2'>
				<SpeciesInput
					value={newItem}
					onChange={setNewItem}
					onSubmit={addItem}
					aria-label={t('app.a11y.species_input')}
					placeholder={t(`${titleKey}.input_placeholder`)}
					className='mono text-sm flex-1 bg-[#1F2933] border border-[#2D3A47] focus:border-[#5EAFC5] outline-hidden px-3 py-2 rounded-sm text-[#E6EDF3] placeholder:text-[#8090A0]'
				/>
				<button
					onClick={addItem}
					disabled={previewTokens.length === 0 || newResolved.length === 0}
					style={{
						backgroundColor: previewTokens.length === 0 || newResolved.length === 0 ? undefined : accent,
					}}
					className='mono text-sm hover:brightness-110 disabled:bg-[#2D3A47] disabled:text-[#8090A0] text-white px-4 py-2 rounded-sm transition flex items-center gap-1.5'
				>
					<Plus size={14} /> {t(`${titleKey}.add_button`)}
				</button>
			</div>

			{previewTokens.length > 0 && (
				<div className='border border-[#1F2933] rounded-sm p-2.5 bg-[#0B0F14] space-y-1.5'>
					<div className='mono text-[10px] uppercase tracking-wider text-[#8090A0]'>
						{t(`${titleKey}.preview_summary`, {
							params: { new: newResolved.length, dupes: dupes.length, unresolved: unresolved.length },
						})}
					</div>
					<div className='flex flex-wrap gap-1.5'>
						{previewTokens.map((tok, i) => {
							if (!tok.info) {
								return (
									<span
										key={i}
										className='mono text-[11px] bg-[#E74C3C]/15 text-[#E74C3C] px-2 py-0.5 rounded-sm'
										title={t(`${titleKey}.unresolved_title`)}
									>
										✗ {tok.input}
									</span>
								);
							}
							const isDupe = items.includes(tok.info.names.de.toLowerCase());
							const labelByType = {
								number: '#',
								en: 'EN',
								de: 'DE',
								es: 'ES',
								fr: 'FR',
								'zh-TW': 'ZH',
								hi: 'HI',
								ja: 'JA',
							};
							return (
								<span
									key={i}
									className={`mono text-[11px] px-2 py-0.5 rounded-sm flex items-center gap-1 ${
										isDupe ? 'bg-[#8090A0]/15 text-[#8B98A5]' : 'bg-[#27AE60]/15 text-[#27AE60]'
									}`}
									title={`#${tok.info.dex} · EN: ${tok.info.names.en} · DE: ${tok.info.names.de}${isDupe ? ` (${t(`${titleKey}.dupe_marker`)})` : ''}`}
								>
									<span className='text-[9px] opacity-60'>{labelByType[tok.info.inputLocale]}</span>
									{tok.info.names.de}
									{isDupe && <span className='opacity-60'>✓</span>}
								</span>
							);
						})}
					</div>
				</div>
			)}

			<p className='mono text-xs text-[#8090A0]'>
				{t(`${titleKey}.input_help`, {
					params: {
						numbers: t(`${titleKey}.input_help_numbers`),
						english: t(`${titleKey}.input_help_english`),
						german: t(`${titleKey}.input_help_german`),
					},
				})}
			</p>
		</div>
	);
}

function CustomCollectiblesEditor({ list, onChange }) {
	const { t } = useTranslation();
	const [input, setInput] = useState('');

	// Live preview using same resolver as hundo input
	const previewTokens = useMemo(() => {
		return splitSpeciesInput(input)
			.map((tok) => ({
				input: tok,
				info: resolveSpeciesInfo(tok),
			}));
	}, [input]);
	const resolved = previewTokens.filter((p) => p.info);
	const newResolved = resolved.filter((p) => !list.includes(p.info.names.de.toLowerCase()));
	const dupes = resolved.filter((p) => list.includes(p.info.names.de.toLowerCase()));
	const unresolved = previewTokens.filter((p) => !p.info);

	function addAll() {
		const tokens = splitSpeciesInput(input);
		if (tokens.length === 0) return;
		const set = new Set(list);
		const remaining = [];
		for (const tok of tokens) {
			const r = resolveSpecies(tok);
			if (r) set.add(r);
			else remaining.push(tok);
		}
		onChange([...set].sort());
		setInput(remaining.join(', '));
	}
	function remove(name) {
		onChange(list.filter((n) => n !== name));
	}

	return (
		<div>
			<SettingsTitle>{t('app.collectibles.title')}</SettingsTitle>
			<p className='mono text-xs text-[#8090A0] mb-3 leading-relaxed'>{t('app.collectibles.description')}</p>

			{list.length > 0 && (
				<div className='flex flex-wrap gap-1.5 mb-3'>
					{list.map((sp) => (
						<span
							key={sp}
							className='chip-enter mono text-xs bg-[#27AE60]/15 text-[#27AE60] border border-[#27AE60]/40 pl-2 pr-1 py-0.5 rounded-sm flex items-center gap-1.5 group'
						>
							{sp}
							<button
								onClick={() => remove(sp)}
								aria-label={t('app.a11y.remove_species', { params: { name: sp } })}
								className={`${CHIP_REMOVE_TARGET} opacity-50 group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100 hover:text-[#FF6B5B] transition`}
							>
								<X size={10} />
							</button>
						</span>
					))}
				</div>
			)}

			<div className='flex gap-2'>
				<SpeciesInput
					value={input}
					onChange={setInput}
					onSubmit={addAll}
					placeholder={t('app.collectibles.input_placeholder')}
					aria-label={t('app.a11y.species_input')}
					className='mono text-sm flex-1 bg-[#1F2933] border border-[#2D3A47] focus:border-[#5EAFC5] outline-hidden px-3 py-2 rounded-sm text-[#E6EDF3] placeholder:text-[#8090A0]'
				/>
				<button
					onClick={addAll}
					disabled={previewTokens.length === 0 || newResolved.length === 0}
					className='mono text-sm bg-[#27AE60] hover:bg-[#3FCF80] disabled:bg-[#2D3A47] disabled:text-[#8090A0] text-white px-4 py-2 rounded-sm transition flex items-center gap-1.5'
				>
					<Plus size={14} /> {t('app.collectibles.add_button')}
				</button>
			</div>

			{previewTokens.length > 0 && (
				<div className='border border-[#1F2933] rounded-sm p-2.5 bg-[#0B0F14] mt-2 space-y-1.5'>
					<div className='mono text-[10px] uppercase tracking-wider text-[#8090A0]'>
						{t('app.collectibles.preview_summary', {
							params: { new: newResolved.length, dupes: dupes.length, unresolved: unresolved.length },
						})}
					</div>
					<div className='flex flex-wrap gap-1.5'>
						{previewTokens.map((tok, i) => {
							if (!tok.info)
								return (
									<span
										key={i}
										className='mono text-[11px] bg-[#FF6B5B]/15 text-[#FF6B5B] px-2 py-0.5 rounded-sm'
									>
										✗ {tok.input}
									</span>
								);
							const isDupe = list.includes(tok.info.names.de.toLowerCase());
							const labelByType = {
								number: '#',
								en: 'EN',
								de: 'DE',
								es: 'ES',
								fr: 'FR',
								'zh-TW': 'ZH',
								hi: 'HI',
								ja: 'JA',
							};
							return (
								<span
									key={i}
									className={`mono text-[11px] px-2 py-0.5 rounded-sm flex items-center gap-1 ${
										isDupe ? 'bg-[#5C6975]/15 text-[#8090A0]' : 'bg-[#27AE60]/15 text-[#27AE60]'
									}`}
								>
									<span className='text-[9px] opacity-60'>{labelByType[tok.info.inputLocale]}</span>
									{tok.info.names.de}
									{isDupe && <span className='opacity-60'>✓</span>}
								</span>
							);
						})}
					</div>
				</div>
			)}
		</div>
	);
}

// Two-click list clear: the first click arms (label flips to a confirm prompt
// for 3 s), the second click clears. Mirrors the Settings full-reset arming
// pattern at list scope so one stray tap can't wipe a curated list. Renders
// nothing while the list is empty.
function ClearListButton({ count, onClear }) {
	const { t } = useTranslation();
	const announce = useAnnounce();
	const [armed, setArmed] = useState(false);
	useEffect(() => {
		if (!armed) return;
		const timer = setTimeout(() => setArmed(false), 3000);
		return () => clearTimeout(timer);
	}, [armed]);
	if (!count) return null;
	return (
		<button
			onClick={() => {
				if (!armed) {
					setArmed(true);
					// The armed state is a label swap plus a red fill, and it silently
					// disarms after 3s. Announce BOTH what the button does and that it
					// is now armed — "really clear?" on its own says nothing about what.
					announce(`${t('app.clear_list.label')} — ${t('app.clear_list.confirm')}`, { assertive: true });
					return;
				}
				setArmed(false);
				onClear();
			}}
			title={t('app.clear_list.title')}
			className={`mono text-[10.5px] px-2 py-0.5 rounded-sm border transition flex items-center gap-1 ${
				armed
					? 'bg-[#FF6B5B]/15 border-[#FF6B5B]/50 text-[#FF6B5B]'
					: 'bg-transparent border-[#2D3A47] text-[#8090A0] hover:text-[#E6EDF3]'
			}`}
		>
			<RotateCcw size={10} />
			{armed ? t('app.clear_list.confirm') : t('app.clear_list.label')}
		</button>
	);
}

// Curated "have friends collect for me" editor: trading-focus switch,
// one-tap suggested sets (event spawns / raid meta / PvP meta, pre-pruned of
// owned + already-added species in buildFilters) with a per-pack species
// preview (tap to exclude before adding), the curated chips (owned entries
// dim with a ✓ instead of vanishing — the string already skips them; tapping
// a dimmed chip forces it back into the string), and the usual multi-locale
// species input.
function FriendCollectEditor({
	list,
	onChange,
	mode,
	onModeChange,
	guaranteedOnly = false,
	onGuaranteedChange,
	targets,
	suggestions,
	forced = [],
	onForcedChange,
	genders = {},
	onGendersChange,
	dropForms = {},
	onDropFormsChange,
	dropSlots = {},
	onDropSlotsChange,
	autoNew = true,
	onAutoNewChange,
}) {
	const { t } = useTranslation();
	const [input, setInput] = useState('');
	// Packs disclosure: open for first-run discovery (nothing curated yet),
	// collapsed once a list exists — the pack rows are tall and the chips are
	// the primary surface after that.
	const packsPanelId = useId();
	const [showPacks, setShowPacks] = useState(list.length === 0);
	// Pack preview state — session-only UI state, keyed by pack id: which
	// packs show their species, and which species the user tapped out of the
	// upcoming add. Not persisted: once added, curation lives in `list`.
	const [openPreviews, setOpenPreviews] = useState({});
	const [packDeselected, setPackDeselected] = useState({});

	const previewTokens = useMemo(() => {
		return splitSpeciesInput(input)
			.map((tok) => ({
				input: tok,
				info: resolveSpeciesInfo(tok),
			}));
	}, [input]);
	const resolved = previewTokens.filter((p) => p.info);
	const newResolved = resolved.filter((p) => !list.includes(p.info.names.de.toLowerCase()));
	const dupes = resolved.filter((p) => list.includes(p.info.names.de.toLowerCase()));
	const unresolved = previewTokens.filter((p) => !p.info);

	function addAll() {
		const tokens = splitSpeciesInput(input);
		if (tokens.length === 0) return;
		const set = new Set(list);
		const remaining = [];
		for (const tok of tokens) {
			const r = resolveSpecies(tok);
			if (r) set.add(r);
			else remaining.push(tok);
		}
		onChange([...set].sort());
		setInput(remaining.join(', '));
	}
	function addSet(species) {
		onChange([...new Set([...list, ...species])].sort());
	}
	function remove(name) {
		onChange(list.filter((n) => n !== name));
		// Side-band maps ride on the curated list — no orphaned entries.
		if (onForcedChange && forced.includes(name)) onForcedChange(forced.filter((n) => n !== name));
		if (onGendersChange && name in genders) onGendersChange(omitKey(genders, name));
		if (onDropFormsChange && name in dropForms) onDropFormsChange(omitKey(dropForms, name));
		if (onDropSlotsChange && name in dropSlots) onDropSlotsChange(omitKey(dropSlots, name));
	}
	function clearAll() {
		onChange([]);
		if (onForcedChange && forced.length > 0) onForcedChange([]);
		if (onGendersChange && Object.keys(genders).length > 0) onGendersChange({});
		if (onDropFormsChange && Object.keys(dropForms).length > 0) onDropFormsChange({});
		if (onDropSlotsChange && Object.keys(dropSlots).length > 0) onDropSlotsChange({});
	}
	// Click-only refinements — same semantics as the buddy target pickers.
	// Gender: click ♀ or ♂ to lock, click the active one again to clear.
	function toggleGender(name, g) {
		if (!onGendersChange) return;
		if (genders[name] === g) onGendersChange(omitKey(genders, name));
		else onGendersChange({ ...genders, [name]: g });
	}
	// Forms and un-searchable slots share one affordance, and it is the same one
	// the ♀/♂ lock directly above them on the chip uses: click the option you
	// WANT. Nothing lit asks for every option (the default); a click picks one,
	// further clicks widen the ask, and clicking a lit option takes it back out.
	//
	// Storage stays the complement — the DROPPED options — which is what the
	// config schema and every emitter speak; togglePickedOption owns that
	// inversion. Getting it backwards is not a cosmetic slip: clicking "Kanto"
	// used to drop Kanto and light up Alola, so the string went off and asked a
	// friend for the exact form the user was trying to exclude.
	//
	// What a drop MEANS differs by axis, and only the axis descriptor knows
	// which: a dropped regional form becomes a scoped De-Morgan guard in the
	// string, while a dropped slot can never be expressed in PoGo search at
	// all and instead narrows what has to be owned before the target counts
	// as done. Both are stored the same way, so the toggle doesn't care.
	const dropStateFor = (axis) =>
		axis.axis === AXIS_SLOT ? [dropSlots, onDropSlotsChange] : [dropForms, onDropFormsChange];
	function dropListFor(name, axis) {
		const [map] = dropStateFor(axis);
		return Array.isArray(map[name]) ? map[name] : [];
	}
	function togglePick(name, axis, optionKey) {
		const [map, onChange] = dropStateFor(axis);
		if (!onChange) return;
		const next = togglePickedOption(axis.keys, dropListFor(name, axis), optionKey);
		onChange(next ? { ...map, [name]: next } : omitKey(map, name));
	}
	// Owned chips toggle their coverage override: forced targets re-enter the
	// string (keep hunting the hundo although the lucky already landed).
	function toggleForced(name) {
		if (!onForcedChange) return;
		if (forced.includes(name)) onForcedChange(forced.filter((n) => n !== name));
		else onForcedChange([...forced, name].sort());
	}
	function togglePreview(id) {
		setOpenPreviews((prev) => ({ ...prev, [id]: !prev[id] }));
	}
	// Species the user already covers (lucky/hundo per mode) ride along in
	// time-limited packs, flagged via `owned`. They start deselected — the Add
	// count stays honest — but a tap opts them back in (re-hunt during an
	// event). Already-curated species (`curated`) ride along too, purely for
	// the full event picture: inert, dimmed, never part of an Add.
	function packDefaultOff(s) {
		return s.species.filter((_, i) => (s.owned || [])[i] || (s.curated || [])[i]);
	}
	function togglePackSpecies(pack, name, index) {
		if ((pack.curated || [])[index]) return;
		setPackDeselected((prev) => {
			const next = new Set(prev[pack.id] ?? packDefaultOff(pack));
			if (next.has(name)) next.delete(name);
			else next.add(name);
			return { ...prev, [pack.id]: [...next] };
		});
	}
	// What an Add would actually add, after the preview de-selections.
	function packSelection(s) {
		const off = new Set(packDeselected[s.id] ?? packDefaultOff(s));
		return s.species.filter((name, i) => !(s.curated || [])[i] && !off.has(name));
	}

	const suggestionLabel = (s) => {
		if (s.kind === 'event') return s.title;
		if (s.kind === 'eggs') return t('app.filter.friend_collect_suggest_eggs', { params: { title: s.title } });
		if (s.kind === 'tradeevo') return t('app.filter.friend_collect_suggest_tradeevo');
		if (s.kind === 'candy') return t('app.filter.friend_collect_suggest_candy');
		if (s.kind === 'powerlines') return t('app.filter.friend_collect_suggest_powerlines');
		if (s.kind === 'starters') return t('app.filter.friend_collect_suggest_starters');
		if (s.kind === 'mega') return t('app.filter.friend_collect_suggest_mega');
		if (s.kind === 'raids') return t('app.filter.friend_collect_suggest_raid');
		if (s.kind === 'pvp-great') return t('app.filter.friend_collect_suggest_pvp_great');
		if (s.kind === 'missing-lucky') return t('app.filter.friend_collect_suggest_missing_lucky');
		if (s.kind === 'missing-hundo') return t('app.filter.friend_collect_suggest_missing_hundo');
		return t('app.filter.friend_collect_suggest_pvp_ultra');
	};
	const SUGGESTION_ICON = {
		event: Sparkles, eggs: Egg, tradeevo: Dna, candy: Candy, powerlines: Crown, starters: Sprout, mega: Zap,
		raids: Target, 'pvp-great': Medal, 'pvp-ultra': Trophy, 'missing-lucky': Clover, 'missing-hundo': Award,
	};
	// Pack grouping: time-limited feeds first, evergreen collections, then the
	// meta-driven pools. Groups render only when they have surviving packs.
	const SUGGESTION_GROUPS = [
		{ key: 'live', kinds: ['event', 'eggs'] },
		{ key: 'evergreen', kinds: ['missing-lucky', 'missing-hundo', 'tradeevo', 'candy', 'powerlines', 'starters', 'mega'] },
		{ key: 'meta', kinds: ['raids', 'pvp-great', 'pvp-ultra'] },
	];

	// One pack row: label, Add (with the preview's selection count), and the
	// tap-to-exclude species preview. Shared by the always-visible live packs
	// and the disclosure below them.
	function renderPack(s) {
		const selected = packSelection(s);
		const offNames = new Set(packDeselected[s.id] ?? packDefaultOff(s));
		return (
		<div key={s.id} className='border border-[#1F2933] rounded-sm px-2.5 py-1.5 bg-[#0B0F14]'>
			<div className='flex items-center justify-between gap-2'>
				<div className='mono text-xs text-[#E6EDF3] min-w-0'>
					<span className='wrap-break-word inline-flex items-start gap-1.5'>
						{(() => {
							const Icon = SUGGESTION_ICON[s.kind] || Trophy;
							return <Icon size={13} strokeWidth={1.75} className='shrink-0 mt-0.5 text-[#5EAFC5]' aria-hidden='true' />;
						})()}
						<span>{suggestionLabel(s)}</span>
					</span>
					<span className='text-[#8090A0] ml-1.5 whitespace-nowrap'>
						{t('app.filter.friend_collect_suggest_count', {
							params: { count: s.species.length },
						})}
					</span>
				</div>
				<button
					onClick={() => addSet(selected)}
					disabled={selected.length === 0}
					className='mono text-xs bg-[#27AE60] hover:bg-[#3FCF80] disabled:bg-[#2D3A47] disabled:text-[#8090A0] text-white px-2.5 py-1 rounded-sm transition flex items-center gap-1 shrink-0'
				>
					<Plus size={12} /> {t('app.collectibles.add_button')}
					{selected.length < s.species.length &&
						` ${selected.length}/${s.species.length}`}
				</button>
			</div>
			{/* Species preview: what would this Add actually add? Open the
			    list and tap a chip to leave that species out. */}
			<button
				onClick={() => togglePreview(s.id)}
				aria-expanded={!!openPreviews[s.id]}
				aria-controls={`fc-pack-preview-${s.id}`}
				className='mono text-[10px] mt-1 flex items-center gap-1 text-[#5EAFC5] hover:text-[#8FD4E8] transition'
			>
				{openPreviews[s.id] ? <ChevronDown size={10} /> : <ChevronRight size={10} />}
				{t(
					openPreviews[s.id]
						? 'app.filter.friend_collect_preview_hide'
						: 'app.filter.friend_collect_preview_show',
				)}
			</button>
			{openPreviews[s.id] && (
				<div id={`fc-pack-preview-${s.id}`} className='mt-1.5 space-y-1'>
					<p className='mono text-[10px] text-[#5C6975]'>
						{t('app.filter.friend_collect_preview_help')}
					</p>
					{(s.owned || []).some(Boolean) && (
						<p className='mono text-[10px] text-[#5C6975]'>
							{t('app.filter.friend_collect_preview_owned_help')}
						</p>
					)}
					{(s.curated || []).some(Boolean) && (
						<p className='mono text-[10px] text-[#5C6975]'>
							{t('app.filter.friend_collect_preview_curated_help')}
						</p>
					)}
					<div className='flex flex-wrap gap-1'>
						{s.species.map((name, i) => {
							const isCurated = !!(s.curated || [])[i];
							const isOwned = !!(s.owned || [])[i];
							const off = offNames.has(name);
							return (
								<button
									key={name}
									onClick={() => togglePackSpecies(s, name, i)}
									aria-pressed={!off}
									className={`mono text-[11px] px-2 py-0.5 rounded-sm border transition ${
										isCurated
											? 'bg-[#5EAFC5]/10 text-[#5EAFC5]/60 border-[#5EAFC5]/25 cursor-default'
											: off
												? isOwned
													? 'bg-[#F5B82E]/10 text-[#F5B82E]/70 border-[#F5B82E]/30 line-through'
													: 'bg-[#5C6975]/10 text-[#5C6975] border-[#2D3A47] line-through'
												: 'bg-[#27AE60]/15 text-[#27AE60] border-[#27AE60]/40'
									}`}
								>
									{isCurated ? '≡ ' : isOwned ? '✓ ' : ''}
									{(s.display || [])[i] || name}
								</button>
							);
						})}
					</div>
				</div>
			)}
			{s.hintKey &&
				(s.warn && mode === 'lucky' ? (
					<p className='mono text-[10.5px] text-[#F5B82E] mt-1 leading-relaxed'>
						⚠ {t(s.hintKey)}
					</p>
				) : (
					<p className='mono text-[10.5px] text-[#8090A0] mt-1 leading-relaxed'>
						{t(s.hintKey)}
					</p>
				))}
		</div>
		);
	}

	const liveKinds = SUGGESTION_GROUPS.find((g) => g.key === 'live').kinds;
	const livePacks = suggestions.filter((x) => liveKinds.includes(x.kind));
	const morePacks = suggestions.filter((x) => !liveKinds.includes(x.kind));

	return (
		<div className='space-y-3'>
			<div className='flex items-center gap-2 flex-wrap'>
				<span className='mono text-xs text-[#8090A0]'>{t('app.filter.friend_collect_mode_label')}</span>
				<div className='flex rounded-sm overflow-hidden border border-[#2D3A47]'>
					{['lucky', 'hundo', 'both'].map((m) => {
						// Accent language matches the chip badges: amber = lucky,
						// purple = hundo (4★), green = both goals.
						const activeCls = {
							lucky: 'bg-[#F5B82E]/20 text-[#F5B82E]',
							hundo: 'bg-[#9B59B6]/20 text-[#9B59B6]',
							both: 'bg-[#27AE60]/20 text-[#27AE60]',
						}[m];
						return (
							<button
								key={m}
								onClick={() => onModeChange(m)}
								className={`mono text-xs px-3 py-1 transition ${
									mode === m ? activeCls : 'bg-[#1F2933] text-[#8090A0] hover:text-[#E6EDF3]'
								}`}
							>
								{t(`app.filter.friend_collect_mode_${m}`)}
							</button>
						);
					})}
				</div>
				<span className='ml-auto'>
					<ClearListButton count={list.length} onClear={clearAll} />
				</span>
			</div>
			<p className='mono text-xs text-[#8090A0] leading-relaxed'>
				{t('app.filter.friend_collect_mode_help')}
			</p>
			{mode === 'lucky' && onGuaranteedChange && (
				<label className='flex items-start gap-2 cursor-pointer mono text-xs'>
					<input
						type='checkbox'
						checked={guaranteedOnly}
						onChange={(e) => onGuaranteedChange(e.target.checked)}
						className='mt-0.5'
					/>
					<div>
						<span className='text-[#E6EDF3]'>{t('app.filter.friend_guaranteed_label')}</span>
						<p className='text-[#8B98A5] mt-0.5'>{t('app.filter.friend_guaranteed_help')}</p>
					</div>
				</label>
			)}
			{onAutoNewChange && (
				<label className='flex items-start gap-2 cursor-pointer mono text-xs'>
					<input
						type='checkbox'
						checked={autoNew}
						onChange={(e) => onAutoNewChange(e.target.checked)}
						className='mt-0.5'
					/>
					<div>
						<span className='text-[#E6EDF3]'>{t('app.filter.friend_collect_auto_new_label')}</span>
						<p className='text-[#8B98A5] mt-0.5'>{t('app.filter.friend_collect_auto_new_help')}</p>
					</div>
				</label>
			)}
			<p className='mono text-[10.5px] text-[#8090A0] leading-relaxed'>
				{t('app.filter.friend_collect_xl_note')}
			</p>
			{/* Only worth saying once a curated target actually carries un-searchable
			    slots — for everyone else it is a paragraph about nothing. */}
			{targets.some((tg) => tg.slotsOwned) && (
				<p className='mono text-[10.5px] text-[#8090A0] leading-relaxed'>
					{t('app.filter.friend_collect_slots_note')}
				</p>
			)}

			{/* Live packs (this week's events and eggs) stay in view: they are
			    time-limited, and behind a disclosure nobody found them in time.
			    The evergreen and meta packs keep their disclosure. */}
			{livePacks.length > 0 && (
				<div className='border border-[#5EAFC5]/40 rounded-sm px-2.5 py-2 space-y-1.5 bg-[#5EAFC5]/5'>
					<div className='mono text-[10.5px] uppercase tracking-wider text-[#5EAFC5] flex items-center gap-1.5'>
						<Sparkles size={12} aria-hidden='true' />
						{t('app.filter.friend_collect_group_live')}
					</div>
					<p className='mono text-[10.5px] text-[#8090A0] leading-relaxed'>
						{t('app.filter.friend_collect_live_help')}
					</p>
					{livePacks.map(renderPack)}
				</div>
			)}

			{morePacks.length > 0 && (
				<div className='border border-[#1F2933] rounded-sm'>
					<button
						onClick={() => setShowPacks((s) => !s)}
						// Custom disclosure, not <details> — nothing conveys open/closed
						// but the chevron glyph, which AT does not read as state.
						aria-expanded={showPacks}
						aria-controls={packsPanelId}
						className='w-full px-2.5 py-2 flex items-center gap-2 hover:bg-[#141A21] transition'
					>
						{showPacks ? (
							<ChevronDown size={12} className='text-[#5EAFC5]' />
						) : (
							<ChevronRight size={12} className='text-[#8090A0]' />
						)}
						<span className='mono text-[10px] uppercase tracking-wider text-[#8090A0]'>
							{t(livePacks.length > 0 ? 'app.filter.friend_collect_suggest_more' : 'app.filter.friend_collect_suggest_title')} · {morePacks.length}
						</span>
					</button>
					{showPacks && (
						<div id={packsPanelId} className='px-2.5 pb-2.5 space-y-2.5 border-t border-[#1F2933] pt-2'>
							{SUGGESTION_GROUPS.filter((g) => g.key !== 'live').map((group) => {
								const packs = morePacks.filter((s) => group.kinds.includes(s.kind));
								if (packs.length === 0) return null;
								return (
									<div key={group.key} className='space-y-1.5'>
										<div className='mono text-[10px] uppercase tracking-wider text-[#5C6975]'>
											{t(`app.filter.friend_collect_group_${group.key}`)}
										</div>
										{packs.map(renderPack)}
									</div>
								);
							})}
						</div>
					)}
				</div>
			)}

			{targets.length > 0 ? (
				<div className='flex flex-wrap gap-1.5'>
				{targets.map((tg) => {
					// Three chip states: active (green), owned-and-dimmed (grey, the
					// string skips it), owned-but-FORCED (green with a dashed border —
					// the user tapped it back into the string, e.g. hundo hunt on an
					// already-lucky species). Tapping the name toggles the override.
					const overridden = tg.owned && tg.forced;
					const dimmed = tg.owned && !tg.forced;
					// The species' own refinement axis, if it has one. Gender-axis
					// species need no second row — the universal ♀/♂ lock above IS
					// their axis — so only forms and slots render here.
					const axis = refinementAxisFor(tg.species);
					const dropAxis = axis && axis.axis !== AXIS_GENDER ? axis : null;
					return (
						<span
							key={tg.species}
							title={
								overridden
									? t('app.filter.friend_collect_forced_active')
									: dimmed
										? t(`app.filter.friend_collect_owned_${mode}`)
										: undefined
							}
							className={`chip-enter mono text-xs pl-2 pr-1 py-0.5 rounded-sm flex items-center gap-1.5 group border ${
								dimmed
									? 'bg-[#8090A0]/10 text-[#8B98A5] border-[#2D3A47]'
									: overridden
										? 'bg-[#27AE60]/15 text-[#27AE60] border-dashed border-[#27AE60]/60'
										: 'bg-[#27AE60]/15 text-[#27AE60] border-[#27AE60]/40'
							}`}
						>
							{tg.owned && <span>✓</span>}
							{tg.owned && onForcedChange ? (
								<button
									onClick={() => toggleForced(tg.species)}
									aria-pressed={!dimmed}
									title={t(
										overridden
											? 'app.filter.friend_collect_forced_off_tip'
											: 'app.filter.friend_collect_forced_on_tip',
									)}
									className={`transition hover:text-[#3FCF80] ${
										dimmed ? 'line-through decoration-[#8090A0]/60' : ''
									}`}
								>
									{tg.display}
								</button>
							) : (
								<span className={dimmed ? 'line-through decoration-[#8090A0]/60' : ''}>{tg.display}</span>
							)}
							{/* Per-goal coverage badges — amber = owned as lucky, purple =
							    owned as hundo. Shown regardless of focus so partial progress
							    in 'both' mode (and cross-goal ownership) stays visible. */}
							{tg.ownedLucky && (
								<span
									title={t('app.filter.friend_collect_badge_lucky')}
									className='text-[9px] px-1 py-px rounded-sm bg-[#F5B82E]/20 text-[#F5B82E] border border-[#F5B82E]/40'
								>
									✦
								</span>
							)}
							{tg.ownedHundo && (
								<span
									title={t('app.filter.friend_collect_badge_hundo')}
									className='text-[9px] px-1 py-px rounded-sm bg-[#9B59B6]/20 text-[#9B59B6] border border-[#9B59B6]/40'
								>
									4★
								</span>
							)}
							{/* Family have-badges — the lucky / hundo elsewhere in this
							    target's evolution line that fills its slot. The quieter
							    outline (and the `+`) says it is NOT this species; under the
							    default have-list scope that copy still retires the target,
							    so the badge is the reason the chip is dimmed. */}
							{tg.lineLucky && (
								<span
									title={t('app.filter.friend_collect_badge_lucky_family', {
										params: { species: capFirst(tg.lineLucky) },
									})}
									className='text-[9px] px-1 py-px rounded-sm text-[#F5B82E]/70 border border-[#F5B82E]/25'
								>
									+✦
								</span>
							)}
							{tg.lineHundo && (
								<span
									title={t('app.filter.friend_collect_badge_hundo_family', {
										params: { species: capFirst(tg.lineHundo) },
									})}
									className='text-[9px] px-1 py-px rounded-sm text-[#9B59B6]/70 border border-[#9B59B6]/25'
								>
									+4★
								</span>
							)}
							{/* Click-only refinements, in the QUIET have-list badge styling (gray
							    at rest, blue when deliberately set) so a big chip cloud stays
							    calm: untouched chips show dim gray tags, and color only appears
							    where the user made a pick. Both rows therefore read the same
							    way — a click names what you WANT, a tint marks what you asked
							    for — which is the whole point of them sitting one above the
							    other on one chip. ♀/♂ locks the wanted gender (scoped
							    `!species,<gender>` guard; Combee/Salandit gender-locked
							    evolutions) and is offered for every species, since PoGo's
							    gender keyword is universal. Below it sits the species' own
							    refinement axis: pick the form(s) to ask for, nothing picked
							    asks for all of them. */}
							{onGendersChange && (
								<RefinementBadges
									entry={GENDER_LOCK_AXIS}
									t={t}
									title={t('app.filter.friend_collect_gender_help')}
									stateFor={(g) => (genders[tg.species] === g ? 'on' : 'off')}
									onToggle={(g) => toggleGender(tg.species, g)}
								/>
							)}
							{dropAxis && (
								<RefinementBadges
									entry={dropAxis}
									t={t}
									title={t(
										dropAxis.axis === AXIS_SLOT
											? 'app.filter.friend_collect_slots_help'
											: 'app.filter.friend_collect_forms_help',
									)}
									stateFor={(key) =>
										optionPicked(dropListFor(tg.species, dropAxis), key) ? 'on' : 'off'
									}
									onToggle={(key) => togglePick(tg.species, dropAxis, key)}
									titleFor={
										dropAxis.axis === AXIS_SLOT
											? (key) =>
													tg.slotsOwned?.includes(key)
														? t('app.filter.friend_collect_slot_owned')
														: undefined
											: undefined
									}
								/>
							)}
							<button
								onClick={() => remove(tg.species)}
								aria-label={t('app.a11y.remove_species', { params: { name: tg.display } })}
								className={`${CHIP_REMOVE_TARGET} opacity-50 group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100 hover:text-[#FF6B5B] transition`}
							>
								<X size={10} />
							</button>
						</span>
					);
				})}
				</div>
			) : (
				<p className='mono text-xs text-[#8B98A5] italic'>{t('app.filter.friend_collect_empty')}</p>
			)}

			<div className='flex gap-2'>
				<SpeciesInput
					value={input}
					onChange={setInput}
					onSubmit={addAll}
					placeholder={t('app.filter.friend_collect_input_placeholder')}
					aria-label={t('app.a11y.species_input')}
					className='mono text-sm flex-1 bg-[#1F2933] border border-[#2D3A47] focus:border-[#5EAFC5] outline-hidden px-3 py-2 rounded-sm text-[#E6EDF3] placeholder:text-[#8090A0]'
				/>
				<button
					onClick={addAll}
					disabled={previewTokens.length === 0 || newResolved.length === 0}
					className='mono text-sm bg-[#27AE60] hover:bg-[#3FCF80] disabled:bg-[#2D3A47] disabled:text-[#8090A0] text-white px-4 py-2 rounded-sm transition flex items-center gap-1.5'
				>
					<Plus size={14} /> {t('app.collectibles.add_button')}
				</button>
			</div>

			{previewTokens.length > 0 && (
				<div className='border border-[#1F2933] rounded-sm p-2.5 bg-[#0B0F14] space-y-1.5'>
					<div className='mono text-[10px] uppercase tracking-wider text-[#8090A0]'>
						{t('app.collectibles.preview_summary', {
							params: { new: newResolved.length, dupes: dupes.length, unresolved: unresolved.length },
						})}
					</div>
					<div className='flex flex-wrap gap-1.5'>
						{previewTokens.map((tok, i) => {
							if (!tok.info)
								return (
									<span
										key={i}
										className='mono text-[11px] bg-[#FF6B5B]/15 text-[#FF6B5B] px-2 py-0.5 rounded-sm'
									>
										✗ {tok.input}
									</span>
								);
							const isDupe = list.includes(tok.info.names.de.toLowerCase());
							return (
								<span
									key={i}
									className={`mono text-[11px] px-2 py-0.5 rounded-sm flex items-center gap-1 ${
										isDupe ? 'bg-[#5C6975]/15 text-[#8090A0]' : 'bg-[#27AE60]/15 text-[#27AE60]'
									}`}
								>
									{tok.info.names.de}
									{isDupe && <span className='opacity-60'>✓</span>}
								</span>
							);
						})}
					</div>
				</div>
			)}
		</div>
	);
}

// ─── SUBCOMPONENTS ────────────────────────────────────────────────────────

// `tone` colours the hint paragraph: 'warn' renders it in amber for a filter
// that needs a read before it is run (the ③b string under a pile's reveal),
// distinct from the red over-budget banner, which means the string is broken.
function FilterBox({ label, accent, filterStr, copied, onCopy, hint, tone }) {
	const { t } = useTranslation();
	const len = filterStr.length;
	// Past the budget the string is silently truncated and the filter quietly
	// means something else. The bar used to clamp at 100% with no other signal,
	// so an over-budget filter (a deep PvP meta list plus the shadow-keeper
	// floor will get you there) looked exactly like one that just fits.
	const over = len > SEARCH_CHAR_BUDGET;
	const pct = Math.min(100, (len / SEARCH_CHAR_BUDGET) * 100);
	const codeRef = useRef(null);

	// Tap the filter text to select-all — on mobile this lets long-press → "Copy"
	// surface the system copy menu without needing the clipboard API at all.
	function selectAll() {
		const el = codeRef.current;
		if (!el) return;
		const range = document.createRange();
		range.selectNodeContents(el);
		const sel = window.getSelection();
		sel.removeAllRanges();
		sel.addRange(range);
	}

	// copied tri-state: false | "ok" | "err"
	const buttonLabel =
		copied === 'ok' ? (
			<>
				<Check size={12} /> {t('app.filterbox.copied')}
			</>
		) : copied === 'err' ? (
			<>
				<X size={12} /> {t('app.filterbox.copy_error')}
			</>
		) : (
			<>
				<Copy size={12} /> {t('app.filterbox.copy_button')}
			</>
		);
	const buttonColor = copied === 'ok' ? '#27AE60' : copied === 'err' ? '#FF6B5B' : '#E6EDF3';

	return (
		<div className='border border-[#1F2933] rounded-sm'>
			<div className='flex items-center justify-between px-4 py-2.5 border-b border-[#1F2933] bg-[#141A21] gap-3 flex-wrap'>
				<div className='flex items-baseline gap-3 flex-wrap'>
					<span className='mono text-xs font-semibold uppercase tracking-wider' style={{ color: accent }}>
						{label}
					</span>
					<span className='mono text-xs' style={{ color: over ? '#FF6B5B' : '#8090A0' }}>
						{t('app.filterbox.length_label', { params: { len: len.toLocaleString() } })}
					</span>
					<div className='w-24 h-1 bg-[#1F2933] rounded-full overflow-hidden'>
						<div
							className='h-full transition-all'
							style={{ width: `${pct}%`, background: over ? '#FF6B5B' : accent }}
						/>
					</div>
				</div>
				<button
					onClick={onCopy}
					className='mono text-xs flex items-center gap-1.5 px-2.5 py-1 bg-[#1F2933] hover:bg-[#2D3A47] rounded-sm transition'
					style={{ color: buttonColor }}
				>
					{buttonLabel}
				</button>
			</div>
			{over && (
				<p
					role='status'
					className='px-4 py-2 text-xs mono leading-snug border-b border-[#1F2933] bg-[#FF6B5B]/10 text-[#FF6B5B]'
				>
					{t('app.filterbox.over_budget', {
						params: { over: (len - SEARCH_CHAR_BUDGET).toLocaleString() },
					})}
				</p>
			)}
			{hint && (
				<p
					className={
						tone === 'warn'
							? 'px-4 py-2 text-xs italic leading-snug border-b border-[#F5B82E]/40 bg-[#F5B82E]/10 text-[#F5B82E]'
							: 'px-4 py-2 text-xs italic text-[#8B98A5] leading-snug border-b border-[#1F2933] bg-[#0E141A]'
					}
				>
					{hint}
				</p>
			)}
			<div className='p-4 max-h-40 overflow-auto bg-[#0B0F14]'>
				<code
					ref={codeRef}
					onClick={selectAll}
					// `userSelect: all` means a keyboard user cannot drag-select this
					// either, so without a key handler the select-all shortcut was
					// pointer-only. The Copy button remains the primary path; this is
					// the manual-selection escape hatch, so it gets a name and a
					// handler rather than being left as a dead click target.
					tabIndex={0}
					role='button'
					aria-label={t('app.filterbox.select_all_hint')}
					onKeyDown={(e) => {
						if (e.key === 'Enter' || e.key === ' ') {
							e.preventDefault();
							selectAll();
						}
					}}
					className='mono text-xs text-[#E6EDF3] break-all leading-relaxed cursor-text select-all block'
					style={{ userSelect: 'all', WebkitUserSelect: 'all' }}
					title={t('app.filterbox.select_all_hint')}
				>
					{filterStr}
				</code>
			</div>
		</div>
	);
}

// ─── Swipe between areas ───────────────────────────────────────────────────
// The touch counterpart to AreaTabs' arrow keys: a horizontal swipe anywhere in
// the open panel moves to the neighbouring area, in the tabs' visual order and
// without wrapping — a swipe past the last tab does nothing, as a carousel would.
// The decision is a pure function of the gesture so scripts/check-swipe-areas.mjs
// can pin it without a DOM.
export const SWIPE_MIN_PX = 48; // horizontal travel that commits a switch
export const SWIPE_AXIS_RATIO = 1.5; // dx must beat dy by this much, or it was a scroll
export function swipeAreaTarget({ dx, dy, areas, current }) {
	if (Math.abs(dx) < SWIPE_MIN_PX || Math.abs(dx) < Math.abs(dy) * SWIPE_AXIS_RATIO) return null;
	const i = areas.indexOf(current);
	if (i < 0) return null;
	// Finger moves left → the content follows it left → the tab to the right.
	const next = i + (dx < 0 ? 1 : -1);
	return next >= 0 && next < areas.length ? areas[next] : null;
}
// A touch that starts on one of these never becomes a tab swipe: the map
// pans and places pins, text fields select, sliders drag, and anything that
// scrolls sideways scrolls. Vertical scrolling is never affected — nothing
// here calls preventDefault, so the listeners stay passive and the page
// behaves exactly as before.
const SWIPE_IGNORE = '[data-no-swipe], input, textarea, select, [contenteditable]';
// Once the finger has clearly committed to the vertical axis the gesture is
// a scroll, and stays one even if it drifts sideways afterwards.
const SWIPE_SCROLL_LOCK_PX = 10;
function scrollsSideways(el, stopAt) {
	for (let node = el; node && node !== stopAt && node.nodeType === 1; node = node.parentElement) {
		if (node.scrollWidth > node.clientWidth + 1) {
			const ox = getComputedStyle(node).overflowX;
			if (ox === 'auto' || ox === 'scroll') return true;
		}
	}
	return false;
}
// Which way the open card leaves when the area changes: to the left when the
// next tab sits to the right, like a deck being dealt in the tabs' order.
// 0 means the area is unchanged (a settings flip, not a slide). Pure, so the
// check script can pin it.
export function slideDirection(areas, from, to) {
	const a = areas.indexOf(from);
	const b = areas.indexOf(to);
	if (a < 0 || b < 0 || a === b) return 0;
	return b > a ? -1 : 1;
}

// The card feel. A drag tilts the card a little and dims it as it is pulled;
// the pivot sits roughly where a thumb rests below the tab strip, so the top
// of the card (where the eye is) barely moves while the far end swings. The
// same point is the vanishing point of the settings flip.
const CARD_TILT_DEG = 2.5;
const CARD_TILT_PER_PX = 1 / 80;
const CARD_MIN_OPACITY = 0.65;
const CARD_PIVOT = '50% 240px';
const CARD_PERSPECTIVE = 1600;
const SLIDE_OUT = { duration: 0.15, ease: 'easeIn' };
const SLIDE_IN = { duration: 0.22, ease: 'easeOut' };
const FLIP_OUT = { duration: 0.18, ease: 'easeIn' };
const FLIP_IN = { duration: 0.2, ease: 'easeOut' };
const SETTLE = { type: 'spring', stiffness: 500, damping: 40 };

// What the stage is showing right now. It lags the real area/settings state
// by one animation: the old card has to leave before the new one can arrive,
// and the settings flip swaps faces while the card is edge-on. AreaPanel reads
// the staged area through this context so hidden/visible follows the stage,
// while the tab strip, the URL and everything else follow the real state.
const StagedArea = createContext(null);

// Drives the card between (area, settings) states. Only one face ever exists
// in the DOM: a slide is leave-then-arrive, a flip is rotate-to-the-edge,
// swap, rotate-back. Both run on motion values the stage element renders, so
// a drag can pull the card first and a commit continues from wherever the
// finger left it. With reduced motion the stage swaps instantly, as it did
// before any of this existed.
export function useAreaStage({ area, settings, areas, reduced }) {
	const [shown, setShown] = useState({ area, settings });
	const [active, setActive] = useState(false);
	const busy = useRef(false);
	const mounted = useRef(true);
	const latest = useRef({ area, settings });
	latest.current = { area, settings };
	const x = useMotionValue(0);
	const rotate = useMotionValue(0);
	const opacity = useMotionValue(1);
	const rotateY = useMotionValue(0);
	const values = [x, rotate, opacity, rotateY];

	// Set in the setup, not at declaration: React StrictMode runs this effect
	// as mount, cleanup, mount in development, and a ref that only ever went
	// false in the cleanup would leave the stage believing it was unmounted
	// and lock after its first animation.
	useEffect(() => {
		mounted.current = true;
		return () => {
			mounted.current = false;
			values.forEach((v) => v.stop());
		};
	}, []);

	useEffect(() => {
		if (busy.current || active) return;
		if (shown.area === area && shown.settings === settings) return;
		if (reduced) {
			setShown({ area, settings });
			return;
		}
		const swap = () => {
			if (!mounted.current) return;
			flushSync(() => setShown(latest.current));
		};
		async function slide(dir) {
			const w = window.innerWidth;
			await Promise.all([
				animate(x, dir * w, SLIDE_OUT),
				animate(rotate, dir * CARD_TILT_DEG, SLIDE_OUT),
				animate(opacity, 0, SLIDE_OUT),
			]);
			x.set(-dir * w);
			rotate.set(-dir * CARD_TILT_DEG);
			swap();
			await Promise.all([animate(x, 0, SLIDE_IN), animate(rotate, 0, SLIDE_IN), animate(opacity, 1, SLIDE_IN)]);
		}
		async function flip(dir) {
			await animate(rotateY, dir * 90, FLIP_OUT);
			rotateY.set(-dir * 90);
			swap();
			await animate(rotateY, 0, FLIP_IN);
		}
		busy.current = true;
		setActive(true);
		const dir = slideDirection(areas, shown.area, area);
		(dir ? slide(dir) : flip(settings ? 1 : -1)).finally(() => {
			busy.current = false;
			if (mounted.current) setActive(false);
		});
	}, [area, settings, shown, active, reduced, areas]);

	// The finger has the card: follow it. `set` does not interrupt a running
	// spring, so a settle still in flight is stopped first.
	const pull = (dx) => {
		values.forEach((v) => v.stop());
		x.set(dx);
		rotate.set(Math.max(-CARD_TILT_DEG, Math.min(CARD_TILT_DEG, dx * CARD_TILT_PER_PX)));
		opacity.set(Math.max(CARD_MIN_OPACITY, 1 - Math.abs(dx) / window.innerWidth));
	};
	// The finger let go short of a swipe: spring back into the deck.
	const settle = () => {
		animate(x, 0, SETTLE);
		animate(rotate, 0, SETTLE);
		animate(opacity, 1, SETTLE);
	};
	return { area: shown.area, settings: shown.settings, active, reduced: !!reduced, x, rotate, opacity, rotateY, pull, settle };
}

// Brings an area's tab back into view when it has scrolled off the top, so a
// tab change made deep in a long panel (a swipe, leaving the settings flip)
// still shows where the user landed. Does nothing when the tab is visible.
function scrollAreaTabIntoView(area) {
	const tab = document.getElementById(`area-tab-${area}`);
	if (!tab || tab.getBoundingClientRect().top >= 0) return;
	const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
	tab.scrollIntoView({ block: 'start', behavior: reduce ? 'auto' : 'smooth' });
}

function SwipeAreas({ areas, current, onSelect, stage, children }) {
	const rootRef = useRef(null);
	const gesture = useRef(null);
	const onTouchStart = (e) => {
		gesture.current = null;
		if (e.touches.length !== 1 || stage.active) return;
		const target = e.target;
		if (target.closest?.(SWIPE_IGNORE) || scrollsSideways(target, rootRef.current)) return;
		const { clientX: x, clientY: y } = e.touches[0];
		gesture.current = { x, y, lastX: x, lastY: y, scrolled: false, pulled: false };
	};
	const onTouchMove = (e) => {
		const g = gesture.current;
		if (!g || e.touches.length !== 1) return;
		const { clientX, clientY } = e.touches[0];
		g.lastX = clientX;
		g.lastY = clientY;
		const dy = Math.abs(clientY - g.y);
		if (dy > SWIPE_SCROLL_LOCK_PX && dy > Math.abs(clientX - g.x)) g.scrolled = true;
		if (g.scrolled) {
			// A scroll that started as a pull lets the card go.
			if (g.pulled) stage.settle();
			g.pulled = false;
			return;
		}
		if (stage.reduced) return;
		g.pulled = true;
		stage.pull(clientX - g.x);
	};
	const letGo = () => {
		const g = gesture.current;
		gesture.current = null;
		if (g?.pulled) stage.settle();
		return g;
	};
	const onTouchEnd = () => {
		const g = gesture.current;
		if (!g || g.scrolled) {
			letGo();
			return;
		}
		const next = swipeAreaTarget({ dx: g.lastX - g.x, dy: g.lastY - g.y, areas, current });
		if (!next) {
			letGo();
			return;
		}
		// Committed: the stage effect carries the card out from where the
		// finger left it, so no settle here.
		gesture.current = null;
		onSelect(next);
		// The tab strip is the only cue of what just happened. Deep in a long
		// panel it has scrolled off the top, so bring it back into view.
		scrollAreaTabIntoView(next);
	};
	return (
		<StagedArea.Provider value={stage.area}>
			<motion.div
				ref={rootRef}
				onTouchStart={onTouchStart}
				onTouchMove={onTouchMove}
				onTouchEnd={onTouchEnd}
				onTouchCancel={letGo}
				// pan-y hands vertical panning to the browser up front, so Chrome
				// does not cancel a horizontal pull half-way to start a scroll;
				// pinch-zoom keeps the page zoomable.
				style={{
					x: stage.x,
					rotate: stage.rotate,
					opacity: stage.opacity,
					rotateY: stage.rotateY,
					// Only while a card moves: a permanent perspective() would make the
					// stage a containing block for fixed descendants even at rest.
					transformPerspective: stage.active ? CARD_PERSPECTIVE : 0,
					transformOrigin: CARD_PIVOT,
					willChange: stage.active ? 'transform' : 'auto',
					touchAction: 'pan-y pinch-zoom',
				}}
			>
				{children}
			</motion.div>
		</StagedArea.Provider>
	);
}

// The Upgrades settings side. Its strings read lists that live in other
// areas' settings; rather than editing them twice, each row says which list
// feeds which string and jumps to it.
const UPGRADE_SOURCES = [
	{ key: 'collectibles', area: 'catch' },
	{ key: 'hundos', area: 'sort' },
	{ key: 'evolve_tag', area: 'sort' },
	// The Max attacker list is an expert setting: without expert mode the jump
	// would land on Battle settings that do not show it.
	{ key: 'max_roster', area: 'battle', expertOnly: true },
	{ key: 'rankings', area: null },
];
function UpgradeSources({ onOpen, expertMode, t }) {
	return (
		<div>
			<h3 className='mono text-xs uppercase tracking-widest text-[#5EAFC5] font-semibold mb-2'>{t('app.upgrade.sources.title')}</h3>
			<p className='mono text-xs text-[#8B98A5] leading-relaxed mb-4'>{t('app.upgrade.sources.intro')}</p>
			<ul className='space-y-3'>
				{UPGRADE_SOURCES.filter((row) => expertMode || !row.expertOnly).map((row) => (
					<li key={row.key} className='flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2'>
						<span className='text-xs text-[#C9D1D9] leading-relaxed'>{t(`app.upgrade.sources.${row.key}`)}</span>
						{row.area && (
							<button
								type='button'
								onClick={() => onOpen(row.area)}
								className='mono text-xs self-start shrink-0 min-h-[32px] px-3 rounded-sm border border-[#2D3A47] text-[#8B98A5] hover:text-[#E6EDF3] transition'
							>
								{t('app.area.settings_open', { params: { area: t(`app.area.${row.area}.label`) } })}
							</button>
						)}
					</li>
				))}
			</ul>
		</div>
	);
}

// The five areas of the filter step as an ARIA tab set. Every panel stays
// mounted (hidden, not unmounted), so each tab's aria-controls points at a
// real element and switching tabs keeps every collapsible's open state.
// Arrow keys move between tabs and Home/End jump to the ends, per the APG
// tabs pattern; only the selected tab is in the Tab order.
function AreaTabs({ areas, current, onSelect, settings, onToggleSettings, onOpenHelp, openHelpRef, t }) {
	const refs = useRef({});
	const move = (e, i) => {
		const next =
			e.key === 'ArrowRight' ? (i + 1) % areas.length
			: e.key === 'ArrowLeft' ? (i - 1 + areas.length) % areas.length
			: e.key === 'Home' ? 0
			: e.key === 'End' ? areas.length - 1
			: null;
		if (next === null) return;
		e.preventDefault();
		onSelect(areas[next]);
		refs.current[areas[next]]?.focus();
	};
	return (
		<div className='pb-3 border-b border-[#1F2933]'>
			{/* Five tabs do not fit one row on a phone in any locale, so below
			    `sm` they take two rows: three, then two wider ones (a six-column
			    grid). One row of five from `sm` up. */}
			<div role='tablist' aria-label={t('app.area.tablist')} className='grid grid-cols-6 sm:grid-cols-5 gap-1'>
				{areas.map((area, i) => {
					const selected = area === current;
					return (
						<button
							key={area}
							ref={(el) => (refs.current[area] = el)}
							type='button'
							role='tab'
							id={`area-tab-${area}`}
							aria-selected={selected}
							aria-controls={`area-panel-${area}`}
							tabIndex={selected ? 0 : -1}
							onClick={() => onSelect(area)}
							onKeyDown={(e) => move(e, i)}
							className={`mono text-xs min-h-[40px] px-2 rounded-sm border transition ${i < 3 ? 'col-span-2' : 'col-span-3'} sm:col-span-1 ${
								selected
									? 'border-[#5EAFC5] text-[#E6EDF3] bg-[#141A21]'
									: 'border-[#1F2933] text-[#8B98A5] hover:text-[#E6EDF3]'
							}`}
						>
							{t(`app.area.${area}.label`)}
						</button>
					);
				})}
			</div>
			<div className='flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2 sm:gap-3 mt-2'>
				<div className='flex flex-col gap-1'>
					<p className='mono text-[10.5px] text-[#8090A0]'>
						{settings ? t('app.area.settings_hint') : t(`app.area.${current}.hint`)}
					</p>
					{/* The help pill for the current area. It opens the help sheet
					    (HelpSheet, a modal over the page), so it is not a disclosure:
					    aria-haspopup says what it opens and the sheet carries its own
					    state. In settings mode there is no help and no pill. */}
					{!settings && (
						<button
							ref={openHelpRef}
							type='button'
							onClick={onOpenHelp}
							aria-haspopup='dialog'
							className='mono text-xs self-start inline-flex items-center gap-1.5 min-h-[32px] px-3 rounded-full border border-[#5EAFC5]/40 text-[#5EAFC5] hover:bg-[#5EAFC5]/10 transition'
						>
							<CircleQuestionMark size={12} aria-hidden='true' />
							{t('app.help.toggle_open')}
						</button>
					)}
				</div>
				{/* The flip: same five tabs, each showing its own settings. A toggle,
				    so aria-pressed carries the state; the label says where it goes. */}
				<button
					type='button'
					onClick={onToggleSettings}
					aria-pressed={!!settings}
					className={`mono text-xs self-start shrink-0 min-h-[32px] px-3 rounded-sm border flex items-center gap-1.5 transition ${
						settings
							? 'border-[#F5B82E] text-[#F5B82E]'
							: 'border-[#2D3A47] text-[#8B98A5] hover:text-[#E6EDF3]'
					}`}
				>
					{settings ? <ArrowLeft size={12} aria-hidden='true' /> : <Settings size={12} aria-hidden='true' />}
					{settings
						? t('app.area.settings_close')
						: t('app.area.settings_open', { params: { area: t(`app.area.${current}.label`) } })}
				</button>
			</div>
		</div>
	);
}

// The way out of the settings flip, stuck to the bottom of the viewport.
// AreaTabs carries the same toggle, but Catching's settings run nine groups
// deep, so it scrolls off the top and leaves a phone user with no visible
// exit. Sticky (not fixed): it rides the bottom edge while the settings
// scroll and settles below the last toggle at the end, so it never covers
// one. Rendered only while the flip is on. Leaving brings the tab strip back
// into view, otherwise the filters open mid-page with nothing to say where.
function SettingsExitBar({ area, onExit, t }) {
	const exit = () => {
		onExit();
		scrollAreaTabIntoView(area);
	};
	return (
		<div
			className='sticky bottom-0 z-10 -mx-4 sm:mx-0 px-4 sm:px-0 pt-3 bg-[#0F1419]/95 border-t border-[#1F2933] backdrop-blur-sm'
			style={{ paddingBottom: 'calc(0.75rem + env(safe-area-inset-bottom))' }}
		>
			<button
				type='button'
				onClick={exit}
				className='mono text-sm w-full min-h-[44px] px-4 rounded-sm border border-[#F5B82E] text-[#F5B82E] bg-[#141A21] hover:bg-[#F5B82E]/10 flex items-center justify-center gap-2 transition'
			>
				<ArrowLeft size={14} aria-hidden='true' />
				{t('app.area.settings_close_area', { params: { area: t(`app.area.${area}.label`) } })}
			</button>
		</div>
	);
}

function AreaPanel({ area, current: selected, children }) {
	// While a card is on its way out the stage still shows the previous area;
	// outside the stage (no provider) the real selection decides.
	const staged = useContext(StagedArea);
	const current = staged ?? selected;
	return (
		<div
			role='tabpanel'
			id={`area-panel-${area}`}
			aria-labelledby={`area-tab-${area}`}
			hidden={area !== current}
			className='space-y-6'
		>
			{children}
		</div>
	);
}

// The per-area help: a title and four short paragraphs, keyed
// app.help.<area>.{title,p1..p4}, shown as a sheet over the page on the
// shared Dialog primitive: a bottom sheet on phones, a slide-over from the
// right from `sm` up. App opens it on its own once, for the first area a
// user reaches (seen flags under pogo:helpSeen), and from the pill in
// AreaTabs otherwise; one sheet at a time, closed by Escape, the backdrop, the X or
// "Got it". The dialog's name is the generic label; the h2 names the area.
function HelpSheet({ area, onClose, t }) {
	const gotItRef = useRef(null);
	return (
		<Dialog
			onClose={onClose}
			label={t('app.help.dialog_label')}
			initialFocusRef={gotItRef}
			backdropClassName='help-sheet-backdrop fixed inset-0 z-50 backdrop-blur-xs flex items-end justify-center sm:items-stretch sm:justify-end sm:p-0'
			className='help-sheet w-full max-h-[85vh] overflow-y-auto rounded-t-xl border border-b-0 border-[#2D3A47] shadow-2xl sm:w-[400px] sm:max-w-[90vw] sm:h-full sm:max-h-none sm:rounded-none sm:rounded-l-xl sm:border-b sm:border-r-0 sm:flex sm:flex-col'
		>
			<div
				style={{ backgroundColor: '#0F1419' }}
				className='sticky top-0 border-b border-[#1F2933] px-5 py-3 flex items-center justify-between gap-3'
			>
				<h2 className='mono text-base font-semibold text-[#E6EDF3]'>{t(`app.help.${area}.title`)}</h2>
				<button
					type='button'
					onClick={onClose}
					aria-label={t('app.help.close_aria')}
					className='text-[#8090A0] hover:text-[#E6EDF3] transition p-1 shrink-0'
				>
					<X size={18} />
				</button>
			</div>
			<div className='px-5 py-4 space-y-3 sm:flex-1'>
				{['p1', 'p2', 'p3', 'p4'].map((p) => (
					<p key={p} className='text-sm leading-relaxed text-[#B8C4D0]'>
						{t(`app.help.${area}.${p}`)}
					</p>
				))}
			</div>
			{/* An action bar like the header: stuck to the bottom edge of the
			    panel, so the focused "Got it" is in view on open even when the
			    paragraphs overflow a short phone, and pinned to the foot of the
			    slide-over rather than floating wherever the text ends. */}
			<div
				style={{ backgroundColor: '#0F1419' }}
				className='sticky bottom-0 border-t border-[#1F2933] px-5 py-3 flex justify-end sm:mt-auto'
			>
				<button
					ref={gotItRef}
					type='button'
					onClick={onClose}
					className='mono text-xs min-h-[40px] px-4 rounded-sm border border-[#5EAFC5] text-[#5EAFC5] hover:bg-[#5EAFC5]/10 transition'
				>
					{t('app.help.got_it')}
				</button>
			</div>
		</Dialog>
	);
}

// One look for every group and tile across the five areas. A group sets the
// colour; tiles inside it pick it up from context, so a tile never needs to
// be told which tab it sits in.
const AreaAccent = createContext('#5EAFC5');
function AreaGroup({ id, title, hint, accent = '#5EAFC5', children }) {
	return (
		<AreaAccent.Provider value={accent}>
			<section aria-labelledby={`area-group-${id}`} className='space-y-2'>
				<h3 id={`area-group-${id}`} className='mono text-xs uppercase tracking-widest font-semibold' style={{ color: accent }}>
					{title}
				</h3>
				{hint && <p className='mono text-[11px] text-[#8090A0] -mt-1'>{hint}</p>}
				{children}
			</section>
		</AreaAccent.Provider>
	);
}
// A lucide icon in a tinted square, in the tile's accent.
function TileIcon({ icon: Icon, accent }) {
	if (!Icon) return null;
	return (
		<span
			className='shrink-0 w-8 h-8 rounded-md flex items-center justify-center'
			style={{ color: accent, background: `${accent}1A`, border: `1px solid ${accent}33` }}
			aria-hidden='true'
		>
			<Icon size={16} strokeWidth={1.75} />
		</span>
	);
}

function Collapsible({ icon, label, hook, open, onToggle, children }) {
	const accent = useContext(AreaAccent);
	return (
		<details
			open={open}
			className='rounded-md border border-[#1F2933] bg-[#0E141A] overflow-hidden transition hover:border-[#2D3A47]'
			style={{ borderLeft: `3px solid ${accent}` }}
		>
			<summary
				onClick={(e) => {
					e.preventDefault();
					onToggle();
				}}
				className='list-none cursor-pointer flex items-start gap-3 p-3'
			>
				<TileIcon icon={icon} accent={accent} />
				<span className='min-w-0 flex-1'>
					<span className='mono text-sm font-semibold text-[#E6EDF3]'>{capFirst(label)}</span>
					{hook && <span className='block text-xs text-[#8B98A5] mt-1 leading-relaxed'>{hook}</span>}
				</span>
				{open ? (
					<ChevronDown size={14} className='text-[#8090A0] shrink-0 mt-1' aria-hidden='true' />
				) : (
					<ChevronRight size={14} className='text-[#8090A0] shrink-0 mt-1' aria-hidden='true' />
				)}
			</summary>
			{open && <div className='px-3 pb-3 pt-3 border-t border-[#1F2933]'>{children}</div>}
		</details>
	);
}

// "2h ago", "3d ago" — relative-age formatter used in the Raid/Max-Battle
// collapsible headers so users can tell when the boss snapshot was last synced.
function formatSyncAge(iso, t) {
	if (!iso) return null;
	const ageMs = Date.now() - new Date(iso).getTime();
	if (Number.isNaN(ageMs) || ageMs < 0) return null;
	const minutes = Math.floor(ageMs / 60000);
	if (minutes < 60) return t('app.filter.last_sync_minutes', { params: { minutes } });
	const hours = Math.floor(minutes / 60);
	if (hours < 48) return t('app.filter.last_sync_hours', { params: { hours } });
	const days = Math.floor(hours / 24);
	return t('app.filter.last_sync_days', { params: { days } });
}

// How fresh the event data is, at the top of the Sorting area. `fetchedAt` is
// when the events last moved (scripts/fetch-events.mjs keeps it while nothing
// changes). `health` is the source's own update-job status at the last sync
// (scripts/lib/leak-duck.mjs): when that job fails, our sync still runs and the
// age still looks recent, but new events stop arriving. So a failing job gets
// a notice of its own, shown whether or not any event pile is up.
function EventFeedStatus({ fetchedAt, health, t, locale }) {
	const age = formatSyncAge(fetchedAt, t);
	const synced = age ? t('app.sort.feed.synced', { params: { age } }) : null;
	if (health?.status === 'failing') {
		const sinceMs = Date.parse(health.since);
		const since = Number.isFinite(sinceMs)
			? new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' }).format(sinceMs)
			: String(health.since || '').slice(0, 10);
		return (
			<p className='mono text-xs text-[#E6EDF3] border border-[#E67E22]/40 bg-[#E67E22]/10 rounded-sm px-3 py-2 leading-relaxed'>
				{t('app.sort.feed.failing', { params: { since } })}
				{synced && <span className='text-[#8B98A5]'> · {synced}</span>}
			</p>
		);
	}
	if (!synced) return null;
	return <p className='mono text-xs text-[#8090A0]'>{synced}</p>;
}

// Formats a raid-event time window as a short teaser string for the
// accordion summary line. Three branches:
//   - active (now ∈ [start, end]):
//       same calendar day  → "today HH:MM–HH:MM"
//       multi-day          → "now → DOW HH:MM"
//   - upcoming today        → "starts HH:MM"
//   - upcoming this week    → "DOW HH:MM"
// Locale-aware via Intl: weekday short-name and 24h time both follow `locale`.
function formatEventWindow(start, end, t, locale) {
	const startMs = Date.parse(start);
	const endMs = Date.parse(end);
	if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) return '';
	const now = Date.now();
	const fmtTime = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit', hour12: false });
	const fmtDow = new Intl.DateTimeFormat(locale, { weekday: 'short' });
	const sameCalendarDay = (a, b) => new Date(a).toDateString() === new Date(b).toDateString();

	if (now >= startMs && now <= endMs) {
		if (sameCalendarDay(startMs, endMs)) {
			return t('app.filter.event_window_active_today', {
				params: { start: fmtTime.format(startMs), end: fmtTime.format(endMs) },
			});
		}
		return t('app.filter.event_window_active_multiday', {
			params: { dow: fmtDow.format(endMs), end: fmtTime.format(endMs) },
		});
	}
	if (sameCalendarDay(startMs, now)) {
		return t('app.filter.event_window_upcoming_today', {
			params: { time: fmtTime.format(startMs) },
		});
	}
	return t('app.filter.event_window_upcoming_week', {
		params: { dow: fmtDow.format(startMs), time: fmtTime.format(startMs) },
	});
}

// "Tue 3 Nov, 20:00": an event bonus's end (or start), weekday included, since
// a bonus window often runs past this week's weekdays. Locale-aware via Intl.
function formatNudgeDate(ms, locale) {
	return new Intl.DateTimeFormat(locale, {
		// hourCycle, not hour12: false, so midnight reads 00:00 and never 24:00.
		weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
	}).format(ms);
}

// The strip at the top of Catching: one row per live (or about to start)
// event bonus that makes a filter the app already builds worth opening, as
// "½ Stardust for trades / until Tue 3 Nov, 20:00 → trade filter". The copy is
// the nudge kind's own translated string, never Leek Duck's English text.
// Nothing renders when no bonus applies.
// What the event card says about an in-person event's venue, against the home
// pin (src/bonus-nudges.js venueReach): a chip with the city and its distance
// ("Sendai, 9,100 km"), or the city alone without a pin; `far` when the pin is
// outside VENUE_RADIUS_KM or there is none, with the hook that says why the row
// is folded. Null for a global event, so the card reads exactly as before.
function venueNoteFor(venue, homeLocation, t, locale) {
	const reach = venueReach(venue, homeLocation);
	if (!reach) return null;
	const km = roundDistanceKm(reach.distanceKm);
	const name = reach.name;
	const chip =
		km === null
			? t('app.events.venue_no_home', { params: { name } })
			: t('app.events.venue_distance', { params: { name, distance: new Intl.NumberFormat(locale).format(km) } });
	const far = !reach.near;
	const hook = !far ? null : km === null ? t('app.events.venue_no_home_hook', { params: { name } }) : t('app.events.venue_far_hook', { params: { name } });
	return { chip, hook, far };
}

function BonusNudges({ nudges, onOpen, t, locale }) {
	if (!nudges || nudges.length === 0) return null;
	const accent = '#F5B82E';
	return (
		<section aria-labelledby='bonus-nudges-heading' className='space-y-2'>
			<h3 id='bonus-nudges-heading' className='mono text-xs uppercase tracking-widest font-semibold' style={{ color: accent }}>
				{t('app.events.bonus.heading')}
			</h3>
			<ul className='space-y-2'>
				{nudges.map((n) => {
					const bonus = t(`app.events.bonus.kind.${n.kind}`, { params: { factor: n.factor, count: n.count } });
					const when = n.live
						? t('app.events.bonus.until', { params: { date: formatNudgeDate(n.end, locale) } })
						: t('app.events.bonus.from', { params: { date: formatNudgeDate(n.start, locale) } });
					const target = t(`app.events.bonus.target.${n.group.replace('-', '_')}`);
					return (
						<li key={n.id}>
							<button
								type='button'
								onClick={() => onOpen(n)}
								aria-label={t('app.events.bonus.go_aria', { params: { bonus, when, target } })}
								className='w-full min-h-[44px] flex items-center gap-3 px-3 py-2 rounded-md border border-[#1F2933] bg-[#0E141A] text-left transition hover:border-[#2D3A47]'
								style={{ borderLeft: `3px solid ${accent}` }}
							>
								<Sparkles size={14} className='shrink-0' style={{ color: accent }} aria-hidden='true' />
								<span className='min-w-0 flex-1 text-sm text-[#E6EDF3]'>
									{bonus}
									<span className='block mono text-xs text-[#8B98A5] mt-0.5'>{when}</span>
								</span>
								<span className='mono text-xs shrink-0' style={{ color: accent }}>→ {target}</span>
							</button>
						</li>
					);
				})}
			</ul>
		</section>
	);
}

// The event costume string's box under the trash box (Catching): the danger
// styling of the settings modal's Danger zone, and the string itself behind a
// reveal with the amber warning the ③b box uses, because this is the one
// string in the area that lets a guard go. The reveal is local state and
// starts closed on every mount, so copying it is always a deliberate click.
// Pure render: the string and the day count come from the builder and the
// clock-resolved event; nothing here is persisted.
function EventCostumeRelief({ filterStr, days, copied, onCopy, t }) {
	const [reveal, setReveal] = useState(false);
	const revealId = useId();
	const danger = '#FF6B5B';
	return (
		<div className='pt-3 border-t border-[#1F2933] space-y-2'>
			<button
				type='button'
				onClick={() => setReveal((v) => !v)}
				aria-expanded={reveal}
				aria-controls={revealId}
				className='mono text-xs min-h-[32px] px-3 py-1.5 rounded-sm transition flex items-center gap-1.5 bg-[#1F2933] text-[#FF6B5B] hover:bg-[#2D3A47]'
			>
				{reveal ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
				<Shirt size={11} aria-hidden='true' />
				{t('app.events.costume_relief.reveal')}
			</button>
			{reveal && (
				<div id={revealId} className='space-y-2'>
					<p className='px-4 py-2 text-xs leading-snug border border-[#F5B82E]/40 rounded-sm bg-[#F5B82E]/10 text-[#F5B82E]'>
						{t('app.events.costume_relief.warning')}
					</p>
					<FilterBox
						label={t('app.events.costume_relief.label')}
						accent={danger}
						filterStr={filterStr}
						copied={copied}
						onCopy={onCopy}
						hint={t('app.events.costume_relief.hint', { params: { days } })}
						tone='warn'
					/>
				</div>
			)}
		</div>
	);
}

// A key per boss in one list, for React and for copy state. A boss's id is the
// species enum, and two bosses in one list can share it: Mega Charizard X and
// Mega Charizard Y in one event are both CHARIZARD. The first keeps the bare
// id, so a list without repeats is keyed exactly as before, and each repeat
// gets its place among its namesakes.
export function bossBoxKeys(bosses) {
	const seen = new Map();
	return (bosses || []).map((boss) => {
		const n = (seen.get(boss.id) || 0) + 1;
		seen.set(boss.id, n);
		return n === 1 ? String(boss.id) : `${boss.id}#${n}`;
	});
}

// A boss box's label, "counters · Tauros (Paldea, Blaze)". The form in it
// comes from the boss's name (eventBossName in buildFilters). Exported so
// scripts/check-data-filters.mjs reads the label the box renders.
export function bossCounterLabel(boss, t) {
	return t('app.filter.raid_counter_label', { params: { boss: boss.name } });
}

// One boss's counter FilterBox, or a short italic note when the boss has no
// clean counter. Shared by the raid and Max Battle panels. The copy key is
// distinct per (panel, list, boss): `scope` names the list, a tier or
// `evt_<eventID>`, so an event-context Latios and a standing-tier Latios, or
// Bagon in lvl1 and in shadow_lvl1, don't share copy state.
function bossCounterBox(boss, { keyPrefix, scope, bossKey, accent, copied, copyToClipboard, t }) {
	if (boss.skipped) {
		return (
			<p key={bossKey} className='text-xs italic text-[#8B98A5] pl-2'>
				{t('app.filter.boss_no_clean_counter', { params: { boss: boss.name } })}
			</p>
		);
	}
	const copyKey = `${keyPrefix}_${scope}_${bossKey}`;
	return (
		<FilterBox
			key={bossKey}
			label={bossCounterLabel(boss, t)}
			accent={accent}
			filterStr={boss.clause}
			copied={copied[copyKey]}
			onCopy={() => copyToClipboard(copyKey, boss.clause)}
			hint={t('app.filter.raid_counter_hint', { params: { boss: boss.name } })}
		/>
	);
}

// Every boss of one list as a counter box, keyed by bossBoxKeys.
function bossCounterBoxes(bosses, scope, opts) {
	const keys = bossBoxKeys(bosses);
	return (bosses || []).map((boss, i) => bossCounterBox(boss, { ...opts, scope, bossKey: keys[i] }));
}

// The events a panel still shows. The snapshot refreshes once a day, and the
// scheduled sync starts hours late, so an event can end long before the next
// sync drops it: a Max Monday that closed at 21:00 would otherwise read
// "starts 06:00" until the next run. Event times are local game time, which is
// how Date.parse reads an ISO string without an offset. An unparsable end
// keeps the event, as before.
function liveEventGroups(eventGroups) {
	const now = Date.now();
	return (eventGroups || []).filter((event) => !(Date.parse(event.end) < now));
}

// The standing raid tiers behind each raid panel. Anything else (3★, 1★ and
// their shadow tiers) is "other".
export const RAID_PANEL_TIERS = {
	legendary: ['lvl5', 'shadow_lvl5'],
	mega: ['mega'],
	other: ['lvl3', 'shadow_lvl3', 'lvl1', 'shadow_lvl1'],
};

// Which raid panel an event raid belongs in. The feed carries no tier, so: a
// Mega event is Mega; an event whose bosses are all legendary, mythical or
// Ultra Beast (the game's own classes, via SPECIES_META.specialTradeDex) is
// Legendary; everything else is Other. An unresolvable boss counts as not
// legendary, which lands the event in Other rather than hiding it.
export function raidEventPanel(event) {
	if (event.isMega) return 'mega';
	const bosses = event.bosses || [];
	const legendary =
		bosses.length > 0 &&
		bosses.every((b) => {
			const dex = (resolveSpeciesInfo(b.names?.en || '') || resolveSpeciesInfo(String(b.id || '').replace(/_/g, ' ')))?.dex;
			return dex != null && SPECIAL_TRADE_DEX.has(dex);
		});
	return legendary ? 'legendary' : 'other';
}

// Short-window events as accordion rows, one per event: a running event opens
// highlighted, an upcoming one collapses with a window teaser. The raid panel
// renders its event raids with this, the Max Battle panel its Max Mondays and
// Max Battle Days.
function eventBossGroups(events, { accent, t, locale, renderBosses }) {
	return events.map((event) => {
		const startMs = Date.parse(event.start);
		const endMs = Date.parse(event.end);
		const isActive = Date.now() >= startMs && Date.now() <= endMs;
		const teaser = formatEventWindow(event.start, event.end, t, locale);
		return (
			<TrainerAccordion
				key={event.eventID}
				name={event.name}
				teaser={teaser}
				accent={accent}
				highlight={isActive}
			>
				{renderBosses(event.bosses, `evt_${event.eventID}`)}
			</TrainerAccordion>
		);
	});
}

// Renders a single per-aspect boss collapsible (Raids or Max Battles). Each
// boss inside becomes one FilterBox; skipped bosses (no clean counter) get a
// short italic note instead. Header shows total boss count and last sync age.
//
// `eventGroups` (optional) renders short-window event raids as their own
// accordion rows above the standing tiers — currently-active events open
// by default, upcoming ones collapse with a window teaser.
function BossCollapsible({
	icon,
	hook,
	titleKey,
	fetchedAt,
	bossesByTier,
	eventGroups,
	tierOrder,
	accent,
	open,
	onToggle,
	copied,
	copyToClipboard,
	keyPrefix,
	raidPlan = null,
	t,
	locale,
}) {
	const tierBosses = tierOrder.flatMap((tier) => bossesByTier?.[tier] || []);
	const events = liveEventGroups(eventGroups);
	const eventBosses = events.flatMap((g) => g.bosses || []);
	const totalBosses = tierBosses.length + eventBosses.length;
	const age = formatSyncAge(fetchedAt, t);
	const headerLabel = t(titleKey);
	const countLabel = t('app.collapsible.aux_raids_count', { params: { count: totalBosses } });
	const footerLabel = age
		? t('app.collapsible.aux_footer', { params: { count: countLabel, age } })
		: t('app.collapsible.aux_footer_no_age', { params: { count: countLabel } });
	if (totalBosses === 0) {
		return (
			<Collapsible icon={icon} label={headerLabel} hook={hook} open={open} onToggle={onToggle}>
				<p className='text-xs italic text-[#8B98A5]'>{t('app.filter.aux_bosses_empty')}</p>
			</Collapsible>
		);
	}
	// With a raid plan, each counter filter gets the Mega and buddy for that
	// boss underneath (src/raid-plan.js); Max Battles pass none.
	const renderBosses = (bosses, scope) => {
		const boxes = bossCounterBoxes(bosses, scope, { keyPrefix, accent, copied, copyToClipboard, t });
		if (!raidPlan) return boxes;
		const keys = bossBoxKeys(bosses);
		return (bosses || []).map((boss, i) => {
			// Bosses of one name listed back to back share one answer: show it
			// once. (Formes with the same counter are already one box.)
			const repeat = i > 0 && bosses[i - 1].names?.en && bosses[i - 1].names.en === boss.names?.en;
			const line = repeat ? null : raidPlan.lineFor(boss);
			return (
				<Fragment key={keys[i]}>
					{boxes[i]}
					{line && (
						<BossMegaBuddy
							line={line}
							raidPlan={raidPlan}
							scopeKey={`${keyPrefix}_${scope}_${keys[i]}`}
							copied={copied}
							copyToClipboard={copyToClipboard}
							t={t}
							locale={locale}
						/>
					)}
				</Fragment>
			);
		});
	};
	const hasEvents = events.length > 0;
	return (
		<Collapsible icon={icon} label={headerLabel} hook={hook} open={open} onToggle={onToggle}>
			<div className='space-y-5'>
				{/* tiers below; footer rendered at end */}
				{hasEvents && (
					<div className='space-y-3'>
						<h4 className='mono text-xs uppercase tracking-wide text-[#8090A0]'>
							{t('app.collapsible.aux_event_raids_heading')}
						</h4>
						{eventBossGroups(events, { accent, t, locale, renderBosses })}
					</div>
				)}
				{tierOrder.map((tier) => {
					const list = bossesByTier?.[tier];
					if (!list || list.length === 0) return null;
					const tierTeaser = t('app.collapsible.aux_raids_count', {
						params: { count: list.length },
					});
					return (
						<TrainerAccordion
							key={tier}
							name={t(`app.collapsible.aux_boss_tier.${tier}`)}
							teaser={tierTeaser}
							accent={accent}
							highlight={false}
						>
							{renderBosses(list, tier)}
						</TrainerAccordion>
					);
				})}
			</div>
			<p className='mono text-[10.5px] text-[#8090A0] mt-4 pt-3 border-t border-[#1F2933]'>{footerLabel}</p>
		</Collapsible>
	);
}

// Renders the event wild-spawn curation card. Each in-window event becomes a
// TrainerAccordion (active ones open by default, just-ended ones flagged for
// tidy-up) holding a three-step triage: ① keepers to favourite, ② what's still
// unsorted, ③ the trashable rest. Mirrors BossCollapsible's shape so the aux
// section stays visually consistent.
// The double transfer candy day reminder (spec: a card, not a pile). No
// upstream publishes these days yet, so it always shows: the working tag
// protects Pokémon until that day, then the #tag search finds them.
function CrushCard({ tag, copied, copyToClipboard, t }) {
	return (
		<div className='border border-[#2D3A47] rounded-sm p-3 flex flex-wrap items-start justify-between gap-2 bg-[#0B1015]'>
			<div className='min-w-0 flex-1'>
				<div className='mono text-[10.5px] uppercase tracking-wider text-[#8090A0]'>{t('app.crush.title')}</div>
				<p className='mono text-xs text-[#8B98A5] leading-relaxed mt-1'>{t('app.crush.body', { params: { tag } })}</p>
			</div>
			<button
				type='button'
				onClick={() => copyToClipboard('crush_tag', `#${tag}`)}
				aria-label={`${t('app.tags.copy')}: #${tag}`}
				className='mono text-xs min-h-[32px] px-2.5 rounded-sm bg-[#1F2933] text-[#5EAFC5] hover:bg-[#2D3A47] shrink-0'
			>
				{copied.crush_tag ? t('app.tags.copied') : `#${tag}`}
			</button>
		</div>
	);
}

// The showcase calculator in the XXL pile. Approximate by design: the size
// class isn't published and the game rounds height and weight, so it shows a
// range, and compares it with the XXL budget (keep at or above the threshold).
function XxlCalculator({ threshold, t }) {
	const fid = useId();
	const [species, setSpecies] = useState('');
	const [height, setHeight] = useState('');
	const [weight, setWeight] = useState('');
	const [ivs, setIvs] = useState(['', '', '']);
	const [xxl, setXxl] = useState(true);
	const [form, setForm] = useState('');
	const dex = resolveSpeciesInfo(species)?.dex;
	// Forms with their own mean size (from the game master); the picker shows
	// only for those species. Regional forms use the app's region words.
	const forms = Object.keys(SPECIES_META.showcase?.sizeByForm?.[dex] || {});
	const formLabel = (suffix) => {
		const region = { ALOLA: 'alola', GALARIAN: 'galar', HISUIAN: 'hisui', PALDEA: 'paldea' }[suffix.split('_')[0]];
		if (region) return t(`app.buddy_targets.form_region.${region}`);
		if (suffix === 'NORMAL') return t('app.xxl.form_normal');
		return suffix.toLowerCase().replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());
	};
	const activeForm = forms.includes(form) ? form : null;
	// A species whose forms differ in size is only scored once a form is picked.
	const needsForm = forms.length > 0 && !activeForm;
	const result = dex && !needsForm
		? showcaseScoreRange({
				dex,
				form: activeForm,
				heightM: Number.parseFloat(height.replace(',', '.')),
				weightKg: Number.parseFloat(weight.replace(',', '.')),
				// All three filled → exact IV part; otherwise unknown, and the range widens.
				ivs: ivs.every((v) => v !== '') ? ivs.map(Number) : null,
				xxl,
			})
		: null;
	const field = 'mono text-sm bg-[#1F2933] border border-[#2D3A47] focus:border-[#5EAFC5] outline-hidden px-2 min-h-[32px] rounded-sm text-[#E6EDF3]';
	const verdict = !result?.fits
		? null
		: result.min >= threshold
			? 'keep'
			: result.max < threshold
				? 'below'
				: 'maybe';
	return (
		<div className='border border-[#2D3A47] rounded-sm p-3 space-y-3 bg-[#0B1015]'>
			<div className='mono text-[10.5px] uppercase tracking-wider text-[#8090A0]'>{t('app.xxl.title')}</div>
			<div className='grid grid-cols-2 gap-2'>
				<label className='col-span-2 mono text-[11px] text-[#8090A0] flex flex-col gap-1'>
					{t('app.xxl.species')}
					<SpeciesInput value={species} onChange={setSpecies} onSubmit={() => {}} aria-label={t('app.xxl.species')} className={field} />
				</label>
				{forms.length > 0 && (
					<label htmlFor={`${fid}-form`} className='col-span-2 mono text-[11px] text-[#8090A0] flex flex-col gap-1'>
						{t('app.xxl.form')}
						<select id={`${fid}-form`} value={activeForm || ''} onChange={(e) => setForm(e.target.value)} className={field}>
							<option value=''>{t('app.xxl.form_pick')}</option>
							{forms.map((f) => (
								<option key={f} value={f}>
									{formLabel(f)}
								</option>
							))}
						</select>
					</label>
				)}
				<label htmlFor={`${fid}-h`} className='mono text-[11px] text-[#8090A0] flex flex-col gap-1'>
					{t('app.xxl.height')}
					<input id={`${fid}-h`} type='text' inputMode='decimal' autoComplete='off' value={height} onChange={(e) => setHeight(e.target.value)} className={field} />
				</label>
				<label htmlFor={`${fid}-w`} className='mono text-[11px] text-[#8090A0] flex flex-col gap-1'>
					{t('app.xxl.weight')}
					<input id={`${fid}-w`} type='text' inputMode='decimal' autoComplete='off' value={weight} onChange={(e) => setWeight(e.target.value)} className={field} />
				</label>
				<details className='col-span-2'>
					<summary className='list-none cursor-pointer mono text-[11px] text-[#5EAFC5] hover:text-[#E6EDF3] min-h-[32px] flex items-center'>
						{t('app.xxl.ivs_toggle')}
					</summary>
					<div className='col-span-2 grid grid-cols-3 gap-2'>
						{['atk', 'def', 'hp'].map((k, i) => (
							<label key={k} htmlFor={`${fid}-${k}`} className='mono text-[11px] text-[#8090A0] flex flex-col gap-1'>
								{t(`app.xxl.${k}`)}
								<input
									id={`${fid}-${k}`}
									type='number'
									min='0'
									max='15'
									value={ivs[i]}
									onChange={(e) => setIvs((prev) => prev.map((v, j) => (j === i ? e.target.value : v)))}
									className={field}
								/>
							</label>
						))}
					</div>
				</details>
				<label className='col-span-2 mono text-xs text-[#E6EDF3] flex items-center gap-2 min-h-[32px]'>
					<input type='checkbox' checked={xxl} onChange={(e) => setXxl(e.target.checked)} />
					{t('app.xxl.is_xxl')}
				</label>
			</div>
			<div aria-live='polite' className='mono text-xs leading-relaxed'>
				{dex && needsForm ? (
					<p className='text-[#F5B82E]'>{t('app.xxl.pick_form')}</p>
				) : !dex || !result ? (
					<p className='text-[#8090A0]'>{t('app.xxl.empty')}</p>
				) : !result.fits ? (
					<p className='text-[#F5B82E]'>{t('app.xxl.no_fit')}</p>
				) : (
					<>
						<p className='text-[#E6EDF3] text-sm'>{t('app.xxl.result', { params: { min: result.min, max: result.max } })}</p>
						<p className='text-[#8B98A5]'>{t('app.xxl.classes', { params: { classes: result.classes.map((c) => `${c.toFixed(2)}×`).join(', ') } })}</p>
						<p style={{ color: verdict === 'keep' ? '#27AE60' : verdict === 'below' ? '#E74C3C' : '#F5B82E' }}>
							{t(`app.xxl.verdict_${verdict}`, { params: { score: threshold } })}
						</p>
					</>
				)}
			</div>
			<p className='mono text-[10.5px] text-[#8090A0] italic leading-relaxed'>{t('app.xxl.hint')}</p>
		</div>
	);
}

// The pile card (spec: "Pile card"): per species in the pile, its class
// (meta, watchlist, non-meta) with the reasons in words, how many to keep and
// why; for a category pile, its one keep rule. Never "you have M": the
// workshop doesn't see the storage.
const CARD_ROWS_SHOWN = 12;
const CLASS_COLOUR = { meta: '#27AE60', watchlist: '#F5B82E', non_meta: '#8090A0' };
function PileCard({ card, t }) {
	const [all, setAll] = useState(false);
	if (!card || (!card.rule && !card.rows?.length)) return null;
	const rows = all ? card.rows : card.rows.slice(0, CARD_ROWS_SHOWN);
	const classes = [...new Set(card.rows.map((r) => r.cls))];
	return (
		<div className='border border-[#2D3A47] rounded-sm p-3 space-y-3 bg-[#0B1015]'>
			<div className='mono text-[10.5px] uppercase tracking-wider text-[#8090A0]'>{t('app.card.title')}</div>
			{card.rule && <p className='mono text-xs text-[#E6EDF3] leading-relaxed'>{card.rule}</p>}
			{rows.length > 0 && (
				<ul className='space-y-2'>
					{rows.map((r) => (
						<li key={r.dex} className='mono text-xs leading-relaxed'>
							<span className='text-[#E6EDF3]'>{r.name}</span>{' '}
							<span className='text-[10px] uppercase tracking-wide' style={{ color: CLASS_COLOUR[r.cls] }}>
								{t(`app.card.class.${r.cls}`)}
							</span>
							{r.reasons.length > 0 && <span className='text-[#8B98A5]'> · {r.reasons.join(' · ')}</span>}
							<div className='text-[#8B98A5]'>→ {r.keep.join(' · ')}</div>
						</li>
					))}
				</ul>
			)}
			{card.rows.length > CARD_ROWS_SHOWN && (
				<button
					type='button'
					onClick={() => setAll((v) => !v)}
					aria-expanded={all}
					className='mono text-xs text-[#5EAFC5] hover:text-[#E6EDF3] min-h-[32px]'
				>
					{all ? t('app.card.show_fewer') : t('app.card.show_all', { params: { count: card.rows.length } })}
				</button>
			)}
			{classes.map((cls) => (
				<p key={cls} className='mono text-[10.5px] text-[#8090A0] leading-relaxed'>
					<span style={{ color: CLASS_COLOUR[cls] }}>{t(`app.card.class.${cls}`)}</span>: {t(`app.card.why.${cls}`)}
				</p>
			))}
			<p className='mono text-[10.5px] text-[#8090A0] italic'>{t('app.card.hint')}</p>
		</div>
	);
}

// Every sorting pile as a card you scroll past: an icon, a title, a one-line
// hook in plain words ("Cryptos piling up…"), and the three steps when opened.
// `chip` carries the event window or the reason a pile floated up.
export const PILE_GROUPS = [
	{ id: 'collection', accent: '#F5B82E', piles: ['hundo', 'cday', 'shiny', 'luckies', 'traded', 'costumes_evolve', 'costumes_final', 'backgrounds', 'xxl', 'xxs'] },
	{ id: 'battle', accent: '#E74C3C', piles: ['meta', 'watchlist', 'legendaries', 'shadows', 'dynamax'] },
	{ id: 'big', accent: '#5EAFC5', piles: ['non_meta'] },
];
// The Upgrades area: what to spend resources on, never what to transfer.
// Same shape as PILE_GROUPS; `tools` are filters with their own tile. The
// evolve pile lives here because it has no transfer step (release: false).
export const UPGRADE_GROUPS = [
	{ id: 'evolve', accent: '#27AE60', piles: ['evolve'], tools: ['mega_evolve'] },
	{ id: 'caps', accent: '#F5B82E', piles: [], tools: ['bottle_caps'] },
	{ id: 'moves', accent: '#E74C3C', piles: [], tools: ['third_move', 'elite_tm', 'max_upgrade'] },
	{ id: 'purify', accent: '#9B59B6', piles: [], tools: ['purify'] },
];
const PILE_ICON = {
	hundo: Award, luckies: Clover, traded: Gift, costumes_evolve: Shirt, costumes_final: Shirt, backgrounds: Image, legendaries: Crown, cday: Sparkles, shiny: Sparkle,
	xxl: Maximize2, xxs: Minimize2, meta: Swords, watchlist: Telescope, shadows: Flame, dynamax: Zap, evolve: Sprout,
	non_meta: Package, event: Leaf, mega_evolve: Dna,
	bottle_caps: BottleWine, third_move: ListPlus, elite_tm: Disc3, max_upgrade: ChevronsUp, purify: Sun,
};
// A single filter in a pile group, styled like a pile tile.
function ToolTile({ title, hook, chip, icon, accent, open, children }) {
	return (
		<details
			open={open || undefined}
			className='group rounded-md border border-[#1F2933] bg-[#0E141A] overflow-hidden transition hover:border-[#2D3A47]'
			style={{ borderLeft: `3px solid ${accent}` }}
		>
			<summary className='list-none cursor-pointer flex items-start gap-3 p-3'>
				<TileIcon icon={icon} accent={accent} />
				<span className='min-w-0 flex-1'>
					<span className='flex flex-wrap items-center gap-2'>
						<span className='mono text-sm font-semibold text-[#E6EDF3]'>{capFirst(title)}</span>
						{chip && (
							<span className='mono text-[10px] px-1.5 py-0.5 rounded-sm' style={{ color: accent, border: `1px solid ${accent}55` }}>
								{chip}
							</span>
						)}
					</span>
					{hook && <span className='block text-xs text-[#8B98A5] mt-1 leading-relaxed'>{hook}</span>}
				</span>
				<ChevronRight size={14} className='text-[#8090A0] details-arrow shrink-0 mt-1' aria-hidden='true' />
			</summary>
			<div className='px-3 pb-3 pt-3 border-t border-[#1F2933] space-y-3'>{children}</div>
		</details>
	);
}
function PileTile({ pile, title, hook, icon, chip, accent, open, onHide, hidden, text, copied, copyToClipboard, t, children }) {
	// The tile's open state is tracked only to remount PileSteps when the tile
	// closes, so the ③b reveal inside it is closed again on the next open
	// instead of surviving a collapse within the same mounted tile.
	const [isOpen, setIsOpen] = useState(!!open);
	return (
		<details
			open={open || undefined}
			onToggle={(e) => setIsOpen(e.currentTarget.open)}
			className='group rounded-md border border-[#1F2933] bg-[#0E141A] overflow-hidden transition hover:border-[#2D3A47]'
			style={{ borderLeft: `3px solid ${accent}` }}
		>
			<summary className='list-none cursor-pointer flex items-start gap-3 p-3'>
				<TileIcon icon={icon} accent={accent} />
				<span className='min-w-0 flex-1'>
					<span className='flex flex-wrap items-center gap-2'>
						<span className='mono text-sm font-semibold text-[#E6EDF3]'>{title}</span>
						{chip && (
							<span className='mono text-[10px] px-1.5 py-0.5 rounded-sm' style={{ color: accent, border: `1px solid ${accent}55` }}>
								{chip}
							</span>
						)}
					</span>
					<span className='block text-xs text-[#8B98A5] mt-1 leading-relaxed'>{hook}</span>
				</span>
				<ChevronRight size={14} className='text-[#8090A0] details-arrow shrink-0 mt-1' aria-hidden='true' />
			</summary>
			<div className='px-3 pb-3 pt-3 border-t border-[#1F2933] space-y-3'>
				<PileSteps key={isOpen ? 'open' : 'closed'} pile={pile} accent={accent} copied={copied} copyToClipboard={copyToClipboard} t={t} text={text} />
				{(pile.extras || []).length > 0 && (
					<div className='space-y-3 pt-2 border-t border-[#1F2933]'>
						<h5 className='mono text-[11px] uppercase tracking-wide text-[#8090A0]'>{t('app.sort.also_here')}</h5>
						{pile.extras.map((x) => (
							<FilterBox
								key={x.key}
								label={t(x.label, x.params ? { params: x.params } : undefined)}
								accent={accent}
								filterStr={x.filter}
								copied={copied[`${pile.id}_${x.key}`]}
								onCopy={() => copyToClipboard(`${pile.id}_${x.key}`, x.filter)}
								hint={t(x.hint, x.params ? { params: x.params } : undefined)}
							/>
						))}
					</div>
				)}
				{children}
				{onHide && (
					<button type='button' onClick={onHide} className='mono text-[11px] text-[#8090A0] hover:text-[#E6EDF3] min-h-[32px]'>
						{hidden ? t('app.pile.unhide') : t('app.pile.hide')}
					</button>
				)}
			</div>
		</details>
	);
}

// The three steps of one sorting pile (see buildPile), rendered the same way
// for every pile. `text` names each box's label and hint keys:
//   { overview: [label, hint], keep: { <lensKey>: [label, hint] }, sort, safe, release }
// sort, safe and release fall back to the generic pile wording. Copy keys are
// `${pile.id}_${box}`, so two piles that share a species never share state.
// `card` renders under ②, where the user decides what still has a job.
// Step ③ is two boxes: ③a `safe` (the leftovers, nothing an IV, shiny, evolve,
// background or lucky ① step would have kept) is the visible transfer box; ③b `release` (everything not starred or
// tagged) sits behind a reveal that opens closed on every mount and carries a
// warning, because it includes what ① would have kept.
const PILE_TEXT_DEFAULTS = {
	sort: ['app.pile.sort_label', 'app.pile.sort_hint'],
	safe: ['app.pile.safe_label', 'app.pile.safe_hint'],
	release: ['app.pile.release_label', 'app.pile.release_hint'],
};
const HUNDO_PILE_TEXT = {
	overview: ['app.pile.hundo.overview_label', 'app.filter.sort_hint'],
	keep: { hundos: ['app.pile.lens.hundos_label', 'app.pile.lens.hundos_hint'] },
};
const EVENT_PILE_TEXT = {
	overview: ['app.events.overview_label', 'app.events.overview_hint'],
	sort: ['app.pile.sort_label', 'app.events.sort_hint'],
	safe: ['app.pile.safe_label', 'app.events.safe_hint'],
	release: ['app.pile.release_label', 'app.events.release_hint'],
};
function PileSteps({ pile, accent, copied, copyToClipboard, t, text, card }) {
	// The ③b reveal is local state: it starts closed on every mount and is
	// never persisted, so a wide transfer view is always a deliberate click.
	const [reveal, setReveal] = useState(false);
	const revealId = useId();
	if (!pile) return null;
	// Wording by convention unless the pile's table says otherwise:
	// app.pile.<id>.title/.hint for the overview, app.pile.lens.<key>_label/_hint
	// for a lens, and a lens's own `text` (with params) for dynamic ones.
	const words = {
		...PILE_TEXT_DEFAULTS,
		overview: [`app.pile.${pile.id}.title`, `app.pile.${pile.id}.hint`],
		...text,
	};
	const lensWords = (lens) =>
		words.keep?.[lens.key] || lens.text || [`app.pile.lens.${lens.key}_label`, `app.pile.lens.${lens.key}_hint`];
	// `cls` marks one class's share of an event's ② (pile.sortByClass):
	// the class goes on the label and its card colour on the box.
	const box = (suffix, keys, str, tone, cls) => {
		if (!str || !keys) return null;
		const copyKey = `${pile.id}_${suffix}`;
		const opts = keys[2] ? { params: keys[2] } : undefined;
		return (
			<FilterBox
				key={suffix}
				label={cls ? `${t(keys[0], opts)} · ${t(`app.card.class.${cls}`)}` : t(keys[0], opts)}
				accent={cls ? CLASS_COLOUR[cls] : accent}
				filterStr={str}
				copied={copied[copyKey]}
				onCopy={() => copyToClipboard(copyKey, str)}
				hint={t(keys[1], opts)}
				tone={tone}
			/>
		);
	};
	const subHeading = (key) => (
		<h5 className='mono text-[11px] uppercase tracking-wide text-[#8090A0]'>{t(key)}</h5>
	);
	return (
		<>
			{box('overview', words.overview, pile.overview)}
			{pile.keep.length > 0 && subHeading('app.pile.group_keep')}
			{pile.keep.map((lens) => box(lens.key, lensWords(lens), lens.filter))}
			{subHeading('app.pile.group_sort')}
			{card ?? <PileCard card={pile.card} t={t} />}
			{pile.sortByClass
				? pile.sortByClass.map((p) => box(`sort_${p.cls}`, words.sort, p.sort, undefined, p.cls))
				: box('sort', words.sort, pile.sort)}
			{pile.release && subHeading('app.pile.group_release')}
			{box('safe', words.safe, pile.safe)}
			{pile.release && (
				<div className='space-y-2'>
					<button
						type='button'
						onClick={() => setReveal((v) => !v)}
						// Custom disclosure, not <details>: the chevron alone conveys
						// nothing to AT, and the control needs a stated open/closed.
						aria-expanded={reveal}
						aria-controls={revealId}
						className='mono text-xs text-[#F5B82E] hover:text-[#E6EDF3] min-h-[32px] flex items-center gap-1.5'
					>
						{reveal ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
						{t('app.pile.release_reveal')}
					</button>
					{reveal && (
						<div id={revealId} className='space-y-2'>
							<p className='px-4 py-2 text-xs leading-snug border border-[#F5B82E]/40 rounded-sm bg-[#F5B82E]/10 text-[#F5B82E]'>
								{t('app.pile.release_warning')}
							</p>
							{box('release', words.release, pile.release, 'warn')}
						</div>
					)}
				</div>
			)}
		</>
	);
}


// "Which Mega is worth it" for one spawn pool: the top groups of
// interchangeable Megas (src/mega-boost.js), each with how much of the pool it
// boosts and which spawns, then one filter for the top group's species. Names
// are shown in the UI locale; the filter is built in the output locale.
// "Which Mega for my next outing" (Catching): one row per wild-spawn event or
// raid day / raid hour that is on now or starts within the next days (see
// megaPlans in mega-boost.js), soonest first, the running ones open. The Mega
// rank-up filter sits underneath: levelling Megas is out-and-about work too.
function MegaPlanner({ plans, homeLocation, copied, copyToClipboard, typeLabels, megaFilterFor, t, locale }) {
	const now = Date.now();
	// Raid rows pick the Mega for candy or for damage (src/raid-plan.js); one
	// choice for every raid row, kept only for this visit.
	const [raidMode, setRaidMode] = useState('candy');
	const fmtDow = new Intl.DateTimeFormat(locale, { weekday: 'short' });
	const fmtTime = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' });
	const when = (p) => {
		const s = Date.parse(p.start), e = Date.parse(p.end);
		if (s <= now) return t('app.mega_plan.now_until', { params: { end: `${fmtDow.format(e)} ${fmtTime.format(e)}` } });
		return t('app.mega_plan.starts', { params: { start: `${fmtDow.format(s)} ${fmtTime.format(s)}` } });
	};
	const cap = (name) => String(name || '').replace(/(^|\s)(\S)/g, (m, sp, c) => sp + c.toUpperCase());
	const megaName = (m) => cap(POKEMON_NAMES_DICT[m.key]?.[locale] ?? POKEMON_NAMES_DICT[m.key]?.en ?? m.key);
	const speciesName = (dex) => capFirst(POKEMON_NAMES_DICT[String(dex)]?.[locale] ?? POKEMON_NAMES_DICT[String(dex)]?.en ?? '');
	const buddyHook = (quest) => (quest ? t('app.mega_plan.hook_buddy', { params: { name: speciesName(quest.dex) } }) : '');
	// The top Mega leads the teaser: on a phone the row cuts off, and the Mega
	// is what the row is for. The best buddy rides along: "Mega-Gengar · Buddy: Pam-Pam".
	const hookOf = (p) => {
		if (p.lines) {
			const first = p.lines[0];
			const mega = first ? topMegas(first.megas, raidMode)[0] : null;
			return [mega && megaName(mega), buddyHook(first?.buddies[0]?.quest)].filter(Boolean).join(' · ');
		}
		const key = p.boost.groups[0]?.megaKeys?.[0];
		const name = key ? cap(pokemonNameFor(key, locale) || '') : '';
		return [name, buddyHook(p.buddies?.[0]?.quest)].filter(Boolean).join(' · ');
	};
	return (
		<AreaGroup id='mega-plan' title={t('app.mega_plan.title')} hint={t('app.mega_plan.hint')} accent='#E91E63'>
			{plans.length === 0 ? (
				<p className='mono text-xs italic text-[#8B98A5]'>{t('app.mega_plan.empty')}</p>
			) : (
				<div className='space-y-2'>
					{plans.map((p) => {
						const live = Date.parse(p.start) <= now;
						const icon = p.kind === 'wild' ? Leaf : Target;
						// An in-person event far from the home pin stays folded even while
						// it runs; its chip carries the city and the distance.
						const where = venueNoteFor(p.venue, homeLocation, t, locale);
						return (
							<ToolTile
								key={p.id}
								title={p.title}
								chip={where ? `${when(p)} · ${where.chip}` : when(p)}
								hook={hookOf(p)}
								icon={icon}
								accent='#E91E63'
								open={live && !where?.far}
							>
								{p.lines ? (
									<RaidLinesPanel
										row={p}
										mode={raidMode}
										onMode={setRaidMode}
										megaFilterFor={megaFilterFor}
										copied={copied}
										copyToClipboard={copyToClipboard}
										typeLabels={typeLabels}
										t={t}
										locale={locale}
									/>
								) : (
									<>
										<MegaBoostPanel
											boost={p.boost}
											heading={t('app.mega_plan.wild_heading')}
											accent='#E91E63'
											copied={copied[`megaplan_${p.id}`]}
											onCopy={() => copyToClipboard(`megaplan_${p.id}`, p.boost.filter)}
											typeLabels={typeLabels}
											t={t}
											locale={locale}
										/>
										{p.buddies.length > 0 && (
											<BuddyQuestPanel
												buddies={p.buddies}
												filter={p.buddyFilter}
												poolSize={p.spawnForms.length}
												raid={false}
												accent='#9B59B6'
												copied={copied[`buddyquest_${p.id}`]}
												onCopy={() => copyToClipboard(`buddyquest_${p.id}`, p.buddyFilter)}
												t={t}
												locale={locale}
											/>
										)}
									</>
								)}
							</ToolTile>
						);
					})}
				</div>
			)}
		</AreaGroup>
	);
}

// One raid outing (a raid day or a raid hour) as a few
// lines, one per boss or per set of bosses with the same answer
// (src/raid-plan.js raidLines). Each line names the Mega to have active, for
// extra candy (it shares the boss's type) or extra damage (its type hits the
// boss super-effectively), as the toggle says; a Mega that does both leads in
// either mode and is marked, and one that also boosts the wild spawns running
// now says how many. Then the buddy quests the boss counts for. Each line has
// its own Mega filter; the buddy filter covers the whole row.
const RAID_MEGAS_SHOWN = 4;
// Names and texts a raid line needs, in the UI locale.
function raidWords(t, locale, typeLabels) {
	const cap = (name) => String(name || '').replace(/(^|\s)(\S)/g, (m, sp, c) => sp + c.toUpperCase());
	const speciesName = (dex) => capFirst(POKEMON_NAMES_DICT[String(dex)]?.[locale] ?? POKEMON_NAMES_DICT[String(dex)]?.en ?? '');
	return {
		megaName: (m) => cap(POKEMON_NAMES_DICT[m.key]?.[locale] ?? POKEMON_NAMES_DICT[m.key]?.en ?? m.key),
		speciesName,
		bossName: (b) => b.names?.[locale] || b.names?.en || b.name || b.id,
		// A quest species with its region: only Galarian Slowpoke has the quest.
		questSpecies: (q) => (q.region ? `${speciesName(q.dex)} (${t(`app.buddy_targets.form_region.${q.region}`)})` : speciesName(q.dex)),
		typesOf: (types) => (types || []).map((k) => typeLabels?.[k] || k).join(' / '),
		questText: (q) => {
			const own = q.text?.[locale] ?? q.text?.en;
			const base = own ? own.replace('{0}', String(q.target)) : t('app.buddy_quest.action_fallback', { params: { count: q.target } });
			return q.time ? `${base} · ${t(`app.buddy_quest.time.${q.time}`)}` : base;
		},
	};
}

// "Mega for: extra candy | extra damage" (src/raid-plan.js RAID_MODES).
function RaidModeToggle({ mode, onMode, t }) {
	return (
		<div role='group' aria-label={t('app.raid_plan.mode_label')} className='flex flex-wrap items-center gap-2'>
			<span className='mono text-[11px] uppercase tracking-wide text-[#8090A0]'>{t('app.raid_plan.mode_label')}</span>
			{['candy', 'damage'].map((m) => (
				<button
					key={m}
					type='button'
					onClick={() => onMode(m)}
					aria-pressed={mode === m}
					className={`mono text-xs min-h-[32px] px-3 rounded-sm border transition ${
						mode === m ? 'bg-[#1F2933] border-[#E91E63] text-[#E91E63]' : 'border-[#2D3A47] text-[#8090A0] hover:text-[#E6EDF3]'
					}`}
				>
					{t(`app.raid_plan.mode_${m}`)}
				</button>
			))}
		</div>
	);
}

// One raid line's answer (src/raid-plan.js raidLines): the Mega for the mode,
// marked when it does candy and damage both and saying how many wild spawns it
// also boosts, the others that fit, the buddy quests the boss counts for, and
// the Mega filter. `buddyFilter`, when given, adds the buddy filter for this
// line alone (the Battle panels, one boss at a time).
function RaidLineBody({ line, mode, words, megaFilterFor, buddyFilter, copyKey, copied, copyToClipboard, t }) {
	const top = topMegas(line.megas, mode);
	const rest = (line.megas[mode] || []).filter((m) => !top.includes(m));
	const both = top.length > 0 && line.megas.both.has(top[0].key);
	const wild = top.length > 0 ? line.megas.wildHits.get(top[0].key) : 0;
	const shownTop = top.slice(0, RAID_MEGAS_SHOWN);
	const moreTop = top.length - shownTop.length;
	const filter = megaFilterFor ? megaFilterFor(top) : '';
	const megaKey = `raidmega_${copyKey}_${mode}`;
	const buddyKey = `raidbuddy_${copyKey}`;
	const [buddy, ...alsoBuddies] = line.buddies;
	return (
		<div className='text-xs text-[#C9D1D9] space-y-1.5'>
			{top.length === 0 ? (
				<p className='italic text-[#8B98A5]'>{t('app.raid_plan.no_mega')}</p>
			) : (
				<p>
					<span className='mono text-[#8090A0]'>{t('app.raid_plan.mega_label')} </span>
					<span className='font-medium text-[#E91E63]'>
						{shownTop.length > 1 && `${t('app.events.mega_any_of')} `}
						{shownTop.map(words.megaName).join(' · ')}
						{moreTop > 0 && ` ${t('app.events.mega_more', { params: { count: moreTop } })}`}
					</span>
					{both && (
						<span className='mono text-[10px] ml-2 px-1.5 py-0.5 rounded-sm border border-[#E91E63]/60 text-[#E91E63]'>
							{t('app.raid_plan.both')}
						</span>
					)}
					{wild > 0 && <span className='text-[#8B98A5]'> · {t('app.raid_plan.wild_hits', { params: { hits: wild } })}</span>}
					{rest.length > 0 && (
						<span className='block text-[#8B98A5]'>
							{t('app.raid_plan.also', { params: { names: rest.slice(0, RAID_MEGAS_SHOWN).map(words.megaName).join(', ') } })}
							{rest.length > RAID_MEGAS_SHOWN && ` ${t('app.events.mega_more', { params: { count: rest.length - RAID_MEGAS_SHOWN } })}`}
						</span>
					)}
				</p>
			)}
			{buddy && (
				<p>
					<span className='mono text-[#8090A0]'>{t('app.raid_plan.buddy_label')} </span>
					<span className='font-medium text-[#9B59B6]'>
						{t('app.buddy_quest.row_title', { params: { from: words.questSpecies(buddy.quest), to: words.speciesName(buddy.quest.evolutionDex) } })}
					</span>
					<span className='text-[#8B98A5]'> · {words.questText(buddy.quest)}</span>
					{alsoBuddies.length > 0 && (
						<span className='block text-[#8B98A5]'>
							{t('app.raid_plan.also', { params: { names: [...new Set(alsoBuddies.map((b) => words.questSpecies(b.quest)))].join(', ') } })}
						</span>
					)}
				</p>
			)}
			{filter && (
				<FilterBox
					label={t(`app.raid_plan.mega_filter_label_${mode}`)}
					accent='#E91E63'
					filterStr={filter}
					copied={copied[megaKey]}
					onCopy={() => copyToClipboard(megaKey, filter)}
					hint={t(`app.raid_plan.mega_filter_hint_${mode}`)}
				/>
			)}
			{buddyFilter && (
				<FilterBox
					label={t('app.buddy_quest.filter_label_raids')}
					accent='#9B59B6'
					filterStr={buddyFilter}
					copied={copied[buddyKey]}
					onCopy={() => copyToClipboard(buddyKey, buddyFilter)}
					hint={t('app.buddy_quest.filter_hint')}
				/>
			)}
		</div>
	);
}

// The one-line teaser of a raid line: "Mega-Gengar · Kumpel: Rasaff".
function raidLineSummary(line, mode, words, t) {
	const mega = topMegas(line.megas, mode)[0];
	const buddy = line.buddies[0]?.quest;
	return [
		mega && `${t('app.raid_plan.mega_label')} ${words.megaName(mega)}`,
		buddy && t('app.mega_plan.hook_buddy', { params: { name: words.speciesName(buddy.dex) } }),
	]
		.filter(Boolean)
		.join(' · ');
}

// A raid day or raid hour in the Mega planner, one line per boss or per set of
// bosses with the same answer, and one buddy filter for the whole outing.
function RaidLinesPanel({ row, mode, onMode, megaFilterFor, copied, copyToClipboard, typeLabels, t, locale }) {
	const words = raidWords(t, locale, typeLabels);
	return (
		<div className='space-y-3'>
			<RaidModeToggle mode={mode} onMode={onMode} t={t} />
			<ol className='space-y-3'>
				{row.lines.map((line) => (
					<li key={line.key} className='space-y-1.5'>
						<p className='text-xs'>
							<span className='font-semibold text-[#E6EDF3]'>{line.bosses.map(words.bossName).join(', ')}</span>
							<span className='text-[#8B98A5]'> · {words.typesOf(line.bosses[0].types)}</span>
						</p>
						<RaidLineBody
							line={line}
							mode={mode}
							words={words}
							megaFilterFor={megaFilterFor}
							copyKey={`${row.id}_${line.key}`}
							copied={copied}
							copyToClipboard={copyToClipboard}
							t={t}
						/>
					</li>
				))}
			</ol>
			{row.buddyFilter && (
				<FilterBox
					label={t('app.buddy_quest.filter_label_raids')}
					accent='#9B59B6'
					filterStr={row.buddyFilter}
					copied={copied[`buddyquest_${row.id}`]}
					onCopy={() => copyToClipboard(`buddyquest_${row.id}`, row.buddyFilter)}
					hint={t('app.buddy_quest.filter_hint')}
				/>
			)}
		</div>
	);
}

// Under a boss's counter filter in the Battle area: the Mega and buddy for
// that raid, folded to one teaser line until opened (src/raid-plan.js). The
// candy/damage toggle sits inside, next to the answer it changes; the choice
// is shared, so flipping it here flips every boss.
function BossMegaBuddy({ line, raidPlan, scopeKey, copied, copyToClipboard, t, locale }) {
	const words = raidWords(t, locale, raidPlan.typeLabels);
	const summary = raidLineSummary(line, raidPlan.mode, words, t);
	if (!summary) return null;
	const buddyFilter = raidPlan.buddyFilterFor(line.buddies.map((b) => b.quest.dex));
	return (
		<details className='group rounded-sm border border-[#1F2933] bg-[#0B1015] -mt-1'>
			<summary className='list-none cursor-pointer min-h-[32px] flex items-center gap-2 px-3 py-1.5 mono text-[11px] text-[#8B98A5] hover:text-[#E6EDF3]'>
				<ChevronRight size={12} className='details-arrow shrink-0' aria-hidden='true' />
				<span>{summary}</span>
			</summary>
			<div className='px-3 pb-3 pt-1 space-y-2'>
				{/* Right where the answer is; one choice shared by every boss. */}
				<RaidModeToggle mode={raidPlan.mode} onMode={raidPlan.setMode} t={t} />
				<RaidLineBody
					line={line}
					mode={raidPlan.mode}
					words={words}
					megaFilterFor={raidPlan.megaFilterFor}
					buddyFilter={buddyFilter}
					copyKey={scopeKey}
					copied={copied}
					copyToClipboard={copyToClipboard}
					t={t}
				/>
			</div>
		</details>
	);
}

// The quest evolutions one outing helps (src/buddy-quests.js), laid out like
// the Mega panel above it: the best buddy first, then the others that are good
// too, so a player who has evolved every Pancham still gets a pick. Each line
// is the quest in the client's own words (evolution-quests.json `text`, from
// holoholo-text) and what on this outing counts for it. One filter finds
// every listed species that still has its quest evolution; whichever the
// player owns is what shows up. Every match is listed, not a top few: one
// outing only ever helps a handful of quests, and the filter must not find a
// species the list does not explain.
const BUDDY_MATCH_NAMES_SHOWN = 5;
function BuddyQuestPanel({ buddies, filter, poolSize, raid, accent, copied, onCopy, t, locale }) {
	const nameOf = (dex) => capFirst(POKEMON_NAMES_DICT[String(dex)]?.[locale] ?? POKEMON_NAMES_DICT[String(dex)]?.en ?? '');
	const regional = (dex, region) => (region ? `${nameOf(dex)} (${t(`app.buddy_targets.form_region.${region}`)})` : nameOf(dex));
	const questText = (q) => {
		const own = q.text?.[locale] ?? q.text?.en;
		const base = own ? own.replace('{0}', String(q.target)) : t('app.buddy_quest.action_fallback', { params: { count: q.target } });
		return q.time ? `${base} · ${t(`app.buddy_quest.time.${q.time}`)}` : base;
	};
	return (
		<div className='space-y-2 pt-1'>
			<h5 className='mono text-[11px] uppercase tracking-wide text-[#8090A0]'>{t('app.buddy_quest.heading')}</h5>
			<ol className='space-y-2'>
				{buddies.map((b, i) => {
					const q = b.quest;
					const names = [...new Set(b.matches.map((f) => regional(f.dex, f.region)))];
					const more = names.length - BUDDY_MATCH_NAMES_SHOWN;
					return (
						<li key={b.key} className='text-xs text-[#C9D1D9] space-y-0.5'>
							<p>
								<span className='mono text-[#8090A0]'>{i + 1}. </span>
								<span className='font-medium' style={{ color: i === 0 ? accent : undefined }}>
									{t('app.buddy_quest.row_title', { params: { from: regional(q.dex, q.region), to: nameOf(q.evolutionDex) } })}
								</span>
								<span className='text-[#8B98A5]'> · {questText(q)}</span>
							</p>
							<p className='text-[#8B98A5]'>
								{t(raid ? 'app.buddy_quest.counts_raid' : 'app.buddy_quest.counts_wild', { params: { hits: b.matches.length, total: poolSize } })}
								{': '}
								{names.slice(0, BUDDY_MATCH_NAMES_SHOWN).join(', ')}
								{more > 0 && ` ${t('app.events.mega_more', { params: { count: more } })}`}
							</p>
						</li>
					);
				})}
			</ol>
			{filter && (
				<FilterBox
					label={t('app.buddy_quest.filter_label')}
					accent={accent}
					filterStr={filter}
					copied={copied}
					onCopy={onCopy}
					hint={t('app.buddy_quest.filter_hint')}
				/>
			)}
		</div>
	);
}

function MegaBoostPanel({ boost, heading, sub, accent, copied, onCopy, typeLabels, t, locale }) {
	const nameOf = (key) => POKEMON_NAMES_DICT[key]?.[locale] ?? POKEMON_NAMES_DICT[key]?.en ?? key;
	const spawnName = ({ dex, region }) => {
		const base = nameOf(String(dex));
		return region ? `${base} (${t(`app.buddy_targets.form_region.${region}`)})` : base;
	};
	const groups = boost.groups || [];
	return (
		<div className='space-y-2'>
			<h5 className='mono text-[11px] uppercase tracking-wide text-[#8090A0]'>{heading}</h5>
			{sub && <p className='text-xs text-[#8B98A5]'>{sub}</p>}
			{groups.length === 0 ? (
				<p className='text-xs italic text-[#8B98A5]'>{t('app.events.mega_none')}</p>
			) : (
				<ol className='space-y-2'>
					{groups.map((g, i) => {
						const shown = g.megaKeys.slice(0, MEGA_BOOST_NAMES_SHOWN).map(nameOf);
						const more = g.megaKeys.length - shown.length;
						return (
							<li key={g.megaKeys.join(',')} className='text-xs text-[#C9D1D9] space-y-0.5'>
								<p>
									<span className='mono text-[#8090A0]'>{i + 1}. </span>
									<span className='font-medium' style={{ color: i === 0 ? accent : undefined }}>
										{g.megaKeys.length > 1 && `${t('app.events.mega_any_of')} `}
										{shown.join(' · ')}
										{more > 0 && ` ${t('app.events.mega_more', { params: { count: more } })}`}
									</span>
								</p>
								<p className='text-[#8B98A5]'>
									{t('app.events.mega_covers', {
										params: {
											hits: g.spawns.length,
											total: boost.poolSize,
											types: g.types.map((k) => (typeLabels && typeLabels[k]) || k).join(', '),
										},
									})}
									{': '}
									{g.spawns.map(spawnName).join(', ')}
								</p>
							</li>
						);
					})}
				</ol>
			)}
			{boost.filter && (
				<FilterBox
					label={t('app.events.mega_filter_label')}
					accent={accent}
					filterStr={boost.filter}
					copied={copied}
					onCopy={onCopy}
					hint={t('app.events.mega_filter_hint')}
				/>
			)}
		</div>
	);
}

function lineupHint(phases, t) {
	if (!phases || phases.length === 0) return '';
	return phases
		.filter((p) => (p.pokemons || []).length > 0)
		.map((p) => {
			const names = p.pokemons.map((pk) => pk.name).join(t('app.filter.rocket_lineup_or'));
			return t('app.filter.rocket_lineup_phase', { params: { slot: p.slot, names } });
		})
		.join(' ');
}

function topHitsHint(topHits, t) {
	if (!topHits || topHits.length === 0) return '';
	return topHits
		.map((h) =>
			t('app.filter.rocket_top_hit', {
				params: { type: h.localizedType || h.type, hits: h.hits, total: h.total },
			}),
		)
		.join(' · ');
}

// Uncontrolled accordion row used both for Rocket trainers and for raid /
// Max Battle tiers. Native <details> handles its own open/close state — no
// React state plumbing needed, and multiple rows can stay open at once.
// Mirrors the visual rhythm of the parent Collapsible but a half-step smaller.
function TrainerAccordion({ name, icon: Icon, teaser, accent, highlight, children }) {
	// `highlight` (used when the quote-lookup widget locks onto this card):
	// forces the accordion open and adds a colored ring so the user can see
	// the match instantly. Re-mounts the <details> via key={highlight} so the
	// browser respects the change of `open` after the user toggled it.
	return (
		<details
			key={highlight ? 'open' : 'auto'}
			open={highlight || undefined}
			className='border rounded-sm bg-[#0E141A] transition'
			style={{
				borderColor: highlight ? '#5EAFC5' : '#1F2933',
				boxShadow: highlight ? '0 0 0 2px rgba(94, 175, 197, 0.25)' : 'none',
			}}
		>
			<summary className='px-3 py-2 cursor-pointer flex items-center gap-3 hover:bg-[#141A21] transition list-none'>
				<ChevronRight size={12} className='text-[#8090A0] details-arrow shrink-0' />
				{Icon && <Icon size={14} strokeWidth={1.75} className='shrink-0' style={{ color: accent || '#8090A0' }} aria-hidden='true' />}
				<span className='mono text-sm font-medium' style={{ color: accent || '#E6EDF3' }}>
					{capFirst(name)}
				</span>
				{teaser && <span className='mono text-[11px] text-[#8090A0] truncate'>· {teaser}</span>}
			</summary>
			<div className='px-3 pb-3 pt-2 border-t border-[#1F2933] space-y-3'>{children}</div>
		</details>
	);
}

// Compact teaser strings for the closed accordion state. Keep these short —
// they share a row with the trainer name and ellipsize.
function leaderTeaser(leader, t) {
	const phases = (leader.phases || []).filter((p) => !p.skipped);
	return t('app.filter.rocket_teaser_leader', { params: { count: phases.length } });
}
function typedGruntTeaser(g, t) {
	const allNames = (g.phases || []).flatMap((p) => (p.pokemons || []).map((pk) => pk.name));
	const sample = [...new Set(allNames)].slice(0, 3).join(', ');
	return sample;
}
function genericGruntTeaser(g, t) {
	if (!g.topHits || g.topHits.length === 0) return '';
	return t('app.filter.rocket_teaser_generic', {
		params: { types: g.topHits.map((h) => h.localizedType || h.type).join(', ') },
	});
}

// Combines the universal charger filter and the per-boss Max Battle counters
// into one collapsible. The charger filter (0.5s fast moves & dynamax-eligible)
// applies regardless of boss, so it sits at the top above the per-tier boss
// fan-out. Footer shows the boss-snapshot age since that's what rotates;
// the charger move list is essentially static.
//
// `eventGroups` (optional) renders the dated Max Mondays and Max Battle Days
// above the standing tiers, as BossCollapsible renders event raids. Since
// lily-dex-api's standing list emptied they are usually all the attackers
// there are.
function MaxBattleCollapsible({
	fetchedAt,
	maxTank,
	bossesByTier,
	eventGroups,
	tierOrder,
	accent,
	open,
	onToggle,
	copied,
	copyToClipboard,
	t,
	locale,
}) {
	const tierBosses = tierOrder.flatMap((tier) => bossesByTier?.[tier] || []);
	const events = liveEventGroups(eventGroups);
	const eventBosses = events.flatMap((g) => g.bosses || []);
	const totalBosses = tierBosses.length + eventBosses.length;
	const hasCharger = !!maxTank?.clause;
	const filterCount = totalBosses + (hasCharger ? 1 : 0);
	const age = formatSyncAge(fetchedAt, t);
	const headerLabel = t('app.collapsible.aux_max_battles');
	const countLabel = t('app.collapsible.aux_max_battles_count', { params: { count: filterCount } });
	const footerLabel = age
		? t('app.collapsible.aux_footer', { params: { count: countLabel, age } })
		: t('app.collapsible.aux_footer_no_age', { params: { count: countLabel } });
	if (filterCount === 0) {
		return (
			<Collapsible icon={Zap} label={headerLabel} hook={t('app.hook.max_battles')} open={open} onToggle={onToggle}>
				<p className='text-xs italic text-[#8B98A5]'>{t('app.filter.aux_bosses_empty')}</p>
			</Collapsible>
		);
	}
	const hasBosses = totalBosses > 0;
	const renderBosses = (bosses, scope) =>
		bossCounterBoxes(bosses, scope, { keyPrefix: 'max', accent, copied, copyToClipboard, t });
	return (
		<Collapsible icon={Zap} label={headerLabel} hook={t('app.hook.max_battles')} open={open} onToggle={onToggle}>
			<div className='space-y-5'>
				{hasCharger && (
					<div className='space-y-3'>
						<h4 className='mono text-xs uppercase tracking-wide text-[#8090A0]'>
							{t('app.collapsible.aux_max_tank')}
						</h4>
						<FilterBox
							label={t('app.filter.max_tank_label')}
							accent='#1ABC9C'
							filterStr={maxTank.clause}
							copied={copied.max_tank}
							onCopy={() => copyToClipboard('max_tank', maxTank.clause)}
							hint={t('app.filter.max_tank_hint')}
						/>
					</div>
				)}
				{hasBosses && (
					<div className='space-y-4'>
						<h4 className='mono text-xs uppercase tracking-wide text-[#8090A0]'>
							{t('app.collapsible.aux_max_attacker')}
						</h4>
						{/* Its own block, spaced as the raid panel spaces its event raids,
						    so the dated rows stay grouped once standing tiers return. */}
						{events.length > 0 && (
							<div className='space-y-3'>
								{eventBossGroups(events, { accent, t, locale, renderBosses })}
							</div>
						)}
						{tierOrder.map((tier) => {
							const list = bossesByTier?.[tier];
							if (!list || list.length === 0) return null;
							const tierTeaser = t('app.collapsible.aux_raids_count', {
								params: { count: list.length },
							});
							return (
								<TrainerAccordion
									key={tier}
									name={t(`app.collapsible.aux_boss_tier.${tier}`)}
									teaser={tierTeaser}
									accent={accent}
									highlight={false}
								>
									{renderBosses(list, tier)}
								</TrainerAccordion>
							);
						})}
					</div>
				)}
			</div>
			<p className='mono text-[10.5px] text-[#8090A0] mt-4 pt-3 border-t border-[#1F2933]'>{footerLabel}</p>
		</Collapsible>
	);
}

// One filter per league (Great / Ultra / Master) plus zero-or-more
// active-cup filters (Fantasy / Jungle / Catch / etc.) when a themed
// rotation is currently running. Cups inherit the league filter shape
// (species OR-list + CP cap + loose IV pattern), so the only visual
// difference is the active-window teaser borrowed from the event-raids
// strip.
function PvpCollapsible({ fetchedAt, leagues, cupFilters, open, onToggle, copied, copyToClipboard, t, locale }) {
	const order = ['great', 'ultra', 'master'];
	const accentByLeague = { great: '#3498DB', ultra: '#9B59B6', master: '#F1C40F' };
	const populated = order.filter((k) => leagues?.[k] && !leagues[k].skipped);
	const cups = (cupFilters || []).filter((c) => c?.clause);
	const totalCount = populated.length + cups.length;
	const age = formatSyncAge(fetchedAt, t);
	const headerLabel = t('app.collapsible.aux_pvp');
	const countLabel = t('app.collapsible.aux_pvp_count', { params: { count: totalCount } });
	const footerLabel = age
		? t('app.collapsible.aux_footer', { params: { count: countLabel, age } })
		: t('app.collapsible.aux_footer_no_age', { params: { count: countLabel } });
	if (totalCount === 0) {
		return (
			<Collapsible icon={Trophy} label={headerLabel} hook={t('app.hook.pvp')} open={open} onToggle={onToggle}>
				<p className='text-xs italic text-[#8B98A5]'>{t('app.filter.aux_pvp_empty')}</p>
			</Collapsible>
		);
	}
	return (
		<Collapsible icon={Trophy} label={headerLabel} hook={t('app.hook.pvp')} open={open} onToggle={onToggle}>
			<div className='space-y-4'>
				{populated.map((key) => {
					const league = leagues[key];
					const copyKey = `pvp_${key}`;
					return (
						<FilterBox
							key={copyKey}
							label={t(`app.filter.pvp_${key}_label`)}
							accent={accentByLeague[key]}
							filterStr={league.clause}
							copied={copied[copyKey]}
							onCopy={() => copyToClipboard(copyKey, league.clause)}
							hint={t(`app.filter.pvp_${key}_hint`)}
						/>
					);
				})}
				{cups.length > 0 && (
					<div className='space-y-3 pt-3 border-t border-[#1F2933]'>
						<h4 className='mono text-xs uppercase tracking-wide text-[#8090A0]'>
							{t('app.collapsible.aux_pvp_cups_heading')}
						</h4>
						{cups.map((cup) => {
							const copyKey = `pvp_cup_${cup.id}`;
							const teaser = formatEventWindow(cup.start, cup.end, t, locale);
							return (
								<FilterBox
									key={copyKey}
									label={t('app.filter.pvp_cup_label', { params: { name: cup.name, teaser } })}
									accent='#1ABC9C'
									filterStr={cup.clause}
									copied={copied[copyKey]}
									onCopy={() => copyToClipboard(copyKey, cup.clause)}
									// An uncapped cup (Mega Master, cpCap null) gets its own string.
									// The parameterized one interpolated the cap straight in, so it
									// read "the cup's null CP cap" and went on to describe the
									// rank-1 IV clauses — which buildLeagueFilter skips entirely
									// when there is no cap. Same split the standing Master league
									// already makes with pvp_master_hint.
									hint={
										cup.cpCap
											? t('app.filter.pvp_cup_hint', { params: { name: cup.name, cap: cup.cpCap } })
											: t('app.filter.pvp_cup_hint_uncapped', { params: { name: cup.name } })
									}
								/>
							);
						})}
					</div>
				)}
			</div>
			<p className='mono text-[10.5px] text-[#8090A0] mt-4 pt-3 border-t border-[#1F2933]'>{footerLabel}</p>
		</Collapsible>
	);
}

// Renders the in-game "Spruch" the grunt yells before battle, in the
// player's outputLocale. Displayed inside open trainer accordions so the
// user can match the encounter dialog they just saw in PoGo.
function GruntQuoteLine({ quote, t }) {
	return (
		<div className='mono italic text-[11.5px] leading-snug text-[#A8B3BD]'>
			<span className='not-italic text-[#8090A0] mr-1.5'>{t('app.filter.rocket_grunt_quote_label')}:</span>
			&ldquo;{quote}&rdquo;
		</div>
	);
}
function GruntQuoteList({ quotes, t }) {
	return (
		<div className='space-y-0.5'>
			{quotes.map((q, i) => (
				<GruntQuoteLine key={i} quote={q} t={t} />
			))}
		</div>
	);
}

// A typed grunt's boxes: the main counter (one version per group of leads
// when no single fast-move type covers every slot-1 Pokémon) and the backup
// for slots 2 and 3, built for the Pokémon the main counter hands over when
// there are any. The first main box keeps the copy key the grunt's single
// filter always had. The main hint gets a second sentence for the charged
// move when the box asks for one.
function TypedGruntBoxes({ g, copyKey, accent, copied, copyToClipboard, t }) {
	const or = t('app.filter.rocket_lineup_or');
	const split = g.main.length > 1;
	const handedOver = g.handedOver || [];
	const backupKey = `${copyKey}_backup`;
	const mainHint = (box) => {
		const fast =
			handedOver.length > 0
				? t('app.filter.rocket_main_hint_handover', {
						params: {
							types: box.fastTypes.join(or),
							names: box.leads.join(', '),
							killers: g.killerTypes.join(', '),
							handed: handedOver.join(', '),
						},
					})
				: t('app.filter.rocket_main_hint', {
						params: { types: box.fastTypes.join(or), names: box.leads.join(', ') },
					});
		const charge =
			(box.chargeTypes || []).length > 0
				? t('app.filter.rocket_main_hint_charge', { params: { types: box.chargeTypes.join(or) } })
				: '';
		return [fast, charge].filter(Boolean).join(' ');
	};
	return (
		<>
			{g.main.map((box, i) => {
				const key = i === 0 ? copyKey : `${copyKey}_main${i + 1}`;
				return (
					<FilterBox
						key={key}
						label={
							split
								? t('app.filter.rocket_main_label_leads', { params: { names: box.leads.join(or) } })
								: t('app.filter.rocket_main_label')
						}
						accent={accent}
						filterStr={box.clause}
						copied={copied[key]}
						onCopy={() => copyToClipboard(key, box.clause)}
						hint={mainHint(box)}
					/>
				);
			})}
			{(g.uncoveredLeads || []).length > 0 && (
				<p className='mono text-[11px] leading-snug text-[#E08E0B]'>
					{t('app.filter.rocket_main_uncovered', { params: { names: g.uncoveredLeads.join(', ') } })}
				</p>
			)}
			{g.backup && (
				<FilterBox
					label={t('app.filter.rocket_backup_label')}
					accent={accent}
					filterStr={g.backup.clause}
					copied={copied[backupKey]}
					onCopy={() => copyToClipboard(backupKey, g.backup.clause)}
					hint={
						handedOver.length > 0
							? t('app.filter.rocket_backup_hint_handover', {
									params: { types: g.backup.moveTypes.join(or), handed: handedOver.join(', ') },
								})
							: t('app.filter.rocket_backup_hint', {
									params: { types: g.backup.moveTypes.join(or), names: g.backup.targets.join(', ') },
								})
					}
				/>
			)}
		</>
	);
}

// One filter box per phase (plus its lenient fallback), for leaders and for
// generic grunts whose lineup only resolves phase by phase. Generic grunt
// counters can also be `recurring` (a typing seen in several phases, labelled
// by its Pokémon) or carry `alsoPhases` / `alsoPokemons` (a recurring typing
// folded in, e.g. phase 1 that also handles Snorlax in phases 2 and 3).
function RocketPhaseFilters({ phases, keyPrefix, accent, lenientCounters, copied, copyToClipboard, t }) {
	// A generic grunt's tank (Snorlax) is named with a "tanky" tag.
	const nameOf = (p) => (p.tanky ? `${p.name} (${t('app.filter.rocket_tanky')})` : p.name);
	return phases.map((phase) => {
		if (phase.skipped) return null;
		const copyKey = `${keyPrefix}_${phase.key || phase.slot}`;
		const lenientKey = `${copyKey}_lenient`;
		const names = phase.pokemons.map(nameOf).join(t('app.filter.rocket_lineup_or'));
		const label = phase.line
			? t('app.filter.rocket_line_label', {
					params: { type: phase.line, names: phase.pokemons.map(nameOf).join(' → ') },
				})
			: phase.recurring
				? t('app.filter.rocket_recurring_label', { params: { names, slots: phase.slot } })
				: t('app.filter.rocket_phase_label', { params: { slot: phase.slot } });
		const hint = phase.line
			? t('app.filter.rocket_line_hint', { params: { slots: phase.slot } })
			: phase.recurring
			? t('app.filter.rocket_recurring_hint', { params: { slots: phase.slot } })
			: t('app.filter.rocket_phase_hint', { params: { names } }) +
				(phase.alsoPhases?.length
					? ` ${t('app.filter.rocket_phase_also_hint', {
							params: {
								names: phase.alsoPokemons.map(nameOf).join(t('app.filter.rocket_lineup_or')),
								slots: phase.alsoPhases.join(' + '),
							},
						})}`
					: '');
		return (
			<Fragment key={copyKey}>
				<FilterBox
					label={label}
					accent={accent}
					filterStr={phase.clause}
					copied={copied[copyKey]}
					onCopy={() => copyToClipboard(copyKey, phase.clause)}
					hint={hint}
				/>
				{lenientCounters && phase.lenient?.clause && (
					<FilterBox
						label={
							phase.line
								? t('app.filter.rocket_line_label_lenient', { params: { type: phase.line } })
								: phase.recurring
								? t('app.filter.rocket_recurring_label_lenient', { params: { names } })
								: t('app.filter.rocket_phase_label_lenient', { params: { slot: phase.slot } })
						}
						accent='#E08E0B'
						filterStr={phase.lenient.clause}
						copied={copied[lenientKey]}
						onCopy={() => copyToClipboard(lenientKey, phase.lenient.clause)}
						hint={t('app.filter.rocket_lenient_hint')}
					/>
				)}
			</Fragment>
		);
	});
}

// One Team Rocket panel. `part` picks the half: 'bosses' (the leaders, with
// per-phase counters) or 'grunts' (the quote lookup, type-themed and generic
// grunts). The lookup sits with the grunts because it identifies a grunt.
function RocketCollapsible({
	part,
	fetchedAt,
	leaders,
	typedGrunts,
	genericGrunts,
	typeLabels,
	lenientCounters,
	open,
	onToggle,
	copied,
	copyToClipboard,
	t,
	outputLocale,
}) {
	const [highlightedType, setHighlightedType] = useState(null);
	const showBosses = part === 'bosses';
	const showGrunts = part === 'grunts';
	const totalFilters =
		(showBosses ? leaders.reduce((a, l) => a + l.phases.filter((p) => !p.skipped).length, 0) : 0) +
		(showGrunts
			? typedGrunts
					.filter((g) => !g.skipped)
					.reduce((a, g) => a + g.main.length + (g.backup ? 1 : 0), 0) +
				genericGrunts
					.filter((g) => !g.skipped)
					.reduce((a, g) => a + (g.phased ? g.counters.filter((c) => !c.skipped).length : 1), 0)
			: 0);
	const age = formatSyncAge(fetchedAt, t);
	const headerLabel = t(showBosses ? 'app.collapsible.aux_rocket_bosses' : 'app.collapsible.aux_rocket_grunts');
	const hook = t(showBosses ? 'app.hook.rocket_bosses' : 'app.hook.rocket');
	const countLabel = t('app.collapsible.aux_rocket_count', { params: { count: totalFilters } });
	const footerLabel = age
		? t('app.collapsible.aux_footer', { params: { count: countLabel, age } })
		: t('app.collapsible.aux_footer_no_age', { params: { count: countLabel } });
	if (totalFilters === 0) {
		return (
			<Collapsible icon={Rocket} label={headerLabel} hook={hook} open={open} onToggle={onToggle}>
				<p className='text-xs italic text-[#8B98A5]'>{t('app.filter.aux_rocket_empty')}</p>
			</Collapsible>
		);
	}
	return (
		<Collapsible icon={Rocket} label={headerLabel} hook={hook} open={open} onToggle={onToggle}>
			<div className='space-y-5'>
				{showGrunts && (
					<RocketQuoteLookup
						data={ROCKET_GRUNT_QUOTES}
						outputLocale={outputLocale}
						t={t}
						onTypedMatch={setHighlightedType}
						localizedTypeDisplay={(k) => (typeLabels && typeLabels[k]) || k}
					/>
				)}
				{showBosses && leaders.length > 0 && (
					<div className='space-y-2'>
						<h4 className='mono text-[10.5px] uppercase tracking-wider text-[#8090A0]'>
							{t('app.collapsible.aux_rocket_leaders')}
						</h4>
						<div className='space-y-1.5'>
							{leaders.map((leader) => (
								<TrainerAccordion
									key={leader.name}
									name={leader.name}
									teaser={leaderTeaser(leader, t)}
									accent='#C0392B'
								>
									<RocketPhaseFilters
										phases={leader.phases}
										keyPrefix={`rocket_${leader.name}`}
										accent='#C0392B'
										lenientCounters={lenientCounters}
										copied={copied}
										copyToClipboard={copyToClipboard}
										t={t}
									/>
								</TrainerAccordion>
							))}
						</div>
					</div>
				)}

				{showGrunts && typedGrunts.length > 0 && (
					<div className='space-y-2'>
						<h4 className='mono text-[10.5px] uppercase tracking-wider text-[#8090A0]'>
							{t('app.collapsible.aux_rocket_typed_grunts')}
						</h4>
						<div className='space-y-1.5'>
							{typedGrunts.map((g) => {
								if (g.skipped) return null;
								const copyKey = `rocket_typed_${g.type}`;
								return (
									<TrainerAccordion
										key={copyKey}
										name={g.name}
										teaser={typedGruntTeaser(g, t)}
										accent='#9B59B6'
										highlight={g.type === highlightedType}
									>
										{g.quote && <GruntQuoteLine quote={g.quote} t={t} />}
										<TypedGruntBoxes
											g={g}
											copyKey={copyKey}
											accent='#9B59B6'
											copied={copied}
											copyToClipboard={copyToClipboard}
											t={t}
										/>
									</TrainerAccordion>
								);
							})}
						</div>
					</div>
				)}

				{showGrunts && genericGrunts.length > 0 && (
					<div className='space-y-2'>
						<h4 className='mono text-[10.5px] uppercase tracking-wider text-[#8090A0]'>
							{t('app.collapsible.aux_rocket_generic_grunts')}
						</h4>
						<div className='space-y-1.5'>
							{genericGrunts.map((g) => {
								if (g.skipped) return null;
								const copyKey = `rocket_generic_${g.name}`;
								const themed = !!g.themeTypes;
								return (
									<TrainerAccordion
										key={copyKey}
										name={g.displayName || g.name}
										teaser={
											g.phased || themed
													? typedGruntTeaser(g, t)
													: genericGruntTeaser(g, t)
										}
										accent='#16A085'
									>
										{(g.quotes || []).length > 0 && <GruntQuoteList quotes={g.quotes} t={t} />}
										{g.phased ? (
											<RocketPhaseFilters
												phases={g.counters}
												keyPrefix={copyKey}
												accent='#16A085'
												lenientCounters={lenientCounters}
												copied={copied}
												copyToClipboard={copyToClipboard}
												t={t}
											/>
										) : (
											<>
											<FilterBox
												label={t('app.filter.rocket_grunt_filter_label')}
												accent='#16A085'
												filterStr={g.clause}
												copied={copied[copyKey]}
												onCopy={() => copyToClipboard(copyKey, g.clause)}
												hint={
													themed
														? lineupHint(g.phases, t)
														: `${topHitsHint(g.topHits, t)} — ${lineupHint(g.phases, t)}`
												}
											/>
											{themed && lenientCounters && g.lenient?.clause && (
												<FilterBox
													label={t('app.filter.rocket_grunt_filter_label_lenient')}
													accent='#E08E0B'
													filterStr={g.lenient.clause}
													copied={copied[`${copyKey}_lenient`]}
													onCopy={() => copyToClipboard(`${copyKey}_lenient`, g.lenient.clause)}
													hint={t('app.filter.rocket_lenient_hint')}
												/>
											)}
											</>
										)}
									</TrainerAccordion>
								);
							})}
						</div>
					</div>
				)}
			</div>
			<p className='mono text-[10.5px] text-[#8090A0] mt-4 pt-3 border-t border-[#1F2933]'>{footerLabel}</p>
		</Collapsible>
	);
}

function SetTheory({ hundos, luckies, luckyHundoSet, TE_full, TE_trim, cfg }) {
	const { t } = useTranslation();
	const Pdesc =
		cfg.pvpMode === 'loose'
			? '(0-1, 3-4, 3-4)'
			: cfg.pvpMode === 'strict'
				? '(0, 3-4, 3-4)'
				: cfg.pvpMode === 'intelligent'
					? t('app.set_theory.p_intelligent')
					: t('app.set_theory.p_disabled');
	// Rule-1 help splits around the bold {auto} marker so we keep it styled as <em>.
	const autoMarker = t('app.set_theory.rule1_help_auto');
	const ruleParts = t('app.set_theory.rule1_help', { params: { auto: autoMarker } }).split(autoMarker);
	const luckyCount = (luckies || []).length;
	const hlCount = luckyHundoSet ? luckyHundoSet.size : 0;
	return (
		<div className='mono text-xs text-[#A8B3BD] leading-relaxed space-y-3'>
			<div className='grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5'>
				<span className='text-[#5EAFC5]'>H</span>
				<span>
					= {`{${t('app.set_theory.h_value', { params: { count: hundos.length } })}}`} →{' '}
					{t('app.set_theory.h_note')} <code className='text-[#E6EDF3]'>+species</code>
				</span>
				<span className='text-[#F5B82E]'>L</span>
				<span>
					= {`{${t('app.set_theory.l_value', { params: { count: luckyCount } })}}`}{' '}
					<span className='text-[#8090A0]'>— {t('app.set_theory.l_note')}</span>
				</span>
				<span className='text-[#F5B82E]'>H ∩ L</span>
				<span>
					= {`{${t('app.set_theory.hl_value', { params: { count: hlCount } })}}`}{' '}
					<span className='text-[#8090A0]'>— {t('app.set_theory.hl_note')}</span>
				</span>
				<span className='text-[#5EAFC5]'>K</span>
				<span>
					= (4,4,3-4) ∪ (4,3-4,4) ∪ (3-4,4,4){' '}
					<span className='text-[#8090A0]'>— {t('app.set_theory.k_note')}</span>
				</span>
				<span className='text-[#5EAFC5]'>P</span>
				<span>
					= {Pdesc} <span className='text-[#8090A0]'>— {t('app.set_theory.p_note')}</span>
				</span>
				<span className='text-[#5EAFC5]'>S012</span>
				<span>= 0★ ∪ 1★ ∪ 2★</span>
				<span className='text-[#5EAFC5]'>TE</span>
				<span>
					= {`{${t('app.set_theory.te_value', { params: { count: TE_full.length } })}}`}{' '}
					{t('app.set_theory.te_note', { params: { count: TE_trim.length } })}
				</span>
			</div>
			<hr className='border-[#1F2933]' />
			<div className='space-y-1.5'>
				<div className='text-[#E74C3C]'>
					{t('app.set_theory.trash_label')}
					<span className='text-[#8090A0]'> = (S012 ∪ (H ∩ ¬K)) ∩ ¬P ∩ ¬Prot</span>
				</div>
				<div className='text-[#5EAFC5]'>
					{t('app.set_theory.trade_label')}
					<span className='text-[#8090A0]'>
						{' '}
						= (S012 ∪ TE ∪ ((H − (H ∩ L)) ∩ ¬K)) ∩ ¬P ∩ ¬S4 ∩ ¬Prot ∩ ¬Traded
					</span>
				</div>
			</div>
			<div className='text-[#8090A0] text-[10.5px] leading-relaxed pt-2'>
				<span className='text-[#F5B82E]'>▲</span> {ruleParts[0]}
				<em>{autoMarker}</em>
				{ruleParts[1] || ''}
			</div>
		</div>
	);
}

function RawClausesPanel({
	trashClauses,
	tradeClauses,
	sortClauses,
	luckySortClauses,
	prestagedClauses,
	giftClauses,
	buddyCatchFilters,
	buddyCleanupFilters = [],
}) {
	const { t } = useTranslation();
	return (
		<div className='space-y-5 mono text-xs'>
			<div className='text-[#8090A0] leading-relaxed'>{t('app.clauses.intro')}</div>

			<ClauseList title={t('app.clauses.trash_title')} accent='#E74C3C' clauses={trashClauses} />
			<ClauseList title={t('app.clauses.trade_title')} accent='#5EAFC5' clauses={tradeClauses} />
			{sortClauses && sortClauses.length > 0 && (
				<ClauseList title={t('app.clauses.sort_title')} accent='#F5B82E' clauses={sortClauses} />
			)}
			{luckySortClauses && luckySortClauses.length > 0 && (
				<ClauseList title={t('app.clauses.lucky_sort_title')} accent='#F5B82E' clauses={luckySortClauses} />
			)}
			{prestagedClauses && prestagedClauses.length > 0 && (
				<ClauseList title={t('app.clauses.prestaged_title')} accent='#9B59B6' clauses={prestagedClauses} />
			)}
			{giftClauses && giftClauses.length > 0 && (
				<ClauseList title={t('app.clauses.gift_title')} accent='#27AE60' clauses={giftClauses} />
			)}
			{buddyCatchFilters &&
				buddyCatchFilters.length > 0 &&
				buddyCatchFilters.map((b) => (
					<ClauseList
						key={`catch:${b.prefix}`}
						title={t('app.buddy_catch.filter_label', { params: { name: b.buddyName } })}
						accent='#E67E22'
						clauses={b.clauses}
					/>
				))}
			{buddyCleanupFilters.map((b) => (
				<ClauseList
					key={`cleanup:${b.prefix}`}
					title={t('app.buddy_cleanup.filter_label', { params: { name: b.buddyName } })}
					accent='#8B98A5'
					clauses={b.clauses}
				/>
			))}
		</div>
	);
}

function ClauseList({ title, accent, clauses }) {
	const { t } = useTranslation();
	return (
		<div>
			<div className='mono text-[10.5px] uppercase tracking-wider mb-2' style={{ color: accent }}>
				{title} · {t('app.clauses.count_suffix', { params: { count: clauses.length } })}
			</div>
			<div className='border border-[#1F2933] rounded-sm divide-y divide-[#1F2933]'>
				{clauses.map((c, i) => (
					<div key={i} className='px-3 py-2 hover:bg-[#141A21] transition'>
						<div className='flex items-baseline gap-2'>
							<span className='text-[10px] text-[#8090A0] shrink-0'>{i + 1}.</span>
							<code className='text-[#E6EDF3] flex-1 break-all'>{c.clause}</code>
						</div>
						<div className='text-[10.5px] text-[#8090A0] mt-1 ml-5 leading-tight'>{c.why}</div>
					</div>
				))}
			</div>
		</div>
	);
}

function VerifyPanel({ trash, trade, hundos, outputLocale = 'de' }) {
	const { t } = useTranslation();
	// Raw 0-15 IVs (what the in-game appraisal screen shows). Bars and star
	// rating are DERIVED — see ivToBar/starFromIVs — so the tester can't
	// represent an impossible mon. Default 10/10/10 = 2/2/2 bars, 2★.
	const [m, setM] = useState({
		family: '',
		tags: '',
		ivAtk: 10,
		ivDef: 10,
		ivHp: 10,
		flags: {},
		types: [],
	});
	function setFlag(k, v) {
		setM({ ...m, flags: { ...m.flags, [k]: v } });
	}

	// Build mon for parser. Family expansion uses the multi-locale resolver so
	// the user can type a family in any language.
	const mon = useMemo(() => {
		const fam = m.family.trim().toLowerCase().replace(/^\+/, '');
		let families = fam ? [fam] : [];
		let dex = 0;
		if (fam) {
			const info = resolveSpeciesInfo(fam);
			if (info) {
				dex = info.dex;
				// Widen to the whole candy family. This used to widen only across the
				// 10 TRADE_EVO_FAMILIES, which left the hundo union clause
				// (`0*,1*,2*,+pikachu`) reporting a Raichu as safe even though the
				// real search matches it through `+pikachu`.
				families = [...new Set([...families, ...candyFamilyNames(fam, outputLocale)])];
			}
		}
		return {
			...m,
			// Free-text tag list, so `#Trade` / league / buddy-prefix clauses are
			// evaluated against something real instead of coming back unparseable.
			tags: m.tags
				.split(',')
				.map((s) => s.trim())
				.filter(Boolean),
			// Filter terms consume bars (0attack..4attack) and stars — both
			// derived from the raw IVs so they can never contradict each other.
			atk: ivToBar(m.ivAtk),
			def: ivToBar(m.ivDef),
			hp: ivToBar(m.ivHp),
			star: starFromIVs(m.ivAtk, m.ivDef, m.ivHp),
			families,
			// Derived from the typed species, never user-set: bare species literals
			// (`!Corasonn`, the Meltan/Melmetal trade carve-out) compare on dex first.
			dex,
			// Gigantamax-capable is physically a subset of Dynamax-capable, so a mon
			// marked Giga in the tester is implicitly Dyna too — otherwise the
			// verifier could represent an impossible giga-but-not-dyna state.
			flags: { ...m.flags, dynamaxCapable: m.flags.dynamaxCapable || m.flags.gigantamaxCapable },
			wp: 1500,
			ageDays: 5,
			distance: m.flags.farDistance ? 200 : 0,
			year: 2025,
		};
	}, [m, outputLocale]);

	const inTrash = useMemo(() => evalFilterDetailed(trash, mon, outputLocale), [trash, mon, outputLocale]);
	const inTrade = useMemo(() => evalFilterDetailed(trade, mon, outputLocale), [trade, mon, outputLocale]);
	// Keyed on the typed species alone, as a string. `mon` is rebuilt whenever any
	// field changes and hands back a fresh `families` array each time, so keying on
	// the array would re-resolve every hundo on every IV/flag/tag keystroke.
	const familyKey = mon.families[0] || '';
	const inH = useMemo(() => hundoFamilyMatch(hundos, familyKey), [hundos, familyKey]);

	const flagToggles = [
		['favorite', 'app.verify.flag_fav'],
		['tagged', 'app.verify.flag_tag'],
		['shiny', 'app.verify.flag_shiny'],
		['lucky', 'app.verify.flag_lucky'],
		['legendary', 'app.verify.flag_legend'],
		['mythical', 'app.verify.flag_myth'],
		['shadow', 'app.verify.flag_crypto'],
		['legacyMove', 'app.verify.flag_legacy'],
		['megaEvolved', 'app.verify.flag_mega'],
		['dynamaxCapable', 'app.verify.flag_dyna'],
		['gigantamaxCapable', 'app.verify.flag_giga'],
		['doubleMoved', 'app.verify.flag_double_move'],
		['xxl', 'app.verify.flag_xxl'],
		['xl', 'app.verify.flag_xl'],
		['xxs', 'app.verify.flag_xxs'],
		['leagueU', 'app.verify.flag_league_u'],
		['buddy', 'app.verify.flag_buddy'],
	];

	return (
		<div className='space-y-4'>
			<div className='grid grid-cols-2 md:grid-cols-4 gap-3'>
				<FieldText
					label={t('app.verify.field_family')}
					value={m.family}
					onChange={(v) => setM({ ...m, family: v })}
					placeholder={t('app.verify.placeholder_family')}
				/>
				<FieldText
					label={t('app.verify.field_tags')}
					value={m.tags}
					onChange={(v) => setM({ ...m, tags: v })}
					placeholder={t('app.verify.placeholder_tags')}
				/>
				<FieldNum
					label={t('app.verify.field_atk')}
					value={m.ivAtk}
					onChange={(v) => setM({ ...m, ivAtk: Math.max(0, Math.min(15, +v || 0)) })}
					min={0}
					max={15}
				/>
				<FieldNum
					label={t('app.verify.field_def')}
					value={m.ivDef}
					onChange={(v) => setM({ ...m, ivDef: Math.max(0, Math.min(15, +v || 0)) })}
					min={0}
					max={15}
				/>
				<FieldNum
					label={t('app.verify.field_hp')}
					value={m.ivHp}
					onChange={(v) => setM({ ...m, ivHp: Math.max(0, Math.min(15, +v || 0)) })}
					min={0}
					max={15}
				/>
				{/* Star + bars are read-only: PoGo derives them from the IVs, so the
				    tester does too (no impossible 4★-with-1/1/1 states). */}
				<div title={t('app.verify.star_derived_help')}>
					<label className='mono text-[10.5px] uppercase tracking-wider text-[#8090A0]'>
						{t('app.verify.field_star')}
					</label>
					<div className='mono text-xs w-full bg-[#0B0F14] border border-[#1F2933] px-2 py-1.5 rounded-sm text-[#E6EDF3] mt-1'>
						{mon.star}★ <span className='text-[#8090A0]'>· {mon.atk}/{mon.def}/{mon.hp}</span>
					</div>
				</div>
			</div>

			<div className='flex flex-wrap gap-1.5'>
				{flagToggles.map(([k, labelKey]) => (
					<button
						key={k}
						onClick={() => setFlag(k, !m.flags[k])}
						aria-pressed={!!m.flags[k]}
						className={`mono text-[11px] px-2 py-1 rounded-sm transition ${
							m.flags[k]
								? 'bg-[#5EAFC5] text-[#0F1419]'
								: 'bg-[#1F2933] text-[#8B98A5] hover:bg-[#2D3A47]'
						}`}
					>
						{t(labelKey)}
					</button>
				))}
			</div>

			<div className='grid grid-cols-2 gap-3 mt-2'>
				<ResultBox label={t('app.filter.trash_label')} result={inTrash} accent='#E74C3C' />
				<ResultBox label={t('app.filter.trade_label')} result={inTrade} accent='#5EAFC5' />
			</div>
			<div className='mono text-[11px] text-[#8090A0]'>
				{t('app.verify.family_in_h')}{' '}
				<span className={inH ? 'text-[#5EAFC5]' : 'text-[#8090A0]'}>
					{inH ? t('app.verify.yes') : t('app.verify.no')}
				</span>
				<span className='mx-2'>·</span>
				{t('app.verify.iv_class')} {classifyIV(mon.atk, mon.def, mon.hp, t)}
			</div>
		</div>
	);
}

// PoGo derives the appraisal star rating FROM the IVs — they are not
// independently settable in the game, so the verify tester must not allow
// impossible combinations (a 4★ with 1/1/1 bars). Raw per-stat IVs are 0-15;
// the search-syntax "bars" (0attack..4attack) bucket each stat, and the star
// rating buckets the total: 0-22 → 0★, 23-29 → 1★, 30-36 → 2★, 37-44 → 3★,
// 45 → 4★ (the hundo).
export const ivToBar = (iv) => (iv >= 15 ? 4 : iv >= 11 ? 3 : iv >= 6 ? 2 : iv >= 1 ? 1 : 0);
export function starFromIVs(atk, def, hp) {
	const total = atk + def + hp;
	return total === 45 ? 4 : total >= 37 ? 3 : total >= 30 ? 2 : total >= 23 ? 1 : 0;
}

function classifyIV(a, d, h, t) {
	const isP = a <= 1 && d >= 3 && h >= 3;
	const k1 = a === 4 && d === 4 && h >= 3;
	const k2 = a === 4 && d >= 3 && h === 4;
	const k3 = a >= 3 && d === 4 && h === 4;
	if (k1 || k2 || k3) return <span className='text-[#5EAFC5]'>{t('app.verify.k_keeper')}</span>;
	if (isP) return <span className='text-[#F5B82E]'>{t('app.verify.p_pvp')}</span>;
	return <span className='text-[#8090A0]'>{t('app.verify.neither')}</span>;
}

// Three states, because the evaluator has three answers. The amber "can't tell"
// is deliberately louder than the grey "hidden": a user reads this box seconds
// before a permanent mass transfer, so an honest "I don't know" has to be
// impossible to mistake for an all-clear.
const VERDICT_UNKNOWN_ACCENT = '#D9A441';
function ResultBox({ label, result, accent }) {
	const { t } = useTranslation();
	const verdict = result?.verdict ?? false;
	const unknown = result?.unknown || [];
	const isUnknown = verdict === null;
	const color = isUnknown ? VERDICT_UNKNOWN_ACCENT : verdict ? accent : '#8090A0';
	return (
		<div
			className='border rounded-sm p-3'
			style={{ borderColor: isUnknown || verdict ? color : '#1F2933' }}
			role={isUnknown ? 'alert' : undefined}
		>
			<div className='mono text-[11px] uppercase tracking-wider text-[#8090A0]'>{label}</div>
			<div className='mono text-lg font-bold mt-1' style={{ color }}>
				{isUnknown ? t('app.verify.unknown') : verdict ? t('app.verify.visible') : t('app.verify.hidden')}
			</div>
			{isUnknown && (
				<div className='mono text-[10.5px] mt-1 leading-snug' style={{ color: VERDICT_UNKNOWN_ACCENT }}>
					{t('app.verify.unknown_hint', { params: { terms: [...new Set(unknown)].join(', ') } })}
				</div>
			)}
		</div>
	);
}

// The label is a sibling rather than a wrapper, so it needs an explicit
// htmlFor/id pair to name the input — without one the accessible name falls
// back to the placeholder, which is example text, not the field's purpose (and
// vanishes once the user types). useId keeps the pair unique across the many
// instances of these fields on one screen.
function FieldText({ label, value, onChange, placeholder }) {
	const id = useId();
	return (
		<div>
			<label htmlFor={id} className='mono text-[10.5px] uppercase tracking-wider text-[#8090A0]'>{label}</label>
			<input
				id={id}
				type='text'
				value={value}
				onChange={(e) => onChange(e.target.value)}
				placeholder={placeholder}
				className='mono text-xs w-full bg-[#1F2933] border border-[#2D3A47] focus:border-[#5EAFC5] outline-hidden px-2 py-1.5 rounded-sm text-[#E6EDF3] placeholder:text-[#8090A0] mt-1'
			/>
		</div>
	);
}
function FieldNum({ label, value, onChange, min, max }) {
	const id = useId();
	return (
		<div>
			<label htmlFor={id} className='mono text-[10.5px] uppercase tracking-wider text-[#8090A0]'>{label}</label>
			<input
				id={id}
				type='number'
				value={value}
				onChange={(e) => onChange(e.target.value)}
				min={min}
				max={max}
				className='mono text-xs w-full bg-[#1F2933] border border-[#2D3A47] focus:border-[#5EAFC5] outline-hidden px-2 py-1.5 rounded-sm text-[#E6EDF3] mt-1'
			/>
		</div>
	);
}

// ─── PROTECTION TOGGLES ─────────────────────────────────────────────────────

// The protection toggles of the Catching settings, in the nine groups the
// "Toss or Keep?" deck (src/SwipeOnboarding.jsx) walks a new user through, so
// a setting sits where the cards taught them to expect it. Each row is
// [configKey, i18nBase, flags]: label and why resolve via t() at render time
// from `${i18nBase}.label` / `.why`, the group heading from
// `app.onboarding.swipe.group.<id>`. `expertOnly` rows are hidden in normal
// mode (their values still apply, see expertSettingsDiffering); every card in
// the deck's essentials set is a row normal mode shows, since the deck asks
// every user about it. `requireConfirmOff` arms a two-click confirm before a
// safety net goes off.
// This list is the one source of truth for the page, for the deck's group ids
// and for scripts/check-settings-groups.mjs (spec: "Settings groups").
export const SETTINGS_GROUPS = [
	{
		id: 'marked',
		rows: [
			['protectFavorites', 'app.protect.favorites'],
			['protectAnyTag', 'app.protect.any_tag'],
		],
	},
	{
		id: 'rare',
		rows: [
			['protectShinies', 'app.protect.shinies'],
			['protectLuckies', 'app.protect.luckies'],
			['protectLegendaries', 'app.protect.legendaries'],
			['protectMythicals', 'app.protect.mythicals'],
		],
	},
	{
		id: 'shadow',
		rows: [
			['protectShadows', 'app.protect.shadows'],
			['protectShadowThreeStar', 'app.protect.shadow_keep_three_star', { expertOnly: true }],
			['protectShadowAttack', 'app.protect.shadow_keep_attack', { expertOnly: true }],
			['protectShadowCheapPurify', 'app.protect.shadow_keep_cheap_purify', { expertOnly: true }],
			['protectShadowChargeTm', 'app.protect.shadow_keep_charge_tm', { expertOnly: true }],
			['protectShadowKeepers', 'app.protect.shadow_keep_keepers', { expertOnly: true }],
			['protectPurified', 'app.protect.purified'],
		],
	},
	{
		id: 'looks',
		rows: [
			['protectCostumes', 'app.protect.costumes'],
			['protectBackgrounds', 'app.protect.backgrounds'],
		],
	},
	{
		id: 'collection',
		rows: [
			['protectBabies', 'app.protect.babies'],
			['protectTradeEvos', 'app.protect.trade_evos'],
			['trashTradedRegionals', 'app.protect.trash_traded_regionals', { expertOnly: true }],
		],
	},
	{
		id: 'size',
		rows: [
			['protectXXL', 'app.protect.xxl'],
			['protectXL', 'app.protect.xl'],
			['protectXXS', 'app.protect.xxs'],
			['irrbisSizes', 'app.protect.irrbis_sizes', { expertOnly: true }],
		],
	},
	{
		id: 'iv',
		rows: [
			['protectFourStar', 'app.protect.four_star', { expertOnly: true, requireConfirmOff: true }],
			['protectNundos', 'app.protect.nundos', { expertOnly: true, requireConfirmOff: true }],
		],
	},
	{
		id: 'battle',
		rows: [
			['protectLegacyMoves', 'app.protect.legacy_moves', { expertOnly: true }],
			['protectSmeargleLegacy', 'app.protect.smeargle_legacy', { expertOnly: true }],
			['protectSmeargleMovesets', 'app.protect.smeargle_movesets', { expertOnly: true }],
			['protectDoubleMoved', 'app.protect.double_moved', { expertOnly: true }],
			['protectDynamax', 'app.protect.dynamax', { requireConfirmOff: true }],
			['protectGigantamax', 'app.protect.gigantamax', { expertOnly: true, requireConfirmOff: true }],
		],
	},
	{
		id: 'niche',
		rows: [
			['protectUltraBeasts', 'app.protect.ultra_beasts', { expertOnly: true }],
			['protectNewEvolutions', 'app.protect.new_evolutions', { expertOnly: true }],
			['protectBuddies', 'app.protect.buddies_protect', { expertOnly: true }],
			['protectLuckyEligible', 'app.protect.lucky_eligible', { expertOnly: true }],
		],
	},
];
export const PROTECTION_ROWS = SETTINGS_GROUPS.flatMap((g) => g.rows);

// Expert gating is visibility only: a toggle flipped in expert mode keeps
// shaping the strings after the user returns to normal mode, with its row
// hidden. These are the expert-only rows whose value differs from the
// default, so normal mode can say so and offer a reset.
export function expertSettingsDiffering(config) {
	if (!config) return [];
	return PROTECTION_ROWS.filter(([k, , extra]) => extra?.expertOnly && !!config[k] !== !!DEFAULT_CONFIG[k]).map(
		([k]) => k,
	);
}

// One heading style across the settings areas: a cyan section title (the
// style the carve-out, keeper and budget blocks already use) over grey group
// captions. The caption is a fieldset's legend, so a screen reader names the
// group with every checkbox in it and the regrouping is navigable, not just
// visible. Extra props (an id, tabIndex) reach the title so it can take focus.
function SettingsTitle({ children, ...rest }) {
	return (
		<h3 {...rest} className='mono text-xs uppercase tracking-widest text-[#5EAFC5] font-semibold mb-3'>
			{children}
		</h3>
	);
}
function SettingsCaption({ children }) {
	return <legend className='mono text-[10.5px] uppercase tracking-wider text-[#8090A0] pb-1'>{children}</legend>;
}

// Intelligent-PvP controls, rendered under the mode radio when that mode is
// active. Two audiences share it: a normal user gets the one-tap league packs
// and a live count (the mode is inert with an empty list, so hiding the packs
// entirely would make "Intelligent" silently mean "Strict"), while expert mode
// adds the full curated chip list, free-text adding, and both IV tiers.
function PvpMetaPanel({ config, set, expert, packs, newItem, setNewItem }) {
	const { t, outputLocale } = useTranslation();
	const items = config.pvpMetaSpecies || [];
	const metaTier = config.pvpMetaTier || 'loose';
	const baseTier = config.pvpBaseTier || 'strict';
	// Same rank order buildFilters uses to decide whether the carve-out is
	// redundant — surfaced here so the UI can say so instead of the user
	// wondering why the string did not move.
	const RANK = { none: 0, strict: 1, loose: 2 };
	const redundant = items.length > 0 && RANK[metaTier] <= RANK[baseTier];

	// What this list actually costs in the trash filter, computed the same way
	// buildFilters spends it: one `&!+<species>,<iv tier>` clause per entry,
	// rendered into the user's PoGo locale (German keywords are the long ones).
	// The panel is where the cost is INCURRED — a tap here is what pushes the
	// string over the in-game ceiling several screens away — so it is where the
	// price belongs. Zero while the carve-out is redundant, because then
	// buildFilters emits nothing at all.
	const kw = pogoKeywords(outputLocale);
	const ivTierLen = `2-4${kw.iv.atk},0-2${kw.iv.def},0-2${kw.iv.hp}`.length;
	const metaCost = redundant
		? 0
		: items.reduce((sum, sp) => sum + 4 + speciesForOutput(sp, outputLocale).length + ivTierLen, 0);
	const costly = metaCost >= PVP_META_COST_WARN;

	function addPack(pack) {
		set('pvpMetaSpecies', [...new Set([...items, ...pack.species])].sort());
	}
	function addTyped() {
		const tokens = splitSpeciesInput(newItem);
		if (tokens.length === 0) return;
		const next = new Set(items);
		const unresolved = [];
		for (const tok of tokens) {
			const r = resolveSpecies(tok);
			if (r) next.add(r);
			else unresolved.push(tok);
		}
		set('pvpMetaSpecies', [...next].sort());
		setNewItem(unresolved.length > 0 ? unresolved.join(', ') : '');
	}
	function removeOne(name) {
		set(
			'pvpMetaSpecies',
			items.filter((x) => x !== name),
		);
	}

	const tierSelect = (key, value, options) => (
		<label className='mono text-[11px] text-[#8B98A5] flex flex-col gap-1'>
			{t(`app.pvp.${key === 'pvpMetaTier' ? 'meta' : 'base'}_tier_label`)}
			<select
				value={value}
				onChange={(e) => set(key, e.target.value)}
				className='mono text-xs bg-[#1F2933] border border-[#2D3A47] focus:border-[#5EAFC5] outline-hidden px-2 py-1.5 rounded-sm text-[#E6EDF3]'
			>
				{options.map((o) => (
					<option key={o} value={o}>
						{t(`app.pvp.tier_${o}`)}
					</option>
				))}
			</select>
		</label>
	);

	return (
		<div className='mt-3 space-y-3 border border-[#1F2933] rounded-sm p-3 bg-[#0B0F14]'>
			{items.length === 0 && (
				<p className='mono text-[11px] text-[#D9A441] leading-snug'>{t('app.pvp.meta_empty_hint')}</p>
			)}
			{redundant && (
				<p className='mono text-[11px] text-[#D9A441] leading-snug'>
					{t('app.pvp.meta_redundant_hint')}
				</p>
			)}
			{metaCost > 0 && (
				<p
					className='mono text-[11px] leading-snug'
					style={{ color: costly ? '#D9A441' : '#5C6975' }}
				>
					{t(costly ? 'app.pvp.meta_cost_warn' : 'app.pvp.meta_cost', {
						params: {
							count: items.length,
							chars: metaCost.toLocaleString(),
							budget: SEARCH_CHAR_BUDGET.toLocaleString(),
						},
					})}
				</p>
			)}
			{expert ? (
				<>
					<div className='flex flex-wrap gap-3'>
						{tierSelect('pvpMetaTier', metaTier, ['loose', 'strict'])}
						{tierSelect('pvpBaseTier', baseTier, ['loose', 'strict', 'none'])}
					</div>
					<SpeciesListEditor
						items={items}
						newItem={newItem}
						setNewItem={setNewItem}
						addItem={addTyped}
						removeItem={removeOne}
						titleKey='app.pvp.meta_list'
						accent='#F5B82E'
						packs={packs}
						onAddPack={addPack}
					/>
				</>
			) : (
				<>
					<div className='mono text-[10.5px] uppercase tracking-wider text-[#8090A0]'>
						{t('app.pvp.meta_list.count', { params: { count: items.length } })}
					</div>
					<div className='flex flex-wrap gap-1.5 items-start'>
						<PackAddButtons packs={packs} items={items} onAddPack={addPack} accent='#F5B82E' />
						{items.length > 0 && (
							<button
								onClick={() => set('pvpMetaSpecies', [])}
								className='mono text-xs bg-[#1F2933] hover:bg-[#2D3A47] text-[#8B98A5] hover:text-[#E74C3C] px-2.5 py-1 rounded-sm transition'
							>
								{t('app.pvp.meta_clear')}
							</button>
						)}
					</div>
					<p className='mono text-[10.5px] text-[#5C6975] leading-snug'>
						{t('app.pvp.meta_expert_hint')}
					</p>
				</>
			)}
		</div>
	);
}

function ConfigPanel({
	config,
	setConfig,
	homeLocals = [],
	homeLocalTypeChecks = [],
	friendCollectTargets = [],
	friendCollectSuggestions = [],
	pvpMetaPacks = [],
	onRunCards = null,
	sections = null,
	friendCollectInitiallyOpen = false,
}) {
	const { t, outputLocale } = useTranslation();
	const announce = useAnnounce();
	// "Lass Freunde für dich sammeln": collapsed in the wizard, where the target
	// lists would push everything else down; open in the Trade settings, where
	// it leads the page and is what people come there for.
	const [showFriendCollect, setShowFriendCollect] = useState(friendCollectInitiallyOpen);
	// Free-text species input for the intelligent-PvP list (expert only) — the
	// raw string lives here so unresolved tokens survive a failed add, same as
	// the other SpeciesListEditor call sites in App.
	const [newPvpMeta, setNewPvpMeta] = useState('');
	function set(k, v) {
		setConfig({ ...config, [k]: v });
	}
	function setGroup(groupKey, partial) {
		const groups = { ...(config.regionalGroups || {}) };
		groups[groupKey] = { ...groups[groupKey], ...partial };
		set('regionalGroups', groups);
	}

	const expert = !!config.expertMode;
	// The workshop renders this panel whole in wizard step 2, and in parts in
	// each filter area's settings (`sections` lists the parts; null = all).
	const show = (key) => !sections || sections.includes(key);

	// Normal mode hides the expert-only rows but their values still apply:
	// say how many differ from the defaults and offer a two-click reset
	// (armed for 3 s, like a ToggleRow's confirm). The reset routes through
	// the same setter as a toggle, so a protection coming back on also brings
	// its Sorting pile back.
	const differing = expertSettingsDiffering(config);
	const protectionsTitleId = useId();
	const [resetArmed, setResetArmed] = useState(false);
	useEffect(() => {
		if (!resetArmed) return;
		const timer = setTimeout(() => setResetArmed(false), 3000);
		return () => clearTimeout(timer);
	}, [resetArmed]);
	function resetExpertSettings() {
		if (!resetArmed) {
			setResetArmed(true);
			announce(`${t('app.protect.expert_diff.reset')} — ${t('app.protect.confirm_off')}`, { assertive: true });
			return;
		}
		setResetArmed(false);
		setConfig({ ...config, ...Object.fromEntries(differing.map((k) => [k, DEFAULT_CONFIG[k]])) });
		// The write empties `differing`, which unmounts the note and the button
		// that had focus: say what happened and land focus on the section title.
		announce(t('app.protect.expert_diff.done'));
		requestAnimationFrame(() => document.getElementById(protectionsTitleId)?.focus());
	}

	return (
		<div className='space-y-6'>
			{show('locals') && (
				<>
					{/* Home-locals banner */}
					{homeLocals.length > 0 &&
						(() => {
							// Find all collector lists across all groups, intersect with homeLocals
							const allCollectors = Object.values(REGIONAL_GROUPS).flatMap((g) => g.collectors);
							const autoRemoved = homeLocals.filter((l) => allCollectors.includes(l));
							const removedNames =
								autoRemoved.length > 0 ? autoRemoved.join(', ') : t('app.protect.home_locals.none');
							return (
								<div className='border border-[#27AE60]/40 bg-[#27AE60]/5 rounded-sm p-3 mono text-xs'>
									<div className='flex items-baseline gap-2'>
										<span className='text-[#27AE60]'>⌂</span>
										<div className='flex-1'>
											<div className='text-[#E6EDF3]'>
												{t('app.protect.home_locals.title_prefix')}{' '}
												<span className='text-[#27AE60]'>{removedNames}</span>
											</div>
											<div className='text-[10.5px] text-[#8090A0] mt-1'>
												{t('app.protect.home_locals.note')}
											</div>
										</div>
									</div>
								</div>
							);
						})()}
				</>
			)}

			{show('cards') && onRunCards && (
				<>
					{/* TOSS OR KEEP? — the swipe deck, runnable again; it replaced the presets */}
					<div className='flex items-center justify-between gap-3 border border-[#2D3A47] rounded-sm p-3'>
						<div>
							<div className='mono text-sm text-[#E6EDF3]'>{t('app.protect.cards.label')}</div>
							<div className='mono text-[11px] text-[#8090A0] mt-0.5'>{t('app.protect.cards.help')}</div>
						</div>
						<button
							type='button'
							onClick={onRunCards}
							className='mono text-xs shrink-0 px-3 py-1.5 rounded-sm transition bg-[#1F2933] text-[#E6EDF3] hover:bg-[#2D3A47]'
						>
							{t('app.protect.cards.button')}
						</button>
					</div>

					<hr className='border-[#1F2933]' />
				</>
			)}

			{show('pvp') && (
				<>
					{/* PvP MODE */}
					<div>
						<SettingsTitle>{t('app.pvp.section_title')}</SettingsTitle>
						{/* Mutually exclusive, so radio semantics rather than aria-pressed:
						    the selection was conveyed by cyan fill alone, which told a screen
						    reader neither which option was active nor that these three belong
						    to one choice. */}
						<div className='flex flex-wrap gap-1.5' role='radiogroup' aria-label={t('app.pvp.section_title')}>
							{[
								['loose', 'app.pvp.loose_label', 'app.pvp.loose_desc'],
								['intelligent', 'app.pvp.intelligent_label', 'app.pvp.intelligent_desc'],
								['strict', 'app.pvp.strict_label', 'app.pvp.strict_desc'],
								['none', 'app.pvp.none_label', 'app.pvp.none_desc'],
							].map(([m, labelKey, descKey]) => (
								<button
									key={m}
									onClick={() => set('pvpMode', m)}
									role='radio'
									aria-checked={config.pvpMode === m}
									title={t(descKey)}
									className={`mono text-xs px-3 py-1.5 rounded-sm transition ${
										config.pvpMode === m
											? 'bg-[#5EAFC5] text-[#0F1419]'
											: 'bg-[#1F2933] text-[#8B98A5] hover:bg-[#2D3A47]'
									}`}
								>
									{t(labelKey)}
								</button>
							))}
						</div>
						<p className='mono text-[11px] text-[#8B98A5] mt-2 leading-snug'>
							{t(`app.pvp.help_${config.pvpMode}`)}
						</p>
						{config.pvpMode === 'intelligent' && (
							<PvpMetaPanel
								config={config}
								set={set}
								expert={expert}
								packs={pvpMetaPacks}
								newItem={newPvpMeta}
								setNewItem={setNewPvpMeta}
							/>
						)}
					</div>

					<hr className='border-[#1F2933]' />
				</>
			)}

			{show('protections') && (
				<>
					{/* PROTECTIONS — the toggles in the deck's nine groups (SETTINGS_GROUPS) */}
					<div>
						<SettingsTitle id={protectionsTitleId} tabIndex={-1}>
							{t('app.protect.section_title')}
						</SettingsTitle>
						{!expert && differing.length > 0 && (
							<div className='border border-[#F5B82E]/40 bg-[#F5B82E]/5 rounded-sm p-3 mono text-[10.5px] mb-3 leading-tight text-[#E6EDF3] flex items-center justify-between gap-3 flex-wrap'>
								<span>{t('app.protect.expert_diff.note', { params: { count: differing.length } })}</span>
								<button
									type='button'
									onClick={resetExpertSettings}
									className={`mono text-xs shrink-0 px-3 py-1.5 rounded-sm transition ${
										resetArmed ? 'bg-[#E74C3C] text-white' : 'bg-[#1F2933] text-[#E6EDF3] hover:bg-[#2D3A47]'
									}`}
								>
									{resetArmed ? t('app.protect.confirm_off') : t('app.protect.expert_diff.reset')}
								</button>
							</div>
						)}
						<div className='space-y-4'>
							{SETTINGS_GROUPS.map((group) => {
								const rows = group.rows.filter(([, , extra]) => expert || !extra?.expertOnly);
								if (rows.length === 0) return null;
								return (
									<fieldset key={group.id} className='min-w-0'>
										<SettingsCaption>{t(`app.onboarding.swipe.group.${group.id}`)}</SettingsCaption>
										<div className='grid grid-cols-1 md:grid-cols-2 gap-1'>
											{rows.map(([k, keyBase, extra]) => {
												const { expertOnly: _eo, ...rowExtra } = extra || {};
												return (
													<ToggleRow
														key={k}
														k={k}
														label={t(`${keyBase}.label`)}
														why={t(`${keyBase}.why`)}
														expertBadge={!!extra?.expertOnly}
														checked={!!config[k]}
														onChange={(v) => set(k, v)}
														inert={SHADOW_GRADIENT_KEYS.includes(k) && !!config.protectShadows}
														{...rowExtra}
													/>
												);
											})}
										</div>
										{group.id === 'shadow' && !config.protectShadows && (
											<div className='border border-[#F5B82E]/40 bg-[#F5B82E]/5 rounded-sm p-3 mono text-[10.5px] mt-2 leading-tight text-[#E6EDF3]'>
												{t('app.protect.shadows_off_note')}
											</div>
										)}
										{group.id === 'battle' && !config.protectDynamax && config.protectGigantamax && (
											<div className='border border-[#F5B82E]/40 bg-[#F5B82E]/5 rounded-sm p-3 mono text-[10.5px] mt-2 leading-tight text-[#E6EDF3]'>
												{t('app.protect.dynamax_off_note')}
											</div>
										)}
										{/* The charged-move list the Smeargle moveset row reads, next to
										    its row (expert, like the row). The wizard's have step mounts
										    the same editor under its own heading. */}
										{group.id === 'battle' && expert && (
											<div className='mt-3'>
												<SmeargleMovesetEditor config={config} setConfig={setConfig} />
											</div>
										)}
									</fieldset>
								);
							})}
						</div>
					</div>
				</>
			)}

			{show('raid') && (
				<>
					{/* RAID FILTERS (expert) — narrows per-boss counter filters */}
					{expert && (
						<div>
							<SettingsTitle>{t('app.raids.section_title')}</SettingsTitle>
							<label className='flex items-start gap-2 cursor-pointer mono text-xs'>
								<input
									type='checkbox'
									checked={!!config.raidRequireSecondMove}
									onChange={(e) => set('raidRequireSecondMove', e.target.checked)}
									className='mt-0.5'
								/>
								<div>
									<span className='text-[#E6EDF3]'>{t('app.protect.raid_require_second_move.label')}</span>
									<p className='text-[#8B98A5] mt-0.5'>{t('app.protect.raid_require_second_move.help')}</p>
								</div>
							</label>
						</div>
					)}
				</>
			)}

			{show('rocket') && (
				<>
					{/* TEAM ROCKET — counter filter options (visible in normal mode) */}
					<div>
						<SettingsTitle>{t('app.collapsible.aux_section_team_rocket')}</SettingsTitle>
						<label className='flex items-start gap-2 cursor-pointer mono text-xs'>
							<input
								type='checkbox'
								checked={config.rocketLenientCounters !== false}
								onChange={(e) => set('rocketLenientCounters', e.target.checked)}
								className='mt-0.5'
							/>
							<div>
								<span className='text-[#E6EDF3]'>{t('app.protect.rocket_lenient_counters.label')}</span>
								<p className='text-[#8B98A5] mt-0.5'>{t('app.protect.rocket_lenient_counters.help')}</p>
							</div>
						</label>
					</div>

					<hr className='border-[#1F2933]' />
				</>
			)}

			{show('regional') && (
				<>
					{/* REGIONAL GROUPS */}
					<div>
						<SettingsTitle>{t('app.protect.regional_section_title')}</SettingsTitle>
						<div className='space-y-2'>
							{Object.entries(REGIONAL_GROUPS).map(([key, group]) => (
								<RegionalGroupEditor
									key={key}
									groupKey={key}
									group={group}
									state={
										config.regionalGroups?.[key] || {
											enabled: true,
											typeChecksEnabled: null,
											collectorsEnabled: null,
										}
									}
									setGroup={(partial) => setGroup(key, partial)}
									homeLocals={homeLocals}
									homeLocalTypeChecks={homeLocalTypeChecks}
								/>
							))}
						</div>
					</div>

					<hr className='border-[#1F2933]' />
				</>
			)}

			{show('buddyEvents') && (
				<>
					{/* BUDDY EVENTS — only shows if buddies are configured */}
					{(config.buddies || []).filter((b) => b.active !== false).length > 0 && (
						<>
							<BuddyEventsEditor
								buddies={(config.buddies || []).filter((b) => b.active !== false)}
								expertMode={!!config.expertMode}
								onUpdateBuddy={(id, partial) => {
									const all = config.buddies || [];
									set(
										'buddies',
										all.map((b) => (b.id === id ? { ...b, ...partial } : b)),
									);
								}}
							/>
							<hr className='border-[#1F2933]' />
						</>
					)}
				</>
			)}

			{show('friendCollect') && (
				<>
					{/* FRIEND COLLECT — "have friends collect for me": the mirror image of
				    the buddy wish-species above (what YOU collect for THEM). Curates
				    config.friendCollectSpecies; the resulting filter string renders as
				    a top-level box in step 4. Collapsible — the pack + target lists
				    get long. */}
					<Collapsible
						icon={Handshake}
						label={`${t('app.filter.friend_collect_section')} · ${friendCollectTargets.length}`}
						open={showFriendCollect}
						onToggle={() => setShowFriendCollect((s) => !s)}
					>
						<div className='space-y-4'>
							<p className='mono text-xs text-[#8B98A5] leading-relaxed'>
								{t('app.filter.friend_collect_intro')}
							</p>
							<FriendCollectEditor
								list={config.friendCollectSpecies || []}
								onChange={(next) => set('friendCollectSpecies', next)}
								mode={['hundo', 'both'].includes(config.friendCollectMode) ? config.friendCollectMode : 'lucky'}
								onModeChange={(m) => set('friendCollectMode', m)}
								guaranteedOnly={!!config.friendCollectGuaranteedOnly}
								onGuaranteedChange={(v) => set('friendCollectGuaranteedOnly', v)}
								autoNew={config.friendCollectAutoNew !== false}
								onAutoNewChange={(v) =>
									// Switching on starts counting from the newest release in the
									// snapshot, so an off-and-on never back-fills the releases
									// that came out while it was off.
									setConfig({
										...config,
										friendCollectAutoNew: v,
										friendCollectAutoNewSeen: v ? latestReleaseStamp(SPECIES_META.releasedSince) : null,
									})
								}
								targets={friendCollectTargets}
								suggestions={friendCollectSuggestions}
								forced={config.friendCollectForced || []}
								onForcedChange={(next) => set('friendCollectForced', next)}
								genders={config.friendCollectGenders || {}}
								onGendersChange={(next) => set('friendCollectGenders', next)}
								dropForms={config.friendCollectDropForms || {}}
								onDropFormsChange={(next) => set('friendCollectDropForms', next)}
								dropSlots={config.friendCollectDropSlots || {}}
								onDropSlotsChange={(next) => set('friendCollectDropSlots', next)}
							/>
						</div>
					</Collapsible>

					<hr className='border-[#1F2933]' />
				</>
			)}

			{show('collectibles') && (
				<>
					{/* CUSTOM COLLECTIBLES */}
					<CustomCollectiblesEditor
						list={config.customCollectibles || []}
						onChange={(list) => set('customCollectibles', list)}
					/>

					{expert && <hr className='border-[#1F2933]' />}
				</>
			)}

			{show('tradeEvo') && (
				<>
					{/* TRADE-EVO FAMILIES (expert) — fine-tune which families are protected */}
					{expert && (
						<div>
							<SettingsTitle>{t('app.protect.te_section_title')}</SettingsTitle>
							<div className='flex flex-wrap gap-1.5'>
								{Object.keys(TRADE_EVO_FAMILIES).map((b) => {
									const on = (config.enabledTradeEvos || []).includes(b);
									return (
										<button
											key={b}
											onClick={() =>
												set(
													'enabledTradeEvos',
													on
														? (config.enabledTradeEvos || []).filter((x) => x !== b)
														: [...(config.enabledTradeEvos || []), b],
												)
											}
											aria-pressed={on}
											title={t('app.protect.te_button_title', {
												params: { name: teDisplay(b, outputLocale) },
											})}
											className={`mono text-xs px-2.5 py-1 rounded-sm transition ${
												on
													? 'bg-[#5EAFC5] text-[#0F1419]'
													: 'bg-[#1F2933] text-[#8090A0] hover:bg-[#2D3A47]'
											}`}
										>
											+{teDisplay(b, outputLocale)}
										</button>
									);
								})}
							</div>
						</div>
					)}
				</>
			)}
		</div>
	);
}

// `inert` dims a row whose value has no effect right now (the shadow gradient
// while the blanket shadow toggle is on). It stays operable: the value applies
// the moment the toggle above goes off.
function ToggleRow({ k, label, why, checked, onChange, expertBadge, requireConfirmOff, inert = false }) {
	const { t } = useTranslation();
	const announce = useAnnounce();
	// For dangerous toggles (e.g. "always protect 4★"), turning them OFF requires
	// a two-click confirmation. Turning them back ON is unrestricted.
	const [armed, setArmed] = useState(false);
	useEffect(() => {
		if (!armed) return;
		const timer = setTimeout(() => setArmed(false), 3000);
		return () => clearTimeout(timer);
	}, [armed]);

	function handleChange(e) {
		const newValue = e.target.checked;
		if (requireConfirmOff && checked && !newValue) {
			// Trying to turn OFF a dangerous toggle
			if (!armed) {
				setArmed(true);
				// The checkbox stays visually ON and a red "really?" appears beside it.
				// Without this a screen-reader user hears the checkbox refuse to change
				// and gets no reason why. Name the protection so the confirm has a
				// subject, and interrupt — this guards turning a safety net OFF.
				announce(`${label} — ${t('app.protect.confirm_off')}`, { assertive: true });
				// Don't fire change yet — keep checkbox on
				e.preventDefault?.();
				return;
			}
			// Second click within timeout — actually disable
			setArmed(false);
			onChange(false);
			return;
		}
		setArmed(false);
		onChange(newValue);
	}

	return (
		<label
			className={`mono text-xs flex items-start gap-2 cursor-pointer rounded-sm px-2 py-1.5 transition ${
				armed ? 'bg-[#E74C3C]/15 border border-[#E74C3C]/40' : 'hover:bg-[#141A21] border border-transparent'
			}${inert ? ' opacity-60' : ''}`}
			title={why}
		>
			<input type='checkbox' checked={!!checked} onChange={handleChange} className='accent-[#E74C3C] mt-0.5' />
			<div className='flex-1'>
				<div className='flex items-baseline gap-1.5 flex-wrap'>
					<span className='text-[#E6EDF3]'>{label}</span>
					{expertBadge && <span className='text-[9px] text-[#F5B82E]'>{t('app.protect.expert_badge')}</span>}
					{armed && (
						<span className='text-[10px] text-[#FF6B5B] font-semibold'>{t('app.protect.confirm_off')}</span>
					)}
				</div>
				<div className='text-[10px] text-[#8090A0] leading-tight'>{why}</div>
			</div>
		</label>
	);
}

function RegionalGroupEditor({
	groupKey,
	group,
	state,
	setGroup,
	homeLocals = [],
	homeLocalTypeChecks = [],
}) {
	const { t } = useTranslation();
	const groupPanelId = useId();
	const [expanded, setExpanded] = useState(false);
	const allTC = group.typeChecks.map((tc) => tc.species);
	const allCol = group.collectors;
	const tcEnabled = state.typeChecksEnabled === null ? allTC : state.typeChecksEnabled;
	const colEnabled = state.collectorsEnabled === null ? allCol : state.collectorsEnabled;
	// Auto-drops are excluded from the counter so the displayed "X/Y aktiv"
	// matches the actual filter output. One mechanism, mirroring buildFilters:
	//   home — this species spawns locally (species string for collectors,
	//          {species,type} pair for typeChecks — same species with different
	//          types, e.g. Paldean Tauros Combat vs Blaze, is the wrong
	//          granularity for the pair check)
	// Hundo ownership deliberately does NOT drop a chip: regional protection
	// wins over the hundo carve-out, and unchecking here is the manual opt-out
	// (see the no-hundo-carve-out comments in the buildFilters regional loop).
	const homeSet = new Set(homeLocals);
	const tcLocalSet = new Set(homeLocalTypeChecks.map((l) => `${l.species}|${l.type}`));
	const tcDropReason = (tc) =>
		homeSet.has(tc.species) || tcLocalSet.has(`${tc.species}|${tc.type}`) ? 'home' : null;
	const colDropReason = (sp) => (homeSet.has(sp) ? 'home' : null);
	const tcEntriesEnabled = group.typeChecks.filter((tc) => tcEnabled.includes(tc.species));
	const droppedByHome =
		tcEntriesEnabled.filter((tc) => tcDropReason(tc) === 'home').length +
		colEnabled.filter((sp) => colDropReason(sp) === 'home').length;
	const totalEffective =
		group.typeChecks.filter((tc) => !tcDropReason(tc)).length + allCol.filter((sp) => !colDropReason(sp)).length;
	const enabledCount = state.enabled
		? tcEntriesEnabled.filter((tc) => !tcDropReason(tc)).length +
			colEnabled.filter((sp) => !colDropReason(sp)).length
		: 0;

	function toggleTC(species) {
		const cur = tcEnabled;
		const next = cur.includes(species) ? cur.filter((s) => s !== species) : [...cur, species];
		setGroup({ typeChecksEnabled: next.length === allTC.length ? null : next });
	}
	function toggleCol(species) {
		const cur = colEnabled;
		const next = cur.includes(species) ? cur.filter((s) => s !== species) : [...cur, species];
		setGroup({ collectorsEnabled: next.length === allCol.length ? null : next });
	}
	function selectAll() {
		setGroup({ enabled: true, typeChecksEnabled: null, collectorsEnabled: null });
	}
	function selectRecommended() {
		const recommended = recommendedTypeCheckSpecies(group);
		const typeChecksEnabled = recommended.length === allTC.length ? null : recommended;
		setGroup({ enabled: true, typeChecksEnabled, collectorsEnabled: null });
	}
	function selectNone() {
		setGroup({ typeChecksEnabled: [], collectorsEnabled: [] });
	}
	const hasTiers = group.typeChecks.some((tc) => tc.tier === 'C');

	return (
		<div
			className={`border rounded-sm transition ${state.enabled ? 'border-[#2D3A47]' : 'border-[#1F2933] opacity-60'}`}
		>
			<div className='flex items-center gap-3 px-3 py-2'>
				<input
					type='checkbox'
					checked={!!state.enabled}
					onChange={(e) => setGroup({ enabled: e.target.checked })}
					aria-label={t('app.a11y.regional_group_enable', { params: { group: t(group.labelKey) } })}
					className='accent-[#E74C3C]'
				/>
				<button
					onClick={() => setExpanded((x) => !x)}
					aria-expanded={expanded}
					aria-controls={groupPanelId}
					className='flex-1 text-left flex items-center gap-2'
				>
					{expanded ? (
						<ChevronDown size={12} className='text-[#5EAFC5]' />
					) : (
						<ChevronRight size={12} className='text-[#8090A0]' />
					)}
					<span className='mono text-sm text-[#E6EDF3]'>{t(group.labelKey)}</span>
					<span className='mono text-[10px] text-[#8090A0]'>
						{state.enabled
							? t('app.regional_editor.active_count', {
									params: { count: enabledCount, total: totalEffective },
								})
							: t('app.regional_editor.disabled')}
						{droppedByHome > 0 && state.enabled && (
							<span className='text-[#27AE60] ml-1'>
								{t('app.regional_editor.home_extra', { params: { count: droppedByHome } })}
							</span>
						)}
					</span>
				</button>
			</div>
			{expanded && (
				<div id={groupPanelId} className='px-3 pb-3 pt-1 space-y-2 border-t border-[#1F2933]'>
					<div className='mono text-[11px] text-[#8090A0] mb-1'>{t(group.descriptionKey)}</div>
					<div className='flex gap-2'>
						<button
							onClick={selectAll}
							className='mono text-[10px] text-[#5EAFC5] hover:text-[#7FCFE5] transition'
						>
							{t('app.regional_editor.select_all')}
						</button>
						{hasTiers && (
							<>
								<span className='text-[#8090A0]'>·</span>
								<button
									onClick={selectRecommended}
									title={t('app.regional_editor.select_recommended_title')}
									className='mono text-[10px] text-[#F5B82E] hover:text-[#F8C95B] transition'
								>
									{t('app.regional_editor.select_recommended')}
								</button>
							</>
						)}
						<span className='text-[#8090A0]'>·</span>
						<button
							onClick={selectNone}
							className='mono text-[10px] text-[#8090A0] hover:text-[#E74C3C] transition'
						>
							{t('app.regional_editor.select_none')}
						</button>
					</div>
					{group.typeChecks.length > 0 && (
						<div>
							<div className='mono text-[10.5px] uppercase tracking-wider text-[#8090A0] mb-1'>
								{t('app.regional_editor.type_check_label')}
							</div>
							<div className='flex flex-wrap gap-1'>
								{group.typeChecks.map((tc) => {
									const on = tcEnabled.includes(tc.species);
									const dropReason = tcDropReason(tc);
									const isHomeLocal = dropReason === 'home';
									const tierBadge = tc.tier === 'S' ? '★' : tc.tier === 'C' ? '·' : null;
									const tierColor =
										tc.tier === 'S'
											? 'text-[#F5B82E]'
											: tc.tier === 'C'
												? 'text-[#8090A0]'
												: 'text-[#5EAFC5]';
									return (
										<button
											key={`${tc.species}_${tc.type}`}
											onClick={() => toggleTC(tc.species)}
											aria-pressed={on && !dropReason}
											title={isHomeLocal ? t('app.regional_editor.home_local_title') : t(tc.noteKey)}
											disabled={!state.enabled || !!dropReason}
											className={`mono text-[11px] px-2 py-0.5 rounded-sm transition ${
												isHomeLocal
													? 'bg-[#27AE60]/10 text-[#27AE60] border border-[#27AE60]/30 line-through opacity-60'
													: on
														? 'bg-[#5EAFC5]/20 text-[#5EAFC5] border border-[#5EAFC5]/40'
														: 'bg-[#1F2933] text-[#8090A0] border border-transparent hover:bg-[#2D3A47]'
											}`}
										>
											{isHomeLocal && <span className='not-italic no-underline mr-0.5'>⌂</span>}
											{tierBadge && !dropReason && (
												<span className={`${tierColor} mr-0.5`}>{tierBadge}</span>
											)}
											{tc.species} <span className='opacity-70'>/ !{tc.type}</span>
										</button>
									);
								})}
							</div>
						</div>
					)}
					{group.collectors.length > 0 && (
						<div>
							<div className='mono text-[10.5px] uppercase tracking-wider text-[#8090A0] mb-1'>
								{t('app.regional_editor.collectors_label')}
							</div>
							<div className='flex flex-wrap gap-1'>
								{group.collectors.map((sp) => {
									const on = colEnabled.includes(sp);
									const dropReason = colDropReason(sp);
									const isHomeLocal = dropReason === 'home';
									// Home-dropped chips (via effectiveConfig) are removed regardless
									// of `on`, so render them as "off" visually with a ⌂ marker.
									const effectivelyOn = on && !dropReason;
									const noteKey = group.collectorNotes?.[sp];
									return (
										<button
											key={sp}
											onClick={() => toggleCol(sp)}
											aria-pressed={effectivelyOn}
											disabled={!state.enabled || !!dropReason}
											title={
												isHomeLocal
													? t('app.regional_editor.home_local_title')
													: noteKey
														? t(noteKey)
														: undefined
											}
											className={`mono text-[11px] px-2 py-0.5 rounded-sm transition ${
												effectivelyOn
													? 'bg-[#F5B82E]/20 text-[#F5B82E] border border-[#F5B82E]/40'
													: isHomeLocal
														? 'bg-[#27AE60]/10 text-[#27AE60] border border-[#27AE60]/30 line-through opacity-60'
														: 'bg-[#1F2933] text-[#8090A0] border border-transparent hover:bg-[#2D3A47]'
											}`}
										>
											{isHomeLocal && <span className='not-italic no-underline mr-0.5'>⌂</span>}
											{sp}
											{noteKey && !dropReason && (
												<span
													className='not-italic no-underline ml-1 opacity-60'
													aria-hidden='true'
												>
													ⓘ
												</span>
											)}
										</button>
									);
								})}
							</div>
						</div>
					)}
				</div>
			)}
		</div>
	);
}

function RegionalMap({
	lastPin,
	setLastPin,
	bazaarTags,
	setBazaarTags,
	homeLocation,
	setHomeLocation,
	homeLocals,
	tradeTagName = 'Trade',
}) {
	const { t } = useTranslation();
	const announce = useAnnounce();
	const [worldData, setWorldData] = useState(null);
	const [loadStatus, setLoadStatus] = useState('loading'); // loading | ready | error

	useEffect(() => {
		const urls = [
			'https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json',
			'https://unpkg.com/world-atlas@2/countries-110m.json',
		];
		(async () => {
			for (const url of urls) {
				try {
					const r = await fetch(url);
					if (!r.ok) continue;
					const topo = await r.json();
					const geo = decodeTopo(topo, 'countries');
					setWorldData(geo);
					setLoadStatus('ready');
					return;
				} catch {}
			}
			setLoadStatus('error');
		})();
	}, []);

	// d3 equirectangular projection
	const projection = useMemo(
		() =>
			d3
				.geoEquirectangular()
				.scale(VIEW_W / (2 * Math.PI))
				.translate([VIEW_W / 2, VIEW_H / 2 + 20]),
		[],
	);
	const pathGen = useMemo(() => d3.geoPath(projection), [projection]);

	const tropicN = projection([0, 26])[1];
	const tropicS = projection([0, -26])[1];
	const equator = projection([0, 0])[1];
	const meridian = projection([0, 0])[0];

	// SVG ref for click coord conversion
	const svgRef = useRef(null);
	// Hover preview pin — separate from lastPin (the locked one).
	// Updates continuously while mouse moves; cleared when mouse leaves the map.
	const [hoverPin, setHoverPin] = useState(null);

	function clientToLonLat(clientX, clientY) {
		const svg = svgRef.current;
		if (!svg) return null;
		const pt = svg.createSVGPoint();
		pt.x = clientX;
		pt.y = clientY;
		const ctm = svg.getScreenCTM();
		if (!ctm) return null;
		const svgPt = pt.matrixTransform(ctm.inverse());
		return projection.invert([svgPt.x, svgPt.y]);
	}

	function handleMapMove(e) {
		if (loadStatus !== 'ready') return;
		const lonLat = clientToLonLat(e.clientX, e.clientY);
		if (lonLat) setHoverPin(lonLat);
	}
	function handleMapLeave() {
		setHoverPin(null);
	}
	function handleMapClick(e) {
		if (loadStatus !== 'ready') return;
		const lonLat = clientToLonLat(e.clientX, e.clientY);
		if (lonLat) setLastPin(lonLat);
	}

	// ── Keyboard path to the pin ──────────────────────────────────────────
	// Clicking the svg was the ONLY way to reach setLastPin, and setHomeLocation
	// is only offered once a pin exists — so without a pointer, step 1 could not
	// be completed at all, and with it every home-local trim, the hemisphere and
	// season inference, and the Coiffwaff travel tips silently never engaged.
	const coordId = useId();
	const [latInput, setLatInput] = useState('');
	const [lonInput, setLonInput] = useState('');
	const [coordError, setCoordError] = useState('');

	// Keep the fields showing wherever the pin actually is, however it got set,
	// so the two input paths never disagree.
	useEffect(() => {
		if (!lastPin) return;
		setLonInput(String(Math.round(lastPin[0] * 1000) / 1000));
		setLatInput(String(Math.round(lastPin[1] * 1000) / 1000));
	}, [lastPin]);

	function submitCoords(e) {
		e.preventDefault();
		const latRaw = latInput.trim().replace(',', '.');
		const lonRaw = lonInput.trim().replace(',', '.');
		// Number('') is 0, so an empty field would otherwise pin 0°,0° — the
		// Atlantic — instead of reporting that nothing was entered.
		if (latRaw === '' || lonRaw === '') {
			setCoordError(t('app.map.coord_error'));
			return;
		}
		const lat = Number(latRaw);
		const lon = Number(lonRaw);
		if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
			setCoordError(t('app.map.coord_error'));
			return;
		}
		setCoordError('');
		setLastPin([lon, lat]);
	}

	// Region jump: drop the pin at the region's centroid. Sorted by localized
	// label so the list is navigable by type-ahead in a native select.
	const regionOptions = useMemo(
		() =>
			POGO_REGIONS.filter((r) => r.geometry?.type === 'Polygon' || r.geometry?.type === 'MultiPolygon')
				.map((r) => ({ name: r.name, centroid: d3.geoCentroid(r.geometry) }))
				.filter((r) => Number.isFinite(r.centroid?.[0]) && Number.isFinite(r.centroid?.[1]))
				.sort((a, b) => a.name.localeCompare(b.name)),
		[],
	);

	// Preview matches (hover) + locked matches (lastPin) computed separately
	const previewMatches = useMemo(() => {
		if (!hoverPin) return null;
		const out = [];
		for (const r of POGO_REGIONS) {
			if (r.geometry.type !== 'Polygon' && r.geometry.type !== 'MultiPolygon') continue;
			if (pointInRegionGeom(hoverPin, r.geometry)) out.push(r);
		}
		return out;
	}, [hoverPin]);

	const matches = useMemo(() => {
		if (!lastPin) return [];
		const out = [];
		for (const r of POGO_REGIONS) {
			if (r.geometry.type !== 'Polygon' && r.geometry.type !== 'MultiPolygon') continue;
			if (pointInRegionGeom(lastPin, r.geometry)) out.push(r);
		}
		return out;
	}, [lastPin]);

	// Coiffwaff trim travel tip: region-locked cuts unlockable at the pin that
	// home does NOT offer. The form change must happen while physically inside
	// the region, but the cut persists afterwards — worth doing on a trip.
	const pinTrims = useMemo(() => computeFurfrouTrims(lastPin), [lastPin]);
	const homeTrims = useMemo(() => computeFurfrouTrims(homeLocation), [homeLocation]);
	const newTrims = useMemo(() => pinTrims.filter((k) => !homeTrims.includes(k)), [pinTrims, homeTrims]);

	// Aggregate Pokémon names from matched regions, splitting into:
	//   - "wanted": at this pin but NOT already at home (worth bringing back)
	//   - "alreadyLocal": at this pin AND already at home (no need to tag — friends don't need them)
	const homeLocalsSet = useMemo(() => new Set(homeLocals || []), [homeLocals]);
	const { pokemonWanted, pokemonAlreadyLocal } = useMemo(() => {
		const all = new Set();
		matches.forEach((m) => m.german.forEach((n) => all.add(n)));
		const wanted = [],
			alreadyLocal = [];
		for (const n of all) {
			if (homeLocalsSet.has(n)) alreadyLocal.push(n);
			else wanted.push(n);
		}
		return { pokemonWanted: wanted, pokemonAlreadyLocal: alreadyLocal };
	}, [matches, homeLocalsSet]);
	// Combined list — kept for the count-only "n region(s) here" display
	const pokemonAtPin = useMemo(
		() => [...pokemonWanted, ...pokemonAlreadyLocal],
		[pokemonWanted, pokemonAlreadyLocal],
	);

	function addAllToBazaar() {
		// Only add the "wanted" ones — adding locals would just duplicate what
		// friends elsewhere already have access to via me.
		const merged = [...new Set([...bazaarTags, ...pokemonWanted])];
		setBazaarTags(merged);
	}
	// Confirm-state for the "löschen" button — confirm() is blocked in iframe artifacts,
	// so we do a two-click confirmation: first click arms it, second click clears.
	const [bazaarClearArmed, setBazaarClearArmed] = useState(false);
	useEffect(() => {
		if (!bazaarClearArmed) return;
		const t = setTimeout(() => setBazaarClearArmed(false), 3000);
		return () => clearTimeout(t);
	}, [bazaarClearArmed]);

	function addOneToBazaar(name) {
		if (!bazaarTags.includes(name)) setBazaarTags([...bazaarTags, name]);
	}
	function removeFromBazaar(name) {
		setBazaarTags(bazaarTags.filter((n) => n !== name));
	}
	function clearBazaar() {
		if (bazaarTags.length === 0) return;
		if (!bazaarClearArmed) {
			setBazaarClearArmed(true);
			announce(`${t('app.map.clear_button')} — ${t('app.map.clear_armed')}`, { assertive: true });
			return;
		}
		setBazaarTags([]);
		setBazaarClearArmed(false);
	}
	function clearPin() {
		setLastPin(null);
	}

	// Pin position in SVG coords for rendering
	const pinXY = lastPin ? projection(lastPin) : null;
	const hoverXY = hoverPin ? projection(hoverPin) : null;

	// Folder color hint for matches (visual grouping only)
	const folderColor = (folder) => {
		if (folder.startsWith('Type 5')) return '#E74C3C';
		if (folder.startsWith('Type 4')) return '#9B59B6';
		if (folder.startsWith('Type 3')) return '#F5B82E';
		if (folder.startsWith('Type 2')) return '#27AE60';
		if (folder.startsWith('Type 1')) return '#5EAFC5';
		return '#8090A0';
	};

	return (
		<div className='space-y-4'>
			{/* MAP — clean, no polygon overlays */}
			<div data-no-swipe className='border border-[#1F2933] rounded-sm bg-[#0B0F14] overflow-hidden relative'>
				{/* The map is a POINTER convenience. Everything it can do is also
				    reachable from the coordinate/region form below it, which is the
				    keyboard and screen-reader path — so the svg names itself and hides
				    its decorative interior rather than exposing hundreds of paths.
				    The loading/error message lives inside the svg for layout reasons,
				    so role='img' would swallow it; it is mirrored into a live region
				    below (where it is also announced, which it never was before). */}
				<svg
					ref={svgRef}
					role='img'
					aria-label={t('app.map.svg_alt')}
					viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
					className='w-full h-auto block'
					style={{ cursor: loadStatus === 'ready' ? 'crosshair' : 'wait' }}
					onClick={handleMapClick}
					onMouseMove={handleMapMove}
					onMouseLeave={handleMapLeave}
				>
					<defs>
						<pattern id='grid' width='40' height='40' patternUnits='userSpaceOnUse'>
							<path d='M 40 0 L 0 0 0 40' fill='none' stroke='#5EAFC5' strokeWidth='0.3' opacity='0.12' />
						</pattern>
					</defs>
					<rect width={VIEW_W} height={VIEW_H} fill='url(#grid)' />

					<line
						x1='0'
						y1={equator}
						x2={VIEW_W}
						y2={equator}
						stroke='#5EAFC5'
						strokeWidth='0.4'
						strokeDasharray='2 4'
						opacity='0.4'
					/>
					<line
						x1={meridian}
						y1='0'
						x2={meridian}
						y2={VIEW_H}
						stroke='#5EAFC5'
						strokeWidth='0.4'
						strokeDasharray='2 4'
						opacity='0.4'
					/>
					<line
						x1='0'
						y1={tropicN}
						x2={VIEW_W}
						y2={tropicN}
						stroke='#F5B82E'
						strokeWidth='0.4'
						strokeDasharray='1 3'
						opacity='0.3'
					/>
					<line
						x1='0'
						y1={tropicS}
						x2={VIEW_W}
						y2={tropicS}
						stroke='#F5B82E'
						strokeWidth='0.4'
						strokeDasharray='1 3'
						opacity='0.3'
					/>

					{/* Countries — neutral fill, no continent grouping */}
					{loadStatus === 'ready' &&
						worldData &&
						worldData.features.map((f) => (
							<path
								key={f.id ?? Math.random()}
								d={pathGen(f.geometry)}
								fill='#1F2933'
								stroke='#0B0F14'
								strokeWidth='0.3'
								className='transition-colors'
							/>
						))}

					{/* Home marker */}
					{homeLocation &&
						loadStatus === 'ready' &&
						(() => {
							const [hx, hy] = projection(homeLocation);
							return (
								<g pointerEvents='none'>
									<circle cx={hx} cy={hy} r='3.5' fill='#27AE60' stroke='#FFFFFF' strokeWidth='1' />
									<circle
										cx={hx}
										cy={hy}
										r='7'
										fill='none'
										stroke='#27AE60'
										strokeWidth='0.4'
										opacity='0.7'
									/>
								</g>
							);
						})()}

					{/* Hover ghost pin — preview while mouse is over the map */}
					{hoverXY && loadStatus === 'ready' && (
						<g pointerEvents='none'>
							<circle
								cx={hoverXY[0]}
								cy={hoverXY[1]}
								r='3.5'
								fill='#E74C3C'
								opacity='0.5'
								stroke='#FFFFFF'
								strokeWidth='0.8'
								strokeOpacity='0.6'
							/>
						</g>
					)}

					{/* Locked pin — committed via click */}
					{pinXY && loadStatus === 'ready' && (
						<g pointerEvents='none'>
							<circle
								cx={pinXY[0]}
								cy={pinXY[1]}
								r='14'
								fill='none'
								stroke='#E74C3C'
								strokeWidth='0.6'
								opacity='0.5'
							>
								<animate attributeName='r' values='6;16;6' dur='1.6s' repeatCount='indefinite' />
								<animate
									attributeName='opacity'
									values='0.7;0;0.7'
									dur='1.6s'
									repeatCount='indefinite'
								/>
							</circle>
							<circle
								cx={pinXY[0]}
								cy={pinXY[1]}
								r='4.5'
								fill='#E74C3C'
								stroke='#FFFFFF'
								strokeWidth='1.2'
							/>
							<circle cx={pinXY[0]} cy={pinXY[1]} r='1.5' fill='#FFFFFF' />
						</g>
					)}

					{/* Loading / error overlay */}
					{loadStatus !== 'ready' && (
						<g>
							<rect width={VIEW_W} height={VIEW_H} fill='#0B0F14' opacity='0.85' />
							<text
								x={VIEW_W / 2}
								y={VIEW_H / 2}
								textAnchor='middle'
								className='mono'
								fontSize='14'
								fill='#5EAFC5'
							>
								{loadStatus === 'loading' ? t('app.map.loading') : t('app.map.load_error')}
							</text>
						</g>
					)}
				</svg>
			</div>

			{/* Map status, mirrored out of the svg so it is actually announced. */}
			<div className='sr-only' role='status'>
				{loadStatus === 'loading' ? t('app.map.loading') : loadStatus === 'error' ? t('app.map.load_error') : ''}
			</div>

			{/* Keyboard/AT path to the pin — see the note by submitCoords. */}
			<form onSubmit={submitCoords} className='border border-[#1F2933] rounded-sm p-3 space-y-2'>
				<div className='mono text-[10.5px] text-[#8090A0]'>{t('app.map.coord_help')}</div>
				<div className='flex flex-wrap items-end gap-2'>
					<div>
						<label htmlFor={`${coordId}-lat`} className='mono text-[10.5px] uppercase tracking-wider text-[#8090A0] block'>
							{t('app.map.lat_label')}
						</label>
						<input
							id={`${coordId}-lat`}
							type='text'
							inputMode='decimal'
							value={latInput}
							onChange={(e) => setLatInput(e.target.value)}
							aria-invalid={coordError ? 'true' : undefined}
							aria-describedby={coordError ? `${coordId}-err` : undefined}
							className='mono text-xs w-24 bg-[#1F2933] border border-[#2D3A47] focus:border-[#5EAFC5] outline-hidden px-2 py-1.5 rounded-sm text-[#E6EDF3] mt-1'
						/>
					</div>
					<div>
						<label htmlFor={`${coordId}-lon`} className='mono text-[10.5px] uppercase tracking-wider text-[#8090A0] block'>
							{t('app.map.lon_label')}
						</label>
						<input
							id={`${coordId}-lon`}
							type='text'
							inputMode='decimal'
							value={lonInput}
							onChange={(e) => setLonInput(e.target.value)}
							aria-invalid={coordError ? 'true' : undefined}
							aria-describedby={coordError ? `${coordId}-err` : undefined}
							className='mono text-xs w-24 bg-[#1F2933] border border-[#2D3A47] focus:border-[#5EAFC5] outline-hidden px-2 py-1.5 rounded-sm text-[#E6EDF3] mt-1'
						/>
					</div>
					<button
						type='submit'
						className='mono text-xs bg-[#5EAFC5] hover:bg-[#7FC7DB] text-[#0F1419] px-3 py-1.5 rounded-sm transition'
					>
						{t('app.map.set_pin')}
					</button>
					<div className='ml-auto'>
						<label htmlFor={`${coordId}-region`} className='mono text-[10.5px] uppercase tracking-wider text-[#8090A0] block'>
							{t('app.map.region_select_label')}
						</label>
						<select
							id={`${coordId}-region`}
							value=''
							onChange={(e) => {
								const r = regionOptions.find((x) => x.name === e.target.value);
								if (r) {
									setCoordError('');
									setLastPin(r.centroid);
								}
							}}
							className='mono text-xs bg-[#1F2933] border border-[#2D3A47] focus:border-[#5EAFC5] outline-hidden px-2 py-1.5 rounded-sm text-[#E6EDF3] mt-1 max-w-56'
						>
							<option value=''>{t('app.map.region_select_placeholder')}</option>
							{regionOptions.map((r) => (
								<option key={r.name} value={r.name}>
									{r.name}
								</option>
							))}
						</select>
					</div>
				</div>
				{coordError && (
					<div id={`${coordId}-err`} role='alert' className='mono text-[10.5px] text-[#E74C3C]'>
						{coordError}
					</div>
				)}
			</form>

			{/* Home banner */}
			{homeLocation && (
				<div className='border border-[#27AE60]/40 bg-[#27AE60]/5 rounded-sm p-3 flex items-baseline gap-3 mono text-xs'>
					<span className='text-[#27AE60]'>⌂</span>
					<div className='flex-1'>
						<div className='text-[#E6EDF3]'>
							{t('app.map.home_label')} {homeLocation[1].toFixed(2)}°{homeLocation[1] >= 0 ? 'N' : 'S'},{' '}
							{homeLocation[0].toFixed(2)}°{homeLocation[0] >= 0 ? 'E' : 'W'}
						</div>
						{homeLocals.length > 0 && (
							<div className='text-[10.5px] text-[#8090A0] mt-1'>
								{t('app.map.local_regionals_label', { params: { count: homeLocals.length } })}{' '}
								<span className='text-[#27AE60]'>{homeLocals.join(' · ')}</span>
							</div>
						)}
					</div>
					<button
						onClick={() => setHomeLocation(null)}
						className='text-[#8090A0] hover:text-[#E74C3C] transition'
					>
						{t('app.map.remove_home')}
					</button>
				</div>
			)}

			{/* Hover preview — live, replaces "tap somewhere" hint when hovering */}
			{hoverPin && previewMatches !== null && (
				<div className='border border-[#E74C3C]/30 rounded-sm p-2.5 bg-[#E74C3C]/5'>
					<div className='flex items-baseline gap-3 mono text-[11px]'>
						<span className='text-[#8090A0]'>{t('app.map.preview_label')}</span>
						<span className='text-[#E6EDF3]'>
							{hoverPin[1].toFixed(1)}°{hoverPin[1] >= 0 ? 'N' : 'S'}, {hoverPin[0].toFixed(1)}°
							{hoverPin[0] >= 0 ? 'E' : 'W'}
						</span>
						<span className='text-[#8090A0] flex-1' />
						<span className='text-[10.5px] text-[#8090A0]'>{t('app.map.click_to_pin')}</span>
					</div>
					{previewMatches.length === 0 ? (
						<div className='mono text-[10.5px] text-[#8090A0] mt-1'>{t('app.map.no_regionals_here')}</div>
					) : (
						(() => {
							const all = [...new Set(previewMatches.flatMap((m) => m.german))];
							const wanted = all.filter((n) => !homeLocalsSet.has(n));
							const local = all.filter((n) => homeLocalsSet.has(n));
							// The two groups used to differ ONLY by green-vs-grey text, joined
							// by the same ' · ' that separates names WITHIN a group — so
							// "which of these do I still need?" was answerable by colour
							// alone. Label each run, reusing the wording the pinned view
							// already uses for exactly this distinction.
							return (
								<div className='mono text-[11px] mt-1.5 leading-relaxed'>
									{wanted.length > 0 && (
										<span className='text-[#27AE60]'>
											<span className='text-[#8090A0]'>
												{t('app.map.bring_along', { params: { count: wanted.length } })}:{' '}
											</span>
											{wanted.join(' · ')}
										</span>
									)}
									{wanted.length > 0 && local.length > 0 && <span className='text-[#8090A0]'> · </span>}
									{local.length > 0 && (
										<span className='text-[#8090A0]' title={t('app.map.local_already_title')}>
											{t('app.map.already_home', { params: { count: local.length } })}:{' '}
											{local.join(' · ')}
										</span>
									)}
								</div>
							);
						})()
					)}
				</div>
			)}

			{/* Pin info */}
			{!lastPin && !hoverPin && (
				<div className='mono text-xs text-[#8090A0] text-center py-2'>
					{homeLocation ? t('app.map.hint_with_home') : t('app.map.hint_no_home')}
				</div>
			)}

			{lastPin && (
				<div className='space-y-3'>
					<div className='flex items-baseline gap-3 mono text-[11px]'>
						<span className='text-[#8090A0]'>{t('app.map.pin_label')}</span>
						<span className='text-[#E6EDF3]'>
							{lastPin[1].toFixed(2)}°{lastPin[1] >= 0 ? 'N' : 'S'}, {lastPin[0].toFixed(2)}°
							{lastPin[0] >= 0 ? 'E' : 'W'}
						</span>
						<span className='text-[#8090A0] flex-1' />
						<button
							onClick={() => setHomeLocation([lastPin[0], lastPin[1]])}
							className='mono text-[11px] bg-[#27AE60]/15 hover:bg-[#27AE60]/25 text-[#27AE60] px-2 py-0.5 rounded-sm transition'
						>
							{t('app.map.set_as_home')}
						</button>
						<button onClick={clearPin} className='text-[#8090A0] hover:text-[#E74C3C] transition'>
							{t('app.map.clear_pin')}
						</button>
					</div>

					{/* Matched regions */}
					{matches.length === 0 ? (
						<div className='mono text-xs text-[#8090A0] py-2'>
							{t('app.map.no_regionals_pin')}
							<span className='text-[#8090A0]/60'> {t('app.map.no_regionals_pin_note')}</span>
						</div>
					) : (
						<div>
							<div className='mono text-[10.5px] uppercase tracking-wider text-[#8090A0] mb-2'>
								{matches.length === 1
									? t('app.map.region_count_singular', { params: { count: matches.length } })
									: t('app.map.region_count_plural', { params: { count: matches.length } })}
							</div>
							<div className='space-y-1.5'>
								{matches.map((m, i) => (
									<div key={i} className='flex items-baseline gap-2 mono text-xs'>
										<span
											className='w-1.5 h-1.5 rounded-full mt-1.5 shrink-0'
											style={{ background: folderColor(m.folder) }}
										/>
										<div className='flex-1'>
											<div className='text-[#E6EDF3]'>{m.german.join(' · ')}</div>
											<div className='text-[10px] text-[#8090A0]'>{m.folder}</div>
										</div>
									</div>
								))}
							</div>
						</div>
					)}

					{/* Add to bazaar — split into "wanted" (green) vs "already at home" (greyed) */}
					{(pokemonWanted.length > 0 || pokemonAlreadyLocal.length > 0) && (
						<div className='space-y-3'>
							{pokemonWanted.length > 0 && (
								<div>
									<div className='mono text-[10.5px] uppercase tracking-wider text-[#27AE60] mb-1.5'>
										{homeLocals.length > 0
											? t('app.map.bring_along', { params: { count: pokemonWanted.length } })
											: t('app.map.found', { params: { count: pokemonWanted.length } })}
									</div>
									<div className='flex flex-wrap gap-1.5'>
										{pokemonWanted.map((name) => {
											const tagged = bazaarTags.includes(name);
											return (
												<button
													key={name}
													onClick={() =>
														tagged ? removeFromBazaar(name) : addOneToBazaar(name)
													}
													aria-pressed={tagged}
													className={`mono text-[11px] px-2 py-1 rounded-sm transition ${
														tagged
															? 'bg-[#5EAFC5] text-[#0F1419]'
															: 'bg-[#27AE60]/15 text-[#27AE60] border border-[#27AE60]/40 hover:bg-[#27AE60]/25'
													}`}
												>
													{tagged ? '✓ ' : '+ '}
													{name}
												</button>
											);
										})}
									</div>
								</div>
							)}
							{pokemonAlreadyLocal.length > 0 && (
								<div>
									<div className='mono text-[10.5px] uppercase tracking-wider text-[#8090A0] mb-1.5'>
										{t('app.map.already_home', { params: { count: pokemonAlreadyLocal.length } })}
										<span className='text-[#8090A0]/70 normal-case font-normal'>
											{' '}
											· {t('app.map.already_home_note')}
										</span>
									</div>
									<div className='flex flex-wrap gap-1.5'>
										{pokemonAlreadyLocal.map((name) => {
											const tagged = bazaarTags.includes(name);
											return (
												<button
													key={name}
													onClick={() =>
														tagged ? removeFromBazaar(name) : addOneToBazaar(name)
													}
													aria-pressed={tagged}
													title={t('app.map.already_have_title')}
													className={`mono text-[11px] px-2 py-1 rounded-sm transition opacity-60 hover:opacity-100 ${
														tagged
															? 'bg-[#5EAFC5] text-[#0F1419]'
															: 'bg-[#1F2933] text-[#8090A0] hover:bg-[#2D3A47] hover:text-[#E6EDF3]'
													}`}
												>
													{tagged ? '✓ ' : '+ '}
													{name}
												</button>
											);
										})}
									</div>
								</div>
							)}
							{pokemonWanted.length > 0 && (
								<button
									onClick={addAllToBazaar}
									className='mono text-[11px] text-[#27AE60] hover:text-[#5DD380] transition'
								>
									{t('app.map.add_all_to_bazaar', { params: { tag: tradeTagName } })}
									{homeLocals.length > 0 && (
										<span className='text-[#8090A0] ml-1'>
											{t('app.map.add_all_extra', { params: { count: pokemonWanted.length } })}
										</span>
									)}
								</button>
							)}
						</div>
					)}

					{/* Coiffwaff trim travel tip — cuts unlockable here but not at home */}
					{newTrims.length > 0 && (
						<div className='border border-[#9B59B6]/40 rounded-sm p-3 bg-[#9B59B6]/5'>
							<div className='mono text-[10.5px] uppercase tracking-wider text-[#9B59B6] mb-1'>
								{t('app.map.furfrou_tip_title')}
							</div>
							<div className='mono text-[11px] text-[#8090A0]'>
								{t('app.map.furfrou_tip_body', {
									params: {
										trims: newTrims.map((k) => t(`app.map.furfrou_trim.${k}`)).join(' · '),
									},
								})}
							</div>
						</div>
					)}
				</div>
			)}

			{/* Tradeable accumulator */}
			<div className='border border-[#5EAFC5]/40 rounded-sm p-3 bg-[#5EAFC5]/5'>
				<div className='flex items-baseline gap-2 mb-2'>
					<div className='mono text-[10.5px] uppercase tracking-wider text-[#5EAFC5] flex-1'>
						{t('app.map.bazaar_section_title', { params: { count: bazaarTags.length } })}
					</div>
					{bazaarTags.length > 0 && (
						<button
							onClick={clearBazaar}
							className={`mono text-[10.5px] transition ${
								bazaarClearArmed
									? 'text-[#E74C3C] font-semibold'
									: 'text-[#8090A0] hover:text-[#E74C3C]'
							}`}
						>
							{bazaarClearArmed ? t('app.map.clear_armed') : t('app.map.clear_button')}
						</button>
					)}
				</div>
				{bazaarTags.length === 0 ? (
					<div className='mono text-[11px] text-[#8090A0]'>
						{t('app.map.bazaar_empty_help', { params: { tag: `#${tradeTagName}` } })
							.split(`#${tradeTagName}`)
							.flatMap((part, i) =>
								i === 0
									? [<React.Fragment key={i}>{part}</React.Fragment>]
									: [
											<code key={`c${i}`} className='text-[#E6EDF3]'>{`#${tradeTagName}`}</code>,
											<React.Fragment key={`p${i}`}>{part}</React.Fragment>,
										],
							)}
					</div>
				) : (
					<>
						<div className='flex flex-wrap gap-1.5'>
							{bazaarTags.map((name) => (
								<span
									key={name}
									className='mono text-[11px] bg-[#5EAFC5]/20 text-[#E6EDF3] pl-2 pr-1 py-0.5 rounded-sm flex items-center gap-1.5 group'
								>
									{name}
									<button
										onClick={() => removeFromBazaar(name)}
										aria-label={t('app.a11y.remove_species', { params: { name: name } })}
										className={`${CHIP_REMOVE_TARGET} opacity-50 group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100 hover:text-[#E74C3C] transition`}
									>
										<X size={10} />
									</button>
								</span>
							))}
						</div>
						<div className='mono text-[10.5px] text-[#8090A0] mt-2'>
							{t('app.map.bazaar_marked_help', { params: { tag: `#${tradeTagName}` } })
								.split(`#${tradeTagName}`)
								.flatMap((part, i) =>
									i === 0
										? [<React.Fragment key={i}>{part}</React.Fragment>]
										: [
												<code
													key={`c${i}`}
													className='text-[#E6EDF3]'
												>{`#${tradeTagName}`}</code>,
												<React.Fragment key={`p${i}`}>{part}</React.Fragment>,
											],
								)}
						</div>
					</>
				)}
			</div>

			{/* Attribution */}
			<div className='mono text-[10px] text-[#8090A0] pt-1'>{t('app.map.attribution')}</div>
		</div>
	);
}

function NumField({ label, value, onChange, text, hint }) {
	const id = useId();
	const hintId = `${id}-hint`;
	return (
		<div title={hint}>
			<label htmlFor={id} className='mono text-[10.5px] uppercase tracking-wider text-[#8090A0]'>{label}</label>
			<input
				id={id}
				type={text ? 'text' : 'number'}
				value={value}
				onChange={(e) => onChange(e.target.value)}
				// The hint was previously reachable only as a title tooltip, i.e. not
				// at all on touch and inconsistently in AT. Point at the rendered copy.
				aria-describedby={hint ? hintId : undefined}
				className='mono text-xs w-full bg-[#1F2933] border border-[#2D3A47] focus:border-[#5EAFC5] outline-hidden px-2 py-1.5 rounded-sm text-[#E6EDF3] mt-1'
			/>
			{hint && <div id={hintId} className='mono text-[10px] text-[#8090A0] mt-1 leading-tight'>{hint}</div>}
		</div>
	);
}

// ─── SETTINGS MODAL ─────────────────────────────────────────────────────────
//
// Holds settings that aren't about "what to protect" but rather "how the tool
// behaves": expert mode, trade tag names, custom tags, league tags, scope
// safety nets, and the dangerous reset. Reachable via gear icon in header.

// Popup after adding a hundo of a species that's currently protected as a
// regional: the protection stays (dupes will NOT surface in trash), and the
// opt-out is unchecking the species in the regionals step. Fired from
// addHundo; purely informational, nothing to confirm.
function HundoRegionalNotice({ notices, onClose }) {
	const { t } = useTranslation();
	if (!notices || notices.length === 0) return null;
	return (
		<Dialog onClose={onClose} label={t('app.hundo_regional.title')} className='border border-[#2D3A47] rounded-lg w-full max-w-md max-h-[80vh] overflow-y-auto shadow-2xl p-5 space-y-4'>
				<h2 className='mono text-base font-semibold text-[#E6EDF3]'>{t('app.hundo_regional.title')}</h2>
				<ul className='space-y-1'>
					{notices.map((n) => (
						<li key={n.species} className='mono text-xs text-[#E6EDF3] flex items-baseline gap-2'>
							<span className='text-[#F5B82E]'>4★</span>
							{capFirst(n.species)}
							<span className='text-[#8090A0]'>
								({n.groups.map((g) => t(REGIONAL_GROUPS[g]?.labelKey || g)).join(', ')})
							</span>
						</li>
					))}
				</ul>
				<p className='mono text-xs text-[#8090A0] leading-relaxed'>{t('app.hundo_regional.body')}</p>
				<div className='flex justify-end'>
					<button
						onClick={onClose}
						className='mono text-xs bg-[#E67E22]/20 hover:bg-[#E67E22]/30 text-[#E67E22] px-3 py-1.5 rounded-sm transition'
					>
						{t('app.regional_sync.ok')}
					</button>
				</div>
		</Dialog>
	);
}

// Sender half of a wish-list share link (src/share-link.js). Sits under the
// curated "collect for me" string in the Trade area: the same targets that
// string still asks for travel in the link, nothing else. The name is what the
// friend's app files the list under; it is stored so the next share is one tap.
function ShareWishLink({ config, targets, onConfigChange }) {
	const { t } = useTranslation();
	const announce = useAnnounce();
	const nameId = useId();
	const [name, setName] = useState(config.shareName || '');
	const [state, setState] = useState(null); // null | 'copied' | 'shared' | { link }
	const wire = useMemo(() => wishTargetsFromConfig(config, targets), [config, targets]);
	const clean = cleanShareName(name);
	// An empty list is still worth sending: it tells friends' apps you are done.
	const canShare = clean.length > 0;
	const nativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

	function linkNow() {
		const id = config.shareId || newShareId();
		const patch = {};
		if (id !== config.shareId) patch.shareId = id;
		if (clean !== config.shareName) patch.shareName = clean;
		if (Object.keys(patch).length) onConfigChange(patch);
		const base = `${window.location.origin}${window.location.pathname}${window.location.search}`;
		// The new-release watermark travels only while the option is on. A list
		// that has not baselined yet (no stamp in the snapshot) sends the
		// current time, so the friend's app starts counting from now too.
		const autoNewSeen =
			config.friendCollectAutoNew !== false ? config.friendCollectAutoNewSeen || new Date().toISOString() : null;
		return wishLinkFor({ id, name: clean, targets: wire, autoNewSeen }, base);
	}
	function flash(next) {
		setState(next);
		if (typeof next === 'string') setTimeout(() => setState(null), 2500);
	}
	function copy() {
		const link = linkNow();
		const fail = () => {
			// Clipboard refused (iframe, permissions): show the link to copy by hand.
			setState({ link });
			announce(t('app.share.copy_failed'), { assertive: true });
		};
		if (navigator.clipboard?.writeText) {
			navigator.clipboard.writeText(link).then(() => {
				flash('copied');
				announce(t('app.share.copied'));
			}, fail);
		} else fail();
	}
	function share() {
		const link = linkNow();
		navigator
			.share({ title: t('app.share.native_title', { params: { name: clean } }), url: link })
			.then(() => flash('shared'))
			.catch(() => {});
	}

	if (targets.length === 0) return null;
	return (
		<div className='pt-3 border-t border-[#1F2933] space-y-2'>
			<div className='mono text-[10.5px] uppercase tracking-wider text-[#E91E63]'>{t('app.share.title')}</div>
			<p className='mono text-xs text-[#8B98A5] leading-relaxed'>
				{t('app.share.intro', { params: { count: wire.length } })}
			</p>
			<div className='flex flex-wrap items-end gap-2'>
				<label htmlFor={nameId} className='mono text-[11px] text-[#8090A0] w-full'>
					{t('app.share.name_label')}
				</label>
				<input
					id={nameId}
					type='text'
					value={name}
					maxLength={WISH_MAX_NAME}
					autoComplete='nickname'
					onChange={(e) => setName(e.target.value)}
					placeholder={t('app.share.name_placeholder')}
					className='mono text-sm bg-[#0F1419] border border-[#2D3A47] rounded-sm px-2 py-1.5 text-[#E6EDF3] min-h-[44px] flex-1 min-w-[10rem]'
				/>
				<button
					type='button'
					onClick={copy}
					disabled={!canShare}
					className='mono text-xs bg-[#E91E63]/20 hover:bg-[#E91E63]/30 disabled:opacity-40 disabled:cursor-not-allowed text-[#E91E63] px-3 rounded-sm transition min-h-[44px]'
				>
					{state === 'copied' ? t('app.share.copied') : t('app.share.copy')}
				</button>
				{nativeShare && (
					<button
						type='button'
						onClick={share}
						disabled={!canShare}
						className='mono text-xs border border-[#E91E63]/40 hover:bg-[#E91E63]/10 disabled:opacity-40 disabled:cursor-not-allowed text-[#E91E63] px-3 rounded-sm transition min-h-[44px]'
					>
						{t('app.share.native')}
					</button>
				)}
			</div>
			{wire.length === 0 && <p className='mono text-[11px] text-[#27AE60]'>{t('app.share.nothing_left')}</p>}
			{!clean && <p className='mono text-[11px] text-[#8090A0]'>{t('app.share.name_needed')}</p>}
			{state && typeof state === 'object' && (
				<input
					readOnly
					aria-label={t('app.share.manual_label')}
					value={state.link}
					onFocus={(e) => e.target.select()}
					className='mono text-[11px] w-full bg-[#0F1419] border border-[#2D3A47] rounded-sm px-2 py-1.5 text-[#E6EDF3]'
				/>
			)}
			<p className='mono text-[10.5px] text-[#8090A0] leading-relaxed'>{t('app.share.update_note')}</p>
			{config.friendCollectAutoNew !== false && (
				<p className='mono text-[10.5px] text-[#8090A0] leading-relaxed'>{t('app.share.auto_new_note')}</p>
			)}
		</div>
	);
}

// Receiver half: opened by a #wish/ link. Says who sent what, and lets the
// receiver pick where it goes: update one of their buddies (the best guess is
// preselected: the same sender id is certain, the same name only likely) or
// add a new one under a tag that clashes with no other buddy's prefix. An empty
// list means the sender has everything, and offers to remove their buddy.
// Nothing is written without a press on the confirm button. A link that does
// not parse gets a plain explanation instead of a silent landing page.
function WishLinkDialog({ result, buddies, outputLocale, onAccept, onClose }) {
	const { t } = useTranslation();
	const wish = result?.ok ? result.wish : null;
	const offer = useMemo(() => (wish ? wishDialogOptions(buddies, wish) : { options: [], preselect: null, nothingToDo: false }), [wish, buddies]);
	const done = !!wish && wish.targets.length === 0;
	const [pick, setPick] = useState(null);
	const [tag, setTag] = useState('');
	const pickName = useId();
	const tagId = useId();
	const clashId = useId();
	// Preselect once per incoming link. Keyed on the link alone: re-running when
	// the buddy list changes would throw away a choice the receiver just made.
	useEffect(() => {
		if (!wish) return;
		setPick(offer.preselect);
		setTag(freeTagPrefix(wish.name, buddies));
	}, [wish]);

	if (!result) return null;
	if (!result.ok) {
		return (
			<Dialog onClose={onClose} label={t('app.share.receive.error_title')} className='border border-[#2D3A47] rounded-lg w-full max-w-md max-h-[80vh] overflow-y-auto shadow-2xl p-5 space-y-4'>
				<h2 className='mono text-base font-semibold text-[#E6EDF3]'>{t('app.share.receive.error_title')}</h2>
				<p className='mono text-xs text-[#8090A0] leading-relaxed'>
					{t(`app.share.receive.error.${result.code}`, { fallback: t('app.share.receive.error.garbled') })}
				</p>
				<div className='flex justify-end'>
					<button type='button' onClick={onClose} className='mono text-xs bg-[#2D3A47] hover:bg-[#3A4A5A] text-[#E6EDF3] px-3 rounded-sm transition min-h-[44px]'>
						{t('app.regional_sync.ok')}
					</button>
				</div>
			</Dialog>
		);
	}

	const title = done
		? t('app.share.receive.title_done', { params: { name: wish.name } })
		: t('app.share.receive.title', { params: { name: wish.name, count: wish.targets.length } });
	const matched = offer.options.filter((c) => c.match);
	const others = offer.options.filter((c) => !c.match);
	const cleanTag = tag.trim().replace(/^#/, '');
	const clashes = pick === 'new' ? clashingPrefixes(cleanTag, buddies) : [];
	const chosen = offer.options.find((c) => c.buddy.id === pick)?.buddy;
	const nothingToDo = offer.nothingToDo;

	const option = (value, label, note) => (
		<label key={value} className='flex items-start gap-2 min-h-[44px] py-2 px-2 rounded-sm border border-[#2D3A47] has-[:checked]:border-[#E91E63]/60 has-[:checked]:bg-[#E91E63]/5 cursor-pointer'>
			<input
				type='radio'
				name={pickName}
				value={value}
				checked={pick === value}
				onChange={() => setPick(value)}
				className='mt-0.5 accent-[#E91E63] w-4 h-4 shrink-0'
			/>
			<span className='mono text-xs text-[#E6EDF3] leading-relaxed'>
				{label}
				{note && <span className='block text-[11px] text-[#8090A0]'>{note}</span>}
			</span>
		</label>
	);
	const buddyOption = ({ buddy, match }) =>
		option(
			buddy.id,
			t(done ? 'app.share.receive.option_clear' : 'app.share.receive.option_update', {
				params: { buddy: buddy.name, tag: `#${buddy.tagPrefix}` },
			}),
			match === 'certain'
				? t('app.share.receive.match_certain')
				: match === 'likely'
					? t('app.share.receive.match_likely')
					: null,
		);

	return (
		<Dialog onClose={onClose} label={title} className='border border-[#E91E63]/40 rounded-lg w-full max-w-md max-h-[85vh] overflow-y-auto shadow-2xl p-5 space-y-4'>
			<h2 className='mono text-base font-semibold text-[#E91E63]'>{title}</h2>
			{!done && (
				<ul className='flex flex-wrap gap-1.5' aria-label={t('app.share.receive.list_label')}>
					{wish.targets.map((tg) => (
						<li key={tg.species} className='mono text-xs text-[#E6EDF3] border border-[#2D3A47] rounded-sm px-2 py-1'>
							{capFirst(speciesForOutput(tg.species, outputLocale))}
							{tg.gender === 'female' && ' ♀'}
							{tg.gender === 'male' && ' ♂'}
						</li>
					))}
				</ul>
			)}
			{wish.unresolved > 0 && (
				<p className='mono text-[11px] text-[#F5B82E]'>{t('app.share.receive.unresolved', { params: { count: wish.unresolved } })}</p>
			)}

			{nothingToDo ? (
				<p className='mono text-xs text-[#8090A0] leading-relaxed'>{t('app.share.receive.done_nothing')}</p>
			) : (
				<fieldset className='space-y-1.5'>
					<legend className='mono text-[11px] uppercase tracking-wider text-[#8090A0] mb-1.5'>
						{t(done ? 'app.share.receive.legend_done' : 'app.share.receive.legend')}
					</legend>
					{matched.map(buddyOption)}
					{!done && option('new', t('app.share.receive.option_new', { params: { name: wish.name } }))}
					{others.map(buddyOption)}
				</fieldset>
			)}

			{pick === 'new' && !done && (
				<div className='space-y-1'>
					<label htmlFor={tagId} className='mono text-[11px] text-[#8090A0]'>
						{t('app.share.receive.tag_label')}
					</label>
					<input
						id={tagId}
						type='text'
						value={tag}
						onChange={(e) => setTag(e.target.value)}
						aria-describedby={clashes.length ? clashId : undefined}
						className='mono text-sm w-full bg-[#0F1419] border border-[#2D3A47] rounded-sm px-2 py-1.5 text-[#E6EDF3] min-h-[44px]'
					/>
					{clashes.length > 0 && (
						<p id={clashId} className='mono text-[11px] text-[#F5B82E] leading-relaxed'>
							{t('app.share.receive.tag_clash', { params: { tags: clashes.map((c) => `#${c}`).join(', ') } })}
						</p>
					)}
				</div>
			)}

			{!done && wish.autoNewSeen && (
				<p className='mono text-[11px] text-[#8090A0] leading-relaxed'>
					{t('app.share.receive.auto_new', { params: { name: wish.name } })}
				</p>
			)}
			{!done && <p className='mono text-[11px] text-[#8090A0] leading-relaxed'>{t('app.share.receive.your_rules')}</p>}

			<div className='flex flex-wrap justify-end gap-2'>
				<button type='button' onClick={onClose} className='mono text-xs border border-[#2D3A47] hover:bg-[#1F2933] text-[#8B98A5] px-3 rounded-sm transition min-h-[44px]'>
					{nothingToDo ? t('app.regional_sync.ok') : t('app.share.receive.decline')}
				</button>
				{done && chosen && (
					<>
						<button type='button' onClick={() => onAccept({ mode: 'update', buddyId: chosen.id })} className='mono text-xs border border-[#E91E63]/40 hover:bg-[#E91E63]/10 text-[#E91E63] px-3 rounded-sm transition min-h-[44px]'>
							{t('app.share.receive.accept_keep_empty')}
						</button>
						<button type='button' onClick={() => onAccept({ mode: 'remove', buddyId: chosen.id })} className='mono text-xs bg-[#E91E63]/20 hover:bg-[#E91E63]/30 text-[#E91E63] px-3 rounded-sm transition min-h-[44px]'>
							{t('app.share.receive.accept_remove', { params: { buddy: chosen.name } })}
						</button>
					</>
				)}
				{!done && (
					<button
						type='button'
						disabled={!pick || (pick === 'new' && !cleanTag)}
						onClick={() => onAccept(pick === 'new' ? { mode: 'new', tagPrefix: cleanTag } : { mode: 'update', buddyId: pick })}
						className='mono text-xs bg-[#E91E63]/20 hover:bg-[#E91E63]/30 disabled:opacity-40 disabled:cursor-not-allowed text-[#E91E63] px-3 rounded-sm transition min-h-[44px]'
					>
						{pick === 'new' ? t('app.share.receive.accept_add') : t('app.share.receive.accept_update')}
					</button>
				)}
			</div>
		</Dialog>
	);
}

// One-time popup after applyNewReleases put new releases on a wish list: the
// user's own friend-collect list and/or a friend's buddy list from a wish link.
// The species are already on; the popup keeps the change visible and says
// where to switch it off. Green, the friend-collect "both" accent: something
// was added, nothing was lost.
function NewReleaseNotice({ notices, outputLocale, onClose }) {
	const { t } = useTranslation();
	if (!notices || notices.length === 0) return null;
	const names = (list) => list.map((sp) => capFirst(speciesForOutput(sp, outputLocale))).join(', ');
	return (
		<Dialog onClose={onClose} label={t('app.new_releases.title')} className='border border-[#27AE60]/40 rounded-lg w-full max-w-md max-h-[80vh] overflow-y-auto shadow-2xl p-5 space-y-4'>
				<h2 className='mono text-base font-semibold text-[#27AE60]'>{t('app.new_releases.title')}</h2>
				<ul className='space-y-2 border border-[#27AE60]/40 rounded-sm p-3 bg-[#27AE60]/5'>
					{notices.map((n) => (
						<li key={n.buddyId || 'own'} className='mono text-xs text-[#E6EDF3]'>
							<span className='text-[#8090A0]'>
								{n.buddyId
									? t('app.new_releases.for_buddy', { params: { name: n.name } })
									: t('app.new_releases.own_list')}
							</span>{' '}
							{names(n.species)}
						</li>
					))}
				</ul>
				<p className='mono text-xs text-[#8090A0] leading-relaxed'>{t('app.new_releases.body')}</p>
				<div className='flex justify-end'>
					<button
						onClick={onClose}
						className='mono text-xs bg-[#27AE60]/20 hover:bg-[#27AE60]/30 text-[#27AE60] px-3 py-1.5 rounded-sm transition'
					>
						{t('app.regional_sync.ok')}
					</button>
				</div>
		</Dialog>
	);
}

// Popup when a step-3 hundo/lucky add covers a curated friend-collect target:
// fully covered targets drop out of the friend string automatically, and under
// 'both' focus a one-goal add is reported as partial progress (target stays
// until the other goal lands). Same event-driven pattern as
// HundoRegionalNotice above, purple-themed to match the 4★ badge language.
function FriendCollectCoveredNotice({ notices, onClose }) {
	const { t } = useTranslation();
	if (!notices || notices.length === 0) return null;
	const anyFull = notices.some((n) => n.nowFullyCovered);
	const anyPartial = notices.some((n) => !n.nowFullyCovered);
	return (
		<Dialog onClose={onClose} label={t('app.friend_covered.title')} className='border border-[#9B59B6]/40 rounded-lg w-full max-w-md max-h-[80vh] overflow-y-auto shadow-2xl p-5 space-y-4'>
				<h2 className='mono text-base font-semibold text-[#9B59B6]'>{t('app.friend_covered.title')}</h2>
				<ul className='space-y-1 border border-[#9B59B6]/40 rounded-sm p-3 bg-[#9B59B6]/5'>
					{notices.map((n) => (
						<li key={`${n.species}-${n.goal}`} className='mono text-xs text-[#E6EDF3] flex items-baseline gap-2'>
							<span className={n.goal === 'hundo' ? 'text-[#9B59B6]' : 'text-[#F5B82E]'}>
								{n.goal === 'hundo' ? '4★' : '✦'}
							</span>
							{capFirst(n.species)}
							{n.via && (
								<span className='text-[#8090A0]'>
									{t('app.friend_covered.via', { params: { species: capFirst(n.via) } })}
								</span>
							)}
							{!n.nowFullyCovered && (
								<span className='text-[#8090A0]'>{t('app.friend_covered.partial_tag')}</span>
							)}
						</li>
					))}
				</ul>
				{anyFull && <p className='mono text-xs text-[#8090A0] leading-relaxed'>{t('app.friend_covered.body')}</p>}
				{anyPartial && (
					<p className='mono text-xs text-[#8090A0] leading-relaxed'>{t('app.friend_covered.body_partial')}</p>
				)}
				<div className='flex justify-end'>
					<button
						onClick={onClose}
						className='mono text-xs bg-[#9B59B6]/20 hover:bg-[#9B59B6]/30 text-[#9B59B6] px-3 py-1.5 rounded-sm transition'
					>
						{t('app.regional_sync.ok')}
					</button>
				</div>
		</Dialog>
	);
}

// One-time popup after the regional catalog sync added protections to a
// returning user's config (see mergeImportedConfig). Lists what changed so the
// "magic behind the scenes" stays visible; the entries are already active, the
// user only decides whether to review them in the regionals step.
function RegionalSyncNotice({ notices, onClose, onShowChangelog }) {
	const { t } = useTranslation();
	if (!notices || notices.length === 0) return null;
	return (
		<Dialog onClose={onClose} label={t('app.regional_sync.title')} className='border border-[#2D3A47] rounded-lg w-full max-w-md max-h-[80vh] overflow-y-auto shadow-2xl p-5 space-y-4'>
				<h2 className='mono text-base font-semibold text-[#E6EDF3]'>{t('app.regional_sync.title')}</h2>
				<p className='mono text-xs text-[#8090A0] leading-relaxed'>{t('app.regional_sync.body')}</p>
				<ul className='space-y-1'>
					{notices.map((n, i) => (
						<li key={i} className='mono text-xs text-[#E6EDF3] flex items-baseline gap-2'>
							<span className='text-[#E67E22]'>+</span>
							<span className='text-[#8090A0]'>{t(REGIONAL_GROUPS[n.group]?.labelKey || n.group)}:</span>
							{n.kind === 'group' ? t('app.regional_sync.whole_group') : capFirst(n.species)}
						</li>
					))}
				</ul>
				<div className='flex gap-2 justify-end'>
					<button
						onClick={onShowChangelog}
						className='mono text-xs text-[#8090A0] hover:text-[#E6EDF3] px-3 py-1.5 rounded-sm border border-[#2D3A47] transition'
					>
						{t('app.regional_sync.changelog_button')}
					</button>
					<button
						onClick={onClose}
						className='mono text-xs bg-[#E67E22]/20 hover:bg-[#E67E22]/30 text-[#E67E22] px-3 py-1.5 rounded-sm transition'
					>
						{t('app.regional_sync.ok')}
					</button>
				</div>
		</Dialog>
	);
}

// "What's new" panel fed by src/data/changelog.json (ids + dates only — the
// user-facing text lives in the app locale bundles under
// app.changelog.entry.<id>.*, so entries localize like everything else).
function ChangelogModal({ open, onClose }) {
	const { t } = useTranslation();
	if (!open) return null;
	return (
		<Dialog onClose={onClose} label={t('app.changelog.title')} className='border border-[#2D3A47] rounded-lg w-full max-w-lg max-h-[80vh] overflow-y-auto shadow-2xl'>
				<div
					style={{ backgroundColor: '#0F1419' }}
					className='sticky top-0 border-b border-[#1F2933] px-5 py-3 flex items-center justify-between'
				>
					<h2 className='mono text-base font-semibold text-[#E6EDF3]'>{t('app.changelog.title')}</h2>
					<button
						onClick={onClose}
						aria-label={t('app.modal.changelog.close_aria')}
						className='text-[#8090A0] hover:text-[#E6EDF3] transition p-1'
					>
						<X size={18} />
					</button>
				</div>
				<div className='p-5 space-y-4'>
					{CHANGELOG.map((entry) => (
						<div key={entry.id} className='border border-[#1F2933] rounded-sm p-3 space-y-1'>
							<div className='flex items-baseline gap-2'>
								<span className='mono text-sm text-[#E6EDF3] font-semibold'>
									{t(`app.changelog.entry.${entry.id}.title`)}
								</span>
								<span className='mono text-[10px] text-[#8090A0] ml-auto'>{entry.date}</span>
							</div>
							<p className='mono text-xs text-[#8090A0] leading-relaxed'>
								{t(`app.changelog.entry.${entry.id}.body`)}
							</p>
						</div>
					))}
				</div>
		</Dialog>
	);
}

// A text or number field that keeps what the user types and commits on blur
// or Enter, so clearing it to retype doesn't snap the stored value back to its
// default mid-edit ("6" → clear → "6" → "64").
// Callers always name it; the label is a named prop so it lands on the input.
function DraftInput({ value, onCommit, 'aria-label': ariaLabel, ...props }) {
	const [draft, setDraft] = useState(String(value ?? ''));
	useEffect(() => setDraft(String(value ?? '')), [value]);
	const commit = () => {
		if (draft !== String(value ?? '')) onCommit(draft);
	};
	return (
		<input
			{...props}
			aria-label={ariaLabel}
			value={draft}
			onChange={(e) => setDraft(e.target.value)}
			onBlur={commit}
			onKeyDown={(e) => {
				if (e.key === 'Enter') e.currentTarget.blur();
			}}
		/>
	);
}

// The tagging scheme (spec: "Tagging scheme"): one row per job with its tag,
// renamable, a #tag search to copy, and a warning when the name is a search
// keyword in the game language or prefix-matches another job's tag.
function JobTagsPanel({ config, setConfig, copied, copyToClipboard, t }) {
	const { outputLocale } = useTranslation();
	const tags = jobTagsOf(config);
	const activeBuddies = (config.buddies || []).filter((b) => b.active !== false && bareTagPrefix(b.tagPrefix));
	// As the game sees them: the filter drops one leading `#` from a stored prefix.
	const buddyPrefixes = activeBuddies.map((b) => bareTagPrefix(b.tagPrefix));
	// tagClashes on the job rows covers a job tag prefix-matching a buddy's;
	// buddy against buddy is only checked here.
	const buddyClashes = buddyPrefixClashPairs(activeBuddies);
	const allTags = [...JOB_TAG_ORDER.filter((j) => j !== 'promised').map((j) => tags[j]), ...buddyPrefixes, config.fernTauschTagName].filter(Boolean);
	const rename = (job, raw) => {
		const v = raw.trim().replace(/^#+/, '');
		setConfig((prev) => {
			// Tradebait can't be blank: every trade filter keys off it.
			if (job === 'trade') return v ? { ...prev, basarTagName: v } : prev;
			const next = { ...(prev.jobTags || {}) };
			if (!v.trim() || v === JOB_TAG_DEFAULTS[job]) delete next[job];
			else next[job] = v;
			return { ...prev, jobTags: next };
		});
	};
	return (
		<details className='rounded-md border border-[#1F2933] bg-[#0E141A]'>
			<summary className='list-none cursor-pointer p-3 flex items-start gap-3'>
				<TileIcon icon={Tag} accent='#5EAFC5' />
				<span className='min-w-0 flex-1'>
					<span className='mono text-sm font-semibold text-[#E6EDF3]'>{t('app.tags.title')}</span>
					<span className='block mono text-xs text-[#8B98A5] mt-1 leading-relaxed'>{t('app.tags.hint')}</span>
					<span className='block mono text-[11px] text-[#5EAFC5] mt-1'>{JOB_TAG_ORDER.filter((j) => j !== 'promised').map((j) => `#${tags[j]}`).join(' · ')}</span>
				</span>
				<ChevronRight size={14} className='text-[#8090A0] details-arrow shrink-0 mt-1' aria-hidden='true' />
			</summary>
			<ul className='space-y-4 px-3 pb-3 pt-3 border-t border-[#1F2933]'>
				{JOB_TAG_ORDER.map((job) => {
					const label = t(`app.tags.${job}.label`);
					if (job === 'promised') {
						const shown = [...buddyPrefixes, config.fernTauschTagName].filter(Boolean);
						return (
							<li key={job} className='border-l-2 border-[#1F2933] pl-3'>
								<div className='mono text-sm text-[#E6EDF3]'>{label}</div>
								<p className='mono text-xs text-[#8B98A5] leading-relaxed'>{t('app.tags.promised.hint')}</p>
								<p className='mono text-xs text-[#5EAFC5] mt-1'>{shown.length ? shown.map((x) => `#${x}`).join(' · ') : '#Trade-<Name>'}</p>
								{buddyClashes.map(([a, b]) => (
									<p key={`${a}|${b}`} role='alert' className='mono text-[11px] text-[#F5B82E] mt-1'>
										{t('app.tags.promised.buddy_clash', { params: { a, b } })}
									</p>
								))}
							</li>
						);
					}
					const tag = tags[job];
					const clash = tagClashes(tag, allTags, outputLocale);
					const copyKey = `jobtag_${job}`;
					return (
						<li key={job} className='border-l-2 border-[#1F2933] pl-3'>
							<div className='mono text-sm text-[#E6EDF3]'>
								{label}
								{(job === 'evolve' || job === 'crush') && (
									<span className='ml-2 text-[10px] uppercase tracking-wide text-[#8090A0]'>{t('app.tags.temporary')}</span>
								)}
							</div>
							<p className='mono text-xs text-[#8B98A5] leading-relaxed'>{t(`app.tags.${job}.hint`)}</p>
							<div className='flex flex-wrap items-center gap-2 mt-1.5'>
								<label className='mono text-[11px] text-[#8090A0] flex items-center gap-1'>
									<span aria-hidden='true'>#</span>
									<DraftInput
										type='text'
										value={tag}
										onCommit={(v) => rename(job, v)}
										aria-label={`${label}: ${t('app.tags.name')}`}
										className='mono text-sm w-40 min-h-[32px] bg-[#1F2933] border border-[#2D3A47] focus:border-[#5EAFC5] outline-hidden px-2 rounded-sm text-[#E6EDF3]'
									/>
								</label>
								<button
									type='button'
									onClick={() => copyToClipboard(copyKey, `#${tag}`)}
									className='mono text-xs min-h-[32px] px-2.5 rounded-sm bg-[#1F2933] text-[#5EAFC5] hover:bg-[#2D3A47]'
									aria-label={`${t('app.tags.copy')}: #${tag}`}
								>
									{copied[copyKey] ? t('app.tags.copied') : t('app.tags.copy')}
								</button>
							</div>
							{clash.keyword && (
								<p role='alert' className='mono text-[11px] text-[#F5B82E] mt-1'>{t('app.tags.keyword_clash', { params: { tag } })}</p>
							)}
							{clash.prefixOf.length > 0 && (
								<p role='alert' className='mono text-[11px] text-[#F5B82E] mt-1'>
									{t('app.tags.prefix_clash', { params: { tag, other: clash.prefixOf.join(', #') } })}
								</p>
							)}
						</li>
					);
				})}
				{config.expertMode && (
					<li className='border-l-2 border-[#1F2933] pl-3'>
						<div className='mono text-sm text-[#E6EDF3]'>
							{t('app.tags.frustration.label')}
							<span className='ml-2 text-[10px] uppercase tracking-wide text-[#8090A0]'>{t('app.tags.temporary')}</span>
						</div>
						<p className='mono text-xs text-[#8B98A5] leading-relaxed'>{t('app.tags.frustration.hint')}</p>
						<label className='mono text-[11px] text-[#8090A0] flex items-center gap-1 mt-1.5'>
							<span aria-hidden='true'>#</span>
							<DraftInput
								type='text'
								value={config.removeFrustrationTagName || ''}
								onCommit={(v) => setConfig((prev) => ({ ...prev, removeFrustrationTagName: v.trim().replace(/^#+/, '') }))}
								placeholder={t('app.modal.tags.frustration_placeholder')}
								aria-label={`${t('app.tags.frustration.label')}: ${t('app.tags.name')}`}
								className='mono text-sm w-40 min-h-[32px] bg-[#1F2933] border border-[#2D3A47] focus:border-[#5EAFC5] outline-hidden px-2 rounded-sm text-[#E6EDF3]'
							/>
						</label>
					</li>
				)}
			</ul>
		</details>
	);
}

// The spec's budget table under Sorting → settings, as three fold-outs
// (collection, battle, stock). Each row reads as a sentence with its numbers
// inline: bold text in simple mode, small inputs in expert mode. The reason
// sits behind a "why". Setting a number back to its default drops the override.
function BudgetsEditor({ config, setConfig, t }) {
	const expert = !!config.expertMode;
	const b = effectiveBudgets(config);
	const overrides = config.budgets || {};
	const setBudget = (k, raw) => {
		const v = Number.parseInt(raw, 10);
		if (!Number.isInteger(v) || v < 0) return;
		setConfig((prev) => {
			const next = { ...(prev.budgets || {}) };
			if (v === BUDGET_DEFAULTS[k]) delete next[k];
			else next[k] = v;
			return { ...prev, budgets: next };
		});
	};
	// The rule's template with each {key} swapped for its number or its input.
	const sentence = (row) => {
		const label = t(`app.budget.${row.job}.label`);
		return t(`app.budget.${row.job}.rule`)
			.split(/(\{\w+\})/)
			.map((part, i) => {
				const m = part.match(/^\{(\w+)\}$/);
				if (!m || !(m[1] in b)) return part;
				const k = m[1];
				if (!expert) return <strong key={i} className='text-[#E6EDF3]'>{b[k]}</strong>;
				return (
					<DraftInput
						key={i}
						type='number'
						min={0}
						step={k === 'xxlScore' ? 10 : 1}
						value={b[k]}
						onCommit={(v) => setBudget(k, v)}
						aria-label={`${label}: ${t(`app.budget.word.${BUDGET_KEY_WORD[k]}`)}`}
						className={`mono text-sm min-h-[28px] px-1 mx-0.5 rounded-sm bg-[#1F2933] border text-[#E6EDF3] focus:border-[#5EAFC5] outline-hidden ${
							k === 'xxlScore' ? 'w-20' : 'w-12'
						} ${k in overrides ? 'border-[#F5B82E]' : 'border-[#2D3A47]'}`}
					/>
				);
			});
	};
	return (
		<div className='space-y-2'>
			<h3 className='mono text-xs uppercase tracking-widest text-[#5EAFC5] font-semibold'>{t('app.budget.title')}</h3>
			<p className='mono text-xs text-[#8B98A5] leading-relaxed'>
				{t(expert ? 'app.budget.hint_expert' : 'app.budget.hint_simple')}
			</p>
			{BUDGET_GROUPS.map((group) => {
				const rows = BUDGET_ROWS.filter((r) => r.group === group);
				const changed = rows.flatMap((r) => r.keys).filter((k) => k in overrides).length;
				return (
					<details key={group} className='rounded-md border border-[#1F2933] bg-[#0E141A]'>
						<summary className='list-none cursor-pointer p-3 flex items-center gap-2'>
							<span className='mono text-sm font-semibold text-[#E6EDF3] flex-1'>{t(`app.budget.group.${group}`)}</span>
							{changed > 0 && (
								<span className='mono text-[10px] text-[#F5B82E]'>{t('app.budget.changed', { params: { count: changed } })}</span>
							)}
							<ChevronRight size={14} className='text-[#8090A0] details-arrow' aria-hidden='true' />
						</summary>
						<ul className='px-3 pb-3 pt-2 space-y-2.5 border-t border-[#1F2933]'>
							{rows.map((row) => (
								<li key={row.job} className='mono text-xs leading-relaxed text-[#8B98A5]'>
									<span className='text-[#E6EDF3]'>{t(`app.budget.${row.job}.label`)}</span>
									{': '}
									{sentence(row)}
									<details className='inline-block align-top ml-1.5'>
										<summary className='list-none cursor-pointer inline text-[10.5px] text-[#5EAFC5] hover:text-[#E6EDF3]'>
											{t('app.budget.why')}
										</summary>
										<span className='block text-[11px] text-[#8090A0] mt-1'>{t(`app.budget.${row.job}.why`)}</span>
									</details>
								</li>
							))}
						</ul>
					</details>
				);
			})}
			{expert && Object.keys(overrides).length > 0 && (
				<button
					type='button'
					onClick={() => setConfig((prev) => ({ ...prev, budgets: {} }))}
					className='mono text-xs mt-2 px-3 py-1.5 rounded-sm bg-[#1F2933] text-[#E6EDF3] hover:bg-[#2D3A47]'
				>
					{t('app.budget.reset')}
				</button>
			)}
		</div>
	);
}

// Tag names the trade filters key off (trade bazaar, distant trades, and in
// expert mode the Frustration and EvoSwap working tags). Lived in the global
// settings modal; now under Trade and friends → settings.
function TradeTagSettings({ config, set }) {
	const fid = useId();
	const { t } = useTranslation();
	const expert = !!config.expertMode;
	return (
		<>
			{/* Trade tags */}
			<div>
				<SettingsTitle>{t('app.modal.tags.section_title')}</SettingsTitle>
				<div className='grid grid-cols-1 md:grid-cols-2 gap-3'>
					<div>
						<label htmlFor={`${fid}-basar`} className='mono text-[10.5px] text-[#8090A0] block mb-1'>
							{t('app.modal.tags.basar_label')}
						</label>
						<input id={`${fid}-basar`}
							type='text'
							value={config.basarTagName || ''}
							onChange={(e) => set('basarTagName', e.target.value)}
							placeholder={t('app.modal.tags.basar_placeholder')}
							className='mono text-sm w-full bg-[#1F2933] border border-[#2D3A47] focus:border-[#5EAFC5] outline-hidden px-2 py-1.5 rounded-sm text-[#E6EDF3]'
						/>
						<div className='mono text-[10px] text-[#8090A0] mt-1'>
							{t('app.modal.tags.basar_clause')}{' '}
							<code className='text-[#5EAFC5]'>!#{config.basarTagName || '?'}</code>
						</div>
					</div>
					<div>
						<label htmlFor={`${fid}-fern`} className='mono text-[10.5px] text-[#8090A0] block mb-1'>
							{t('app.modal.tags.fern_label')}
						</label>
						<input id={`${fid}-fern`}
							type='text'
							value={config.fernTauschTagName || ''}
							onChange={(e) => set('fernTauschTagName', e.target.value)}
							placeholder={t('app.modal.tags.fern_placeholder')}
							className='mono text-sm w-full bg-[#1F2933] border border-[#2D3A47] focus:border-[#5EAFC5] outline-hidden px-2 py-1.5 rounded-sm text-[#E6EDF3]'
						/>
						<div className='mono text-[10px] text-[#8090A0] mt-1'>
							{t('app.modal.tags.fern_help')}
						</div>
					</div>
					{expert && (
						<div>
							<label htmlFor={`${fid}-evoswap`} className='mono text-[10.5px] text-[#8090A0] block mb-1'>
								{t('app.modal.tags.evo_swap_label')}
							</label>
							<input id={`${fid}-evoswap`}
								type='text'
								value={config.evoSwapTagName || ''}
								onChange={(e) => set('evoSwapTagName', e.target.value)}
								placeholder={t('app.modal.tags.evo_swap_placeholder')}
								className='mono text-sm w-full bg-[#1F2933] border border-[#2D3A47] focus:border-[#5EAFC5] outline-hidden px-2 py-1.5 rounded-sm text-[#E6EDF3]'
							/>
							<div className='mono text-[10px] text-[#8090A0] mt-1'>
								{t('app.modal.tags.evo_swap_help')}
							</div>
						</div>
					)}
				</div>
			</div>
		</>
	);
}

// League tags (ⓤ ⓖ ⓛ and the like): PvP keepers the trash filter protects. Expert
// only, under Battle → settings with the rest of PvP.
function LeagueTagSettings({ config, set }) {
	const { t } = useTranslation();
	if (!config.expertMode) return null;
	return (
		<div>
			<SettingsTitle>{t('app.modal.league.section_title')}</SettingsTitle>
			<input
				type='text'
				value={config.leagueTags || ''}
				onChange={(e) => set('leagueTags', e.target.value)}
				placeholder={t('app.modal.league.placeholder')}
				aria-label={t('app.modal.league.section_title')}
				className='mono text-sm w-full bg-[#1F2933] border border-[#2D3A47] focus:border-[#5EAFC5] outline-hidden px-2 py-1.5 rounded-sm text-[#E6EDF3]'
			/>
			<div className='mono text-[10px] text-[#8090A0] mt-1'>{t('app.modal.league.help')}</div>
		</div>
	);
}

// Expert-only trash protections that are typed rather than toggled: custom
// protected tags and the numeric safety nets. Lived in the global settings
// modal; now under Catching → settings, next to the toggles. (League tags are
// PvP, under Battle → settings.)
function ExpertProtectionSettings({ config, set }) {
	const { t } = useTranslation();
	const expert = !!config.expertMode;
	return (
		<>
			{expert && (
				<>
					{/* Custom tags */}
					<div>
						<SettingsTitle>{t('app.modal.custom_tags.section_title')}</SettingsTitle>
						<input
							type='text'
							value={config.customProtectedTags || ''}
							onChange={(e) => set('customProtectedTags', e.target.value)}
							placeholder={t('app.modal.custom_tags.placeholder')}
							aria-label={t('app.modal.custom_tags.section_title')}
							className='mono text-sm w-full bg-[#1F2933] border border-[#2D3A47] focus:border-[#5EAFC5] outline-hidden px-2 py-1.5 rounded-sm text-[#E6EDF3]'
						/>
						<div className='mono text-[10px] text-[#8090A0] mt-1'>
							{t('app.modal.custom_tags.help')}
						</div>
					</div>

					{/* Safety nets */}
					<div>
						<SettingsTitle>{t('app.modal.safety.section_title')}</SettingsTitle>
						<div className='grid grid-cols-1 md:grid-cols-2 gap-3'>
							<NumField
								label={t('app.modal.safety.cp_label')}
								value={config.cpCap}
								onChange={(v) => set('cpCap', +v || 0)}
								hint={t('app.modal.safety.cp_hint')}
							/>
							<NumField
								label={t('app.modal.safety.age_label')}
								value={config.ageScopeDays}
								onChange={(v) => set('ageScopeDays', +v || 0)}
								hint={t('app.modal.safety.age_hint')}
							/>
							<NumField
								label={t('app.modal.safety.distance_label')}
								value={config.distanceProtect}
								onChange={(v) => set('distanceProtect', +v || 0)}
								hint={t('app.modal.safety.distance_hint')}
							/>
							<NumField
								label={t('app.modal.safety.lucky_year_label')}
								value={config.luckyEligibleYear}
								onChange={(v) => set('luckyEligibleYear', +v || 0)}
								hint={t('app.modal.safety.lucky_year_hint')}
							/>
						</div>
					</div>
				</>
			)}
		</>
	);
}

function SettingsModal({ open, onClose, config, setConfig, onResetAll, resetArmed, onExport, onImport, syncOut, onPasteSyncLink, onRunSetup }) {
	// Base for the htmlFor/id pairs below: every label in this modal is a
	// sibling of its control, so none of them named anything without one.
	const fid = useId();
	const { t, locale, setLocale, outputLocale, setOutputLocale, locales } = useTranslation();
	if (!open) return null;
	function set(k, v) {
		setConfig({ ...config, [k]: v });
	}
	const expert = !!config.expertMode;
	const modeLabel = expert ? t('app.modal.settings.mode_expert') : t('app.modal.settings.mode_normal');
	// Only relevant when the user is in expert mode — otherwise the output
	// locale auto-follows the UI locale and there's no mismatch to surface.
	const localeMismatch = expert && outputLocale !== locale;

	return (
		<Dialog onClose={onClose} label={t('app.modal.settings.title')} className='border border-[#2D3A47] rounded-lg w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-2xl'>
				<div
					style={{ backgroundColor: '#0F1419' }}
					className='sticky top-0 border-b border-[#1F2933] px-5 py-3 flex items-center justify-between'
				>
					<h2 className='mono text-base font-semibold text-[#E6EDF3]'>{t('app.modal.settings.title')}</h2>
					<button
						onClick={onClose}
						aria-label={t('app.modal.settings.close_aria')}
						className='text-[#8090A0] hover:text-[#E6EDF3] transition p-1'
					>
						<X size={18} />
					</button>
				</div>

				<div className='p-5 space-y-6'>
					{/* Language */}
					<div>
						<div className='mono text-[10.5px] uppercase tracking-wider text-[#8090A0] mb-2'>
							{t('app.modal.language.section_title')}
						</div>
						<div className={`grid gap-3 ${expert ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1'}`}>
							<div>
								<label htmlFor={`${fid}-ui`} className='mono text-[10.5px] text-[#8090A0] block mb-1'>
									{t('app.modal.language.ui_label')}
								</label>
								<select id={`${fid}-ui`}
									value={locale}
									onChange={(e) => setLocale(e.target.value)}
									className='mono text-sm w-full bg-[#1F2933] border border-[#2D3A47] focus:border-[#5EAFC5] outline-hidden px-2 py-1.5 rounded-sm text-[#E6EDF3]'
								>
									{Object.entries(locales).map(([code, info]) => (
										<option key={code} value={code}>
											{info.label}
										</option>
									))}
								</select>
								<div className='mono text-[10px] text-[#8090A0] mt-1'>
									{t('app.modal.language.ui_help')}
								</div>
							</div>
							{expert && (
								<div>
									<label htmlFor={`${fid}-out-lang`} className='mono text-[10.5px] text-[#8090A0] block mb-1'>
										{t('app.modal.language.output_label')}
									</label>
									<select
										id={`${fid}-out-lang`}
										value={outputLocale}
										onChange={(e) => setOutputLocale(e.target.value)}
										className='mono text-sm w-full bg-[#1F2933] border border-[#2D3A47] focus:border-[#5EAFC5] outline-hidden px-2 py-1.5 rounded-sm text-[#E6EDF3]'
									>
										{Object.entries(locales).map(([code, info]) => (
											<option key={code} value={code}>
												{info.label}
											</option>
										))}
									</select>
									<div className='mono text-[10px] text-[#8090A0] mt-1'>
										{t('app.modal.language.output_help')}
									</div>
								</div>
							)}
						</div>
						{localeMismatch && (
							<div className='mono text-[10.5px] text-[#F5B82E] mt-2 leading-relaxed'>
								{t('app.modal.language.output_mismatch', {
									params: {
										ui: locales[locale]?.label || locale,
										output: locales[outputLocale]?.label || outputLocale,
									},
								})}
							</div>
						)}
					</div>

					{/* Mode toggle */}
					<div className='flex items-center justify-between border border-[#2D3A47] rounded-sm p-3'>
						<div>
							<div className='mono text-sm text-[#E6EDF3]'>
								{t('app.modal.settings.mode_label', { params: { mode: modeLabel } })}
							</div>
							<div className='mono text-[11px] text-[#8090A0] mt-0.5'>
								{expert
									? t('app.modal.settings.mode_expert_help')
									: t('app.modal.settings.mode_normal_help')}
							</div>
						</div>
						<button
							onClick={() => set('expertMode', !expert)}
							aria-pressed={!!expert}
							className={`mono text-xs px-3 py-1.5 rounded-sm transition ${
								expert
									? 'bg-[#F5B82E] text-[#0F1419]'
									: 'bg-[#1F2933] text-[#E6EDF3] hover:bg-[#2D3A47]'
							}`}
						>
							{expert ? t('app.modal.settings.mode_to_normal') : t('app.modal.settings.mode_to_expert')}
						</button>
					</div>


					{/* Setup wizard — runs once on first visit; every step's editors also
					    live in the filter areas' settings. This brings the walk-through back. */}
					{onRunSetup && (
						<div className='flex items-center justify-between gap-3 border border-[#2D3A47] rounded-sm p-3'>
							<div>
								<div className='mono text-sm text-[#E6EDF3]'>{t('app.modal.settings.setup_label')}</div>
								<div className='mono text-[11px] text-[#8090A0] mt-0.5'>{t('app.modal.settings.setup_help')}</div>
							</div>
							<button
								type='button'
								onClick={onRunSetup}
								className='mono text-xs shrink-0 px-3 py-1.5 rounded-sm transition bg-[#1F2933] text-[#E6EDF3] hover:bg-[#2D3A47]'
							>
								{t('app.modal.settings.setup_button')}
							</button>
						</div>
					)}

					{/* Storage persistence — request "permanent" storage status so the
              browser doesn't evict our localStorage under pressure or on
              "delete site data on quit" settings. Hidden when the Storage
              API isn't available. */}
					<StoragePersistenceSection />

					{/* Home screen — surface PWA install when the browser exposes
              beforeinstallprompt, otherwise point to the manual install
              menu. Sits next to Storage Persistence because both help
              Firefox Mobile keep state across sessions. */}
					<HomeScreenSection />

					{/* Backup & Restore — JSON file round-trip for cross-device / browser-wipe recovery */}
					<BackupRestoreSection onExport={onExport} onImport={onImport} />

					{/* Sync link — the same data as the backup, in a link for the user's other devices */}
					<SyncLinkSection syncOut={syncOut} onPaste={onPasteSyncLink} />

					{/* Danger zone */}
					<div className='pt-4 border-t border-[#1F2933]'>
						<div className='mono text-[10.5px] uppercase tracking-wider text-[#FF6B5B] mb-2'>
							{t('app.modal.danger.section_title')}
						</div>
						<button
							onClick={onResetAll}
							className={`mono text-xs px-3 py-1.5 rounded-sm transition flex items-center gap-1.5 ${
								resetArmed
									? 'bg-[#E74C3C] text-white'
									: 'bg-[#1F2933] text-[#FF6B5B] hover:bg-[#2D3A47]'
							}`}
						>
							<RotateCcw size={11} />
							{resetArmed ? t('app.modal.danger.reset_armed') : t('app.modal.danger.reset_button')}
						</button>
						<div className='mono text-[10px] text-[#8090A0] mt-1.5'>{t('app.modal.danger.reset_help')}</div>
					</div>
				</div>
		</Dialog>
	);
}

// ─── STORAGE PERSISTENCE ────────────────────────────────────────────────────

// Surfaces and triggers the Storage API's persist() request. Some browsers
// (notably Firefox with "Persistent storage = ask to allow") will keep
// localStorage durable across sessions only if we explicitly ask. Without
// the request, our state is "best effort" — eligible for eviction under
// pressure, or wiped by "delete site data on quit"-style settings.
//
// `persist()` is a request, not a guarantee. Firefox may prompt, may grant
// silently, or may defer until storage is under pressure — we just call it
// and reflect whatever comes back. Chrome auto-grants based on heuristics
// (bookmarks, install-as-PWA), so the button is mostly a no-op there but
// harmless. The whole row hides itself when the Storage API is absent
// (Safari ≤14, very old browsers) — no point showing a control we can't
// drive.
function StoragePersistenceSection() {
	const { t } = useTranslation();
	// null = API unsupported or check pending; true/false = current state.
	const [persisted, setPersisted] = useState(null);
	const [requesting, setRequesting] = useState(false);

	useEffect(() => {
		if (!navigator.storage?.persisted) return;
		navigator.storage.persisted().then(setPersisted, () => setPersisted(null));
	}, []);

	async function request() {
		if (!navigator.storage?.persist) return;
		setRequesting(true);
		try {
			const granted = await navigator.storage.persist();
			if (typeof granted === 'boolean') setPersisted(granted);
		} catch {
			// browser-level rejection just leaves the row showing the request button
		} finally {
			setRequesting(false);
		}
	}

	if (persisted === null) return null;

	return (
		<div className='pt-4 border-t border-[#1F2933]'>
			<div className='mono text-[10.5px] uppercase tracking-wider text-[#8090A0] mb-2'>
				{t('app.modal.storage.section_title')}
			</div>
			{persisted ? (
				<div className='mono text-xs text-[#3FB67A]'>{t('app.modal.storage.persisted_status')}</div>
			) : isIOSNonStandalone() ? (
				<div className='mono text-xs text-[#D89A4A]'>{t('app.modal.storage.ios_safari_hint')}</div>
			) : (
				<>
					<button
						onClick={request}
						disabled={requesting}
						className='mono text-xs px-3 py-1.5 rounded-sm transition bg-[#1F2933] text-[#5EAFC5] hover:bg-[#2D3A47] disabled:opacity-50'
					>
						{requesting ? t('app.modal.storage.requesting') : t('app.modal.storage.request_button')}
					</button>
					<div className='mono text-[10px] text-[#8090A0] mt-1.5'>{t('app.modal.storage.help')}</div>
				</>
			)}
		</div>
	);
}

// Mirrors StoragePersistenceSection: surfaces the PWA install affordance
// when the browser fires beforeinstallprompt (Chromium / Edge / Android
// Chrome). iOS Safari and desktop Firefox never fire the event, so we fall
// back to a one-line pointer at the browser's own install menu. Listening
// for `appinstalled` lets us flip to the success state without a reload.
function HomeScreenSection() {
	const { t } = useTranslation();
	const [installed, setInstalled] = useState(
		() =>
			(typeof window !== 'undefined' && window.matchMedia?.('(display-mode: standalone)').matches) ||
			window.navigator.standalone === true,
	);
	const [installPrompt, setInstallPrompt] = useState(null);
	const [installing, setInstalling] = useState(false);

	useEffect(() => {
		function onBeforeInstallPrompt(e) {
			e.preventDefault();
			setInstallPrompt(e);
		}
		function onAppInstalled() {
			setInstalled(true);
			setInstallPrompt(null);
		}
		window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt);
		window.addEventListener('appinstalled', onAppInstalled);
		return () => {
			window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt);
			window.removeEventListener('appinstalled', onAppInstalled);
		};
	}, []);

	async function install() {
		if (!installPrompt) return;
		setInstalling(true);
		try {
			await installPrompt.prompt();
			await installPrompt.userChoice;
		} catch {
			// user dismiss / browser-level reject — nothing to recover, the
			// event is single-use either way
		} finally {
			setInstalling(false);
			setInstallPrompt(null);
		}
	}

	return (
		<div className='pt-4 border-t border-[#1F2933]'>
			<div className='mono text-[10.5px] uppercase tracking-wider text-[#8090A0] mb-2'>
				{t('app.modal.home_screen.section_title')}
			</div>
			{installed ? (
				<div className='mono text-xs text-[#3FB67A]'>{t('app.modal.home_screen.installed_status')}</div>
			) : installPrompt ? (
				<>
					<button
						onClick={install}
						disabled={installing}
						className='mono text-xs px-3 py-1.5 rounded-sm transition bg-[#1F2933] text-[#5EAFC5] hover:bg-[#2D3A47] disabled:opacity-50'
					>
						{installing ? t('app.modal.home_screen.installing') : t('app.modal.home_screen.install_button')}
					</button>
					<div className='mono text-[10px] text-[#8090A0] mt-1.5'>
						{t('app.modal.home_screen.install_help')}
					</div>
				</>
			) : (
				<div className='mono text-[10px] text-[#8090A0]'>{t('app.modal.home_screen.fallback_help')}</div>
			)}
		</div>
	);
}

// ─── BACKUP & RESTORE ───────────────────────────────────────────────────────

// Settings-modal section that lets users dump current state to a JSON file
// and restore from one. The restore flow is a two-step armed confirm —
// matches the "danger zone" pattern so users don't accidentally clobber
// their hundo list. Errors render inline (no toast inside modal).
function BackupRestoreSection({ onExport, onImport }) {
	const { t } = useTranslation();
	// This whole section renders INSIDE SettingsModal, which inerts #root while
	// open — the announcer's live regions are portalled to <body> precisely so
	// these still reach assistive tech. See src/Announcer.jsx.
	const announce = useAnnounce();
	const fileInputRef = useRef(null);
	const [pending, setPending] = useState(null); // { envelope, summary }
	const [armed, setArmed] = useState(false);
	const [error, setError] = useState('');
	const [exportedNote, setExportedNote] = useState('');

	// Import validation failures render as red text below the file picker with no
	// focus move, so nothing reported them. They are errors the user must act on,
	// hence assertive.
	function failWith(message) {
		setError(message);
		announce(message, { assertive: true });
	}

	function handleExportClick() {
		const filename = onExport();
		const note = t('app.modal.backup.export_done', { params: { filename } });
		setExportedNote(note);
		// The note appears below the button and self-clears after 4s; focus never
		// moves, so nothing reported that the export happened at all.
		announce(note);
		setTimeout(() => setExportedNote(''), 4000);
	}

	function summarize(env) {
		const d = env.data || {};
		return {
			hundos: Array.isArray(d.hundos) ? d.hundos.length : 0,
			luckies: Array.isArray(d.luckies) ? d.luckies.length : 0,
			topAttackers: Array.isArray(d.topAttackers) ? d.topAttackers.length : 0,
			topMaxAttackers: Array.isArray(d.topMaxAttackers) ? d.topMaxAttackers.length : 0,
			configFields: d.config && typeof d.config === 'object' ? Object.keys(d.config).length : 0,
			hasHome: Array.isArray(d.homeLocation) && d.homeLocation.length === 2,
			bazaarTags: Array.isArray(d.bazaarTags) ? d.bazaarTags.length : 0,
		};
	}

	async function handleFilePick(e) {
		const file = e.target.files?.[0];
		if (file) await loadFile(file);
		// Reset so picking the same file again still triggers onChange.
		if (fileInputRef.current) fileInputRef.current.value = '';
	}

	async function loadFile(file) {
		setError('');
		setPending(null);
		setArmed(false);
		let text;
		try {
			text = await file.text();
		} catch {
			failWith(t('app.modal.backup.import_error_invalid_json'));
			return;
		}
		let parsed;
		try {
			parsed = JSON.parse(text);
		} catch {
			failWith(t('app.modal.backup.import_error_invalid_json'));
			return;
		}
		const result = validateImportEnvelope(parsed);
		if (!result.ok) {
			const { code, params } = result.error;
			failWith(t(`app.modal.backup.import_error_${code}`, params ? { params } : undefined));
			return;
		}
		const { envelope } = result;
		setPending({ envelope, summary: summarize(envelope), exportedAt: envelope.exportedAt || null });
	}

	function applyPending() {
		if (!pending) return;
		if (!armed) {
			setArmed(true);
			// The most destructive confirm in the app — the second press replaces
			// every list, protection and tag with the file's contents. Arming it
			// only swapped the button label and turned it red.
			announce(`${t('app.modal.backup.import_apply')} — ${t('app.modal.backup.import_armed')}`, {
				assertive: true,
			});
			return;
		}
		onImport(pending.envelope);
		setPending(null);
		setArmed(false);
		setError('');
	}

	function cancelPending() {
		setPending(null);
		setArmed(false);
		setError('');
	}

	const summaryParts = pending
		? [
				t('app.modal.backup.summary_hundos', { params: { count: pending.summary.hundos } }),
				pending.summary.luckies > 0
					? t('app.modal.backup.summary_luckies', { params: { count: pending.summary.luckies } })
					: null,
				t('app.modal.backup.summary_attackers', {
					params: { count: pending.summary.topAttackers + pending.summary.topMaxAttackers },
				}),
				t('app.modal.backup.summary_config', { params: { count: pending.summary.configFields } }),
				pending.summary.hasHome ? t('app.modal.backup.summary_home') : null,
				pending.summary.bazaarTags > 0
					? t('app.modal.backup.summary_tags', { params: { count: pending.summary.bazaarTags } })
					: null,
			]
				.filter(Boolean)
				.join(' · ')
		: '';

	return (
		<div className='pt-4 border-t border-[#1F2933]'>
			<div className='mono text-[10.5px] uppercase tracking-wider text-[#8090A0] mb-2'>
				{t('app.modal.backup.section_title')}
			</div>
			<div className='flex flex-wrap items-center gap-2'>
				<button
					onClick={handleExportClick}
					className='mono text-xs bg-[#1F2933] text-[#E6EDF3] hover:bg-[#2D3A47] px-3 py-1.5 rounded-sm transition flex items-center gap-1.5'
				>
					<Download size={11} />
					{t('app.modal.backup.export_button')}
				</button>
				<button
					onClick={() => fileInputRef.current?.click()}
					className='mono text-xs bg-[#1F2933] text-[#E6EDF3] hover:bg-[#2D3A47] px-3 py-1.5 rounded-sm transition flex items-center gap-1.5'
				>
					<Upload size={11} />
					{t('app.modal.backup.import_button')}
				</button>
				<input
					ref={fileInputRef}
					type='file'
					accept='.json,application/json'
					onChange={handleFilePick}
					className='hidden'
				/>
			</div>
			<div className='mono text-[10px] text-[#8090A0] mt-1.5'>{t('app.modal.backup.help')}</div>
			{exportedNote && <div className='mono text-[10.5px] text-[#5EAFC5] mt-2'>{exportedNote}</div>}
			{error && <div className='mono text-[10.5px] text-[#FF6B5B] mt-2'>{error}</div>}
			{pending && (
				<div className='mt-3 border border-[#2D3A47] rounded-sm p-3 space-y-2 bg-[#0E141A]'>
					<div className='mono text-[11px] text-[#E6EDF3]'>
						{pending.exportedAt
							? t('app.modal.backup.import_preview_dated', {
									params: { date: pending.exportedAt.slice(0, 10) },
								})
							: t('app.modal.backup.import_preview_undated')}
					</div>
					<div className='mono text-[10.5px] text-[#8090A0]'>{summaryParts}</div>
					<div className='flex items-center gap-2 pt-1'>
						<button
							onClick={applyPending}
							className={`mono text-xs px-3 py-1.5 rounded-sm transition flex items-center gap-1.5 ${
								armed ? 'bg-[#E74C3C] text-white' : 'bg-[#1F2933] text-[#FF6B5B] hover:bg-[#2D3A47]'
							}`}
						>
							{armed ? t('app.modal.backup.import_armed') : t('app.modal.backup.import_apply')}
						</button>
						<button
							onClick={cancelPending}
							className='mono text-xs bg-[#1F2933] text-[#E6EDF3] hover:bg-[#2D3A47] px-3 py-1.5 rounded-sm transition'
						>
							{t('app.modal.backup.import_cancel')}
						</button>
					</div>
				</div>
			)}
		</div>
	);
}

// ─── SYNC LINK ──────────────────────────────────────────────────────────────

// Settings-modal section for moving a setup between the user's own devices
// (src/sync-link.js). Top half sends: copy or share this device's link. Bottom
// half receives: paste a link from another device. Pasting matters on iPhone
// and iPad, where the Home Screen app keeps its own storage: a link tapped in
// a message opens in Safari and would update Safari's copy instead.
function SyncLinkSection({ syncOut, onPaste }) {
	const { t } = useTranslation();
	const announce = useAnnounce();
	const pasteId = useId();
	const errorId = useId();
	const [state, setState] = useState(null); // null | 'copied' | 'shared' | { link }
	const [pasted, setPasted] = useState('');
	const [pasteError, setPasteError] = useState('');
	const link = syncOut?.ok ? syncOut.link : null;
	const nativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

	function flash(next) {
		setState(next);
		if (typeof next === 'string') setTimeout(() => setState(null), 2500);
	}
	function copy() {
		const fail = () => {
			// Clipboard refused (iframe, permissions): show the link to copy by hand.
			setState({ link });
			announce(t('app.share.copy_failed'), { assertive: true });
		};
		if (navigator.clipboard?.writeText) {
			navigator.clipboard.writeText(link).then(() => {
				flash('copied');
				announce(t('app.modal.sync.copied'));
			}, fail);
		} else fail();
	}
	function share() {
		navigator
			.share({ title: t('app.modal.sync.native_title'), url: link })
			.then(() => flash('shared'))
			.catch(() => {});
	}
	function openPasted(e) {
		e.preventDefault();
		if (onPaste(pasted)) return;
		const message = t('app.modal.sync.paste_error');
		setPasteError(message);
		announce(message, { assertive: true });
	}

	const sendButton =
		'mono text-xs bg-[#1F2933] text-[#E6EDF3] hover:bg-[#2D3A47] disabled:opacity-40 disabled:cursor-not-allowed px-3 py-1.5 rounded-sm transition flex items-center gap-1.5';
	return (
		<div className='pt-4 border-t border-[#1F2933]'>
			<div className='mono text-[10.5px] uppercase tracking-wider text-[#8090A0] mb-2'>{t('app.modal.sync.section_title')}</div>
			<div className='flex flex-wrap items-center gap-2'>
				<button type='button' onClick={copy} disabled={!link} className={sendButton}>
					<Link2 size={11} />
					{state === 'copied' ? t('app.modal.sync.copied') : t('app.modal.sync.copy')}
				</button>
				{nativeShare && (
					<button type='button' onClick={share} disabled={!link} className={sendButton}>
						<Share2 size={11} />
						{t('app.share.native')}
					</button>
				)}
			</div>
			{syncOut && !syncOut.ok && (
				<div className='mono text-[10.5px] text-[#F5B82E] mt-2'>
					{t(syncOut.code === 'too_long' ? 'app.modal.sync.too_large' : 'app.modal.sync.build_failed')}
				</div>
			)}
			{state && typeof state === 'object' && (
				<input
					readOnly
					aria-label={t('app.modal.sync.manual_label')}
					value={state.link}
					onFocus={(e) => e.target.select()}
					className='mono text-[11px] w-full bg-[#0F1419] border border-[#2D3A47] rounded-sm px-2 py-1.5 text-[#E6EDF3] mt-2'
				/>
			)}
			<div className='mono text-[10px] text-[#8090A0] mt-1.5 leading-relaxed'>{t('app.modal.sync.help')}</div>
			<form onSubmit={openPasted} className='mt-3 flex flex-wrap items-end gap-2'>
				<label htmlFor={pasteId} className='mono text-[11px] text-[#8090A0] w-full'>
					{t('app.modal.sync.paste_label')}
				</label>
				<input
					id={pasteId}
					type='text'
					value={pasted}
					onChange={(e) => {
						setPasted(e.target.value);
						setPasteError('');
					}}
					autoComplete='off'
					autoCapitalize='off'
					spellCheck={false}
					aria-describedby={pasteError ? errorId : undefined}
					className='mono text-xs bg-[#0F1419] border border-[#2D3A47] rounded-sm px-2 py-1.5 text-[#E6EDF3] flex-1 min-w-[10rem]'
				/>
				<button type='submit' disabled={!pasted.trim()} className={sendButton}>
					{t('app.modal.sync.paste_open')}
				</button>
			</form>
			{pasteError && (
				<div id={errorId} className='mono text-[10.5px] text-[#FF6B5B] mt-2'>
					{pasteError}
				</div>
			)}
			<div className='mono text-[10px] text-[#8090A0] mt-1.5 leading-relaxed'>{t('app.modal.sync.paste_help')}</div>
		</div>
	);
}

// Names in a review row: the first few, then how many more.
const SYNC_REVIEW_NAMES = 24;

// Receiver half: opened by a #sync/ link or by one pasted into Settings. Shows
// when the link was made and what replacing would change on this device, and
// writes nothing without a press on the confirm button. A link older than this
// device's last change says so, and then the confirm takes a second press.
function SyncLinkDialog({ result, current, outputLocale, onAccept, onClose }) {
	const { t, locale } = useTranslation();
	const announce = useAnnounce();
	const [armed, setArmed] = useState(false);
	const envelope = result?.ok ? result.envelope : null;
	useEffect(() => setArmed(false), [envelope]);
	// Both sides go through prepareImport, so a value the import path would
	// normalise anyway never shows up as a difference.
	const diff = useMemo(
		() => (envelope ? diffSyncState(prepareImport({ data: current }), prepareImport(envelope)) : null),
		[envelope, current.hundos, current.luckies, current.topAttackers, current.topMaxAttackers, current.config, current.homeLocation, current.bazaarTags],
	);

	if (!result) return null;
	const okButton = (
		<div className='flex justify-end'>
			<button type='button' onClick={onClose} className='mono text-xs bg-[#2D3A47] hover:bg-[#3A4A5A] text-[#E6EDF3] px-3 rounded-sm transition min-h-[44px]'>
				{t('app.regional_sync.ok')}
			</button>
		</div>
	);
	const plain = 'border border-[#2D3A47] rounded-lg w-full max-w-md max-h-[85vh] overflow-y-auto shadow-2xl p-5 space-y-4';
	// Nothing left to decide: the link was just applied, or this device already
	// holds exactly what the link carries.
	if (result.applied || diff?.identical) {
		return (
			<Dialog onClose={onClose} label={t('app.modal.sync.review.done_title')} className={plain}>
				<h2 className='mono text-base font-semibold text-[#E6EDF3]'>{t('app.modal.sync.review.done_title')}</h2>
				<p className='mono text-xs text-[#8090A0] leading-relaxed'>
					{t(result.applied ? 'app.modal.sync.review.done' : 'app.modal.sync.review.identical')}
				</p>
				{okButton}
			</Dialog>
		);
	}
	if (!result.ok) {
		return (
			<Dialog onClose={onClose} label={t('app.modal.sync.error_title')} className={plain}>
				<h2 className='mono text-base font-semibold text-[#E6EDF3]'>{t('app.modal.sync.error_title')}</h2>
				<p className='mono text-xs text-[#8090A0] leading-relaxed'>
					{t(`app.modal.sync.error.${result.code}`, { fallback: t('app.modal.sync.error.garbled') })}
				</p>
				{okButton}
			</Dialog>
		);
	}

	const when = (iso) => {
		const date = new Date(iso);
		return Number.isNaN(date.getTime()) ? null : date.toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' });
	};
	const madeAt = when(envelope.exportedAt);
	const stale = linkIsOlderThan(envelope.exportedAt, result.changedAt);
	const species = (name) => capFirst(speciesForOutput(name, outputLocale));
	const names = (list, show = (x) => x) => {
		const shown = list.slice(0, SYNC_REVIEW_NAMES).map(show).join(', ');
		return list.length > SYNC_REVIEW_NAMES ? `${shown} ${t('app.modal.sync.review.more', { params: { count: list.length - SYNC_REVIEW_NAMES } })}` : shown;
	};
	// One row per kind of data that differs: a heading, then what the link adds
	// and what only this device has (and so loses).
	const listRow = (key, d, show) =>
		d.added.length + d.removed.length > 0 && (
			<li key={key} className='space-y-0.5'>
				<div className='mono text-xs text-[#E6EDF3]'>{t(`app.modal.sync.review.row_${key}`)}</div>
				{d.added.length > 0 && (
					<div className='mono text-[11px] text-[#27AE60] leading-relaxed'>
						{t('app.modal.sync.review.added', { params: { count: d.added.length } })} {names(d.added, show)}
					</div>
				)}
				{d.removed.length > 0 && (
					<div className='mono text-[11px] text-[#FF6B5B] leading-relaxed'>
						{t('app.modal.sync.review.removed', { params: { count: d.removed.length } })} {names(d.removed, show)}
					</div>
				)}
			</li>
		);
	const lineRow = (key, text) => (
		<li key={key} className='mono text-xs text-[#E6EDF3]'>
			{text}
		</li>
	);

	function accept() {
		if (stale && !armed) {
			setArmed(true);
			announce(t('app.modal.sync.review.accept_armed'), { assertive: true });
			return;
		}
		onAccept();
	}

	const title = t('app.modal.sync.review.title');
	return (
		<Dialog onClose={onClose} label={title} className='border border-[#5EAFC5]/40 rounded-lg w-full max-w-md max-h-[85vh] overflow-y-auto shadow-2xl p-5 space-y-4'>
			<h2 className='mono text-base font-semibold text-[#5EAFC5]'>{title}</h2>
			<p className='mono text-xs text-[#8090A0] leading-relaxed'>
				{madeAt ? t('app.modal.sync.review.made_at', { params: { date: madeAt } }) : t('app.modal.sync.review.made_undated')}
			</p>
			{stale && (
				<p role='alert' className='mono text-xs text-[#F5B82E] leading-relaxed border border-[#F5B82E]/40 rounded-sm p-2'>
					{t('app.modal.sync.review.stale', { params: { date: when(result.changedAt) } })}
				</p>
			)}
			<div className='space-y-1.5'>
				<div className='mono text-[11px] uppercase tracking-wider text-[#8090A0]'>{t('app.modal.sync.review.changes_label')}</div>
				<ul className='space-y-2'>
					{listRow('hundos', diff.hundos, species)}
					{listRow('luckies', diff.luckies, species)}
					{diff.buddies.added.length + diff.buddies.removed.length > 0 && listRow('buddies', diff.buddies)}
					{diff.buddies.changed.length > 0 &&
						lineRow('buddies_changed', `${t('app.modal.sync.review.buddies_changed', { params: { count: diff.buddies.changed.length } })} ${names(diff.buddies.changed)}`)}
					{listRow('tags', diff.tags, (tag) => `#${tag}`)}
					{diff.attackers.added + diff.attackers.removed > 0 &&
						lineRow('attackers', t('app.modal.sync.review.attackers', { params: { added: diff.attackers.added, removed: diff.attackers.removed } }))}
					{diff.settings.length > 0 && lineRow('settings', t('app.modal.sync.review.settings', { params: { count: diff.settings.length } }))}
					{diff.home && lineRow('home', t('app.modal.sync.review.home'))}
				</ul>
			</div>
			<div className='flex flex-wrap justify-end gap-2'>
				<button type='button' onClick={onClose} className='mono text-xs border border-[#2D3A47] hover:bg-[#1F2933] text-[#8B98A5] px-3 rounded-sm transition min-h-[44px]'>
					{t('app.share.receive.decline')}
				</button>
				<button
					type='button'
					onClick={accept}
					className={`mono text-xs px-3 rounded-sm transition min-h-[44px] ${armed ? 'bg-[#E74C3C] text-white' : 'bg-[#5EAFC5]/20 hover:bg-[#5EAFC5]/30 text-[#5EAFC5]'}`}
				>
					{armed ? t('app.modal.sync.review.accept_armed') : t('app.modal.sync.review.accept')}
				</button>
			</div>
		</Dialog>
	);
}

// ─── BUDDY MANAGER ──────────────────────────────────────────────────────────

function BuddyManager({ buddies, onChange }) {
	const { t } = useTranslation();
	const [newName, setNewName] = useState('');
	const clashIdBase = useId();

	function addBuddy() {
		const name = newName.trim();
		if (!name) return;
		// Default tag prefix `Trade-<Name>` (the tagging scheme's "promised to a
		// person" tag): letters and digits of the name in any script, numbered in
		// front (`Trade-2Alex`) when it would prefix-clash with another buddy's.
		// Same rule as a buddy added from a wish link. Editable per buddy.
		const tagPrefix = freeTagPrefix(name, buddies);
		const id = newShareId();
		onChange([
			...buddies,
			{ id, name, tagPrefix, targetSpecies: [], wantsTradeEvos: false, rawAppend: '', active: true },
		]);
		setNewName('');
	}
	function update(id, partial) {
		onChange(buddies.map((b) => (b.id === id ? { ...b, ...partial } : b)));
	}
	function remove(id) {
		onChange(buddies.filter((b) => b.id !== id));
	}

	return (
		<div className='pt-4 border-t border-[#1F2933]'>
			<div className='mono text-[10.5px] uppercase tracking-wider text-[#8090A0] mb-2'>
				{t('app.buddy.section_title')}
			</div>
			<p className='mono text-[11px] text-[#8090A0] mb-3 leading-relaxed'>
				{t('app.buddy.section_help', { params: { tag1: '#Auri:hat-pika', tag2: '#Auri:meltan' } })
					.split(/(#Auri:[a-zA-Z0-9-]+)/)
					.map((part, i) =>
						/^#Auri:/.test(part) ? (
							<code key={i} className='text-[#E6EDF3]'>
								{part}
							</code>
						) : (
							<React.Fragment key={i}>{part}</React.Fragment>
						),
					)}
			</p>

			{buddies.length > 0 && (
				<div className='space-y-2 mb-3'>
					{buddies.map((b) => {
						// A hand-edited prefix is never renumbered: warn when it
						// prefix-matches another buddy's, but leave it (some share
						// one tag between buddies on purpose).
						const clashes = clashingPrefixes(b.tagPrefix, buddies, b.id);
						const clashId = `${clashIdBase}-${b.id}-clash`;
						return (
						<div key={b.id} className='border border-[#2D3A47] rounded-sm p-2.5 space-y-2'>
							<div className='flex items-center gap-2'>
								<input
									type='checkbox'
									checked={b.active !== false}
									onChange={(e) => update(b.id, { active: e.target.checked })}
									aria-label={t('app.a11y.buddy_active', { params: { name: b.name } })}
									className='accent-[#E67E22]'
									title={
										b.active !== false ? t('app.buddy.active_title') : t('app.buddy.inactive_title')
									}
								/>
								<input
									type='text'
									value={b.name}
									onChange={(e) => update(b.id, { name: e.target.value })}
									aria-label={t('app.a11y.buddy_name')}
									placeholder={t('app.buddy.name_placeholder')}
									className='mono text-sm flex-1 bg-[#1F2933] border border-[#2D3A47] focus:border-[#5EAFC5] outline-hidden px-2 py-1 rounded-sm text-[#E6EDF3]'
								/>
								<span className='mono text-[11px] text-[#8090A0]'>#</span>
								<input
									type='text'
									value={b.tagPrefix}
									onChange={(e) => update(b.id, { tagPrefix: e.target.value })}
									aria-label={t('app.a11y.buddy_prefix')}
									aria-describedby={clashes.length ? clashId : undefined}
									placeholder={t('app.buddy.prefix_placeholder')}
									className='mono text-sm w-32 bg-[#1F2933] border border-[#2D3A47] focus:border-[#5EAFC5] outline-hidden px-2 py-1 rounded-sm text-[#E6EDF3]'
								/>
								<button
									onClick={() => remove(b.id)}
									aria-label={t('app.a11y.remove_buddy', { params: { name: b.name } })}
									className='text-[#8090A0] hover:text-[#FF6B5B] transition p-1'
									title={t('app.buddy.delete_title')}
								>
									<X size={14} />
								</button>
							</div>
							{clashes.length > 0 && (
								<p id={clashId} className='mono text-[11px] text-[#F5B82E] leading-relaxed'>
									{t('app.buddy.prefix_clash', { params: { tags: clashes.map((c) => `#${c}`).join(', ') } })}
								</p>
							)}
							<div className='mono text-[10px] text-[#8090A0]'>
								{t('app.buddy.clause_label')} <code className='text-[#E67E22]'>!#{b.tagPrefix}</code>{' '}
								{t('app.buddy.clause_match', {
									params: { a: `#${b.tagPrefix}`, b: `#${b.tagPrefix}:event1` },
								})
									.split(/(#[A-Za-zäöüÄÖÜß0-9:-]+)/)
									.map((part, i) =>
										/^#[A-Za-zäöüÄÖÜß0-9]/.test(part) ? (
											<code key={i} className='text-[#E6EDF3]'>
												{part}
											</code>
										) : (
											<React.Fragment key={i}>{part}</React.Fragment>
										),
									)}
							</div>
						</div>
						);
					})}
				</div>
			)}

			<div className='flex gap-2'>
				<input
					type='text'
					value={newName}
					onChange={(e) => setNewName(e.target.value)}
					onKeyDown={(e) => e.key === 'Enter' && addBuddy()}
					aria-label={t('app.a11y.buddy_name')}
					placeholder={t('app.buddy.add_placeholder')}
					className='mono text-sm flex-1 bg-[#1F2933] border border-[#2D3A47] focus:border-[#5EAFC5] outline-hidden px-3 py-1.5 rounded-sm text-[#E6EDF3]'
				/>
				<button
					onClick={addBuddy}
					disabled={!newName.trim()}
					className='mono text-sm bg-[#E67E22] hover:bg-[#FF9544] disabled:bg-[#2D3A47] disabled:text-[#8090A0] text-white px-3 py-1.5 rounded-sm transition flex items-center gap-1.5'
				>
					<Plus size={14} /> {t('app.buddy.add_button')}
				</button>
			</div>
		</div>
	);
}

// ─── BUDDY EVENTS EDITOR (in Step 2) ───────────────────────────────────────

function BuddyEventsEditor({ buddies, onUpdateBuddy, expertMode }) {
	const { t } = useTranslation();
	const filterName = t('app.buddy_events.section_help_filter_name');
	return (
		<div>
			<div className='mono text-[10.5px] uppercase tracking-wider text-[#E67E22] mb-2'>
				{t('app.buddy_events.section_title')}
			</div>
			<p className='mono text-xs text-[#8090A0] mb-3 leading-relaxed'>
				{t('app.buddy_events.section_help', { params: { filter_name: filterName } })
					.split(filterName)
					.flatMap((part, i) =>
						i === 0
							? [<React.Fragment key={i}>{part}</React.Fragment>]
							: [
									<span key={`f${i}`} className='text-[#E67E22]'>
										{filterName}
									</span>,
									<React.Fragment key={`p${i}`}>{part}</React.Fragment>,
								],
					)}
			</p>

			<div className='space-y-2'>
				{buddies.map((b) => (
					<BuddyTargetsRow
						key={b.id}
						buddy={b}
						expertMode={expertMode}
						onChange={(partial) => onUpdateBuddy(b.id, partial)}
					/>
				))}
			</div>
		</div>
	);
}

function BuddyTargetsRow({ buddy, onChange, expertMode }) {
	const { t, locale } = useTranslation();
	// The raw-filter field's label is a sibling, and its help text was reachable
	// only visually — pair both to the input explicitly. Also used for the
	// accordion's aria-controls target.
	const rawId = useId();
	const panelId = `${rawId}-panel`;
	const [input, setInput] = useState('');
	// targetSpecies entries are structured Targets { species, expand, dropForms,
	// dropSlots, gender }.
	const targets = buddy.targetSpecies || [];
	// Per-buddy disclosure: the wish-species lists get long, so each card
	// collapses to its header (name + count). Open by default only while the
	// list is empty, so adding the first species stays frictionless.
	const [open, setOpen] = useState(targets.length === 0);

	const previewTokens = useMemo(() => {
		return splitSpeciesInput(input)
			.map((tok) => ({
				input: tok,
				info: resolveSpeciesInfo(tok),
			}));
	}, [input]);
	// One target per species now; a token is "new" only if that species isn't
	// already a target.
	const hasSpecies = (name) => targets.some((x) => x.species === name);
	const resolved = previewTokens.filter((p) => p.info);
	const newResolved = resolved.filter((p) => !hasSpecies(p.info.names.de.toLowerCase()));
	const dupes = resolved.filter((p) => hasSpecies(p.info.names.de.toLowerCase()));
	const unresolved = previewTokens.filter((p) => !p.info);

	const keyOf = (tg) => tg.species;
	function addAll() {
		const tokens = splitSpeciesInput(input);
		if (tokens.length === 0) return;
		const map = new Map(targets.map((tg) => [tg.species, tg]));
		const remaining = [];
		for (const tok of tokens) {
			const r = resolveSpecies(tok);
			if (r) {
				if (!map.has(r)) map.set(r, { species: r, expand: false, dropForms: [], dropSlots: [], gender: 'any' });
			} else remaining.push(tok);
		}
		const next = [...map.values()].sort((a, b) => a.species.localeCompare(b.species));
		onChange({ targetSpecies: next });
		setInput(remaining.join(', '));
	}
	function updateAt(i, patch) {
		const next = targets.map((tg, idx) => (idx === i ? { ...tg, ...patch } : tg));
		// Dedupe by species (defensive — edits shouldn't create collisions).
		const seen = new Set();
		onChange({
			targetSpecies: next.filter((tg) => {
				if (seen.has(tg.species)) return false;
				seen.add(tg.species);
				return true;
			}),
		});
	}
	function removeAt(i) {
		onChange({ targetSpecies: targets.filter((_, idx) => idx !== i) });
	}
	// Toggle a regional form in/out of the catch list. Never drops the last kept
	// form (that would catch nothing — the family toggle covers "whole species").
	function toggleForm(i, formKey) {
		const tg = targets[i];
		const drop = new Set(tg.dropForms || []);
		if (drop.has(formKey)) {
			drop.delete(formKey);
		} else {
			const forms = regionalFormsFor(tg.species) || [];
			if (forms.filter((f) => !drop.has(f.key)).length <= 1) return;
			drop.add(formKey);
		}
		updateAt(i, { dropForms: [...drop] });
	}
	// Toggle an un-searchable slot in/out of the ask — Burmy cloaks, Sesokitz
	// seasons, Kinoso's two forms. Drop semantics, like the form row beside it:
	// every slot is asked for at rest and a click strikes one out, so the row
	// reads "all of them, minus what I struck out". Never drops the last kept
	// slot (that would ask for nothing).
	function toggleSlot(i, slotKey) {
		const tg = targets[i];
		const drop = new Set(tg.dropSlots || []);
		if (drop.has(slotKey)) {
			drop.delete(slotKey);
		} else {
			const slots = invisibleSlotsFor(tg.species)?.slots || [];
			if (slots.filter((k) => !drop.has(k)).length <= 1) return;
			drop.add(slotKey);
		}
		updateAt(i, { dropSlots: [...drop] });
	}

	return (
		<div className='border border-[#E67E22]/20 rounded-sm p-2.5 space-y-2'>
			{/* The toggle is a real <button> rather than a clickable <div>: the whole
			    editor was unreachable by keyboard otherwise. The count + clear control
			    is a SIBLING, not a child — nesting a button inside a button is invalid
			    and was the reason this needed an onClick stopPropagation hack. */}
			<div className='flex items-baseline gap-2 flex-wrap'>
				<button
					type='button'
					onClick={() => setOpen((s) => !s)}
					aria-expanded={open}
					aria-controls={panelId}
					className='flex items-baseline gap-2 flex-wrap select-none hover:bg-[#E67E22]/5 -m-1 p-1 rounded-sm transition text-left'
				>
					{open ? (
						<ChevronDown size={12} className='text-[#E67E22] self-center shrink-0' />
					) : (
						<ChevronRight size={12} className='text-[#8090A0] self-center shrink-0' />
					)}
					<span className='mono text-sm text-[#E6EDF3] font-semibold'>{buddy.name}</span>
					<span className='mono text-[10.5px] text-[#8090A0]'>
						{t('app.buddy_targets.prefix_label')} <code className='text-[#E67E22]'>#{buddy.tagPrefix}</code>
					</span>
				</button>
				<span className='mono text-[10.5px] text-[#8090A0] ml-auto flex items-center gap-2'>
					{t('app.buddy_targets.count_label', { params: { count: targets.length } })}
					<ClearListButton count={targets.length} onClear={() => onChange({ targetSpecies: [] })} />
				</span>
			</div>

			{open && (
				<div id={panelId} className='space-y-2'>
			<label
				className='mono text-[11px] flex items-center gap-2 cursor-pointer text-[#E6EDF3] hover:bg-[#E67E22]/5 rounded-sm px-1 py-0.5 transition w-fit'
				title={t('app.buddy_targets.te_toggle_title')}
			>
				<input
					type='checkbox'
					checked={!!buddy.wantsTradeEvos}
					onChange={(e) => onChange({ wantsTradeEvos: e.target.checked })}
					className='accent-[#E67E22]'
				/>
				<span>{t('app.buddy_targets.te_toggle_label')}</span>
				<span className='text-[10px] text-[#8090A0]'>{t('app.buddy_targets.te_toggle_examples')}</span>
			</label>

			{targets.length > 0 && (
				<div className='flex flex-col gap-1.5'>
					{targets.map((tg, i) => {
						// The species' own refinement axis. Forms narrow what the catch
						// filter selects; slots cannot (PoGo has no keyword for them) and
						// instead record which copy the buddy is short of. The gender lock
						// below is universal and sits above both.
						const axis = refinementAxisFor(tg.species);
						const formAxis = axis?.axis === AXIS_FORM ? axis : null;
						const slotAxis = axis?.axis === AXIS_SLOT ? axis : null;
						const dropSet = new Set(tg.dropForms || []);
						const dropSlotSet = new Set(tg.dropSlots || []);
						return (
							<div
								key={tg.species}
								className='chip-enter mono text-[11px] bg-[#E67E22]/10 border border-[#E67E22]/30 rounded-sm px-2 py-1 flex items-center gap-2 flex-wrap group'
							>
								<span className='text-[#E6EDF3]'>{capFirst(tg.species)}</span>
								{/* Family-expansion toggle: exact species vs entire +family. */}
								<button
									onClick={() => updateAt(i, { expand: !tg.expand })}
									title={t('app.buddy_targets.expand_toggle_title')}
									className={`text-[10px] px-1.5 py-0.5 rounded-sm border transition ${
										tg.expand
											? 'bg-[#E67E22]/25 border-[#E67E22]/50 text-[#E67E22]'
											: 'bg-transparent border-[#2D3A47] text-[#8090A0] hover:text-[#E6EDF3]'
									}`}
								>
									{tg.expand
										? t('app.buddy_targets.expand_family')
										: t('app.buddy_targets.expand_exact')}
								</button>
								{/* Gender picker: ♀/♂ — click to catch only that gender, click the
                    active one again to go back to both. Emits the scoped
                    `!<species>,<gender>` guard. */}
								<RefinementBadges
									entry={GENDER_LOCK_AXIS}
									t={t}
									title={t('app.buddy_targets.gender_help')}
									size='sm'
									tint='#E67E22'
									stateFor={(g) => (tg.gender === g ? 'on' : 'off')}
									onToggle={(g) => updateAt(i, { gender: tg.gender === g ? 'any' : g })}
								/>
								{/* Regional-form picker: every form is catch-on by default; click
                    a chip to drop that form (struck through). Hidden for species
                    with no type-distinguishable regional forms. */}
								{formAxis && (
									<RefinementBadges
										entry={formAxis}
										t={t}
										title={t('app.buddy_targets.forms_help')}
										size='sm'
										tint='#E67E22'
										stateFor={(key) => (dropSet.has(key) ? 'dropped' : 'on')}
										onToggle={(key) => toggleForm(i, key)}
									/>
								)}
								{/* Un-searchable slot picker — Burmy cloaks, Sesokitz seasons,
                    Kinoso's two forms. Same drop affordance as the form row, but
                    it narrows nothing in the string: PoGo cannot name these, so
                    the catch filter still asks for the species. What it records
                    is WHICH copy the buddy is short of, and that is what the
                    spare carve-out reads — your 3★ are only surplus once the
                    hundo you own is the slot they actually asked for. */}
								{slotAxis && (
									<RefinementBadges
										entry={slotAxis}
										t={t}
										title={t('app.buddy_targets.slots_help')}
										size='sm'
										tint='#E67E22'
										stateFor={(key) => (dropSlotSet.has(key) ? 'dropped' : 'on')}
										onToggle={(key) => toggleSlot(i, key)}
									/>
								)}
								<button
									onClick={() => removeAt(i)}
									aria-label={t('app.a11y.remove_species', { params: { name: capFirst(tg.species) } })}
									className={`${CHIP_REMOVE_TARGET} ml-auto opacity-50 group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100 hover:text-[#FF6B5B] transition text-[#E67E22]`}
								>
									<X size={10} />
								</button>
							</div>
						);
					})}
				</div>
			)}

			<div className='flex gap-2'>
				<SpeciesInput
					value={input}
					onChange={setInput}
					onSubmit={addAll}
					placeholder={t('app.buddy_targets.input_placeholder')}
					aria-label={t('app.a11y.species_input')}
					className='mono text-xs flex-1 bg-[#1F2933] border border-[#2D3A47] focus:border-[#5EAFC5] outline-hidden px-2 py-1 rounded-sm text-[#E6EDF3] placeholder:text-[#8090A0]'
				/>
				<button
					onClick={addAll}
					disabled={previewTokens.length === 0 || newResolved.length === 0}
					className='mono text-xs bg-[#E67E22]/20 hover:bg-[#E67E22]/30 disabled:bg-[#1F2933] disabled:text-[#8090A0] text-[#E67E22] px-2.5 py-1 rounded-sm transition flex items-center gap-1'
				>
					<Plus size={11} /> {t('app.buddy_targets.add_button')}
				</button>
			</div>

			{previewTokens.length > 0 && (
				<div className='border border-[#1F2933] rounded-sm p-2 bg-[#0B0F14] space-y-1.5'>
					<div className='mono text-[10px] uppercase tracking-wider text-[#8090A0]'>
						{t('app.buddy_targets.preview_summary', {
							params: { new: newResolved.length, dupes: dupes.length, unresolved: unresolved.length },
						})}
					</div>
					<div className='flex flex-wrap gap-1.5'>
						{previewTokens.map((tok, i) => {
							if (!tok.info)
								return (
									<span
										key={i}
										className='mono text-[11px] bg-[#FF6B5B]/15 text-[#FF6B5B] px-2 py-0.5 rounded-sm'
									>
										✗ {tok.input}
									</span>
								);
							const isDupe = hasSpecies(tok.info.names.de.toLowerCase());
							const labelByType = {
								number: '#',
								en: 'EN',
								de: 'DE',
								es: 'ES',
								fr: 'FR',
								'zh-TW': 'ZH',
								hi: 'HI',
								ja: 'JA',
							};
							return (
								<span
									key={i}
									className={`mono text-[11px] px-2 py-0.5 rounded-sm flex items-center gap-1 ${
										isDupe ? 'bg-[#5C6975]/15 text-[#8090A0]' : 'bg-[#E67E22]/15 text-[#E67E22]'
									}`}
								>
									<span className='text-[9px] opacity-60'>{labelByType[tok.info.inputLocale]}</span>
									{tok.info.names.de}
									{isDupe && <span className='opacity-60'>✓</span>}
								</span>
							);
						})}
					</div>
				</div>
			)}

			{/* Expert escape hatch: a verbatim, UNGUARDED filter line for this buddy. */}
			{expertMode && (
				<div className='border-t border-[#1F2933] pt-2 space-y-1'>
					<label htmlFor={rawId} className='mono text-[10px] uppercase tracking-wider text-[#8090A0]'>
						{t('app.buddy_targets.raw_label')}
					</label>
					<input
						id={rawId}
						type='text'
						value={buddy.rawAppend || ''}
						onChange={(e) => onChange({ rawAppend: e.target.value })}
						placeholder={t('app.buddy_targets.raw_placeholder')}
						aria-describedby={`${rawId}-help`}
						className='mono text-xs w-full bg-[#1F2933] border border-[#2D3A47] focus:border-[#5EAFC5] outline-hidden px-2 py-1 rounded-sm text-[#E6EDF3] placeholder:text-[#8090A0]'
					/>
					<p id={`${rawId}-help`} className='mono text-[10px] text-[#8090A0] leading-relaxed'>
						{t('app.buddy_targets.raw_help')}
					</p>
				</div>
			)}
				</div>
			)}
		</div>
	);
}
