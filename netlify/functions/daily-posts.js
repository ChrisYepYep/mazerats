/* /.netlify/functions/daily-posts: the daily games' Discord posts, by hand (25 Dec 2026, the owner's).

   Finished games, final scores and the new day post themselves (_daily-discord.js, daily-discord.js). This is
   the Warren's list of them (Daily, Discord posts; js/admin-daily-posts.js), for when something was offline.

   GET  ?day=YYYY-MM-DD     every account; today, or one of the six days before it:
                            { day, today, days, ready, local, rows, guests, final, open }
        a row is { game, key, name, points, solved, of, misses, grid, at, post }, newest first; `key` is the
        public id, never the Discord one. `post` is { at, how, by }, or null when it hasn't gone.
   POST { kind: "done", game, day, key, again }   { kind: "final" | "open", day, again }
                            a "site" account; `again` posts one that has gone before

   Only what would have posted by itself: players with a nickname who aren't banned, no Guest Rats. A week
   back and no more, since what has been posted is remembered for a week. */
const { getDb } = require("./_db");
const { hasAccount, canWrite, refuseWrite, usernameFromToken, UNAUTHORIZED, AUTH_UNAVAILABLE, isAuthUnavailable } = require("./_auth");
const { SECURITY_HEADERS } = require("./_headers");
const { today, dayClosesAt } = require("./_daily");
const { publicIdOf } = require("./_publicid");
const { isGuestId } = require("./_guest");
const { withoutBanned } = require("./_bans");
const { totalOf } = require("./_speed");
const daily = require("./daily-scores");
const { _finalBoards: finalBoards } = require("./daily-discord");
const D = require("./_daily-discord");

const DAYS = 7;
const WHERE = { guess: ["guess_scores", {}], odd: ["daily_scores", { game: "odd" }] };

const json = (statusCode, data) => ({
    statusCode,
    headers: { ...SECURITY_HEADERS, "Cache-Control": "no-store" },
    body: JSON.stringify(data)
});

function lastDays() {
    const t = Date.parse(today() + "T00:00:00Z");
    return Array.from({ length: DAYS }, (_, i) => new Date(t - i * 86400000).toISOString().slice(0, 10));
}

// One game's finished days that may post, with each player's nickname as it is now; and how many guests there were.
async function finished(db, game, day) {
    const [collection, filter] = WHERE[game];
    const launch = await daily.launchCut(db);
    if (launch && day < launch.day) return { rows: [], guests: 0 };
    const all = await db.collection(collection)
        .find({ day, ...filter, ...daily.afterLaunch(launch) }, { projection: { _id: 0, playerId: 1, points: 1, bonus: 1, solved: 1, grid: 1, at: 1, day: 1 } })
        .sort({ at: -1 }).limit(1000).toArray();
    const theirs = all.filter(r => !isGuestId(r.playerId));
    const [kept] = await withoutBanned(db, [theirs], r => r && r.playerId);
    const players = kept.length ? await db.collection("players")
        .find({ id: { $in: kept.map(r => r.playerId) } }, { projection: { _id: 0, id: 1, nick: 1 } }).toArray() : [];
    const nick = new Map(players.map(p => [p.id, p.nick]));
    return { rows: kept.filter(r => nick.get(r.playerId)).map(r => ({ ...r, nick: nick.get(r.playerId) })), guests: all.length - theirs.length };
}

// A row still marked on its way after a minute: the function stopped before Discord answered, so it may have gone.
const howOf = row => (row.sendingAt ? (Date.now() - new Date(row.sendingAt) < D.CLAIM_MS ? "sending" : "unknown") : row.how || "sent");
const postView = row => (row ? { at: row.at, how: howOf(row), by: row.by || "" } : null);
const local = () => process.env.NETLIFY_DEV === "true" || !process.env.AWS_LAMBDA_FUNCTION_NAME;

async function list(db, day) {
    const games = Object.keys(WHERE);
    const found = await Promise.all(games.map(g => finished(db, g, day)));
    const ids = found.flatMap((f, i) => f.rows.map(r => D.doneId(games[i], day, r.playerId))).concat(`final:${day}`, `open:${day}`);
    const posts = new Map((await db.collection(D.COLLECTION).find({ id: { $in: ids } }, { projection: { _id: 0 } }).toArray()).map(p => [p.id, p]));
    const rows = found.flatMap((f, i) => f.rows.map(r => ({
        game: games[i], key: publicIdOf(r.playerId), name: r.nick,
        points: totalOf(r), solved: r.solved || 0, of: Array.isArray(r.grid) ? r.grid.length : 5,
        misses: games[i] === "guess" ? D.missesOf(r.grid) : null,
        grid: Array.isArray(r.grid) ? r.grid : [], at: r.at,
        post: postView(posts.get(D.doneId(games[i], day, r.playerId)))
    }))).sort((a, b) => String(b.at || "").localeCompare(String(a.at || "")));
    return {
        day, today: today(), days: lastDays(), ready: Boolean(D.webhook()), local: local(),
        rows, guests: found.reduce((n, f) => n + f.guests, 0),
        // The scores once the day has closed; the new day's post on the day itself.
        final: { can: Date.now() > dayClosesAt(day) && rows.length > 0, post: postView(posts.get(`final:${day}`)) },
        open: { can: day === today(), post: postView(posts.get(`open:${day}`)) }
    };
}

// { id, embed } for what was asked, or { error }.
async function build(db, b) {
    if (b.kind === "open") return b.day === today() ? { id: `open:${b.day}`, embed: D.openEmbed(b.day) } : { error: "Only today's games can be announced." };
    if (b.kind === "final") {
        if (!(Date.now() > dayClosesAt(b.day))) return { error: "That day is still being played. Its scores can go once it has closed, at five past midnight UTC." };
        const { boards, players } = await finalBoards(db, b.day);
        const embed = D.finalEmbed(b.day, boards, players);
        return embed ? { id: `final:${b.day}`, embed } : { error: "Nobody with a nickname finished a game that day." };
    }
    if (b.kind !== "done" || !Object.prototype.hasOwnProperty.call(WHERE, b.game)) return { error: "Unknown post" };
    const row = (await finished(db, b.game, b.day)).rows.find(r => publicIdOf(r.playerId) === b.key);
    if (!row || !b.key) return { error: "That finished game has gone, or its player has no nickname now. Reload the list." };
    return { id: D.doneId(b.game, b.day, row.playerId), embed: D.finishedEmbed(b.game, row.nick, row) };
}

const SAID = {
    already: [409, "That has been posted already. Reload the list."],
    sending: [409, "That is being posted right now. Wait a moment, then reload the list."],
    refused: [502, "Discord didn't take the post. Try again in a minute; if it keeps happening, check the webhook is still in the channel's settings."],
    unknown: [504, "Discord didn't answer in time. The post may have gone anyway: check the channel before trying again."]
};

exports.handler = async (event) => {
    if (event.httpMethod !== "GET" && event.httpMethod !== "POST") return json(405, { error: "Method not allowed" });
    let db;
    try { db = await getDb(); } catch (e) {
        console.error("daily-posts: database connection failed", e);
        return json(503, { error: "Database connection failed" });
    }
    try {
        if (!(await hasAccount(event))) return UNAUTHORIZED;
        if (event.httpMethod === "GET") {
            const day = String((event.queryStringParameters || {}).day || today());
            if (!lastDays().includes(day)) return json(400, { error: "Only the last seven days can be listed." });
            return json(200, await list(db, day));
        }
        if (!(await canWrite(event))) return await refuseWrite(event);
        let b;
        try { b = JSON.parse(event.body || "{}"); } catch (e) { b = null; }
        if (!b || typeof b !== "object") return json(400, { error: "Invalid request body" });
        if (!lastDays().includes(b.day)) return json(400, { error: "Only the last seven days can be posted." });
        const url = D.webhook();
        if (!url) return json(503, { error: local() ? "Posts only go from the live site, not from this computer." : "No channel is set up: DISCORD_DAILY_WEBHOOK isn't on Netlify, or the site hasn't been deployed since it was added." });
        const built = await build(db, b);
        if (built.error) return json(400, { error: built.error });
        const how = await D.postOnce(db, url, built.id, built.embed, D.SCHEDULED_MS - 2000, { again: b.again === true, by: usernameFromToken(event) || "an admin" });
        if (how === "sent") return json(200, { how });
        const [status, error] = SAID[how];
        return json(status, { error, how });
    } catch (e) {
        if (isAuthUnavailable(e)) return AUTH_UNAVAILABLE;
        console.error("daily-posts: request failed", e);
        return json(500, { error: "The Discord posts couldn't be reached just now." });
    }
};

/* Failures reported to /warren's Errors tab: see withErrorReporting in _errors.js. */
exports.handler = require("./_errors").withErrorReporting("daily-posts", exports.handler);
