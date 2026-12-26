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
let told = [], posted, sentRows, answer, lists, seen;
const reset = () => { told = []; posted = []; sentRows = new Map(); answer = () => ({ ok: true, status: 200, headers: new Map() }); lists = { guess_scores: [], daily_scores: [] }; seen = {}; };
const players = [{ id: "1", nick: "Cheese_Whisker" }, { id: "2", nick: "Tom" }, { id: "3", name: "RealDiscordName" }, { id: "4", nick: "Mo" }];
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
    "./_errors": { withErrorReporting: (n, f) => async (...a) => { const r = await f(...a); if (r && r.statusCode >= 500) told.push([n, JSON.parse(r.body).error]); return r; } },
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
    assert.equal(f.description, "**[Guess the Maze](https://mazerats.net/guess)**\n🥇 **Cheese\\_Whisker** · 5/5 rooms · no misses · 50 pts\n🥇 **Tom** · 5/5 rooms · no misses · 50 pts\n🥉 **Mo** · 5/5 rooms · no misses · 40 pts\n\n**[Odd One Out](https://mazerats.net/odd)**\nNobody finished this one.\n\n3 rats played.");
    assert.ok(fs.existsSync(path.join(__dirname, "..", new URL(f.image.url).pathname)), "the day's own banner");
    assert.equal(seen.guess_scores.day, yesterday); assert.deepEqual(seen.guess_scores.playerId, { $in: ["1", "2", "4"] });
    assert.equal(seen.daily_scores.game, "odd");
    assert.match(posted[1].embeds[0].description, /before <t:\d+:t>\.$/);
    assert.deepEqual(await S._run(db, HOOK, today), { final: "already", open: "already" });
    reset();
    assert.deepEqual(await S._run(db, HOOK, today), { final: "nobody played", open: "sent" });

    // Each top-scores line says why it is placed there, with the right singulars (26 Dec 2026).
    const b = (name, points, bonus, solved, grid) => ({ playerId: name, name, points, bonus, solved, ms: 9000, grid });
    const said = D.finalEmbed(yesterday, {
        guess: [b("A", 44, 102, 5, [1, 2, 3, 1, 1]), b("B", 38, 134, 4, [1, 1, 2, 0, 1]), b("C", 9, 0, 4, [1, 1, 1, 1, 2]), b("D", 0, 0, 0, [0, 0, 0, 0, 0])],
        odd: [b("A", 50, 134, 5, [1, 1, 1, 1, 1]), b("B", 1, 0, 1, [1, 0, 0, 0, 0])]
    }, 4).description.split("\n");
    assert.deepEqual(said.filter(l => / · /.test(l)), [
        "🥇 **A** · 5/5 rooms · 3 misses · 146 pts", "🥈 **B** · 4/5 rooms · 4 misses · 172 pts", "🥉 **C** · 4/5 rooms · 1 miss · 9 pts",
        "**4.** **D** · 0/5 rooms · 15 misses · 0 pts", "🥇 **A** · 5/5 spotted · 184 pts", "🥈 **B** · 1/5 spotted · 1 pt"]);
    // Discord's limits (title 256, description 4096, 6000 in all), with the longest nicknames, every character escaped.
    const long = Array.from({ length: 200 }, (x, i) => b("_".repeat(20), 50, 999, 0, [0, 0, 0, 0, 0]));
    const big = D.finalEmbed("2026-12-23", { guess: long, odd: long }, 9999);
    assert.ok(big.title.length <= 256 && big.description.length < 2000, `${big.description.length}`);
    assert.equal(big.description.split("\n").filter(l => /spotted|rooms/.test(l)).length, 10);

    // A rejected nickname never goes out, nor a name the row kept from before (26 Dec 2026).
    reset();
    lists.guess_scores = [p("1", "Old Name", 50, 1), p("2", "Tom", 40, 2)];
    players[1].nickRejected = { at: "x", by: "y" };
    assert.equal((await S._run(db, HOOK, today)).final, "sent");
    assert.match(posted[0].embeds[0].description, /🥇 \*\*Cheese\\_Whisker\*\* · 5\/5 rooms · no misses · 50 pts\n\n/);
    assert.ok(!/Tom|Old Name|rats played/.test(posted[0].embeds[0].description));
    delete players[1].nickRejected;

    // Never reached: given back and sent by the second wake. Slow to answer: kept. Both told, without the webhook.
    reset();
    lists.guess_scores = [p("1", "Cheese", 50, 1)];
    answer = () => Object.assign(new TypeError("fetch failed " + HOOK), { cause: { code: "ENOTFOUND" } });
    assert.deepEqual(await S._run(db, HOOK, today), { final: "refused", open: "refused" }); assert.equal(sentRows.size, 0);
    assert.deepEqual(told.map(t => t[0]), ["daily-discord", "daily-discord"]); assert.match(told[0][1], /ENOTFOUND/);
    answer = () => new Error("timeout " + HOOK);
    assert.deepEqual(await S._run(db, HOOK, today), { final: "unknown", open: "unknown" }); assert.equal(sentRows.size, 2);
    answer = () => ({ ok: false, status: 404, headers: new Map() });
    assert.equal(await D.postFinished(db, "odd", { id: "1" }, row), "refused");
    assert.deepEqual(told[4], ["daily-scores", "A Discord post failed: Discord refused it (HTTP 404)"]);
    assert.ok(!/webhooks|https?:/.test(JSON.stringify(told)), "no webhook address in a report");
    reset(); assert.equal((await S._run(db, HOOK, today)).open, "sent"); assert.equal(told.length, 0);
    // A webhook that isn't one: nothing sent, still 200, and told.
    process.env.DISCORD_DAILY_WEBHOOK = "https://example.com/secret-part";
    assert.equal((await S.handler()).statusCode, 200); assert.equal(told.length, 1); assert.ok(!/secret-part|example/.test(told[0][1]));
    live();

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
    // Left by a function that stopped, then refused: still not known to have gone.
    answer = () => new Promise(() => {});
    const inFlight = posted.length;
    D.postOnce(db, HOOK, D.doneId("guess", yesterday, "2"), {}, 1000);
    await new Promise(r => setTimeout(r, 20)); assert.equal(posted.length, inFlight + 1);
    lists.guess_scores.push(mk("2", yesterday));
    const left = async () => (await get(yesterday)).rows.find(r => r.game === "guess" && r.name === "Tom");
    sentRows.get(D.doneId("guess", yesterday, "2")).sendingAt = new Date(Date.now() - 120000);
    assert.equal((await left()).post.how, "unknown");
    answer = () => ({ ok: false, status: 500, headers: new Map() });
    assert.equal((await post({ ...job, key: (await left()).key, again: true })).status, 502); assert.equal((await left()).post.how, "unknown");
    // A rejected nickname isn't listed and can't be posted.
    const toms = (await left()).key; players[1].nickRejected = { at: "x", by: "y" };
    assert.equal(await left(), undefined); assert.equal((await post({ ...job, key: toms })).status, 400);
    delete players[1].nickRejected;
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
