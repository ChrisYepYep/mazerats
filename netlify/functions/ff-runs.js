/* /.netlify/functions/ff-runs — every round of Fallin' Furni that was played,
   and the admin panel's reading of them.

   POST {…}        record one finished or abandoned run. Public, unvalidated.
   GET ?range=7d   the whole picture, for an administrator.

   ----------------------------------------------------------------------
   WHY THIS IS NOT ff-scores.js

   They look like the same thing and they are opposites.

   ff-scores is a CLAIM. It only accepts signed-in players, only keeps each
   player's best run, refuses anything faster than the furni could physically
   fall, and exists to be shown to the public. Everything it does is about
   deciding whether to believe a number.

   This is a RECORD. It takes everything — runs that cleared nothing, runs by
   people who never signed in, runs somebody walked away from halfway — and
   keeps them all, because the question it answers is "what actually happens
   when people play this", and a run that ended badly is the most informative
   kind there is. It is never shown to a player and never ranks anybody.

   Two collections rather than one for the same reason. Pruning the run log
   must never touch the leaderboard, and the leaderboard's one-row-per-player
   shape would throw away exactly the history this is for.

   ----------------------------------------------------------------------
   WHO PLAYED, AND THE ADDRESS THEY PLAYED FROM

   This used to store nothing that could group one person's runs together,
   and said so at length. It stores the IP address now, and grouping runs by
   it is the point rather than a side effect: the admin panel lists every
   address and every run that came from it, so several accounts sharing one
   connection are visible.

   That is a real change to what this collection is. An anonymous run is no
   longer anonymous — it carries the address it came from, which is personal
   data, and two runs from one household can now be tied together whether or
   not anybody signed in.

   SO THE PRIVACY POLICY HAD TO CHANGE WITH IT. js/privacy-content.js said in
   as many words that no IP address was recorded and that signed-out runs
   could not be grouped; both sentences were true when they were written and
   would have been lies the moment this shipped. They were rewritten in the
   same change. If this ever stops recording addresses, that text goes back —
   the two are one decision, not two.

   The address is taken only from the header Netlify computes, never from
   x-forwarded-for, for the reason spelled out in clientIp below. It is
   pruned on the same 60-day clock as the rest of the row, because it is part
   of the row and not a separate store.

   A SIGNED-IN player is stored by name as well, and that is a real difference
   from js/track.js, which promises it cannot identify anybody. It is not that
   promise being broken, because this is not that system: signing in to
   Fallin' Furni already puts your name on a public leaderboard, and this
   records the same games that board is built from.

   ----------------------------------------------------------------------
   HOW MUCH OF THIS IS TRUE

   The round runs in the browser, so every number here is the page's word for
   it, exactly as ff-scores.js says of its own input. The difference is that
   it does not matter much: nothing is ranked, nothing is awarded, and a
   person who fakes a run log is lying to a graph that only an administrator
   reads. So there is no physics floor here — it would reject honest data
   from a build that changed its timings and buy nothing.

   What IS enforced is shape and size, because an endpoint that writes
   whatever it is handed into a database is a different problem entirely. */

const { getDb, ensureTtlIndex } = require("./_db");
const {
    hasAccount, roleOf, WRITE_SCOPES, UNAUTHORIZED, isAuthUnavailable, AUTH_UNAVAILABLE
} = require("./_auth");
const { livePlayerFrom } = require("./_player");
const { SECURITY_HEADERS } = require("./_headers");
// The leaderboard's run token, verified the same way it verifies it.
const { readRun } = require("./ff-scores");

const COLLECTION = "ff_runs";
const LEVELS = "ff_levels";

/* 60 days (3 Dec 2026, the owner's: "change it to 60 days"; it was 180).
   Each round keeps the IP address it was played from, and 180 days was long
   to hold that for a game. Two months still shows a difficulty curve. */
const KEEP_DAYS = 60;

/* Caps. A run has one entry per level played, plus one per life lost — a
   lost round is logged and then played again. It used to be a flat 200,
   four times what the game can produce, and every one of those entries
   could carry a 120-character id the level table then grouped on: a single
   request could add two hundred invented "levels" to the admin panel.

   So the ceiling is what the game can actually do: every published level,
   plus a retry for each life a run can have (three to start, one back per
   ten cleared), plus the round walked out of. A few more on top for a
   level published while somebody was mid-run. */
const STARTING_LIVES = 3;
const LIFE_EVERY = 10;              // js/room-game.js; was 5 until 25 Oct
const LEVEL_SLACK = 5;
const maxLevelsFor = (published) =>
    published + STARTING_LIVES + Math.floor(published / LIFE_EVERY) + 1 + LEVEL_SLACK;
const MAX_ID = 64;
const MAX_NAME = 80;

/* THE WHOLE REQUEST, capped before it is parsed. An honest run of the full
   game is about ten kilobytes of JSON; this is room for twice that and then
   some, and it is well inside the 64KB a keepalive request may carry at
   all — so nothing the page can send is refused, and nothing much larger
   than it is read. */
const MAX_BODY = 32 * 1024;

/* AND A CEILING FOR EVERYBODY AT ONCE. The per-address limit below stops one
   connection filling the collection; it does nothing about many — and an
   address is the cheapest thing on the internet to have lots of. These cap
   the rows written per hour and per day across the whole site. Set far
   above anything this game will see honestly (launch week, a few hundred
   players, is a few thousand runs a DAY), and low enough that the worst a
   flood can do before it is stopped is tens of megabytes, not the database.
   A run refused here is only a missing row in a chart. */
const GLOBAL_PER_HOUR = 1500;
const GLOBAL_PER_DAY = 10000;

/* How many runs one address may record in a window. This takes a POST from
   anybody, unsigned, and every one is a document kept for six months — so
   without a ceiling a loop in a terminal could fill the collection and
   drown the panel's charts in invented rounds. A real round of Fallin'
   Furni takes minutes; thirty in ten minutes is a household playing flat
   out, with room to spare.

   Counted on the `net` each row carries — the address, or its /64 for
   IPv6, see clientNet below — and only over the rows that were not
   vouched for by a signed-in run token (see WHY A SIGNED-IN RUN IS NOT
   COUNTED). It was counted on the raw `ip`, which an IPv6 client could
   change on every request. A request with no
   address is not counted — the same choice contact.js makes, and for the
   same reason: a shared stand-in would let strangers throttle each other. */
const RATE_LIMIT_COUNT = 30;
const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;

/* ----------------------------------------------------------------------
   WHY A SIGNED-IN RUN IS NOT COUNTED AGAINST EITHER CEILING ABOVE

   Both ceilings used to count every row, and the leaderboard refuses a
   score whose run log is missing (see THE RUN LOG in ff-scores.js). So the
   caps were not only a limit on this collection — they were a switch that
   turned the board off. A loop posting junk from a handful of addresses
   filled GLOBAL_PER_HOUR, every honest log after that came back 429 "busy",
   and every honest score after THAT came back "no-run-log". One stranger
   could shut the leaderboard for an hour at a time. The per-address cap did
   the same thing on a smaller scale to a household or a school sharing one
   connection: the thirty-first run was refused its log and so its score.

   A log that carries a VALID RUN TOKEN BOUND TO THE SIGNED-IN PLAYER who
   sent it is a different thing from an anonymous POST. The token was minted
   by ff-scores for that Discord account, one row per token (the unique rid
   index), so a flood of those needs a flood of accounts. Those rows skip the
   address and global ceilings — which are left to the token-less rows they
   were written for, and COUNT only those rows, so honest signed-in play can
   never fill them up either — and are held instead to a ceiling of their
   own, per account. Generous: a round that ends on the first seat takes
   seconds, and a player who dies at once and presses Play again all
   evening still sits far below it. A signed-out token proves nothing about
   who sent it (they are free to mint), so it is treated as no token. */
const PLAYER_RATE_LIMIT_COUNT = 60;
const PLAYER_RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;
const PLAYER_PER_DAY = 600;
/* The rows the address and global ceilings count: everything EXCEPT a log
   that was exempt from them.

   MARKED, NOT INFERRED (30 Sept 2026). This used to be the complement of
   "a token AND an account", which is not the test the exemption applies:
   that also needs the token to be bound to THIS account. A signed-in player
   holding signed-out tokens (free to mint) wrote rows with an rid and a
   playerId that were held to the address ceilings but never counted by
   them — so they could fill the collection without end. The exempt rows
   now carry `vouched: true`, written by the very test that exempts them,
   and everything else counts. A row from before the field has no flag and
   counts, which is the safe side. */
const COUNTED = { vouched: { $ne: true } };

/* THE ADDRESS AS A SUBSCRIBER, for the per-address limit: clientNet from
   _net.js, the helper every limiter on the site now counts with.

   An IPv4 address is roughly one household. An IPv6 address is not: an ISP
   hands every subscriber a whole /64 and a machine can pick a fresh address
   from it for every request, so a limit keyed on the full address limited
   nothing. The /64 is the unit that is one connection, and an IPv4 address
   written as IPv6 (::ffff:1.2.3.4) is the IPv4 address. Null when Netlify
   gave no address, which the limit skips, as it always did. */
const { clientNet } = require("./_net");
// Banned accounts' and networks' runs are not logged (29 Sept 2026; see record()).
const Bans = require("./_bans");

/* The database prunes the log itself, as track.js has it do for site
   events: a TTL index on `at` rather than a deleteMany on every write, which
   was a collection scan per round played until an index happened to cover
   it. createIndex is a no-op when the index already exists, so this is
   asked once per warm container. The second index is what the rate limit
   counts on. An index of another length is changed in place (ensureTtlIndex,
   3 Dec 2026, when the keep went from 180 days to 60). If the TTL index still
   cannot be made, the manual prune stays in use, so
   the retention promise never quietly lapses. */
let indexState = null;          // null = not yet tried; true/false = TTL in place
async function ensureIndexes(db) {
    if (indexState !== null) return indexState;
    const col = db.collection(COLLECTION);
    let ttl = true;
    await ensureTtlIndex(db, col, "at", KEEP_DAYS * 24 * 60 * 60)
        .catch(e => { ttl = false; console.warn("ff-runs: TTL index not created -", e.message); });
    await col.createIndex({ ip: 1, at: -1 }).catch(() => {});
    // What the per-address and per-account limits count on now; see
    // clientNet and PLAYER_RATE_LIMIT_COUNT.
    await col.createIndex({ net: 1, at: -1 }).catch(() => {});
    await col.createIndex({ playerId: 1, at: -1 }).catch(() => {});
    /* One log row per run token, and the leaderboard's way in: ff-scores.js
       looks a run up by `rid` to check the score against it. Partial, so the
       rows with no token (signed-out starts that failed, and every row from
       before this) are not all one duplicate null. */
    await col.createIndex({ rid: 1 },
        { unique: true, partialFilterExpression: { rid: { $type: "string" } } }).catch(() => {});
    indexState = ttl;
    return indexState;
}

/* Every level id there is, and how many are published, for the caps above.
   Unpublished ones count as known: a level can be unpublished in the middle
   of somebody's run, and that run's entry for it is still a real one.

   So do DELETED ones that still have a version kept (ff_level_versions, see
   ff-levels.js). ff-scores judges a run dealt a since-deleted level by that
   snapshot — but this dropped the level's round from the log, so the log no
   longer matched the run and every run under way when a level was deleted
   was refused as "does not match its own run log". The versions last a week
   after a delete, which is far longer than any run. */
async function knownLevels(db) {
    const [rows, kept] = await Promise.all([
        db.collection(LEVELS).find({}, { projection: { _id: 0, id: 1, published: 1, powerups: 1 } }).toArray(),
        db.collection("ff_level_versions").distinct("id").catch(() => [])
    ]);
    const ids = new Set(rows.map(r => String(r.id)));
    kept.forEach(id => ids.add(String(id)));
    return {
        ids,
        published: rows.filter(r => r.published === true).length,
        /* Published levels with a love potion: each is a life a run can win,
           and so a retry it can play (25 Oct 2026). */
        potions: rows.filter(r => r.published === true && Array.isArray(r.powerups) &&
            r.powerups.some(p => p && p.kind === "potion")).length
    };
}

const json = (statusCode, data) => ({
    statusCode,
    headers: { ...SECURITY_HEADERS, "Cache-Control": "no-store" },
    body: JSON.stringify(data)
});

/* Anything that is not a number becomes ZERO where zero is in range, rather
   than the bottom of it. A body sending points: {} was being stored as
   -999999 points, which is not a refusal — it is a wrong answer that then
   turns up in a chart as a real figure. */
const clampInt = (v, lo, hi) => {
    const n = Math.round(Number(v));
    if (!Number.isFinite(n)) return lo <= 0 && hi >= 0 ? 0 : lo;
    return Math.max(lo, Math.min(hi, n));
};

const str = (v, max) => String(v === undefined || v === null ? "" : v).slice(0, max);

/* The same rule room-figure.js applies before it will ask Habbo about a name,
   copied rather than loosened so the two cannot drift into disagreeing about
   what a habbo name is. Anything else becomes null, which reads as "played
   without giving a name" — the honest description of a value we will not
   keep. Note what the character set leaves out: <, >, &, quotes and spaces. */
// Widened with room-figure.js's to the client's -=?!@:., (30 Sept 2026).
const HABBO_NAME = /^[A-Za-z0-9_\-=?!@:.,]{1,32}$/;
const habboName = (v) => {
    const s = String(v === undefined || v === null ? "" : v).trim();
    return HABBO_NAME.test(s) ? s : null;
};

/* WHICH ORIGINS HOTEL that name is on (30 Sept 2026) - the game's picker
   offers COM, ES and BR, the three room-figure.js can ask. Only with a name:
   a name that came without one is from a page older than the picker, when
   every lookup went to COM. Anything but the three is COM for the same
   reason, and none of them can be markup. */
const HOTELS = ["COM", "ES", "BR"];
const hotelFor = (habbo, v) => {
    if (!habbo) return null;
    const s = typeof v === "string" ? v.trim().toUpperCase() : "";
    return HOTELS.includes(s) ? s : "COM";
};

/* THE ADDRESS THE ROUND WAS PLAYED FROM.

   Only the value Netlify computes, exactly as contact.js and auth.js take
   it — never x-forwarded-for, which the client sets and could therefore make
   say anything. Here that matters for a different reason than it does on a
   rate limit: a spoofable address does not merely let somebody dodge the
   grouping, it lets them put their runs under SOMEBODY ELSE'S address, and a
   panel built to show who is playing from where would then be showing an
   answer an attacker chose.

   Null when the header is absent — on a local `netlify dev`, for instance.
   Null rather than a shared literal like "unknown", so that runs with no
   address are one bucket the panel can label honestly instead of a fake
   address that reads like a real one. */
function clientIp(event) {
    return (event.headers || {})["x-nf-client-connection-ip"] || null;
}

/* One level as it was played. The game already computes all of this in
   RoomGame's summary() — this only decides which of it is worth keeping and
   puts a ceiling on every number, so a malformed or hostile body cannot
   store anything but small values in known fields. */
function cleanLevel(raw) {
    if (!raw || typeof raw !== "object") return null;
    return {
        /* The id is what the report groups on; the name is only what it gets
           labelled with. A level's id is the slug it was created under and
           does not change when it is renamed, so a level keeps one row in the
           table across its whole life — which is the point of recording any
           of this, since the reason to rename a level is usually that you
           have just changed it. */
        // Too long is not truncated into somebody else's id; it is no id at
        // all, and record() drops any id that is not a real level's.
        id: String(raw.id === undefined || raw.id === null ? "" : raw.id).length > MAX_ID
            ? "" : str(raw.id, MAX_ID),
        name: str(raw.name, MAX_NAME) || "Level",
        won: raw.won === true,
        // Why the level ended: the game's own word — "seated", "timeout",
        // "decoy", "wrong". Kept as a short token, never rendered as markup.
        why: str(raw.why, 24),
        seats: clampInt(raw.seats, 0, 999),
        seatsOf: clampInt(raw.seatsOf, 0, 999),
        seconds: clampInt(raw.seconds, 0, 86400),
        allowed: clampInt(raw.allowed, 0, 86400),
        penalty: clampInt(raw.penalty, 0, 86400),
        points: clampInt(raw.points, -999999, 999999),
        streak: clampInt(raw.streak, 0, 999),
        retried: raw.retried === true
    };
}

exports.handler = async (event) => {
    let db;
    try {
        db = await getDb();
    } catch (e) {
        console.error("ff-runs: database connection failed", e);
        return json(503, { error: "Database connection failed" });
    }

    if (event.httpMethod === "POST") return record(db, event);
    if (event.httpMethod === "GET") {
        /* The account checks THROW when the accounts cannot be read; see
           authUnavailableError in _auth.js. A 503 the panel retries, never a
           401 it would take for a dead session. */
        try {
            return await report(db, event);
        } catch (e) {
            if (isAuthUnavailable(e)) return AUTH_UNAVAILABLE;
            throw e;
        }
    }
    return json(405, { error: "Method not allowed" });
};

/* ------------------------------------------------------------- RECORDING */

async function record(db, event) {
    // Measured before parsing, so an oversized body costs nothing to refuse.
    const raw = event.body || "";
    const size = event.isBase64Encoded ? Math.floor(raw.length * 3 / 4) : raw.length;
    if (size > MAX_BODY) return json(413, { recorded: false, reason: "too-large" });

    let body;
    try {
        body = JSON.parse(event.isBase64Encoded ? Buffer.from(raw, "base64").toString("utf8") : (raw || "{}"));
    } catch (e) {
        return json(400, { error: "Invalid request body" });
    }
    if (!body || typeof body !== "object") return json(400, { error: "Invalid request body" });

    /* A BANNED ACCOUNT OR NETWORK'S RUNS ARE NOT LOGGED (29 Sept 2026; see
       _bans.js). Dropped with a bare 204 rather than refused: this is the
       admins' analytics, the page sends it without waiting on the answer,
       and the run itself was already refused its token by ff-scores.js. A
       bans lookup that fails is the 503 any other database failure here is. */
    /* (4 Dec 2026, the bug scan) The session is checked against its row, as
       every other player writer does: after a forget or "Sign out everywhere"
       the old cookie used to go on filing runs under the Discord id and name
       for up to 30 days. A revoked session now logs as a signed-out run. */
    const player = await livePlayerFrom(db, event);
    try {
        if (await Bans.lookUp(db, event, (player || {}).id || null)) {
            return { statusCode: 204, headers: { ...SECURITY_HEADERS, "Cache-Control": "no-store" }, body: "" };
        }
    } catch (e) {
        console.error("ff-runs: could not look up bans", e);
        return json(503, { recorded: false, reason: "unavailable" });
    }

    let known;
    try { known = await knownLevels(db); }
    catch (e) {
        console.error("ff-runs: could not read the levels", e);
        return json(503, { recorded: false, reason: "unavailable" });
    }

    /* ONLY LEVELS THAT EXIST. An entry whose id is not a level in ff_levels
       is dropped rather than stored: it is either invented or from a level
       since deleted, and either way the admin panel would give it a row of
       its own. */
    const levels = Array.isArray(body.levels)
        ? body.levels.slice(0, maxLevelsFor(known.published) + (known.potions || 0)).map(cleanLevel)
            .filter(l => l && l.id && known.ids.has(l.id))
        : [];

    /* A run with no levels in it never started — the page opened the game and
       closed it again. Those are not runs and there would be one for every
       visit, so they are dropped rather than stored. */
    if (!levels.length) return json(200, { recorded: false, reason: "empty" });

    // Signed in or not; either is fine and only one of them has a name.
    /* THE RUN TOKEN, verified exactly as the leaderboard verifies it, and
       filed as its run id — which is how ff-scores.js finds this row to check
       a score against. Anything that does not verify is stored without one:
       the log keeps every run, and only the board cares. */
    const claims = body.run ? readRun(body.run, player) : null;

    const outcome = ["won", "lost", "abandoned"].includes(body.outcome)
        ? body.outcome : "abandoned";

    const doc = {
        at: new Date(),
        outcome,
        // The name is the SESSION's, never the page's — a body claiming to be
        // somebody else is ignored, because this field is not read from it.
        player: player ? str(player.name, MAX_NAME) : null,
        playerId: player ? str(player.id, 64) : null,
        /* THE NAME TYPED INTO THE GAME, which is the only thing a signed-out
           run can be called. Without it every one of them is the same line in
           the panel and "who is playing" has no answer for the majority of
           runs.

           IT IS A CLAIM, and is stored as one. The page only sets it from a
           lookup Habbo answered, but that guarantee lives in the page, and
           anything that reaches here could have been typed into a terminal —
           so it never authenticates, never ranks, and never appears outside
           the admin panel. `player` above is still the only field that says
           who somebody IS.

           The shape is room-figure.js's own rule for a habbo name, character
           for character. That is deliberate: a value that cannot hold <, >,
           &, a quote or a space cannot become markup wherever it is printed,
           which is the failure ff-scores.js had to delete a field over. The
           panel escapes it as well. */
        habbo: habboName(body.habbo),
        hotel: hotelFor(habboName(body.habbo), body.hotel),
        // Read from the request, never from the body — see clientIp.
        ip: clientIp(event),
        /* The subscriber that address belongs to — the address itself for
           IPv4, its /64 for IPv6 — which is what the per-address limit counts
           on (see clientNet). Derived from `ip`, so nothing new is known
           about anybody; stored so the limit can be a plain indexed count
           rather than a parse of every recent row. Never sent to the panel. */
        net: clientNet(event),
        /* COUNTED here, not taken from the body. The page sends its own tally
           and it is the same number, but deriving it means a request cannot
           claim two hundred levels cleared while sending one round — which
           would not be a refused request, it would be a wrong figure sitting
           at the top of "best run" for six months. */
        cleared: levels.filter(l => l.won).length,
        points: clampInt(body.points, -999999, 9999999),
        ms: clampInt(body.ms, 0, 24 * 60 * 60 * 1000),
        lives: {
            spent: clampInt(body.livesSpent, 0, 999),
            won: clampInt(body.livesWon, 0, 999),
            left: clampInt(body.livesLeft, 0, 999)
        },
        levels,
        /* Enough to tell a phone from a desk, which is the one thing about
           the device that changes how this game plays: the room is a fixed
           720x498 and a narrow screen scales it down. Not a fingerprint —
           two numbers and a boolean, stored on the run and never used to
           recognise anybody. */
        client: {
            w: clampInt(body.w, 0, 20000),
            h: clampInt(body.h, 0, 20000),
            touch: body.touch === true
        },
        v: 1
    };
    if (claims) doc.rid = claims.rid;
    /* A LOG THE LEADERBOARD WILL READ: a token minted for this very account.
       See WHY A SIGNED-IN RUN IS NOT COUNTED. readRun already refuses a
       token bound to somebody else; this also needs it to be bound at all,
       and a session to be bound to — an unbound token is anybody's. */
    const vouched = Boolean(claims && player && claims.sub
        && String(claims.sub) === String(player.id));
    // What COUNTED reads — set only here, only by the exemption's own test.
    if (vouched) doc.vouched = true;

    try {
        const ttl = await ensureIndexes(db);
        const col = db.collection(COLLECTION);
        if (vouched) {
            /* Per account instead, over ten minutes and a day. playerId is
               the session's (see `doc` above), never the body's. */
            const tenMin = await col.countDocuments(
                { playerId: doc.playerId, at: { $gte: new Date(Date.now() - PLAYER_RATE_LIMIT_WINDOW_MS) } },
                { limit: PLAYER_RATE_LIMIT_COUNT });
            const perDay = tenMin >= PLAYER_RATE_LIMIT_COUNT ? PLAYER_PER_DAY
                : await col.countDocuments(
                    { playerId: doc.playerId, at: { $gte: new Date(Date.now() - 24 * 60 * 60 * 1000) } },
                    { limit: PLAYER_PER_DAY });
            if (tenMin >= PLAYER_RATE_LIMIT_COUNT || perDay >= PLAYER_PER_DAY) {
                return json(429, { recorded: false, reason: "rate" });
            }
        } else {
            /* Keyed on the SUBSCRIBER, not the raw address — see
               clientNet — and counting only rows that were not vouched
               for, so a household's signed-in runs never use up the
               allowance its signed-out ones are held to. */
            if (doc.net) {
                const since = new Date(Date.now() - RATE_LIMIT_WINDOW_MS);
                const recent = await col.countDocuments({ net: doc.net, at: { $gte: since }, ...COUNTED },
                    { limit: RATE_LIMIT_COUNT });
                if (recent >= RATE_LIMIT_COUNT) {
                    return json(429, { recorded: false, reason: "rate" });
                }
            }
            // Everybody at once — see GLOBAL_PER_HOUR. Both walk the `at`
            // index, and count only the rows this ceiling is for.
            const hour = await col.countDocuments({ at: { $gte: new Date(Date.now() - 60 * 60 * 1000) }, ...COUNTED },
                { limit: GLOBAL_PER_HOUR });
            const day = hour >= GLOBAL_PER_HOUR ? GLOBAL_PER_DAY
                : await col.countDocuments({ at: { $gte: new Date(Date.now() - 24 * 60 * 60 * 1000) }, ...COUNTED },
                    { limit: GLOBAL_PER_DAY });
            if (hour >= GLOBAL_PER_HOUR || day >= GLOBAL_PER_DAY) {
                console.warn("ff-runs: the global run-log cap is full", { hour, day });
                return json(429, { recorded: false, reason: "busy" });
            }
        }
        try {
            await col.insertOne(doc);
        } catch (e) {
            // A second log for one token: the first stands, and the board
            // has already been checked against it.
            if (e && e.code === 11000) return json(200, { recorded: false, reason: "duplicate" });
            throw e;
        }

        /* The fallback prune, only while the TTL index above is missing.
           Failure here must not fail the write — the run is already saved
           and the player is owed an answer. */
        if (!ttl) {
            const cutoff = new Date(Date.now() - KEEP_DAYS * 24 * 60 * 60 * 1000);
            col.deleteMany({ at: { $lt: cutoff } }).catch(() => {});
        }
    } catch (e) {
        console.error("ff-runs: could not record a run", e);
        return json(503, { recorded: false, reason: "unavailable" });
    }

    return json(200, { recorded: true });
}

/* -------------------------------------------------------------- REPORTING */

const RANGES = {
    "24h":   () => new Date(Date.now() - 24 * 60 * 60 * 1000),
    "today": () => { const d = new Date(); d.setUTCHours(0, 0, 0, 0); return d; },
    "7d":    () => new Date(Date.now() - 7 * 24 * 60 * 60 * 1000),
    "30d":   () => new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
    "90d":   () => new Date(Date.now() - 90 * 24 * 60 * 60 * 1000),
    "all":   () => null
};

// Most rows the panel will ever pull back. Aggregating in JS rather than in a
// pipeline, as admin-activity.js does, because the volumes here are small and
// the arithmetic is much easier to read and to check.
const MAX_ROWS = 4000;
const RECENT = 60;

const median = ns => {
    if (!ns.length) return 0;
    const s = [...ns].sort((a, b) => a - b);
    const mid = s.length >> 1;
    return s.length % 2 ? s[mid] : Math.round((s[mid - 1] + s[mid]) / 2);
};

const bump = (map, key, by) => map.set(key, (map.get(key) || 0) + (by === undefined ? 1 : by));
/* {label, n} rather than {label, count}: the admin page already has one bar
   renderer, activityBars, and it reads n. One shape means one renderer. */
const rank = (map, limit) => [...map].sort((a, b) => b[1] - a[1])
    .slice(0, limit).map(([label, n]) => ({ label, n }));

async function report(db, event) {
    // hasAccount rather than isAuthorized: this lists addresses, so a
    // deleted account's leftover token should not keep reading it.
    if (!(await hasAccount(event))) return UNAUTHORIZED;
    /* THE ADDRESSES AND ACCOUNT IDS NEED MORE THAN AN ACCOUNT. Any login
       could read them — a viewer, an atlas-only wizard account — and they
       are the personal data in this collection: where people played from,
       and which Discord account played. They go to the roles that carry the
       "site" scope (owners and admins, see WRITE_SCOPES in _auth.js), the
       same people who manage the accounts and bans those addresses are for.
       Everybody else still gets the game-design half of the report. */
    const role = await roleOf(event);
    const personal = (WRITE_SCOPES[role] || []).includes("site");

    const asked = ((event.queryStringParameters || {}).range || "30d");
    /* An OWN key only. `RANGES[asked]` was true for ?range=constructor or
       ?range=toString, and RANGES.constructor() is not a date - the read
       below then threw on it instead of falling back to the default. */
    const range = Object.prototype.hasOwnProperty.call(RANGES, asked) ? asked : "30d";
    const since = RANGES[range]();

    /* The one read, caught like the write in `record` is: a raw throw here
       reached Netlify as an HTML error page, which the admin panel could not
       parse and reported as something other than what it was. */
    let rows;
    try {
        rows = await db.collection(COLLECTION)
            .find(since ? { at: { $gte: since } } : {}, { projection: { _id: 0 } })
            .sort({ at: -1 })
            .limit(MAX_ROWS)
            .toArray();
    } catch (e) {
        console.error("ff-runs: could not read the runs", e);
        return json(503, { error: "The run log couldn't be read just now." });
    }

    /* NO DISCORD NAME FOR A VIEW-ONLY ACCOUNT (scan 18 Nov evening), the
       rule pura-stats.js and daily-games.js keep. `player` on a run is the
       session's Discord display name, so a viewer or an Atlas account read
       Discord names here. Without the "site" scope a run is called by the
       player's nickname now, or "A player with no nickname"; a nickname that
       cannot be read hides every name (fails closed). Typed Habbo names are
       left alone: they are what the player typed into the game. */
    if (!personal) {
        const ids = [...new Set(rows.filter(r => r.player && r.playerId).map(r => String(r.playerId)))];
        let nicks = new Map();
        if (ids.length) {
            try {
                const found = await db.collection("players").find({ id: { $in: ids } }, { projection: { _id: 0, id: 1, nick: 1 } }).toArray();
                found.forEach(p => { if (typeof p.nick === "string" && p.nick) nicks.set(String(p.id), p.nick); });
            } catch (e) {
                console.error("ff-runs: could not read nicknames; hiding every player name", e);
                nicks = new Map();
            }
        }
        rows = rows.map(r => (r.player ? { ...r, player: (r.playerId && nicks.get(String(r.playerId))) || "A player with no nickname" } : r));
    }

    /* ---- the headline */
    const finished = rows.filter(r => r.outcome !== "abandoned");
    const won = rows.filter(r => r.outcome === "won");
    const signedIn = rows.filter(r => r.player);
    const cleared = rows.map(r => r.cleared || 0);

    /* ---- one bar per day, INCLUDING the empty ones.

       A chart built only from days that have rows draws a flat line through a
       fortnight of silence and reads as steady play. The gaps are the story,
       so the days are generated from the range rather than from the data. */
    const byDay = [];
    if (rows.length) {
        const MAX_DAYS = 120;
        const first = since || new Date(rows[rows.length - 1].at);
        const day = new Date(first); day.setUTCHours(0, 0, 0, 0);
        const counts = new Map();
        for (const r of rows) counts.set(new Date(r.at).toISOString().slice(0, 10), (counts.get(new Date(r.at).toISOString().slice(0, 10)) || 0) + 1);
        const end = new Date(); end.setUTCHours(0, 0, 0, 0);
        /* Capped so "all" on an old database cannot return a thousand bars -
           and the cap keeps the NEWEST days. It used to count 120 up from the
           oldest row, so once there was more history than that, "all" was
           the only range that did not show this week. */
        const earliest = new Date(end); earliest.setUTCDate(earliest.getUTCDate() - (MAX_DAYS - 1));
        if (day < earliest) day.setTime(earliest.getTime());
        for (let i = 0; day <= end && i < MAX_DAYS; i++) {
            const key = day.toISOString().slice(0, 10);
            byDay.push({ label: key, n: counts.get(key) || 0 });
            day.setUTCDate(day.getUTCDate() + 1);
        }
    }

    /* ---- per LEVEL, which is the part that is actually about level design.

       Every level a run reached gets a row: how often it was played, how often
       it was beaten, how long it took, how much of the seat sequence people
       got through, and how it ended when it went wrong. A level with a low
       clear rate and a high timeout count is too long; one with a high wrong-
       seat count is too confusing; one nobody ever fails is free. */
    /* GROUPED BY ID, LABELLED BY NAME.

       A level's id is the slug it was created under and survives a rename;
       its name is whatever it is called at the moment. Grouping on the name
       would start a fresh row the first time a level was renamed, and split
       its history exactly when it is most worth reading — the reason to
       rename a level is usually that you have just changed it.

       `rows` is sorted newest first, so the FIRST name seen for an id is the
       most recent one. Later rows carrying an older name do not overwrite it.

       A row with no id falls back to its name, under a prefix so a level
       whose slug happens to equal another's name cannot collide with it. That
       covers anything recorded before the id was added, and levels served by
       a build too old to send one. */
    /* ONLY LEVELS THAT EXIST get a row. record() drops unknown ids now, but
       the rows written before it did can carry anything — up to two hundred
       invented levels a run — and this table is one entry per distinct id.
       Unfiltered, a handful of old junk rows could push the response past
       Netlify's 6MB limit and take the whole panel down with it. A failed
       read of the level list falls back to no filter rather than no report. */
    let knownIds = null;
    try { knownIds = (await knownLevels(db)).ids; }
    catch (e) { console.warn("ff-runs: level list unavailable, byLevel unfiltered -", e.message); }

    const levels = new Map();
    for (const r of rows) {
        for (const lv of r.levels || []) {
            if (knownIds && !knownIds.has(lv.id)) continue;
            const key = lv.id || ("name:" + lv.name);
            let e = levels.get(key);
            if (!e) {
                e = { id: lv.id || "", name: lv.name, plays: 0, wins: 0, retries: 0, seconds: [],
                      seats: 0, seatsOf: 0, penalty: 0, why: new Map() };
                levels.set(key, e);
            }
            e.plays++;
            if (lv.won) e.wins++;
            if (lv.retried) e.retries++;
            if (lv.seconds) e.seconds.push(lv.seconds);
            e.seats += lv.seats || 0;
            e.seatsOf += lv.seatsOf || 0;
            e.penalty += lv.penalty || 0;
            if (!lv.won && lv.why) bump(e.why, lv.why);
        }
    }

    const byLevel = [...levels.values()].map(e => ({
        id: e.id,
        name: e.name,
        plays: e.plays,
        wins: e.wins,
        // Rounded here rather than in the page: the panel formats, it does
        // not calculate, so the same number cannot come out two ways.
        clearPct: e.plays ? Math.round((e.wins / e.plays) * 100) : 0,
        retries: e.retries,
        medianSeconds: median(e.seconds),
        seatPct: e.seatsOf ? Math.round((e.seats / e.seatsOf) * 100) : 0,
        penalty: e.penalty,
        why: rank(e.why, 4)
    })).sort((a, b) => b.plays - a.plays);

    /* ---- how runs ended, and how levels ended inside them */
    const byOutcome = new Map();
    const byWhy = new Map();
    for (const r of rows) {
        bump(byOutcome, r.outcome || "abandoned");
        for (const lv of r.levels || []) if (!lv.won && lv.why) bump(byWhy, lv.why);
    }

    /* ---- per PLAYER.

       THREE KINDS OF ROW, because there are three different things a run can
       say about who played it, and flattening them loses the distinction that
       matters:

         signed in    the Discord session. The only one that is checked, and
                      the only one the leaderboard will use.
         named        signed out, but a habbo name was typed into the game.
                      Their own claim about themselves — good enough to follow
                      one player across a week of runs, not good enough to
                      trust against anybody else.
         unnamed      signed out and no name given. Still counted together,
                      because "how many were signed in" has to stay answerable.

       A signed-in run keys on the session even when a habbo name was typed as
       well: the checked identity wins, and one person is one row rather than
       two halves of themselves. The habbo name is carried along so the panel
       can show who a signed-in player says they are in the hotel.

       A SIGNED-IN PLAYER IS THEIR ACCOUNT ID, labelled with their name. A
       Discord display name is neither unique nor fixed: two accounts called
       the same thing were one row, and one account that renamed itself was
       two. The id is both. `rows` is newest first, so the name kept is the
       one they go by now. A row from before playerId was stored falls back
       to its name, under a prefix so it cannot collide with an id. */
    const players = new Map();
    for (const r of rows) {
        const kind = r.player ? "player" : (r.habbo ? "habbo" : "none");
        /* A typed name is one person PER HOTEL (30 Sept 2026): "Bob" on
           Origins ES is not "Bob" on COM. A row from before the picker has
           no hotel, and was COM. */
        const key = kind === "player" ? "p:" + (r.playerId || "name:" + r.player)
            : kind === "habbo" ? "h:" + (r.hotel || "COM") + ":" + r.habbo
            : "";
        let e = players.get(key);
        if (!e) {
            e = {
                name: kind === "player" ? r.player : "",
                habbo: kind === "habbo" ? r.habbo : null,
                hotel: kind === "habbo" ? (r.hotel || "COM") : null,
                kind,
                runs: 0, best: 0, bestPoints: 0, totalMs: 0, last: r.at, first: r.at
            };
            players.set(key, e);
        }
        // A signed-in player who also typed a name: keep the most recent one.
        if (kind === "player" && r.habbo && !e.habbo) { e.habbo = r.habbo; e.hotel = r.hotel || "COM"; }
        e.runs++;
        e.best = Math.max(e.best, r.cleared || 0);
        e.bestPoints = Math.max(e.bestPoints, r.points || 0);
        e.totalMs += r.ms || 0;
        if (new Date(r.at) > new Date(e.last)) e.last = r.at;
        if (new Date(r.at) < new Date(e.first)) e.first = r.at;
    }

    const byPlayer = [...players.values()]
        .sort((a, b) => b.runs - a.runs)
        .slice(0, 100);

    /* ---- per ADDRESS, which is the one view that crosses accounts.

       Every other grouping here takes the run's word for who played it, so
       one person with three Discord accounts is three players and a signed-out
       run is nobody at all. This groups on where the run came FROM, so those
       three accounts are one line, and the signed-out runs sit on the line
       with the account that shares their connection.

       WHAT IT CANNOT TELL YOU, and the panel says so too: a shared address is
       not a shared person. A family, a student hall, a school, a workplace
       and a phone network all put unrelated people behind one address, and
       CGNAT puts thousands there. This finds a QUESTION worth asking, never an
       answer — and mobile addresses move often enough that one person can also
       turn up as five lines.

       Named players are listed per address with their own run counts, so the
       interesting shape — two names, one address, alternating runs — is
       visible without opening anything. Runs with no address are collected
       under a null ip rather than dropped: before this shipped, no run had
       one, and a table that silently omitted all of them would read as "no
       activity" rather than "not recorded". */
    const addresses = new Map();
    for (const r of rows) {
        const key = r.ip || "";
        let e = addresses.get(key);
        if (!e) {
            e = { ip: r.ip || null, runs: 0, anon: 0, cleared: 0, bestPoints: 0,
                  first: r.at, last: r.at, touch: 0, players: new Map(), playerNames: new Map(),
                  habbos: new Map() };
            addresses.set(key, e);
        }
        e.runs++;
        /* Counted by ACCOUNT, as byPlayer is, and labelled by name. Keyed on
           the name, two accounts sharing a display name on one address - the
           exact thing `shared` is here to flag - counted as one, and one
           account that renamed itself counted as two. Newest name kept. */
        if (r.player) {
            const pk = r.playerId || "name:" + r.player;
            bump(e.players, pk);
            if (!e.playerNames.has(pk)) e.playerNames.set(pk, r.player);
        } else e.anon++;
        /* Habbo names are tallied for EVERY run that carries one, signed in or
           not. An address whose signed-in account and signed-out runs all give
           the same habbo name is one person being consistent; the same address
           giving four different ones is the shape this table exists to show,
           and it was invisible while signed-out runs had nothing on them. */
        // Labelled with the hotel when it is not COM, as one name per hotel.
        if (r.habbo) bump(e.habbos, r.hotel && r.hotel !== "COM" ? `${r.habbo} (${r.hotel})` : r.habbo);
        e.cleared = Math.max(e.cleared, r.cleared || 0);
        e.bestPoints = Math.max(e.bestPoints, r.points || 0);
        if (r.client && r.client.touch) e.touch++;
        if (new Date(r.at) > new Date(e.last)) e.last = r.at;
        if (new Date(r.at) < new Date(e.first)) e.first = r.at;
    }

    const byIp = [...addresses.values()].map(e => ({
        ip: e.ip,
        runs: e.runs,
        anon: e.anon,
        /* NAMES, not a count of them, because the count is the boring half.
           Capped at eight per address: past that the row is a public wifi
           point and the list has stopped being a lead. */
        players: rank(e.players, 8).map(p => ({ label: e.playerNames.get(p.label) || p.label, n: p.n })),
        named: e.players.size,
        // The same list for the name typed into the game, capped the same way.
        habbos: rank(e.habbos, 8),
        habboNames: e.habbos.size,
        bestCleared: e.cleared,
        bestPoints: e.bestPoints,
        touch: e.touch,
        first: e.first,
        last: e.last,
        // The flag the table is really for: more than one account, one line.
        shared: e.players.size > 1
    })).sort((a, b) => (b.named - a.named) || (b.runs - a.runs)).slice(0, 200);

    /* ---- the runs themselves, newest first, with their levels intact so the
       panel can open one up and show the whole round. */
    /* Each one's levels TRIMMED to what the game can produce, for the same
       reason byLevel is filtered: an old row can hold two hundred entries,
       and sixty of those is a response nobody asked for. `rid` stays behind —
       it is the leaderboard's key into this row and nothing the panel shows.
       The address and the account id go only to a caller allowed them. */
    const keepLevels = maxLevelsFor(knownIds ? knownIds.size : 50);
    const recent = rows.slice(0, RECENT).map(r => {
        // `net` is the address again, only coarser, so it goes where `ip`
        // goes: nowhere, for this panel. It is not shown to anybody.
        const { rid, ip, net, playerId, vouched, ...rest } = r;
        const out = { ...rest, levels: (r.levels || []).slice(0, keepLevels) };
        if (personal) { out.ip = ip === undefined ? null : ip; out.playerId = playerId === undefined ? null : playerId; }
        return out;
    });

    return json(200, {
        range,
        since: since ? since.toISOString() : null,
        truncated: rows.length >= MAX_ROWS,
        keepDays: KEEP_DAYS,
        totals: {
            runs: rows.length,
            finished: finished.length,
            won: won.length,
            abandoned: rows.length - finished.length,
            signedIn: signedIn.length,
            /* COUNTED BY KIND, not by "has a key". The keys stopped being a
               proxy for "is signed in" the moment signed-out runs started
               grouping under a typed name, and left alone this figure would
               have quietly started counting them as accounts. */
            players: [...players.values()].filter(p => p.kind === "player").length,
            namedAnon: [...players.values()].filter(p => p.kind === "habbo").length,
            anonNoName: rows.filter(r => !r.player && !r.habbo).length,
            levelsPlayed: rows.reduce((n, r) => n + (r.levels || []).length, 0),
            bestCleared: cleared.length ? Math.max(...cleared) : 0,
            medianCleared: median(cleared),
            medianMs: median(rows.map(r => r.ms || 0).filter(Boolean)),
            touch: rows.filter(r => r.client && r.client.touch).length,
            /* Addresses seen, and how many of them carried more than one
               account. Both exclude the no-address bucket, which is not an
               address and would otherwise read as one. */
            addresses: [...addresses.keys()].filter(Boolean).length,
            /* Over every address, not byIp — which is cut to 200 rows, so
               past that this undercounted the shared ones (30 Sept 2026). */
            sharedAddresses: [...addresses.values()].filter(e => e.ip && e.players.size > 1).length,
            noAddress: rows.filter(r => !r.ip).length
        },
        byDay,
        byLevel,
        byOutcome: rank(byOutcome, 8),
        byWhy: rank(byWhy, 8),
        byPlayer,
        // Empty rather than absent for a caller without the site scope, so
        // the panel's table reads "nothing to show" instead of breaking.
        byIp: personal ? byIp : [],
        personal,
        recent
    });
}

/* Failures reported to /warren's Errors tab (28 Sept 2026): see
   withErrorReporting in _errors.js. Last, so it wraps the handler as finally
   defined above; what the handler answers is unchanged. */
exports.handler = require("./_errors").withErrorReporting("ff-runs", exports.handler);
