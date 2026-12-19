/* What actually changed in an edit, worked out at the moment of the edit.
 *
 * ----------------------------------------------------------------------
 * WHY IT HAS TO HAPPEN HERE
 *
 * Nothing on this site kept a before-image of anything. A save sends the
 * WHOLE record and `$set` overwrites it, so the instant the write lands the
 * previous version is gone — which is why What's New could only ever say
 * "Updated" and not what was updated. The admin activity log does not help
 * either: it records that a write happened, not what moved, and expires
 * after 90 days.
 *
 * So the comparison has to be made while both versions still exist, which is
 * the one moment between reading the document and replacing it. This module
 * is that comparison. What it returns is stored on the record as `changes`
 * and read by js/home.js.
 *
 * IT RECORDS KEYS, NOT SENTENCES. "imagery" rather than "Added room
 * imagery", so the wording can be rewritten — and it will be — without a
 * migration over every record that already carries one.
 *
 * ----------------------------------------------------------------------
 * IT CANNOT BREAK A SAVE, AND THAT IS THE FIRST REQUIREMENT
 *
 * This is decoration on an editing tool. A maze losing its changelog line is
 * a shrug; a maze not saving because the changelog threw is somebody's
 * afternoon. So `describe` catches everything, always returns either an
 * array or null, and the callers add the field only when it is an array.
 * There is no input — malformed, enormous, cyclic, null — for which this is
 * allowed to raise.
 *
 * ----------------------------------------------------------------------
 * WHAT COUNTS AS A CHANGE
 *
 * Only fields the incoming body actually carries. `$set` does not touch a
 * key that is not in the update, so a field the form did not send has not
 * changed, whatever the stored record says. Comparing against the full
 * stored document instead would report a deletion every time a narrower
 * form saved.
 *
 * And only fields that MEANINGFULLY differ. The admin forms round-trip
 * values through HTML inputs, so a number comes back as a string and a blank
 * comes back as "" where the database holds null. Reporting those as edits
 * would mean every save claiming to have changed everything, which is the
 * same as saying nothing. See canon below for exactly what is normalised.
 */

/* The groups, in the order they are reported. Ordered by how much a reader
   cares: pictures and furni are what people come back for, a status change
   matters, and a typo fixed in a description is the smallest true thing this
   can say.

   Both collections are covered by one table. Rooms and events share most of
   their shape — description, details, tags, gallery, thumb, links — and the
   few fields only one of them has (furni, difficulty, host, ecSeason) simply
   never appear in the other's body. */
const GROUPS = [
    { key: "imagery",    fields: ["gallery", "relatedImages"] },
    /* THE THUMBNAIL IS ITS OWN GROUP, and used not to be — it sat with the
       entrance and the finish under "markers", which reported every one of
       them as "Entrance or finish updated".

       That was wrong for most records it fired on. All 21 events carry a
       thumbnail and only 4 have an entrance or a finish, so an event whose
       promo image changed was told its entrance had — and mazerats.net
       Launch said exactly that in the log. A maze that only had its
       thumbnail replaced said it too.

       They are genuinely different things: the thumbnail is the picture the
       archive lists a record UNDER, and the entrance and finish are pictures
       of the maze itself. Splitting them costs one row here and one line of
       wording in js/home.js. */
    { key: "thumb",      fields: ["thumb"] },
    { key: "furni",      fields: ["furni"] },
    { key: "markers",    fields: ["entrance", "finish"] },
    // Collab is its own field since 4 Oct 2026, but the same news.
    { key: "status",     fields: ["status", "collab"] },
    { key: "difficulty", fields: ["difficulty"] },
    { key: "tags",       fields: ["tags"] },
    { key: "dates",      fields: ["added", "date", "endDate"] },
    { key: "links",      fields: ["linksReferences", "article"] },
    { key: "text",       fields: ["name", "title", "description", "details", "creator", "host"] },
];

/* Fields that are never a change worth reporting: the record's identity, the
   stamps written by the save itself, and this module's own output. Without
   the last two every edit would report a "details" change caused by the
   previous edit's bookkeeping. */
// The address too: a maze that moved to a new link has not changed in any
// way What's New should report.
/* And the address's own bookkeeping with it. settleSlug writes slugManual
   on every save and the editor sends _slugAuto, so a record saved before
   slugManual existed gained the flag on its next save — and that one new
   field fell through to the catch-all, so typing a new address (or pressing
   Save on an untouched maze) put it in What's New as "Updated details".
   furniRev and furniPatch are the furni write's machinery, not the furni:
   the furni itself is still judged, as merged, under "furni". */
/* And the landing page spotlight (30 Sept 2026): putting an event in it, or
   moving its dates, is promotion, not a change to the event — and the
   first save of every event after it existed would otherwise have reported
   the five new fields as "Updated details". spotlightAt is their version
   stamp, written by events.js, and no more a change than updatedAt. */
const IGNORED = new Set([
    "id", "_id", "createdAt", "updatedAt", "changes", "pastChanges",
    "slug", "slugAliases", "slugManual", "_slugAuto", "slugAt",
    "furniRev", "furniPatch",
    "spotlight", "spotlightFrom", "spotlightUntil", "spotlightCaption", "spotlightColour", "spotlightCaptionAt", "spotlightCaptionAtHome", "spotlightAt", "spotlightImage",
    // Its place in the turns (27 Oct 2026), set from the Warren's Controls.
    "spotlightOrder",
    // Hidden or shown (19 Dec 2026, _hidden.js).
    "hidden"
]);

// Anything real that is not in a group above still deserves to be reported,
// or a change quietly goes unmentioned. It lands here.
const CATCH_ALL = "details";

const FIELD_GROUP = (() => {
    const map = new Map();
    GROUPS.forEach(g => g.fields.forEach(f => map.set(f, g.key)));
    return map;
})();

/* One canonical string per value, so two values can be compared for meaning
   rather than for representation.
 *
 * WHAT IS DELIBERATELY TREATED AS EQUAL:
 *   null / undefined / "" / [] all "nothing". A cleared field arrives as ""
 *                              from a form and is stored as null; that is
 *                              the same emptiness twice, not an edit.
 *   7 / "7", true / "true"     a form returns every value as a string. A
 *                              number that survived a round trip unchanged
 *                              has not changed.
 *   " Maze " / "Maze"          leading and trailing space only. Whitespace
 *                              is not a correction anybody wants told.
 *
 * WHAT IS NOT:
 *   array ORDER, which is real — reordering a gallery is an edit to it.
 *   object KEY order, which is not: Mongo and JSON.parse make no promise
 *   about it, so keys are sorted before they are written out.
 *
 * DEPTH IS CAPPED rather than trusted. A gallery entry is three levels deep
 * at worst, so anything past ten is either a shape nobody designed or a
 * cycle, and neither is worth recursing into. Cycles cannot reach here
 * through JSON.parse, but this also runs against documents straight out of
 * the driver, and "cannot happen" is not a thing to stake a save on. */
function canon(value, depth) {
    const d = depth || 0;
    if (d > 10) return "…";
    if (value === null || value === undefined || value === "") return "";
    const t = typeof value;
    if (t === "string") return "s:" + value.trim();
    if (t === "number") return Number.isFinite(value) ? "s:" + String(value) : "";
    if (t === "boolean") return "s:" + String(value);
    if (value instanceof Date) return "s:" + value.toISOString();
    /* An EMPTY list is nothing too. The admin form always writes
       relatedImages, [] when there are none, and a record saved before that
       field existed has no relatedImages at all — so the first save of every
       older maze reported "Updated room imagery" when only its furni had
       been touched (The Trip and Star Maze, September 2026). */
    if (Array.isArray(value)) return value.length ? "[" + value.map(v => canon(v, d + 1)).join(",") + "]" : "";
    if (t === "object") {
        /* Every key, and IGNORED is deliberately not consulted here. That
           list is about TOP-LEVEL record fields — the id, the save's own
           stamps — and canon is only ever handed one field's value, never a
           whole record. Filtering here would instead reach inside nested
           shapes and drop any key that happened to share one of those names,
           masking a real edit to it. */
        /* And a key holding nothing is a key that is not there (30 Sept
           2026), by the same rule as a whole field: the form normalises
           every gallery entry to carry `label: ""` and `oldVersions: []`,
           and an entry stored without them read as edited — "Updated room
           imagery" for a save that touched none. Clearing a value that WAS
           there still differs ("{label:s:x}" against "{}"). */
        const keys = Object.keys(value).sort();
        const parts = [];
        for (const k of keys) {
            const c = canon(value[k], d + 1);
            if (c !== "") parts.push(k + ":" + c);
        }
        return "{" + parts.join(",") + "}";
    }
    // Functions, symbols, bigints: nothing the database or a JSON body can
    // hold. Treated as empty rather than allowed to stringify unpredictably.
    return "";
}

const same = (a, b) => canon(a) === canon(b);

// How many pictures a record carries, for telling "added some" from
// "changed some". Anything that is not a list counts as none rather than
// throwing — a malformed gallery is not worth a stack trace.
function pictureCount(doc) {
    if (!doc || typeof doc !== "object") return 0;
    let n = 0;
    ["gallery", "relatedImages"].forEach(f => {
        if (Array.isArray(doc[f])) n += doc[f].length;
    });
    return n;
}

/* The change list for one edit, or null when there is nothing trustworthy to
 * say — no previous version, no update, or anything at all going wrong.
 *
 * `before` is the stored document, `update` the body about to be written.
 * Returns stable keys in GROUPS order, e.g. ["imagery-added", "text"].
 */
/* The fields an update genuinely changes, by the same rules describe uses —
 * or null when that cannot be said (no previous version, bad input, anything
 * throwing). An EMPTY array is a definite answer: the save changes nothing.
 *
 * The callers need this apart from describe because describe cannot tell
 * them. A save that changes nothing returns the day's carried-over list,
 * which is indistinguishable from a save that changed exactly those things —
 * and rooms.js and events.js have to know which it was, so that pressing
 * Save on an untouched maze neither moves its "updated" date nor rewrites
 * its changelog. Null is the cautious answer and means "treat it as an
 * ordinary save". */
function changedFields(before, update) {
    try {
        if (!before || typeof before !== "object") return null;
        if (!update || typeof update !== "object") return null;
        return Object.keys(update).filter(field => !IGNORED.has(field) && !same(before[field], update[field]));
    } catch (e) {
        return null;
    }
}

function describe(before, update) {
    try {
        if (!before || typeof before !== "object") return null;
        if (!update || typeof update !== "object") return null;

        const hit = new Set();

        const fields = changedFields(before, update);
        if (!fields) return null;
        fields.forEach(field => hit.add(FIELD_GROUP.get(field) || CATCH_ALL));

        /* A save that changed nothing KEEPS the day's list rather than
           clearing it. The admin form writes the whole record every time, so
           re-opening a maze and pressing Save without touching anything is an
           ordinary thing to do — and it must not be able to erase the
           afternoon's work from the log. Nothing changed, so the day's story
           is exactly what it already was. */
        if (!hit.size) return order(union(new Set(), carriedOver(before)));

        /* "Added" only when there are genuinely MORE pictures than before.
           A gallery that gained two shots and lost one is a gallery that was
           worked on, not one that grew, and saying "added" there would be
           describing the half of it that sounded better.

           Counted against the record AS IT WILL BE — before merged with the
           update — and not against the update alone. A body carrying
           relatedImages but not gallery is the ordinary case for a narrower
           form, and counting it on its own would compare two pictures
           against the stored record's twenty and call a save that added one
           a removal of eighteen. */
        const after = Object.assign({}, before, update);
        if (hit.has("imagery") && pictureCount(after) > pictureCount(before)) {
            hit.delete("imagery");
            hit.add("imagery-added");
        }

        return order(union(hit, carriedOver(before)));
    } catch (e) {
        // A changelog is never worth a failed save. See the header.
        return null;
    }
}

/* ---------- one record, one day, one list ----------
 *
 * WHAT THIS IS FOR. A save used to replace the change list outright, so the
 * record described the LAST write and nothing before it. That is the wrong
 * shape for where it is read: What's New groups by day and shows a record
 * once under that day, so a maze saved three times on Tuesday got one line
 * describing only the third save.
 *
 * It showed up the first week. Adding room images to a maze is one save; the
 * furni scan that follows is another, because the scan runs against images
 * that have to be stored before it can read them. So the imagery was
 * recorded, then immediately overwritten, and the day's entry said only
 * "Updated furni listing" for an afternoon that had plainly also added
 * pictures.
 *
 * SO IT ACCUMULATES WITHIN THE DAY and starts fresh on a new one — the same
 * boundary the log itself groups on, which is what makes the line and the
 * heading it sits under describe the same span of time. A record edited
 * across midnight gets a new list, because it gets a new heading too.
 *
 * The day is UTC, as every other day boundary on this site is (see
 * js/daily.js), so an evening's work does not split in two for one reader
 * and not another.
 */
function carriedOver(before) {
    const stored = Array.isArray(before.changes) ? before.changes : [];
    if (!stored.length) return [];

    /* A Date read as its instant (30 Sept 2026): rooms.js and events.js
       write an ISO string, but their stamp() accepts a Date from any other
       tool, and String(date) begins "Wed Sep 30", which is no day at all —
       so such a record's list never carried over. */
    const at = before.updatedAt instanceof Date && !isNaN(before.updatedAt.getTime())
        ? before.updatedAt.toISOString() : before.updatedAt;
    const last = String(at || "").slice(0, 10);
    const today = new Date().toISOString().slice(0, 10);
    // A stamp that is not a date at all is treated as another day: the
    // cautious answer is a fresh list, not a list that never empties.
    return /^\d{4}-\d{2}-\d{2}$/.test(last) && last === today ? stored : [];
}

function union(hit, stored) {
    const all = new Set(hit);
    stored.forEach(k => all.add(k));
    /* "Added" outranks "updated" for the day. A save that added pictures and
       a later one that reordered them is, taken together, a day on which
       pictures were added — and the two keys are the same group, so keeping
       both would say it twice. */
    if (all.has("imagery-added")) all.delete("imagery");
    return all;
}

// GROUPS order, with the catch-all last. Sorting here rather than at each
// call site means a merged list reads the same as a fresh one.
function order(keys) {
    const out = [];
    GROUPS.forEach(g => {
        if (keys.has(g.key)) out.push(g.key);
        else if (g.key === "imagery" && keys.has("imagery-added")) out.push("imagery-added");
    });
    if (keys.has(CATCH_ALL) && out.indexOf(CATCH_ALL) === -1) out.push(CATCH_ALL);
    return out;
}

/* ---------- the days before (28 Oct 2026, the owner's) ----------
 *
 * One list per record is one entry in What's New, under the day of the last
 * save — so The Secrets of Glukko, added on the 26th and edited on the 27th
 * and 28th, was one "Updated" line on the 28th, and the 27th's edit was gone
 * from the log altogether. It should be three entries.
 *
 * So when a save starts a new day's list, the day it replaces is kept on the
 * record as `pastChanges`, newest first: { at, changes } — `at` the old
 * updatedAt, `changes` that day's keys, empty for a day saved before change
 * lists existed (still an entry, just without a line). js/home.js draws one
 * entry per day. A day that was the record's first is left out: that day's
 * entry is "Added", which the log draws from createdAt.
 *
 * `set` is the $set about to be written; it gains pastChanges only when it
 * moves updatedAt to a new day. Like describe, this can never break a save. */
const PAST_MAX = 30;
const dayOf = v => {
    const s = v instanceof Date && !isNaN(v.getTime()) ? v.toISOString() : String(v || "");
    return /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : "";
};

function keepPastDay(before, set) {
    try {
        if (!before || typeof before !== "object" || !set || !set.updatedAt) return;
        const last = dayOf(before.updatedAt);
        if (!last || last === dayOf(set.updatedAt) || last === dayOf(before.createdAt)) return;
        const at = before.updatedAt instanceof Date ? before.updatedAt.toISOString() : String(before.updatedAt);
        const past = (Array.isArray(before.pastChanges) ? before.pastChanges : [])
            .filter(p => p && typeof p.at === "string" && Array.isArray(p.changes));
        if (past.some(p => dayOf(p.at) === last)) return;
        const changes = (Array.isArray(before.changes) ? before.changes : []).filter(k => typeof k === "string");
        set.pastChanges = [{ at, changes }, ...past].slice(0, PAST_MAX);
    } catch (e) {
        // A lost day in the log is never worth a failed save.
    }
}

module.exports = { describe, changedFields, keepPastDay, GROUPS, canon };
