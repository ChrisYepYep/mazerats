/* The prize wheel's server side, on an in-memory database (30 Nov 2026, the
   bug scan). Never touches the real one.
     - a name with eleven or more approved entries can still be spun
       (event-entries.js ENTRY_IDS_MAX);
     - an article's rebuild of a draw from before the wheel kept its slices
       (_article-embeds.js bindWheels) uses the same grouped, ordered list as
       the Warren's preview (event-entries.js approvedEntrants, the names read).
   node tools/test-wheel-entries.js */
"use strict";
const assert = require("assert");
const path = require("path");
const Module = require("module");
process.env.SESSION_SECRET = "test-only";
for (const k of Object.keys(process.env)) if (/MONGO|BLOBS/i.test(k)) delete process.env[k];

const store = { event_entries: [], event_entry_draws: [], events: [{ id: "ev1", title: "The Draw" }], event_entry_prizes: [] };
const get = (d, k) => k.split(".").reduce((o, p) => (o == null ? undefined : o[p]), d);
const test = (v, c) => {
    if (c && typeof c === "object" && !Array.isArray(c)) {
        if ("$in" in c) return c.$in.includes(v === undefined ? null : v);
        if ("$exists" in c) return (v !== undefined) === c.$exists;
    }
    if (c === null) return v === null || v === undefined;
    return v === c;
};
const matches = (d, q) => Object.entries(q || {}).every(([k, v]) => test(get(d, k), v));
const clone = x => (x == null ? x : JSON.parse(JSON.stringify(x)));
function coll(name) {
    const S = () => (store[name] = store[name] || []);
    const c = {
        find(q) {
            let sort = null, lim = 0;
            const api = {
                sort(s) { sort = s; return api; }, limit(n) { lim = n; return api; }, project() { return api; },
                async toArray() {
                    let r = clone(S().filter(d => matches(d, q)));
                    if (sort) { const [[k, dir]] = Object.entries(sort); r.sort((a, b) => (a[k] > b[k] ? 1 : a[k] < b[k] ? -1 : 0) * dir); }
                    return lim ? r.slice(0, lim) : r;
                }
            };
            return api;
        },
        async findOne(q) { return clone(S().find(d => matches(d, q)) || null); },
        async countDocuments(q) { return S().filter(d => matches(d, q)).length; },
        async updateOne(f, u, o = {}) {
            let d = S().find(x => matches(x, f));
            if (!d) { if (!o.upsert) return { matchedCount: 0 }; d = { ...f }; S().push(d); Object.assign(d, clone(u.$setOnInsert || {})); }
            Object.assign(d, clone(u.$set || {}));
            return { matchedCount: 1 };
        },
        async updateMany() { return { matchedCount: 0 }; },
        async createIndex() {}
    };
    return c;
}
const db = { collection: coll };
const fakes = {
    "./_db": { getDb: async () => db, ensureUniqueIndex: async () => {}, ensureIndex: async () => {} },
    "./_auth": {
        hasAccount: async e => e.headers["x-admin-token"] === "admin", canWrite: async e => e.headers["x-admin-token"] === "admin",
        refuseWrite: async () => ({ statusCode: 403, headers: {}, body: "{}" }), roleOf: async () => "owner", WRITE_SCOPES: {},
        usernameFromToken: () => "tester", isAuthorized: e => e.headers["x-admin-token"] === "admin",
        UNAUTHORIZED: { statusCode: 401, headers: {}, body: "{}" }, AUTH_UNAVAILABLE: { statusCode: 503, headers: {}, body: "{}" }, isAuthUnavailable: () => false
    },
    "./_errors": { withErrorReporting: (n, f) => f }
};
const load0 = Module._load;
Module._load = function (req, parent, ...r) { if (fakes[req] && parent && /netlify[\\/]functions/.test(parent.filename)) return fakes[req]; return load0.call(this, req, parent, ...r); };
const FN = path.join(__dirname, "..", "netlify", "functions");
const entries = require(path.join(FN, "event-entries.js"));
const embeds = require(path.join(FN, "_article-embeds.js"));
const WheelDraw = require(path.join(__dirname, "..", "js", "wheel-draw.js")).WheelDraw;
const call = async (method, qs, body) => {
    const r = await entries.handler({ httpMethod: method, headers: { host: "x.test", "x-admin-token": "admin", "x-nf-client-connection-ip": "203.0.113.5" }, queryStringParameters: qs, body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: r.statusCode, body: JSON.parse(r.body || "{}") };
};

(async () => {
    /* twelve approved entries under one Habbo name, in several spellings, and two other entrants */
    let t = Date.parse("2026-11-01T00:00:00Z");
    const add = (id, habboName, status = "reviewed") => store.event_entries.push({ id, eventId: "ev1", habboName, status, createdAt: new Date(t += 1000).toISOString() });
    add("b1", "Bob");
    for (let i = 0; i < 12; i++) add("a" + i, i % 2 ? "ALICE" : "Alice");
    add("c1", "Carol", "winner");
    add("x1", "Rejected", "rejected");

    let r = await call("GET", { names: "1", event: "ev1" });
    assert.strictEqual(r.status, 200, JSON.stringify(r.body));
    assert.deepStrictEqual(r.body.entrants.map(e => e.name), ["Bob", "Alice", "Carol"], "grouped by name, in the order they first entered");
    const alice = r.body.entrants.find(e => e.name === "Alice");
    assert.strictEqual(alice.entryIds.length, 12);

    r = await call("PUT", { action: "spin", id: "spin-test-0001" }, { eventId: "ev1", slices: r.body.entrants.map(e => ({ name: e.name, entryIds: e.entryIds })) });
    assert.strictEqual(r.status, 201, "a name with twelve entries spins: " + JSON.stringify(r.body));
    assert.ok(["Bob", "Alice", "Carol"].includes(r.body.draw.name));
    console.log("spin with 12 entries under one name: ok");

    /* an old draw (no replay kept), saved as the winner: rebuilt from the same list as the preview */
    store.event_entry_draws.push({ id: "old-draw-0001", eventId: "ev1", name: "Carol", status: "saved", onWheel: 3, drawnAt: "2026-10-20T00:00:00Z" });
    const row = store.event_entry_draws.find(d => d.id === "old-draw-0001");
    const preview = WheelDraw.snapshot(clone(row), "The Draw", (await entries.approvedEntrants(db, "ev1")).entrants.map(x => x.name));
    const out = await embeds.bindWheels(db, [{ type: "wheel", attrs: { ref: "wheel-old", draw: "old-draw-0001" } }], {}, null);
    assert.ok(!out.error, JSON.stringify(out));
    const published = out.embedData["wheel-old"];
    assert.deepStrictEqual(published.names, preview.names, "the article's wheel is the preview's, slice for slice");
    assert.ok(!published.names.includes("ALICE") && published.names.filter(n => n === "Alice").length === 1, "one slice per name");
    assert.ok(!published.names.includes("Rejected"));
    console.log("old draw rebuilt as the preview: ok");
    console.log("ALL GOOD");
})().catch(e => { console.error(e); process.exit(1); });
