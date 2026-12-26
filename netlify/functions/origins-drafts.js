/* /.netlify/functions/origins-drafts: drafts of official Habbo Origins news
   articles (16 Dec 2026, the owner's: "help me draft official Habbo Origins
   articles before I send them off to be posted on the Habbo Origins website").

   Written in the Warren's Origins News section (js/admin-origins.js), which
   shows each one as it would look on origins.habbo.com. Nothing here is ever
   on the Maze Rats site: no list, no search, no What's New. The one way out
   is a draft's private preview link (origins-preview.html?k=<key>).

   GET ?full=1        every draft, for the Warren. A live account only.
   GET ?preview=<key> one draft by its preview key, for the preview link. No
                      account: the key is the permission. Never cached.
   POST               a new draft.                 } site-scope writes
   PUT                an edit, with the rev it was  } (canWrite)
                      opened at (_baseRev)
   PUT { id, resetPreviewKey: true }   a new preview key, nothing else.
   DELETE ?id=        removes one.

   A DRAFT is
     title, category, date      as Habbo's article header shows them; date is
                                the day it should go up ("YYYY-MM-DD" or "")
     summary                    the line under the title, and the list's
     body                       js/origins-text.js's format, never HTML
     header                     { image, thumb, source, stamp, settings }:
                                image is the finished 660x260 header picture,
                                thumb the 120x120 list picture, both made in
                                the browser from source (the upload), stamp (a
                                logo laid on it) and settings (crop, title
                                overlay). headerInBody: the header picture at
                                the top of the text, as Habbo places it.
     notes                      for the writer only, never in the preview link
     status                     "draft", "sent" (handed to Habbo) or "posted"
     postedUrl                  its address on origins.habbo.com, once posted
   Every picture is an "origins/" upload (upload.js), checked here; the text's
   may also be Habbo's own (OriginsText.pictureOk). */
const { getDb, ensureUniqueIndex } = require("./_db");
const { isAuthorized, hasAccount, canWrite, refuseWrite, UNAUTHORIZED, usernameFromToken, isAuthUnavailable, AUTH_UNAVAILABLE } = require("./_auth");
const { SECURITY_HEADERS } = require("./_headers");
const { isSafeKey } = require("./_keys");
const OriginsText = require("../../js/origins-text.js");
const crypto = require("crypto");

const COLLECTION = "origins_drafts";
const newKey = () => crypto.randomBytes(12).toString("hex");
const PREVIEW_KEY = /^[a-f0-9]{24}$/;
const newId = () => "od-" + Date.now().toString(36) + "-" + crypto.randomBytes(3).toString("hex");
const ID = /^od-[a-z0-9]+-[a-f0-9]{6}$/;

/* Habbo's own news categories (origins.habbo.com/community), in its order. */
const CATEGORIES = ["Campaigns & Activities", "Special Offers", "Fansites", "Safety & Security", "Habbo Updates", "Builders At Work", "Ambassadors", "Artist at Work"];
const STATUSES = ["draft", "sent", "posted"];
const LIMITS = { title: 140, summary: 500, body: 30000, notes: 4000, postedUrl: 300 };
const CONFLICT = "Someone else saved this draft since you opened it - reload it to see their changes.";
const noStore = { ...SECURITY_HEADERS, "Cache-Control": "no-store" };
const json = (statusCode, data) => ({ statusCode, headers: noStore, body: JSON.stringify(data) });
const revOf = d => Number(d && d.rev) || 0;
const text = (v, max) => (typeof v === "string" ? v.replace(/\r\n?/g, "\n").trim().slice(0, max) : "");

const UPLOADED = "/.netlify/functions/image?key=";
function cleanUpload(v) {
    if (typeof v !== "string" || !v) return "";
    if (!v.startsWith(UPLOADED)) return null;
    const key = v.slice(UPLOADED.length);
    return key.startsWith("origins/") && isSafeKey(key) ? v : null;
}
const num = (v, lo, hi, dflt) => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : dflt;
};
const pick = (v, list, dflt) => (list.includes(v) ? v : dflt);
const realDay = s => {
    if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
    const d = new Date(s + "T12:00:00Z");
    return !isNaN(d) && d.toISOString().slice(0, 10) === s;
};
const colour = (v, dflt) => (typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : dflt);

/* The header tool's settings, rebuilt field by field (the editor's
   HEADER_DEFAULTS has the same names). */
function cleanSettings(s) {
    s = s && typeof s === "object" ? s : {};
    return {
        zoom: num(s.zoom, 0.05, 20, 1), x: num(s.x, -1e5, 1e5, 0), y: num(s.y, -1e5, 1e5, 0),
        sharp: s.sharp !== false,
        bg: colour(s.bg, "#000000"),
        text: text(s.text, 80),
        font: pick(s.font, ["condensed", "volter", "ubuntu"], "condensed"),
        size: num(s.size, 8, 120, 40),
        fill: colour(s.fill, "#ffffff"), outline: colour(s.outline, "#000000"),
        outlineW: num(s.outlineW, 0, 8, 2), shadow: s.shadow !== false, upper: s.upper !== false,
        tx: num(s.tx, 0, 1, 0.97), ty: num(s.ty, 0, 1, 0.12), align: pick(s.align, ["left", "center", "right"], "right"),
        stampOn: s.stampOn !== false, sx: num(s.sx, 0, 1, 0.03), sy: num(s.sy, 0, 1, 0.05), sScale: num(s.sScale, 0.1, 8, 1),
        thumbZoom: num(s.thumbZoom, 0.1, 10, 1), thumbX: num(s.thumbX, 0, 1, 0.5), thumbY: num(s.thumbY, 0, 1, 0.5)
    };
}

/* The record as it will be stored, or a message for a 400. */
function shape(body) {
    if (!body || typeof body !== "object") return "Invalid request body";
    const title = text(body.title, LIMITS.title);
    if (!title) return "A draft needs a title.";
    const category = body.category === "" || body.category === undefined ? CATEGORIES[0] : body.category;
    if (!CATEGORIES.includes(category)) return "Pick one of Habbo's categories.";
    // A real calendar day only (16 Dec 2026, the bug scan): "2026-02-31" passed the shape and the header showed "Feb 31".
    const date = realDay(body.date) ? body.date : "";
    const status = body.status === undefined ? "draft" : body.status;
    if (!STATUSES.includes(status)) return `"status" must be draft, sent or posted.`;
    const postedUrl = text(body.postedUrl, LIMITS.postedUrl);
    if (postedUrl && !/^https:\/\/origins\.habbo\.com\/[^\s"'<>]*$/i.test(postedUrl)) return "The posted address has to be an origins.habbo.com one.";
    const bodyText = text(body.body, LIMITS.body);
    for (const src of OriginsText.pictures(bodyText)) {
        if (!OriginsText.pictureOk(src)) return `A picture in the text isn't one the drafter uploaded or one of Habbo's: ${src.slice(0, 80)}`;
    }
    const h = body.header && typeof body.header === "object" ? body.header : {};
    const header = {};
    for (const f of ["image", "thumb", "source", "stamp"]) {
        const v = cleanUpload(h[f]);
        if (v === null) return `The header's ${f} picture isn't a drafter upload.`;
        header[f] = v;
    }
    header.settings = cleanSettings(h.settings);
    return {
        title, category, date, status, postedUrl,
        summary: text(body.summary, LIMITS.summary),
        body: bodyText,
        notes: text(body.notes, LIMITS.notes),
        header,
        headerInBody: body.headerInBody !== false
    };
}

// What the preview link may see: no notes, no who-saved-what.
const previewCopy = ({ _id, notes, rev, createdBy, updatedBy, previewKey, ...d }) => d;

exports.handler = async (event) => {
    let db;
    try {
        db = await getDb();
    } catch (e) {
        console.error("origins-drafts: database connection failed", e);
        return json(503, { error: "Database connection failed" });
    }
    const drafts = db.collection(COLLECTION);
    const params = event.queryStringParameters || {};

    try {
        if (event.httpMethod === "GET") {
            if (Object.prototype.hasOwnProperty.call(params, "preview")) {
                const key = String(params.preview || "");
                const hit = PREVIEW_KEY.test(key) ? await drafts.findOne({ previewKey: key }, { projection: { _id: 0 } }) : null;
                if (!hit) return json(404, { error: "That preview link doesn't open anything. It may have been reset or the draft deleted." });
                return json(200, previewCopy(hit));
            }
            if (params.full !== "1") return json(400, { error: "Missing ?full=1 or ?preview=" });
            if (!(await hasAccount(event))) return UNAUTHORIZED;
            const list = await drafts.find({}, { projection: { _id: 0 } }).sort({ updatedAt: -1 }).limit(500).toArray();
            return json(200, list);
        }

        if (!isAuthorized(event)) return UNAUTHORIZED;
        if (!(await canWrite(event))) return await refuseWrite(event);
        const who = usernameFromToken(event) || "";

        if (event.httpMethod === "DELETE") {
            const id = String(params.id || "");
            if (!ID.test(id)) return json(400, { error: "Missing draft id" });
            const res = await drafts.deleteOne({ id });
            if (!res.deletedCount) return json(404, { error: "That draft has gone already." });
            return json(200, { deleted: id });
        }

        let body;
        try {
            body = JSON.parse(event.body || "{}");
        } catch (e) {
            return json(400, { error: "Invalid request body" });
        }
        if (!body || typeof body !== "object") return json(400, { error: "Invalid request body" });

        if (event.httpMethod === "PUT" && body.resetPreviewKey === true && Object.keys(body).every(k => k === "id" || k === "resetPreviewKey")) {
            const id = typeof body.id === "string" ? body.id : "";
            if (!ID.test(id)) return json(400, { error: "Missing draft id" });
            const previewKey = newKey();
            const res = await drafts.updateOne({ id }, { $set: { previewKey } });
            if (!res || !res.matchedCount) return json(404, { error: "That draft has gone - reload the list." });
            return json(200, { id, previewKey });
        }

        const draft = shape(body);
        if (typeof draft === "string") return json(400, { error: draft });
        const now = new Date().toISOString();

        if (event.httpMethod === "POST") {
            await ensureUniqueIndex(drafts, "id");
            const record = { ...draft, id: newId(), createdAt: now, createdBy: who, updatedAt: now, updatedBy: who, previewKey: newKey(), rev: 1 };
            await drafts.insertOne(record);
            const { _id, ...clean } = record;
            return json(201, clean);
        }

        if (event.httpMethod === "PUT") {
            const id = String(body.id || "");
            if (!ID.test(id)) return json(400, { error: "Missing draft id" });
            const before = await drafts.findOne({ id });
            if (!before) return json(404, { error: "That draft has gone - reload the list." });
            if (body._baseRev !== undefined && body._baseRev !== null && Number(body._baseRev) !== revOf(before)) {
                // Unless it is this same save, landed already with its answer lost (_saved.js).
                const mine = await require("./_saved").alreadySaved(before, draft);
                return mine ? json(200, mine) : json(409, { error: CONFLICT });
            }
            const update = { ...draft, updatedAt: now, updatedBy: who, rev: revOf(before) + 1 };
            if (!before.previewKey) update.previewKey = newKey();
            const result = await drafts.findOneAndUpdate(
                { id, rev: before.rev === undefined ? { $exists: false } : before.rev },
                { $set: update },
                { returnDocument: "after", projection: { _id: 0 } }
            );
            const saved = result && (result.value !== undefined ? result.value : result);
            if (!saved || !saved.id) return json(409, { error: CONFLICT });
            return json(200, saved);
        }

        return json(405, { error: "Method not allowed" });
    } catch (e) {
        if (isAuthUnavailable(e)) return AUTH_UNAVAILABLE;
        console.error("origins-drafts: request failed", e);
        return json(500, { error: "Something went wrong with the drafts. Try again in a minute." });
    }
};

exports.CATEGORIES = CATEGORIES;
/* Failures reported to /warren's Errors tab: see withErrorReporting in _errors.js. */
exports.handler = require("./_errors").withErrorReporting("origins-drafts", require("./_once").once("origins-drafts", exports.handler));
