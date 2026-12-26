/* /.netlify/functions/events — CRUD API for events. Mirrors rooms.js. */
const { getDb, ensureUniqueIndex } = require("./_db");
const { isAuthorized, hasAccount, canWrite, refuseWrite, UNAUTHORIZED } = require("./_auth");
const { packRecords } = require("./_furni-payload");
const { cachedJson } = require("./_cache");
const { SECURITY_HEADERS } = require("./_headers");
const { describe: describeChanges, changedFields, keepPastDay, canon } = require("./_changes");
const { checkRecord } = require("./_url");
const { cleanArticle } = require("./article");
const { assignSlugs, settleSlug, idFor, recheckSlug, loadRetired, retireAddresses, PROJECTION: SLUG_FIELDS } = require("./_slugs");
const { archiveMemo, mayHaveWritten, copies } = require("./_archive-memo");
const { FIELD: CONVERTING, notConverting, isConverting } = require("./_converting");
const { unlinkDeleted } = require("./_record-links");
const { FIELD: HIDDEN, isHidden } = require("./_hidden");
const { blockersOf } = require("./convert")._test;

const archive = archiveMemo("events", "event");

const json = (statusCode, data) => ({
    statusCode,
    headers: SECURITY_HEADERS,
    body: JSON.stringify(data)
});

// The admin form's fixed lists for an event (js/admin.js), held to here as
// well — see the same table in rooms.js for why.
const CHOICES = {
    status: ["upcoming", "past", "archive"],
    hotel: ["", "ALL", "COM", "ES", "BR"],
    ecSeason: ["", "s1", "s2"]
};

/* SPOTLIGHT (30 Sept 2026, the owner's): an event on the landing page's
   spotlight. The fields and their checks (checkSpotlight) moved to
   _spotlight.js on 2 Nov 2026, unchanged, when articles could be
   spotlighted too (articles.js reads the same ones). */
const { checkSpotlight, SPOTLIGHT_FIELDS, SPOTLIGHT_INSTANT } = require("./_spotlight");
/* What a new event may be made of (4 Dec 2026, the owner's, from the bug
   scan): every field submitForm in js/admin.js sends for one, plus slug,
   slugAliases and slugManual, which settleSlug writes before the insert.
   createdAt and id are added after; anything else in a create's body is
   dropped. A new field in the Warren's event form must be added here too, or
   a new event saves without it (an edit, the PUT, still takes it). */
const NEW_EVENT_FIELDS = [
    "title", "host", "date", "endDate", "status", "hotel", "ecSeason", "tags",
    "thumb", "spotlightImage", "description", "details", "linksReferences", "article",
    "gallery", "relatedImages", "entrance", "finish",
    ...SPOTLIGHT_FIELDS,
    "slug", "slugAliases", "slugManual"
];
// The landing page's custom spotlights join the order (29 Nov 2026): see THE SPOTLIGHT'S ORDER.
const GUIDE_PREFIX = "guide:";       // a guide's place in the spotlight order (12 Dec 2026)
const ARTICLE_PREFIX = "article:";   // an article's place in the spotlight order (4 Dec 2026)
const { ORDER_PREFIX: SPOT_PREFIX, MAX_CUSTOM_SPOTLIGHTS, storedList: storedSpotlights, orderSpotlights, sitePicture } = require("./_custom-spotlights");
/* An event's spotlight picture is the site's own too (18 Dec 2026, the bug
   scan), refused in a custom spotlight's words (_custom-spotlights.js). One
   stored before this may be sent back unchanged, so the event still saves. */
const OUTSIDE_PICTURE = "The picture has to be uploaded: a picture from another website can't be shown on the landing page. Save it to your computer, then drop it on the box below the address, or click the box to choose it.";
const outsidePicture = (sent, was) => typeof sent === "string" && !!sent && sent !== was && !sitePicture(sent);

/* THE EVENT'S OWN START AND END (26 Oct 2026, the bug scan), held to what
   the spotlight's are: an instant with its zone, or "". They were stored as
   sent, and since b35dcff3 the header ticket counts a multi-day event down
   to its end ("Ends in 3 days"), event-entries.js opens and shuts a picked
   event's entries on them, and js/event-status.js reads them on every page
   — a zoneless "2026-10-03T08:00" was read in each visitor's own zone, and
   an end before the start quietly became a three-hour event. The /warren
   form always sends "…T08:00:00Z" or "" (and checks the order itself; see
   dateFault in js/admin.js), which passes untouched: the value is checked,
   never rewritten, so a save does not read as a changed date. */
function checkDates(body) {
    for (const k of ["date", "endDate"]) {
        if (!Object.prototype.hasOwnProperty.call(body, k)) continue;
        const v = body[k];
        if (v === null || v === "") { body[k] = ""; continue; }
        if (typeof v !== "string" || !SPOTLIGHT_INSTANT.test(v) || isNaN(Date.parse(v))) {
            return k === "date" ? "The event's start isn't a date the site can read." : "The event's end isn't a date the site can read.";
        }
    }
    return "";
}
// End after start, given both as stored or about to be ("" for none).
const endsBeforeStart = (date, endDate) => typeof date === "string" && typeof endDate === "string" &&
    !!date && !!endDate && Date.parse(endDate) <= Date.parse(date);
const END_BEFORE_START = "The event's end must be after its start.";

/* The list and picture fields held to their shapes, and the two short
   lines every page prints held to a ceiling (10 Oct 2026) — rooms.js's
   checkShapes, which this route never had. An event carries the same
   gallery, related rooms, bookends and tags a maze does (the share
   function and js/home.js read them alike), and a title or host line of
   any length went into the public payload. Far above any real one (the
   longest stored title is 38 characters, the longest host line 36). */
const TITLE_MAX = 200;
const HOST_MAX = 500;
function checkShapes(body) {
    for (const field of ["tags", "gallery", "relatedImages"]) {
        const v = body[field];
        if (v !== undefined && v !== null && !Array.isArray(v)) return `"${field}" must be a list`;
    }
    for (const field of ["entrance", "finish"]) {
        const v = body[field];
        if (v !== undefined && v !== null && (typeof v !== "object" || Array.isArray(v))) return `"${field}" must be a picture or nothing`;
    }
    if (typeof body.title === "string" && body.title.length > TITLE_MAX) return `A title is at most ${TITLE_MAX} characters`;
    if (typeof body.host === "string" && body.host.length > HOST_MAX) return `The host line is at most ${HOST_MAX} characters`;
    return null;
}

// The edit-conflict check, as in rooms.js — see the notes there.
function stamp(v) {
    if (v instanceof Date) return isNaN(v.getTime()) ? "" : v.toISOString();
    return v ? String(v) : "";
}

function versionFilter(id, base) {
    if (base === null) return { id };
    if (!base) return { id, updatedAt: { $in: [null, ""] } };
    const at = new Date(base);
    return { id, updatedAt: { $in: isNaN(at.getTime()) ? [base] : [base, at] } };
}

const CONFLICT = "Someone else saved this record since you opened it - reload it to see their changes.";
// An event being made a maze right now is not saved (13 Dec 2026) — see the same rule in rooms.js and _converting.js.
const CONVERTING_NOW = "This event is being converted just now, so nothing was saved. Reload /warren in a moment to see where it went.";

/* A deleted event takes its credits with it (30 Sept 2026) — rooms.js's
   uncreditRecord, for events[]: the id comes out of every contributor who
   lists it and their stored count is worked out again, each row written
   only if it is as it was read. Best-effort, after the delete. */
async function uncreditRecord(db, id) {
    try {
        const contributors = db.collection("contributors");
        const holders = await contributors.find({ events: id }, { projection: { _id: 0, id: 1 } }).toArray();
        for (const { id: cid } of holders) {
            for (let attempt = 0; attempt < 5; attempt++) {
                const row = await contributors.findOne({ id: cid }, { projection: { _id: 0 } });
                if (!row || !Array.isArray(row.events) || !row.events.includes(id)) break;
                const mazes = Array.isArray(row.mazes) ? row.mazes : [];
                const extra = Number.isInteger(row.extra) ? row.extra
                    : Math.max(0, (Number(row.count) || 0) - mazes.length - row.events.length);
                const events = row.events.filter(x => x !== id);
                const was = row.updatedAt == null ? null : row.updatedAt;
                const res = await contributors.updateOne(
                    { id: cid, updatedAt: was },
                    { $set: { events, extra, count: mazes.length + events.length + extra, updatedAt: new Date().toISOString() } }
                );
                if (res.matchedCount) break;
            }
        }
    } catch (e) {
        console.error(`events: could not take event ${id} off the contributors`, e);
    }
}

async function handle(event) {
    let db;
    try {
        db = await getDb();
    } catch (e) {
        // Detail to the log, not the public — see rooms.js.
        console.error("events: database connection failed", e);
        return json(503, { error: "Database connection failed" });
    }
    const events = db.collection("events");

    if (event.httpMethod === "GET") {
        // ?full=1 refused before the read, not after it (2 Oct 2026) — see
        // the same step in rooms.js.
        if ((event.queryStringParameters || {}).full === "1" && !(await hasAccount(event))) return UNAUTHORIZED;
        /* ?full=1 from the database, and the public form from the kept copy,
           given shallow copies to change (4 Nov 2026) — see rooms.js and
           _archive-memo.js. */
        let all, retired;
        try {
            if ((event.queryStringParameters || {}).full === "1") {
                all = await events.find({}, { projection: { _id: 0 } }).toArray();
                retired = await loadRetired(db, "event").catch(e => {
                    console.error("events: retired addresses unreadable", e);
                    return [];
                });
            } else {
                const kept = await archive.read(db);
                all = copies(kept.docs);
                retired = kept.retired;
            }
        } catch (e) {
            console.error("events: read failed", e);
            return json(503, { error: "The archive couldn't be read just now." });
        }
        // Every event's address — see the same step in rooms.js, retired
        // addresses and all.
        const slugs = assignSlugs(all, "event", retired);
        // Not convert.js's claim (13 Dec 2026) — see rooms.js.
        all.forEach(r => { r.slug = slugs.get(r.id) || r.id; delete r[CONVERTING]; });
        /* An article stored before article.js knew to drop comments
           (26 Oct 2026): WordPress's <!-- wp:… --> block markers and
           <!--more--> were kept as TEXT and every visitor read them (The
           Secrets of Glukko; Testing Facility A since February). Cleaned
           again here, on the way out, so no stored copy needs re-importing;
           only a body that shows the signs is touched, and the cleaner is
           idempotent, so a clean one would come out the same anyway. A
           re-save then stores the clean copy, since ?full=1 serves it too.

           Every stored article now, not only one showing those signs
           (27 Oct 2026). The cleaner is linear-time since the overnight scan
           and this only runs when the CDN misses, so the whole list costs a
           few milliseconds; in exchange, whatever the cleaner learns next
           reaches every stored copy without anyone knowing what to look
           for. */
        all.forEach(r => {
            if (r.article && typeof r.article.body === "string" && r.article.body) r.article = cleanArticle(r.article);
        });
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
        // which is the same event data at a fraction of the size, cached at
        // the edge. js/api.js unpacks it.
        const params = event.queryStringParameters || {};
        if (params.full === "1") {
            // A live account, not just a signed token — see rooms.js.
            if (!(await hasAccount(event))) return UNAUTHORIZED;
            // With the deleted events' addresses when asked (&retired=1,
            // 28 Sept 2026) — see the same step in rooms.js for why it is
            // asked for rather than always sent.
            if (params.retired === "1") return cachedJson(event, { records: all, retired }, { cache: false });
            return cachedJson(event, all, { cache: false });
        }
        // A hidden event is the Warren's alone (_hidden.js). After the addresses, which count it.
        all = all.filter(r => !isHidden(r));
        // spotlightAt too: the editor's version stamp (see PUT), nothing a page reads.
        all.forEach(r => { delete r.slugAliases; delete r.slugManual; delete r.slugAt; delete r.spotlightAt; });
        // Keyed at the edge on `full` alone, so a random parameter is not a
        // fresh read of the archive (2 Oct 2026) — see rooms.js.
        const res = cachedJson(event, await packRecords(all));
        res.headers = { ...res.headers, "Netlify-Vary": "query=full" };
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

    /* THE SPOTLIGHT'S ORDER (27 Oct 2026, the owner's), set from the
       Warren's Controls: a PUT of { spotlightOrder: [id, id, …] } and
       nothing else. Each event named gets its place (0, 1, …) as
       spotlightOrder; every other event loses any it had, so one unticked
       and ticked again later joins at the end rather than jumping back to
       an old place. The pages sort on it first (showSpotlight in
       js/welcome.js, wireSpotlight in js/home.js), then by start and title
       as before.

       Its own request, and the only way in: an event's ordinary save drops
       the field (below), because the form sends back the record it opened
       with, and an editor open across a reorder would put the old place
       back. Not an edit to the events either — updatedAt is left alone, so
       no open form is told someone else changed it, and _changes.js
       ignores the field. */
    /* CUSTOM SPOTLIGHTS IN THE ORDER (29 Nov 2026): the list may also name
       the Controls' own spotlights as "spot:<id>" (_custom-spotlights.js),
       ranked beside the events. Every one named gets its place in the WHOLE
       list, events and custom alike, so the pages' one sort interleaves
       them; theirs is kept on the item in the settings document. Both kinds
       are checked before either is written. An order with no "spot:" in it
       is exactly what it was before. */
    /* ARTICLES IN THE ORDER (4 Dec 2026, the owner's): "article:<id>" places
       an article the same way, kept as spotlightOrder on its record (an
       article's ordinary save never sends it, so it survives an edit), and
       every article not named loses any it had. Before this an article
       always followed the ordered slides. */
    /* ONE SPOTLIGHT ON OR OFF (17 Dec 2026, the owner's: "I need to be able
       to turn on/off any spotlight, not just manual spotlights", so one can be
       made ready and switched on at the go-ahead). A PUT of { spotlightSwitch:
       id, on } and nothing else, from Controls: an event's id, or
       "article:<id>" / "guide:<id>" as the order names them. Only the tick
       moves. An event's spotlightAt is stamped and an article's or guide's
       rev moved, as their own saves do, so an editor left open with the old
       tick is refused rather than putting it back. Custom spotlights switch
       through the settings, as before. */
    if (event.httpMethod === "PUT" && body && Object.prototype.hasOwnProperty.call(body, "spotlightSwitch")) {
        const id = body.spotlightSwitch;
        if (typeof id !== "string" || !id || id.length > 200 || typeof body.on !== "boolean" ||
            Object.keys(body).some(k => k !== "spotlightSwitch" && k !== "on") || id.startsWith(SPOT_PREFIX)) {
            return json(400, { error: "Say which spotlight, and on or off." });
        }
        const on = body.on;
        const kind = id.startsWith(ARTICLE_PREFIX) ? "article" : id.startsWith(GUIDE_PREFIX) ? "guide" : "event";
        if (kind === "event") {
            const spotlightAt = new Date().toISOString();
            /* `before`: the stamp it had (18 Dec 2026, the bug scan), so the
               Warren knows a form open on that version missed nothing else. */
            const was = await events.findOneAndUpdate({ id }, { $set: { spotlight: on, spotlightAt } },
                { returnDocument: "before", projection: { _id: 0, id: 1, spotlightAt: 1 } });
            const old = was && Object.prototype.hasOwnProperty.call(was, "value") ? was.value : was;
            if (!old) return json(404, { error: "That event has been deleted. Reload the Warren.", conflict: true });
            return json(200, { id, spotlight: on, spotlightAt, before: stamp(old.spotlightAt) });
        }
        const col = db.collection(kind === "article" ? "articles" : "guides");
        const own = id.slice((kind === "article" ? ARTICLE_PREFIX : GUIDE_PREFIX).length);
        const after = await col.findOneAndUpdate({ id: own }, { $set: { spotlight: on }, $inc: { rev: 1 } },
            { returnDocument: "after", projection: { _id: 0, rev: 1 } });
        const doc = after && Object.prototype.hasOwnProperty.call(after, "value") ? after.value : after;
        if (!doc) return json(404, { error: `That ${kind} has been deleted. Reload the Warren.`, conflict: true });
        return json(200, { id, spotlight: on, rev: doc.rev });
    }

    /* HIDDEN OR SHOWN (19 Dec 2026, the owner's; _hidden.js): a PUT of
       { eventHidden: id, hidden } and nothing else, from the event's row in
       the Warren. Only the flag moves: updatedAt is left alone, so it is no
       edit, and a form open on the event still saves. */
    if (event.httpMethod === "PUT" && body && Object.prototype.hasOwnProperty.call(body, "eventHidden")) {
        const id = body.eventHidden;
        if (typeof id !== "string" || !id || id.length > 200 || typeof body.hidden !== "boolean" ||
            Object.keys(body).some(k => k !== "eventHidden" && k !== "hidden")) {
            return json(400, { error: "Say which event, and hidden or shown." });
        }
        const res = await events.updateOne({ id }, body.hidden ? { $set: { [HIDDEN]: true } } : { $unset: { [HIDDEN]: "" } });
        if (!res.matchedCount) return json(404, { error: "That event has been deleted. Reload the Warren.", conflict: true });
        return json(200, { id, hidden: body.hidden });
    }

    if (event.httpMethod === "PUT" && body && Array.isArray(body.spotlightOrder)) {
        const ids = body.spotlightOrder;
        if (ids.length > 100 + MAX_CUSTOM_SPOTLIGHTS || !ids.every(id => typeof id === "string" && id) || new Set(ids).size !== ids.length) {
            return json(400, { error: "The spotlight order should be a list of different event ids." });
        }
        const isCustom = id => id.startsWith(SPOT_PREFIX);
        const isArticle = id => id.startsWith(ARTICLE_PREFIX);
        const isGuide = id => id.startsWith(GUIDE_PREFIX);
        const eventIds = ids.filter(id => !isCustom(id) && !isArticle(id) && !isGuide(id));
        // Guides as articles are (12 Dec 2026, the owner's: a guide can be spotlighted now).
        const guidePlaces = new Map();
        ids.forEach((id, i) => { if (isGuide(id)) guidePlaces.set(id.slice(GUIDE_PREFIX.length), i); });
        if (guidePlaces.size > 50) return json(400, { error: "The spotlight order should be a list of different event ids." });
        const articlePlaces = new Map();
        ids.forEach((id, i) => { if (isArticle(id)) articlePlaces.set(id.slice(ARTICLE_PREFIX.length), i); });
        if (articlePlaces.size > 50) return json(400, { error: "The spotlight order should be a list of different event ids." });
        const customPlaces = new Map();
        ids.forEach((id, i) => { if (isCustom(id)) customPlaces.set(id.slice(SPOT_PREFIX.length), i); });
        if (eventIds.length > 50) return json(400, { error: "The spotlight order should be a list of different event ids." });
        const found = await events.find({ id: { $in: eventIds } }, { projection: { _id: 0, id: 1 } }).toArray();
        if (found.length !== eventIds.length) {
            return json(409, { error: "One of those events has been deleted since the list was loaded. Reload the Warren and try again.", conflict: true });
        }
        const articleCol = db.collection("articles");
        const articleIds = [...articlePlaces.keys()];
        if (articleIds.length) {
            const foundArticles = await articleCol.find({ id: { $in: articleIds } }, { projection: { _id: 0, id: 1 } }).toArray();
            if (foundArticles.length !== articleIds.length) {
                return json(409, { error: "One of those articles has been deleted since the list was loaded. Reload the Warren and try again.", conflict: true });
            }
        }
        const guideCol = db.collection("guides");
        const guideIds = [...guidePlaces.keys()];
        if (guideIds.length) {
            const foundGuides = await guideCol.find({ id: { $in: guideIds } }, { projection: { _id: 0, id: 1 } }).toArray();
            if (foundGuides.length !== guideIds.length) {
                return json(409, { error: "One of those guides has been deleted since the list was loaded. Reload the Warren and try again.", conflict: true });
            }
        }
        const settings = db.collection("settings");
        const stored = storedSpotlights(await settings.findOne({ _id: "site" }, { projection: { spotlights: 1 } }));
        const known = new Set(stored.map(s => s.id));
        if ([...customPlaces.keys()].some(id => !known.has(id))) {
            return json(409, { error: "One of those custom spotlights has been deleted since the list was loaded. Reload the Warren and try again.", conflict: true });
        }
        if (eventIds.length) {
            await events.bulkWrite(ids.map((id, i) => isCustom(id) || isArticle(id) || isGuide(id) ? null : ({ updateOne: { filter: { id }, update: { $set: { spotlightOrder: i } } } })).filter(Boolean));
        }
        await events.updateMany({ id: { $nin: eventIds }, spotlightOrder: { $exists: true } }, { $unset: { spotlightOrder: "" } });
        // The articles, the same (no rev or updatedAt change: a place is not an edit).
        if (articleIds.length) {
            await articleCol.bulkWrite(articleIds.map(id => ({ updateOne: { filter: { id }, update: { $set: { spotlightOrder: articlePlaces.get(id) } } } })));
        }
        await articleCol.updateMany({ id: { $nin: articleIds }, spotlightOrder: { $exists: true } }, { $unset: { spotlightOrder: "" } });
        if (guideIds.length) {
            await guideCol.bulkWrite(guideIds.map(id => ({ updateOne: { filter: { id }, update: { $set: { spotlightOrder: guidePlaces.get(id) } } } })));
        }
        await guideCol.updateMany({ id: { $nin: guideIds }, spotlightOrder: { $exists: true } }, { $unset: { spotlightOrder: "" } });
        // Every custom one placed or unplaced, as the events are just above
        // (and the settings left alone when there is nothing to change).
        if (customPlaces.size || stored.some(s => Number.isInteger(s.spotlightOrder))) {
            const done = await orderSpotlights(settings, customPlaces);
            if (done && done.error) return json(done.status || 409, { error: done.error, conflict: true });
        }
        return json(200, { spotlightOrder: ids });
    }

    if (event.httpMethod === "POST" || event.httpMethod === "PUT") {
        if (!body || typeof body !== "object" || Array.isArray(body)) {
            return json(400, { error: "Invalid request body" });
        }
        /* "live" is a status the pages work out from the dates (see
           js/event-status.js), never one that is stored — but the /warren
           form fills its status field by the same rule, so an event saved
           while it was running arrived as "live" and was refused. That was
           every edit to the launch event from 08:00 on launch day. Stored
           as "upcoming", which is what the dates then override anyway. */
        if (body.status === "live") body.status = "upcoming";
        /* The title trimmed and, on an edit that carries one, held to what
           a create is (30 Sept 2026) — rooms.js does both for a maze's
           name. A pasted trailing space went into the row heading, the
           sort and the share title; a blank one emptied all three. */
        if (typeof body.title === "string") body.title = body.title.trim();
        if (event.httpMethod === "PUT" && Object.prototype.hasOwnProperty.call(body, "title") &&
            (typeof body.title !== "string" || !body.title)) {
            return json(400, { error: "An event needs at least a title" });
        }
        const problem = checkShapes(body) || checkRecord(body, CHOICES);
        if (problem) return json(400, { error: problem });
        const spotProblem = checkSpotlight(body);
        if (spotProblem) return json(400, { error: spotProblem });
        // See checkDates. A PUT sending one of the two meets the stored other below.
        const dateProblem = checkDates(body);
        if (dateProblem) return json(400, { error: dateProblem });
        if (event.httpMethod === "POST" && endsBeforeStart(body.date, body.endDate)) return json(400, { error: END_BEFORE_START });
        if (event.httpMethod === "POST" && outsidePicture(body.spotlightImage, "")) return json(400, { error: OUTSIDE_PICTURE });
        /* The stored article is set as innerHTML in every visitor's event
           modal, so it is sanitised HERE, on the way in, and not only where
           article.js fetched it — see cleanArticle for why that was not
           enough. A falsy article is the form clearing it, and is kept. */
        if (body.article) body.article = cleanArticle(body.article);
    }

    if (event.httpMethod === "POST") {
        // A string, because the address is made from it with string methods.
        if (!body.title || typeof body.title !== "string") return json(400, { error: "An event needs at least a title" });

        /* Not the body as sent — see the same step in rooms.js. An event has
           no furni editor (the /warren form offers it on mazes only), so a
           patch is dropped here as the PUT below drops it, rather than
           stored as a field of its own. */
        delete body.furniPatch;
        delete body.furniRev;
        delete body.changes;
        delete body.pastChanges;
        delete body.updatedAt;
        delete body._baseUpdatedAt;
        // The server's, as on an edit (see spotlightAt under PUT).
        delete body.spotlightAt;
        // Set only by the order's own request (THE SPOTLIGHT'S ORDER).
        delete body.spotlightOrder;
        // The id is the server's to choose; one sent with the body skipped
        // the address clash check for that record. See rooms.js.
        delete body.id;

        await ensureUniqueIndex(events, "id");

        const everyEvent = () => events.find({}, { projection: SLUG_FIELDS }).toArray();
        // A deleted event's addresses stay its own — see _slugs.js.
        const retired = await loadRetired(db, "event");
        const slugProblem = settleSlug(await everyEvent(), "event", null, body, retired);
        if (slugProblem) return json(400, { error: slugProblem });
        // Only the fields a new event is made of (4 Dec 2026, the owner's, from the bug scan): see NEW_EVENT_FIELDS.
        const fresh = {};
        for (const f of NEW_EVENT_FIELDS) if (Object.prototype.hasOwnProperty.call(body, f) && body[f] !== undefined) fresh[f] = body[f];

        // Attempt-and-retry-on-collision rather than check-then-insert —
        // see the identical comment in rooms.js for why (a findOne() check
        // beforehand can't stop two near-simultaneous requests both seeing
        // "id free" before either insert lands).
        // When this entered the archive, as against when the event itself
        // is scheduled for — see the same field in rooms.js for why the two
        // have to be told apart.
        const createdAt = new Date().toISOString();
        // The settled address, or the nearest free thing — see rooms.js.
        let id = idFor(await everyEvent(), "event", body.slug, retired);
        for (let attempt = 0; ; attempt++) {
            // The server's timestamp wins, as in rooms.js.
            const item = { ...fresh, createdAt, id };
            try {
                await events.insertOne(item);
                const { _id, ...clean } = item;
                // The same address settled twice at once — see rooms.js.
                return json(201, (await recheckSlug(events, "event", id, retired)) || clean);
            } catch (e) {
                if (e.code === 11000 && attempt < 50) {
                    id = idFor(await everyEvent(), "event", body.slug, retired);
                    continue;
                }
                throw e;
            }
        }
    }

    if (event.httpMethod === "PUT") {
        // A string, not merely truthy — an object would be a query operator
        // in the filter below. See the same check in rooms.js.
        if (!body.id || typeof body.id !== "string") return json(400, { error: "Missing event id" });
        // createdAt is set once, on insert — never by an edit.
        const { _id, createdAt: _ignored, ...update } = body;
        // Never a client-sent change list — see the same line in rooms.js.
        delete update.changes;
        delete update.pastChanges;
        /* Nor furni in any form. rooms.js takes furni only as a patch it
           merges under furniRev; this route never had that step, so a body
           carrying furniPatch stored it as a field of its own, and a whole
           `furni` or a furniRev went in raw. Events carry no furni (the
           /warren editor is mazes only), so all three are simply dropped. */
        delete update.furniPatch;
        delete update.furni;
        delete update.furniRev;
        // The version the editor started from; never stored. See rooms.js.
        const hasBase = Object.prototype.hasOwnProperty.call(update, "_baseUpdatedAt");
        const base = hasBase ? stamp(update._baseUpdatedAt) : null;
        delete update._baseUpdatedAt;
        // convert.js's claim: server-owned (see _converting.js).
        delete update[CONVERTING];
        // Nor is hidden the form's: its copy may be from before the button was pressed (see HIDDEN OR SHOWN).
        delete update[HIDDEN];
        // When this last changed — server-stamped, and after the spread so a
        // stale value in the body cannot wind the clock back. See the same
        // field in rooms.js.
        update.updatedAt = new Date().toISOString();

        // What changed, on the same terms as rooms.js — see the long note
        // there. Read before the write because the write is what destroys the
        // answer, and unable to fail the save.
        let previous = null;
        let readFailed = false;
        try {
            previous = await events.findOne({ id: body.id });
        } catch (e) { readFailed = true; }
        /* An event that is not there is 404 (scan 18 Nov evening). The save
           went on to read previous.article, threw, and answered "couldn't be
           saved, try again" (503) with a row in Errors every time. */
        if (!previous) {
            return readFailed
                ? json(503, { error: "The event couldn't be saved just now. Try again in a moment." })
                : json(404, { error: "Event not found" });
        }

        if (isConverting(previous)) return json(409, { error: CONVERTING_NOW, conflict: true });
        // Somebody else saved it since the form opened — refused rather
        // than written over. See the same check in rooms.js.
        if (base !== null && previous && stamp(previous.updatedAt) !== base) {
            // Unless it is this same save, landed already with its answer lost (_saved.js).
            const { updatedAt: _new, slugAt: _address, spotlightAt: _spot, spotlightOrder: _place, ...sent } = update;
            const mine = await require("./_saved").alreadySaved(previous.article && typeof previous.article.body === "string" && previous.article.body
                ? { ...previous, article: cleanArticle(previous.article) } : previous, sent, { db, col: events, kind: "event" });
            if (mine) return json(200, { ...mine, ...(previous.article ? { article: previous.article } : {}) });
            return json(409, { error: CONFLICT, conflict: true });
        }

        if (outsidePicture(update.spotlightImage, previous.spotlightImage)) return json(400, { error: OUTSIDE_PICTURE });

        /* The spotlight's end after its start as it will be STORED (30 Sept
           2026): checkSpotlight can only compare the two when a body sends
           both, and a body sending one met the stored other unchecked. */
        if (previous) {
            const has = k => Object.prototype.hasOwnProperty.call(update, k);
            const from = has("spotlightFrom") ? update.spotlightFrom : previous.spotlightFrom;
            const until = has("spotlightUntil") ? update.spotlightUntil : previous.spotlightUntil;
            if ((has("spotlightFrom") || has("spotlightUntil")) && typeof from === "string" && typeof until === "string" &&
                from && until && until <= from) {
                return json(400, { error: "The spotlight's end must be after its start." });
            }
            // The event's own start and end, on the same terms (26 Oct 2026; see checkDates).
            const hasDate = has("date"), hasEnd = has("endDate");
            if ((hasDate || hasEnd) && endsBeforeStart(hasDate ? update.date : previous.date, hasEnd ? update.endDate : previous.endDate)) {
                return json(400, { error: END_BEFORE_START });
            }
        }

        /* The spotlight's own version (30 Sept 2026). A save that moves
           only the spotlight leaves updatedAt alone — _changes.js ignores
           the five fields so What's New does not call it an edit — and so
           the check above could not see it: an editor opened before someone
           unticked the spotlight saved its stale tick straight back over
           it. spotlightAt is stamped whenever a spotlight field actually
           changes, reaches the /warren form in the record (submitForm sends
           it back through `...existing`), and an editor's save carrying
           spotlight values that differ from the stored ones is refused when
           its copy of the stamp is not the stored one. Server-owned: a
           client never sets it. */
        const sentSpotlightAt = stamp(update.spotlightAt);
        delete update.spotlightAt;
        // The form's copy of the place, possibly stale: see THE SPOTLIGHT'S ORDER.
        delete update.spotlightOrder;
        if (previous) {
            // An unset tick is an untick: an event from before the spotlight
            // is not "changed" by its first save writing spotlight: false.
            const norm = (k, v) => k === "spotlight" ? String(v === true) : canon(v);
            const spotMoved = SPOTLIGHT_FIELDS.concat("spotlightImage").some(k => Object.prototype.hasOwnProperty.call(update, k) &&
                norm(k, previous[k]) !== norm(k, update[k]));
            if (spotMoved) {
                if (base !== null && stamp(previous.spotlightAt) !== sentSpotlightAt) {
                    return json(409, { error: CONFLICT, conflict: true });
                }
                update.spotlightAt = new Date().toISOString();
            }
        }

        // Its address — see the same step in rooms.js.
        let retired = [];
        // Its own version, as rooms.js keeps it (THE ADDRESS'S OWN VERSION there).
        const sentSlugAt = Object.prototype.hasOwnProperty.call(update, "slugAt") ? stamp(update.slugAt) : null;
        delete update.slugAt;
        if (previous) {
            retired = await loadRetired(db, "event");
            const slugProblem = settleSlug(await events.find({}, { projection: SLUG_FIELDS }).toArray(), "event", previous, update, retired);
            if (slugProblem) return json(400, { error: slugProblem });
            const aliases = v => JSON.stringify(Array.isArray(v) ? v : []);
            const moved = String(previous.slug || "") !== String(update.slug || "")
                || Boolean(previous.slugManual) !== Boolean(update.slugManual)
                || aliases(previous.slugAliases) !== aliases(update.slugAliases);
            if (moved) {
                if (base !== null && sentSlugAt !== null && stamp(previous.slugAt) !== sentSlugAt) {
                    return json(409, { error: CONFLICT, conflict: true });
                }
                update.slugAt = new Date().toISOString();
            }
        } else {
            // Not settled, so not stored — see the same step in rooms.js.
            delete update.slug;
            delete update.slugAliases;
            delete update.slugManual;
            delete update._slugAuto;
        }

        // A save that changes nothing does not move updatedAt or the change
        // list — see the same block in rooms.js.
        // The save's article has been through cleanArticle; so must the stored one, or a date written the old way reads as a change.
        const cleanedBefore = previous.article && typeof previous.article.body === "string" && previous.article.body
            ? { ...previous, article: cleanArticle(previous.article) } : previous;
        const moved = changedFields(cleanedBefore, update);
        if (moved && moved.length === 0) {
            delete update.updatedAt;
            delete update.changes;
        } else {
            const changed = describeChanges(cleanedBefore, update);
            if (changed) update.changes = changed;
            // The day it replaces, kept as its own What's New entry.
            keepPastDay(previous, update);
        }

        const result = await events.findOneAndUpdate(
            { ...versionFilter(body.id, base), ...notConverting() },
            { $set: update },
            { returnDocument: "after", projection: { _id: 0 } }
        );
        if (!result) {
            const held = await events.findOne({ id: body.id }, { projection: { _id: 0, [CONVERTING]: 1 } });
            if (isConverting(held)) return json(409, { error: CONVERTING_NOW, conflict: true });
            if (base !== null && await events.findOne({ id: body.id }, { projection: { _id: 1 } })) {
                return json(409, { error: CONFLICT, conflict: true });
            }
            return json(404, { error: "Event not found" });
        }
        return json(200, (await recheckSlug(events, "event", body.id, retired)) || result);
    }

    if (event.httpMethod === "DELETE") {
        const id = (event.queryStringParameters || {}).id;
        // A string: an object would be a query operator in the filter.
        if (!id || typeof id !== "string") return json(400, { error: "Missing event id" });
        // Its addresses stay reserved, so a link to it answers 410 rather
        // than opening whichever event takes the name next — see rooms.js.
        const all = await events.find({}, { projection: SLUG_FIELDS }).toArray();
        const doomed = all.find(r => r && r.id === id);
        if (!doomed) return json(404, { error: "Event not found" });
        // Not while convert.js is moving it — see rooms.js.
        if (isConverting(await events.findOne({ id }, { projection: { _id: 0, [CONVERTING]: 1 } }))) {
            return json(409, { error: "This event is being converted just now, so it wasn't deleted. Reload /warren in a moment.", conflict: true });
        }
        /* Nor with entries, draws or entry settings, which would be left with no
           event (26 Dec 2026, the bug scan): the same list convert.js goes by. */
        let blockers;
        try {
            blockers = await blockersOf(db, "event", id);
        } catch (e) {
            // Not known is not none (26 Dec 2026, the second scan): it was deleted with its entries.
            console.error(`events: could not check event:${id} for entries`, e);
            return json(503, { error: "Couldn't check this event for entries just now, so nothing was deleted. Try again in a moment." });
        }
        if (blockers.length) return json(409, { error: `This event has ${blockers.join(", ")}, so it can't be deleted. Hide it instead.`, blockers });
        const retired = await loadRetired(db, "event");
        await retireAddresses(db, "event", doomed, assignSlugs(all, "event", retired).get(id));
        const result = await events.deleteOne({ id });
        if (result.deletedCount === 0) return json(404, { error: "Event not found" });
        // Its Missing Pieces flag goes with it — see clearDeadEndFlag in
        // rooms.js (30 Sept 2026). Best-effort: the event is gone either way.
        try {
            await db.collection("dead_ends").deleteOne({ key: `event:${id}` });
        } catch (e) {
            console.error(`events: could not clear the dead-end flag for event:${id}`, e);
        }
        // And its credits — see uncreditRecord (30 Sept 2026).
        await uncreditRecord(db, id);
        // Guides and articles linking it let go (13 Dec 2026) — see _record-links.js.
        await unlinkDeleted(db, "event", id);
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
        console.error("events: request failed", e);
        res = json(503, { error: "The archive couldn't be saved just now. Try again in a minute." });
    }
    // Every write comes through here — see the same step in rooms.js.
    if (mayHaveWritten(event, res)) await getDb().then(db => archive.wrote(db)).catch(e => console.error("events: could not stamp the archive", e));
    return res;
};

/* Failures reported to /warren's Errors tab (28 Sept 2026): see
   withErrorReporting in _errors.js. Last, so it wraps the handler as finally
   defined above; what the handler answers is unchanged. */
exports.handler = require("./_errors").withErrorReporting("events", require("./_once").once("events", exports.handler));
