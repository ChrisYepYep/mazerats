/* daily-discord: yesterday's final scores and today's new games, to the Discord (25 Dec 2026, the owner's).

   Six minutes past midnight UTC, because a day takes its last moves until five past (GRACE_MS in
   _daily.js); again at 36 past for anything Discord refused the first time. Each post goes once, whichever
   wake sends it: see _daily-discord.js, which also words them.

   The scores are the site's own day boards, read by the same functions in the same order, without the
   Guest Rats.

   A SCHEDULED function (netlify.toml), never called over HTTP, and never from netlify dev. */
const { getDb, ensureTtlIndex } = require("./_db");
const { today } = require("./_daily");
const { isGuestId } = require("./_guest");
const { withoutBanned } = require("./_bans");
const daily = require("./daily-scores");
const guess = require("./guess-scores");
const D = require("./_daily-discord");

const dayBefore = day => new Date(Date.parse(day + "T00:00:00Z") - 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

/* { boards: { guess, odd }, players }: each board's rows, nicknamed and not banned. Guests are left out in
   the query, or enough of them would fill the read and push the nicknamed out of it. */
async function finalBoards(db, day) {
    const launch = await daily.launchCut(db);
    if (launch && day < launch.day) return { boards: { guess: [], odd: [] }, players: 0 };
    const only = await daily.nickedOnly(db);
    const ids = only.playerId ? only.playerId.$in.filter(x => typeof x === "string") : null;
    const match = { day, ...daily.afterLaunch(launch), playerId: ids ? { $in: ids } : { $not: /^guestrat:/ } };
    const lists = await Promise.all([
        guess.dayBoard(db.collection("guess_scores"), match, 200),
        daily.dayBoard(db.collection("daily_scores"), { game: "odd", ...match }, 200)
    ]);
    const [g, o] = (await withoutBanned(db, lists, r => r && r.playerId)).map(l => l.filter(r => !isGuestId(r.playerId)));
    return { boards: { guess: g, odd: o }, players: new Set([...g, ...o].map(r => String(r.playerId))).size };
}

async function run(db, url, day = today()) {
    const done = {}, before = dayBefore(day);
    await ensureTtlIndex(db, db.collection(D.COLLECTION), "at", D.KEEP_SECONDS).catch(e => console.error("daily-discord: no expiry on the posted rows", e));
    // Each on its own: scores that can't be read don't cost the day its opening post.
    try {
        const { boards, players } = await finalBoards(db, before);
        const embed = D.finalEmbed(before, boards, players);
        done.final = embed ? await D.postOnce(db, url, `final:${before}`, embed, D.SCHEDULED_MS) : "nobody played";
    } catch (e) {
        console.error("daily-discord: the final scores were not posted", e);
        done.final = "failed";
    }
    try {
        done.open = await D.postOnce(db, url, `open:${day}`, D.openEmbed(day), D.SCHEDULED_MS);
    } catch (e) {
        console.error("daily-discord: the new day was not posted", e);
        done.open = "failed";
    }
    return done;
}

exports.handler = async () => {
    const url = D.webhook();
    if (!url) return { statusCode: 200, body: JSON.stringify({ skipped: "no channel set, or not the published site" }) };
    let db;
    try {
        db = await getDb();
    } catch (e) {
        console.error("daily-discord: database connection failed", e);
        return { statusCode: 503, body: JSON.stringify({ error: "database" }) };
    }
    const done = await run(db, url);
    console.log("daily-discord:", JSON.stringify(done));
    return { statusCode: 200, body: JSON.stringify(done) };
};
exports._run = run;
exports._finalBoards = finalBoards;
