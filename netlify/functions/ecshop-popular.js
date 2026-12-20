/* /ecshop's popular furni (17 Dec 2026, the owner's): once the page has been
   used a few times, its opening view is the furni people ask for most.

   What counts as a use: a list COPIED for the EC form (js/ecshop.js sends it
   then). Each furni on it gains one list and its quantity, ONCE PER CALLER PER
   DAY (18 Dec 2026, the bug scan: five versions of one list used to count as
   five, and decided the view everybody opens on), and the total of lists goes
   up once per caller per day too. So one person can't push an item up the
   board. A caller can send DAILY_LISTS lists a day. The caller is keyOf from
   _ratelimit.js: an HMAC of the network and the day, which says nothing about
   who anybody is; a mark is a hash of that and the furni, so it doesn't say
   which furni either. Marks are deleted after two days, and are written
   BEFORE anything is counted, so many sent at once still count once. Only class names in Origins' current list are
   counted.

   GET  -> { lists, items: [{ c, lists, qty }] } the top TOP, most lists first
   POST { items: [{ c, q }] } -> { counted: true|false } */

const crypto = require("crypto");
const { getDb, ensureTtlIndex } = require("./_db");
const { keyOf } = require("./_ratelimit");
const { loadOrWarm } = require("./_ecshop.js");
const { SECURITY_HEADERS } = require("./_headers");

const TOP = 60;
const DAILY_LISTS = 10;
const MAX_LINES = 300;
const MAX_QTY = 100000;
const TOTAL_ID = "__lists__";

const json = (status, body, extra = {}) => ({
    statusCode: status,
    headers: { ...SECURITY_HEADERS, "Content-Type": "application/json; charset=utf-8", "X-Robots-Tag": "noindex", ...extra },
    body: JSON.stringify(body)
});

let indexed = null;
function ensureIndexes(db) {
    if (!indexed) {
        indexed = ensureTtlIndex(db, db.collection("ecshop_marks"), "at", 2 * 24 * 60 * 60)
            .then(() => db.collection("ecshop_popular").createIndex({ lists: -1 }))
            .catch(e => { indexed = null; throw e; });
    }
    return indexed;
}

// This caller's lists today, this one included: one atomic step, so many at once can't all see room.
async function listsToday(marks, who, at) {
    const bump = () => marks.findOneAndUpdate({ _id: `${who}:n` }, { $inc: { n: 1 }, $setOnInsert: { at } },
        { upsert: true, returnDocument: "after", includeResultMetadata: false });
    let doc;
    // Two firsts at once: the loser's document is there now.
    try { doc = await bump(); } catch (e) { if (!e || e.code !== 11000) throw e; doc = await bump(); }
    return (doc && doc.n) || 1;
}

// Marks each entry for this caller today, and gives back the ones not marked before.
async function markNew(marks, who, entries, at) {
    const idOf = c => crypto.createHash("sha256").update(`${who}|${c}`).digest("base64").slice(0, 24);
    try {
        await marks.insertMany(entries.map(([c]) => ({ _id: idOf(c), at })), { ordered: false });
        return entries;
    } catch (e) {
        const errs = e && e.writeErrors ? [].concat(e.writeErrors) : [];
        if (!errs.length || errs.some(x => x.code !== 11000)) throw e;
        const had = new Set(errs.map(x => x.index));
        return entries.filter((_, i) => !had.has(i));
    }
}

exports.handler = async (event) => {
    const db = await getDb();
    const popular = db.collection("ecshop_popular");

    if (event.httpMethod === "GET") {
        const [total, rows] = await Promise.all([
            popular.findOne({ _id: TOTAL_ID }),
            popular.find({ _id: { $ne: TOTAL_ID }, lists: { $gt: 0 } }).sort({ lists: -1, qty: -1 }).limit(TOP).toArray()
        ]);
        return json(200, {
            lists: (total && total.lists) || 0,
            items: rows.map(r => ({ c: r._id, lists: r.lists, qty: r.qty || 0 }))
        }, { "Cache-Control": "public, max-age=0, must-revalidate", "Netlify-CDN-Cache-Control": "public, s-maxage=300, stale-while-revalidate=3600" });
    }

    if (event.httpMethod !== "POST") return json(405, { error: "GET or POST" }, { Allow: "GET, POST" });

    let body;
    try { body = JSON.parse(event.body || "{}"); } catch (e) { return json(400, { error: "Invalid request body" }); }
    if (!body || typeof body !== "object") return json(400, { error: "Invalid request body" });   // "null" parses
    const raw = Array.isArray(body.items) ? body.items.slice(0, MAX_LINES) : [];
    let catalogue;
    try { catalogue = await loadOrWarm(); } catch (e) {
        console.warn("ecshop-popular: the stored list couldn't be read -", e.message);
        return json(503, { error: "Couldn't count that list just now." });
    }
    if (!catalogue) return json(200, { counted: false });
    const known = new Set(catalogue.items.map(i => i.c));
    const lines = new Map();
    for (const it of raw) {
        if (!it || typeof it.c !== "string" || !known.has(it.c)) continue;
        const q = Math.max(1, Math.min(MAX_QTY, Math.floor(Number(it.q) || 1)));
        lines.set(it.c, Math.min(MAX_QTY, (lines.get(it.c) || 0) + q));
    }
    if (!lines.size) return json(200, { counted: false });

    const who = keyOf(event);
    if (!who) return json(200, { counted: false });
    await ensureIndexes(db);
    const marks = db.collection("ecshop_marks");
    const now = new Date();
    if (await listsToday(marks, who, now) > DAILY_LISTS) return json(200, { counted: false });
    // TOTAL_ID is marked like a furni: the caller's first list of the day.
    const entries = [[TOTAL_ID, 0], ...[...lines].sort((a, b) => a[0].localeCompare(b[0]))];
    const fresh = await markNew(marks, who, entries, now);
    if (!fresh.length) return json(200, { counted: false });
    await popular.bulkWrite(fresh.map(([c, q]) => ({
        updateOne: { filter: { _id: c }, update: { $inc: c === TOTAL_ID ? { lists: 1 } : { lists: 1, qty: q }, $set: { last: now } }, upsert: true }
    })), { ordered: false });
    return json(200, { counted: true });
};

/* A database blip answers 503, not the platform's raw error with its stack (20 Dec 2026, the bug scan). */
const answer = exports.handler;
exports.handler = async (event) => {
    try { return await answer(event); } catch (e) {
        console.error("ecshop-popular:", e && e.message);
        return json(503, { error: "Couldn't read the popular furni just now." }, { "Cache-Control": "no-store" });
    }
};
exports.handler = require("./_errors").withErrorReporting("ecshop-popular", exports.handler);
