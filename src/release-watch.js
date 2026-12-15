// New releases for wish lists: "add new releases automatically".
//
// A wish list with this option on remembers a watermark, the newest release
// stamp it has already looked at. species-meta.json's `releasedSince` stamps
// each species with the sync that first saw it released in Pokémon GO
// (scripts/fetch-species-meta.mjs). Every stamp newer than the watermark is a
// release the list has not seen yet; the list takes the ones a friend can
// actually trade for, and the watermark moves up to the newest stamp.
//
// The same rule runs on both ends of a wish link. The sender's own
// friend-collect list uses it, and the link carries the sender's watermark so
// the receiver's trade buddy for that sender keeps adding the same species
// from then on, without a fresh link. Both apps read the same deployed
// snapshot, so both ends pick the same species.
//
// Removing an added species sticks: the watermark has already moved past its
// stamp, so it is never offered again.
//
// Pure, with the species rules passed in, so it stays out of the App.jsx
// import graph and the checks can call it directly.

// Newest stamp in `releasedSince`, or null when nothing has been stamped yet.
export function latestReleaseStamp(releasedSince) {
	let best = null;
	let bestMs = -Infinity;
	for (const stamp of Object.values(releasedSince || {})) {
		const ms = Date.parse(stamp);
		if (Number.isFinite(ms) && ms > bestMs) {
			bestMs = ms;
			best = stamp;
		}
	}
	return best;
}

// A watermark as it may be stored: an ISO time string, or null. Junk (a
// hand-edited import, a garbled link) reads as null.
export function cleanReleaseStamp(raw) {
	if (typeof raw !== 'string' || raw.length > 40) return null;
	return Number.isFinite(Date.parse(raw)) ? raw : null;
}

// What a list with watermark `seen` should add.
//
//   releasedSince — { dex: ISO } from species-meta.json
//   baseOf(dex)   — the collectible base a friend should send (collectibleBaseDex)
//   tradeable(dex) — false for species no regular trade can deliver
//                   (untradeable mythicals, Special-Trade-only species)
//
// Returns { add: [dex, …], through }. `through` is the watermark to store.
// With `seen` null (the option was just switched on, or a config predates
// it) nothing is added and `through` is the newest stamp: switching the
// option on never back-fills every species released before.
//
// A new species counts only when its collectible base is itself new. A new
// final stage on an old line (a new evolution of a species out for years)
// would otherwise put that old base on the list, which is not a new release
// the list owner ever asked for.
export function newReleasesSince(seen, releasedSince, { baseOf = (d) => d, tradeable = () => true } = {}) {
	const latest = latestReleaseStamp(releasedSince);
	const seenMs = seen == null ? null : Date.parse(seen);
	if (seenMs == null || !Number.isFinite(seenMs)) return { add: [], through: latest };
	const fresh = Object.entries(releasedSince || {})
		.map(([dex, stamp]) => ({ dex: Number(dex), ms: Date.parse(stamp) }))
		.filter((e) => Number.isInteger(e.dex) && Number.isFinite(e.ms) && e.ms > seenMs)
		.sort((a, b) => a.ms - b.ms || a.dex - b.dex);
	if (fresh.length === 0) return { add: [], through: seen };
	const freshDex = new Set(fresh.map((e) => e.dex));
	const add = [];
	for (const { dex } of fresh) {
		const base = baseOf(dex);
		if (!freshDex.has(base)) continue;
		if (!tradeable(base)) continue;
		if (!add.includes(base)) add.push(base);
	}
	return { add, through: latest };
}
