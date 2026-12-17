/* /ecshop's popular furni (17 Dec 2026, the owner's): once the page has been
   used a few times, its opening view is the furni people ask for most.

   What counts as a use: a list COPIED for the EC form (js/ecshop.js sends it
   then). Each furni on it gains one list and its quantity. A list is counted
   once per caller per day (the same list copied twice is one request), and a
   caller counts at most DAILY_LISTS lists a day, so one person can't push an
   item up the board. The caller is keyOf from _ratelimit.js: an HMAC of the
   network and the day, which says nothing about who anybody is; those marks
   are deleted after two days. Only class names in Origins' current list are
   counted.

   GET  -> { lists, items: [{ c, lists, qty }] } the top TOP, most lists first
   POST { items: [{ c, q }] } -> { counted: true|false } */

const crypto = require("crypto");
const { getDb, ensureTtlIndex } = require("./_db");
const { keyOf } = require("./_ratelimit");
const { load } = require("./_ecshop.js");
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
            .then(() => db.collection("ecshop_marks").createIndex({ who: 1 }))
            .then(() => db.collection("ecshop_popular").createIndex({ lists: -1 }))
            .catch(e => { indexed = null; throw e; });
    }
    return indexed;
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
    const raw = Array.isArray(body.items) ? body.items.slice(0, MAX_LINES) : [];
    const catalogue = await load();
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
    const sorted = [...lines].sort((a, b) => a[0].localeCompare(b[0]));
    const listHash = crypto.createHash("sha256").update(JSON.stringify(sorted)).digest("base64").slice(0, 16);
    if (await marks.countDocuments({ who }) >= DAILY_LISTS) return json(200, { counted: false });
    try {
        await marks.insertOne({ _id: `${who}:${listHash}`, who, at: new Date() });
    } catch (e) {
        if (e && e.code === 11000) return json(200, { counted: false });   // this list, already counted today
        throw e;
    }
    const now = new Date();
    await popular.bulkWrite([
        ...sorted.map(([c, q]) => ({ updateOne: { filter: { _id: c }, update: { $inc: { lists: 1, qty: q }, $set: { last: now } }, upsert: true } })),
        { updateOne: { filter: { _id: TOTAL_ID }, update: { $inc: { lists: 1 }, $set: { last: now } }, upsert: true } }
    ], { ordered: false });
    return json(200, { counted: true });
};

exports.handler = require("./_errors").withErrorReporting("ecshop-popular", exports.handler);
