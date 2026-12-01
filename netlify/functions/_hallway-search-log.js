/* Lost Property's search log (30 Nov 2026, the owner's: "does each player's set of hiding spots they're given get tracked?" ... "Yes add all
   that, plus anything more that you can think of"). One row a search, in `hallway_lost_log`, written by hallway-lost.js as the search goes
   and read by admin-hallway.js for the Warren's Hallway section. Owner-only to read, kept LOG_KEEP_DAYS.

   A row: { playerId, name, visitor, t0, at,
            legs: [{ k, spot: { level, name, x, y }, at }]   what they were sent for, and where: the first, then each swap's
            k, spot                                          what it is now (the last leg)
            clueAt: [secs into the search, ...]              each clue Vincent gave
            swaps, resumes, cancels, lastCancel, lastResume  leaving (the page's "cancel" as it closes) and coming back
            outcome: "handed" | "late" | "capped" | absent   how it ended at the desk; absent: still on, or ended without it
            secs, points, endAt                              at the desk
            carriedFrom                                      the Visitor it was started as, when they signed in mid-search }
   A search with no outcome whose clock has run out (and the grace after) ended without a hand-in: "left" if the last thing it heard was
   the page going away, else "missed" (ran out of time with the page open). statusOf works that out; the row itself is never rewritten
   for it, so nothing has to run on a timer.

   Every write here is best-effort: a failure is logged and the game carries on, as it does for the player's own record. */

const COLLECTION = "hallway_lost_log";
const LOG_KEEP_DAYS = 365;
const LIMIT_SECS = 15 * 60, GRACE_SECS = 20;
const MAX_LEGS = 6, MAX_CLUES = 10;

let indexed = false;
async function col(db) {
    const c = db.collection(COLLECTION);
    if (!indexed) {
        indexed = true;
        await Promise.all([
            c.createIndex({ playerId: 1, t0: 1 }, { unique: true }),
            c.createIndex({ t0: -1 }),
            c.createIndex({ at: 1 }, { expireAfterSeconds: LOG_KEEP_DAYS * 86400 })
        ]).catch(e => console.error("hallway-lost-log: indexes", e));
    }
    return c;
}
const quiet = what => e => console.error("hallway-lost-log: " + what, e);
const spotOf = s => ({ level: s.level == null ? null : String(s.level), name: s.name == null ? null : String(s.name), x: s.x, y: s.y });

async function logStart(db, who, row, now) {
    try {
        const c = await col(db);
        await c.updateOne({ playerId: who.id, t0: row.t0 }, { $setOnInsert: {
            playerId: who.id, name: who.name || "", visitor: !who.player, t0: row.t0, at: new Date(now),
            legs: [{ k: row.k, spot: spotOf(row.spot), at: now }], k: row.k, spot: spotOf(row.spot),
            clueAt: [], swaps: 0, resumes: 0, cancels: 0
        } }, { upsert: true });
    } catch (e) { quiet("start")(e); }
}
async function logSwap(db, id, t0, k, spot, now) {
    try { const c = await col(db); await c.updateOne({ playerId: id, t0 }, { $push: { legs: { $each: [{ k, spot: spotOf(spot), at: now }], $slice: MAX_LEGS } }, $set: { k, spot: spotOf(spot) }, $inc: { swaps: 1 } }); }
    catch (e) { quiet("swap")(e); }
}
async function logResume(db, id, t0, now) {
    try { const c = await col(db); await c.updateOne({ playerId: id, t0 }, { $inc: { resumes: 1 }, $set: { lastResume: now } }); } catch (e) { quiet("resume")(e); }
}
async function logClue(db, id, t0, now) {
    try { const c = await col(db); await c.updateOne({ playerId: id, t0 }, { $push: { clueAt: { $each: [Math.max(0, Math.round((now - t0) / 1000))], $slice: MAX_CLUES } } }); }
    catch (e) { quiet("clue")(e); }
}
async function logCancel(db, id, now) {
    /* the search on now, whichever it is: the page's goodbye doesn't say. One still within its time only (1 Dec 2026, the bug scan): a
       stray cancel after the clock ran out marked a long-missed search "left" */
    try { const c = await col(db); const r = await c.find({ playerId: id, outcome: { $exists: false }, t0: { $gt: now - (LIMIT_SECS + GRACE_SECS) * 1000 } }, { projection: { _id: 0, t0: 1 } }).sort({ t0: -1 }).limit(1).toArray(); if (r[0]) await c.updateOne({ playerId: id, t0: r[0].t0 }, { $inc: { cancels: 1 }, $set: { lastCancel: now } }); }
    catch (e) { quiet("cancel")(e); }
}
async function logEnd(db, id, t0, outcome, secs, points, now) {
    try { const c = await col(db); await c.updateOne({ playerId: id, t0 }, { $set: { outcome, secs, points, endAt: now } }); } catch (e) { quiet("end")(e); }
}
/* signed in mid-search (hallway-lost.js carrySearch): the row goes with the search */
async function logMove(db, fromId, toId, toName, t0) {
    try { const c = await col(db); await c.updateOne({ playerId: fromId, t0 }, { $set: { playerId: toId, name: toName || "", visitor: false, carriedFrom: fromId } }); } catch (e) { quiet("move")(e); }
}

/* how a row's search stands at `now`: live, handed, late, capped, left or missed */
function statusOf(r, now) {
    if (r.outcome) return r.outcome;
    if (now - r.t0 <= (LIMIT_SECS + GRACE_SECS) * 1000) return "live";
    return r.lastCancel && (!r.lastResume || r.lastCancel > r.lastResume) ? "left" : "missed";
}

module.exports = { COLLECTION, LOG_KEEP_DAYS, logStart, logSwap, logResume, logClue, logCancel, logEnd, logMove, statusOf };
