/* The site's own articles (netlify/functions/articles.js) against an in-memory database: nothing here
   reaches the real one (local dev points at production Mongo). Added 4 Dec 2026, the bug scan.
   node tools/test-articles.js */
"use strict";
const Module = require("module"), path = require("path"), assert = require("assert");
process.env.SESSION_SECRET = "test-secret-only";
const store = { events: [{ id: "ev1", title: "Event one" }], rooms: [{ id: "maze1", name: "Maze one" }], articles: [], settings: [], event_entry_draws: [] };
const clone = x => x == null ? x : JSON.parse(JSON.stringify(x));
const get = (d, k) => k.split(".").reduce((o, p) => (o == null ? undefined : o[p]), d);
const test = (val, cond) => {
    if (cond && typeof cond === "object" && !Array.isArray(cond)) {
        if ("$in" in cond) return cond.$in.includes(val === undefined ? null : val);
        if ("$nin" in cond) return !cond.$nin.includes(val);
        if ("$exists" in cond) return (val !== undefined) === cond.$exists;
    }
    if (cond === null) return val === null || val === undefined;
    return val === cond;
};
const matches = (d, q) => Object.entries(q || {}).every(([k, v]) => test(get(d, k), v));
const setPath = (d, k, v) => { const p = k.split("."); let o = d; for (let i = 0; i < p.length - 1; i++) o = o[p[i]] = o[p[i]] || {}; o[p[p.length - 1]] = clone(v); };
const upd = (d, u) => { Object.entries(u.$set || {}).forEach(([k, v]) => setPath(d, k, v)); Object.entries(u.$inc || {}).forEach(([k, v]) => { d[k] = (d[k] || 0) + v; }); Object.keys(u.$unset || {}).forEach(k => { delete d[k]; }); };
const coll = name => (store[name] = store[name] || [], {
    find(q) { const rows = store[name].filter(d => matches(d, q)); const cur = { sort() { return cur; }, toArray: async () => clone(rows) }; return cur; },
    async findOne(q) { return clone(store[name].find(d => matches(d, q))); },
    async insertOne(d) { if (store[name].some(x => x.id === d.id)) { const e = new Error("dup"); e.code = 11000; throw e; } store[name].push(clone(d)); d._id = "x"; return {}; },
    async deleteOne(q) { const i = store[name].findIndex(d => matches(d, q)); if (i < 0) return { deletedCount: 0 }; store[name].splice(i, 1); return { deletedCount: 1 }; },
    async findOneAndUpdate(f, u) { const d = store[name].find(x => matches(x, f)); if (!d) return null; upd(d, u); return clone(d); },
    async updateOne(f, u, o = {}) { let d = store[name].find(x => matches(x, f)); if (!d) { if (!o.upsert) return { matchedCount: 0 }; d = { ...f }; store[name].push(d); } upd(d, u); return { matchedCount: 1 }; },
    async updateMany(f, u) { const rows = store[name].filter(x => matches(x, f)); rows.forEach(d => upd(d, u)); return { matchedCount: rows.length }; }
});
const fakes = {
    "./_db": { getDb: async () => ({ collection: n => coll(n) }), ensureUniqueIndex: async () => {} },
    "./_auth": {
        isAuthorized: e => ["admin", "viewer"].includes(e.headers["x-admin-token"]),
        hasAccount: async e => ["admin", "viewer"].includes(e.headers["x-admin-token"]),
        canWrite: async e => e.headers["x-admin-token"] === "admin",
        refuseWrite: async () => ({ statusCode: 403, headers: {}, body: JSON.stringify({ error: "view only" }) }),
        usernameFromToken: () => "Writer",
        UNAUTHORIZED: { statusCode: 401, headers: {}, body: JSON.stringify({ error: "sign in" }) },
        AUTH_UNAVAILABLE: { statusCode: 503, headers: {}, body: "{}" }, isAuthUnavailable: () => false
    },
    "./_errors": { withErrorReporting: (n, f) => f }
};
const load0 = Module._load;
Module._load = function (req, parent, ...r) { if (fakes[req] && parent && /netlify[\\/]functions/.test(parent.filename)) return fakes[req]; return load0.call(this, req, parent, ...r); };
const fn = require(path.join(__dirname, "..", "netlify", "functions", "articles.js"));
const call = async (method, body, token = "admin", qs = {}) => {
    const r = await fn.handler({ httpMethod: method, headers: { host: "x.test", "x-admin-token": token }, queryStringParameters: qs, body: body === undefined ? undefined : JSON.stringify(body), path: "/" });
    return { status: r.statusCode, body: JSON.parse(r.body) };
};
const PIC = "/.netlify/functions/image?key=articles/abc/1700000000000-pic.png";

(async () => {
    /* writes are for admins, drafts for accounts */
    assert.strictEqual((await call("POST", { title: "x" }, "")).status, 401, "no token");
    assert.strictEqual((await call("POST", { title: "x" }, "viewer")).status, 403, "view only");
    assert.strictEqual((await call("GET", undefined, "", { full: "1" })).status, 401, "drafts need an account");
    console.log("auth: ok");

    /* the text is checked as the page reads it */
    let r = await call("POST", { title: "Hello", status: "published", mazeId: "maze1", body: `Words\n\n![Cap](${PIC}){right 2x plain} Beside.` });
    assert.strictEqual(r.status, 201, JSON.stringify(r.body));
    const id = r.body.id;
    for (const [body, why] of [
        ["{{iframe src=x}}", "an unknown block"],
        ["{{video key=videos/../x.mp4}}", "a bad video key"],
        ["{{video key=videos/a/1700000000000-b.mp4 autoplay=1}}", "an unknown name"],
        ["![c](/.netlify/functions/image?key=articles//x.png)", "a key the store refuses"]
    ]) assert.strictEqual((await call("POST", { title: "T", body })).status, 400, why);
    assert.strictEqual((await call("POST", { title: "T", mazeId: "gone" })).status, 400, "a maze not in the archive");
    assert.strictEqual((await call("POST", { title: "T", eventId: "gone" })).status, 400, "an event not in the archive");
    console.log("checks: ok");

    /* UPDATED ONLY FOR A REAL CHANGE (4 Dec 2026, the bug scan): an article stored before mazeId existed has
       none, and its first save after (the form sends mazeId "") stamped it Updated. */
    const rec = store.articles.find(a => a.id === id);
    delete rec.mazeId;
    const same = { id, title: "Hello", status: "published", body: rec.body, eventId: "", mazeId: "", thumb: "", gallery: [], justify: false, embedData: {}, wn: {}, spotlight: true };
    r = await call("PUT", { ...same, _baseRev: rec.rev });
    assert.strictEqual(r.status, 200, JSON.stringify(r.body));
    assert.ok(!r.body.editedAt, "an unchanged save of an older article is not an update");
    r = await call("PUT", { ...same, mazeId: "maze1", _baseRev: r.body.rev });
    assert.ok(r.body.editedAt, "linking a maze is");
    console.log("updated: ok");

    /* the public list: published only, the private fields left out */
    await call("POST", { title: "Draft one", body: "x" });
    r = await call("GET", undefined, "", {});
    assert.deepStrictEqual(r.body.map(a => a.title), ["Hello"]);
    for (const k of ["createdBy", "updatedBy", "rev", "slugAliases", "slugManual", "_id"]) assert.ok(!(k in r.body[0]), "public copy leaves out " + k);
    console.log("public list: ok");

    /* TWENTY DRAWS OF 700 in one article (24 Dec 2026, the bug scan), with the longest text: saved, and read back whole */
    {
        const names = Array.from({ length: 700 }, (_, i) => ("Habbo" + i + "______").slice(0, 11));
        const TAU = Math.PI * 2;
        store.event_entry_draws = Array.from({ length: 20 }, (_, k) => {
            const n = 700 - k, win = (k * 31) % n;
            return { id: "draw-" + k, eventId: null, status: "saved", name: names[win], entryIds: ["e" + win], prize: "1x Silver Champion Trophy, 1x Jade Sleigh", drawnAt: "2026-12-28T20:00:00.000Z",
                replay: { names: names.slice(0, n), colours: names.slice(0, n).map((_, i) => i % 5), win, from: 0.1234567890123456, where: (win + 0.5123456789) * TAU / n, turns: 7, decel: 9.123456789012 } };
        });
        const wheels = Array.from({ length: 20 }, (_, k) => `{{wheel ref=draw-${k} draw=draw-${k}}}`).join("\n\n");
        const big = { title: "Twenty winners", status: "published", body: "x".repeat(40000 - wheels.length - 2) + "\n\n" + wheels };
        r = await call("POST", big);
        assert.strictEqual(r.status, 201, JSON.stringify(r.body).slice(0, 300));
        const kept = r.body.embedData;
        assert.strictEqual(Object.keys(kept).length, 20);
        assert.strictEqual(kept["draw-0"].names.length, 700);
        // Saved again from the editor, the draws in what it sends.
        r = await call("PUT", { ...big, id: r.body.id, embedData: kept, _baseRev: r.body.rev });
        assert.strictEqual(r.status, 200, JSON.stringify(r.body).slice(0, 300));
        r = await call("GET", undefined, "", {});
        assert.strictEqual(Object.keys(r.body.find(a => a.title === "Twenty winners").embedData).length, 20, "and read back");
        store.articles = store.articles.filter(a => a.title !== "Twenty winners");
        console.log("twenty big draws: ok");
        r = await call("GET", undefined, "", {});
    }

    /* DRAFT LINKS (12 Dec 2026): a key per article, never in the public list, opens only its own article */
    for (const a of r.body) assert.ok(!("draftKey" in a), "public copy leaves out draftKey");
    const draft = store.articles.find(a => a.title === "Draft one");
    assert.ok(/^[a-f0-9]{24}$/.test(draft.draftKey), "a new article has a key");
    r = await call("GET", undefined, "", { draft: draft.draftKey });
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.body.title, "Draft one");
    assert.strictEqual(r.body.status, "draft");
    assert.ok(!("rev" in r.body) && !("createdBy" in r.body), "the draft's copy is the public copy");
    assert.strictEqual((await call("GET", undefined, "", { draft: "0".repeat(24) })).status, 404, "a wrong key");
    assert.strictEqual((await call("GET", undefined, "", { draft: "nope" })).status, 404, "a malformed key");
    // Reset: a new key, the old one dead, rev untouched; and for admins only.
    const revBefore = draft.rev;
    assert.strictEqual((await call("PUT", { id: draft.id, resetDraftKey: true }, "viewer")).status, 403);
    const old = draft.draftKey;
    r = await call("PUT", { id: draft.id, resetDraftKey: true });
    assert.strictEqual(r.status, 200);
    const fresh = store.articles.find(a => a.id === draft.id);
    assert.notStrictEqual(fresh.draftKey, old);
    assert.strictEqual(r.body.draftKey, fresh.draftKey);
    assert.strictEqual(fresh.rev, revBefore, "a reset is not a save");
    assert.strictEqual((await call("GET", undefined, "", { draft: old })).status, 404, "the old key stops working");
    // An article saved before keys gets one on the Warren's read, and keeps it through a save.
    delete fresh.draftKey;
    r = await call("GET", undefined, "admin", { full: "1" });
    const given = r.body.find(a => a.id === draft.id).draftKey;
    assert.ok(/^[a-f0-9]{24}$/.test(given), "given a key on the Warren's read");
    r = await call("PUT", { id: draft.id, title: "Draft one", body: "y", _baseRev: fresh.rev });
    assert.strictEqual(r.status, 200, JSON.stringify(r.body));
    assert.strictEqual(store.articles.find(a => a.id === draft.id).draftKey, given, "a save keeps the key");
    console.log("draft links: ok");

    /* Hide on What's New, and delete */
    r = await call("PUT", { id, whatsNewHidden: true });
    assert.strictEqual(r.body.wn.hidden, true);
    assert.strictEqual((await call("DELETE", undefined, "admin", { id })).status, 200);
    assert.strictEqual((await call("DELETE", undefined, "admin", { id })).status, 404);
    console.log("hide, delete: ok");
    console.log("ALL GOOD");
})().catch(e => { console.error(e); process.exit(1); });
