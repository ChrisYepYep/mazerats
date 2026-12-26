/* Lost Property's server against a fake database and a fake map: nothing here can reach the real ones (local dev points at production Mongo, so this
   replaces _db, _player, _bans and _blobs before the function loads).
   node tools/test-hallway-lost.js */
const Module = require("module"), path = require("path"), assert = require("assert");
process.env.SESSION_SECRET = "test-secret-only";
const store = { settings: [{ _id: "site", hallwayState: "live" }], hallway_lost: [], hallway_lost_open: [], hallway_lost_seen: [], hallway_lost_visitors: [], hallway_lost_caps: [], hallway_progress: [], hallway_lost_log: [], not_tracked: [] }, players = { p1: { nick: "Ratty" }, p2: { nick: "Zed" }, p3: { nick: "" }, "782534308081696769": { nick: "ChrisYepYep" } };
let me = { id: "p1" }, refuse = null, clock = Date.UTC(2026, 10, 9, 12, 0, 0), banned = new Set(), net = "netA";
/* floor everywhere from 0,0 to 19,19 (cells are 2x2); on Ground a table at 12,12..12,13 with a chair on every side and a wall of floor's end above it,
   as G 96,-8 was (9 Nov scan): its spot can never be dealt */
const CELLS = []; for (let x = 0; x < 10; x++) for (let y = 0; y < 10; y++) CELLS.push(x + "," + y);
const BOXED = [{ k: "table", x: 12, y: 12, len: 2, rot: 1 }, { k: "chair", x: 11, y: 12 }, { k: "chair", x: 11, y: 13 }, { k: "chair", x: 13, y: 12 }, { k: "chair", x: 13, y: 13 }, { k: "chair", x: 11, y: 11 }, { k: "chair", x: 12, y: 11 }, { k: "chair", x: 13, y: 11 }];
const MAP = { levels: [{ id: "g", name: "Ground", k: 0, cells: CELLS, props: [{ k: "chair", x: 5, y: 6 }, ...BOXED] }, { id: "f1", name: "Floor 1", k: 1, cells: CELLS }, { id: "b", name: "Basement", k: -1, cells: CELLS }], lostSpots: [{ level: "g", x: 5, y: 6, skip: [] }, { level: "f1", x: 9, y: 2, skip: [] }, { level: "b", x: 1, y: 1 }, { level: "g", x: 12, y: 12, skip: [] }] };
const matches = (d, q) => Object.entries(q).every(([k, v]) => v && typeof v === "object" && "$exists" in v ? (d[k] !== undefined) === v.$exists : v && typeof v === "object" && "$gt" in v ? d[k] > v.$gt : v && typeof v === "object" && "$in" in v ? v.$in.includes(d[k] === undefined ? null : d[k]) : d[k] === v);
let inserts = 0;
const clone = x => x == null ? x : JSON.parse(JSON.stringify(x));
/* dotted paths ("lost.points") as Mongo has them, $unset, and $addToSet with $each (29 Nov launch scan) */
const at = (d, k) => { const p = k.split("."), last = p.pop(); let o = d; for (const q of p) { if (!o[q] || typeof o[q] !== "object") o[q] = {}; o = o[q]; } return [o, last]; };
const upd = (d, u) => { for (const [k, v] of Object.entries(u.$set || {})) { const [o, l] = at(d, k); o[l] = v; } for (const k of Object.keys(u.$unset || {})) { const [o, l] = at(d, k); delete o[l]; } for (const [k, v] of Object.entries(u.$inc || {})) { const [o, l] = at(d, k); o[l] = (o[l] || 0) + v; } for (const [k, v] of Object.entries(u.$max || {})) { const [o, l] = at(d, k); o[l] = Math.max(o[l] || 0, v); } for (const [k, v] of Object.entries(u.$push || {})) { d[k] = d[k] || []; d[k].push(...(v && v.$each ? v.$each : [v])); if (v && v.$slice) d[k] = d[k].slice(0, v.$slice); } for (const [k, v] of Object.entries(u.$addToSet || {})) { const [o, l] = at(d, k); o[l] = o[l] || []; for (const x of v && v.$each ? v.$each : [v]) if (!o[l].includes(x)) o[l].push(x); } };
const coll = name => ({
    find(q) { let rows = store[name].filter(d => matches(d, q)); const api = { sort(s) { const [[k, dir]] = Object.entries(s); rows = rows.sort((a, b) => (a[k] - b[k]) * dir); return api; }, limit(n) { rows = rows.slice(0, n); return api; }, toArray: async () => clone(rows) }; return api; },
    async findOne(q) { return clone(store[name].find(d => matches(d, q))); },
    async countDocuments(q) { return store[name].filter(d => matches(d, q)).length; },
    async findOneAndDelete(q) { const i = store[name].findIndex(d => matches(d, q)); if (i < 0) return null; const [d] = store[name].splice(i, 1); return d; },
    async findOneAndUpdate(f, u, o = {}) { let d = store[name].find(x => matches(x, f)); if (!d) { if (!o.upsert) return null; d = { ...f }; for (const [k, v] of Object.entries(u.$setOnInsert || {})) d[k] = v; store[name].push(d); } upd(d, u); return clone(d); },
    async updateOne(f, u, o = {}) { let d = store[name].find(x => matches(x, f)); if (!d) { if (!o.upsert) return { matchedCount: 0 }; d = { ...f }; for (const [k, v] of Object.entries(u.$setOnInsert || {})) d[k] = clone(v); store[name].push(d); } upd(d, u); return { matchedCount: 1 }; },
    async insertOne(d) { inserts++; if (name === "hallway_lost_visitors" && store[name].some(x => x.n === d.n)) { const e = new Error("dup"); e.code = 11000; throw e; } store[name].push(clone(d)); },
    async deleteOne(q) { const i = store[name].findIndex(d => matches(d, q)); if (i >= 0) store[name].splice(i, 1); },
    async createIndex() {}, async indexes() { return []; }, async dropIndex() {}, collectionName: name
});
const fakes = {
    "./_db": { getDb: async () => ({ collection: n => n === "players" ? { findOne: async q => players[q.id] || null, find: q => ({ toArray: async () => Object.entries(players).filter(([id]) => !q.id || !q.id.$in || q.id.$in.includes(id)).map(([id, p]) => ({ id, ...p })) }) } : coll(n) }), ensureUniqueIndex: async () => {}, ensureTtlIndex: async () => {} },
    "./_player": { playerFrom: () => me, sessionRevoked: () => false, signToken: require(path.join(__dirname, "..", "netlify", "functions", "_player.js")).signToken, verifyToken: require(path.join(__dirname, "..", "netlify", "functions", "_player.js")).verifyToken },
    "./_bans": { writeRefusal: async () => refuse, netHashFor: () => net, withoutBanned: async (db, lists) => lists.map(l => l.filter(r => !banned.has(r.id) && players[r.id] && players[r.id].nick)) },
    "./_publicid": { publicLists: async (db, lists) => lists.map(l => l.map(r => ({ ...r, id: "pub-" + r.id, avatar: null }))) },
    "./_hallway-map": { ...require(path.join(__dirname, "..", "netlify", "functions", "_hallway-map.js")), publishedMap: async () => MAP, _reset: () => {} },
    "./_blobs": { blobStore: () => ({ get: async (k, o) => k === "manifest" ? { mapVersion: "v1" } : k === "map/v1" ? JSON.stringify(MAP) : null }) },
    "./_errors": { withErrorReporting: (n, f) => f },
    "./_headers": { SECURITY_HEADERS: {} }
};
const load0 = Module._load; Module._load = function (req, parent, ...r) { if (fakes[req] && parent && /hallway-lost\.js$/.test(parent.filename)) return fakes[req]; return load0.call(this, req, parent, ...r); };
const realNow = Date.now; Date.now = () => clock;
const fn = require(path.join(__dirname, "..", "netlify", "functions", "hallway-lost.js")), { pointsFor, spotsOf, THINGS, visitorName } = fn._for;
const call = async (method, body, headers = {}, qs) => { const r = await fn.handler({ httpMethod: method, headers: { host: "x.test", ...headers }, queryStringParameters: qs || {}, body: body === undefined ? undefined : JSON.stringify(body) }); const out = { status: r.statusCode, body: JSON.parse(r.body) };
    /* (30 Nov 2026) a fresh search's clock starts 3 seconds on (START_WAIT_MS): the test steps past the wait, so its times count from the clock's start */
    if (body && body.act === "start" && out.status === 200 && !out.body.resumed) clock += 3000;
    return out; };
/* the desk is shut for a search's first minute (15 Nov 2026; two minutes until 1 Dec 2026): a find waits for it, as a player coming back would */
const findIt = async (o, extra = {}) => { const open = (store.hallway_lost_open || []).find(r => r.k === o.k && r.t0 && (!me || r.playerId === me.id)); if (open && clock < open.t0 + 60e3) clock = open.t0 + 60e3; return call("POST", { act: "found", k: o.k, at: { level: o.spot.level, x: o.spot.x, y: o.spot.y }, ...extra }); };
const readV = t => JSON.parse(Buffer.from(t.split(".")[1], "base64url").toString()).v;      // a Visitor token's id
(async () => {
    assert.equal(pointsFor(0, 0), pointsFor(20, 0), "nothing counts as quicker than MIN_SECS"); assert.equal(pointsFor(0, 0), 1430);
    assert.equal(pointsFor(900, 3), 100, "at the limit with every clue: just the finding");
    assert.equal(pointsFor(2000, 0), 0, "too late: nothing");
    /* (10 Nov 2026, his) a spot under a table can be picked up from a chair beside it you can sit on, by sitOn's own rule: at 12,12 the chair at 11,12 is got into through the chair at 11,11 from the free 10,11 */
    assert.equal(spotsOf(MAP).length, 3, "Basement spots never count; one boxed in by chairs counts from a chair"); assert.ok(spotsOf(MAP).some(s => s.x === 12 && s.y === 12), "a spot with a chair beside it you can sit on is dealt");
    { const walled = []; for (let x = 15; x <= 17; x++) for (let y = 15; y <= 17; y++) if (x !== 16 || y !== 16) walled.push({ k: "plant", x, y }); const M2 = { levels: [{ id: "g", name: "Ground", k: 0, cells: CELLS, props: [{ k: "table", x: 16, y: 16 }, ...walled] }], lostSpots: [{ level: "g", x: 16, y: 16 }] }; assert.equal(spotsOf(M2).length, 0, "a spot walled in by things nobody sits on is never dealt"); }
    assert.equal(spotsOf(null).length, 0, "no map to read: nothing dealt, never the old fixed spots");
    const bigCells = []; for (let x = 20; x < 80; x++) for (let y = -10; y < 30; y++) bigCells.push(x + "," + y);
    assert.equal(spotsOf({ levels: [{ id: "g", name: "Ground", k: 0, cells: bigCells }] }).length > 0, true, "the first spots, by floor name, still work");
    assert.ok(!fn._for.spotsOf({ levels: [{ id: "g", name: "Ground", k: 0, cells: bigCells }] }).some(s => s.x === 96 && s.y === -8), "G 96,-8 is out of the first spots");
    let r = await call("GET"); assert.equal(r.status, 200); assert.deepStrictEqual(r.body.rows, []); assert.equal(r.body.week, "2026-11-09", "weeks start on Monday");
    r = await call("POST", { act: "found", k: "duck", at: { level: "g", x: 5, y: 6 } }); assert.equal(r.status, 409, "nothing found without a search open");
    /* the server picks */
    r = await call("POST", { act: "start" }); assert.equal(r.status, 200); const o1 = r.body; assert.ok(THINGS.some(t => t.k === o1.k), "a real thing"); assert.ok(["g", "f1"].includes(o1.spot.level), "at a real spot"); assert.equal(o1.left, 903e3, "the 15 minutes, starting 3 seconds on (START_WAIT_MS)"); assert.equal(o1.v, undefined, "a nicknamed player needs no visitor token");
    r = await call("POST", { act: "found", k: o1.k, at: { level: o1.spot.level, x: o1.spot.x + 1, y: o1.spot.y } }); assert.equal(r.status, 409, "not where it was put");
    /* (15 Nov 2026) the desk is closed for the first minute: refused with how long to wait, and the search kept */
    clock += 40e3; r = await call("POST", { act: "found", k: o1.k, at: { level: o1.spot.level, x: o1.spot.x, y: o1.spot.y } }); assert.equal(r.status, 409); assert.equal(r.body.closed, true, "desk closed"); assert.equal(r.body.wait, 20e3, "20 seconds to wait"); assert.ok(store.hallway_lost_open.find(x => x.k === o1.k), "the search is still open"); clock -= 40e3;
    clock += 300e3; r = await call("POST", { act: "hint" }); assert.equal(r.body.hints, 1); clock += 60e3;
    r = await findIt(o1); assert.equal(r.status, 200); assert.equal(r.body.secs, 360); assert.equal(r.body.points, pointsFor(360, 1), "clues counted here");
    const first = r.body.points;
    /* (26 Dec 2026, the bug scan) the answer lost on its way and asked again: the first answer, counted once, and the duck on the shelf */
    { const was = r.body, recWas = clone(store.hallway_progress), boardWas = clone(store.hallway_lost); clock += 90e3; r = await findIt(o1);
      assert.equal(r.status, 200, "a retry gets the first answer"); assert.equal(r.body.repeat, true); assert.deepStrictEqual({ ...r.body, repeat: undefined }, { ...was, repeat: undefined }, "the same points and time");
      assert.deepStrictEqual(store.hallway_lost, boardWas, "a find pays once on the board"); assert.deepStrictEqual(store.hallway_progress, recWas, "and on the record");
      assert.deepStrictEqual(store.hallway_progress.find(d => d.playerId === "p1").lost.shelf, [o1.k], "the server put it on the shelf itself");
      r = await call("POST", { act: "found", k: o1.k, at: { level: o1.spot.level, x: o1.spot.x + 1, y: o1.spot.y } }); assert.equal(r.status, 409, "a retry from another spot isn't it");
      r = await call("POST", { act: "start" }); assert.deepStrictEqual(r.body.shelf, [o1.k], "a start names the ducks handed in, for a page whose shelf missed one"); r = await call("POST", { act: "start" }); assert.deepStrictEqual(r.body.shelf, [o1.k], "resumed too");
      store.hallway_lost_open.length = 0; store.hallway_lost_log.splice(store.hallway_lost_log.findIndex(l => l.t0 > clock - 5e3), 1); }
    /* (29 Nov 2026, his) only ducks and Habloon coins: every duck in the list, the three coins, nothing else */
    { const { DUCKS, COINS } = fn._for; assert.ok(DUCKS.length >= 40, "every Origins duck: " + DUCKS.length); assert.deepStrictEqual(COINS.map(t => t.k).sort(), ["CF_10_coin_gold", "CF_1_coin_bronze", "CF_5_coin_silver"]); assert.equal(DUCKS.length + COINS.length, THINGS.length, "nothing but ducks and coins");
      assert.ok(!THINGS.some(t => t.k === "ff_tile_duck"), "the duck tile is a floor tile, not a duck"); assert.ok(THINGS.every(t => t.name && t.name.trim()), "every one named"); }
    /* ducks before coins: no repeats, and no coin, until every duck has been handed in */
    const isDuck = k => fn._for.DUCKS.some(t => t.k === k);
    assert.ok(isDuck(o1.k), "the first search is a duck"); assert.equal(o1.ducksLeft, fn._for.DUCKS.length, "none in yet");
    const got = new Set([o1.k]); for (let i = 0; i < fn._for.DUCKS.length - 1; i++) { r = await call("POST", { act: "start" }); assert.ok(isDuck(r.body.k), "a duck while any are left: " + r.body.k); assert.ok(!got.has(r.body.k), "no duck twice while there's one to find: " + r.body.k); got.add(r.body.k); clock += 30e3; const f = await findIt(r.body); assert.equal(f.body.ducksLeft, fn._for.DUCKS.length - got.size, "the hand-in says how many are left"); }
    assert.equal(got.size, fn._for.DUCKS.length, "every duck once");
    /* then coins only, copper the commonest, gold the rarest */
    { const n = { CF_1_coin_bronze: 0, CF_5_coin_silver: 0, CF_10_coin_gold: 0 }; for (let i = 0; i < 40; i++) { r = await call("POST", { act: "start" }); assert.equal(r.status, 200); assert.ok(r.body.k in n, "coins only once the ducks are in: " + r.body.k); assert.equal(r.body.ducksLeft, 0); n[r.body.k]++; clock += 30e3; const f = await findIt(r.body); assert.equal(f.status, 200, "a coin can be found again and again"); }
      const spots = spotsOf(MAP), seenAll = new Set(fn._for.DUCKS.map(t => t.k)), m = { CF_1_coin_bronze: 0, CF_5_coin_silver: 0, CF_10_coin_gold: 0 };
      for (let i = 0; i < 20000; i++) m[fn._for.choose(spots, seenAll, null, false).k]++;
      assert.ok(Math.abs(m.CF_1_coin_bronze / 20000 - .6) < .02 && Math.abs(m.CF_5_coin_silver / 20000 - .3) < .02 && Math.abs(m.CF_10_coin_gold / 20000 - .1) < .015, "copper 60, silver 30, gold 10: " + JSON.stringify(m));
      /* a duck's still dealt when no spot suits any duck left, and the last duck after its own search ran out; a swap of the last duck has nothing else to give */
      const one = new Set(fn._for.DUCKS.slice(1).map(t => t.k)), last = fn._for.DUCKS[0].k, skipAll = spots.map(s => ({ ...s, skip: THINGS.map(t => t.k) }));
      assert.equal(fn._for.choose(skipAll, one, null, false).k, last, "skipped everywhere, still dealt");
      assert.equal(fn._for.choose(spots, one, last, false).k, last, "the last duck again, after its search ran out");
      assert.equal(fn._for.choose(spots, one, last, true), null, "no other duck to swap the last one for");
      assert.ok(isDuck(fn._for.choose(spots, new Set(), "CF_1_coin_bronze", false).k), "ducks first, whatever came before"); }
    /* (29 Nov launch scan) the handler with the last duck out: a swap is "no swaps" (409), not the 503 the page read as "can't reach the office" */
    { const row = store.hallway_lost_seen.find(x => x.playerId === "p1"), ks = row.ks.slice(), last = fn._for.DUCKS[0].k; row.ks = ks.filter(k => k !== last);
      r = await call("POST", { act: "start" }); assert.equal(r.body.k, last, "the last duck"); const before = r.body.swapsLeft;
      r = await call("POST", { act: "swap" }); assert.equal(r.status, 409, "nothing to swap the last duck for"); assert.equal(r.body.noSwaps, true); assert.equal(r.body.onlyOne, true); assert.equal(r.body.swapsLeft, before, "the swap isn't spent");
      assert.equal(store.hallway_lost_open.find(x => x.playerId === "p1").k, last, "the search is the same one"); await call("POST", { act: "cancel" }); store.hallway_lost_open.splice(store.hallway_lost_open.findIndex(x => x.playerId === "p1"), 1); row.ks = ks; }
    r = await call("POST", { act: "start" }); assert.equal(r.status, 200, "then coins");
    /* start again while it's open: the same search, clock running (9 Nov scan, finding 2) */
    const before = r.body; assert.equal(before.swapsLeft, 2); clock += 50e3; r = await call("POST", { act: "start" }); assert.equal(r.body.k, before.k, "asking again gives the same thing"); assert.deepStrictEqual(r.body.spot, before.spot); assert.equal(r.body.resumed, true); assert.equal(r.body.left, 850e3, "on its own clock");
    /* swap: something else, on the same clock, twice at most (a coin may be the same kind, somewhere else) */
    clock += 50e3; r = await call("POST", { act: "swap" }); assert.ok(r.body.k !== before.k || r.body.spot.x !== before.spot.x || r.body.spot.y !== before.spot.y || r.body.spot.level !== before.spot.level, "a different one"); assert.equal(r.body.left, 800e3, "the clock keeps going"); assert.equal(r.body.swapsLeft, 1); const sw = r.body;
    /* (26 Dec) even when their last hand-in was the same kind of coin at the same spot: that answer isn't given for a search begun since */
    { const row = store.hallway_lost_seen.find(x => x.playerId === "p1"); const gone = ["CF_1_coin_bronze", "CF_5_coin_silver"].find(k => k !== sw.k);
      row.last = { k: gone, spot: before.spot, answer: { points: 900, secs: 70 } };
      r = await call("POST", { act: "found", k: gone, at: before.spot }); assert.equal(r.status, 409, "an older hand-in's answer isn't given while a newer search is on"); }
    r = await call("POST", { act: "found", k: before.k, at: before.spot }); assert.equal(r.status, 409, "the old one's gone");
    r = await call("POST", { act: "swap" }); assert.equal(r.status, 200); assert.equal(r.body.swapsLeft, 0); const sw2 = r.body;
    r = await call("POST", { act: "swap" }); assert.equal(r.status, 409, "no third swap"); assert.equal(r.body.noSwaps, true);
    r = await call("POST", { act: "found", k: sw.k, at: sw.spot }); assert.equal(r.status, 409, "the swapped-away one's gone too");      // posted as it is: findIt would wait out the closed desk on the clock
    clock += 25e3; r = await findIt(sw2); assert.equal(r.body.secs, 125, "the clock never started again");
    /* cancel: leaving ends it, no points */
    r = await call("POST", { act: "start" }); const c = r.body; await call("POST", { act: "cancel" }); r = await findIt(c); assert.equal(r.status, 409, "cancelled");
    /* (10 Nov scan, server finding 4) start again after a cancel: the same search, on its own clock, not a fresh roll */
    clock += 30e3; r = await call("POST", { act: "start" }); assert.equal(r.body.k, c.k, "same thing"); assert.equal(r.body.spot.x, c.spot.x, "same spot"); assert.equal(r.body.resumed, true); assert.ok(r.body.left <= c.left - 30e3, "same clock");
    clock += 5e3; r = await findIt(c); assert.equal(r.status, 200, "taken up again, it can be found"); assert.ok(r.body.secs >= 35);
    /* too late */
    r = await call("POST", { act: "start" }); const late = r.body; clock += 1000e3; r = await findIt(late); assert.equal(r.body.late, true); assert.equal(r.body.points, 0, "past the limit pays nothing");
    /* skip: a thing never goes where it doesn't suit */
    MAP.lostSpots[0].skip = MAP.lostSpots[3].skip = THINGS.map(t => t.k); fn._for.resetSpots(); for (let i = 0; i < 8; i++) { r = await call("POST", { act: "start" }); assert.equal(r.body.spot.level, "f1", "skipped everywhere on Ground"); await call("POST", { act: "cancel" }); } MAP.lostSpots[0].skip = MAP.lostSpots[3].skip = []; fn._for.resetSpots();
    /* after its time's up, a start is a new search */
    r = await call("POST", { act: "start" }); const old = r.body; clock += 1000e3; r = await call("POST", { act: "start" }); assert.ok(!r.body.resumed, "an expired search isn't handed back"); assert.equal(r.body.left, 903e3); r = await call("POST", { act: "swap" }); assert.equal(r.status, 200); clock += 1000e3; r = await call("POST", { act: "swap" }); assert.equal(r.status, 409, "no swapping an expired search"); await call("POST", { act: "cancel" }); void old;
    /* (15 Nov scan, server finding 1) leave mid-search, come back after the 15 minutes: the new search isn't born cancelled */
    clock += 16 * 60e3; r = await call("POST", { act: "start" }); assert.ok(!r.body.resumed, "a new search"); assert.ok(!store.hallway_lost_open.find(o => o.playerId === "p1").cancelled, "not marked cancelled");
    clock += 30e3; r = await call("POST", { act: "swap" }); assert.equal(r.status, 200, "it can be swapped"); const swapped = r.body;
    clock += 30e3; r = await findIt(swapped); assert.equal(r.status, 200, "and its first find counts"); assert.ok(r.body.points > 0);
    /* Visitors */
    me = null; r = await call("POST", { act: "hint" }); assert.equal(r.status, 409, "a visitor with no token has nothing open");
    r = await call("POST", { act: "start" }); assert.equal(r.status, 200); const v1 = r.body.v; assert.ok(v1, "a visitor gets a token"); assert.match(r.body.name, /^Visitor \d{3}$/);
    const vn = r.body.name; clock += 130e3; r = await call("POST", { act: "found", k: r.body.k, at: r.body.spot, v: v1 }); assert.ok(r.body.points > 0);
    r = await call("POST", { act: "start", v: v1 }); assert.equal(r.body.v, undefined, "a visitor keeps their token"); assert.equal(r.body.name, vn);
    r = await call("POST", { act: "start", v: v1.slice(0, -2) + "xx" }); assert.ok(r.body.v && r.body.name !== vn, "a forged token is a new visitor");
    const nums = store.hallway_lost_visitors.map(x => x.n); assert.ok(nums.every(n => n >= 1 && n < 1000), "three digits");
    /* random numbers, not counting up: a run of new visitors */
    net = null; const many = []; for (let i = 0; i < 30; i++) { r = await call("POST", { act: "start" }); many.push(+r.body.name.slice(8)); } assert.equal(new Set(many).size, many.length, "each number once"); assert.ok(many.some((n, i) => i && n < many[i - 1]), "not in order");
    net = "netB"; for (let i = 0; i < 10; i++) await call("POST", { act: "start" }); r = await call("POST", { act: "start" }); assert.equal(r.status, 429, "new visitors capped per network per hour");
    /* (9 Nov scan, finding 3) a start keeps a Visitor's number; one let go while they were away (the TTL) gets them a new number on the same id */
    const v1Row = store.hallway_lost_visitors.find(x => visitorName(x.n) === vn); const was = v1Row.at; clock += 5e3; r = await call("POST", { act: "start", v: v1 }); assert.equal(r.body.name, vn); assert.ok(store.hallway_lost_visitors.find(x => x.v === v1Row.v).at >= was, "the number's kept another while");
    await call("POST", { act: "cancel", v: v1 }); store.hallway_lost_visitors.splice(store.hallway_lost_visitors.indexOf(v1Row), 1);
    r = await call("POST", { act: "start", v: v1 }); assert.ok(r.body.v && r.body.v !== v1, "a new token"); const back = store.hallway_lost_visitors.find(x => x.v === v1Row.v); assert.ok(back, "on the same id"); assert.equal(r.body.name, visitorName(back.n));
    await call("POST", { act: "cancel", v: r.body.v });
    /* a full three-digit space: a few tries, then four digits, and the next one goes straight there */
    const keep = store.hallway_lost_visitors.slice(); store.hallway_lost_visitors.length = 0; for (let n = 1; n < 1000; n++) store.hallway_lost_visitors.push({ n, v: "f".repeat(16) });
    net = null; inserts = 0; r = await call("POST", { act: "start" }); assert.match(r.body.name, /^Visitor \d{4}$/, "four digits once three are gone"); assert.ok(inserts <= 7, "a few tries, not 30: " + inserts);
    inserts = 0; r = await call("POST", { act: "start" }); assert.ok(inserts <= 1, "a full size is skipped for a while: " + inserts);
    store.hallway_lost_visitors.length = 0; store.hallway_lost_visitors.push(...keep);
    /* the board: players and visitors, banned players off, visitor's own row */
    me = { id: "p2" }; r = await call("POST", { act: "start" }); clock += 25e3; await findIt(r.body);
    /* (10 Nov scan, server finding 12) a renamed player is on the board under the name they have now */
    { const was = players.p1.nick; players.p1.nick = "Renamed"; r = await call("GET"); assert.ok(r.body.rows.some(x => x.name === "Renamed"), "the board uses today's nickname"); assert.ok(!r.body.rows.some(x => x.name === was), "not the old one"); players.p1.nick = was; }
    me = null; r = await call("GET", undefined, {}, { v: v1 }); assert.ok(r.body.rows.some(x => x.name === vn && x.visitor && x.id === null), "visitors on the board, with no id"); assert.ok(!r.body.me || r.body.me.name !== vn, "the old ?v= in the address is no longer read (1 Dec 2026)");
    r = await call("GET", undefined, { "x-hallway-visitor": v1 }); assert.equal(r.body.me && r.body.me.name, vn, "the token in its header (9 Nov scan, finding 11)");
    assert.ok(r.body.rows.filter(x => !x.visitor).every(x => /^pub-/.test(x.id)), "public ids only");
    banned.add("p2"); r = await call("GET"); assert.ok(!r.body.rows.some(x => x.name === "Zed"), "banned players off the board"); banned.clear();
    /* (9 Nov scan, finding 9) your own rank leaves out banned players, as the board does: on the board and below it */
    { const wk = store.hallway_lost[0].week, saved = store.hallway_lost.slice(); store.hallway_lost.length = 0; players.pb = { nick: "Bad" };
      store.hallway_lost.push({ playerId: "pb", week: wk, points: 9000, name: "Bad" }, { playerId: "p2", week: wk, points: 5000, name: "Zed" });
      for (let i = 0; i < 40; i++) { players["q" + i] = { nick: "Q" + i }; store.hallway_lost.push({ playerId: "q" + i, week: wk, points: 4000 - i, name: "Q" + i }); }
      banned.add("pb"); me = { id: "p2" }; r = await call("GET"); assert.equal(r.body.rows[0].name, "Zed"); assert.equal(r.body.me.rank, 1, "first on the board, first in your own row");
      me = { id: "q39" }; r = await call("GET"); assert.equal(r.body.me.rank, 41, "below the board: the banned one above isn't counted");
      banned.clear(); store.hallway_lost.length = 0; store.hallway_lost.push(...saved); }
    /* a signed-in player with no nickname plays as a Visitor */
    me = { id: "p3" }; net = "netC"; r = await call("POST", { act: "start" }); assert.match(r.body.name, /^Visitor/); assert.ok(r.body.v);
    /* the day's cap */
    /* an hour into a fresh UTC day: 25 finds two minutes apart (the closed desk) mustn't run past midnight, where the cap starts again */
    me = { id: "p1" }; clock = Math.ceil(clock / 864e5) * 864e5 + 3600e3; let capped = false; for (let i = 0; i < 25; i++) { r = await call("POST", { act: "start" }); clock += 30e3; r = await findIt(r.body); if (r.body.capped) capped = true; }
    assert.ok(capped, "past the day's cap a find doesn't go on the board");
    refuse = { statusCode: 403, body: JSON.stringify({ error: "banned" }) }; r = await call("POST", { act: "start" }); assert.equal(r.status, 403, "banned refused"); refuse = null;
    r = await call("POST", { act: "found", k: "<b>", at: { level: "g", x: 1, y: 1 } }); assert.equal(r.status, 400, "bad ids refused");
    r = await call("POST", { act: "start" }, { origin: "https://evil.test" }); assert.equal(r.status, 403, "other sites refused");
    r = await call("POST", { act: "nonsense" }); assert.equal(r.status, 400);
    /* (10 Nov scan, server finding 7) closed: no searches */
    /* (24 Dec 2026) with the Hallway's Christmas on, the places a tree, presents or tinsel cover aren't dealt; off, they are; and never nothing at all */
    { const U = fn._for.uncovered, at = (level, x, y) => ({ level, x, y, skip: [] }), list = [at("F1", 19, 27), at("F2", 176, -19), at("F3", 133, -31), at("F3", 19, 27), at("G", 5, 6)];
      assert.equal(U(list, false).length, 5, "Christmas off: every place"); assert.deepStrictEqual(U(list, true).map(s => s.level + s.x), ["F319", "G5"], "on: the covered ones are left out, by floor too");
      assert.equal(U(list.slice(0, 1), true).length, 1, "a covered place rather than none");
      const O = require("../netlify/functions/_hallway-open"), db = { collection: () => ({ findOne: async () => store.settings[0] }) };
      O._reset(); assert.equal(await O.hallwayXmas(db), false, "off unless it's switched on"); store.settings[0].hallwayXmas = true; O._reset(); assert.equal(await O.hallwayXmas(db), true); delete store.settings[0].hallwayXmas; O._reset(); }
    { store.settings[0].hallwayState = "maintenance"; require("../netlify/functions/_hallway-open")._reset(); const r2 = await call("POST", { act: "start" }); assert.equal(r2.status, 403, "closed: refused"); store.settings[0].hallwayState = "live"; require("../netlify/functions/_hallway-open")._reset(); }
    /* (29 Nov launch scan, his approvals) */
    { const prog = id => store.hallway_progress.find(x => x.playerId === id), seenOf = id => store.hallway_lost_seen.find(x => x.playerId === id);
      players.h1 = { nick: "Hinty" }; players.g1 = { nick: "Guesty" }; players.g2 = { nick: "Other" };
      /* (18 Dec 2026, the bug scan) signed in with no nickname: every hand-in goes on the account's record, the board row stays the Visitor's, and a
         nickname chosen later counts nothing twice. Signed out, no account's record is touched */
      { players.n1 = { nick: "" }; me = { id: "n1" }; net = "netN"; let v, pts = 0;
        for (let i = 0; i < 3; i++) { r = await call("POST", { act: "start", v }); v = r.body.v || v; clock += 30e3; const o = r.body, open = store.hallway_lost_open.find(x => x.playerId === "visitor:" + readV(v)); clock = Math.max(clock, open.t0 + 60e3);
            r = await call("POST", { act: "found", k: o.k, at: { level: o.spot.level, x: o.spot.x, y: o.spot.y }, v }); assert.equal(r.status, 200); pts += r.body.points; }
        assert.equal(prog("n1").lost.streak, 3, "all three on the account"); assert.equal(prog("n1").lost.points, pts); assert.ok(prog("n1").lost.best > 0);
        assert.equal(prog("visitor:" + readV(v)), undefined); assert.ok(!store.hallway_lost.some(x => x.playerId === "n1"), "the board row is the Visitor's"); assert.equal(store.hallway_lost.find(x => x.playerId === "visitor:" + readV(v)).finds, 3);
        /* (26 Dec 2026) a page whose shelf missed one is told them, as anybody is: this Visitor's list is what they're dealt from */
        { const row = store.hallway_lost_seen.find(x => x.playerId === "visitor:" + readV(v)), mine = row.ks.filter(k => isDuck(k)).sort(); assert.equal(mine.length, 3);
          r = await call("POST", { act: "start", v }); assert.deepStrictEqual(r.body.shelf.slice().sort(), mine, "no nickname: their ducks are named too"); await call("POST", { act: "cancel", v });
          row.foldedInto = "somebody"; r = await call("POST", { act: "start", v }); assert.deepStrictEqual(r.body.shelf, [], "not once they're another account's"); await call("POST", { act: "cancel", v }); delete row.foldedInto; }
        players.n1.nick = "Named"; r = await call("POST", { act: "start", v }); assert.equal(r.body.name, "Named"); assert.equal(prog("n1").lost.streak, 3, "a nickname adds nothing"); assert.equal(prog("n1").lost.points, pts); assert.equal(seenOf("n1").ks.length, 3, "what was found comes along");
        r = await findIt(r.body, { v }); assert.equal(r.status, 200); assert.equal(prog("n1").lost.streak, 4, "then one more, once");
        const before = store.hallway_progress.length; me = null; net = "netO"; r = await call("POST", { act: "start" }); clock += 70e3; r = await findIt(r.body, { v: r.body.v }); assert.equal(r.status, 200); assert.equal(store.hallway_progress.length, before, "signed out: nobody's record"); }
      /* a clue asked for after leaving, or after the clock ran out, isn't counted; taken up again, it is */
      me = { id: "h1" }; r = await call("POST", { act: "start" }); const hs = r.body; await call("POST", { act: "cancel" });
      r = await call("POST", { act: "hint" }); assert.equal(r.status, 409, "no clue counted on a search left"); assert.equal(store.hallway_lost_open.find(x => x.playerId === "h1").hints, 0);
      r = await call("POST", { act: "start" }); assert.equal(r.body.resumed, true); r = await call("POST", { act: "hint" }); assert.equal(r.body.hints, 1, "taken up again: counted");
      clock += 1000e3; r = await call("POST", { act: "hint" }); assert.equal(r.status, 409, "not after the clock ran out"); void hs;
      /* a signed-in player's found list never expires; a Visitor's does */
      r = await call("POST", { act: "start" }); clock += 30e3; r = await findIt(r.body); assert.equal(r.status, 200); assert.equal(seenOf("h1").at, undefined, "no expiry on a player's row");
      /* their record is added to on the server, so two tabs can't lose a find: points, best, how many brought back, rev */
      { const p = clone(prog("h1")); assert.ok(p, "a record made"); assert.equal(p.lost.points, r.body.points); assert.equal(p.lost.best, r.body.points); assert.equal(p.lost.streak, 1); assert.equal(p.rev, 1);
        r = await call("POST", { act: "start" }); clock += 30e3; const r2 = await findIt(r.body); assert.equal(prog("h1").lost.points, p.lost.points + r2.body.points, "added, not the larger of two totals"); assert.equal(prog("h1").lost.streak, 2); assert.equal(prog("h1").rev, 2, "rev goes up, so a progress save that read before retries"); }
      /* late: brought back, no points */
      { const was = prog("h1").lost.points; r = await call("POST", { act: "start" }); const lt = r.body; clock += 1000e3; r = await findIt(lt); assert.equal(r.body.late, true); assert.equal(prog("h1").lost.points, was, "late: no points"); assert.equal(prog("h1").lost.streak, 3, "but brought back"); }
      /* a guest's ducks follow them into their account, once, and only into the first account */
      me = null; net = "netG"; r = await call("POST", { act: "start" }); const gv = r.body.v, gk = r.body.k, vid = "visitor:" + readV(gv); clock += 130e3; r = await call("POST", { act: "found", k: gk, at: r.body.spot, v: gv });
      assert.equal(r.status, 200, "the guest hands one in"); assert.ok(seenOf(vid).at, "a Visitor's row still expires"); assert.equal(prog(vid), undefined, "no record for a Visitor");
      me = { id: "g1" }; r = await call("POST", { act: "start", v: gv }); assert.equal(r.status, 200); assert.ok(seenOf("g1").ks.includes(gk), "the guest's duck is the account's now"); assert.notEqual(r.body.k, gk, "not sent for it again"); assert.equal(seenOf("g1").at, undefined);
      await call("POST", { act: "cancel" });
      me = { id: "g2" }; r = await call("POST", { act: "start", v: gv }); assert.ok(!(seenOf("g2") && seenOf("g2").ks.includes(gk)), "the same token can't fill another account");
      await call("POST", { act: "cancel" });
      me = { id: "g1" }; r = await call("POST", { act: "start", v: gv.slice(0, -2) + "xx" }); assert.equal(r.status, 200, "a forged token is ignored, not an error");
      me = { id: "h1" }; const hKs = seenOf("h1").ks.length; r = await call("POST", { act: "start", v: gv }); assert.equal(seenOf("h1").ks.length, hKs, "nor any other");
      await call("POST", { act: "cancel" });
      /* (30 Nov 2026 scan, item 36, his approval) a guest who signs in mid-search hands it in on the account: the search comes with them, on its
         own clock and clues, once; it doesn't come over a search of their own, a forged token, or one that's run out */
      players.g3 = { nick: "Midway" }; players.g4 = { nick: "Second" }; const openOf = id => store.hallway_lost_open.find(x => x.playerId === id);
      me = null; net = "netM"; r = await call("POST", { act: "start" }); const mv = r.body.v, ms = r.body, mvid = "visitor:" + readV(mv); clock += 20e3; r = await call("POST", { act: "hint", v: mv }); assert.equal(r.body.hints, 1);
      const mt0 = openOf(mvid).t0; clock += 120e3;
      me = { id: "g3", iat: Math.floor(clock / 1000) }; r = await call("POST", { act: "found", k: ms.k, at: ms.spot, v: mv }); assert.equal(r.status, 200, "handed in on the account, not 'Not counted'"); assert.ok(r.body.points > 0, "and it scores");
      assert.equal(r.body.hints, 1, "its clue came with it"); assert.equal(r.body.secs, Math.round((clock - mt0) / 1000), "on its own clock"); assert.equal(openOf(mvid), undefined, "gone from the guest");
      assert.ok(seenOf("g3").ks.includes(ms.k), "on the account's found list"); assert.equal(prog("g3").lost.streak, 1, "and in the account's record");
      r = await call("POST", { act: "found", k: ms.k, at: ms.spot, v: mv }); assert.equal(r.status, 200); assert.equal(r.body.repeat, true, "asked again: the same answer"); assert.equal(prog("g3").lost.streak, 1, "only once");
      /* the account's own search stands: the guest's stays the guest's */
      me = null; r = await call("POST", { act: "start", v: mv }); const ms2 = r.body; assert.ok(openOf(mvid), "a second guest search");
      me = { id: "g4" }; r = await call("POST", { act: "start" }); const own = r.body; r = await call("POST", { act: "hint", v: mv }); assert.equal(openOf("g4").k, own.k, "their own search is kept"); assert.ok(openOf(mvid), "the guest's isn't taken over it");
      await call("POST", { act: "cancel" }); clock += 1000e3;
      r = await call("POST", { act: "hint", v: mv.slice(0, -2) + "xx" }); assert.ok(openOf(mvid), "a forged token takes nothing");
      r = await call("POST", { act: "start", v: mv }); assert.ok(!r.body.resumed && r.body.k !== undefined, "a run-out guest search isn't carried: a fresh one"); assert.ok(openOf(mvid), "and the run-out one is left where it was"); void ms2;
      await call("POST", { act: "cancel" });
      /* (1 Dec 2026, the owner's; bug scan hallway-server #1) no re-roll: a search started signed out AFTER the session began isn't carried,
         by start, hint or found; the player simply has no search, and the Visitor's stays where it was. One from before the sign-in is. */
      players.g5 = { nick: "Roller" }; const signedAt = Math.floor(clock / 1000); clock += 5e3;
      me = null; net = "netR"; const rolls = []; for (let i = 0; i < 3; i++) { r = await call("POST", { act: "start" }); rolls.push({ v: r.body.v, k: r.body.k, spot: r.body.spot, vid: "visitor:" + readV(r.body.v) }); }
      me = { id: "g5", iat: signedAt }; clock += 130e3;
      r = await call("POST", { act: "found", k: rolls[0].k, at: rolls[0].spot, v: rolls[0].v }); assert.equal(r.status, 409, "a search started after the sign-in isn't handed in on the account"); assert.ok(openOf(rolls[0].vid), "it stays the Visitor's");
      r = await call("POST", { act: "hint", v: rolls[1].v }); assert.equal(r.status, 409, "nor carried by a clue"); assert.equal(openOf("g5"), undefined, "the player has no search"); assert.ok(openOf(rolls[1].vid));
      r = await call("POST", { act: "start", v: rolls[2].v }); assert.equal(r.status, 200); assert.ok(!r.body.resumed, "a start gives a fresh search of their own, not the chosen one"); assert.ok(openOf(rolls[2].vid), "the chosen one stays the Visitor's");
      await call("POST", { act: "cancel" }); clock += 1000e3;
      me = null; r = await call("POST", { act: "start", v: rolls[0].v }); const pre = r.body; clock += 20e3;
      me = { id: "g5", iat: Math.floor(clock / 1000) }; clock += 110e3; r = await call("POST", { act: "found", k: pre.k, at: pre.spot, v: rolls[0].v }); assert.equal(r.status, 200, "a search from before this sign-in still comes with them"); assert.equal(openOf(rolls[0].vid), undefined);
      me = null; r = await call("POST", { act: "start", v: rolls[1].v }); clock += 130e3; const noIat = r.body;
      { const row = store.hallway_lost_seen.find(x => x.playerId === "g5"); if (row) delete row.last; }      // or, now and then, it's their own last hand-in, the same coin at the same spot
      me = { id: "g5" }; r = await call("POST", { act: "found", k: noIat.k, at: noIat.spot, v: rolls[1].v }); assert.equal(r.status, 409, "a session that can't say when it began carries nothing");
      me = { id: "p1" }; net = "netA"; }
    /* (29 Nov 2026, his) hustle's seat: one clock for everybody, a new seat every 60 to 120 minutes, never the same one twice running */
    { const { hustleSlot, HUSTLE_EPOCH } = require(path.join(__dirname, "hallway-editor", "live-lost.js"));
      for (const n of [2, 3, 7]) { let t = HUSTLE_EPOCH + 37 * 864e5 + 12345, prev = null; const used = new Set();
        for (let i = 0; i < 400; i++) { const s = hustleSlot(t, n), len = (s.to - s.from) / 60e3; assert.ok(len >= 60 && len <= 120 && Number.isInteger(len), "60 to 120 whole minutes: " + len); assert.ok(s.from <= t && t < s.to, "the time is inside its stretch"); assert.ok(s.seat >= 0 && s.seat < n);
          if (prev) { assert.equal(s.from, prev.to, "stretches meet"); assert.notEqual(s.seat, prev.seat, "never the same seat twice running"); } used.add(s.seat);
          assert.deepStrictEqual(hustleSlot(s.from + 1, n), hustleSlot(s.to - 1, n), "the same all through a stretch"); prev = s; t = s.to; }
        assert.equal(used.size, n, "every seat gets a turn"); }
      const t = Date.UTC(2026, 11, 3, 15, 7); assert.deepStrictEqual(hustleSlot(t, 5), hustleSlot(t, 5), "the same answer every time"); delete require.cache[require.resolve(path.join(__dirname, "hallway-editor", "live-lost.js"))];
      assert.deepStrictEqual(require(path.join(__dirname, "hallway-editor", "live-lost.js")).hustleSlot(t, 5), hustleSlot(t, 5), "and on another page (a fresh load)");
      assert.equal(hustleSlot(t, 1).seat, 0, "one seat: always that one"); }
    /* (29 Nov 2026, his) Vincent's walk from Mirage Manor to the Theatredrome: one clock for everybody, every 60 to 120 minutes; and where a
       walk has got to, a tile per half second, as the Habbo walks (live-vincent.js) */
    { const V = require(path.join(__dirname, "hallway-editor", "live-vincent.js")), { vincentSlot, V_EPOCH, along, lengthOf, MS_PER_TILE } = V;
      let t = V_EPOCH + 11 * 864e5 + 777, prev = null; const lens = new Set();
      for (let i = 0; i < 400; i++) { const s = vincentSlot(t), len = (s.to - s.from) / 60e3; assert.ok(len >= 60 && len <= 120 && Number.isInteger(len), "60 to 120 whole minutes: " + len); assert.ok(s.from <= t && t < s.to, "the time is inside its stretch");
        if (prev) { assert.equal(s.from, prev.to, "stretches meet"); assert.equal(s.i, prev.i + 1, "numbered in turn"); } lens.add(len);
        assert.deepStrictEqual(vincentSlot(s.from + 1), vincentSlot(s.to - 1), "the same all through a stretch"); prev = s; t = s.to; }
      assert.ok(lens.size > 20, "not always the same gap");
      const t1 = Date.UTC(2026, 11, 3, 15, 7), a = vincentSlot(t1); assert.deepStrictEqual(vincentSlot(t1), a, "the same answer every time");
      assert.deepStrictEqual(vincentSlot(Date.UTC(2026, 11, 3, 9)) && vincentSlot(t1), a, "asked earlier first, the same"); delete require.cache[require.resolve(path.join(__dirname, "hallway-editor", "live-vincent.js"))];
      assert.deepStrictEqual(require(path.join(__dirname, "hallway-editor", "live-vincent.js")).vincentSlot(t1), a, "and on another page (a fresh load)");
      assert.equal(vincentSlot(V_EPOCH - 1).i, -1, "nothing before the clock starts");
      { const { hustleSlot } = require(path.join(__dirname, "hallway-editor", "live-lost.js")); let same = 0; for (let k = 0, u = V_EPOCH; k < 50; k++) { const v = vincentSlot(u); if (hustleSlot(u, 3).from === v.from) same++; u = v.to; } assert.ok(same < 5, "his clock isn't hustle's"); }
      /* along: a straight step, a diagonal, an L; the frames run at 84 ms; at the end he stands (or sits) facing the way he came */
      const L = { id: "F" }, pts = [{ l: L, x: 0, y: 0, z: 0 }, { l: L, x: 1, y: 0, z: 0 }, { l: L, x: 2, y: 1, z: 0 }, { l: L, x: 2, y: 3, z: 8 }];
      assert.equal(lengthOf(pts), 4); const t0 = 1e6;
      let q = along(pts, t0, t0); assert.ok(q.walking && q.x === 0 && q.dir === 2, "starts walking east");
      q = along(pts, t0, t0 + MS_PER_TILE * 1.5); assert.ok(Math.abs(q.x - 1.5) < 1e-9 && Math.abs(q.y - .5) < 1e-9 && q.dir === 3, "half way down the diagonal, facing south east");
      q = along(pts, t0, t0 + MS_PER_TILE * 3); assert.ok(q.x === 2 && Math.abs(q.y - 2) < 1e-9 && Math.abs(q.z - 4) < 1e-9 && q.dir === 4, "the height eased along");
      assert.equal(along(pts, t0, t0 + 84 * 5 + 1).frame, 1, "frame 5 of the legs is the second picture"); q = along(pts, t0, t0 + MS_PER_TILE * 9); assert.ok(q.done && !q.walking && q.x === 2 && q.y === 3 && q.dir === 4, "arrived, standing");
      const sat = [...pts.slice(0, 2), { l: L, x: 2, y: 0, z: 3, seat: { dir: 6 } }]; q = along(sat, t0, t0 + 5e3); assert.ok(q.done && q.seat && q.dir === 6, "sat, facing the way the seat does");
      assert.ok(along(pts, t0, t0 - 5e3).x === 0, "before it starts: at the start"); }
    /* the search log (30 Nov 2026, _hallway-search-log.js): a row a search, its legs, clues, leaving, and how it ended */
    { const L = store.hallway_lost_log, { statusOf } = require(path.join(__dirname, "..", "netlify", "functions", "_hallway-search-log.js"));
      assert.ok(L.length >= 20, "searches logged: " + L.length);
      assert.ok(L.every(r => r.playerId && r.t0 && r.legs && r.legs.length >= 1 && r.legs.length === (r.swaps || 0) + 1 && r.k === r.legs[r.legs.length - 1].k), "each row's legs match its swaps, and its thing is the last leg's");
      const h = L.find(r => r.outcome === "handed"); assert.ok(h && h.secs > 0 && h.points > 0 && h.endAt, "a hand-in, timed and scored");
      assert.equal(h.points, pointsFor(h.secs, h.clueAt.length), "its points are the clues and time it logged");
      assert.ok(L.some(r => r.clueAt.length), "clues logged with their time"); assert.ok(L.some(r => r.swaps > 0), "swaps logged");
      assert.ok(L.some(r => r.cancels > 0), "leaving logged"); assert.ok(L.some(r => r.resumes > 0), "coming back logged");
      assert.ok(L.some(r => r.carriedFrom && r.carriedFrom.startsWith("visitor:") && !r.visitor), "a guest's search moved to their account");
      assert.ok(L.some(r => r.visitor && r.playerId.startsWith("visitor:")), "Visitors logged");
      assert.ok(L.some(r => r.outcome === "capped"), "past the day's cap, logged as such");
      const T = 1e9; assert.equal(statusOf({ t0: T }, T + 1000), "live"); assert.equal(statusOf({ t0: T }, T + 921e3), "missed");
      assert.equal(statusOf({ t0: T, lastCancel: T + 5e3 }, T + 921e3), "left"); assert.equal(statusOf({ t0: T, lastCancel: T + 5e3, lastResume: T + 9e3 }, T + 921e3), "missed"); assert.equal(statusOf({ t0: T, outcome: "handed" }, T + 2e6), "handed"); }
    /* the owner's own searches are not logged (1 Dec 2026; _not-tracked.js): his account, by id, starts and hands in with no log row,
       and the game itself still counts it */
    { const NT = require(path.join(__dirname, "..", "netlify", "functions", "_not-tracked.js"));
      me = { id: [...NT.OWNER_PLAYER_IDS][0] }; const before = store.hallway_lost_log.length;
      r = await call("POST", { act: "start" }); assert.equal(r.status, 200, "the owner can still play"); clock += 30e3; const f = await findIt(r.body);
      assert.equal(f.status, 200, "and hand in"); assert.equal(store.hallway_lost_log.length, before, "but no search log row is written for him"); }
    Date.now = realNow; console.log("hallway-lost: all good (" + THINGS.length + " things, first find " + first + ")");
})().catch(e => { console.error(e); process.exit(1); });
