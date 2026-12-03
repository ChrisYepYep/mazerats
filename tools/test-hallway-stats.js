/* The Warren's Hallway section (netlify/functions/_hallway-stats.js and _hallway-log-stats.js, through
   admin-hallway.js; Activity's Hallway tab until 30 Nov 2026) against an in-memory database seeded like a few weeks of play: signed-in
   players and Visitors, finds, misses, visits left mid-search, clues, swaps, coins, the key.
   Nothing here reaches the real database (local dev points at production Mongo).
   node tools/test-hallway-stats.js */
"use strict";
const Module = require("module"), path = require("path"), assert = require("assert");
process.env.SESSION_SECRET = "test-secret-only";

/* ---- a small in-memory database: what these reads use, no more */
const store = {};
const get = (d, k) => k.split(".").reduce((o, p) => (o == null ? undefined : o[p]), d);
const cmp = (a, b) => { const x = a instanceof Date ? +a : a, y = b instanceof Date ? +b : b; return x < y ? -1 : x > y ? 1 : 0; };
const test = (val, c) => {
    if (c && typeof c === "object" && !(c instanceof Date) && !Array.isArray(c)) {
        return Object.entries(c).every(([op, a]) =>
            op === "$in" ? a.some(x => x === (val === undefined ? null : val)) :
            op === "$gt" ? val != null && cmp(val, a) > 0 :
            op === "$gte" ? val != null && cmp(val, a) >= 0 :
            op === "$exists" ? (val !== undefined) === !!a : false);
    }
    return val === c;
};
const matches = (d, q) => Object.entries(q || {}).every(([k, v]) => test(get(d, k), v));
const sortBy = (rows, s) => { const e = Object.entries(s || {}); return rows.sort((a, b) => { for (const [f, dir] of e) { const c = cmp(get(a, f), get(b, f)); if (c) return dir < 0 ? -c : c; } return 0; }); };
const project = (d, p) => { if (!p || Object.values(p).every(v => !v)) return d; const o = {}; for (const [k, v] of Object.entries(p)) if (v && k !== "_id") { const x = get(d, k); if (x !== undefined) { const parts = k.split("."); let t = o; parts.slice(0, -1).forEach(q => { t = t[q] = t[q] || {}; }); t[parts[parts.length - 1]] = x; } } return o; };
let reads = 0;
const coll = name => ({
    find(q, opt = {}) {
        let s = null, l = 0;
        const c = { sort(x) { s = x; return c; }, limit(n) { l = n; return c; }, async toArray() { reads++; let r = (store[name] || []).filter(d => matches(d, q)); if (s) sortBy(r, s); if (l) r = r.slice(0, l); return r.map(d => project(d, opt.projection)); } };
        return c;
    },
    async countDocuments(q) { return (store[name] || []).filter(d => matches(d, q)).length; },
    aggregate(p) {
        return { async toArray() { let r = (store[name] || []).slice(); for (const st of p) { if (st.$match) r = r.filter(d => matches(d, st.$match)); if (st.$sort) sortBy(r, st.$sort); if (st.$limit) r = r.slice(0, st.$limit); if (st.$project) r = r.map(d => project(d, st.$project)); } return r; } };
    }
});
const db = { collection: n => coll(n) };

/* ---- the modules, with the database and auth faked */
let ROLE = "owner";
const fakes = {
    "./_db": { getDb: async () => db, ensureUniqueIndex: async () => {}, ensureTtlIndex: async () => {} },
    "./_auth": {
        isAuthorized: e => e.headers["x-admin-token"] === "good", roleOf: async () => ROLE,
        UNAUTHORIZED: { statusCode: 401, headers: {}, body: "{}" }, AUTH_UNAVAILABLE: { statusCode: 503, headers: {}, body: "{}" },
        forbidden: m => ({ statusCode: 403, headers: {}, body: JSON.stringify({ error: m }) })
    },
    "./_errors": { withErrorReporting: (n, f) => f },
    /* the Hallway section (30 Nov 2026): a small published map, and which of its spots can be dealt */
    "./_hallway-map": { publishedMap: async () => TEST_MAP },
    "./hallway-lost": { _for: { spotsOf: m => (m.lostSpots || []).filter(q => !q.boxedIn) } }
};
const TEST_MAP = { levels: [{ id: "G", name: "Ground", k: 0, cells: ["0,0", "1,0", "0,1", "1,1", "5,5"] }, { id: "F1", name: "Floor 1", k: 1, cells: ["0,0"] }, { id: "B", name: "Basement", k: -1, cells: ["0,0"] }],
    lostSpots: [{ level: "G", x: 1, y: 1 }, { level: "G", x: 2, y: 2 }, { level: "G", x: 3, y: 1 }, { level: "F1", x: 0, y: 0 }, { level: "G", x: 10, y: 10, boxedIn: true }, { level: "B", x: 0, y: 0 }] };
const load0 = Module._load;
Module._load = function (req, parent, ...r) { if (fakes[req] && parent && /netlify[\\/]functions/.test(parent.filename)) return fakes[req]; return load0.call(this, req, parent, ...r); };
const FN = path.join(__dirname, "..", "netlify", "functions");
const HS = require(path.join(FN, "_hallway-stats.js"));
const section = require(path.join(FN, "admin-hallway.js"));
const LS = require(path.join(FN, "_hallway-log-stats.js"));

/* ---- the seed: a fixed "now", Sunday 29 Nov 2026 18:00 UTC; the week began Mon 23 Nov */
const NOW = Date.UTC(2026, 10, 29, 18, 0, 0);
const DAY = 864e5, MIN = 60e3;
const ev = [];
const add = (session, atMs, name) => ev.push({ session, at: new Date(atMs), name, label: "" });
let sn = 0;
/* one visit: [ ["start", minuteOffset], ["clue", m], ... ] from t (ms) */
const visit = (t, steps, open = true) => { const s = "s" + (++sn); if (open) add(s, t, "hallway-open"); for (const [what, m] of steps) add(s, t + m * MIN, what.startsWith("hallway") ? what : "hallway_lost_" + what); return s; };
const d = n => NOW - n * DAY;          // n days ago, at 18:00

// Day 0 (today): two clean finds, one with a clue, one missed, one left mid-search
visit(d(0) - 3 * 3600e3, [["start", 0], ["found", 3], ["handed", 4]]);                                   // 240 s, 0 clues
visit(d(0) - 2 * 3600e3, [["start", 0], ["clue", 2], ["found", 5], ["handed", 6]]);                      // 360 s, 1 clue
visit(d(0) - 1 * 3600e3, [["start", 0], ["swap", 1], ["clue", 3], ["clue", 5], ["missed", 16]]);        // missed, 2 clues, 1 swap
visit(d(0) - 0.5 * 3600e3, [["start", 0], ["clue", 1]]);                                                  // left
// Day 1: two searches in one visit (the first replaced), a slow find with three clues and two swaps
visit(d(1), [["start", 0], ["start", 2], ["swap", 3], ["swap", 4], ["clue", 5], ["clue", 6], ["clue", 7], ["found", 11], ["handed", 12]]);    // left + 600 s, 3 clues
// Day 3: the key, the gallery, the arcade, a hunt; a find
visit(d(3), [["hallway_key_found", 1], ["hallway_gallery_enter", 2], ["hallway_gallery_placard", 3], ["hallway_arcade_pura", 4], ["hallway_arcade_ff", 5], ["hallway_scrap", 6], ["hallway_clue", 7], ["hallway_hunt_done", 8]]);
visit(d(3) + 3600e3, [["start", 0], ["found", 2], ["handed", 2.5]]);                                     // 150 s
// Day 10 (outside 7 days): a find
visit(d(10), [["start", 0], ["found", 4], ["handed", 5]]);
// A hand-in whose start was before the visit (taken up again): no start in it
visit(d(2), [["handed", 1]], false);
// Rows with no session still count per day
ev.push({ at: new Date(d(2)), name: "hallway_lost_start", label: "" });
store.site_events = ev;

const W0 = "2026-11-23", W1 = "2026-11-16", W2 = "2026-11-09";
store.players = [{ id: "p1", nick: "RatOne" }, { id: "p2", nick: "Squeak" }, { id: "p3", nick: "Banned Bob" }, { id: "p4", nick: "" }];
store.bans = [{ kind: "player", value: "p3", level: "hard", reason: "x" }];
store.hallway_lost = [
    { playerId: "p1", name: "OldNick", week: W0, points: 4000, finds: 4, best: 1300, at: "2026-11-28T10:00:00Z" },
    { playerId: "p1", name: "OldNick", week: W1, points: 2500, finds: 3, best: 1200, at: "2026-11-20T10:00:00Z" },
    { playerId: "p2", name: "Squeak", week: W0, points: 1100, finds: 1, best: 1100, at: "2026-11-29T10:00:00Z" },
    { playerId: "p3", name: "Banned Bob", week: W0, points: 9000, finds: 7, best: 1400, at: "2026-11-27T10:00:00Z" },
    { playerId: "visitor:aaaaaaaaaaaaaaaa", name: "Visitor 042", week: W0, points: 3000, finds: 3, best: 1250, at: "2026-11-26T10:00:00Z" },
    { playerId: "visitor:bbbbbbbbbbbbbbbb", name: "Visitor 517", week: W2, points: 900, finds: 1, best: 900, at: "2026-11-10T10:00:00Z" },
    { playerId: "p4", name: "Gone", week: W2, points: 0, finds: 0, best: 0, at: "2026-11-10T10:00:00Z" }
];
const DUCKS = HS.DUCKS.map(t => t.k);
store.hallway_lost_seen = [
    { playerId: "p1", ks: DUCKS.concat(["CF_1_coin_bronze", "CF_5_coin_silver"]) },        // every duck, and two coins
    { playerId: "p2", ks: DUCKS.slice(0, 10) },
    { playerId: "visitor:aaaaaaaaaaaaaaaa", ks: DUCKS.slice(0, 3) },
    { playerId: "visitor:cccccccccccccccc", ks: DUCKS.slice(0, 40), foldedInto: "p2" }        // counted in p2's, not twice
];
store.hallway_progress = [
    { playerId: "p1", key: true, lost: { coins: { CF_1_coin_bronze: 5, CF_5_coin_silver: 2, CF_10_coin_gold: 1 } }, hunts: { h1: { found: ["c1", "c2"], done: true } } },
    { playerId: "p2", key: false, lost: { coins: { CF_1_coin_bronze: 1 } }, hunts: { h1: { found: ["c1"], done: false } } }
];
store.hallway_lost_open = [
    { playerId: "p1", t0: NOW - 5 * MIN, cancelled: 0 },
    { playerId: "p2", t0: NOW - 4 * MIN, cancelled: NOW - MIN },
    { playerId: "visitor:x", t0: NOW - 40 * MIN, cancelled: 0 }
];

(async () => {
    /* the points sum is hallway-lost.js's own */
    const real = require(path.join(FN, "hallway-lost.js"))._for.pointsFor;
    for (const s of [0, 20, 61, 150, 299, 600, 899, 900, 915, 921, 2000]) for (const h of [0, 1, 2, 3, 5]) assert.strictEqual(HS.pointsFor(s, h), real(s, h), `pointsFor(${s}, ${h})`);
    console.log("pointsFor matches hallway-lost.js: ok");

    const since = new Date(NOW - 7 * DAY);
    const r = await HS.hallwayStats(db, "site_events", since, 60, NOW);
    const L = r.lost, T = L.totals;

    // events per kind in the 7 days (day 10's are outside; the session-less start counts)
    assert.strictEqual(T.started, 8, "starts");        // 4 today + 2 day 1 + 1 day 3 + 1 no-session
    assert.strictEqual(T.handed, 5, "hand-ins");       // 2 today + 1 day 1 + 1 day 3 + 1 orphan
    assert.strictEqual(T.found, 4);
    assert.strictEqual(T.missed, 1);
    assert.strictEqual(T.clues, 7);                    // 1 + 2 + 1 today, 3 on day 1
    assert.strictEqual(T.swaps, 3);
    assert.strictEqual(T.findRate, 62.5);
    // searches put back together: 4 handed in a visit with their start, 1 missed, 2 left (one replaced)
    assert.deepStrictEqual(T.outcomes, { handed: 4, missed: 1, left: 2 });
    assert.strictEqual(T.orphanHanded, 1);
    assert.strictEqual(T.timedFinds, 4);
    assert.strictEqual(T.medianFindSecs, 300, "median of 150, 240, 360, 600");
    const P = (s, h) => HS.pointsFor(s, h);
    assert.strictEqual(T.medianPoints, Math.round((P(240, 0) + P(360, 1)) / 2), "median points");
    assert.strictEqual(T.openNow, 1, "one search running (one left, one too old)");
    // the clue table
    const byC = Object.fromEntries(L.byClues.map(x => [x.clues, x]));
    assert.deepStrictEqual([byC[0].searches, byC[0].handed], [3, 2]);   // 240 s and 150 s found, and the one replaced by a new start
    assert.deepStrictEqual([byC[1].searches, byC[1].handed], [2, 1]);   // the 360 s find, and the visit left after a clue
    assert.deepStrictEqual([byC[2].searches, byC[2].handed], [1, 0]);   // the miss
    assert.deepStrictEqual([byC[3].searches, byC[3].handed], [1, 1]);   // the 600 s find
    assert.strictEqual(byC[3].medianPoints, P(600, 3));
    assert.strictEqual(L.byClues.reduce((n, x) => n + x.searches, 0), 7, "every search in one row of the clue table");
    assert.strictEqual(T.searches, 7);
    const swaps = Object.fromEntries(L.bySwaps.map(x => [x.swaps, x]));
    assert.strictEqual(swaps[2].handed, 1); assert.strictEqual(swaps[1].searches, 1);
    // per day, every day present
    assert.strictEqual(L.byDay.length, 8, "7 days back to today");
    const today = L.byDay[L.byDay.length - 1];
    assert.deepStrictEqual([today.started, today.handed, today.missed, today.clues], [4, 2, 1, 4]);
    assert.strictEqual(L.findTimes.find(b => b.label === "3–5 min").n, 1);
    assert.strictEqual(L.findTimes.find(b => b.label === "Under 3 min").n, 1);
    // visits
    assert.strictEqual(L.visitFunnel.started, 6);
    assert.strictEqual(L.visitFunnel.handed, 4, "the hand-in with no start in its visit isn't one");
    assert.strictEqual(L.visitFunnel.missed, 1);
    console.log("lost property, from the visitor log: ok");

    // the board: this week, banned Bob off it, nicknames now, the Visitor as saved
    assert.deepStrictEqual(r.board.rows.map(x => x.name), ["RatOne", "Visitor 042", "Squeak"]);
    assert.strictEqual(r.board.week, W0);
    assert.strictEqual(r.board.rows[1].visitor, true);
    // all-time finders: Bob first and marked banned, RatOne's weeks added up
    assert.strictEqual(r.top[0].name, "Banned Bob"); assert.strictEqual(r.top[0].banned, true);
    const one = r.top.find(x => x.name === "RatOne");
    assert.deepStrictEqual([one.finds, one.points, one.weeks, one.best], [7, 6500, 2, 1300]);
    assert.ok(!r.top.some(x => x.name === "Gone"), "a row with no points isn't read");
    // who: in the period (weeks from 23 Nov... and 16 Nov, the week the 7 days start in)
    assert.strictEqual(r.who.players, 3); assert.strictEqual(r.who.visitors, 1);
    assert.strictEqual(r.who.playerFinds, 4 + 3 + 1 + 7);
    assert.strictEqual(r.who.visitorFinds, 3);
    assert.strictEqual(r.who.multiWeek, 1);
    console.log("board, finders, players: ok");

    // ducks: p1 has all of them; the folded Visitor isn't counted twice
    assert.strictEqual(r.ducks.total, 47);
    assert.strictEqual(r.ducks.allDucks, 1);
    assert.strictEqual(r.ducks.players, 3);
    assert.strictEqual(r.ducks.rows.find(x => x.k === DUCKS[0]).players, 3);
    assert.strictEqual(r.ducks.rows.find(x => x.k === DUCKS[20]).players, 1);
    assert.strictEqual(r.ducks.perPlayer.find(b => b.label === "All 47").n, 1);
    // coins from the signed-in records
    const coin = Object.fromEntries(r.coins.rows.map(x => [x.k, x]));
    assert.deepStrictEqual([coin.CF_1_coin_bronze.n, coin.CF_1_coin_bronze.players, coin.CF_10_coin_gold.n], [6, 2, 1]);
    console.log("ducks and coins: ok");

    // the rest of the Hallway
    const hw = r.hallway;
    assert.strictEqual(hw.key.events, 1); assert.strictEqual(hw.key.holders, 1);
    assert.strictEqual(hw.vincent.clues, 7);
    assert.strictEqual(hw.gallery.enter, 1); assert.strictEqual(hw.gallery.placard, 1);
    assert.strictEqual(hw.arcade.find(a => a.label === "Pura Panic").n, 1);
    assert.strictEqual(hw.hunts.done, 1);
    assert.deepStrictEqual(hw.hunts.byHunt, [{ id: "h1", started: 2, done: 1 }]);
    assert.strictEqual(hw.visits, 8, "visits with anything Hallway in them, in the 7 days");
    console.log("the rest of the Hallway: ok");

    // "Everything kept": day 10's find is in
    const all = await HS.hallwayStats(db, "site_events", null, 60, NOW);
    assert.strictEqual(all.lost.totals.handed, 6);
    assert.strictEqual(all.lost.byDay[0].day, "2026-11-19");
    assert.strictEqual(all.who.visitors, 2);

    // an empty database: zeros and empty lists, nothing thrown
    const saved = Object.assign({}, store);
    for (const k of Object.keys(store)) store[k] = [];
    const empty = await HS.hallwayStats(db, "site_events", since, 60, NOW);
    assert.strictEqual(empty.lost.totals.started, 0); assert.strictEqual(empty.lost.totals.medianFindSecs, 0);
    assert.strictEqual(empty.board.rows.length, 0); assert.strictEqual(empty.ducks.allDucks, 0);
    assert.strictEqual(empty.ducks.rows.length, 47);
    Object.assign(store, saved);
    console.log("empty database: ok");

    /* the search log (30 Nov 2026, _hallway-log-stats.js): spots, things, players, each search, the flags */
    { const T0 = NOW - 2 * DAY, leg = (k, x, y, lv = "G") => ({ k, spot: { level: lv, x, y }, at: T0 });
      const row = (pid, name, i, legs, extra) => ({ playerId: pid, name, visitor: pid.startsWith("visitor:"), t0: T0 + i * 3600e3, at: new Date(T0), legs, k: legs[legs.length - 1].k, spot: legs[legs.length - 1].spot, clueAt: [], swaps: legs.length - 1, resumes: 0, cancels: 0, ...extra });
      store.hallway_lost_log = [
          row("p1", "Ratty", 0, [leg("duck", 1, 1)], { outcome: "handed", secs: 240, points: 1300, clueAt: [] }),
          row("p1", "Ratty", 1, [leg("duck_devil", 2, 2), leg("duck", 1, 1)], { outcome: "handed", secs: 400, points: 900, clueAt: [60, 200] }),
          row("p2", "Zed", 2, [leg("duck", 2, 2)], {}),
          row("p2", "Zed", 3, [leg("duck", 2, 2)], { lastCancel: T0 + 3 * 3600e3 + 9e3 }),
          row("p2", "Zed", 4, [leg("duck", 2, 2)], { lastCancel: T0 + 4 * 3600e3 + 9e3, lastResume: T0 + 4 * 3600e3 + 99e3 }),
          row("visitor:v9", "Visitor 009", 5, [leg("duckmissing", 0, 0, "F1")], { outcome: "late", secs: 950, points: 0 }),
          { ...row("p1", "Ratty", 0, [leg("duck", 3, 1)], {}), t0: NOW - 60e3 }
      ];
      const r = await LS.logStats(db, new Date(NOW - 7 * DAY), NOW, TEST_MAP, { dealable: TEST_MAP.lostSpots.filter(q => !q.boxedIn) });
      const sp = (x, y, lv = "G") => r.spots.find(q => q.level === lv && q.x === x && q.y === y);
      assert.deepStrictEqual([r.totals.searches, r.totals.handed, r.totals.late, r.totals.missed, r.totals.left, r.totals.live], [7, 2, 1, 2, 1, 1]);
      assert.strictEqual(r.totals.findRate, 50, "3 found of 6 ended"); assert.strictEqual(r.totals.medianSecs, 400);
      assert.strictEqual(sp(2, 2).dealt, 4); assert.strictEqual(sp(2, 2).swappedAway, 1); assert.strictEqual(sp(2, 2).ended, 3); assert.strictEqual(sp(2, 2).found, 0);
      assert.strictEqual(sp(2, 2).flag.k, "never", "sent there three times, never found");
      assert.strictEqual(sp(1, 1).found, 2); assert.strictEqual(sp(1, 1).findRate, 100); assert.ok(!sp(1, 1).flag);
      assert.strictEqual(sp(10, 10).unreachable, true); assert.strictEqual(sp(10, 10).flag.k, "unreachable");
      assert.ok(!r.spots.some(q => q.level === "B"), "the Basement's spots never count");
      assert.strictEqual(sp(3, 1).dealt, 1, "the live one counts as dealt"); assert.strictEqual(sp(3, 1).ended, 0);
      assert.strictEqual(r.live.length, 1); assert.strictEqual(r.live[0].name, "Ratty");
      assert.strictEqual(r.totals.spotsOnMap, 5); assert.strictEqual(r.totals.spotsDealt, 4);
      const ratty = r.players.find(p => p.name === "Ratty"), zed = r.players.find(p => p.name === "Zed");
      assert.deepStrictEqual([ratty.searches, ratty.handed, ratty.live, ratty.clues, ratty.swaps, ratty.points, ratty.findRate], [3, 2, 1, 2, 1, 2200, 100]);
      assert.deepStrictEqual([zed.missed, zed.left, zed.findRate], [2, 1, 0]);
      assert.strictEqual(r.players.find(p => p.visitor).name, "Visitor 009");
      assert.ok(!r.players.some(p => "id" in p || "playerId" in p) && !r.searches.some(q => "playerId" in q), "players by number, never their id");
      const swapped = r.searches.find(q => q.swappedFrom.length); assert.strictEqual(swapped.swappedFrom[0].k, "duck_devil"); assert.strictEqual(swapped.spot.name, "Ground");
      assert.strictEqual(r.items.find(t => t.k === "duck").dealt, 6); assert.strictEqual(r.items.find(t => t.k === "duck_devil").swappedAway, 1);
      assert.strictEqual(r.clueTimes[1], 1); assert.strictEqual(r.clueTimes[3], 1);
      assert.strictEqual(r.levels.filter(l => l.k >= 0).length, 2);
      console.log("search log: ok"); }

    // through the handler: owner only, both halves in the answer
    const call = async (tok, range) => { const x = await section.handler({ httpMethod: "GET", headers: { "x-admin-token": tok }, queryStringParameters: { range } }); return { status: x.statusCode, body: JSON.parse(x.body) }; };
    const ok = await call("good", "30d");
    assert.strictEqual(ok.status, 200); assert.ok(ok.body.overview && ok.body.overview.lost, "the overview in the answer"); assert.ok(ok.body.log && ok.body.log.spots.length, "the log in the answer");
    assert.strictEqual((await call("bad", "7d")).status, 401);
    ROLE = "admin"; assert.strictEqual((await call("good", "7d")).status, 403); ROLE = "owner";
    // a read that fails is that half's note only
    const realColl = db.collection;
    db.collection = n => { if (n === "hallway_lost") throw new Error("down"); return realColl(n); };
    const down = await call("good", "7d");
    db.collection = n => { if (n === "hallway_lost_log") throw new Error("down"); return realColl(n); };
    const down2 = await call("good", "7d");
    db.collection = realColl;
    assert.strictEqual(down.status, 200); assert.ok(down.body.overview.error); assert.ok(down.body.log && !down.body.log.error);
    assert.ok(down2.body.log.error); assert.ok(down2.body.overview.lost);
    console.log("admin-hallway: ok");
    console.log("ALL OK");
})().catch(e => { console.error("FAILED", e); process.exit(1); });
