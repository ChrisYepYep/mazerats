/* /.netlify/functions/flowcharts: the Warren's Flowcharts (16 Dec 2026, the
   owner's: "build this tool into the warren"). Route maps for hunts and
   events: blocks (room chains, large mazes, start, finish, notes) and the
   arrows between them, drawn and edited in flowcharts.html, which the
   Warren's Flowcharts section shows in a frame. Nothing here is on the site.

   GET ?list=1        every map's id, title, rev, updatedAt/By. A live account only.
   GET ?id=           one map, whole (404 when it has gone).
   GET ?full=1        every map whole: the old editor's, to be dropped.
   PUT                saves a whole map { id, title, nodes, edges, _baseRev },
                      making it if it is new. _baseRev is the rev it was
                      opened at; another save since gets 409.   } site-scope
   DELETE ?id=        removes one.                                } writes

   A MAP is { id, title, nodes, edges, rev, createdAt/By, updatedAt/By }.
   A node is { id, type, x, y, name, rooms, teleIn, teleOut, checked, notes,
   color? }; an edge { id, from, to, label, via? }, via being the points
   its line was dragged through, [[x, y], ...]. Both are rebuilt field by field
   here, the same limits as the editor's clean(). */
const { getDb, ensureUniqueIndex } = require("./_db");
const { isAuthorized, hasAccount, canWrite, refuseWrite, UNAUTHORIZED, usernameFromToken, isAuthUnavailable, AUTH_UNAVAILABLE } = require("./_auth");
const { SECURITY_HEADERS } = require("./_headers");

const COLLECTION = "flowcharts";
const ID = /^[A-Za-z0-9_-]{1,40}$/;
const TYPES = ["chain", "hub", "start", "finish", "note"];
const MAX_NODES = 600, MAX_EDGES = 2000;
const CONFLICT = "This map was saved somewhere else since you opened it.";
const noStore = { ...SECURITY_HEADERS, "Cache-Control": "no-store" };
const json = (statusCode, data) => ({ statusCode, headers: noStore, body: JSON.stringify(data) });
const revOf = d => Number(d && d.rev) || 0;
const str = (v, max) => (typeof v === "string" ? v.replace(/\r\n?/g, "\n").slice(0, max) : typeof v === "number" ? String(v).slice(0, max) : "");
const coord = v => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.max(-1e6, Math.min(1e6, n)) : 0; };

function cleanNode(n) {
    if (!n || typeof n !== "object" || !ID.test(String(n.id || ""))) return null;
    const out = {
        id: String(n.id), type: TYPES.includes(n.type) ? n.type : "chain", x: coord(n.x), y: coord(n.y),
        name: str(n.name, 80), rooms: str(n.rooms, 80), teleIn: str(n.teleIn, 20), teleOut: str(n.teleOut, 20),
        checked: n.checked === true, notes: str(n.notes, 1000)
    };
    if (typeof n.color === "string" && /^#[0-9a-f]{6}$/i.test(n.color)) out.color = n.color.toLowerCase();
    return out;
}

// Up to 12 [x, y] points (MAX_VIA in js/flowcharts.js); none, and the arrow finds its own way.
function cleanVia(v) {
    if (!Array.isArray(v)) return [];
    return v.filter(p => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1])).slice(0, 12).map(p => [coord(p[0]), coord(p[1])]);
}

function shape(body) {
    const id = String(body.id || "");
    if (!ID.test(id)) return "Missing map id";
    if (!Array.isArray(body.nodes) || !Array.isArray(body.edges)) return "A map needs nodes and edges";
    if (body.nodes.length > MAX_NODES) return `A map can have at most ${MAX_NODES} blocks`;
    if (body.edges.length > MAX_EDGES) return `A map can have at most ${MAX_EDGES} arrows`;
    const nodes = [], ids = new Set();
    for (const raw of body.nodes) {
        const n = cleanNode(raw);
        if (n && !ids.has(n.id)) { ids.add(n.id); nodes.push(n); }
    }
    const edges = [], eids = new Set();
    for (const e of body.edges) {
        if (!e || typeof e !== "object") continue;
        const eid = String(e.id || ""), from = String(e.from || ""), to = String(e.to || "");
        if (!ID.test(eid) || eids.has(eid) || !ids.has(from) || !ids.has(to)) continue;
        eids.add(eid);
        const via = cleanVia(e.via);
        edges.push({ id: eid, from, to, label: str(e.label, 40), ...(via.length ? { via } : {}) });
    }
    return { id, title: str(body.title, 60).trim() || "Untitled map", nodes, edges };
}

exports.handler = async (event) => {
    let db;
    try {
        db = await getDb();
    } catch (e) {
        console.error("flowcharts: database connection failed", e);
        return json(503, { error: "Database connection failed" });
    }
    const maps = db.collection(COLLECTION);
    const params = event.queryStringParameters || {};

    try {
        if (event.httpMethod === "GET") {
            const one = params.id !== undefined;
            if (!one && params.list !== "1" && params.full !== "1") return json(400, { error: "Missing ?list=1 or ?id=" });
            if (one && !ID.test(String(params.id))) return json(400, { error: "Missing map id" });
            if (!(await hasAccount(event))) return UNAUTHORIZED;
            if (one) {
                const map = await maps.findOne({ id: String(params.id) }, { projection: { _id: 0 } });
                if (!map) return json(404, { error: "That map has gone." });
                return json(200, map);
            }
            /* ?list=1: titles and revs only (16 Dec 2026, the bug scan), as
               every map whole in one answer passes Netlify's 6MB limit with a
               few big ones. ?full=1 is the old editor's (flowcharts.js?v=2),
               kept while a cached copy may still ask; drop it once the
               deploy has settled. */
            const projection = params.full === "1" ? { _id: 0 } : { _id: 0, id: 1, title: 1, rev: 1, updatedAt: 1, updatedBy: 1 };
            const list = await maps.find({}, { projection }).sort({ title: 1 }).limit(500).toArray();
            return json(200, list);
        }

        if (!isAuthorized(event)) return UNAUTHORIZED;
        if (!(await canWrite(event))) return await refuseWrite(event);
        const who = usernameFromToken(event) || "";

        if (event.httpMethod === "DELETE") {
            const id = String(params.id || "");
            if (!ID.test(id)) return json(400, { error: "Missing map id" });
            const res = await maps.deleteOne({ id });
            if (!res.deletedCount) return json(404, { error: "That map has gone already." });
            return json(200, { deleted: id });
        }

        if (event.httpMethod !== "PUT") return json(405, { error: "Method not allowed" });
        let body;
        try {
            body = JSON.parse(event.body || "{}");
        } catch (e) {
            return json(400, { error: "Invalid request body" });
        }
        if (!body || typeof body !== "object") return json(400, { error: "Invalid request body" });
        const map = shape(body);
        if (typeof map === "string") return json(400, { error: map });
        const now = new Date().toISOString();
        const base = body._baseRev === undefined || body._baseRev === null ? null : Number(body._baseRev);

        await ensureUniqueIndex(maps, "id");
        const before = await maps.findOne({ id: map.id });
        if (!before) {
            if (base) return json(409, { error: "This map was deleted somewhere else.", gone: true });
            const record = { ...map, rev: 1, createdAt: now, createdBy: who, updatedAt: now, updatedBy: who };
            try {
                await maps.insertOne(record);
            } catch (e) {
                if (e && e.code === 11000) return json(409, { error: CONFLICT });
                throw e;
            }
            const { _id, ...clean } = record;
            return json(201, clean);
        }
        if (base !== null && base !== revOf(before)) return json(409, { error: CONFLICT });
        const result = await maps.findOneAndUpdate(
            { id: map.id, rev: before.rev === undefined ? { $exists: false } : before.rev },
            { $set: { ...map, rev: revOf(before) + 1, updatedAt: now, updatedBy: who } },
            { returnDocument: "after", projection: { _id: 0 } }
        );
        const saved = result && (result.value !== undefined ? result.value : result);
        if (!saved || !saved.id) return json(409, { error: CONFLICT });
        return json(200, saved);
    } catch (e) {
        if (isAuthUnavailable(e)) return AUTH_UNAVAILABLE;
        console.error("flowcharts: request failed", e);
        return json(500, { error: "Something went wrong with the maps. Try again in a minute." });
    }
};

exports.shape = shape;
/* Failures reported to /warren's Errors tab: see withErrorReporting in _errors.js. */
exports.handler = require("./_errors").withErrorReporting("flowcharts", exports.handler);
