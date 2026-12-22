/* /.netlify/functions/ecshop-codes: adding or amending a furni's product code
   on /ecshop, and the Warren's EC Shop section (22 Dec 2026, the owner's).

   THE PAGE, POST, with the password an owner set in the Warren:
     { action: "check", password, name }        may the code box open?
     { action: "save", password, name, c, code, was, sure }
         puts code on the furni whose class is c. was is the code the page
         showed ("" for none): if it has changed since, 409. Anything odd (a
         code Habbo doesn't publish, or one another furni has) answers
         { confirm: "why" } and saves nothing until sent again with sure.
   The password is sent and checked both times, so nothing is left unlocked.

   THE WARREN, with x-admin-token:
     GET ?before=<time>               owner or admin: older rows of the record
     GET                              owner or admin: whether a password is
                                      set, the codes changed, and the record
     POST { action: "put-back", id }  owner or admin: the matched code again
     POST { action: "set-password", password } / { action: "remove-password" }
                                      an owner only

   EVERY CHANGE IS RECORDED in ecshop_code_log: when, which furni, from what
   to what, and the name given with it. A wrong password is recorded too
   (never what was typed), those for 90 days, changes for good. No address is
   kept. The Warren's own Activity log also has what admins do here.

   WRONG PASSWORDS ARE LIMITED: TRIES per network a quarter of an hour, and
   ALL_TRIES an hour from everybody, claimed BEFORE bcrypt so many at once
   can't all see room, and handed back when the password is right. */
const bcrypt = require("bcryptjs");
const { getDb, ensureTtlIndex } = require("./_db");
const { keyOf } = require("./_ratelimit");
const { isAuthorized, roleOf, canWrite, refuseWrite, isOwner, isOwnerWrite, forbidden, UNAUTHORIZED, usernameFromToken, isAuthUnavailable, AUTH_UNAVAILABLE } = require("./_auth");
const { loadOrWarm, applyCodesNow, publishedCodes } = require("./_ecshop.js");
const { EDITS, autoOf } = require("./_ecshop-edits.js");
const { SECURITY_HEADERS } = require("./_headers");

const LOG = "ecshop_code_log";
const LOCK = "ecshop_code_lock";       // one row: { _id: "password", hash, at, by }
const TRIED = "ecshop_code_tries";
const TRIES = 8, TRY_MS = 15 * 60 * 1000;
const ALL_TRIES = 200, ALL_MS = 60 * 60 * 1000;
const WRONG_KEEP_MS = 90 * 24 * 60 * 60 * 1000;
const LOG_SHOWN = 100;
const MIN_PASSWORD = 8;
const MAX_BODY = 4096;
const CODE = /^[A-Za-z0-9_*.-][A-Za-z0-9 _*.-]{0,79}$/;   // every published code is of these

const json = (statusCode, data) => ({
    statusCode,
    headers: { ...SECURITY_HEADERS, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" },
    body: JSON.stringify(data)
});
const text = (v, max) => (typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max) : "");

let indexed = null;
function ensureIndexes(db) {
    if (!indexed) {
        indexed = Promise.all([
            db.collection(EDITS).createIndex({ code: 1 }, { unique: true }),
            db.collection(LOG).createIndex({ at: -1 }),
            db.collection(LOG).createIndex({ expireAt: 1 }, { expireAfterSeconds: 0 }),
            ensureTtlIndex(db, db.collection(TRIED), "at", 2 * 60 * 60)
        ]).catch(e => { indexed = null; throw e; });
    }
    return indexed;
}

const agentOf = event => String((event.headers || {})["user-agent"] || "").slice(0, 180);
const log = (db, event, row) => db.collection(LOG).insertOne({ at: new Date(), agent: agentOf(event), ...row });

// One more try on this counter; how many that makes.
async function bump(col, _id, by) {
    const go = () => col.findOneAndUpdate({ _id }, { $inc: { n: by }, $setOnInsert: { at: new Date() } },
        { upsert: true, returnDocument: "after", includeResultMetadata: false });
    let doc;
    try { doc = await go(); } catch (e) { if (!e || e.code !== 11000) throw e; doc = await go(); }
    return (doc && doc.n) || 0;
}

/* Null when the password is right, else the answer to send. */
async function refusePassword(db, event, body) {
    const lock = await db.collection(LOCK).findOne({ _id: "password" });
    if (!lock || !lock.hash) return json(409, { error: "Changing product codes isn't switched on yet: its password has to be set in the Warren first." });
    const tried = db.collection(TRIED), now = Date.now();
    const mine = `net:${keyOf(event) || "none"}:${Math.floor(now / TRY_MS)}`;
    const all = `all:${Math.floor(now / ALL_MS)}`;
    const wait = json(429, { error: "Too many wrong passwords. Try again in a quarter of an hour." });
    if (await bump(tried, mine, 1) > TRIES) return wait;
    if (await bump(tried, all, 1) > ALL_TRIES) return wait;
    const given = typeof body.password === "string" ? body.password : "";
    if (given && Buffer.byteLength(given) <= 72 && await bcrypt.compare(given, lock.hash)) {
        await Promise.all([bump(tried, mine, -1), bump(tried, all, -1)]);
        return null;
    }
    await log(db, event, { type: "wrong-password", by: text(body.name, 40), c: text(body.c, 120), expireAt: new Date(now + WRONG_KEEP_MS) });
    return json(403, { error: "That password isn't right.", wrong: true });
}

async function save(db, event, body, name) {
    const state = await loadOrWarm();
    if (!state) return json(503, { error: "The furni list isn't ready yet. Try again in a minute." });
    const it = state.items.find(i => i.c === body.c);
    if (!it) return json(404, { error: "That furni isn't on the list any more." });
    const code = text(body.code, 200);
    if (!CODE.test(code)) return json(400, { error: "A product code is letters, numbers, spaces and _ * . - only, up to 80 long, with no quantity." });

    // The edits themselves say what stands, not the list, which another save may just be writing.
    const edits = db.collection(EDITS);
    const [mine, holder] = await Promise.all([edits.findOne({ _id: it.c }), edits.findOne({ code, _id: { $ne: it.c } })]);
    const from = mine ? mine.code : (it.pe ? "" : it.pc) || "";
    // First, so a save sent again after its answer was lost hears that it went in.
    if (code === from) return json(400, { error: "That's already its product code." });
    if (typeof body.was === "string" && body.was !== (it.pc || "") && body.was !== from) {
        return json(409, { error: `Its code was changed to ${from || "none"} since you opened this. Reload the page to see it.` });
    }
    const nameOf = c => { const x = state.items.find(i => i.c === c); return x ? `${x.n || x.c} (${x.c})` : c; };
    /* Held by a furni no longer on the list (22 Dec 2026): nobody can amend that
       one, so it is moved here instead, once they have said so. */
    const gone = holder && !state.items.some(i => i.c === holder._id) ? holder : null;
    if (holder && !gone) return json(409, { error: `${nameOf(holder._id)} was given that code by hand. Amend that one first.` });

    const published = await publishedCodes();
    const other = state.items.find(i => i.pc === code && i.c !== it.c && !i.pe);
    const doubts = [];
    if (!published) doubts.push("Habbo's list of product codes couldn't be checked just now, so make sure it's spelt right.");
    else if (!published.has(code)) {
        /* Usual for a furni that had no code: Habbo's list leaves some out, the
           EC trophies and Jade boxes among them. Only a near miss is a likely slip. */
        const loose = c => c.toLowerCase().replace(/[ _]+/g, " ").trim();
        const near = [...published.keys()].find(c => loose(c) === loose(code));
        doubts.push(near
            ? `Habbo's public list spells it “${near}”. Capitals, spaces and underscores all count, so check which is right.`
            : "This code isn't on Habbo's public list. That list leaves some codes out, so if staff gave you this one it's fine: check the spelling, then save.");
    }
    if (gone) doubts.push(`That code was given by hand to ${gone._id}, which isn't on Habbo's list any more. Saving moves it to this furni.`);
    if (other) doubts.push(`${nameOf(other.c)} has that code now, and will be left without one.`);
    if (doubts.length && body.sure !== true) return json(200, { confirm: doubts.join(" ") });

    const at = new Date();
    // Let go of first, as no two rows may have one code; given back if the save then fails.
    const freed = gone && (await edits.deleteOne({ _id: gone._id, code })).deletedCount ? gone : null;
    const giveBack = () => (freed ? edits.insertOne(freed).catch(e => console.warn("ecshop-codes: a code let go of couldn't be given back -", e && e.message)) : null);
    try {
        // Only over the code read above, so two changes to one furni at once don't both go in.
        const put = mine
            ? await edits.updateOne({ _id: it.c, code: mine.code }, { $set: { code, at, by: name } })
            : await edits.insertOne({ _id: it.c, code, at, by: name });
        if (mine && !put.matchedCount) {
            await giveBack();
            return json(409, { error: "Its code was changed just now. Reload the page to see it." });
        }
    } catch (e) {
        await giveBack();
        if (e && e.code === 11000) return json(409, { error: "This furni was changed, or another was given that code, just now. Reload the page to see it." });
        throw e;
    }
    await log(db, event, { type: from ? "amend" : "add", c: it.c, n: it.n || "", from, to: code, by: name, ...(other ? { took: other.c } : gone ? { took: gone._id } : {}) });
    return applied({ saved: true });
}

// The saved change on the list, and the furni whose codes the page must redraw.
async function applied(extra) {
    try {
        const state = await applyCodesNow();
        return json(200, { ...extra, checkedAt: state.checkedAt, codes: state.items.filter(i => i.pc || i.pm).map(i => (i.pe ? [i.c, i.pc, 1] : [i.c, i.pc || i.pm])) });
    } catch (e) {
        console.warn("ecshop-codes: saved, but the list couldn't be redrawn -", e.message);
        return json(200, { ...extra, later: true });
    }
}

// The record a page at a time, newest first; before is the last row's time already shown.
async function logPage(db, before) {
    const rows = await db.collection(LOG).find(before ? { at: { $lt: before } } : {}, { projection: { _id: 0, expireAt: 0 } }).sort({ at: -1 }).limit(LOG_SHOWN + 1).toArray();
    return { log: rows.slice(0, LOG_SHOWN), more: rows.length > LOG_SHOWN };
}

async function warren(db) {
    const [lock, edits, page, state] = await Promise.all([
        db.collection(LOCK).findOne({ _id: "password" }),
        db.collection(EDITS).find({}).sort({ at: -1 }).limit(2000).toArray(),
        logPage(db),
        loadOrWarm().catch(() => null)
    ]);
    const by = new Map(((state && state.items) || []).map(i => [i.c, i]));
    const auto = autoOf(state);
    return {
        set: Boolean(lock && lock.hash), setAt: lock && lock.at, setBy: lock && lock.by,
        minPassword: MIN_PASSWORD,
        edits: edits.map(e => {
            const it = by.get(e._id) || {};
            const a = Object.prototype.hasOwnProperty.call(auto, e._id) ? auto[e._id] : "";
            return { c: e._id, n: it.n || "", p: it.p || "", code: e.code, at: e.at, by: e.by || "", auto: typeof a === "string" ? a : "" };
        }),
        ...page
    };
}

exports.handler = async (event) => {
    try {
        if (event.httpMethod === "GET") {
            if (!isAuthorized(event)) return UNAUTHORIZED;
            const role = await roleOf(event);
            if (role === null) return UNAUTHORIZED;
            if (role !== "owner" && role !== "admin") return forbidden("Only an owner or admin can see this.");
            const db = await getDb();
            await ensureIndexes(db);
            const before = (event.queryStringParameters || {}).before;
            if (before) {
                const at = new Date(before);
                return isNaN(at) ? json(400, { error: "Not a date." }) : json(200, await logPage(db, at));
            }
            return json(200, { ...(await warren(db)), owner: role === "owner" });
        }
        if (event.httpMethod !== "POST") return json(405, { error: "GET or POST" });
        if (String(event.body || "").length > MAX_BODY) return json(413, { error: "Too much sent." });
        let body;
        try { body = JSON.parse(event.body || "{}"); } catch (e) { return json(400, { error: "Invalid request body" }); }
        if (!body || typeof body !== "object" || Array.isArray(body)) return json(400, { error: "Invalid request body" });
        const db = await getDb();
        await ensureIndexes(db);

        if (body.action === "check" || body.action === "save") {
            const name = text(body.name, 40);
            if (!name) return json(400, { error: "Put your Habbo name in, so the change has a name against it." });
            const no = await refusePassword(db, event, body);
            if (no) return no;
            return body.action === "check" ? json(200, { ok: true }) : await save(db, event, body, name);
        }

        if (!isAuthorized(event)) return UNAUTHORIZED;
        if (body.action === "put-back") {
            if (!(await canWrite(event))) return await refuseWrite(event);
            const row = await db.collection(EDITS).findOneAndDelete({ _id: String(body.id || "") }, { includeResultMetadata: false });
            if (!row) return json(404, { error: "That code has been put back already." });
            const state = await loadOrWarm().catch(() => null);
            const it = state && state.items.find(i => i.c === row._id);
            const was = autoOf(state)[row._id];
            // Not when another furni has since been given it by hand: this one is then left with none.
            const a = typeof was === "string" && !(await db.collection(EDITS).findOne({ code: was })) ? was : "";
            await log(db, event, { type: "put-back", c: row._id, n: (it && it.n) || "", from: row.code, to: a, by: usernameFromToken(event), admin: true });
            await applyCodesNow().catch(e => console.warn("ecshop-codes: put back, but the list couldn't be redrawn -", e.message));
            return json(200, { ...(await warren(db)), owner: await isOwner(event) });
        }
        if (body.action === "set-password" || body.action === "remove-password") {
            if (!(await isOwnerWrite(event))) return (await roleOf(event)) === null ? UNAUTHORIZED : forbidden("Only an owner can change this password.");
            const by = usernameFromToken(event), at = new Date();
            if (body.action === "set-password") {
                const p = typeof body.password === "string" ? body.password : "";
                if (p.length < MIN_PASSWORD) return json(400, { error: `At least ${MIN_PASSWORD} characters.` });
                if (Buffer.byteLength(p) > 72) return json(400, { error: "That's too long: 72 characters at most." });
                await db.collection(LOCK).updateOne({ _id: "password" }, { $set: { hash: await bcrypt.hash(p, 10), at, by } }, { upsert: true });
            } else {
                await db.collection(LOCK).deleteOne({ _id: "password" });
            }
            await log(db, event, { type: body.action, by, admin: true });
            return json(200, { ...(await warren(db)), owner: true });
        }
        return json(400, { error: "Unknown action" });
    } catch (e) {
        if (isAuthUnavailable(e)) return AUTH_UNAVAILABLE;
        console.error("ecshop-codes:", e && e.message);
        return json(503, { error: "Couldn't do that just now. Try again in a minute." });
    }
};
/* Failures reported to /warren's Errors tab: see withErrorReporting in _errors.js. */
exports.handler = require("./_errors").withErrorReporting("ecshop-codes", exports.handler);
