/* /.netlify/functions/player-forget — "forget a player", from the Warren.
   (28 Sept 2026)

   The privacy policy promises that a player who asks can have their
   account deleted "permanently and in full" — profile, scores, leaderboard
   entries, Fallin' Furni run records, completed mazes. Until this existed
   nothing could do it short of somebody typing deleteMany into the Atlas
   console by hand, collection by collection, from memory. This is that
   list written down once, where the next collection to hold a player's id
   has somewhere obvious to be added.

   Owner only, both halves. It is the most destructive thing a Warren
   account can do to somebody who is not an admin, it cannot be undone, and
   the preview lists a person by Discord id, which only the "site" roles
   see anywhere else (see standIn in daily-games.js).

     GET  ?q=<Discord id, name or @username>
          A dry run: who that is, and how much of them there is in each
          place. Nothing changes. A name that matches several players answers
          with `matches` and no counts, so the owner picks the right one and
          asks again by id — a forget is never aimed by name.
     POST { id, confirm: true }
          Does it, and answers with what it did.

   WHAT IS DELETED, and what is only UNLINKED (see PLACES below). A player's
   own rows — their profile, their saved and walked mazes, every daily and
   Fallin' Furni score, their run log, their clocks and tickets, and since
   26 Oct 2026 the cached copy of their Habbo's profile (habboCacheFilter
   below) — go. Things
   they SENT us that are now part of somebody else's work stay, with their
   name and id taken off: an Add Maze Info lead's words and pictures are
   the archive's evidence, and a contact message is the owner's
   correspondence; both lose `from` (the Discord id, username and display
   name), and nothing else about them is touched. What they typed
   themselves — a Habbo name on a lead, a message — was never tied to the
   Discord account except through `from`, and is theirs to ask about
   separately, as the policy says.

   NOT HERE, on purpose:
     - bans (30 Sept 2026, the owner's decision): a forgotten player stays
       banned. A ban on their account is kept whole, since its value is the
       Discord id; a network ban only loses the link to them (the last
       PLACE). The answer's `kept.bans` says how many account bans stayed.
     - dead_end_leads.credited (30 Sept 2026, the owner's decision): the
       name a lead is publicly credited to is public attribution the admins
       manage, not account data, so it stays. The Warren's confirmation
       says so (forgetConfirmHtml in js/admin-players.js).
     - daily_anon_moves: keyed by a hashed network, not a player. No longer
       written since 10 Oct 2026 (signed-out moves are refused before they
       are judged; see _speed.js), and the rows left expire within two days.
     - site_events: carries a per-tab session id and never an account.
     - admin_activity: the admins' own log. A forget is itself written
       there, by id and never by name (below), and ages out with the rest
       after ninety days.
     - ff_runs rows from before playerId was stored, which carry only a
       display name. A display name is not unique, and deleting another
       player's runs because they share it would be worse than keeping
       these; they age out on the log's own 60-day TTL (KEEP_DAYS in
       ff-runs.js; was 180 until 3 Dec 2026).
     - The player's session cookie, which lives in their browser. It is
       ended all the same (30 Sept 2026): a session carries the players
       row's session version, and a session carrying one whose row is gone
       counts as revoked (SESSION VERSIONS in _player.js) — `me` answers it
       signed out and clears the cookie, and a nickname write refuses it.
       So deleting the row, as the first PLACE does, is the revocation, and
       a fresh Discord sign-in starts a fresh profile row with a new version
       an old session can never match. A session from before versions
       existed carries none, and is revoked all the same since 3 Oct 2026:
       a numberless session finding no row counts as forgotten too
       (sessionRevoked in _player.js). (This said it stayed valid for its
       thirty days; corrected 26 Oct 2026.)

   LEADERBOARDS: nothing is cached for long. The daily boards are edge-
   cached for fifteen seconds (BOARD_CDN_CACHE in _cache.js) and Guess the
   Maze's for thirty in the browser; Fallin' Furni's is never cached. The
   one warm-instance cache is player-profile.js's everybody's-totals map,
   five minutes, and it holds numbers for ranking, not names. So a
   forgotten player is off every board within half a minute, and out of
   the rank arithmetic within five. */
const crypto = require("crypto");
const { getDb } = require("./_db");
const { isAuthorized, roleOf, usernameFromToken, sessionOf, UNAUTHORIZED, forbidden, AUTH_UNAVAILABLE, isAuthUnavailable } = require("./_auth");
const { record } = require("./_audit");
const { SECURITY_HEADERS } = require("./_headers");

const json = (statusCode, data) => ({
    statusCode,
    headers: { ...SECURITY_HEADERS, "Cache-Control": "no-store" },
    body: JSON.stringify(data)
});

const NOT_OWNER = () => forbidden("Only an owner can forget a player.");
// No detail: the driver's message can name the cluster host. The log has it.
const UNAVAILABLE = () => json(503, { error: "The database is unavailable just now. Please try again in a moment." });

/* Discord ids are snowflakes, all digits; anything that has ever been
   stored as a playerId came from Discord through _player.js. Held to a
   plain shape anyway, since it is spliced into one regex below and there
   is no reason to accept anything that could not be an id. */
const ID_SHAPE = /^[A-Za-z0-9_-]{1,64}$/;
const SNOWFLAKE = /^\d{5,25}$/;
// A Guest Rat of the games (_guest.js; 25 Nov 2026), removed from the Warren's
// Daily page by its board key: the same PLACES, most of which hold none.
const { isGuestId } = require("./_guest");
const { publicIdOf } = require("./_publicid");
const QUERY_MAX = 64;
const MATCHES_MAX = 20;

const escapeRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// A signed-in entrant's code in event_entry_quotas: see withinByteQuota in
// event-entries.js. Hex, so it needs no escaping in a pattern.
const entryQuotaCode = (id) => crypto.createHash("sha256").update(`event-entries:p:${id}`).digest("hex").slice(0, 32);

/* ---- PLACES: every collection a signed-in player's data lives in.

   Found by reading every function that calls playerFrom (_player.js) and
   following what it writes. `label` is what the counts are reported as —
   the collection, plus the field for the unlinks — and is part of the
   contract with the Warren (FORGET_LABELS in js/admin-players.js), which lists them as they come.

   `filter(id)` finds the player's rows. `unlink`, when present, is the
   update that takes the player off a row instead of deleting it. */
const PLACES = [
    // discord-auth.js: one row per Discord account — name, username,
    // avatar, joinedAt, seenAt. What the Profile page's "joined" reads.
    // Also the notices they have read and deleted (noticesSeen,
    // noticesDeleted; notifications.js, per account since 10 Oct 2026),
    // and the Habbos never to be guessed for them (habboGuess.not,
    // _habbo-guess.js, 10 Oct 2026), which go with the row and need no
    // place of their own.
    { label: "players", collection: "players", filter: id => ({ id }) },
    // player-data.js: walked and saved mazes, and Guess the Maze's day in
    // progress mirrored for another device.
    { label: "player_state", collection: "player_state", filter: id => ({ playerId: id }) },
    // advent.js: the advent calendar's doors they opened, and when (26 Oct 2026).
    { label: "advent_doors", collection: "advent_doors", filter: id => ({ playerId: id }) },
    // hallway-progress.js: scraps, the key, Lost Property and hunts in the Hallway (7 Nov 2026).
    { label: "hallway_progress", collection: "hallway_progress", filter: id => ({ playerId: id }) },
    { label: "hallway_lost", collection: "hallway_lost", filter: id => ({ playerId: id }) },
    { label: "hallway_lost_open", collection: "hallway_lost_open", filter: id => ({ playerId: id }) },
    { label: "hallway_lost_seen", collection: "hallway_lost_seen", filter: id => ({ playerId: id }) },
    // And a guest's found list folded into them keeps no link back to them (1 Dec 2026, the bug scan).
    { label: "hallway_lost_seen_folded", collection: "hallway_lost_seen", filter: id => ({ foldedInto: id }),
        unlink: { $unset: { foldedInto: "" } } },
    // The owner's "not tracked" list (_not-tracked.js), should a forgotten account be on it.
    { label: "not_tracked", collection: "not_tracked", filter: id => ({ _id: "id:" + id }) },
    // Lost Property's search log (30 Nov 2026; _hallway-search-log.js): where they were sent, and how each search went.
    { label: "hallway_lost_log", collection: "hallway_lost_log", filter: id => ({ playerId: id }) },
    // guess-scores.js: a scored day each, with name and avatar — the board.
    { label: "guess_scores", collection: "guess_scores", filter: id => ({ playerId: id }) },
    // daily-scores.js: Odd One Out (and the retired Ratrospect and One Wall
    // days, still stored) — the board, name and avatar on each row.
    { label: "daily_scores", collection: "daily_scores", filter: id => ({ playerId: id }) },
    // _speed.js: each day's start time and recorded moves.
    { label: "daily_starts", collection: "daily_starts", filter: id => ({ playerId: id }) },
    // _speed.js: a note that a launch day was practised first (1 Oct 2026).
    { label: "daily_practised", collection: "daily_practised", filter: id => ({ playerId: id }) },
    // daily-games.js: a reset ticket waiting to be collected, name on it.
    { label: "daily_resets", collection: "daily_resets", filter: id => ({ playerId: id }) },
    /* _daily-discord.js: the week's notes of which finished days were posted, "done:<game>:<day>:<public id>"
       (26 Dec 2026, the bug scan). The posts themselves stay in the Discord: the Warren's confirmation says so. */
    { label: "daily_discord", collection: "daily_discord", filter: id => {
        const pid = publicIdOf(id);
        return { id: pid ? { $regex: `^done:[a-z]+:[0-9-]+:${escapeRegex(pid)}$` } : { $in: [] } };
    } },
    // ff-scores.js: the Fallin' Furni board, one best row per player.
    { label: "ff_scores", collection: "ff_scores", filter: id => ({ playerId: id }) },
    // ff-scores.js: the same, per tournament.
    { label: "ff_tournament", collection: "ff_tournament", filter: id => ({ playerId: id }) },
    // ff-scores.js: run tokens issued to the player (short-lived anyway).
    { label: "ff_run_tokens", collection: "ff_run_tokens", filter: id => ({ playerId: id }) },
    // ff-runs.js: the run log — display name, id, address, the whole run.
    // The policy names "your Fallin' Furni run records", so these go whole.
    { label: "ff_runs", collection: "ff_runs", filter: id => ({ playerId: id }) },
    // pura-scores.js: the Pura Panic board, one best row per player.
    { label: "pura_scores", collection: "pura_scores", filter: id => ({ playerId: id }) },
    // pura-scores.js: run tokens issued to the player (short-lived anyway).
    { label: "pura_run_tokens", collection: "pura_run_tokens", filter: id => ({ playerId: id }) },
    // pura-scores.js: every game they finished, and every Play they pressed.
    { label: "pura_games", collection: "pura_games", filter: id => ({ playerId: id }) },
    { label: "pura_starts", collection: "pura_starts", filter: id => ({ playerId: id }) },
    // pura-flags.js: the Warren's decisions on their flagged scores, a removed row's copy among them.
    { label: "pura_flags", collection: "pura_flags", filter: id => ({ playerId: id }) },
    // dead-end-leads.js: today's and yesterday's upload byte counters,
    // _id "p:<id>:<day>". Two-day TTL, but they carry the id till then.
    { label: "dead_end_upload_quotas", collection: "dead_end_upload_quotas", filter: id => ({ _id: { $regex: `^p:${escapeRegex(id)}:` } }) },
    /* event-entries.js: the same kind of day counter for entry pictures
       (30 Sept 2026), keyed "s:<code>:<day>" ("a:" for an album's) where the code is a one-way
       hash of "p:<id>" — but a hash anyone holding the id can make again, so
       it is the player's all the same. Worked out exactly as withinByteQuota
       there works it out; keep the two in step. */
    { label: "event_entry_quotas", collection: "event_entry_quotas", filter: id => ({ _id: { $regex: `^[sa]:${entryQuotaCode(id)}:` } }) },

    // ---- unlinked, not deleted

    // dead-end-leads.js: `from` is { id, name, username, verified }. The
    // lead's words and pictures stay; who sent it does not.
    { label: "dead_end_leads.from", collection: "dead_end_leads", filter: id => ({ "from.id": id }),
        unlink: { $set: { from: null } } },
    // dead-end-leads.js: the retry key "p:<id>". clientRef goes with it,
    // as forgetOldSenders does for the same reason: a row whose sender is
    // unset but whose clientRef is a string stays in the partial unique
    // index as (null, clientRef), and would collide with the next one.
    { label: "dead_end_leads.sender", collection: "dead_end_leads", filter: id => ({ sender: `p:${id}` }),
        unlink: { $unset: { sender: "", clientRef: "" } } },
    // dead-end-leads.js: each screenshot's uploader. A claimed one is part
    // of a lead now and stays as it; an unclaimed one is swept within the
    // day by sweepOrphans, which does not need to know whose it was.
    { label: "dead_end_uploads.playerId", collection: "dead_end_uploads", filter: id => ({ playerId: id }),
        unlink: { $unset: { playerId: "" } } },
    // contact.js: `from` as a lead's, and `discord`, which for a signed-in
    // sender IS their Discord display name (never the typed field).
    { label: "contact_messages.from", collection: "contact_messages", filter: id => ({ "from.id": id }),
        unlink: { $set: { from: null, discord: null } } },
    /* bans.js: a network ban made FROM a player ("nethash" with playerId, so
       the Warren could say whose network it was). BANS OUTLAST A FORGET, as
       the owner decided (30 Sept 2026): the ban goes on working — it is on
       the network code, not the person — but it stops naming them. Only the
       link is stored; the name the Warren shows is looked up live from the
       players row, which the forget deletes. A "player" ban is left exactly
       as it is: its value IS the Discord id, and the id is the ban, so a
       forgotten player stays banned. It is reported apart, as `kept`, and
       never counted here (see keptBans). */
    { label: "bans.playerId", collection: "bans", filter: id => ({ kind: { $ne: "player" }, playerId: id }),
        unlink: { $unset: { playerId: "" } } },
    /* event-entries.js (30 Sept 2026): an event entry keeps its Habbo name
       and picture — it is an entry to a draw, and may have won — but no
       longer says which account sent it, nor keeps the per-account key its
       rate limit and dedupe used. */
    { label: "event_entries.from", collection: "event_entries", filter: id => ({ "from.id": id }),
        unlink: { $set: { from: null } } },
    // event-albums.js (11 Dec 2026): an album still on its way; deleted within hours either way.
    { label: "event_album_drafts.from", collection: "event_album_drafts", filter: id => ({ "from.id": id }),
        unlink: { $set: { from: null } } },
    { label: "event_entries.sender", collection: "event_entries", filter: id => ({ sender: `p:${id}` }),
        unlink: { $unset: { sender: "", clientRef: "" } } },
    /* notifications.js (5 Oct 2026, the bug scan): a notice sent to chosen
       players names each by Discord id in `to`. The notice stays (it may
       have gone to others too, and the Warren keeps what was sent); this
       player is taken off it. What they had read went with the players row,
       so nothing of theirs is left. */
    { label: "notifications.to", collection: "notifications", filter: id => ({ audience: "players", to: id }),
        unlink: id => ({ $pull: { to: id } }) }
];

/* The player's own account bans, which a forget keeps (see the last PLACE
   above). Counted so the Warren can say so, and kept out of `counts`, which
   is what gets deleted or unlinked. */
const keptBans = (db, id) => db.collection("bans").countDocuments({ kind: "player", value: id });

/* THEIR HABBO'S CACHED PROFILE (26 Oct 2026). habbo.js keeps each Habbo it
   looks up in habbo_cache — name, motto, figure — keyed "<host>:<name>",
   not by player, so no PLACE above can find it by id. The Habbo linked to
   them and the one guessed for them (_habbo-guess.js; a code being checked
   is always for that same guess) are read off their players row BEFORE it
   is deleted, and those rows go, under every Origins host, since a link
   OriginsBot made without a hotel is the main one's. It is a cache of
   what Origins publishes, so taking a row nobody else's profile needed is
   harmless: the next view looks it up again. The Habbos on habboGuess.not
   are NOT theirs (an admin unlinked them, or they said "not me") and stay.
   Reported as "habbo_cache" beside the PLACES. */
async function habboCacheFilter(db, id) {
    const row = await db.collection("players").findOne({ id }, { projection: { _id: 0, habbo: 1, habboGuess: 1 } });
    const names = new Set();
    for (const h of [row && row.habbo, row && row.habboGuess]) {
        if (h && typeof h.name === "string" && h.name.trim()) names.add(h.name.trim().toLowerCase());
    }
    if (!names.size) return null;
    const { ORIGINS_HOSTS } = require("./habbo");
    const keys = [];
    for (const host of Object.values(ORIGINS_HOSTS)) for (const n of names) keys.push(`${host}:${n}`);
    return { key: { $in: keys } };
}

async function countAll(db, id) {
    const counts = {};
    const [found, cacheFilter] = await Promise.all([
        Promise.all(PLACES.map(p => db.collection(p.collection).countDocuments(p.filter(id)))),
        habboCacheFilter(db, id)
    ]);
    PLACES.forEach((p, i) => { counts[p.label] = found[i]; });
    counts.habbo_cache = cacheFilter ? await db.collection("habbo_cache").countDocuments(cacheFilter) : 0;
    return counts;
}

const total = (counts) => Object.values(counts).reduce((a, b) => a + (Number(b) || 0), 0);

const shapePlayer = (row) => ({
    id: String(row.id),
    name: row.name || null,
    username: row.username || null,
    nick: row.nick || null,
    avatar: row.avatar || null
});

/* Who an id is, when there is no players row to say — a profile write that
   failed at sign-in (discord-auth.js lets it), or one already forgotten
   while a stale session kept playing. The newest name any board row has. */
async function playerFromRows(db, id) {
    for (const collection of ["guess_scores", "daily_scores", "ff_scores", "pura_scores"]) {
        const rows = await db.collection(collection).find({ playerId: id }, { projection: { _id: 0, name: 1, avatar: 1, at: 1 } })
            .sort({ at: -1 }).limit(1).toArray();
        if (rows.length) return { id, name: rows[0].name || null, username: null, avatar: rows[0].avatar || null };
    }
    return { id, name: null, username: null, avatar: null };
}

async function preview(db, q) {
    const players = db.collection("players");

    // An id first, when it looks like one.
    if (SNOWFLAKE.test(q) || isGuestId(q)) {
        const row = await players.findOne({ id: q });
        const counts = await countAll(db, q);
        if (row || total(counts)) {
            return json(200, { player: row ? shapePlayer(row) : await playerFromRows(db, q), matches: [], counts, kept: { bans: await keptBans(db, q) } });
        }
        // Digits that are nobody's id may still be somebody's name.
    }

    /* Then a name: the display name, the Discord username or the chosen
       nickname (28 Sept 2026: the boards show nicknames now, so that is the
       name a request to be forgotten is most likely to give), whole and
       case-blind; failing that, anything containing it. A leading "@" is
       how a username is usually written. */
    const bare = q.replace(/^@/, "");
    if (!bare) return json(404, { error: "No player by that id or name." });
    const whole = { $regex: `^${escapeRegex(bare)}$`, $options: "i" };
    let rows = await players.find({ $or: [{ name: whole }, { username: whole }, { nick: whole }] }, { projection: { _id: 0 } })
        .limit(MATCHES_MAX).toArray();
    if (!rows.length) {
        const part = { $regex: escapeRegex(bare), $options: "i" };
        rows = await players.find({ $or: [{ name: part }, { username: part }, { nick: part }] }, { projection: { _id: 0 } })
            .limit(MATCHES_MAX).toArray();
    }
    if (!rows.length) return json(404, { error: "No player by that id or name." });
    if (rows.length > 1) {
        return json(200, { player: null, matches: rows.map(r => { const p = shapePlayer(r); return { id: p.id, name: p.name, username: p.username, nick: p.nick }; }), counts: {} });
    }
    const player = shapePlayer(rows[0]);
    return json(200, { player, matches: [], counts: await countAll(db, player.id), kept: { bans: await keptBans(db, player.id) } });
}

async function forget(db, id) {
    /* Side by side: they are independent, and a forget that stopped halfway
       because one collection answered slowly would be the worst outcome.
       If any of them throws, the handler answers 503 and the owner runs it
       again — every step is idempotent, so a second run finishes the job
       and reports only what the first one missed. */
    /* Their Habbo's cache rows are found from the players row, so before
       the PLACES delete it (see habboCacheFilter). A second run, after the
       row has gone, finds none to take — the first run's delete is the one
       that counts, and it is made here, not raced against the row. */
    const cacheFilter = await habboCacheFilter(db, id);
    /* Their Hallway look's 48 frames (scan 18 Nov evening): kept in the
       "hallway" store by hallway-look.js, and left there for good when the
       row went. Read off the row before it goes, and dropped after, unless
       somebody else wears the same look (dropFrames asks). A read that fails
       stops the forget before anything has gone (26 Dec 2026, the second
       scan): taken for "no look", the row went and the frames stayed. */
    const row = await db.collection("players").findOne({ id }, { projection: { _id: 0, hallwayLook: 1 } });
    const lookFigure = row && row.hallwayLook && typeof row.hallwayLook.figure === "string" ? row.hallwayLook.figure : null;
    const cacheGone = cacheFilter ? (await db.collection("habbo_cache").deleteMany(cacheFilter)).deletedCount || 0 : 0;
    const clear = async p => {
        const col = db.collection(p.collection);
        // An unlink that needs the id itself is a function of it (notifications).
        const unlink = typeof p.unlink === "function" ? p.unlink(id) : p.unlink;
        const res = unlink ? await col.updateMany(p.filter(id), unlink) : await col.deleteMany(p.filter(id));
        return p.unlink ? (res.modifiedCount || 0) : (res.deletedCount || 0);
    };
    /* A submission's draft before anything else (26 Dec 2026, the second scan):
       one being finished at this moment looks at its draft last, so either it
       finds nobody there and clears its entry, or the entry is in already for
       the unlink below. All at once, an entry could keep a forgotten id. A
       failure here stops the forget with the rest untouched, to be run again. */
    const draftsAt = PLACES.findIndex(p => p.collection === "event_album_drafts");
    const drafts = await clear(PLACES[draftsAt]);
    const done = await Promise.all(PLACES.map((p, i) => (i === draftsAt ? drafts : clear(p))));
    const counts = {};
    PLACES.forEach((p, i) => { counts[p.label] = done[i]; });
    counts.habbo_cache = cacheGone;
    if (lookFigure) {
        try {
            const look = require("./hallway-look");
            await look.dropFrames(require("./_blobs.js").blobStore(look.STORE), db.collection("players"), lookFigure);
        } catch (e) { console.error("player-forget: could not drop the Hallway look's frames", e && e.message); }
    }
    return counts;
}

exports.handler = async (event) => {
    if (!isAuthorized(event)) return UNAUTHORIZED;
    if (event.httpMethod !== "GET" && event.httpMethod !== "POST") return json(405, { error: "Method not allowed" });

    /* The owner check, as the other owner-only routes make it — but with
       the null role told apart: a token for an account deleted, or signed
       out by a password change, is a 401 the Warren signs out on, not a 403
       telling an owner they are not one (see refuseWrite in _auth.js). */
    let role;
    try {
        role = await roleOf(event);
    } catch (e) {
        if (isAuthUnavailable(e)) return AUTH_UNAVAILABLE;
        return UNAVAILABLE();
    }
    if (role === null) return UNAUTHORIZED;
    if (role !== "owner") return NOT_OWNER();

    let body = null;
    if (event.httpMethod === "POST") {
        try {
            body = JSON.parse(event.body || "");
        } catch (e) {
            return json(400, { error: "Invalid request body" });
        }
        if (!body || typeof body !== "object" || Array.isArray(body)) return json(400, { error: "Invalid request body" });
        if (typeof body.id !== "string" || !(ID_SHAPE.test(body.id) || isGuestId(body.id))) return json(400, { error: "Which player? Send their Discord id." });
        // Exactly true: a forget is never the default of anything.
        if (body.confirm !== true) return json(400, { error: "A forget has to be confirmed." });
    } else {
        const q = String((event.queryStringParameters || {}).q || "").trim();
        if (!q || q.length > QUERY_MAX) return json(400, { error: "Give a Discord id or a name to look for." });
        body = { q };
    }

    let db;
    try {
        db = await getDb();
    } catch (e) {
        console.error("player-forget: database connection failed", e);
        return UNAVAILABLE();
    }

    try {
        if (event.httpMethod === "GET") return await preview(db, body.q);

        /* Logged before it happens, as every write is (recordWrite in
           _audit.js records the attempt), and by hand rather than through
           isOwnerWrite because that takes its target from the query string
           and this one is in the body. The id, never the name: the log is
           kept for ninety days and the point of this is that the name is
           not. */
        await record(event, "write", {
            username: usernameFromToken(event),
            session: sessionOf(event),
            method: "POST",
            endpoint: "player-forget",
            target: body.id
        });
        const counts = await forget(db, body.id);
        if (!total(counts)) return json(404, { error: "Nothing is stored for that player." });
        return json(200, { forgotten: body.id, counts, kept: { bans: await keptBans(db, body.id) } });
    } catch (e) {
        console.error("player-forget: request failed", e);
        // Only a database fault is an outage; anything else is a bug, and
        // calling it one would file it in the Errors tab as the database.
        if (e && /^Mongo/.test(e.name || "")) return UNAVAILABLE();
        return json(500, { error: "Something went wrong with that request." });
    }
};

// For the tests, and for anyone adding the next place a player's id lives.
exports.PLACES = PLACES;

/* Failures reported to /warren's Errors tab (28 Sept 2026): see
   withErrorReporting in _errors.js. Last, so it wraps the handler as finally
   defined above; what the handler answers is unchanged. */
exports.handler = require("./_errors").withErrorReporting("player-forget", exports.handler);
