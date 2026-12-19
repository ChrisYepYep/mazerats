/* /.netlify/functions/dead-ends — which records are marked as dead ends.

   See js/dead-ends.js for what a dead end is. Every one is marked by hand
   from /warren: which pieces of a record are wanted, and a line saying what
   exactly. Nothing is inferred — a record with no flag here is complete as
   far as the public site is concerned.

   One document per record, in `dead_ends`, keyed by "<type>:<id>":

     { key, type, recordId, pieces[], note, markedBy, markedAt, updatedAt }

   Kept apart from the rooms and events collections on purpose. A save from
   the maze form sends the whole record and $sets it (see rooms.js), so a
   flag living on the record would have to be threaded through every form
   that can save one, or be wiped by the first save that forgot it. Here it
   cannot be touched by anything but this file.

     GET                 public. Every flag, plus how many leads are waiting
                         on each record ("someone is on the trail"). Cached
                         at the edge like the archive itself.
     GET ?full=1         any signed-in admin account. The same, uncached, with
                         who marked what.
     PUT {type, id, pieces, note}
                         canWrite. Creates or replaces a record's flag. A flag
                         with no pieces is deleted rather than stored empty —
                         a note on its own asks for nothing a visitor can
                         answer. With _baseUpdatedAt (3 Oct 2026), refused
                         with a 409 if the flag has changed since.
     DELETE ?type=&id=   canWrite. The record is no longer a dead end. */
const { hiddenEvents } = require("./_hidden");
const { getDb, ensureUniqueIndex } = require("./_db");
const { hasAccount, canWrite, refuseWrite, usernameFromToken, UNAUTHORIZED, isAuthUnavailable, AUTH_UNAVAILABLE } = require("./_auth");
const { SECURITY_HEADERS } = require("./_headers");
const { cachedJson } = require("./_cache");
const DeadEnds = require("../../js/dead-ends.js");

const json = (statusCode, data) => ({
    statusCode,
    headers: { ...SECURITY_HEADERS, "Cache-Control": "no-store" },
    body: JSON.stringify(data)
});

const text = (v) => (typeof v === "string" ? v : "");

// The editor's version check (3 Oct 2026) — see the PUT below.
const CONFLICT = "This record's missing pieces changed since you opened it — a lead was accepted, or someone else saved it. It has been reloaded: check it and save again.";

// Which collection each kind of record lives in.
const COLLECTION_OF = { maze: "rooms", event: "events" };

/* A list of piece keys off the wire: strings only, known for this type of
   record only, each once. Anything else is dropped rather than refused — the
   admin form only ever offers real pieces, so something unknown here is a
   stale form after a piece was renamed, and dropping it is kinder than
   failing the whole save over it. */
function cleanPieces(type, list) {
    if (!Array.isArray(list)) return [];
    const out = [];
    for (const k of list) {
        if (typeof k === "string" && DeadEnds.isPiece(type, k) && out.indexOf(k) === -1) out.push(k);
    }
    return out;
}

// What a visitor may see of a flag: the ask, never who made it.
function publicFlag(f) {
    return {
        type: f.type,
        id: f.recordId,
        pieces: f.pieces || [],
        note: f.note || "",
        markedAt: f.markedAt || null
    };
}

exports.handler = async (event) => {
    let db;
    try {
        db = await getDb();
    } catch (e) {
        console.error("dead-ends: database connection failed", e);
        return json(503, { error: "The archive's database is not answering. Try again in a minute." });
    }
    const flags = db.collection("dead_ends");
    const q = event.queryStringParameters || {};

    try {
        if (event.httpMethod === "GET") {
            const full = q.full === "1";
            if (full && !(await hasAccount(event))) return UNAUTHORIZED;

            const [all, waiting] = await Promise.all([
                flags.find({}, { projection: { _id: 0 } }).toArray(),
                /* How many leads are still waiting on each record. Only the
                   count is public — a lead's words and pictures are private
                   until an admin has accepted them. */
                db.collection("dead_end_leads").aggregate([
                    // Not the ones about mazes the archive does not have yet:
                    // there is no record on the site for them to count against.
                    { $match: { status: "new", type: { $ne: "new" } } },
                    { $group: { _id: { type: "$type", id: "$recordId" }, n: { $sum: 1 } } }
                ]).toArray()
            ]);

            // Not a hidden event's, for visitors (_hidden.js).
            const away = full ? new Map() : await hiddenEvents(db);
            const out = (type, id) => type === "event" && away.has(id);
            const trail = waiting.map(w => ({ type: w._id.type, id: w._id.id, leads: w.n })).filter(w => !out(w.type, w.id));
            const data = {
                flags: full ? all.map(f => ({ ...publicFlag(f), markedBy: f.markedBy || null, updatedAt: f.updatedAt || null })) : all.map(publicFlag).filter(f => !out(f.type, f.id)),
                trail
            };
            // The admin copy is never cached: it is read straight after a save.
            // Keyed on `full` alone, so a random parameter is not a way
            // past the edge (2 Oct 2026; see `vary` in _cache.js).
            return cachedJson(event, data, { cache: !full, vary: "full" });
        }

        /* refuseWrite (30 Sept 2026): the same 401 for no account this
           worked out by hand, and an Albus account told it is atlas-only
           rather than that it is view-only. */
        if (!(await canWrite(event))) return await refuseWrite(event);

        if (event.httpMethod === "PUT") {
            let body;
            try {
                body = JSON.parse(event.body || "{}");
            } catch (e) {
                return json(400, { error: "Invalid request body" });
            }
            // "null" is valid JSON and not a body; body.type on it was a
            // TypeError and a bare 500 (28 Sept 2026).
            if (!body || typeof body !== "object") return json(400, { error: "Invalid request body" });

            const type = text(body.type);
            const recordId = text(body.id).trim();
            if (!Object.prototype.hasOwnProperty.call(COLLECTION_OF, type)) return json(400, { error: "type must be maze or event" });
            if (!recordId || recordId.length > 200) return json(400, { error: "Missing record id" });

            const note = text(body.note).trim();
            if (note.length > DeadEnds.NOTE_MAX) {
                return json(400, { error: `Keep the note under ${DeadEnds.NOTE_MAX} characters` });
            }
            const pieces = cleanPieces(type, body.pieces);

            // "Something else" means nothing without a line saying what.
            if (pieces.indexOf("other") !== -1 && !note) {
                return json(400, { error: "Say what \"something else\" is in the note" });
            }

            /* The record has to exist. A flag on an id that is not in the
               archive would sit on the public list pointing at nothing, and
               the Dead Ends page would have no name to show for it. */
            const exists = await db.collection(COLLECTION_OF[type])
                .countDocuments({ id: recordId }, { limit: 1 });
            if (!exists) return json(404, { error: "No such record in the archive" });

            const key = `${type}:${recordId}`;

            /* SOMEBODY ELSE CHANGED IT FIRST (3 Oct 2026). A save here
               replaces the whole flag, and the flag is not only written by
               this editor: accepting a lead takes the pieces it answered off
               it (dead-end-leads.js). An editor opened before that accept
               saved them straight back on. The editor now sends the
               updatedAt it was opened on as _baseUpdatedAt — null for a
               record that had no flag, "" for a flag with no stamp — and a
               flag that has moved on since is refused with a 409. Absent
               means a caller that does not take part, as in contributors.js. */
            const hasBase = Object.prototype.hasOwnProperty.call(body, "_baseUpdatedAt");
            const base = !hasBase ? undefined : body._baseUpdatedAt === null ? null : text(body._baseUpdatedAt);
            const atBase = base === undefined ? { key }
                : base === "" ? { key, updatedAt: { $in: [null, ""] } }
                : { key, updatedAt: base };
            const conflict = () => json(409, { error: CONFLICT, conflict: true });

            // Nothing marked: that is no flag at all, whatever the note says.
            if (!pieces.length) {
                if (base === null) {
                    if (await flags.findOne({ key }, { projection: { _id: 1 } })) return conflict();
                    return json(200, { key, cleared: true });
                }
                const gone = await flags.deleteOne(atBase);
                if (!gone.deletedCount && base !== undefined && await flags.findOne({ key }, { projection: { _id: 1 } })) return conflict();
                return json(200, { key, cleared: true });
            }

            await ensureUniqueIndex(flags, "key");
            const now = new Date().toISOString();
            /* With a base: a record that had no flag may only gain one if it
               still has none (the insert below meets the unique index on
               `key` otherwise), and an existing flag is only written while
               its updatedAt is still the one the editor read. */
            if (base === null && await flags.findOne({ key }, { projection: { _id: 1 } })) return conflict();
            const filter = base === null ? { key, markedAt: { $exists: false } } : atBase;
            let written;
            try {
                written = await flags.updateOne(
                    filter,
                    {
                        $set: { key, type, recordId, pieces, note, updatedAt: now, updatedBy: usernameFromToken(event) },
                        // From the first version of this, which also stored the
                        // page's guesses an admin had dismissed. Nothing reads it.
                        $unset: { dismissed: "" },
                        /* markedAt is when it first became a dead end, and stays
                           put through later edits — "on the list since" should
                           not reset every time somebody fixes a typo in the note. */
                        $setOnInsert: { markedAt: now, markedBy: usernameFromToken(event) }
                    },
                    // An existing flag the editor read is never re-created:
                    // if it went (its last piece answered), that is a 409.
                    { upsert: base === undefined || base === null }
                );
            } catch (e) {
                // A flag created by somebody else between the check and the
                // insert: the unique index on `key` refuses the second one.
                if (base === null && e && e.code === 11000) return conflict();
                throw e;
            }
            if (base !== undefined && base !== null && !written.matchedCount) return conflict();
            const saved = await flags.findOne({ key }, { projection: { _id: 0 } });
            return json(200, { ...publicFlag(saved), markedBy: saved.markedBy || null, updatedAt: saved.updatedAt });
        }

        if (event.httpMethod === "DELETE") {
            const type = text(q.type);
            const recordId = text(q.id).trim();
            if (!Object.prototype.hasOwnProperty.call(COLLECTION_OF, type) || !recordId) return json(400, { error: "Missing type or id" });
            const result = await flags.deleteOne({ key: `${type}:${recordId}` });
            return json(200, { cleared: result.deletedCount > 0 });
        }

        return json(405, { error: "Method not allowed" });
    } catch (e) {
        if (isAuthUnavailable(e)) return AUTH_UNAVAILABLE;
        console.error("dead-ends: request failed", e);
        return json(500, { error: "Something went wrong reading the dead ends." });
    }
};

/* The account checks above (hasAccount, canWrite and the rest) throw when
   the database cannot say who is asking, rather than answering "nobody" —
   answering nobody signed admins out over a blip (see _auth.js). Caught
   here, so that moment is a readable "try again" instead of the platform's
   own error page and stack trace. Anything else still fails as it did. */
const handleRequest = exports.handler;
exports.handler = async (event) => {
    try {
        return await handleRequest(event);
    } catch (e) {
        if (isAuthUnavailable(e)) return AUTH_UNAVAILABLE;
        throw e;
    }
};

/* Failures reported to /warren's Errors tab (28 Sept 2026): see
   withErrorReporting in _errors.js. Last, so it wraps the handler as finally
   defined above; what the handler answers is unchanged. */
exports.handler = require("./_errors").withErrorReporting("dead-ends", exports.handler);
