/* tools/repair-lost-double-count.js against a fake database (nothing here can reach the real one): records doubled the way they really were
   (the real hallway-lost and hallway-progress functions, and the page's progress.js, handing in in the old order: the desk's answer, the
   account read back, then +1 / +points added), then repaired, then checked against the same hand-ins made with the fix.
   node tools/test-hallway-repair-lost.js */
const Module = require("module"), path = require("path"), fs = require("fs"), vm = require("vm"), assert = require("assert");
process.env.SESSION_SECRET = "test-secret-only";
const REPO = path.join(__dirname, "..");
let clock = Date.UTC(2026, 10, 29, 10); Date.now = () => clock;
const CELLS = []; for (let x = 0; x < 10; x++) for (let y = 0; y < 10; y++) CELLS.push(x + "," + y);
const MAP = { levels: [{ id: "g", name: "Ground", k: 0, cells: CELLS }], lostSpots: [{ level: "g", x: 5, y: 6, skip: [] }] };
const fresh = () => ({ settings: [{ _id: "site", hallwayState: "live" }], hallway_lost: [], hallway_lost_open: [], hallway_lost_seen: [], hallway_lost_visitors: [], hallway_lost_caps: [], hallway_progress: [], hallway_lost_log: [] });
let store = fresh(), me = { id: "p1" };
const players = { p1: { nick: "Doubled" }, p2: { nick: "Fixed" }, p3: { nick: "Tester" }, p4: { nick: "Coins" } };
const matches = (d, q) => Object.entries(q).every(([k, v]) => v && typeof v === "object" && "$gt" in v ? d[k] > v.$gt : v && typeof v === "object" && "$in" in v ? v.$in.includes(d[k] === undefined ? null : d[k]) : v && typeof v === "object" && "$exists" in v ? (d[k] !== undefined) === v.$exists : d[k] === v);
const clone = x => x == null ? x : JSON.parse(JSON.stringify(x));
const at = (d, k) => { const p = k.split("."), last = p.pop(); let o = d; for (const q of p) { if (!o[q] || typeof o[q] !== "object") o[q] = {}; o = o[q]; } return [o, last]; };
const upd = (d, u) => { for (const [k, v] of Object.entries(u.$set || {})) { const [o, l] = at(d, k); o[l] = clone(v); } for (const k of Object.keys(u.$unset || {})) { const [o, l] = at(d, k); delete o[l]; } for (const [k, v] of Object.entries(u.$inc || {})) { const [o, l] = at(d, k); o[l] = (o[l] || 0) + v; } for (const [k, v] of Object.entries(u.$max || {})) { const [o, l] = at(d, k); o[l] = Math.max(o[l] || 0, v); } for (const [k, v] of Object.entries(u.$addToSet || {})) { d[k] = d[k] || []; for (const x of v && v.$each ? v.$each : [v]) if (!d[k].includes(x)) d[k].push(x); } };
const coll = name => ({
    find(q) { let rows = store[name].filter(d => matches(d, q || {})); const api = { sort() { return api; }, limit() { return api; }, toArray: async () => clone(rows) }; return api; },
    async findOne(q) { return clone(store[name].find(d => matches(d, q))); },
    async countDocuments(q) { return store[name].filter(d => matches(d, q)).length; },
    async findOneAndDelete(q) { const i = store[name].findIndex(d => matches(d, q)); if (i < 0) return null; const [d] = store[name].splice(i, 1); return d; },
    async findOneAndUpdate(f, u, o = {}) { let d = store[name].find(x => matches(x, f)); if (!d) { if (!o.upsert) return null; d = {}; for (const [k, v] of Object.entries(f)) if (!(v && typeof v === "object")) d[k] = v; store[name].push(d); } upd(d, u); return clone(d); },
    async updateOne(f, u, o = {}) { let d = store[name].find(x => matches(x, f)); if (!d) { if (!o.upsert) return { matchedCount: 0 }; d = {}; for (const [k, v] of Object.entries(f)) if (!(v && typeof v === "object")) d[k] = v; store[name].push(d); upd(d, u); return { matchedCount: 0, upsertedCount: 1 }; } upd(d, u); return { matchedCount: 1 }; },
    async insertOne(d) { store[name].push(clone(d)); }, async deleteOne(q) { const i = store[name].findIndex(d => matches(d, q)); if (i >= 0) store[name].splice(i, 1); },
    async createIndex() {}, collectionName: name
});
const db = { collection: n => n === "players" ? { findOne: async q => players[q.id] || null, find: () => ({ toArray: async () => [] }) } : coll(n) };
const fakes = {
    "./_db": { getDb: async () => db, ensureUniqueIndex: async () => {}, ensureTtlIndex: async () => {} },
    "./_player": { playerFrom: () => me, sessionRevoked: () => false, signToken: require(path.join(REPO, "netlify/functions/_player.js")).signToken, verifyToken: require(path.join(REPO, "netlify/functions/_player.js")).verifyToken },
    "./_bans": { writeRefusal: async () => null, netHashFor: () => "n", withoutBanned: async (d, l) => l },
    "./_publicid": { publicLists: async (d, l) => l },
    "./_hallway-map": { ...require(path.join(REPO, "netlify/functions/_hallway-map.js")), publishedMap: async () => MAP, _reset: () => {} },
    "./_blobs": { blobStore: () => ({ get: async () => null }) },
    "./_errors": { withErrorReporting: (n, f) => f },
    "./_headers": { SECURITY_HEADERS: {} }
};
const load0 = Module._load; Module._load = function (req, parent, ...r) { if (fakes[req] && parent && /hallway-(lost|progress)\.js$/.test(parent.filename)) return fakes[req]; return load0.call(this, req, parent, ...r); };
const lostFn = require(path.join(REPO, "netlify/functions/hallway-lost.js")).handler, progFn = require(path.join(REPO, "netlify/functions/hallway-progress.js")).handler;
const { plan, apply } = require("./repair-lost-double-count.js");
const call = async (body) => { const r = await lostFn({ httpMethod: "POST", headers: { host: "x.test", origin: "https://x.test" }, queryStringParameters: {}, body: JSON.stringify(body) }); return JSON.parse(r.body); };
/* one browser per player: the page's progress.js on the real hallway-progress */
function page() {
    const ls = new Map(), localStorage = { getItem: k => ls.has(k) ? ls.get(k) : null, setItem: (k, v) => ls.set(k, String(v)), removeItem: k => ls.delete(k) };
    const fetch = async (url, o = {}) => { const r = await progFn({ httpMethod: o.method || "GET", headers: { host: "x.test", origin: "https://x.test" }, body: o.body }); return { ok: r.statusCode < 400, status: r.statusCode, json: async () => JSON.parse(r.body) }; };
    const win = { localStorage, fetch, setTimeout, clearTimeout, console }; win.window = win; vm.createContext(win);
    vm.runInContext(fs.readFileSync(path.join(__dirname, "hallway-editor/progress.js"), "utf8"), win); return win.HallwayProgress;
}
const settle = () => new Promise(r => setTimeout(r, 30));
/* a hand-in as live-lost.js handIn made it: "old" (before the fix) reads the account after the desk's answer; "new" before it */
async function handIn(P, order) {
    const s = await call({ act: "start" }); clock += 150e3;
    if (order === "new") await P.refresh();
    const r = await call({ act: "found", k: s.k, at: s.spot });
    if (order === "old") await P.refresh();
    const lost = P.get().lost, pts = r.points || 0, coins = { ...(lost.coins || {}) }; if (/^CF_/.test(s.k)) coins[s.k] = (coins[s.k] || 0) + 1;
    /* (4 Dec 2026, the bug scan) since 1 Dec hallway-progress.js takes the page's totals only on an account's first merge (a row with no
       `day`), so the old order can't double anything any more and this test failed on HEAD ("counted twice: 6"). The records the repair
       is for were made by the merge before that, where the larger always won: the old run gets it back by making every save a first one */
    if (order === "old") { const row = store.hallway_progress.find(x => x.playerId === me.id); if (row && row.lost) delete row.lost.day; }
    P.save({ lost: { day: new Date(clock).toISOString().slice(0, 10), streak: (lost.streak || 0) + 1, shelf: [...new Set([...(lost.shelf || []), s.k])], points: (lost.points || 0) + pts, best: Math.max(lost.best || 0, pts), missed: lost.missed || 0, coins, told: !!lost.told } });
    await settle(); clock += 60e3; return { k: s.k, points: pts };
}
const rec = id => { const d = store.hallway_progress.find(x => x.playerId === id); return d ? { streak: d.lost.streak, points: d.lost.points, best: d.lost.best, coins: d.lost.coins || {} } : null; };
async function scenario(order) {
    store = fresh(); clock = Date.UTC(2026, 10, 27, 10);
    /* p3, a tester, before the deploy (the fix's order: nothing doubled then) */
    me = { id: "p3" }; let P3 = page(); await P3.load(); await handIn(P3, "new"); await handIn(P3, "new");
    clock = Date.UTC(2026, 10, 29, 15, 30);      // the deploy, 15:20
    /* p1: three hand-ins on Sunday, two on Monday (the next week's row) */
    me = { id: "p1" }; const P1 = page(); await P1.load(); for (let i = 0; i < 3; i++) await handIn(P1, order);
    me = { id: "p3" }; P3 = page(); await P3.load(); await handIn(P3, order);
    clock = Date.UTC(2026, 10, 30, 9); me = { id: "p1" }; for (let i = 0; i < 2; i++) await handIn(P1, order);
    /* p2: its page never read the account back (old order, but the refresh timed out): not doubled */
    me = { id: "p2" }; const P2 = page(); await P2.load(); for (let i = 0; i < 2; i++) await handIn(P2, "new");
    /* p4: every duck in, then coins */
    me = { id: "p4" }; store.hallway_lost_seen.push({ playerId: "p4", ks: require(path.join(REPO, "netlify/functions/hallway-lost.js"))._for.DUCKS.map(t => t.k) });
    const P4 = page(); await P4.load(); const handed = {}; for (let i = 0; i < 4; i++) { const h = await handIn(P4, order); handed[h.k] = (handed[h.k] || 0) + 1; }
    return { p1: rec("p1"), p2: rec("p2"), p3: rec("p3"), p4: rec("p4"), handed };
}
(async () => {
    const truth = await scenario("new"), truthBoard = clone(store.hallway_lost);
    const doubled = await scenario("old");
    assert.equal(doubled.p1.streak, 10, "five hand-ins counted twice: " + doubled.p1.streak); assert.equal(doubled.p1.points, 2 * truth.p1.points, "points twice");
    assert.deepStrictEqual(store.hallway_lost.map(r => [r.playerId, r.week, r.finds, r.points]), truthBoard.map(r => [r.playerId, r.week, r.finds, r.points]), "the board was right either way");
    const since = "2026-11-29T15:20:00Z";
    const list = await plan(db, { since });
    assert.ok(!list.some(p => p.playerId === "p2"), "a record that wasn't doubled isn't touched (the floors)");
    assert.ok(list.find(p => p.playerId === "p3").mixed, "a tester's row from before the deploy is marked mixed");
    const before = clone(store.hallway_progress);
    assert.deepStrictEqual(store.hallway_progress, before, "the dry run writes nothing");
    const w = await apply(db, list, new Date(clock)); assert.equal(w.skipped.length, 0); assert.ok(w.done >= 2);
    for (const id of ["p1", "p2", "p3", "p4"]) { const got = rec(id), want = truth[id]; assert.equal(got.streak, want.streak, id + " Handed in: " + got.streak + " vs " + want.streak); assert.equal(got.points, want.points, id + " points"); assert.equal(got.best, want.best, id + " best untouched"); assert.deepStrictEqual(Object.fromEntries(Object.entries(got.coins).filter(([, n]) => n)), id === "p4" ? doubled.handed : {}, id + " coins: " + JSON.stringify(got.coins) + " vs the coins handed in " + JSON.stringify(doubled.handed)); }
    assert.ok(store.hallway_progress.find(x => x.playerId === "p1").lost.repaired, "marked");
    /* run again: nothing changes */
    const again = await plan(db, { since }), snap = clone(store.hallway_progress); await apply(db, again); assert.deepStrictEqual(store.hallway_progress, snap, "a second run changes nothing");
    assert.ok(again.filter(p => !p.skipped).length === 0, "marked records left alone");
    /* a save from the page between the read and the write: that one's skipped, not written over */
    await scenario("old"); const l2 = await plan(db, { since }); const d1 = store.hallway_progress.find(x => x.playerId === "p1"); d1.rev++; const w2 = await apply(db, l2); assert.ok(w2.skipped.includes("p1"), "changed meanwhile: skipped");
    /* --only */
    await scenario("old"); const l3 = await plan(db, { since, only: ["p4"] }); assert.deepStrictEqual(l3.map(p => p.playerId), ["p4"]);
    console.log("repair-lost-double-count: all good (doubled " + JSON.stringify(doubled.p1) + " -> " + JSON.stringify(truth.p1) + ")");
    process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
