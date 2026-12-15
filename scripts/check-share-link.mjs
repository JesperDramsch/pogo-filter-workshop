// Verifies wish-list share links (src/share-link.js) end to end: a sender's
// curated friend-collect list goes through buildFilters, into a #wish/ link,
// out of the receiver's parser, onto a trade buddy, and back through
// buildFilters as that buddy's "catch for" filter.
//
//   S1 — the link carries exactly what the sender's own string still asks for
//   S2 — round trip: species, gender and form refinements survive, by dex key
//   S3 — locale independence: a German sender, an English receiver
//   S4 — a second link from the same sender is preselected onto their buddy
//        and updates it, keeping everything the receiver set up
//   S5 — guesses rank candidates but never merge silently; the receiver can
//        overrule them
//   S6 — junk links are refused with a code, never a throw
//   S7 — the receiver's buddy really emits a catch filter for the wish
//   S8 — generated tag prefixes never prefix-match another buddy's (the
//        in-game search matches #tags by prefix)
//   S9 — an empty list ("I have everything") clears or removes, never errors
//   S11 — the new-release watermark rides the link: parsed, stored on the
//         buddy, moved by a later link, dropped by a link without it
//   S10 — hand-edited prefixes: clashes between existing buddies are found
//         (the buddy manager's inline warning and the tagging scheme's
//         "promised" row), in both directions, and job-tag clashes stay with
//         tagClashes so nothing is warned twice
//
// Run with: npm run test:sharelink  (or npx vite-node scripts/check-share-link.mjs)

import { buildFilters, DEFAULT_CONFIG, normalizeBuddyTarget, tagClashes } from "../src/App.jsx";
import { pogoKeywords } from "../src/i18n/pogo-keywords.js";
import {
  wishTargetsFromConfig,
  wishLinkFor,
  encodeWishToken,
  parseWishHash,
  applyWishToBuddies,
  droppedWishSpecies,
  rankBuddyCandidates,
  wishDialogOptions,
  freeTagPrefix,
  clashingPrefixes,
  tagPrefixesClash,
  buddyPrefixClashPairs,
  bareTagPrefix,
  buddyTagPrefixFor,
  cleanShareName,
  WISH_HASH_PREFIX,
  WISH_MAX_TOKEN,
} from "../src/share-link.js";

let failures = 0;
function check(label, cond, detail = "") {
  console.log(`  ${cond ? "✓" : "✗"} ${label}${detail ? ` — ${detail}` : ""}`);
  if (!cond) failures++;
}
const hashOf = (link) => link.slice(link.indexOf("#"));
const segs = (f) => f.split("&");

// ── Sender: four curated targets, one of them already covered by a lucky ──
const sender = {
  ...DEFAULT_CONFIG,
  friendCollectSpecies: ["wadribie", "vulpix", "pikachu", "mauzi"],
  friendCollectGenders: { wadribie: "female" },
  friendCollectDropForms: { vulpix: ["base"] },
  friendCollectMode: "lucky",
};
const senderLuckies = ["mauzi"];
const senderRes = buildFilters([], senderLuckies, sender, [], "de");
const targets = wishTargetsFromConfig(sender, senderRes.friendCollectTargets);

console.log("S1 — the link carries what the sender still asks for");
const sentKeys = targets.map((t) => t.s);
check("three targets travel (the covered Mauzi stays home)", targets.length === 3, JSON.stringify(sentKeys));
check("Mauzi (52) is not sent", !sentKeys.includes("52"));
check("every sent species is in the sender's own string",
  ["wadribie", "vulpix", "pikachu"].every((sp) => segs(senderRes.friendCollectWishlist)[0].split(",").includes(sp)),
  senderRes.friendCollectWishlist.slice(0, 80));
const forcedCfg = { ...sender, friendCollectForced: ["mauzi"] };
const forcedTargets = wishTargetsFromConfig(forcedCfg, buildFilters([], senderLuckies, forcedCfg, [], "de").friendCollectTargets);
check("a forced target travels although it is covered", forcedTargets.some((t) => t.s === "52"));
check("no lucky/hundo goal in the payload", targets.every((t) => Object.keys(t).every((k) => ["s", "g", "f", "l"].includes(k))));

console.log("S2 — round trip");
const link = wishLinkFor({ id: "sender-1", name: "Jürgen ユウキ", targets }, "https://example.test/app/");
check("link uses the #wish/ hash", link.startsWith(`https://example.test/app/${WISH_HASH_PREFIX}`));
const parsed = parseWishHash(hashOf(link));
check("parses", parsed.ok, parsed.code);
const wish = parsed.wish;
check("non-Latin name survives", wish?.name === "Jürgen ユウキ", wish?.name);
check("sender id survives", wish?.id === "sender-1");
const bySpecies = Object.fromEntries((wish?.targets || []).map((t) => [t.species, t]));
check("species come back canonical", ["wadribie", "vulpix", "pikachu"].every((s) => s in bySpecies), Object.keys(bySpecies).join(","));
check("gender lock survives", bySpecies.wadribie?.gender === "female");
check("dropped form survives", JSON.stringify(bySpecies.vulpix?.dropForms) === '["base"]');
check("unrefined target stays plain", bySpecies.pikachu?.gender === "any" && bySpecies.pikachu?.dropForms.length === 0);
const rawToken = hashOf(link).slice(WISH_HASH_PREFIX.length).replace(/-/g, "+").replace(/_/g, "/");
const rawJson = new TextDecoder().decode(Uint8Array.from(atob(rawToken.padEnd(Math.ceil(rawToken.length / 4) * 4, "=")), (c) => c.charCodeAt(0)));
check("payload names no species in any locale", !/wadribie|combee|vulpix|pikachu/i.test(rawJson), rawJson);

console.log("S3 + S7 — an English receiver gets a working catch filter");
const firstRank = rankBuddyCandidates([], wish);
check("no buddies yet: preselection is 'new'", firstRank.best === null && firstRank.candidates.length === 0);
const applied = applyWishToBuddies([], wish, normalizeBuddyTarget, { mode: "new" });
check("one buddy created", applied.action === "added" && applied.buddies.length === 1);
const buddy = applied.buddies[0];
check("buddy carries the sender id", buddy.shareId === "sender-1");
check("internal id is opaque, not the name", !/j(ü|u)rgen/i.test(buddy.id), buddy.id);
check("buddy tag prefix from the name, any script", buddy.tagPrefix === "Trade-Jürgenユウキ", buddy.tagPrefix);
const receiver = { ...DEFAULT_CONFIG, buddies: applied.buddies };
const recRes = buildFilters([], [], receiver, [], "en");
const catchLine = recRes.buddyCatchFilters[0]?.filter || "";
check("one catch filter for the buddy", recRes.buddyCatchFilters.length === 1);
check("species named in the receiver's locale", ["combee", "vulpix", "pikachu"].every((s) => segs(catchLine)[0].split(",").includes(s)), catchLine.slice(0, 80));
const en = pogoKeywords("en");
check("female-only guard rides along", segs(catchLine).includes(`!combee,${en.flag.female}`), catchLine);
check("Alolan-only Vulpix guard rides along", segs(catchLine).some((s) => s.startsWith("!vulpix,")), catchLine);

console.log("S4 — a second link from the same sender");
const later = wishTargetsFromConfig(sender, buildFilters([], ["mauzi", "pikachu"], sender, [], "de").friendCollectTargets);
const second = parseWishHash(hashOf(wishLinkFor({ id: "sender-1", name: "Jürgen", targets: later }, "/")));
const customised = applied.buddies.map((b) => ({ ...b, tagPrefix: "Trade-J", rawAppend: "cp-1500", wantsTradeEvos: true, active: false }));
const secondRank = rankBuddyCandidates(customised, second.wish);
check("same sender id is preselected as certain, even after a rename",
  secondRank.best === buddy.id && secondRank.candidates[0].match === "certain");
const updated = applyWishToBuddies(customised, second.wish, normalizeBuddyTarget, { mode: "update", buddyId: secondRank.best });
check("no new buddy", updated.action === "updated" && updated.buddies.length === 1);
check("Pikachu dropped off after the lucky landed", !updated.buddies[0].targetSpecies.some((t) => t.species === "pikachu"),
  updated.buddies[0].targetSpecies.map((t) => t.species).join(","));
check("receiver's tag prefix, raw append and trade-evo toggle kept",
  updated.buddies[0].tagPrefix === "Trade-J" && updated.buddies[0].rawAppend === "cp-1500" && updated.buddies[0].wantsTradeEvos === true);
check("the receiver's name for the buddy is kept", updated.buddies[0].name === "Jürgen ユウキ");
check("an inactive buddy is switched back on", updated.buddies[0].active === true);

console.log("S5 — guesses, never silent merges");
const other = parseWishHash(hashOf(wishLinkFor({ id: "sender-2", name: "Jürgen ユウキ", targets }, "/")));
const otherRank = rankBuddyCandidates(applied.buddies, other.wish);
check("a different sender with the same name is not guessed onto a linked buddy", otherRank.best === null && otherRank.candidates[0].match === null);
const handMade = [
  { id: "x-1", name: "Someone", tagPrefix: "Trade-Someone", targetSpecies: [], active: true },
  { id: "auri-1", name: "Auri", tagPrefix: "Trade-Auri", targetSpecies: [], wantsTradeEvos: false, rawAppend: "", active: true },
];
const auri = parseWishHash(hashOf(wishLinkFor({ id: "auri-id", name: "auri", targets }, "/")));
const auriRank = rankBuddyCandidates(handMade, auri.wish);
check("same-name hand-made buddy ranked first as likely", auriRank.best === "auri-1" && auriRank.candidates[0].match === "likely");
check("the other buddies still offered, unranked", auriRank.candidates.length === 2 && auriRank.candidates[1].match === null);
const adopted = applyWishToBuddies(handMade, auri.wish, normalizeBuddyTarget, { mode: "update", buddyId: "auri-1" });
check("chosen buddy updated in place", adopted.action === "updated" && adopted.buddies.length === 2);
check("and remembers the sender from now on", adopted.buddies[1].shareId === "auri-id");
check("and is certain next time", rankBuddyCandidates(adopted.buddies, auri.wish).candidates[0].match === "certain");
const overruled = applyWishToBuddies(handMade, auri.wish, normalizeBuddyTarget, { mode: "new" });
check("the receiver can overrule the guess and add a new buddy", overruled.action === "added" && overruled.buddies.length === 3);

console.log("S8 — generated tag prefixes never prefix-match each other");
const twoAlex = (() => {
  let list = [];
  for (const id of ["a", "b", "c"]) {
    const w = parseWishHash(hashOf(wishLinkFor({ id, name: "Alex", targets }, "/"))).wish;
    list = applyWishToBuddies(list, w, normalizeBuddyTarget, { mode: "new" }).buddies;
  }
  return list.map((b) => b.tagPrefix);
})();
check("three Alexes get three prefixes", new Set(twoAlex).size === 3, twoAlex.join(", "));
check("number goes in front", twoAlex[1] === "Trade-2Alex" && twoAlex[2] === "Trade-3Alex", twoAlex.join(", "));
const pairwise = twoAlex.flatMap((x, i) => twoAlex.filter((_, j) => j !== i).map((y) => [x, y]));
check("no pair clashes by prefix in either direction", pairwise.every(([x, y]) => !tagPrefixesClash(x, y)));
check("the app's own clash check agrees", twoAlex.every((x) => tagClashes(x, twoAlex, "en").prefixOf.length === 0));
const alexander = [{ id: "z", name: "Alexander", tagPrefix: "Trade-Alexander" }];
check("a new Alex next to Trade-Alexander is numbered too", freeTagPrefix("Alex", alexander) === "Trade-2Alex", freeTagPrefix("Alex", alexander));
check("clashingPrefixes sees the reverse direction", clashingPrefixes("Trade-Alex", alexander).join() === "Trade-Alexander");
check("any script: Japanese name keeps its letters", buddyTagPrefixFor("ユウキ") === "Trade-ユウキ");
check("a typed prefix wins over the suggestion", applyWishToBuddies([], wish, normalizeBuddyTarget, { mode: "new", tagPrefix: "#Trade-JY" }).buddies[0].tagPrefix === "Trade-JY");

console.log("S9 — an empty list clears, never errors");
const doneLink = wishLinkFor({ id: "sender-1", name: "Jürgen", targets: [] }, "/");
const doneParsed = parseWishHash(hashOf(doneLink));
check("empty list parses", doneParsed.ok && doneParsed.wish.targets.length === 0, doneParsed.code);
const doneRank = rankBuddyCandidates(updated.buddies, doneParsed.wish);
check("and preselects the sender's buddy", doneRank.best === buddy.id);
const mixedRank = rankBuddyCandidates([...handMade, { ...handMade[1], id: "auri-2", shareId: "auri-id" }], auri.wish);
check("a certain match silences same-name guesses elsewhere",
  mixedRank.candidates[0].buddy.id === "auri-2" && mixedRank.candidates.filter((c) => c.match).length === 1);
const kept = applyWishToBuddies(updated.buddies, doneParsed.wish, normalizeBuddyTarget, { mode: "update", buddyId: buddy.id });
check("keep: buddy stays with an empty wish list", kept.buddies.length === 1 && kept.buddies[0].targetSpecies.length === 0);
const removed = applyWishToBuddies(updated.buddies, doneParsed.wish, normalizeBuddyTarget, { mode: "remove", buddyId: buddy.id });
check("remove: buddy is gone", removed.action === "removed" && removed.buddies.length === 0);
// The reviewer's sequence: receiver has Bob; Alex, never added, says "done".
const bob = [{ id: "b1", name: "Bob", tagPrefix: "Trade-Bob", targetSpecies: [{ species: "pikachu" }], active: true }];
const strangerDone = parseWishHash(hashOf(wishLinkFor({ id: "alex-x", name: "Alex", targets: [] }, "/"))).wish;
const strangerOffer = wishDialogOptions(bob, strangerDone);
check("done link from a stranger preselects nothing", strangerOffer.preselect === null, JSON.stringify(strangerOffer.preselect));
check("and offers no unrelated buddy", strangerOffer.options.length === 0);
check("so the dialog has nothing to do", strangerOffer.nothingToDo === true);
const knownDone = wishDialogOptions(updated.buddies, doneParsed.wish);
check("done link from a known sender offers just that buddy, preselected",
  knownDone.preselect === buddy.id && knownDone.options.length === 1 && !knownDone.nothingToDo);
const likelyDone = wishDialogOptions(bob, parseWishHash(hashOf(wishLinkFor({ id: "bob-id", name: "bob", targets: [] }, "/"))).wish);
check("done link matching a hand-made buddy by name offers it as a guess", likelyDone.preselect === "b1" && likelyDone.options[0].match === "likely");
const listOffer = wishDialogOptions(bob, parseWishHash(hashOf(wishLinkFor({ id: "alex-x", name: "Alex", targets }, "/"))).wish);
check("a non-empty list from a stranger defaults to 'new' and still lists every buddy",
  listOffer.preselect === "new" && listOffer.options.length === 1 && !listOffer.nothingToDo);
const emptySenderTargets = wishTargetsFromConfig(sender, buildFilters([], ["mauzi", "pikachu", "wadribie", "vulpix"], sender, [], "de").friendCollectTargets);
check("a sender with everything covered sends an empty list", emptySenderTargets.length === 0);

console.log("S6 — junk links are refused");
const tok = (obj) => `${WISH_HASH_PREFIX}${btoa(JSON.stringify(obj)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")}`;
const cases = [
  ["not a wish hash", "#workshop/trade", "not_wish"],
  ["not base64", `${WISH_HASH_PREFIX}%%%`, "garbled"],
  ["base64 but not JSON", `${WISH_HASH_PREFIX}bm90IGpzb24`, "garbled"],
  ["future version", tok({ v: 2, n: "A", t: [{ s: "25" }] }), "unsupported_version"],
  ["no name", tok({ v: 1, n: "   ", t: [{ s: "25" }] }), "no_name"],
  ["targets not a list", tok({ v: 1, n: "A", t: "25" }), "garbled"],
  ["only unknown species", tok({ v: 1, n: "A", t: [{ s: "99999" }, { s: "pikachu" }, null, 7] }), "empty"],
  ["too long", `${WISH_HASH_PREFIX}${"A".repeat(WISH_MAX_TOKEN + 1)}`, "too_long"],
];
for (const [label, hash, code] of cases) {
  let r;
  try { r = parseWishHash(hash); } catch (e) { r = { ok: false, code: `threw ${e.message}` }; }
  check(label, !r.ok && r.code === code, r.code);
}
const mixed = parseWishHash(tok({ v: 1, n: "A", t: [{ s: "25" }, { s: "nope" }, { s: "25" }] }));
check("unknown entries counted, duplicates folded", mixed.ok && mixed.wish.targets.length === 1 && mixed.wish.unresolved === 1);
const bogusForm = parseWishHash(tok({ v: 1, n: "A", t: [{ s: "37", f: ["atlantis"] }] }));
check("form keys the catalog lacks are dropped by normalizeBuddyTarget",
  normalizeBuddyTarget(bogusForm.wish.targets[0]).dropForms.length === 0);
check("control and bidi characters stripped from names", cleanShareName("A‮b\u0007c\n d") === "Abc d");
check("oversized id ignored, link still works", parseWishHash(tok({ v: 1, id: "x".repeat(200), n: "A", t: [{ s: "25" }] })).wish.id === null);
check("encoder is deterministic", encodeWishToken({ id: "a", name: "B", targets }) === encodeWishToken({ id: "a", name: "B", targets }));

console.log("S10 — hand-edited prefixes are checked against the other buddies");
const edited = [
  { id: "a", name: "Alex", tagPrefix: "Trade-Alex" },
  { id: "b", name: "Alexa", tagPrefix: "Trade-Alexa" },
  { id: "c", name: "Bea", tagPrefix: "Trade-Bea" },
  { id: "d", name: "Alexander", tagPrefix: "trade-ALEXANDER" },
];
check("editing Alex's prefix names both clashing buddies, case-insensitive",
  clashingPrefixes("Trade-Alex", edited, "a").join() === "Trade-Alexa,trade-ALEXANDER", clashingPrefixes("Trade-Alex", edited, "a").join());
check("the buddy being edited never clashes with itself", clashingPrefixes("Trade-Bea", edited, "c").length === 0);
check("a shorter typed prefix clashes with the longer ones it starts",
  clashingPrefixes("Trade-A", edited, "c").join() === "Trade-Alex,Trade-Alexa,trade-ALEXANDER");
check("an empty prefix clashes with nothing", clashingPrefixes("", edited, "c").length === 0);
const pairs = buddyPrefixClashPairs(edited);
check("every clashing pair is reported once, in buddy order",
  JSON.stringify(pairs) === JSON.stringify([["Trade-Alex", "Trade-Alexa"], ["Trade-Alex", "trade-ALEXANDER"], ["Trade-Alexa", "trade-ALEXANDER"]]),
  JSON.stringify(pairs));
check("Alexander starts with Alexa, so those two clash as well",
  tagPrefixesClash("Trade-Alexa", "trade-ALEXANDER"));
check("two buddies sharing one prefix clash",
  buddyPrefixClashPairs([{ id: "x", tagPrefix: "Trade-Jo" }, { id: "y", tagPrefix: "Trade-Jo" }]).length === 1);
check("buddies without a prefix are skipped",
  buddyPrefixClashPairs([{ id: "x", tagPrefix: "" }, { id: "y", tagPrefix: "Trade-Jo" }, null]).length === 0);
check("generated prefixes produce no pairs", buddyPrefixClashPairs(twoAlex.map((p, i) => ({ id: i, tagPrefix: p }))).length === 0);
// The buddy manager stores the prefix as typed; the filter drops one leading
// `#`. A stored `#Trade-Alexa` is `Trade-Alexa` in game and must clash on both
// rows and on the promised row.
const hashed = [
  { id: "a", tagPrefix: "Trade-Alex" },
  { id: "b", tagPrefix: "#Trade-Alexa" },
];
check("a leading # is dropped the way the filter drops it", bareTagPrefix("#Trade-Alexa") === "Trade-Alexa" && bareTagPrefix("##X") === "#X");
check("the row without # warns about the row with #",
  clashingPrefixes(hashed[0].tagPrefix, hashed, "a").join() === "Trade-Alexa", clashingPrefixes(hashed[0].tagPrefix, hashed, "a").join());
check("the row with # warns about the row without",
  clashingPrefixes(hashed[1].tagPrefix, hashed, "b").join() === "Trade-Alex", clashingPrefixes(hashed[1].tagPrefix, hashed, "b").join());
check("the promised row lists the pair, as the game sees it",
  JSON.stringify(buddyPrefixClashPairs(hashed)) === JSON.stringify([["Trade-Alex", "Trade-Alexa"]]), JSON.stringify(buddyPrefixClashPairs(hashed)));
check("a bare # is no prefix", buddyPrefixClashPairs([{ id: "x", tagPrefix: "#" }, { id: "y", tagPrefix: "Trade-Jo" }]).length === 0);
// The job rows' tagClashes reports a job tag that starts a buddy prefix
// (#Trade starts #Trade-Alex); buddy against buddy only shows on the promised
// row. A buddy-only clash must not surface on a job row, or it warns twice.
const jobTags = ["Dex-Evolve", "Tradebait", "PvP"];
check("a buddy-only clash does not show on any job row",
  jobTags.every((tag) => tagClashes(tag, [...jobTags, ...edited.map((b) => b.tagPrefix)], "en").prefixOf.length === 0));

console.log("\ndroppedWishSpecies — what an update takes off a list");
{
  const before = [{ species: "pikachu" }, { species: "evoli" }, "glumanda", { species: "evoli" }];
  const after = [{ species: "evoli" }, { species: "bisasam" }];
  const d = droppedWishSpecies(before, after);
  check("species gone from the new list, in the old order, once each", JSON.stringify(d) === JSON.stringify(["pikachu", "glumanda"]), JSON.stringify(d));
  check("nothing dropped when the list only grows", droppedWishSpecies(after, [...after, { species: "pikachu" }]).length === 0);
  check("an emptied list drops everything", droppedWishSpecies(after, []).length === 2);
  check("tolerates missing lists", droppedWishSpecies(undefined, null).length === 0);
}

console.log("\nS11 — new-release watermark (\"add new releases automatically\")");
{
  const T = "2026-12-05T08:30:00.000Z";
  const T2 = "2026-12-10T08:30:00.000Z";
  const targets = [{ s: "25" }];
  const on = parseWishHash(`#wish/${encodeWishToken({ id: "sender-1", name: "Alex", targets, autoNewSeen: T })}`);
  check("watermark survives the round trip", on.ok && on.wish.autoNewSeen === T, JSON.stringify(on));
  const offLink = parseWishHash(`#wish/${encodeWishToken({ id: "sender-1", name: "Alex", targets })}`);
  check("no watermark → null (option off at the sender)", offLink.ok && offLink.wish.autoNewSeen === null);
  const junk = parseWishHash(`#wish/${encodeWishToken({ id: "sender-1", name: "Alex", targets, autoNewSeen: "not a time" })}`);
  check("junk watermark is not sent", junk.ok && junk.wish.autoNewSeen === null);
  const tokenOf = (a) => {
    const json = JSON.stringify({ v: 1, id: "s", n: "Alex", t: targets, a });
    return Buffer.from(json, "utf8").toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  };
  check("junk `a` in a hand-made link reads as null, not a refusal",
    parseWishHash(`#wish/${tokenOf({ x: 1 })}`).ok && parseWishHash(`#wish/${tokenOf({ x: 1 })}`).wish.autoNewSeen === null);

  const added = applyWishToBuddies([], on.wish, normalizeBuddyTarget, { mode: "new" });
  const buddy = added.buddies[0];
  check("a new buddy stores the watermark", buddy.autoNewSeen === T);
  const moved = parseWishHash(`#wish/${encodeWishToken({ id: "sender-1", name: "Alex", targets, autoNewSeen: T2 })}`);
  const updated = applyWishToBuddies(added.buddies, moved.wish, normalizeBuddyTarget, { mode: "update", buddyId: buddy.id });
  check("a later link moves it", updated.buddies[0].autoNewSeen === T2);
  const switchedOff = applyWishToBuddies(updated.buddies, offLink.wish, normalizeBuddyTarget, { mode: "update", buddyId: buddy.id });
  check("a link without it switches the buddy's auto-add off", !("autoNewSeen" in switchedOff.buddies[0]));
  const plain = applyWishToBuddies([], offLink.wish, normalizeBuddyTarget, { mode: "new" });
  check("a buddy from a link without it never gets one", !("autoNewSeen" in plain.buddies[0]));
}

console.log(`\n${failures === 0 ? "✓ All share-link tests passed." : `✗ ${failures} test(s) failed.`}`);
process.exit(failures === 0 ? 0 : 1);
