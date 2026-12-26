/* /.netlify/functions/player-data — the things a signed-in visitor's browser
   would otherwise remember on its own.

   GET   returns this player's stored state
   PUT   merges a patch into it

   Two kinds of thing live here, and they are kept differently on purpose.

   WALKED MAZES, and the SAVED list of ones to go and walk, are both sets —
   and a set is the one shape that merges without a rule to argue about:
   signing in on a second device unions the two lists and nobody loses a
   tick. So the client sends the whole set and the server unions it in.
   Which is also why removing from either has to be said out loud: a
   shorter list is not a deletion, so DELETE takes the one id to drop.

   THE DAY'S GAME is a single in-progress blob for today only. Yesterday's
   is meaningless — the rooms have changed — so it is replaced outright when
   the day rolls over rather than accumulated.

   STATS ARE NOT STORED AT ALL. Days played, points, streak and the rest are
   worked out here from guess_scores, which already holds one authoritative
   row per player per day (see guess-scores.js) — and, since 10 Oct 2026,
   Odd One Out's the same way from its rows in daily_scores (`oddStats`).
   Storing a second copy would
   mean deciding what happens when a device that has been playing signed out
   arrives with its own totals — and there is no honest answer to that, only
   a choice between double-counting and throwing history away. Derived, the
   question never arises. */
const { getDb, ensureUniqueIndex } = require("./_db");
const { playerFrom, sessionRevoked, clearCookie } = require("./_player");
const { SECURITY_HEADERS } = require("./_headers");
const { today } = require("./_daily");
const { launchCut, afterLaunch } = require("./daily-scores");
const { writeRefusal } = require("./_bans");
const { cleanPets, petsOf } = require("./_pets");
// notePractised — NO SPEED BONUS AFTER PRACTICE in _speed.js (1 Oct 2026).
const speed = require("./_speed");

const COLLECTION = "player_state";
const SCORES = "guess_scores";
/* Odd One Out's rows: daily_scores, game "odd" (daily-scores.js). */
const ODD_SCORES = "daily_scores";
const ROUNDS = 5;

// Generous enough for an archive many times this size, small enough that a
// crafted request cannot fill the database with one call.
const MAX_WALKED = 5000;
const MAX_ID = 80;
/* The largest body a save may carry (1 Oct 2026). Every other player write
   caps its body before parsing it; this one parsed whatever the platform let
   through — megabytes — before MAX_WALKED trimmed the lists. The page sends
   its saves with keepalive, which a browser holds to 64KB anyway, so 256KB
   is room for any real save and none for anything else. */
const MAX_BODY = 256 * 1024;

/* The request came from this site — player-nick.js's check, as the sign-out,
   contact.js and event-entries.js make it (1 Oct 2026). The cookie is
   SameSite=Lax, so a cross-site write does not carry it in the first place;
   this is the belt to those braces, on the one player write that lacked it.
   A browser always sends Origin on a PUT, POST or DELETE; one naming
   another site is refused. No Origin at all is allowed through. */
function sameOrigin(event) {
    const h = event.headers || {};
    const origin = h.origin || h.Origin;
    if (!origin) return true;
    const host = h["x-forwarded-host"] || h.host || h.Host || "";
    try {
        return new URL(origin).host === host;
    } catch (e) {
        return false;
    }
}

const json = (statusCode, data) => ({
    statusCode,
    headers: { ...SECURITY_HEADERS, "Cache-Control": "no-store" },
    body: JSON.stringify(data)
});

/* One document per player. Via ensureUniqueIndex, which THROWS on failure:
   it was createIndex(...).catch(() => {}) with the flag set anyway, so an
   index that never got built was remembered as built, and two first saves
   racing each other could each upsert a document of their own. */
async function ensureIndexes(col) {
    await ensureUniqueIndex(col, "playerId");
}

/* How far into a day a saved game is, for telling a stale device from a
   current one. A finished day outranks any unfinished one; otherwise more
   guesses made, and more rounds closed, is further along. */
function progressOf(g) {
    if (!g || !Array.isArray(g.results)) return -1;
    let n = g.done ? 1e6 : 0;
    g.results.forEach(r => {
        n += (Array.isArray(r && r.guesses) ? r.guesses.length : 0) + (r && r.done ? 1 : 0);
    });
    return n;
}

function cleanWalked(list) {
    if (!Array.isArray(list)) return null;
    const out = [];
    const seen = new Set();
    for (const id of list) {
        if (typeof id !== "string") continue;
        const v = id.slice(0, MAX_ID);
        if (!v || seen.has(v)) continue;
        seen.add(v);
        out.push(v);
        if (out.length >= MAX_WALKED) break;
    }
    return out;
}

/* The in-progress day, checked for shape rather than for truth. Nothing
   here is scored — the leaderboard has its own endpoint and its own
   checking (see guess-scores.js) — so this is only "is it the right sort of
   object, and is it small". The worst a forged one can do is give its own
   owner a wrong-looking board on their next device. */
function cleanGuess(g) {
    if (!g || typeof g !== "object") return null;
    if (typeof g.day !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(g.day)) return null;
    if (!Array.isArray(g.results) || g.results.length !== ROUNDS) return null;

    /* v, mode, posted and each round's answer are KEPT. They used to be
       stripped here, and the mirror was dead from the day the page started
       checking them: js/guess.js only adopts a mirror whose `v` is its own
       STATE_VERSION (adoptAccountDay), because a copy without it may be a
       day the page dealt itself before the server dealt the days — so every
       mirror this wrote was ignored, and a day begun on a phone could not be
       carried on at a desk. `mode` is what the day is filed as (recorded or
       not), `posted` whether it reached the board, and `answer` the maze a
       finished round turned out to be, which the page only ever learns from
       the server's verdict and cannot show again without. All four are
       still checked for shape and size, like everything else here. */
    const str = (v, n) => (typeof v === "string" ? v.slice(0, n) : "");
    const answerOf = a => (a && typeof a === "object" && typeof a.name === "string"
        ? { id: str(a.id, 80), name: str(a.name, 120), slug: typeof a.slug === "string" ? a.slug.slice(0, 120) : null, creator: str(a.creator, 120) }
        : null);

    const results = g.results.map(r => {
        const guesses = Array.isArray(r && r.guesses) ? r.guesses.slice(0, 8) : [];
        return {
            guesses: guesses.map(x => ({
                name: typeof (x && x.name) === "string" ? x.name.slice(0, 120) : "",
                correct: Boolean(x && x.correct)
            })),
            done: Boolean(r && r.done),
            won: Boolean(r && r.won),
            answer: answerOf(r && r.answer)
        };
    });

    const round = Number(g.round);
    const v = Number(g.v);
    /* `practice` is KEPT too (30 Sept 2026): the launch cut, on a day played
       before the site opened (PRACTICE BEFORE LAUNCH in _speed.js). It was
       stripped with everything else not listed, so the mirror of a practice
       run came back with nothing saying it was one — and js/guess.js, which
       puts a practice run away once the cut has passed, adopted it from the
       account as the real launch day (adoptAccountDay reads this very flag
       to refuse it). A day begun signed out was then shown finished and
       could not be played at all. The PUT below stamps it from the server's
       own clock as well; this only keeps what a page sent, as a date. */
    const practice = typeof g.practice === "string" && g.practice.length <= 40 && Number.isFinite(Date.parse(g.practice))
        ? g.practice : null;
    return {
        v: Number.isInteger(v) && v > 0 && v < 1000 ? v : null,
        day: g.day,
        round: Number.isInteger(round) && round >= 0 && round < ROUNDS ? round : 0,
        results,
        done: Boolean(g.done),
        mode: g.mode === "account" || g.mode === "anon" ? g.mode : null,
        posted: Boolean(g.posted),
        ...(practice ? { practice } : {})
    };
}

/* THE PROFILE'S OWN CHOICES (3 Oct 2026), set from the console's Edit
   Profile page and shown on the public profile (profiles.js):

     favourite   one maze id, from their completed list
     badge       the badge shown beside their name — a key from BADGES in
                 js/home.js. Only ever drawn if they have actually earned
                 it, which is worked out where it is drawn, so a key sent
                 by hand gets nobody a badge.
     hidden      true keeps their profile out of search and off anybody
                 else's screen (they always see their own).
     pets        up to three Habbo pets, the whole list each time (11 Dec
                 2026; _pets.js). One it won't take comes back as
                 { error }, in words for the player.

   Each is optional in a save, and null clears favourite and badge. Shape
   only, as cleanGuess checks shape; whether the favourite is completed is
   checked against the stored list in the PUT. */
const BADGE_KEY = /^[a-z0-9-]{1,40}$/;
function cleanProfile(p) {
    if (!p || typeof p !== "object" || Array.isArray(p)) return null;
    const out = {};
    if ("favourite" in p) {
        if (p.favourite === null) out.favourite = null;
        else if (typeof p.favourite === "string" && p.favourite && p.favourite.length <= MAX_ID) out.favourite = p.favourite;
        else return null;
    }
    if ("badge" in p) {
        if (p.badge === null) out.badge = null;
        else if (typeof p.badge === "string" && BADGE_KEY.test(p.badge)) out.badge = p.badge;
        else return null;
    }
    if ("hidden" in p) {
        if (typeof p.hidden !== "boolean") return null;
        out.hidden = p.hidden;
    }
    if ("pets" in p) {
        const c = cleanPets(p.pets);
        if (c.error) return { error: c.error };
        out.pets = c.pets;
        // The list the page had when it made this one: see PETS CHANGED ELSEWHERE.
        if (p.petsWere !== undefined) {
            if (!Array.isArray(p.petsWere)) return null;
            out.petsWere = petsOf({ pets: p.petsWere });
        }
    }
    return Object.keys(out).length ? out : null;
}

/* THE GTA SKIN'S STREET CASH (19 Nov 2026; the owner's: "make it so
   signed in players have these things saved to their account across
   devices"). What the skin's radar maze (js/gta-maze.js) has paid, kept
   by js/skin-gta.js. Only ever shown in that skin, never on a board, so it
   is checked for shape and size, not for honesty.

   It MERGES rather than overwrites, so two devices both keep what they
   won: each level's best pay is the higher one, its best time the lower,
   and the cash is the sum of the best pays (the skin only ever pays the
   difference over a level's best, so that sum is exactly its total). */
const GTA_LEVELS = 200, GTA_PAY_MAX = 1e7;
function cleanGta(g) {
    if (!g || typeof g !== "object" || Array.isArray(g)) return null;
    const best = {}, times = {};
    for (const [k, v] of Object.entries(g.best && typeof g.best === "object" ? g.best : {})) {
        const lv = Number(k), n = Math.round(Number(v));
        if (Number.isInteger(lv) && lv >= 1 && lv <= GTA_LEVELS && n > 0 && n <= GTA_PAY_MAX) best[lv] = n;
    }
    for (const [k, v] of Object.entries(g.times && typeof g.times === "object" ? g.times : {})) {
        const lv = Number(k), t = Math.round(Number(v) * 10) / 10;
        if (Number.isInteger(lv) && lv >= 1 && lv <= GTA_LEVELS && t > 0 && t < 36000) times[lv] = t;
    }
    const day = typeof g.day === "string" && /^\d{4}-\d{2}-\d{2}$/.test(g.day) ? g.day : "";
    const busts = Math.max(0, Math.min(9999, Math.round(Number(g.busts) || 0)));
    const log = (Array.isArray(g.log) ? g.log : []).slice(0, 30).map(e => ({
        day: e && typeof e.day === "string" && /^\d{4}-\d{2}-\d{2}$/.test(e.day) ? e.day : "",
        what: e && typeof e.what === "string" ? e.what.slice(0, 60) : "",
        amt: Math.max(0, Math.min(GTA_PAY_MAX, Math.round(Number(e && e.amt) || 0)))
    })).filter(e => e.day && e.what && e.amt);
    return { best, times, day, busts, log };
}
function mergeGta(held, incoming) {
    const h = cleanGta(held) || { best: {}, times: {}, day: "", busts: 0, log: [] };
    const best = { ...h.best }, times = { ...h.times };
    for (const [k, v] of Object.entries(incoming.best)) best[k] = Math.max(best[k] || 0, v);
    for (const [k, v] of Object.entries(incoming.times)) times[k] = Math.min(times[k] || Infinity, v);
    // Today's busts: the higher count for the same day, the later day's otherwise.
    const day = incoming.day > h.day ? incoming.day : h.day;
    const busts = incoming.day === h.day ? Math.max(incoming.busts, h.busts) : (incoming.day > h.day ? incoming.busts : h.busts);
    // Both devices' pay slips, the same slip once, newest day first.
    const seen = new Set(), log = [];
    [...incoming.log, ...h.log].forEach(e => { const key = e.day + "|" + e.what + "|" + e.amt; if (!seen.has(key)) { seen.add(key); log.push(e); } });
    log.sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : 0));
    return { best, times, day, busts, log: log.slice(0, 30) };
}
/* THE STYLE TAB'S PICK (20 Nov 2026, the owner's): the skin a player chose
   for themselves on the homepage, "classic" for none, and when (ms). It
   follows them between devices; the later pick wins, so an older device
   syncing late never undoes a newer choice. What may be worn, and when a
   scheduled skin overrides it, is js/skin-wear.js's to decide. */
const STYLE_PICKS = ["classic", "gta", "halloween", "xmas"];
/* NO PICKS FROM THE FUTURE (20 Nov 2026, the scan). A device whose clock
   ran fast saved a pick dated up to a day ahead, which then beat every
   newer pick from the player's other devices (the later pick wins) and
   outlived a skin's takeover. A pick may now be at most STYLE_GRACE_MS
   ahead of this server's clock: a later one is refused (400), and one
   already stored that is still ahead reads as no pick, so the next real
   pick replaces it. */
const STYLE_GRACE_MS = 5 * 60 * 1000;
function cleanStyle(s) {
    if (!s || typeof s !== "object" || Array.isArray(s)) return null;
    const at = Math.round(Number(s.at));
    if (!STYLE_PICKS.includes(s.skin) || !Number.isFinite(at) || at < 1.7e12 || at > Date.now() + STYLE_GRACE_MS) return null;
    return { skin: s.skin, at };
}
const styleOf = doc => cleanStyle(doc && doc.style);
// As the page wants it: the cash and furthest level worked out from the bests.
const gtaOf = doc => {
    const g = cleanGta(doc && doc.gta);
    if (!g) return null;
    const levels = Object.keys(g.best).map(Number);
    return { ...g, cash: levels.reduce((n, lv) => n + g.best[lv], 0), top: levels.length ? Math.max(...levels) : 0 };
};

// As stored, with every field present, for the page.
const profileOf = doc => {
    const p = (doc && doc.profile) || {};
    return { favourite: p.favourite || null, badge: p.badge || null, hidden: p.hidden === true, pets: petsOf(p) };
};

/* A mirrored practice run the launch cut has since passed (30 Sept 2026).
   It is not the day any more — the page starts the real one fresh at the
   cut — so it is read as no game at all: never handed back to a device,
   and never the copy that wins the merge against the real day's saves. */
const practiceOver = g => Boolean(g && typeof g.practice === "string" && Date.parse(g.practice) <= Date.now());
const liveGuess = g => (g && !practiceOver(g) ? g : null);

function yesterdayOf(iso) {
    const d = new Date(iso + "T00:00:00Z");
    d.setUTCDate(d.getUTCDate() - 1);
    return d.toISOString().slice(0, 10);
}

// May a saved game be for this day? Today or yesterday, UTC — see the PUT.
function guessDayOpen(day) {
    const now = today();
    return day === now || day === yesterdayOf(now);
}

/* Everything the results panel wants to say about a player, counted from
   the rows that were actually recorded. The streak walks backwards from the
   most recent day rather than being kept as a number, so it cannot drift
   out of step with the days it is meant to describe.

   ODD ONE OUT TOO (10 Oct 2026). Its results card showed only what this
   browser had banked, so on a shared computer the second player saw the
   first one's streak and totals, and a day they finished after the first
   on the same day was never counted at all. Now the card shows the
   account's figures, counted here the same way from the account's Odd One
   Out rows in daily_scores (`game` names which), and returned beside
   Guess the Maze's as `oddStats`. `collection` and `match` say which rows;
   a row's own `rounds` is how many rounds it had (five for a row from
   before the field). */
async function statsFor(db, playerId, cut, collection = SCORES, match = {}) {
    /* From launch day on, as the boards and the Profile count (see launchDay
       in daily-scores.js). Without it a player who tested before launch saw
       their test days in this panel while the Profile said they had played
       one day. No launch date set means nothing is cut. */
    /* And from the launch INSTANT, not just its day: the site opens at
       08:00 UTC, and a day cut alone counted anything played on 3 Oct
       before the doors opened — the owner's own early checks included. */
    const launch = await cut;
    const query = launch ? { ...match, playerId, day: { $gte: launch.day }, ...afterLaunch(launch) } : { ...match, playerId };
    const rows = await db.collection(collection)
        .find(query, { projection: { _id: 0, day: 1, points: 1, solved: 1, rounds: 1 } })
        .sort({ day: 1 })
        .toArray();

    if (!rows.length) {
        return { days: 0, points: 0, solved: 0, rounds: 0, bestDay: 0, streak: 0, best: 0, lastDay: "", recent: [] };
    }

    /* Points and best day are BASE points — what each day scored for its
       rooms, without the speed bonus — because these figures are drawn on
       Guess the Maze's own results card, beside the day's own score, and
       that score is the base too. The card does show the bonus now, but on
       a line of its own under the score that names it and the total it
       makes ("50 + 161 speed bonus = 211 on the boards" — Daily.bonusLine
       in js/daily.js), so every figure on the card still says which it is.

       They were totals (base plus bonus, as the boards and the Profile
       count) for a while, and that made the one card count two ways: a
       perfect day read "50 points" at the top and "Best day 83" underneath
       it for a signed-in player, while the same card signed out — counted
       on the device, which never knows a bonus (js/guess.js, countDay) —
       said 50 and 50. Base on both sides is the version where every number
       on the card is in the units the card itself scores in, and it is the
       same as Odd One Out's card, which only ever counts base. The boards
       and the Profile rank by the total and still show it; a signed-out
       player's days carry no bonus anyway, so for them the two were always
       the same number. */
    let points = 0, solved = 0, bestDay = 0, rounds = 0;
    rows.forEach(r => {
        const base = Number(r.points) || 0;
        points += base;
        solved += r.solved || 0;
        bestDay = Math.max(bestDay, base);
        rounds += Number.isInteger(r.rounds) && r.rounds > 0 ? r.rounds : ROUNDS;
    });

    const days = rows.map(r => r.day);
    const daySet = new Set(days);
    const lastDay = days[days.length - 1];

    /* The run ending on the most recent day played — but only if that day is
       today or yesterday. Without the check a player who stopped a week ago
       was still shown their old run as a current streak; a run that has
       ended is a best, not a streak. The same rule as gameStats in
       player-profile.js, so the two pages cannot disagree. */
    let streak = 0;
    const day = today();
    if (lastDay === day || lastDay === yesterdayOf(day)) {
        for (let d = lastDay; daySet.has(d); d = yesterdayOf(d)) streak++;
    }

    // And the longest run anywhere in the record.
    let best = 0, run = 0;
    days.forEach((d, i) => {
        run = (i > 0 && days[i - 1] === yesterdayOf(d)) ? run + 1 : 1;
        best = Math.max(best, run);
    });

    /* THE LAST FIVE WEEKS, day by day (2 Nov 2026), for the streak strip on
       the results card (Daily.streakStrip in js/daily.js): each day played
       in the last RECENT_DAYS, today included, with how many rounds it
       found out of how many it had. Only this player's own rows, from the
       same query as everything above, so the launch cut and an
       administrator's reset (which deletes the day's row) shape it exactly
       as they shape the streak. A day not in the list was not played. */
    const from = daysBefore(day, RECENT_DAYS - 1);
    const recent = rows.filter(r => r.day >= from && r.day <= day).map(r => ({
        day: r.day,
        solved: Number(r.solved) || 0,
        rounds: Number.isInteger(r.rounds) && r.rounds > 0 ? r.rounds : ROUNDS
    }));

    return { days: rows.length, points, solved, rounds, bestDay, streak, best, lastDay, recent };
}

// Five Monday-to-Sunday weeks always fit inside 35 days ending today.
const RECENT_DAYS = 35;
function daysBefore(iso, n) {
    const d = new Date(iso + "T00:00:00Z");
    d.setUTCDate(d.getUTCDate() - n);
    return d.toISOString().slice(0, 10);
}

// Odd One Out's figures — see ODD ONE OUT TOO above.
const oddStatsFor = (db, playerId, cut) => statsFor(db, playerId, cut, ODD_SCORES, { game: "odd" });
// Both, over one read of the launch date (26 Dec 2026, the opening rush; it was read once for each).
function bothStats(db, playerId) {
    const cut = launchCut(db);
    return Promise.all([statsFor(db, playerId, cut), oddStatsFor(db, playerId, cut)]);
}

exports.handler = async (event) => {
    const player = playerFrom(event);
    if (!player) return json(401, { error: "Not signed in" });
    // Writes only: see sameOrigin and MAX_BODY above.
    if (event.httpMethod !== "GET") {
        if (!sameOrigin(event)) return json(403, { error: "Not from this site" });
        if (String(event.body || "").length > MAX_BODY) return json(413, { error: "Too large" });
    }

    let db;
    try {
        db = await getDb();
    } catch (e) {
        /* 503, as every other endpoint answers an unreachable database: an
           outage to retry, not a fault (26 Oct 2026; it was a 500). */
        console.error("player-data: database connection failed", e);
        return json(503, { error: "Database connection failed" });
    }
    const col = db.collection(COLLECTION);
    /* Only a write can make a second document, so only a write is refused
       when the unique index cannot be confirmed; a GET doesn't ask for it. */
    if (event.httpMethod !== "GET") {
        try {
            await ensureIndexes(col);
        } catch (e) {
            console.error("player-data: unique index unavailable", e);
            return json(503, { error: "Couldn't save your progress just now" });
        }
    }

    /* A banned player's progress is not written (29 Sept 2026; see _bans.js):
       every write here — the ticks, the saves, a removal — answers 403
       { error, banned }, soft or full. Reading their own progress is a read,
       and goes on. A bans lookup that fails is a 503, as the write would be. */
    if (event.httpMethod !== "GET") {
        const refusal = await writeRefusal(db, event, player.id);
        if (refusal) return refusal;
    }

    if (event.httpMethod === "GET") {
        /* A REVOKED SESSION reads nothing either (1 Oct 2026; SESSION
           VERSIONS in _player.js). Every write here was already refused to
           it (writeRefusal), and the Profile signs it out — but this read
           still handed a device signed out "on every device" the account's
           ticks, saves, day in progress and stats. One indexed read; it
           fails OPEN, as the write check's non-game path does, since the
           read is the player's own and a blip should not hide it. */
        try {
            const row = await db.collection("players").findOne({ id: String(player.id) }, { projection: { _id: 0, sv: 1, svStrict: 1 } });
            if (sessionRevoked(player, row)) {
                const out = json(401, { error: "Not signed in" });
                out.headers = { ...out.headers, "Set-Cookie": clearCookie() };
                return out;
            }
        } catch (e) {
            console.error("player-data: could not check the session; reading on", e);
        }
        try {
            // ?stats=0: without the games' figures (Account.fetchState), three reads fewer.
            const plain = (event.queryStringParameters || {}).stats === "0";
            const [doc, both] = await Promise.all([
                col.findOne({ playerId: player.id }, { projection: { _id: 0, walked: 1, saved: 1, guess: 1, profile: 1, gta: 1, style: 1 } }),
                plain ? null : bothStats(db, player.id)
            ]);
            return json(200, {
                walked: (doc && doc.walked) || [],
                saved: (doc && doc.saved) || [],
                guess: liveGuess(doc && doc.guess),
                profile: profileOf(doc),
                gta: gtaOf(doc),
                style: styleOf(doc),
                ...(both ? { stats: both[0], oddStats: both[1] } : {})
            });
        } catch (e) {
            console.error("player-data: read failed", e);
            return json(500, { error: "Couldn't read your saved progress" });
        }
    }

    if (event.httpMethod === "PUT" || event.httpMethod === "POST") {
        let body;
        try {
            body = JSON.parse(event.body || "{}");
        } catch (e) {
            return json(400, { error: "Invalid request body" });
        }
        // "null" is valid JSON and not a body; body.walked on it was a
        // TypeError and a bare 500 (28 Sept 2026).
        if (!body || typeof body !== "object") return json(400, { error: "Invalid request body" });

        const set = { playerId: player.id, updatedAt: new Date().toISOString() };
        let addWalked = null;
        let addSaved = null;

        if (body.walked !== undefined) {
            addWalked = cleanWalked(body.walked);
            if (addWalked === null) return json(400, { error: "Bad walked list" });
        }
        /* The to-walk list. Same set semantics as walked and for the same
           reason — two devices adding different mazes must both keep
           theirs — so it takes the same union treatment and the same
           explicit removal. */
        if (body.saved !== undefined) {
            addSaved = cleanWalked(body.saved);
            if (addSaved === null) return json(400, { error: "Bad saved list" });
        }
        let profile = null;
        if (body.profile !== undefined) {
            profile = cleanProfile(body.profile);
            if (profile === null) return json(400, { error: "Bad profile" });
            if (profile.error) return json(400, { error: profile.error });
        }
        let style = null;
        if (body.style !== undefined) {
            style = cleanStyle(body.style);
            if (style === null) return json(400, { error: "Bad style pick" });
        }
        let gta = null;
        if (body.gta !== undefined) {
            gta = cleanGta(body.gta);
            if (gta === null) return json(400, { error: "Bad street cash" });
        }
        if (body.guess !== undefined) {
            // null is a legitimate value: it is how the client says "the day
            // rolled over, there is nothing in progress".
            const g = body.guess === null ? null : cleanGuess(body.guess);
            if (body.guess !== null && g === null) return json(400, { error: "Bad game state" });
            /* Only today's game, or yesterday's. Any other day was accepted,
               and a later day always wins the merge below — so a game filed
               against 2099-01-01 sat there for good, and every real day's
               save after it was dropped as stale. The page only ever saves
               the day it dealt (js/guess.js keeps state.day), which is today
               or, for a sitting that crossed midnight, yesterday.

               Out of range is IGNORED rather than refused. This field shares
               a coalesced PUT with the walked and saved lists (js/account.js),
               and a 400 would throw away the ticks sent alongside it; a
               device whose clock has run a day ahead loses only a copy of a
               game it still has in localStorage. */
            /* A day saved before the launch cut is a practice run whatever
               the page said, stamped from this server's clock and the site's
               launchAt (launchCut in daily-scores.js) — so a page that never
               knew, or a mirror written in the minute a deal reply was
               stale, still carries the mark. A settings read that fails
               leaves the page's own mark, if any. */
            let cut = null;
            if (g) {
                try { cut = await launchCut(db); } catch (e) { cut = null; }
            }
            if (g && !g.practice) {
                if (cut && g.day <= cut.day && Date.now() < Date.parse(cut.at)) g.practice = cut.at;
            }
            /* A practice copy of launch day with a guess in it is a practice
               run this account played — signed out, perhaps, and only
               signed into now — so the real day earns no speed bonus (NO
               SPEED BONUS AFTER PRACTICE in _speed.js; 1 Oct 2026). A copy
               for any other day is no concern of the cut's. A note that
               fails to write is only logged: this save carries the ticks
               too. (The page's own `practised` on its start was a second
               witness until signed-out play went, 10 Oct 2026.) */
            if (g && g.practice && cut && g.day === cut.day && g.results.some(r => r.guesses.length)) {
                try { await speed.notePractised(db, "guess", g.day, player.id, "mirror"); } catch (e) {
                    console.warn("player-data: could not note a practice run", e && e.message);
                }
            }
            if (g === null || guessDayOpen(g.day)) set.guess = g;
        }

        try {
            /* $addToSet with $each rather than a plain overwrite: two
               devices ticking different mazes at the same time both keep
               their ticks, and re-sending the same list changes nothing. */
            const update = { $set: set };
            // The pets this save read as stored: see PETS CHANGED ELSEWHERE below.
            let petsHeld = null;
            const petsMoved = doc => json(409, { error: "Your pets were changed in another tab or on another device, so this wasn't saved.", pets: petsOf(doc && doc.profile) });
            const add = {};
            /* $slice caps the array ITSELF, not just this request.

               MAX_WALKED limited one payload, which is what the comment on it
               claims — but $addToSet unions across calls, so nothing stopped
               five thousand fresh ids arriving again and again until the
               document reached Mongo's 16MB ceiling and every further save
               for that player failed permanently. A per-request cap on an
               accumulating field is not a cap.

               $each with $slice needs $push rather than $addToSet, so the
               de-duplication $addToSet was here for has to be done by hand —
               which is what mergeSet below does, against the list already
               stored. Positive $slice keeps the FIRST n, so the ticks a
               player has had longest are the ones that survive; silently
               dropping their oldest history instead would be the worse half
               to lose. */
            if (addWalked) add.walked = { $each: addWalked, $slice: MAX_WALKED };
            if (addSaved) add.saved = { $each: addSaved, $slice: MAX_WALKED };
            if (Object.keys(add).length) update.$push = add;

            /* Read-then-merge, because $push cannot de-duplicate. A second
               device re-sending its whole list is the normal case, not the
               exception, so without this every sync would append the same ids
               again and fill the cap with copies. */
            const current = (Object.keys(add).length || "guess" in set || profile || gta || style)
                ? (await col.findOne({ playerId: player.id }, { projection: { _id: 0, walked: 1, saved: 1, guess: 1, profile: 1, gta: 1, style: 1 } }) || {})
                : {};

            /* The profile's choices, each its own field so a save of one
               leaves the others be. A favourite has to be a maze they have
               completed — stored, or arriving in this same save — or it is
               left as it was; the page only ever offers completed ones. */
            if (profile) {
                if ("favourite" in profile) {
                    const done = new Set([...(current.walked || []), ...(addWalked || [])]);
                    if (profile.favourite === null || done.has(profile.favourite)) set["profile.favourite"] = profile.favourite;
                }
                if ("badge" in profile) set["profile.badge"] = profile.badge;
                if ("hidden" in profile) set["profile.hidden"] = profile.hidden;
                if ("pets" in profile) set["profile.pets"] = profile.pets;
                /* PETS CHANGED ELSEWHERE (26 Dec 2026, the bug scan). A save
                   sends the whole list, so one from a page opened before a
                   pet was added on another device wiped that pet without a
                   word. The page now says which list it started from, and a
                   save made on an old one is refused with the list as it is
                   now. One already stored as sent (a save whose answer was
                   lost, pressed again) is let through. The write itself
                   names the list it read, so two saves at once can't both
                   land. A page from before this sends no petsWere and saves
                   as it did. */
                if (profile.petsWere) {
                    const now = JSON.stringify(petsOf(current.profile));
                    if (now !== JSON.stringify(profile.petsWere) && now !== JSON.stringify(profile.pets)) return petsMoved(current);
                    const held = current.profile && current.profile.pets;
                    if (Array.isArray(held)) petsHeld = held;
                }
            }

            /* The day's game is never walked BACKWARDS. It used to be
               replaced outright, so a second device still holding an early
               copy of today — or yesterday's, or the "nothing in progress"
               null a rolled-over tab sends — could overwrite a finished day
               with a less-finished one, and the player's next device would
               offer them rounds they had already played. The incoming copy
               is dropped when the stored one is for a LATER day, or for the
               same day and further along (progressOf); a null only clears a
               game from a day before today. The response carries the stored
               copy back, so the stale device catches up. */
            /* Unless the stored copy is from a day that has not happened —
               one written before the day was checked (see the PUT above).
               It is no game at all, and letting it win would block every
               real save for as long as the clock takes to catch up. */
            /* And unless it is a practice run the cut has passed
               (practiceOver): the real launch day's first saves are always
               "behind" a finished practice run of the same day, and were
               dropped as stale all day long (30 Sept 2026). */
            if ("guess" in set && current.guess && !(String(current.guess.day) > today()) && !practiceOver(current.guess)) {
                const held = current.guess;
                const incoming = set.guess;
                const stale = incoming === null
                    ? held.day === today()
                    : held.day > incoming.day || (held.day === incoming.day && progressOf(held) > progressOf(incoming));
                if (stale) delete set.guess;
            }

            if (gta) set.gta = mergeGta(current.gta, gta);
            // The later pick wins (see cleanStyle).
            if (style) { const held = styleOf(current); if (!held || style.at >= held.at) set.style = style; }

            if (Object.keys(add).length) {
                const only = (incoming, held) => {
                    const have = new Set(held || []);
                    return incoming.filter(id => !have.has(id));
                };
                if (addWalked) add.walked.$each = only(addWalked, current.walked);
                if (addSaved) add.saved.$each = only(addSaved, current.saved);
                // Nothing new on either side is a no-op rather than a write.
                if (!add.walked?.$each.length) delete add.walked;
                if (!add.saved?.$each.length) delete add.saved;
                if (!Object.keys(add).length) delete update.$push;
            }

            if (petsHeld) {
                const done = await col.updateOne({ playerId: player.id, "profile.pets": petsHeld }, update);
                if (done && done.matchedCount === 0) return petsMoved(await col.findOne({ playerId: player.id }, { projection: { _id: 0, profile: 1 } }));
            } else await col.updateOne({ playerId: player.id }, update, { upsert: true });

            const [doc, [stats, oddStats]] = await Promise.all([
                col.findOne({ playerId: player.id }, { projection: { _id: 0, walked: 1, saved: 1, guess: 1, profile: 1, gta: 1, style: 1 } }),
                bothStats(db, player.id)
            ]);
            return json(200, {
                walked: (doc && doc.walked) || [],
                saved: (doc && doc.saved) || [],
                guess: liveGuess(doc && doc.guess),
                profile: profileOf(doc),
                gta: gtaOf(doc),
                style: styleOf(doc),
                stats,
                oddStats
            });
        } catch (e) {
            console.error("player-data: save failed", e);
            return json(500, { error: "Couldn't save your progress" });
        }
    }

    /* Removing a tick has to be its own thing: the whole point of
       $addToSet above is that sending a shorter list never deletes, so
       un-ticking a maze needs to say so explicitly. */
    if (event.httpMethod === "DELETE") {
        const q = event.queryStringParameters || {};
        // Which list, said in the parameter name itself.
        const field = q.saved !== undefined ? "saved" : "walked";
        const id = String(q[field] || "").slice(0, MAX_ID);
        if (!id) return json(400, { error: "Nothing named to remove" });
        try {
            await col.updateOne({ playerId: player.id }, { $pull: { [field]: id } });
            /* A maze un-completed stops being the favourite (4 Oct 2026, the
               bug scan): a favourite has to be a completed maze (see the
               PUT), and leaving it stored meant the profile served one that
               no longer was. */
            if (field === "walked") {
                await col.updateOne({ playerId: player.id, "profile.favourite": id }, { $unset: { "profile.favourite": "" } });
            }
            return json(200, { removed: id, from: field });
        } catch (e) {
            console.error("player-data: remove failed", e);
            return json(500, { error: "Couldn't remove it" });
        }
    }

    // Through json() like every other answer here, so it carries the
    // security headers and no-store too (30 Sept 2026).
    return json(405, { error: "Method not allowed" });
};

/* Failures reported to /warren's Errors tab (28 Sept 2026): see
   withErrorReporting in _errors.js. Last, so it wraps the handler as finally
   defined above; what the handler answers is unchanged. */
exports.handler = require("./_errors").withErrorReporting("player-data", exports.handler);
