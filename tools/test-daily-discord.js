/* The daily games' Discord posts (25 Dec 2026), on an in-memory database with Discord faked. Sends nothing.
   node tools/test-daily-discord.js */
"use strict";
const assert = require("assert");
const path = require("path");
const fs = require("fs");
const Module = require("module");
for (const k of Object.keys(process.env)) if (/MONGO|BLOBS|WEBHOOK|NETLIFY/i.test(k)) delete process.env[k];
process.env.SESSION_SECRET = "test-only";

const today = new Date().toISOString().slice(0, 10);
const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
let posted, sentRows, answer, lists, seen;
const reset = () => { posted = []; sentRows = new Map(); answer = () => ({ ok: true, status: 200, headers: new Map() }); lists = { guess_scores: [], daily_scores: [] }; seen = {}; };
const players = [{ id: "1", nick: "Cheese_Whisker" }, { id: "2", nick: "Tom" }, { id: "3", name: "RealDiscordName" }];
const db = { collection: name => ({
    collectionName: name,
    async findOne(q) { return name === "players" ? players.find(p => p.id === q.id) || null : null; },
    async distinct() { return players.filter(p => p.nick).map(p => p.id); },
    async insertOne(d) { if (sentRows.has(d.id)) throw Object.assign(new Error("dup"), { code: 11000 }); sentRows.set(d.id, d); },
    async deleteOne(q) { sentRows.delete(q.id); },
    async updateOne(q, u) {
        const r = sentRows.get(q.id);
        if (!r || (q.$or && r.sendingAt && !(r.sendingAt < q.$or[1].sendingAt.$lt))) return { matchedCount: 0 };
        Object.assign(r, u.$set); for (const k of Object.keys(u.$unset || {})) delete r[k];
        return { matchedCount: 1 };
    },
    find(q) {
        const rows = name === "daily_discord" ? [...sentRows.values()].filter(r => q.id.$in.includes(r.id))
            : name === "players" ? players.filter(p => q.id.$in.includes(p.id))
            : (lists[name] || []).filter(r => r.day === q.day && (!q.game || r.game === q.game));
        const c = { sort: () => c, limit: () => c, toArray: async () => rows };
        return c;
    },
    aggregate(p) { seen[name] = p[0].$match; return { toArray: async () => lists[name] }; }
}) };
const fakes = {
    "./_db": { getDb: async () => db, ensureUniqueIndex: async () => {}, ensureTtlIndex: async () => {}, ensureIndex: async () => {} },
    "./_bans": { writeRefusal: async () => null, withoutBanned: async (d, l) => l.map(x => x.filter(r => r.playerId !== "banned")) },
    "./_errors": { withErrorReporting: (n, f) => f },
    "./_auth": { hasAccount: async e => !!e.role, canWrite: async e => e.role === "admin", refuseWrite: async () => ({ statusCode: 403, body: "{}" }), usernameFromToken: () => "Chris", UNAUTHORIZED: { statusCode: 401, body: "{}" }, isAuthUnavailable: () => false }
};
const load0 = Module._load;
Module._load = function (req, parent, ...r) { if (fakes[req] && parent && /netlify[\\/]functions/.test(parent.filename)) return fakes[req]; return load0.call(this, req, parent, ...r); };
global.fetch = async (url, o) => { const a = answer(posted.length); if (a instanceof Error) throw a; posted.push({ url, ...JSON.parse(o.body) }); return a; };
const quiet = console.error; console.error = () => {};
const FN = path.join(__dirname, "..", "netlify", "functions");
const D = require(path.join(FN, "_daily-discord.js"));
const S = require(path.join(FN, "daily-discord.js"));
const daily = require(path.join(FN, "daily-scores.js"));
const HOOK = "https://discord.com/api/webhooks/1/test";
const live = () => { process.env.AWS_LAMBDA_FUNCTION_NAME = "x"; process.env.DISCORD_DAILY_WEBHOOK = HOOK; delete process.env.NETLIFY_DEV; };
const row = { day: today, points: 42, bonus: 100, solved: 4, grid: [1, 2, 3, 0, 1] };
const limited = (after) => ({ ok: false, status: 429, headers: new Map([["retry-after", after]]) });

(async () => {
    // Off the published site, or with no channel: nothing.
    reset(); live(); process.env.NETLIFY_DEV = "true";
    assert.equal(await D.postFinished(db, "guess", { id: "1" }, row), "skipped");
    live(); delete process.env.AWS_LAMBDA_FUNCTION_NAME;
    assert.equal(await D.postFinished(db, "guess", { id: "1" }, row), "skipped");
    live(); delete process.env.DISCORD_DAILY_WEBHOOK;
    assert.equal(await D.postFinished(db, "guess", { id: "1" }, row), "skipped");
    assert.equal(posted.length, 0);

    // A finish: worded, escaped, no pings, and once.
    live();
    assert.equal(await D.postFinished(db, "guess", { id: "1" }, row), "sent");
    const e = posted[0].embeds[0];
    assert.equal(e.description, "**Cheese\\_Whisker** finished [Guess the Maze](https://mazerats.net/guess)\n🟩🟨🟧🟥🟩  4/5 rooms · 6 misses · 142 pts");
    assert.deepEqual(posted[0].allowed_mentions, { parse: [] });
    assert.equal(await D.postFinished(db, "guess", { id: "1" }, row), "already");
    assert.equal(await D.postFinished(db, "odd", { id: "1" }, { ...row, grid: [1, 0, 1, 1, 1] }), "sent");
    assert.match(posted[1].embeds[0].description, /🟩🟥🟩🟩🟩 {2}4\/5 spotted · 142 pts$/);
    assert.ok(![...sentRows.keys()].some(k => /:1$/.test(k)), "no raw id kept");

    // Guests, players with no nickname, and days already closed never post.
    assert.equal(await D.postFinished(db, "guess", { id: "guestrat:4" }, row), "skipped");
    assert.equal(await D.postFinished(db, "guess", { id: "3", name: "RealDiscordName" }, row), "skipped");
    assert.equal(await D.postFinished(db, "guess", { id: "2" }, { ...row, day: "2026-01-01" }), "skipped");
    assert.equal(posted.length, 2);

    // Refused gives its turn back; no answer keeps it; too many at once tries again.
    reset(); answer = () => ({ ok: false, status: 500, headers: new Map() });
    assert.equal(await D.postFinished(db, "guess", { id: "1" }, row), "refused"); assert.equal(sentRows.size, 0);
    reset(); answer = () => new Error("timeout");
    assert.equal(await D.postFinished(db, "guess", { id: "1" }, row), "unknown"); assert.equal(sentRows.size, 1);
    reset(); answer = n => (n === 0 ? limited("0.1") : { ok: true, status: 200, headers: new Map() });
    assert.equal(await D.postFinished(db, "guess", { id: "1" }, row), "sent"); assert.equal(posted.length, 2);
    reset(); answer = () => limited("30");
    assert.equal(await D.postFinished(db, "guess", { id: "1" }, row), "refused"); assert.equal(posted.length, 1);

    // Midnight: final scores, then the new day, each once; guests and the banned left out; level players share a place.
    reset();
    const p = (playerId, name, points, ms) => ({ playerId, name, points, bonus: 0, solved: 5, ms, grid: [1, 1, 1, 1, 1] });
    lists.guess_scores = [p("banned", "Bad", 50, 1), p("1", "Cheese", 50, 9100), p("2", "Tom", 50, 9900), p("guestrat:1", "Guest Rat 1", 50, 12000), p("4", "Mo", 40, 9)];
    assert.deepEqual(await S._run(db, HOOK, today), { final: "sent", open: "sent" });
    const f = posted[0].embeds[0];
    assert.match(f.title, /^[A-Z][a-z]+day's top scores$/);
    assert.equal(f.description, "**[Guess the Maze](https://mazerats.net/guess)**\n🥇 **Cheese** · 50 pts\n🥇 **Tom** · 50 pts\n🥉 **Mo** · 40 pts\n\n**[Odd One Out](https://mazerats.net/odd)**\nNobody finished this one.\n\n3 rats played.");
    assert.ok(fs.existsSync(path.join(__dirname, "..", new URL(f.image.url).pathname)), "the day's own banner");
    assert.equal(seen.guess_scores.day, yesterday); assert.deepEqual(seen.guess_scores.playerId, { $in: ["1", "2"] });
    assert.equal(seen.daily_scores.game, "odd");
    assert.match(posted[1].embeds[0].description, /before <t:\d+:t>\.$/);
    assert.deepEqual(await S._run(db, HOOK, today), { final: "already", open: "already" });
    reset();
    assert.deepEqual(await S._run(db, HOOK, today), { final: "nobody played", open: "sent" });

    // By hand, from the Warren: daily-posts.js.
    const P = require(path.join(FN, "daily-posts.js"));
    const get = async (day, role = "viewer") => { const r = await P.handler({ httpMethod: "GET", role, queryStringParameters: day ? { day } : {} }); return { status: r.statusCode, ...JSON.parse(r.body) }; };
    const post = async (body, role = "admin") => { const r = await P.handler({ httpMethod: "POST", role, body: JSON.stringify(body) }); return { status: r.statusCode, ...JSON.parse(r.body) }; };
    const at = d => d + "T12:00:00.000Z";
    reset();
    const mk = (playerId, day, o = {}) => ({ playerId, name: "stored name", day, points: 42, bonus: 100, solved: 4, grid: [1, 2, 3, 0, 1], at: at(day), ...o });
    lists.guess_scores = [mk("1", yesterday), mk("banned", yesterday), mk("3", yesterday), mk("guestrat:9", yesterday), mk("2", today)];
    lists.daily_scores = [mk("2", yesterday, { game: "odd", at: yesterday + "T13:00:00.000Z" }), mk("1", yesterday, { game: "onewall" })];
    assert.equal((await get(yesterday, null)).status, 401);
    assert.equal((await get("2026-01-01")).status, 400);
    let l = await get(yesterday);
    assert.deepEqual(l.rows.map(r => [r.game, r.name, r.points, r.misses, r.post]), [["odd", "Tom", 142, null, null], ["guess", "Cheese_Whisker", 142, 6, null]]);
    assert.equal(l.guests, 1); assert.equal(l.days.length, 7); assert.equal(l.ready, true); assert.equal(l.open.can, false);
    assert.ok(!JSON.stringify(l).includes("stored name") && l.rows.every(r => !["1", "2"].includes(r.key)), "no Discord name or id in the list");
    const job = { kind: "done", game: "guess", day: yesterday, key: l.rows[1].key };
    assert.equal((await post(job, "viewer")).status, 403); assert.equal(posted.length, 0);
    assert.equal((await post(job)).status, 200);
    assert.match(posted[0].embeds[0].description, /^\*\*Cheese\\_Whisker\*\* finished [A-Z][a-z]+day's \[Guess the Maze\]/);
    l = await get(yesterday);
    assert.equal(l.rows[1].post.how, "sent"); assert.equal(l.rows[1].post.by, "Chris"); assert.equal(l.rows[0].post, null);
    assert.equal((await post(job)).status, 409); assert.equal(posted.length, 1);
    assert.equal((await post({ ...job, again: true })).status, 200); assert.equal(posted.length, 2);
    // Two presses at once make one post, and a refused repeat still counts as posted.
    [...sentRows.values()][0].sendingAt = new Date();
    assert.equal((await post({ ...job, again: true })).status, 409); assert.equal(posted.length, 2);
    delete [...sentRows.values()][0].sendingAt;
    answer = () => ({ ok: false, status: 500, headers: new Map() });
    assert.equal((await post({ ...job, again: true })).status, 502); assert.equal((await get(yesterday)).rows[1].post.how, "sent");
    answer = () => new Error("timeout");
    assert.equal((await post({ ...job, game: "odd", key: l.rows[0].key })).status, 504); assert.equal((await get(yesterday)).rows[0].post.how, "unknown");
    // Today: the player's own finish and the Warren share one row; its scores wait for the day to close.
    answer = () => ({ ok: true, status: 200, headers: new Map() });
    assert.equal(await D.postFinished(db, "guess", { id: "2" }, row), "sent");
    l = await get(); assert.equal(l.rows[0].post.how, "sent"); assert.equal(l.final.can, false); assert.equal(l.open.can, true);
    assert.equal((await post({ kind: "final", day: today })).status, 400);
    assert.equal((await post({ kind: "open", day: yesterday })).status, 400);
    assert.equal((await post({ kind: "open", day: today })).status, 200);
    assert.equal((await post({ kind: "done", game: "guess", day: today, key: "nobody" })).status, 400);
    assert.equal((await post({ kind: "done", game: "constructor", day: today, key: "x" })).status, 400);
    delete process.env.DISCORD_DAILY_WEBHOOK;
    assert.equal((await post(job)).status, 503); assert.equal((await get()).ready, false);
    live();

    // The hook sits only on the first filing.
    assert.equal(typeof daily.dayBoard, "function");
    for (const n of ["guess", "odd", "new", ...["mon", "tues", "wednes", "thurs", "fri", "satur", "sun"].map(d => `top-${d}day`)]) assert.ok(fs.existsSync(path.join(__dirname, "..", "assets", "img", `discord-daily-${n}.png`)));
    console.error = quiet;
    console.log("daily-discord: all good");
})().catch(e => { console.error = quiet; console.error(e); process.exit(1); });
