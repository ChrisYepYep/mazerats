/* The database calls a visit makes, kept down for the opening rush (26 Dec
   2026): the free database allows 100 a second. Counts them, and checks that
   what was cut changed nothing for sign-outs, limits or fresh answers.
   Nothing here reaches a real database.   node tools/test-opening-reads.js */
const fs = require("fs"), path = require("path"), vm = require("vm");
const ROOT = process.env.MR_ROOT || path.join(__dirname, "..");
process.env.SESSION_SECRET = "test-only";
delete process.env.MONGODB_URI; delete process.env.MONGO_URI;
let bad = 0;
const ok = (yes, what) => { if (!yes) bad++; console.log(`${yes ? "ok  " : "FAIL"} ${what}`); };

let ops = [], fail = null, hang = null;
const rows = { players: [], player_state: [], settings: [{ _id: "site" }], guess_scores: [], daily_scores: [], notifications: [] };
const counters = new Map();
const collection = name => {
    const own = f => (rows[name] || []).filter(r => ["id", "_id", "playerId"].every(k => f[k] === undefined || f[k] === r[k]));
    const did = m => { ops.push(`${name}.${m}`); if (fail === name) throw new Error("down"); };
    const cursor = list => ({ sort: () => cursor(list), limit: () => cursor(list), toArray: async () => list });
    return {
        collectionName: name,
        createIndex: async () => { did("createIndex"); },
        findOne: async f => { did("findOne"); if (hang === name) await new Promise(() => {}); return own(f)[0] || null; },
        find: f => { did("find"); return cursor(own(f)); },
        countDocuments: async () => { did("countDocuments"); return (rows[name] || []).length; },
        insertMany: async r => { did("insertMany"); (rows[name] = rows[name] || []).push(...r); },
        deleteOne: async () => { did("deleteOne"); },
        updateOne: async (f, u, o) => {
            did("updateOne");
            const list = rows[name] = rows[name] || [];
            let row = own(f)[0];
            if (!row && !(o && o.upsert)) return { matchedCount: 0 };
            if (!row) list.push(row = { ...f });
            Object.assign(row, u.$set);
            Object.entries(u.$push || {}).forEach(([k, v]) => { row[k] = [...(row[k] || []), ...v.$each]; });
            return { matchedCount: 1 };
        },
        findOneAndUpdate: async (f, u) => {
            did("findOneAndUpdate");
            const n = (counters.get(f._id) || 0) + u.$inc.n;
            counters.set(f._id, n);
            return { _id: f._id, n };
        }
    };
};
const db = { collection };
const fn = f => path.join(ROOT, "netlify", "functions", f);
const realDb = require(fn("_db.js"));
require.cache[require.resolve(fn("_db.js"))].exports = { ...realDb, getDb: async () => db };
const limiter = require(fn("_ratelimit.js"));
const { signPlayer, COOKIE, newSv } = require(fn("_player.js"));
const SV = newSv(), OLD_SV = SV - 1000;
const event = (o = {}) => ({
    httpMethod: o.method || "GET", queryStringParameters: o.q || {}, body: o.body ? JSON.stringify(o.body) : undefined,
    headers: { host: "test.local", origin: "https://test.local", "x-nf-client-connection-ip": o.ip || "203.0.113.5", "user-agent": "Mozilla/5.0",
        ...(o.as ? { cookie: `${COOKIE}=${signPlayer(o.as)}` } : {}) }
});
const call = async (name, o) => {
    ops = [];
    const res = await require(fn(`${name}.js`)).handler(event(o));
    return { status: res.statusCode, body: res.body ? JSON.parse(res.body) : null, n: ops.length, ops: ops.join(" ") };
};

(async () => {
    const quiet = console.error; console.error = () => {};
    const me = { id: "1", name: "a", sv: SV };
    rows.players.push({ id: "1", sv: SV, nick: "A", noticesSeen: ["seen"] });
    rows.player_state.push({ playerId: "1", walked: ["m1"] });

    // player-data
    let r = await call("player-data", { as: me });
    ok(r.status === 200 && r.body.stats && r.body.oddStats && r.n === 5, `player-data: the whole of it in 5 calls, both games' figures in it (${r.n}: ${r.ops})`);
    r = await call("player-data", { as: me, q: { stats: "0" } });
    ok(r.status === 200 && r.body.walked[0] === "m1" && !("stats" in r.body) && r.n === 2, `player-data?stats=0: the ticks in 2 calls (${r.n})`);
    r = await call("player-data", { as: me, method: "PUT", body: { walked: ["m2"] } });
    ok(r.status === 200 && r.body.walked.join() === "m1,m2" && r.body.stats, "player-data: a save answers with the list as saved, and the figures");
    r = await call("player-data", { as: me, q: { stats: "0" } });
    ok(r.body.walked.join() === "m1,m2", "player-data: the next read has the save in it");
    r = await call("player-data", { as: { ...me, sv: OLD_SV }, q: { stats: "0" } });
    ok(r.status === 401 && !/m1/.test(JSON.stringify(r.body)), "player-data?stats=0: a session signed out everywhere is refused");

    // notifications
    rows.notifications.push({ nid: "n1", text: "hello", at: new Date().toISOString(), audience: "players", to: ["1"] });
    r = await call("notifications", { as: me });
    ok(r.body.signedIn === true && r.body.notices.length === 1 && r.n === 2, `notifications: the player and their notices in 2 calls (${r.n})`);
    r = await call("notifications", { as: { ...me, sv: OLD_SV } });
    ok(r.body.signedIn === false && r.body.acct === null, "notifications: a session signed out everywhere is answered as signed out");
    fail = "players"; r = await call("notifications", { as: me }); fail = null;
    ok(r.status === 200 && r.body.signedIn === false, "notifications: a player who can't be read is answered as signed out");

    // presence
    const id = n => `presencetab${n}xyz`;
    await call("presence", { method: "POST", body: { id: id(0), live: true } });
    r = await call("presence", { method: "POST", body: { id: id(1), live: true, first: true } });
    ok(r.n === 1 && rows.presence_live.length === 2, `presence: a new tab is one call (${r.n}: ${r.ops})`);
    r = await call("presence", { method: "POST", body: { id: id(1), live: true } });
    ok(r.n === 1, "presence: the next check-in is one call");
    for (let i = 2; i < 40; i++) await call("presence", { method: "POST", body: { id: id(i), live: true, first: true } });
    ok(rows.presence_live.length === 20, `presence: saying "first" doesn't pass the cap on new tabs (${rows.presence_live.length})`);

    // track
    const click = n => ({ method: "POST", ip: `198.51.100.${n % 200}`, body: { events: Array.from({ length: 20 }, () => ({ name: "maze-open", label: "x", at: Date.now() })) } });
    await call("track", click(0));
    r = await call("track", click(1));
    ok(r.n === 2, `track: the next batch is 2 calls (${r.n}: ${r.ops})`);
    for (let i = 2; i < 120; i++) await call("track", click(i));
    ok(rows.site_events.length <= 1500, `track: still held to 1,500 rows a minute (${rows.site_events.length})`);

    // settings, with the database slow or away
    const clock = Date.now; let ahead = 0; Date.now = () => clock() + ahead;
    const within = (p, ms) => Promise.race([p, new Promise(r => setTimeout(() => r({ status: "none" }), ms))]);
    rows.settings[0].landingState = "enter";
    await call("settings");
    ahead = 10000; hang = "settings"; r = await within(call("settings"), 4000); hang = null;
    ok(r.status === 200 && r.body.landingState === "enter", `settings: a slow read is stood in for by the last copy, not left waiting (${r.status})`);
    fail = "settings"; r = await call("settings");
    ok(r.status === 200 && r.body.landingState === "enter", `settings: so is one that fails (${r.status})`);
    ahead = 100000; r = await call("settings"); fail = null;
    ok(r.status === 503, `settings: but not past 80 seconds (${r.status})`);
    rows.settings[0].landingState = "maintenance"; r = await call("settings");
    ok(r.body.landingState === "maintenance", "settings: a read that answers is always the one given");
    Date.now = clock;

    // the rate limit
    limiter._setDbForTests(db);
    const ask = async (name, o, times) => { let first = 0; for (let i = 1; i <= times; i++) if (await limiter.checkRateLimit(name, event(o)) && !first) first = i; return first; };
    ops = [];
    await ask("player-data", { ip: "192.0.2.1" }, 9);
    ok(!ops.some(o => /findOneAndUpdate/.test(o)), `rate limit: nine reads cost the database nothing (${ops.length})`);
    let at = await ask("player-data", { ip: "192.0.2.2" }, 300);
    ok(at > 240 && at <= 250, `rate limit: a reader is stopped just past 240 (at ${at})`);
    at = await ask("player-data", { ip: "192.0.2.3", method: "PUT" }, 100);
    ok(at === 61, `rate limit: saves are counted one by one, stopped at 61 (${at})`);
    at = await ask("profiles", { ip: "192.0.2.4", q: { q: "a" } }, 100);
    ok(at === 41, `rate limit: searches too, stopped at 41 (${at})`);

    // Account.fetchState, in js/account.js
    const src = fs.readFileSync(path.join(ROOT, "js", "account.js"), "utf8");
    const asked = [], timers = [], store = {}; const slot = { innerHTML: "", contains: () => false, querySelector: () => null, appendChild() {} }; let onReady = [], reply = () => ({ status: 200, body: {} });
    const el = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => "" : k === "dataset" ? {} : k === "length" ? 0 : k === "forEach" ? () => {} : el()), apply: () => null, set: () => true });
    const win = {
        console, setTimeout: (f, ms) => { timers.push({ f, ms }); return timers.length; }, clearTimeout() {}, setInterval: () => 0, clearInterval() {}, AbortController, URLSearchParams, URL,
        localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } }, sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} },
        location: { search: "", hash: "", pathname: "/home", origin: "https://test.local", href: "" }, history: { replaceState() {} }, navigator: {},
        addEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }),
        document: { readyState: "loading", addEventListener: (t, f) => { if (t === "DOMContentLoaded") onReady.push(f); }, getElementById: k => (k === "account-slot" ? slot : k === "account-signin" ? { addEventListener() {} } : null), querySelector: () => null, querySelectorAll: () => [], createElement: el, body: el(), documentElement: el(), visibilityState: "visible" },
        fetch: async (url, opts) => { const o = { url: String(url), method: (opts && opts.method) || "GET" }; asked.push(o); const a = await reply(o); return { ok: a.status < 400, status: a.status, json: async () => a.body }; }
    };
    win.window = win; win.top = win;
    vm.runInNewContext(`${src}\n;window.Account = window.Account || (typeof Account === "undefined" ? undefined : Account);`, win);
    const A = win.Account, player = i => ({ player: { id: String(i), publicId: `p${i}` } });
    let who = 1;
    reply = o => (/action=me/.test(o.url) ? { status: 200, body: player(who) } : { status: 200, body: { walked: [`of${who}`] } });
    const states = () => asked.filter(o => /player-data/.test(o.url));
    let got = [];
    A.onChange(p => { if (p) got.push(A.fetchState(), A.fetchState({ stats: false })); });
    await A.refresh(); let two = await Promise.all(got);
    ok(states().length === 1 && two[1].walked[0] === "of1", `account: two asks as it is announced are one request (${states().length})`);
    asked.length = 0; got = []; who = 2; await A.refresh(); two = await Promise.all(got);
    ok(states().length === 1 && two.every(s => s.walked[0] === "of2"), "account: another player signing in gets their own");
    asked.length = 0; const early = A.fetchState(); await null; const later = A.fetchState(); await Promise.all([early, later]);
    ok(states().length === 2, "account: an ask made later is a fresh one, though the first is still out");
    asked.length = 0; reply = () => ({ status: 500, body: {} });
    const lost = await Promise.all([A.fetchState(), A.fetchState()]);
    reply = () => ({ status: 200, body: { walked: ["back"] } });
    ok(lost.every(s => s === null) && (await A.fetchState()).walked[0] === "back", "account: a failed ask isn't kept for the next");
    asked.length = 0; await Promise.all([A.fetchState({ stats: false }), A.fetchState()]);
    ok(states().length === 2 && /stats=0/.test(states()[0].url) && !/stats=0/.test(states()[1].url), "account: a caller that wants the figures never gets an answer without them");

    // A slow or failing "who am I"
    A.onChange(() => {}); store.mazerats_account_who = "p1"; timers.length = 0;
    reply = () => ({ status: 503, body: {} });
    await A.refresh();
    onReady.slice(-1)[0] && await onReady.slice(-1)[0]();
    ok(/Checking/.test(slot.innerHTML) && !/Sign in</.test(slot.innerHTML), `account: a failed answer isn't shown as signed out (${slot.innerHTML.replace(/<[^>]*>/g, "")})`);
    const waits = [];
    for (let i = 0; i < 6; i++) { timers.length = 0; await A.refresh(); const t = timers.filter(x => x.ms >= 4000 && x.ms !== 10000).pop(); waits.push(t ? Math.round(t.ms / 1000) : 0); }
    ok(waits.every(w => w >= 4) && waits[5] >= 60 && waits[5] <= 90, `account: asked again, further apart each time (${waits.join(", ")}s)`);
    reply = () => ({ status: 200, body: { player: null } });
    await A.refresh(); await onReady.slice(-1)[0]();
    ok(/>Sign in</.test(slot.innerHTML), "account: a sure answer of nobody is shown as signed out");

    A.current = null;
    ok((await A.fetchState()) === null, "account: signed out, nothing is asked");

    console.error = quiet;
    console.log(bad ? `\n${bad} FAILED` : "\nall passed");
    process.exit(bad ? 1 : 0);
})().catch(e => { console.log("FAIL", e); process.exit(1); });
