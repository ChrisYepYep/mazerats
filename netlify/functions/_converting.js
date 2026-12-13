/* ===========================================================
   Maze Rats — the claim a conversion holds on a maze or event while it
   moves (13 Dec 2026, the bug scan; convert.js)

   convert.js stamps `converting: <ISO time>` on the record it is moving
   before it writes anything, with one conditional write (the record as it
   was read, and nobody else's claim on it), and takes the record out only
   while that claim is still its own. Two Convert clicks at once: the second
   claim misses and is refused. A Warren save while it moves: refused, as
   rooms.js and events.js add notConverting() to their save filters.

   A claim older than STALE_MS is a move that died part-way (the function
   timed out or crashed): it holds nothing, so a record can never be stuck.
   Netlify stops a function long before five minutes.

   The field is server-owned: never in a public list, never taken from a
   save's body, never copied into the converted record (convert.js copies
   only its COMMON and OWN fields).
   =========================================================== */
"use strict";

const FIELD = "converting";
const STALE_MS = 5 * 60 * 1000;

// The filter clause for "no live claim on it".
function notConverting(now = Date.now()) {
    return { $or: [{ [FIELD]: { $exists: false } }, { [FIELD]: { $lt: new Date(now - STALE_MS).toISOString() } }] };
}

// Is this record being converted right now (a claim that isn't stale)?
function isConverting(doc, now = Date.now()) {
    const at = doc && typeof doc[FIELD] === "string" ? Date.parse(doc[FIELD]) : NaN;
    return !isNaN(at) && at >= now - STALE_MS;
}

module.exports = { FIELD, STALE_MS, notConverting, isConverting };
