/* Converting a maze to an event and back (netlify/functions/convert.js, 12 Dec 2026), and share.js
   forwarding the old addresses, against an in-memory database: nothing here reaches the real one
   (local dev points at production Mongo).  node tools/test-convert.js */
"use strict";
const Module = require("module"), path = require("path"), assert = require("assert");
process.env.SESSION_SECRET = "test-secret-only";
const store = {};
const clone = x => x == null ? x : JSON.parse(JSON.stringify(x));
const get = (d, p) => p.split(".").reduce((o, k) => (o == null ? undefined : o[k]), d);
function test(v, cond) {
    if (cond && typeof cond === "object" && !Array.isArray(cond)) {
        if ("$in" in cond) return cond.$in.some(x => (Array.isArray(v) ? v.includes(x) : v === x));
        if ("$exists" in cond) return (v !== undefined) === cond.$exists;
        if ("$ne" in cond) return v !== cond.$ne;
    }
    if (cond === null) return v == null;
    return Array.isArray(v) ? v.includes(cond) || JSON.stringify(v) === JSON.stringify(cond) : v === cond;
}
const matches = (d, q) => Object.entries(q || {}).every(([k, c]) => k === "$or" ? c.some(s => matches(d, s)) : test(get(d, k), c));
let oid = 0;
function apply(d, u) {
    Object.entries(u.$set || {}).forEach(([k, v]) => { d[k] = clone(v); });
    Object.keys(u.$unset || {}).forEach(k => { delete d[k]; });
}
const coll = name => (store[name] = store[name] || [], store[name].forEach(d => { if (d._id === undefined) d._id = "o" + (++oid); }), {
    find(q) { const rows = store[name].filter(d => matches(d, q)).map(clone); return { toArray: async () => rows }; },
    async findOne(q) { return clone(store[name].find(d => matches(d, q))); },
    async countDocuments(q) { return store[name].filter(d => matches(d, q)).length; },
    async insertOne(doc) {
        if (doc.id !== undefined && store[name].some(d => d.id === doc.id)) { const e = new Error("dup"); e.code = 11000; throw e; }
        store[name].push({ _id: "o" + (++oid), ...clone(doc) });
    },
    async updateOne(f, u, o = {}) {
        let d = store[name].find(x => matches(x, f));
        if (!d) {
            if (!o.upsert) return { matchedCount: 0, modifiedCount: 0 };
            d = { _id: f._id || "o" + (++oid) };
            Object.entries(f).forEach(([k, v]) => { if (typeof v !== "object" || v === null) d[k] = v; });
            Object.entries(u.$setOnInsert || {}).forEach(([k, v]) => { d[k] = clone(v); });
            store[name].push(d);
        }
        apply(d, u);
        return { matchedCount: 1, modifiedCount: 1 };
    },
    async updateMany(f, u) { const rows = store[name].filter(x => matches(x, f)); rows.forEach(d => apply(d, u)); return { modifiedCount: rows.length }; },
    async deleteOne(f) { const i = store[name].findIndex(x => matches(x, f)); if (i >= 0) store[name].splice(i, 1); return { deletedCount: i >= 0 ? 1 : 0 }; },
    async deleteMany(f) { const before = store[name].length; store[name] = store[name].filter(x => !matches(x, f)); return { deletedCount: before - store[name].length }; }
});
const fakes = {
    "./_db": { getDb: async () => ({ collection: n => coll(n) }), ensureUniqueIndex: async () => {} },
    "./_auth": {
        isAuthorized: e => ["admin", "viewer"].includes((e.headers || {})["x-admin-token"]),
        hasAccount: async e => ["admin", "viewer"].includes((e.headers || {})["x-admin-token"]),
        canWrite: async e => e.headers["x-admin-token"] === "admin",
        refuseWrite: async () => ({ statusCode: 403, headers: {}, body: JSON.stringify({ error: "view only" }) }),
        UNAUTHORIZED: { statusCode: 401, headers: {}, body: JSON.stringify({ error: "sign in" }) },
        AUTH_UNAVAILABLE: { statusCode: 503, headers: {}, body: "{}" }, isAuthUnavailable: () => false
    },
    "./_errors": { withErrorReporting: (n, f) => f }
};
const load0 = Module._load;
Module._load = function (req, parent, ...r) { if (fakes[req] && parent && /netlify[\\/]functions/.test(parent.filename)) return fakes[req]; return load0.call(this, req, parent, ...r); };
const convert = require(path.join(__dirname, "..", "netlify", "functions", "convert.js"));
const share = require(path.join(__dirname, "..", "netlify", "functions", "share.js"));
const call = async (method, body, token = "admin", qs = {}) => {
    const r = await convert.handler({ httpMethod: method, headers: { "x-admin-token": token }, queryStringParameters: qs, body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: r.statusCode, body: JSON.parse(r.body) };
};
const open = async (p) => {
    const [, kind, slug] = p.split("/");
    const r = await share.handler({ httpMethod: "GET", path: p, rawUrl: "https://x.test" + p, headers: { host: "x.test" }, queryStringParameters: { fresh: "1" } });
    return { status: r.statusCode, to: r.headers && r.headers.Location, kind, slug };
};

(async () => {
    store.rooms = [
        { id: "spooky", name: "Spooky Maze", creator: "Bob", added: "2024-10-31", status: "closed", difficulty: "hard", collab: true,
          slug: "spooky-maze", slugAliases: ["old-spooky"], tags: ["halloween"], gallery: [{ image: "rooms/spooky/a.png" }],
          furni: { "rooms/spooky/a.png": { items: [1] } }, createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-02-01T00:00:00.000Z", changes: ["gallery"] },
        { id: "other", name: "Other", slug: "other", status: "open" }
    ];
    store.events = [
        { id: "busy", title: "Busy", slug: "busy", date: "2026-01-01T20:00:00Z", status: "past" },
        { id: "spooky", title: "Holds the id", slug: "spooky-night", status: "past" }
    ];
    store.event_entries = [{ eventId: "busy", album: { count: 2 } }];
    store.whats_new = [{ id: "o:maze:spooky", type: "override", target: "maze:spooky", day: "2026-01-02" }, { id: "d:maze:spooky", type: "discord", key: "maze:spooky" }];
    store.settings = [{ _id: "site", recentAdded: { pins: [{ key: "maze:spooky", at: "x" }], hidden: [], shown: [], skipAbove: true, kinds: ["maze"] }, recentAddedAt: "a" }];
    store.contributors = [{ id: "c1", mazes: ["spooky", "other"], events: [], count: 2 }];
    store.dead_ends = [{ key: "maze:spooky", type: "maze", recordId: "spooky" }];
    store.picks = [{ kind: "week", type: "maze", recordId: "spooky" }];
    store.articles = [{ id: "a1", mazeId: "spooky" }];

    assert.strictEqual((await call("POST", { from: "maze", id: "spooky", fields: { title: "x" } }, "viewer")).status, 403, "view only");
    assert.strictEqual((await call("POST", { from: "maze", id: "spooky", base: "stale", fields: { title: "x" } })).status, 409, "an old copy");
    assert.strictEqual((await call("POST", { from: "maze", id: "spooky", fields: { title: "" } })).status, 400, "no title");
    assert.strictEqual((await call("POST", { from: "maze", id: "spooky", fields: { title: "S", date: "31/10/2024" } })).status, 400, "a bad date");
    let r = await call("GET", undefined, "admin", { from: "event", id: "busy" });
    assert.deepStrictEqual(r.body.blockers, ["1 entry (1 with albums)"]);
    r = await call("POST", { from: "event", id: "busy", fields: { title: "Busy" } });
    assert.strictEqual(r.status, 409, "an event with entries stays one");
    assert.ok(store.events.some(e => e.id === "busy"));
    console.log("checks: ok");

    r = await call("POST", { from: "maze", id: "spooky", base: "2026-02-01T00:00:00.000Z",
        fields: { title: "Spooky Maze", who: "Bob", date: "2024-10-31T20:00:00Z", endDate: "", status: "past" } });
    assert.strictEqual(r.status, 200, JSON.stringify(r.body));
    const ev = r.body.record;
    assert.ok(!store.rooms.some(x => x.id === "spooky"), "out of the mazes");
    assert.strictEqual(ev.title, "Spooky Maze"); assert.strictEqual(ev.host, "Bob"); assert.strictEqual(ev.status, "past");
    assert.strictEqual(ev.slug, "spooky-maze", "keeps its address");
    assert.strictEqual(ev.id, "spooky-maze", "its id is taken there, so one from its address");
    store.events = store.events.filter(e => e.id !== "spooky");
    const SID = ev.id;
    assert.strictEqual(ev.createdAt, "2026-01-01T00:00:00.000Z", "keeps its What's New day");
    assert.deepStrictEqual(ev.changes, ["gallery"]);
    assert.ok(ev.difficulty === undefined && ev.furni === undefined && ev.name === undefined, "no maze-only fields");
    assert.strictEqual(store.converted_stash[0]._id, "event:" + SID);
    assert.strictEqual(store.converted_stash[0].kept.difficulty, "hard");
    console.log("move: ok");

    assert.strictEqual(store.whats_new[0].target, "event:" + SID); assert.strictEqual(store.whats_new[0].id, "o:event:" + SID);
    assert.strictEqual(store.whats_new[1].key, "event:" + SID); assert.strictEqual(store.whats_new[1].id, "d:event:" + SID);
    assert.strictEqual(store.settings[0].recentAdded.pins[0].key, "event:" + SID);
    assert.deepStrictEqual([store.contributors[0].mazes, store.contributors[0].events], [["other"], [SID]]);
    assert.strictEqual(store.dead_ends[0].key, "event:" + SID);
    assert.deepStrictEqual([store.picks[0].type, store.picks[0].recordId], ["event", SID]);
    assert.strictEqual(store.articles[0].eventId, SID); assert.ok(!("mazeId" in store.articles[0]));
    console.log("references: ok");

    for (const p of ["/maze/spooky-maze", "/maze/old-spooky", "/maze/spooky"]) {
        const o = await open(p);
        assert.strictEqual(o.status, 301, p);
        assert.ok(String(o.to).startsWith("/event/spooky-maze"), `${p} -> ${o.to}`);
    }
    assert.strictEqual((await open("/maze/never-was")).status, 404);
    console.log("forwarding: ok");

    // And back: its maze fields return from the stash, its maze addresses are its own again.
    r = await call("GET", undefined, "admin", { from: "event", id: SID });
    assert.deepStrictEqual(r.body.blockers, []);
    assert.strictEqual(r.body.kept.difficulty, "hard");
    r = await call("POST", { from: "event", id: SID, fields: { title: "Spooky Maze", who: "Bob", added: "2024-10-31", status: "closed", difficulty: "hard", collab: true } });
    assert.strictEqual(r.status, 200, JSON.stringify(r.body));
    const mz = r.body.record;
    assert.strictEqual(mz.id, "spooky"); assert.strictEqual(mz.slug, "spooky-maze");
    assert.ok(mz.slugAliases.includes("old-spooky"), "old address back as an alias");
    assert.deepStrictEqual(mz.furni, { "rooms/spooky/a.png": { items: [1] } }, "furni back");
    assert.ok(!store.events.some(x => x.id === SID));
    await new Promise(res => setTimeout(res, 1100));   // share.js keeps its address list for a second under ?fresh
    assert.strictEqual((await open("/maze/spooky-maze")).status, 200, "the maze answers again");
    const e1 = await open("/event/spooky-maze");
    assert.strictEqual(e1.status, 301); assert.ok(String(e1.to).startsWith("/maze/spooky-maze"), e1.to);
    assert.strictEqual(store.whats_new[0].target, "maze:spooky");
    assert.deepStrictEqual([store.contributors[0].mazes.sort(), store.contributors[0].events], [["other", "spooky"], []]);
    console.log("back again: ok");
    console.log("all ok");
})().catch(e => { console.error(e); process.exit(1); });
