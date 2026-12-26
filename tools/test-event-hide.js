/* A hidden event (netlify/functions/_hidden.js, 19 Dec 2026) against an in-memory database: nothing here reaches the
   real one. Hidden, no public answer names it; the Warren still has it whole; shown again, everything is back.
   node tools/test-event-hide.js */
"use strict";
const Module = require("module"), path = require("path"), assert = require("assert");
process.env.SESSION_SECRET = "test-secret-only";
const clone = x => x == null ? x : JSON.parse(JSON.stringify(x));
const soon = new Date(Date.now() - 36e5).toISOString(), later = new Date(Date.now() + 36e5).toISOString();
const TOKEN = "a".repeat(16);
const store = {
    rooms: [{ id: "a-maze", name: "A Maze", slug: "a-maze" }],
    events: [{ id: "secret-ball", title: "Secret Ball", slug: "secret-ball", slugAliases: ["old-ball"], date: soon, endDate: later, status: "upcoming", updatedAt: "2026-12-01T00:00:00.000Z", spotlight: true },
        { id: "open-day", title: "Open Day", slug: "open-day", date: "2026-01-01T08:00:00Z", status: "past" }],
    guides: [{ id: "g1", title: "Guide One", status: "published", draftKey: "a".repeat(24), sections: [], linkKind: "event", linkId: "secret-ball", linkTitle: "Secret Ball" },
        { id: "g2", title: "Guide Two", status: "published", draftKey: "b".repeat(24), summary: "See [the ball](https://mazerats.net/event/secret-ball) and [the day](https://mazerats.net/event/open-day).", sections: [{ heading: "One", body: "[a](event:secret-ball) [b](https://www.mazerats.net/event/Secret-Ball/) [c](https://mazerats.net/event/old-ball?x=1) [d](event:open-day) [e](https://example.com/event/ball)" }], linkKind: "maze", linkId: "a-maze", linkTitle: "A Maze" }],
    articles: [{ id: "a1", title: "Article One", status: "published", draftKey: "c".repeat(24), eventId: "secret-ball", publishedAt: soon },
        { id: "a2", title: "Article Two", status: "published", draftKey: "d".repeat(24), eventId: "", publishedAt: soon, embedData: { w1: { names: ["Rat"], event: "Secret Ball" }, w2: { names: ["Rat"], event: "Open Day" } } }],
    whats_new: [{ id: "o:event:secret-ball", type: "override", target: "event:secret-ball", text: "x" }, { id: "p-1", type: "post", kind: "note", day: "2026-12-01", target: "event:secret-ball", text: "Bring a lamp" }, { id: "o:event:open-day", type: "override", target: "event:open-day", text: "y" }],
    contributors: [{ id: "c1", name: "Rat", mazes: ["a-maze"], events: ["secret-ball", "open-day"], count: 3 }, { id: "c2", name: "Only Ball", mazes: [], events: ["secret-ball"], count: 1 }, { id: "c3", name: "Old Row", events: ["open-day"] }],
    dead_ends: [{ type: "event", recordId: "secret-ball", pieces: ["images"] }, { type: "maze", recordId: "a-maze", pieces: ["images"] }],
    retired_addresses: [{ kind: "maze", slug: "old-maze" }],
    moved_addresses: [{ kind: "maze", slug: "old-maze", toKind: "event", toId: "secret-ball" }],
    event_entries: [{ id: "e1", habboName: "Rat", eventId: "secret-ball", eventTitle: "Secret Ball", status: "pending", createdAt: soon, from: { id: "p" }, album: { token: TOKEN, count: 1 } }],
    settings: [{ _id: "site", recentAddedAt: "2026-12-10T00:00:00.000Z", recentAdded: { pins: [{ key: "event:secret-ball", at: "2026-12-10T00:00:00.000Z" }, { key: "maze:a-maze", at: "2026-12-10T00:00:00.000Z" }], hidden: ["event:secret-ball", "event:open-day"], shown: ["event:secret-ball", "guide:g1"] } }]
};
const at = (d, k) => k.split(".").reduce((o, p) => o == null ? undefined : o[p], d);
const has = (d, k) => at(d, k) === undefined ? null : at(d, k);
const matches = (d, q) => Object.entries(q || {}).every(([k, v]) => {
    if (k === "$or") return v.some(x => matches(d, x));
    if (v && typeof v === "object" && !Array.isArray(v)) return Object.entries(v).every(([op, x]) => {
        if (op === "$in") return x.includes(has(d, k));
        if (op === "$nin") return !x.includes(has(d, k));
        if (op === "$ne") return has(d, k) !== x;
        if (op === "$exists") return (at(d, k) !== undefined) === x;
        if (op === "$gte") return typeof d[k] === "string" && d[k] >= x;
        if (op === "$lt") return typeof d[k] === "string" && d[k] < x;
        if (op === "$type") return false;
        throw new Error("fake: " + op);
    });
    return has(d, k) === v;
});
const shaped = (d, o) => { const p = o && o.projection; if (!d || !p) return clone(d); const c = clone(d); if (Object.values(p).some(v => v === 1)) return Object.fromEntries(Object.entries(c).filter(([k]) => p[k] === 1)); Object.keys(p).forEach(k => delete c[k]); return c; };
const apply = (d, u) => { Object.assign(d, clone(u.$set || {})); Object.keys(u.$unset || {}).forEach(k => delete d[k]); };
let broken = false;                                                          // the events can't be read
const coll = name => {
    if (broken && name === "events") throw new Error("events down");
    const rows = store[name] = store[name] || [];
    return {
        find(q, o) { const c = { toArray: async () => rows.filter(d => matches(d, q)).map(d => shaped(d, o)), sort: () => c, limit: () => c, project: () => c }; return c; },
        async findOne(q, o) { return shaped(rows.find(d => matches(d, q)), o) || null; },
        async updateOne(q, u, o) { const d = rows.find(x => matches(x, q)); if (d) apply(d, u); else if (o && o.upsert) rows.push(Object.assign({ _id: q._id }, clone(u.$set))); return { matchedCount: d ? 1 : 0 }; },
        aggregate() { return { toArray: async () => [{ _id: { type: "event", id: "secret-ball" }, n: 1 }] }; }, async updateMany() { return { matchedCount: 0 }; }, async createIndex() {}, async countDocuments(q) { return rows.filter(d => matches(d, q)).length; },
        async findOneAndUpdate(q, u, o) { const d = rows.find(x => matches(x, q)); if (!d) return null; const was = clone(d); apply(d, u); return o && o.returnDocument === "before" ? was : shaped(d, o); }
    };
};
const admin = e => e.headers["x-admin-token"] === "admin";
const fakes = {
    "./_db": { getDb: async () => ({ collection: coll }), ensureUniqueIndex: async () => {} },
    "./_auth": {
        isAuthorized: e => ["admin", "viewer"].includes(e.headers["x-admin-token"]), hasAccount: async e => ["admin", "viewer"].includes(e.headers["x-admin-token"]), canWrite: async e => admin(e), usernameFromToken: () => "test",
        refuseWrite: async () => ({ statusCode: 403, headers: {}, body: "{}" }), UNAUTHORIZED: { statusCode: 401, headers: {}, body: "{}" }, AUTH_UNAVAILABLE: { statusCode: 503, headers: {}, body: "{}" }, isAuthUnavailable: () => false
    },
    "./_errors": { withErrorReporting: (n, f) => f }
};
const load0 = Module._load;
Module._load = function (req, parent, ...r) { const k = req.replace(/\.js$/, ""); if (fakes[k] && parent && /netlify[\\/]functions/.test(parent.filename)) return fakes[k]; return load0.call(this, req, parent, ...r); };
const real = Date.now; let skip = 0; Date.now = () => real() + skip;          // past the few seconds an answer is kept for
const fn = n => require(path.join(__dirname, "..", "netlify", "functions", n + ".js"));
const ask = async (name, method, { body, qs = {}, token = "", at = "/" } = {}) => {
    skip += 15000;
    const r = await fn(name).handler({ httpMethod: method, headers: { host: "mazerats.net", "x-admin-token": token }, queryStringParameters: qs, body: body && JSON.stringify(body), path: at, rawUrl: "https://mazerats.net" + at });
    return { status: r.statusCode, text: r.isBase64Encoded ? require("zlib").gunzipSync(Buffer.from(r.body, "base64")).toString() : r.body || "", headers: r.headers };
};
const put = (body, token = "admin") => ask("events", "PUT", { body, token });
const named = t => /secret-ball|Secret Ball/i.test(t);
(async () => {
    for (const bad of [{ eventHidden: "", hidden: true }, { eventHidden: "secret-ball" }, { eventHidden: "secret-ball", hidden: "yes" }, { eventHidden: { $ne: 1 }, hidden: true }, { eventHidden: "secret-ball", hidden: true, title: "x" }]) assert.strictEqual((await put(bad)).status, 400);
    assert.strictEqual((await put({ eventHidden: "secret-ball", hidden: true }, "")).status, 401);
    assert.strictEqual((await put({ eventHidden: "secret-ball", hidden: true }, "viewer")).status, 403);
    assert.strictEqual((await put({ eventHidden: "nobody", hidden: true })).status, 404);


    const everywhere = async (there, when) => {
        for (const name of ["events", "guides", "articles", "sitemap", "whats-new", "contributors", "dead-ends", "settings"]) {
            const r = await ask(name, "GET");
            assert.strictEqual(r.status, 200, name);
            assert.strictEqual(named(r.text), there, `${name}, ${when}`);
        }
        for (const [name, key] of [["guides", "a"], ["articles", "c"]]) assert.strictEqual(named((await ask(name, "GET", { qs: { draft: key.repeat(24) } })).text), there, `${name}' draft link, ${when}`);
        const page = await ask("share", "GET", { at: "/event/secret-ball", qs: { slug: "secret-ball", kind: "event" } });
        assert.strictEqual(page.status, there ? 200 : 404, "its address, " + when);
        assert.strictEqual(/Secret Ball/.test(page.text), there, "its card, " + when);
        assert.strictEqual((await ask("share", "GET", { at: "/event/open-day", qs: { slug: "open-day", kind: "event" } })).status, 200, "the other event's address, " + when);
        const entry = await ask("event-entries", "GET", { qs: { action: "open" } });
        assert.strictEqual(named(entry.text), there, "the entry form, " + when);
        const album = await ask("event-albums", "GET", { qs: { a: TOKEN } });
        assert.strictEqual(album.status, 200, album.text);
        assert.strictEqual(named(album.text), there, "a submission's page, " + when);
        assert.ok(named((await ask("events", "GET", { qs: { full: "1" }, token: "admin" })).text), "the Warren has it, " + when);
        assert.match((await ask("guides", "GET")).text, /a-maze/, "a guide's maze stays");
    };
    await everywhere(true, "as it was");

    const before = clone(store.events[0]);
    const recent = clone(store.settings[0].recentAdded);
    let r = await put({ eventHidden: "secret-ball", hidden: true });
    assert.deepStrictEqual(JSON.parse(r.text), { id: "secret-ball", hidden: true });
    assert.deepStrictEqual(store.events[0], { ...before, hidden: true }, "nothing else on it moves");
    await everywhere(false, "hidden");
    const g2 = JSON.parse((await ask("guides", "GET")).text), two = (g2.guides || g2).find(g => g.id === "g2");
    assert.strictEqual(two.summary, "See the ball and [the day](https://mazerats.net/event/open-day).", "a guide's summary");
    assert.strictEqual(two.sections[0].body, "a b c [d](event:open-day) [e](https://example.com/event/ball)", "full addresses, an old one too");
    assert.match((await ask("articles", "GET")).text, /"event":"Open Day"/, "another event's wheel keeps its title");
    assert.match((await ask("whats-new", "GET")).text, /open-day/);
    /* and it is out of their total; somebody credited with nothing else isn't listed; the Warren has it as it was (26 Dec 2026) */
    const credits = async qs => JSON.parse((await ask("contributors", "GET", { qs, token: qs ? "admin" : "" })).text).map(c => [c.id, c.events, c.count]);
    assert.deepStrictEqual(await credits(), [["c1", ["open-day"], 2], ["c3", ["open-day"], undefined]]);
    assert.deepStrictEqual(await credits({ full: "1" }), [["c1", ["secret-ball", "open-day"], 3], ["c2", ["secret-ball"], 1], ["c3", ["open-day"], undefined]]);
    assert.match((await ask("dead-ends", "GET")).text, /a-maze/);
    /* Recently added's lists (24 Dec 2026): a visitor's without it and with no stamp to save over, the Warren's whole. The
       Warren's answer is kept a moment for the next visitor, who still gets the short ones; events unreadable, no event is named. */
    const lists = async token => { const s = JSON.parse((await ask("settings", "GET", { token })).text); return [s.recentAdded.pins.map(p => p.key), s.recentAdded.hidden, s.recentAdded.shown, s.recentAddedAt]; };
    const short = [["maze:a-maze"], ["event:open-day"], ["guide:g1"], ""], full = [["event:secret-ball", "maze:a-maze"], recent.hidden, recent.shown, "2026-12-10T00:00:00.000Z"];
    assert.deepStrictEqual(await lists(""), short, "a visitor's Recently added");
    for (const who of ["admin", "viewer"]) assert.deepStrictEqual(await lists(who), full, "the Warren's: " + who);
    const same = async token => JSON.parse((await fn("settings").handler({ httpMethod: "GET", headers: { "x-admin-token": token }, queryStringParameters: {} })).body).recentAdded.pins.length;
    assert.deepStrictEqual([await same(""), await same("admin"), await same("")], [1, 2, 1], "from the kept copy");
    r = await ask("settings", "PUT", { token: "admin", body: { recentAdded: { pins: [], hidden: [] }, recentAddedBase: "" } });
    assert.strictEqual(r.status, 409, "the short lists can't be saved over the whole ones");
    assert.deepStrictEqual(JSON.parse(r.text).recentAdded.pins.length, 2, "and the whole ones come back");
    assert.deepStrictEqual(store.settings[0].recentAdded, recent);
    broken = true;
    assert.deepStrictEqual(await lists(""), [["maze:a-maze"], [], ["guide:g1"], ""], "events unreadable");
    broken = false;
    const forward = await ask("share", "GET", { at: "/maze/old-maze", qs: { slug: "old-maze", kind: "maze" } });
    assert.strictEqual(forward.status, 404, "a converted maze's old address is not gone for good");

    /* Picked under "Entries go to", then hidden: closed, not open to everybody under no event. */
    store.event_entries_config = [{ _id: "open", mode: "event", eventId: "secret-ball" }];
    let form = JSON.parse((await ask("event-entries", "GET", { qs: { action: "open" } })).text);
    assert.deepStrictEqual([form.event, form.closed, form.album], [null, true, 0]);
    assert.ok(!named(JSON.stringify(form)));
    const sent = await ask("event-entries", "POST", { body: { habboName: "Rat", image: "data:image/png;base64,AAAA" } });
    assert.notStrictEqual(sent.status, 201);
    await put({ eventHidden: "secret-ball", hidden: false });
    form = JSON.parse((await ask("event-entries", "GET", { qs: { action: "open" } })).text);
    assert.deepStrictEqual([form.event.id, form.closed], ["secret-ball", false], "shown again, it takes entries");
    await put({ eventHidden: "secret-ball", hidden: true });
    store.event_entries_config.length = 0;

    // A form opened before it was hidden: the save lands, and it stays hidden.
    r = await put({ id: "secret-ball", title: "Secret Ball", host: "Someone", hidden: false, _baseUpdatedAt: before.updatedAt });
    assert.strictEqual(r.status, 200, r.text);
    assert.strictEqual(store.events[0].host, "Someone");
    assert.strictEqual(store.events[0].hidden, true, "an ordinary save can't show it");
    await everywhere(false, "saved while hidden");
    // Nor hide one.
    await put({ id: "open-day", title: "Open Day", hidden: true });
    assert.ok(!("hidden" in store.events[1]));

    r = await ask("convert", "POST", { body: { from: "event", id: "secret-ball", fields: { title: "Secret Ball" } }, token: "admin" });
    assert.strictEqual(r.status, 409); assert.match(r.text, /hidden/);

    await put({ eventHidden: "secret-ball", hidden: false });
    assert.ok(!("hidden" in store.events[0]));
    await everywhere(true, "shown again");
    console.log("event hide: ok");
    process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
