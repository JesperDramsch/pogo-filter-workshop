// Offline checks for scripts/lib/leak-duck.mjs: where leak-duck's feed lives
// and how its scraper's health is read, kept and shown.
// Run with: npm run test:leakduck
//
// From late November 2026 leak-duck's EventScraper crashed on every run while
// its data branch kept committing, so ended events were pruned and no new one
// arrived for about ten days. Our sync succeeded throughout and nothing said
// so. The fix reads the README badge's status into `feedHealth` in events.json.
// No check here reaches the network: the badge bodies below are the shapes
// shields.io returned on 2026-12-02.
//
// Covers:
//   H1: badgeStatus reads "passing" and "failing" and nothing else
//   H2: nextFeedHealth keeps `since` across same-status syncs, moves it on a
//        flip, and keeps the previous record when the read told us nothing
//   H3: fetchLeakDuckStatus is soft: HTTP errors, odd bodies and a throwing
//        fetch all resolve to null with one warning, never an exception
//   H4: the fetcher's sync-log line: ⚠-prefixed for the summary, short, only
//        for a failing job
//   H5: the feed URL is declared once, in the lib, at the new home
//   H6: the UI strings carry their placeholders in every locale

import { readFileSync, readdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  LEAK_DUCK_BADGE_URL,
  LEAK_DUCK_EVENTS_URL,
  badgeStatus,
  fetchLeakDuckStatus,
  nextFeedHealth,
} from "./lib/leak-duck.mjs";
import { feedHealthWarning } from "./fetch-events.mjs";
import { createChecker } from "./lib/check.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const { check, done } = createChecker();

// The bodies shields.io served for this workflow and two broken spellings.
const FAILING = { label: "build", message: "failing", color: "red", link: [], name: "build", value: "failing" };
const PASSING = { label: "build", message: "passing", color: "brightgreen", link: [], name: "build", value: "passing" };
const NOT_FOUND = { label: "build", message: "repo or workflow not found", color: "red", link: [], name: "build", value: "repo or workflow not found" };
const NO_STATUS = { label: "build", message: "no status", color: "lightgrey", link: [], name: "build", value: "no status" };

console.log("H1: badgeStatus");
check("failing → failing", badgeStatus(FAILING) === "failing");
check("passing → passing", badgeStatus(PASSING) === "passing");
check("'repo or workflow not found' → null (a typo'd workflow is not health)", badgeStatus(NOT_FOUND) === null);
check("'no status' → null", badgeStatus(NO_STATUS) === null);
check("missing or odd body → null", badgeStatus(null) === null && badgeStatus({}) === null && badgeStatus({ message: 3 }) === null);

console.log("\nH2: nextFeedHealth");
const D1 = "2026-12-02T03:00:00.000Z", D2 = "2026-12-03T03:00:00.000Z", D3 = "2026-12-04T03:00:00.000Z";
const first = nextFeedHealth(undefined, "failing", D1);
check("first read records status and since", first?.status === "failing" && first?.since === D1);
const again = nextFeedHealth(first, "failing", D2);
check("same status keeps since (no daily churn)", again === first, JSON.stringify(again));
const healed = nextFeedHealth(again, "passing", D3);
check("a flip moves since to the flip's sync", healed?.status === "passing" && healed?.since === D3);
check("an unreadable badge keeps the previous record", nextFeedHealth(first, null, D3) === first);
check("an unreadable badge with no previous record writes none", nextFeedHealth(undefined, null, D1) === null);
check("a malformed previous record is replaced, not kept", nextFeedHealth({ status: "failing" }, "failing", D2)?.since === D2);
check("no check-time stamp in the record", Object.keys(first).sort().join(",") === "since,status");

console.log("\nH3: fetchLeakDuckStatus is soft");
const respond = (status, body) => async () => ({ ok: status >= 200 && status < 300, status, json: async () => body });
const run = async (fetchFn) => {
  const warnings = [];
  let threw = false, result;
  try {
    result = await fetchLeakDuckStatus({ fetchFn, warn: (w) => warnings.push(w) });
  } catch {
    threw = true;
  }
  return { result, warnings, threw };
};
{
  let url;
  const r = await run(async (u) => { url = u; return respond(200, FAILING)(); });
  check("reads the badge URL", url === LEAK_DUCK_BADGE_URL, url);
  check("failing badge → failing, no warning", r.result === "failing" && r.warnings.length === 0);
}
{
  const r = await run(respond(503, null));
  check("HTTP 503 → null with one warning", r.result === null && r.warnings.length === 1 && r.warnings[0].includes("503"), r.warnings.join(" | "));
}
{
  const r = await run(respond(200, NOT_FOUND));
  check("'not found' body → null with one warning naming it", r.result === null && r.warnings.length === 1 && r.warnings[0].includes("not found"));
}
{
  const r = await run(async () => { throw new Error("getaddrinfo ENOTFOUND img.shields.io"); });
  check("a throwing fetch → null with one warning, no exception", !r.threw && r.result === null && r.warnings.length === 1);
}
{
  const r = await run(async () => ({ ok: true, status: 200, json: async () => { throw new SyntaxError("Unexpected token <"); } }));
  check("a non-JSON body → null with one warning", !r.threw && r.result === null && r.warnings.length === 1);
}

console.log("\nH4: the sync-log line");
const line = feedHealthWarning({ status: "failing", since: D1 });
check("a failing job gets a line", typeof line === "string");
check("…starting with ⚠ so the summary folds it in", line?.startsWith("⚠"));
check("…naming the date first seen", line?.includes("2026-12-02"));
check("…within the summary's 200-character cap", (line?.length ?? 999) <= 200, String(line?.length));
check("a passing job gets none", feedHealthWarning({ status: "passing", since: D1 }) === null);
check("no record gets none", feedHealthWarning(null) === null && feedHealthWarning(undefined) === null);

console.log("\nH5: one feed URL, at the new home");
check("events URL is pokelitee's data branch", LEAK_DUCK_EVENTS_URL === "https://raw.githubusercontent.com/pokelitee/leak-duck/refs/heads/data/events.json");
const scriptFiles = readdirSync(resolve(ROOT, "scripts")).filter((f) => /^fetch-.*\.mjs$/.test(f));
const declaring = scriptFiles.filter((f) => /raw\.githubusercontent\.com\/[^/"]+\/leak-duck/.test(readFileSync(resolve(ROOT, "scripts", f), "utf8")));
check("no fetcher declares a leak-duck URL of its own", declaring.length === 0, declaring.join(", "));

console.log("\nH6: UI strings");
const LOCALES = ["en", "de", "es", "fr", "zh-TW", "hi", "ja"];
for (const loc of LOCALES) {
  const b = JSON.parse(readFileSync(resolve(ROOT, "src/locales/app", `${loc}.json`), "utf8"));
  check(`${loc}: synced line has {age}, failing notice has {since}`,
    String(b["app.sort.feed.synced"]).includes("{age}") && String(b["app.sort.feed.failing"]).includes("{since}"));
}

done("All leak-duck checks passed.", (n) => `${n} leak-duck check(s) failed.`);
