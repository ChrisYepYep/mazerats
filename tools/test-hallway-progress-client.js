/* The page's progress store (tools/hallway-editor/progress.js) against the real hallway-progress function, which runs on a fake database:
   a guest's finished hunt signing in has to reach the server even though it now takes one clue a save, 8 seconds apart (9 Nov 2026 scan,
   finding 4). Nothing here reaches the real database. node tools/test-hallway-progress-client.js */
const Module = require("module"), path = require("path"), fs = require("fs"), vm = require("vm"), assert = require("assert");
let clock = Date.UTC(2026, 10, 9, 12); const realNow = Date.now; Date.now = () => clock;
const docs = new Map(), MAP = { levels: [{ id: "g", k: 0 }], hunts: [{ id: "keys", clues: [{}, {}, {}] }] };
const col = {
    async countDocuments(q) { const k = Object.keys(q)[0].split(".")[1]; let n = 0; for (const d of docs.values()) if (d.hunts && d.hunts[k] && d.hunts[k].done) n++; return n; },
    async findOne(q) { const d = docs.get(q.playerId); return d ? JSON.parse(JSON.stringify(d)) : null; },
    async updateOne(f, u, o) { const d = docs.get(f.playerId); if (d && d.rev !== f.rev) return { matchedCount: 0 }; docs.set(f.playerId, { playerId: f.playerId, ...(d || {}), ...u.$set }); return d ? { matchedCount: 1 } : { upsertedCount: 1 }; },
    async findOneAndUpdate() { return null; }, async insertOne() {}
};
const fakes = {
    "./_db": { getDb: async () => ({ collection: n => n === "players" ? { findOne: async () => ({}) } : n === "settings" ? { findOne: async () => ({ hallwayState: "live" }) } : col }), ensureUniqueIndex: async () => {} },
    "./_player": { playerFrom: () => ({ id: "p1" }), sessionRevoked: () => false },
    "./_bans": { writeRefusal: async () => null },
    "./_hallway-map": { publishedMap: async () => MAP },
    "./_errors": { withErrorReporting: (n, f) => f },
    "./_headers": { SECURITY_HEADERS: {} }
};
const load0 = Module._load; Module._load = function (req, parent, ...r) { if (fakes[req] && parent && /hallway-progress/.test(parent.filename)) return fakes[req]; return load0.call(this, req, parent, ...r); };
const { handler } = require(path.join(__dirname, "..", "netlify", "functions", "hallway-progress.js"));

/* the page: localStorage, fetch to the handler, and timers we run by hand */
const ls = new Map(), timers = []; let posts = 0, failPosts = false;
const localStorage = { getItem: k => ls.has(k) ? ls.get(k) : null, setItem: (k, v) => ls.set(k, String(v)), removeItem: k => ls.delete(k) };
const fetch = async (url, o = {}) => { if (o.method === "POST") { posts++; if (failPosts) throw new TypeError("Failed to fetch"); } const r = await handler({ httpMethod: o.method || "GET", headers: { host: "x.test" }, body: o.body }); return { ok: r.statusCode < 400, status: r.statusCode, json: async () => JSON.parse(r.body) }; };
const win = { localStorage, fetch, setTimeout: (f, ms) => { timers.push({ f, at: clock + ms }); return timers.length; }, clearTimeout: id => { if (timers[id - 1]) timers[id - 1].f = null; }, console };
win.window = win; vm.createContext(win);
/* a guest finished the whole hunt in this browser */
ls.set("hallway-progress", JSON.stringify({ hunts: { keys: { found: ["c0", "c1", "c2"], done: true } } }));
vm.runInContext(fs.readFileSync(path.join(__dirname, "hallway-editor", "progress.js"), "utf8"), win);
const settle = () => new Promise(r => setImmediate(r));
const runTimers = async () => { const due = timers.filter(t => t.f && t.at <= clock); for (const t of due) { const f = t.f; t.f = null; f(); } for (let i = 0; i < 20; i++) await settle(); };

(async () => {
    const P = win.HallwayProgress; await P.load(); for (let i = 0; i < 20; i++) await settle();
    assert.deepStrictEqual(docs.get("p1").hunts.keys.found, [], "the first save starts the hunt's clock (15 Nov scan: clue 0 waits MIN_CLUE_MS from it)");
    assert.ok(ls.has("hallway-progress"), "what's still to go stays in the browser meanwhile");
    assert.deepStrictEqual(JSON.parse(ls.get("hallway-progress")), { hunts: { keys: { found: ["c0", "c1", "c2"] } } }, "and only the guest's own clues of it, nothing of the account's (13 Dec scan)");
    assert.equal(P.get().hunts.keys.done, true, "the page still shows it found");
    clock += 9000; await runTimers(); assert.deepStrictEqual(docs.get("p1").hunts.keys.found, ["c0"], "sent again: clue 0");
    clock += 9000; await runTimers(); assert.deepStrictEqual(docs.get("p1").hunts.keys.found, ["c0", "c1"], "sent again: the next clue");
    clock += 9000; await runTimers(); assert.equal(docs.get("p1").hunts.keys.done, true, "and then it's finished on the server");
    assert.ok(!ls.has("hallway-progress"), "caught up: the browser's copy is done with");
    const n = posts; clock += 9000; await runTimers(); assert.equal(posts, n, "nothing more is sent once it's caught up");
    /* playing signed in: two clues found within a few seconds of each other still both land */
    MAP.hunts.push({ id: "two", clues: [{}, {}] });
    P.save({ hunts: { two: { found: ["c0"] } } }); for (let i = 0; i < 20; i++) await settle(); clock += 3000;
    P.save({ hunts: { two: { found: ["c0", "c1"], done: true } } }); for (let i = 0; i < 20; i++) await settle();
    assert.deepStrictEqual(docs.get("p1").hunts.two.found, [], "too soon for either"); assert.ok(!ls.has("hallway-progress"), "waiting in the page, not the browser (13 Dec scan)");
    clock += 9000; await runTimers(); assert.deepStrictEqual(docs.get("p1").hunts.two.found, ["c0"], "the catch-up takes clue 0");
    clock += 9000; await runTimers(); assert.equal(docs.get("p1").hunts.two.done, true, "sent again, it finishes");
    assert.ok(!ls.has("hallway-progress"), "clues found signed in are caught up from the page, never kept in the browser (13 Dec scan)");
    /* (13 Dec scan) a signed-in save that fails stays in the page and goes again later in the visit; the browser's guest copy never gets it,
       so the next guest on this computer doesn't see the account's progress and the next account to sign in doesn't have it merged */
    failPosts = true; P.save({ scraps: ["s9"] }); for (let i = 0; i < 20; i++) await settle();
    assert.ok(!ls.has("hallway-progress"), "a failed save signed in isn't written to the browser");
    assert.ok(!(docs.get("p1").scraps || []).includes("s9") && P.get().scraps.includes("s9"), "not saved yet, still shown");
    clock += 10000; await runTimers(); assert.ok(!(docs.get("p1").scraps || []).includes("s9"), "still failing: tried again, kept");
    failPosts = false; clock += 20000; await runTimers();
    assert.ok(docs.get("p1").scraps.includes("s9"), "the next try lands it"); assert.ok(!ls.has("hallway-progress"), "and the browser still has nothing");
    let n2 = posts; clock += 200000; await runTimers(); assert.equal(posts, n2, "nothing more once it's saved");
    failPosts = true; P.save({ scraps: ["s10"] }); for (let i = 0; i < 20; i++) await settle(); failPosts = false;
    P.save({ scraps: ["s11"] }); for (let i = 0; i < 20; i++) await settle();
    assert.ok(docs.get("p1").scraps.includes("s10") && docs.get("p1").scraps.includes("s11"), "the next save takes the failed one with it");
    n2 = posts; clock += 200000; await runTimers(); assert.equal(posts, n2, "and no retry is left waiting");
    assert.ok(!ls.has("hallway-progress"), "the browser is still clean");
    /* a guest's save still goes in the browser */
    const ls2 = new Map(), guest = { ...win, localStorage: { getItem: k => ls2.has(k) ? ls2.get(k) : null, setItem: (k, v) => ls2.set(k, String(v)), removeItem: k => ls2.delete(k) } };
    guest.window = guest; vm.createContext(guest); vm.runInContext(fs.readFileSync(path.join(__dirname, "hallway-editor", "progress.js"), "utf8"), guest);
    guest.HallwayProgress.save({ scraps: ["g1"] }); assert.deepStrictEqual(JSON.parse(ls2.get("hallway-progress")).scraps, ["g1"], "a guest's save is kept in the browser");
    /* (15 Nov scan) two clues 40 tiles apart on one floor, found by a real walker 20 s apart: the second waits the walk (19 s), and lands
       on the first catch-up after it */
    MAP.hunts.push({ id: "far", clues: [{ level: "g", x: 0, y: 0, art: "note" }, { level: "g", x: 40, y: 0, art: "note" }] });
    P.save({ hunts: { far: { found: [] } } }); for (let i = 0; i < 20; i++) await settle(); clock += 10000;
    P.save({ hunts: { far: { found: ["c0"] } } }); for (let i = 0; i < 20; i++) await settle(); assert.deepStrictEqual(docs.get("p1").hunts.far.found, ["c0"], "an empty save when the hunt was picked: clue 0 goes in at once");
    clock += 20000; P.save({ hunts: { far: { found: ["c0", "c1"], done: true } } }); for (let i = 0; i < 20; i++) await settle();
    assert.equal(docs.get("p1").hunts.far.done, true, "a real walk is never held up");
    /* (16 Dec scan) the first ask answered 503 (the record couldn't be reached): asked again, not taken for a guest for the whole visit;
       what was found meanwhile reaches the account and the browser's copy is cleared */
    const ls3 = new Map(); let getFails = 1;
    const flaky = async (url, o = {}) => { if ((o.method || "GET") === "GET" && getFails > 0) { getFails--; return { ok: false, status: 503, json: async () => ({ error: "down" }) }; } return fetch(url, o); };
    const late = { ...win, fetch: flaky, localStorage: { getItem: k => ls3.has(k) ? ls3.get(k) : null, setItem: (k, v) => ls3.set(k, String(v)), removeItem: k => ls3.delete(k) } };
    late.window = late; vm.createContext(late); vm.runInContext(fs.readFileSync(path.join(__dirname, "hallway-editor", "progress.js"), "utf8"), late);
    const L = late.HallwayProgress; await L.load(); for (let i = 0; i < 20; i++) await settle();
    assert.equal(L.signedIn, false, "not known yet");
    L.save({ scraps: ["s12"] }); assert.ok(ls3.has("hallway-progress"), "meanwhile it's kept as a guest's would be");
    clock += 5000; await runTimers();
    assert.equal(L.signedIn, true, "asked again, signed in");
    assert.ok(docs.get("p1").scraps.includes("s12"), "what was found meanwhile reached the account");
    assert.ok(!ls3.has("hallway-progress"), "and the browser's copy is cleared");
    /* a 401 is a guest, and isn't asked again */
    let gets = 0; const guestFetch = async (url, o = {}) => { if ((o.method || "GET") === "GET") { gets++; return { ok: false, status: 401, json: async () => ({ error: "Not signed in" }) }; } return fetch(url, o); };
    const g2 = { ...win, fetch: guestFetch, localStorage: { getItem: () => null, setItem() {}, removeItem() {} } };
    g2.window = g2; vm.createContext(g2); vm.runInContext(fs.readFileSync(path.join(__dirname, "hallway-editor", "progress.js"), "utf8"), g2);
    await g2.HallwayProgress.load(); clock += 100000; await runTimers(); assert.equal(gets, 1, "a guest is asked once");
    Date.now = realNow; console.log("hallway progress (page): all good");
})().catch(e => { console.error(e); process.exit(1); });
