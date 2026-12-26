/* A new record is made once (netlify/functions/_once.js, 26 Dec 2026), through the real functions and the real sign-in,
   against an in-memory database: nothing here reaches the real one. A save whose answer was lost, sent again with the
   same key, is given the first one's answer. An edit sent again after landing is answered as saved, and a real clash is
   still refused (_saved.js). And a view-only account's names on Pura Panic's flagged scores.
   node tools/test-once.js */
"use strict";
const Module = require("module"), path = require("path"), assert = require("assert");
process.env.SESSION_SECRET = "test-secret-only";
delete process.env.MONGODB_URI;
const clone = x => x === null || typeof x !== "object" ? x : x instanceof Date ? new Date(x) : Array.isArray(x) ? x.map(clone) : Object.fromEntries(Object.entries(x).map(([k, v]) => [k, clone(v)]));
const store = {
    admins: [["Boss", "owner"], ["Adam", "admin"], ["Vera", "viewer"], ["Wiz", "wizard"]].map(([username, role]) => ({ _id: username, username, role, tokenVersion: "1" })),
    players: [{ _id: "p1", id: "111111111111111111", nick: "Nicky", name: "DiscordName" }, { _id: "p2", id: "222222222222222222", name: "OtherDiscord" }],
    pura_flags: [{ _id: "a", status: "ok", playerId: "111111111111111111", name: "DiscordName", score: 5, when: new Date() },
        { _id: "b", status: "ok", playerId: "222222222222222222", name: "OtherDiscord", score: 4, when: new Date() }]
};
const same = (a, b) => (a instanceof Date && b instanceof Date ? +a === +b : a === b);
const has = v => (v === undefined ? null : v);
const matches = (d, q) => Object.entries(q || {}).every(([k, v]) => {
    if (k === "$or") return v.some(x => matches(d, x));
    if (k === "$and") return v.every(x => matches(d, x));
    const at = k.split(".").reduce((o, p) => (o == null ? undefined : o[p]), d);
    if (v instanceof RegExp) return v.test(at || "");
    if (v && typeof v === "object" && !(v instanceof Date)) return Object.entries(v).every(([op, x]) =>
        op === "$in" ? x.some(y => (y instanceof RegExp ? y.test(at || "") : has(at) === y)) : op === "$nin" ? !x.includes(has(at)) : op === "$ne" ? has(at) !== x : op === "$exists" ? (at !== undefined) === x : op === "$regex" ? new RegExp(x, v.$options || "").test(at || "") : op === "$options" ? true
            : op === "$gt" ? at > x : op === "$gte" ? at >= x : op === "$lt" ? at < x : op === "$lte" ? at <= x : false);
    return same(has(at), v);
});
let down = "", oid = 0;                                                       // a collection whose writes fail
const coll = name => {
    const rows = store[name] = store[name] || [];
    const w = () => { if (down === name) throw Object.assign(new Error("down"), { name: "MongoNetworkError" }); };
    const put = d => { if (rows.some(x => x._id === d._id || (d.id && x.id === d.id))) throw Object.assign(new Error("E11000"), { code: 11000 }); rows.push(clone(d)); };
    return {
        collectionName: name,
        find(q) { let out = rows.filter(d => matches(d, q)); const c = { sort: () => c, limit: n => { out = out.slice(0, n); return c; }, project: () => c, toArray: async () => out.map(clone) }; return c; },
        async findOne(q, o) { const d = clone(rows.find(x => matches(x, q)) || null); if (d && o && o.projection && o.projection._id === 0) delete d._id; return d; },
        async insertOne(d) { w(); if (d._id === undefined) d._id = "o" + ++oid; put(d); return { insertedId: d._id }; },
        async updateOne(q, u, o) { w(); const d = rows.find(x => matches(x, q)); if (d) Object.assign(d, clone(u.$set || {})); else if (o && o.upsert) put({ _id: "o" + ++oid, ...clone(u.$setOnInsert || {}), ...clone(u.$set || {}) }); return { matchedCount: d ? 1 : 0 }; },
        async updateMany() { return { matchedCount: 0 }; },
        async findOneAndUpdate(q, u) { w(); const d = rows.find(x => matches(x, q)); if (!d) return null; Object.assign(d, clone(u.$set || {})); const { _id, ...out } = clone(d); return out; },
        async replaceOne(q, r) { w(); const i = rows.findIndex(d => matches(d, q)); if (i >= 0) rows[i] = { _id: rows[i]._id, ...clone(r) }; return { matchedCount: i >= 0 ? 1 : 0 }; },
        async deleteOne(q) { w(); const i = rows.findIndex(d => matches(d, q)); if (i >= 0) rows.splice(i, 1); return { deletedCount: i >= 0 ? 1 : 0 }; },
        async countDocuments(q) { return rows.filter(d => matches(d, q)).length; },
        async distinct(k, q) { return [...new Set(rows.filter(d => matches(d, q)).map(d => d[k]))]; },
        aggregate: () => ({ toArray: async () => [] }), async createIndex() {}
    };
};
const ok = async () => {};
const fakes = { "./_db": { getDb: async () => ({ collection: coll }), ensureUniqueIndex: ok, ensureIndex: ok, ensureTtlIndex: ok }, "./_errors": { withErrorReporting: (n, f) => f } };
const load0 = Module._load;
Module._load = function (req, parent, ...r) {
    const k = req.replace(/\.js$/, "");
    if (fakes[k] && parent && /netlify[\\/]functions/.test(parent.filename)) return fakes[k];
    if (req === "@netlify/blobs") return { getStore: () => ({ get: async () => null, set: ok, delete: ok, list: async () => ({ blobs: [] }) }), connectLambda() {} };
    return load0.call(this, req, parent, ...r);
};
globalThis.fetch = async () => { throw new Error("no network here"); };
const fn = n => require(path.join(__dirname, "..", "netlify", "functions", n + ".js"));
const { signAdminToken } = fn("_auth");
const ask = async (name, method, body, who = "Boss", qs = {}) => {
    const r = await fn(name).handler({ httpMethod: method, headers: { host: "localhost", origin: "http://localhost", ...(who ? { "x-admin-token": signAdminToken(who, "1") } : {}) }, queryStringParameters: qs, body: body ? JSON.stringify(body) : null, path: "/", rawUrl: "http://localhost/" }, {});
    let b = r.body; try { b = JSON.parse(b); } catch (e) { /* text */ }
    return { status: r.statusCode, body: b };
};
let n = 0;
const key = () => String(++n).padStart(32, "0");

const KINDS = [
    ["rooms", "rooms", { name: "Lost Maze", status: "open" }],
    ["events", "events", { title: "Lost Event", status: "upcoming", date: "2027-01-05T19:00:00Z" }],
    ["notifications", "notifications", { text: "Hello all", audience: "all" }, { admin: "1" }],
    ["whats-new", "whats_new", { kind: "news", day: "2026-12-26", title: "Lost news", text: "Words" }],
    ["guides", "guides", { title: "Lost Guide", status: "draft", sections: [] }],
    ["articles", "articles", { title: "Lost Article", status: "draft", body: "" }],
    ["origins-drafts", "origins_drafts", { title: "Lost Draft", body: "x" }],
    ["wizard", "wizard", { kind: "room", name: "Lost Room", x: 1, y: 2 }, {}, "Wiz"]
];
(async () => {
    const quiet = console.error;
    for (const [name, where, body, qs, writer = "Boss"] of KINDS) {
        const rows = () => (store[where] || []).length;
        const was = rows(), k = key(), at = name + ": ";
        const post = (b, who = writer) => ask(name, "POST", b, who, qs);
        const first = await post({ ...body, _once: k });
        assert.ok([200, 201].includes(first.status), at + JSON.stringify(first));
        assert.strictEqual(rows() - was, 1, at + "made");
        assert.deepStrictEqual(await post({ ...body, _once: k }), first, at + "sent again, the first one's answer");
        assert.strictEqual(rows() - was, 1, at + "sent again, still one");
        assert.ok(!JSON.stringify(store[where]).includes("_once"), at + "the key isn't stored in the record");

        const changed = await post({ ...body, ...(body.text ? { text: "Other" } : { title: "Other", name: "Other" }), _once: k });
        assert.deepStrictEqual([changed.status, changed.body.once, rows() - was], [422, "done", 1], at + "something else under the same key isn't made");
        // Another admin's key is their own; and a new key makes another.
        assert.ok([200, 201].includes((await post({ ...body, _once: k }, "Adam")).status), at + "another admin");
        assert.ok([200, 201].includes((await post({ ...body, _once: key() })).status), at + "a new key");
        assert.ok([200, 201].includes((await post(body)).status), at + "no key, as before");
        assert.strictEqual(rows() - was, 4, at + "each made");

        // Two at once: one is made.
        const two = key(), both = await Promise.all([post({ ...body, _once: two }), post({ ...body, _once: two })]);
        assert.strictEqual(rows() - was, 5, at + "two at once");
        assert.ok(both.some(r => r.status === 425 || r.status === 200 || r.status === 201), at + "and both answered");

        // Failed part way: said, and the press after that goes through.
        const bad = key();
        down = where; console.error = () => {};
        assert.ok((await post({ ...body, _once: bad }).catch(() => ({ status: 500 }))).status >= 500, at + "a write that fails");
        down = ""; console.error = quiet;
        const unsure = await post({ ...body, _once: bad });
        assert.deepStrictEqual([unsure.status, unsure.body.once, rows() - was], [422, "unsure", 5], at + "nobody knows, so it isn't made unasked");
        assert.ok([200, 201].includes((await post({ ...body, _once: bad })).status), at + "pressed again after looking");
        assert.strictEqual(rows() - was, 6, at + "made then");

        // A refusal frees the key for the corrected one; and nobody else reaches the keys.
        const kept = store.once_keys.length, fix = key();
        const empty = await post({ _once: fix, ...(name === "wizard" ? { kind: "nothing" } : {}) });
        assert.ok(empty.status >= 400 && empty.status < 500, at + "refused: " + empty.status);
        assert.strictEqual(store.once_keys.length, kept, at + "the key let go");
        assert.ok([200, 201].includes((await post({ ...body, _once: fix })).status), at + "corrected");
        for (const [who, status] of [["Vera", 403], ["", 401]]) assert.strictEqual((await post({ ...body, _once: key() }, who)).status, status, at + (who || "nobody"));
        assert.strictEqual(store.once_keys.length, kept + 1, at + "no key kept for either");
        console.log(name + ": ok");
    }
    // One still running, and one cut off long ago.
    const { DEAD_MS } = fn("_once"), body = { title: "Slow", body: "x" }, k = key();
    await ask("origins-drafts", "POST", { ...body, _once: k });
    const row = store.once_keys[store.once_keys.length - 1];
    row.state = "running";
    assert.strictEqual((await ask("origins-drafts", "POST", { ...body, _once: k })).body.once, "running");
    row.at = new Date(Date.now() - DEAD_MS - 1);
    assert.strictEqual((await ask("origins-drafts", "POST", { ...body, _once: k })).body.once, "unsure");
    // The keys unreadable: nothing is made on a guess.
    down = "once_keys"; console.error = () => {};
    const had = store.origins_drafts.length;
    assert.deepStrictEqual([(await ask("origins-drafts", "POST", { ...body, _once: key() })).status, store.origins_drafts.length], [503, had]);
    down = ""; console.error = quiet;
    console.log("running, cut off, unreadable: ok");

    // The atlas: a trail and a secret too, and a visitor typing a code is not held to any of it.
    for (const b of [{ kind: "path", from: "a", to: "b", points: [[1, 1], [2, 2]] }, { kind: "reveal", name: "S", code: "openup", enabled: true }, { kind: "layer", name: "P", image: "/x.png" }]) {
        const k2 = key(), was = store.wizard.length;
        const a = await ask("wizard", "POST", { ...b, _once: k2 }, "Adam"), c = await ask("wizard", "POST", { ...b, _once: k2 }, "Adam");
        assert.deepStrictEqual([a.status, store.wizard.length - was, c], [201, 1, a], "wizard " + b.kind);
    }
    const kept = store.once_keys.length;
    assert.strictEqual((await ask("wizard", "POST", { action: "unlock", code: "openup", _once: key() }, "")).body.ok, true);
    assert.ok((await ask("rooms", "POST", { name: "No", _once: key() }, "Wiz")).status >= 401, "the atlas's own account makes no mazes");
    assert.strictEqual(store.once_keys.length, kept, "and no key kept for either");
    console.log("the atlas: ok");

    /* An edit sent again after it landed: saved, nothing written. Anything of somebody else's: refused as ever. */
    const EDITS = [
        ["rooms", "rooms", { name: "Edit Maze", status: "open", description: "a" }, { name: "Edit Maze Two", description: " b ", collab: false, _slugAuto: true }, { description: "c" }, "u"],
        ["events", "events", { title: "Edit Event", status: "upcoming", date: "2027-01-05T19:00:00Z", description: "a" }, { title: "Edit Event Two", description: "b", spotlight: false, _slugAuto: true }, { description: "c" }, "u"],
        ["guides", "guides", { title: "Edit Guide", status: "draft", sections: [], summary: "a" }, { title: "Edit Guide Two", slug: "edit-guide-two", _slugAuto: true }, { title: "Theirs" }, "r"],
        ["articles", "articles", { title: "Edit Article", status: "draft", body: "a" }, { title: "Edit Article Two", body: "b", slug: "edit-article-two", _slugAuto: true }, { body: "c" }, "r"],
        ["origins-drafts", "origins_drafts", { title: "Edit Draft", body: "a" }, { body: "b" }, { body: "c" }, "r"],
        ["whats-new", "whats_new", { kind: "news", day: "2026-12-26", title: "Edit news", text: "a" }, { text: "b" }, { text: "c" }, "u"]
    ];
    for (const [name, where, made, change, theirs, how] of EDITS) {
        const at = name + " edited: ";
        const first = (await ask(name, "POST", made)).body;
        const from = r => (how === "u" ? { _baseUpdatedAt: r.updatedAt || "" } : { _baseRev: r.rev });
        await new Promise(r => setTimeout(r, 5));                                 // so the stamps differ
        const edit = { ...first, ...change, ...from(first) };
        const saved = await ask(name, "PUT", edit);
        assert.strictEqual(saved.status, 200, at + JSON.stringify(saved));
        const row = () => clone(store[where].find(r => r.id === first.id));
        const was = row(), again = await ask(name, "PUT", edit);
        assert.strictEqual(again.status, 200, at + "the same again: " + JSON.stringify(again.body));
        assert.deepStrictEqual(again.body, saved.body, at + "answered as the first was");
        assert.deepStrictEqual(row(), was, at + "nothing written");
        // Somebody else's save since, of the same field and then of another one only.
        await new Promise(r => setTimeout(r, 5));
        assert.strictEqual((await ask(name, "PUT", { ...saved.body, ...theirs, ...from(saved.body) }, "Adam")).status, 200, at + "theirs");
        const now = row();
        assert.strictEqual((await ask(name, "PUT", edit)).status, 409, at + "a real clash");
        assert.strictEqual((await ask(name, "PUT", { ...saved.body, ...from(first) })).status, 409, at + "an old copy saved untouched");
        assert.deepStrictEqual(row(), now, at + "theirs stands");
        console.log(name + " edited twice: ok");
    }
    // What's New's overrides: stored whole, so one that says more than was sent is a clash.
    const o = { target: "maze:x", hidden: true };
    const put = async x => (await ask("whats-new", "PUT", { override: x })).status;
    const o1 = [await put({ ...o, _baseUpdatedAt: null }), await put({ ...o, _baseUpdatedAt: null })];
    store.whats_new.find(r => r.target === "maze:x").text = "Theirs";
    assert.deepStrictEqual([...o1, await put({ ...o, _baseUpdatedAt: null })], [200, 200, 409], "an override");

    // Recolour's palettes: a name is only had once, so the second press used to be told its own was taken.
    const pal = (c, x) => ({ name: "Dusk", palette: { vars: { "--gold": c }, decls: {}, sprites: { buttons: { dark: "#000000", light: "#ffffff" } } }, baseTheme: "classic", ...x });
    const pk = key(), pm = await ask("palettes", "POST", { ...pal("#112233"), _once: pk });
    assert.strictEqual(pm.status, 201, JSON.stringify(pm));
    assert.deepStrictEqual([await ask("palettes", "POST", { ...pal("#112233"), _once: pk }), store.palettes.length], [pm, 1], "a palette sent again");
    assert.strictEqual((await ask("palettes", "POST", { ...pal("#112233"), _once: key() }, "Adam")).status, 409, "a name somebody has");
    await new Promise(r => setTimeout(r, 5));
    const pe = pal("#445566", { id: pm.body.id, expectUpdatedAt: pm.body.updatedAt }), p1 = await ask("palettes", "PUT", pe);
    assert.strictEqual(p1.status, 200);
    const pw = clone(store.palettes[0]);
    assert.deepStrictEqual([await ask("palettes", "PUT", pe), store.palettes[0]], [p1, pw], "a palette saved again: nothing written");
    for (const other of [pal("#445567"), { ...pal("#445566"), name: "Dusk Two" }, { ...pal("#445566"), baseTheme: "pumpkin" }]) {
        const r = await ask("palettes", "PUT", { ...pe, ...other });
        assert.deepStrictEqual([r.status, r.body.stale, store.palettes[0]], [409, true, pw], "a palette somebody else changed");
    }
    console.log("palettes: ok");

    const names = async who => (await ask("pura-flags", "GET", null, who)).body.dealt.map(d => d.name);
    assert.deepStrictEqual(await names("Boss"), ["DiscordName", "OtherDiscord"]);
    assert.deepStrictEqual(await names("Vera"), ["Nicky", "A player with no nickname"], "a view-only account sees the nickname, never the Discord name");
    console.log("pura-flags names: ok");
    console.log("ALL GOOD");
})().catch(e => { console.error(e); process.exit(1); });
