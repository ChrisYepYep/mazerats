/* Entries on an opening night (26 Dec 2026, the second scan): a Send turned
   away keeps its time, one finish at a time decides, the limits by place, the
   "open" answer's few seconds at the edge, and how many database calls a
   submission makes. The real functions on test-event-albums.js's in-memory
   database and store. Never touches the real ones.
   node tools/test-entry-rush.js */
"use strict";
const assert = require("assert");
const T = require("./test-event-albums.js");
const { rows, blobs, call, db, store, url, fakes } = T;
const A = "event-albums", E = "event-entries", H = 3600000, M = 60000;
const iso = ms => new Date(ms).toISOString();
const seg = (m, b) => { const h = Buffer.from([0xff, m, 0, 0]); h.writeUInt16BE(b.length + 2, 2); return Buffer.concat([h, b]); };
let made = 0;
const jpeg = (size = 0) => Buffer.concat([Buffer.from([0xff, 0xd8]), seg(0xdb, Buffer.alloc(65)), Buffer.from([0xff, 0xda]), Buffer.from("px" + ++made), Buffer.alloc(size), Buffer.from([0xff, 0xd9])]);
const ref = () => require("crypto").randomBytes(16).toString("hex");
const wait = ms => new Promise(r => setTimeout(r, ms));

// `on(collection, method, args, run)` stands between the functions and the database.
const real = db.collection;
let connect = async () => db;
fakes["./_db"].getDb = () => connect();     // before any function is loaded
fakes["./_auth"].sessionOf = () => "test";
let ops = [];
function between(on) {
    db.collection = name => {
        const c = real(name), out = {};
        for (const k of Object.keys(c)) out[k] = typeof c[k] !== "function" ? c[k] : (...a) => {
            if (k === "find" || k === "aggregate") { const cur = c[k](...a), get = cur.toArray; cur.toArray = async () => { ops.push(`${name}.${k}`); return on ? on(name, k, a, get) : get(); }; return cur; }
            ops.push(`${name}.${k}`);
            return on ? on(name, k, a, () => c[k](...a)) : c[k](...a);
        };
        return out;
    };
}
const calm = () => { between(null); ops = []; };
const down = () => { const e = new Error("down"); e.name = "MongoNetworkError"; throw e; };
const refuse = async () => down();          // as the driver does it: a promise that fails
const quiet = console.error;
const hush = async work => { console.error = () => {}; try { return await work(); } finally { console.error = quiet; } };

function fresh(ev = {}) {
    for (const k of ["event_entries", "event_album_drafts", "event_entry_quotas", "event_entry_prizes", "players"]) rows[k] = [];
    blobs.clear();
    const now = Date.now();
    rows.events = [{ id: "ev1", title: "Rush", date: iso(now - H), endDate: iso(now + H), ...ev }, { id: "ev2", title: "Other", date: iso(now - H), endDate: iso(now + H) }];
    rows.event_entries_config = [{ _id: "open", mode: "event", eventId: "ev1" }, { _id: "albums", events: ["ev1", "ev2"] }];
    calm();
}
const start = (name, w, o = {}) => call(A, "POST", {}, { op: "start", habboName: name, count: 1, ref: ref(), pressed: "", ...o }, w);
const pic = (d, w, n = 1, b = jpeg()) => call(A, "POST", {}, { op: "picture", id: d.id, secret: d.secret, n, dataUrl: url(b) }, w);
const fin = (d, w) => call(A, "POST", {}, { op: "finish", id: d.id, secret: d.secret }, w);
async function ready(name, w, count = 1) { const s = await start(name, w, { count }); assert.strictEqual(s.status, 201, JSON.stringify(s.body)); for (let n = 1; n <= count; n++) await pic(s.body, w, n); return s.body; }
const whole = async (name, w) => fin(await ready(name, w), w);
const draftOf = id => rows.event_album_drafts.find(d => d.id === id);

const only = process.argv[2];
const cases = {
    async "a start the database couldn't answer keeps the first Send time"() {
        for (const where of ["event_entries_config.find", "event_entries.find", "event_album_drafts.insertOne", "connect"]) {
            fresh();
            const w = { ip: "198.51.100.1" }, R = ref(), a = Date.now();
            if (where === "connect") connect = async () => down();
            else between((n, k, x, run) => (`${n}.${k}` === where || (where === "event_entries_config.find" && n === "event_entries_config") ? down() : run()));
            const no = await hush(() => start("Slow", w, { ref: R }));
            const b = Date.now();
            connect = async () => db; calm();
            assert.strictEqual(no.status, 503); assert.ok(no.body.pressed, where + ": the time comes back");
            await wait(60);
            const s = await start("Slow", w, { ref: R, pressed: no.body.pressed });
            assert.strictEqual(s.status, 201);
            const at = draftOf(s.body.id).pressedAt.getTime();
            assert.ok(at >= a && at <= b, where + ": the first press, not the second");
        }
    },
    async "a second 503 hands back the same time, and the limit after it too"() {
        fresh();
        const w = { ip: "198.51.100.2", player: "p6" }, R = ref();
        for (let i = 1; i <= 6; i++) rows.players.push({ id: "p" + i });
        for (let i = 1; i <= 5; i++) assert.strictEqual((await whole("Home" + i, { ip: w.ip, player: "p" + i })).status, 201);
        const a = Date.now();
        between((n, k, x, run) => (n === "event_entries_config" ? down() : run()));
        let r = await hush(() => start("Six", w, { ref: R }));
        const b = Date.now(); await wait(30);
        r = await hush(() => start("Six", w, { ref: R, pressed: r.body.pressed })); assert.strictEqual(r.status, 503);
        calm(); await wait(30);
        r = await start("Six", w, { ref: R, pressed: r.body.pressed });
        assert.strictEqual(r.status, 429); assert.ok(/^Only 5 entries.*time you pressed Send are kept/.test(r.body.error), r.body.error); assert.ok(r.body.pressed);
        rows.event_entries.forEach(x => { x.createdAt = new Date(x.createdAt - 11 * M); });
        r = await start("Six", w, { ref: R, pressed: r.body.pressed });
        assert.strictEqual(r.status, 201);
        await pic(r.body, w); assert.strictEqual((await fin(r.body, w)).status, 201);
        const at = rows.event_entries.find(x => x.habboName === "Six").startedAt.getTime();
        assert.ok(at >= a && at <= b, "through two 503s and the ten minutes, the first");
    },
    async "a page from before this sends no `pressed` and is answered as before"() {
        fresh();
        const w = { ip: "198.51.100.3" };
        for (let i = 0; i < 4; i++) await whole("Old" + i, w);
        rows.event_entries.push({ id: "x", habboName: "x", eventId: "ev2", net: w.ip, from: { id: "z" }, createdAt: new Date() });
        const body = { op: "start", habboName: "Old5", count: 1, ref: ref() };
        const r = await call(A, "POST", {}, body, w);
        assert.strictEqual(r.status, 429); assert.ok(!/kept/.test(r.body.error));
        rows.event_entries = [];
        assert.strictEqual((await call(A, "POST", {}, body, w)).status, 201);
        assert.strictEqual((await call(A, "POST", {}, { op: "start", habboName: "Older", count: 1 }, w)).status, 201, "no ref either");
    },
    async "no time but this server's own, for that sender, press, name, count and event"() {
        fresh();
        const w = { ip: "198.51.100.4" }, R = ref();
        between((n, k, x, run) => (n === "event_entries_config" ? down() : run()));
        const tok = (await hush(() => start("Mine", w, { ref: R }))).body.pressed; calm();
        assert.ok(tok);
        const early = Date.now() - 30 * M;
        await wait(20);
        const cut = Date.now();
        const tries = [
            ["edited time", { ref: R, pressed: tok.replace(/^\d{13}/, String(early)) }, "Mine", w],
            ["another press", { pressed: tok }, "Mine", w], ["another name", { ref: R, pressed: tok }, "Yours", w],
            ["another count", { ref: R, pressed: tok, count: 2 }, "Mine", w], ["another sender", { ref: R, pressed: tok }, "Mine", { ip: "198.51.100.5" }],
            ["an account", { ref: R, pressed: tok }, "Mine", { ...w, player: "p1" }],
            ["rubbish", { ref: R, pressed: "1.2.3" }, "Mine", w], ["an object", { ref: R, pressed: { $gt: "" } }, "Mine", w], ["a number", { ref: R, pressed: early }, "Mine", w]
        ];
        rows.players.push({ id: "p1" });
        for (const [what, o, name, who] of tries) {
            rows.event_album_drafts = [];
            const r = await start(name, who, o);
            assert.strictEqual(r.status, 201, what); assert.ok(draftOf(r.body.id).pressedAt.getTime() >= cut, what + " isn't taken");
        }
        // two hours, a draft's own life
        rows.event_album_drafts = [];
        const now = Date.now;
        Date.now = () => now() + 2 * H + 1000;
        const D0 = Date; global.Date = class extends D0 { constructor(...a) { if (a.length) super(...a); else super(D0.now()); } static now() { return now() + 2 * H + 1000; } };
        try {
            rows.events[0].endDate = iso(now() + 9 * H);
            const r = await start("Mine", w, { ref: R, pressed: tok });
            assert.strictEqual(r.status, 201); assert.ok(draftOf(r.body.id).pressedAt.getTime() > now() + H, "too old to count");
        } finally { global.Date = D0; Date.now = now; }
        // for another event
        fresh();
        for (let i = 0; i < 5; i++) rows.event_entries.push({ id: "f" + i, habboName: "f" + i, eventId: "ev1", net: w.ip, from: { id: "f" + i }, createdAt: new Date() });
        const lim = await start("Mine", w, { ref: R }); assert.ok(lim.body.pressed);
        rows.event_entries = []; rows.event_entries_config[0].eventId = "ev2"; await wait(20);
        const t = Date.now(), other = await start("Mine", w, { ref: R, pressed: lim.body.pressed });
        assert.ok(draftOf(other.body.id).pressedAt.getTime() >= t, "another event's time isn't taken");
    },
    async "never from before the event opened; a Send in time stands after the close"() {
        const w = { ip: "198.51.100.6" }, R = ref();
        const lost = async () => { between((n, k, x, run) => (n === "event_entries_config" ? down() : run())); const r = await hush(() => start("Edge", w, { ref: R })); calm(); return r.body.pressed; };
        fresh({ date: iso(Date.now() + 60) });
        let tok = await lost(); await wait(80);
        let s = await start("Edge", w, { ref: R, pressed: tok });
        assert.strictEqual(s.status, 201); assert.ok(draftOf(s.body.id).pressedAt >= new Date(rows.events[0].date), "this Send's time, not one from before the opening");
        fresh({ endDate: iso(Date.now() + 60) });
        tok = await lost(); await wait(80);
        assert.strictEqual((await start("Edge", w, { ref: ref() })).status, 403);
        s = await start("Edge", w, { ref: R, pressed: tok });
        assert.strictEqual(s.status, 201, "pressed before the close"); assert.ok(draftOf(s.body.id).pressedAt < new Date(rows.events[0].endDate));
        // closed by hand is closed
        rows.event_album_drafts = []; rows.event_entries_config[0].mode = "closed";
        assert.strictEqual((await start("Edge", w, { ref: R, pressed: tok })).status, 403);
    },
    async "too many on the way: the time comes back with that refusal as well"() {
        fresh();
        const w = { ip: "198.51.100.7" };
        for (const n of ["a1", "a2", "a3", "a4"]) await ready(n, w);
        const R = ref(), a = Date.now(), r = await start("a5", w, { ref: R }), b = Date.now();
        assert.strictEqual(r.status, 429); assert.ok(r.body.pressed);
        rows.event_album_drafts = []; await wait(20);
        const s = await start("a5", w, { ref: R, pressed: r.body.pressed }), at = draftOf(s.body.id).pressedAt.getTime();
        assert.ok(at >= a && at <= b);
        // a refusal no wait clears has none
        fresh(); rows.players.push({ id: "p1" }); const p = { ip: w.ip, player: "p1" };
        await whole("Two", p); await whole("Two", p);
        const no = await start("Two", p); assert.strictEqual(no.body.eventFull, true); assert.ok(!("pressed" in no.body));
    },
    async "a picture swapped as the send is finished can't have the old time"() {
        for (let i = 0; i < 24; i++) {
            fresh();
            const w = { ip: "198.51.100.8" }, d = await ready("Swap", w), first = draftOf(d.id).pressedAt.getTime(), b = jpeg();
            await wait(30);
            between(async (n, k, x, run) => { await wait(2); return run(); });
            const set = store.set; store.set = async (...a) => { await wait(4); return set(...a); };
            const p = pic(d, w, 1, b); await wait(i);
            const f = await fin(d, w); const r = await p; store.set = set;
            const e = rows.event_entries[0];
            assert.ok(f.status === 201 && [200, 409].includes(r.status));
            if (blobs.get(`entries/albums/${d.id}/01`).data.equals(b)) assert.ok(e.startedAt.getTime() > first, "swapped in with the old Send time at " + i);
        }
    },
    async "two at once for the last place: one is kept"() {
        for (let i = 0; i < 12; i++) {
            for (const kind of ["the network's day", "the player's day", "four signed out"]) {
                fresh();
                const ip = "198.51.100.9", old = new Date(Date.now() - 3 * H);
                const had = (n, o) => { for (let k = 0; k < n; k++) rows.event_entries.push({ id: "h" + k, habboName: "h" + k, nameKey: "h" + k, eventId: "ev9", net: ip, from: { id: "h" + k }, status: "new", createdAt: old, ...o }); };
                rows.players.push({ id: "p1" }, { id: "p2" });
                let who = [{ ip, player: "p1" }, { ip, player: "p2" }];
                if (kind === "the network's day") had(39);
                if (kind === "the player's day") { had(9, { from: { id: "p1" }, net: "x" }); who = [who[0], who[0]]; }
                if (kind === "four signed out") { had(3, { from: null, eventId: "ev1" }); who = [{ ip }, { ip }]; }
                const ds = [await ready("La", who[0]), await ready("Lb", who[1])];
                between(async (n, k, x, run) => { await wait(1 + Math.random() * 3); return run(); });
                const out = await Promise.all(ds.map((d, k) => fin(d, who[k])));
                assert.deepStrictEqual(out.map(r => r.status).sort(), [201, 429], kind + ": " + JSON.stringify(out.map(r => r.body.error)));
            }
        }
    },
    async "four at once by one entrant: one entry and one correction, whatever order the marks land in"() {
        for (let i = 0; i < 60; i++) {
            fresh(); rows.players.push({ id: "p1" });
            const w = { ip: "198.51.100.10", player: "p1" }, ds = [];
            for (let k = 0; k < 4; k++) ds.push(await ready("Four", w));
            between(async (n, k, x, run) => { await wait(n === "event_entries" && k === "updateOne" ? Math.random() * 80 : Math.random() * 3); return run(); });
            await Promise.all(ds.sort(() => Math.random() - 0.5).map(d => fin(d, w)));
            const kept = rows.event_entries;
            assert.ok(kept.length <= 2 && kept.length >= 1);
            assert.strictEqual(kept.filter(x => x.correction !== true).length, 1, `run ${i}: ${kept.length} kept, ${kept.filter(x => x.correction).length} marked Correction`);
        }
    },
    async "an entry refused but not taken back isn't given a link later"() {
        fresh(); rows.players.push({ id: "p1" });
        const w = { ip: "198.51.100.11", player: "p1" }, ds = [];
        for (let k = 0; k < 3; k++) ds.push(await ready("Three", w));
        await fin(ds[0], w); await fin(ds[1], w);
        between((n, k, x, run) => (n === "event_entries" && k === "deleteOne" ? down() : run()));
        const no = await hush(() => fin(ds[2], w)); calm();
        assert.strictEqual(no.status, 503); assert.strictEqual(rows.event_entries.length, 3, "still there");
        const d = draftOf(ds[2].id); if (d.finishing) d.finishing = new Date(Date.now() - 16000);
        const r = await fin(ds[2], w);
        assert.strictEqual(r.status, 429, "refused, as it was"); assert.strictEqual(r.body.eventFull, true);
        assert.strictEqual(rows.event_entries.length, 2);
    },
    async "an insert whose answer was lost: the next ask has the link, one entry"() {
        fresh();
        const w = { ip: "198.51.100.12" }, d = await ready("Lost", w);
        let once = true;
        between(async (n, k, x, run) => { const r = await run(); if (once && n === "event_entries" && k === "insertOne") { once = false; down(); } return r; });
        assert.strictEqual((await hush(() => fin(d, w))).status, 503);
        const r = await fin(d, w);
        assert.strictEqual(r.status, 201); assert.strictEqual(rows.event_entries.length, 1); assert.strictEqual(rows.event_entries[0].album.token, r.body.token);
    },
    async "a slow finish and the one after it never give a link that is then dead"() {
        fresh(); rows.players.push({ id: "p1" });
        const w = { ip: "198.51.100.13", player: "p1" }, d = await ready("Slow", w);
        let go; const held = new Promise(r => { go = r; }); let n0 = 0;
        // the first stops at its limits' read, for longer than SETTLE_MS, and then fails
        between((n, k, x, run) => (n === "event_entries" && /find$|countDocuments/.test(k) && rows.event_entries.length && !n0++ ? held.then(down) : run()));
        const a = hush(() => fin(d, w)); await wait(40);
        draftOf(d.id).finishing = new Date(Date.now() - 16000);
        const b = await fin(d, w); assert.strictEqual(b.status, 201);
        go(); const first = await a;
        assert.strictEqual(first.status, 503);
        assert.strictEqual((await call(A, "GET", { a: b.body.token })).status, 200, "the link works");
    },
    async "the open answer: a few seconds at the edge, never across a change"() {
        const ask = async () => { const r = await call(E, "GET", { action: "open" }); const h = r.headers["Netlify-CDN-Cache-Control"]; return { closed: r.body.closed, h, s: h ? Number(/s-maxage=(\d+)/.exec(h)[1]) : 0, v: r.headers["Netlify-Vary"], cc: r.headers["Cache-Control"] }; };
        fresh();
        let r = await ask();
        assert.deepStrictEqual([r.closed, r.h, r.v, r.cc], [false, "public, durable, s-maxage=5", "query=action", "no-store"]);
        // opening or closing, by its dates or by times set in the Warren, any time up to it
        for (const left of [500, 1500, 3000, 4200, 7000, 9000, 11000, 13000, 60000]) for (const how of ["opens", "closes", "opens, set", "closes, set"]) {
            // Times set in the Warren are whole seconds at the finest.
            const at = / set/.test(how) ? Math.ceil((Date.now() + left) / 1000) * 1000 : Date.now() + left;
            fresh(how === "opens" ? { date: iso(at) } : how === "closes" ? { endDate: iso(at) } : {});
            if (how === "opens, set") rows.event_entry_prizes = [{ _id: "ev1", entryOpens: new Date(at) }];
            if (how === "closes, set") rows.event_entry_prizes = [{ _id: "ev1", entryCloses: new Date(at) }];
            r = await ask();
            assert.strictEqual(r.closed, /opens/.test(how));
            assert.ok(Date.now() + 2 * r.s * 1000 < at, `${how} in ${left}ms: kept ${r.s}s`);
            if (left >= 13000) assert.strictEqual(r.s, 5);
        }
        // on Automatic, the next event to start
        fresh(); rows.event_entries_config[0] = { _id: "open", mode: "auto" }; rows.events = [{ id: "ev1", title: "Soon", date: iso(Date.now() + 1500), endDate: iso(Date.now() + H) }];
        assert.strictEqual((await ask()).s, 0);
        // read before the opening, answered after it
        fresh({ date: iso(Date.now() + 40) });
        between(async (n, k, x, run) => { const out = await run(); if (n === "event_entries_config" || n === "events") await wait(n === "events" ? 60 : 1); return out; });
        r = await ask(); calm();
        assert.ok(r.closed && !r.h, "a closed answer that is already old isn't kept");
        assert.strictEqual((await ask()).closed, false);
        // closed by hand: a kept answer never decides a send
        fresh(); assert.ok((await ask()).h); rows.event_entries_config[0].mode = "closed";
        assert.strictEqual((await start("Hand", { ip: "198.51.100.14" })).status, 403);
        const list = await call(E, "GET", {}, undefined, { admin: true });
        assert.ok(!list.headers["Netlify-CDN-Cache-Control"], "the Warren's list is never kept");
    },
    async "a player forgotten while their submission is finished isn't left on it"() {
        const { PLACES } = T.fn("player-forget"), id = "123456789012345678";
        const forget = () => call("player-forget", "POST", {}, { id, confirm: true }, { admin: true });
        for (let i = 0; i < 40; i++) {
            fresh(); rows.players.push({ id });
            const w = { ip: "198.51.100.19", player: id }, d = await ready("Gone", w);
            between(async (n, k, x, run) => {
                if (Math.random() < .5) await wait(Math.random() * 6);
                if (k !== "updateMany" && k !== "deleteMany") return run();
                // the stand-in has neither
                const [f, u] = x; let m = 0;
                for (const r of rows[n] || []) if (n.startsWith("event_") && f["from.id"] && r.from && r.from.id === f["from.id"]) { r.from = null; m++; }
                return { modifiedCount: m, deletedCount: 0 };
            });
            const f = fin(d, w); await wait(Math.random() * 12);
            assert.strictEqual((await forget()).status, 200); await f;
            assert.ok(!rows.event_entries.some(e => e.from), "run " + i);
        }
        // the drafts' unlink failing leaves the rest for the next run
        fresh(); const touched = [];
        between(async (n, k, x, run) => { if (/Many/.test(k)) { touched.push(n); if (n === "event_album_drafts") down(); return { modifiedCount: 0, deletedCount: 0 }; } return run(); });
        assert.strictEqual((await hush(forget)).status, 503); assert.ok(!touched.some(n => n !== "event_album_drafts" && n !== "habbo_cache"), touched.join());
        touched.length = 0;
        between(async (n, k, x, run) => { if (!/Many/.test(k)) return run(); touched.push(n); return { modifiedCount: 1, deletedCount: 1 }; });
        assert.strictEqual((await forget()).status, 200); assert.strictEqual(touched.filter(n => n !== "habbo_cache").length, PLACES.length, "every place, once");
    },
    async "when the last picture arrived is on the entry, and in the Warren's list"() {
        fresh();
        const w = { ip: "198.51.100.15" }, s = await start("Late", w, { count: 2 }), one = jpeg();
        await pic(s.body, w, 1, one); await wait(30);
        const a = Date.now(); await pic(s.body, w, 2); const b = Date.now(); await wait(30);
        await pic(s.body, w, 1, one);       // the same one again is no new arrival
        await fin(s.body, w);
        const e = (await call(E, "GET", {}, undefined, { admin: true })).body.entries[0], at = Date.parse(e.album.lastAt);
        assert.ok(at >= a && at <= b); assert.ok(Date.parse(e.startedAt) < at && Date.parse(e.createdAt) >= at);
    },
    async "the day's bytes: set aside a little at a time, and still never past the limit"() {
        fresh();
        const w = { ip: "198.51.100.16" }, MB = 1048576, sum = k => rows.event_entry_quotas.filter(q => q._id.startsWith(k)).reduce((n, q) => n + q.bytes, 0);
        const s = (await start("Bytes", w, { count: 25 })).body, sizes = 25;
        ops = [];
        for (let n = 1; n <= 24; n += 3) await Promise.all([n, n + 1, n + 2].map(k => pic(s, w, k, jpeg(MB))));
        await pic(s, w, 25, jpeg(MB));
        const d = draftOf(s.id);
        assert.ok(d.used >= sizes * MB && d.paid >= d.used, "none kept uncounted"); assert.strictEqual(sum("a-all:"), d.paid); assert.ok(d.paid - d.used < 24 * MB);
        assert.ok(ops.length <= 25 * 2 + 12, ops.length + " calls for 25 pictures (it was 100)");
        // the sender's 400MB: what is left is used to the last whole picture, and no further
        fresh();
        const t = (await start("Edge", w, { count: 6 })).body;
        await pic(t, w, 1, jpeg(MB)); const mine = rows.event_entry_quotas.find(q => /^a:/.test(q._id)); draftOf(t.id).used = draftOf(t.id).paid;
        mine.bytes = 400 * MB - 2.5 * MB;
        const out = []; for (let n = 2; n <= 6; n++) out.push((await pic(t, w, n, jpeg(MB))).status);
        assert.deepStrictEqual(out, [200, 200, 429, 429, 429]); assert.ok(mine.bytes <= 400 * MB);
        // all at once, on the same few bytes: what doesn't fit isn't kept
        fresh();
        const u = (await start("Burst", w, { count: 20 })).body;
        await pic(u, w, 1, jpeg(MB)); const m2 = rows.event_entry_quotas.find(q => /^a:/.test(q._id)); m2.bytes = 400 * MB; const x = draftOf(u.id); x.used = x.paid - 2 * MB;
        const all = await Promise.all(Array.from({ length: 19 }, (_, k) => pic(u, w, k + 2, jpeg(MB - 200))));
        assert.ok(all.filter(r => r.status === 200).length <= 2 && draftOf(u.id).used <= draftOf(u.id).paid, JSON.stringify(all.map(r => r.status)));
        assert.strictEqual(Object.keys(draftOf(u.id).pictures).length, 1 + all.filter(r => r.status === 200).length);
    },
    async "bytes set aside are given back when the database then fails"() {
        const w = { ip: "198.51.100.21" }, MB = 1048576;
        const sums = () => ["a:", "a-all:"].map(k => rows.event_entry_quotas.filter(q => q._id.startsWith(k)).reduce((n, q) => n + q.bytes, 0));
        // the draft's write; one day counter of the two, either one; the moved Send time
        const fails = {
            write: (n, k) => n === "event_album_drafts" && k === "findOneAndUpdate",
            mine: (n, k, x) => n === "event_entry_quotas" && k === "findOneAndUpdate" && x[0]._id.startsWith("a:"),
            site: (n, k, x) => n === "event_entry_quotas" && k === "findOneAndUpdate" && x[0]._id.startsWith("a-all:")
        };
        for (const [what, on] of Object.entries(fails)) {
            fresh();
            const s = (await start("Back", w, { count: 10 })).body;
            between((n, k, x, run) => (on(n, k, x) ? refuse() : run()));
            for (let k = 0; k < 5; k++) assert.strictEqual((await hush(() => pic(s, w, 1, jpeg(MB)))).status, 503, what);
            calm();
            assert.deepStrictEqual(sums(), [0, 0], what + ": nothing left counted");
            assert.strictEqual((await pic(s, w, 1, jpeg(MB))).status, 200);
            assert.deepStrictEqual(sums(), [draftOf(s.id).paid, draftOf(s.id).paid], what + ": and counted once it is kept");
        }
        fresh();
        const s = (await start("Back", w, { count: 1 })).body;
        await pic(s, w, 1, jpeg(MB)); const before = sums();
        between((n, k, x, run) => (n === "event_album_drafts" && k === "updateOne" ? refuse() : run()));
        assert.strictEqual((await hush(() => pic(s, w, 1, jpeg(3 * MB)))).status, 503); calm();
        assert.deepStrictEqual(sums(), before, "a swap that failed");
        // kept, and only the last step failed: the draft still has what it was given
        fresh();
        const t = (await start("Owed", w, { count: 5 })).body;
        await pic(t, w, 1, jpeg(MB)); const d = draftOf(t.id); let once = true;
        between(async (n, k, x, run) => {
            if (n === "event_album_drafts" && k === "findOneAndUpdate" && once) { once = false; d.used = d.paid; }
            return n === "event_album_drafts" && k === "updateOne" ? refuse() : run();
        });
        assert.strictEqual((await hush(() => pic(t, w, 2, jpeg(MB)))).status, 503); calm();
        assert.deepStrictEqual(sums(), [d.paid, d.paid], "no more given back than was taken");
    },
    async "an old draft given up never lets in an entry that wasn't checked"() {
        fresh();
        for (let i = 1; i <= 6; i++) rows.players.push({ id: "p" + i });
        const home = "198.51.100.22", own = { ip: home, player: "p6" };
        const old = await ready("Sixth", own);
        for (let i = 1; i <= 5; i++) assert.strictEqual((await whole("Home" + i, { ip: home, player: "p" + i })).status, 201);
        // its finish stops between the insert and the limits
        let stop = true;
        between((n, k, x, run) => (n === "event_entries" && rows.event_entries.length === 6 && stop ? refuse() : run()));
        assert.strictEqual((await hush(() => fin(old, own))).status, 503); stop = false; calm();
        assert.strictEqual(rows.event_entries.length, 6);
        // quiet for ten minutes, so the first to be given up
        const d = draftOf(old.id); d.finishing = d.touchedAt = d.createdAt = new Date(Date.now() - 10 * M);
        // the same account, from another connection, with as many drafts as it may have
        const away = { ip: "198.51.100.23", player: "p6" };
        for (let k = 0; k < 4; k++) await start("Sixth", away);
        assert.ok(!draftOf(old.id).done, "not taken as finished");
        const r = await fin(old, own);
        assert.strictEqual(r.status, 429, JSON.stringify(r.body)); assert.strictEqual(rows.event_entries.length, 5, "over the limit, so not kept");
    },
    async "several pictures in one request: all taken or none, for the calls of one"() {
        fresh();
        const w = { ip: "198.51.100.20" }, s = (await start("List", w, { count: 10 })).body;
        const send = list => call(A, "POST", {}, { op: "pictures", id: s.id, secret: s.secret, list }, w);
        const p = n => ({ n, dataUrl: url(jpeg()), small: url(jpeg()) });
        for (const list of [undefined, [], {}, [p(1), p(1)], [p(11)], [p(0)], [null], ["x"], Array.from({ length: 9 }, (_, i) => p(i + 1))]) assert.strictEqual((await send(list)).status, 400, JSON.stringify(list || null).slice(0, 40));
        let r = await send([p(1), { n: 2, dataUrl: "data:image/png;base64,AAAA" }, p(3)]);
        assert.deepStrictEqual([r.status, r.body.n], [400, 2]); assert.ok(/^Picture 2 couldn't be read/.test(r.body.error));
        assert.strictEqual(blobs.size, 0); assert.deepStrictEqual(draftOf(s.id).pictures, {});
        assert.strictEqual((await call(A, "POST", {}, { op: "pictures", id: s.id, secret: "0".repeat(48), list: [p(1)] }, w)).status, 410);
        await send([p(1)]); ops = [];
        r = await send([2, 3, 4, 5, 6, 7, 8, 9].map(p));
        assert.deepStrictEqual([r.status, r.body.sent], [200, [2, 3, 4, 5, 6, 7, 8, 9]]); assert.ok(ops.length <= 5, ops.join()); assert.ok(Number.isFinite(r.body.ms));
        await send([p(10)]);
        assert.strictEqual((await fin(s, w)).status, 201); assert.strictEqual(blobs.size, 20);
        assert.strictEqual((await send([p(1)])).status, 409, "final once sent");
        // a bad one is found before the database is asked anything
        ops = []; await call(A, "POST", {}, { op: "pictures", id: s.id, secret: s.secret, list: "x" }, w); assert.strictEqual(ops.length, 0);
    },
    async "the form is told the moment it opens, and only then"() {
        const ask = async () => (await call(E, "GET", { action: "open" })).body;
        fresh({ date: iso(Date.now() + 5 * M) });
        let r = await ask(); assert.ok(r.closed && r.opens === true && r.changesAt === rows.events[0].date);
        fresh(); r = await ask(); assert.ok(!r.closed && r.changesAt && !("opens" in r), "its closing isn't an opening");
        fresh({ date: iso(Date.now() - 2 * H), endDate: iso(Date.now() - H) }); r = await ask(); assert.ok(r.closed && !("opens" in r), "over");
        // a time set in the Warren stays unsaid until ten minutes before
        const at = new Date(Math.ceil(Date.now() / 1000) * 1000 + 30 * M);
        fresh(); rows.event_entry_prizes = [{ _id: "ev1", entryOpens: at }];
        r = await ask(); assert.ok(r.closed && !("opens" in r) && Date.parse(r.changesAt) < at - 10 * M);
        rows.event_entry_prizes[0].entryOpens = new Date(at - 25 * M);
        r = await ask(); assert.ok(r.opens && Date.parse(r.changesAt) === at - 25 * M);
        rows.event_entries_config[0].mode = "closed"; r = await ask(); assert.ok(r.closed && !("opens" in r), "closed by hand");
    },
    async "database calls for a submission of 25"() {
        fresh(); rows.players.push({ id: "p1" }, { id: "p2" });
        await whole("Warm", { ip: "198.51.100.17", player: "p2" });     // the indexes' check is the first one's
        const w = { ip: "198.51.100.18", player: "p1" }; ops = [];
        const s = (await start("Count", w, { count: 25 })).body, a = ops.length;
        for (let n = 1; n <= 25; n++) await pic(s, w, n, jpeg(900000));
        const b = ops.length; assert.strictEqual((await fin(s, w)).status, 201);
        console.log(`  one at a time: start ${a}, 25 pictures ${b - a}, finish ${ops.length - b}: ${ops.length} in all`);
        assert.ok(a <= 12 && ops.length - b <= 9 && ops.length <= 85, ops.length + " calls");
        ops = [];
        const t = (await start("Count", w, { count: 25 })).body;
        for (let n = 1; n <= 25; n += 3) await call(A, "POST", {}, { op: "pictures", id: t.id, secret: t.secret, list: [n, n + 1, n + 2].filter(x => x <= 25).map(x => ({ n: x, dataUrl: url(jpeg(900000)) })) }, w);
        assert.strictEqual((await fin(t, w)).status, 201);
        console.log(`  three at a time, as the console sends them: ${ops.length} in all`);
        assert.ok(ops.length <= 48, ops.length + " calls");
    }
};
(async () => {
    let bad = 0;
    for (const [name, run] of Object.entries(cases)) {
        if (only && !name.includes(only)) continue;
        try { await run(); console.log("ok   " + name); } catch (e) { bad++; console.error = quiet; console.log("FAIL " + name + "\n     " + String(e && e.message || e).split("\n").slice(0, 3).join(" ").slice(0, 300) + (e instanceof assert.AssertionError ? "" : "\n" + e.stack)); }
    }
    if (bad) { console.log(bad + " failed"); process.exit(1); }
    console.log("entry rush: all passed");
})();
