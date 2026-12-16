/* Image Hosting (hosted-images.js) and upload.js's keys, offline (16 Dec 2026,
   the bug scan's items 13 and 14): the real functions on an in-memory
   database and picture store. Never touches the live ones: the database and
   Blobs variables are deleted before anything is required, and _db, _images
   and _auth are replaced outright.
     node tools/test-hosted-images.js */
"use strict";
const assert = require("assert");
const path = require("path");
const Module = require("module");
process.env.SESSION_SECRET = process.env.SESSION_SECRET || "test-only";
for (const k of Object.keys(process.env)) if (/MONGO|BLOBS/i.test(k)) delete process.env[k];
delete process.env.NETLIFY_DEV;

// ------------------------------------------------------- the stand-in database

const rows = {}, uniques = {};
const S = name => (rows[name] = rows[name] || []);
const get = (d, k) => k.split(".").reduce((o, p) => (o == null ? undefined : o[p]), d);
function put(d, k, v, drop) {
    const parts = k.split("."), last = parts.pop();
    const o = parts.reduce((x, p) => (x[p] = x[p] || {}), d);
    if (drop) delete o[last]; else o[last] = v;
}
const test = (v, c) => {
    if (c instanceof RegExp) return c.test(v || "");
    if (c && typeof c === "object" && !Array.isArray(c)) {
        return Object.entries(c).every(([op, x]) => {
            if (op === "$lt") return v !== undefined && v < x;
            if (op === "$gt") return v !== undefined && v > x;
            if (op === "$regex") return new RegExp(x).test(v || "");
            if (op === "$ne") return v !== x;
            throw new Error("the stand-in has no " + op);
        });
    }
    return v === c;
};
const matches = (d, q) => Object.entries(q || {}).every(([k, v]) => (k === "$or" ? v.some(x => matches(d, x)) : test(get(d, k), v)));
const clone = x => JSON.parse(JSON.stringify(x));
const tick = () => new Promise(r => setImmediate(r));
const dup = () => { const e = new Error("E11000"); e.code = 11000; return e; };
const clash = (name, d) => (uniques[name] || []).some(f => S(name).some(x => x !== d && get(x, f) !== undefined && get(x, f) === get(d, f)));
let finds = [];
function coll(name) {
    return {
        collectionName: name,
        find(q, o = {}) {
            let sort = null, lim = 0;
            const api = {
                sort(s) { sort = s; return api; }, limit(n) { lim = n; return api; },
                async toArray() {
                    await tick();
                    finds.push({ name, q, lim });
                    const r = S(name).filter(d => matches(d, q));
                    if (sort) r.sort((a, b) => { for (const [k, dir] of Object.entries(sort)) { const x = get(a, k), y = get(b, k); if (x !== y) return (x > y ? 1 : -1) * dir; } return 0; });
                    return r.slice(0, lim || undefined).map(d => { const c = clone(d); if (o.projection && o.projection._id === 0) delete c._id; return c; });
                }
            };
            return api;
        },
        async findOne(q) { await tick(); const d = S(name).find(x => matches(x, q)); return d ? clone(d) : null; },
        async countDocuments(q, o = {}) { await tick(); const n = S(name).filter(d => matches(d, q)).length; return o.limit ? Math.min(n, o.limit) : n; },
        async insertOne(d) { await tick(); const c = { _id: Math.random(), ...clone(d) }; if (clash(name, c)) throw dup(); S(name).push(c); return { insertedId: c._id }; },
        async updateOne(f, u, o = {}) {
            await tick();
            let d = S(name).find(x => matches(x, f));
            if (!d) {
                if (!o.upsert) return { matchedCount: 0 };
                d = {};
                Object.entries(f).forEach(([k, v]) => { if (typeof v !== "object") put(d, k, v); });
                Object.entries(u.$setOnInsert || {}).forEach(([k, v]) => put(d, k, v));
                if (clash(name, d)) throw dup();
                S(name).push(d);
            }
            Object.entries(u.$set || {}).forEach(([k, v]) => put(d, k, v));
            Object.keys(u.$unset || {}).forEach(k => put(d, k, 0, true));
            return { matchedCount: 1 };
        },
        async deleteOne(q) { await tick(); const i = S(name).findIndex(d => matches(d, q)); if (i >= 0) S(name).splice(i, 1); return { deletedCount: i >= 0 ? 1 : 0 }; },
        async createIndex(spec, opts = {}) { if (opts.unique) { const l = (uniques[name] = uniques[name] || []); Object.keys(spec).forEach(f => { if (!l.includes(f)) l.push(f); }); } }
    };
}
const db = { collection: coll };
const blobs = new Map();
let storeFails = null;
const store = {
    async set(k, v, o) { await tick(); if (storeFails && storeFails(k)) throw new Error("store down"); blobs.set(k, { data: Buffer.from(v), metadata: (o && o.metadata) || {} }); },
    async getWithMetadata(k) { await tick(); return blobs.get(k) || null; },
    async delete(k) { await tick(); blobs.delete(k); }
};
const isAdmin = e => e.headers["x-admin-token"] === "admin";
const fakes = {
    "./_db": { getDb: async () => db, ensureUniqueIndex: async (c, f) => c.createIndex({ [f]: 1 }, { unique: true }), ensureIndex: async () => {} },
    "./_images": { imagesStore: () => store },
    "./_auth": {
        hasAccount: async e => isAdmin(e), canWrite: async e => isAdmin(e), isAuthorized: isAdmin,
        refuseWrite: async () => ({ statusCode: 403, headers: {}, body: "{}" }), usernameFromToken: () => "tester",
        UNAUTHORIZED: { statusCode: 401, headers: {}, body: "{}" }, AUTH_UNAVAILABLE: { statusCode: 503, headers: {}, body: "{}" }, isAuthUnavailable: () => false
    },
    "./_errors": { withErrorReporting: (n, f) => f }
};
const load0 = Module._load;
Module._load = function (req, parent, ...r) { if (fakes[req] && parent && /netlify[\\/]functions/.test(parent.filename)) return fakes[req]; return load0.call(this, req, parent, ...r); };
const fn = name => require(path.join(__dirname, "..", "netlify", "functions", name + ".js"));

async function call(name, method, qs, body, admin = true) {
    const headers = { host: "x.test" };
    if (admin) headers["x-admin-token"] = "admin";
    const r = await fn(name).handler({ httpMethod: method, headers, queryStringParameters: qs || {}, body: body === undefined ? undefined : JSON.stringify(body), path: "" });
    let parsed; try { parsed = JSON.parse(r.body); } catch (e) { parsed = r.body; }
    return { status: r.statusCode, body: parsed };
}

// ------------------------------------------------------- pictures

const seg = (m, body) => { const h = Buffer.from([0xff, m, 0, 0]); h.writeUInt16BE(body.length + 2, 2); return Buffer.concat([h, body]); };
const exif = turn => seg(0xe1, Buffer.concat([Buffer.from("Exif\0\0II*\0", "latin1"), Buffer.from([8, 0, 0, 0, 1, 0, 0x12, 1, 3, 0, 1, 0, 0, 0, turn, 0, 0, 0, 0, 0, 0, 0]), Buffer.from("SECRETGPS")]));
const jpeg = (turn = 1) => Buffer.concat([Buffer.from([0xff, 0xd8]), seg(0xe0, Buffer.from("JFIF\0\x01\x01\0\0\x01\0\x01\0\0", "latin1")), exif(turn), seg(0xfe, Buffer.from("SECRETGPS")), seg(0xdb, Buffer.alloc(65)), Buffer.from([0xff, 0xda]), Buffer.from("pixels"), Buffer.from([0xff, 0xd9])]);
const chunk = (t, b) => { const h = Buffer.alloc(8); h.writeUInt32BE(b.length); h.write(t, 4, "latin1"); return Buffer.concat([h, b, Buffer.alloc(4)]); };
const png = () => Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", Buffer.alloc(13)), chunk("tEXt", Buffer.from("SECRETGPS")), chunk("eXIf", Buffer.from("SECRETGPS")), chunk("IDAT", Buffer.from("pixels")), chunk("IEND", Buffer.alloc(0))]);
const wchunk = (t, b) => { const h = Buffer.alloc(8); h.write(t, 0, "latin1"); h.writeUInt32LE(b.length, 4); return Buffer.concat([h, b, b.length & 1 ? Buffer.alloc(1) : Buffer.alloc(0)]); };
const webp = () => {
    const body = Buffer.concat([wchunk("VP8X", Buffer.from([0x0c, 0, 0, 0, 9, 0, 0, 9, 0, 0])), wchunk("VP8 ", Buffer.from("pixels!")), wchunk("EXIF", Buffer.from("SECRETGPS")), wchunk("XMP ", Buffer.from("SECRETGPS!"))]);
    const head = Buffer.alloc(12); head.write("RIFF", 0, "latin1"); head.writeUInt32LE(body.length + 4, 4); head.write("WEBP", 8, "latin1");
    return Buffer.concat([head, body]);
};
const url = (b, t = "image/jpeg") => `data:${t};base64,${b.toString("base64")}`;
const has = (k, s) => blobs.get(k).data.includes(Buffer.from(s));

(async () => {
    const IH = "hosted-images";
    let r;

    // ---- 13. upload.js: the same file name in the same millisecond
    {
        const out = await Promise.all(Array.from({ length: 100 }, () => call("upload", "POST", {}, { prefix: "the-maze", filename: "screenshot.png", dataUrl: url(png(), "image/png") })));
        assert.ok(out.every(x => x.status === 201));
        const keys = new Set(out.map(x => x.body.key));
        assert.strictEqual(keys.size, 100, "100 uploads, 100 keys");
        assert.strictEqual([...blobs.keys()].filter(k => k.startsWith("rooms/")).length, 100, "none overwritten");
        assert.ok([...keys].every(k => /^rooms\/the-maze\/\d{13}-screenshot-png-[0-9a-f]{6}\.png$/.test(k)), [...keys][0]);
        const isSafeKey = require(path.join(__dirname, "..", "netlify", "functions", "_keys.js")).isSafeKey;
        assert.ok([...keys].every(isSafeKey));
        console.log("ok  13: 100 same-name uploads at once kept 100 distinct pictures");
    }

    // ---- 14. location notes are cut out
    assert.strictEqual((await call(IH, "POST", {}, { folder: "xmas/day-1" })).status, 201);
    r = await call(IH, "POST", {}, { path: "xmas", name: "photo", dataUrl: url(jpeg(6)) });
    assert.strictEqual(r.status, 201, JSON.stringify(r.body));
    assert.ok(!has("hosted/xmas/photo.jpg", "SECRETGPS"), "JPEG Exif/GPS and comment gone");
    assert.strictEqual(blobs.get("hosted/xmas/photo.jpg").data.indexOf(Buffer.from([0x01, 0x12])) > 0, true, "the way up kept");
    assert.strictEqual(r.body.bytes, blobs.get("hosted/xmas/photo.jpg").data.length, "bytes are the stored file's");
    r = await call(IH, "POST", {}, { path: "xmas", name: "shot", dataUrl: url(png(), "image/png") });
    assert.strictEqual(r.status, 201);
    assert.ok(!has("hosted/xmas/shot.png", "SECRETGPS"), "PNG text and eXIf gone");
    r = await call(IH, "POST", {}, { path: "xmas", name: "web", dataUrl: url(webp(), "image/webp") });
    assert.strictEqual(r.status, 201);
    const w = blobs.get("hosted/xmas/web.webp").data;
    assert.ok(!w.includes(Buffer.from("SECRETGPS")), "WebP EXIF and XMP gone");
    assert.strictEqual(w.readUInt32LE(4), w.length - 8, "RIFF size right");
    assert.strictEqual(w[20] & 0x0c, 0, "VP8X flags cleared");
    assert.ok(w.includes(Buffer.from("pixels!")), "picture kept");
    r = await call(IH, "POST", {}, { path: "xmas", name: "broken", dataUrl: url(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0xff, 0xff])) });
    assert.strictEqual(r.status, 400, "a JPEG that can't be read is refused");
    console.log("ok  14: Exif/GPS stripped from JPEG, PNG and WebP; unreadable refused");

    // ---- 14. small copies
    r = await call(IH, "POST", {}, { path: "xmas", name: "with-small", dataUrl: url(jpeg()), small: url(jpeg(3)) });
    assert.strictEqual(r.status, 201);
    assert.ok(/^\/\.netlify\/functions\/image\?key=hosted\/\.small\/xmas\/with-small-[0-9a-f]{8}\.jpg$/.test(r.body.thumb), r.body.thumb);
    assert.ok(!("thumbKey" in r.body), "the store key isn't sent back");
    const thumbKey = r.body.thumb.split("key=")[1];
    assert.ok(blobs.has(thumbKey) && !has(thumbKey, "SECRETGPS"), "small copy stored and stripped");
    for (const [why, small] of [["too big", url(Buffer.concat([jpeg(), Buffer.alloc(130 * 1024)]))], ["not a picture", url(Buffer.from("<svg/>"))], ["a GIF", url(Buffer.from("GIF89a-------"), "image/gif")], ["an object", { x: 1 }]]) {
        r = await call(IH, "POST", {}, { path: "xmas", name: "no-small-" + why.replace(/\W+/g, "-"), dataUrl: url(jpeg()), small });
        assert.strictEqual(r.status, 201, why);
        assert.ok(!r.body.thumb, why + ": stored without a small copy");
    }
    storeFails = k => k.includes("/.small/");
    r = await call(IH, "POST", {}, { path: "xmas", name: "small-fails", dataUrl: url(jpeg()), small: url(jpeg()) });
    storeFails = null;
    assert.strictEqual(r.status, 201, "a small copy that can't be stored doesn't stop the picture");
    assert.ok(!r.body.thumb && !S("hosted_images").find(x => x.name === "small-fails").thumb, "and isn't listed");
    // Deleting takes the small copy too.
    assert.strictEqual((await call(IH, "DELETE", { file: "xmas/with-small.jpg" })).status, 200);
    assert.ok(!blobs.has(thumbKey) && !blobs.has("hosted/xmas/with-small.jpg"), "both gone");
    console.log("ok  14: small copies stored, optional, and deleted with the picture");

    // ---- 14. one folder at a time, a page at a time
    const N = 450;
    const sent = [];
    for (let k = 0; k < N; k += 50) {
        const out = await Promise.all(Array.from({ length: Math.min(50, N - k) }, (_, j) => call(IH, "POST", {}, { path: "xmas/day-1", name: `p-${k + j}`, dataUrl: url(png(), "image/png") })));
        assert.ok(out.every(x => x.status === 201));
        out.forEach(x => sent.push(x.body.file));
    }
    // Some in the same millisecond for sure, to test the tie-break.
    S("hosted_images").filter(x => x.folder === "xmas/day-1").slice(100, 300).forEach(x => { x.createdAt = "2026-12-16T10:00:00.000Z"; });
    finds = [];
    r = await call(IH, "GET", { full: "1", path: "" });
    assert.strictEqual(r.status, 200);
    assert.deepStrictEqual(r.body.folders, ["xmas", "xmas/day-1"]);
    assert.deepStrictEqual(r.body.counts, { xmas: S("hosted_images").filter(x => x.folder === "xmas").length + N + 1 }, "pictures under it and its subfolder");
    assert.strictEqual(r.body.images.length, 0); assert.strictEqual(r.body.more, false);
    assert.ok(finds.every(f => f.lim > 0), "every read bounded");
    const seen = [];
    let q = { full: "1", path: "xmas/day-1" }, pages = 0;
    for (;;) {
        r = await call(IH, "GET", q);
        assert.strictEqual(r.status, 200, JSON.stringify(r.body));
        assert.ok(r.body.images.length <= 200);
        assert.ok(r.body.images.every(i => i.folder === "xmas/day-1"));
        seen.push(...r.body.images.map(i => i.file)); pages++;
        if (!r.body.more) break;
        const last = r.body.images[r.body.images.length - 1];
        q = { full: "1", path: "xmas/day-1", before: last.createdAt, file: last.file };
    }
    assert.strictEqual(pages, 3);
    assert.strictEqual(seen.length, N, "every picture once");
    assert.strictEqual(new Set(seen).size, N, "none twice");
    assert.deepStrictEqual(new Set(seen), new Set(sent));
    r = await call(IH, "GET", { full: "1", path: "xmas" });
    assert.deepStrictEqual(r.body.counts, { "xmas/day-1": N });
    assert.ok(r.body.images.every(i => i.folder === "xmas"));
    assert.strictEqual((await call(IH, "GET", { full: "1", path: "nope" })).status, 404, "a folder that's gone");
    assert.strictEqual((await call(IH, "GET", { full: "1", path: "../tips" })).status, 400);
    assert.strictEqual((await call(IH, "GET", { full: "1", path: "xmas", before: "yesterday" })).status, 400);
    assert.strictEqual((await call(IH, "GET", { full: "1", path: "xmas" }, undefined, false)).status, 401);
    // The page from before paging still gets everything, and says when it's cut.
    r = await call(IH, "GET", { full: "1" });
    assert.strictEqual(r.body.images.length, S("hosted_images").length);
    assert.ok(!r.body.cut);
    console.log(`ok  14: ${N} pictures in a folder came in ${pages} pages, none missed or doubled; subfolder counts right`);

    // ---- a shared folder's page (17 Dec 2026)
    {
        const pub = q => call(IH, "GET", q, undefined, false);
        assert.strictEqual((await pub({ shared: "xmas/day-1" })).status, 404, "not shared yet");
        assert.strictEqual((await call(IH, "POST", {}, { share: "xmas/day-1", on: true }, false)).status, 401, "sharing needs an account");
        r = await call(IH, "POST", {}, { share: "xmas/day-1", on: true });
        assert.strictEqual(r.status, 200); assert.strictEqual(r.body.url, "/f/xmas/day-1");
        assert.strictEqual((await call(IH, "POST", {}, { share: "nope", on: true })).status, 404, "a folder that isn't there");
        assert.strictEqual((await call(IH, "POST", {}, { share: "", on: true })).status, 400, "the top can't be");
        r = await pub({ shared: "xmas/day-1" });
        assert.strictEqual(r.status, 200);
        assert.strictEqual(r.body.images.length, N, "every picture");
        assert.ok(r.body.images.every(i => /^\/i\/xmas\/day-1\/p-\d+\.png$/.test(i.url) && Object.keys(i).every(k => ["url", "name", "thumb"].includes(k))), "addresses only, nobody's name");
        assert.strictEqual((await pub({ shared: "xmas" })).status, 404, "its parent isn't shared with it");
        r = await call(IH, "GET", { full: "1", path: "xmas" });
        assert.deepStrictEqual(r.body.shared, ["xmas/day-1"], "the Warren knows which are shared");
        await call(IH, "POST", {}, { share: "xmas/day-1", on: false });
        assert.strictEqual((await pub({ shared: "xmas/day-1" })).status, 404, "unshared");
        assert.strictEqual((await pub({ shared: "../tips" })).status, 404);
        console.log(`ok  share: a shared folder lists its ${N} pictures to anyone; unshared, parent and odd paths 404`);
    }

    // ---- folder delete still refuses a full one
    assert.strictEqual((await call(IH, "DELETE", { folder: "xmas/day-1" })).status, 409);
    console.log("all hosted-images tests passed");
})().catch(e => { console.error(e); process.exit(1); });
