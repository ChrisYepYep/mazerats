/* Adding and amending product codes on /ecshop (ecshop-codes.js), offline: the
   real functions and the real sign-in checks on an in-memory database and
   store. Never touches the live ones.
     node tools/test-ecshop-codes.js            the checks
     node tools/test-ecshop-codes.js --serve list.json
         /ecshop and /warren on :4123 over the same stand-ins, for looking at
         (list.json: a copy of what ecshop-data answers); the Warren's session
         token is printed. */
"use strict";
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const Module = require("module");
for (const k of Object.keys(process.env)) if (/MONGO|BLOBS/i.test(k)) delete process.env[k];
process.env.SESSION_SECRET = "test-only-secret-for-ecshop-codes";

const rows = {}, uniques = {};
const S = n => (rows[n] = rows[n] || []);
const val = v => (v instanceof Date ? v.getTime() : v);
const test = (v, c) => (c && typeof c === "object" && !(c instanceof Date) && Object.keys(c).some(k => k[0] === "$")
    ? Object.entries(c).every(([op, x]) => op === "$ne" ? v !== x : op === "$gt" ? v > x : op === "$gte" ? v >= x : op === "$lt" ? v < x : op === "$in" ? x.includes(v) : op === "$exists" ? (v !== undefined) === x : true)
    : val(v) === val(c));
const matches = (d, q) => Object.entries(q || {}).every(([k, v]) => (k === "$or" ? v.some(x => matches(d, x)) : test(d[k], v)));
const dup = () => Object.assign(new Error("E11000"), { code: 11000 });
const clash = (n, d) => ["_id", ...(uniques[n] || [])].some(f => S(n).some(x => x !== d && x[f] !== undefined && x[f] === d[f]));
const tick = () => new Promise(r => setImmediate(r));
let dbDown = false;
function coll(n) {
    const upd = (f, u, o = {}) => {
        let d = S(n).find(x => matches(x, f)), fresh = false;
        if (!d) { if (!o.upsert) return null; d = { ...f, ...u.$setOnInsert }; fresh = true; }
        const next = { ...d, ...u.$set };
        for (const [k, v] of Object.entries(u.$inc || {})) next[k] = (next[k] || 0) + v;
        if (S(n).some(x => x !== d && (x._id === next._id || (uniques[n] || []).some(f2 => next[f2] !== undefined && x[f2] === next[f2])))) throw dup();
        Object.assign(d, next);
        if (fresh) S(n).push(d);
        return { ...d };
    };
    return {
        collectionName: n,
        find(q) {
            let r = S(n).filter(d => matches(d, q));
            const api = {
                sort(s) { const [[k, dir]] = Object.entries(s); r = r.slice().sort((a, b) => (val(a[k]) > val(b[k]) ? 1 : val(a[k]) < val(b[k]) ? -1 : 0) * dir); return api; },
                limit(x) { r = r.slice(0, x); return api; }, skip() { return api; }, project() { return api; },
                async toArray() { await tick(); return r.map(d => ({ ...d })); }
            };
            return api;
        },
        async findOne(q) { await tick(); const d = S(n).find(x => matches(x, q)); return d ? { ...d } : null; },
        async countDocuments(q) { await tick(); return S(n).filter(d => matches(d, q)).length; },
        async insertOne(d) { await tick(); d = { _id: Math.random(), ...d }; if (clash(n, d)) throw dup(); S(n).push(d); return { insertedId: d._id }; },
        async updateOne(f, u, o) { await tick(); return { matchedCount: upd(f, u, o) ? 1 : 0 }; },
        async findOneAndUpdate(f, u, o) { await tick(); return upd(f, u, o); },
        async findOneAndDelete(q) { await tick(); const i = S(n).findIndex(d => matches(d, q)); return i < 0 ? null : S(n).splice(i, 1)[0]; },
        async deleteOne(q) { await tick(); const i = S(n).findIndex(d => matches(d, q)); if (i >= 0) S(n).splice(i, 1); return { deletedCount: i >= 0 ? 1 : 0 }; },
        aggregate() { return { toArray: async () => [] }; },
        async createIndex(s, o = {}) { if (o.unique) uniques[n] = [...new Set([...(uniques[n] || []), ...Object.keys(s)])]; }
    };
}
const db = { collection: coll, command: async () => ({}) };
const blobs = new Map();
const store = {
    async get(k) { await tick(); const v = blobs.get(k); return v ? JSON.parse(v) : null; },
    async setJSON(k, v) { await tick(); blobs.set(k, JSON.stringify(v)); }
};
const load0 = Module._load;
Module._load = function (req, parent, ...r) {
    if (parent && /netlify[\\/]functions/.test(parent.filename)) {
        if (req === "./_db" || req === "./_db.js") return { getDb: async () => { if (dbDown) throw new Error("down"); return db; }, ensureTtlIndex: async () => {}, ensureUniqueIndex: async () => {}, ensureIndex: async () => {} };
        if (/^\.\/_blobs(\.js)?$/.test(req)) return { ...load0.call(this, req, parent, ...r), blobStore: () => store };
        if (/^\.\/_errors(\.js)?$/.test(req)) return { withErrorReporting: (n, f) => f };
    }
    return load0.call(this, req, parent, ...r);
};
// Habbo's published codes, without asking Habbo.
const PRODUCTS = ["a2 heart", "ff_c25_heart5", "poster 51", "poster 52", "new_code", "spare_code"].map(code => ({ code, name: code, description: "" }));
for (let i = 0; i < 5000; i++) PRODUCTS.push({ code: "filler_" + i });
let productsDown = false;
const fetch0 = global.fetch;
global.fetch = async (u, o) => {
    if (/productdata/.test(u)) { if (productsDown) throw new Error("down"); return { ok: true, status: 200, json: async () => ({ productdata: { product: PRODUCTS } }) }; }
    throw new Error("no network here: " + u);
};
const fnDir = path.join(__dirname, "..", "netlify", "functions");
const { signAdminToken } = require(path.join(fnDir, "_auth.js"));
rows.admins = [{ username: "ChrisYepYep", role: "owner" }, { username: "helper", role: "admin" }, { username: "looker", role: "viewer" }];
const codes = require(path.join(fnDir, "ecshop-codes.js")).handler;
const dataFn = require(path.join(fnDir, "ecshop-data.js")).handler;
const token = u => signAdminToken(u);
const ask = async (method, body, who, ip = "1.2.3.4") => {
    const r = await codes({ httpMethod: method, path: "/.netlify/functions/ecshop-codes", headers: { "x-nf-client-connection-ip": ip, ...(who ? { "x-admin-token": token(who) } : {}) }, body: body && JSON.stringify(body) });
    return { status: r.statusCode, ...JSON.parse(r.body) };
};
const list = async () => JSON.parse((await dataFn({ httpMethod: "GET", headers: {}, queryStringParameters: {} })).body);
const item = async c => (await list()).items.find(i => i.c === c);

async function checks() {
    const base = { v: 1, checkedAt: Date.now(), builtAt: 1, trackingSince: 1, sources: { products: "ok" }, changes: [], firstSeen: {}, originsNamed: {} };
    blobs.set("catalogue.json", JSON.stringify({ ...base, items: [
        { c: "heart", n: "Giant Heart", pc: "a2 heart" }, { c: "heart5", n: "Blue", pc: "ff_c25_heart5" },
        { c: "poster_51", n: "Hoop", pm: ["poster 51", "poster 52"] }, { c: "tree", n: "Tree" }, { c: "bush", n: "Bush" }] }));
    const PW = "correct horse", P = { password: PW, name: "Tester" };

    assert.equal((await ask("POST", { action: "check", ...P })).status, 409, "off until a password is set");
    for (const who of [null, "looker", "helper"]) assert.ok([401, 403].includes((await ask("POST", { action: "set-password", password: PW }, who)).status), "only an owner sets it");
    assert.equal((await ask("POST", { action: "set-password", password: "short" }, "ChrisYepYep")).status, 400);
    assert.equal((await ask("POST", { action: "set-password", password: PW }, "ChrisYepYep")).set, true);
    assert.ok(!JSON.stringify(rows).includes(PW), "the password is stored nowhere as typed");

    assert.equal((await ask("POST", { action: "check", ...P })).ok, true);
    assert.equal((await ask("POST", { action: "check", password: PW, name: " " })).status, 400, "a name is needed");
    assert.equal((await ask("POST", { action: "save", name: "x", password: "nope", c: "tree", code: "new_code", was: "" })).status, 403);
    assert.equal((await item("tree")).pc, undefined, "a wrong password changes nothing");

    let r = await ask("POST", { action: "save", ...P, c: "tree", code: " new_code ", was: "" });
    assert.ok(r.saved); assert.deepEqual(r.codes.find(x => x[0] === "tree"), ["tree", "new_code", 1]);
    const t = await item("tree"); assert.equal(t.pc, "new_code"); assert.equal(t.pe, 1);
    assert.equal((await list()).autoCodes, undefined, "bookkeeping isn't sent out");

    r = await ask("POST", { action: "save", ...P, c: "bush", code: "New_Code", was: "" });
    assert.ok(!r.saved, "an unpublished code asks first"); assert.match(r.confirm, /spells it “new_code”/);
    r = await ask("POST", { action: "save", ...P, c: "bush", code: "staff_only_code", was: "" });
    assert.ok(!r.saved); assert.match(r.confirm, /leaves some codes out/);
    assert.equal((await ask("POST", { action: "save", ...P, c: "bush", code: "new_code", was: "" })).status, 409, "a hand-made code isn't shared");
    for (const bad of ["", "a,5", "a\"b", "x".repeat(81), "<b>"]) assert.equal((await ask("POST", { action: "save", ...P, c: "bush", code: bad, was: "" })).status, 400, bad);
    assert.equal((await ask("POST", { action: "save", ...P, c: "ghost", code: "spare_code", was: "" })).status, 404);

    // Taking a matched code from another furni.
    r = await ask("POST", { action: "save", ...P, c: "heart5", code: "a2 heart", was: "ff_c25_heart5" });
    assert.match(r.confirm, /Giant Heart/); assert.equal((await item("heart")).pc, "a2 heart");
    r = await ask("POST", { action: "save", ...P, c: "heart5", code: "a2 heart", was: "ff_c25_heart5", sure: true });
    assert.ok(r.saved); assert.equal((await item("heart")).pc, undefined);
    assert.equal((await ask("POST", { action: "save", ...P, c: "heart5", code: "spare_code", was: "ff_c25_heart5" })).status, 409, "a stale page can't overwrite");
    await ask("POST", { action: "save", ...P, c: "bush", code: "poster 51", was: "" });
    assert.deepEqual((await item("poster_51")).pm, ["poster 52"]);

    // Put back.
    assert.equal((await ask("POST", { action: "put-back", id: "heart5" })).status, 401);
    assert.equal((await ask("POST", { action: "put-back", id: "heart5" }, "looker")).status, 403);
    assert.ok((await ask("POST", { action: "put-back", id: "heart5" }, "helper")).edits);
    assert.equal((await item("heart5")).pc, "ff_c25_heart5"); assert.equal((await item("heart")).pc, "a2 heart");

    // The record.
    const w = await ask("GET", null, "helper");
    assert.deepEqual(w.log.map(x => x.type), ["put-back", "add", "amend", "add", "wrong-password", "set-password"]);
    assert.equal(w.log[2].from, "ff_c25_heart5"); assert.equal(w.log[2].to, "a2 heart"); assert.equal(w.log[2].by, "Tester"); assert.equal(w.log[2].took, "heart");
    assert.equal(w.owner, false); assert.equal(w.edits.length, 2);
    assert.ok(!JSON.stringify(w).includes("$2"), "the hash isn't sent out");
    assert.equal((await ask("GET")).status, 401); assert.equal((await ask("GET", null, "looker")).status, 403);

    const older = await codes({ httpMethod: "GET", headers: { "x-admin-token": token("helper") }, queryStringParameters: { before: w.log[2].at } });
    assert.deepEqual(JSON.parse(older.body).log.map(x => x.type), ["add", "wrong-password", "set-password"]);

    // Guessing, twenty at once.
    const many = await Promise.all(Array.from({ length: 20 }, () => ask("POST", { action: "check", name: "x", password: "guess" }, null, "9.9.9.9")));
    assert.equal(many.filter(x => x.status === 403).length, 8); assert.equal(many.filter(x => x.status === 429).length, 12);
    assert.equal((await ask("POST", { action: "check", ...P }, null, "9.9.9.9")).status, 429, "the right one waits too");
    assert.equal((await ask("POST", { action: "check", ...P })).ok, true, "nobody else is held up");
    for (let i = 0; i < 12; i++) assert.equal((await ask("POST", { action: "check", ...P }, null, "5.5.5.5")).ok, true, "right ones aren't counted");

    // The hourly build keeps them, with the database up or down.
    const { applyEdits, editsOn } = require(path.join(fnDir, "_ecshop-edits.js"));
    const kept = JSON.parse(blobs.get("catalogue.json"));
    assert.deepEqual([...editsOn(kept)].sort(), [["bush", "poster 51"], ["tree", "new_code"]]);
    const fresh = kept.items.map(({ pc, pm, pe, ...i }) => i);
    applyEdits(fresh, kept.autoCodes, editsOn(kept));
    assert.deepEqual(fresh.map(i => [i.c, i.pc, i.pm, i.pe]), kept.items.map(i => [i.c, i.pc, i.pm, i.pe]));

    /* Two saves at once: the first one's write of the list held back until the
       second has saved and written. Both codes must be on the list after. */
    const put0 = store.setJSON;
    let held = null, free;
    store.setJSON = async (k, v) => {
        if (k === "catalogue.json" && !held) { held = new Promise(r => { free = r; }); await held; }
        return put0(k, v);
    };
    const first = ask("POST", { action: "save", ...P, c: "heart", code: "spare_code", was: "a2 heart" });
    while (!held) await tick();
    r = await ask("POST", { action: "save", ...P, c: "bush", code: "filler_3", was: "poster 51" });
    assert.ok(r.saved); free(); assert.ok((await first).saved);
    store.setJSON = put0;
    assert.equal((await item("heart")).pc, "spare_code"); assert.equal((await item("bush")).pc, "filler_3", "the slower save doesn't undo the other");

    // Two codes for one furni at once: one is kept, the other is told.
    const both = await Promise.all(["filler_1", "filler_2"].map(code => ask("POST", { action: "save", ...P, c: "tree", code, was: "new_code" })));
    assert.deepEqual(both.map(x => x.status).sort(), [200, 409]);

    // Sent again after its answer was lost: told it went in, not that somebody else changed it.
    const now = (await item("tree")).pc;
    assert.match((await ask("POST", { action: "save", ...P, c: "tree", code: now, was: "new_code" })).error, /already its product code/);

    // A code held by a furni that has left the list moves, once asked.
    await db.collection("ecshop_code_edits").insertOne({ _id: "left_the_list", code: "filler_5", at: new Date(), by: "Tester" });
    r = await ask("POST", { action: "save", ...P, c: "heart5", code: "filler_5", was: "ff_c25_heart5" });
    assert.ok(!r.saved); assert.match(r.confirm, /left_the_list, which isn't on Habbo's list/);
    r = await ask("POST", { action: "save", ...P, c: "heart5", code: "filler_5", was: "ff_c25_heart5", sure: true });
    assert.ok(r.saved); assert.equal((await item("heart5")).pc, "filler_5");
    assert.equal(await db.collection("ecshop_code_edits").findOne({ _id: "left_the_list" }), null);
    assert.equal((await ask("GET", null, "helper")).log[0].took, "left_the_list");
    // And stays where it was when the save then fails.
    const col0 = db.collection("ecshop_code_edits").constructor && rows.ecshop_code_edits;
    col0.push({ _id: "also_left", code: "filler_6" });
    const lost = await Promise.all(["filler_6", "filler_7"].map(code => ask("POST", { action: "save", ...P, c: "heart5", code, was: "filler_5", sure: true })));
    assert.deepEqual(lost.map(x => x.status).sort(), [200, 409]);
    assert.equal(rows.ecshop_code_edits.filter(x => x.code === "filler_6").length, 1, "the code is held once, by one or the other");
    await ask("POST", { action: "put-back", id: "heart5" }, "helper");

    // The record of a put back says none when the matched code has gone to another furni.
    assert.ok((await ask("POST", { action: "save", ...P, c: "heart5", code: "a2 heart", was: "ff_c25_heart5" })).saved);
    await new Promise(res => setTimeout(res, 5));      // the record is newest first, by the millisecond
    await ask("POST", { action: "put-back", id: "heart" }, "helper");
    assert.equal((await item("heart")).pc, undefined);
    assert.equal((await ask("GET", null, "helper")).log[0].to, "");

    // One saved while the hourly build is writing its list.
    const fetch1 = global.fetch;
    global.fetch = async (u, o) => (/external_texts/.test(u) ? { ok: true, status: 200, text: async () => "furni_tree_name=Tree\nfurni_bush_name=Bush\n" + Array.from({ length: 600 }, (_, i) => `furni_x${i}_name=X${i}`).join("\n") } : fetch1(u, o));
    let once = 0;
    store.setJSON = async (k, v) => {
        if (k === "catalogue.json" && !once++) await db.collection("ecshop_code_edits").updateOne({ _id: "bush" }, { $set: { code: "filler_4" } });
        return put0(k, v);
    };
    const built = await require(path.join(fnDir, "_ecshop.js")).refresh();
    store.setJSON = put0; global.fetch = fetch1;
    assert.equal(built.items.find(i => i.c === "bush").pc, "filler_4"); assert.equal((await item("bush")).pc, "filler_4", "the build doesn't leave it out");

    assert.equal((await ask("POST", { action: "remove-password" }, "helper")).status, 403);
    assert.equal((await ask("POST", { action: "remove-password" }, "ChrisYepYep")).set, false);
    assert.equal((await ask("POST", { action: "check", ...P })).status, 409);
    dbDown = true; assert.equal((await ask("POST", { action: "check", ...P })).status, 503); dbDown = false;
    console.log("all ecshop-codes checks passed");
}

function serve(file) {
    const d = JSON.parse(fs.readFileSync(file, "utf8"));
    blobs.set("catalogue.json", JSON.stringify({ ...d, checkedAt: Date.now(), firstSeen: {}, originsNamed: {} }));
    for (const it of d.items) if (it.pc) PRODUCTS.push({ code: it.pc });
    const root = path.join(__dirname, "..");
    const types = { html: "text/html", js: "text/javascript", css: "text/css", png: "image/png", svg: "image/svg+xml", woff2: "font/woff2", json: "application/json" };
    require("http").createServer(async (req, res) => {
        const u = new URL(req.url, "http://x");
        const m = u.pathname.match(/^\/\.netlify\/functions\/([\w-]+)$/);
        if (m) {
            let body = ""; for await (const c of req) body += c;
            try {
                const r = await require(path.join(fnDir, m[1] + ".js")).handler({ httpMethod: req.method, headers: { ...req.headers, "x-nf-client-connection-ip": "1.2.3.4" }, queryStringParameters: Object.fromEntries(u.searchParams), body, path: u.pathname });
                res.writeHead(r.statusCode, r.headers || {}); res.end(r.isBase64Encoded ? Buffer.from(r.body, "base64") : r.body);
            } catch (e) { res.writeHead(500); res.end("{}"); }
            return;
        }
        const p = path.normalize(path.join(root, { "/ecshop": "/ecshop.html", "/warren": "/warren.html" }[u.pathname] || decodeURIComponent(u.pathname)));
        if (!p.startsWith(root) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); res.end(); return; }
        res.writeHead(200, { "Content-Type": types[p.split(".").pop()] || "application/octet-stream" }); fs.createReadStream(p).pipe(res);
    }).listen(4123, "127.0.0.1", () => console.log("http://localhost:4123/ecshop\n" + token("ChrisYepYep")));
}
if (process.argv[2] === "--serve") serve(process.argv[3]);
else checks().catch(e => { console.error(e); process.exit(1); });
