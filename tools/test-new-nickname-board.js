/* A nickname chosen in the last minute (26 Dec 2026, the bug scan), on an
   in-memory database. Never touches the real one.
     - a player who finishes a day just after choosing a nickname is on the
       board they are shown straight after, in both games;
     - an ordinary board request reads no more than before, and the extra
       look is once a minute per player;
     - nobody without a nickname appears.
   node tools/test-new-nickname-board.js [folder of the functions to test] */
"use strict";
const assert = require("assert");
const path = require("path");
const Module = require("module");
process.env.SESSION_SECRET = "test-only";
for (const k of Object.keys(process.env)) if (/MONGO|BLOBS|WEBHOOK/i.test(k)) delete process.env[k];

const store = { players: [], daily_scores: [], guess_scores: [], settings: [] };
const reads = [];
const none = async () => {};
const ok = (x, c) => {
    if (c instanceof RegExp) return c.test(x);
    if (!c || typeof c !== "object" || c instanceof Date) return x === c;
    return Object.entries(c).every(([o, v]) => o === "$in" ? v.some(y => ok(x, y)) : o === "$gte" ? x >= v : o === "$lte" ? x <= v :
        o === "$gt" ? x > v : o === "$lt" ? x < v : o === "$ne" ? x !== v : o === "$exists" ? (x !== undefined) === v :
            o === "$type" ? typeof x === v : assert.fail("operator " + o));
};
const matches = (d, q) => Object.entries(q || {}).every(([k, v]) => k === "$or" ? v.some(s => matches(d, s)) : ok(d[k], v));
function coll(name) {
    const S = q => (store[name] || []).filter(d => matches(d, q));
    const cursor = rows => ({ sort() { return this; }, limit() { return this; }, toArray: async () => rows });
    return {
        collectionName: name, createIndex: none,
        async findOne(q) { reads.push(name + ".findOne"); return S(q)[0] || null; },
        find(q) { reads.push(name + ".find"); return cursor(S(q)); },
        async distinct(k, q) { reads.push(name + ".distinct"); return S(q).map(d => d[k]); },
        // The boards here hold one day a player, so a grouped row is that day's.
        aggregate(stages) {
            reads.push(name + ".aggregate");
            const g = stages.find(s => s.$group);
            return cursor(S(stages[0].$match).map(d => !g ? { ...d } : {
                ...d, _id: g.$group._id === "$playerId" ? d.playerId : { player: d.playerId, game: d.game }, total: d.points + d.bonus, days: 1
            }));
        }
    };
}
const db = { collection: coll };
const load0 = Module._load;
Module._load = function (req, parent, ...r) {
    if (req === "./_db") return { getDb: async () => db, ensureUniqueIndex: none, ensureIndex: none, ensureTtlIndex: none };
    if (req === "./_errors") return { withErrorReporting: (n, f) => f, reportError: none };
    return load0.call(this, req, parent, ...r);
};
const FN = path.resolve(process.argv[2] || path.join(__dirname, "..", "netlify", "functions"));
const P = require(path.join(FN, "_player.js"));
const now0 = Date.now;
let off = 0;
Date.now = () => now0() + off;

const DAY = new Date().toISOString().slice(0, 10);
const ask = async (h, params, id) => {
    reads.length = 0;
    const r = await h({
        httpMethod: "GET", path: "/f", rawUrl: "http://x.test/f", queryStringParameters: { day: DAY, ...params },
        headers: { host: "x.test", ...(id ? { cookie: "mr_player=" + P.signPlayer({ id, name: "n" + id, sv: 1 }) } : {}) }
    }, {});
    return { status: r.statusCode, reads: reads.slice(), names: r.statusCode === 200 ? JSON.parse(r.body).day.map(x => x.name) : null };
};
const looks = r => r.reads.filter(x => x === "players.findOne").length;

(async () => {
    for (const [file, table, extra] of [["daily-scores.js", "daily_scores", { game: "odd" }], ["guess-scores.js", "guess_scores", {}]]) {
        const h = require(path.join(FN, file)).handler;
        const file1 = (id, name) => store[table].push({
            ...extra, day: DAY, playerId: id, name, avatar: null, points: 50, bonus: 1, solved: 5, grid: [1, 1, 1, 1, 1], ms: 9000,
            at: new Date(Date.now()).toISOString()
        });
        store.players = [{ id: "1001", nick: "Old Hand" }, { id: "1002" }, { id: "1003" }];
        file1("1001", "Old Hand");
        off += 61000;                       // a list read afresh, whatever ran before
        assert.deepStrictEqual((await ask(h, extra)).names, ["Old Hand"]);
        const plain = (await ask(h, extra)).reads;

        store.players[1].nick = "New Rat";  // chosen after the list was read
        file1("1002", "New Rat");
        file1("1003", "No Nickname");
        const other = await ask(h, extra, "1002");
        assert.deepStrictEqual(other.reads.filter(x => x.startsWith("players.")), plain.filter(x => x.startsWith("players.")), file + ": an ordinary request reads no more, signed in or not");

        const mine = await ask(h, { ...extra, mine: "1" }, "1002");
        assert.deepStrictEqual(mine.names.sort(), ["New Rat", "Old Hand"], file + ": the player's own read has them on it");
        assert.strictEqual(looks(mine), 1);
        assert.strictEqual(looks(await ask(h, { ...extra, mine: "1" }, "1002")), 0, file + ": on the list, not looked up again");
        assert.ok((await ask(h, extra)).names.includes("New Rat"), file + ": and on the ordinary board after");

        const bare = await ask(h, { ...extra, mine: "1" }, "1003");
        assert.ok(!bare.names.includes("No Nickname"), file + ": nobody without a nickname");
        assert.strictEqual(looks(bare), 1);
        assert.strictEqual(looks(await ask(h, { ...extra, mine: "1" }, "1003")), 0, file + ": once a minute at most");
        store.players[1].nick = "";         // taken away: off the boards again
        assert.ok(!(await ask(h, extra)).names.includes("New Rat"), file + ": a removed nickname is off the board at once");
        console.log(file + ": ok");
    }
    console.log("ALL GOOD");
})().catch(e => { console.error(e.message || e); process.exit(1); });
