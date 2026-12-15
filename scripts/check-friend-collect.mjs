// Checks the curated "have friends collect for me" wishlist: positive
// EXACT-species targets (no + family expansion), lucky/hundo focus, the
// data-derived suggestion packs (special-trade filtering included), and the
// config merge/canonicalization path.
// Run with: npx vite-node scripts/check-friend-collect.mjs

import {
	babyStageDex,
	buildFilters,
	collectibleBaseDex,
	DEFAULT_CONFIG,
	DEFAULT_TOP_ATTACKERS,
	buildOwnedLine,
	friendCollectWantsFor,
	lineCoverageOwner,
	haveScopeCycle,
	haveScopeDefault,
	haveScopeOf,
	lineHasStages,
	lineOwnerCovers,
	lineSlotCovered,
	lineSlotOwner,
	lineSlotOwnerIn,
	applyNewReleases,
	mergeImportedConfig,
	normalizeBuddyTarget,
	ownedLinePartition,
	upwardReach,
} from '../src/App.jsx';
import EVENTS from '../src/data/events.json';
import SPECIES_META from '../src/data/species-meta.json';
import PVP_RANKINGS from '../src/data/pvp-rankings.json';
import { POKEMON_NAMES_DICT, pokemonNameFor, resolveSpeciesInfo } from '../src/data/species.js';
import {
	invisibleSlotsFor,
	optionPicked,
	regionalFormsFor,
	togglePickedOption,
} from '../src/refinements.jsx';
import { latestReleaseStamp, newReleasesSince } from '../src/release-watch.js';
import {
	evoParentsFromGameMaster,
	releasedSinceFrom,
	RELEASED_SINCE_MAX_WAVE,
	megaDexFromGameMaster,
	specialTradeDexFromGameMaster,
	starterDexFromGenerations,
} from './fetch-species-meta.mjs';
import { GENERATIONS, generationOf, originRegion } from './lib/generations.mjs';
import { MISSING_PACK_SIZE, pickMissingPack } from '../src/missing-pack.js';

const t = (key, opts) => (opts && 'fallback' in opts ? opts.fallback : key);

let failures = 0;
function check(label, cond, detail = '') {
	const mark = cond ? '✓' : '✗';
	console.log(`  ${mark} ${label}${cond || !detail ? '' : ` — ${detail}`}`);
	if (!cond) failures++;
}

// Base scenario: curated dratini/lapras/larvitar; user owns lucky dragonite
// (stored in DE as "dragoran") and lucky lapras, plus a charizard hundo.
const cfg = {
	...DEFAULT_CONFIG,
	topAttackers: DEFAULT_TOP_ATTACKERS,
	friendCollectSpecies: ['dratini', 'lapras', 'larvitar'],
	friendCollectMode: 'lucky',
};
const luckies = ['dragoran', 'lapras'];
const hundos = ['glurak'];

console.log('Scenario 1: lucky focus — line-owned drops, singular selection-driven string');
{
	// Ownership is LINE-level, the same question the packs ask: the lucky
	// Dragoran retires the curated Dratini (the line is done), the lucky Lapras
	// retires itself, and Larvitar stays. See Scenario 10 for the have-list
	// scopes that narrow what one owned copy stands for.
	const r = buildFilters(hundos, luckies, cfg, [], 'en', t);
	check("mode defaults to 'lucky'", r.friendCollectMode === 'lucky');
	check(
		'targets carry line-owned flags',
		JSON.stringify(r.friendCollectTargets.map((x) => [x.display, x.owned, x.ownedLucky, x.lineLucky])) ===
			JSON.stringify([
				['dratini', true, false, 'dragonite'],
				['lapras', true, true, null],
				['larvitar', false, false, null],
			]),
		JSON.stringify(r.friendCollectTargets),
	);
	check(
		'string = unowned selection + trade guards, nothing else',
		r.friendCollectWishlist === 'larvitar&!traded&!shadow&!mythical,808,809&!shiny&!costume&!background&!purified',
		r.friendCollectWishlist,
	);
	// Targets are bare exact-species terms: `+dratini` would ask the friend for
	// the entire evolution family — wrong in general and disastrous for egg
	// babies (a curated Pichu must not fan out into Pikachu/Raichu).
	check('no + family expansion anywhere in the string', !r.friendCollectWishlist.includes('+'));
	check(
		'guaranteed variant appends year floor',
		r.friendCollectWishlistGuaranteed.endsWith('&year-20') &&
			r.friendCollectWishlistGuaranteed !== r.friendCollectWishlist,
		r.friendCollectWishlistGuaranteed,
	);
}

console.log('\nScenario 2: hundo focus — prunes exact-owned against hundos, no year floor');
{
	const r = buildFilters(
		hundos,
		luckies,
		{ ...cfg, friendCollectSpecies: ['glurak', 'dratini'], friendCollectMode: 'hundo' },
		[],
		'en',
		t,
	);
	check('exact-owned charizard dropped from positives', r.friendCollectWishlist.startsWith('dratini&'));
	check('no + family expansion anywhere in the string', !r.friendCollectWishlist.includes('+'));
	check(
		'string = selection + trade guards, nothing else',
		r.friendCollectWishlist === 'dratini&!traded&!shadow&!mythical,808,809&!shiny&!costume&!background&!purified',
		r.friendCollectWishlist,
	);
	check(
		'guaranteed variant === base (IVs re-roll regardless of age)',
		r.friendCollectWishlistGuaranteed === r.friendCollectWishlist,
	);
}

console.log('\nScenario 3: fully-owned list yields an empty string');
{
	const r = buildFilters(hundos, ['lapras'], { ...cfg, friendCollectSpecies: ['lapras'] }, [], 'en', t);
	check('string is empty', r.friendCollectWishlist === '');
	check('target still listed as owned', r.friendCollectTargets[0]?.owned === true);
}

console.log('\nScenario 4: egg babies emitted bare (the original bug)');
{
	const r = buildFilters([], [], { ...cfg, friendCollectSpecies: ['pichu'] }, [], 'en', t);
	check(
		'curated Pichu asks for Pichu only, not the Pikachu family',
		r.friendCollectWishlist === 'pichu&!traded&!shadow&!mythical,808,809&!shiny&!costume&!background&!purified',
		r.friendCollectWishlist,
	);
}

console.log('\nScenario 5: suggestion packs — lineup, caps, hygiene');
{
	const r = buildFilters(hundos, luckies, cfg, [], 'en', t);
	const sug = r.friendCollectSuggestions;
	const kinds = new Set(sug.map((s) => s.kind));
	for (const kind of ['tradeevo', 'candy', 'powerlines', 'starters', 'mega', 'raids', 'pvp-great', 'pvp-ultra']) {
		check(`'${kind}' pack present`, kinds.has(kind), JSON.stringify([...kinds]));
	}
	check("gated 'rare' pack retired", !kinds.has('rare'));
	check("combined 'pvp' pack retired (split per league)", !kinds.has('pvp'));
	check(
		'capped packs stay ≤ 25',
		sug.filter((s) => ['candy', 'powerlines', 'raids', 'pvp-great', 'pvp-ultra', 'eggs'].includes(s.kind))
			.every((s) => s.species.length <= 25),
	);
	check(
		'no untradeable mythicals in any pack',
		!sug.some((s) => s.species.some((sp) => ['mew', 'deoxys', 'darkrai', 'genesect'].includes(sp))),
	);
	// The regular-trade guarantee: nothing from the special-trade snapshot may
	// surface in ANY pack. DEFAULT_TOP_ATTACKERS is legendary-heavy, so the
	// raids pack is the real regression test here.
	const specialNames = new Set(
		(SPECIES_META.specialTradeDex || []).map((dex) => pokemonNameFor(String(dex))).filter(Boolean),
	);
	const leaked = [];
	for (const s of sug)
		for (const sp of s.species) if (specialNames.has(sp)) leaked.push(`${s.kind}:${sp}`);
	check('no special-trade species (legendary/UB) in any pack', leaked.length === 0, leaked.join(', '));
	check(
		'raids pack survives the special-trade filter with real picks',
		(sug.find((s) => s.kind === 'raids')?.species.length || 0) > 0,
	);
	// Curated species (dratini/lapras) and owned-but-not-curated species (lucky
	// dragoran) may ride along in the time-limited packs — but only there, and
	// only carrying the matching flag. Evergreen/meta packs prune them outright.
	check(
		'curated/owned species appear at most in time-limited packs, correctly flagged',
		sug.every((s) =>
			s.species.every((sp, i) => {
				if (sp === 'dratini' || sp === 'lapras')
					return ['event', 'eggs'].includes(s.kind) && s.curated?.[i] === true;
				if (sp === 'dragoran') return ['event', 'eggs'].includes(s.kind) && s.owned?.[i] === true;
				return true;
			}),
		),
	);
	check(
		'candidates canonical in the storage locale (lowercase)',
		sug.every((s) => s.species.every((sp) => typeof sp === 'string' && sp === sp.toLowerCase())),
	);
	const now = Date.now();
	check(
		'event packs only for running/upcoming events',
		sug.filter((s) => s.kind === 'event').every((s) => !(Date.parse(s.end) < now)),
	);
	// GL/UL packs derive strictly from the per-league PvP snapshots — modulo
	// the collectible-base remap: a snapshot Greedent surfaces as Skwovet.
	for (const [kind, league] of [
		['pvp-great', 'great'],
		['pvp-ultra', 'ultra'],
	]) {
		const pack = sug.find((s) => s.kind === kind);
		const leagueBaseNames = new Set(
			(PVP_RANKINGS.leagues?.[league]?.species || [])
				.map((s) => pokemonNameFor(String(collectibleBaseDex(s.dex))))
				.filter(Boolean),
		);
		check(
			`'${kind}' pack ⊆ collectible bases of the ${league}-league snapshot`,
			!!pack && pack.species.every((sp) => leagueBaseNames.has(sp)),
		);
	}
	// Every non-egg pack suggests collectible bases ONLY (eggs keep their
	// stages — they hatch exactly what they hatch).
	const nonBase = [];
	for (const s of sug) {
		if (s.kind === 'eggs') continue;
		for (const sp of s.species) {
			const dex = resolveSpeciesInfo(sp)?.dex;
			if (dex && collectibleBaseDex(dex) !== dex) nonBase.push(`${s.kind}:${sp}`);
		}
	}
	check('non-egg packs contain only collectible-base species', nonBase.length === 0, nonBase.join(', '));
	check(
		'packs carry display names aligned with species',
		sug.every((s) => Array.isArray(s.display) && s.display.length === s.species.length),
	);
	// GL carries the lucky-IV-floor warning; UL deliberately does not.
	check(
		'GL pack flagged with the lucky-floor warning',
		sug.find((s) => s.kind === 'pvp-great')?.warn === true &&
			!sug.find((s) => s.kind === 'pvp-ultra')?.warn,
	);
	check(
		'packs carry hint keys for the UI',
		['tradeevo', 'candy', 'powerlines', 'starters', 'mega', 'raids', 'pvp-great', 'pvp-ultra'].every(
			(kind) => typeof sug.find((s) => s.kind === kind)?.hintKey === 'string',
		),
	);
}

console.log('\nScenario 6: evergreen packs — no event gate, prune-to-vanish');
{
	// Nothing curated/owned → the evergreen packs are always on offer,
	// regardless of the events snapshot (the old rare set was event-gated).
	const base = buildFilters([], [], { ...cfg, friendCollectSpecies: [] }, [], 'en', t);
	for (const kind of ['tradeevo', 'candy', 'powerlines', 'starters', 'mega'])
		check(`'${kind}' offered with nothing curated`, base.friendCollectSuggestions.some((s) => s.kind === kind));

	// Curating a pack's entire pool consumes it (prune still works). The pool
	// goes through the collectible-base remap first — Togepi's power line
	// surfaces as Togetic, so the curated names must match the remapped set.
	const powerNames = [
		...new Set(
			(SPECIES_META.powerLineDex || [])
				.map((d) => pokemonNameFor(String(collectibleBaseDex(d))))
				.filter(Boolean),
		),
	];
	const r = buildFilters([], [], { ...cfg, friendCollectSpecies: powerNames }, [], 'en', t);
	check(
		'fully-curated power-lines pack disappears',
		!r.friendCollectSuggestions.some((s) => s.kind === 'powerlines'),
	);
}

console.log('\nScenario 6b: mega pack — every mega-capable line, as collectible bases');
{
	const r = buildFilters([], [], { ...cfg, friendCollectSpecies: [] }, [], 'en', t);
	const mega = r.friendCollectSuggestions.find((s) => s.kind === 'mega');
	check('mega pack offered', !!mega);
	// The pack is the megaDex snapshot put through the same two filters every
	// pack gets: collapse to the collectible base, drop special-trade species.
	// Mega Latias/Latios/Rayquaza exist in game but are Special Trades only.
	const special = new Set(SPECIES_META.specialTradeDex || []);
	const expected = [
		...new Set(
			(SPECIES_META.megaDex || [])
				.map((d) => collectibleBaseDex(d))
				.filter((d) => !special.has(d))
				.map((d) => pokemonNameFor(String(d)))
				.filter(Boolean),
		),
	];
	check(
		'mega pack === collectible bases of megaDex minus special trades',
		JSON.stringify(mega?.species) === JSON.stringify(expected),
		JSON.stringify(mega?.species),
	);
	check(
		'special-trade megas (Latias 380 / Latios 381 / Rayquaza 384) filtered out',
		[380, 381, 384].every((d) => !(mega?.species || []).includes(pokemonNameFor(String(d)))),
	);
	check(
		'Mega Charizard is asked for as Charmander (base remap)',
		(mega?.species || []).includes(pokemonNameFor('4')) && !(mega?.species || []).includes(pokemonNameFor('6')),
	);
	// Uncapped on purpose — "all the ones that can mega" is the ask. Guard the
	// intent so a stray cap can't quietly halve it.
	check('mega pack uncapped (carries the whole surviving roster)', (mega?.species || []).length > 25, String(mega?.species?.length));
	check('mega pack carries a hint key', typeof mega?.hintKey === 'string');
	// Prune-to-vanish like every other evergreen pack.
	const consumed = buildFilters([], [], { ...cfg, friendCollectSpecies: expected }, [], 'en', t);
	check(
		'fully-curated mega pack disappears',
		!consumed.friendCollectSuggestions.some((s) => s.kind === 'mega'),
	);
}

console.log('\nScenario 7: egg-pool sets');
{
	const now = Date.now();
	const r = buildFilters([], [], { ...cfg, friendCollectSpecies: [] }, [], 'en', t);
	const eggSug = r.friendCollectSuggestions.filter((s) => s.kind === 'eggs');
	const activePools = (EVENTS.eggPools || []).filter(
		(p) => !(Number.isFinite(Date.parse(p.end)) && Date.parse(p.end) < now) && (p.eggDex || []).length > 0,
	);
	// Snapshot-agnostic: each active pool yields a set (nothing curated/owned to
	// prune it away), never more sets than pools, and past pools never surface.
	check(
		'one egg set per active pool',
		eggSug.length === activePools.length,
		`${eggSug.length} sets vs ${activePools.length} active pools`,
	);
	check('egg sets capped at 25', eggSug.every((s) => s.species.length <= 25));
	check(
		'egg set ids map to pool ids',
		eggSug.every((s) => activePools.some((p) => p.id === s.id)),
	);
}

console.log('\nScenario 7b: time-limited packs keep covered/curated species — flagged, never vanishing');
{
	// The live regression (the wildspawn-pack complaint): owning luckies of
	// every spawn in an event made the whole event pack disappear, looking
	// exactly like "no pack was added". Snapshot-agnostic: run against the
	// first live/upcoming event whose pack survives the tradeability filters.
	const emptyCfg = { ...cfg, friendCollectSpecies: [], friendCollectMode: 'lucky' };
	const baseline = buildFilters([], [], emptyCfg, [], 'en', t);
	const basePack = baseline.friendCollectSuggestions.find((s) => s.kind === 'event');
	if (!basePack) {
		console.log('  (no event pack in the current snapshot — skipped)');
	} else {
		check('event packs carry owned/curated flags aligned with species',
			Array.isArray(basePack.owned) && basePack.owned.length === basePack.species.length &&
				Array.isArray(basePack.curated) && basePack.curated.length === basePack.species.length);
		check('nothing owned/curated → nothing flagged',
			basePack.owned.every((o) => o === false) && basePack.curated.every((c) => c === false));
		// Own a lucky of EVERY species in the pack: the pack must survive, fully flagged.
		const covered = buildFilters([], basePack.species, emptyCfg, [], 'en', t);
		const coveredPack = covered.friendCollectSuggestions.find((s) => s.id === basePack.id);
		check('fully-covered event pack still surfaces', !!coveredPack, basePack.id);
		check('same species lineup, every one flagged owned',
			!!coveredPack &&
				JSON.stringify([...coveredPack.species].sort()) === JSON.stringify([...basePack.species].sort()) &&
				coveredPack.owned.every(Boolean),
			JSON.stringify(coveredPack?.owned));
		// Partial coverage: owned entries queue behind the addable ones (a cap
		// must never cost an addable species its slot to an owned one).
		if (basePack.species.length > 1) {
			const partial = buildFilters([], [basePack.species[0]], emptyCfg, [], 'en', t);
			const partialPack = partial.friendCollectSuggestions.find((s) => s.id === basePack.id);
			check('partially-covered pack keeps the owned species, flagged',
				!!partialPack &&
					partialPack.species.includes(basePack.species[0]) &&
					partialPack.owned[partialPack.species.indexOf(basePack.species[0])] === true,
				JSON.stringify(partialPack?.owned));
			check('owned entries sort behind addable ones',
				!!partialPack && partialPack.owned.every((o, i, a) => i === 0 || !(a[i - 1] && !o)),
				JSON.stringify(partialPack?.owned));
		}
		// Curated species stay too — inert (flagged curated, never owned), so the
		// pack survives even a fully-curated event and shows the full picture.
		const curated = buildFilters([], [], { ...emptyCfg, friendCollectSpecies: basePack.species }, [], 'en', t);
		const curatedPack = curated.friendCollectSuggestions.find((s) => s.id === basePack.id);
		check('fully-curated event pack still surfaces', !!curatedPack, basePack.id);
		check('curated entries flagged curated, not owned',
			!!curatedPack && curatedPack.curated.every(Boolean) && curatedPack.owned.every((o) => o === false),
			JSON.stringify({ curated: curatedPack?.curated, owned: curatedPack?.owned }));
		// Mixed state: one owned, one curated, rest addable — addable first,
		// owned next, curated last (cap priority order).
		if (basePack.species.length > 2) {
			const mixed = buildFilters([], [basePack.species[0]],
				{ ...emptyCfg, friendCollectSpecies: [basePack.species[1]] }, [], 'en', t);
			const mixedPack = mixed.friendCollectSuggestions.find((s) => s.id === basePack.id);
			const rank = (i) => (mixedPack.curated[i] ? 2 : mixedPack.owned[i] ? 1 : 0);
			check('mixed pack orders addable → owned → curated',
				!!mixedPack && mixedPack.species.every((_, i) => i === 0 || rank(i - 1) <= rank(i)),
				JSON.stringify({ owned: mixedPack?.owned, curated: mixedPack?.curated }));
			check('mixed pack flags exactly the one owned and the one curated species',
				!!mixedPack &&
					mixedPack.owned.filter(Boolean).length === 1 &&
					mixedPack.curated.filter(Boolean).length === 1 &&
					mixedPack.owned[mixedPack.species.indexOf(basePack.species[0])] === true &&
					mixedPack.curated[mixedPack.species.indexOf(basePack.species[1])] === true);
		}
	}
	// Egg packs share the timeLimited behavior… (skip 25-capped pools: covering
	// a capped pack pulls previously cut, uncovered species into the freed slots)
	const eggBaseline = buildFilters([], [], emptyCfg, [], 'en', t)
		.friendCollectSuggestions.find((s) => s.kind === 'eggs' && s.species.length < 25);
	if (eggBaseline) {
		const eggCovered = buildFilters([], eggBaseline.species, emptyCfg, [], 'en', t)
			.friendCollectSuggestions.find((s) => s.id === eggBaseline.id);
		check('fully-covered egg pack still surfaces, flagged', !!eggCovered && eggCovered.owned.every(Boolean));
	}
	// …while evergreen/meta packs keep prune-to-vanish and stay unflagged.
	const powerNames = [
		...new Set(
			(SPECIES_META.powerLineDex || []).map((d) => pokemonNameFor(String(collectibleBaseDex(d)))).filter(Boolean),
		),
	];
	const fullyOwned = buildFilters([], powerNames, emptyCfg, [], 'en', t);
	check('fully-OWNED power-lines pack still disappears',
		!fullyOwned.friendCollectSuggestions.some((s) => s.kind === 'powerlines'));
	check('evergreen/meta packs carry no owned/curated arrays',
		baseline.friendCollectSuggestions
			.filter((s) => !['event', 'eggs'].includes(s.kind))
			.every((s) => s.owned === undefined && s.curated === undefined));
}

console.log('\nScenario 8: output locale rendering');
{
	const r = buildFilters(hundos, luckies, cfg, [], 'de', t);
	check(
		'DE output renders German names and keywords',
		r.friendCollectWishlist.startsWith('larvitar&') && r.friendCollectWishlist.includes('!getauscht'),
		r.friendCollectWishlist,
	);
	check(
		'DE output localizes the special-copy guards (shiny → schillernd)',
		r.friendCollectWishlist.includes('!schillernd'),
		r.friendCollectWishlist,
	);
}

console.log("\nScenario 8b: 'both' focus — covered only when lucky AND hundo are owned");
{
	// dragoran: lucky + hundo → fully covered, drops — and so does dratini,
	// whose line the Dragoran finishes on both goals. glurak: hundo only →
	// stays in the string. larvitar: neither → stays.
	const r = buildFilters(
		['dragoran', 'glurak'],
		['dragoran'],
		{ ...cfg, friendCollectSpecies: ['dragoran', 'glurak', 'dratini', 'larvitar'], friendCollectMode: 'both' },
		[],
		'en',
		t,
	);
	check("mode resolves to 'both'", r.friendCollectMode === 'both');
	check(
		'per-goal exact flags stay exact, coverage is line-level',
		JSON.stringify(r.friendCollectTargets.map((x) => [x.display, x.ownedLucky, x.ownedHundo, x.owned])) ===
			JSON.stringify([
				['dragonite', true, true, true],
				['charizard', false, true, false],
				['dratini', false, false, true],
				['larvitar', false, false, false],
			]),
		JSON.stringify(r.friendCollectTargets),
	);
	check(
		'only the fully-covered targets drop from the string',
		r.friendCollectWishlist.startsWith('charizard,larvitar&'),
		r.friendCollectWishlist,
	);
	check(
		"guaranteed variant === base in 'both' (year floor is lucky-focus only)",
		r.friendCollectWishlistGuaranteed === r.friendCollectWishlist,
	);

	// Suggestion pruning follows the same predicate: a species owned only as
	// lucky is still suggestible under 'both' (not yet fully covered) but
	// pruned under 'lucky'. Dratini sits in the power-lines pack.
	const luckyOnly = buildFilters([], ['dratini'], { ...cfg, friendCollectSpecies: [], friendCollectMode: 'both' }, [], 'en', t);
	const powerBoth = luckyOnly.friendCollectSuggestions.find((s) => s.kind === 'powerlines');
	check("lucky-only species still suggested under 'both'", !!powerBoth && powerBoth.species.includes('dratini'));
	const luckyMode = buildFilters([], ['dratini'], { ...cfg, friendCollectSpecies: [], friendCollectMode: 'lucky' }, [], 'en', t);
	const powerLucky = luckyMode.friendCollectSuggestions.find((s) => s.kind === 'powerlines');
	check("same species pruned from packs under 'lucky'", !!powerLucky && !powerLucky.species.includes('dratini'));
}

console.log('\nScenario 8c: collectible-base remap — packs suggest what a friend should actually catch');
{
	// The unit rule: base of the line; baby-headed lines yield the stage
	// above the baby; a baby with several children (Tyrogue) stays put.
	check('Greedent (820) → Skwovet (819)', collectibleBaseDex(820) === 819);
	check('Dragonite (149) → Dratini (147)', collectibleBaseDex(149) === 147);
	check('Raichu (26) → Pikachu (25), hopping over baby Pichu', collectibleBaseDex(26) === 25);
	check('Pichu (172) itself → Pikachu (25)', collectibleBaseDex(172) === 25);
	check('Azumarill (184) → Marill (183), not baby Azurill', collectibleBaseDex(184) === 183);
	check('Tyrogue (236) stays — three children, no unambiguous hop', collectibleBaseDex(236) === 236);
	check('Lucario (448) stays — the stage above baby Riolu IS the target', collectibleBaseDex(448) === 448);
	check('a base stays a base', collectibleBaseDex(147) === 147 && collectibleBaseDex(1) === 1);
	// SPLIT_FAMILIES branch-stop: a coin-flip base is NOT a useful ask, because
	// the friend cannot steer which branch the evolve produces. The walk stops
	// at the branch's own base instead.
	check('Beautifly (267) → Silcoon (266), not the 50/50 Wurmple', collectibleBaseDex(267) === 266);
	check('Dustox (269) → Cascoon (268), not the 50/50 Wurmple', collectibleBaseDex(269) === 268);
	check('Silcoon (266) and Cascoon (268) are already branch bases',
		collectibleBaseDex(266) === 266 && collectibleBaseDex(268) === 268);
	check('Huntail (367) and Gorebyss (368) stay put — Clamperl is a coin flip',
		collectibleBaseDex(367) === 367 && collectibleBaseDex(368) === 368);
	check('the coin-flip bases themselves are unchanged',
		collectibleBaseDex(265) === 265 && collectibleBaseDex(366) === 366);

	// The live regression (the original complaint): Greedent sits in the GL
	// snapshot, so the pack must offer Skwovet — and a lucky Skwovet ("raffel"
	// in the DE storage locale) must prune it instead of coexisting with a
	// pack-added Greedent.
	const fresh = buildFilters([], [], { ...cfg, friendCollectSpecies: [] }, [], 'en', t);
	const gl = fresh.friendCollectSuggestions.find((s) => s.kind === 'pvp-great');
	check('GL pack never offers schlaraffel (Greedent) — evolved stages stay out',
		!!gl && !gl.species.includes('schlaraffel'),
		JSON.stringify(gl?.species));
	check('GL pack offers raffel (Skwovet) instead, unless the 25-cap cut the line entirely',
		!!gl && (gl.species.includes('raffel') || gl.species.length === 25),
		JSON.stringify(gl?.species));
	// The baby-line rule, held against whatever line the synced GL snapshot
	// carries rather than a named species: the meta moves (Azumarill, the
	// line this check used to name, left the top of the GL snapshot in
	// December 2026 and turned the check red on data alone). CLAUDE.md: PvP
	// species lists come from the snapshot, never from memory.
	const dexOfStored = (sp) => resolveSpeciesInfo(sp)?.dex;
	check('every GL pack species is its own collectible base (no evolved stages, no hop-able babies)',
		!!gl && gl.species.every((sp) => collectibleBaseDex(dexOfStored(sp)) === dexOfStored(sp)),
		JSON.stringify(gl?.species.filter((sp) => collectibleBaseDex(dexOfStored(sp)) !== dexOfStored(sp))));
	const glDex = (PVP_RANKINGS.leagues?.great?.species || []).map((x) => x.dex);
	const babyLine = glDex.find((d) => babyStageDex(d) !== null && collectibleBaseDex(d) !== d);
	if (babyLine === undefined) {
		console.log('  · no evolved baby-line species in the GL snapshot today; the baby hop is covered by the collectibleBaseDex checks above');
	} else {
		const baseName = pokemonNameFor(String(collectibleBaseDex(babyLine)));
		const babyName = pokemonNameFor(String(babyStageDex(babyLine)));
		const metaName = pokemonNameFor(String(babyLine));
		check(`GL pack offers ${baseName} for ${metaName}, not ${metaName} itself or baby ${babyName} (unless the 25-cap cut the line)`,
			!!gl && !gl.species.includes(metaName) && !gl.species.includes(babyName) &&
				(gl.species.includes(baseName) || gl.species.length === 25),
			JSON.stringify(gl?.species));
	}
	const pruned = buildFilters([], ['raffel'], { ...cfg, friendCollectSpecies: [] }, [], 'en', t);
	const glPruned = pruned.friendCollectSuggestions.find((s) => s.kind === 'pvp-great');
	check('lucky Skwovet prunes the whole line from the GL pack',
		!glPruned || (!glPruned.species.includes('raffel') && !glPruned.species.includes('schlaraffel')));
}

console.log('\nScenario 8d: coverage overrides — forced targets stay in the string');
{
	const base = { ...cfg, friendCollectSpecies: ['lapras', 'dratini'], friendCollectMode: 'lucky' };
	const plain = buildFilters([], ['lapras'], base, [], 'en', t);
	check('without an override the owned target drops', plain.friendCollectWishlist.startsWith('dratini&'));
	const forced = buildFilters([], ['lapras'], { ...base, friendCollectForced: ['lapras'] }, [], 'en', t);
	check('forced target re-enters the positives',
		forced.friendCollectWishlist.startsWith('lapras,dratini&'),
		forced.friendCollectWishlist);
	check('targets carry the forced flag',
		JSON.stringify(forced.friendCollectTargets.map((x) => [x.display, x.owned, x.forced])) ===
			JSON.stringify([
				['lapras', true, true],
				['dratini', false, false],
			]),
		JSON.stringify(forced.friendCollectTargets));
	// A fully-owned single-target list with an override: the string must NOT
	// collapse to empty (the whole point of the override).
	const solo = buildFilters([], ['lapras'], { ...cfg, friendCollectSpecies: ['lapras'], friendCollectForced: ['lapras'] }, [], 'en', t);
	check('fully-owned + forced still emits a string', solo.friendCollectWishlist.startsWith('lapras&'));
	// Packs are pruned by the curated set, not by the override — forcing a
	// species never resurfaces it as a suggestion. Time-limited packs (events,
	// egg pools) keep a curated species on purpose, flagged in `curated`, so a
	// live event with a Lapras spawn still lists it, but never as addable.
	check('forced species never resurfaces in packs',
		!forced.friendCollectSuggestions.some((s) =>
			s.species.some((sp, i) => sp === 'lapras' && !(s.curated && s.curated[i]))));
}

console.log('\nScenario 8e: click-only refinements — gender and drop-form guards');
{
	const base = { ...cfg, friendCollectSpecies: ['vulpix', 'dratini'], friendCollectMode: 'lucky' };
	// Gender lock: scoped implication, exactly the buddy idiom.
	const g = buildFilters([], [], { ...base, friendCollectGenders: { vulpix: 'female' } }, [], 'en', t);
	check(
		'gender guard emitted, scoped to the one species',
		g.friendCollectWishlist.startsWith('vulpix,dratini&!vulpix,female&'),
		g.friendCollectWishlist,
	);
	check('target carries the gender for the chip UI', g.friendCollectTargets[0]?.gender === 'female');
	// Drop the Kanto base form → keep Alola only: one De-Morgan guard from the
	// regional-forms catalog (base Vulpix isolates as fire).
	const f = buildFilters([], [], { ...base, friendCollectDropForms: { vulpix: ['base'] } }, [], 'en', t);
	check(
		'drop-form guard emitted from catalog types',
		f.friendCollectWishlist.startsWith('vulpix,dratini&!vulpix,!fire&'),
		f.friendCollectWishlist,
	);
	// Both refinements stack on one target, then the trade guards follow.
	const both = buildFilters(
		[],
		[],
		{ ...base, friendCollectGenders: { vulpix: 'male' }, friendCollectDropForms: { vulpix: ['alola'] } },
		[],
		'en',
		t,
	);
	check(
		'form + gender guards stack before the trade guards',
		both.friendCollectWishlist.startsWith('vulpix,dratini&!vulpix,!ice&!vulpix,male&!traded&'),
		both.friendCollectWishlist,
	);
	// Refinements ride only on ACTIVE targets — an owned target emits nothing.
	const owned = buildFilters(
		[],
		['vulpix'],
		{ ...base, friendCollectGenders: { vulpix: 'female' } },
		[],
		'en',
		t,
	);
	check('owned target emits no orphaned guards', !owned.friendCollectWishlist.includes('!vulpix'));
	// DE output localizes the guard keywords.
	const de = buildFilters([], [], { ...base, friendCollectDropForms: { vulpix: ['base'] } }, [], 'de', t);
	check(
		'DE output localizes the type keyword (fire → feuer)',
		de.friendCollectWishlist.includes('!vulpix,!feuer'),
		de.friendCollectWishlist,
	);
}

console.log('\nScenario 8e2: wishlist form picking — a click names the form you WANT');
{
	// The chips store DROPPED options and the user clicks the option to ask
	// for, so every one of these asserts the inversion in the direction the
	// user experiences it. This regressed once in the direction that is
	// hardest to notice: clicking "Kanto" dropped Kanto and lit up Alola, so
	// the wishlist confidently asked a friend for the exact form being
	// excluded. Both surfaces the chips drive — regional forms and the
	// un-searchable slots — go through the same helper.
	const forms = (sp) => (regionalFormsFor(sp) || []).map((f) => f.key);
	const sandshrew = forms('sandshrew'); // ['base', 'alola']
	check('catalog order is the chip order', JSON.stringify(sandshrew) === '["base","alola"]');
	// A first click picks that form ALONE — the drop list is its complement.
	const pickKanto = togglePickedOption(sandshrew, [], 'base');
	check('clicking Kanto drops Alola, not Kanto', JSON.stringify(pickKanto) === '["alola"]', JSON.stringify(pickKanto));
	check('…so Kanto reads as picked and Alola does not',
		optionPicked(pickKanto, 'base') && !optionPicked(pickKanto, 'alola'));
	// Untouched = every form asked for, and NOTHING lit: a tint on this row
	// only ever means "I picked this one".
	check('an untouched row lights nothing', sandshrew.every((k) => !optionPicked([], k)));
	// Clicking the lit form takes it back out — the ask is unrestricted again.
	// The old row refused this click outright (it would have dropped the last
	// kept form), which is the dead button the user hit.
	check('clicking the picked form again clears the restriction',
		togglePickedOption(sandshrew, pickKanto, 'base') === null);
	// Further clicks widen rather than replace; picking everything is the same
	// ask as picking nothing, and stores as absence either way.
	const zig = forms('zigzagoon'); // ['base', 'galar']
	const pickGalar = togglePickedOption(zig, [], 'galar');
	check('Galar Zigzagoon keeps its own chip lit',
		JSON.stringify(pickGalar) === '["base"]' && optionPicked(pickGalar, 'galar'), JSON.stringify(pickGalar));
	check('picking every form is stored as no restriction',
		togglePickedOption(zig, pickGalar, 'base') === null);
	const meowth = forms('meowth'); // ['base', 'alola', 'galar']
	const twoOfThree = togglePickedOption(meowth, togglePickedOption(meowth, [], 'alola'), 'galar');
	check('a second click widens the ask instead of replacing it',
		JSON.stringify(twoOfThree) === '["base"]', JSON.stringify(twoOfThree));
	// Un-searchable slots ride the same helper, keys straight off the catalog.
	const cloaks = invisibleSlotsFor('burmy').slots;
	check('slot picking works the same way',
		JSON.stringify(togglePickedOption(cloaks, [], 'plant')) === '["male","sandy","trash"]');
	// End to end: the picked form is what survives into the string. Kanto
	// Sandshrew is pure Ground, Alolan is Ice — so asking for Kanto emits the
	// guard that excludes ICE, and asking for Galar Zigzagoon (Dark) emits the
	// one that demands it.
	// Keyed by the STORAGE name (the config's own canonical locale), which is
	// where a map keyed by the English display name would silently miss.
	const sandKey = pokemonNameFor(27);
	const zigKey = pokemonNameFor(263);
	const picked = buildFilters([], [], {
		...cfg,
		friendCollectSpecies: [sandKey, zigKey],
		friendCollectDropForms: {
			[sandKey]: togglePickedOption(sandshrew, [], 'base'),
			[zigKey]: togglePickedOption(zig, [], 'galar'),
		},
	}, [], 'en', t);
	check('the string asks for the picked forms, not their complements',
		picked.friendCollectWishlist.startsWith('sandshrew,zigzagoon&!sandshrew,!ice&!zigzagoon,dark&'),
		picked.friendCollectWishlist);
}

console.log('\nScenario 8f: form-aware coverage — annotations opt in to finer pruning');
{
	const base = {
		...cfg,
		friendCollectSpecies: ['vulpix'],
		friendCollectMode: 'lucky',
		friendCollectDropForms: { vulpix: ['base'] }, // target wants Alola only
	};
	// Unannotated lucky Vulpix = species-level = covers everything (status quo).
	const plain = buildFilters([], ['vulpix'], base, [], 'en', t);
	check('unannotated ownership still covers a restricted target', plain.friendCollectTargets[0].owned === true);
	// Annotated to the Kanto base form: the wanted Alolan is NOT owned.
	const kanto = buildFilters([], ['vulpix'], { ...base, luckyForms: { vulpix: ['base'] } }, [], 'en', t);
	check(
		'base-form lucky does not cover an Alola-restricted target',
		kanto.friendCollectTargets[0].owned === false && kanto.friendCollectWishlist.startsWith('vulpix'),
		JSON.stringify(kanto.friendCollectTargets),
	);
	// Annotated to the wanted form: covered again.
	const alola = buildFilters([], ['vulpix'], { ...base, luckyForms: { vulpix: ['alola'] } }, [], 'en', t);
	check('matching-form lucky covers the restricted target', alola.friendCollectTargets[0].owned === true);
	// Unrestricted targets keep species-level semantics even when annotated.
	const unrestricted = buildFilters(
		[],
		['vulpix'],
		{ ...cfg, friendCollectSpecies: ['vulpix'], luckyForms: { vulpix: ['base'] } },
		[],
		'en',
		t,
	);
	check('annotation alone never un-covers an unrestricted target', unrestricted.friendCollectTargets[0].owned === true);
}

console.log('\nScenario 8g: form-scoped wishlist exclusions — owned form out, other forms stay visible');
{
	// Lucky Kanto Vulpix only → the fallback wishlist must NOT hide the
	// friend's Alolan line: `!+vulpix` becomes `!+vulpix,!fire`.
	const ann = buildFilters([], ['vulpix', 'lapras'], { ...cfg, luckyForms: { vulpix: ['base'] } }, [], 'en', t);
	check(
		'lucky exclusion scoped to the owned form',
		ann.friendLuckyWishlist.includes('!+vulpix,!fire') && !ann.friendLuckyWishlist.includes('!+vulpix&'),
		ann.friendLuckyWishlist,
	);
	check('unannotated entries keep the plain family exclusion', ann.friendLuckyWishlist.includes('!+lapras'));
	// Owning EVERY catalog form falls back to the plain exclusion.
	const all = buildFilters([], ['vulpix'], { ...cfg, luckyForms: { vulpix: ['base', 'alola'] } }, [], 'en', t);
	check('all-forms annotation = plain exclusion', all.friendLuckyWishlist.startsWith('!+vulpix&'), all.friendLuckyWishlist);
	// Exclude-based form predicates (Kanto Raichu isolates as NOT-psychic)
	// De-Morgan into a positive term. Raichu's line also bottoms out in baby
	// Pichu, so the clause additionally carries the `eggsonly` widening — a
	// hundo Kanto Raichu is not a hundo Pichu, and Pichu cannot be de-evolved
	// into. This is the one catalog species where both refinements compose.
	const raichu = buildFilters(['raichu'], [], { ...cfg, hundoForms: { raichu: ['base'] } }, [], 'en', t);
	check(
		'exclude-based catalog predicate handled (hundo Kanto Raichu → !+raichu,psychic,eggsonly)',
		raichu.friendHundoWishlist.startsWith('!+raichu,psychic,eggsonly&'),
		raichu.friendHundoWishlist,
	);
	// The guaranteed-lucky variant inherits the scoped clauses.
	check(
		'guaranteed variant inherits the scoped exclusion',
		ann.friendLuckyWishlistGuaranteed.includes('!+vulpix,!fire'),
	);
	// Defaults (no annotations) are byte-identical to the pre-feature output.
	const a = buildFilters(hundos, luckies, cfg, [], 'en', t);
	check(
		'no annotations → wishlists unchanged',
		a.friendLuckyWishlist.includes('!+dragoran') || a.friendLuckyWishlist.includes('!+dragonite'),
	);
}

console.log('\nScenario 8h: line-level pack coverage — an owned evolution retires the base ask');
{
	const dexSet = (...d) => new Set(d);
	// The unit rule. A pack entry stands for its whole line, so anything in that
	// line fills the slot — in both directions, since the pack's ask exists only
	// to produce the evolution the pool actually wanted.
	check('Chikorita (152) covered by an owned Meganium (154)', lineSlotCovered(152, dexSet(154)));
	check('…by the mid-stage Bayleef (153) too', lineSlotCovered(152, dexSet(153)));
	check('…and by an exact Chikorita', lineSlotCovered(152, dexSet(152)));
	check('another line does not cover it', !lineSlotCovered(152, dexSet(6, 149)));
	check('empty have-list covers nothing', !lineSlotCovered(152, dexSet()));
	// Babies keep their own slot: nothing de-evolves, so only an exact copy
	// fills a baby ask. The reverse IS free and stays covered.
	check('Pichu (172) NOT covered by an owned Pikachu (25)', !lineSlotCovered(172, dexSet(25)));
	check('…nor by a Raichu (26)', !lineSlotCovered(172, dexSet(26)));
	check('…but an exact Pichu fills it', lineSlotCovered(172, dexSet(172)));
	check('Pikachu (25) IS covered by an owned baby Pichu (172)', lineSlotCovered(25, dexSet(172)));
	// Coin flips: a branch is filled only by its own members, the shared base
	// only once EVERY branch is (mirrors exclusionPlanFor).
	check('Silcoon (266) covered by an owned Beautifly (267)', lineSlotCovered(266, dexSet(267)));
	check('…not by the Cascoon branch', !lineSlotCovered(266, dexSet(268, 269)));
	check('…not by the 50/50 Wurmple base', !lineSlotCovered(266, dexSet(265)));
	check('Wurmple (265) needs both branches', !lineSlotCovered(265, dexSet(267)));
	// The split rules outrank the plain "I own this dex" shortcut: one Wurmple
	// evolves into exactly ONE branch, so owning it settles neither.
	check('…owning the shared base itself settles nothing', !lineSlotCovered(265, dexSet(265)));
	check('…not even together with one branch', !lineSlotCovered(265, dexSet(265, 267)));
	check('…and is covered once both are owned', lineSlotCovered(265, dexSet(267, 269)));
	check('Clamperl (366) behaves the same', !lineSlotCovered(366, dexSet(366)));
	check('a branch member is still filled by its own copy', lineSlotCovered(266, dexSet(266)));
	check('Clamperl (366) needs Huntail AND Gorebyss',
		!lineSlotCovered(366, dexSet(367)) && lineSlotCovered(366, dexSet(367, 368)));

	// The live regression (the reported bug): the starters pack asks for
	// Chikorita ('endivie' in the DE storage locale); a lucky Meganium
	// ('meganie') must retire that ask instead of leaving it on offer.
	const packCfg = { ...cfg, friendCollectSpecies: [] };
	const starters = (luckies) =>
		buildFilters([], luckies, packCfg, [], 'en', t).friendCollectSuggestions.find((s) => s.id === 'starters');
	check('starters pack offers endivie when nothing is owned', starters([]).species.includes('endivie'));
	check('lucky Meganie retires the endivie ask', !starters(['meganie']).species.includes('endivie'));
	check('a mid-stage lucky Lorblatt does too', !starters(['lorblatt']).species.includes('endivie'));
	check('an unrelated lucky leaves it alone', starters(['glurak']).species.includes('endivie'));
	check('…while pruning its own line (glumanda)', !starters(['glurak']).species.includes('glumanda'));
	// Curated targets follow the SAME rule — this is the Hornliu regression: a
	// pack flagged the entry as covered, then the curated chip it turned into
	// insisted it was not. The per-target override keeps an explicit pick in
	// the string when the user wants it there anyway.
	const curated = buildFilters([], ['meganie'], { ...cfg, friendCollectSpecies: ['endivie'] }, [], 'en', t);
	check('curated endivie is retired by a lucky Meganie',
		curated.friendCollectWishlist === '' && curated.friendCollectTargets[0].owned === true,
		curated.friendCollectWishlist);
	const forced = buildFilters([], ['meganie'],
		{ ...cfg, friendCollectSpecies: ['endivie'], friendCollectForced: ['endivie'] }, [], 'en', t);
	check('…unless the target is forced back into the string',
		forced.friendCollectWishlist.startsWith('chikorita&') && forced.friendCollectTargets[0].forced === true,
		forced.friendCollectWishlist);
	// Un-searchable slots gate the widening exactly as they gate `!+family`:
	// while a season is unticked the line keeps being asked for — and, since
	// the slot gate moved into friendCollectGoalOwned, so does the EXACT
	// species (see scenario 9b). One owned copy never stands in for four.
	const raidCfg = { ...packCfg, topAttackers: ['kronjuwild'] };
	const raids = (luckies, extra = {}) =>
		buildFilters([], luckies, { ...raidCfg, ...extra }, [], 'en', t)
			.friendCollectSuggestions.find((s) => s.id === 'meta-raids');
	check('a Kronjuwild attacker asks for Sesokitz', raids([])?.species.includes('sesokitz'));
	check('lucky Kronjuwild retires it', !raids(['kronjuwild']));
	check('…unless a season is still unticked',
		raids(['kronjuwild'], { luckySlots: { kronjuwild: ['spring'] } })?.species.includes('sesokitz'));
	check('all four seasons let the widening through',
		!raids(['kronjuwild'], { luckySlots: { kronjuwild: ['spring', 'summer', 'autumn', 'winter'] } }));
	check('exact-species coverage obeys the slot gate too',
		raids(['sesokitz'], { luckySlots: { sesokitz: ['spring'] } })?.species.includes('sesokitz'));
	check('…and retires once every season is ticked',
		!raids(['sesokitz'], { luckySlots: { sesokitz: ['spring', 'summer', 'autumn', 'winter'] } }));
	check('…while an unannotated lucky Sesokitz retires it as before',
		!raids(['sesokitz']));
	// …and the same rule through the pack path: an owned coin-flip base must not
	// retire its own ask (Wurmple sits in event pools, so this is reachable).
	const flip = (luckies) =>
		buildFilters([], luckies, { ...packCfg, topAttackers: ['waumpel'] }, [], 'en', t)
			.friendCollectSuggestions.find((s) => s.id === 'meta-raids');
	check('a lucky Waumpel does NOT retire the Waumpel ask', flip(['waumpel'])?.species.includes('waumpel'));
	check('…one branch alone does not either', flip(['papinella'])?.species.includes('waumpel'));
	check('…both branches do', !flip(['papinella', 'pudox']));
	// Focus composition: 'both' needs the line covered on BOTH goals.
	const bothCfg = { ...packCfg, friendCollectMode: 'both' };
	const bothStarters = (hundos, luckies) =>
		buildFilters(hundos, luckies, bothCfg, [], 'en', t).friendCollectSuggestions.find((s) => s.id === 'starters');
	check("'both' keeps asking while only the lucky landed",
		bothStarters([], ['meganie']).species.includes('endivie'));
	check("'both' retires the ask once the line is lucky AND hundo",
		!bothStarters(['lorblatt'], ['meganie']).species.includes('endivie'));
}

console.log('\nScenario 8i: family have-badges on curated chips — informational, never pruning');
{
	const dexSet = (...d) => new Set(d);
	// lineSlotOwner names the member lineSlotCovered found; same rules, same
	// carve-outs, and the species itself wins when it is owned outright.
	check('Chikorita (152) → the owned Bayleef (153)', lineSlotOwner(152, dexSet(153)) === 153);
	check('Meganium (154) → the owned Bayleef too', lineSlotOwner(154, dexSet(153)) === 153);
	check('an exact copy names itself', lineSlotOwner(152, dexSet(152, 154)) === 152);
	check('nothing in the line → null', lineSlotOwner(152, dexSet(6)) === null);
	check('baby carve-out holds: Pichu (172) is not named by a Pikachu', lineSlotOwner(172, dexSet(25)) === null);
	check('coin flip: Silcoon (266) named by Beautifly, not by the Cascoon branch',
		lineSlotOwner(266, dexSet(267, 269)) === 267 && lineSlotOwner(266, dexSet(268, 269)) === null);
	check('the shared base names nobody until both branches are owned',
		lineSlotOwner(265, dexSet(265, 267)) === null && lineSlotOwner(265, dexSet(267, 269)) === 267);
	check('agrees with lineSlotCovered everywhere it matters',
		[[152, dexSet(154)], [172, dexSet(25)], [266, dexSet(269)], [265, dexSet(267, 269)]].every(
			([d, owned]) => lineSlotCovered(d, owned) === (lineSlotOwner(d, owned) !== null)));

	// On the targets: the lucky/hundo elsewhere in the line that fills a
	// target's slot is named on the chip, and the target counts as owned.
	const lineCfg = { ...cfg, friendCollectSpecies: ['endivie', 'meganie', 'glumanda'], friendCollectMode: 'lucky' };
	const r = buildFilters(['lorblatt'], ['lorblatt'], lineCfg, [], 'en', t);
	check('curated chips carry the line owner, in the output locale',
		JSON.stringify(r.friendCollectTargets.map((x) => [x.display, x.lineLucky, x.lineHundo])) ===
			JSON.stringify([
				['chikorita', 'bayleef', 'bayleef'],
				['meganium', 'bayleef', 'bayleef'],
				['charmander', null, null],
			]),
		JSON.stringify(r.friendCollectTargets.map((x) => [x.display, x.lineLucky, x.lineHundo])));
	check('…the line-mates count as owned, the exact flag stays honest',
		r.friendCollectTargets.slice(0, 2).every((x) => x.owned && !x.ownedLucky) && !r.friendCollectTargets[2].owned);
	check('only the unrelated pick stays in the string',
		r.friendCollectWishlist.startsWith('charmander&'), r.friendCollectWishlist);
	// The exact owner keeps the solid badge alone — no doubled-up family badge.
	const exact = buildFilters([], ['endivie'], lineCfg, [], 'en', t);
	check('an exactly-owned target badges exact, not family',
		exact.friendCollectTargets[0].ownedLucky === true && exact.friendCollectTargets[0].lineLucky === null);
	check('…while its line-mates badge family', exact.friendCollectTargets[1].lineLucky === 'chikorita');
	// Carve-outs reach the badge too.
	const babies = buildFilters([], ['pikachu'], { ...cfg, friendCollectSpecies: ['pichu', 'raichu'] }, [], 'en', t);
	check('a lucky Pikachu badges Raichu but never Pichu',
		babies.friendCollectTargets[0].lineLucky === null && babies.friendCollectTargets[1].lineLucky === 'pikachu',
		JSON.stringify(babies.friendCollectTargets.map((x) => [x.display, x.lineLucky])));
	const slots = buildFilters([], ['kronjuwild'], { ...cfg, friendCollectSpecies: ['sesokitz'] }, [], 'en', t);
	check('an un-searchable slot line badges while every slot is unannotated',
		slots.friendCollectTargets[0].lineLucky === 'sawsbuck');
	const slotGap = buildFilters([], ['kronjuwild'], { ...cfg, friendCollectSpecies: ['sesokitz'], luckySlots: { kronjuwild: ['spring'] } }, [], 'en', t);
	check('…and withholds the badge once a slot is ticked but incomplete',
		slotGap.friendCollectTargets[0].lineLucky === null);
}

console.log('\nScenario 8c: have-list line scopes — family / upward / exact');
{
	// The Hornliu case (13 → Kokuna 14 → Bibor 15). The have-list scope on the
	// OWNED copy says what it stands for; every consumer reads the same map.
	const S = (...d) => new Set(d);
	const scopeOf = (m) => (d) => m[d] || 'family';
	check('upwardReach is self + descendants', JSON.stringify(upwardReach(14)) === '[14,15]');
	check('…and just the base on a coin flip (Wurmple 265)', JSON.stringify(upwardReach(265)) === '[265]');
	check('…while a branch member climbs its own branch', JSON.stringify(upwardReach(266)) === '[266,267]');
	check('lineHasStages: Weedle yes, Lapras no, Beedrill yes',
		lineHasStages(13) && !lineHasStages(131) && lineHasStages(15));

	// lineSlotCovered under the three scopes.
	check('family Bibor fills Hornliu', lineSlotCovered(13, S(15), null, scopeOf({})));
	check('exact Bibor does not', !lineSlotCovered(13, S(15), null, scopeOf({ 15: 'exact' })));
	check('…but still fills Bibor', lineSlotCovered(15, S(15), null, scopeOf({ 15: 'exact' })));
	check('upward Kokuna fills Bibor', lineSlotCovered(15, S(14), null, scopeOf({ 14: 'upward' })));
	check('…and Kokuna', lineSlotCovered(14, S(14), null, scopeOf({ 14: 'upward' })));
	check('…but not Hornliu', !lineSlotCovered(13, S(14), null, scopeOf({ 14: 'upward' })));
	check('no scope lookup = every copy family-scoped (unchanged)', lineSlotCovered(13, S(15)));
	check('an explicit scope is literal on a coin flip: exact Wurmple fills Wurmple',
		lineSlotCovered(265, S(265), null, scopeOf({ 265: 'exact' })) && !lineSlotCovered(265, S(265), null, scopeOf({})));
	check('…and does not count toward "every branch owned"',
		!lineSlotCovered(265, S(267, 269), null, scopeOf({ 267: 'exact' })) &&
			lineSlotCovered(265, S(267, 269), null, scopeOf({})));
	check('upward from the coin-flip base settles no branch',
		!lineSlotCovered(266, S(265), null, scopeOf({ 265: 'upward' })));
	check('babies stay their own slot under every scope',
		!lineSlotCovered(172, S(25), null, scopeOf({ 25: 'upward' })) && !lineSlotCovered(172, S(25), null, scopeOf({ 25: 'exact' })));
	check('lineSlotOwner names the explicit copy, or nobody',
		lineSlotOwner(15, S(14), scopeOf({ 14: 'upward' })) === 14 &&
			lineSlotOwner(13, S(15), scopeOf({ 15: 'exact' })) === null &&
			lineSlotOwner(13, S(15), scopeOf({})) === 15);

	// Through buildFilters: curated chips, the curated string, the fallback
	// lucky wishlist and the packs all move together.
	const line = { ...cfg, friendCollectSpecies: ['hornliu', 'kokuna', 'bibor'], friendCollectMode: 'lucky' };
	const flags = (r) => r.friendCollectTargets.map((x) => `${x.display}${x.owned ? '✓' : ''}`).join(' ');
	const fam = buildFilters([], ['bibor'], line, [], 'en', t);
	check('family (default): lucky Bibor retires the whole line',
		flags(fam) === 'weedle✓ kakuna✓ beedrill✓' && fam.friendCollectWishlist === '', flags(fam));
	check('…fallback wishlist excludes +beedrill', fam.friendLuckyWishlist.startsWith('!+beedrill&'), fam.friendLuckyWishlist);
	const exact = buildFilters([], ['bibor'], { ...line, luckyScope: { bibor: 'exact' } }, [], 'en', t);
	check('exact: only Bibor is retired', flags(exact) === 'weedle kakuna beedrill✓', flags(exact));
	check('…the curated string keeps the other two', exact.friendCollectWishlist.startsWith('weedle,kakuna&'), exact.friendCollectWishlist);
	check('…fallback wishlist excludes the bare species, no +', exact.friendLuckyWishlist.startsWith('!beedrill&'), exact.friendLuckyWishlist);
	check('…no family badge for Weedle (the Bibor does not fill it)',
		exact.friendCollectTargets[0].lineLucky === null);
	const up = buildFilters([], ['kokuna'], { ...line, luckyScope: { kokuna: 'upward' } }, [], 'en', t);
	check('upward: Kokuna retires Kokuna and Bibor, not Hornliu', flags(up) === 'weedle kakuna✓ beedrill✓', flags(up));
	check('…Bibor badges the Kokuna as its owner', up.friendCollectTargets[2].lineLucky === 'kakuna');
	check('…fallback wishlist excludes both members bare', up.friendLuckyWishlist.startsWith('!kakuna&!beedrill&'), up.friendLuckyWishlist);
	check('…explanations name the scope rule',
		up.friendLuckyClauses.filter((c) => c.why === 'app.clause_why.friend_have_lucky_scope').length === 2);
	// Packs: the live Hornliu case. Whatever the event feed holds today, the
	// evergreen packs never offer a line-covered base and do offer it again
	// under an exact scope on its final stage.
	const packHas = (r, name) => r.friendCollectSuggestions.some((s) => s.species.includes(name) && !(s.owned || [])[s.species.indexOf(name)]);
	const noCur = { ...cfg, friendCollectSpecies: [] };
	const packFam = buildFilters([], ['meganie'], noCur, [], 'en', t);
	const packExact = buildFilters([], ['meganie'], { ...noCur, luckyScope: { meganie: 'exact' } }, [], 'en', t);
	check('packs: family Meganie retires endivie, exact Meganie offers it again',
		!packHas(packFam, 'endivie') && packHas(packExact, 'endivie'));
	// Regional forms ride along by key on an explicit scope: a Kanto Vulpix,
	// 'upward', hides only Kanto Vulpix and Kanto Ninetales.
	const vulpix = buildFilters([], ['vulpix'], { ...noCur, luckyScope: { vulpix: 'upward' }, luckyForms: { vulpix: ['base'] } }, [], 'en', t);
	check('form-scoped upward exclusion per member',
		vulpix.friendLuckyWishlist.startsWith('!vulpix,!fire&!ninetales,!fire&'), vulpix.friendLuckyWishlist);
	// The hundo map is the same machinery.
	const hundoExact = buildFilters(['bibor'], [], { ...line, friendCollectMode: 'hundo', hundoScope: { bibor: 'exact' } }, [], 'en', t);
	check('hundoScope drives the hundo focus the same way', flags(hundoExact) === 'weedle kakuna beedrill✓', flags(hundoExact));
	// Merge: only the two explicit values, only for species with a line, keys canonicalized.
	const merged = mergeImportedConfig({ luckyScope: { Beedrill: 'exact', lapras: 'exact', kokuna: 'family', hornliu: 'bogus' }, hundoScope: 'junk' });
	check('merge keeps explicit scopes on line species only, canonicalized',
		JSON.stringify(merged.luckyScope) === '{"bibor":"exact"}' && JSON.stringify(merged.hundoScope) === '{}',
		JSON.stringify([merged.luckyScope, merged.hundoScope]));
	check('DEFAULT_CONFIG carries empty scope maps',
		JSON.stringify(DEFAULT_CONFIG.luckyScope) === '{}' && JSON.stringify(DEFAULT_CONFIG.hundoScope) === '{}');

	// Babies default to 'exact': a lucky Pichu is kept as a Pichu, so it fills
	// the Pichu slot alone and Pikachu / Raichu stay wanted — on the curated
	// list, in the fallback wishlist and in the packs. Scoping the baby to its
	// family by hand is the way to say "I will evolve it".
	check('haveScopeDefault: babies exact, everything else family',
		haveScopeDefault(172) === 'exact' && haveScopeDefault(25) === 'family' && haveScopeDefault(13) === 'family');
	check('the badge cycles through upward from either default',
		JSON.stringify(haveScopeCycle('family')) === '["family","upward","exact"]' &&
			JSON.stringify(haveScopeCycle('exact')) === '["exact","upward","family"]');
	check('haveScopeOf falls back to the species default',
		haveScopeOf({}, 'pichu', 172) === 'exact' && haveScopeOf({ pichu: 'family' }, 'pichu', 172) === 'family' &&
			haveScopeOf({}, 'bibor', 15) === 'family' && haveScopeOf({ bibor: 'bogus' }, 'bibor', 15) === 'family');
	const babyLine = { ...cfg, friendCollectSpecies: ['pichu', 'pikachu', 'raichu'], friendCollectMode: 'lucky' };
	const luckyPichu = buildFilters([], ['pichu'], babyLine, [], 'en', t);
	check('lucky Pichu retires only Pichu', flags(luckyPichu) === 'pichu✓ pikachu raichu', flags(luckyPichu));
	check('…fallback wishlist excludes the baby alone', luckyPichu.friendLuckyWishlist.startsWith('!pichu&'), luckyPichu.friendLuckyWishlist);
	const evolvedPichu = buildFilters([], ['pichu'], { ...babyLine, luckyScope: { pichu: 'family' } }, [], 'en', t);
	check('a baby scoped to its family covers the line', flags(evolvedPichu) === 'pichu✓ pikachu✓ raichu✓', flags(evolvedPichu));
	check('…and the fallback wishlist widens to +pichu', evolvedPichu.friendLuckyWishlist.startsWith('!+pichu&'));
	const upPichu = buildFilters([], ['pichu'], { ...babyLine, luckyScope: { pichu: 'upward' } }, [], 'en', t);
	check('upward from a baby reaches its evolutions too', flags(upPichu) === 'pichu✓ pikachu✓ raichu✓' && upPichu.friendLuckyWishlist.startsWith('!pichu&!pikachu&!raichu&'), upPichu.friendLuckyWishlist);
	check('the baby target itself still needs an exact copy', flags(buildFilters([], ['pikachu'], babyLine, [], 'en', t)) === 'pichu pikachu✓ raichu✓');
	const babyMerge = mergeImportedConfig({ luckyScope: { pichu: 'exact', magby: 'family', bibor: 'family', kokuna: 'upward' } });
	check('merge stores only scopes that differ from the species default',
		JSON.stringify(babyMerge.luckyScope) === '{"magby":"family","kokuna":"upward"}', JSON.stringify(babyMerge.luckyScope));

	// The partition is built once per have-list and the owner-naming core reads
	// it; the boolean wrappers are the same answer on a plain Set.
	const part = ownedLinePartition(S(15, 14, 131), scopeOf({ 14: 'upward' }));
	check('partition splits family / explicit and roots only the family copies',
		JSON.stringify([...part.familyOwned]) === '[15,131]' && JSON.stringify(part.explicit) === '[[14,"upward"]]' &&
			part.roots.has(13) && part.roots.has(131) && part.roots.size === 2);
	check('lineSlotOwnerIn agrees with the wrappers',
		[[13, 15], [14, 14], [15, 14], [131, 131], [172, null]].every(
			([d, owner]) => lineSlotOwnerIn(d, part) === owner &&
				(lineSlotOwner(d, S(15, 14, 131), scopeOf({ 14: 'upward' })) === owner) &&
				(lineSlotCovered(d, S(15, 14, 131), null, scopeOf({ 14: 'upward' })) === (owner !== null))));

	// Coverage reads the OWNER's annotations, not the target's: a Kanto-only
	// lucky Vulpix fills a Vulnona ask that still wants Kanto, and never one
	// narrowed to Alola. (Copilot's finding on the first cut of this PR.)
	const ninetales = { ...cfg, friendCollectSpecies: ['vulnona'], friendCollectMode: 'lucky' };
	const kantoVulpix = { luckyForms: { vulpix: ['base'] } };
	const anyForm = buildFilters([], ['vulpix'], { ...ninetales, ...kantoVulpix }, [], 'en', t);
	check('Kanto-only lucky Vulpix covers an unrestricted Vulnona ask',
		anyForm.friendCollectTargets[0].owned === true && anyForm.friendCollectTargets[0].lineLucky === 'vulpix');
	const alolaOnly = buildFilters([], ['vulpix'],
		{ ...ninetales, ...kantoVulpix, friendCollectDropForms: { vulnona: ['base'] } }, [], 'en', t);
	check('…but not a Vulnona ask narrowed to Alola',
		alolaOnly.friendCollectTargets[0].owned === false && alolaOnly.friendCollectWishlist.startsWith('ninetales&'),
		alolaOnly.friendCollectWishlist);
	const kantoOnly = buildFilters([], ['vulpix'],
		{ ...ninetales, ...kantoVulpix, friendCollectDropForms: { vulnona: ['alola'] } }, [], 'en', t);
	check('…and does cover one narrowed to Kanto', kantoOnly.friendCollectTargets[0].owned === true);
	const unannotated = buildFilters([], ['vulpix'],
		{ ...ninetales, friendCollectDropForms: { vulnona: ['base'] } }, [], 'en', t);
	check('an unannotated owner still covers every form (opt-in rule unchanged)',
		unannotated.friendCollectTargets[0].owned === true);
	// The packs read the same gate: a Kanto-only lucky Vulnona retires the
	// Vulpix ask (no form restriction on a pack entry) — line-level as before.
	check('lineOwnerCovers is the shared gate', lineOwnerCovers(37, { forms: { vulpix: ['base'] } }, { forms: ['alola'] }) === false &&
		lineOwnerCovers(37, { forms: { vulpix: ['base'] } }, { forms: ['base', 'alola'] }) === true &&
		lineOwnerCovers(null, {}, {}) === false);
	// The notice reads the have-lists through the same helpers as the filter.
	const haveLine = buildOwnedLine(['vulpix', 'bibor'], {}, { bibor: 'exact' });
	check('buildOwnedLine + lineCoverageOwner mirror the filter',
		lineCoverageOwner(38, haveLine) === 37 && lineCoverageOwner(13, haveLine) === null && lineCoverageOwner(15, haveLine) === 15);
	check('friendCollectWantsFor derives gender / forms / slots from the config',
		JSON.stringify(friendCollectWantsFor({ friendCollectGenders: { wadribie: 'female' }, friendCollectDropForms: { vulnona: ['base'] } }, 'vulnona')) ===
			JSON.stringify({ gender: null, forms: ['alola'], slots: null }) &&
			friendCollectWantsFor({ friendCollectGenders: { wadribie: 'female' } }, 'wadribie').gender === 'female');
}

console.log('\nScenario 9: config merge');
{
	const m = mergeImportedConfig({ friendCollectSpecies: ['Dragonite', '131'], friendCollectMode: 'weird' });
	check(
		'species canonicalized to storage locale',
		JSON.stringify(m.friendCollectSpecies) === JSON.stringify(['dragoran', 'lapras']),
		JSON.stringify(m.friendCollectSpecies),
	);
	check("unknown mode falls back to 'lucky'", m.friendCollectMode === 'lucky');
	check(
		"'both' mode survives the merge",
		mergeImportedConfig({ friendCollectMode: 'both' }).friendCollectMode === 'both',
	);
	const legacy = mergeImportedConfig({});
	check(
		'legacy configs back-fill the defaults',
		Array.isArray(legacy.friendCollectSpecies) &&
			legacy.friendCollectSpecies.length === 0 &&
			legacy.friendCollectMode === 'lucky' &&
			legacy.friendCollectGuaranteedOnly === false,
	);
	check(
		'guaranteed-only: true survives the merge',
		mergeImportedConfig({ friendCollectGuaranteedOnly: true }).friendCollectGuaranteedOnly === true,
	);
	check(
		'guaranteed-only: junk coerces to false',
		mergeImportedConfig({ friendCollectGuaranteedOnly: 'yes' }).friendCollectGuaranteedOnly === false,
	);
	const mf = mergeImportedConfig({
		friendCollectSpecies: ['Dragonite', '131'],
		friendCollectForced: ['Dragonite', 'Pikachu'],
	});
	check(
		'forced overrides canonicalized and filtered to the curated list',
		JSON.stringify(mf.friendCollectForced) === JSON.stringify(['dragoran']),
		JSON.stringify(mf.friendCollectForced),
	);
	const legacyForced = mergeImportedConfig({}).friendCollectForced;
	check('legacy configs back-fill an empty forced list', Array.isArray(legacyForced) && legacyForced.length === 0);
	check(
		'junk forced value coerces to empty',
		mergeImportedConfig({ friendCollectForced: 'yes' }).friendCollectForced.length === 0,
	);
	// Species-keyed side-band maps: canonicalized keys, validated values,
	// curated-subset enforcement where the list lives in config.
	const maps = mergeImportedConfig({
		friendCollectSpecies: ['Vulpix', 'Dratini'],
		friendCollectGenders: { Vulpix: 'female', Dratini: 'weird', Pikachu: 'male' },
		friendCollectDropForms: { Vulpix: ['base', 'bogus'], Dratini: ['base'], Meowth: ['alola'] },
		hundoForms: { Meowth: ['galar', 'junk'], Lapras: ['base'] },
		luckyForms: 'junk',
	});
	check(
		'genders: canonical keys, valid values, curated subset only',
		JSON.stringify(maps.friendCollectGenders) === JSON.stringify({ vulpix: 'female' }),
		JSON.stringify(maps.friendCollectGenders),
	);
	check(
		'dropForms: catalog-validated, non-catalog species dropped',
		JSON.stringify(maps.friendCollectDropForms) === JSON.stringify({ vulpix: ['base'] }),
		JSON.stringify(maps.friendCollectDropForms),
	);
	check(
		'have-list form maps: keys canonicalized (Meowth → mauzi), junk form keys dropped',
		JSON.stringify(maps.hundoForms) === JSON.stringify({ mauzi: ['galar'] }),
		JSON.stringify(maps.hundoForms),
	);
	check('scalar junk map coerces to empty', JSON.stringify(maps.luckyForms) === '{}');
	check(
		'dropping every catalog form is rejected as junk',
		JSON.stringify(
			mergeImportedConfig({ friendCollectSpecies: ['Vulpix'], friendCollectDropForms: { Vulpix: ['base', 'alola'] } })
				.friendCollectDropForms,
		) === '{}',
	);
	const slotMaps = mergeImportedConfig({
		friendCollectSpecies: ['Burmy', 'Dratini'],
		// burmy has four slots — dropping two is a real restriction; dratini has
		// none, so its entry is junk; wormadam is not curated.
		friendCollectDropSlots: { Burmy: ['sandy', 'bogus', 'trash'], Dratini: ['plant'], Wormadam: ['plant'] },
	});
	check(
		'dropSlots: catalog-validated, non-slot and non-curated species dropped',
		JSON.stringify(slotMaps.friendCollectDropSlots) === JSON.stringify({ burmy: ['sandy', 'trash'] }),
		JSON.stringify(slotMaps.friendCollectDropSlots),
	);
	check(
		'dropping every slot is rejected as junk',
		JSON.stringify(
			mergeImportedConfig({
				friendCollectSpecies: ['Burmy'],
				friendCollectDropSlots: { Burmy: ['male', 'plant', 'sandy', 'trash'] },
			}).friendCollectDropSlots,
		) === '{}',
	);
	const legacyMaps = mergeImportedConfig({});
	check(
		'legacy configs back-fill all five maps empty',
		[
			legacyMaps.friendCollectGenders,
			legacyMaps.friendCollectDropForms,
			legacyMaps.friendCollectDropSlots,
			legacyMaps.hundoForms,
			legacyMaps.luckyForms,
		].every((m) => m && typeof m === 'object' && Object.keys(m).length === 0),
	);
}

console.log('\nScenario 9b: un-searchable slots gate coverage the same way they gate the auto wishlist');
{
	// The reported gap: the have-list could already say "my lucky Burmy is the
	// plant cloak", but the curated wishlist then counted the species as done
	// and stopped asking friends for the other three cloaks — while the
	// automatic lucky wishlist correctly withheld its `!+burmy` exclusion.
	const slotCfg = {
		...DEFAULT_CONFIG,
		topAttackers: DEFAULT_TOP_ATTACKERS,
		friendCollectSpecies: ['burmy', 'sesokitz'],
		friendCollectMode: 'lucky',
		luckySlots: { burmy: ['plant'], sesokitz: ['spring'] },
	};
	const owned = ['burmy', 'sesokitz'];
	const r = buildFilters([], owned, slotCfg, [], 'en', t);
	check(
		'a partly-slotted lucky no longer covers the target',
		r.friendCollectTargets.every((tg) => tg.owned === false),
		JSON.stringify(r.friendCollectTargets.map((tg) => [tg.display, tg.owned])),
	);
	check(
		'both targets stay in the curated string',
		r.friendCollectWishlist.startsWith('burmy,deerling&'),
		r.friendCollectWishlist,
	);
	check(
		'the auto lucky wishlist still withholds its family exclusions (unchanged)',
		!r.friendLuckyWishlist.includes('!+burmy') && !r.friendLuckyWishlist.includes('!+deerling'),
		r.friendLuckyWishlist,
	);
	// Slots are un-searchable, so nothing about them may reach the string.
	check(
		'no slot term leaks into the filter',
		!/plant|sandy|trash|spring|summer|autumn|winter/i.test(r.friendCollectWishlist),
		r.friendCollectWishlist,
	);
	// Every slot ticked → covered again, exactly as before the change.
	const full = buildFilters([], owned, {
		...slotCfg,
		luckySlots: { burmy: ['male', 'plant', 'sandy', 'trash'], sesokitz: ['spring', 'summer', 'autumn', 'winter'] },
	}, [], 'en', t);
	check(
		'a complete slot set covers the target again',
		full.friendCollectTargets.every((tg) => tg.owned === true) && full.friendCollectWishlist === '',
		JSON.stringify(full.friendCollectTargets.map((tg) => [tg.display, tg.owned])),
	);
	// Dropping the slots you don't want narrows what has to be owned.
	const dropped = buildFilters([], owned, {
		...slotCfg,
		friendCollectDropSlots: { burmy: ['male', 'sandy', 'trash'] },
	}, [], 'en', t);
	check(
		'dropping every other cloak makes the owned plant cloak enough',
		dropped.friendCollectTargets.find((tg) => tg.display === 'burmy')?.owned === true,
		JSON.stringify(dropped.friendCollectTargets.map((tg) => [tg.display, tg.owned])),
	);
	// Opt-in rule: an unannotated have-entry still covers the whole species.
	const unannotated = buildFilters([], owned, { ...slotCfg, luckySlots: {} }, [], 'en', t);
	check(
		'an unannotated lucky covers the species as before',
		unannotated.friendCollectTargets.every((tg) => tg.owned === true),
		JSON.stringify(unannotated.friendCollectTargets.map((tg) => [tg.display, tg.owned])),
	);
	// The chip needs to know which slots the ACTIVE goal already holds.
	check(
		'targets expose the active goal\'s owned slots for the chip badges',
		JSON.stringify(r.friendCollectTargets.map((tg) => tg.slotsOwned)) === JSON.stringify([['plant'], ['spring']]),
		JSON.stringify(r.friendCollectTargets.map((tg) => tg.slotsOwned)),
	);
	check(
		'a species without slots reports none',
		buildFilters([], [], { ...slotCfg, friendCollectSpecies: ['dratini'] }, [], 'en', t)
			.friendCollectTargets[0].slotsOwned === null,
	);
	// 'both' mode: the chip's owned markers are the INTERSECTION of the two
	// have-lists, because that is what coverage demands there. A slot the lucky
	// list holds but the hundo list does not is not done, and marking it so
	// would promise a hundo hunt was over before it started.
	{
		const bothCfg = {
			...slotCfg,
			friendCollectSpecies: ['burmy'],
			friendCollectMode: 'both',
			luckySlots: { burmy: ['plant', 'sandy'] },
			hundoSlots: { burmy: ['plant'] },
		};
		const both = buildFilters(['burmy'], ['burmy'], bothCfg, [], 'en', t).friendCollectTargets[0];
		check(
			"'both' marks only the slots BOTH goals hold",
			JSON.stringify(both.slotsOwned) === JSON.stringify(['plant']),
			JSON.stringify(both.slotsOwned),
		);
		const luckyOnly = buildFilters(['burmy'], ['burmy'], { ...bothCfg, friendCollectMode: 'lucky' }, [], 'en', t)
			.friendCollectTargets[0];
		const hundoOnly = buildFilters(['burmy'], ['burmy'], { ...bothCfg, friendCollectMode: 'hundo' }, [], 'en', t)
			.friendCollectTargets[0];
		check(
			'…while each single-goal focus reads its own have-list',
			JSON.stringify(luckyOnly.slotsOwned) === JSON.stringify(['plant', 'sandy']) &&
				JSON.stringify(hundoOnly.slotsOwned) === JSON.stringify(['plant']),
			`${JSON.stringify(luckyOnly.slotsOwned)} / ${JSON.stringify(hundoOnly.slotsOwned)}`,
		);
		check(
			'…and the target stays uncovered while either goal is short',
			both.owned === false,
		);
	}
	// Hundo focus reads the hundo slot map, not the lucky one.
	const hundoFocus = buildFilters(owned, [], {
		...slotCfg,
		friendCollectMode: 'hundo',
		luckySlots: {},
		hundoSlots: { burmy: ['plant'], sesokitz: ['spring'] },
	}, [], 'en', t);
	check(
		'hundo focus gates on hundoSlots',
		hundoFocus.friendCollectTargets.every((tg) => tg.owned === false),
		JSON.stringify(hundoFocus.friendCollectTargets.map((tg) => [tg.display, tg.owned])),
	);
}

console.log('\nScenario 10: species-meta snapshot shape (bad syncs must not silently empty the packs)');
{
	const special = new Set(SPECIES_META.specialTradeDex || []);
	check('specialTradeDex non-empty', special.size > 0);
	check('starterDex non-empty, whole trios (3 per gen)', (SPECIES_META.starterDex || []).length >= 27 && SPECIES_META.starterDex.length % 3 === 0);
	check('powerLineDex non-empty', (SPECIES_META.powerLineDex || []).length > 0);
	// megaDex feeds the mega pack; a bad sync must not empty it silently. It is
	// the RAW mega-capable roster (evolved stages, special-trade megas and all)
	// — the pack builder does the base remap and the trade filtering.
	const megaDex = SPECIES_META.megaDex || [];
	check('megaDex non-empty (>= 40 released megas)', megaDex.length >= 40, String(megaDex.length));
	check('megaDex is a roster, not the whole dex', megaDex.length <= 200, String(megaDex.length));
	check(
		'megaDex holds the mega-capable stage, not the base',
		[3, 6, 9, 15, 94].every((d) => megaDex.includes(d)) && ![1, 4, 7].some((d) => megaDex.includes(d)),
	);
	check('Primal Reversion is not a Mega (Kyogre 382 / Groudon 383 out)', !megaDex.includes(382) && !megaDex.includes(383));
	check('Nihilego (Ultra Beast) is special-trade', special.has(793));
	check('Mewtwo is special-trade', special.has(150));
	check('Meltan is special-trade (tradeable, but never a regular trade)', special.has(808) && special.has(809));
	check(
		'specialTradeDex ∩ starterDex = ∅',
		(SPECIES_META.starterDex || []).every((dex) => !special.has(dex)),
	);
	check(
		'specialTradeDex ∩ powerLineDex = ∅',
		(SPECIES_META.powerLineDex || []).every((dex) => !special.has(dex)),
	);
	// evoParentByDex: the collectible-base remap dies silently (every species
	// counts as its own base) if a bad sync empties this — so gate the shape.
	const parents = SPECIES_META.evoParentByDex || {};
	check('evoParentByDex present and populated (>400 steps)', Object.keys(parents).length > 400);
	check('Ivysaur → Bulbasaur (2 → 1)', parents['2'] === 1);
	check('Greedent → Skwovet (820 → 819)', parents['820'] === 819);
	check('Pikachu → Pichu (25 → 172): babies are real parents in the raw map', parents['25'] === 172);
	check('bases have no parent entry', parents['1'] === undefined && parents['147'] === undefined);
	let cyclic = false;
	for (const start of Object.keys(parents)) {
		let cur = parseInt(start, 10);
		for (let hops = 0; parents[String(cur)] !== undefined; hops++) {
			if (hops >= 10) { cyclic = true; break; }
			cur = parents[String(cur)];
		}
		if (cyclic) break;
	}
	check('parent walks always terminate (no cycles)', !cyclic);
}

console.log('\nScenario 11b: game-master evolutionBranch parser (offline sample)');
{
	// Shape mirrors latest.json. Must map branch targets via pokemonId → dex,
	// skip mega temp-evos, dedupe per-form repeats, and catch cross-dex
	// regional-form evolutions (Galarian Meowth → Perrserker).
	const sample = [
		{ templateId: 'V0001_POKEMON_BULBASAUR', data: { templateId: 'V0001_POKEMON_BULBASAUR', pokemonSettings: { pokemonId: 'BULBASAUR', evolutionBranch: [{ evolution: 'IVYSAUR', candyCost: 25 }] } } },
		{ templateId: 'V0001_POKEMON_BULBASAUR_NORMAL', data: { templateId: 'V0001_POKEMON_BULBASAUR_NORMAL', pokemonSettings: { pokemonId: 'BULBASAUR', evolutionBranch: [{ evolution: 'IVYSAUR', candyCost: 25, form: 'IVYSAUR_NORMAL' }] } } },
		{ templateId: 'V0002_POKEMON_IVYSAUR', data: { templateId: 'V0002_POKEMON_IVYSAUR', pokemonSettings: { pokemonId: 'IVYSAUR', evolutionBranch: [{ evolution: 'VENUSAUR', candyCost: 100 }] } } },
		{ templateId: 'V0003_POKEMON_VENUSAUR', data: { templateId: 'V0003_POKEMON_VENUSAUR', pokemonSettings: { pokemonId: 'VENUSAUR', evolutionBranch: [{ temporaryEvolution: 'TEMP_EVOLUTION_MEGA' }] } } },
		{ templateId: 'V0052_POKEMON_MEOWTH_GALARIAN', data: { templateId: 'V0052_POKEMON_MEOWTH_GALARIAN', pokemonSettings: { pokemonId: 'MEOWTH', evolutionBranch: [{ evolution: 'PERRSERKER', candyCost: 50 }] } } },
		{ templateId: 'V0863_POKEMON_PERRSERKER', data: { templateId: 'V0863_POKEMON_PERRSERKER', pokemonSettings: { pokemonId: 'PERRSERKER' } } },
		{ templateId: 'COMBAT_V0001_MOVE_WRAP', data: { templateId: 'COMBAT_V0001_MOVE_WRAP' } },
		null,
	];
	const p = evoParentsFromGameMaster(sample);
	check('Ivysaur → Bulbasaur', p.get(2) === 1);
	check('Venusaur → Ivysaur', p.get(3) === 2);
	check('Perrserker → Meowth (cross-dex regional-form evo)', p.get(863) === 52);
	check('mega temp-evo branch ignored, per-form repeats deduped', p.size === 3, JSON.stringify([...p]));
	check('empty/absent game master yields empty map', evoParentsFromGameMaster(null).size === 0);
	for (const wrapper of ['template', 'templates', 'itemTemplate']) {
		const wrapped = evoParentsFromGameMaster({ [wrapper]: sample });
		check(
			`wrapped game master shape '{ ${wrapper}: [...] }' parses identically`,
			wrapped.size === 3 && wrapped.get(2) === 1 && wrapped.get(863) === 52,
		);
	}
}

console.log('\nScenario 11c: game-master mega parser (offline sample)');
{
	// Both signals must work alone (either could be reshaped upstream), X/Y
	// must collapse onto the one species dex, and PRIMAL must not count.
	const sample = [
		{ templateId: 'V0003_POKEMON_VENUSAUR', data: { templateId: 'V0003_POKEMON_VENUSAUR', pokemonSettings: { pokemonId: 'VENUSAUR', evolutionBranch: [{ temporaryEvolution: 'TEMP_EVOLUTION_MEGA', temporaryEvolutionEnergyCost: 200 }], tempEvoOverrides: [{ tempEvoId: 'TEMP_EVOLUTION_MEGA' }] } } },
		// branch-only signal
		{ templateId: 'V0006_POKEMON_CHARIZARD', data: { templateId: 'V0006_POKEMON_CHARIZARD', pokemonSettings: { pokemonId: 'CHARIZARD', evolutionBranch: [{ temporaryEvolution: 'TEMP_EVOLUTION_MEGA_X' }, { temporaryEvolution: 'TEMP_EVOLUTION_MEGA_Y' }] } } },
		// override-only signal
		{ templateId: 'V0094_POKEMON_GENGAR', data: { templateId: 'V0094_POKEMON_GENGAR', pokemonSettings: { pokemonId: 'GENGAR', tempEvoOverrides: [{ tempEvoId: 'TEMP_EVOLUTION_MEGA' }] } } },
		// Primal Reversion is a different mechanic — must not land in megaDex.
		{ templateId: 'V0382_POKEMON_KYOGRE', data: { templateId: 'V0382_POKEMON_KYOGRE', pokemonSettings: { pokemonId: 'KYOGRE', evolutionBranch: [{ temporaryEvolution: 'TEMP_EVOLUTION_PRIMAL' }], tempEvoOverrides: [{ tempEvoId: 'TEMP_EVOLUTION_PRIMAL' }] } } },
		// A plain evolution branch is not a mega.
		{ templateId: 'V0001_POKEMON_BULBASAUR', data: { templateId: 'V0001_POKEMON_BULBASAUR', pokemonSettings: { pokemonId: 'BULBASAUR', evolutionBranch: [{ evolution: 'IVYSAUR', candyCost: 25 }] } } },
		{ templateId: 'COMBAT_V0001_MOVE_WRAP', data: { templateId: 'COMBAT_V0001_MOVE_WRAP' } },
		null,
	];
	const ids = megaDexFromGameMaster(sample);
	check('both signals → Venusaur (3)', ids.has(3));
	check('evolutionBranch alone → Charizard (6)', ids.has(6));
	check('tempEvoOverrides alone → Gengar (94)', ids.has(94));
	check('Primal Kyogre (382) is not a mega', !ids.has(382));
	check('plain evolution branch is not a mega', !ids.has(1));
	check('Mega X/Y collapse onto one dex — exactly three species', ids.size === 3, JSON.stringify([...ids]));
	check('empty/absent game master yields empty set', megaDexFromGameMaster(null).size === 0);
	for (const wrapper of ['template', 'templates', 'itemTemplate']) {
		const wrapped = megaDexFromGameMaster({ [wrapper]: sample });
		check(
			`wrapped game master shape '{ ${wrapper}: [...] }' parses identically`,
			wrapped.size === 3 && wrapped.has(3) && wrapped.has(94),
		);
	}
	check('unrecognized object payload yields empty set', megaDexFromGameMaster({ foo: 1 }).size === 0);
}

console.log('\nScenario 11: game-master pokemonClass parser (offline sample)');
{
	// Shape mirrors PokeMiners latest.json: [{ templateId, data: { templateId,
	// pokemonSettings } }]. The parser must catch all three special classes,
	// ignore classless species, and survive malformed entries.
	const sample = [
		{ templateId: 'V0793_POKEMON_NIHILEGO', data: { templateId: 'V0793_POKEMON_NIHILEGO', pokemonSettings: { pokemonId: 'NIHILEGO', pokemonClass: 'POKEMON_CLASS_ULTRA_BEAST' } } },
		{ templateId: 'V0150_POKEMON_MEWTWO', data: { templateId: 'V0150_POKEMON_MEWTWO', pokemonSettings: { pokemonId: 'MEWTWO', pokemonClass: 'POKEMON_CLASS_LEGENDARY' } } },
		{ templateId: 'V0808_POKEMON_MELTAN', data: { templateId: 'V0808_POKEMON_MELTAN', pokemonSettings: { pokemonId: 'MELTAN', pokemonClass: 'POKEMON_CLASS_MYTHIC' } } },
		{ templateId: 'V0147_POKEMON_DRATINI', data: { templateId: 'V0147_POKEMON_DRATINI', pokemonSettings: { pokemonId: 'DRATINI' } } },
		{ templateId: 'COMBAT_V0001_MOVE_WRAP', data: { templateId: 'COMBAT_V0001_MOVE_WRAP' } },
		null,
	];
	const ids = specialTradeDexFromGameMaster(sample);
	check('Ultra Beast class → 793', ids.has(793));
	check('Legendary class → 150', ids.has(150));
	check('Mythic class → 808 (Meltan stays special-trade)', ids.has(808));
	check('classless species ignored', !ids.has(147));
	check('exactly the three special entries', ids.size === 3, JSON.stringify([...ids]));
	check('empty/absent game master yields empty set', specialTradeDexFromGameMaster(null).size === 0);
	// Wrapped payload shapes ({ template: [...] } etc.) must parse identically.
	for (const wrapper of ['template', 'templates', 'itemTemplate']) {
		const wrapped = specialTradeDexFromGameMaster({ [wrapper]: sample });
		check(
			`wrapped game master shape '{ ${wrapper}: [...] }' parses identically`,
			wrapped.size === 3 && wrapped.has(793) && wrapped.has(150) && wrapped.has(808),
		);
	}
	check('unrecognized object payload yields empty set', specialTradeDexFromGameMaster({ foo: 1 }).size === 0);
}

console.log('\nScenario 12: starter derivation over the generation table');
{
	// pogoapi's pokemon_generations feed is gone (stale since November 2025,
	// and its payload had changed shape often enough that the old parser
	// handled seven of them). Generation boundaries are a constant now, so
	// what needs testing moved with them: the table itself must be sound, and
	// the 0/3/6 trio rule must still land on the starters.
	const all = starterDexFromGenerations();
	check(
		'every generation contributes exactly three starter bases',
		all.size === GENERATIONS.length * 3,
		`${all.size} for ${GENERATIONS.length} generations`,
	);
	const EXPECTED = [
		1, 4, 7,          // Kanto
		152, 155, 158,    // Johto
		252, 255, 258,    // Hoenn
		387, 390, 393,    // Sinnoh
		495, 498, 501,    // Unova — see the Victini case below
		650, 653, 656,    // Kalos
		722, 725, 728,    // Alola
		810, 813, 816,    // Galar
		906, 909, 912,    // Paldea
	];
	// Unova is the one generation whose dex does NOT open with the trios:
	// Victini (494, mythical) sits ahead of them, which a live run caught via
	// the specialTradeDex ∩ starterDex guard. Exclusions are applied before
	// the nine-lowest cut, so passing it makes 495/498/501 fall out.
	const unova = starterDexFromGenerations(9, new Set([494]));
	check(
		'gen-5 starters skip Victini (494) and land on 495/498/501',
		unova.has(495) && unova.has(498) && unova.has(501) &&
			!unova.has(494) && !unova.has(497) && !unova.has(500),
		JSON.stringify([...unova].filter((d) => d >= 494 && d <= 510)),
	);
	check(
		'with Victini excluded, the derived set is exactly the known starter bases',
		EXPECTED.every((d) => unova.has(d)) && unova.size === EXPECTED.length,
		JSON.stringify([...unova].sort((a, b) => a - b)),
	);
	// Second and third stages must never appear: they are what the 0/3/6
	// offsets exist to skip.
	check(
		'evolved stages are not starters',
		[2, 3, 5, 6, 8, 9, 153, 156, 159, 907, 910].every((d) => !unova.has(d)),
	);

	// The table is load-bearing now, so guard its shape: contiguous, ascending,
	// gapless coverage of the national dex. A typo here would silently move
	// every starter after it.
	let contiguous = GENERATIONS[0].min === 1;
	for (let i = 0; i < GENERATIONS.length; i++) {
		const g = GENERATIONS[i];
		if (g.max < g.min) contiguous = false;
		if (i > 0 && g.min !== GENERATIONS[i - 1].max + 1) contiguous = false;
	}
	check('generation ranges are contiguous and ascending from dex 1', contiguous,
		GENERATIONS.map((g) => `${g.gen}:${g.min}-${g.max}`).join(' '));
	check('generationOf agrees with the boundaries',
		generationOf(1) === 1 && generationOf(151) === 1 && generationOf(152) === 2 &&
			generationOf(906) === 9 && generationOf(9999) === null);
	check('originRegion labels the base form by its origin generation',
		originRegion(52) === 'kanto' && originRegion(157) === 'johto' &&
			originRegion(724) === 'alola' && originRegion(906) === 'paldea');
	// Every species the app can name must fall inside the table — a new
	// generation shipping without a table entry is exactly the failure this
	// catches, and it is the one maintenance cost of pinning the boundaries.
	const beyond = Object.keys(POKEMON_NAMES_DICT)
		.map((k) => parseInt(k, 10))
		.filter((dex) => Number.isInteger(dex) && generationOf(dex) === null);
	check('every named species falls inside the generation table',
		beyond.length === 0,
		beyond.length ? `unmapped dex: ${beyond.slice(0, 10).join(', ')}` : '');
}

// ── Missing luckies / hundos packs (src/missing-pack.js) ────────────────────
console.log('\nmissing packs — picker');
{
	// Synthetic dex: km comes from the map, generation from the real table
	// (1-151 Kanto, 152-251 Johto, 252-386 Hoenn).
	const km = {};
	const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
	range(1, 40).forEach((d) => (km[d] = 1));
	range(41, 100).forEach((d) => (km[d] = 3));
	range(101, 150).forEach((d) => (km[d] = 5));
	range(152, 160).forEach((d) => (km[d] = 1)); // Johto 1 km: 9 missing
	range(252, 255).forEach((d) => (km[d] = 1)); // Hoenn 1 km: 4 missing
	range(260, 265).forEach((d) => (km[d] = 20));
	const all = Object.keys(km).map(Number);
	const pick = (o) => pickMissingPack({ otherPackDex: [], curatedDex: [], kmByDex: km, ...o });
	const tier = (list, k) => list.filter((d) => km[d] === k).length;

	const few = pick({ missingDex: range(1, 20), curatedDex: [3] });
	check(`at or below ${MISSING_PACK_SIZE} missing, the pack is all of it minus curated`,
		few.length === 19 && !few.includes(3));

	const full = pick({ missingDex: all });
	check(`a large tail fills exactly ${MISSING_PACK_SIZE}`, full.length === MISSING_PACK_SIZE);
	check('the split is 11 / 11 / 11 across 1 / 3 / 5 km',
		tier(full, 1) === 11 && tier(full, 3) === 11 && tier(full, 5) === 11,
		`${tier(full, 1)}/${tier(full, 3)}/${tier(full, 5)}`);
	check('20 km gets nothing while the other queues have species', tier(full, 20) === 0);
	check('the 1 km queue starts with the generation with the fewest missing (Hoenn 4, then Johto 9, then Kanto)',
		full.slice(0, 4).join() === '252,253,254,255' && full.slice(4, 11).join() === '152,153,154,155,156,157,158',
		full.slice(0, 11).join());

	const withOther = pick({ missingDex: all, otherPackDex: range(1, 40) });
	check('species another pack holds never appear', withOther.every((d) => d > 40));

	const spill = pick({ missingDex: [...range(1, 5), ...range(41, 100), ...range(101, 150), ...range(260, 265)] });
	check('an emptied queue spills into the others, 20 km still waits',
		tier(spill, 1) === 5 && tier(spill, 3) + tier(spill, 5) === 28 && Math.abs(tier(spill, 3) - tier(spill, 5)) <= 1 &&
			tier(spill, 20) === 0, `${tier(spill, 1)}/${tier(spill, 3)}/${tier(spill, 5)}/${tier(spill, 20)}`);

	const longShots = pick({ missingDex: [...range(1, 20), ...range(260, 265), ...range(41, 50)] });
	check('20 km only fills once 1 / 3 / 5 are empty (36 missing: 30 short-range, then 3 of the 6 long shots)',
		longShots.length === 33 && tier(longShots, 20) === 3, `${longShots.length}, 20 km: ${tier(longShots, 20)}`);

	// Stickiness: once a pack is curated, a landed lucky only frees its slot.
	const curated = full.slice();
	const before = pick({ missingDex: all, curatedDex: curated });
	check('a fully curated pack offers nothing new', before.length === 0);
	const landed = full[5];
	const after = pick({ missingDex: all.filter((d) => d !== landed), curatedDex: curated.filter((d) => d !== landed) });
	check('a landed lucky frees exactly one slot, in its own queue', after.length === 1 && km[after[0]] === km[landed],
		`${after.join()}`);
	// A Johto catch elsewhere (outside the curated 33) must not move anything.
	const johtoOutside = all.filter((d) => km[d] === 1 && !curated.includes(d))[0];
	const quiet = pick({ missingDex: all.filter((d) => d !== johtoOutside), curatedDex: curated });
	check('a lucky outside the curated pack changes nothing', quiet.length === 0);

	const skew = range(41, 55); // 15 curated at 3 km
	const drift = pick({ missingDex: all, curatedDex: skew });
	check('a skewed curated list drifts back: free slots go to the short queues',
		drift.length === 18 && tier(drift, 3) === 0 && tier(drift, 1) === 9 && tier(drift, 5) === 9,
		`${tier(drift, 1)}/${tier(drift, 3)}/${tier(drift, 5)}`);
}

console.log('\nmissing packs — in buildFilters');
{
	const sugs = (mode, luckies = [], hundos = [], extra = {}) =>
		buildFilters(hundos, luckies, { ...cfg, friendCollectSpecies: [], friendCollectMode: mode, ...extra }, [], 'en', t)
			.friendCollectSuggestions;
	const kinds = (list) => list.filter((s) => s.kind.startsWith('missing-')).map((s) => s.kind).join();
	check('lucky focus offers the lucky pack only', kinds(sugs('lucky')) === 'missing-lucky');
	check('hundo focus offers the hundo pack only', kinds(sugs('hundo')) === 'missing-hundo');
	check('both offers both', kinds(sugs('both')) === 'missing-lucky,missing-hundo');

	const dexOf = (name) => resolveSpeciesInfo(name)?.dex;
	const released = new Set(SPECIES_META.releasedDex);
	const special = new Set(SPECIES_META.specialTradeDex);
	const km = SPECIES_META.buddyKmByDex;
	// The same contents rules for both goals. A landed species arrives through
	// that goal's own have-list: luckies for the lucky pack, hundos for hundo.
	for (const goal of ['lucky', 'hundo']) {
		const kind = `missing-${goal}`;
		const landedAs = (names) => (goal === 'lucky' ? sugs(goal, names) : sugs(goal, [], names));
		const all = sugs(goal);
		const pack = all.find((s) => s.kind === kind);
		check(`${goal}: an empty collection gets a full pack of ${MISSING_PACK_SIZE}`,
			pack?.species.length === MISSING_PACK_SIZE);
		if (!pack) continue;
		check(`${goal}: every pick is released and regular-trade`,
			pack.species.every((n) => released.has(dexOf(n)) && !special.has(dexOf(n))));
		check(`${goal}: no pick is a non-base stage`,
			pack.species.every((n) => collectibleBaseDex(dexOf(n)) === dexOf(n)));
		const otherNames = new Set(
			all.filter((s) => !s.kind.startsWith('missing-')).flatMap((s) => s.species),
		);
		check(`${goal}: no pick is offered by another pack`, pack.species.every((n) => !otherNames.has(n)));
		check(`${goal}: no 20 km long shots while the short queues are full`,
			pack.species.every((n) => km[dexOf(n)] !== 20));

		const landed = pack.species[0];
		const next = landedAs([landed]).find((s) => s.kind === kind);
		check(`${goal}: a landed species drops out and the pack stays full`,
			!next.species.includes(landed) && next.species.length === MISSING_PACK_SIZE);
		const later = Object.entries(SPECIES_META.evoParentByDex).find(([, p]) => p === dexOf(landed))?.[0];
		const nextEvolved = landedAs([pokemonNameFor(String(later ?? dexOf(landed)))]).find((s) => s.kind === kind);
		check(`${goal}: a later stage covers the line too`, !nextEvolved.species.includes(landed));
		check(`${goal}: the pack hint points at its own string`,
			pack.hintKey === `app.filter.friend_collect_hint_missing_${goal}`);
	}
}

console.log('\nScenario: new releases join wish lists by themselves');
{
	// Stamps: three syncs. T1 brings a brand-new single-stage species, a
	// brand-new two-stage line, a Special-Trade-only species and a new final
	// stage on a line that has been out for years; T2 a second plain species.
	const T0 = '2026-12-01T00:00:00.000Z';
	const T1 = '2026-12-05T08:30:00.000Z';
	const T2 = '2026-12-10T08:30:00.000Z';
	const plainNew = 771; // single stage
	const lineBase = 739; // two stages
	const lineEvo = 740;
	const special = SPECIES_META.specialTradeDex.find((d) => d > 1000);
	const oldLineFinal = 983; // its base came out long before
	const later = 778;
	const since = {
		[plainNew]: T1,
		[lineBase]: T1,
		[lineEvo]: T1,
		[special]: T1,
		[oldLineFinal]: T1,
		[later]: T2,
	};
	const rules = {
		baseOf: collectibleBaseDex,
		tradeable: (d) => !SPECIES_META.specialTradeDex.includes(d),
	};
	check('fixture: the line evo walks down to its new base', collectibleBaseDex(lineEvo) === lineBase);
	check(
		"fixture: the old line's final walks down to an old base",
		collectibleBaseDex(oldLineFinal) !== oldLineFinal && !(collectibleBaseDex(oldLineFinal) in since),
	);

	// The pure rule.
	check('latest stamp is the newest one', latestReleaseStamp(since) === T2);
	check('no stamps → no latest', latestReleaseStamp({}) === null);
	const base = newReleasesSince(null, since, rules);
	check('null watermark baselines: adds nothing, moves to the latest', base.add.length === 0 && base.through === T2);
	const first = newReleasesSince(T0, since, rules);
	check(
		'adds the new bases, oldest stamp first; no Special Trade, no new evo on an old line, line once',
		JSON.stringify(first.add) === JSON.stringify([lineBase, plainNew, later]),
		JSON.stringify(first.add),
	);
	check('watermark moves to the newest stamp', first.through === T2);
	const again = newReleasesSince(first.through, since, rules);
	check('nothing twice: the moved watermark adds nothing', again.add.length === 0 && again.through === T2);
	const between = newReleasesSince(T1, since, rules);
	check('only stamps strictly newer than the watermark', JSON.stringify(between.add) === JSON.stringify([later]));
	const ahead = newReleasesSince('2027-01-01T00:00:00.000Z', since, rules);
	check(
		"a watermark ahead of this app's snapshot (sender on a newer deploy) adds nothing and keeps its place",
		ahead.add.length === 0 && ahead.through === '2027-01-01T00:00:00.000Z',
	);

	// The sender's own list.
	const name = (d) => pokemonNameFor(String(d));
	const own = { ...DEFAULT_CONFIG, friendCollectSpecies: [name(1)], friendCollectAutoNewSeen: T0, buddies: [] };
	const r1 = applyNewReleases(own, since);
	check(
		'own list gains the new bases as storage-locale names, after what was there',
		JSON.stringify(r1.config.friendCollectSpecies) === JSON.stringify([name(1), name(lineBase), name(plainNew), name(later)]),
		JSON.stringify(r1.config.friendCollectSpecies),
	);
	check('own list notice names the species', r1.notices.length === 1 && r1.notices[0].buddyId === null && r1.notices[0].species.length === 3);
	check('own watermark moved', r1.config.friendCollectAutoNewSeen === T2);
	const removed = { ...r1.config, friendCollectSpecies: r1.config.friendCollectSpecies.filter((sp) => sp !== name(plainNew)) };
	const r2 = applyNewReleases(removed, since);
	check('a removed release stays removed', r2.config === removed && r2.notices.length === 0);
	const unused = applyNewReleases({ ...own, friendCollectSpecies: [] }, since);
	check(
		'an empty (unused) list stays empty, but its watermark moves past the backlog',
		unused.config.friendCollectSpecies.length === 0 && unused.config.friendCollectAutoNewSeen === T2 && unused.notices.length === 0,
	);
	const off = { ...own, friendCollectAutoNew: false };
	check('option off: config untouched', applyNewReleases(off, since).config === off);
	const fresh = applyNewReleases({ ...own, friendCollectAutoNewSeen: null }, since);
	check(
		'first load baselines without adding',
		fresh.config.friendCollectSpecies.length === 1 && fresh.config.friendCollectAutoNewSeen === T2 && fresh.notices.length === 0,
	);
	const already = { ...own, friendCollectSpecies: [name(plainNew)] };
	const r3 = applyNewReleases(already, since);
	check(
		'a release already on the list is not added twice',
		r3.config.friendCollectSpecies.filter((sp) => sp === name(plainNew)).length === 1,
	);

	// A trade buddy from a wish link with the option on.
	const buddyOn = { id: 'b1', name: 'Alex', tagPrefix: 'Trade-Alex', targetSpecies: [normalizeBuddyTarget(name(plainNew))], autoNewSeen: T0 };
	const buddyOff = { id: 'b2', name: 'Sam', tagPrefix: 'Trade-Sam', targetSpecies: [] };
	const withBuddies = { ...own, friendCollectAutoNew: false, buddies: [buddyOn, buddyOff] };
	const rb = applyNewReleases(withBuddies, since);
	const bOn = rb.config.buddies.find((b) => b.id === 'b1');
	check(
		"buddy gains the sender's new releases as normal targets, skipping what it has",
		JSON.stringify(bOn.targetSpecies.map((t) => t.species)) === JSON.stringify([name(plainNew), name(lineBase), name(later)]) &&
			bOn.targetSpecies.every((t) => t.expand === false && t.gender === 'any'),
		JSON.stringify(bOn.targetSpecies),
	);
	check("buddy's watermark moved", bOn.autoNewSeen === T2);
	check('buddy without the option untouched', rb.config.buddies.find((b) => b.id === 'b2') === buddyOff);
	check(
		"buddy notice carries the buddy's name",
		rb.notices.length === 1 && rb.notices[0].buddyId === 'b1' && rb.notices[0].name === 'Alex' && rb.notices[0].species.length === 2,
	);
	check('own list off does not stop the buddy', rb.config.friendCollectSpecies.length === 1);

	// Merge: defaults and junk.
	const legacy = mergeImportedConfig({});
	check('configs predating the option get it on, unbaselined', legacy.friendCollectAutoNew === true && legacy.friendCollectAutoNewSeen === null);
	check('explicit off survives the merge', mergeImportedConfig({ friendCollectAutoNew: false }).friendCollectAutoNew === false);
	check('junk watermark reads as unbaselined', mergeImportedConfig({ friendCollectAutoNewSeen: 'soon' }).friendCollectAutoNewSeen === null);
	const mergedBuddies = mergeImportedConfig({
		buddies: [
			{ id: 'x', name: 'X', tagPrefix: 'Trade-X', targetSpecies: [], autoNewSeen: T1 },
			{ id: 'y', name: 'Y', tagPrefix: 'Trade-Y', targetSpecies: [], autoNewSeen: 42 },
		],
	}).buddies;
	check('a valid buddy watermark survives the merge', mergedBuddies[0].autoNewSeen === T1);
	check('a junk buddy watermark is dropped', !('autoNewSeen' in mergedBuddies[1]));

	// Fetcher stamping.
	const NOW = '2026-12-15T08:29:00.000Z';
	check('first run (no previous roster) stamps nothing', Object.keys(releasedSinceFrom(null, new Set([1, 2]), NOW)).length === 0);
	const stamped = releasedSinceFrom({ releasedDex: [1, 2], releasedSince: { 2: T0 } }, new Set([1, 2, 3]), NOW);
	check(
		'stamps keep their first sighting and new species get this sync',
		JSON.stringify(stamped) === JSON.stringify({ 2: T0, 3: NOW }),
		JSON.stringify(stamped),
	);
	const left = releasedSinceFrom({ releasedDex: [1, 2], releasedSince: { 2: T0 } }, new Set([1]), NOW);
	check('a species that leaves the roster loses its stamp', Object.keys(left).length === 0);
	check('wave gate is a few dozen, not a roster', RELEASED_SINCE_MAX_WAVE >= 30 && RELEASED_SINCE_MAX_WAVE < 200);

	// The deployed snapshot.
	const snap = SPECIES_META.releasedSince || {};
	check(
		'snapshot: every stamp is on the released roster and parses as a time',
		Object.entries(snap).every(([d, ts]) => SPECIES_META.releasedDex.includes(Number(d)) && Number.isFinite(Date.parse(ts))),
	);
	check(
		'snapshot: stamps are new releases, not the roster',
		Object.keys(snap).length < SPECIES_META.releasedDex.length / 4,
		`${Object.keys(snap).length}`,
	);
}

if (failures > 0) {
	console.error(`\n${failures} friend-collect check(s) failed.`);
	process.exit(1);
}
console.log('\n✓ All friend-collect checks passed.');
