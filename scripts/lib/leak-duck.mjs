// leak-duck: where its event feed lives, and whether its scraper is healthy.
//
// Two fetchers read the feed (fetch-events for spawns, eggs, bonuses and
// signals; fetch-rocket-lineups for takeover detection), so the URL is
// declared here once, like the game-master mirrors in game-master.mjs.
//
// The repository moved from zhenga8533/leak-duck to pokelitee/leak-duck. Its
// README names the new home; the old raw URL kept serving the same data branch
// through GitHub's redirect, which is not something to rely on.
//
// HEALTH: the feed can look fresh and still be dead. Upstream's update job runs
// every scraper in turn and commits whatever was written before a failure, so
// when its EventScraper crashed (late November 2026: one page with a Pokémon
// list inside its Bonuses section raised `unhashable type: 'dict'`) the data
// branch kept committing every few hours. The archiver still pruned ended
// events, and no new event arrived for about ten days. Nothing on our side
// noticed: our sync succeeded and `fetchedAt` moved with every pruning.
//
// The README's own "Update Data" badge said failing the whole time. That badge
// is the health signal read here, through shields.io's JSON form of it, which
// needs no GitHub token. Reading it costs one request per sync and is soft:
// a failed read keeps the previous status and says so.

export const LEAK_DUCK_REPO = "pokelitee/leak-duck";
export const LEAK_DUCK_WORKFLOW = "update-data.yml";
export const LEAK_DUCK_BRANCH = "main";

export const LEAK_DUCK_EVENTS_URL =
  `https://raw.githubusercontent.com/${LEAK_DUCK_REPO}/refs/heads/data/events.json`;

// The same status the README badge shows, as JSON:
// {"label":"build","message":"failing",...}.
export const LEAK_DUCK_BADGE_URL =
  `https://img.shields.io/github/actions/workflow/status/${LEAK_DUCK_REPO}/${LEAK_DUCK_WORKFLOW}.json?branch=${LEAK_DUCK_BRANCH}`;

// "passing" or "failing" from a shields.io badge body, or null for anything
// else ("no status", "repo or workflow not found", a malformed body). Null means
// "we could not tell", never "healthy".
export function badgeStatus(body) {
  const message = typeof body?.message === "string" ? body.message.trim().toLowerCase() : "";
  if (message === "passing") return "passing";
  if (message === "failing") return "failing";
  return null;
}

// The `feedHealth` record events.json carries: { status, since }. `since` is
// the first sync that saw this status, so for a failure it reads "failing since
// at least": the sync runs daily and cannot see further back than itself.
//
// No check time is stored. A stamp that moves on every sync would turn every
// daily run into a commit; the record changes only when the status flips.
// A read that told us nothing (status null) keeps the previous record as is.
export function nextFeedHealth(previous, status, nowIso) {
  const prev = previous && typeof previous.status === "string" ? previous : null;
  if (status == null) return prev;
  if (prev?.status === status && typeof prev.since === "string") return prev;
  return { status, since: nowIso };
}

// Reads the badge. Resolves to "passing", "failing" or null; never throws.
// `warn` receives one line when the read itself fails or says nothing usable.
export async function fetchLeakDuckStatus({ fetchFn = fetch, warn = () => {}, userAgent } = {}) {
  try {
    const res = await fetchFn(LEAK_DUCK_BADGE_URL, {
      headers: { Accept: "application/json", ...(userAgent ? { "User-Agent": userAgent } : {}) },
    });
    if (!res.ok) {
      warn(`HTTP ${res.status} from shields.io`);
      return null;
    }
    const body = await res.json();
    const status = badgeStatus(body);
    if (status == null) warn(`badge says "${String(body?.message ?? "").slice(0, 60)}"`);
    return status;
  } catch (e) {
    warn(e?.message || String(e));
    return null;
  }
}
