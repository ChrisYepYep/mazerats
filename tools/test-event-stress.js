/* Event Submission under load (16 Dec 2026, the bug scan), offline only.

   The real functions (event-entries, event-albums, album-sweep, image,
   hosted-images, upload) run on an in-memory database and picture store that
   enforce the unique indexes the code asks for and let other requests in
   between every database call, so check-then-insert races happen here as they
   would on a launch night. Never touches the live database or store: the
   database and Blobs variables are deleted before anything is required, and
   _db / _images are replaced outright.

   What it does, timing each step and reading the heap after it:
     1. ~500 album submissions of 40 pictures (and a few of 1), sent in bursts
        of 25 entrants, each sending three pictures at a time as the console
        does; some pictures retried, some finishes pressed twice at once;
     2. corrections, a third try (refused), and entrants sending four at once
        (never more than two kept);
     3. the hourly site cap, then single-picture entries: retries of the same
        clientRef at once, oversize, corrupt, wrong type, empty, a body too big;
     4. the Warren: every page of the list, filters, a search; approving in
        bulk; places; the wheel's names, spins and winners;
     5. deleting entries and the hourly sweep (with a store that takes 30ms a
        call), never-finished drafts and sixty-days-on;
     6. Image Hosting: 1,200 uploads into nested folders, 30 at a time, with
        clashing names; the listing; folder deletes. And upload.js at once.
   Every step checks its own counts: no lost or doubled pictures, the limits
   held.
     node tools/test-event-stress.js            (about a minute)
     node tools/test-event-stress.js --quick    (a tenth of it) */
"use strict";
const assert = require("assert");
const path = require("path");
const Module = require("module");
const { performance } = require("perf_hooks");
process.env.SESSION_SECRET = process.env.SESSION_SECRET || "test-only";
for (const k of Object.keys(process.env)) if (/MONGO|BLOBS/i.test(k)) delete process.env[k];
delete process.env.NETLIFY_DEV;

const QUICK = process.argv.includes("--quick");
const ALBUMS = QUICK ? 50 : 500;

// ------------------------------------------------------- the stand-in database

const rows = {};
const uniques = {};                 // collection -> [{ fields, partial }]
const stats = { ops: {}, unbounded: {}, slowScans: 0 };
const bump = (o, k, n = 1) => { o[k] = (o[k] || 0) + n; };
const get = (d, k) => k.split(".").reduce((o, p) => (o == null ? undefined : o[p]), d);
function put(d, k, v, drop) {
    const parts = k.split("."), last = parts.pop();
    const o = parts.reduce((x, p) => (x[p] = x[p] && typeof x[p] === "object" ? x[p] : {}), d);
    if (drop) delete o[last]; else o[last] = v;
}
const num = v => (v instanceof Date ? v.getTime() : v);
const cmp = (a, b) => (a === b ? 0 : a === undefined || a === null ? -1 : b === undefined || b === null ? 1 : a > b ? 1 : a < b ? -1 : 0);
function test(v, c) {
    if (c instanceof RegExp) return typeof v === "string" && c.test(v);
    if (c && typeof c === "object" && !Array.isArray(c) && !(c instanceof Date)) {
        return Object.entries(c).every(([op, x]) => {
            if (op === "$in") return x.some(y => (y === null ? v === null || v === undefined : num(y) === num(v)));
            if (op === "$nin") return !x.includes(v);
            if (op === "$exists") return (v !== undefined) === x;
            if (op === "$ne") return v !== x;
            if (op === "$gte") return v != null && num(v) >= num(x);
            if (op === "$gt") return v != null && num(v) > num(x);
            if (op === "$lt") return v != null && num(v) < num(x);
            if (op === "$lte") return v != null && num(v) <= num(x);
            if (op === "$regex") return typeof v === "string" && (x instanceof RegExp ? x : new RegExp(x, c.$options || "")).test(v);
            if (op === "$options") return true;
            if (op === "$type") return x === "string" ? typeof v === "string" : x === "date" ? v instanceof Date : true;
            throw new Error("the stand-in has no " + op);
        });
    }
    if (c === null) return v === null || v === undefined;
    return num(v) === num(c);
}
const matches = (d, q) => Object.entries(q || {}).every(([k, v]) => (k === "$or" ? v.some(x => matches(d, x)) : test(get(d, k), v)));
const clone = x => (x instanceof Date ? new Date(x) : Buffer.isBuffer(x) ? x : Array.isArray(x) ? x.map(clone) : x && typeof x === "object" ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, clone(v)])) : x);
function cut(d, projection) {
    if (!d) return d;
    const p = { ...(projection || {}) };
    const showId = p._id !== 0;
    delete p._id;
    const keys = Object.keys(p);
    if (keys.length && keys.some(k => p[k] === 1)) {
        const out = {};
        keys.filter(k => p[k] === 1).forEach(k => { const v = get(d, k); if (v !== undefined) put(out, k, clone(v)); });
        if (showId && d._id !== undefined) out._id = d._id;
        return out;
    }
    const out = clone(d);
    keys.forEach(k => put(out, k, 0, true));
    if (!showId) delete out._id;
    return out;
}
// Somebody else's request may run between any two database calls.
const yieldNow = () => new Promise(r => (Math.random() < 0.5 ? setImmediate(r) : process.nextTick(r)));
function clash(name, d, except) {
    return (uniques[name] || []).some(u => {
        if (u.partial && !u.partial(d)) return false;
        const key = u.fields.map(f => JSON.stringify(get(d, f)));
        if (u.fields.every(f => get(d, f) === undefined)) return false;
        return S(name).some(x => x !== except && (!u.partial || u.partial(x)) && u.fields.map(f => JSON.stringify(get(x, f))).join() === key.join());
    });
}
function S(name) { return (rows[name] = rows[name] || []); }
const dupError = () => { const e = new Error("E11000 duplicate key"); e.code = 11000; e.name = "MongoServerError"; return e; };
function applyUpdate(d, u) {
    Object.entries(u.$set || {}).forEach(([k, v]) => put(d, k, clone(v)));
    Object.keys(u.$unset || {}).forEach(k => put(d, k, 0, true));
    Object.entries(u.$inc || {}).forEach(([k, v]) => put(d, k, (get(d, k) || 0) + v));
    Object.entries(u.$addToSet || {}).forEach(([k, v]) => { const l = get(d, k) || []; if (!l.includes(v)) put(d, k, l.concat(v)); });
    Object.entries(u.$pull || {}).forEach(([k, v]) => put(d, k, (get(d, k) || []).filter(x => x !== v)));
}
function coll(name) {
    const op = (what) => bump(stats.ops, `${name}.${what}`);
    function change(f, u, o = {}) {
        let d = S(name).find(x => matches(x, f));
        if (!d) {
            if (!o.upsert) return null;
            d = {};
            Object.entries(f).forEach(([k, v]) => { if (!k.startsWith("$") && (typeof v !== "object" || v === null || v instanceof Date)) put(d, k, clone(v)); });
            Object.entries(u.$setOnInsert || {}).forEach(([k, v]) => put(d, k, clone(v)));
            applyUpdate(d, u);
            if (clash(name, d)) throw dupError();
            S(name).push(d);
            return d;
        }
        applyUpdate(d, u);
        return d;
    }
    return {
        collectionName: name,
        find(q, o = {}) {
            op("find");
            let sort = null, lim = 0, skip = 0;
            const api = {
                sort(s) { sort = s; return api; }, limit(n) { lim = n; return api; }, skip(n) { skip = n; return api; }, project() { return api; },
                async toArray() {
                    await yieldNow();
                    if (!lim) bump(stats.unbounded, `${name} ${JSON.stringify(Object.keys(q || {}))}`);
                    const r = S(name).filter(d => matches(d, q));
                    if (sort) r.sort((a, b) => { for (const [k, dir] of Object.entries(sort)) { const c = cmp(num(get(a, k)), num(get(b, k))); if (c) return c * dir; } return 0; });
                    return r.slice(skip, lim ? skip + lim : undefined).map(d => cut(d, o.projection));
                }
            };
            return api;
        },
        // The entries list's pipeline (event-entries.js handleList), stage by stage.
        aggregate(stages) {
            return { async toArray() {
                let r = (op("aggregate"), await yieldNow(), S(name).map(clone));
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
        async findOne(q, o = {}) { op("findOne"); await yieldNow(); return cut(S(name).find(d => matches(d, q)) || null, o.projection); },
        async countDocuments(q, o = {}) { op("count"); await yieldNow(); const n = S(name).filter(d => matches(d, q)).length; return o.limit ? Math.min(n, o.limit) : n; },
        async insertOne(d) {
            op("insert"); await yieldNow();
            const c = clone(d);
            if (clash(name, c)) throw dupError();
            S(name).push(c);
            return { insertedId: 1 };
        },
        async updateOne(f, u, o) { op("update"); await yieldNow(); const d = change(f, u, o); return { matchedCount: d ? 1 : 0, modifiedCount: d ? 1 : 0, upsertedCount: 0 }; },
        async updateMany(f, u) { op("updateMany"); await yieldNow(); const hit = S(name).filter(x => matches(x, f)); hit.forEach(d => applyUpdate(d, u)); return { matchedCount: hit.length, modifiedCount: hit.length }; },
        async findOneAndUpdate(f, u, o) { op("findOneAndUpdate"); await yieldNow(); return clone(change(f, u, o)); },
        async deleteOne(q) { op("delete"); await yieldNow(); const i = S(name).findIndex(d => matches(d, q)); if (i >= 0) S(name).splice(i, 1); return { deletedCount: i >= 0 ? 1 : 0 }; },
        async deleteMany(q) { op("deleteMany"); await yieldNow(); const before = S(name).length; rows[name] = S(name).filter(d => !matches(d, q)); return { deletedCount: before - rows[name].length }; },
        async createIndex(spec, opts = {}) {
            if (opts.unique) {
                const pf = opts.partialFilterExpression;
                const fields = Object.keys(spec);
                const list = (uniques[name] = uniques[name] || []);
                if (!list.some(u => u.fields.join() === fields.join())) list.push({ fields, partial: pf ? d => matches(d, pf) : null });
            }
        },
        async indexes() { return []; }
    };
}
const db = { collection: coll, command: async () => ({}) };

// ------------------------------------------------------- the stand-in store

const blobs = new Map();
let storeDelay = 0, storeCalls = 0;
const later = () => (storeDelay ? new Promise(r => setTimeout(r, storeDelay)) : yieldNow());
const store = {
    async set(k, v, o) { storeCalls++; await later(); blobs.set(k, { data: Buffer.from(v), metadata: (o && o.metadata) || {} }); },
    async get(k) { storeCalls++; await later(); const b = blobs.get(k); return b ? b.data : null; },
    async getMetadata(k) { storeCalls++; await later(); const b = blobs.get(k); return b ? { metadata: b.metadata } : null; },
    async getWithMetadata(k) { storeCalls++; await later(); return blobs.get(k) || null; },
    async delete(k) { storeCalls++; await later(); blobs.delete(k); }
};

// ------------------------------------------------------- the real functions

const isAdmin = e => e.headers["x-admin-token"] === "admin";
const fakes = {
    "./_db": {
        getDb: async () => db,
        ensureUniqueIndex: async (c, f) => c.createIndex(Object.fromEntries((Array.isArray(f) ? f : [f]).map(x => [x, 1])), { unique: true }),
        ensureIndex: async () => {}, ensureTtlIndex: async () => {}
    },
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

const sizes = {};                   // response bytes, per kind of call
async function call(name, method, qs, body, { ip = "203.0.113.5", admin = false, player = null, kind = null } = {}) {
    const headers = { host: "x.test", "x-nf-client-connection-ip": ip };
    if (admin) headers["x-admin-token"] = "admin";
    if (player) headers.cookie = cookieOf(player);
    const raw = body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body);
    const r = await fn(name).handler({ httpMethod: method, headers, queryStringParameters: qs || {}, body: raw, path: "" });
    const bytes = Buffer.byteLength(r.body || "");
    if (kind) { const s = (sizes[kind] = sizes[kind] || { n: 0, max: 0, total: 0 }); s.n++; s.total += bytes; s.max = Math.max(s.max, bytes); }
    let parsed = null;
    if (!r.isBase64Encoded) { try { parsed = JSON.parse(r.body); } catch (e) { parsed = r.body; } }
    return { status: r.statusCode, body: parsed, bytes };
}

// ------------------------------------------------------- pictures

let unique = 0;
const seg = (m, body) => { const h = Buffer.from([0xff, m, 0, 0]); h.writeUInt16BE(body.length + 2, 2); return Buffer.concat([h, body]); };
const jpeg = (pad = 0) => Buffer.concat([Buffer.from([0xff, 0xd8]), seg(0xe0, Buffer.from("JFIF\0\x01\x01\0\0\x01\0\x01\0\0", "latin1")), seg(0xfe, Buffer.from("GPS")), seg(0xdb, Buffer.alloc(65)),
    Buffer.from([0xff, 0xda]), Buffer.from("pixels-" + (++unique)), Buffer.alloc(pad), Buffer.from([0xff, 0xd9])]);
const chunk = (t, b) => { const h = Buffer.alloc(8); h.writeUInt32BE(b.length); h.write(t, 4, "latin1"); return Buffer.concat([h, b, Buffer.alloc(4)]); };
const png = () => Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", Buffer.alloc(13)), chunk("IDAT", Buffer.from("pixels-" + (++unique))), chunk("IEND", Buffer.alloc(0))]);
const gif = () => Buffer.from("GIF89a" + "x".repeat(40));
/* A JPEG's first three bytes and junk after them. Random junk read as a JPEG
   about one time in 256 (a 0xDA byte where a marker goes), so it is fixed:
   the byte after the header isn't a marker the file can be read on from. */
const jpegJunk = () => {
    const junk = Buffer.alloc(2000);
    for (let i = 0; i < junk.length; i++) junk[i] = (i * 73 + 41) & 0xff;
    junk[0] = 0x12;
    return Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), junk]);
};
const url = (b, t = "image/jpeg") => `data:${t};base64,${b.toString("base64")}`;

// ------------------------------------------------------- measuring

const results = [];
function heapMB() { if (global.gc) global.gc(); return process.memoryUsage().heapUsed / 1048576; }
async function step(label, work) {
    const ops0 = Object.values(stats.ops).reduce((a, b) => a + b, 0);
    const store0 = storeCalls;
    const h0 = heapMB();
    const t0 = performance.now();
    const note = await work();
    const ms = performance.now() - t0;
    const ops = Object.values(stats.ops).reduce((a, b) => a + b, 0) - ops0;
    const line = { label, ms: Math.round(ms), heapMB: +(heapMB() - h0).toFixed(1), dbCalls: ops, storeCalls: storeCalls - store0, note: note || "" };
    results.push(line);
    console.log(`${label.padEnd(58)} ${String(line.ms).padStart(7)} ms  heap ${line.heapMB >= 0 ? "+" : ""}${line.heapMB} MB  db ${ops}  store ${line.storeCalls}  ${line.note}`);
}
async function inBursts(list, size, each) {
    const out = [];
    for (let i = 0; i < list.length; i += size) out.push(...await Promise.all(list.slice(i, i + size).map(each)));
    return out;
}
const tally = list => list.reduce((o, s) => { o[s] = (o[s] || 0) + 1; return o; }, {});

// ------------------------------------------------------- the console's sending

const A = "event-albums", E = "event-entries";
/* One entrant's whole submission, as js/console-album.js sends it: start, the
   pictures three at a time (each retried up to three times on a 5xx), finish;
   a finish's `missing` sent again. `retry` sends some pictures twice;
   `doubleFinish` presses Send's finish twice at once. */
async function sendAlbum(who, name, count, { retry = 0, doubleFinish = false, small = true } = {}) {
    const s = await call(A, "POST", {}, { op: "start", habboName: name, count }, who);
    if (s.status !== 201) return { status: s.status, body: s.body };
    const { id, secret } = s.body;
    const todo = Array.from({ length: count }, (_, i) => i + 1);
    let failed = null;
    const one = async n => {
        const pic = n % 5 ? jpeg() : png();
        const body = { op: "picture", id, secret, n, dataUrl: url(pic, n % 5 ? "image/jpeg" : "image/png"), small: small ? url(jpeg()) : null };
        for (let go = 1; go <= 3; go++) {
            const r = await call(A, "POST", {}, body, { ...who, kind: "album picture" });
            if (r.status === 200) break;
            if (r.status < 500 || go === 3) { failed = failed || r; return; }
        }
        if (Math.random() < retry) await call(A, "POST", {}, body, who);   // a lost answer, sent again
    };
    const worker = async () => { while (todo.length && !failed) await one(todo.shift()); };
    await Promise.all([worker(), worker(), worker()]);
    if (failed) return { status: failed.status, body: failed.body };
    const fin = () => call(A, "POST", {}, { op: "finish", id, secret }, { ...who, kind: "album finish" });
    const [r, r2] = await Promise.all([fin(), doubleFinish ? fin() : null]);
    if (r2) assert.deepStrictEqual([r2.status, r2.body.token], [r.status, r.body.token], "a finish pressed twice is one submission");
    return { status: r.status, body: r.body, draft: id };
}

// ------------------------------------------------------- the run

(async () => {
    const now = Date.now();
    const H = 3600e3, D = 24 * H;
    rows.events = [
        { id: "xmas26", title: "The Big Christmas Maze", date: new Date(now - H).toISOString(), endDate: new Date(now + 5 * H).toISOString() },
        { id: "old", title: "An Old Event", date: new Date(now - 90 * D).toISOString(), endDate: new Date(now - 89 * D).toISOString() }
    ];
    rows.players = [];
    for (let i = 0; i < ALBUMS + 1000; i++) rows.players.push({ id: String(1000 + i) });
    rows.event_entries_config = [{ _id: "albums", events: ["xmas26"] }];
    const ipOf = i => `10.${(i >> 16) & 255}.${(i >> 8) & 255}.${i & 255}`;
    // Signed in for three in five, signed out (one address each) for the rest.
    const entrant = i => (i % 5 < 3 ? { player: String(1000 + i), ip: ipOf(i) } : { ip: ipOf(i) });
    const nameOf = i => `Rat${i}`;

    console.log(`Event stress: ${ALBUMS} submissions of 40 pictures${QUICK ? " (quick)" : ""}\n`);

    // ---- 1. the albums
    let albumOut;
    await step(`1. ${ALBUMS} albums (40 pictures; 25 entrants at once)`, async () => {
        const list = Array.from({ length: ALBUMS }, (_, i) => i);
        albumOut = await inBursts(list, 25, i => sendAlbum(entrant(i), nameOf(i), i % 50 === 7 ? 1 : 40, { retry: 0.03, doubleFinish: i % 20 === 3 }));
        const st = tally(albumOut.map(r => r.status));
        assert.strictEqual(st[201], ALBUMS, "every album made: " + JSON.stringify(st) + " " + JSON.stringify(albumOut.find(r => r.status !== 201)));
        return `statuses ${JSON.stringify(st)}`;
    });
    await step("   check: pictures and rows", async () => {
        const made = S("event_entries").filter(x => x.album);
        assert.strictEqual(made.length, ALBUMS, "one row per album");
        assert.strictEqual(new Set(made.map(x => x.album.token)).size, ALBUMS, "tokens unique");
        let pics = 0, missing = 0;
        for (const x of made) for (let n = 1; n <= x.album.count; n++) { pics++; if (!blobs.has(`entries/albums/${x.id}/${String(n).padStart(2, "0")}`)) missing++; }
        assert.strictEqual(missing, 0, "no lost pictures");
        const stray = [...blobs.keys()].filter(k => k.startsWith("entries/albums/") && !made.some(x => k.startsWith(`entries/albums/${x.id}/`)));
        assert.strictEqual(stray.length, 0, "no stray pictures");
        assert.ok(made.every(x => !x.correction), "no first entry marked a correction");
        // A retried picture is counted once against the day's bytes (item 16).
        const counted = S("event_entry_quotas").filter(q => /^a-all:/.test(q._id)).reduce((n, q) => n + q.bytes, 0);
        const sent = made.reduce((n, x) => n + x.album.bytes, 0);
        // ...and some set aside for the pictures to come (26 Dec 2026, event-albums.js SET_ASIDE): never less than was kept.
        const ds = S("event_album_drafts"), used = ds.reduce((n, d) => n + d.used, 0), paid = ds.reduce((n, d) => n + d.paid, 0);
        assert.strictEqual(used, sent, "the drafts' count is the pictures kept, retries once");
        assert.strictEqual(counted, paid, "the day's count is what the drafts were given");
        assert.ok(ds.every(d => d.paid >= d.used && d.paid - d.used <= 3 * 8 * 1048576), "none used before it was counted, nor much more counted");
        return `${pics} pictures stored, ${blobs.size} blobs (with small copies); ${(counted / 1048576).toFixed(1)} MB counted for ${(sent / 1048576).toFixed(1)} MB kept`;
    });

    // ---- 2. corrections and the two-an-event limit
    await step("2. corrections (1 in 10), then a third try each", async () => {
        const some = Array.from({ length: Math.round(ALBUMS / 10) }, (_, i) => i * 10);
        const second = await inBursts(some, 25, i => sendAlbum(entrant(i), nameOf(i), 3));
        assert.ok(second.every(r => r.status === 201 && r.body.correction === true), "the second is the correction");
        const third = await inBursts(some, 25, i => sendAlbum(entrant(i), nameOf(i).toLowerCase(), 2));
        assert.ok(third.every(r => r.status === 429 && r.body.eventFull), "a third is refused: " + JSON.stringify(tally(third.map(r => r.status))));
        return `${second.length} corrections kept, ${third.length} third tries refused`;
    });
    await step("   four sent at once by one entrant (x10 entrants)", async () => {
        const base = ALBUMS + 100;
        const kept = [];
        await inBursts(Array.from({ length: 10 }, (_, k) => base + k), 5, async i => {
            const out = await Promise.all([0, 1, 2, 3].map(() => sendAlbum(entrant(i), nameOf(i), 2)));
            kept.push(out.filter(r => r.status === 201).length);
        });
        // Both of their two kept, and only two (item 11): the earliest two keep their places.
        kept.forEach(n => assert.strictEqual(n, 2, "two kept of four: " + JSON.stringify(kept)));
        const rowsOf = i => S("event_entries").filter(x => x.eventId === "xmas26" && x.habboName === nameOf(i));
        const kept2 = Array.from({ length: 10 }, (_, k) => rowsOf(base + k).length);
        assert.strictEqual(kept2.reduce((a, b) => a + b, 0), kept.reduce((a, b) => a + b, 0), "every 201 is a row, every refusal took its row back");
        // ...and marked again after the take-backs: one entry and one correction each.
        const twoFixes = Array.from({ length: 10 }, (_, k) => rowsOf(base + k).filter(x => x.correction).length).filter(n => n !== 1).length;
        assert.strictEqual(twoFixes, 0, "one correction each");
        const earliestIsEntry = Array.from({ length: 10 }, (_, k) => rowsOf(base + k).sort((a, b) => num(a.startedAt) - num(b.startedAt) || (a.id < b.id ? -1 : 1))[0]).every(x => !x.correction);
        assert.ok(earliestIsEntry, "the one sent first is the entry");
        return `kept per entrant ${JSON.stringify(kept)} (limit 2); entrants not marked one entry + one correction: ${twoFixes}`;
    });
    await step("   ten drafts started at once by one entrant (limit 4 open)", async () => {
        const who = entrant(ALBUMS + 150);
        const out = await Promise.all(Array.from({ length: 10 }, () => call(A, "POST", {}, { op: "start", habboName: "Drafty", count: 2 }, who)));
        const opened = out.filter(r => r.status === 201).length;
        // Counted again after the insert (item 12).
        assert.ok(opened >= 1 && opened <= 4, "no more than four open: " + opened);
        assert.strictEqual(S("event_album_drafts").filter(x => x.habboName === "Drafty").length, opened, "the extras taken back");
        return `${opened} of 10 drafts opened`;
    });

    // ---- 3. the hourly cap, then single pictures
    await step("3. the site's hourly cap (2,000 entries an hour)", async () => {
        rows.event_entries_config = rows.event_entries_config.filter(r => r._id !== "albums");
        const inHour = S("event_entries").filter(x => num(x.createdAt) > Date.now() - H).length;
        const probe = Array.from({ length: 100 }, (_, k) => ALBUMS + 200 + k);
        const out = await inBursts(probe, 20, i => call(E, "POST", {}, { habboName: nameOf(i), dataUrl: url(png(), "image/png") }, entrant(i)));
        const st = tally(out.map(r => r.status));
        // A busy night's hour no longer turns anybody away (item 1).
        assert.strictEqual(st[201], 100, "all 100 taken after " + inHour + " in the hour: " + JSON.stringify(st));
        // ...and the cap still holds at 2,000: the hour filled to 1,990, then 40 more at once.
        const filler = 1990 - S("event_entries").filter(x => num(x.createdAt) > Date.now() - H).length;
        for (let k = 0; k < filler; k++) S("event_entries").push({ id: "filler-" + k, habboName: "Filler" + k, eventId: null, image: { key: "filler" }, status: "new", createdAt: new Date() });
        const more = Array.from({ length: 40 }, (_, k) => ALBUMS + 400 + k);
        const out2 = await inBursts(more, 5, i => call(E, "POST", {}, { habboName: nameOf(i), dataUrl: url(png(), "image/png") }, entrant(i)));
        const kept = S("event_entries").filter(x => num(x.createdAt) > Date.now() - H).length;
        assert.ok(kept <= 2000, "the cap holds under concurrency: " + kept);
        assert.strictEqual(out2.filter(r => r.status === 201).length, 10, "ten in, up to the cap");
        assert.ok(out2.filter(r => r.status !== 201).every(r => r.status === 429), "the rest told it's busy");
        // What's kept from the probe is cleared, so the singles below start fresh.
        S("event_entries").filter(x => !x.album).forEach(x => blobs.delete(x.image.key));
        rows.event_entries = S("event_entries").filter(x => x.album);
        return `${inHour} already this hour; of 100 more: ${JSON.stringify(st)}; filled to 1,990, then 40: ${JSON.stringify(tally(out2.map(r => r.status)))}; ${kept} in the hour`;
    });
    // An hour on: the albums are older than the hourly window.
    S("event_entries").forEach(x => { x.createdAt = new Date(num(x.createdAt) - 2 * H); });

    await step("   singles: 150 entrants, 1 in 5 retried twice at once", async () => {
        const list = Array.from({ length: 150 }, (_, k) => ALBUMS + 300 + k);
        const out = await inBursts(list, 30, async i => {
            // Two in three with the console's small copy for the Warren's list (item 10).
            const body = { habboName: nameOf(i), dataUrl: url(jpeg(), "image/jpeg"), clientRef: "ref-" + i, ...(i % 3 ? { small: url(jpeg()) } : {}) };
            const tries = i % 5 === 0 ? 3 : 1;
            const r = await Promise.all(Array.from({ length: tries }, () => call(E, "POST", {}, body, { ...entrant(i), kind: "single POST" })));
            return r;
        });
        const flat = out.flat();
        const st = tally(flat.map(r => r.status));
        const singles = S("event_entries").filter(x => !x.album);
        const ids = out.map(r => new Set(r.filter(x => x.status < 300).map(x => x.body.id)).size);
        const badOne = out.find((r, j) => ids[j] !== 1); if (badOne) console.log(JSON.stringify(badOne.map(x => [x.status, x.body])));
        assert.ok(ids.every(n => n === 1), "a retried send is one entry");
        assert.strictEqual(singles.length, 150, "one row each: " + singles.length);
        assert.ok(singles.every(x => blobs.has(x.image.key)), "every picture stored");
        // Cleaned as a submission's are (item 6): the fixture's "GPS" comment is gone.
        assert.ok(singles.every(x => !blobs.get(x.image.key).data.includes("GPS")), "no notes kept");
        const withSmall = singles.filter(x => x.image.smallKey);
        assert.strictEqual(withSmall.length, list.filter(i => i % 3).length, "a small copy kept for every one that sent it");
        assert.ok(withSmall.every(x => blobs.has(x.image.smallKey)), "and stored");
        const orphan = [...blobs.keys()].filter(k => /^entries\/\d{4}-/.test(k) && !singles.some(x => x.image.key === k || x.image.smallKey === k));
        assert.strictEqual(orphan.length, 0, "no stray pictures");
        return `statuses ${JSON.stringify(st)}; rows ${singles.length}, ${withSmall.length} with a small copy; stray pictures ${orphan.length}`;
    });
    await step("   singles: bad files", async () => {
        const who = { ip: "10.250.0.1" };
        const send = (dataUrl, extra) => call(E, "POST", {}, typeof dataUrl === "string" && extra === "raw" ? dataUrl : { habboName: "BadFiles", dataUrl }, who);
        const big = Buffer.concat([jpeg(), Buffer.alloc(4 * 1024 * 1024)]);
        const cases = {
            "over 4MB": await send(url(big)),
            "body over 5.75MB": await send(JSON.stringify({ habboName: "BadFiles", dataUrl: url(Buffer.alloc(4.4 * 1024 * 1024)) }), "raw"),
            "random bytes": await send(url(require("crypto").randomBytes(5000))),
            "a GIF": await send(url(gif(), "image/gif")),
            "an SVG called PNG": await send(url(Buffer.from("<svg onload=alert(1)>"), "image/png")),
            "empty": await send("data:image/png;base64,"),
            "not base64": await send("data:image/png;base64,@@@@"),
            "JPEG header, junk after": await send(url(jpegJunk())),
            "PNG cut short": await send(url(png().subarray(0, 30), "image/png"))
        };
        const out = Object.fromEntries(Object.entries(cases).map(([k, r]) => [k, r.status]));
        // Read through as a submission's are (item 6): the last two used to be 201.
        ["over 4MB", "random bytes", "a GIF", "an SVG called PNG", "empty", "not base64", "JPEG header, junk after", "PNG cut short"].forEach(k => assert.strictEqual(out[k], 400, k));
        assert.strictEqual(out["body over 5.75MB"], 413);
        return JSON.stringify(out);
    });
    await step("   album pictures: bad files", async () => {
        rows.event_entries_config.push({ _id: "albums", events: ["xmas26"] });
        const who = { ip: "10.250.0.2" };
        const s = await call(A, "POST", {}, { op: "start", habboName: "BadAlbum", count: 3 }, who);
        const pic = (n, dataUrl) => call(A, "POST", {}, { op: "picture", id: s.body.id, secret: s.body.secret, n, dataUrl }, who);
        const out = {
            "JPEG header, junk after": (await pic(1, url(jpegJunk()))).status,
            "PNG cut short": (await pic(1, url(png().subarray(0, 30), "image/png"))).status,
            "a GIF": (await pic(1, url(gif(), "image/gif"))).status,
            "n out of range": (await pic(4, url(jpeg()))).status,
            "n as text": (await pic("1", url(jpeg()))).status
        };
        Object.entries(out).forEach(([k, v]) => assert.strictEqual(v, 400, k));
        rows.event_entries_config = rows.event_entries_config.filter(r => r._id !== "albums");
        return JSON.stringify(out);
    });
    await step("   the site's daily bytes (2GB single, 40GB submissions)", async () => {
        const GB = 1024 * 1024 * 1024;
        const stamp = new Date(Math.floor(Date.now() / D) * D).toISOString().slice(0, 10);
        // The day's site-wide counters set by hand, then put back as they were.
        const counter = id => { let q = S("event_entry_quotas").find(x => x._id === id); if (!q) S("event_entry_quotas").push(q = { _id: id, bytes: 0, at: new Date() }); return q; };
        const single = counter(`all:${stamp}`), album = counter(`a-all:${stamp}`);
        const was = [single.bytes, album.bytes];
        const out = {};
        // Single pictures: 500 entrants' worth (1.9GB) still leaves room; at 2GB, full.
        single.bytes = 1.9 * GB;
        out.single19 = (await call(E, "POST", {}, { habboName: "Bytes1", dataUrl: url(jpeg()) }, { ip: "10.251.0.1" })).status;
        single.bytes = 2 * GB;
        const full = await call(E, "POST", {}, { habboName: "Bytes2", dataUrl: url(jpeg()) }, { ip: "10.251.0.2" });
        out.single20 = full.status;
        // Submissions: 500 x 40 pictures at ~1MB is ~20GB, well inside; at 40GB, full.
        rows.event_entries_config.push({ _id: "albums", events: ["xmas26"] });
        const s = await call(A, "POST", {}, { op: "start", habboName: "Bytes3", count: 2 }, { ip: "10.251.0.3" });
        album.bytes = 20 * GB;
        out.album20 = (await call(A, "POST", {}, { op: "picture", id: s.body.id, secret: s.body.secret, n: 1, dataUrl: url(jpeg()) }, { ip: "10.251.0.3" })).status;
        album.bytes = 40 * GB;
        // Used up what was set aside for it, so this one asks (26 Dec 2026).
        { const d = S("event_album_drafts").find(x => x.id === s.body.id); d.used = d.paid; }
        const albumFull = await call(A, "POST", {}, { op: "picture", id: s.body.id, secret: s.body.secret, n: 2, dataUrl: url(jpeg()) }, { ip: "10.251.0.3" });
        out.album40 = albumFull.status;
        // An event taking a hundred has 100GB (22 Dec 2026).
        S("event_album_drafts").find(d => d.id === s.body.id).most = 100;
        out.hundred40 = (await call(A, "POST", {}, { op: "picture", id: s.body.id, secret: s.body.secret, n: 2, dataUrl: url(jpeg()) }, { ip: "10.251.0.3" })).status;
        rows.event_entries_config = rows.event_entries_config.filter(r => r._id !== "albums");
        [single.bytes, album.bytes] = was;
        S("event_entries").filter(x => !x.album && /^Bytes/.test(x.habboName)).forEach(x => blobs.delete(x.image.key));
        rows.event_entries = S("event_entries").filter(x => x.album || !/^Bytes/.test(x.habboName));
        rows.event_album_drafts = S("event_album_drafts").filter(x => x.habboName !== "Bytes3");
        [...blobs.keys()].filter(k => k.startsWith(`entries/albums/${s.body.id}/`)).forEach(k => blobs.delete(k));
        assert.deepStrictEqual(out, { single19: 201, single20: 429, album20: 200, album40: 429, hundred40: 200 }, JSON.stringify(out));
        assert.ok(/full up/.test(full.body.error) && /full up/.test(albumFull.body.error), "said as the site being full");
        return JSON.stringify(out);
    });

    // ---- 4. the Warren
    const admin = { admin: true };
    const total = S("event_entries").length;
    await step(`4. list: every page of All (${total} entries)`, async () => {
        let page = 0, seen = new Set(), maxBytes = 0;
        for (;;) {
            const r = await call(E, "GET", { status: "all", page: String(page) }, undefined, { ...admin, kind: "list page" });
            assert.strictEqual(r.status, 200);
            maxBytes = Math.max(maxBytes, r.bytes);
            r.body.entries.forEach(x => { assert.ok(!seen.has(x.id), "a page repeats an entry"); seen.add(x.id); });
            if (r.body.entries.length < r.body.pageSize) break;
            page++;
        }
        assert.strictEqual(seen.size, total, "every entry on some page");
        return `${page + 1} pages, largest ${(maxBytes / 1024).toFixed(1)} KB`;
    });
    await step("   list: filters and a search", async () => {
        const a = await call(E, "GET", { status: "new", event: "xmas26" }, undefined, admin);
        const b = await call(E, "GET", { status: "all", event: "none" }, undefined, admin);
        const c = await call(E, "GET", { status: "all", find: "Rat12" }, undefined, admin);
        const d = await call(E, "GET", { status: "all", find: "(a+)+$" }, undefined, admin);
        assert.strictEqual(a.body.counts.new, S("event_entries").filter(x => x.eventId === "xmas26" && x.status === "new").length);
        assert.ok(c.body.entries.every(x => /rat12/i.test(x.habboName)));
        return `new ${a.body.total}, no event ${b.body.total}, "Rat12" ${c.body.total}, regex text ${d.status}/${d.body.total}`;
    });
    await step("   names file: every page of New, as the Warren gathers it", async () => {
        let calls = 0, got = 0;
        for (let p = 0; p < 200; p++) {
            const r = await call(E, "GET", { status: "new", event: "xmas26", page: String(p) }, undefined, admin);
            calls++; got += r.body.entries.length;
            if (r.body.entries.length < r.body.pageSize) break;
        }
        return `${calls} reads for ${got} entries`;
    });
    await step("   approve every entry, 20 at a time", async () => {
        const ids = S("event_entries").filter(x => x.eventId === "xmas26").map(x => x.id);
        const out = await inBursts(ids, 20, id => call(E, "PUT", { id }, { status: "reviewed" }, admin));
        assert.ok(out.every(r => r.status === 200));
        const notices = S("notifications").length;
        const signedIn = S("event_entries").filter(x => x.eventId === "xmas26" && x.from && x.from.id).length;
        assert.strictEqual(notices, signedIn, "one notice per signed-in entry");
        return `${ids.length} approved, ${notices} notices`;
    });
    await step("   places: 3 places, two admins giving 1st at once (x20)", async () => {
        const ev = S("event_entries").filter(x => x.eventId === "xmas26" && x.status === "reviewed");
        let doubles = 0, nobody = 0;
        for (let k = 0; k < 20; k++) {
            S("event_entries").forEach(x => { delete x.place; });
            const a = ev[k * 2], b = ev[k * 2 + 1];
            await Promise.all([call(E, "PUT", { id: a.id }, { place: 1, expect: null }, admin), call(E, "PUT", { id: b.id }, { place: 1, expect: null }, admin)]);
            const held = S("event_entries").filter(x => x.eventId === "xmas26" && x.place === 1).length;
            if (held > 1) doubles++;
            if (!held) nobody++;
        }
        S("event_entries").forEach(x => { delete x.place; });
        for (const [i, p] of [[0, 1], [1, 2], [2, 3]]) assert.strictEqual((await call(E, "PUT", { id: ev[i].id }, { place: p }, admin)).status, 200);
        assert.strictEqual(doubles, 0, "one entry a place, however the two land");
        assert.strictEqual(nobody, 0, "and never none");
        return `${doubles} of 20 races left two entries in 1st place, ${nobody} left none`;
    });
    await step("   wheel: names read", async () => {
        const r = await call(E, "GET", { names: "1", event: "xmas26" }, undefined, { ...admin, kind: "wheel names" });
        assert.strictEqual(r.status, 200);
        const people = r.body.entrants.length;
        const ev = S("event_entries").filter(x => x.eventId === "xmas26");
        const placedNames = new Set(ev.filter(x => x.place).map(x => x.habboName.toLowerCase()));
        const placedIds = new Set(ev.filter(x => x.place && x.from).map(x => x.from.id));
        const expected = new Set(ev.filter(x => !placedNames.has(x.habboName.toLowerCase()) && !(x.from && placedIds.has(x.from.id))).map(x => x.habboName.toLowerCase())).size;
        assert.strictEqual(people, expected, "one slice per entrant, placed ones off (their corrections too)");
        return `${people} entrants, ${(r.bytes / 1024).toFixed(1)} KB`;
    });
    await step("   wheel: 20 winners drawn and saved", async () => {
        await call(E, "PUT", { action: "results", event: "xmas26" }, { wheelWinners: 20 }, admin);
        let saved = 0, maxBody = 0, spins = 0;
        for (let k = 0; k < 25; k++) {
            const names = await call(E, "GET", { names: "1", event: "xmas26" }, undefined, admin);
            const slices = names.body.entrants.filter(x => !x.won).map(x => ({ name: x.name, entryIds: x.entryIds }));
            const body = { eventId: "xmas26", slices, leftOutWinners: true, prize: "A rare", from: 0 };
            maxBody = Math.max(maxBody, JSON.stringify(body).length);
            const id = "draw-" + k + "-" + Date.now();
            const spin = await call(E, "PUT", { action: "spin", id }, body, { ...admin, kind: "spin" });
            spins++;
            if (spin.status === 409) break;
            assert.strictEqual(spin.status, 201, JSON.stringify(spin.body));
            const w = await call(E, "PUT", { action: "winner", draw: id }, { eventId: "xmas26" }, admin);
            assert.strictEqual(w.status, 200, JSON.stringify(w.body));
            saved++;
        }
        const res = await call(E, "GET", { action: "results", event: "xmas26" }, undefined, admin);
        assert.strictEqual(res.body.wheelSaved, 20, "stops at the event's number");
        // Every draw keeps the wheel as it spun, however many names (item 7: none past 400 before).
        const draws = S("event_entry_draws");
        assert.ok(draws.length && draws.every(d => d.replay && d.replay.names.length === d.onWheel && d.replay.names[d.replay.win] === d.name), "a replay kept for every draw");
        // ...and an article's snapshot of it is that wheel, not a rebuilt one.
        const { WheelDraw } = require(path.join(__dirname, "..", "js", "wheel-draw.js"));
        const snap = WheelDraw.snapshot(draws[0], "The Big Christmas Maze", []);
        assert.ok(snap && !snap.rebuilt && snap.names.length === draws[0].onWheel, "the article replays the real wheel");
        return `${saved} saved in ${spins} spins; spin body up to ${(maxBody / 1024).toFixed(1)} KB; ${Math.max(...draws.map(d => d.onWheel))} on the wheel at most, replay kept on all ${draws.length}`;
    });
    await step("   a submission's link read (500 times)", async () => {
        const tokens = S("event_entries").filter(x => x.album).map(x => x.album.token);
        const out = await inBursts(tokens, 50, t => call(A, "GET", { a: t }, undefined, { kind: "link read" }));
        assert.ok(out.every(r => r.status === 200));
        return JSON.stringify(tally(out.map(r => r.body.standing)));
    });

    // ---- 5. deleting and sweeping
    await step("5. delete 50 albums, 10 at a time", async () => {
        const doomed = S("event_entries").filter(x => x.album && !x.place && x.status !== "winner").slice(0, 50);
        const out = await inBursts(doomed, 10, x => call(E, "DELETE", { id: x.id }, undefined, admin));
        assert.ok(out.every(r => r.status === 200));
        const left = doomed.reduce((n, x) => n + [...blobs.keys()].filter(k => k.startsWith(`entries/albums/${x.id}/`)).length, 0);
        assert.strictEqual(left, 0, "pictures gone with them");
        return "all pictures gone";
    });
    const { sweep } = fn("album-sweep");
    await step("   sweep: 60 drafts left unfinished, three hours on (store 30ms/call)", async () => {
        rows.event_entries_config.push({ _id: "albums", events: ["xmas26"] });
        for (let k = 0; k < 60; k++) {
            const who = entrant(ALBUMS + 600 + k);
            const s = await call(A, "POST", {}, { op: "start", habboName: "Left" + k, count: 40 }, who);
            for (let n = 1; n <= 10; n++) await call(A, "POST", {}, { op: "picture", id: s.body.id, secret: s.body.secret, n, dataUrl: url(jpeg()), small: url(jpeg()) }, who);
        }
        storeDelay = 30;
        const drafts0 = S("event_album_drafts").length;
        const runs = [];
        for (let k = 0; k < 20 && S("event_album_drafts").length; k++) {
            const t0 = performance.now();
            const done = await sweep(db, store, Date.now() + 3 * H);
            runs.push(`${done.drafts}d/${Math.round(performance.now() - t0)}ms`);
        }
        storeDelay = 0;
        const leftPics = [...blobs.keys()].filter(k => /^entries\/albums\//.test(k) && !S("event_entries").some(x => k.startsWith(`entries/albums/${x.id}/`))).length;
        assert.strictEqual(leftPics, 0, "every unfinished draft's pictures gone");
        return `${drafts0} drafts cleared in ${runs.length} hourly runs [${runs.join(" ")}]`;
    });
    await step("   sweep: sixty days after the event (store 30ms/call)", async () => {
        storeDelay = 30;
        const due = S("event_entries").filter(x => x.album && !x.album.gone).length;
        const runs = [];
        for (let k = 0; k < 60; k++) {
            const t0 = performance.now();
            const done = await sweep(db, store, Date.now() + 66 * D);
            runs.push(done.albums);
            if (!done.albums || performance.now() - t0 > 9000) { if (!done.albums) break; }
        }
        storeDelay = 0;
        const left = S("event_entries").filter(x => x.album && !x.album.gone).length;
        assert.strictEqual(left, 0, "every album's pictures gone in the end");
        assert.ok(![...blobs.keys()].some(k => k.startsWith("entries/albums/")), "no album picture left");
        return `${due} albums cleared over ${runs.filter(Boolean).length} hourly runs (${Math.max(...runs)} a run at most)`;
    });

    // ---- 6. Image Hosting
    const IH = "hosted-images";
    const FOLDERS = ["xmas", "xmas/day-1", "xmas/day-2", "xmas/day-2/winners", "rares", "rares/2026", "events", "events/26-dec", "misc", "misc/a"];
    const UPLOADS = QUICK ? 120 : 1200;
    await step("6. hosting: 10 folders, made 5 at a time", async () => {
        const out = await inBursts(FOLDERS, 5, f => call(IH, "POST", {}, { folder: f }, admin));
        assert.ok(out.every(r => r.status === 201));
        assert.strictEqual(S("hosted_folders").length, FOLDERS.length, "each folder once (parents made by more than one)");
        return `${S("hosted_folders").length} folders`;
    });
    await step(`   hosting: ${UPLOADS} uploads, 30 at a time`, async () => {
        const list = Array.from({ length: UPLOADS }, (_, k) => k);
        const out = await inBursts(list, 30, k => {
            const folder = FOLDERS[k % FOLDERS.length];
            // Every 40th uses the name of the one before it, sent at the same time.
            const name = k % 40 === 1 ? `pic-${k - 1}` : `pic-${k}`;
            const pic = k % 3 ? jpeg() : png();
            return call(IH, "POST", {}, { path: folder, name, dataUrl: url(pic) }, { ...admin, kind: "hosting upload" });
        });
        const st = tally(out.map(r => r.status));
        const recs = S("hosted_images");
        assert.strictEqual(new Set(recs.map(r => r.base)).size, recs.length, "one picture a name");
        assert.ok(recs.every(r => blobs.has(r.key)), "every record has its picture");
        const hosted = [...blobs.keys()].filter(k => k.startsWith("hosted/"));
        assert.strictEqual(hosted.length, recs.length, "no picture without a record");
        return `statuses ${JSON.stringify(st)}; ${recs.length} hosted`;
    });
    await step("   hosting: bad uploads", async () => {
        const send = b => call(IH, "POST", {}, b, admin);
        const out = {
            "over 4MB": (await send({ path: "misc", name: "big", dataUrl: url(Buffer.concat([jpeg(), Buffer.alloc(4 * 1024 * 1024)])) })).status,
            "not a picture": (await send({ path: "misc", name: "svg", dataUrl: url(Buffer.from("<svg/>"), "image/png") })).status,
            "no such folder": (await send({ path: "nope", name: "x", dataUrl: url(jpeg()) })).status,
            "folder ../": (await send({ path: "../tips", name: "x", dataUrl: url(jpeg()) })).status,
            "name only marks": (await send({ path: "misc", name: "!!!", dataUrl: url(jpeg()) })).status,
            "path as object": (await send({ path: { $ne: 1 }, name: "x", dataUrl: url(jpeg()) })).status
        };
        assert.ok(Object.values(out).every(s => s >= 400 && s < 500), JSON.stringify(out));
        return JSON.stringify(out);
    });
    await step("   hosting: the Warren's listing", async () => {
        const r = await call(IH, "GET", { full: "1" }, undefined, { ...admin, kind: "hosting list" });
        assert.strictEqual(r.body.images.length, S("hosted_images").length);
        // What admin-hosting.js's draw() does for the folder list: countIn per folder over every image.
        const t0 = performance.now();
        const imgs = r.body.images, fl = r.body.folders;
        for (let k = 0; k < 50; k++) fl.forEach(p => imgs.filter(i => i.folder === p || (i.folder || "").startsWith(p + "/")).length);
        const per = (performance.now() - t0) / 50;
        return `${r.body.images.length} images, ${(r.bytes / 1024).toFixed(0)} KB; a redraw's folder counts ${per.toFixed(2)} ms`;
    });
    await step("   hosting: empty a folder 20 at a time, then delete it", async () => {
        const inIt = S("hosted_images").filter(x => x.folder === "misc/a").map(x => x.file);
        assert.strictEqual((await call(IH, "DELETE", { folder: "misc/a" }, undefined, admin)).status, 409, "not while it has pictures");
        const out = await inBursts(inIt, 20, f => call(IH, "DELETE", { file: f }, undefined, admin));
        assert.ok(out.every(r => r.status === 200));
        assert.strictEqual((await call(IH, "DELETE", { folder: "misc" }, undefined, admin)).status, 409, "not while it has a folder");
        assert.strictEqual((await call(IH, "DELETE", { folder: "misc/a" }, undefined, admin)).status, 200);
        assert.ok(!S("hosted_images").some(x => x.folder === "misc/a") && ![...blobs.keys()].some(k => k.startsWith("hosted/misc/a/")));
        return `${inIt.length} deleted, folder gone`;
    });
    await step("   upload.js: 100 uploads of the same file name at once", async () => {
        const before = [...blobs.keys()].filter(k => k.startsWith("rooms/")).length;
        const out = await Promise.all(Array.from({ length: 100 }, () => call("upload", "POST", {}, { prefix: "the-maze", filename: "screenshot.png", dataUrl: url(png(), "image/png") }, admin)));
        const keys = out.map(r => r.body.key);
        const after = [...blobs.keys()].filter(k => k.startsWith("rooms/")).length;
        return `${out.filter(r => r.status === 201).length} answered 201, ${new Set(keys).size} distinct keys, ${after - before} stored`;
    });

    /* 26 Dec 2026, the bug scan: two requests at one moment, over and over, on an event of their own. */
    await step("7. races: finish, clientRef, winners, reviews, forget", async () => {
        const RUNS = QUICK ? 15 : 60;
        const wait = ms => new Promise(r => setTimeout(r, ms));
        const fresh = (config = []) => {
            for (const k of ["event_entries", "event_album_drafts", "event_entry_draws", "event_entry_prizes", "event_entry_quotas"]) rows[k] = [];
            rows.events = [{ id: "rc", title: "Races", date: new Date(Date.now() - H).toISOString(), endDate: new Date(Date.now() + H).toISOString() }];
            rows.players = [{ id: "9001" }];
            rows.event_entries_config = [{ _id: "open", mode: "event", eventId: "rc" }, ...config];
        };
        const w = { player: "9001", ip: "10.251.0.1" }, albums = [{ _id: "albums", events: ["rc"] }];
        const draft = async () => {
            const s = (await call(A, "POST", {}, { op: "start", habboName: "Racer", count: 1 }, w)).body;
            await call(A, "POST", {}, { op: "picture", ...s, n: 1, dataUrl: url(jpeg()) }, w);
            return s;
        };
        const fin = d => call(A, "POST", {}, { op: "finish", id: d.id, secret: d.secret }, w);
        const people = n => { for (let i = 0; i < n; i++) S("event_entries").push({ id: "r" + i, habboName: "Racer" + i, eventId: "rc", status: "reviewed", from: { id: String(9100 + i) }, createdAt: new Date(Date.now() - 1000 * (n - i)), note: "", reviewedBy: "ads" }); };
        const spin = (id, list) => call(E, "PUT", { action: "spin", id }, { eventId: "rc", slices: list.map(i => ({ name: "Racer" + i, entryIds: ["r" + i] })) }, admin);
        const save = draw => call(E, "PUT", { action: "winner", draw }, { eventId: "rc" }, admin);
        const said = console.error;
        let refused = 0, bursts = 0, short = 0;
        for (let i = 0; i < RUNS; i++) {
            // a finish asked twice, where the limit then takes the entry back
            fresh(albums);
            const [a, b, c] = [await draft(), await draft(), await draft()];
            assert.strictEqual((await fin(a)).status, 201);
            const first = [fin(b), fin(c)]; await wait(i % 4);
            const out = await Promise.all([...first, fin(c), fin(b)]);
            const kept = S("event_entries").map(x => x.album.token);
            out.filter(r => r.status === 201).forEach(r => assert.ok(kept.includes(r.body.token), "a link given is a link that works"));
            assert.strictEqual(kept.length, 2);

            // eight people on one connection finishing together: five kept, the rest hold on to theirs
            if (i % 5 === 0) {
                fresh(albums);
                const all = Array.from({ length: 8 }, (_, k) => ({ player: String(9200 + k), ip: "10.251.0.9" }));
                all.forEach(x => rows.players.push({ id: x.player }));
                const ds = [];
                for (const [k, x] of all.entries()) { const s = (await call(A, "POST", {}, { op: "start", habboName: "Home" + k, count: 1 }, x)).body; await call(A, "POST", {}, { op: "picture", ...s, n: 1, dataUrl: url(jpeg()) }, x); ds.push(s); }
                const outs = await Promise.all(ds.map((s, k) => call(A, "POST", {}, { op: "finish", id: s.id, secret: s.secret }, all[k])));
                /* Never more than five, and as good as always five: fewer only if the
                   database is slow in just the wrong order (keepsPlace). Nobody loses
                   anything, and Send again takes a place left free there and then. */
                const inNow = () => S("event_entries").length, held = () => S("event_album_drafts").filter(x => !x.done && x.heldAt && x.pressedAt).length;
                assert.strictEqual(outs.filter(r => r.status === 201).length, inNow());
                assert.ok(inNow() <= 5, "more than five kept: " + inNow());
                assert.ok(outs.every(r => r.status === 201 || (r.status === 429 && /Send are kept/.test(r.body.error) && !r.body.eventFull)), JSON.stringify(outs.map(r => r.status)));
                assert.strictEqual(held(), 8 - inNow());
                bursts++; if (inNow() < 5) short++;
                const pressedAt = S("event_album_drafts").map(x => [x.id, num(x.pressedAt)]);
                for (const [k, r] of outs.entries()) if (r.status !== 201) { const free = inNow() < 5; assert.strictEqual((await call(A, "POST", {}, { op: "finish", id: ds[k].id, secret: ds[k].secret }, all[k])).status, free ? 201 : 429); }
                assert.strictEqual(inNow(), 5);
                S("event_entries").forEach(x => assert.strictEqual(num(x.startedAt), new Map(pressedAt).get(x.id), "its first Send time"));
            }

            // forgotten while finishing
            fresh(albums);
            const d = await draft(), PF = fn("player-forget").PLACES.filter(p => /^event_(entries|album_drafts)$/.test(p.collection));
            // The drafts first, as player-forget.js's forget does.
            PF.sort((a, b) => (b.collection === "event_album_drafts") - (a.collection === "event_album_drafts"));
            await Promise.all([fin(d), wait(0).then(async () => { for (const p of PF) await db.collection(p.collection).updateMany(p.filter("9001"), p.unlink); })]);
            assert.ok(!S("event_entries").some(x => x.from && x.from.id === "9001"), "a forgotten player's id kept");

            // two winners saved at once with one left; both put back and drawn as before
            fresh(); people(4); rows.event_entry_prizes = [{ _id: "rc", wheelWinners: 1 }];
            await spin("race-draw-a", [0, 1]); await spin("race-draw-b", [2, 3]);
            const two = await Promise.all([save("race-draw-a"), save("race-draw-b")]);
            const won = S("event_entries").filter(x => x.status === "winner");
            assert.strictEqual(won.length, 1, "winners: " + won.length); assert.deepStrictEqual(two.map(r => r.status).sort(), [200, 409]);
            assert.strictEqual(S("event_entry_draws").filter(x => x.status === "saved").length, 1);
            assert.ok(S("event_entries").filter(x => x.status !== "winner").every(x => x.status === "reviewed" && x.reviewedBy === "ads"), "put back as it was");
            assert.strictEqual((await save(two[0].status === 200 ? "race-draw-a" : "race-draw-b")).status, 200, "saved again is the same answer");

            // rejected, or given a place, by someone who saw it only approved
            for (const [body, bad] of [[{ status: "rejected", expect: { status: "reviewed" } }, x => x.status !== "winner"], [{ place: 1 }, x => x.status === "winner" && x.place === 1]]) {
                fresh(); people(2); await spin("race-draw-a", [0]);
                const [s, v] = await Promise.all([save("race-draw-a"), call(E, "PUT", { id: "r0" }, body, admin)]);
                const x = S("event_entries")[0], log = S("event_entry_draws")[0];
                if (body.place) { if (s.status === 200 && x.place === 1) assert.strictEqual(v.status, 200); refused += v.status === 409 || s.status === 409 ? 1 : 0; }
                else assert.ok(!(log.status === "saved" && bad(x)) && [s.status, v.status].sort().join() === "200,409", JSON.stringify([s.status, v.status, x.status, log.status]));
            }

            // the same picture sent twice while the store is down
            if (i % 5 === 0) {
                fresh();
                const set = store.set; store.set = async () => { throw new Error("down"); }; console.error = () => {};
                const body = { habboName: "Racer", dataUrl: url(jpeg()), clientRef: "race" };
                const r = await Promise.all([call(E, "POST", {}, body, w), call(E, "POST", {}, body, w)]);
                store.set = set; console.error = said;
                assert.ok(r.every(x => x.status === 503) && !S("event_entries").length, "told it was saved: " + r.map(x => x.status));
            }
        }
        return `${RUNS} runs; a place and a win at once refused ${refused} times; eight at once on one connection: fewer than five kept in ${short} of ${bursts}`;
    });

    // ---- the counts
    console.log("\nFinds with no limit (collection, filter fields: times):");
    Object.entries(stats.unbounded).sort((a, b) => b[1] - a[1]).forEach(([k, n]) => console.log(`  ${k}: ${n}`));
    // Every send read the whole archive of events (item 15); now only those that could be running, with a limit.
    assert.ok(!Object.keys(stats.unbounded).some(k => /^events \[\]$|^events \["\$or"\]$/.test(k)), "no read of every event");
    console.log("\nResponse sizes:");
    Object.entries(sizes).forEach(([k, s]) => console.log(`  ${k}: ${s.n} calls, largest ${(s.max / 1024).toFixed(1)} KB, mean ${(s.total / s.n / 1024).toFixed(2)} KB`));
    console.log("\nevent stress: all passed");
})().catch(e => { console.error(e); process.exit(1); });
