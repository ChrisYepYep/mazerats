/* ===========================================================
   Maze Rats — a maze made an event, or an event a maze  (12 Dec 2026,
   the owner's; the Convert button on a /warren row, js/admin-convert.js)

   A MOVE, not a copy: the record leaves `rooms` and enters `events` (or the
   reverse) with its pictures, words, links, tags and What's New history
   (createdAt, updatedAt, changes, pastChanges: it keeps its own day there).
   What the other kind has no field for is put aside in `converted_stash`,
   keyed by where the record now is, and given back if it is ever converted
   back (a maze's furni, difficulty and opening date; an event's dates,
   spotlight and attached article). The box asks for what the new kind needs.

   ITS OLD ADDRESSES FORWARD. Each address the record answered to (its
   current one, old ones, and its id) is retired in its old kind, so no new
   record is ever given it, and written to `moved_addresses` ({ kind, slug,
   toKind, toId }), which share.js reads before it would answer 410: every
   link anybody shared to /maze/<it> is a 301 to /event/<it>. Converted back,
   the record takes back the addresses it had there, as old ones (aliases).

   WHAT REFERS TO IT FOLLOWS: What's New's rows (overrides, notes, Discord
   rows), Recently added's pins/hidden/shown, the weekly picks, contributor
   credits, Missing Pieces flags and leads, and articles' maze/event links.
   Left alone: players' walked/saved/favourite mazes (kept, so they come
   back with a maze converted back, which keeps its id where it can), the
   daily games' past deals, and the Hallway's map.

   An event with entries, albums, prize draws or a prize is refused as a
   maze, with what is in the way (the owner's call): GET ?from=event&id=
   says so before the box is filled in.

   GET  ?from=maze|event&id=   { blockers: [..], kept: {..}, record }
   POST { from, id, base, fields }   -> { to, record, moved: [addresses], refs: {..} }
   =========================================================== */
"use strict";
const { isHidden } = require("./_hidden");
const { getDb, ensureUniqueIndex } = require("./_db");
const { isAuthorized, hasAccount, canWrite, refuseWrite, UNAUTHORIZED, isAuthUnavailable, AUTH_UNAVAILABLE } = require("./_auth");
const { SECURITY_HEADERS } = require("./_headers");
const { checkRecord } = require("./_url");
const { assignSlugs, settleSlug, idFor, loadRetired, retireAddresses, PROJECTION: SLUG_FIELDS } = require("./_slugs");
const { stampArchive } = require("./_archive-memo");
const { SPOTLIGHT_FIELDS, SPOTLIGHT_INSTANT } = require("./_spotlight");
const { FIELD: CLAIM, notConverting } = require("./_converting");

const json = (statusCode, data) => ({ statusCode, headers: { ...SECURITY_HEADERS, "Cache-Control": "no-store" }, body: JSON.stringify(data) });

const COLL = { maze: "rooms", event: "events" };
const OTHER = { maze: "event", event: "maze" };
const CREDIT = { maze: "mazes", event: "events" };
// What both kinds hold alike, copied as they are.
const COMMON = ["hotel", "tags", "thumb", "description", "details", "linksReferences",
    "gallery", "relatedImages", "entrance", "finish", "createdAt", "updatedAt", "changes", "pastChanges"];
// What only one kind has: put aside on the way out, given back on the way in.
const OWN = {
    maze: ["creator", "added", "status", "collab", "difficulty", "furni", "furniRev", "furniComplete"],
    event: ["host", "date", "endDate", "status", "ecSeason", "article", ...SPOTLIGHT_FIELDS, "spotlightImage", "spotlightOrder", "spotlightAt"]
};
const CHOICES = {
    maze: { difficulty: ["", "easy", "medium", "hard", "very-hard", "extreme", "impossible"], status: ["open", "closed", "unknown"], hotel: ["", "ALL", "COM", "ES", "BR"] },
    event: { status: ["upcoming", "past", "archive"], hotel: ["", "ALL", "COM", "ES", "BR"], ecSeason: ["", "s1", "s2"] }
};
const titleField = kind => kind === "maze" ? "name" : "title";
const MOVED = "moved_addresses";
const STASH = "converted_stash";

/* The fields the box sends for the new kind, checked; the rest of the new
   record comes from the old one and the stash. Returns { set } or { error }. */
function newFields(to, f, kept) {
    const s = v => (typeof v === "string" ? v.trim() : "");
    const out = {};
    const title = s(f.title);
    if (!title) return { error: to === "maze" ? "A maze needs a name." : "An event needs a title." };
    if (title.length > 200) return { error: "A title is at most 200 characters." };
    out[titleField(to)] = title;
    const who = s(f.who);
    if (who.length > 500) return { error: "The builder or host line is at most 500 characters." };
    if (to === "maze") {
        out.creator = who;
        const added = s(f.added);
        if (added && !/^\d{4}-\d{2}(-\d{2})?$/.test(added)) return { error: "The opening date isn't one the site can read." };
        out.added = added;
        out.status = s(f.status) || "unknown";
        out.difficulty = s(f.difficulty);
        out.collab = f.collab === true;
    } else {
        out.host = who;
        for (const k of ["date", "endDate"]) {
            const v = s(f[k]);
            if (v && (!SPOTLIGHT_INSTANT.test(v) || isNaN(Date.parse(v)))) return { error: k === "date" ? "The start isn't a date the site can read." : "The end isn't a date the site can read." };
            out[k] = v;
        }
        if (out.endDate && !out.date) return { error: "An event with an end needs a start as well." };
        if (out.date && out.endDate && Date.parse(out.endDate) <= Date.parse(out.date)) return { error: "The event's end must be after its start." };
        out.status = s(f.status) || "past";
        out.ecSeason = typeof kept.ecSeason === "string" ? kept.ecSeason : "";
    }
    const problem = checkRecord(out, CHOICES[to]);
    if (problem) return { error: problem };
    return { set: out };
}

// What would stop an event becoming a maze (the owner's call: refused, with the reason).
/* Throws when any of it can't be read (26 Dec 2026, the second scan): a failed
   count used to read as none, so an event with entries was moved, or deleted
   (events.js asks this too), and its entries were left with no event. */
async function blockersOf(db, from, id) {
    if (from !== "event") return [];
    const out = [];
    const count = (c, q) => db.collection(c).countDocuments(q);
    const [entries, albums, draws, prize, open, albumCfg, drafts] = await Promise.all([
        count("event_entries", { eventId: id }),
        count("event_entries", { eventId: id, album: { $exists: true } }),
        count("event_entry_draws", { eventId: id }),
        db.collection("event_entry_prizes").findOne({ _id: id }),
        db.collection("event_entries_config").findOne({ _id: "open", eventId: id }),
        db.collection("event_entries_config").findOne({ _id: "albums", events: id }),
        count("event_album_drafts", { "ev.id": id })
    ]);
    if (entries) out.push(`${entries} ${entries === 1 ? "entry" : "entries"}${albums ? ` (${albums} with albums)` : ""}`);
    if (draws) out.push(`${draws} prize ${draws === 1 ? "draw" : "draws"}`);
    if (prize && typeof prize.text === "string" && prize.text.trim()) out.push("a prize set for it");
    /* Its own entry times (16 Dec 2026, event-entries.js handleTimes) live on the
       same row, keyed by this id: moved, the schedule was lost without a word
       and its opening still woke open forms (nextOpening there). */
    if (prize && (prize.entryOpens || prize.entryCloses)) out.push("entry times set for it");
    if (open && open.mode === "event") out.push("Event Entries are open for it");
    if (albumCfg) out.push("its entries are set to be albums");
    if (drafts) out.push(`${drafts} album ${drafts === 1 ? "draft" : "drafts"} being made`);
    return out;
}

// Throws too: read as "nothing put aside", the move went on without its furni and then deleted them.
async function stashRow(db, kind, id) {
    return await db.collection(STASH).findOne({ _id: `${kind}:${id}` });
}
async function stashFor(db, kind, id) {
    const row = await stashRow(db, kind, id);
    return row && row.kept && typeof row.kept === "object" ? { ...row.kept } : {};
}

// Best-effort, each on its own: the record has moved either way.
async function moveRefs(db, from, oldId, to, newId) {
    const oldKey = `${from}:${oldId}`, newKey = `${to}:${newId}`;
    const did = {};
    const step = async (name, fn) => { try { did[name] = await fn(); } catch (e) { console.error(`convert: ${name}`, e); did[name] = "failed"; } };
    await step("whatsNew", async () => {
        const c = db.collection("whats_new");
        let n = 0;
        for (const row of await c.find({ $or: [{ target: oldKey }, { key: oldKey }] }).toArray()) {
            const set = {};
            if (row.target === oldKey) set.target = newKey;
            if (row.key === oldKey) set.key = newKey;
            if (row.id === "o:" + oldKey) set.id = "o:" + newKey;
            if (row.id === "d:" + oldKey) set.id = "d:" + newKey;
            if (set.id && await c.findOne({ id: set.id })) delete set.id;
            await c.updateOne({ _id: row._id }, { $set: set });
            n++;
        }
        return n;
    });
    await step("recentAdded", async () => {
        const s = db.collection("settings");
        const doc = await s.findOne({ _id: "site" }, { projection: { recentAdded: 1 } });
        const ra = doc && doc.recentAdded;
        if (!ra) return 0;
        const swap = list => Array.isArray(list) ? list.map(k => (k === oldKey ? newKey : k)) : list;
        const pins = Array.isArray(ra.pins) ? ra.pins.map(p => (p && p.key === oldKey ? { ...p, key: newKey } : p)) : ra.pins;
        const next = { ...ra, pins, hidden: swap(ra.hidden), shown: swap(ra.shown) };
        if (JSON.stringify(next) === JSON.stringify(ra)) return 0;
        await s.updateOne({ _id: "site" }, { $set: { recentAdded: next, recentAddedAt: new Date().toISOString() } });
        return 1;
    });
    await step("picks", async () => (await db.collection("picks").updateMany({ type: from, recordId: oldId }, { $set: { type: to, recordId: newId } })).modifiedCount);
    await step("credits", async () => {
        const c = db.collection("contributors");
        let n = 0;
        for (const row of await c.find({ [CREDIT[from]]: oldId }).toArray()) {
            const fromList = (row[CREDIT[from]] || []).filter(x => x !== oldId);
            const toList = Array.isArray(row[CREDIT[to]]) ? row[CREDIT[to]].slice() : [];
            if (!toList.includes(newId)) toList.push(newId);
            await c.updateOne({ _id: row._id }, { $set: { [CREDIT[from]]: fromList, [CREDIT[to]]: toList, updatedAt: new Date().toISOString() } });
            n++;
        }
        return n;
    });
    await step("missingPieces", async () => {
        const d = db.collection("dead_ends");
        const row = await d.findOne({ key: oldKey });
        if (row && !(await d.findOne({ key: newKey }))) await d.updateOne({ _id: row._id }, { $set: { key: newKey, type: to, recordId: newId } });
        const leads = await db.collection("dead_end_leads").updateMany({ type: from, recordId: oldId }, { $set: { type: to, recordId: newId } });
        return (row ? 1 : 0) + leads.modifiedCount;
    });
    await step("articles", async () => {
        const a = db.collection("articles");
        const fromF = from === "maze" ? "mazeId" : "eventId", toF = to === "maze" ? "mazeId" : "eventId";
        let n = 0;
        for (const row of await a.find({ [fromF]: oldId }).toArray()) {
            // No empty $set (13 Dec 2026, the bug scan): a server before 5.0 refuses one, and the link stayed.
            await a.updateOne({ _id: row._id }, row[toF] ? { $unset: { [fromF]: "" } } : { $set: { [toF]: newId }, $unset: { [fromF]: "" } });
            n++;
        }
        return n;
    });
    // A guide's linked maze or event (12 Dec 2026, netlify/functions/guides.js).
    await step("guides", async () => {
        const res = await db.collection("guides").updateMany({ linkKind: from, linkId: oldId }, { $set: { linkKind: to, linkId: newId } });
        return res.modifiedCount;
    });
    return did;
}

async function handler(event) {
    if (!isAuthorized(event)) return UNAUTHORIZED;
    const db = await getDb();
    const q = event.queryStringParameters || {};

    if (event.httpMethod === "GET") {
        // A live account, not just a signed token (18 Dec 2026, the bug scan), as the other Warren reads ask.
        if (!(await hasAccount(event))) return UNAUTHORIZED;
        const from = q.from, id = q.id;
        if (!COLL[from] || typeof id !== "string" || !id) return json(400, { error: "from (maze or event) and id" });
        const record = await db.collection(COLL[from]).findOne({ id }, { projection: { _id: 0, furni: 0, [CLAIM]: 0 } });
        if (!record) return json(404, { error: `That ${from} isn't in the archive any more.` });
        const [blockers, kept] = await Promise.all([blockersOf(db, from, id), stashFor(db, from, id)]);
        delete kept.furni;
        return json(200, { blockers, kept, record });
    }
    if (event.httpMethod !== "POST") return json(405, { error: "Method not allowed" });
    if (!(await canWrite(event))) return await refuseWrite(event);

    let body;
    try { body = JSON.parse(event.body || "{}"); } catch (e) { return json(400, { error: "Invalid request body" }); }
    if (!body || typeof body !== "object" || Array.isArray(body)) return json(400, { error: "Invalid request body" });
    const { from, id } = body;
    if (!COLL[from] || typeof id !== "string" || !id) return json(400, { error: "from (maze or event) and id" });
    const to = OTHER[from];
    const src = db.collection(COLL[from]), dst = db.collection(COLL[to]);

    const old = await src.findOne({ id });
    if (!old) return json(404, { error: `That ${from} isn't in the archive any more.` });
    // Saved by someone since the Warren read it: their save is not lost under a move.
    if (typeof body.base === "string" && String(old.updatedAt || "") !== body.base) {
        return json(409, { error: `Someone saved this ${from} since you opened the list. Reload it, then convert.`, conflict: true });
    }
    if (from === "event" && isHidden(old)) return json(409, { error: "This event is hidden, and a maze can't be. Show it first, then convert it." });
    let blockers, kept;
    try {
        blockers = await blockersOf(db, from, id);
        kept = await stashFor(db, from, id);
    } catch (e) {
        console.error("convert: could not check what it holds", e);
        return json(503, { error: `This ${from} couldn't be checked just now, so nothing was changed. Try again in a moment.` });
    }
    if (blockers.length) return json(409, { error: `This event has ${blockers.join(", ")}, so it can't become a maze.`, blockers });

    const fields = newFields(to, body.fields && typeof body.fields === "object" ? body.fields : {}, kept);
    if (fields.error) return json(400, { error: fields.error });

    /* ---- the claim (13 Dec 2026, the bug scan): the record as it was read,
       held, before anything is written. Two Convert clicks at once each
       inserted a copy, and a save landing between the read above and the
       delete below was lost. Now the second click's claim misses, a Warren
       save is refused while the claim stands (see _converting.js), and the
       record is taken out only while the claim is still this one. */
    const claimAt = new Date().toISOString();
    const claimed = await src.findOneAndUpdate(
        { id, updatedAt: old.updatedAt === undefined ? null : old.updatedAt, ...notConverting() },
        { $set: { [CLAIM]: claimAt } },
        { returnDocument: "after", projection: { _id: 1 } }
    );
    if (!claimed) {
        return json(409, { error: `This ${from} is being converted already, or someone saved it just now. Reload the Warren and check both lists before trying again.`, conflict: true });
    }
    try {
        return await moveClaimed({ db, from, to, id, old, src, dst, kept, fields, claimAt });
    } catch (e) {
        // Not moved: the claim comes off, so the record can be saved or converted again.
        await src.updateOne({ id, [CLAIM]: claimAt }, { $unset: { [CLAIM]: "" } }).catch(err => console.error("convert: could not clear the claim", err));
        throw e;
    }
}

async function moveClaimed({ db, from, to, id, old, src, dst, kept, fields, claimAt }) {

    // ---- its addresses: what it answered to as a `from`, and what it once had as a `to`
    const fromAll = await src.find({}, { projection: SLUG_FIELDS }).toArray();
    const fromRetired = await loadRetired(db, from);
    const served = assignSlugs(fromAll, from, fromRetired).get(id) || old.slug || id;
    const moved = db.collection(MOVED);
    // Converted back: the addresses it had here before are its again.
    const mineBefore = await moved.find({ kind: to, toKind: from, toId: id }).toArray();
    const takeBack = mineBefore.map(r => r.slug);

    // ---- the new record
    const record = {};
    COMMON.forEach(k => { if (old[k] !== undefined) record[k] = old[k]; });
    OWN[to].forEach(k => { if (kept[k] !== undefined) record[k] = kept[k]; });
    Object.assign(record, fields.set);
    const toAll = await dst.find({}, { projection: SLUG_FIELDS }).toArray();
    let toRetired = (await loadRetired(db, to)).filter(s => !takeBack.includes(s));
    // The address it had, where nothing here holds it; else its name's, numbered.
    const want = { ...record, slug: served };
    if (settleSlug(toAll, to, null, want, toRetired)) {
        Object.keys(want).forEach(k => delete want[k]);
        Object.assign(want, record, { _slugAuto: true });
        settleSlug(toAll, to, null, want, toRetired);
    }
    record.slug = want.slug;
    record.slugManual = old.slugManual === true && want.slug === served;
    record.slugAliases = [...new Set(takeBack.filter(s => s !== want.slug && /^[a-z0-9-]+$/.test(s)))];
    /* Its id: the one it had here before, if it is coming back (players'
       walked, saved and favourite mazes name it); else its own, where that
       is free here; else one from its address. */
    const back = await stashRow(db, from, id);
    const free = want => typeof want === "string" && want && idFor(toAll, to, want, toRetired) === want;
    let newId = back && free(back.fromId) ? back.fromId : free(id) ? id : idFor(toAll, to, record.slug, toRetired);

    // ---- write: in, then the old addresses forwarded, then out
    await ensureUniqueIndex(dst, "id");
    if (takeBack.length) {
        await db.collection("retired_addresses").deleteMany({ kind: to, slug: { $in: takeBack } });
        await moved.deleteMany({ kind: to, slug: { $in: takeBack } });
    }
    for (let attempt = 0; ; attempt++) {
        try {
            await dst.insertOne({ ...record, id: newId });
            break;
        } catch (e) {
            if (e.code === 11000 && attempt < 20) {
                newId = idFor(await dst.find({}, { projection: SLUG_FIELDS }).toArray(), to, record.slug, toRetired);
                continue;
            }
            throw e;
        }
    }
    const addresses = await retireAddresses(db, from, old, served);
    const at = new Date().toISOString();
    for (const slug of addresses) {
        const s = slug.toLowerCase();
        await moved.updateOne({ kind: from, slug: s }, { $set: { kind: from, slug: s, toKind: to, toId: newId, at } }, { upsert: true });
    }
    // Links that already forwarded here (an earlier conversion) forward on to where it is now.
    await moved.updateMany({ toKind: from, toId: id }, { $set: { toKind: to, toId: newId } });
    // Only while the claim is ours; and as it is now, so a furni scan or a row tick since the read is stashed too.
    const gone = await src.findOneAndDelete({ id, [CLAIM]: claimAt });
    if (!gone) throw new Error(`convert: lost the claim on ${from}:${id}`);

    // ---- what it leaves behind, put aside for a conversion back
    const leaving = {};
    OWN[from].forEach(k => { if (gone[k] !== undefined) leaving[k] = gone[k]; });
    try {
        // The new one first, so a delete that fails can't lose it (26 Dec 2026, the second scan).
        await db.collection(STASH).updateOne({ _id: `${to}:${newId}` }, { $set: { kind: from, fromId: id, kept: leaving, at } }, { upsert: true });
        await db.collection(STASH).deleteOne({ _id: `${from}:${id}` });
    } catch (e) { console.error("convert: stash", e); }

    const refs = await moveRefs(db, from, id, to, newId);
    await stampArchive(db, "rooms");
    await stampArchive(db, "events");
    const saved = await dst.findOne({ id: newId }, { projection: { _id: 0 } });
    return json(200, { to, record: saved, moved: addresses, refs });
}

/* A failure answers in JSON (13 Dec 2026, the bug scan): a throw (the
   database dropping, or the account check unable to say who is asking) went
   out as the platform's bare 502 with a stack trace, which the Warren's box
   could not show. A move that stopped part-way may have left the record in
   both lists, so the message says to look before trying again. */
async function guarded(event) {
    try {
        return await handler(event);
    } catch (e) {
        if (isAuthUnavailable(e)) return AUTH_UNAVAILABLE;
        console.error("convert: failed", e);
        return json(503, { error: "The conversion couldn't finish just now. Reload the Warren and check both lists before trying again." });
    }
}

exports.handler = require("./_errors").withErrorReporting("convert", guarded);
exports._test = { newFields, blockersOf, OWN, COMMON };
