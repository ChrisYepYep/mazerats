/* IS THIS SAVE ALREADY STORED? (26 Dec 2026, the second scan.) An edit whose
   answer was lost had often landed, and pressing Save again was refused as
   "someone else saved this since you opened it", when the someone was the
   same press a moment before. So before an editor's save is refused for being
   opened on an older version, everything it would write is compared with what
   is stored: only if every field is the same already is it answered as saved,
   with nothing written. One field that differs is a real clash, refused as
   ever.

   `update` is what the save would store, cleaned the way the route cleans it
   and without the server's own fields (stamps, rev, who). With `kind`
   ("maze", "event", "guide", "article") its address is settled first, as a
   save would (_slugs.js); that reads the addresses, so only a refusal costs
   it. Returns the stored record without _id, or null. */
const { canon } = require("./_changes");
const { settleSlug, loadRetired, PROJECTION } = require("./_slugs");

const same = (a, b) => canon(a) === canon(b);

async function alreadySaved(before, update, { db, col, kind } = {}) {
    if (!before || !update) return null;
    const next = { ...update };
    // The words first: a real clash is nearly always there, and costs no read.
    const words = Object.keys(next).filter(k => !["slug", "slugAliases", "slugManual", "_slugAuto"].includes(k));
    if (!words.length || !words.every(k => same(before[k], next[k]))) return null;
    if (kind) {
        const problem = settleSlug(await col.find({}, { projection: PROJECTION }).toArray(), kind, before, next, await loadRetired(db, kind));
        if (problem || !["slug", "slugAliases"].every(k => same(before[k], next[k])) || Boolean(before.slugManual) !== Boolean(next.slugManual)) return null;
    }
    const { _id, ...stored } = before;
    return stored;
}

module.exports = { alreadySaved, same };
