/* Event albums (11 Dec 2026): the real functions (event-albums, event-entries,
   image, album-sweep) on an in-memory database and store. Never touches the
   real ones. Required rather than run, it lends that stand-in to a test page.
   node tools/test-event-albums.js */
"use strict";
const assert = require("assert");
const path = require("path");
const Module = require("module");
process.env.SESSION_SECRET = process.env.SESSION_SECRET || "test-only";
for (const k of Object.keys(process.env)) if (/MONGO|BLOBS/i.test(k)) delete process.env[k];
delete process.env.NETLIFY_DEV;

const rows = {};
const get = (d, k) => k.split(".").reduce((o, p) => (o == null ? undefined : o[p]), d);
function put(d, k, v, drop) {
    const parts = k.split("."), last = parts.pop();
    const o = parts.reduce((x, p) => (x[p] = x[p] || {}), d);
    if (drop) delete o[last]; else o[last] = v;
}
const num = v => (v instanceof Date ? v.getTime() : v);
const test = (v, c) => {
    if (c instanceof RegExp) return c.test(v || "");
    if (c && typeof c === "object" && !Array.isArray(c) && !(c instanceof Date)) {
        return Object.entries(c).every(([op, x]) => {
            if (op === "$in") return x.includes(v === undefined ? null : v);
            if (op === "$nin") return !x.includes(v);
            if (op === "$exists") return (v !== undefined) === x;
            if (op === "$ne") return v !== x;
            if (op === "$gte") return num(v) >= num(x);
            if (op === "$gt") return num(v) > num(x);
            if (op === "$lt") return num(v) < num(x);
            if (op === "$lte") return num(v) <= num(x);
            if (op === "$regex") return new RegExp(x, c.$options || "").test(v || "");
            if (op === "$options") return true;
            if (op === "$type") return x === "string" ? typeof v === "string" : x === "date" ? v instanceof Date : false;
            throw new Error("the stand-in has no " + op);
        });
    }
    if (c === null) return v === null || v === undefined;
    return num(v) === num(c);
};
const matches = (d, q) => Object.entries(q || {}).every(([k, v]) => (k === "$or" ? v.some(x => matches(d, x)) : test(get(d, k), v)));
const clone = x => (x instanceof Date ? new Date(x) : Array.isArray(x) ? x.map(clone) : x && typeof x === "object" ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, clone(v)])) : x);
function cut(d, projection) {
    const out = clone(d);
    if (out && projection && !Object.values(projection).some(v => v === 1)) Object.keys(projection).forEach(k => put(out, k, 0, true));
    return out;
}
function coll(name) {
    const S = () => (rows[name] = rows[name] || []);
    function change(f, u, o = {}) {
        let d = S().find(x => matches(x, f));
        if (!d) {
            if (!o.upsert) return null;
            S().push(d = {});
            Object.entries(f).forEach(([k, v]) => { if (!k.startsWith("$") && (typeof v !== "object" || v === null)) put(d, k, v); });
            Object.entries(u.$setOnInsert || {}).forEach(([k, v]) => put(d, k, clone(v)));
        }
        Object.entries(u.$set || {}).forEach(([k, v]) => put(d, k, clone(v)));
        Object.keys(u.$unset || {}).forEach(k => put(d, k, 0, true));
        Object.entries(u.$inc || {}).forEach(([k, v]) => put(d, k, (get(d, k) || 0) + v));
        Object.entries(u.$addToSet || {}).forEach(([k, v]) => { const l = get(d, k) || []; if (!l.includes(v)) put(d, k, l.concat(v)); });
        Object.entries(u.$pull || {}).forEach(([k, v]) => put(d, k, (get(d, k) || []).filter(x => x !== v)));
        return d;
    }
    return {
        find(q, o = {}) {
            let sort = null, lim = 0, skip = 0;
            const api = {
                sort(s) { sort = s; return api; }, limit(n) { lim = n; return api; }, skip(n) { skip = n; return api; }, project() { return api; },
                async toArray() {
                    const r = S().filter(d => matches(d, q));
                    if (sort) r.sort((a, b) => { for (const [k, dir] of Object.entries(sort)) { const x = num(get(a, k)), y = num(get(b, k)); if (x !== y) return (x > y ? 1 : -1) * dir; } return 0; });
                    return r.slice(skip, lim ? skip + lim : undefined).map(d => cut(d, o.projection));
                }
            };
            return api;
        },
        // The entries list's pipeline (event-entries.js handleList), stage by stage.
        aggregate(stages) {
            return { async toArray() {
                let r = S().map(clone);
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
        async findOne(q, o = {}) { return cut(S().find(d => matches(d, q)) || null, o.projection); },
        async countDocuments(q) { return S().filter(d => matches(d, q)).length; },
        async insertOne(d) {
            if (d.id && S().some(x => x.id === d.id)) { const e = new Error("duplicate"); e.code = 11000; throw e; }
            S().push(clone(d));
        },
        async updateOne(f, u, o) { return { matchedCount: change(f, u, o) ? 1 : 0, modifiedCount: 1 }; },
        async updateMany() { return { matchedCount: 0 }; },
        async findOneAndUpdate(f, u, o) { return clone(change(f, u, o)); },
        async deleteOne(q) { const i = S().findIndex(d => matches(d, q)); if (i >= 0) S().splice(i, 1); return { deletedCount: i >= 0 ? 1 : 0 }; },
        async deleteMany() { return { deletedCount: 0 }; },
        async createIndex() {}
    };
}
const db = { collection: coll };
const blobs = new Map();
let storeDown = false;
const store = {
    async set(k, v, o) { if (storeDown) throw new Error("store down"); blobs.set(k, { data: Buffer.from(v), metadata: (o && o.metadata) || {} }); },
    async getWithMetadata(k) { if (storeDown) throw new Error("store down"); return blobs.get(k) || null; },
    async getMetadata(k) { if (storeDown) throw new Error("store down"); return blobs.has(k) ? { metadata: blobs.get(k).metadata } : null; },
    async delete(k) { if (storeDown) throw new Error("store down"); blobs.delete(k); }
};
const isAdmin = e => e.headers["x-admin-token"] === "admin";
const fakes = {
    "./_db": { getDb: async () => db, ensureUniqueIndex: async () => {}, ensureIndex: async () => {} },
    "./_images": { imagesStore: () => store },
    "./_auth": { hasLiveSession: async () => true,
        hasAccount: async e => isAdmin(e), canWrite: async e => isAdmin(e),
        refuseWrite: async () => ({ statusCode: 403, headers: {}, body: "{}" }), roleOf: async () => "owner", WRITE_SCOPES: { owner: ["site"] },
        usernameFromToken: () => "tester", isAuthorized: isAdmin,
        UNAUTHORIZED: { statusCode: 401, headers: {}, body: "{}" }, AUTH_UNAVAILABLE: { statusCode: 503, headers: {}, body: "{}" }, isAuthUnavailable: () => false
    },
    "./_errors": { withErrorReporting: (n, f) => f }
};
const load0 = Module._load;
Module._load = function (req, parent, ...r) { if (fakes[req] && parent && /netlify[\\/]functions/.test(parent.filename)) return fakes[req]; return load0.call(this, req, parent, ...r); };
const FN = path.join(__dirname, "..", "netlify", "functions");
const fn = name => require(path.join(FN, name + ".js"));
const { signPlayer, COOKIE } = fn("_player");
const cookieOf = id => `${COOKIE}=${signPlayer({ id, name: "Discord " + id, nick: "Nick" + id })}`;

async function call(name, method, qs, body, { ip = "203.0.113.5", admin = false, player = null, origin } = {}) {
    // Two entries a moment apart, as they are in life: the earlier is the entry.
    if (method === "POST") await new Promise(done => setTimeout(done, 3));
    const headers = { host: "x.test", "x-nf-client-connection-ip": ip };
    if (admin) headers["x-admin-token"] = "admin";
    if (player) headers.cookie = cookieOf(player);
    if (origin) headers.origin = origin;
    const r = await fn(name).handler({ httpMethod: method, headers, queryStringParameters: qs || {}, body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: r.statusCode, headers: r.headers, raw: r.isBase64Encoded ? Buffer.from(r.body, "base64") : null, body: r.isBase64Encoded ? null : (() => { try { return JSON.parse(r.body); } catch (e) { return r.body; } })() };
}

module.exports = { rows, blobs, call, fn, cookieOf, db, store, fakes, url: (b, t = "image/jpeg") => `data:${t};base64,${b.toString("base64")}` };
if (require.main !== module) return;

// ------------------------------------------------------------- pictures

const seg = (m, body) => { const h = Buffer.from([0xff, m, 0, 0]); h.writeUInt16BE(body.length + 2, 2); return Buffer.concat([h, body]); };
// An Exif section turned by `turn`, with "SECRETGPS" in it.
const exif = turn => seg(0xe1, Buffer.concat([Buffer.from("Exif\0\0II*\0", "latin1"), Buffer.from([8, 0, 0, 0, 1, 0, 0x12, 1, 3, 0, 1, 0, 0, 0, turn, 0, 0, 0, 0, 0, 0, 0]), Buffer.from("SECRETGPS")]));
const jpeg = (turn, tail = "pixels") => Buffer.concat([Buffer.from([0xff, 0xd8]), seg(0xe0, Buffer.from("JFIF\0\x01\x01\0\0\x01\0\x01\0\0", "latin1")), exif(turn), seg(0xfe, Buffer.from("SECRETGPS")), seg(0xdb, Buffer.alloc(65)), Buffer.from([0xff, 0xda]), Buffer.from(tail), Buffer.from([0xff, 0xd9])]);
const chunk = (t, b) => { const h = Buffer.alloc(8); h.writeUInt32BE(b.length); h.write(t, 4, "latin1"); return Buffer.concat([h, b, Buffer.alloc(4)]); };
const png = () => Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", Buffer.alloc(13)), chunk("tEXt", Buffer.from("SECRETGPS")), chunk("eXIf", Buffer.from("SECRETGPS")), chunk("IDAT", Buffer.from("pixels")), chunk("IEND", Buffer.alloc(0)), Buffer.from("SECRETGPS")]);
const url = (b, t = "image/jpeg") => `data:${t};base64,${b.toString("base64")}`;

const H = 3600000, D = 24 * H, iso = ms => new Date(ms).toISOString();

(async () => {
    const now = Date.now();
    rows.events = [
        { id: "ev1", title: "Album Night", date: iso(now - H), endDate: iso(now + H) },
        { id: "ev2", title: "Old Event", date: iso(now - 40 * D), endDate: iso(now - 39 * D) }
    ];
    const A = "event-albums", E = "event-entries";
    let r;

    // ---- which event takes an album
    r = await call(E, "GET", { action: "open" });
    assert.strictEqual(r.body.album, 0); assert.strictEqual(r.body.event.id, "ev1");
    r = await call(A, "POST", {}, { op: "start", habboName: "Rat", count: 3 });
    assert.strictEqual(r.status, 409); assert.strictEqual(r.body.album, false);
    assert.strictEqual((await call(E, "PUT", { action: "album", event: "ev1" }, { album: true })).status, 403, "admins only");
    r = await call(E, "PUT", { action: "album", event: "ev1" }, { album: true }, { admin: true });
    assert.deepStrictEqual(r.body.albumEvents, ["ev1"]);
    assert.strictEqual((await call(E, "PUT", { action: "album", event: "nope" }, { album: true }, { admin: true })).status, 404);
    r = await call(E, "GET", { action: "open" });
    assert.strictEqual(r.body.album, 40);
    r = await call(E, "POST", {}, { habboName: "Rat", dataUrl: url(png(), "image/png") });
    assert.strictEqual(r.status, 409); assert.strictEqual(r.body.album, true);

    // ---- sending one
    const start = (o, w) => call(A, "POST", {}, { op: "start", habboName: "Rat", count: 3, ...o }, w);
    r = await start({ count: 41 });
    assert.strictEqual(r.status, 409); assert.strictEqual(r.body.album, true);
    // ---- how many, set in the Warren (22 Dec 2026)
    const most = (body, w = { admin: true }) => call(E, "PUT", { action: "album", event: "ev1" }, body, w);
    for (const max of [1, 0, 101, 2.5, "50", null]) assert.strictEqual((await most({ album: true, max })).status, 400, "max " + max);
    assert.strictEqual((await most({ album: true, max: 50 }, {})).status, 403, "admins only");
    assert.deepStrictEqual((await most({ album: true, max: 100 })).body, { albumEvents: ["ev1"], albumMax: { ev1: 100 } });
    assert.strictEqual((await call(E, "GET", { action: "open" })).body.album, 100);
    assert.strictEqual((await start({ count: 101 })).status, 409);
    assert.deepStrictEqual((await most({ album: false })).body.albumEvents, []);
    assert.strictEqual((await most({ album: true })).body.albumMax.ev1, 100, "kept while it was off");
    assert.strictEqual((await most({ album: true, max: 2 })).body.albumMax.ev1, 2);
    r = await start({ count: 3 });
    assert.strictEqual(r.status, 409); assert.ok(/up to 2 pictures/.test(r.body.error));
    assert.strictEqual((await most({ album: true, max: 40 })).body.albumMax.ev1, 40);
    assert.strictEqual((await start({ count: 0 })).status, 400);
    assert.strictEqual((await start({ count: "3" })).status, 400);
    assert.strictEqual((await start({ habboName: "two words" })).status, 400);
    assert.strictEqual((await start({}, { origin: "https://evil.test" })).status, 403);
    r = await start();
    assert.strictEqual(r.status, 201);
    const d = r.body;
    const send = (n, dataUrl, o = {}) => call(A, "POST", {}, { op: "picture", id: d.id, secret: d.secret, n, dataUrl, ...o });
    const finish = x => call(A, "POST", {}, { op: "finish", id: x.id, secret: x.secret });
    assert.strictEqual((await send(1, url(jpeg(6)), { secret: "0".repeat(48) })).status, 410, "the wrong secret");
    assert.strictEqual((await send(4, url(jpeg(1)))).status, 400, "past the count");
    assert.strictEqual((await send(1, url(Buffer.from("<svg>"), "image/png"))).status, 400, "not a picture");
    assert.strictEqual((await send(1, url(Buffer.concat([jpeg(1), Buffer.alloc(4 * 1024 * 1024)])))).status, 400, "over 4MB");
    assert.strictEqual((await send(1, url(jpeg(6)), { small: url(jpeg(1, "small")) })).status, 200);
    assert.strictEqual((await send(2, url(png(), "image/png"))).status, 200);
    r = await finish(d);
    assert.strictEqual(r.status, 409); assert.deepStrictEqual(r.body.missing, [3]);
    storeDown = true;
    const quiet = console.error; console.error = () => {};
    assert.strictEqual((await send(3, url(jpeg(1)))).status, 503);
    console.error = quiet; storeDown = false;
    assert.strictEqual((await send(3, url(jpeg(1)), { small: "data:image/jpeg;base64,AAAA" })).status, 200);
    r = await finish(d);
    assert.strictEqual(r.status, 201); assert.strictEqual(r.body.count, 3); assert.strictEqual(r.body.correction, false); assert.strictEqual(r.body.event.title, "Album Night");
    const token = r.body.token;
    assert.ok(/^[A-Za-z0-9]{16}$/.test(token));
    assert.strictEqual((await finish(d)).body.token, token, "finishing twice is one album");
    assert.strictEqual(rows.event_entries.length, 1);
    assert.strictEqual((await send(1, url(jpeg(1)))).status, 409, "final once sent");

    // ---- nothing of where it was taken is kept; which way up is
    for (const [k, b] of blobs) assert.ok(!b.data.includes("SECRETGPS") || k.endsWith("t"), k + " still has its notes");
    const first = blobs.get(`entries/albums/${d.id}/01`).data;
    assert.ok(first.includes("pixels") && first.includes("Exif") && first[first.indexOf("Exif") + 6 + 8 + 2 + 9] === 6, "the turn is kept");
    assert.ok(!blobs.get(`entries/albums/${d.id}/03`).data.includes("Exif"));
    assert.ok(!blobs.has(`entries/albums/${d.id}/03t`), "a small copy that isn't a picture is left out");

    // ---- seeing it
    r = await call(A, "GET", { a: token });
    assert.deepStrictEqual([r.body.name, r.body.event, r.body.count], ["Rat", "Album Night", 3]);
    assert.strictEqual(Date.parse(r.body.deletesAt), Date.parse(rows.events[0].endDate) + 60 * D);
    assert.ok(!("ip" in r.body) && !("from" in r.body));
    r = await call(A, "GET", { a: token, n: "1" });
    assert.strictEqual(r.headers["Content-Type"], "image/jpeg"); assert.ok(r.raw.equals(first));
    r = await call(A, "GET", { a: token, n: "1", small: "1" });
    assert.ok(r.raw.includes("small"));
    assert.ok((await call(A, "GET", { a: token, n: "3", small: "1" })).raw.includes("pixels"), "no small copy: the full one");
    assert.strictEqual((await call(A, "GET", { a: token, n: "2" })).headers["Content-Type"], "image/png");
    for (const n of ["0", "4", "x", "-1"]) assert.strictEqual((await call(A, "GET", { a: token, n })).status, 404);
    assert.strictEqual((await call(A, "GET", { a: "a".repeat(16) })).status, 404);
    assert.strictEqual((await call("image", "GET", { key: `entries/albums/${d.id}/01` })).status === 200, false, "image.js keeps them from the public");
    assert.strictEqual((await call("image", "GET", { key: rows.event_entries[0].image.key }, undefined, { admin: true })).status, 200, "and shows the Warren its thumbnail");

    // ---- two an event, whoever it is
    const whole = async (name, w, count = 1) => {
        const s = await call(A, "POST", {}, { op: "start", habboName: name, count }, w);
        if (s.status !== 201) return s;
        for (let n = 1; n <= count; n++) assert.strictEqual((await call(A, "POST", {}, { op: "picture", id: s.body.id, secret: s.body.secret, n, dataUrl: url(jpeg(1)) }, w)).status, 200);
        return call(A, "POST", {}, { op: "finish", id: s.body.id, secret: s.body.secret }, w);
    };
    r = await whole("Rat"); assert.strictEqual(r.status, 201); assert.strictEqual(r.body.correction, true);
    r = await whole("rat"); assert.strictEqual(r.status, 429); assert.strictEqual(r.body.eventFull, true);

    // ---- a hundred, the most that can be set: sent, seen to the last, and all deleted (22 Dec 2026)
    await most({ album: true, max: 100 });
    r = await whole("Hundred", { ip: "203.0.113.100" }, 100);
    assert.strictEqual(r.status, 201); assert.strictEqual(r.body.count, 100);
    const hundred = r.body.token, hundredRow = rows.event_entries.find(x => x.album && x.album.token === hundred);
    assert.strictEqual((await call(A, "GET", { a: hundred, n: "100" })).status, 200);
    assert.strictEqual((await call(A, "GET", { a: hundred, n: "101" })).status, 404);
    await most({ album: true, max: 5 });
    assert.strictEqual((await call(A, "GET", { a: hundred, n: "100" })).status, 200, "a lower limit leaves what was sent alone");
    assert.strictEqual((await call(E, "DELETE", { id: hundredRow.id }, undefined, { admin: true })).status, 200);
    assert.ok(![...blobs.keys()].some(k => k.includes(hundredRow.id)), "every one goes with it");
    await most({ album: true, max: 40 });

    // ---- signed in: found again, and only by them
    rows.players = [{ id: "77" }, { id: "88" }];
    r = await whole("Mouse", { player: "77", ip: "203.0.113.77" }, 40);
    assert.strictEqual(r.status, 201, JSON.stringify(r.body));
    const mouse = r.body.token;
    r = await call(A, "GET", { mine: "1" }, undefined, { player: "77" });
    assert.deepStrictEqual(r.body.albums.map(a => [a.token, a.count, a.event]), [[mouse, 40, "Album Night"]]);
    assert.strictEqual((await call(A, "GET", { mine: "1" }, undefined, { player: "88" })).body.albums.length, 0);
    assert.strictEqual((await call(A, "GET", { mine: "1" })).body.albums.length, 0);

    // ---- an event that closes while it is on its way
    const late = (await start({ habboName: "Late", count: 1 }, { ip: "203.0.113.9" })).body;
    await call(E, "PUT", { action: "open" }, { mode: "closed" }, { admin: true });
    assert.strictEqual((await start({ habboName: "Later", count: 1 }, { ip: "203.0.113.10" })).status, 403);
    await call(A, "POST", {}, { op: "picture", id: late.id, secret: late.secret, n: 1, dataUrl: url(jpeg(1)) });
    assert.strictEqual((await finish(late)).status, 201);
    await call(E, "PUT", { action: "open" }, { mode: "auto" }, { admin: true });

    // ---- the Warren
    r = await call(E, "GET", { find: "mous" }, undefined, { admin: true });
    assert.deepStrictEqual(r.body.entries.map(x => [x.habboName, x.album.token, x.album.count]), [["Mouse", mouse, 40]]);
    assert.ok(r.body.entries[0].album.deletesAt && !("small" in r.body.entries[0].album));
    assert.strictEqual((await call(E, "GET", { find: "Discord 77" }, undefined, { admin: true })).body.entries.length, 1);
    assert.strictEqual((await call(E, "GET", { find: ".*" }, undefined, { admin: true })).body.entries.length, 0, "searched as typed");
    const mouseRow = rows.event_entries.find(x => x.album.token === mouse);
    const has = id => [...blobs.keys()].filter(k => k.includes(id)).length;
    assert.strictEqual(has(mouseRow.id), 40);
    storeDown = true; console.error = () => {};
    assert.strictEqual((await call(E, "DELETE", { id: mouseRow.id }, undefined, { admin: true })).status, 503);
    console.error = quiet; storeDown = false;
    assert.strictEqual((await call(E, "DELETE", { id: mouseRow.id }, undefined, { admin: true })).status, 200);
    assert.strictEqual(has(mouseRow.id), 0);
    assert.strictEqual((await call(A, "GET", { a: mouse })).status, 404, "taken down");

    // ---- sixty days
    const { sweep } = fn("album-sweep");
    const left = (await start({ habboName: "Left", count: 2 }, { ip: "203.0.113.11" })).body;
    await call(A, "POST", {}, { op: "picture", id: left.id, secret: left.secret, n: 1, dataUrl: url(jpeg(1)) });
    await sweep(db, store);
    assert.strictEqual(has(left.id), 1, "still being sent");
    await sweep(db, store, now + 3 * H);
    assert.strictEqual(has(left.id), 0, "never finished"); assert.strictEqual(rows.event_album_drafts.length, 0);
    assert.strictEqual(has(d.id), 4, "a finished one is kept");
    await sweep(db, store, now + 60 * D);
    assert.strictEqual(has(d.id), 4, "sixty days from the end, not the sending");
    await sweep(db, store, now + 60 * D + 2 * H);
    assert.strictEqual(has(d.id), 0);
    r = await call(A, "GET", { a: token });
    assert.strictEqual(r.status, 410); assert.strictEqual(r.body.gone, true);
    assert.strictEqual((await call(A, "GET", { a: token, n: "1" })).status, 404);
    assert.strictEqual(rows.event_entries.filter(x => x.album.gone).length, 3, "the entries stay");
    assert.strictEqual((await call(E, "GET", {}, undefined, { admin: true })).status, 200);

    // ---- one picture, as ever
    await call(E, "PUT", { action: "album", event: "ev1" }, { album: false }, { admin: true });
    r = await call(E, "POST", {}, { habboName: "Single", dataUrl: url(png(), "image/png") }, { ip: "203.0.113.50" });
    assert.strictEqual(r.status, 201, JSON.stringify(r.body)); assert.strictEqual(r.body.correction, false);
    r = await call(E, "POST", {}, { habboName: "Single", dataUrl: url(png(), "image/png") }, { ip: "203.0.113.50" });
    assert.strictEqual(r.status, 201); assert.strictEqual(r.body.correction, true);
    r = await call(E, "POST", {}, { habboName: "Single", dataUrl: url(png(), "image/png") }, { ip: "203.0.113.50" });
    assert.strictEqual(r.status, 429);
    const one = rows.event_entries.find(x => x.habboName === "Single");
    assert.ok(blobs.has(one.image.key));
    assert.strictEqual((await call(E, "DELETE", { id: one.id }, undefined, { admin: true })).status, 200);
    assert.ok(!blobs.has(one.image.key));

    // ---- a single picture is read through and cleaned too (16 Dec 2026)
    const junk = Buffer.alloc(2000);
    for (let i = 0; i < junk.length; i++) junk[i] = (i * 73 + 41) & 0xff;
    junk[0] = 0x12;     // not a marker: the bytes after the first three can't be read as a JPEG's
    r = await call(E, "POST", {}, { habboName: "Junk", dataUrl: url(Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), junk])) }, { ip: "203.0.113.60" });
    assert.strictEqual(r.status, 400, "a JPEG's first bytes and junk after them");
    assert.strictEqual((await call(E, "POST", {}, { habboName: "Junk", dataUrl: url(png().subarray(0, 40), "image/png") }, { ip: "203.0.113.60" })).status, 400, "a PNG cut short");
    assert.ok(!rows.event_entries.some(x => x.habboName === "Junk"), "nothing kept of either");
    r = await call(E, "POST", {}, { habboName: "Clean", dataUrl: url(jpeg(6)), small: url(jpeg(3, "small")) }, { ip: "203.0.113.61" });
    assert.strictEqual(r.status, 201, JSON.stringify(r.body));
    const cleanRow = rows.event_entries.find(x => x.habboName === "Clean");
    const kept = blobs.get(cleanRow.image.key).data;
    assert.ok(!kept.includes("SECRETGPS") && kept.includes("pixels"), "no notes kept on a single picture");
    assert.ok(kept[kept.indexOf("Exif") + 6 + 8 + 2 + 9] === 6, "its turn kept");
    assert.strictEqual(cleanRow.image.bytes, kept.length);
    // ...with its small copy beside it, for the Warren's list
    assert.ok(cleanRow.image.smallKey && cleanRow.image.smallKey.startsWith("entries/") && cleanRow.image.smallKey !== cleanRow.image.key);
    const little = blobs.get(cleanRow.image.smallKey).data;
    assert.ok(little.includes("small") && !little.includes("SECRETGPS"), "the small copy is cleaned too");
    r = await call(E, "GET", { find: "Clean" }, undefined, { admin: true });
    assert.strictEqual(r.body.entries[0].image.smallKey, cleanRow.image.smallKey, "the list has it");
    assert.strictEqual((await call("image", "GET", { key: cleanRow.image.smallKey })).status === 200, false, "private, as the picture is");
    assert.strictEqual((await call("image", "GET", { key: cleanRow.image.smallKey }, undefined, { admin: true })).status, 200);
    r = await call(E, "POST", {}, { habboName: "NoSmall", dataUrl: url(png(), "image/png"), small: "data:image/png;base64,AAAA" }, { ip: "203.0.113.62" });
    assert.strictEqual(r.status, 201, "a small copy that isn't fair is left out, not refused");
    assert.ok(!("smallKey" in rows.event_entries.find(x => x.habboName === "NoSmall").image));
    r = await call(E, "POST", {}, { habboName: "BigSmall", dataUrl: url(png(), "image/png"), small: url(jpeg(1, "x".repeat(130 * 1024))) }, { ip: "203.0.113.63" });
    assert.strictEqual(r.status, 201); assert.ok(!("smallKey" in rows.event_entries.find(x => x.habboName === "BigSmall").image), "over 120KB left out");
    assert.strictEqual((await call(E, "DELETE", { id: cleanRow.id }, undefined, { admin: true })).status, 200);
    assert.ok(!blobs.has(cleanRow.image.key) && !blobs.has(cleanRow.image.smallKey), "both go with the entry");

    // ---- a picture sent again is counted once (16 Dec 2026)
    await call(E, "PUT", { action: "album", event: "ev1" }, { album: true }, { admin: true });
    const quotaAll = () => (rows.event_entry_quotas || []).filter(q => /^a-all:/.test(q._id)).reduce((n, q) => n + q.bytes, 0);
    const twice = (await start({ habboName: "Twice", count: 1 }, { ip: "203.0.113.70" })).body;
    const q0 = quotaAll();
    const again = { op: "picture", id: twice.id, secret: twice.secret, n: 1, dataUrl: url(jpeg(1)) };
    assert.strictEqual((await call(A, "POST", {}, again, { ip: "203.0.113.70" })).status, 200);
    const q1 = quotaAll();
    assert.ok(q1 > q0);
    assert.strictEqual((await call(A, "POST", {}, again, { ip: "203.0.113.70" })).status, 200);
    assert.strictEqual(quotaAll(), q1, "the retry isn't counted again");

    // ---- sent when Send was pressed, by this server's clock (24 Dec 2026)
    await call(E, "PUT", { action: "open" }, { mode: "event", eventId: "ev1" }, { admin: true });
    {
        const pause = () => new Promise(done => setTimeout(done, 15));
        const pressed = async (name, ip, count, extra) => {
            const from = Date.now();
            const s = await start({ habboName: name, count, ...extra }, { ip });
            assert.strictEqual(s.status, 201, JSON.stringify(s.body));
            return { ...s.body, from, to: Date.now(), ip };
        };
        const put = (x, n, b) => call(A, "POST", {}, { op: "picture", id: x.id, secret: x.secret, n, dataUrl: url(b) }, { ip: x.ip });
        const end = x => call(A, "POST", {}, { op: "finish", id: x.id, secret: x.secret }, { ip: x.ip });
        const rowOf = x => rows.event_entries.find(e => e.id === x.id);
        const at = x => rowOf(x).startedAt.getTime();
        const ref = k => String(k).repeat(32);

        // the slow phone pressed first, the quick one arrived first; a time in the body is not read
        const slow = await pressed("Slow", "203.0.113.120", 2, { ref: ref("a"), pressedAt: "2020-01-01T00:00:00Z", startedAt: "2020-01-01T00:00:00Z" });
        await pause();
        const quick = await pressed("Quick", "203.0.113.121", 1);
        await put(quick, 1, jpeg(1)); assert.strictEqual((await end(quick)).status, 201);
        // the answer to its start was lost: the same press, the same draft, the same time
        const back = await start({ habboName: "Slow", count: 2, ref: ref("a") }, { ip: slow.ip });
        assert.deepStrictEqual([back.status, back.body.id, back.body.secret], [201, slow.id, slow.secret]);
        await put(slow, 1, jpeg(1)); await pause();
        await put(slow, 1, jpeg(1)); await put(slow, 2, jpeg(1, "second")); assert.strictEqual((await end(slow)).status, 201);
        assert.ok(at(slow) >= slow.from && at(slow) <= slow.to, "the press, through a retry");
        assert.ok(at(slow) < at(quick) && rowOf(slow).createdAt > rowOf(quick).createdAt, "first pressed, last in");
        for (const [sort, want] of [["old", ["Slow", "Quick"]], ["", ["Quick", "Slow"]]]) {
            const l = (await call(E, "GET", { event: "ev1", sort }, undefined, { admin: true })).body.entries.map(x => x.habboName).filter(x => want.includes(x));
            assert.deepStrictEqual(l, want, "the Warren's order, sort=" + sort);
        }

        // a picture swapped for another after Send: its time is then
        const swap = await pressed("Swap", "203.0.113.122", 1);
        await put(swap, 1, jpeg(1, "blank")); await pause();
        const later = Date.now();
        await put(swap, 1, jpeg(1, "the real one")); await end(swap);
        assert.ok(at(swap) >= later, "a swapped picture is a new press");

        // the correction has its own time, and is the one sent second even if it arrives first
        const first = await pressed("Fixer", "203.0.113.123", 1); await pause();
        const fix = await pressed("Fixer", "203.0.113.123", 1);
        await put(fix, 1, jpeg(1)); await end(fix); await put(first, 1, jpeg(1)); await end(first);
        assert.ok(at(fix) > at(first)); assert.strictEqual(rowOf(fix).correction, true); assert.ok(!rowOf(first).correction);

        // a lost start answers after the close too; another count, name or sender with that ref doesn't get in
        const held = await pressed("Held", "203.0.113.124", 1, { ref: ref("b") });
        await call(E, "PUT", { action: "open" }, { mode: "closed" }, { admin: true });
        assert.strictEqual((await start({ habboName: "Held", count: 1, ref: ref("b") }, { ip: held.ip })).body.id, held.id);
        assert.strictEqual((await start({ habboName: "Held", count: 1, ref: ref("c") }, { ip: held.ip })).status, 403);
        for (const o of [{ habboName: "Held", count: 2 }, { habboName: "Other", count: 1 }]) {
            const no = await start({ ...o, ref: ref("b") }, { ip: held.ip });
            assert.deepStrictEqual([no.status, no.body.restart, no.body.secret], [410, true, undefined]);
        }
        await call(E, "PUT", { action: "open" }, { mode: "event", eventId: "ev1" }, { admin: true });
        const both = await Promise.all([1, 2, 3].map(() => start({ habboName: "Both", count: 1, ref: ref("d") }, { ip: "203.0.113.125" })));
        assert.strictEqual(new Set(both.map(x => x.body.id)).size, 1, "asked three times at once, one draft: " + JSON.stringify(both.map(x => x.body)));
        assert.strictEqual(rows.event_album_drafts.filter(x => x.habboName === "Both").length, 1);

        // the link says when it was sent
        const seen = await call(A, "GET", { a: rowOf(slow).album.token });
        assert.strictEqual(Date.parse(seen.body.sentAt), at(slow));
        rows.event_entries = rows.event_entries.filter(x => !["Slow", "Quick", "Swap", "Fixer"].includes(x.habboName));
    }

    // ---- ten drafts started at once by one sender: no more than four open (16 Dec 2026)
    const tenAt = await Promise.all(Array.from({ length: 10 }, () => start({ habboName: "Burst", count: 1 }, { ip: "203.0.113.80" })));
    const opened = tenAt.filter(x => x.status === 201).length;
    assert.ok(opened >= 1 && opened <= 4, "opened " + opened);
    assert.strictEqual(rows.event_album_drafts.filter(x => x.habboName === "Burst").length, opened, "the refused ones taken back");
    // ---- a new start takes the place of their oldest unfinished one (18 Dec 2026)
    const drafts = () => rows.event_album_drafts;
    const older = (id, min) => { const x = drafts().find(q => q.id === id); x.createdAt = new Date(Date.now() - min * 60000); if (x.touchedAt) x.touchedAt = new Date(Date.now() - min * 60000); };
    const pic = (x, n, w) => call(A, "POST", {}, { op: "picture", id: x.id, secret: x.secret, n, dataUrl: url(jpeg(1)) }, w);
    rows.players.push({ id: "99" }, { id: "101" }, { id: "102" });
    const me = { player: "99", ip: "203.0.113.90" };
    const four = [];
    for (let i = 0; i < 4; i++) { const s = (await start({ habboName: "Stuck", count: 2 }, me)).body; await pic(s, 1, me); older(s.id, 9 - i); four.push(s); }
    const q2 = quotaAll();
    const fifth = await start({ habboName: "Stuck", count: 1 }, me);
    assert.strictEqual(fifth.status, 201, JSON.stringify(fifth.body));
    assert.strictEqual(has(four[0].id), 0, "its pictures go"); assert.strictEqual(has(four[1].id), 1);
    assert.strictEqual(quotaAll(), q2, "the day's bytes stay counted, as after a sweep");
    r = await pic(four[0], 2, me);
    assert.strictEqual(r.status, 410); assert.strictEqual(r.body.restart, true);
    assert.strictEqual((await finish(four[0])).status, 410);
    await pic(fifth.body, 1, me);
    assert.strictEqual((await call(A, "POST", {}, { op: "finish", id: fifth.body.id, secret: fifth.body.secret }, me)).status, 201);
    // one being finished this moment isn't taken
    older(four[1].id, 60); drafts().find(x => x.id === four[1].id).finishing = new Date();
    await start({ habboName: "Stuck", count: 1 }, me);
    assert.strictEqual((await start({ habboName: "Stuck", count: 1 }, me)).status, 201);
    assert.ok(!drafts().find(x => x.id === four[1].id).dropped); assert.ok(drafts().find(x => x.id === four[2].id).dropped);
    // signed out, on one address: somebody else's only once it has gone quiet
    const w = { ip: "203.0.113.91" };
    const shared = [];
    for (const n of ["Sa", "Sb", "Sc", "Sd"]) { const s = (await start({ habboName: n, count: 2 }, w)).body; await pic(s, 1, w); older(s.id, 8); shared.push(s); }
    r = await start({ habboName: "Se", count: 1 }, w);
    assert.strictEqual(r.status, 429, "all four still sending"); assert.ok(/Sign in/.test(r.body.error));
    assert.ok(shared.every(s => has(s.id) === 1));
    assert.strictEqual((await start({ habboName: "SC", count: 1 }, w)).status, 201, "their own, by name");
    assert.ok(drafts().find(x => x.id === shared[2].id).dropped); assert.strictEqual(has(shared[0].id), 1);
    older(shared[0].id, 11);
    assert.strictEqual((await start({ habboName: "Se", count: 1 }, w)).status, 201, "one gone quiet");
    assert.ok(drafts().find(x => x.id === shared[0].id).dropped);
    // the sweep clears the replaced ones' rows, and a picture that landed late
    blobs.set(`entries/albums/${shared[0].id}/02`, { data: Buffer.from("late"), metadata: {} });
    await sweep(db, store, Date.now() + 3 * H);
    assert.strictEqual(has(shared[0].id), 0); assert.strictEqual(drafts().length, 0);
    await call(E, "PUT", { action: "album", event: "ev1" }, { album: false }, { admin: true });

    // ---- saved before the close, sent again after it (18 Dec 2026)
    const lost = { habboName: "Lost", dataUrl: url(png(), "image/png"), clientRef: "lost-answer-1" };
    const lw = { ip: "203.0.113.95" };
    assert.strictEqual((await call(E, "POST", {}, lost, lw)).status, 201);
    await call(E, "PUT", { action: "open" }, { mode: "closed" }, { admin: true });
    r = await call(E, "POST", {}, lost, lw);
    assert.strictEqual(r.status, 200); assert.strictEqual(r.body.duplicate, true); assert.strictEqual(r.body.event.id, "ev1");
    assert.strictEqual((await call(E, "POST", {}, { ...lost, clientRef: "another-1" }, lw)).status, 403);
    assert.strictEqual((await call(E, "POST", {}, lost, { ip: "203.0.113.96" })).status, 403, "only its own sender");
    assert.strictEqual((await call(E, "POST", {}, undefined, lw)).status, 403);
    assert.strictEqual(rows.event_entries.filter(x => x.habboName === "Lost").length, 1);
    await call(E, "PUT", { action: "open" }, { mode: "auto" }, { admin: true });

    // ---- two an event, signing in half way (18 Dec 2026)
    const half = who => call(E, "POST", {}, { habboName: "Halfway", dataUrl: url(png(), "image/png") }, who);
    const hw = { ip: "203.0.113.97" }, hp = { ip: "203.0.113.97", player: "101" };
    assert.strictEqual((await half(hw)).status, 201);
    r = await half(hp); assert.strictEqual(r.status, 201); assert.strictEqual(r.body.correction, true, "tied to the first");
    r = await half(hp); assert.strictEqual(r.status, 429); assert.strictEqual(r.body.eventFull, true);
    assert.strictEqual((await half({ ip: "203.0.113.98", player: "102" })).status, 201, "another network's is their own");
    assert.deepStrictEqual(rows.event_entries.filter(x => x.habboName === "Halfway" && x.ip === hw.ip).map(x => !!x.correction), [false, true]);


    // ---- a second is owned up to at the start, for the page to ask first (26 Dec 2026)
    {
        const one = o => call(E, "POST", {}, { habboName: "Asked", dataUrl: url(png(), "image/png"), ...o }, { ip: "203.0.113.171" });
        const n = () => rows.event_entries.filter(x => x.habboName === "Asked").length;
        assert.strictEqual((await one({ ask: true, clientRef: "asked-1" })).status, 201);
        assert.strictEqual((await one({ ask: true, clientRef: "asked-1" })).status, 200, "the same send again isn't a second");
        r = await one({ ask: true, clientRef: "asked-2" });
        assert.deepStrictEqual([r.status, r.body.again, n()], [409, true, 1]);
        assert.strictEqual((await one({ clientRef: "asked-2" })).body.correction, true, "told, and sent all the same");
        await call(E, "PUT", { action: "album", event: "ev1" }, { album: true }, { admin: true });
        const begin = (name, w, ref) => call(A, "POST", {}, { op: "start", habboName: name, count: 1, ref }, w);
        const here = { ip: "203.0.113.172" }, me = { ip: "203.0.113.173", player: "88" };
        r = await begin("Asked2", here, "1".repeat(32)); assert.strictEqual(r.status, 201); assert.ok(!("again" in r.body));
        const go = async (s, w) => { await call(A, "POST", {}, { op: "picture", id: s.id, secret: s.secret, n: 1, dataUrl: url(jpeg(1)) }, w); return call(A, "POST", {}, { op: "finish", id: s.id, secret: s.secret }, w); };
        assert.strictEqual((await go(r.body, here)).status, 201);
        r = await begin("asked2", here, "2".repeat(32)); assert.deepStrictEqual([r.status, r.body.again], [201, true]);
        assert.deepStrictEqual((await begin("asked2", here, "2".repeat(32))).body, r.body, "its answer lost on the way: the same one");
        assert.ok(!("again" in (await begin("Asked3", here, "3".repeat(32))).body), "somebody else on the connection");
        assert.ok(!("again" in (await begin("Asked2", { ip: "203.0.113.174" }, "4".repeat(32))).body), "or elsewhere");
        r = await begin("Asked4", me, "5".repeat(32)); assert.ok(!("again" in r.body)); assert.strictEqual((await go(r.body, me)).status, 201);
        assert.strictEqual((await begin("Other", { ip: "203.0.113.175", player: "88" }, "6".repeat(32))).body.again, true, "the account, wherever it is");
        rows.event_entries = rows.event_entries.filter(x => !/^asked/i.test(x.habboName));
        await call(E, "PUT", { action: "album", event: "ev1" }, { album: false }, { admin: true });
    }
    // ================= the bug scan of 26 Dec 2026
    // ---- an odd secret is a wrong one, not a fault
    await call(E, "PUT", { action: "album", event: "ev1" }, { album: true }, { admin: true });
    {
        const x = (await start({ habboName: "Odd", count: 1 }, { ip: "203.0.113.130" })).body;
        for (const secret of ["\u00e9" + x.secret.slice(1), "", null, {}, x.secret + "0"]) assert.strictEqual((await call(A, "POST", {}, { op: "finish", id: x.id, secret })).status, 410);

        // ---- a store that refuses once is asked again; one that is down answers 503
        const real = store, set = real.set;
        let no = 1;
        real.set = async (...a) => { if (no-- > 0) throw new Error("429"); return set(...a); };
        const sent = await call(A, "POST", {}, { op: "picture", id: x.id, secret: x.secret, n: 1, dataUrl: url(jpeg(1)), small: url(jpeg(1, "small")) });
        assert.strictEqual(sent.status, 200, "kept at the second try"); assert.ok(blobs.has(`entries/albums/${x.id}/01`) && blobs.has(`entries/albums/${x.id}/01t`));
        let tries = 0;
        real.set = async () => { tries++; throw new Error("down"); };
        console.error = () => {};
        const t0 = Date.now();
        assert.strictEqual((await call(A, "POST", {}, { op: "picture", id: x.id, secret: x.secret, n: 1, dataUrl: url(jpeg(1, "other")) })).status, 503);
        console.error = quiet; real.set = set;
        assert.strictEqual(tries, 3); assert.ok(Date.now() - t0 < 6000);

        // ---- two first pictures of the day making its counter at once
        const c0 = db.collection; let clash = 1;
        db.collection = n => { const c = c0(n); if (n !== "event_entry_quotas") return c; const f = c.findOneAndUpdate; return { ...c, async findOneAndUpdate(...a) { if (clash-- > 0) { const e = new Error("E11000"); e.code = 11000; throw e; } return f(...a); } }; };
        assert.strictEqual((await call(A, "POST", {}, { op: "picture", id: x.id, secret: x.secret, n: 1, dataUrl: url(jpeg(1, "bigger than before")) })).status, 200);
        db.collection = c0;
        assert.strictEqual((await call(A, "POST", {}, { op: "finish", id: x.id, secret: x.secret })).status, 201);
    }

    // ---- open or closed as it was when Send was pressed, whatever the database takes
    {
        const c0 = db.collection, saved = rows.events;
        const slowly = ms => { db.collection = n => { const c = c0(n); return n !== "event_entries_config" ? c : { ...c, find(...a) { const cur = c.find(...a), get = cur.toArray; cur.toArray = async () => { await new Promise(d => setTimeout(d, ms)); return get(); }; return cur; }, async findOne(...a) { await new Promise(d => setTimeout(d, ms)); return c.findOne(...a); } }; }; };
        const runs = (a, b) => { rows.events = [{ id: "ev1", title: "Album Night", date: iso(a), endDate: iso(b) }]; };
        await call(E, "PUT", { action: "open" }, { mode: "event", eventId: "ev1" }, { admin: true });
        slowly(400);
        runs(Date.now() + 200, Date.now() + H);
        let x = await start({ habboName: "Early", count: 1 }, { ip: "203.0.113.131" });
        assert.strictEqual(x.status, 403, "pressed before it opened"); assert.ok(/aren't open yet|open at/.test(x.body.error));
        assert.ok(!rows.event_album_drafts.some(d => d.habboName === "Early"));
        runs(Date.now() - H, Date.now() + 200);
        x = await start({ habboName: "InTime", count: 1 }, { ip: "203.0.113.131" });
        assert.strictEqual(x.status, 201, "pressed before the close");
        assert.ok(rows.event_album_drafts.find(d => d.id === x.body.id).pressedAt < Date.parse(rows.events[0].endDate));
        db.collection = c0;
        assert.strictEqual((await start({ habboName: "TooLate", count: 1 }, { ip: "203.0.113.131" })).status, 403);

        // ---- the picked event deleted: closed, not open under no event
        rows.events = [];
        r = await call(E, "GET", { action: "open" });
        assert.deepStrictEqual([r.body.closed, r.body.event, r.body.album], [true, null, 0]);
        assert.strictEqual((await start({ habboName: "Nowhere", count: 1 }, { ip: "203.0.113.132" })).status, 403);
        assert.strictEqual((await call(E, "POST", {}, { habboName: "Nowhere", dataUrl: url(png(), "image/png") }, { ip: "203.0.113.132" })).status, 403);
        rows.events = saved;
        await call(E, "PUT", { action: "open" }, { mode: "auto" }, { admin: true });
    }

    // ---- five in ten minutes from one connection, signed in or not (26 Dec 2026, the owner's)
    {
        const ip = "203.0.113.140", M = 60000;
        const them = ["201", "202", "203", "204", "205", "206"].map(id => ({ player: id, ip }));
        them.forEach(x => rows.players.push({ id: x.player }));
        const later = async (x, id) => call(A, "POST", {}, { op: "finish", id: x.body.id, secret: x.body.secret }, id);
        const sixth = await start({ habboName: "Sixth", count: 2, ref: "e".repeat(32) }, them[5]);
        for (const n of [1, 2]) await call(A, "POST", {}, { op: "picture", id: sixth.body.id, secret: sixth.body.secret, n, dataUrl: url(jpeg(1, "sixth " + n)) }, them[5]);
        const pressed = rows.event_album_drafts.find(x => x.id === sixth.body.id).pressedAt.getTime();
        for (let i = 0; i < 5; i++) assert.strictEqual((await whole("House" + i, them[i])).status, 201, "the first five");
        const five = rows.event_entries.filter(x => /^House/.test(x.habboName));
        five[0].createdAt = new Date(Date.now() - 3 * M);           // the first to drop out does so in seven

        // refused at the last step: told what counts and how long, and nothing is lost
        r = await later(sixth, them[5]);
        assert.strictEqual(r.status, 429); assert.ok(!r.body.eventFull && !r.body.restart, "the console keeps its draft (js/console-album.js final)");
        assert.strictEqual(r.body.error, "Only 5 entries can be sent from one internet connection in ten minutes, counting everyone who uses it. Try again in 7 minutes. Your pictures and the time you pressed Send are kept, so leave this page open and press Send again then.");
        const draft = () => rows.event_album_drafts.find(x => x.id === sixth.body.id);
        assert.ok(!rows.event_entries.some(x => x.habboName === "Sixth")); assert.strictEqual(has(sixth.body.id), 2, "its pictures stay");
        assert.ok(draft().heldAt, "held while it waits");
        assert.ok(draft().pressedAt.getTime() === pressed && !draft().done && !draft().dropped);
        // refused at the start: no draft, but the Send time goes back signed (tools/test-entry-rush.js)
        r = await start({ habboName: "Seventh", count: 1 }, { player: "77", ip });
        assert.strictEqual(r.status, 429); assert.strictEqual(r.body.error, "Only 5 entries can be sent from one internet connection in ten minutes, counting everyone who uses it. Try again in 7 minutes.");
        assert.ok(!rows.event_album_drafts.some(x => x.habboName === "Seventh"));
        r = await start({ habboName: "Eighth", count: 1 }, { ip });
        assert.ok(r.status === 429 && /^Only 5 entries/.test(r.body.error), "signed out, the same words");
        assert.notStrictEqual((await start({ habboName: "Elsewhere", count: 1 }, { ip: "203.0.113.141" })).status, 429, "another connection");

        // eleven minutes on, and entries closed since: Send again, and its time is the first press
        const past = d => { for (const k of ["createdAt", "touchedAt", "heldAt", "pressedAt", "finishing"]) if (d[k]) d[k] = new Date(d[k].getTime() - 11 * M); };
        five.forEach(past); past(draft());
        await call(E, "PUT", { action: "open" }, { mode: "closed" }, { admin: true });
        r = await later(sixth, them[5]);
        assert.strictEqual(r.status, 201, JSON.stringify(r.body)); assert.strictEqual(r.body.count, 2);
        const row = rows.event_entries.find(x => x.habboName === "Sixth");
        assert.strictEqual(row.startedAt.getTime(), pressed - 11 * M, "the original Send time");
        assert.ok(row.startedAt < row.createdAt);
        await call(E, "PUT", { action: "open" }, { mode: "auto" }, { admin: true });

        // signed out, waiting out the ten minutes: a newcomer on the address doesn't take their places
        const w2 = { ip: "203.0.113.142" }, held = [];
        for (const n of ["Wa", "Wb", "Wc", "Wd"]) { const s = await start({ habboName: n, count: 1 }, w2); await pic(s.body, 1, w2); held.push(s.body.id); }
        const of = id => rows.event_album_drafts.find(x => x.id === id);
        held.forEach(id => { older(id, 11); of(id).heldAt = new Date(Date.now() - 11 * M); });
        assert.strictEqual((await start({ habboName: "Newcomer", count: 1 }, w2)).status, 429);
        assert.ok(held.every(id => !of(id).dropped && has(id) === 1));
        r = await start({ habboName: "Newcomer", count: 1 }, w2);
        assert.ok(/in a little while\.$/.test(r.body.error), r.body.error);
        of(held[0]).heldAt = new Date(Date.now() - 16 * M);
        assert.strictEqual((await start({ habboName: "Newcomer", count: 1 }, w2)).status, 201, "one never sent again gives way in the end");
        rows.event_entries = rows.event_entries.filter(x => x.ip !== ip);

        // held only where waiting helps: not a third entry, nor a day's worth
        const w3 = { player: "201", ip: "203.0.113.144" }, open3 = [];
        for (let i = 0; i < 3; i++) { const s = await start({ habboName: "Third", count: 1 }, w3); await pic(s.body, 1, w3); open3.push(s); }
        assert.deepStrictEqual([(await later(open3[0], w3)).status, (await later(open3[1], w3)).status], [201, 201]);
        r = await later(open3[2], w3);
        assert.strictEqual(r.body.eventFull, true); assert.ok(!of(open3[2].body.id).heldAt, "final, so not held");
        const w4 = { player: "202", ip: "203.0.113.145" }, day = await start({ habboName: "Daily", count: 1 }, w4);
        await pic(day.body, 1, w4);
        for (let i = 0; i < 10; i++) rows.event_entries.push({ id: "day" + i, habboName: "Daily", eventId: "ev2", from: { id: "202" }, status: "new", createdAt: new Date(Date.now() - 2 * H) });
        r = await later(day, w4);
        assert.ok(r.status === 429 && /tomorrow/.test(r.body.error)); assert.ok(!of(day.body.id).heldAt);
        rows.event_entries = rows.event_entries.filter(x => !/^day\d/.test(x.id) && x.habboName !== "Third");
    }

    // ---- the same one-picture entry twice, and a store that never answers: five seconds at most
    {
        await call(E, "PUT", { action: "album", event: "ev1" }, { album: false }, { admin: true });
        const c0 = db.collection, meta = store.getMetadata; let first = true;
        // the other send's row lands between this one's look and its insert
        db.collection = n => { const c = c0(n); return n !== "event_entries" ? c : { ...c, async insertOne() { if (first) { first = false; rows.event_entries.push({ id: "dup1", sender: "ip:203.0.113.143", clientRef: "dup", status: "new", image: { key: "entries/none" }, createdAt: new Date() }); } const e = new Error("E11000"); e.code = 11000; throw e; } }; };
        store.getMetadata = () => new Promise(() => {});
        const t0 = Date.now();
        r = await call(E, "POST", {}, { habboName: "Twice1", dataUrl: url(png(), "image/png"), clientRef: "dup" }, { ip: "203.0.113.143" });
        const took = Date.now() - t0;
        db.collection = c0; store.getMetadata = meta;
        assert.strictEqual(r.status, 503); assert.ok(took >= 4900 && took < 6000, "waited " + took);
        rows.event_entries = rows.event_entries.filter(x => x.id !== "dup1");
        await call(E, "PUT", { action: "album", event: "ev1" }, { album: true }, { admin: true });
    }

    // ---- past the day its page gives, and the sweep not there yet
    {
        const row = { id: "old1", habboName: "Old", eventId: "ev2", status: "new", from: { id: "88" }, album: { token: "abcdefgh23456789", count: 1, small: [] }, createdAt: new Date(now - 62 * D) };
        rows.event_entries.push(row); rows.events[1].endDate = iso(now - 61 * D); rows.events[1].date = iso(now - 62 * D);
        blobs.set("entries/albums/old1/01", { data: Buffer.from("x"), metadata: {} });
        const look = () => Promise.all([call(A, "GET", { a: row.album.token }), call(A, "GET", { a: row.album.token, n: "1" }), call(A, "GET", { mine: "1" }, undefined, { player: "88" })]);
        let [p, pic1, own] = await look();
        assert.deepStrictEqual([p.status, p.body.gone, pic1.status, own.body.albums.length], [410, true, 404, 0]);
        rows.events[1].endDate = iso(now - 59 * D);
        [p, pic1, own] = await look();
        assert.deepStrictEqual([p.status, pic1.status, own.body.albums.length], [200, 200, 1]);
        assert.ok(Date.parse(p.body.deletesAt) > Date.now());
        rows.event_entries = rows.event_entries.filter(x => x !== row); rows.events[1].date = iso(now - 40 * D); rows.events[1].endDate = iso(now - 39 * D);
    }

    // ---- every note goes, not only Exif, and what a picture is drawn with stays
    {
        const { strip } = fn("_strip-image");
        const note = Buffer.from("SECRETGPS"), icc = seg(0xe2, Buffer.from("ICC_PROFILE\0\x01\x01colours", "latin1")), adobe = seg(0xee, Buffer.from("Adobe\0d\0\0\0\0\0\x01", "latin1"));
        const scan = Buffer.from([0xff, 0xda, 0, 4, 1, 2, 9, 0xff, 0, 0xff, 0xd0, 9]);
        const tables = [seg(0xdb, Buffer.alloc(65)), seg(0xc2, Buffer.alloc(15)), seg(0xc4, Buffer.alloc(20))];
        const before = [Buffer.from([0xff, 0xd8]), seg(0xe0, Buffer.from("JFIF\0\x01\x01\0\0\x01\0\x01\0\0", "latin1"))], end = Buffer.from([0xff, 0xd9]);
        const notes = [0xe1, 0xe3, 0xe4, 0xe5, 0xe9, 0xeb, 0xec, 0xed, 0xef, 0xfe].map(m => seg(m, note)).concat(seg(0xe2, Buffer.concat([Buffer.from("MPF\0"), note])));
        const out = strip(Buffer.concat([...before, ...notes, icc, adobe, ...tables, scan, seg(0xfe, note), tables[2], seg(0xeb, note), scan, end, note]), "image/jpeg");
        assert.ok(out.equals(Buffer.concat([...before, icc, adobe, ...tables, scan, tables[2], scan, end])), "a progressive JPEG, less only its notes");
        assert.ok(strip(out, "image/jpeg").equals(out));
        const head = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
        const keep = ["IHDR", "gAMA", "cHRM", "sRGB", "iCCP", "sBIT", "acTL", "PLTE", "tRNS", "bKGD", "pHYs", "fcTL", "IDAT", "fdAT", "IEND"].map(t => chunk(t, Buffer.alloc(13)));
        const drop = ["eXIf", "caBX", "tEXt", "zTXt", "iTXt", "tIME", "iDOT", "prVt"].map(t => chunk(t, note));
        assert.ok(strip(Buffer.concat([head, keep[0], ...drop, ...keep.slice(1), note]), "image/png").equals(Buffer.concat([head, ...keep])), "a PNG, less only its notes");
    }
    await call(E, "PUT", { action: "album", event: "ev1" }, { album: false }, { admin: true });

    console.log("event albums: all passed");
})().catch(e => { console.error(e); process.exit(1); });
