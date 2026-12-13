/* The Hallway's progress store against a fake database: nothing here can reach the real one (local dev points at production Mongo, so this replaces _db, _player and _bans before the function loads).
   node tools/test-hallway-progress.js */
let siteState = "live";
const Module = require("module"), path = require("path"), assert = require("assert");
const docs = new Map(); let refuse = null, me = { id: "p1" }, indexed = 0, clock = Date.UTC(2026, 10, 8, 12), MAP = { levels: [{ id: "g", k: 0 }], hunts: [{ id: "keys", clues: [{}, {}, {}] }, { id: "quick", clues: [{}, {}] }] };
const realNow = Date.now; Date.now = () => clock;
const col = {
    async countDocuments(q) { const k = Object.keys(q)[0].split(".")[1]; let n = 0; for (const d of docs.values()) if (d.hunts && d.hunts[k] && d.hunts[k].done) n++; return n; },
    async findOne(q) { const d = docs.get(q.playerId); return d ? JSON.parse(JSON.stringify(d)) : null; },
    async updateOne(f, u, o) { const d = docs.get(f.playerId); const noRev = f.rev && f.rev.$exists === false; if (d && noRev) { const e = new Error("dup"); e.code = 11000; throw e; } if (d && d.rev !== f.rev) return { matchedCount: 0 }; if (!d && !(o && o.upsert)) return { matchedCount: 0 }; docs.set(f.playerId, { playerId: f.playerId, ...(d || {}), ...u.$set }); return d ? { matchedCount: 1 } : { upsertedCount: 1 }; }
};
/* the places counter (9 Nov scan, finding 5) */
const counters = new Map(), places = {
    async findOneAndUpdate(f, u) { const d = counters.get(f._id); if (!d) return null; d.n += u.$inc.n; return { ...d }; },
    async insertOne(d) { if (counters.has(d._id)) { const e = new Error("dup"); e.code = 11000; throw e; } counters.set(d._id, { ...d }); }
};
const fakes = {
    "./_db": { getDb: async () => ({ collection: n => n === "players" ? { findOne: async () => ({}) } : n === "settings" ? { findOne: async () => ({ hallwayState: siteState }) } : n === "hallway_hunt_places" ? places : col }), ensureUniqueIndex: async () => { indexed++; } },
    "./_player": { playerFrom: e => e.headers.me ? { id: e.headers.me } : me, sessionRevoked: () => false },
    "./_bans": { writeRefusal: async () => refuse },
    "./_hallway-map": { publishedMap: async () => MAP },
    "./_errors": { withErrorReporting: (n, f) => f },
    "./_headers": { SECURITY_HEADERS: {} }
};
const load0 = Module._load; Module._load = function (req, parent, ...r) { if (fakes[req] && parent && /hallway-progress/.test(parent.filename)) return fakes[req]; return load0.call(this, req, parent, ...r); };
const { handler } = require(path.join(__dirname, "..", "netlify", "functions", "hallway-progress.js"));
const call = async (method, body, headers = {}) => { const r = await handler({ httpMethod: method, headers: { host: "x.test", ...headers }, body: body === undefined ? undefined : JSON.stringify(body) }); return { status: r.statusCode, body: JSON.parse(r.body) }; };
(async () => {
    let r = await call("GET"); assert.deepStrictEqual(r.body, { scraps: [], key: false, lost: { day: "", streak: 0, shelf: [], points: 0, best: 0, missed: 0, coins: {}, told: false }, hunts: {}, now: clock }, "starts empty, with the server's clock (29 Nov launch scan)");
    r = await call("POST", { scraps: ["a", "b"], key: true }); assert.equal(r.status, 200); assert.deepStrictEqual(r.body.scraps, ["a", "b"]); assert.equal(r.body.key, false, "the page can't just say it has the key");
    r = await call("POST", { scraps: ["b", "c"] }); assert.deepStrictEqual(r.body.scraps, ["a", "b", "c"], "scraps only add");
    r = await call("POST", { lost: { day: "2026-11-07", streak: 3, shelf: ["duck"] } }); assert.equal(r.body.lost.streak, 3);
    r = await call("POST", { lost: { day: "2026-11-05", streak: 1, shelf: ["coin"] } }); assert.equal(r.body.lost.day, "2026-11-07", "an older day can't win"); assert.equal(r.body.lost.streak, 3); assert.deepStrictEqual(r.body.lost.shelf, ["duck", "coin"], "but what it found still counts");
    /* hunts, checked against the map */
    r = await call("POST", { hunts: { keys: { found: ["c0", "c1", "c2"], done: true } } }); assert.deepStrictEqual(r.body.hunts.keys, { found: [], done: false }, "a whole hunt at once: nothing yet, clue 0 waits MIN_CLUE_MS from the hunt's first save (15 Nov scan)");
    clock += 3e3; r = await call("POST", { hunts: { keys: { found: ["c0", "c1", "c2"] } } }); assert.deepStrictEqual(r.body.hunts.keys.found, [], "not 3 s after");
    clock += 5e3; r = await call("POST", { hunts: { keys: { found: ["c0", "c1", "c2"] } } }); assert.deepStrictEqual(r.body.hunts.keys.found, ["c0"], "8 s after: clue 0, one clue a save (9 Nov scan, finding 4)");
    clock += 3e3; r = await call("POST", { hunts: { keys: { found: ["c0", "c1", "c2"] } } }); assert.deepStrictEqual(r.body.hunts.keys.found, ["c0"], "and not sooner than MIN_CLUE_MS after the one before");
    r = await call("POST", { hunts: { nope: { found: ["c0"], done: true } } }); assert.ok(!("nope" in r.body.hunts), "only hunts on the map");
    me = { id: "p9" }; r = await call("POST", { hunts: { keys: { found: ["c1", "c2"], done: true } } }); assert.deepStrictEqual(r.body.hunts.keys.found, [], "clues only in order");
    r = await call("POST", { hunts: { keys: { found: ["c0"] } } }); clock += 9e3; r = await call("POST", { hunts: { keys: { found: ["c0", "c1"] } } }); clock += 9e3; r = await call("POST", { hunts: { keys: { found: ["c0", "c1"] } } }); clock += 9e3; r = await call("POST", { hunts: { keys: { found: ["c0", "c1", "c2", "c7"], done: true } } });
    assert.deepStrictEqual(r.body.hunts.keys, { found: ["c0", "c1", "c2"], done: true, place: 1 }, "played through: finished, first"); assert.equal(r.body.key, false, "a hunt no longer gives the key (29 Nov 2026)");
    r = await call("POST", { hunts: { keys: { found: [], done: false } } }); assert.equal(r.body.hunts.keys.done, true, "a hunt can't be un-finished");
    me = { id: "p1" }; clock += 60e3; r = await call("POST", { scraps: ["later"] }); assert.deepStrictEqual(r.body.hunts.keys, { found: ["c0"], done: false }, "a save that doesn't send the hunt takes nothing for it");
    /* the page sending its list again, as progress.js does while the server's behind: a clue each time */
    r = await call("POST", { hunts: { keys: { found: ["c0", "c1", "c2"], done: true } } }); assert.deepStrictEqual(r.body.hunts.keys.found, ["c0", "c1"]);
    clock += 9e3; r = await call("POST", { hunts: { keys: { found: ["c0", "c1", "c2"], done: true } } }); assert.deepStrictEqual(r.body.hunts.keys, { found: ["c0", "c1", "c2"], done: true, place: 2 }, "caught up: finished, second"); assert.equal(r.body.key, false, "still no key from a hunt");
    /* two finishing at once can't share a place */
    for (const p of ["r1", "r2"]) { me = { id: p }; for (const f of [["c0"], ["c0", "c1"], ["c0", "c1"]]) { clock += 9e3; await call("POST", { hunts: { keys: { found: f } } }); } }
    clock += 9e3; const [ra, rb] = await Promise.all(["r1", "r2"].map(p => call("POST", { hunts: { keys: { found: ["c0", "c1", "c2"] } } }, { me: p })));
    assert.deepStrictEqual([ra.body.hunts.keys.place, rb.body.hunts.keys.place].sort(), [3, 4], "places from the counter: " + ra.body.hunts.keys.place + ", " + rb.body.hunts.keys.place);
    /* a row from before the times (finding 6): its clues get this save's time, and the next one is timed from there */
    docs.set("old", { playerId: "old", rev: 1, hunts: { keys: { found: ["c0", "c1"], done: false } } }); me = { id: "old" };
    r = await call("POST", { hunts: { keys: { found: ["c0", "c1", "c2"] } } }); assert.deepStrictEqual(r.body.hunts.keys.found, ["c0", "c1"], "timed from now, not taken at once"); assert.equal(typeof docs.get("old").hunts.keys.at.c1, "number");
    clock += 9e3; r = await call("POST", { hunts: { keys: { found: ["c0", "c1", "c2"] } } }); assert.equal(r.body.hunts.keys.done, true, "and it can finish (it never could)");
    docs.set("old2", { playerId: "old2", rev: 1, hunts: { keys: { found: ["c0", "c1", "c2"], done: false } } }); me = { id: "old2" }; r = await call("POST", { scraps: ["x"] }); assert.equal(r.body.hunts.keys.done, true, "an old complete row finishes at its next save");
    /* THE LIFT KEY (29 Nov 2026): picked up off the floor at the spot its clock has it on now (live-key.js), never from a hunt */
    {
        const K = require(path.join(__dirname, "hallway-editor", "live-key.js")), hunted = MAP;
        MAP = { levels: [{ id: "g", k: 0 }, { id: "f1", k: 1 }, { id: "b", k: -1 }], hunts: hunted.hunts, keySpots: [{ level: "g", x: 3, y: 4 }, { level: "f1", x: 7, y: 2 }, { level: "b", x: 1, y: 1 }], gallery: { levels: [{ id: "gg", k: 0 }], keySpots: [{ level: "gg", x: 5, y: 5 }] } };
        assert.deepStrictEqual(K.keySpotsOf(MAP).map(s => s.level), ["g", "f1", "gg"], "both maps' spots, never the Basement's");
        /* the server's map has the gallery's floors in levels too (_hallway-map.js withGallery): the same list */
        assert.deepStrictEqual(K.keySpotsOf({ ...MAP, levels: [...MAP.levels, ...MAP.gallery.levels] }), K.keySpotsOf(MAP));
        /* the clock: 60 to 120 minutes a spot, never the same twice running */
        { let t = K.KEY_EPOCH, prev = -1; for (let i = 0; i < 500; i++) { const s = K.keySlot(t, 3), mins = (s.to - s.from) / 60e3; assert.ok(mins >= 60 && mins <= 120, "a stretch of " + mins); assert.notEqual(s.seat, prev, "never the same spot twice running"); prev = s.seat; t = s.to; } }
        const spotAt = t => { const s = K.keySpotAt(MAP, t); return { level: s.level, x: s.x, y: s.y }; }, wrong = t => K.keySpotsOf(MAP).find(s => !(s.level === spotAt(t).level && s.x === spotAt(t).x && s.y === spotAt(t).y));
        me = { id: "keyA" };
        r = await call("POST", { key: true }); assert.equal(r.body.key, false, "no spot said: refused");
        assert.equal(r.body.keyRefused, true, "and said so (29 Nov launch scan)"); assert.equal(r.body.now, clock, "a save answers with the server's clock too");
        r = await call("POST", { key: true, keyAt: wrong(clock) }); assert.equal(r.body.key, false, "the wrong spot: refused"); assert.equal(r.body.keyRefused, true, "said so");
        r = await call("POST", { scraps: ["n"] }); assert.equal(r.body.keyRefused, undefined, "a save not claiming the key says nothing about it");
        r = await call("POST", { key: true, keyAt: { ...spotAt(clock), x: 2.5 } }); assert.equal(r.body.key, false, "half a tile isn't a spot");
        r = await call("POST", { key: false, keyAt: spotAt(clock) }); assert.equal(r.body.key, false, "a spot without key: true takes nothing");
        r = await call("POST", { key: true, keyAt: spotAt(clock) }); assert.equal(r.body.key, true, "the spot it's on now: taken"); assert.equal(r.body.keyRefused, undefined, "taken: not refused");
        r = await call("POST", { key: true, keyAt: wrong(clock) }); assert.equal(r.body.keyRefused, undefined, "already held: nothing refused");
        r = await call("POST", { scraps: ["b"], key: false }); assert.equal(r.body.key, true, "the key can't be lost");
        /* grace: picked up just before it moved, the save landing just after */
        const slot = K.keySlot(clock, 3), before = spotAt(slot.to - 1000), saved = clock;
        me = { id: "keyB" }; clock = slot.to + 60e3; assert.notDeepStrictEqual(spotAt(clock), before, "it has moved");
        r = await call("POST", { key: true, keyAt: before }); assert.equal(r.body.key, true, "a minute after it moved: the old spot still counts");
        me = { id: "keyC" }; clock = slot.to + 121e3; r = await call("POST", { key: true, keyAt: before }); assert.equal(r.body.key, false, "over two minutes after: refused");
        r = await call("POST", { key: true, keyAt: spotAt(clock) }); assert.equal(r.body.key, true, "and its new spot is taken");
        /* no map to read: not taken; no spots on the map: nobody can take it */
        me = { id: "keyD" }; const hold = MAP, here = spotAt(clock); MAP = null; r = await call("POST", { key: true, keyAt: here }); assert.equal(r.body.key, false, "map unreadable: refused"); assert.equal(r.body.keyRefused, undefined, "but not called the wrong spot: try again later");
        MAP = { ...hold, keySpots: [], gallery: { levels: [] } }; r = await call("POST", { key: true, keyAt: { level: "g", x: 3, y: 4 } }); assert.equal(r.body.key, false, "no spots: refused"); MAP = hold;
        /* someone who got it from a hunt before this keeps it */
        docs.set("oldKey", { playerId: "oldKey", rev: 3, key: true, hunts: { keys: { found: ["c0", "c1", "c2"], done: true, place: 9 } } }); me = { id: "oldKey" };
        r = await call("POST", { scraps: ["z1"] }); assert.equal(r.body.key, true, "a key from a hunt is kept"); r = await call("GET"); assert.equal(r.body.key, true);
        /* a hunt finished from now on gives no key */
        me = { id: "newHunter" }; for (const f of [["c0"], ["c0"], ["c0", "c1"], ["c0", "c1", "c2"]]) { clock += 9e3; r = await call("POST", { hunts: { quick: { found: f.filter(k => k !== "c2") } } }); }
        assert.equal(r.body.hunts.quick.done, true, "finished the quick hunt"); assert.equal(r.body.key, false, "and no key for it");
        assert.ok(clock > saved); MAP = hunted;
    }
    me = { id: "p1" };
    MAP = null; r = await call("POST", { hunts: { quick: { found: ["c0", "c1"], done: true } } }); assert.equal(r.body.hunts.quick, undefined, "no map to read just now: nothing new is taken (10 Nov scan, server finding 2)"); MAP = { levels: [{ id: "g", k: 0 }], hunts: [{ id: "keys", clues: [{}, {}, {}] }, { id: "quick", clues: [{}, {}] }] };
    clock += 30e3; r = await call("POST", {}); assert.equal(r.body.hunts.quick, undefined, "and nothing finishes when it's back"); r = await call("POST", { hunts: { quick: { found: ["c0", "c1"] } } }); assert.deepStrictEqual(r.body.hunts.quick.found, [], "once it is, its clock starts"); clock += 8e3; r = await call("POST", { hunts: { quick: { found: ["c0", "c1"] } } }); assert.deepStrictEqual(r.body.hunts.quick.found, ["c0"], "and one clue a save as ever");
    /* (15 Nov scan) the walk between two clues on tiles of one floor: 30 tiles apart is (30 - 2) x 500 ms = 14 s, not 8; another floor, or a
       clue on the wall, is MIN_CLUE_MS; 100 tiles is held to 24 s so progress.js's catch-up always gets it in */
    MAP.hunts.push({ id: "walk", clues: [{ level: "g", x: 0, y: 0, art: "note" }, { level: "g", x: 30, y: 5, art: "key" }, { level: "f1", x: 30, y: 5, art: "note" }, { level: "f1", px: 10, py: 10, art: "none" }, { level: "f1", x: 130, y: 5, art: "note" }, { level: "f1", x: 30, y: 5, art: "note" }] });
    me = { id: "walker" }; const step = async (ms, want, why) => { clock += ms; r = await call("POST", { hunts: { walk: { found: ["c0", "c1", "c2", "c3", "c4", "c5"] } } }); assert.deepStrictEqual(r.body.hunts.walk.found, want, why); };
    await step(0, [], "first save: nothing"); await step(8e3, ["c0"], "c0 at 8 s");
    await step(13.9e3, ["c0"], "c1 is 30 tiles off: not at 13.9 s"); await step(0.1e3, ["c0", "c1"], "but at 14 s");
    await step(8e3, ["c0", "c1", "c2"], "another floor: 8 s"); await step(8e3, ["c0", "c1", "c2", "c3"], "a clue on the wall: 8 s");
    await step(8e3, ["c0", "c1", "c2", "c3", "c4"], "from the wall clue to a tile: 8 s");
    await step(23.9e3, ["c0", "c1", "c2", "c3", "c4"], "100 tiles: not at 23.9 s"); await step(0.1e3, ["c0", "c1", "c2", "c3", "c4", "c5"], "held to 24 s");
    assert.equal(r.body.hunts.walk.done, true, "and it finishes"); me = { id: "p1" };
    r = await call("POST", { scraps: ["<script>", 5, "ok"], hunts: { "a.b": { found: [] }, $set: { found: [] } }, lost: { day: "nonsense", streak: 2 } }); assert.ok(r.body.scraps.includes("ok")); assert.ok(!r.body.scraps.includes("<script>"), "bad ids dropped"); assert.ok(!("a.b" in r.body.hunts) && !("$set" in r.body.hunts), "bad hunt ids dropped"); assert.equal(r.body.lost.day, "2026-11-07");
    r = await call("POST", {}, { origin: "https://evil.test" }); assert.equal(r.status, 403, "other sites refused");
    refuse = { statusCode: 403, body: JSON.stringify({ error: "banned" }) }; r = await call("POST", { scraps: ["z"] }); assert.equal(r.status, 403, "bans stop writes"); r = await call("GET"); assert.equal(r.status, 200, "bans don't stop reads"); assert.ok(!r.body.scraps.includes("z")); refuse = null;
    me = null; r = await call("GET"); assert.equal(r.status, 401, "signed out"); me = { id: "p2" };
    r = await handler({ httpMethod: "POST", headers: {}, body: "x".repeat(20000) }); assert.equal(r.statusCode, 413);
    /* two tabs at once: neither loses its scrap */
    const [a, b] = await Promise.all([call("POST", { scraps: ["left"] }), call("POST", { scraps: ["right"] })]); r = await call("GET"); assert.ok(r.body.scraps.includes("left") && r.body.scraps.includes("right"), "racing saves both land");
    r = await call("POST", { lost: { day: "2026-11-08", streak: 4, shelf: [], points: 900, best: 600, missed: 1 } }); r = await call("POST", { lost: { day: "2026-11-08", streak: 4, shelf: [], points: 300, best: 100, missed: 0 } }); assert.equal(r.body.lost.points, 900, "points never go down"); assert.equal(r.body.lost.best, 600); assert.equal(r.body.lost.missed, 1);
    r = await call("POST", { lost: { day: "2026-11-09", streak: 2, shelf: [] } }); assert.equal(r.body.lost.streak, 4, "brought back never goes down");
    r = await call("POST", { lost: { day: "2099-01-01", streak: 9, shelf: [] } }); assert.notEqual(r.body.lost.day, "2099-01-01", "a date in the future is refused");
    /* (29 Nov 2026) Lost Property's coins, by kind, only go up; hustle's all-ducks thanks, once heard, stays heard; nothing else is kept as a coin */
    me = { id: "p5" }; r = await call("POST", { lost: { day: "2026-11-09", streak: 5, shelf: [], coins: { CF_1_coin_bronze: 3, CF_10_coin_gold: 1, sushi: 4, CF_5_coin_silver: -2 }, told: true } }); assert.deepStrictEqual(r.body.lost.coins, { CF_1_coin_bronze: 3, CF_10_coin_gold: 1 }); assert.equal(r.body.lost.told, true);
    r = await call("POST", { lost: { day: "2026-11-09", streak: 5, shelf: [], coins: { CF_1_coin_bronze: 1, CF_5_coin_silver: 2 }, told: false } }); assert.deepStrictEqual(r.body.lost.coins, { CF_1_coin_bronze: 3, CF_10_coin_gold: 1 }, "after the first merge the page's coins aren't taken (1 Dec 2026)"); assert.equal(r.body.lost.told, true, "told stays told");
    r = await call("POST", { scraps: ["q"] }); assert.equal(r.body.lost.coins.CF_1_coin_bronze, 3, "a save without lost keeps the coins");
    /* (1 Dec 2026, the owner's; bug scan hallway-server #6) the page's totals are taken only on an account's first Lost Property save, so a
       forged save can't post 999,999,999; "ran out of time" goes up one a save at most */
    { const big = 999999999, forged = { day: "2026-11-09", streak: 99999, shelf: [], points: big - 1, best: big - 1, missed: big - 1, coins: { CF_10_coin_gold: big - 1 } };
      me = { id: "p6" }; r = await call("POST", { lost: { day: "2026-11-09", streak: 2, shelf: ["duck"], points: 700, best: 400, missed: 1, coins: { CF_1_coin_bronze: 1 } } });
      assert.equal(r.body.lost.points, 700, "the first merge takes a guest's browser totals"); assert.equal(r.body.lost.streak, 2); assert.equal(r.body.lost.best, 400); assert.equal(r.body.lost.missed, 1); assert.deepStrictEqual(r.body.lost.coins, { CF_1_coin_bronze: 1 });
      r = await call("POST", { lost: forged }); assert.equal(r.body.lost.points, 700, "a forged save later: points kept"); assert.equal(r.body.lost.streak, 2, "handed in kept"); assert.equal(r.body.lost.best, 400); assert.deepStrictEqual(r.body.lost.coins, { CF_1_coin_bronze: 1 }, "coins kept");
      assert.equal(r.body.lost.missed, 2, "missed up by one, not to 999,999,998"); assert.equal(r.body.lost.day, "2026-11-09", "the day still kept");
      r = await call("POST", { lost: { ...forged, shelf: ["coin"] } }); assert.equal(r.body.lost.missed, 3); assert.deepStrictEqual(r.body.lost.shelf, ["duck", "coin"], "the shelf still adds");
      /* a row the desk made first (recordAdd: no day): the guest's browser totals still come in, the larger winning */
      docs.set("p7", { playerId: "p7", rev: 1, lost: { streak: 1, points: 300, best: 300 } }); me = { id: "p7" };
      r = await call("POST", { lost: { day: "2026-11-09", streak: 3, shelf: [], points: 900, best: 250, missed: 0 } }); assert.equal(r.body.lost.points, 900, "guest totals over a desk-made row"); assert.equal(r.body.lost.best, 300, "the larger best"); assert.equal(r.body.lost.streak, 3);
      r = await call("POST", { lost: forged }); assert.equal(r.body.lost.points, 900, "and not again"); assert.equal(r.body.lost.streak, 3);
      /* (13 Dec scan) a new account's first save held to what its hand-ins could score: 1430 a find at most (pointsFor's own most) */
      me = { id: "p8" }; r = await call("POST", { lost: { ...forged, streak: 2 } });
      assert.equal(r.body.lost.best, 1430, "best held to one find's most"); assert.equal(r.body.lost.points, 2 * 1430, "points held to two finds' most"); assert.deepStrictEqual(r.body.lost.coins, { CF_10_coin_gold: 2 }, "no more coins than were handed in");
      { const lostPath = require("path").join(__dirname, "..", "netlify", "functions", "hallway-lost.js"); const src = require("fs").readFileSync(lostPath, "utf8"); assert.ok(/const MIN_SECS = 20;/.test(src) && /const LIMIT_SECS = 15 \* 60;/.test(src) && /150 \* Math\.max\(0, 3 -/.test(src), "pointsFor unchanged, so 1430 is still its most"); }
      me = { id: "p2" }; }
    /* (10 Nov scan, server finding 7) closed: no writes */
    { siteState = "coming-soon"; require("../netlify/functions/_hallway-open")._reset(); const r2 = await call("POST", { scraps: ["zz"] }); assert.equal(r2.status, 403, "closed: refused"); siteState = "live"; require("../netlify/functions/_hallway-open")._reset(); }
    Date.now = realNow; console.log("hallway-progress: all good", "(index ensured " + indexed + " times)");
})().catch(e => { console.error(e); process.exit(1); });
