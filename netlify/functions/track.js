/* /.netlify/functions/track — receives the first-party interaction events
   described in js/track.js and the privacy policy.

   The important thing this function does is what it does NOT write. Netlify
   hands every request the caller's IP in x-nf-client-connection-ip, and the
   policy promises that no address is stored against an interaction record.
   So the address is never read here — not read and discarded, simply never
   touched — and neither is the user agent. What lands in the database is the
   event name, an optional short label, a timestamp, and a random
   session-scoped id that dies with the visitor's tab.

   That is a deliberately thin record. It answers "which mazes get opened"
   and "does anyone use the Events tab", and it cannot answer "what did this
   person do", which is the whole point.

   Public and unauthenticated by necessity, so it is written defensively:
   a hard cap on batch size, short strings only, and no error detail returned
   to a caller who has no business seeing any. */

const crypto = require("crypto");
const { getDb } = require("./_db");
// subscriberOf lived here first; _net.js shares it with every other limiter.
const { clientIp, subscriberOf } = require("./_net");

const COLLECTION = "site_events";

/* ---- A CAP PER ADDRESS, without putting the address on anything.

   This was an open door: a public POST, forty rows a call, no limit, so one
   loop could write as many rows as it liked into a collection kept for 60
   days. The ordinary cure (contact.js) is to count the caller's own recent
   rows by IP — which is precisely what this function has promised never to
   store against an interaction record.

   So the counting happens somewhere else and in a form that is not the
   address. Each batch writes one row to its own collection holding an
   HMAC of the address, keyed with the server's secret and TODAY'S DATE, so
   it cannot be reversed with a list of addresses and cannot be matched
   across days; nothing links it to the events; and Mongo deletes it once
   the window has passed. That is the "short-term IP logging for spam
   prevention" the privacy policy already describes, and nothing more.

   Insert, then count, as in contact.js, so a parallel burst cannot all fit
   under the cap together. Over the cap the batch is DROPPED, not refused:
   a beacon has nobody to read an error. The limiter row is not taken back,
   so an address that keeps hammering stays over the line until it stops.

   THE NUMBERS, and why they came down. This used to allow 300 batches of
   40 rows per address per ten minutes — 72,000 rows an hour from one
   address, kept for 60 days, and keyed on the EXACT address, so anybody on
   IPv6 (whose provider hands out a /64, i.e. more addresses than there are
   atoms to spare) could rotate through fresh keys forever and never meet
   the cap at all. Three changes:

   · An IPv6 address is counted by its /64, which is the unit one
     subscriber is actually given; an IPv4 address is still itself.
   · A batch is at most MAX_EVENTS_PER_BATCH rows, which is what the client
     ever sends (MAX_BUFFER in js/track.js), and 60 batches per ten minutes
     per address: one busy tab flushes every few seconds only while
     somebody is clicking, and a school or an office behind one address
     still fits — and if it does not, the cost is some dropped telemetry,
     which is the cheapest thing this site has to lose.
   · A GLOBAL ceiling on rows per minute (see overGlobal below), because no
     per-address rule survives an attacker with enough addresses. Over it,
     every batch is dropped until the minute turns. That can starve real
     telemetry during an attack, and that is the right way round: the
     numbers are a nicety, the database is not. */
const LIMITS = "site_events_limits";
const LIMIT_BATCHES = 60;
const LIMIT_WINDOW_MS = 10 * 60 * 1000;
const GLOBAL_ROWS_PER_MIN = 1500;

/* AND A CEILING PER DAY. The per-minute one alone still let a patient
   flood through: 1,500 rows a minute is 2.16 million a day, every one of them
   kept for 60 days — enough to fill a small cluster by itself without ever
   tripping the minute cap. A real launch day is a few thousand visits of a
   few dozen clicks each, so thirty thousand rows is room for a very good day
   while holding the worst case to 1.8 million rows over the whole retention
   window. Over it, the day's remaining telemetry is dropped, which is the
   same trade the minute cap makes: the numbers are a nicety. */
/* Raised to 150,000 for launch (29 Sept 2026): thirty thousand was the
   comment above's "very good day", but a few thousand visits of a few dozen
   clicks each is 75-100k rows, so launch day would have gone quiet by lunch.
   150k a day is still at most 9 million rows over the 60 days kept. */
const GLOBAL_ROWS_PER_DAY = 150000;
// The day counters' own expiry, on their own field: the TTL index on `at`
// sweeps after the ten-minute limiter window, which would reset a day's
// count ten minutes into it.
const DAY_COUNTER_KEEP_S = 2 * 24 * 60 * 60;

/* The names js/track.js actually sends, and nothing else. Anything was
   accepted before, so the event list was whatever a stranger typed into it:
   the activity page's "by name" breakdown could be filled with junk names
   (one group each), and a script could spend the whole day's allowance on
   rows nobody would ever read. Read from the call sites — js/track.js's own
   "page", the one Track.event("search") in js/home.js, and every data-track
   / dataset.track in js/home.js. A new data-track needs adding here, or its
   clicks are dropped quietly — and since 26 Oct 2026 the build says so:
   tools/check-daily-parity.js (section 7) fails on any name a page sends
   that is not on this list. */
const EVENT_NAMES = new Set([
    "page", "search", "tab", "whats-new", "timeline",
    "hallway_arrow", "hallway_key_found", "hallway_lost_found", "hallway_lost_handed", "hallway_lost_missed", "hallway_lost_start", "hallway_lost_swap", "hallway_lost_clue", "hallway_gallery_enter", "hallway_gallery_placard", "hallway_arcade_ff", "hallway_arcade_pura", "hallway_arcade_guess", "hallway_arcade_odd", "hallway_arcade_scout", "hallway_arcade_quiz", "hallway_scrap", "hallway_clue", "hallway_hunt_done",
    "maze-open", "event-open", "photo-open",
    "furni-open", "furni-browse", "furni-also-list",
    "walked-toggle", "saved-toggle", "share-copy",
    // The maze window's Favourite button (4 Oct 2026).
    "fav-toggle",
    /* The daily games (30 Sept 2026): opened, finished, result copied,
       each labelled with the game ("odd", "guess") and nothing else —
       sent by Daily.track in js/daily.js, not by a data-track. */
    "daily-open", "daily-finish", "daily-share",
    /* The site menu's rows, labelled with the row's name (7 Oct 2026), and
       the windows it and the page open: Guides (the guide's id), the
       Leaderboards (which board), the Console (which page), Profiles
       (their own or another's, never whose), Alt Codes. */
    "menu", "guide-open", "boards-open", "console-open", "profile-open", "glyphs-open",
    // The Articles window (2 Nov 2026, js/articles.js): the article's id, or "list".
    "article-open",
    /* Pura Panic (js/pura-panic.js, WHAT IS COUNTED): opened, a game
       started (as whom: signed-in / habbo / guest-rat), continued,
       finished (the level), Submit Score, the leaderboard, the name
       chosen, the lights. */
    "pura-open", "pura-play", "pura-continue", "pura-finish", "pura-submit",
    "pura-board", "pura-name", "pura-lights",
    /* The Halloween skin's secret bat game (25 Oct 2026, js/skin-halloween.js):
       started (the first bat hit), ended (labelled with a score band, never
       the score itself), and its share card copied or saved. Never one per hit — a
       game is dozens of them, and the batch cap would drop the lot. */
    "bat-start", "bat-end", "bat-share",
    "hallway-open",
    /* The Christmas skin's advent calendar (26 Oct 2026, js/skin-xmas-advent.js):
       the Advent button pressed (labelled "signed-in", or "signed-out" for a
       visitor who was asked to sign in instead), and a door opened, labelled
       with its number. Never who opened it: the doors themselves are kept
       against the account by advent.js. */
    "advent-open", "advent-door",
    /* The two game windows opened (26 Oct 2026, the bug scan): Fallin'
       Furni's (js/home.js, labelled with how — "menu", "link", "route") and
       Scout's Trail's (js/rat-race.js). */
    "ff-open", "scout-open",
    // /habbopets (10 Dec 2026, js/habbopets.js): a pet's link copied, its picture saved; labelled dog, cat or croc.
    "pets-share", "pets-save",
    /* The archive's opening view (30 Oct 2026, js/home.js renderOpening):
       what was pressed in it, labelled with the piece ("spotlight", "now",
       "added", "guess", "surprise", "timeline"...), never which record. */
    "opening",
    /* Dark mode switched on or off from the bulb in the archive window
       (30 Oct 2026), labelled "on" or "off". */
    "dark",
    /* A look picked on the homepage's Style tab (20 Nov 2026), labelled
       with the pick: "classic", "gta", "halloween" or "xmas". */
    "style",
    /* A spotlight pressed (29 Nov 2026), on the landing page (js/welcome.js
       spotlightSlide) or the homepage's tab and opening view (js/home.js
       slideOf), labelled with its kind ("event", "article",
       "custom"), never which one. */
    "spotlight_open"
]);

function limiterKey(event) {
    // Netlify's own value only — see clientIp in _net.js.
    const ip = clientIp(event);
    if (!ip) return null;
    const day = new Date().toISOString().slice(0, 10);
    return crypto.createHmac("sha256", process.env.SESSION_SECRET || "maze-rats-track")
        .update(`${day}|${subscriberOf(ip)}`).digest("base64").slice(0, 22);
}

// True when this batch is over the cap and should be dropped.
/* ONE COUNTER A WINDOW (4 Nov 2026, the bug scan: telemetry was the busiest
   writer, at six operations a batch). Each address used to get a row a batch,
   counted before and after, which was three operations of the six. Now one
   atomic bump of one document per address per ten-minute window, so a parallel
   burst still cannot all fit under together. A sender this warm instance
   already knows is over costs nothing at all until its window ends (the map
   is capped, so a flood from many addresses can't grow it). */
const overUntil = new Map();
const OVER_MAX = 5000;
async function overLimit(db, event) {
    const k = limiterKey(event);
    if (!k) return false;
    const now = Date.now();
    const known = overUntil.get(k);
    if (known !== undefined) {
        if (now < known) return true;
        overUntil.delete(k);
    }
    const start = Math.floor(now / LIMIT_WINDOW_MS) * LIMIT_WINDOW_MS;
    const doc = await bump(db, `addr:${k}:${start}`, 1, { at: new Date(start + LIMIT_WINDOW_MS) });
    if (!doc || doc.n <= LIMIT_BATCHES) return false;
    if (overUntil.size >= OVER_MAX) overUntil.clear();
    overUntil.set(k, start + LIMIT_WINDOW_MS);
    return true;
}

/* One counter document per minute, bumped by the rows each batch brings
   and read back in the same atomic step, so a parallel burst cannot all
   see room together (the insert-then-count idea again, in one round trip).
   Counted by rows, not batches, and on the server's clock — the rows' own
   `at` can be backdated by up to an hour (see the handler), so counting
   site_events by `at` would let a sender hide its rows from the count.
   Keyed by the minute alone: nothing about any caller is on it. The TTL
   index on `at` sweeps old minutes with the per-address rows. */
/* The first bump of a minute (or a day) is an upsert, and two of those
   racing can have the second refused with E11000 — which, thrown out to the
   handler's catch, dropped that batch whole. By then the counter exists, so
   the same bump once more is an ordinary update (1 Oct 2026; bumpHourly in
   _errors.js does the same). Every minute's first second on launch day is
   exactly when two batches arrive together. */
async function bump(db, id, rows, onInsert) {
    const run = () => db.collection(LIMITS).findOneAndUpdate(
        { _id: id },
        { $inc: { n: rows }, $setOnInsert: onInsert },
        { upsert: true, returnDocument: "after" }
    );
    let doc;
    try {
        doc = await run();
    } catch (e) {
        if (!e || e.code !== 11000) throw e;
        doc = await run();
    }
    // Either driver shape: the document, or { value }.
    return doc && doc.value !== undefined ? doc.value : doc;
}

/* At most every MINUTE_BUMP_MS an instance, with everything let through since
   (26 Dec 2026, the opening rush), as the day's is: every batch on the site
   was a write to this one document. Between bumps the last total and what is
   waiting are what the ceiling is held to; the per-address cap is on every batch. */
const MINUTE_BUMP_MS = 5000;
let minuteAt = 0, minuteBumpedAt = 0, minuteTotal = 0, minutePending = 0;
async function overGlobal(db, rows) {
    const minute = new Date(Math.floor(Date.now() / 60000) * 60000);
    if (minute.getTime() !== minuteAt) { minuteAt = minute.getTime(); minuteBumpedAt = 0; minuteTotal = 0; minutePending = 0; }
    minutePending += rows;
    if (Date.now() - minuteBumpedAt >= MINUTE_BUMP_MS) {
        const owed = minutePending;
        minuteBumpedAt = Date.now();
        const doc = await bump(db, `global:${minute.toISOString()}`, owed, { at: minute });
        if (minuteAt === minute.getTime()) { minutePending -= owed; minuteTotal = doc ? doc.n : 0; }
    }
    if (minuteTotal + minutePending > GLOBAL_ROWS_PER_MIN) return true;
    /* The day's counter, the same way. Bumped only by batches the minute
       let through, so a burst refused above does not also eat into the day.
       `dayAt`, not `at` — see DAY_COUNTER_KEEP_S.

       At most once a minute per warm instance (4 Nov 2026), with everything
       let through since: this is a ceiling on a bad day, not a figure anybody
       reads, and rows counted on an instance that is then reaped are few
       against 150,000. The minute's cap above still applies to every batch. */
    dayPending += rows;
    if (Date.now() - dayBumpedAt < DAY_BUMP_MS) return dayOver;
    const owed = dayPending;
    const day = new Date(Math.floor(Date.now() / 86400000) * 86400000);
    const daily = await bump(db, `global-day:${day.toISOString().slice(0, 10)}`, owed, { dayAt: day });
    dayPending -= owed;
    dayBumpedAt = Date.now();
    dayOver = Boolean(daily) && daily.n > GLOBAL_ROWS_PER_DAY;
    return dayOver;
}
const DAY_BUMP_MS = 60 * 1000;
let dayPending = 0, dayBumpedAt = 0, dayOver = false;
const KEEP_DAYS = 60;              // matches the retention the policy states
const MAX_EVENTS_PER_BATCH = 20;
const MAX_NAME = 40;
const MAX_LABEL = 80;
// Far above any real batch (see the handler), far below the platform's 6MB.
const MAX_BODY = 16 * 1024;

const ok = { statusCode: 204, body: "" };

/* Not in an instance's first minute (26 Dec 2026, the opening rush): a crowd
   starts many at once, each asking for four indexes that are there. They only
   clear old rows and speed up the Warren, so they can wait. */
const BORN = Date.now();
let ensured = false;
async function ensureIndexes(db) {
    if (ensured || Date.now() - BORN < 60000) return;
    const col = db.collection(COLLECTION);
    // Mongo prunes these itself, so the 60 days in the policy is enforced by
    // the database rather than by anyone remembering to run a job.
    await col.createIndex({ at: 1 }, { expireAfterSeconds: KEEP_DAYS * 24 * 60 * 60 }).catch(() => {});
    await col.createIndex({ name: 1, at: -1 }).catch(() => {});
    // The limiter's rows live only as long as the window they are counted in.
    const limits = db.collection(LIMITS);
    await limits.createIndex({ at: 1 }, { expireAfterSeconds: LIMIT_WINDOW_MS / 1000 }).catch(() => {});
    await limits.createIndex({ dayAt: 1 }, { expireAfterSeconds: DAY_COUNTER_KEEP_S }).catch(() => {});
    ensured = true;
}

const clean = (v, max) =>
    typeof v === "string" && v.length
        // Control characters only — labels are ordinary text and must survive.
        ? v.slice(0, max).replace(/[\u0000-\u001f\u007f]/g, "")
        : null;

exports.handler = async (event) => {
    // A beacon is always a POST; anything else is not this endpoint's business.
    if (event.httpMethod !== "POST") return { statusCode: 405, body: "" };

    /* A crawler's beacon (10 Oct 2026, the bug scan): answered as any other,
       and not stored. The user agent is read here and nowhere kept; the
       same pattern as parseUserAgent in _errors.js and js/track.js's own
       test, which stops most of them before they send. */
    const h = event.headers || {};
    if (/bot|crawl|spider|slurp|headless|lighthouse/i.test(String(h["user-agent"] || h["User-Agent"] || ""))) return ok;

    /* A size limit before anything is parsed (2 Oct 2026), as site-errors.js
       and ff-runs.js have. Twenty events of a forty-character name and an
       eighty-character label is under 4KB; anything near the platform's 6MB
       ceiling was parsed whole just to be cut to twenty and thrown away. */
    const raw = event.body || "";
    if (raw.length > MAX_BODY) return ok;

    let body;
    try {
        body = JSON.parse(raw || "{}");
    } catch (e) {
        return ok;                 // malformed telemetry is not worth an error
    }

    // "null" parses too, and reading .events off it threw out of the handler.
    if (!body || typeof body !== "object") return ok;
    const events = Array.isArray(body.events) ? body.events.slice(0, MAX_EVENTS_PER_BATCH) : [];
    if (!events.length) return ok;

    const session = clean(body.session, 24);
    const now = Date.now();

    const rows = events.map(e => {
        const name = clean(e && e.name, MAX_NAME);
        // Only names the site sends — see EVENT_NAMES.
        if (!name || !EVENT_NAMES.has(name)) return null;
        /* The Warren is never a site visit (26 Oct 2026, the bug scan). Its
           page (data-page "admin", warren.html) loads no js/track.js, and
           js/track.js stops at once on that page anyway, so none is sent
           today; this keeps it so here, at the one door every figure on the
           Activity page comes through, whatever a page or an old cached
           script might send. (The Activity page's Admins tab reads the
           audit log, not these rows.) */
        if (name === "page" && clean(e.label, MAX_LABEL) === "admin") return null;
        /* The client's clock is not trusted to set the retention window — a
           wrong one could park a row outside the TTL forever — so the time is
           taken here, and the client's own stamp is used only to keep a
           batch's events in the order they happened. */
        const offset = typeof e.at === "number" && e.at > 0 ? Math.min(0, e.at - now) : 0;
        return {
            at: new Date(now + Math.max(offset, -60 * 60 * 1000)),
            name,
            label: clean(e && e.label, MAX_LABEL),
            session,
        };
    }).filter(Boolean);

    if (!rows.length) return ok;

    try {
        const db = await getDb();
        await ensureIndexes(db);
        /* The owner's own clicks are not the site's figures (30 Nov 2026,
           his): signed in as his Discord-linked ChrisYepYep account, the
           batch is dropped. By account only since 1 Dec, no network; see
           _not-tracked.js. */
        if (await require("./_not-tracked").isNotTracked(db, event)) return ok;
        // Per address first, so a sender already over its own cap does not
        // also spend the global allowance everybody else shares.
        if (await overLimit(db, event)) return ok;
        if (await overGlobal(db, rows.length)) return ok;
        await db.collection(COLLECTION).insertMany(rows, { ordered: false });
    } catch (e) {
        // Never tell an anonymous caller anything, and never fail a beacon.
    }
    return ok;
};

module.exports.COLLECTION = COLLECTION;
module.exports.KEEP_DAYS = KEEP_DAYS;

/* Failures reported to /warren's Errors tab (28 Sept 2026): see
   withErrorReporting in _errors.js. Last, so it wraps the handler as finally
   defined above; what the handler answers is unchanged. */
exports.handler = require("./_errors").withErrorReporting("track", exports.handler);
