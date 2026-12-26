/* The daily games in the Discord (25 Dec 2026, the owner's): what each post says, and the sending of it.

   Three posts, all to one channel, each with a slim banner of its own:
     finished   a player with a nickname finishes Guess the Maze or Odd One Out: guess-scores.js and
                daily-scores.js, the moment the day is first filed
     final      the day's final scores, once the day has closed: daily-discord.js, on a schedule
     open       the new day's games: daily-discord.js, straight after

   Guest Rats never post (the owner's: "Only with a nickname"), and the name is always the nickname read
   from the players row, never the Discord name publicName falls back to. The squares give no answers away,
   as in the games' own Copy result.

   Through a channel webhook of its own, DISCORD_DAILY_WEBHOOK (never in the repo). Unset, nothing is sent.
   Never from netlify dev or a tool, which talk to the live database.

   NOTHING POSTS TWICE. Each post has a row in daily_discord, made before it is sent: a unique id, so two
   requests at once make one post. A post Discord refused, or was never reached with, gives its row back; one
   Discord was slow to answer keeps it, since it may well have gone. The rows go after a week.

   One that fails is told to /warren's Errors tab (tellErrors), without the webhook's address.

   By hand as well, from the Warren (Daily, Discord posts; daily-posts.js), for anything that didn't go. */
const { ensureUniqueIndex } = require("./_db");
const { isGuestId } = require("./_guest");
const { publicIdOf } = require("./_publicid");
const { totalOf } = require("./_speed");
const { dayIsOpen, today } = require("./_daily");
const { withErrorReporting } = require("./_errors");

const COLLECTION = "daily_discord";
const KEEP_SECONDS = 7 * 24 * 60 * 60;
const SITE = "https://mazerats.net";
const WEBHOOK = /^https:\/\/(?:canary\.|ptb\.)?discord(?:app)?\.com\/api\/webhooks\/\d+\/[\w-]+$/;
// A player is waiting on a finished post, so it gets little time; the scheduled ones have more.
const FINISH_MS = 2000;
const SCHEDULED_MS = 8000;
const BOARD_SHOWN = 5;
// How long a post on its way holds off a second press; well past a function's life.
const CLAIM_MS = 60 * 1000;

const GAMES = {
    guess: { name: "Guess the Maze", path: "guess", banner: "guess", colour: 0xc1a05a },
    odd: { name: "Odd One Out", path: "odd", banner: "odd", colour: 0x6f8f4f }
};
const banner = name => ({ url: `${SITE}/assets/img/discord-daily-${name}.png` });
const linkTo = g => `[${GAMES[g].name}](${SITE}/${GAMES[g].path})`;

// A nickname as plain words: Discord's own markdown in it escaped.
const words = v => String(v == null ? "" : v).replace(/\s+/g, " ").trim().replace(/[\\*_~|`>#[\]()<:@-]/g, "\\$&");

// As the games' own Copy result: found on the first look, the second, the third, or not at all.
function squares(game, grid) {
    return (Array.isArray(grid) ? grid : [])
        .map(n => (!(n > 0) ? "🟥" : game === "odd" || n === 1 ? "🟩" : n === 2 ? "🟨" : "🟧")).join("");
}
// The wrong names a Guess the Maze day took (missesOf in guess-scores.js): three for a room not found.
const missesOf = grid => (Array.isArray(grid) ? grid : []).reduce((n, g) => n + (g > 0 ? g - 1 : 3), 0);

const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;
// How a day went: "5/5 rooms · 3 misses · 146 pts", "4/5 spotted · 142 pts".
function tally(game, row) {
    const found = `${row.solved || 0}/${Array.isArray(row.grid) ? row.grid.length : 5}`;
    const misses = missesOf(row.grid);
    const line = game === "guess" ? [`${found} rooms`, misses ? count(misses, "miss", "misses") : "no misses"] : [`${found} spotted`];
    return [...line, count(totalOf(row), "pt", "pts")].join(" · ");
}

/* ---------- the three posts, as Discord embeds ---------- */

// A day that has turned since is named: "finished Thursday's Guess the Maze".
function finishedEmbed(game, nick, row, now = today()) {
    return {
        color: GAMES[game].colour,
        description: `**${words(nick)}** finished ${row.day && row.day !== now ? `${dayName(row.day)}'s ` : ""}${linkTo(game)}\n${squares(game, row.grid)}  ${tally(game, row)}`,
        image: banner(GAMES[game].banner)
    };
}

// "Friday": the leaderboard names its day, and has a banner for each.
const dayName = day => new Date(day + "T00:00:00Z").toLocaleDateString("en-GB", { weekday: "long", timeZone: "UTC" });

// Level players share a place, by the same rule as the site's boards (Daily.ranks in js/daily.js).
function places(rows, game) {
    const secs = r => (Number.isFinite(r.ms) ? Math.floor(r.ms / 1000) : null);
    const level = (a, b) => totalOf(a) === totalOf(b) && a.solved === b.solved && secs(a) === secs(b)
        && (game !== "guess" || (a.points || 0) === (b.points || 0));
    const out = [];
    rows.forEach((r, i) => out.push(i && level(r, rows[i - 1]) ? out[i - 1] : i + 1));
    return out;
}

/* Each line says how the day went, not only the total (26 Dec 2026, the owner's): places go by rooms found
   and room points before the total, so a 172 under a 146 read as a mistake.

   `boards` is { guess: [rows], odd: [rows] }, in the boards' order; `players` how many different people
   are on them. Null when nobody played: an empty leaderboard is no news. */
function finalEmbed(day, boards, players) {
    if (!Object.values(boards).some(rows => rows.length)) return null;
    const part = game => {
        const rows = boards[game] || [], at = places(rows, game);
        const lines = rows.slice(0, BOARD_SHOWN).map((r, i) =>
            `${["🥇", "🥈", "🥉"][at[i] - 1] || `**${at[i]}.**`} **${words(r.name)}** · ${tally(game, r)}`);
        return `**${linkTo(game)}**\n${lines.length ? lines.join("\n") : "Nobody finished this one."}`;
    };
    return {
        color: 0xffcf5a,
        title: `${dayName(day)}'s top scores`,
        description: ["guess", "odd"].map(part).concat(players > 1 ? `${players} rats played.` : []).join("\n\n"),
        image: banner(`top-${dayName(day).toLowerCase()}`)
    };
}

function openEmbed(day) {
    // Discord shows <t:…:t> in each reader's own time.
    const closes = Date.parse(day + "T00:00:00Z") / 1000 + 24 * 60 * 60;
    return {
        color: 0xffb347,
        title: "Today's rounds are ready",
        description: `${linkTo("guess")} and ${linkTo("odd")} each have five new rounds, the same for everyone. Play before <t:${closes}:t>.`,
        image: banner("new")
    };
}

/* Whose name may go in the channel, from the players rows: Map of id to the nickname as it is now. Not a name
   the admins have rejected (26 Dec 2026): the site's boards keep one until the player changes it, but a post
   stays for good. Throws when the players can't be read, so nothing goes out unchecked. */
async function postable(db, ids) {
    const want = [...new Set(ids.map(String))];
    if (!want.length) return new Map();
    const rows = await db.collection("players")
        .find({ id: { $in: want } }, { projection: { _id: 0, id: 1, nick: 1, nickRejected: 1 } }).toArray();
    return new Map(rows.filter(p => typeof p.nick === "string" && p.nick && !p.nickRejected).map(p => [String(p.id), p.nick]));
}

/* ---------- sending ---------- */

/* A failure for the Errors tab, by the wrapper every function's own failures go through. Never throws, and
   waits a second and a half at most. `said` is plain words: never the webhook's address. */
async function tellErrors(name, said) {
    try { await withErrorReporting(name, async () => ({ statusCode: 502, body: JSON.stringify({ error: said }) }))({ httpMethod: "POST", headers: {} }); }
    catch (e) { /* it is in the function's log */ }
}

function webhook() {
    if (process.env.NETLIFY_DEV === "true" || !process.env.AWS_LAMBDA_FUNCTION_NAME) return "";
    const url = String(process.env.DISCORD_DAILY_WEBHOOK || "").trim();
    if (url && !WEBHOOK.test(url)) { console.error("daily-discord: DISCORD_DAILY_WEBHOOK isn't a Discord webhook address"); return ""; }
    return url;
}

// Discord was never reached, so the post can't have gone (26 Dec 2026).
const NOT_REACHED = new Set(["ENOTFOUND", "EAI_AGAIN", "ECONNREFUSED", "UND_ERR_CONNECT_TIMEOUT"]);

// { how, why }: "sent", "refused" (it did not go), or "unknown" (no answer: it may have).
async function send(url, embed, ms) {
    const until = Date.now() + ms;
    for (let tries = 0; ; tries++) {
        let res;
        try {
            res = await fetch(`${url}?wait=true`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ embeds: [embed], allowed_mentions: { parse: [] } }),
                signal: AbortSignal.timeout(Math.max(1, until - Date.now()))
            });
        } catch (e) {
            const code = String((e && e.cause && e.cause.code) || (e && e.name) || "");
            console.error("daily-discord: no answer from Discord", code);
            return NOT_REACHED.has(code) ? { how: "refused", why: `Discord couldn't be reached (${code})` } : { how: "unknown", why: `Discord didn't answer (${code})` };
        }
        if (res.ok) return { how: "sent" };
        // Too many at once: once more, if the wait it asks for fits.
        const wait = res.status === 429 ? Number(res.headers.get("retry-after")) * 1000 + 50 : NaN;
        if (tries === 0 && wait < until - Date.now() - 400) { await new Promise(r => setTimeout(r, wait)); continue; }
        console.error("daily-discord: Discord refused a post", res.status);
        return { how: "refused", why: `Discord refused it (HTTP ${res.status})` };
    }
}

/* One post, once: "sent", "refused", "unknown", or "already". `again` (the Warren only, asked first) sends one
   that has a row already, unless it is on its way this moment: "sending". The row says when it went, how, and
   who sent it by hand. `tell` is the function to report a failure under (the Warren's own answer reports its). */
async function postOnce(db, url, id, embed, ms, { again = false, by = "", tell = "" } = {}) {
    const col = db.collection(COLLECTION), now = new Date();
    await ensureUniqueIndex(col, "id");
    let held = false;
    if (again) {
        const free = { $or: [{ sendingAt: { $exists: false } }, { sendingAt: { $lt: new Date(now - CLAIM_MS) } }] };
        held = (await col.updateOne({ id, ...free }, { $set: { sendingAt: now } })).matchedCount > 0;
    }
    if (!held) {
        try {
            // "unknown" until Discord has answered, so a row left by a function that stopped never reads as posted.
            await col.insertOne({ id, at: now, sendingAt: now, how: "unknown" });
        } catch (e) {
            if (e && e.code === 11000) return again ? "sending" : "already";
            throw e;
        }
    }
    const { how, why } = await send(url, embed, ms);
    // It has gone, or not, by now: a row that can't be noted is only a line in the log.
    const note = how !== "refused" ? col.updateOne({ id }, { $set: { at: now, how, by }, $unset: { sendingAt: "" } })
        : held ? col.updateOne({ id }, { $unset: { sendingAt: "" } }) : col.deleteOne({ id });
    await note.catch(e => console.error("daily-discord: a post was not noted", e));
    if (tell && how !== "sent") await tellErrors(tell, `A Discord post failed: ${why}`);
    return how;
}
const doneId = (game, day, playerId) => `done:${game}:${day}:${publicIdOf(playerId)}`;

/* A day just filed, for the two score endpoints, which wait for it: Netlify may freeze a function the
   moment it has answered. Never throws, and never costs the player their score. */
async function postFinished(db, game, player, row) {
    try {
        const url = webhook();
        // A day filed after it closed is past its final scores already.
        if (!url || !player || isGuestId(player.id) || !dayIsOpen(row.day)) return "skipped";
        const who = await db.collection("players").findOne({ id: player.id }, { projection: { _id: 0, nick: 1 } });
        if (!who || typeof who.nick !== "string" || !who.nick) return "skipped";
        // The public id, so the row holds no Discord id.
        return await postOnce(db, url, doneId(game, row.day, player.id), finishedEmbed(game, who.nick, row), FINISH_MS,
            { tell: game === "odd" ? "daily-scores" : "guess-scores" });
    } catch (e) {
        console.error("daily-discord: a finished day was not posted", e);
        await tellErrors(game === "odd" ? "daily-scores" : "guess-scores", `A Discord post failed before it was sent (${(e && e.name) || "error"})`);
        return "failed";
    }
}

module.exports = { postFinished, postable, tellErrors, doneId, missesOf, GAMES, postOnce, webhook, finishedEmbed, finalEmbed, openEmbed, SCHEDULED_MS, CLAIM_MS, COLLECTION, KEEP_SECONDS };
