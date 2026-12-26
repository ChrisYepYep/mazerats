/* Fallin' Furni's run token, renewed (26 Dec 2026, the bug scan; RENEWING in
   netlify/functions/ff-scores.js and js/fallinfurni.js), on an in-memory
   database with a clock of its own. Never touches the real one.
     - a run paused for hours counts for up to a day from its start, and no
       token ever verifies after that;
     - a renewed run is still one run: not once finished, not on another
       account, not twice, and every check on it still counts from its start;
     - a tournament takes nothing it would not have taken before;
     - the page's own code, lifted out of fallinfurni.js, against the server.
   node tools/test-ff-renew.js */
"use strict";
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const Module = require("module");
process.env.SESSION_SECRET = "test-only";
for (const k of Object.keys(process.env)) if (/MONGO|BLOBS/i.test(k)) delete process.env[k];

// The clock: the real one, plus what the test has let pass.
const realNow = Date.now, HOUR = 3600e3, MIN = 60e3;
let passed = 0;
Date.now = () => realNow() + passed;

/* ------------------------------------------------------------ the database */
let store = {}, dbDown = false;
const ttls = {};
const same = (v, q) => {
    if (q && typeof q === "object" && !(q instanceof Date)) {
        return Object.entries(q).every(([op, x]) => op === "$in" ? x.includes(v) : op === "$lt" ? v < x : op === "$lte" ? v <= x
            : op === "$gt" ? v > x : op === "$gte" ? v >= x : op === "$ne" ? v !== x : (() => { throw new Error("operator " + op); })());
    }
    return q === null ? v === null || v === undefined : v === q;
};
const matches = (d, q) => Object.entries(q || {}).every(([k, v]) => (k === "$or" ? v.some(x => matches(d, x)) : same(d[k], v)));
function coll(name) {
    const S = () => { if (dbDown) throw new Error("the database is away"); return (store[name] = store[name] || []); };
    const dup = () => Object.assign(new Error("duplicate"), { code: 11000 });
    const taken = d => S().some(x => (d._id !== undefined && x._id === d._id) || (name === "ff_runs" && d.rid && x.rid === d.rid)
        || (name === "ff_scores" && x.playerId === d.playerId) || (/tournament/.test(name) && x.tid === d.tid && x.playerId === d.playerId));
    const cursor = rows => ({ sort() { return this; }, limit() { return this; }, project() { return this; }, toArray: async () => rows.map(r => ({ ...r })) });
    return {
        collectionName: name,
        async findOne(q) { const d = S().find(x => matches(x, q)); return d ? { ...d } : null; },
        find(q) { return cursor(S().filter(x => matches(x, q))); },
        async distinct(f) { return [...new Set(S().map(d => d[f]))]; },
        async countDocuments(q) { return S().filter(x => matches(x, q)).length; },
        async insertOne(d) { if (taken(d)) throw dup(); S().push({ ...d }); },
        async deleteOne(q) { const i = S().findIndex(x => matches(x, q)); if (i >= 0) S().splice(i, 1); },
        async deleteMany() {},
        async updateOne(q, u, o) {
            const d = S().find(x => matches(x, q));
            if (d) { Object.assign(d, u.$set || {}); return { matchedCount: 1, upsertedCount: 0 }; }
            if (!o || !o.upsert) return { matchedCount: 0, upsertedCount: 0 };
            const row = { ...(u.$set || {}), ...(u.$setOnInsert || {}) };
            for (const [k, v] of Object.entries(q)) if (k !== "$or" && (typeof v !== "object" || v === null)) row[k] = v;
            if (taken(row)) throw dup();
            S().push(row);
            return { matchedCount: 0, upsertedCount: 1 };
        },
        async createIndex() {}
    };
}
const db = { collection: coll, command: async () => {} };
const dbFake = {
    getDb: async () => db, ensureUniqueIndex: async () => {}, ensureIndex: async () => {},
    ensureTtlIndex: async (d, c, field, seconds) => { ttls[c.collectionName] = seconds; }
};
let banned = false;
const bansFake = {
    writeRefusal: async () => (banned ? { statusCode: 403, headers: {}, body: JSON.stringify({ error: "Banned", banned: true }) } : null),
    withoutBanned: async (d, lists) => lists, lookUp: async () => null
};
const fakes = {
    "./_db": dbFake, "./_db.js": dbFake, "./_bans": bansFake, "./_bans.js": bansFake,
    "./_errors": { withErrorReporting: (n, f) => f }
};
const load0 = Module._load;
Module._load = function (req, parent, ...r) { if (fakes[req] && parent && /netlify[\\/]functions/.test(parent.filename)) return fakes[req]; return load0.call(this, req, parent, ...r); };
const FN = path.join(__dirname, "..", "netlify", "functions");
const P = require(path.join(FN, "_player.js"));
const FF = require(path.join(FN, "ff-scores.js"));
const RUNS = require(path.join(FN, "ff-runs.js"));

/* ---------------------------------------------------------------- the game */
const START = Date.now();
const level = (n) => ({
    id: "level-" + n, name: "Level " + n, order: n, published: true, rev: 0, updatedAt: new Date(START - 30 * 24 * HOUR).toISOString(),
    rules: { seconds: 30, dropDelayMs: 500, dropSpeedMs: 500 }, zones: [{ items: [{ role: "sequence", count: 5 }] }]
});
function fresh(settings) {
    store = { settings: [{ _id: "site", fallinFurniState: "live", ...(settings || {}) }], ff_levels: [level(1), level(2)], players: [{ id: "111", nick: "Rat" }, { id: "222", nick: "Mouse" }] };
    passed = 0; dbDown = false; banned = false;
}
const cookieOf = id => (id ? `${P.COOKIE}=${encodeURIComponent(P.signPlayer({ id, name: "P" + id }))}` : "");
const ev = (id, body, action) => ({
    httpMethod: "POST", headers: { host: "x.test", cookie: cookieOf(id) },
    queryStringParameters: action ? { action } : {}, body: body === undefined ? null : JSON.stringify(body)
});
const ask = async (handler, e) => { const r = await handler(e); return { status: r.statusCode, d: r.body ? JSON.parse(r.body) : null }; };
const start = async id => (await ask(FF.handler, ev(id, undefined, "start"))).d.token;
const renew = async (id, token) => (await ask(FF.handler, ev(id, { run: token }, "renew")));
const PTS = 100;
const scoreBody = (run, more) => ({ run, levels: 1, ms: 20000, points: PTS, ids: ["level-1", "level-2"], revs: [0, 0],
    rounds: [{ id: "level-1", ms: 10000, points: PTS, won: true }, { id: "level-2", ms: 5000, points: 0, won: false }], ...more });
const logBody = run => ({ run, outcome: "lost", points: PTS, ms: 20000,
    levels: [{ id: "level-1", won: true, points: PTS, seconds: 10 }, { id: "level-2", won: false, points: 0, seconds: 5 }] });
const log = async (id, run) => (await ask(RUNS.handler, ev(id, logBody(run)))).d;
const score = async (id, run, more) => (await ask(FF.handler, ev(id, scoreBody(run, more)))).d;
const claims = t => JSON.parse(Buffer.from(t.split(".")[1], "base64url").toString());

/* ------------------------------------------- the page, out of its own file */
const SRC = fs.readFileSync(path.join(__dirname, "..", "js", "fallinfurni.js"), "utf8").replace(/\r\n/g, "\n");
function cut(from, to) {
    const a = SRC.indexOf(from), b = SRC.indexOf(to, a);
    assert.ok(a >= 0 && b > a && SRC.indexOf(from, a + 1) < 0, "found once in fallinfurni.js: " + from);
    return SRC.slice(a, b);
}
const PAGE = [
    'const CARRY_KEY = "k", CARRY_MS = 9e6, debugTainted = false, state = {}, Game = { LIFE_EVERY: 10 };',
    "let runToCarry = null, boardLine = null, runRecorded = false, runStartedAt = 1, run = null; const said = [], status = () => {}, titleSays = () => {}, refreshBoard = () => {};",
    "const boardSays = (text, signIn, again) => { boardLine = text ? { text, again } : null; if (text) said.push(text); }, sayOnTitle = () => () => {}, countsFromText = () => '';",
    "const gameNow = () => 20001, asClock = String, runLevels = r => r.log, scoredRounds = l => l.map(x => ({ id: x.id, ms: x.seconds * 1000, points: x.points, won: x.won }));",
    cut("    const RETRY_MS = 4000;", "    // The words for a run still not in").replace("RETRY_MS = 4000", "RETRY_MS = 5"),
    cut("    const notSavedYet = ", "    // The line on the title about a run"),
    cut("    function reportRun(", "    /* The tab closing mid-round"),
    cut("    let runToken = null;", "    /* WHEN RUNS START TO COUNT"),
    cut("    const LOG_WAIT_MS", "    function showRoundEnd("),
    `const begin = token => { runPass = { token, got: Date.now() }; runToken = Promise.resolve(token); runSubmitted = runRecorded = false; };
     const end = async (r) => { run = r; reportRun(r, "lost", { settled: { result: "lost", points: r.score(), cleared: r.cleared() } }); };
     ({ begin, end, said, keepPassFresh, renewPass, keptRun, tryRun, setRun: r => { run = r; }, pass: () => runPass, line: () => boardLine });`
].join("\n");
const played = { log: logBody().levels, levels: [{ id: "level-1", rev: 0 }, { id: "level-2", rev: 0 }], livesLeft: 0, score: () => PTS, cleared: () => 1 };
function page(id) {
    const net = { id, down: false, old: false, calls: [], skew: 0 };
    const session = new Map();
    const heard = {};
    const box = {
        console, setTimeout, clearTimeout, Promise, AbortController, JSON, Math, Number, String, Boolean, Array, isNaN, Infinity,
        atob: s => Buffer.from(s, "base64").toString("latin1"),
        Date: { now: () => Date.now() + net.skew, parse: Date.parse },
        setInterval: f => { net.minute = f; },
        navigator: { maxTouchPoints: 0 },
        document: { hidden: false, getElementById: () => null, addEventListener: (n, f) => { heard[n] = f; } },
        sessionStorage: { getItem: k => session.get(k) || null, setItem: (k, v) => session.set(k, v), removeItem: k => session.delete(k) },
        window: { innerWidth: 1, innerHeight: 1, addEventListener: (n, f) => { heard[n] = f; }, Account: { get current() { return net.id ? { publicId: "p" + net.id } : null; } } },
        fetch: async (url, o) => {
            const action = (/action=(\w+)/.exec(url) || [])[1], fn = /ff-runs/.test(url) ? "log" : action || "score";
            net.calls.push(fn);
            if (net.down) throw new TypeError("Failed to fetch");
            const e = { httpMethod: "POST", headers: { host: "x.test", cookie: cookieOf(net.id) }, queryStringParameters: action && !net.old ? { action } : {}, body: o.body };
            const r = await (fn === "log" ? RUNS : FF).handler(e);
            return { ok: r.statusCode < 300, status: r.statusCode, json: async () => JSON.parse(r.body) };
        }
    };
    const page = vm.runInNewContext(PAGE, box);
    return { ...page, net, heard, session };
}
const settle = async (until) => { for (let i = 0; i < 400 && !until(); i++) await new Promise(r => setTimeout(r, 5)); assert.ok(until(), "settled"); };
const quiet = console.error;

(async () => {
    /* ---- the server ---- */
    fresh();
    let t = await start("111");
    const first = claims(t);
    assert.strictEqual(first.exp - first.iat, 3 * 3600, "three hours to start with, as before");
    passed = 5 * HOUR;
    assert.strictEqual((await score("111", t)).reason, "stale-run", "five hours on, the first token is dead");
    let r = (await renew("111", t)).d;
    assert.ok(r.token, "and renews");
    let c = claims(r.token);
    assert.deepStrictEqual([c.rid, c.t, c.sub], [first.rid, first.t, first.sub], "the same run, start and account");
    assert.ok(Math.abs(c.exp - c.iat - 3 * 3600) <= 1, "for three more hours");
    assert.strictEqual((await log("111", r.token)).recorded, true);
    assert.strictEqual(store.ff_runs[0].rid, first.rid, "its log is filed under the run");
    assert.strictEqual((await score("111", r.token)).recorded, true, "and it goes on the board");
    console.log("paused for five hours, renewed, on the board: ok");

    assert.strictEqual((await score("111", r.token)).reason, "already-submitted", "one run, one entry");
    assert.strictEqual((await renew("111", r.token)).d.reason, "finished", "finished: never renewed");
    // The spent list is emptied by its age, and one spent before today's change went after four hours.
    store.ff_run_tokens = [];
    assert.strictEqual((await renew("111", t)).d.reason, "finished", "its log says so too");
    store.ff_run_tokens = [{ _id: first.rid }]; store.ff_runs = [];
    assert.strictEqual((await renew("111", t)).d.reason, "finished", "and either alone is enough");
    assert.ok(ttls.ff_run_tokens >= 24 * 3600, "a spent run is remembered for longer than any token can last");
    console.log("a finished run is never renewed or entered twice: ok");

    fresh();
    t = await start("111");
    assert.strictEqual((await renew("222", t)).d.reason, "someone-else");
    assert.strictEqual((await renew(null, t)).d.reason, "signed-out");
    assert.strictEqual((await renew("111", "not.a.token")).d.reason, "unknown");
    assert.strictEqual((await renew("111", undefined)).d.reason, "unknown");
    assert.strictEqual((await renew("111", P.signToken("purarun", { rid: first.rid, t: Date.now() }, { audience: "mazerats-purarun", expiresIn: 60 }))).d.reason, "unknown", "another game's token");
    assert.strictEqual((await ask(FF.handler, { ...ev("111", {}, "renew"), body: "null" })).status, 400);
    assert.strictEqual((await ask(FF.handler, { ...ev("111", {}, "renew"), body: "{" })).status, 400);
    assert.strictEqual((await ask(FF.handler, { ...ev("111", {}, "renew"), body: "x".repeat(40000) })).status, 413);
    banned = true; assert.strictEqual((await renew("111", t)).status, 403, "banned"); banned = false;
    store.settings[0].fallinFurniState = "maintenance";
    assert.strictEqual((await renew("111", t)).d.reason, "closed", "shut");
    store.settings[0].fallinFurniState = "live";
    const anon = await start(null);
    const anon2 = (await renew(null, anon)).d.token;
    assert.ok(anon2 && claims(anon2).sub === undefined, "a signed-out run is renewed, and is still nobody's");
    console.log("only its own player's, and refused when it should be: ok");

    fresh();
    t = await start("111");
    let last = t;
    for (const h of [2.9, 5.8, 8.7, 11.6, 14.5, 17.4, 20.3, 23.2]) { passed = h * HOUR; last = (await renew("111", last)).d.token; assert.ok(last, h + "h"); }
    c = claims(last);
    assert.ok(c.exp * 1000 <= c.t + 24 * HOUR, "the last one ends with the day");
    passed = 23.9 * HOUR; assert.ok(FF.readRun(last, null), "good until then");
    passed = 24 * HOUR + 1000;
    assert.strictEqual(FF.readRun(last, null), null, "and no token verifies after it");
    for (const old of [t, last]) assert.strictEqual((await renew("111", old)).d.reason, "too-old");
    assert.strictEqual((await score("111", last)).reason, "stale-run");
    console.log("never past a day from the start: ok");

    fresh();
    t = await start("111");
    passed = 10 * 1000;
    r = (await renew("111", t)).d.token;
    await log("111", r);
    assert.match((await score("111", r, { ms: 60000 })).error, /longer than the time since it started/, "the clock still counts from the first start");
    assert.match((await score("111", r, { ms: 12000 })).error, /add up to longer/, "and its rounds from its own");
    console.log("a renewal gives no extra time to claim: ok");

    // A level made easier while the run was paused: judged as it was dealt, like any run under way.
    fresh();
    t = await start("111");
    passed = 6 * HOUR;
    store.ff_levels[0] = { ...level(1), rev: 1, updatedAt: new Date(START + HOUR).toISOString(), rules: { seconds: 5, dropDelayMs: 500, dropSpeedMs: 500 } };
    store.ff_level_versions = [{ ...level(1), _id: "level-1:0", rev: 0, at: new Date(START - 30 * 24 * HOUR), supersededAt: new Date(START + HOUR) }];
    r = (await renew("111", t)).d.token;
    await log("111", r);
    assert.strictEqual((await score("111", r)).recorded, true, "dealt before the change: its own version");
    const late = await start("222");
    await log("222", late);
    assert.match((await (async () => { passed += MIN; return score("222", late); })()).error, /longer than its clock allows/, "begun after it: the new one");
    console.log("levels are still judged as they stood at the start: ok");

    // The launch, and a tournament.
    const midnight = Math.floor(START / 86400e3) * 86400e3;
    fresh({ ffLaunchAt: new Date(START + HOUR).toISOString() });
    t = await start("111");
    passed = 4 * HOUR;
    r = (await renew("111", t)).d.token;
    await log("111", r);
    assert.strictEqual((await score("111", r)).reason, "closed", "begun before the launch, however often renewed");
    const gate = { open: true, ffLaunchAt: new Date(midnight - 3 * 86400e3).toISOString(), openedMs: null };
    const week = FF.launchWeek(gate);
    const mid = FF.tournamentFor;
    assert.ok(mid(gate, week.toMs - MIN, week.toMs + 2.9 * HOUR), "in within three hours of the end: in the week, as before");
    assert.strictEqual(mid(gate, week.toMs - MIN, week.toMs + 3 * HOUR), null, "a day-long pause does not reopen a finished week");
    assert.ok(mid(gate, week.fromMs + MIN, week.fromMs + 20 * HOUR), "a long pause inside the week counts in it");
    console.log("the launch and tournaments: ok");

    fresh();
    t = await start("111");
    dbDown = true; console.error = () => {};
    assert.strictEqual((await renew("111", t)).status, 503, "the database away: asked again later");
    dbDown = false; console.error = quiet;

    /* ---- the page against it ---- */
    fresh();
    let p = page("111");
    p.begin(await start("111")); p.setRun(played); p.keepPassFresh();
    passed = 2 * HOUR; p.net.minute(); p.heard.visibilitychange();
    assert.deepStrictEqual(p.net.calls, [], "nothing asked while it has long to run");
    passed = 2.8 * HOUR; p.net.minute(); p.heard.visibilitychange();
    await settle(() => !p.pass().renewing);
    assert.deepStrictEqual(p.net.calls, ["renew"], "one quiet renewal with a quarter of an hour left, not two");
    passed = 5.5 * HOUR;
    await p.end(played);
    await settle(() => p.said.some(s => /On the board/.test(s)));
    console.log("page: renewed while it waits, and saved: ok");

    // Asleep past the token's end, and the run over before a minute is up.
    fresh();
    p = page("111");
    p.begin(await start("111"));
    passed = 9 * HOUR;
    await p.end(played);
    await settle(() => p.said.some(s => /On the board/.test(s)));
    assert.deepStrictEqual(p.net.calls, ["renew", "log", "score"], "renewed once, before the log");
    assert.strictEqual(store.ff_runs.length, 1);
    console.log("page: back from sleep and straight to the end: ok");

    // No connection at the end: kept, and Try again saves it. The kept copy too, after a reload.
    for (const reload of [false, true]) {
        fresh();
        p = page("111");
        p.begin(await start("111"));
        passed = 4 * HOUR; p.net.down = true;
        await p.end(played);
        await settle(() => p.line() && p.line().again);
        assert.match(p.line().text, /isn't saved yet/);
        assert.ok(!p.net.calls.includes("score"), "nothing sent on a dead token");
        p.net.down = false;
        if (!reload) p.line().again();
        else {
            const q = page("111");
            const held = JSON.parse(p.session.get("k"));
            assert.strictEqual(held.pass, undefined, "the kept copy holds only the run");
            const out = await q.tryRun(held);
            assert.strictEqual(out.data.recorded, true);
            continue;
        }
        await settle(() => p.said.some(s => /On the board/.test(s)));
        assert.strictEqual(p.keptRun(), null, "and let go once it is in");
    }
    console.log("page: a renewal that fails is tried again: ok");

    // This computer's clock put back five hours after the token was given: the server knows better.
    fresh();
    p = page("111");
    p.begin(await start("111"));
    passed = 5 * HOUR; p.net.skew = -5 * HOUR;
    await p.end(played);
    await settle(() => p.said.some(s => /On the board/.test(s)));
    console.log("page: a clock put back: ok");

    // Shut when it needs renewing, and open again after.
    fresh();
    p = page("111");
    p.begin(await start("111"));
    passed = 4 * HOUR; store.settings[0].fallinFurniState = "maintenance";
    await p.end(played);
    await settle(() => p.line() && p.line().again);
    store.settings[0].fallinFurniState = "live";
    p.line().again();
    await settle(() => p.said.some(s => /On the board/.test(s)));
    console.log("page: shut, then open again: ok");

    // Too old: said once, and nothing more is asked.
    fresh();
    p = page("111");
    p.begin(await start("111"));
    passed = 25 * HOUR;
    await p.end(played);
    await settle(() => p.said.some(s => /couldn't be entered/.test(s)));
    assert.strictEqual(p.net.calls.filter(x => x === "renew").length, 1);
    console.log("page: past a day: ok");

    // A new page and a server from before (no "renew"): plays on, and a live token still saves.
    fresh();
    p = page("111");
    p.begin(await start("111")); p.net.old = true;
    passed = 2.9 * HOUR;
    await p.end(played);
    await settle(() => p.said.some(s => /On the board/.test(s)));
    // An old page and this server: a token used as it was given, never renewed.
    fresh();
    t = await start("111");
    passed = 2.9 * HOUR;
    await log("111", t);
    assert.strictEqual((await score("111", t)).recorded, true);
    console.log("old page or old server: ok");

    // An ordinary run asks for nothing new.
    fresh();
    p = page("111");
    p.begin(await start("111"));
    passed = 20 * MIN;
    await p.end(played);
    await settle(() => p.said.some(s => /On the board/.test(s)));
    assert.deepStrictEqual(p.net.calls, ["log", "score"]);
    console.log("ALL GOOD");
    process.exit(0);
})().catch(e => { console.error = quiet; console.error(e); process.exit(1); });
