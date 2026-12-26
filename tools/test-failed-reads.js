/* A read, count or picture delete that FAILS is not "none" (26 Dec 2026, the second bug scan): nothing may be deleted,
   overwritten, dropped or refused for good on the strength of it. One stand-in database and picture store, each able to
   fail on cue; nothing here reaches the real ones.
     node tools/test-failed-reads.js
   MR_ROOT=<a copy of the site> runs it against that copy instead (to see it fail on older code). */
"use strict";
const Module = require("module"), path = require("path"), assert = require("assert");
const FN = path.join(process.env.MR_ROOT || path.join(__dirname, ".."), "netlify", "functions");
process.env.SESSION_SECRET = "test-secret-only";
const clone = x => (x == null ? x : structuredClone(x));

// ---------- the stand-ins
let store = {}, oid = 0, fail = () => false, blobs = new Map(), blobFail = () => false, blobSets = 0, saidRole = "owner";
const down = () => Object.assign(new Error("connection timed out"), { name: "MongoNetworkTimeoutError" });
const at = (d, p) => p.split(".").reduce((o, k) => (o == null ? undefined : Array.isArray(o) && !/^\d+$/.test(k) ? o.map(x => x && x[k]) : o[k]), d);
const isOps = c => c && typeof c === "object" && !Array.isArray(c) && !(c instanceof Date) && Object.keys(c).some(k => k[0] === "$");
const same = (v, c) => (c === null ? v == null : Array.isArray(v) ? v.includes(c) : v === c);
const op = (v, o, x) => {
    if (o === "$in") return x.some(y => same(v, y));
    if (o === "$exists") return (v !== undefined) === x;
    if (o === "$ne") return !same(v, x);
    if (o === "$lt") return v != null && v < x;
    if (o === "$lte") return v != null && v <= x;
    if (o === "$gt") return v != null && v > x;
    if (o === "$gte") return v != null && v >= x;
    if (o === "$regex") return new RegExp(x).test(v || "");
    if (o === "$options") return true;
    throw new Error("stand-in: " + o);
};
const matches = (d, q) => Object.entries(q || {}).every(([k, c]) => k === "$or" ? c.some(s => matches(d, s)) : k === "$and" ? c.every(s => matches(d, s))
    : isOps(c) ? Object.entries(c).every(([o, x]) => op(at(d, k), o, x)) : same(at(d, k), c));
const set = (d, p, v) => { const ks = p.split("."), last = ks.pop(); let o = d; for (const k of ks) o = o[k] = o[k] || {}; o[last] = clone(v); };
function apply(d, u, fresh) {
    if (fresh) Object.entries(u.$setOnInsert || {}).forEach(([k, v]) => set(d, k, v));
    Object.entries(u.$set || {}).forEach(([k, v]) => { if (!k.includes("$[")) set(d, k, v); });
    Object.keys(u.$unset || {}).forEach(k => { delete d[k]; });
    Object.entries(u.$inc || {}).forEach(([k, v]) => set(d, k, (at(d, k) || 0) + v));
}
const coll = n => {
    store[n] = store[n] || [];
    store[n].forEach(d => { if (d._id === undefined) d._id = "o" + (++oid); });
    const ask = (what, q) => { if (fail(n, what, q)) throw down(); };
    const upsert = (q, u, o) => {
        let d = store[n].find(x => matches(x, q)), fresh = false;
        if (!d) { if (!o.upsert) return null; d = { _id: q._id || "o" + (++oid) }; Object.entries(q).forEach(([k, v]) => { if (k[0] !== "$" && !isOps(v)) d[k] = v; }); store[n].push(d); fresh = true; }
        apply(d, u, fresh); return d;
    };
    return {
        collectionName: n,
        find(q) { let by = null, max = Infinity; const c = { sort: s => (by = Object.entries(s)[0], c), limit: m => (max = m, c), skip: () => c, project: () => c,
            toArray: async () => { ask("find", q); let r = store[n].filter(d => matches(d, q)); if (by) r = r.slice().sort((a, b) => (a[by[0]] < b[by[0]] ? -1 : 1) * by[1]); return r.slice(0, max).map(clone); } }; return c; },
        async findOne(q) { ask("findOne", q); return clone(store[n].find(d => matches(d, q))) || null; },
        async countDocuments(q) { ask("count", q); return store[n].filter(d => matches(d, q)).length; },
        async distinct(f) { return [...new Set(store[n].map(d => d[f]))]; },
        async insertOne(doc) { if (store[n].some(d => (doc.id !== undefined && d.id === doc.id) || (doc._id !== undefined && d._id === doc._id))) throw Object.assign(new Error("dup"), { code: 11000 }); store[n].push({ _id: "o" + (++oid), ...clone(doc) }); return {}; },
        async updateOne(q, u, o = {}) { ask("update", q); const d = upsert(q, u, o); return { matchedCount: d ? 1 : 0, modifiedCount: d ? 1 : 0 }; },
        async updateMany(q, u) { const r = store[n].filter(x => matches(x, q)); r.forEach(d => apply(d, u)); return { matchedCount: r.length, modifiedCount: r.length }; },
        async findOneAndUpdate(q, u, o = {}) { return clone(upsert(q, u, o)); },
        async findOneAndDelete(q) { const i = store[n].findIndex(x => matches(x, q)); return i < 0 ? null : clone(store[n].splice(i, 1)[0]); },
        async deleteOne(q) { const i = store[n].findIndex(x => matches(x, q)); if (i >= 0) store[n].splice(i, 1); return { deletedCount: i >= 0 ? 1 : 0 }; },
        async deleteMany(q) { const b = store[n].length; store[n] = store[n].filter(x => !matches(x, q)); return { deletedCount: b - store[n].length }; },
        async createIndex() {}, async indexes() { return []; }
    };
};
const noAnswer = () => Object.assign(new Error("the picture store didn't answer"), { blobsTimedOut: true });
const blobStore = () => ({
    get: async k => { if (blobFail("get", k)) throw noAnswer(); return clone(blobs.get(k)) ?? null; },
    getMetadata: async k => (blobs.has(k) ? {} : null),
    set: async (k, v) => { blobs.set(k, v); }, setJSON: async (k, v) => { blobSets++; blobs.set(k, clone(v)); },
    delete: async k => { if (blobFail("delete", k)) throw noAnswer(); blobs.delete(k); },
    list: async ({ prefix }) => ({ blobs: [...blobs.keys()].filter(k => k.startsWith(prefix)).map(key => ({ key })) })
});
const ok = async () => true, res = s => ({ statusCode: s, headers: {}, body: "{}" });
const fakes = {
    "./_db": { getDb: async () => ({ collection: coll }), ensureUniqueIndex: ok, ensureIndex: ok, ensureTtlIndex: ok },
    "./_auth": { isAuthorized: () => true, hasAccount: ok, canWrite: ok, isOwner: ok, isOwnerWrite: ok, hasLiveSession: ok, roleOf: async () => saidRole, liveSessionRole: async () => saidRole,
        usernameFromToken: () => "tester", sessionOf: () => "s", refuseWrite: async () => res(403), isAuthUnavailable: () => false, WRITE_SCOPES: { owner: ["site"] },
        forbidden: () => res(403), UNAUTHORIZED: res(401), NOT_OWNER: res(403), AUTH_UNAVAILABLE: res(503) },
    "./_errors": { withErrorReporting: (n, f) => f },
    "./_audit": { record: ok, audit: ok, clientIp: () => "203.0.113.9", agentOf: () => "" },
    "./_blobs": { blobStore, openStore: blobStore }
};
const load0 = Module._load;
Module._load = function (req, parent, ...r) {
    const k = req.replace(/\.js$/, "");
    if (fakes[k] && parent && /netlify[\\/]functions/.test(parent.filename)) return fakes[k];
    return load0.call(this, req, parent, ...r);
};
console.error = console.warn = () => {};
const fn = name => require(path.join(FN, name + ".js"));
const fresh = name => { delete require.cache[require.resolve(path.join(FN, name + ".js"))]; return fn(name); };
const call = async (f, method, body, qs = {}, headers = {}) => {
    const r = await f.handler({ httpMethod: method, path: "/", rawUrl: "https://x.test/", headers: { host: "x.test", ...headers }, queryStringParameters: qs, body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: r.statusCode, body: r.isBase64Encoded ? null : JSON.parse(r.body || "null"), headers: r.headers || {} };
};
const reset = s => { store = clone(s); blobs = new Map(); fail = () => false; blobFail = () => false; blobSets = 0; };

const tests = {
    "event delete: a failed count, prize or settings read deletes nothing": async () => {
        const events = fn("events");
        for (const [c, what] of [["event_entries", "count"], ["event_entry_draws", "count"], ["event_entry_prizes", "findOne"], ["event_entries_config", "findOne"], ["event_album_drafts", "count"]]) {
            reset({ events: [{ id: "duck", title: "Duck", slug: "duck" }], event_entries: [{ eventId: "duck" }] });
            fail = (n, w) => n === c && w === what;
            const r = await call(events, "DELETE", undefined, { id: "duck" });
            assert.strictEqual(r.status, 503, c); assert.match(r.body.error, /nothing was deleted\. Try again/);
            assert.strictEqual(store.events.length, 1, c + ": still there");
            assert.ok(!(store.retired_addresses || []).length, "and its address not given up");
        }
        fail = () => false;
        assert.strictEqual((await call(events, "DELETE", undefined, { id: "duck" })).status, 409, "answered again, its entry is seen");
        store.event_entries = [];
        assert.strictEqual((await call(events, "DELETE", undefined, { id: "duck" })).status, 200, "and one with none still deletes");
    },
    "convert: a failed count moves nothing": async () => {
        reset({ events: [{ id: "duck", title: "Duck", slug: "duck" }], rooms: [], event_entries: [{ eventId: "duck" }] });
        fail = (n, w) => n === "event_entries" && w === "count";
        const r = await call(fn("convert"), "POST", { from: "event", id: "duck", fields: { title: "Duck" } });
        assert.strictEqual(r.status, 503); assert.match(r.body.error, /nothing was changed\. Try again/);
        assert.deepStrictEqual([store.events.length, store.rooms.length], [1, 0]);
        assert.ok(!("converting" in store.events[0]), "no claim left on it");
    },
    "convert: what was put aside survives a failed read of it": async () => {
        const put = { _id: "event:duck", kind: "maze", fromId: "duckm", kept: { furni: { "a.png": { items: [1] } }, difficulty: "hard" } };
        for (const nth of [1, 2]) {      // before the claim, and again after it
            reset({ events: [{ id: "duck", title: "Duck", slug: "duck" }], rooms: [], converted_stash: [put] });
            let n = 0; fail = (c, w) => c === "converted_stash" && w === "findOne" && ++n === nth;
            const r = await call(fn("convert"), "POST", { from: "event", id: "duck", fields: { title: "Duck" } });
            assert.strictEqual(r.status, 503, "read " + nth);
            assert.deepStrictEqual([store.events.length, store.rooms.length, store.converted_stash.length], [1, 0, 1]);
            assert.ok(!("converting" in store.events[0]), "claim off");
        }
        fail = () => false;
        assert.strictEqual((await call(fn("convert"), "POST", { from: "event", id: "duck", fields: { title: "Duck" } })).status, 200);
        assert.deepStrictEqual(store.rooms[0].furni, put.kept.furni, "and comes back on the next try");
    },
    "maze save: a failed read of the stored maze saves nothing": async () => {
        reset({ rooms: [{ id: "m1", name: "Maze", slug: "maze", status: "open", updatedAt: "2026-12-02T00:00:00.000Z" }] });
        let once = true; fail = (n, w) => n === "rooms" && w === "findOne" && once && !(once = false);
        const body = { id: "m1", name: "Maze Two", slug: "brand-new", slugManual: true, status: "open", _baseUpdatedAt: "2026-12-02T00:00:00.000Z" };
        const r = await call(fn("rooms"), "PUT", body);
        assert.strictEqual(r.status, 503); assert.match(r.body.error, /Try again/);
        assert.strictEqual(store.rooms[0].name, "Maze");
        assert.strictEqual((await call(fn("rooms"), "PUT", body)).status, 200);
        assert.strictEqual(store.rooms[0].slug, "brand-new", "the new address is kept on the next try");
    },
    "furni catalogue: a store that doesn't answer never replaces the stored copy": async () => {
        const seed = require(path.join(FN, "_furni-catalogue-seed.json")), names = Object.keys(seed.furni);
        const good = clone(seed); good.fetchedAt = Date.now() - 3600e3;
        good.furni.new_one = { c: "new_one", r: 1, t: 20800, n: "New one", m: "", u: "https://furniindex.com/new", d: "2026-12-20", i: 1 };
        reset({}); 
        let asked = 0; const fetch0 = globalThis.fetch;
        globalThis.fetch = async u => { asked++; const s = String(u);
            if (s.endsWith("index.json")) return new Response(JSON.stringify({ classNames: [...names, "new_one"] }));
            if (s.includes("/latest/")) return new Response(JSON.stringify({ results: [] }));
            return new Response(JSON.stringify({ classname: decodeURIComponent(s.split("/").pop()), revision: 1, visualizations: {} })); };
        try {
            const cat = fresh("furni-catalogue");
            blobs.set("x", 1); const real = blobs.get.bind(blobs); blobs.get = k => (k === "x" ? 1 : good);
            blobFail = w => w === "get";
            const listed = await cat.getCatalogue();
            assert.ok(listed.items.length > 1000 && listed.unread, "the shipped copy stands in");
            assert.deepStrictEqual([asked, blobSets], [0, 0], "nothing asked, nothing saved over it");
            const r = await call(cat, "GET", undefined, { refresh: "1" });
            assert.strictEqual(r.status, 503); assert.match(r.body.error, /nothing was changed\. Try again/);
            assert.deepStrictEqual([asked, blobSets], [0, 0]);
            const pub = await cat.handler({ httpMethod: "GET", headers: {}, queryStringParameters: {} });
            assert.strictEqual(pub.statusCode, 200); assert.ok(!pub.headers["Netlify-CDN-Cache-Control"], "not held at the edge");
            blobFail = () => false;
            assert.ok((await cat.getCatalogue()).items.some(i => i.className === "new_one"), "read again, the good copy");
            blobFail = w => w === "get";
            assert.ok((await cat.getCatalogue()).items.some(i => i.className === "new_one"), "and it stands in from then on");
            blobs.get = real;
        } finally { globalThis.fetch = fetch0; }
    },
    "wizard: past the limit a right code is refused by every copy, and only for that network": async () => {
        reset({ wizard: [{ kind: "reveal", id: "r", name: "r", code: "dissendium", rooms: [], paths: [], enabled: true }] });
        const ip = a => ({ "x-nf-client-connection-ip": a }), one = fresh("wizard"), guess = (w, code, a) => call(w, "POST", { action: "unlock", code }, {}, ip(a));
        // A clock minute's count: not across its end.
        if (Date.now() % 60000 > 57000) await new Promise(r => setTimeout(r, 60100 - Date.now() % 60000));
        for (let i = 0; i < 12; i++) assert.strictEqual((await guess(one, "wrongcode" + i, "203.0.113.9")).status, 200, "miss " + i);
        assert.strictEqual((await guess(one, "dissendium", "203.0.113.9")).status, 429, "this copy");
        const two = fresh("wizard");
        assert.strictEqual((await guess(two, "dissendium", "203.0.113.9")).status, 429, "a copy that saw none of them");
        const other = await guess(two, "dissendium", "198.51.100.7");
        assert.deepStrictEqual([other.status, other.body.ok], [200, true], "another visitor's code still opens");
        assert.ok(!store.rate_limits.some(r => r.n !== 12), "asking costs nobody a try");
        fail = n => n === "rate_limits";
        assert.strictEqual((await guess(fresh("wizard"), "dissendium", "198.51.100.8")).status, 200, "a count that can't be read stops nobody");
    },
    "Missing Pieces: a picture the store didn't delete keeps its record, and the sweep has another go": async () => {
        const dl = fn("dead-end-leads"), when = new Date(Date.now() - 3 * 86400000);
        const seed = () => { reset({ dead_end_leads: [{ id: "l1", type: "maze", recordId: "m1", status: "new", createdAt: when.toISOString(), images: [{ key: "leads/1.png" }, { key: "leads/2.png" }] }],
            dead_end_uploads: ["leads/1.png", "leads/2.png"].map(key => ({ key, claimed: true, at: when })) }); blobs.set("leads/1.png", 1); blobs.set("leads/2.png", 1); };
        for (const [what, go] of [["reject", () => call(dl, "PATCH", { id: "l1", status: "rejected", seen: "new" })], ["delete", () => call(dl, "DELETE", undefined, { id: "l1" })]]) {
            seed(); blobFail = (w, k) => w === "delete" && k === "leads/1.png";
            const r = await go();
            assert.strictEqual(r.status, 200, what + JSON.stringify(r.body));
            if (what === "reject") assert.strictEqual(r.body.imagesDeleted, 1, "says how many really went");
            assert.deepStrictEqual(store.dead_end_uploads.map(u => [u.key, u.claimed]), [["leads/1.png", false]], what);
            await call(dl, "GET", undefined, {});            // the queue opened: swept, still failing
            assert.strictEqual(store.dead_end_uploads.length, 1, "still on the list");
            blobFail = () => false;
            await call(dl, "GET", undefined, {});
            assert.deepStrictEqual([store.dead_end_uploads.length, blobs.size], [0, 0], "gone once the store answers");
        }
    },
    "Fallin' Furni level: a failed read of its old versions doesn't start again at 0": async () => {
        reset({ ff_levels: [], ff_level_versions: [{ _id: "lounge:6", id: "lounge", rev: 6 }] });
        fail = (n, w) => n === "ff_level_versions" && w === "find";
        const ff = fn("ff-levels");
        assert.strictEqual((await call(ff, "POST", { id: "lounge", name: "Lounge" })).status, 503);
        await assert.rejects(ff.writeLevel({ collection: coll }, "lounge", { name: "Lounge" }, { upsert: true }));
        assert.strictEqual(store.ff_levels.length, 0);
        fail = () => false;
        const r = await call(ff, "POST", { id: "lounge", name: "Lounge" });
        assert.deepStrictEqual([r.status, r.body.rev], [201, 7]);
    },
    "forget a player: a failed read of their look forgets nothing yet": async () => {
        reset({ players: [{ id: "123456789012345678", name: "x", hallwayLook: { figure: "hd-180-1" } }], player_state: [{ playerId: "123456789012345678" }] });
        let n = 0; fail = (c, w) => c === "players" && w === "findOne" && ++n === 2;
        const r = await call(fn("player-forget"), "POST", { id: "123456789012345678", confirm: true });
        assert.strictEqual(r.status, 503); assert.deepStrictEqual([store.players.length, store.player_state.length], [1, 1]);
    },
    "image hosting: a small copy that won't delete keeps the picture's record": async () => {
        const rec = { file: "a/b.png", key: "hosted/a/b.png", thumbKey: "hosted/.small/a/b-12345678.jpg" };
        reset({ hosted_images: [rec] }); blobs.set(rec.key, 1); blobs.set(rec.thumbKey, 1);
        blobFail = (w, k) => w === "delete" && k === rec.thumbKey;
        assert.ok((await call(fn("hosted-images"), "DELETE", undefined, { file: rec.file })).status >= 500);
        assert.deepStrictEqual([store.hosted_images.length, blobs.size], [1, 2]);
        blobFail = () => false;
        assert.strictEqual((await call(fn("hosted-images"), "DELETE", undefined, { file: rec.file })).status, 200);
        assert.deepStrictEqual([store.hosted_images.length, blobs.size], [0, 0]);
    },
    "Pura Panic: a switch that can't be read is try again, not maintenance": async () => {
        const src = require("fs").readFileSync(path.join(FN, "pura-scores.js"), "utf8");
        assert.ok(!/isOpen\(db\)\.catch/.test(src), "no failed read is taken for shut, at the finish either");
        reset({ settings: [{ _id: "site", puraPanicState: "live" }] });
        const run = fn("_pura-run").signRun(null, Date.now()), token = typeof run === "string" ? run : run.token;
        const renew = () => call(fn("pura-scores"), "POST", { run: token }, { action: "renew" }, { origin: "https://x.test", "sec-fetch-site": "same-origin" });
        // Only the game's own read of its switch, not the ban check's.
        fail = n => n === "settings";
        const r = await renew();
        assert.strictEqual(r.status, 503, JSON.stringify(r.body));
        fail = () => false;
        assert.ok((await renew()).body.token, "renewed on the next try");
        store.settings[0].puraPanicState = "maintenance";
        assert.deepStrictEqual((await renew()).body, { token: null, reason: "maintenance" }, "really shut is still said");
    }
};
(async () => {
    let bad = 0;
    for (const [name, t] of Object.entries(tests)) {
        try { await t(); console.log("  ok   " + name); } catch (e) { bad++; console.log(" FAIL  " + name + "\n         " + String(e && e.message).split("\n").slice(0, 6).join("\n         ")); }
    }
    console.log(bad ? `${bad} of ${Object.keys(tests).length} failed` : "all ok");
    process.exit(bad ? 1 : 0);
})();
