/* /.netlify/functions/rooms — CRUD API for maze rooms.
   GET is public (the site needs to read it to render). POST/PUT/DELETE
   require the x-admin-token header to carry a valid session token from
   logging in on the admin page (see auth.js and _auth.js). */
const { getDb, ensureUniqueIndex } = require("./_db");
const { isAuthorized, hasAccount, canWrite, refuseWrite, UNAUTHORIZED } = require("./_auth");
const { packRecords } = require("./_furni-payload");
const { cachedJson } = require("./_cache");
const { SECURITY_HEADERS } = require("./_headers");
const { describe: describeChanges, changedFields, keepPastDay } = require("./_changes");
const { checkRecord } = require("./_url");
const { cleanArticle } = require("./article");
const { assignSlugs, settleSlug, idFor, recheckSlug, loadRetired, retireAddresses, PROJECTION: SLUG_FIELDS } = require("./_slugs");
const { applyFurniPatch, validEntry: validFurniEntry } = require("./_furni-merge");
const { archiveMemo, mayHaveWritten, copies } = require("./_archive-memo");
const { FIELD: CONVERTING, notConverting, isConverting } = require("./_converting");
const { unlinkDeleted } = require("./_record-links");

const archive = archiveMemo("rooms", "maze");

const json = (statusCode, data) => ({
    statusCode,
    headers: SECURITY_HEADERS,
    body: JSON.stringify(data)
});

/* The fields the admin form offers as fixed lists (see js/admin.js), held
   to those lists here too. The pages write some of these into class names
   and markup, and the form's <select> was the only thing keeping them tidy —
   which is no guard at all against a request that did not come from the
   form. Blank is allowed where the form offers "Not rated" / "Unknown". */
// "impossible" (5 Oct 2026, the owner's): never completed, never counted as open (js/home.js).
const DIFFICULTIES = ["", "easy", "medium", "hard", "very-hard", "extreme", "impossible"];
/* "collab" is the OLD way of marking a collab maze, before it had its own
   true/false field, `collab` (4 Oct 2026, the owner's: a collab maze is
   open or closed too). Still accepted, because mazes stored that way are
   only moved over as an admin edits each one and chooses its status; the
   Warren no longer offers it. */
const STATUSES = ["open", "closed", "collab", "unknown"];
const HOTELS = ["", "ALL", "COM", "ES", "BR"];
const CHOICES = { difficulty: DIFFICULTIES, status: STATUSES, hotel: HOTELS };

/* ---- the edit-conflict check (PUT with _baseUpdatedAt) ----

   updatedAt as one comparable string. Written by this function as an ISO
   string, but a Date is accepted too, so a record touched by some other
   tool compares by the instant rather than by how it was stored. */
function stamp(v) {
    if (v instanceof Date) return isNaN(v.getTime()) ? "" : v.toISOString();
    return v ? String(v) : "";
}

/* THE ADDRESS'S OWN VERSION (scan 18 Nov evening). _changes.js ignores the
   address fields, so a save that changed only a maze's address did not move
   updatedAt, and a form opened before it then saved the old address back
   with no conflict. So `slugAt` is stamped whenever a save moves the
   address (or whether it follows the name), the /warren form sends back the
   copy it opened with, and a save that would move the address again from a
   stale copy is a 409. A form that sends none (from before this) is not
   checked. events.js keeps the same rule. */
function addressMoved(before, update) {
    if (!before) return false;
    const aliases = v => JSON.stringify(Array.isArray(v) ? v : []);
    return String(before.slug || "") !== String(update.slug || "")
        || Boolean(before.slugManual) !== Boolean(update.slugManual)
        || aliases(before.slugAliases) !== aliases(update.slugAliases);
}

// The record, but only at the version the editor started from. A record
// never edited since updatedAt existed has none, and "" matches that.
function versionFilter(id, base) {
    if (base === null) return { id };
    if (!base) return { id, updatedAt: { $in: [null, ""] } };
    const at = new Date(base);
    return { id, updatedAt: { $in: isNaN(at.getTime()) ? [base] : [base, at] } };
}

const CONFLICT = "Someone else saved this record since you opened it - reload it to see their changes.";
/* A maze being made an event right now (13 Dec 2026, the bug scan): its save
   is refused, so it can't land between convert.js's read and its delete and
   be lost. See _converting.js. */
const CONVERTING_NOW = "This maze is being converted just now, so nothing was saved. Reload /warren in a moment to see where it went.";
const saveFilter = (id, base) => ({ ...versionFilter(id, base), ...notConverting() });

/* ---- the shape of the list and picture fields (1 Oct 2026) ----

   checkRecord cleans what these hold, but only when they already have the
   right shape: tags sent as a string, or a gallery sent as a string or an
   object, were stored exactly as sent, and every reader of the record
   (js/home.js's normalize, the share function, the daily deals) then had
   to guess what it was looking at. The admin form always sends lists here
   and an object or null for the two bookends (submitForm in js/admin.js),
   so a body that does not is refused rather than stored. Absent or null
   is left alone, as $set leaves an absent field.

   And a ceiling on the two short text fields every page prints: a name or
   a builder line of a hundred thousand characters went straight into the
   archive payload every visitor downloads. Far above any real one (the
   longest stored name is 35 characters, the longest builder line 36). */
const NAME_MAX = 200;
const CREATOR_MAX = 500;
function checkShapes(body) {
    for (const field of ["tags", "gallery", "relatedImages"]) {
        const v = body[field];
        if (v !== undefined && v !== null && !Array.isArray(v)) return `"${field}" must be a list`;
    }
    for (const field of ["entrance", "finish"]) {
        const v = body[field];
        if (v !== undefined && v !== null && (typeof v !== "object" || Array.isArray(v))) return `"${field}" must be a picture or nothing`;
    }
    // Collab is a yes or no (4 Oct 2026); anything else would be printed as one.
    if (body.collab !== undefined && body.collab !== null && typeof body.collab !== "boolean") return `"collab" must be true or false`;
    if (typeof body.name === "string" && body.name.length > NAME_MAX) return `A name is at most ${NAME_MAX} characters`;
    if (typeof body.creator === "string" && body.creator.length > CREATOR_MAX) return `The builder line is at most ${CREATOR_MAX} characters`;
    return null;
}

/* ---- what a new maze may be made of (4 Dec 2026, the owner's, from the bug scan) ----

   Every field submitForm in js/admin.js sends for a new maze, plus the ones
   this file writes itself before the insert: slug, slugAliases and
   slugManual (settleSlug) and furni (the furniPatch merged into nothing).
   createdAt and id are added after. Anything else in a create's body is
   dropped. A new field in the Warren's form must be added here too, or a
   new maze saves without it (an edit, the PUT, still takes it). */
const NEW_ROOM_FIELDS = [
    "name", "creator", "added", "status", "hotel", "collab", "difficulty", "tags",
    "thumb", "description", "details", "linksReferences",
    "gallery", "relatedImages", "entrance", "finish",
    "slug", "slugAliases", "slugManual", "furni"
];
function pickFields(body, fields) {
    const out = {};
    for (const f of fields) if (Object.prototype.hasOwnProperty.call(body, f) && body[f] !== undefined) out[f] = body[f];
    return out;
}

/* ---- furni, patched rather than replaced (see the PUT below) ---- */

/* { image: entry }, or null for no patch, or false for a body that is not
   one. Keys are image references, so any string a picture field could
   hold. Each entry is null (drop the picture's record), { base, draft,
   from? } (the three-way merge — see _furni-merge.js), or a whole record
   from a /warren tab loaded before that shape existed, which is still
   stored as sent: refusing it would lose that tab's edits, and taking it
   costs nothing more than it always did. */
const MAX_FURNI_PATCH = 500;
function cleanFurniPatch(p) {
    if (p === undefined || p === null) return null;
    if (typeof p !== "object" || Array.isArray(p)) return false;
    const keys = Object.keys(p);
    if (!keys.length) return null;
    if (keys.length > MAX_FURNI_PATCH) return false;
    for (const k of keys) {
        if (!k || k.length > 2048 || k === "__proto__" || k === "constructor" || k === "prototype") return false;
        if (!validFurniEntry(p[k])) return false;
    }
    return p;
}

/* A save carrying any of the Warren's lite stand-ins (2 Nov 2026). ?full=1
   &lite=1 below hands the Warren's list each picture's furni as { lite:
   true } with the detections left out; saved back, as a whole record or
   as either side of a { base, draft } patch entry, one would replace the
   stored detections with nothing. The editor reads its maze whole (?id=)
   before it saves, so a lite value arriving here is a bug somewhere, and
   it is refused rather than stored. */
function carriesLiteFurni(body) {
    const lite = v => !!v && typeof v === "object" && v.lite === true;
    const values = o => (o && typeof o === "object" && !Array.isArray(o)) ? Object.values(o) : [];
    if (values(body.furni).some(lite)) return true;
    return values(body.furniPatch).some(e => lite(e) || (e && typeof e === "object" && (lite(e.draft) || lite(e.base))));
}

/* The stored furni with the patch merged in, piece by piece: what the
   admin added, removed or hid goes in, and everything a scan wrote while
   the form was open stays. See _furni-merge.js. */
function mergeFurni(stored, patch) {
    return applyFurniPatch(stored, patch);
}

// The furniRev condition for a record read at revision `rev`. A record that
// has never had a furniRev matches as revision 0.
const furniRevFilter = rev => ({ furniRev: rev ? rev : { $in: [0, null] } });

/* The $set for one save: the fields, with updatedAt and the change list
   settled against `before` — the record as the write will find it. `furni`
   is the merged furni when the save carries a patch, so a furni-only save
   still reads as a change and What's New still says "furni".

   A save that changes nothing is still written — the form may have tidied a
   value's representation (a trimmed name, "" for null) and that is worth
   keeping — but it does not move updatedAt and does not touch the change
   list. Otherwise pressing Save on an untouched maze put it at the top of
   What's New as "Updated" that day. changedFields returns null when it
   cannot tell, and that is read as an ordinary save: a missed changelog
   line is the lesser harm.

   A fresh object each call, because the furni path below may have to work
   it out again against a record re-read after a scan got in first. */
function fieldsToSet(before, update, furni) {
    const set = { ...update };
    /* "Not a collab" over a maze that never had the field is the same thing
       said twice (4 Oct 2026, the bug scan). The Warren sends `collab` on
       every save, and false over nothing read as a change — so every maze
       saved untouched went to the top of What's New as "Status changed".
       Left unwritten instead; absent means not a collab. A legacy collab
       (status "collab") being unticked is a real change, and is written. */
    if (set.collab === false && before && before.collab == null && before.status !== "collab") delete set.collab;
    const judged = furni ? { ...set, furni } : set;
    // The save's article has been through cleanArticle; so must the stored one, or a date written the old way reads as a change.
    const cleanedBefore = before && before.article && typeof before.article.body === "string" && before.article.body
        ? { ...before, article: cleanArticle(before.article) } : before;
    const moved = changedFields(cleanedBefore, judged);
    if (moved && moved.length === 0) {
        delete set.updatedAt;
        delete set.changes;
    } else {
        const changed = describeChanges(cleanedBefore, judged);
        if (changed) set.changes = changed;
        // The day it replaces, kept as its own What's New entry (see _changes.js).
        keepPastDay(before, set);
    }
    return set;
}

/* A save that carries furni changes: the fields and the merged furni in ONE
   conditional write.

   They used to be two. The fields went first and moved updatedAt; then the
   furni was merged in a second write under its own furniRev check. When
   that second write failed (a scan holding the maze, a dropped
   connection), the form was told to save again — and the retry carried the
   version it had opened at, which the first write had just moved on, so it
   was refused as somebody else's save and the furni edits were lost. What's
   New said "furni" all the same, because the change list went out with the
   fields.

   Now the one write is conditional on both the version the editor started
   from (versionFilter) AND the furniRev the merge was made against, and
   sets the fields, the merged furni and furniRev + 1 together: it lands
   whole or not at all, so a retry finds the record exactly as the failed
   attempt did. A scan writing the same maze in between moves only furniRev,
   so that alone re-reads, re-merges onto what the scan wrote and tries
   again; a moved version is somebody else's save and is a 409, as ever.

   Image references contain dots, so the per-picture keys cannot be
   addressed with a dotted $set path — hence read-merge-write rather than an
   atomic per-key update.

   Its own try/catch, so a failure here says the save did not happen rather
   than leaving the admin to guess which half landed. (A response lost AFTER
   the write landed is answered by the retry: it gets a 409, and the form
   re-reads the record.)

   Each attempt merges the patch into the furni as THAT attempt read it, and
   the merge is piece by piece (_furni-merge.js): a scan that wrote the maze
   between attempts keeps its new detections, and the admin's own additions,
   removals and Hide/Show land on top of them. */
async function saveWithFurni(rooms, id, base, previous, update, patch, retired) {
    try {
        let doc = previous;
        for (let attempt = 0; attempt < 6; attempt++) {
            // Re-read on a retry, and on the first go too when the read
            // before the slug step failed rather than found nothing.
            if (attempt || !doc) doc = await rooms.findOne({ id });
            if (!doc) return json(404, { error: "Room not found" });
            if (isConverting(doc)) return json(409, { error: CONVERTING_NOW, conflict: true });
            if (base !== null && stamp(doc.updatedAt) !== base) {
                return json(409, { error: CONFLICT, conflict: true });
            }
            const rev = Number(doc.furniRev) || 0;
            const furni = mergeFurni(doc.furni, patch);
            const set = fieldsToSet(doc, update, furni);
            set.furni = furni;
            set.furniRev = rev + 1;
            const result = await rooms.findOneAndUpdate(
                { ...saveFilter(id, base), ...furniRevFilter(rev) },
                { $set: set },
                { returnDocument: "after", projection: { _id: 0 } }
            );
            if (result) return json(200, (await recheckSlug(rooms, "maze", id, retired)) || result);
        }
        return json(503, { error: "The maze is busy (a furni scan is writing it) and wasn't saved. Save again in a moment." });
    } catch (e) {
        console.error("rooms: furni save failed", e);
        return json(503, { error: "The maze couldn't be saved just now, furni included. Save again to retry." });
    }
}

/* A deleted record's Missing Pieces flag goes with it (30 Sept 2026). The
   flag lives in dead_ends, keyed "<type>:<id>", and nothing took it off:
   the public list kept asking visitors for pieces of a maze that was no
   longer in the archive, and the Warren panel — which lists records from
   the archive — could no longer show it to be cleared. After the delete,
   and best-effort: the record is gone either way, and a flag left behind
   is the old behaviour, not a new fault. events.js has the same step. */
async function clearDeadEndFlag(db, type, id) {
    try {
        await db.collection("dead_ends").deleteOne({ key: `${type}:${id}` });
    } catch (e) {
        console.error(`rooms: could not clear the dead-end flag for ${type}:${id}`, e);
    }
}

/* A deleted record takes its credits with it (30 Sept 2026, Chris's call).
   A contributor's mazes[] and events[] are record ids, and their stored
   `count` is those two lists plus `extra` (js/admin.js, contributorCounts)
   — so a deleted maze stayed in the lists and in the number on the public
   console for good, crediting work on something that is no longer there.
   After the delete, and best-effort like clearDeadEndFlag: the id is taken
   out of every contributor who lists it and their count worked out again.

   Each row is written only if it is as it was read (the updatedAt check
   contributors.js and a credited lead make), and read again if it moved;
   updatedAt is stamped, so a contributor form opened before this is
   refused on Save rather than writing the id back. A row saved before
   `extra` existed has its hand-typed remainder kept as `extra`, the way
   dead-end-leads.js reads it. events.js has the same step for events[]. */
async function uncreditRecord(db, field, id) {
    try {
        const contributors = db.collection("contributors");
        const holders = await contributors.find({ [field]: id }, { projection: { _id: 0, id: 1 } }).toArray();
        for (const { id: cid } of holders) {
            for (let attempt = 0; attempt < 5; attempt++) {
                const row = await contributors.findOne({ id: cid }, { projection: { _id: 0 } });
                if (!row || !Array.isArray(row[field]) || !row[field].includes(id)) break;
                const mazes = Array.isArray(row.mazes) ? row.mazes : [];
                const events = Array.isArray(row.events) ? row.events : [];
                const extra = Number.isInteger(row.extra) ? row.extra
                    : Math.max(0, (Number(row.count) || 0) - mazes.length - events.length);
                const list = row[field].filter(x => x !== id);
                const count = (field === "mazes" ? list.length : mazes.length) + (field === "events" ? list.length : events.length) + extra;
                const was = row.updatedAt == null ? null : row.updatedAt;
                const res = await contributors.updateOne(
                    { id: cid, updatedAt: was },
                    { $set: { [field]: list, extra, count, updatedAt: new Date().toISOString() } }
                );
                if (res.matchedCount) break;
            }
        }
    } catch (e) {
        console.error(`rooms: could not take ${field}:${id} off the contributors`, e);
    }
}

async function handle(event) {
    let db;
    try {
        db = await getDb();
    } catch (e) {
        // The reason goes to the function log, not to the public: a driver
        // error names hosts and settings nobody outside needs to read.
        console.error("rooms: database connection failed", e);
        return json(503, { error: "Database connection failed" });
    }
    const rooms = db.collection("rooms");

    if (event.httpMethod === "GET") {
        /* ?full=1 is checked BEFORE the archive is read (2 Oct 2026). It is
           never cached, so every request for it reaches here — and it used to
           read every maze, and their retired addresses, and only then answer
           an anonymous caller 401: a whole-collection read per request, free
           to anyone who could type the URL. Now a caller without a live
           account costs nothing but the token check. The same check below
           stays where the reasoning for it is written; roleOf memoises it. */
        if ((event.queryStringParameters || {}).full === "1" && !(await hasAccount(event))) return UNAUTHORIZED;
        const asked = event.queryStringParameters || {};
        /* ONE MAZE, ONE MAZE'S READ (4 Nov 2026, the bug scan): the Warren's
           editor opening a maze read every maze whole to find it. Its address
           still has to be worked out over all of them, but only their address
           fields are needed for that. */
        if (asked.full === "1" && typeof asked.id === "string" && asked.id) {
            let one, book, gone;
            try {
                [one, book, gone] = await Promise.all([
                    rooms.findOne({ id: asked.id }, { projection: { _id: 0 } }),
                    rooms.find({}, { projection: SLUG_FIELDS }).toArray(),
                    loadRetired(db, "maze").catch(e => {
                        console.error("rooms: retired addresses unreadable", e);
                        return [];
                    })
                ]);
            } catch (e) {
                console.error("rooms: read failed", e);
                return json(503, { error: "The archive couldn't be read just now." });
            }
            if (!one) return json(404, { error: "Room not found" });
            one.slug = assignSlugs(book, "maze", gone).get(one.id) || one.id;
            delete one[CONVERTING];
            /* cache: false like every ?full=1 answer: no-store, and no ETag,
               so nothing is kept or revalidated across sign-ins. */
            return cachedJson(event, one, { cache: false });
        }
        /* What is read, and from where. ?full=1 is the records the editors
           work from, so it is always read from the database. The public form
           and the Warren's short list (&lite=1, which never draws a furni, and
           opens a maze through ?id= above before editing it) come through the
           kept copy (_archive-memo.js), and are given shallow copies, because
           what follows writes `slug` onto each and takes fields off it. */
        let all, retired;
        try {
            if (asked.full === "1" && asked.lite !== "1") {
                all = await rooms.find({}, { projection: { _id: 0 } }).toArray();
                /* Around the deleted mazes' addresses too, as share.js and the
                   sitemap work them out (see _slugs.js). None when they cannot
                   be read: every maze has its address stored, and a stored
                   address does not depend on them. */
                retired = await loadRetired(db, "maze").catch(e => {
                    console.error("rooms: retired addresses unreadable", e);
                    return [];
                });
            } else {
                const kept = await archive.read(db);
                all = copies(kept.docs);
                retired = kept.retired;
            }
        } catch (e) {
            console.error("rooms: read failed", e);
            return json(503, { error: "The archive couldn't be read just now." });
        }
        /* Every maze's address, worked out here so the page and the share
           function can never disagree about it (see _slugs.js). Written
           over the stored slug: a maze saved before addresses existed has
           none stored, and one whose stored slug clashes gets the one the
           share function will actually answer to. */
        const slugs = assignSlugs(all, "maze", retired);
        // convert.js's claim is nobody's business but its own (13 Dec 2026): not in any list, and not saved back from one.
        all.forEach(r => { r.slug = slugs.get(r.id) || r.id; delete r[CONVERTING]; });
        // ?full=1 is the admin page's route: the records exactly as stored,
        // every reviewer field and hidden detection included, because that is
        // what the admin editor works on.
        //
        // It requires a token and is never cached — and it 401s rather than
        // quietly falling back to the public payload, because a cacheable
        // fallback on this URL is a trap: the CDN would store whatever the
        // first caller got and hand that same body to the next one, so one
        // unauthenticated request could leave an admin reading the packed
        // public form for the next minute.
        //
        // Everything else gets the packed public form (see _furni-payload.js),
        // which is the same room data at a fraction of the size, cached at
        // the edge. js/api.js unpacks it.
        const params = event.queryStringParameters || {};
        if (params.full === "1") {
            // hasAccount, not isAuthorized: a signed token for an account
            // that has since been deleted, or whose password has been reset,
            // is not a reviewer any more. One indexed lookup, on an admin-only
            // route the public payload below never takes.
            if (!(await hasAccount(event))) return UNAUTHORIZED;
            /* ?full=1&id=<id> (2 Nov 2026), above: one maze, exactly as
               stored, for the Warren's editor opening a maze it read with
               &lite=1 below (readFullRoom in js/admin.js). */
            /* &lite=1 (2 Nov 2026, the owner's "load times are typically quite
               slow" on the Warren): each maze's furni as the pictures it was
               scanned from, each { lite: true }, without the detections. They
               are ~96% of this answer (~3.7MB of ~3.8MB) and the Warren's list
               never draws one; the scan counts need only the pictures, and the
               editor asks for its maze whole (?id= above). A save carrying one
               back is refused (carriesLiteFurni). */
            if (params.lite === "1") {
                all.forEach(r => {
                    if (r.furni && typeof r.furni === "object") {
                        r.furni = Object.fromEntries(Object.keys(r.furni).map(image => [image, { lite: true }]));
                    }
                });
            }
            /* ?full=1&retired=1 (28 Sept 2026): the same records, with the
               deleted mazes' addresses beside them — { records, retired }.
               /warren's Address field needs them to say, before Save, that
               an address typed by hand belonged to a deleted maze (the save
               would be refused), and to show the -2 a new maze following
               a deleted one's name will really get. Asked for, not always
               sent: every other caller of ?full=1 (the dead-ends panel, the
               image clean-up, the tests) reads a bare list, and changing
               that shape under them would break each one. Never on the
               public GET below — which addresses were deleted is nobody
               else's business. An unreadable list comes back empty, as it
               does for the addresses above; the save still checks it. */
            if (params.retired === "1") return cachedJson(event, { records: all, retired }, { cache: false });
            return cachedJson(event, all, { cache: false });
        }
        // Old addresses are the share function's business, not the page's.
        all.forEach(r => { delete r.slugAliases; delete r.slugManual; delete r.slugAt; delete r.furniRev; });
        /* Keyed at the edge on `full` alone (2 Oct 2026). The edge keys on
           the whole query string by default, so ?x=<anything> was a cache
           miss every time — the full archive read, packed and gzipped for
           each request, by anybody adding a random parameter. Nothing else
           changes this answer, so nothing else makes a new copy. Same idea
           as share.js's VARY and daily-scores.js's BOARD_VARY. */
        /* ?rooms=1 (15 Nov 2026, Hallway scan rooms 18): the same public
           records with no furni, for the Hallway, which draws a maze's room
           from its facts and pictures and never shows a furni list. The furni
           is most of this answer. Keyed at the edge on `rooms` too. */
        if (params.rooms === "1") all.forEach(r => { delete r.furni; });
        const res = cachedJson(event, await packRecords(all));
        res.headers = { ...res.headers, "Netlify-Vary": "query=full|rooms" };
        return res;
    }

    if (!isAuthorized(event)) return UNAUTHORIZED;
    // canWrite, not isAuthorized: a viewer is a real logged-in account and
    // passes isAuthorized quite correctly — it just isn't allowed to change
    // anything. See _auth.js.
    // refuseWrite: a signed token for an account that has since been
    // deleted, or whose password was reset, is signed OUT (401), not told it
    // is view-only — see _auth.js.
    if (!(await canWrite(event))) return await refuseWrite(event);

    // Parsed once, and guarded: an unparseable body used to throw straight
    // out of the handler, which Netlify turns into a bare 502 with nothing
    // in it for the caller. The other write endpoints on this site have
    // always answered 400 here.
    let body;
    try {
        body = JSON.parse(event.body || "{}");
    } catch (e) {
        return json(400, { error: "Invalid request body" });
    }
    /* A body that parses is not yet an object. `null`, a number or an array
       are all valid JSON, and the trim just below reads fields off whatever
       arrived — so `null` was an unhandled throw rather than a refusal. Same
       check events.js makes. */
    if (!body || typeof body !== "object" || Array.isArray(body)) {
        return json(400, { error: "Invalid request body" });
    }

    /* PUT ?action=furni-complete { id, complete } (2 Oct 2026, the owner's):
       the tick on a maze's row in /warren saying its furni listing is whole.
       One field, set on its own: not an edit of the maze, so it moves
       neither updatedAt (What's New) nor the version a form open on the same
       maze was read at. The homepage's Furni view lists the ticked mazes. */
    if (event.httpMethod === "PUT" && (event.queryStringParameters || {}).action === "furni-complete") {
        if (!body.id || typeof body.id !== "string") return json(400, { error: "Missing room id" });
        if (typeof body.complete !== "boolean") return json(400, { error: "complete must be true or false" });
        const done = await rooms.findOneAndUpdate(
            { id: body.id },
            { $set: { furniComplete: body.complete } },
            { returnDocument: "after", projection: { _id: 0, id: 1, furniComplete: 1 } }
        );
        if (!done) return json(404, { error: "Room not found" });
        return json(200, done);
    }

    /* Names arrive with whatever whitespace the form was given.

       "andrejs hard maze " sat in the archive with a trailing space for as
       long as it had been catalogued: invisible in the admin field it was
       typed into, and carried into the row heading, the sort order, the
       share link's title and the <title> of its own preview page.

       Trimmed on the way in rather than cleaned up afterwards, so it cannot
       come back the next time somebody pastes a name with a stray space on
       the end. Only the fields where leading or trailing space is always an
       accident — the description and details are prose and are left alone. */
    ["name", "creator", "hotel"].forEach(field => {
        if (typeof body[field] === "string") body[field] = body[field].trim();
    });

    if (event.httpMethod === "POST" || event.httpMethod === "PUT") {
        const problem = checkShapes(body) || checkRecord(body, CHOICES);
        if (problem) return json(400, { error: problem });
        if (carriesLiteFurni(body)) {
            return json(400, { error: "This save carries a maze's furni in its short list form, without the detections, and would have erased them. Nothing was saved: reload /warren and open the maze again." });
        }
        /* The admin form only attaches articles to events, but the page's
           renderer does not ask which collection a record came from — so a
           room carrying one gets the same sanitising events.js gives it. */
        if (body.article) body.article = cleanArticle(body.article);
    }

    if (event.httpMethod === "POST") {
        // A string, because the address is made from it with string methods: a
        // name sent as a number or an object was a 500, not a refusal.
        if (!body.name || typeof body.name !== "string") return json(400, { error: "A room needs at least a name" });

        /* NOT the body as sent. A create used to store every field that
           arrived, so the PUT's bookkeeping went in raw: a furniPatch sat on
           the record as a field of its own (its furni never applied), a
           client's furniRev or change list was taken as the server's, and
           an updatedAt from the body put a brand-new maze in What's New as
           "Updated" on whatever day the body named.

           A new maze has no stored furni for a patch to race with, so the
           patch is simply applied to nothing — the admin form sends one when
           the furni editor was used before the first save. */
        const newFurni = cleanFurniPatch(body.furniPatch);
        if (newFurni === false) return json(400, { error: "Invalid furni changes" });
        if (newFurni) body.furni = mergeFurni(body.furni, newFurni);
        delete body.furniPatch;
        delete body.furniRev;
        delete body.furniComplete;   // set from the list row only
        delete body.changes;
        delete body.pastChanges;
        delete body.updatedAt;
        delete body._baseUpdatedAt;
        delete body.slugAt;
        delete body[CONVERTING];   // convert.js's claim, never a client's
        /* Nor its id. The id is the server's to choose (idFor, below), and
           settleSlug reads a new record's id off the body to decide which
           record is "this one" — so a create carrying an EXISTING maze's id
           left that maze out of the clash check, and could be given the
           address it was standing at. guides.js never passed it through. */
        delete body.id;

        await ensureUniqueIndex(rooms, "id");

        // Its address: the one typed in the editor, else its name's — never
        // one a deleted maze's links still name (see _slugs.js).
        const everyRoom = () => rooms.find({}, { projection: SLUG_FIELDS }).toArray();
        const retired = await loadRetired(db, "maze");
        const slugProblem = settleSlug(await everyRoom(), "maze", null, body, retired);
        if (slugProblem) return json(400, { error: slugProblem });
        /* Only the fields a new maze is made of (4 Dec 2026, the owner's, from
           the bug scan). The deletes above were a deny-list, so a field added to
           the record later was writable by any create that sent it. NEW_ROOM_FIELDS
           is what submitForm in js/admin.js sends, plus what settleSlug and the
           furni merge just wrote. */
        const fresh = pickFields(body, NEW_ROOM_FIELDS);

        // Attempt-and-retry-on-collision rather than check-then-insert —
        // a findOne() check beforehand can't stop two near-simultaneous
        // requests from both seeing "id free" before either insert lands,
        // producing two rooms with the same id. The unique index above
        // makes Mongo itself reject the second insert atomically instead.
        /* When this maze entered the archive, as opposed to when the maze
           itself opened in the hotel (which is what "added" holds, and is
           often years earlier). The two are different facts and the site
           now needs both: What's New on the homepage is a list of what has
           just been catalogued, and sorting that by the opening date would
           put a maze built in 2024 and added yesterday below one built last
           week. Stamped by the server rather than sent by the admin form —
           it is a record of when the write happened, and only the server
           knows that. Records written before this field existed simply
           don't have it, and the homepage falls back to their opening date.

           Kept out of the collision retry below so every attempt carries
           the same timestamp. */
        const createdAt = new Date().toISOString();
        /* The id is the settled address, or the nearest thing to it that
           nothing already answers to — see idFor in _slugs.js for the
           maze it once took the address of. A collision (two saves racing)
           re-reads the collection and asks again. */
        let id = idFor(await everyRoom(), "maze", body.slug, retired);
        for (let attempt = 0; ; attempt++) {
            /* createdAt AFTER the body: it is the server's fact, and the
               daily games now read it (existedBefore in netlify/functions/
               _daily.js) to keep a maze out of a day that had already been
               dealt. A body carrying its own could back-date a maze into
               today's pool and re-deal it for everyone mid-game. */
            const room = { ...fresh, createdAt, id };
            try {
                await rooms.insertOne(room);
                const { _id, ...clean } = room;
                // Another save may have settled the same address a moment
                // ago — see recheckSlug in _slugs.js.
                return json(201, (await recheckSlug(rooms, "maze", id, retired)) || clean);
            } catch (e) {
                if (e.code === 11000 && attempt < 50) {
                    id = idFor(await everyRoom(), "maze", body.slug, retired);
                    continue;
                }
                throw e;
            }
        }
    }

    if (event.httpMethod === "PUT") {
        /* A string, not merely truthy. An object here goes into the filter
           below as a query — {"id":{"$ne":""}} would match whichever room
           Mongo found first and overwrite it. */
        if (!body.id || typeof body.id !== "string") return json(400, { error: "Missing room id" });
        /* A name, when the body carries one, is held to what a create is
           (30 Sept 2026). Only the POST checked it, so an edit could blank a
           maze's name or send one as a number — the row heading, the share
           title and the address all read it. Absent is left alone, as $set
           leaves it. */
        if (Object.prototype.hasOwnProperty.call(body, "name") && (typeof body.name !== "string" || !body.name)) {
            return json(400, { error: "A room needs at least a name" });
        }
        // createdAt is written once, on insert, and never by an edit — see
        // the POST above for what reads it.
        const { _id, createdAt: _ignored, ...update } = body;

        /* Never a client's change list. The admin form used to send the
           stored one straight back (it spreads the record it read), and
           below, a save describeChanges could not describe kept whatever
           arrived — so the What's New line could be any list a browser
           cared to send. The server works it out or leaves it alone. */
        delete update.changes;
        delete update.pastChanges;

        /* FURNI ARRIVES AS A PATCH, never as the whole object.

           A maze's furni is written by two things that do not know about each
           other: this form, and the furni scan (tools/furni-scan-local.js),
           which writes straight to the database and can run for fifteen
           minutes. Each used to write the WHOLE furni object from its own
           copy, so whichever landed second erased the other's work — hand-
           added pieces saved during a scan vanished when the scan reached
           that maze, and a form opened before a scan wiped the scan's results
           the moment it changed anything.

           So the form now sends only the pictures it changed, and they are
           merged into whatever is stored NOW, guarded by furniRev so a scan
           writing the same maze at the same moment makes one of the two
           retry rather than lose. The scan does the same (see saveWithFurni
           above and the scan tool). A whole `furni` or a client's furniRev
           is never taken from a body.

           And within a picture, piece by piece: each changed picture comes
           as { base, draft } — the record as the form opened it and as the
           admin left it — and only the difference is applied to the stored
           record, so a scan that rewrote that very room while the form was
           open keeps what it found ({ image: null } still drops a
           picture's record). See _furni-merge.js. */
        const furniPatch = cleanFurniPatch(update.furniPatch);
        if (furniPatch === false) return json(400, { error: "Invalid furni changes" });
        /* A whole `furni` with no patch is a /warren tab loaded before
           patches existed. It used to be dropped without a word: the save
           answered 200, the editor closed, and every furni change made in
           that tab was gone. Refused instead, as a conflict, so the form
           stays open with its edits and says to reload. The current form
           never sends `furni` (it deletes it from the payload; see
           submitForm in js/admin.js). */
        if (Object.prototype.hasOwnProperty.call(update, "furni") && update.furniPatch === undefined) {
            return json(409, { error: "This page is out of date. Reload /warren to save furni changes.", conflict: true });
        }
        delete update.furniPatch;
        delete update.furni;
        delete update.furniRev;
        /* The row's tick is ?action=furni-complete's alone: a form opened
           before it was ticked would otherwise put the old value back. */
        delete update.furniComplete;

        /* The version the editor started from, for the conflict check
           below. Taken off the update so it is never stored. Absent means a
           caller that does not take part (nothing else writes this route
           today, but the check stays opt-in rather than breaking one). */
        const hasBase = Object.prototype.hasOwnProperty.call(update, "_baseUpdatedAt");
        const base = hasBase ? stamp(update._baseUpdatedAt) : null;
        delete update._baseUpdatedAt;
        // convert.js's claim (see _converting.js): server-owned, never taken from a save.
        delete update[CONVERTING];

        /* When this record last changed, stamped here rather than sent by
           the admin form: it is a fact about the write, and only the server
           can be trusted to know it. What's New on the homepage shows it
           beside the archived date, so a maze that gained ten new room
           shots last week says so rather than looking untouched since the
           day it was catalogued.

           After the spread, so a body that happens to carry an older
           updatedAt of its own (a form that read the record, sat open, and
           saved) cannot write the clock backwards. */
        update.updatedAt = new Date().toISOString();

        /* WHAT changed, not just that something did — read before the write,
           because the write is what destroys the answer. $set overwrites the
           record, so the only moment both versions exist is this one.
           What's New prints a line from it (see js/home.js); describe returns
           stable keys rather than sentences so the wording can be rewritten
           without touching stored records.

           One extra read per save, on a path used by one person a few times
           a day. If two saves of the same record overlapped, the later one
           could describe itself against a document the earlier had already
           moved — a slightly wrong list on a changelog line, which is the
           least important thing in this function and not worth a transaction.

           DESCRIBE CAN'T FAIL THE SAVE: it swallows its own errors and
           returns null, and the field is only set when there is genuinely a
           list to set. The read itself can (26 Dec 2026, the second scan):
           everything below goes by it, and without it the save went on and
           lost a changed address without a word. A missing record is still
           reported by the update below. */
        let previous = null;
        try {
            previous = await rooms.findOne({ id: body.id });
        } catch (e) {
            console.error(`rooms: could not read maze:${body.id} before saving`, e);
            return json(503, { error: "The maze couldn't be saved just now. Try again in a moment." });
        }

        /* SOMEBODY ELSE SAVED IT FIRST. Two admins with the same maze open
           used to be last-save-wins: the second Save wrote the whole record
           from a copy read before the first, and the first admin's work
           vanished without a word to either of them. The form now says
           which version it started from; if the stored one has moved on,
           the save is refused and the form stays open with its edits.

           Furni scans write straight to the database without touching
           updatedAt, so a scan never trips this — the form avoids
           overwriting one by not sending furni it did not change. */
        if (isConverting(previous)) return json(409, { error: CONVERTING_NOW, conflict: true });
        if (base !== null && previous && stamp(previous.updatedAt) !== base) {
            // Unless it is this same save, landed already with its answer lost (_saved.js). Furni goes by its own version.
            const { updatedAt: _new, slugAt: _address, ...sent } = update;
            if (sent.collab === false && previous.collab == null && previous.status !== "collab") delete sent.collab;
            const mine = furniPatch ? null : await require("./_saved").alreadySaved(previous.article && typeof previous.article.body === "string" && previous.article.body
                ? { ...previous, article: cleanArticle(previous.article) } : previous, sent, { db, col: rooms, kind: "maze" });
            if (mine) return json(200, { ...mine, ...(previous.article ? { article: previous.article } : {}) });
            return json(409, { error: CONFLICT, conflict: true });
        }

        /* Its address, which follows a new name and keeps the old one as an
           alias (see _slugs.js). Only when the record exists: a PUT for a
           missing id is answered 404 below. */
        let retired = [];
        // The form's copy of the address's own version (see addressMoved).
        const sentSlugAt = Object.prototype.hasOwnProperty.call(update, "slugAt") ? stamp(update.slugAt) : null;
        delete update.slugAt;
        if (previous) {
            retired = await loadRetired(db, "maze");
            const slugProblem = settleSlug(await rooms.find({}, { projection: SLUG_FIELDS }).toArray(), "maze", previous, update, retired);
            if (slugProblem) return json(400, { error: slugProblem });
            if (addressMoved(previous, update)) {
                if (base !== null && sentSlugAt !== null && stamp(previous.slugAt) !== sentSlugAt) {
                    return json(409, { error: CONFLICT, conflict: true });
                }
                update.slugAt = new Date().toISOString();
            }
        } else {
            /* Not settled, so not stored: a body's own address fields are
               only ever the form echoing the record back, and written raw
               they would bypass every check settleSlug makes. */
            delete update.slug;
            delete update.slugAliases;
            delete update.slugManual;
            delete update._slugAuto;
        }

        if (furniPatch) return saveWithFurni(rooms, body.id, base, previous, update, furniPatch, retired);

        // The version condition is in the filter too, so two saves racing
        // between the read above and this write cannot both pass.
        const result = await rooms.findOneAndUpdate(
            saveFilter(body.id, base),
            { $set: fieldsToSet(previous, update, null) },
            { returnDocument: "after", projection: { _id: 0 } }
        );
        if (!result) {
            const held = await rooms.findOne({ id: body.id }, { projection: { _id: 0, [CONVERTING]: 1 } });
            if (isConverting(held)) return json(409, { error: CONVERTING_NOW, conflict: true });
            if (base !== null && await rooms.findOne({ id: body.id }, { projection: { _id: 1 } })) {
                return json(409, { error: CONFLICT, conflict: true });
            }
            return json(404, { error: "Room not found" });
        }
        return json(200, (await recheckSlug(rooms, "maze", body.id, retired)) || result);
    }

    if (event.httpMethod === "DELETE") {
        const id = (event.queryStringParameters || {}).id;
        // A string: an object would be a query operator in the filter.
        if (!id || typeof id !== "string") return json(400, { error: "Missing room id" });
        /* ITS ADDRESSES STAY RESERVED. Deleting a maze used to free its
           address, its old addresses and its id on the spot, and the next
           maze given the same name took them — so every link somebody had
           shared to the deleted maze opened a different one, with nothing
           to say so. They are written to retired_addresses first (see
           _slugs.js): nothing is ever given them again, and share.js
           answers them 410 Gone.

           Retired BEFORE the delete: see retireAddresses for why that is
           the safe order. The address it is served at is worked out over
           the whole collection, as the API serves it. */
        const all = await rooms.find({}, { projection: SLUG_FIELDS }).toArray();
        const doomed = all.find(r => r && r.id === id);
        if (!doomed) return json(404, { error: "Room not found" });
        // Not while convert.js is moving it: its addresses are about to forward, not to be retired.
        if (isConverting(await rooms.findOne({ id }, { projection: { _id: 0, [CONVERTING]: 1 } }))) {
            return json(409, { error: "This maze is being converted just now, so it wasn't deleted. Reload /warren in a moment.", conflict: true });
        }
        const retired = await loadRetired(db, "maze");
        await retireAddresses(db, "maze", doomed, assignSlugs(all, "maze", retired).get(id));
        const result = await rooms.deleteOne({ id });
        if (result.deletedCount === 0) return json(404, { error: "Room not found" });
        await clearDeadEndFlag(db, "maze", id);
        await uncreditRecord(db, "mazes", id);
        // Guides and articles linking it let go (13 Dec 2026, the bug scan): see _record-links.js.
        await unlinkDeleted(db, "maze", id);
        return json(200, { deleted: id });
    }

    return json(405, { error: "Method not allowed" });
}

/* A write that fails at the database — a slow or unreachable cluster, a
   lost connection mid-save — used to throw straight out of the handler,
   which Netlify answers with a bare 502 and an HTML body the admin page
   cannot read, or with Lambda's own error JSON and its stack trace. Caught
   once here, so every route answers with something the form can show. */
exports.handler = async (event) => {
    let res;
    try {
        res = await handle(event);
    } catch (e) {
        console.error("rooms: request failed", e);
        res = json(503, { error: "The archive couldn't be saved just now. Try again in a minute." });
    }
    /* Every write comes through here, so none can forget to say so: see
       _archive-memo.js. Before the answer goes back, so the save's own reload
       cannot read the copy from before it. A database that can't be reached
       is no reason to fail what has already been answered. */
    if (mayHaveWritten(event, res)) await getDb().then(db => archive.wrote(db)).catch(e => console.error("rooms: could not stamp the archive", e));
    return res;
};

/* Failures reported to /warren's Errors tab (28 Sept 2026): see
   withErrorReporting in _errors.js. Last, so it wraps the handler as finally
   defined above; what the handler answers is unchanged. */
exports.handler = require("./_errors").withErrorReporting("rooms", require("./_once").once("rooms", exports.handler));
