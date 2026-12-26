/* Event results on an in-memory database (16 Dec 2026). Never touches the
   real one.
     - the list's status counts are the viewed event's, not every event's;
     - places: approved entries only, one entry a place, within the event's
       number of places, lost when sent back to new or rejected;
     - placed entrants are off the wheel's names and can't be spun;
     - the wheel stops at the event's number of winners;
     - what a submission's link says (standingOf), and event-albums.js's read.
   node tools/test-entry-results.js */
"use strict";
const assert = require("assert");
const path = require("path");
const Module = require("module");
process.env.SESSION_SECRET = "test-only";
for (const k of Object.keys(process.env)) if (/MONGO|BLOBS/i.test(k)) delete process.env[k];

const store = { event_entries: [], event_entry_draws: [], events: [{ id: "ev1", title: "Duck-Out" }, { id: "ev2", title: "Vermin's Vault" }], event_entry_prizes: [], event_entries_config: [] };
const get = (d, k) => k.split(".").reduce((o, p) => (o == null ? undefined : o[p]), d);
const test = (v, c) => {
    if (c && typeof c === "object" && !Array.isArray(c) && !(c instanceof Date)) {
        return Object.entries(c).every(([op, x]) => {
            if (op === "$in") return x.includes(v === undefined ? null : v);
            if (op === "$exists") return (v !== undefined) === x;
            if (op === "$ne") return v !== x;
            if (op === "$gte") return v !== undefined && v !== null && v >= x;
            if (op === "$gt") return v !== undefined && v !== null && v > x;
            if (op === "$lt") return v !== undefined && v !== null && v < x;
            if (op === "$regex") return typeof v === "string" && new RegExp(x, c.$options || "").test(v);
            if (op === "$options") return true;
            if (op === "$type") return x === "string" ? typeof v === "string" : x === "date" ? v instanceof Date : false;
            throw new Error("fake db: no " + op);
        });
    }
    if (c === null) return v === null || v === undefined;
    return v === c;
};
const matches = (d, q) => Object.entries(q || {}).every(([k, v]) => {
    if (k === "$or") return v.some(x => matches(d, x));
    return test(get(d, k), v);
});
const clone = x => (x == null ? x : JSON.parse(JSON.stringify(x)));
const apply = (d, u) => {
    Object.assign(d, clone(u.$set || {}));
    Object.keys(u.$unset || {}).forEach(k => { delete d[k]; });
};
function coll(name) {
    const S = () => (store[name] = store[name] || []);
    return {
        find(q) {
            let sort = null, lim = 0, skip = 0;
            const api = {
                sort(s) { sort = s; return api; }, limit(n) { lim = n; return api; }, skip(n) { skip = n; return api; }, project() { return api; },
                async toArray() {
                    let r = clone(S().filter(d => matches(d, q)));
                    if (sort) { const [[k, dir]] = Object.entries(sort); r.sort((a, b) => (a[k] > b[k] ? 1 : a[k] < b[k] ? -1 : 0) * dir); }
                    r = r.slice(skip);
                    return lim ? r.slice(0, lim) : r;
                }
            };
            return api;
        },
        // The entries list's pipeline (event-entries.js handleList), stage by stage.
        aggregate(stages) {
            return { async toArray() {
                let r = clone(S());
                for (const st of stages) {
                    const [op, v] = Object.entries(st)[0];
                    if (op === "$match") r = r.filter(d => matches(d, v));
                    else if (op === "$addFields") r.forEach(d => Object.entries(v).forEach(([k, x]) => { d[k] = x.$ifNull.map(f => get(d, f.slice(1))).find(y => y !== null && y !== undefined); }));
                    else if (op === "$sort") { const at = y => (y instanceof Date ? y.getTime() : typeof y === "string" && !isNaN(Date.parse(y)) ? Date.parse(y) : y); r.sort((a, b) => { for (const [k, dir] of Object.entries(v)) { const x = at(get(a, k)), y = at(get(b, k)); if (x !== y) return (x > y ? 1 : -1) * dir; } return 0; }); }
                    else if (op === "$skip") r = r.slice(v);
                    else if (op === "$limit") r = r.slice(0, v);
                    else if (op === "$project") r.forEach(d => Object.keys(v).forEach(k => { const p = k.split("."), last = p.pop(), o = p.reduce((y, q) => (y == null ? y : y[q]), d); if (o) delete o[last]; }));
                    else if (op === "$group") {
                        const of = (d, e) => (typeof e === "string" ? get(d, e.slice(1)) : e && e.$cond ? (of(d, e.$cond[0].$eq[0]) === e.$cond[0].$eq[1] ? e.$cond[1] : e.$cond[2]) : e);
                        const by = new Map();
                        r.forEach(d => { const id = typeof v._id === "string" ? of(d, v._id) : Object.fromEntries(Object.entries(v._id).map(([k, e]) => [k, of(d, e)])); const key = JSON.stringify(id); if (!by.has(key)) by.set(key, { _id: id, rows: [] }); by.get(key).rows.push(d); });
                        r = [...by.values()].map(({ _id, rows }) => { const o = { _id }; for (const [k, e] of Object.entries(v)) if (k !== "_id") { const [how, x] = Object.entries(e)[0], all = rows.map(d => of(d, x)).filter(y => y !== null && y !== undefined); o[k] = how === "$sum" ? all.reduce((a, b) => a + (Number(b) || 0), 0) : all.reduce((a, b) => (a === null || b > a ? b : a), null); } return o; });
                    }
                    else throw new Error("the stand-in has no " + op);
                }
                return r;
            } };
        },
        async findOne(q) { return clone(S().find(d => matches(d, q)) || null); },
        async countDocuments(q) { return S().filter(d => matches(d, q)).length; },
        async updateOne(f, u, o = {}) {
            let d = S().find(x => matches(x, f));
            if (!d) { if (!o.upsert) return { matchedCount: 0, modifiedCount: 0 }; d = {}; Object.entries(f).forEach(([k, v]) => { if (typeof v !== "object" || v === null) d[k] = v; }); S().push(d); Object.assign(d, clone(u.$setOnInsert || {})); }
            apply(d, u);
            return { matchedCount: 1, modifiedCount: 1 };
        },
        async updateMany(f, u) { const hit = S().filter(x => matches(x, f)); hit.forEach(d => apply(d, u)); return { matchedCount: hit.length, modifiedCount: hit.length }; },
        async deleteOne(f) { const i = S().findIndex(x => matches(x, f)); if (i >= 0) S().splice(i, 1); return { deletedCount: i >= 0 ? 1 : 0 }; },
        async createIndex() {}
    };
}
const db = { collection: coll };
const fakes = {
    "./_db": { getDb: async () => db, ensureUniqueIndex: async () => {}, ensureIndex: async () => {} },
    "./_auth": { hasLiveSession: async () => true,
        hasAccount: async e => e.headers["x-admin-token"] === "admin", canWrite: async e => e.headers["x-admin-token"] === "admin",
        refuseWrite: async () => ({ statusCode: 403, headers: {}, body: "{}" }), roleOf: async () => fakes.role || "owner", WRITE_SCOPES: { owner: ["site"] },
        usernameFromToken: () => "tester", isAuthorized: e => e.headers["x-admin-token"] === "admin",
        UNAUTHORIZED: { statusCode: 401, headers: {}, body: "{}" }, AUTH_UNAVAILABLE: { statusCode: 503, headers: {}, body: "{}" }, isAuthUnavailable: () => false
    },
    "./_errors": { withErrorReporting: (n, f) => f },
    "./notifications": { notifyPlayers: async () => "n1" }
};
const load0 = Module._load;
Module._load = function (req, parent, ...r) { if (fakes[req] && parent && /netlify[\\/]functions/.test(parent.filename)) return fakes[req]; return load0.call(this, req, parent, ...r); };
const FN = path.join(__dirname, "..", "netlify", "functions");
const entries = require(path.join(FN, "event-entries.js"));
const call = async (method, qs, body, who = "admin") => {
    const r = await entries.handler({ httpMethod: method, headers: { host: "x.test", "x-admin-token": who, "x-nf-client-connection-ip": "203.0.113.5" }, queryStringParameters: qs, body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: r.statusCode, body: JSON.parse(r.body || "{}") };
};
const row = id => store.event_entries.find(x => x.id === id);

(async () => {
    let t = Date.parse("2026-12-26T19:00:00Z");
    const add = (id, eventId, habboName, status = "new") => store.event_entries.push({ id, eventId, habboName, status, createdAt: new Date(t += 1000).toISOString() });
    // Duck-Out: six entrants; Vermin's Vault: four approved, one new.
    add("d1", "ev1", "Ann", "reviewed"); add("d2", "ev1", "Ben", "reviewed"); add("d3", "ev1", "Cat", "reviewed");
    add("d4", "ev1", "Dan", "reviewed"); add("d5", "ev1", "Eve", "new"); add("d6", "ev1", "Fay", "rejected");
    add("d7", "ev1", "ann", "reviewed");     // Ann's correction, another spelling
    add("v1", "ev2", "Old1", "reviewed"); add("v2", "ev2", "Old2", "reviewed"); add("v3", "ev2", "Old3", "reviewed"); add("v4", "ev2", "Old4", "reviewed"); add("v5", "ev2", "Old5", "new");

    /* counts follow the viewed event */
    let r = await call("GET", { status: "new", event: "ev1" });
    assert.strictEqual(r.status, 200, JSON.stringify(r.body));
    assert.deepStrictEqual(r.body.counts, { new: 1, reviewed: 5, winner: 0, rejected: 1 }, "Duck-Out's own counts: " + JSON.stringify(r.body.counts));
    assert.strictEqual(r.body.newTotal, 2, "the badge counts every event's new entries");
    r = await call("GET", { status: "all", event: "ev2" });
    assert.deepStrictEqual(r.body.counts, { new: 1, reviewed: 4, winner: 0, rejected: 0 });
    r = await call("GET", { status: "all" });
    assert.deepStrictEqual(r.body.counts, { new: 2, reviewed: 9, winner: 0, rejected: 1 }, "every event, when none is picked");
    console.log("counts follow the event: ok");

    /* the order they were sent in, over the pages (24 Dec 2026): startedAt, or createdAt without one */
    {
        const at = s => new Date(Date.parse("2026-12-26T19:00:00Z") + s * 1000).toISOString();
        // Every third was pressed at n seconds and arrived in reverse; the rest have only their arrival.
        for (let n = 0; n < 65; n++) store.event_entries.push({ id: "o" + String(n).padStart(2, "0"), eventId: "evO", habboName: "O" + n, status: "reviewed", ...(n % 3 ? { createdAt: at(n), ...(n % 2 ? { startedAt: null } : {}) } : { startedAt: at(n), createdAt: at(1000 - n) }) });
        const all = async sort => { const out = []; for (let page = 0; page < 3; page++) out.push(...(await call("GET", { status: "all", event: "evO", page: String(page), sort })).body.entries.map(x => x.habboName)); return out; };
        const want = Array.from({ length: 65 }, (_, n) => "O" + n);
        assert.deepStrictEqual(await all("old"), want, "oldest first");
        assert.deepStrictEqual(await all(""), want.slice().reverse(), "newest first");
        assert.deepStrictEqual((await call("GET", { names: "1", event: "evO" })).body.entrants.map(x => x.name), want, "the wheel's names, the same order");
        store.event_entries = store.event_entries.filter(x => x.eventId !== "evO");
        console.log("sent order: ok");
    }

    /* results defaults */
    r = await call("GET", { action: "results", event: "ev1" });
    assert.deepStrictEqual(r.body, { places: 3, wheelWinners: 0, wheelLabel: "", placed: [], wheelSaved: 0 });

    /* places */
    r = await call("PUT", { id: "d5" }, { place: 1 });
    assert.strictEqual(r.status, 409, "a new entry can't be placed");
    r = await call("PUT", { id: "d1" }, { place: 1 });
    assert.strictEqual(r.status, 200, JSON.stringify(r.body));
    assert.strictEqual(row("d1").place, 1);
    r = await call("PUT", { id: "d2" }, { place: 4 });
    assert.strictEqual(r.status, 409, "past the event's three places");
    r = await call("PUT", { id: "d2" }, { place: 1 });
    assert.strictEqual(row("d2").place, 1);
    assert.strictEqual(row("d1").place, undefined, "1st place moved off Ann");
    await call("PUT", { id: "d1" }, { place: 2 });
    await call("PUT", { id: "d3" }, { place: 3 });
    r = await call("PUT", { id: "d3" }, { place: 1.5 });
    assert.strictEqual(r.status, 400);
    r = await call("GET", { action: "results", event: "ev1" });
    assert.deepStrictEqual(r.body.placed.map(p => [p.place, p.name]), [[1, "Ben"], [2, "Ann"], [3, "Cat"]]);
    // fewer places than given: refused; more: fine
    r = await call("PUT", { action: "results", event: "ev1" }, { places: 2 });
    assert.strictEqual(r.status, 409, "can't lower under a place given");
    r = await call("PUT", { action: "results", event: "ev1" }, { places: 5, wheelWinners: 2, wheelLabel: "  ec top 20 " });
    assert.strictEqual(r.status, 200, JSON.stringify(r.body));
    assert.deepStrictEqual([r.body.places, r.body.wheelWinners, r.body.wheelLabel], [5, 2, "ec top 20"]);
    r = await call("PUT", { action: "results", event: "ev1" }, { wheelLabel: "x".repeat(31) });
    assert.strictEqual(r.status, 400);
    // the prize line and the results share a row: clearing one keeps the other
    await call("PUT", { action: "prize", event: "ev1" }, { text: "500 credits" });
    await call("PUT", { action: "prize", event: "ev1" }, { text: "" });
    r = await call("GET", { action: "results", event: "ev1" });
    assert.strictEqual(r.body.places, 5, "clearing the prize kept the results");
    // a view-only account can't change them
    r = await call("PUT", { action: "results", event: "ev1" }, { places: 9 }, "viewer");
    assert.notStrictEqual(r.status, 200);
    console.log("places and settings: ok");

    /* sent back to new, a place goes */
    await call("PUT", { id: "d3" }, { status: "new" });
    assert.strictEqual(row("d3").place, undefined);
    await call("PUT", { id: "d3" }, { status: "reviewed" });
    await call("PUT", { id: "d3" }, { place: 3 });
    assert.strictEqual(row("d3").place, 3);

    /* the wheel: placed names off it, then the count */
    r = await call("GET", { names: "1", event: "ev1" });
    assert.deepStrictEqual(r.body.entrants.map(e => e.name), ["Dan"], "Ann (both spellings), Ben and Cat placed; Eve new; Fay rejected");
    assert.deepStrictEqual(r.body.placed.sort(), ["Ann", "Ben", "Cat"]);
    assert.strictEqual(r.body.wheelWinners, 2);
    const placedSpin = await call("PUT", { action: "spin", id: "spin-placed-01" }, { eventId: "ev1", slices: [{ name: "Dan", entryIds: ["d4"] }, { name: "Ann", entryIds: ["d1", "d7"] }] });
    assert.strictEqual(placedSpin.status, 409, "a placed name can't be spun");
    add("d8", "ev1", "Gus", "reviewed"); add("d9", "ev1", "Hal", "reviewed");
    const slices = [{ name: "Dan", entryIds: ["d4"] }, { name: "Gus", entryIds: ["d8"] }, { name: "Hal", entryIds: ["d9"] }];
    for (let i = 1; i <= 2; i++) {
        r = await call("PUT", { action: "spin", id: "spin-ok-000" + i }, { eventId: "ev1", slices: slices.filter(s => !store.event_entries.some(x => x.habboName === s.name && x.status === "winner")) });
        assert.strictEqual(r.status, 201, JSON.stringify(r.body));
        const saved = await call("PUT", { action: "winner", draw: "spin-ok-000" + i }, { eventId: "ev1" });
        assert.strictEqual(saved.status, 200, JSON.stringify(saved.body));
    }
    r = await call("PUT", { action: "spin", id: "spin-ok-0003" }, { eventId: "ev1", slices: slices.filter(s => !store.event_entries.some(x => x.habboName === s.name && x.status === "winner")) });
    assert.strictEqual(r.status, 409, "the wheel stops at two winners");
    assert.ok(/All 2 wheel winners/.test(r.body.error), r.body.error);
    r = await call("GET", { action: "results", event: "ev1" });
    assert.strictEqual(r.body.wheelSaved, 2);
    // the other event's wheel is untouched
    r = await call("GET", { names: "1", event: "ev2" });
    assert.strictEqual(r.body.entrants.length, 4);
    console.log("wheel leaves out placed names and stops at the count: ok");

    /* what a link says */
    const R = await entries.resultsOf(db, "ev1");
    const said = id => entries.standingOf(row(id), R);
    assert.strictEqual(said("d2"), "1ST PLACE");
    assert.strictEqual(said("d1"), "2ND PLACE");
    assert.strictEqual(said("d7"), "ENTRY APPROVED", "Ann's other entry is approved, not placed");
    assert.strictEqual(said("d5"), "ENTRY PENDING");
    assert.strictEqual(said("d6"), "REJECTED");
    const winner = store.event_entries.find(x => x.eventId === "ev1" && x.status === "winner");
    assert.strictEqual(entries.standingOf(winner, R), "EC TOP 20");
    assert.strictEqual(entries.standingOf({ status: "winner" }, { wheelLabel: "" }), "WINNER");
    assert.strictEqual(entries.standingOf({ status: "reviewed", place: 11 }, R), "11TH PLACE");
    assert.strictEqual(entries.standingOf({ status: "reviewed", place: 22 }, R), "22ND PLACE");
    console.log("link wording: ok");

    /* event-albums.js's read carries it */
    const albums = require(path.join(FN, "event-albums.js"));
    store.event_entries.push({ id: "al1", eventId: "ev1", habboName: "Ivy", status: "reviewed", place: 4, createdAt: new Date().toISOString(), album: { token: "ABCDEFGHJKLMNPQR", count: 2 } });
    const a = await albums.handler({ httpMethod: "GET", headers: { host: "x.test" }, queryStringParameters: { a: "ABCDEFGHJKLMNPQR" } });
    const ab = JSON.parse(a.body);
    assert.strictEqual(a.statusCode, 200, a.body);
    assert.strictEqual(ab.standing, "4TH PLACE");
    console.log("submission page read: ok");

    /* the bug scan's fixes (16 Dec 2026), on a fresh event */
    store.events.push({ id: "ev3", title: "Fixes" });
    const acct = (id, habboName, account, status = "reviewed") => store.event_entries.push({ id, eventId: "ev3", habboName, status, from: account ? { id: account } : null, createdAt: new Date(t += 1000).toISOString() });
    acct("f1", "Bob", "u1"); acct("f2", "B0b", "u1");     // one entrant, two spellings, one account
    acct("f3", "Cy", null); acct("f4", "Di", null); acct("f5", "Ed", null); acct("f6", "Flo", null);
    // one place an entrant, by account too
    r = await call("PUT", { id: "f1" }, { place: 1, expect: null });
    assert.strictEqual(r.status, 200, JSON.stringify(r.body));
    r = await call("PUT", { id: "f2" }, { place: 2, expect: null });
    assert.strictEqual(r.status, 409, "the same account can't hold a second place");
    // expect: a place someone else has just been given is refused
    r = await call("PUT", { id: "f3" }, { place: 1, expect: null });
    assert.strictEqual(r.status, 409, "stale view of 1st place");
    assert.ok(/just been given to Bob/.test(r.body.error), r.body.error);
    r = await call("PUT", { id: "f3" }, { place: 1, expect: "f1" });
    assert.strictEqual(r.status, 200, "moving it knowingly works");
    assert.strictEqual(row("f1").place, undefined);
    await call("PUT", { id: "f1" }, { place: 2, expect: null });
    // the other spelling is off the wheel too, and its link shares the place
    r = await call("GET", { names: "1", event: "ev3" });
    assert.deepStrictEqual(r.body.entrants.map(e => e.name).sort(), ["Di", "Ed", "Flo"], "B0b left off with Bob: " + JSON.stringify(r.body.entrants.map(e => e.name)));
    r = await call("PUT", { action: "spin", id: "spin-acct-001" }, { eventId: "ev3", slices: [{ name: "B0b", entryIds: ["f2"] }, { name: "Di", entryIds: ["f4"] }] });
    assert.strictEqual(r.status, 409, "the other spelling can't be spun");
    assert.strictEqual(await entries.standingFor(db, row("f2")), "2ND PLACE", "Bob's correction says his place");
    // the count follows the entries: a rejected winner stops counting; the row's Winner button counts
    await call("PUT", { action: "results", event: "ev3" }, { wheelWinners: 1, wheelLabel: "EC TOP 20" });
    r = await call("PUT", { action: "spin", id: "spin-cnt-0001" }, { eventId: "ev3", slices: [{ name: "Di", entryIds: ["f4"] }, { name: "Ed", entryIds: ["f5"] }] });
    assert.strictEqual(r.status, 201, JSON.stringify(r.body));
    const won = r.body.draw.entryIds[0];
    // a second draw spun before the first is saved, as another tab might
    const spare = await call("PUT", { action: "spin", id: "spin-cnt-0002" }, { eventId: "ev3", slices: [{ name: "Di", entryIds: ["f4"] }, { name: "Ed", entryIds: ["f5"] }] });
    assert.strictEqual(spare.status, 201);
    await call("PUT", { action: "winner", draw: "spin-cnt-0001" }, { eventId: "ev3" });
    assert.strictEqual(row(won).status, "winner");
    assert.strictEqual(await entries.standingFor(db, row(won)), "EC TOP 20");
    if (spare.body.draw.entryIds[0] !== won) {
        r = await call("PUT", { action: "winner", draw: "spin-cnt-0002" }, { eventId: "ev3" });
        assert.strictEqual(r.status, 409, "saving past the limit from a second tab is refused");
    }
    r = await call("GET", { action: "results", event: "ev3" });
    assert.strictEqual(r.body.wheelSaved, 1);
    await call("PUT", { id: won }, { status: "rejected" });
    r = await call("GET", { action: "results", event: "ev3" });
    assert.strictEqual(r.body.wheelSaved, 0, "a rejected winner no longer counts");
    await call("PUT", { id: "f6" }, { status: "winner" });
    r = await call("GET", { action: "results", event: "ev3" });
    assert.strictEqual(r.body.wheelSaved, 1, "the row's Winner button counts");
    // a deleted event's results can still be set while it has entries
    store.events = store.events.filter(e => e.id !== "ev3");
    r = await call("PUT", { action: "results", event: "ev3" }, { places: 4 });
    assert.strictEqual(r.status, 200, JSON.stringify(r.body));
    r = await call("PUT", { action: "results", event: "gone-and-empty" }, { places: 4 });
    assert.strictEqual(r.status, 404);
    console.log("bug scan fixes: ok");

    /* one entrant, one slice, whatever the correction's spelling (18 Dec 2026) */
    store.events.push({ id: "ev4", title: "Slices" });
    const put4 = (id, habboName, account, status = "reviewed") => store.event_entries.push({ id, eventId: "ev4", habboName, status, from: account ? { id: account } : null, createdAt: new Date(t += 1000).toISOString() });
    put4("g1", "Bob_1", null); put4("g2", "Bob_1", "u1"); put4("g3", "Bob-1", "u1");   // a chain: g1 by name, g3 by account
    put4("g4", "Zed", "u2"); put4("g5", "Amy", "u3"); put4("g6", "Zed", "u3");         // u3 also typed Zed's name: Zed and Amy stay two people
    put4("g7", "Kim", null); put4("g8", "Lee", null); put4("g9", "Kim", "u4"); put4("g10", "Lee", "u4");   // two signed-out people, and an account that typed both names
    await call("PUT", { action: "results", event: "ev4" }, { wheelWinners: 5 });
    const wheel4 = async () => (await call("GET", { names: "1", event: "ev4" })).body.entrants;
    let w4 = await wheel4();
    assert.deepStrictEqual(w4.map(e => [e.name, e.entryIds]), [["Bob-1", ["g1", "g2", "g3"]], ["Zed", ["g4", "g6"]], ["Amy", ["g5"]], ["Kim", ["g7", "g9"]], ["Lee", ["g8", "g10"]]]);
    const spin4 = (id, slices) => call("PUT", { action: "spin", id }, { eventId: "ev4", slices });
    assert.strictEqual((await spin4("spin-four-0001", [{ name: "Zed", entryIds: ["g4", "g3"] }])).status, 409, "an entry that isn't theirs");
    assert.strictEqual((await spin4("spin-four-0002", [{ name: "Amy", entryIds: ["g6"] }])).status, 409, "the same account, but Zed's slice");
    assert.strictEqual((await spin4("spin-four-0003", [{ name: "Nobody", entryIds: ["g4"] }])).status, 409);
    r = await spin4("spin-four-0004", [{ name: "Bob_1", entryIds: ["g1", "g2"] }, { name: "Bob-1", entryIds: ["g3"] }]);
    assert.strictEqual(r.status, 409, "two slices for one entrant"); assert.ok(/twice/.test(r.body.error), r.body.error);
    assert.strictEqual((await spin4("spin-four-0005", w4.map(e => ({ name: e.name, entryIds: e.entryIds })))).status, 201, "the wheel as it was read");
    // a wheel filled before the correction was approved, under the first spelling
    r = await spin4("spin-four-0006", [{ name: "Bob_1", entryIds: ["g1"] }]);
    assert.strictEqual(r.status, 201, JSON.stringify(r.body));
    r = await call("PUT", { action: "winner", draw: "spin-four-0006" }, { eventId: "ev4" });
    assert.strictEqual(r.status, 200, JSON.stringify(r.body)); assert.strictEqual(r.body.marked, 3);
    assert.deepStrictEqual(["g1", "g2", "g3", "g4"].map(id => row(id).status), ["winner", "winner", "winner", "reviewed"], "every entry of theirs, nobody else's");
    w4 = await wheel4();
    assert.deepStrictEqual(w4.filter(e => e.won).map(e => e.name), ["Bob-1"], "won once, off the next wheel");
    assert.strictEqual((await call("GET", { action: "results", event: "ev4" })).body.wheelSaved, 1);
    // placed under one spelling: the whole entrant is off, and can't be spun
    await call("PUT", { id: "g7" }, { place: 1 });
    w4 = await wheel4();
    assert.deepStrictEqual(w4.map(e => e.name), ["Bob-1", "Zed", "Amy", "Lee"], "Kim is placed; Lee is somebody else");
    assert.strictEqual((await spin4("spin-four-0007", [{ name: "Kim", entryIds: ["g9"] }])).status, 409);
    console.log("one slice an entrant: ok");

    /* a rejection's comment (16 Dec 2026) */
    r = await call("PUT", { id: "d6" }, { reason: "  Wrong room,\n sorry " });
    assert.strictEqual(r.status, 200, JSON.stringify(r.body));
    assert.strictEqual(row("d6").reason, "Wrong room, sorry");
    r = await call("PUT", { id: "d6" }, { reason: "x".repeat(201) });
    assert.strictEqual(r.status, 400);
    r = await call("PUT", { id: "d5" }, { reason: "not rejected" });
    assert.strictEqual(row("d5").reason, undefined, "only a rejected entry keeps a comment");
    await call("PUT", { id: "d6" }, { status: "reviewed" });
    assert.strictEqual(row("d6").reason, undefined, "it goes when the entry stops being rejected");
    await call("PUT", { id: "d6" }, { status: "rejected", reason: "Too late" });
    assert.strictEqual(row("d6").reason, "Too late");
    await call("PUT", { id: "d6" }, { reason: "" });
    assert.strictEqual(row("d6").reason, undefined, "blank clears it");
    console.log("rejection comment: ok");

    /* an event's own entry times (16 Dec 2026) */
    store.events.push({ id: "duck", title: "The Great Holiday Duck-Out!" });   // no date in the archive
    const soon = new Date(Date.now() + 3 * 3600e3).toISOString(), later = new Date(Date.now() + 9 * 3600e3).toISOString();
    r = await call("PUT", { action: "times", event: "duck" }, { opensAt: later, closesAt: soon });
    assert.strictEqual(r.status, 400, "closing before opening");
    r = await call("PUT", { action: "times", event: "duck" }, { opensAt: "tomorrow-ish" });
    assert.strictEqual(r.status, 400);
    r = await call("PUT", { action: "times", event: "duck" }, { opensAt: soon }, "viewer");
    assert.ok(r.status === 401 || r.status === 403, "a viewer can't set times: " + r.status);
    r = await call("PUT", { action: "times", event: "duck" }, { opensAt: soon, closesAt: later });
    assert.strictEqual(r.status, 200, JSON.stringify(r.body));
    store.event_entries_config = [{ _id: "open", mode: "event", eventId: "duck" }];
    const openNow = async () => (await call("GET", { action: "open" })).body;
    let o = await openNow();
    assert.strictEqual(o.closed, true);
    assert.strictEqual(o.message, "Entries for The Great Holiday Duck-Out! aren't open yet.", "the time isn't said: " + o.message);
    assert.ok(Date.parse(o.changesAt) <= Date.now() + 10 * 60e3 + 1000, "asks again within ten minutes, not at the secret time");
    // opening time passed: open; closing passed: closed
    const past = new Date(Date.now() - 60e3).toISOString();
    await call("PUT", { action: "times", event: "duck" }, { opensAt: past, closesAt: later });
    o = await openNow();
    assert.strictEqual(o.closed, false); assert.strictEqual(o.event.id, "duck");
    await call("PUT", { action: "times", event: "duck" }, { opensAt: new Date(Date.now() - 120e3).toISOString(), closesAt: past });
    o = await openNow();
    assert.strictEqual(o.closed, true); assert.ok(/have closed/.test(o.message), o.message);
    // Automatic: an event whose own opening has come wins; before it, it isn't picked
    store.event_entries_config = [{ _id: "open", mode: "auto" }];
    await call("PUT", { action: "times", event: "duck" }, { opensAt: past, closesAt: later });
    o = await openNow();
    assert.strictEqual(o.closed, false); assert.strictEqual(o.event && o.event.id, "duck", "automatic opens the Duck-Out at its time");
    await call("PUT", { action: "times", event: "duck" }, { opensAt: soon, closesAt: later });
    o = await openNow();
    assert.ok(!o.event || o.event.id !== "duck", "not before its time");
    assert.ok(o.changesAt && Date.parse(o.changesAt) <= Date.now() + 10 * 60e3 + 1000, "asks again ahead of the opening");
    // the list carries them; clearing goes back to the archive
    r = await call("GET", { status: "all" });
    assert.ok(r.body.entryTimes.duck && r.body.entryTimes.duck.opensAt, "list has the times");
    await call("PUT", { action: "times", event: "duck" }, { opensAt: "", closesAt: "" });
    r = await call("GET", { status: "all" });
    assert.strictEqual(r.body.entryTimes.duck, undefined);
    r = await call("PUT", { action: "times", event: "no-such" }, { opensAt: soon });
    assert.strictEqual(r.status, 404);
    /* Automatic, an event live by its archive dates whose own times say
       otherwise (16 Dec 2026, the bug scan): the times win. */
    store.events.push({ id: "arch", title: "Archive Dated", date: new Date(Date.now() - 3600e3).toISOString(), endDate: new Date(Date.now() + 2 * 3600e3).toISOString() });
    store.event_entries_config = [{ _id: "open", mode: "auto" }];
    o = await openNow();
    assert.strictEqual(o.event && o.event.id, "arch", "live by its dates");
    await call("PUT", { action: "times", event: "arch" }, { opensAt: soon });
    o = await openNow();
    assert.ok(!o.event || o.event.id !== "arch", "not before its own opening time");
    await call("PUT", { action: "times", event: "arch" }, { opensAt: "", closesAt: past });
    o = await openNow();
    assert.ok(!o.event || o.event.id !== "arch", "not after its own closing time");
    await call("PUT", { action: "times", event: "arch" }, { opensAt: "", closesAt: later });
    o = await openNow();
    assert.strictEqual(o.event && o.event.id, "arch", "open by its dates until its own closing time");
    assert.ok(o.changesAt && Date.parse(o.changesAt) <= Date.now() + 10 * 60e3 + 1000, "the closing time stays unsaid");
    await call("PUT", { action: "times", event: "arch" }, { opensAt: "", closesAt: "" });
    /* By its archive dates alone, an open form is told when to ask again (18 Dec 2026). */
    store.event_entries_config = [{ _id: "open", mode: "auto" }];
    const arch = store.events.find(e => e.id === "arch");
    o = await openNow();
    assert.strictEqual(o.changesAt, arch.endDate, "its archive end, in the open");
    arch.date = new Date(Date.now() + 3600e3).toISOString();
    o = await openNow();
    assert.strictEqual(o.event, null); assert.strictEqual(o.changesAt, arch.date, "its archive start");
    // a Warren-set opening sooner than it: still only "within ten minutes"
    await call("PUT", { action: "times", event: "duck" }, { opensAt: new Date(Date.now() + 1800e3).toISOString() });
    o = await openNow();
    assert.ok(Date.parse(o.changesAt) <= Date.now() + 600e3 + 1000 && Date.parse(o.changesAt) > Date.now() + 590e3, "the set time stays unsaid");
    // ...and one later than it doesn't hide the public one
    await call("PUT", { action: "times", event: "duck" }, { opensAt: later });
    assert.strictEqual((await openNow()).changesAt, arch.date);
    await call("PUT", { action: "times", event: "duck" }, { opensAt: "", closesAt: "" });
    // its own opening time hides its archive start
    await call("PUT", { action: "times", event: "arch" }, { opensAt: later });
    o = await openNow();
    assert.notStrictEqual(o.changesAt, arch.date); assert.ok(Date.parse(o.changesAt) <= Date.now() + 600e3 + 1000);
    await call("PUT", { action: "times", event: "arch" }, { opensAt: "", closesAt: "" });
    store.events = store.events.filter(e => e.id !== "arch");
    store.event_entries_config = [];
    console.log("entry times: ok");
    /* What the page saw, and past winners left out (26 Dec 2026, the bug scan). */
    {
        add("x1", "evX", "Rat7", "new"); add("x2", "evX", "Hop", "reviewed"); add("x3", "evX", "Ivy", "reviewed"); add("x4", "evX", "Jet", "reviewed");
        const put = (id, body) => call("PUT", { id }, body);
        assert.strictEqual((await put("x1", { status: "rejected", reason: "Too dark", expect: { status: "new" } })).status, 200);
        const before = JSON.stringify(row("x1"));
        r = await put("x1", { status: "reviewed", expect: { status: "new" } });
        assert.strictEqual(r.status, 409); assert.strictEqual(r.body.conflict, true); assert.strictEqual(r.body.error, "Rat7 was just rejected by tester.");
        const listed = (await call("GET", { event: "evX", find: "Rat7" })).body.entries[0];
        assert.deepStrictEqual(r.body.entry, listed, "the entry as the list sends it");
        assert.strictEqual(JSON.stringify(row("x1")), before, "nothing changed");
        r = await put("x1", { note: "mine", expect: { note: "older" } });
        assert.strictEqual(r.status, 409); assert.ok(/^The note on Rat7's entry was just changed/.test(r.body.error));
        r = await put("x1", { reason: "Blurry", expect: { status: "rejected", reason: "" } });
        assert.strictEqual(r.status, 409); assert.ok(/^The comment on Rat7's entry/.test(r.body.error));
        assert.strictEqual((await put("x1", { reason: "Blurry", note: "n", expect: { status: "rejected", reason: "Too dark", note: "" } })).status, 200);
        assert.strictEqual((await put("x1", { status: "reviewed" })).status, 200, "an old tab sends none");
        for (const expect of [[], { status: 1 }, { note: null }]) assert.strictEqual((await put("x1", { note: "z", expect })).status, 400);
        assert.strictEqual((await put("gone", { status: "new", expect: { status: "new" } })).status, 404);
        // a place's own expect (an entry's id, or null) is as it was
        assert.strictEqual((await put("x2", { place: 1, expect: null })).status, 200);
        assert.strictEqual((await put("x3", { place: 1, expect: null })).status, 409);
        assert.strictEqual((await put("x3", { place: 1, expect: "x2" })).status, 200);
        assert.deepStrictEqual([row("x2").place, row("x3").place], [undefined, 1], "moved");

        // two at the same moment, both having seen New: one is told
        row("x1").status = "new"; delete row("x1").reason;
        const both = await Promise.all([put("x1", { status: "rejected", expect: { status: "new" } }), put("x1", { status: "reviewed", expect: { status: "new" } })]);
        assert.deepStrictEqual(both.map(x => x.status).sort(), [200, 409], JSON.stringify(both.map(x => x.body)));
        await put("x1", { status: "reviewed" });

        const spin = (id, extra, slices = [["Rat7", "x1"], ["Hop", "x2"], ["Jet", "x4"]]) => call("PUT", { action: "spin", id }, { eventId: "evX", slices: slices.map(([name, e]) => ({ name, entryIds: e ? [e] : [] })), ...extra });
        await put("x2", { status: "winner" });
        r = await spin("spin-left-0001", { leaveOutWinners: true });
        assert.strictEqual(r.status, 409); assert.strictEqual(r.body.stale, true); assert.ok(/^Hop has won already/.test(r.body.error));
        assert.strictEqual((await spin("spin-left-0002", {})).status, 201, "not asked to leave them out");
        assert.strictEqual((await spin("spin-left-0003", { leaveOutWinners: true }, [["Rat7", "x1"], ["Jet", "x4"], ["Typed"]])).status, 201);
        r = await spin("spin-left-0004", {}, [["Ivy", "x3"]]); assert.strictEqual(r.body.stale, true, "placed");
        r = await spin("spin-left-0005", {}, [["Rat7", "x4"]]); assert.strictEqual(r.body.stale, true, "not theirs");
        r = await spin("spin-left-0006", {}, [["Rat7", "x1"], ["rat7"]]); assert.strictEqual(r.body.stale, true, "twice");
        // the winner sent back to New before Save: refused, and the draw isn't marked saved
        const d = await spin("spin-left-0007", {}, [["Jet", "x4"]]);
        assert.strictEqual(d.status, 201);
        await put("x4", { status: "rejected" });
        r = await call("PUT", { action: "winner", draw: "spin-left-0007" }, { eventId: "evX" });
        assert.strictEqual(r.status, 409); assert.strictEqual(r.body.stale, true);
        assert.strictEqual(store.event_entry_draws.find(x => x.id === "spin-left-0007").status, "drawn");
        console.log("what the page saw, winners left out: ok");
    }
    /* A winner rejected loses the win on every entry of theirs (26 Dec 2026, the owner's). */
    {
        const put = (id, body) => call("PUT", { id }, body);
        const results = async () => (await call("GET", { action: "results", event: "evW" })).body;
        const onWheel = async () => (await call("GET", { names: "1", event: "evW" })).body.entrants.map(x => x.name).sort();
        const says = id => entries.standingFor(db, row(id));
        const st = (...ids) => ids.map(id => row(id).status);
        const spin = (id, slices, extra) => call("PUT", { action: "spin", id }, { eventId: "evW", slices: slices.map(([name, ...ids]) => ({ name, entryIds: ids })), ...extra });
        const save = id => call("PUT", { action: "winner", draw: id }, { eventId: "evW" });
        add("w1", "evW", "Kit", "reviewed"); add("w2", "evW", "Kitt", "reviewed"); add("w3", "evW", "Lou", "reviewed"); add("w4", "evW", "Moe", "reviewed");
        row("w1").from = { id: "p1" }; row("w2").from = { id: "p1" };       // a correction under another spelling
        await call("PUT", { action: "results", event: "evW" }, { places: 3, wheelWinners: 1, wheelLabel: "ec top 20" });
        assert.strictEqual((await spin("spin-lost-0001", [["Kitt", "w1", "w2"]])).status, 201);
        assert.strictEqual((await save("spin-lost-0001")).status, 200);
        assert.deepStrictEqual(st("w1", "w2"), ["winner", "winner"]);
        assert.strictEqual((await spin("spin-lost-0002", [["Lou", "w3"]])).status, 409, "all picked");

        r = await put("w1", { status: "rejected", reason: "Copied", expect: { status: "winner" } });
        assert.strictEqual(r.status, 200);
        assert.deepStrictEqual(st("w1", "w2"), ["rejected", "reviewed"], "the other stays approved, no win");
        assert.deepStrictEqual([await says("w1"), await says("w2")], ["REJECTED", "ENTRY APPROVED"]);
        assert.strictEqual((await results()).wheelSaved, 0);
        assert.deepStrictEqual(await onWheel(), ["Lou", "Moe"], "not their own replacement");
        r = await spin("spin-lost-0003", [["Kitt", "w2"], ["Lou", "w3"]]); assert.strictEqual(r.body.stale, true, "a wheel filled before");
        r = await spin("spin-lost-0004", [["Kit"], ["Lou", "w3"]]); assert.strictEqual(r.body.stale, true, "typed in");
        // the comment changed, and back to New and rejected again: still out
        await put("w1", { reason: "Copied it" }); await put("w1", { status: "new" }); await put("w1", { status: "rejected" });
        assert.deepStrictEqual(await onWheel(), ["Lou", "Moe"]);

        // made a winner again: as it was
        await put("w1", { status: "winner" });
        assert.deepStrictEqual(st("w1", "w2"), ["winner", "winner"]); assert.strictEqual(row("w1").lostWin, undefined);
        assert.strictEqual((await results()).wheelSaved, 1);
        // approved instead: no win, and back on the wheel
        await put("w1", { status: "rejected" }); await put("w1", { status: "reviewed" });
        assert.deepStrictEqual(st("w1", "w2"), ["reviewed", "reviewed"]); assert.deepStrictEqual(await onWheel(), ["Kitt", "Lou", "Moe"]);

        // the win taken back by Approve or Back to New: off both, still on the wheel, and Winner again restores it
        for (const how of ["reviewed", "new"]) {
            await put("w1", { status: "winner" }); await put("w2", { status: "winner" });
            await put("w1", { status: how, expect: { status: "winner" } });
            assert.deepStrictEqual(st("w1", "w2"), [how, "reviewed"], "taken back: " + how);
            assert.strictEqual((await results()).wheelSaved, 0); assert.strictEqual(await says("w2"), "ENTRY APPROVED");
            assert.strictEqual((await onWheel()).length, 3, "still on the wheel");
            await put("w1", { status: "winner" }); assert.deepStrictEqual(st("w1", "w2"), ["winner", "winner"], "restored");
            // taken back, then rejected: not a winner rejected, so still on the wheel by the other
            await put("w1", { status: how }); await put("w1", { status: "rejected" });
            assert.ok((await onWheel()).includes("Kitt"));
            await put("w1", { status: "reviewed" });
        }
        // deleted: off the other; an entry that isn't a winning one leaves the win
        for (const [first, left] of [["winner", "reviewed"], ["reviewed", "winner"]]) {
            const kept = structuredClone(row("w1"));
            await put("w2", { status: "winner" }); row("w1").status = first;
            assert.strictEqual((await call("DELETE", { id: "w1" })).status, 200);
            assert.strictEqual(row("w2").status, left, "deleted while " + first);
            await put("w2", { status: "reviewed" }); add("w1", "evW", "Kit", "reviewed"); Object.assign(row("w1"), kept);
        }

        // an entry that isn't a winning one leaves the win
        await put("w2", { status: "winner" });
        await put("w1", { status: "rejected" });
        assert.deepStrictEqual(st("w1", "w2"), ["rejected", "winner"]); assert.strictEqual((await results()).wheelSaved, 1);
        await put("w1", { status: "winner" });

        // a place is only the rejected entry's to lose
        row("w2").place = 2;
        await put("w1", { status: "rejected" }); assert.deepStrictEqual([row("w2").status, row("w2").place], ["reviewed", 2]);
        assert.strictEqual(await says("w2"), "2ND PLACE");
        await put("w1", { status: "winner" }); await put("w2", { status: "rejected" });
        assert.deepStrictEqual([row("w1").status, row("w2").place], ["reviewed", undefined]);
        await put("w2", { status: "winner" });

        // two staff, each rejecting one of the two at the same moment
        const both = await Promise.all(["w1", "w2"].map(id => put(id, { status: "rejected", expect: { status: "winner" } })));
        assert.ok(both.every(x => x.status === 200 || x.body.conflict === true), JSON.stringify(both.map(x => x.body)));
        assert.ok(!st("w1", "w2").includes("winner")); assert.strictEqual((await results()).wheelSaved, 0);
        assert.deepStrictEqual(await onWheel(), ["Lou", "Moe"]);

        // rejected on one device as the wheel saves them on another
        await put("w1", { status: "reviewed" }); await put("w2", { status: "reviewed" });
        await spin("spin-lost-0005", [["Kitt", "w1", "w2"]]); await save("spin-lost-0005");
        await Promise.all([put("w1", { status: "rejected" }), save("spin-lost-0005")]);
        assert.ok(!st("w1", "w2").includes("winner"), st("w1", "w2").join()); assert.strictEqual((await results()).wheelSaved, 0);

        // the replacement
        assert.strictEqual((await spin("spin-lost-0006", [["Lou", "w3"], ["Moe", "w4"]], { leaveOutWinners: true, putBack: [] })).status, 201);
        assert.strictEqual((await save("spin-lost-0006")).status, 200); assert.strictEqual((await results()).wheelSaved, 1);
        console.log("a winner rejected: ok");

        // "Not in the room" since the wheel was filled, on another device
        add("n1", "evN", "Nan", "reviewed"); add("n2", "evN", "Oz", "reviewed");
        const spinN = (id, extra) => call("PUT", { action: "spin", id }, { eventId: "evN", slices: [{ name: "Nan", entryIds: ["n1"] }], ...extra });
        await spinN("spin-away-0001"); await call("PUT", { action: "void-draw", id: "spin-away-0001" }, { reason: "absent" });
        r = await spinN("spin-away-0002", { putBack: [] }); assert.strictEqual(r.status, 409); assert.strictEqual(r.body.stale, true);
        assert.strictEqual((await spinN("spin-away-0003", { putBack: ["spin-away-0001"] })).status, 201, "ticked back on");
        console.log("not in the room, another device: ok");
    }
    /* An open Warren keeps up by itself (26 Dec 2026, the owner's). */
    {
        store.event_entries.length = 0;
        const pulse = async () => (await call("GET", { action: "pulse" })).body;
        const list = async qs => (await call("GET", { event: "evL", ...qs })).body;
        const put = (id, body) => call("PUT", { id }, body);
        add("l1", "evL", "Una", "new"); add("l2", "evL", "Vic", "new");
        let a = await pulse(), b = await pulse();
        assert.strictEqual(a.sig, b.sig, "nothing has changed");
        assert.deepStrictEqual(a.groups, [{ event: "evL", status: "new", n: 2 }]);
        const step = async (what, judged, work) => {
            a = await pulse(); await work(); b = await pulse();
            assert.notStrictEqual(a.sig, b.sig, what); assert.strictEqual(a.judged !== b.judged, judged, what + ": judged");
        };
        await step("an arrival", false, () => add("l3", "evL", "Wyn", "new"));
        await step("an arrival under another event", false, () => add("o1", "evO", "Xan", "new"));
        await step("approved", true, () => put("l1", { status: "reviewed" }));
        await step("a note", true, () => put("l2", { note: "Look again" }));
        await call("PUT", { action: "results", event: "evL" }, { places: 3 });
        await step("a place", true, () => put("l1", { place: 2 }));
        await step("the place taken off", true, () => put("l1", { place: 0 }));
        await step("back to new", true, () => put("l1", { status: "new" }));
        await step("deleted", false, () => call("DELETE", { id: "l3" }));

        // the list brings the tallies, the results and the picked entry with it
        r = await list({ status: "new", results: "1", keep: "l1" });
        assert.strictEqual(r.pulse.sig, (await pulse()).sig); assert.strictEqual(r.results.places, 3); assert.ok(!("kept" in r), "it is in the list");
        assert.deepStrictEqual([r.total, r.newTotal, r.counts.new], [2, 3, 2]);
        await put("l1", { status: "reviewed" });
        r = await list({ status: "new", keep: "l1" }); assert.strictEqual(r.kept.status, "reviewed"); assert.ok(r.kept.sentAt); assert.ok(!("results" in r));
        assert.strictEqual((await list({ status: "new", keep: "gone" })).kept, null, "deleted");
        r = await list({ status: "all", find: "vic" }); assert.deepStrictEqual([r.total, r.counts.new, r.counts.reviewed, r.newTotal], [1, 1, 0, 2]);
        console.log("live: ok");
    }
    /* Perhaps the same person: said to whoever judges, and nothing goes by it. */
    {
        store.event_entries.length = 0;
        const mk = (id, name, from, net, eventId = "evT") => { add(id, eventId, name, "new"); Object.assign(row(id), { nameKey: name.toLowerCase(), from: from ? { id: from, nick: from } : null, net }); };
        mk("t1", "Ada", "acc1", "net-secret-1"); mk("t2", "ada", "acc2", "net-secret-2");                  // one name, two accounts
        mk("t3", "Bo", null, "net-secret-3"); mk("t4", "Cy", null, "net-secret-3"); mk("t5", "Di", "acc5", "net-secret-3"); // one connection
        mk("t6", "Eli", null, "net-secret-6"); mk("t7", "Eli", null, "net-secret-6");                      // an entry and its correction
        mk("t8", "Fox", "acc8", "net-secret-8"); mk("t9", "Foxy", "acc8", "net-secret-8");                 // the same, by the account
        mk("tA", "Ada", "acc9", "net-secret-3", "evU");                                                     // another event
        mk("tB", "Gus", null, null); mk("tC", "Hal", null, null);                                           // the connection forgotten
        const read = async qs => { const out = await call("GET", { status: "all", event: "evT", ...qs }); return { raw: JSON.stringify(out.body), of: id => { const x = out.body.entries.find(e => e.id === id); return x && x.twins; } }; };
        let t = await read();
        assert.deepStrictEqual(t.of("t1"), { name: 1, names: ["ada"] }); assert.deepStrictEqual(t.of("t2"), { name: 1, names: ["Ada"] });
        assert.deepStrictEqual(t.of("t3"), { net: 2, nets: ["Cy", "Di"] }); assert.strictEqual(t.of("t5").net, 2);
        ["t6", "t7", "t8", "t9", "tB", "tC"].forEach(id => assert.strictEqual(t.of(id), undefined, id));
        assert.ok(!t.raw.includes("net-secret"), "the network is never sent");
        fakes.role = "viewer";
        t = await read(); fakes.role = "";
        assert.deepStrictEqual(t.of("t1"), { name: 1, names: ["ada"] }); assert.strictEqual(t.of("t3"), undefined, "the connection is the site roles'"); assert.strictEqual(t.of("t9"), undefined);
        assert.ok(!t.raw.includes("net-secret") && !t.raw.includes('"id":"acc'), "nor the account's id, to a view-only account");
        console.log("perhaps the same person: ok");
    }
    /* A disqualified winner: said in the draw log, and not for an article. */
    {
        store.event_entries.length = 0;
        const { bindWheels } = require(path.join(FN, "_article-embeds.js"));
        add("q1", "evQ", "Ike", "reviewed"); add("q2", "evQ", "Jo", "reviewed");
        await call("PUT", { action: "spin", id: "spin-disq-0001" }, { eventId: "evQ", slices: [{ name: "Ike", entryIds: ["q1"] }] });
        await call("PUT", { action: "winner", draw: "spin-disq-0001" }, { eventId: "evQ" });
        const log = async () => (await call("GET", { action: "draws", event: "evQ" })).body.draws.map(d => d.disqualified === true);
        const block = { type: "wheel", attrs: { ref: "w", draw: "spin-disq-0001" } }, bind = before => bindWheels(db, [block], {}, before);
        assert.deepStrictEqual(await log(), [false]); assert.ok(!(await bind()).error);
        await call("PUT", { id: "q1" }, { status: "rejected" });
        assert.deepStrictEqual(await log(), [true]); assert.match((await bind()).error, /disqualified/);
        assert.ok(!(await bind({ body: "{{wheel ref=w draw=spin-disq-0001}}", embedData: {} })).error, "an article that has it can still be put right");
        await call("PUT", { id: "q1" }, { status: "winner" });
        assert.deepStrictEqual(await log(), [false]);
        console.log("a disqualified winner in the log: ok");
    }
    console.log("ALL GOOD");
})().catch(e => { console.error(e); process.exit(1); });
