/* The Warren's Flowcharts store (netlify/functions/flowcharts.js) on an
   in-memory database (16 Dec 2026). Never touches the real one.
     - reads need an account: ?list=1 is titles and revs only, ?id= one map
       whole (404 once gone), ?full=1 still every map whole for an old editor;
     - a save makes a map, then needs the rev it was opened at (409 if
       another save came first, or the map was deleted meanwhile);
     - blocks and arrows are rebuilt field by field: ids of the wrong shape,
       repeats and arrows to missing blocks are left out, text is cut to the
       editor's limits, colours are hex only;
     - the 600-block and 2,000-arrow limits;
     - delete, and writes refused without write rights.
   node tools/test-flowcharts.js */
"use strict";
const assert = require("assert");
const path = require("path");
const Module = require("module");
process.env.SESSION_SECRET = "test-only";
for (const k of Object.keys(process.env)) if (/MONGO|BLOBS/i.test(k)) delete process.env[k];

const store = [];
const clone = x => (x == null ? x : JSON.parse(JSON.stringify(x)));
const matches = (d, q) => Object.entries(q || {}).every(([k, v]) => {
    if (v && typeof v === "object" && "$exists" in v) return (d[k] !== undefined) === v.$exists;
    return d[k] === v;
});
const project = (d, p) => {
    if (!p) return d;
    const keep = Object.keys(p).filter(k => p[k] && k !== "_id");
    if (!keep.length) { const o = { ...d }; delete o._id; return o; }
    const o = {};
    keep.forEach(k => { if (d[k] !== undefined) o[k] = d[k]; });
    return o;
};
let nextId = 1;
const coll = {
    find(q, o = {}) {
        let lim = 0, sort = null;
        const api = {
            sort(s) { sort = s; return api; }, limit(n) { lim = n; return api; },
            async toArray() {
                let r = store.filter(d => matches(d, q)).map(d => project(clone(d), o.projection));
                if (sort) { const [[k, dir]] = Object.entries(sort); r.sort((a, b) => (a[k] > b[k] ? 1 : a[k] < b[k] ? -1 : 0) * dir); }
                return lim ? r.slice(0, lim) : r;
            }
        };
        return api;
    },
    async findOne(q, o = {}) { const d = store.find(x => matches(x, q)); return d ? project(clone(d), o.projection) : null; },
    async insertOne(d) {
        if (store.some(x => x.id === d.id)) { const e = new Error("dup"); e.code = 11000; throw e; }
        d._id = nextId++; store.push(clone(d)); return {};
    },
    async deleteOne(q) { const i = store.findIndex(x => matches(x, q)); if (i >= 0) store.splice(i, 1); return { deletedCount: i >= 0 ? 1 : 0 }; },
    async findOneAndUpdate(q, u, o = {}) { const d = store.find(x => matches(x, q)); if (!d) return null; Object.assign(d, clone(u.$set)); return project(clone(d), o.projection); }
};
const WRITERS = new Set(["owner"]), READERS = new Set(["owner", "viewer"]);
const fakes = {
    "./_db": { getDb: async () => ({ collection: () => coll }), ensureUniqueIndex: async () => {} },
    "./_auth": {
        hasAccount: async e => READERS.has(e.headers["x-admin-token"]),
        isAuthorized: e => READERS.has(e.headers["x-admin-token"]),
        canWrite: async e => WRITERS.has(e.headers["x-admin-token"]),
        refuseWrite: async () => ({ statusCode: 403, headers: {}, body: JSON.stringify({ error: "read only" }) }),
        usernameFromToken: e => e.headers["x-admin-token"],
        UNAUTHORIZED: { statusCode: 401, headers: {}, body: JSON.stringify({ error: "Unauthorized" }) },
        AUTH_UNAVAILABLE: { statusCode: 503, headers: {}, body: "{}" }, isAuthUnavailable: () => false
    },
    "./_errors": { withErrorReporting: (n, f) => f }
};
const load0 = Module._load;
Module._load = function (req, parent, ...r) { if (fakes[req] && parent && /netlify[\\/]functions/.test(parent.filename)) return fakes[req]; return load0.call(this, req, parent, ...r); };
const fc = require(path.join(__dirname, "..", "netlify", "functions", "flowcharts.js"));
const call = async (method, qs, body, who = "owner") => {
    const r = await fc.handler({ httpMethod: method, headers: who ? { "x-admin-token": who } : {}, queryStringParameters: qs || {}, body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: r.statusCode, body: JSON.parse(r.body || "{}") };
};
const node = (id, extra) => ({ id, type: "chain", x: 0, y: 0, name: id, ...extra });

(async () => {
    /* reads */
    let r = await call("GET", {});
    assert.strictEqual(r.status, 400, "a read says what it wants");
    r = await call("GET", { list: "1" }, undefined, null);
    assert.strictEqual(r.status, 401, "no account, no list");
    r = await call("GET", { id: "m1" }, undefined, "nobody");
    assert.strictEqual(r.status, 401, "no account, no map");
    r = await call("GET", { id: "bad id!" });
    assert.strictEqual(r.status, 400, "an id of the wrong shape");
    r = await call("GET", { id: "m1" });
    assert.strictEqual(r.status, 404, "a map that isn't there");
    console.log("reads need an account: ok");

    /* make, then save with the rev it was opened at */
    r = await call("PUT", {}, { id: "m1", title: "  Duck Hunt  ", nodes: [node("a"), node("b")], edges: [{ id: "e1", from: "a", to: "b", label: "tp 8" }], _baseRev: null });
    assert.strictEqual(r.status, 201, JSON.stringify(r.body));
    assert.strictEqual(r.body.rev, 1);
    assert.strictEqual(r.body.title, "Duck Hunt");
    assert.strictEqual(r.body._id, undefined, "no database id in the answer");
    r = await call("PUT", {}, { id: "m2", title: "", nodes: [], edges: [] });
    assert.strictEqual(r.body.title, "Untitled map");
    r = await call("PUT", {}, { id: "m1", title: "Duck Hunt", nodes: [node("a", { name: "Start room" }), node("b")], edges: [], _baseRev: 1 });
    assert.strictEqual(r.status, 200, JSON.stringify(r.body));
    assert.strictEqual(r.body.rev, 2);
    assert.strictEqual(r.body.updatedBy, "owner");
    r = await call("PUT", {}, { id: "m1", title: "Stale", nodes: [], edges: [], _baseRev: 1 });
    assert.strictEqual(r.status, 409, "saved somewhere else since");
    r = await call("PUT", {}, { id: "m1", title: "Stale", nodes: [], edges: [], _baseRev: 5 });
    assert.strictEqual(r.status, 409, "a rev from the future is no better");
    r = await call("PUT", {}, { id: "gone1", title: "x", nodes: [], edges: [], _baseRev: 3 });
    assert.strictEqual(r.status, 409, "opened, then deleted somewhere else");
    assert.strictEqual(r.body.gone, true);
    r = await call("PUT", {}, { id: "m1", title: "Again", nodes: [], edges: [], _baseRev: null });
    assert.strictEqual(r.status, 200, "no rev at all: saved over (the editor always sends one)");
    assert.strictEqual(r.body.rev, 3);
    console.log("saves follow the rev: ok");

    /* the list is titles and revs; one map is whole; ?full=1 still works */
    await call("PUT", {}, { id: "m1", title: "Duck Hunt", nodes: [node("a"), node("b")], edges: [{ id: "e1", from: "a", to: "b", label: "" }], _baseRev: 3 });
    r = await call("GET", { list: "1" }, undefined, "viewer");
    assert.strictEqual(r.status, 200);
    assert.deepStrictEqual(r.body.map(m => m.id), ["m1", "m2"], "sorted by title");
    r.body.forEach(m => {
        assert.deepStrictEqual(Object.keys(m).sort(), ["id", "rev", "title", "updatedAt", "updatedBy"], "no blocks in the list: " + Object.keys(m));
    });
    assert.strictEqual(r.body[0].rev, 4);
    r = await call("GET", { id: "m1" }, undefined, "viewer");
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.body.nodes.length, 2);
    assert.strictEqual(r.body.edges.length, 1);
    assert.strictEqual(r.body.rev, 4);
    assert.strictEqual(r.body._id, undefined);
    r = await call("GET", { full: "1" });
    assert.strictEqual(r.status, 200);
    assert.ok(Array.isArray(r.body[0].nodes) && r.body[0].nodes.length === 2, "?full=1 still sends every map whole");
    assert.strictEqual(r.body[0]._id, undefined);
    console.log("list, one map, the old ?full=1: ok");

    /* blocks and arrows are rebuilt field by field */
    const long = "x".repeat(2000);
    r = await call("PUT", {}, {
        id: "m3", title: long, _baseRev: null,
        nodes: [
            node("ok", { type: "nope", x: "12.6", y: 1e9, name: long, rooms: long, teleIn: long, teleOut: long, notes: long, checked: "yes", color: "#AABBCC", extra: "dropped" }),
            node("bad id"), node("ok"), node("hex", { color: "red" }), node("b-2_C", { type: "hub", checked: true, notes: "a\r\nb" }), null, "str"
        ],
        edges: [
            { id: "e1", from: "ok", to: "b-2_C", label: long }, { id: "e1", from: "ok", to: "hex" }, { id: "e2", from: "ok", to: "bad id" },
            { id: "e 3", from: "ok", to: "hex" }, { id: "e4", from: "hex", to: "missing" }, null, { id: "e5", from: "hex", to: "ok" }
        ]
    });
    assert.strictEqual(r.status, 201, JSON.stringify(r.body));
    assert.strictEqual(r.body.title.length, 60);
    assert.deepStrictEqual(r.body.nodes.map(n => n.id), ["ok", "hex", "b-2_C"], "bad ids, repeats and non-objects left out");
    const ok = r.body.nodes[0];
    assert.deepStrictEqual([ok.type, ok.x, ok.y, ok.name.length, ok.rooms.length, ok.teleIn.length, ok.teleOut.length, ok.notes.length, ok.checked, ok.color, ok.extra],
        ["chain", 13, 1e6, 80, 80, 20, 20, 1000, false, "#aabbcc", undefined]);
    assert.strictEqual(r.body.nodes[1].color, undefined, "a colour that isn't hex is dropped");
    assert.strictEqual(r.body.nodes[2].checked, true);
    assert.strictEqual(r.body.nodes[2].notes, "a\nb");
    assert.deepStrictEqual(r.body.edges.map(e => e.id), ["e1", "e5"], "repeated ids, bad ids and arrows to missing blocks left out");
    assert.strictEqual(r.body.edges[0].label.length, 40);
    r = await call("PUT", {}, { id: "m6", _baseRev: null, nodes: [node("a"), node("b")], edges: [
        { id: "e1", from: "a", to: "b", via: [[10.4, 20], ["x", 5], null, [30], [1e9, -40], [null, 3]] },
        { id: "e2", from: "b", to: "a", via: Array.from({ length: 30 }, (_, i) => [i, i]) }, { id: "e3", from: "b", to: "a", via: "no" }] });
    assert.deepStrictEqual(r.body.edges[0].via, [[10, 20], [1e6, -40]], "only whole points are kept");
    assert.strictEqual(r.body.edges[1].via.length, 12, "at most 12 points");
    assert.ok(!("via" in r.body.edges[2]), "an arrow with none has no via");
    console.log("blocks and arrows rebuilt: ok");

    /* limits and shape */
    r = await call("PUT", {}, { id: "m4", nodes: Array.from({ length: 601 }, (_, i) => node("n" + i)), edges: [] });
    assert.strictEqual(r.status, 400, "601 blocks");
    r = await call("PUT", {}, { id: "m4", nodes: Array.from({ length: 600 }, (_, i) => node("n" + i)), edges: Array.from({ length: 2001 }, (_, i) => ({ id: "e" + i, from: "n0", to: "n1" })) });
    assert.strictEqual(r.status, 400, "2,001 arrows");
    r = await call("PUT", {}, { id: "m4", nodes: Array.from({ length: 600 }, (_, i) => node("n" + i)), edges: Array.from({ length: 2000 }, (_, i) => ({ id: "e" + i, from: "n" + (i % 600), to: "n" + ((i + 1) % 600) })) });
    assert.strictEqual(r.status, 201, "600 blocks and 2,000 arrows fit");
    r = await call("GET", { id: "m4" });
    assert.strictEqual(r.body.nodes.length, 600);
    assert.strictEqual(r.body.edges.length, 2000);
    r = await call("GET", { list: "1" });
    assert.ok(JSON.stringify(r.body).length < 2000, "the list stays small with a big map in it");
    r = await call("PUT", {}, { id: "", nodes: [], edges: [] });
    assert.strictEqual(r.status, 400, "no id");
    r = await call("PUT", {}, { id: "m5", nodes: {}, edges: [] });
    assert.strictEqual(r.status, 400, "nodes must be a list");
    r = await fc.handler({ httpMethod: "PUT", headers: { "x-admin-token": "owner" }, queryStringParameters: {}, body: "{not json" });
    assert.strictEqual(r.statusCode, 400, "a body that isn't JSON");
    r = await call("POST", {}, {});
    assert.strictEqual(r.status, 405);
    console.log("limits and shape: ok");

    /* writes need write rights; delete */
    r = await call("PUT", {}, { id: "m9", nodes: [], edges: [] }, "viewer");
    assert.strictEqual(r.status, 403, "a viewer can't save");
    r = await call("DELETE", { id: "m2" }, undefined, "viewer");
    assert.strictEqual(r.status, 403, "or delete");
    r = await call("DELETE", { id: "m2" }, undefined, null);
    assert.strictEqual(r.status, 401);
    r = await call("DELETE", { id: "bad id" });
    assert.strictEqual(r.status, 400);
    r = await call("DELETE", { id: "m2" });
    assert.strictEqual(r.status, 200);
    r = await call("DELETE", { id: "m2" });
    assert.strictEqual(r.status, 404, "gone already");
    r = await call("GET", { id: "m2" });
    assert.strictEqual(r.status, 404);
    r = await call("PUT", {}, { id: "m2", title: "x", nodes: [], edges: [], _baseRev: 1 });
    assert.strictEqual(r.status, 409, "a save of a deleted map doesn't bring it back");
    console.log("rights and delete: ok");

    console.log("\nAll flowcharts checks passed.");
})().catch(e => { console.error(e); process.exit(1); });
