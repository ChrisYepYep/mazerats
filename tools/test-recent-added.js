/* Recently added's pins and hidden (netlify/functions/settings.js, 12 Dec 2026) against an in-memory
   database: nothing here reaches the real one (local dev points at production Mongo).
   node tools/test-recent-added.js */
"use strict";
const Module = require("module"), path = require("path"), assert = require("assert");
process.env.SESSION_SECRET = "test-secret-only";
const store = { settings: [] };
const clone = x => x == null ? x : JSON.parse(JSON.stringify(x));
const matches = (d, q) => Object.entries(q || {}).every(([k, v]) => v === null ? d[k] == null : d[k] === v);
const upd = (d, u) => Object.entries(u.$set || {}).forEach(([k, v]) => { d[k] = clone(v); });
const coll = name => (store[name] = store[name] || [], {
    find: () => ({ toArray: async () => clone(store[name]) }),      // the events, none hidden (tools/test-event-hide.js has one that is)
    async findOne(q) { return clone(store[name].find(d => matches(d, q))); },
    async updateOne(f, u, o = {}) { let d = store[name].find(x => matches(x, f)); if (!d) { if (!o.upsert) return { matchedCount: 0 }; d = { ...f }; store[name].push(d); } upd(d, u); return { matchedCount: 1 }; }
});
const fakes = {
    "./_db": { getDb: async () => ({ collection: n => coll(n) }) },
    "./_auth": {
        isAuthorized: e => ["admin", "viewer"].includes(e.headers["x-admin-token"]),
        hasAccount: async e => ["admin", "viewer"].includes(e.headers["x-admin-token"]),
        canWrite: async e => e.headers["x-admin-token"] === "admin",
        refuseWrite: async () => ({ statusCode: 403, headers: {}, body: JSON.stringify({ error: "view only" }) }),
        UNAUTHORIZED: { statusCode: 401, headers: {}, body: JSON.stringify({ error: "sign in" }) },
        AUTH_UNAVAILABLE: { statusCode: 503, headers: {}, body: "{}" }, isAuthUnavailable: () => false
    },
    "./_errors": { withErrorReporting: (n, f) => f }
};
const load0 = Module._load;
Module._load = function (req, parent, ...r) { if (fakes[req] && parent && /netlify[\\/]functions/.test(parent.filename)) return fakes[req]; return load0.call(this, req, parent, ...r); };
const fn = require(path.join(__dirname, "..", "netlify", "functions", "settings.js"));
let n = 0;
const call = async (method, body, token = "admin") => {
    const r = await fn.handler({ httpMethod: method, headers: { host: "x.test", "x-admin-token": token }, queryStringParameters: { fresh: String(++n) }, body: body === undefined ? undefined : JSON.stringify(body), path: "/" });
    return { status: r.statusCode, body: JSON.parse(r.body) };
};

(async () => {
    let r = await call("GET", undefined, "");
    assert.deepStrictEqual(r.body.recentAdded, { pins: [], hidden: [], shown: [], skipAbove: true, kinds: ["maze", "event", "guide", "article"] }, "nothing set reads as empty");
    assert.strictEqual(r.body.recentAddedAt, "");

    assert.strictEqual((await call("PUT", { recentAdded: { pins: [], hidden: [] } }, "")).status, 401, "no token");
    assert.strictEqual((await call("PUT", { recentAdded: { pins: [], hidden: [] } }, "viewer")).status, 403, "view only");
    assert.strictEqual((await call("PUT", { recentAdded: { pins: [] }, landingState: "enter" })).status, 400, "on its own");
    assert.strictEqual((await call("PUT", { recentAdded: { pins: [{ key: "room:x" }] } })).status, 400, "a kind it can't show");
    assert.strictEqual((await call("PUT", { recentAdded: { pins: [{ key: "maze:<x>" }] } })).status, 400, "markup in a key");
    assert.strictEqual((await call("PUT", { recentAdded: { pins: [1, 2, 3, 4, 5].map(i => ({ key: "maze:m" + i })) } })).status, 400, "five pins");
    console.log("checks: ok");

    r = await call("PUT", { recentAdded: { pins: [{ key: "article:a1", at: "2026-12-10T10:00:00.000Z" }, { key: "maze:m1" }, { key: "maze:m1" }], hidden: ["event:e1", "maze:m1", "event:e1"] }, recentAddedBase: "" });
    assert.strictEqual(r.status, 200, JSON.stringify(r.body));
    assert.deepStrictEqual(r.body.recentAdded.pins.map(p => p.key), ["article:a1", "maze:m1"], "order kept, twice once");
    assert.strictEqual(r.body.recentAdded.pins[0].at, "2026-12-10T10:00:00.000Z", "a pin keeps its day");
    assert.ok(!isNaN(Date.parse(r.body.recentAdded.pins[1].at)), "a new pin is stamped");
    assert.deepStrictEqual(r.body.recentAdded.hidden, ["event:e1"], "a pinned key is not hidden too");
    const stamp = r.body.recentAddedAt;
    console.log("save: ok");

    r = await call("GET", undefined, "");
    assert.deepStrictEqual(r.body.recentAdded.hidden, ["event:e1"], "visitors read it");
    assert.strictEqual(r.body.recentAddedAt, stamp);

    // Saved over an older copy: refused with what is there now.
    r = await call("PUT", { recentAdded: { pins: [], hidden: [] }, recentAddedBase: "" });
    assert.strictEqual(r.status, 409, "an old base");
    assert.deepStrictEqual(r.body.recentAdded.pins.map(p => p.key), ["article:a1", "maze:m1"]);
    r = await call("PUT", { recentAdded: { pins: [], hidden: [] }, recentAddedBase: stamp });
    assert.strictEqual(r.status, 200, "the base it read");
    // The rest of the document is untouched by it.
    await call("PUT", { landingState: "enter" });
    r = await call("GET", undefined, "");
    assert.strictEqual(r.body.landingState, "enter");
    assert.deepStrictEqual(r.body.recentAdded, { pins: [], hidden: [], shown: [], skipAbove: true, kinds: ["maze", "event", "guide", "article"] });
    console.log("conflict: ok");

    // Shown anyway, the spotlight rule and the kinds (12 Dec 2026).
    r = await call("GET", undefined, "");
    r = await call("PUT", { recentAdded: { pins: [{ key: "maze:p" }], hidden: ["event:h"], shown: ["article:s", "article:s", "event:h"], skipAbove: false, kinds: ["article", "maze"] }, recentAddedBase: r.body.recentAddedAt });
    assert.strictEqual(r.status, 200, JSON.stringify(r.body));
    assert.deepStrictEqual(r.body.recentAdded.shown, ["article:s"], "once, and not if hidden");
    assert.strictEqual(r.body.recentAdded.skipAbove, false);
    assert.deepStrictEqual(r.body.recentAdded.kinds, ["maze", "article"], "kinds in their own order");
    assert.strictEqual((await call("PUT", { recentAdded: { kinds: ["room"] }, recentAddedBase: r.body.recentAddedAt })).status, 400, "a kind it hasn't");
    assert.strictEqual((await call("PUT", { recentAdded: { skipAbove: "no" }, recentAddedBase: r.body.recentAddedAt })).status, 400, "skipAbove not a yes/no");
    r = await call("PUT", { recentAdded: { kinds: [] }, recentAddedBase: r.body.recentAddedAt });
    assert.deepStrictEqual(r.body.recentAdded.kinds, [], "none: pins only");
    console.log("options: ok");
    console.log("all ok");
})().catch(e => { console.error(e); process.exit(1); });
