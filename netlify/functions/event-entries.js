/* /.netlify/functions/event-entries — Event Submission, from the console's
   Contact page (30 Sept 2026, the owner's request).

   An ENTRY is one visitor's go at an event: the Habbo Origins name they
   entered under and one picture (a screenshot of the finished maze, the
   room they built, whatever the event asked for). Nothing about it is
   public, but for one thing: a saved draw put in an article shows the
   approved entrants' Habbo names on its wheel (3 Nov 2026; the privacy
   policy says so). The row lives in `event_entries`, and the picture in the image
   store under entries/, which image.js serves only to somebody signed in to
   /warren — exactly the quarantine Missing Pieces' tips/ has.

   WHICH EVENT an entry is for is decided HERE, not by the form. The owner
   picks it in the Warren's Event Entries panel (PUT ?action=open), and the
   console only asks which one it is so it can say "Entering: Vermin's
   Vault". Left on Automatic, it is the one event whose dates say it is
   running right now — and none when there is no such event, or more than
   one (the launch evening has three at once), rather than a guess. An entry
   made with no event is still kept, with event null, for the owner to read.
   Deciding it server-side means a form left open over a change of event,
   or a hand-made request, cannot file an entry under an event of its
   choosing.

   ---------------------------------------------------------------- PUBLIC

   GET  ?action=open
        { event: { id, title } | null, closed, message? } — what the form
        shows. `closed` is true while the Warren has entries set to Closed,
        or a picked event isn't running (before its start or after its end,
        2 Oct 2026), with `message` saying which; the POST then answers 403
        { error: message, closed: true }. Two entries an event at most per
        entrant (EVENT_ENTRIES); a third is 429 { error, eventFull: true }.

   POST { habboName, dataUrl, website, clientRef }
        The entry. `habboName` is required, 60 characters at most, as on
        the contact form. `dataUrl` is the picture as a data: URL, PNG or
        JPG by its first bytes (not by what the URL claims), 4MB at
        most — the form shrinks a bigger one before it sends. One request,
        not an upload and then an entry as Add Maze Info does: there is only
        ever one picture, and 4MB of it fits a function's 6MB body.
        Read through and cleaned of its notes (Exif, GPS) as a submission's
        pictures are (_strip-image.js, 16 Dec 2026); one that doesn't read
        is refused. `small` (16 Dec 2026, optional): the page's own little
        copy for the Warren's list, made as js/console-album.js makes a
        submission's, 120KB at most; kept beside the picture as
        image.smallKey, and left out (not refused) if it isn't a fair one.
        `website` is the honeypot. `clientRef` makes a retry the same entry
        (see handlePost). Signed in or not — a signed-in entrant's Discord
        account is recorded from the session, never from the body.

   ALBUMS (11 Dec 2026, the owner's): an event the Warren sets to take them is
   entered with many pictures instead, sent through event-albums.js,
   and the POST here answers 409 { album: true }. ?action=open says so too:
   `album` is how many pictures there may be, 0 for an ordinary entry. The
   rows are the same; see _albums.js.

   ----------------------------------------------------------------- ADMIN

   GET  ?status=new|reviewed|winner|rejected|all&event=<id>|none&page=N&find=<name>
        Any Warren account. Newest first by when Send was pressed (sentAt;
        &sort=old the other way), PAGE_SIZE a page, with counts by
        status (the nav badge is `counts.new`). Only the site roles are sent
        where an entry came from (its address and Discord id), as with the
        contact messages and Missing Pieces leads.
        &keep=<id>: that entry too, as `kept`, when this page of the list
        hasn't got it (null: deleted). &results=1: the event's results with
        it, as `results` (null: not read). Always `pulse`, below.
   GET  ?action=pulse                              any Warren account
        Has anything arrived or changed? Asked every few seconds by an open
        Event Entries (26 Dec 2026): one read. See tallies.
   PUT  ?id=  { status?, note?, reason?, expect? }         canWrite
        expect (26 Dec 2026): { status?, note?, reason? }, what the page
        showed. If the entry no longer says so, nothing changes: 409 { error,
        conflict: true, entry }. See conflictOf.
        reason (16 Dec 2026): a rejected entry's comment, shown under the
        REJECTED pill on its submission link. Up to 200 characters; it goes
        when the entry stops being rejected.
   PUT  ?action=open  { mode: auto|none|event|closed, eventId }   canWrite
   PUT  ?action=album&event=<id>|none  { album: true|false, max? }  canWrite
        max (22 Dec 2026): the most pictures it may have, 2 to 100. Left
        out, it stays as it was (40 until one is set).
   PUT  ?action=times&event=<id>  { opensAt, closesAt }  canWrite (16 Dec
        2026): when an event's entries open and close, ISO times or "" for
        the event's own dates in the archive. See ENTRY TIMES below.
   DELETE ?id=                                    canWrite — the picture too.

   ------------------------------------------- THE PRIZE WHEEL (2 Nov 2026)

   GET  ?names=1&event=<id>|none                  Any Warren account.
        { entrants: [{ name, entryIds, won }], truncated, prize }: the
        event's approved and winning entries in ONE projected read, grouped
        by name (ignoring case), oldest first. `won` is true for an entrant
        with any winning entry for the event, so the wheel can leave them
        out. It replaced thirty-a-page reads of eight queries each. `prize`
        is the event's prize line ("" for none), read alongside.
   GET  ?action=draws&event=<id>|none             Any Warren account.
        { draws }: the event's draw log, newest first, DRAW_LIST at most,
        each without its `replay` (below), which only one draw is read with:
   GET  ?action=draw&id=<drawId>                  Any Warren account.
        { draw }: one draw, whole (2 Nov 2026: for an article's replay).
   PUT  ?action=spin&id=<drawId>  { eventId, slices: [{ name, entryIds }],
        leftOutWinners, leaveOutWinners?, prize, from }  canWrite (3 Nov
        2026; leaveOutWinners, 26 Dec 2026: refuse a slice that has won;
        putBack: [draw ids], the same day: refuse one voided "absent" since,
        but by those draws. A winner since rejected is always refused.
        `stale: true` on a refusal: read the wheel again): the draw, made
        HERE (handleSpin): the slices checked against the event's approved
        entries, the winner and the spin chosen with crypto.randomInt, the
        row logged once (the id is the wheel's, so a retry gets the same
        draw). { draw, plan: { win, from, where, turns, decel } }. The draw
        keeps `replay`, the wheel as it spun, so an article can replay it
        (js/article-wheel.js): { names, the display names in wheel order;
        colours, each slice's place in the palette; win, the winning slice;
        from, where, turns, decel, `where` inside the winning slice }.
   PUT  ?action=draw  Retired (3 Nov 2026): 410. It logged a draw the
        browser had made, winner and all.
   PUT  ?action=prize&event=<id>|none  { text }   canWrite: the prize line
        the wheel shows under the event's name (PRIZE_MAX, one line; empty
        takes it away). One row per event in event_entry_prizes.
   PUT  ?action=void-draw&id=<drawId>  { reason: respin|absent }  canWrite
   GET  ?action=results&event=<id>|none            Any Warren account.
        { places, wheelWinners, wheelLabel, placed: [{ place, name, entryId }],
        wheelSaved }: the event's results so far (16 Dec 2026, below).
   PUT  ?action=results&event=<id>|none  { places, wheelWinners, wheelLabel }
        canWrite: how many top places the event has, how many winners the
        wheel picks, and what a wheel winner's link says ("EC TOP 20").
   PUT  ?id=  { place: n|null, expect? }          canWrite: 1st, 2nd... for
        an approved entry (expect here: the id of the entry the page showed
        in that place, or null); that place is taken off any other entry of the
        event. Placed entrants are left off the wheel, and once wheelWinners
        draws are saved the wheel draws no more.
   PUT  ?action=winner&draw=<drawId>  { eventId }                 canWrite
        Marks EVERY approved entry the draw's winner has for the event a
        winner (the draw's own ids, and their name however it was written),
        and the draw saved. Since 3 Nov 2026 only by a logged draw that is
        this event's and not set aside; ids the page sends are not used.

   Every write passes canWrite, which is where the admin action log is
   written (see _audit.js); the id rides in the query string so the log
   says which entry. */
const crypto = require("crypto");
const { isHidden, NOT_HIDDEN } = require("./_hidden");
const { getDb, ensureUniqueIndex, ensureIndex } = require("./_db");
const { hasAccount, canWrite, refuseWrite, roleOf, WRITE_SCOPES, usernameFromToken, UNAUTHORIZED, AUTH_UNAVAILABLE, isAuthUnavailable, hasLiveSession } = require("./_auth");
const { playerFrom } = require("./_player");
const { clientIp, clientNet, forgetOldAddresses } = require("./_net");
const { writeRefusal } = require("./_bans");
const { SECURITY_HEADERS } = require("./_headers");
const { imagesStore } = require("./_images");
const { strip } = require("./_strip-image");
const { notifyPlayers } = require("./notifications");
const Albums = require("./_albums");
const { spanOf } = Albums;

const json = (statusCode, data) => ({
    statusCode,
    headers: { ...SECURITY_HEADERS, "Cache-Control": "no-store" },
    body: JSON.stringify(data)
});

// Anything off the wire is text or it is nothing — see contact.js.
const text = (v) => (typeof v === "string" ? v : "");
// A one-line field, as one line — see the POST's habboName.
const oneLine = (s) => s.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
/* NAMES AS HABBO WRITES THEM (3 Nov 2026, the bug scan). A Habbo name is
   printable ASCII with no spaces; an entry's is held to that, so invisible
   characters (a zero-width space, a soft hyphen, a direction mark) or
   letters from another alphabet can't make one person several entrants
   that all look the same in the Warren and on the wheel. Names are matched
   by nameFold: compatibility forms folded, anything invisible taken out,
   case ignored, so rows saved before this group with their owner too. */
const HABBO_NAME_OK = /^[\x21-\x7e]+$/;
const nameFold = (s) => oneLine(String(s || "").normalize("NFKC"))
    .replace(/[\p{Cf}\p{M}\p{Co}\p{Cs}\s]/gu, "").toLowerCase();

const COLLECTION = "event_entries";
const CONFIG = "event_entries_config";
const QUOTAS = "event_entry_quotas";
// The Prize Wheel's draw log (2 Nov 2026): every draw, saved or not.
const DRAWS = "event_entry_draws";
// ...and each event's prize line (2 Nov 2026, the owner's), _id the event id or "none".
const PRIZES = "event_entry_prizes";
const PRIZE_MAX = 80;
/* RESULTS (16 Dec 2026, the owner's): the same row holds how many top places
   the event has (3 unless changed), how many winners the wheel picks (0: not
   set, no limit) and the line a wheel winner's submission link shows. */
const PLACES_DEFAULT = 3;
const PLACES_MAX = 50;
const WHEEL_WINNERS_MAX = 1000;
const LABEL_MAX = 30;
// The private folder image.js guards — keep the two in step.
const KEY_PREFIX = "entries/";

const HABBO_NAME_MAX = 60;          // the contact form's username rule
const NOTE_MAX = 500;
const REASON_MAX = 200;
const IMAGE_MAX_BYTES = 4 * 1024 * 1024;
/* The whole request, read before it is parsed. A 4MB picture is 5.6MB as
   base64; anything much past that is not a form this site sent. */
const BODY_MAX_CHARS = Math.floor(5.75 * 1024 * 1024);
const PAGE_SIZE = 30;

const STATUSES = ["new", "reviewed", "winner", "rejected"];

/* The wheel's limits (2 Nov 2026). An entrant has two entries an event at
   most (EVENT_ENTRIES), so ten ids is room to spare; the names read stops
   at NAMES_MAX rows and says so. */
const NAMES_MAX = 5000;
const DRAW_LIST = 200;
const DRAWS_PER_EVENT = 2000;
/* Not ten any more (30 Nov 2026, the bug scan): the names read gathers every
   approved entry under one Habbo name (signed-out entries, and entries from
   several accounts naming the same Habbo, all count), so a name could carry
   eleven or more and every spin failed with "Invalid entry ids". A slice may
   carry as many as the names read can hand out, and the whole wheel no more
   than that between them (spin, below). */
const ENTRY_IDS_MAX = NAMES_MAX;
const DRAW_REASONS = ["respin", "absent"];
/* A draw's replay (2 Nov 2026): kept for no more slices than this
   (js/wheel-draw.js's SNAP_MAX). The wheel's own limit since 16 Dec 2026
   (the stress test): at 400, a draw of 658 entrants kept none, and an
   article's "Watch the draw" showed a rebuilt wheel with other names. Past
   about 400 the drawer leaves the names off; the slices are still the ones
   that spun. */
const REPLAY_MAX = 2000;
const DRAW_ID = /^[A-Za-z0-9-]{8,64}$/;
const ENTRY_ID = /^[A-Za-z0-9_-]{1,64}$/;

/* Throttles. An entry is one picture, so the caps are tighter than a lead's:
   a few in ten minutes (a wrong picture sent, then the right one), a day's
   worth per player — or per network for a signed-out entrant (1 Oct 2026;
   see the POST) — and a ceiling across everybody an hour, which
   is what holds when many addresses arrive at once. Bytes are capped per day
   too, per sender and for the whole site, on the same one-round-trip counter
   dead-end-leads.js keeps for its uploads. Raised (30 Sept 2026, the
   owner's): 5 in ten minutes a network, 600 an hour for the site — a
   launch-night event can have a room full of entrants on one address.
   2,000 an hour (16 Dec 2026, the stress test): with ~570 entries in an hour
   (500 submissions and their corrections) only 31 of the next 100 got in. */
const WINDOW_MS = 10 * 60 * 1000;
const WINDOW_LIMIT = 5;
const DAY_MS = 24 * 60 * 60 * 1000;
const DAY_LIMIT = 10;
const GLOBAL_PER_HOUR = 2000;
/* Per network over ALL its entries, signed in or not (1 Oct 2026, the
   owner's numbers), so a farm of alt Discord accounts on one address doesn't
   fit. 5 in ten minutes since 26 Dec 2026, the owner's: it was 15. A house or
   a school can reach that honestly, so the refusal says what is counted and
   how long to wait, and a submission refused at its last step keeps its
   pictures and its Send time (event-albums.js finish). */
const NET_WINDOW_LIMIT = 5;
const NET_DAY_LIMIT = 40;
const SENDER_BYTES_PER_DAY = 40 * 1024 * 1024;
// 2GB (16 Dec 2026, the stress test): 400MB was 100-400 screenshots for the whole site.
const GLOBAL_BYTES_PER_DAY = 2 * 1024 * 1024 * 1024;
/* A sender's own day of bytes used up. It was capsFor's TOO_MANY_TODAY, which
   handlePost can't see (16 Dec 2026, the bug scan: the refusal threw, and
   the entrant got "Something went wrong"). */
const SENDER_FULL_TODAY = "That's as many entries as can be sent today. Try again tomorrow.";
// How long the edge may keep the "open" answer, at most (see the handler).
const OPEN_EDGE_S = 5;
// Entries one entrant may make for one event: theirs, and a correction.
const EVENT_ENTRIES = 2;
/* Signed-out entries one network may make for one event (scan 18 Nov
   evening). They are counted by Habbo name, so one person could send ten a
   day for one event by typing a new name each time. Four: a household or a
   school's shared address with two entrants still has room for both. */
const NET_EVENT_ENTRIES = 4;

// How long an event with no usable end date runs — js/event-status.js's rule.
const DEFAULT_EVENT_MS = 3 * 60 * 60 * 1000;

/* By their first bytes. PNG and JPG ONLY (30 Sept 2026, the owner's): an
   entry is a screenshot, and those are the two a screenshot comes as — a
   GIF or a WebP is refused, whatever it is labelled. */
const SIGNATURES = [
    { mime: "image/png",  ext: "png",  test: (b) => b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 },
    { mime: "image/jpeg", ext: "jpg",  test: (b) => b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff }
];
const sniff = (buffer) => SIGNATURES.find(s => s.test(buffer)) || null;

/* A single entry's small copy (16 Dec 2026): { bytes, kind }, or null for
   none or one that isn't a fair picture. Held to a submission's rules
   (event-albums.js SMALL_MAX) and cleaned the same way. */
const SMALL_MAX = 120 * 1024;
function smallCopy(dataUrl) {
    const m = /^data:[^;,]+;base64,([A-Za-z0-9+/=]*)$/.exec(text(dataUrl));
    if (!m) return null;
    const raw = Buffer.from(m[1], "base64");
    if (!raw.length || raw.length > SMALL_MAX) return null;
    const kind = sniff(raw);
    const bytes = kind ? strip(raw, kind.mime) : null;
    return bytes ? { bytes, kind } : null;
}

// A quiet success for the honeypot, as contact.js gives one.
const decoy = () => json(201, { id: crypto.randomUUID(), status: "new", event: null });

/* The request came from this site — player-nick.js's check. A browser always
   sends Origin on a POST; one naming another site is refused. */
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

/* Once per warm instance, each build on its own and never allowed to fail a
   request — see buildIndexes in dead-end-leads.js for why. */
let indexing = null;
function ensureIndexes(db) {
    if (!indexing) indexing = indexesOnce(db, "entries", buildIndexes).catch(() => {});
    return indexing;
}
/* CHECKED ONCE A DAY, NOT ONCE AN INSTANCE (26 Dec 2026, the opening rush):
   the free database allows 100 calls a second, and every new instance spent
   thirteen on indexes that were there. One read of a marker row now says
   whether they have been checked in the last day. `build` answers true only
   when every one that keeps an id unique is in place; anything else, and the
   next instance checks again. */
const INDEX_VERSION = "2026-12-26";
async function indexesOnce(db, name, build) {
    const markers = db.collection(CONFIG), _id = `indexes:${name}`;
    const seen = await markers.findOne({ _id }).catch(() => null);
    const age = seen && seen.v === INDEX_VERSION ? Date.now() - new Date(seen.at).getTime() : NaN;
    if (age >= 0 && age < DAY_MS) return;
    if (await build(db)) await markers.updateOne({ _id }, { $set: { v: INDEX_VERSION, at: new Date() } }, { upsert: true }).catch(() => {});
}
async function buildIndexes(db) {
    const col = db.collection(COLLECTION);
    let all = true;
    const attempt = async (what, build) => {
        try { await build(); } catch (e) { all = false; console.error(`event-entries: ${what} index unavailable`, e); }
    };
    await attempt("id", () => ensureUniqueIndex(col, "id"));
    await ensureIndex(col, { createdAt: -1 });
    await ensureIndex(col, { status: 1, createdAt: -1 });
    await ensureIndex(col, { eventId: 1, createdAt: -1 });
    await ensureIndex(col, { net: 1, createdAt: -1 });
    await ensureIndex(col, { "from.id": 1, createdAt: -1 });
    // The wheel's draw log (2 Nov 2026).
    await attempt("draw id", () => ensureUniqueIndex(db.collection(DRAWS), "id"));
    await ensureIndex(db.collection(DRAWS), { eventId: 1, drawnAt: -1 });
    // The byte-quota day counters sweep themselves after two days.
    await attempt("quota TTL", () => db.collection(QUOTAS).createIndex({ at: 1 }, { expireAfterSeconds: 2 * 24 * 60 * 60 }));
    // One entry per (sender, clientRef); partial, as the leads' is.
    await attempt("clientRef", () => col.createIndex({ sender: 1, clientRef: 1 }, {
        unique: true,
        partialFilterExpression: { clientRef: { $type: "string" } }
    }));
    return all;
}

/* Thirty days on, an entry loses the address it came from (and `sender`,
   which holds it for an anonymous entrant) — the privacy policy's promise,
   kept the way contact.js and dead-end-leads.js keep it. The picture, the
   Habbo name and a signed-in entrant's Discord account stay until deleted. */
function forgetOldSenders(db) {
    return forgetOldAddresses(db.collection(COLLECTION), {
        extra: {
            filter: { $or: [
                { sender: { $regex: "^ip:" } },
                { sender: { $exists: false }, clientRef: { $exists: true } }
            ] },
            unset: { sender: "", clientRef: "" }
        }
    });
}

/* ---- WHICH EVENT ---- */

// js/event-status.js's "live", on the stored strings.
function isLive(ev, now) {
    const start = ev && ev.date ? Date.parse(ev.date) : NaN;
    if (!Number.isFinite(start)) return false;
    let end = ev.endDate ? Date.parse(ev.endDate) : NaN;
    if (!Number.isFinite(end) || end <= start) end = start + DEFAULT_EVENT_MS;   // as js/event-status.js
    return start <= now && now < end;
}

/* Modes: auto, none (kept, filed under no event), event (one picked), and
   closed (30 Sept 2026, the owner's): no entries at all — the POST is
   refused and the console's form says so before anybody fills it in. */
const MODES = ["auto", "none", "event", "closed"];
const CLOSED = "Entries are closed just now.";
// An entry the database or the picture store could not take (see the POST).
const UNSAVED = "Your entry couldn't be saved just now. Try again in a minute.";
// Past this a send has either stored its picture or stopped: a function's limit.
const UPLOAD_GRACE_MS = 30 * 1000;
// How long the same entry sent twice at once waits for the other one's picture.
const DUPLICATE_WAIT_MS = 5 * 1000;

/* True or false, or null when the store cannot say. A row from before entries
   had pictures, or with no key, is not a dead picture. */
async function pictureIsThere(row) {
    if (!row.image || !row.image.key) return true;
    try {
        return Boolean(await imagesStore().getMetadata(row.image.key));
    } catch (e) {
        console.error("event-entries: picture store failed", e && e.message);
        return null;
    }
}

const readConfig = async db => configOf(await db.collection(CONFIG).findOne({ _id: "open" }));
function configOf(row) {
    const mode = row && (row.mode === "none" || row.mode === "event" || row.mode === "closed") ? row.mode : "auto";
    return { mode, eventId: mode === "event" && typeof row.eventId === "string" ? row.eventId : null };
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
// "19:05 UTC on 3 Oct 2026", the site's UTC wording.
function utcWhen(ms) {
    const d = new Date(ms);
    const hm = `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
    return `${hm} UTC on ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/* The event an entry made now belongs to: { id, title } or null.

   A PICKED event takes entries only while it runs (2 Oct 2026, the
   owner's): from its start to its end, as its dates in the archive say,
   so a launch-day pick of Vermin's Vault opens at 19:05 by itself and
   shuts when the event does. Outside that it comes back with `shut` —
   "before" or "after" — and the times, and nothing is taken (see
   entryState). An event with no start date stays open while it's picked. */
/* ENTRY TIMES (16 Dec 2026, the owner's): an event's entries can open and
   close at times set in the Warren, for an event whose dates aren't in the
   archive yet (or whose entries run to other times). Kept on its
   event_entry_prizes row as entryOpens / entryCloses; either may be unset,
   and an unset one falls back to the event's own date. They count when the
   event is picked under "Entries go to", and on Automatic an event whose
   own opening time has come (and closing not) is the one entries go to. */
async function entryTimes(db) {
    const rows = await db.collection(PRIZES).find({ $or: [{ entryOpens: { $exists: true } }, { entryCloses: { $exists: true } }] },
        { projection: { _id: 1, entryOpens: 1, entryCloses: 1 } }).limit(500).toArray();
    const out = {};
    rows.forEach(r => {
        const o = r.entryOpens ? Date.parse(r.entryOpens) : NaN;
        const c = r.entryCloses ? Date.parse(r.entryCloses) : NaN;
        if (Number.isFinite(o) || Number.isFinite(c)) out[r._id] = { opensAt: Number.isFinite(o) ? new Date(o).toISOString() : null, closesAt: Number.isFinite(c) ? new Date(c).toISOString() : null };
    });
    return out;
}
// An event's entry window: its own times over its archive dates. { start, end }, either may be NaN.
function windowOf(ev, times) {
    const own = times[ev.id] || {};
    const span = spanOf(ev);
    const start = own.opensAt ? Date.parse(own.opensAt) : span ? span.start : NaN;
    const end = own.closesAt ? Date.parse(own.closesAt) : span ? span.end : NaN;
    return { start, end };
}

/* `known`: the config and entry times when the caller has read them already
   (16 Dec 2026, the bug scan: one entry's send read the config three times
   and the times twice). `known.at`: the moment to answer for, when that isn't
   now (26 Dec 2026): a send is judged by when it arrived, not by when a slow
   database answered. */
async function currentEvent(db, known) {
    const config = known && known.config ? known.config : await readConfig(db);
    if (config.mode === "none" || config.mode === "closed") return null;
    const events = db.collection("events");
    // Never a hidden one (_hidden.js): it would be named on the form.
    const shape = { projection: { _id: 0, id: 1, title: 1, date: 1, endDate: 1, hidden: 1 } };
    const times = known && known.times ? known.times : await entryTimes(db);
    const now = known && known.at ? known.at : Date.now();
    if (config.mode === "event") {
        const ev = config.eventId ? await events.findOne({ id: config.eventId }, shape) : null;
        // Chosen, then deleted: nothing, rather than an id nobody can read.
        if (!ev) return null;
        const out = { id: ev.id, title: ev.title || ev.id };
        /* Hidden: entries are closed until it is shown again, not open under no
           event (19 Dec 2026, the bug scan). Named to the Warren only: see entryState. */
        if (isHidden(ev)) return { ...out, shut: "hidden" };
        const { start, end } = windowOf(ev, times);
        // Times set in the Warren aren't public (16 Dec 2026): the form doesn't say them.
        if (times[ev.id]) out.quiet = true;
        if (Number.isFinite(start)) out.opensAt = new Date(start).toISOString();
        if (Number.isFinite(end)) out.closesAt = new Date(end).toISOString();
        if (Number.isFinite(start) && now < start) out.shut = "before";
        else if (Number.isFinite(end) && now >= end) out.shut = "after";
        return out;
    }
    /* Automatic, an event's own times first (16 Dec 2026): one whose set
       opening time has come and closing time hasn't. Of several, the one
       that opened last. */
    {
        const ids = Object.keys(times).filter(id => times[id].opensAt);
        const evs = ids.length ? await events.find({ id: { $in: ids }, ...NOT_HIDDEN }, shape).toArray() : [];
        const openNow = evs.map(ev => ({ ev, w: windowOf(ev, times) }))
            .filter(x => x.w.start <= now && !(Number.isFinite(x.w.end) && now >= x.w.end))
            .sort((a, b) => b.w.start - a.w.start);
        if (openNow.length) {
            const { ev, w } = openNow[0];
            return { id: ev.id, title: ev.title || ev.id, quiet: true, ...(Number.isFinite(w.end) ? { closesAt: new Date(w.end).toISOString() } : {}) };
        }
    }
    /* Automatic: the live event. Two at once (26 Oct 2026) — a long one
       like Vermin's Vault (3 Oct to 1 Nov) overlaps every short one, and
       "only when exactly one is live" filed those hours under no event —
       goes to the SHORTEST, the one an entry made now is most likely for;
       of two as long, the one that started most recently. */
    /* An event's own times count here too (16 Dec 2026, the bug scan): one
       with an opening time set was decided above (open, or not yet), and was
       taken here by its archive dates all the same, before its set time; one
       with only a closing time set kept taking entries past it. */
    const live = (await recentEvents(db, known, now)).filter(ev => {
        if (!ev || !ev.id) return false;
        const own = times[ev.id];
        if (!own) return isLive(ev, now);
        if (own.opensAt) return false;
        const w = windowOf(ev, times);
        return Number.isFinite(w.start) && w.start <= now && Number.isFinite(w.end) && now < w.end;
    });
    if (!live.length) return null;
    const ranked = live.map(ev => ({ ev, span: spanOf(ev) })).sort((a, b) => {
        const la = a.span ? a.span.end - a.span.start : Infinity;
        const lb = b.span ? b.span.end - b.span.start : Infinity;
        if (la !== lb) return la - lb;
        return (b.span ? b.span.start : -Infinity) - (a.span ? a.span.start : -Infinity);
    });
    const pick = ranked[0].ev;
    if (times[pick.id]) {
        const w = windowOf(pick, times);
        return { id: pick.id, title: pick.title || pick.id, quiet: true, ...(Number.isFinite(w.end) ? { closesAt: new Date(w.end).toISOString() } : {}) };
    }
    /* Its archive end too (18 Dec 2026, the bug scan): a form left open past
       it still named the event. Archive dates are public, so not `quiet`. */
    const span = spanOf(pick);
    return { id: pick.id, title: pick.title || pick.id, ...(span ? { closesAt: new Date(span.end).toISOString() } : {}) };
}

/* The events that could be running now, not the whole archive (16 Dec 2026,
   the bug scan: every send read every event). Dates are stored as text, an
   instant with its zone ("…T19:05:00Z", or "+01:00"), so they are compared as
   text with two days to spare: a zone moves the text by fourteen hours at
   most. An event live now ends after now, or (with no usable end) started in
   the last three hours, so one of its two dates is within the two days.
   Anything that isn't such text (a date stored as a date, an old wording)
   is read too, and judged by isLive as before. */
const RECENT_MAX = 1000;
function recentFilter(now) {
    const since = new Date(now - 2 * DAY_MS).toISOString();
    return { ...NOT_HIDDEN, $or: [
        { endDate: { $gte: since } },
        { date: { $gte: since } },
        { date: { $type: "date" } },
        { endDate: { $type: "date" } }
    ] };
}

// Read once for a request that shares `known` (see currentEvent).
function recentEvents(db, known, now) {
    const read = () => db.collection("events").find(recentFilter(now), { projection: { _id: 0, id: 1, title: 1, date: 1, endDate: 1 } }).limit(RECENT_MAX).toArray();
    if (!known) return read();
    if (!known.recent) known.recent = read();
    return known.recent;
}

/* Whether an entry can be made now, under which event, and how many
   pictures an album of it may have (0: it takes one picture, not an album):
   { ev, album, closed, message }. Closed by the Warren, or a
   picked event that hasn't started or has ended (see currentEvent), whose
   words say which. */
async function entryState(db, at) {
    // The setting and the albums' numbers in one read, not three (26 Dec 2026, the opening rush).
    const [rows, times] = await Promise.all([db.collection(CONFIG).find(Albums.configFilter(["open"])).limit(1000).toArray(), entryTimes(db)]);
    const config = configOf(rows.find(r => r._id === "open"));
    if (config.mode === "closed") return { ev: null, album: 0, closed: true, message: CLOSED };
    const known = { config, times, at };
    const ev = await currentEvent(db, known);
    /* The picked event has been deleted: closed, as for a hidden one (26 Dec
       2026, the bug scan). It was open, filing entries under no event. */
    if (!ev && config.mode === "event") return { ev: null, album: 0, closed: true, message: CLOSED };
    if (ev && ev.shut === "hidden") return { ev: null, album: 0, closed: true, message: CLOSED };
    const album = Albums.takenBy(rows, ev);
    if (ev && ev.shut === "before") {
        return { ev, album, closed: true, message: ev.quiet ? `Entries for ${ev.title} aren't open yet.` : `Entries for ${ev.title} open at ${utcWhen(Date.parse(ev.opensAt))}.` };
    }
    if (ev && ev.shut === "after") return { ev, album, closed: true, message: `Entries for ${ev.title} have closed.` };
    return { ev, album, closed: false, message: "", next: await nextOpening(db, known) };
}
/* On Automatic, the next opening to come (16 Dec 2026), so a form left open
   asks again then: { at (ms), quiet }, or null when there is none. The start
   dates of events to come count too (18 Dec 2026, the bug scan), unless an
   event has an opening time of its own; those are in the archive for anyone
   to see, so only a time set in the Warren is `quiet`. */
async function nextOpening(db, known) {
    if (known.config.mode !== "auto") return null;
    const times = known.times;
    const now = Date.now();
    const set = Object.values(times).map(t => ({ at: t.opensAt ? Date.parse(t.opensAt) : NaN, quiet: true }));
    const dated = (await recentEvents(db, known, now))
        .filter(ev => ev && ev.id && !(times[ev.id] && times[ev.id].opensAt))
        .map(ev => ({ w: windowOf(ev, times) }))
        // One that closes before it starts (its own closing time) never opens.
        .filter(x => !(Number.isFinite(x.w.end) && x.w.end <= x.w.start))
        .map(x => ({ at: x.w.start, quiet: false }));
    return set.concat(dated).filter(x => Number.isFinite(x.at) && x.at > now)
        .sort((a, b) => a.at - b.at || Number(b.quiet) - Number(a.quiet))[0] || null;
}

/* Sets (or clears, "") an event's own entry times. */
async function handleTimes(event, db, q) {
    const eventId = wheelEvent(q.event);
    if (!eventId) return json(400, { error: "Which event?" });
    const body = bodyOf(event);
    if (!body) return json(400, { error: "Invalid request body" });
    const read = v => {
        if (v === undefined || v === null || v === "") return null;
        const t = typeof v === "string" && v.length <= 40 ? Date.parse(v) : NaN;
        return Number.isFinite(t) ? new Date(t) : undefined;
    };
    const opens = read(body.opensAt), closes = read(body.closesAt);
    if (opens === undefined || closes === undefined) return json(400, { error: "That isn't a time the server can read." });
    if (opens && closes && closes <= opens) return json(400, { error: "Entries have to close after they open." });
    if (!(await db.collection("events").findOne({ id: eventId }, { projection: { _id: 0, id: 1 } }))) {
        return json(404, { error: "That event is not in the archive" });
    }
    const set = { timesBy: usernameFromToken(event), timesAt: new Date() };
    const unset = {};
    if (opens) set.entryOpens = opens; else unset.entryOpens = "";
    if (closes) set.entryCloses = closes; else unset.entryCloses = "";
    await db.collection(PRIZES).updateOne({ _id: eventId }, { $set: set, ...(Object.keys(unset).length ? { $unset: unset } : {}) }, { upsert: true });
    return json(200, { entryTimes: await entryTimes(db), config: await readConfig(db), open: await currentEvent(db) });
}

/* ---- the byte quota ---- */

/* `limits`: an album's own ({ sender, site, kind }; event-albums.js), counted
   apart from single pictures'. player-forget.js deletes both kinds. */
async function withinByteQuota(db, senderKey, bytes, limits = { sender: SENDER_BYTES_PER_DAY, site: GLOBAL_BYTES_PER_DAY, kind: "s" }) {
    const col = db.collection(QUOTAS);
    const day = new Date(Math.floor(Date.now() / DAY_MS) * DAY_MS);
    const stamp = day.toISOString().slice(0, 10);
    const add = (id, n) => col.findOneAndUpdate(
        { _id: id },
        { $inc: { bytes: n }, $setOnInsert: { at: day } },
        { upsert: true, returnDocument: "after" }
    ).then(doc => {
        const row = doc && doc.value !== undefined ? doc.value : doc;
        return (row && row.bytes) || 0;
    });
    // Two first bumps of a day racing: the counter exists by now (_ratelimit.js).
    const bump = (id, n) => add(id, n).catch(e => { if (!e || e.code !== 11000) throw e; return add(id, n); });
    /* The sender as a one-way code, not the address itself: this counter
       outlives nothing (two days, see the TTL), but an address has no
       business in it at all. */
    const who = senderKey ? crypto.createHash("sha256").update(`event-entries:${senderKey}`).digest("hex").slice(0, 32) : "";
    const ids = [...(who ? [`${limits.kind}:${who}:${stamp}`] : []), `${limits.kind === "s" ? "" : limits.kind + "-"}all:${stamp}`];
    // One counted and the other failed: the one is put back, or the bytes stay spent (26 Dec 2026, the review).
    const counted = await Promise.allSettled(ids.map(id => bump(id, bytes)));
    const lost = counted.find(c => c.status === "rejected");
    if (lost) {
        await Promise.allSettled(ids.filter((id, i) => counted[i].status === "fulfilled").map(id => col.updateOne({ _id: id }, { $inc: { bytes: -bytes } })));
        throw lost.reason;
    }
    const totals = counted.map(c => c.value);
    const mine = senderKey ? totals[0] : 0;
    const everyone = totals[totals.length - 1];
    const refund = () => Promise.all(ids.map(id => col.updateOne({ _id: id }, { $inc: { bytes: -bytes } }))).catch(() => {});
    /* Within the quota, the answer is how to give the bytes back (30 Sept
       2026): a picture the store then failed to take was never kept, and
       used to go on counting against the sender's day all the same. */
    if (mine <= limits.sender && everyone <= limits.site) return refund;
    await refund();
    // Whose limit it was, so the words are right (scan 18 Nov evening).
    return { over: senderKey && mine > limits.sender ? "mine" : "site" };
}

// ------------------------------------------------------------------ POST

// { name } as it is kept, or { error } in words for the entrant.
function habboNameOf(raw) {
    /* One line (30 Sept 2026): a name is typed into a one-line box, and the
       Warren's "Usernames (.txt)" writes one name to a line for the draw —
       so a hand-made request with a line break in the name put a second,
       invented name on the list. Control characters and every run of
       whitespace (line and paragraph separators included) become a space. */
    const habboName = oneLine(text(raw));
    if (!habboName) return { error: "What's your Habbo name?" };
    if (habboName.length > HABBO_NAME_MAX) {
        return { error: `Username is too long. Please keep it to ${HABBO_NAME_MAX} characters or fewer.` };
    }
    if (!HABBO_NAME_OK.test(habboName)) {
        return { error: "That doesn't look like a Habbo name: no spaces, and only letters, numbers and marks like - = ? ! @ : . , in it. Check how yours is spelt." };
    }
    return { name: habboName };
}

/* WHO MAY SEND ONE MORE: the caps, for an ordinary entry and an album's
   (event-albums.js) alike. `before` is the refusal there would be now, or
   null; `after` is asked once the row is in, which is what holds when two
   arrive together, and marks a correction on the row (`entry` too). A
   refusal from `after` means the caller takes its row back. `keeps`: the
   caller holds on to what was sent, so a "wait" says so. */
function capsFor(db, { player, net, ev, habboName, keeps = false }) {
    const entries = db.collection(COLLECTION);
    /* Counted by account for a signed-in entrant, and by network for a
       signed-out one; a caller with neither (no address from Netlify) is
       held by the global cap alone.

       By account ALONE when signed in (1 Oct 2026). It used to be network OR
       account, so neither a new address nor a new account reset it — but
       then one household, LAN party or mobile address (CGNAT shares one
       IPv4 between strangers) shared ONE day's ten entries between everyone
       on it, and the eleventh was refused whoever sent it. A signed-out
       entrant is counted by network among the signed-out entries only, so
       a signed-in housemate's entries never use up theirs either. What
       holds a crowd of fresh Discord accounts is the network's own
       cap over everything it sends, signed in or not (1 Oct 2026), then the
       hourly site-wide cap and the byte quotas. */
    const since = (ms) => new Date(Date.now() - ms);
    const KEPT = keeps ? " Your pictures and the time you pressed Send are kept, so leave this page open and press Send again then." : "";
    /* The connection's ten minutes used up: what is counted, and how long until
       the oldest of them drops out (26 Dec 2026). `but`: the caller's own row. */
    const netWait = (theirs, but) => {
        const last = theirs.filter(r => r.id !== but).slice(-NET_WINDOW_LIMIT)[0];
        const mins = last ? Math.min(10, Math.max(1, Math.ceil((new Date(last.createdAt).getTime() + WINDOW_MS - Date.now()) / 60000))) : 1;
        return json(429, { error: `Only ${NET_WINDOW_LIMIT} entries can be sent from one internet connection in ten minutes, counting everyone who uses it. Try again in ${mins} minute${mins === 1 ? "" : "s"}.${KEPT}` });
    };
    const countAll = () => entries.countDocuments({ createdAt: { $gte: since(60 * 60 * 1000) } });
    const TOO_MANY = `That's a lot of entries at once. Give it ten minutes.${KEPT}`;
    const TOO_MANY_TODAY = "That's as many entries as can be sent today. Try again tomorrow.";
    const NET_TOO_MANY_TODAY = "That's as many entries as can be sent from this network today. Try again tomorrow.";
    const BUSY = `Lots of entries are arriving just now. Try again in a few minutes.${KEPT}`;
    /* TWO ENTRIES AN EVENT (2 Oct 2026, the owner's): the entry, and one more
       in case it needs correcting. Counted by account when signed in, and by
       Habbo name on the same network when not. The second is marked as the
       correction, for the Warren. Counted before the insert for the words
       and again after it, like the caps above, so two tabs sending at once
       can't make it three. */
    const nameKey = nameFold(habboName);
    /* Signed in, what they sent signed out counts too: the same name from the
       same network (18 Dec 2026, the bug scan). Signing in half way gave two
       more entries, and nothing tied the four together. */
    const mineForEvent = ev ? (!player ? { eventId: ev.id, from: null, net, nameKey }
        : net ? { eventId: ev.id, $or: [{ "from.id": player.id }, { from: null, net, nameKey }] }
        : { eventId: ev.id, "from.id": player.id }) : null;
    const EVENT_FULL = ev ? `You've already sent two entries for ${ev.title}: your entry and its correction. That's as many as there can be.` : "";
    // See NET_EVENT_ENTRIES.
    const netForEvent = ev && !player && net ? { eventId: ev.id, from: null, net } : null;
    const NET_EVENT_FULL = ev ? `That's as many entries for ${ev.title} as can be sent from this network without signing in. Sign in to send yours.` : "";
    // A refusal in `after` that a short wait clears: `canWait` tells the caller so.
    const waits = answer => { caps.canWait = true; return answer; };
    /* ONE READ FOR ALL OF THEM (26 Dec 2026, the opening rush): each limit was
       a count of its own, seven before an entry and up to nine after it, on a
       database that allows 100 calls a second. These are the rows any of the
       limits could count, oldest first; each limit then takes its own from them. */
    const wanted = () => [
        ...(player ? [{ createdAt: { $gte: since(DAY_MS) }, "from.id": player.id }] : []),
        ...(net ? [{ createdAt: { $gte: since(DAY_MS) }, net }] : []),
        ...(mineForEvent ? [mineForEvent] : []),
        ...(netForEvent ? [netForEvent] : [])
    ];
    const read = async () => {
        const any = wanted();
        return any.length ? entries.find({ $or: any }, { projection: { _id: 0, id: 1, createdAt: 1, startedAt: 1, correction: 1, eventId: 1, net: 1, nameKey: 1, "from.id": 1 } })
            .sort({ createdAt: 1, id: 1 }).limit(ROWS_MAX).toArray() : [];
    };
    const onNet = r => !!net && r.net === net;
    // The same rules as wanted() and mineForEvent, on a row read.
    const isMine = r => (player ? !!r.from && r.from.id === player.id : onNet(r) && !r.from);
    const isMineForEvent = r => !!ev && r.eventId === ev.id && (player && r.from ? r.from.id === player.id
        : !r.from && r.nameKey === nameKey && (player ? onNet(r) : (r.net || null) === (net || null)));
    const within = (r, ms) => new Date(r.createdAt).getTime() >= Date.now() - ms;
    // In the order they are said. `wait`: a short wait clears it.
    const RULES = [
        // Signed out, theirs are the connection's: the third says so.
        ...(player ? [{ of: r => isMine(r) && within(r, WINDOW_MS), limit: WINDOW_LIMIT, wait: true, no: () => json(429, { error: TOO_MANY }) }] : []),
        { of: r => isMine(r) && within(r, DAY_MS), limit: DAY_LIMIT, no: () => json(429, { error: TOO_MANY_TODAY }) },
        { of: r => onNet(r) && within(r, WINDOW_MS), limit: NET_WINDOW_LIMIT, wait: true, no: netWait },
        { of: r => onNet(r) && within(r, DAY_MS), limit: NET_DAY_LIMIT, no: () => json(429, { error: NET_TOO_MANY_TODAY }) },
        ...(mineForEvent ? [{ of: isMineForEvent, limit: EVENT_ENTRIES, no: () => json(429, { error: EVENT_FULL, eventFull: true }) }] : []),
        ...(netForEvent ? [{ of: r => onNet(r) && !r.from && r.eventId === ev.id, limit: NET_EVENT_ENTRIES, no: () => json(429, { error: NET_EVENT_FULL, eventFull: true }) }] : [])
    ];
    const refuse = (rule, rows, but) => { const no = rule.no(rows.filter(rule.of), but); return rule.wait ? waits(no) : no; };
    const caps = {
        nameKey,
        canWait: false,
        async before() {
            // Cheap early refusals; the real checks follow the insert below.
            const [rows, all] = await Promise.all([read(), countAll()]);
            // This would be a correction: `start` tells the page, which asks first (26 Dec 2026, the owner's).
            caps.again = rows.some(isMineForEvent);
            const full = RULES.find(rule => rows.filter(rule.of).length >= rule.limit);
            if (full) return refuse(full, rows);
            return all >= GLOBAL_PER_HOUR ? waits(json(429, { error: BUSY })) : null;
        },
        async after(entry) {
            caps.canWait = false;
            /* By place, not by count (26 Dec 2026): with five, several finishing
               together on one connection all saw too many and were all refused.
               Every limit since that day's second scan: two at once for the last
               place of the day, or of a signed-out network's four, had neither kept. */
            const [{ rows, rule }, all] = await Promise.all([wanted().length ? keepsPlaces(read, entry.id, RULES) : { rows: [entry], rule: null }, countAll()]);
            if (rule) return refuse(rule, rows, entry.id);
            if (all > GLOBAL_PER_HOUR) return waits(json(429, { error: BUSY }));
            /* WHICH IS THE CORRECTION, decided now the row is in (scan 18 Nov
               evening). Two sends at the same moment both counted no entry
               before their insert, so neither was marked. Of this entrant's rows
               for the event, the earliest (by time, then id, the same order for
               every request) is the entry and any other the correction. */
            const marks = await caps.remark(rows.filter(isMineForEvent));
            if (marks.has(entry.id)) {
                if (marks.get(entry.id)) entry.correction = true; else delete entry.correction;
            }
            return null;
        },
        /* Every row of the entrant's for the event marked again: the earliest
           the entry, the rest corrections. Also called once a row is taken back
           (16 Dec 2026, the stress test): a refused third could leave both
           kept rows marked Correction. Answers id -> correction. `have`: the
           rows, when the caller has just read them.
           Whoever changes a mark looks again (26 Dec 2026, the second scan):
           with four sent at once, a mark worked out while a refused one was still
           there could land after the one that put it right, and both kept were
           Corrections. The last to change one now always sees how it ended. */
        async remark(have) {
            const out = new Map();
            if (!ev || !mineForEvent) return out;
            for (let go = 0; go < 6; go++) {
                const mineRows = (!go && have || await entries.find(mineForEvent, { projection: { _id: 0, id: 1, createdAt: 1, startedAt: 1, correction: 1 } })
                    .sort({ createdAt: 1, id: 1 }).limit(EVENT_ENTRIES + 4).toArray()).slice(0, EVENT_ENTRIES + 4).sort(bySent);
                let changed = false;
                out.clear();
                for (let i = 0; i < mineRows.length; i++) {
                    const r = mineRows[i], correction = i > 0;
                    out.set(r.id, correction);
                    if (correction !== (r.correction === true)) {
                        changed = true;
                        await entries.updateOne({ id: r.id }, correction ? { $set: { correction: true } } : { $unset: { correction: "" } });
                    }
                }
                if (!changed) break;
            }
            return out;
        }
    };
    return caps;
}

/* WHEN AN ENTRY WAS SENT (24 Dec 2026, the owner's: the fastest go by when
   Send was pressed): startedAt, this server's clock as a submission's Send
   came in (event-albums.js), else createdAt: an entry of one picture, or one
   from before there was a startedAt. The Warren's order, the wheel's and the
   correction go by it; the limits, clean-up and deletion by createdAt. The
   same rule is in handleList's $ifNull and js/admin-entries.js's sentAt. */
const sentAt = row => row.startedAt || row.createdAt;
const bySent = (a, b) => new Date(sentAt(a)) - new Date(sentAt(b)) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/* WHO KEEPS THEIR PLACE when one entrant sends several at once (16 Dec 2026,
   the stress test). Counting after the insert held the limit, but every row
   of a burst saw the others and was refused, so an entrant could keep only
   one of their two, or none. Now the earliest `limit` rows (by time, then
   id: the same order for every request) keep theirs: a row past them is
   refused at once, and a row within them waits for the rows after it to be
   taken back. It is still kept only once it has seen no more than `limit`
   rows after its own insert, which is what holds the limit; past the wait it
   is refused, as before.
   The later of those waiting gives up first (26 Dec 2026): rows whose insert
   was slow can land after later ones have been kept, and two of them waiting
   for each other were both refused with a place still free.
   Several limits at once (26 Dec 2026, the opening rush): `read` answers the
   rows, earliest first, and each of `rules` is { of(row), limit }. Answers
   { rows, rule }: the one it has no place in, or null when it keeps its place in
   all. A rule its own row isn't in (an old row, checked late) is not its concern;
   a row that is gone has no place. */
const PLACE_TRIES = 12;
const ROWS_MAX = 1000;
async function keepsPlaces(read, id, rules) {
    for (let go = 0; ; go++) {
        const rows = await read();
        if (!rows.some(r => r.id === id)) return { rows, rule: rules[0] };
        let waiting = false;
        for (const rule of rules) {
            const theirs = rows.filter(rule.of), rank = theirs.findIndex(r => r.id === id);
            if (rank < 0 || theirs.length <= rule.limit) continue;
            if (rank >= rule.limit || go >= PLACE_TRIES + 6 * Math.min(4, rule.limit - 1 - rank)) return { rows, rule };
            waiting = true;
        }
        if (!waiting) return { rows, rule: null };
        await new Promise(r => setTimeout(r, 40 + Math.floor(Math.random() * 60)));
    }
}

/* Who "the same sender" is, for clientRef and for the per-sender caps. */
const senderOf = (player, ip) => (player ? `p:${player.id}` : (ip ? `ip:${ip}` : null));
// The retry marker: up to 64 URL-safe characters.
const CLIENT_REF = /^[A-Za-z0-9_-]{1,64}$/;
// `correction` too (2 Oct 2026): a retried correction was answered as a first entry.
const earlierEntry = (db, sender, clientRef) => db.collection(COLLECTION).findOne({ sender, clientRef },
    { projection: { _id: 0, id: 1, status: 1, eventId: 1, eventTitle: 1, correction: 1, image: 1, createdAt: 1 } });
const entryAnswer = (row, code) => json(code, {
    id: row.id, status: row.status,
    event: row.eventId ? { id: row.eventId, title: row.eventTitle || row.eventId } : null,
    // The console's thanks says whether a correction can still follow.
    ...(row.eventId ? { correction: row.correction === true } : {}),
    ...(code === 200 ? { duplicate: true } : {})
});

/* SENT AGAIN AFTER THE CLOSE (18 Dec 2026, the bug scan): an entry saved just
   before it, whose answer was lost, was told "Entries have closed". The saved
   entry's answer when this clientRef has one, or null. */
async function savedBeforeClose(event, db) {
    const raw = event.isBase64Encoded ? Buffer.from(event.body || "", "base64").toString("utf8") : event.body || "";
    if (raw.length > BODY_MAX_CHARS) return null;
    let body;
    try { body = JSON.parse(raw || "{}"); } catch (e) { return null; }
    const clientRef = body && typeof body === "object" ? body.clientRef : null;
    const sender = senderOf(playerFrom(event), clientIp(event));
    if (typeof clientRef !== "string" || !CLIENT_REF.test(clientRef) || !sender) return null;
    const prior = await earlierEntry(db, sender, clientRef);
    if (!prior) return null;
    const kept = await pictureIsThere(prior);
    if (kept || prior.status !== "new") return entryAnswer(prior, 200);
    // Its picture may still be on its way, or the store can't say: asked again in a minute.
    if (kept === null || Date.now() - new Date(prior.createdAt).getTime() < UPLOAD_GRACE_MS) return json(503, { error: UNSAVED });
    return null;
}

async function handlePost(event, db, arrived) {
    if (!sameOrigin(event)) return json(403, { error: "Not from this site" });
    const state = await entryState(db, arrived);
    if (state.closed) return (await savedBeforeClose(event, db)) || json(403, { error: state.message, closed: true });
    if (state.album) return json(409, { error: `This event takes a submission of up to ${state.album} pictures. Choose them and send again.`, album: true });

    let raw = event.body || "";
    if (event.isBase64Encoded) raw = Buffer.from(raw, "base64").toString("utf8");
    if (raw.length > BODY_MAX_CHARS) return json(413, { error: "That picture is too big. Keep it under 4MB." });

    let body;
    try {
        body = JSON.parse(raw || "{}");
    } catch (e) {
        return json(400, { error: "Invalid request body" });
    }
    if (!body || typeof body !== "object") return json(400, { error: "Invalid request body" });

    if (text(body.website).trim()) return decoy();

    // The retry marker, or absent (see dead-end-leads.js, where this was
    // worked out first).
    const hasRef = body.clientRef !== undefined && body.clientRef !== null;
    const clientRef = hasRef ? body.clientRef : null;
    if (hasRef && (typeof clientRef !== "string" || !CLIENT_REF.test(clientRef))) {
        return json(400, { error: "Invalid request body" });
    }

    const named = habboNameOf(body.habboName);
    if (named.error) return json(400, { error: named.error });
    const habboName = named.name;

    // `*`, not `+`: an empty file's data: URL has nothing after the comma,
    // and is told "That file is empty." below, not "Add a picture".
    const match = /^data:[^;,]+;base64,([A-Za-z0-9+/=\s]*)$/.exec(text(body.dataUrl));
    if (!match) return json(400, { error: "Add a picture of your entry." });
    const buffer = Buffer.from(match[1], "base64");
    if (!buffer.length) return json(400, { error: "That file is empty." });
    if (buffer.length > IMAGE_MAX_BYTES) return json(400, { error: "That picture is too big. Keep it under 4MB." });
    const kind = sniff(buffer);
    if (!kind) return json(400, { error: "Pictures only: PNG or JPG." });
    /* Read through and cleaned as a submission's pictures are (16 Dec 2026,
       the bug scan): a JPEG's first three bytes and junk after them was
       taken, and a phone's photo kept where it was taken (Exif/GPS). */
    const clean = strip(buffer, kind.mime);
    if (!clean) return json(400, { error: "That picture couldn't be read. Use a PNG or JPG." });
    /* The page's own little copy for the Warren's list (16 Dec 2026), made as
       js/console-album.js makes a submission's; left out if it isn't a fair
       one, and the list then shows the full picture as before. */
    const small = smallCopy(body.small);

    const ip = clientIp(event);
    const net = clientNet(event);
    const player = playerFrom(event);
    /* Banned, or signed in under a nickname the admins turned down: the
       site's own refusal (403 banned / nickRequired, or 503), which the
       console shows as its "Can't Send" window. `game` because an entry is
       a go at an event — and it also refuses a revoked session. */
    const refusal = await writeRefusal(db, event, player ? player.id : null, { game: true });
    if (refusal) return refusal;

    const entries = db.collection(COLLECTION);
    const sender = senderOf(player, ip);
    const dedupe = Boolean(clientRef && sender);
    const earlier = () => earlierEntry(db, sender, clientRef);
    const answer = entryAnswer;
    if (dedupe) {
        const prior = await earlier();
        /* A row whose send never got as far as its picture (4 Nov 2026, the
           bug scan): a database blip between the insert and the store left it
           behind if the take-back failed as well, and Send again was told
           "Entry Submitted" on a row with a dead picture, using one of their
           two places. It is taken away and this send goes on as the first.
           UPLOAD_GRACE_MS, because the first send may still be uploading. */
        if (prior) {
            const kept = await pictureIsThere(prior);
            if (kept === null) return json(503, { error: UNSAVED });
            if (kept || prior.status !== "new") return answer(prior, 200);
            if (Date.now() - new Date(prior.createdAt).getTime() < UPLOAD_GRACE_MS) return json(503, { error: UNSAVED });
            await entries.deleteOne({ id: prior.id, status: "new" });
        }
    }

    const ev = state.ev;
    const caps = capsFor(db, { player, net, ev, habboName });
    const refused = await caps.before();
    if (refused) return refused;
    // The page asks before a second, and sends this again without `ask`.
    if (caps.again && body.ask === true) return json(409, { again: true, error: "You've already sent an entry. Refresh the page and try again." });
    const day = new Date().toISOString().slice(0, 10);
    const stem = `${KEY_PREFIX}${day}/${crypto.randomUUID()}`;
    const key = `${stem}.${kind.ext}`;
    const smallKey = small ? `${stem}-t.${small.kind.ext}` : null;
    const entry = {
        id: crypto.randomUUID(),
        habboName,
        nameKey: caps.nameKey,
        eventId: ev ? ev.id : null,
        eventTitle: ev ? ev.title : null,
        image: { key, contentType: kind.mime, bytes: clean.length, ...(smallKey ? { smallKey } : {}) },
        // From the session, never the body — see contact.js.
        from: player ? { id: player.id, name: player.name, username: player.username || null, nick: player.nick || null, verified: true } : null,
        ip,
        net,
        status: "new",
        note: "",
        createdAt: new Date(),
        ...(dedupe ? { clientRef, sender } : {})
    };

    /* INSERT FIRST, THEN COUNT, and take it back if it went over — see
       contact.js. The picture is written only once the row has survived, so
       a refused entry never costs storage; a failed write takes the row
       with it rather than leaving it pointing at nothing. */
    try {
        await entries.insertOne(entry);
    } catch (e) {
        if (!(dedupe && e && e.code === 11000)) throw e;
        const prior = await earlier();
        if (!prior) throw e;
        /* The other one is still sending its picture, and is taken back if that
           fails (26 Dec 2026, the bug scan: this one had been told it was saved).
           Waited for a little; past that, asked to try again. */
        const settle = async () => {
            for (let now = prior; now && Date.now() < until; now = await earlier()) {
                if (now.status !== "new" || await pictureIsThere(now)) return now;
                await new Promise(r => setTimeout(r, 250));
            }
            return null;
        };
        // DUPLICATE_WAIT_MS in all, a database or store that is slow to answer included.
        const until = Date.now() + DUPLICATE_WAIT_MS;
        let timer;
        const there = await Promise.race([settle(), new Promise(r => { timer = setTimeout(r, DUPLICATE_WAIT_MS, null); })]).finally(() => clearTimeout(timer));
        return there ? answer(there, 200) : json(503, { error: UNSAVED });
    }
    /* Taken back, the entrant's other entry for the event is marked again
       (16 Dec 2026, the stress test): it may have been marked the correction
       of this one. */
    const takeBack = () => entries.deleteOne({ id: entry.id }).then(() => caps.remark().catch(() => {}));
    /* A failure in any of these (4 Nov 2026, the bug scan) left the row behind
       with no picture: it is taken back on the way out, as a refusal is. If the
       take-back fails too, the next send of this clientRef finds it above. */
    let refundBytes;
    try {
        const over = await caps.after(entry);
        if (over) { await takeBack(); return over; }
        const quotaKey = player ? `p:${player.id}` : net;
        const quota = await withinByteQuota(db, quotaKey, clean.length);
        if (typeof quota !== "function") {
            await takeBack();
            /* The site's whole day being full is not the sender's limit (scan
               18 Nov evening): it was answered with their own TOO_MANY_TODAY. */
            return json(429, { error: quota && quota.over === "site" ? "Lots of entries have arrived today, so the site is full up for now. Try again later." : SENDER_FULL_TODAY });
        }
        refundBytes = quota;
    } catch (e) {
        await takeBack().catch(() => {});
        throw e;
    }
    const store = imagesStore();
    try {
        // The picture last: once it is there, the entry is kept (pictureIsThere).
        if (smallKey) await Albums.storePictures(store, [{ key: smallKey, bytes: small.bytes, contentType: small.kind.mime }]);
        await Albums.storePictures(store, [{ key, bytes: clean, contentType: kind.mime }]);
    } catch (e) {
        await takeBack().catch(() => {});
        await refundBytes();
        // Whichever of the two did arrive is litter nothing else would sweep.
        await Promise.all([key, smallKey].filter(Boolean).map(k => store.delete(k))).catch(() => {});
        /* The store not answering is an outage to wait out, said as one (1
           Oct 2026): rethrown, it reached the handler's 500 "Something went
           wrong with that entry", which reads as the entrant's fault and
           filed a fault, not an outage, in the Errors tab. Nothing is kept,
           so Send again is safe; the same clientRef is a fresh entry. */
        console.error("event-entries: picture store failed", e && e.message);
        return json(503, { error: UNSAVED });
    }
    return answer(entry, 201);
}

// ------------------------------------------------------------------- GET

/* What an entry's row shows this account. Where an entry came from, its
   address and the entrant's Discord id, only for the site roles, the line
   contact.js draws. `net` and `sender` are bookkeeping, shown to nobody. */
async function shownTo(event) {
    const full = (WRITE_SCOPES[await roleOf(event)] || []).includes("site");
    return { full, projection: full
        ? { _id: 0, net: 0, sender: 0, clientRef: 0, "album.small": 0 }
        // And their Discord name and handle (5 Oct 2026): the Warren shows
        // the other roles nicknames only.
        : { _id: 0, net: 0, sender: 0, clientRef: 0, "album.small": 0, ip: 0, "from.id": 0, "from.name": 0, "from.username": 0 } };
}
// When each album's pictures go (_albums.js), onto the rows.
async function addDeletesAt(db, list) {
    const albums = list.filter(x => x.album && !x.album.gone);
    if (!albums.length) return;
    const ids = [...new Set(albums.map(x => x.eventId).filter(Boolean))];
    const events = ids.length ? await db.collection("events").find({ id: { $in: ids } }, { projection: { _id: 0, id: 1, date: 1, endDate: 1 } }).toArray() : [];
    albums.forEach(x => { x.album.deletesAt = Albums.deletesAt(x, events.find(ev => ev.id === x.eventId)); });
}

async function handleList(event, db, q) {
    if (!(await hasAccount(event))) return UNAUTHORIZED;
    const status = text(q.status) || "all";
    if (status !== "all" && !STATUSES.includes(status)) return json(400, { error: "Unknown status" });
    const eventFilter = text(q.event);
    const filter = {};
    if (status !== "all") filter.status = status;
    if (eventFilter === "none") filter.eventId = null;
    else if (eventFilter) filter.eventId = eventFilter;
    const page = Math.max(0, Math.min(10000, parseInt(q.page, 10) || 0));

    const { full, projection } = await shownTo(event);

    /* A name to look for (11 Dec 2026), for an entrant who has lost their
       album's link: their Habbo name or nickname, and their Discord name for
       the roles that are shown it. */
    const find = oneLine(text(q.find)).slice(0, 60);
    if (find) {
        const like = { $regex: find.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" };
        filter.$or = ["habboName", "from.nick", ...(full ? ["from.name", "from.username"] : [])].map(k => ({ [k]: like }));
    }

    const entries = db.collection(COLLECTION);
    // Oldest first on asking (16 Dec 2026), for judging in the order they came.
    const order = q.sort === "old" ? 1 : -1;
    /* Before the list: whatever arrives between the two is in the list and
       not in here, so the page's next look finds it changed. The other way
       round, it would be missed until something else came. */
    const pulse = await tallies(db);
    // The network and the account's id for addTwins, which takes them off again.
    const { net: _net, "from.id": _id, ...rowShape } = projection;
    /* The tabs' numbers are the event (and name) being viewed, not every
       event's (16 Dec 2026, the owner's bug: they kept Vermin's Vault's).
       newTotal is every event's new entries, for the rail's badge. */
    const base = { ...filter };
    delete base.status;
    const seen = pulse.groups.filter(g => !eventFilter || g.event === (eventFilter === "none" ? null : eventFilter));
    const wantResults = q.results === "1" && !!eventFilter;
    /* As few calls as it can be (26 Dec 2026): it is read every few seconds as
       entries pour in, from a free database that allows 100 a second. */
    const [list, found, settings, times, results] = await Promise.all([
        entries.aggregate([
            { $match: filter },
            { $addFields: { sentAt: { $ifNull: ["$startedAt", "$createdAt"] } } },
            { $sort: { sentAt: order, id: order } },
            { $skip: page * PAGE_SIZE },
            { $limit: PAGE_SIZE },
            { $project: rowShape }
        ]).toArray(),
        find ? entries.aggregate([{ $match: base }, { $group: { _id: "$status", n: { $sum: 1 } } }]).toArray() : null,
        db.collection(CONFIG).find(Albums.configFilter(["open"])).limit(1000).toArray(),
        entryTimes(db),
        // Said by the page, and the list with it still shown.
        wantResults ? resultsNow(db, eventFilter === "none" ? null : eventFilter).catch(() => null) : undefined
    ]);
    const counts = {};
    STATUSES.forEach(s => { counts[s] = (found ? found.filter(g => g._id === s) : seen.filter(g => g.status === s)).reduce((n, g) => n + g.n, 0); });
    const total = status === "all" ? STATUSES.reduce((n, s) => n + counts[s], 0) : counts[status];
    const newTotal = pulse.groups.reduce((n, g) => n + (g.status === "new" ? g.n : 0), 0);
    const config = configOf(settings.find(r => r._id === "open"));
    const albumEvents = Albums.eventsIn(settings), albumMax = Object.fromEntries(albumEvents.map(id => [id, Albums.takenBy(settings, id === "none" ? null : { id })]));
    const keep = text(q.keep);
    const [open, kept] = await Promise.all([
        currentEvent(db, { config, times }),
        !keep ? undefined : list.some(x => x.id === keep) ? undefined : entries.findOne({ id: keep }, { projection: rowShape })
    ]);
    if (kept) kept.sentAt = sentAt(kept);
    const rows = kept ? list.concat(kept) : list;
    await Promise.all([addDeletesAt(db, rows), addTwins(db, rows, full)]);
    return json(200, {
        entries: list, total, page, pageSize: PAGE_SIZE, counts, newTotal, config, open, albumEvents, albumMax, entryTimes: times, pulse,
        ...(kept !== undefined ? { kept } : {}), ...(results !== undefined ? { results } : {})
    });
}

/* PERHAPS THE SAME PERSON (26 Dec 2026, the owner's): how many other entries
   for the same event have this one's name, or came from its connection, but
   weren't taken for the same entrant's (capsFor's mineForEvent: an entry and
   its correction). A hint for whoever judges: nothing goes by it. Onto the
   rows as `twins`: { name, names } and { net, nets }, the count and up to
   five Habbo names; the connection's for the site roles alone, as an address
   is. `net` goes after thirty days (forgetOldSenders), and the hint with it. */
const TWIN_NAMES = 5;
async function addTwins(db, list, full) {
    const mine = list.map(x => ({ row: x, id: x.id, eventId: x.eventId || null, net: x.net || null, key: x.nameKey || nameFold(text(x.habboName)), who: x.from && x.from.id }));
    list.forEach(x => {
        delete x.net;
        if (!full && x.from) delete x.from.id;
    });
    const some = k => [...new Set(mine.map(m => m[k]).filter(Boolean))];
    const nets = full ? some("net") : [], keys = some("key");
    if (!keys.length && !nets.length) return;
    const others = await db.collection(COLLECTION).find(
        { eventId: { $in: [...new Set(mine.map(m => m.eventId))] }, $or: [{ nameKey: { $in: keys } }, ...(nets.length ? [{ net: { $in: nets } }] : [])] },
        { projection: { _id: 0, id: 1, eventId: 1, habboName: 1, nameKey: 1, net: 1, "from.id": 1 } }
    ).limit(NAMES_MAX).toArray();
    for (const m of mine) {
        const same = { name: [], net: [] };
        for (const o of others) {
            if (o.id === m.id || (o.eventId || null) !== m.eventId) continue;
            const name = o.nameKey === m.key, net = (o.net || null) === m.net, account = o.from && o.from.id;
            if (account && m.who ? account === m.who : name && net) continue;       // known to be theirs
            if (name) same.name.push(o);
            if (full && net && m.net) same.net.push(o);
        }
        const names = rows => [...new Set(rows.map(o => oneLine(text(o.habboName))).filter(Boolean))].slice(0, TWIN_NAMES);
        if (same.name.length || same.net.length) {
            m.row.twins = {
                ...(same.name.length ? { name: same.name.length, names: names(same.name) } : {}),
                ...(same.net.length ? { net: same.net.length, nets: names(same.net) } : {})
            };
        }
    }
}

/* HAS ANYTHING CHANGED? (26 Dec 2026, the owner's: entries come in by
   themselves in an open Warren.) One read of the lot, as numbers: how many
   for each event and status, with a mark that differs once an entry arrives,
   goes, is judged, noted, placed or marked a correction. `judged` is the same
   without the arrivals: while it stands, only new entries have come. A
   changed rejection comment or setting isn't seen here; the page reads the
   list every few minutes regardless. */
async function tallies(db) {
    const rows = await db.collection(COLLECTION).aggregate([{ $group: {
        _id: { event: "$eventId", status: "$status" }, n: { $sum: 1 }, last: { $max: "$createdAt" },
        judged: { $max: "$reviewedAt" }, noted: { $max: "$noteAt" }, placed: { $max: "$placedAt" }, places: { $sum: "$place" },
        fixes: { $sum: { $cond: [{ $eq: ["$correction", true] }, 1, 0] } }
    } }]).toArray();
    const groups = rows.map(r => ({ ...r, event: (r._id && r._id.event) || null, status: (r._id && r._id.status) || "new" }))
        .sort((a, b) => (JSON.stringify([a.event, a.status]) < JSON.stringify([b.event, b.status]) ? -1 : 1));
    const mark = list => crypto.createHash("sha256").update(JSON.stringify(list)).digest("hex").slice(0, 16);
    const work = g => [g.event, g.status, g.judged || 0, g.noted || 0, g.placed || 0, g.places || 0];
    return {
        groups: groups.map(g => ({ event: g.event, status: g.status, n: g.n })),
        last: groups.reduce((at, g) => (g.last && (!at || new Date(g.last) > new Date(at)) ? g.last : at), null),
        sig: mark(groups.map(g => [...work(g), g.n, g.last || 0, g.fixes || 0])),
        // A group with nothing judged in it is only arrivals.
        judged: mark(groups.filter(g => g.status !== "new" || g.judged || g.noted).map(g => [...work(g), ...(g.status === "new" ? [] : [g.n])]))
    };
}
async function handlePulse(event, db) {
    // The account's row is looked up once a minute, not at every look (_auth.js).
    if (!(await hasLiveSession(event))) return UNAUTHORIZED;
    return json(200, await tallies(db));
}

// ------------------------------------------------------------------- PUT

async function handleOpen(event, db) {
    let body;
    try { body = JSON.parse(event.body || "{}"); } catch (e) { return json(400, { error: "Invalid request body" }); }
    if (!body || typeof body !== "object") return json(400, { error: "Invalid request body" });
    const mode = text(body.mode);
    if (!MODES.includes(mode)) return json(400, { error: "mode must be auto, none, event or closed" });
    const eventId = mode === "event" ? text(body.eventId).trim() : null;
    if (mode === "event") {
        if (!eventId || eventId.length > 200) return json(400, { error: "Which event?" });
        const ev = await db.collection("events").findOne({ id: eventId }, { projection: { _id: 0, id: 1 } });
        if (!ev) return json(404, { error: "That event is not in the archive" });
    }
    await db.collection(CONFIG).updateOne(
        { _id: "open" },
        { $set: { mode, eventId, setBy: usernameFromToken(event), setAt: new Date() } },
        { upsert: true }
    );
    return json(200, { config: await readConfig(db), open: await currentEvent(db) });
}

/* One picture or an album, for one event's entries from now on (11 Dec 2026,
   the owner's). What has been sent already stays as it is. */
async function handleAlbum(event, db, q) {
    const eventId = wheelEvent(q.event);
    if (eventId === undefined) return json(400, { error: "Which event?" });
    const body = bodyOf(event);
    if (!body || typeof body.album !== "boolean") return json(400, { error: "Invalid request body" });
    if (body.max !== undefined && !Albums.fairMax(body.max)) return json(400, { error: `Pick a whole number from ${Albums.ALBUM_LEAST} to ${Albums.ALBUM_CEILING}.` });
    if (eventId !== null && !(await db.collection("events").findOne({ id: eventId }, { projection: { _id: 0, id: 1 } }))) {
        return json(404, { error: "That event is not in the archive" });
    }
    const id = eventId === null ? "none" : eventId;
    await db.collection(CONFIG).updateOne({ _id: "albums" }, body.album ? { $addToSet: { events: id } } : { $pull: { events: id } }, { upsert: true });
    if (body.max !== undefined) await db.collection(CONFIG).updateOne({ _id: Albums.maxRow(id) }, { $set: { max: body.max } }, { upsert: true });
    const albumEvents = await Albums.albumEvents(db);
    return json(200, { albumEvents, albumMax: await Albums.albumMaxes(db, albumEvents) });
}

/* WHAT THE PAGE SAW (26 Dec 2026): two helpers on one list, and the second
   overruled the first without either knowing. A review may say what the page
   showed, `expect: { status, note, reason }`, any of them; if the entry no
   longer says so, nothing is changed and this is the answer, with the entry
   as the list sends it. (A text or null `expect` is a place's: see there.) */
const DONE_WORD = { new: "put back to New", reviewed: "approved", winner: "marked as a winner", rejected: "rejected" };
async function conflictOf(event, db, row, expect) {
    const has = (k, blank) => expect[k] === undefined || expect[k] === (row[k] || blank);
    const status = row.status || "new", name = oneLine(text(row.habboName)) || "That entry";
    const by = who => (who ? ` by ${who}` : "");
    const error = !has("status", "new") ? `${name} was just ${DONE_WORD[status] || "changed"}${by(row.reviewedBy)}.`
        : !has("note", "") ? `The note on ${name}'s entry was just changed${by(row.noteBy)}.`
        : !has("reason", "") ? `The comment on ${name}'s entry was just changed.`
        : "";
    if (!error) return null;
    const { projection } = await shownTo(event);
    const entry = await db.collection(COLLECTION).findOne({ id: row.id }, { projection });
    if (!entry) return json(404, { error: "No such entry" });
    entry.sentAt = sentAt(entry);
    await addDeletesAt(db, [entry]);
    return json(409, { error, conflict: true, entry });
}

/* Written only if the entry is still as it was read (26 Dec 2026, the bug
   scan): one changed in between, by another helper or by the wheel, is read
   and judged again, a few times at most. Not when giving a place: it may have
   just won on the wheel, and the helper hasn't seen that. */
async function handleReview(event, db, id) {
    for (let go = (bodyOf(event) || {}).place ? 3 : 0; go < 4; go++) {
        const answer = await review(event, db, id);
        if (answer) return answer;
    }
    if (!(await db.collection(COLLECTION).findOne({ id }, { projection: { _id: 0, id: 1 } }))) return json(404, { error: "No such entry" });
    return json(409, { error: "That entry is being changed by someone else just now. Refresh, then try again." });
}
async function review(event, db, id) {
    let body;
    try { body = JSON.parse(event.body || "{}"); } catch (e) { return json(400, { error: "Invalid request body" }); }
    if (!body || typeof body !== "object") return json(400, { error: "Invalid request body" });
    const set = {};
    const unset = {};
    const expect = body.expect && typeof body.expect === "object" ? body.expect : null;
    if (expect && (Array.isArray(expect) || ["status", "note", "reason"].some(k => expect[k] !== undefined && typeof expect[k] !== "string"))) {
        return json(400, { error: "Invalid request body" });
    }
    if (body.place !== undefined && body.place !== null && !(Number.isInteger(body.place) && body.place >= 0 && body.place <= PLACES_MAX)) {
        return json(400, { error: "place must be a whole number" });
    }
    if (body.status !== undefined) {
        const status = text(body.status);
        if (!STATUSES.includes(status)) return json(400, { error: "status must be new, reviewed, winner or rejected" });
        set.status = status;
    }
    if (body.note !== undefined) {
        const note = text(body.note).trim();
        if (note.length > NOTE_MAX) return json(400, { error: "Keep the note shorter" });
        set.note = note;
    }
    if (body.reason !== undefined) {
        const reason = oneLine(text(body.reason));
        if (reason.length > REASON_MAX) return json(400, { error: `Keep the comment to ${REASON_MAX} characters` });
        if (reason) set.reason = reason; else unset.reason = "";
    }
    if (!Object.keys(set).length && !Object.keys(unset).length && body.place === undefined) return json(400, { error: "Nothing to change" });
    /* Who did what, said separately (3 Oct 2026). reviewedBy was stamped on
       every PUT, a note on its own included, and the Warren then read
       "Winner by X" for an admin who had only typed a note on somebody
       else's winner. It moves now only when the status does; a note that
       changes gets its own noteBy and noteAt. */
    const current = await db.collection(COLLECTION).findOne({ id }, { projection: { _id: 0, id: 1, status: 1, note: 1, reason: 1, from: 1, eventId: 1, eventTitle: 1, approvalNoticed: 1, place: 1, habboName: 1, reviewedBy: 1, noteBy: 1, lostWin: 1, winRejected: 1 } });
    if (!current) return json(404, { error: "No such entry" });
    const conflict = expect ? await conflictOf(event, db, current, expect) : null;
    if (conflict) return conflict;
    // What the write below asks of the entry: as it was read.
    const asRead = { id };
    ["status", "place", ...(expect ? ["note", "reason"].filter(k => expect[k] !== undefined) : [])]
        .forEach(k => { asRead[k] = current[k] === undefined ? { $exists: false } : current[k]; });
    let losing = [];        // the entries this one takes its place from
    const who = usernameFromToken(event);
    const now = new Date();
    /* A PLACE (16 Dec 2026, the owner's): only an approved entry has one, and
       each place is one entry's: giving it here takes it off any other entry
       of the event. Sent back to new or rejected, an entry loses its place. */
    const statusAfter = set.status !== undefined ? set.status : (current.status || "new");
    const eventId = current.eventId === undefined ? null : current.eventId;
    let placeAfter = Number.isInteger(current.place) ? current.place : 0;
    if (body.place !== undefined) placeAfter = body.place || 0;
    if (placeAfter && statusAfter !== "reviewed" && statusAfter !== "winner") {
        if (body.place) return json(409, { error: "Approve the entry before giving it a place." });
        placeAfter = 0;
    }
    if (placeAfter) {
        const { places } = await resultsOf(db, eventId);
        if (placeAfter > places) return json(409, { error: `This event has ${places} places. Raise that number first.` });
    }
    if (placeAfter !== (Number.isInteger(current.place) ? current.place : 0)) {
        if (placeAfter) {
            const rows = await placedRows(db, eventId);
            // One place an entrant (16 Dec 2026, the bug scan).
            const theirs = rows.find(r => r.id !== id && sameEntrant(r, current));
            if (theirs) return json(409, { error: `${oneLine(text(theirs.habboName))} already has ${ordinal(theirs.place)} place on another entry. Take that off first.` });
            /* Who holds the place now must be who the Warren showed (16 Dec
               2026, the bug scan): two admins at once otherwise moved a place
               without either knowing. "expect" is that entry's id, or null. */
            const holder = rows.find(r => r.place === placeAfter && r.id !== id) || null;
            if (body.expect !== undefined && !expect && (holder ? holder.id : null) !== (body.expect || null)) {
                return json(409, { error: holder ? `${ordinal(placeAfter)} place has just been given to ${oneLine(text(holder.habboName))}. Refresh, then try again.` : `${ordinal(placeAfter)} place has just changed. Refresh, then try again.` });
            }
            losing = rows.filter(r => r.place === placeAfter && r.id !== id).map(r => r.id);
            set.place = placeAfter;
            set.placedBy = who;
            set.placedAt = now;
        } else {
            unset.place = "";
            unset.placedBy = "";
            unset.placedAt = "";
        }
    }
    // A comment is only a rejected entry's.
    const rejectedAfter = (set.status !== undefined ? set.status : current.status || "new") === "rejected";
    if (!rejectedAfter) { delete set.reason; if (set.status !== undefined || body.reason !== undefined) unset.reason = ""; }
    if (set.status !== undefined && set.status !== (current.status || "new")) {
        set.reviewedBy = who;
        set.reviewedAt = now;
    }
    if (set.note !== undefined && set.note !== (current.note || "")) {
        set.noteBy = who;
        set.noteAt = now;
    }
    /* APPROVED: THE PLAYER IS TOLD (5 Oct 2026, the owner's). The first time
       an entry is approved, the player who sent it — known only when they
       were signed in to send it — gets a notice in the Habbo Console on their
       next visit (notifications.js). Once per entry: approved, changed and
       approved again does not tell them twice.
       From the bug scan (5 Oct 2026): a Winner is approved too — the
       Warren offers Winner straight from New, and the sender was told
       they'd hear when it was approved; the once is CLAIMED atomically, so
       two admins approving together send one notice; and the claim is let
       go again if the notice could not be stored, so the next approve
       tries again. */
    const APPROVED = ["reviewed", "winner"];
    const approving = APPROVED.includes(set.status) && !APPROVED.includes(current.status || "new") &&
        !current.approvalNoticed && !!(current.from && current.from.id);
    /* A WIN IS THE PERSON'S (26 Dec 2026, the owner's): a draw marks every
       entry of the winner's, so rejecting one left them a winner by the other,
       and nobody could be drawn instead. Taking the win off one (rejected,
       approved, back to New, or deleted) takes it off the rest of theirs,
       approved as they were. `lostWin` on it says which: made a winner again,
       those get it back. Rejected as a winner (`winRejected`), they are off
       the wheel too, until it is approved (lostRows). */
    if (set.status && set.status !== "winner" && current.status === "winner") {
        set.lostWin = await alsoWinning(db, eventId, id);
        if (set.status === "rejected") set.winRejected = true;
    } else if (set.status === "winner" && current.lostWin) unset.lostWin = "";
    if (APPROVED.includes(set.status) && current.winRejected) unset.winRejected = "";
    const update = {};
    if (Object.keys(set).length) update.$set = set;
    if (Object.keys(unset).length) update.$unset = unset;
    if (!Object.keys(update).length) return json(200, { id });
    const res = await db.collection(COLLECTION).updateOne(asRead, update);
    if (!res.matchedCount) return null;     // changed since it was read, or deleted: handleReview looks again
    const others = set.lostWin || (set.status === "winner" && current.status !== "winner" && Array.isArray(current.lostWin) ? current.lostWin : []);
    if (others.length) {
        await db.collection(COLLECTION).updateMany({ eventId, id: { $in: others }, status: set.lostWin ? "winner" : "reviewed" },
            { $set: { status: set.lostWin ? "reviewed" : "winner", reviewedBy: who, reviewedAt: now } });
    }
    // Off the entry that had the place, only once this one has it (26 Dec 2026).
    if (losing.length) await db.collection(COLLECTION).updateMany({ eventId, place: set.place, id: { $in: losing } }, { $unset: { place: "", placedBy: "", placedAt: "" } });
    /* Two admins giving one place at once (16 Dec 2026, the bug scan): both
       passed the check above before either wrote, and both kept it. Read
       back: whichever request reads last sees both, so any request that
       finds more than one holder settles it the same way, keeping the
       entry with the lowest id and taking the place off the rest. */
    if (set.place) {
        const holders = await db.collection(COLLECTION).find({ eventId, place: set.place },
            { projection: { _id: 0, id: 1, habboName: 1 } }).limit(PLACES_MAX).toArray();
        if (holders.length > 1) {
            const keep = holders.reduce((a, b) => (b.id < a.id ? b : a));
            await db.collection(COLLECTION).updateMany({ eventId, place: set.place, id: { $ne: keep.id } }, { $unset: { place: "", placedBy: "", placedAt: "" } });
            if (keep.id !== id) {
                return json(409, { error: `${ordinal(set.place)} place has just been given to ${oneLine(text(keep.habboName))}. Refresh, then try again.` });
            }
        }
    }
    if (approving) {
        const claim = await db.collection(COLLECTION).updateOne({ id, approvalNoticed: { $ne: true } }, { $set: { approvalNoticed: true } });
        if (claim.modifiedCount) {
            const what = current.eventTitle ? String(current.eventTitle) : "the event";
            const nid = await notifyPlayers(db, [current.from.id], `Your event entry for ${what} was approved! Good luck!`, { kind: "entry", ref: id, by: who || "site" });
            if (!nid) await db.collection(COLLECTION).updateOne({ id }, { $unset: { approvalNoticed: "" } }).catch(() => {});
        }
    }
    return json(200, { id, ...set, ...(unset.place !== undefined ? { place: null } : {}), ...(unset.reason !== undefined ? { reason: "" } : {}) });
}

// ------------------------------------------------ THE PRIZE WHEEL (2 Nov 2026)

function bodyOf(event) {
    try {
        const b = JSON.parse(event.body || "{}");
        return b && typeof b === "object" && !Array.isArray(b) ? b : null;
    } catch (e) {
        return null;
    }
}
// An event as the wheel names it: an id, or "none" for entries filed under
// no event (stored as null). undefined when it is neither.
function wheelEvent(v) {
    const s = text(v).trim();
    if (!s || s.length > 200) return undefined;
    return s === "none" ? null : s;
}
// A list of entry ids, each once; null when it isn't one.
function entryIdList(v) {
    if (!Array.isArray(v) || v.length > ENTRY_IDS_MAX) return null;
    const out = [];
    for (const x of v) {
        if (typeof x !== "string" || !ENTRY_ID.test(x)) return null;
        if (!out.includes(x)) out.push(x);
    }
    return out;
}

/* The wheel's entrants in one read (2 Nov 2026, the security scan): it used
   to page through the list thirty at a time, each page eight queries. Only
   the fields the wheel shows. Grouped by name, ignoring case, as the
   Warren's Usernames (.txt) is, so a correction is not a second slice; a
   name with ANY winning entry for the event is `won`, which is what keeps a
   past winner off the wheel even where an older entry of theirs is still
   only approved (marked before this file marked them all). */
async function handleNames(event, db, q) {
    if (!(await hasAccount(event))) return UNAUTHORIZED;
    const eventId = wheelEvent(q.event);
    if (eventId === undefined) return json(400, { error: "Which event?" });
    const [{ entrants, truncated, placed }, prize, results, wheelSaved] = await Promise.all([
        approvedEntrants(db, eventId, { withoutPlaced: true }),
        db.collection(PRIZES).findOne({ _id: eventId === null ? "none" : eventId }, { projection: { _id: 0, text: 1 } }),
        resultsOf(db, eventId),
        wheelWinnerCount(db, eventId)
    ]);
    return json(200, {
        entrants,
        truncated,
        prize: prize && typeof prize.text === "string" ? prize.text : "",
        // Left off the wheel, and how far its draws have got (16 Dec 2026).
        placed: placed.map(p => p.name),
        wheelWinners: results.wheelWinners,
        wheelSaved
    });
}

/* An event's results settings, with the defaults filled in. */
async function resultsOf(db, eventId) {
    const row = await db.collection(PRIZES).findOne({ _id: eventId === null ? "none" : eventId },
        { projection: { _id: 0, places: 1, wheelWinners: 1, wheelLabel: 1 } }) || {};
    return {
        places: Number.isInteger(row.places) && row.places >= 1 ? row.places : PLACES_DEFAULT,
        wheelWinners: Number.isInteger(row.wheelWinners) && row.wheelWinners >= 0 ? row.wheelWinners : 0,
        wheelLabel: typeof row.wheelLabel === "string" ? row.wheelLabel : ""
    };
}

/* 1st, 2nd, 3rd, 4th ... 11th, 12th, 13th, 21st. */
function ordinal(n) {
    const t = n % 100;
    const s = t >= 11 && t <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" }[n % 10] || "th");
    return n + s;
}

/* ONE ENTRANT (16 Dec 2026, the bug scan): the same Habbo name however it is
   written, or the same signed-in account (an entry and a correction under
   two spellings). A place, a win and the wheel go by the entrant, not the
   entry. */
function sameEntrant(a, b) {
    const ka = nameFold(text(a && a.habboName)), kb = nameFold(text(b && b.habboName));
    if (ka && ka === kb) return true;
    const ia = a && a.from && a.from.id, ib = b && b.from && b.from.id;
    return !!(ia && ib && ia === ib);
}
const APPROVED_ST = ["reviewed", "winner"];

/* THE EVENT'S ENTRANTS (18 Dec 2026, the bug scan), from its approved rows,
   oldest first: [{ name, keys, rows }]. The wheel's slices, what a spin will
   take for a slice, the entries a win marks and the count of winners all come
   from here, so they can't disagree. One player whose correction was spelt
   another way had two slices, and could win twice.

   Rows under one Habbo name, however it is written, are one entrant. Two
   names are joined only when one Discord account sent both AND no other
   account has sent either: an account that also typed a name somebody else
   entered under would otherwise make two people one slice. For the same
   reason no more than one of the joined names may have signed-out rows. The
   name shown is the last one joined: the correction's spelling. */
function entrantGroups(rows) {
    const byKey = new Map();
    rows.forEach(x => {
        const name = oneLine(text(x.habboName));
        const key = nameFold(name);
        if (!key) return;
        if (!byKey.has(key)) byKey.set(key, { name, keys: new Set([key]), rows: [], accounts: new Set(), signedOut: false });
        const g = byKey.get(key);
        g.rows.push(x);
        if (x.from && x.from.id) g.accounts.add(String(x.from.id)); else g.signedOut = true;
    });
    const out = [];
    const ofAccount = new Map();
    byKey.forEach(g => {
        const account = g.accounts.size === 1 ? Array.from(g.accounts)[0] : null;
        const into = account ? ofAccount.get(account) : null;
        if (into && !(into.signedOut && g.signedOut)) {
            into.name = g.name;
            g.keys.forEach(k => into.keys.add(k));
            into.rows.push(...g.rows);
            into.signedOut = into.signedOut || g.signedOut;
            return;
        }
        if (account && !into) ofAccount.set(account, g);
        out.push(g);
    });
    return out;
}
/* Whether any of a group's rows is one of these rows' entrants, by name or by
   account (sameEntrant, for a whole wheel at once). Wider than the grouping on
   purpose: an account that has a place or a win isn't drawn under a second
   name, even where the two names had to stay apart. */
function entrantsOf(rows) {
    const names = new Set(), accounts = new Set();
    rows.forEach(x => {
        const key = nameFold(text(x.habboName));
        if (key) names.add(key);
        if (x.from && x.from.id) accounts.add(String(x.from.id));
    });
    return g => g.rows.some(x => names.has(nameFold(text(x.habboName))) || !!(x.from && x.from.id && accounts.has(String(x.from.id))));
}
const hasPlace = x => Number.isInteger(x.place) && x.place > 0;
async function approvedRows(db, eventId) {
    const rows = await db.collection(COLLECTION).find(
        { eventId, status: { $in: APPROVED_ST } },
        { projection: { _id: 0, id: 1, habboName: 1, status: 1, place: 1, "from.id": 1, createdAt: 1, startedAt: 1, reviewedBy: 1, reviewedAt: 1 } }
    ).sort({ createdAt: 1 }).limit(NAMES_MAX).toArray();
    return rows.sort(bySent);
}
// The ids of the same entrant's other winning entries, when this one is a winner.
async function alsoWinning(db, eventId, id) {
    const won = x => x.status === "winner";
    const group = entrantGroups(await approvedRows(db, eventId)).find(g => g.rows.some(x => x.id === id && won(x)));
    return (group ? group.rows : []).filter(x => x.id !== id && won(x)).map(x => x.id);
}
// Winners since rejected (`winRejected`, in review): not drawn again for the event.
function lostRows(db, eventId) {
    return db.collection(COLLECTION).find({ eventId, status: "rejected", winRejected: true },
        { projection: { _id: 0, id: 1, habboName: 1, "from.id": 1 } }).limit(NAMES_MAX).toArray();
}
// The event's approved entries with a place.
function placedRows(db, eventId) {
    return db.collection(COLLECTION).find({ eventId, place: { $gte: 1 }, status: { $in: APPROVED_ST } },
        { projection: { _id: 0, id: 1, habboName: 1, "from.id": 1, place: 1 } }).sort({ place: 1 }).limit(PLACES_MAX * 4).toArray();
}
/* The wheel's winners so far: entrants with a winning entry and no place,
   each once. Counted from the entries as they stand, so a winner rejected or
   sent back no longer counts, and the row's own Winner button does. */
function wheelWinners(rows) {
    const isPlaced = entrantsOf(rows.filter(hasPlace));
    return entrantGroups(rows).filter(g => g.rows.some(x => x.status === "winner") && !isPlaced(g));
}
async function wheelWinnerCount(db, eventId) {
    return wheelWinners(await approvedRows(db, eventId)).length;
}

/* WHAT AN ENTRANT'S LINK SAYS (16 Dec 2026, the owner's): ENTRY PENDING
   until judged, ENTRY APPROVED once approved, then their result: 1ST PLACE
   and so on, or for a wheel winner the event's own line ("EC TOP 20"),
   WINNER without one. A rejected entry says nothing. */
function standingOf(row, results) {
    const st = row && row.status ? row.status : "new";
    if (st === "rejected") return "REJECTED";
    if ((st === "reviewed" || st === "winner") && Number.isInteger(row.place) && row.place > 0) return `${ordinal(row.place).toUpperCase()} PLACE`;
    if (st === "winner") return (results && results.wheelLabel ? results.wheelLabel : "WINNER").toUpperCase();
    if (st === "reviewed") return "ENTRY APPROVED";
    return "ENTRY PENDING";
}

/* The words for one entry's link, as its entrant stands: a place or a win on
   their other entry (a correction) counts for this one too. */
async function standingFor(db, row) {
    const eventId = row.eventId === undefined ? null : row.eventId;
    const results = await resultsOf(db, eventId);
    const st = row.status || "new";
    if (!APPROVED_ST.includes(st) || (Number.isInteger(row.place) && row.place > 0)) return standingOf(row, results);
    const name = oneLine(text(row.habboName));
    const or = [];
    if (name) or.push({ habboName: { $regex: "^" + name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "$", $options: "i" } });
    if (row.from && row.from.id) or.push({ "from.id": row.from.id });
    if (!or.length) return standingOf(row, results);
    const siblings = (await db.collection(COLLECTION).find({ eventId, status: { $in: APPROVED_ST }, $or: or },
        { projection: { _id: 0, id: 1, habboName: 1, "from.id": 1, status: 1, place: 1 } }).limit(20).toArray()).filter(x => x.id !== row.id && sameEntrant(x, row));
    const placed = siblings.find(x => Number.isInteger(x.place) && x.place > 0);
    const won = siblings.some(x => x.status === "winner");
    return standingOf({ status: won ? "winner" : st, place: placed ? placed.place : undefined }, results);
}

async function handleResults(event, db, q) {
    if (!(await hasAccount(event))) return UNAUTHORIZED;
    const eventId = wheelEvent(q.event);
    if (eventId === undefined) return json(400, { error: "Which event?" });
    return json(200, await resultsNow(db, eventId));
}
// With the list too (handleList).
async function resultsNow(db, eventId) {
    const [results, rows, wheelSaved] = await Promise.all([
        resultsOf(db, eventId),
        placedRows(db, eventId),
        wheelWinnerCount(db, eventId)
    ]);
    return {
        ...results,
        placed: rows.map(r => ({ place: r.place, name: oneLine(text(r.habboName)), entryId: r.id })),
        wheelSaved
    };
}

async function handleResultsSave(event, db, q) {
    const eventId = wheelEvent(q.event);
    if (eventId === undefined) return json(400, { error: "Which event?" });
    const body = bodyOf(event);
    if (!body) return json(400, { error: "Invalid request body" });
    const set = {};
    if (body.places !== undefined) {
        if (!Number.isInteger(body.places) || body.places < 1 || body.places > PLACES_MAX) return json(400, { error: `Places: a number from 1 to ${PLACES_MAX}.` });
        // Not under a place already given.
        const higher = await db.collection(COLLECTION).findOne({ eventId, place: { $gt: body.places } }, { projection: { _id: 0, place: 1 } });
        if (higher) return json(409, { error: `An entry is in ${ordinal(higher.place)} place. Take it off before lowering the places.` });
        set.places = body.places;
    }
    if (body.wheelWinners !== undefined) {
        if (!Number.isInteger(body.wheelWinners) || body.wheelWinners < 0 || body.wheelWinners > WHEEL_WINNERS_MAX) return json(400, { error: `Wheel winners: a number from 0 to ${WHEEL_WINNERS_MAX}.` });
        set.wheelWinners = body.wheelWinners;
    }
    if (body.wheelLabel !== undefined) {
        if (typeof body.wheelLabel !== "string") return json(400, { error: "Invalid label" });
        const label = oneLine(body.wheelLabel);
        if (label.length > LABEL_MAX) return json(400, { error: `Keep the label to ${LABEL_MAX} characters.` });
        set.wheelLabel = label;
    }
    if (!Object.keys(set).length) return json(400, { error: "Nothing to change" });
    // An event deleted from the archive still has its entries to judge.
    if (eventId !== null && !(await db.collection("events").findOne({ id: eventId }, { projection: { _id: 0, id: 1 } }))
        && !(await db.collection(COLLECTION).findOne({ eventId }, { projection: { _id: 0, id: 1 } }))) {
        return json(404, { error: "That event is not in the archive" });
    }
    await db.collection(PRIZES).updateOne({ _id: eventId === null ? "none" : eventId },
        { $set: { ...set, resultsBy: usernameFromToken(event), resultsAt: new Date() } }, { upsert: true });
    return handleResults(event, db, q);
}

/* The event's entrants as the wheel lists them (entrantGroups), in the
   order they first entered. Its own function (30 Nov 2026, the bug scan) so
   an article's rebuild of a pre-2 Nov draw (_article-embeds.js) spins the
   same list in the same order as the Warren's preview, which reads it here. */
async function approvedEntrants(db, eventId, opts) {
    const rows = await approvedRows(db, eventId);
    /* A placed entrant (16 Dec 2026) is off the wheel: every entry under
       their name, as a winner's are. Only for the names read; an article's
       rebuild of an old draw keeps the list as it was. */
    const placedKeys = new Map();
    const placedRowsHere = rows.filter(hasPlace);
    placedRowsHere.forEach(x => {
        const key = nameFold(text(x.habboName));
        if (key && !placedKeys.has(key)) placedKeys.set(key, { name: oneLine(text(x.habboName)), place: x.place });
    });
    const skipPlaced = !!(opts && opts.withoutPlaced);
    // Nor one who won and was then rejected (lostRows).
    const lost = skipPlaced ? await lostRows(db, eventId) : [];
    lost.forEach(x => {
        const key = nameFold(text(x.habboName));
        if (key && !placedKeys.has(key)) placedKeys.set(key, { name: oneLine(text(x.habboName)), place: 0 });
    });
    const isPlaced = entrantsOf(placedRowsHere.concat(lost));
    const hasWon = entrantsOf(rows.filter(x => x.status === "winner"));
    const entrants = entrantGroups(rows).filter(g => !(skipPlaced && isPlaced(g))).map(g => ({
        name: g.name,
        entryIds: g.rows.filter(x => typeof x.id === "string").map(x => x.id),
        won: hasWon(g)
    }));
    return { entrants, truncated: rows.length >= NAMES_MAX, placed: Array.from(placedKeys.values()) };
}

/* The prize line (2 Nov 2026, the owner's): what the draw is for, shown on
   the wheel under the event's name. One line, PRIZE_MAX at most; empty
   takes it away. Kept per event, so it is the same on every device and
   comes back when the event is picked again. */
async function handlePrize(event, db, q) {
    const eventId = wheelEvent(q.event);
    if (eventId === undefined) return json(400, { error: "Which event?" });
    const body = bodyOf(event);
    if (!body || typeof body.text !== "string") return json(400, { error: "Invalid request body" });
    const prize = oneLine(body.text);
    if (prize.length > PRIZE_MAX) return json(400, { error: `Keep the prize to ${PRIZE_MAX} characters.` });
    const col = db.collection(PRIZES);
    const _id = eventId === null ? "none" : eventId;
    // The row holds the results settings too (16 Dec 2026): only the line goes.
    if (!prize) await col.updateOne({ _id }, { $unset: { text: "", setBy: "", setAt: "" } });
    else await col.updateOne({ _id }, { $set: { text: prize, setBy: usernameFromToken(event), setAt: new Date() } }, { upsert: true });
    return json(200, { prize });
}

const TAU = Math.PI * 2;

async function handleDrawList(event, db, q) {
    if (!(await hasAccount(event))) return UNAUTHORIZED;
    const eventId = wheelEvent(q.event);
    if (eventId === undefined) return json(400, { error: "Which event?" });
    // Without the replays: up to REPLAY_MAX names each, read one at a time (handleDrawOne).
    const draws = await db.collection(DRAWS).find({ eventId }, { projection: { _id: 0, replay: 0 } })
        .sort({ drawnAt: -1 }).limit(DRAW_LIST).toArray();
    const out = await disqualifiedIn(db, draws);
    draws.forEach(d => { if (out.has(d.id)) d.disqualified = true; });
    return json(200, { draws });
}
/* The draws among these whose saved winner has been rejected since (26 Dec
   2026, the owner's): their ids. Said in the log, not counted there, and
   not for an article (_article-embeds.js). */
async function disqualifiedIn(db, draws) {
    const saved = draws.filter(d => d.status === "saved" && Array.isArray(d.entryIds) && d.entryIds.length);
    if (!saved.length) return new Set();
    const gone = await db.collection(COLLECTION).find({ id: { $in: [...new Set(saved.flatMap(d => d.entryIds))] }, status: "rejected", winRejected: true },
        { projection: { _id: 0, id: 1 } }).toArray();
    const ids = new Set(gone.map(x => x.id));
    return new Set(saved.filter(d => d.entryIds.some(id => ids.has(id))).map(d => d.id));
}

// One draw, its replay included (2 Nov 2026: for an article).
async function handleDrawOne(event, db, q) {
    if (!(await hasAccount(event))) return UNAUTHORIZED;
    const id = text(q.id);
    if (!DRAW_ID.test(id)) return json(400, { error: "Which draw?" });
    const draw = await db.collection(DRAWS).findOne({ id }, { projection: { _id: 0 } });
    if (!draw) return json(404, { error: "That draw isn't in the log." });
    return json(200, { draw });
}

/* One draw into the log, the moment the wheel lands. The id is made by the
   wheel, so a retry (a lost answer, or a draw kept in the tab over an
   expired session and logged after signing in again) is the same row, not a
   second one. Who drew it is the session's account, never the body's; when,
   the wheel's own time if it is a believable one (up to a day old). */
async function handleDrawLog() {
    /* Retired (3 Nov 2026, the bug scan): a draw logged by the wheel was
       whatever the browser sent, winner included. Draws are made here now
       (handleSpin); a Warren still sending these is an old copy. */
    return json(410, { error: "This Warren page is out of date: reload it, then spin again." });
}

/* THE DRAW IS MADE HERE (3 Nov 2026, the bug scan: the winner used to be
   picked in the browser and logged as sent, so a signed-in account could
   log any name). SPIN sends the wheel as it stands: its slices in order,
   each a name with the entry ids behind it (none for a name typed in by
   hand). Every slice with entries must be that name's approved entries for
   this event, each name once; then the winner, the spot inside their slice
   and the spin's numbers are chosen here with crypto.randomInt, the draw
   goes in the log as it is, and the wheel only animates what it is told.
   Which names are on the wheel stays the host's (unticked, past winners
   left out, typed by hand); who wins does not. The id is the wheel's, so a
   retry gets the same draw back, never a second roll. */
const SPIN_SLICES_MAX = 2000;
const WheelDrawShared = require("../../js/wheel-draw.js").WheelDraw;
async function handleSpin(event, db, q) {
    const id = text(q.id);
    if (!DRAW_ID.test(id)) return json(400, { error: "Which draw?" });
    const body = bodyOf(event);
    if (!body) return json(400, { error: "Invalid request body" });
    const eventId = wheelEvent(body.eventId);
    if (eventId === undefined) return json(400, { error: "Which event?" });
    const draws = db.collection(DRAWS);
    const prior = await draws.findOne({ id }, { projection: { _id: 0 } });
    if (prior) return json(200, { draw: prior, plan: planOf(prior) });

    if (!Array.isArray(body.slices) || !body.slices.length || body.slices.length > SPIN_SLICES_MAX) {
        return json(400, { error: "There's nobody on the wheel." });
    }
    const slices = [];
    const seen = new Set();
    for (const s of body.slices) {
        if (!s || typeof s !== "object" || Array.isArray(s)) return json(400, { error: "Invalid wheel" });
        const name = oneLine(text(s.name));
        const key = nameFold(name);
        if (!name || !key || name.length > HABBO_NAME_MAX) return json(400, { error: "A name on the wheel isn't one the draw can use." });
        if (seen.has(key)) return json(400, { error: `${name} is on the wheel twice. Refresh the wheel.`, stale: true });
        seen.add(key);
        const entryIds = entryIdList(s.entryIds === undefined ? [] : s.entryIds);
        if (!entryIds) return json(400, { error: "Invalid entry ids" });
        slices.push({ name, key, entryIds });
    }
    /* Every entry named must be this event's, approved (or a past winner's),
       and its slice's entrant's: the name's own, or the same account's under
       another spelling (entrantGroups, 18 Dec 2026). */
    const allIds = slices.flatMap(s => s.entryIds);
    // No more ids between them than the names read can hand out (ENTRY_IDS_MAX).
    if (allIds.length > NAMES_MAX) return json(400, { error: "Invalid entry ids" });
    const approved = await approvedRows(db, eventId);
    if (allIds.length) {
        const groups = entrantGroups(approved);
        const groupOf = new Map(), idGroup = new Map();
        groups.forEach(g => {
            g.keys.forEach(k => groupOf.set(k, g));
            g.rows.forEach(r => idGroup.set(r.id, g));
        });
        const onWheel = new Set();
        for (const s of slices) {
            if (!s.entryIds.length) continue;
            const g = s.group = groupOf.get(s.key);
            if (!g || !s.entryIds.every(eid => idGroup.get(eid) === g)) {
                return json(409, { error: `${s.name}'s entries have changed since the wheel was filled. Refresh the wheel and spin again.`, stale: true });
            }
            // One entrant, one slice: a wheel filled before their second name was approved.
            if (onWheel.has(g)) return json(409, { error: `${s.name} is on the wheel twice, under two names. Refresh the wheel and spin again.`, stale: true });
            onWheel.add(g);
        }
    }
    /* Placed entrants are not drawn, and the wheel stops at the event's
       number of winners (16 Dec 2026, the owner's). */
    const placed = approved.filter(hasPlace);
    const isPlaced = entrantsOf(placed);
    const onPlaced = slices.find(s => (s.group && isPlaced(s.group)) || placed.some(p => nameFold(text(p.habboName)) === s.key));
    if (onPlaced) return json(409, { error: `${onPlaced.name} has a top place, so they're not on the wheel. Refresh the wheel and spin again.`, stale: true });
    // Nor a winner since rejected, by any entry of theirs or by name.
    const lost = await lostRows(db, eventId);
    const hasLost = entrantsOf(lost);
    const out = lost.length && slices.find(s => (s.group && hasLost(s.group)) || lost.some(x => nameFold(text(x.habboName)) === s.key));
    if (out) return json(409, { error: `${out.name} won and was then rejected, so they're not on the wheel. Refresh the wheel and spin again.`, stale: true });
    /* Nor one marked "Not in the room" since, on another device (26 Dec 2026,
       the bug scan): by their newest draw, unless the host has put them back
       (`putBack`, the draws ticked past). As markAway in js/prize-wheel.js. */
    if (Array.isArray(body.putBack)) {
        const log = await draws.find({ eventId }, { projection: { _id: 0, id: 1, name: 1, entryIds: 1, status: 1, reason: 1 } }).sort({ drawnAt: -1 }).limit(DRAW_LIST).toArray();
        const newest = new Map();
        log.forEach((r, i) => ["n:" + nameFold(text(r.name))].concat((r.entryIds || []).map(e => "e:" + e)).forEach(k => { if (!newest.has(k)) newest.set(k, i); }));
        const gone = slices.find(s => {
            const at = ["n:" + s.key].concat(s.entryIds.map(e => "e:" + e)).map(k => newest.get(k)).filter(i => i !== undefined);
            const r = at.length ? log[Math.min(...at)] : null;
            return r && r.status === "void" && r.reason === "absent" && !body.putBack.includes(r.id);
        });
        if (gone) return json(409, { error: `${gone.name} has been marked as not in the room. Refresh the wheel and spin again.`, stale: true });
    }
    /* Past winners left out (26 Dec 2026): a wheel filled on another device
       before a win still had them. Names typed in by hand are the host's. */
    if (body.leaveOutWinners === true) {
        const hasWon = entrantsOf(approved.filter(x => x.status === "winner"));
        const again = slices.find(s => s.group && hasWon(s.group));
        if (again) return json(409, { error: `${again.name} has won already. Refresh the wheel and spin again.`, stale: true });
    }
    const { wheelWinners } = await resultsOf(db, eventId);
    if (wheelWinners > 0 && await wheelWinnerCount(db, eventId) >= wheelWinners) {
        return json(409, { error: `All ${wheelWinners} wheel winner${wheelWinners === 1 ? " is" : "s are"} picked. Raise the number in Event Entries to draw more.` });
    }
    const prize = oneLine(text(body.prize));
    if (prize.length > PRIZE_MAX) return json(400, { error: "Invalid prize" });
    if (await draws.countDocuments({ eventId }) >= DRAWS_PER_EVENT) return json(429, { error: "That event's draw log is full." });

    const n = slices.length;
    const unit = () => crypto.randomInt(0, 1 << 30) / (1 << 30);
    const win = crypto.randomInt(0, n);
    const where = (win + 0.14 + 0.72 * unit()) * TAU / n;
    const turns = 6 + crypto.randomInt(0, 3);
    const decel = 8.6 + 1.6 * unit();
    // Where the wheel was resting: only where the animation starts, never who wins.
    const fromSaid = Number(body.from);
    const from = Number.isFinite(fromSaid) && Math.abs(fromSaid) <= TAU ? fromSaid : 0;
    const winner = slices[win];
    const row = {
        id, eventId, name: winner.name, entryIds: winner.entryIds, byHand: !winner.entryIds.length, onWheel: n,
        leftOutWinners: body.leftOutWinners === true, prize,
        // The wheel as it spun, for an article's replay (at most REPLAY_MAX slices, the spin's own limit).
        ...(n <= REPLAY_MAX ? { replay: {
            names: slices.map(s => s.name), colours: slices.map((s, i) => WheelDrawShared.jewelIndex(i, n)),
            win, from, where, turns, decel
        } } : {}),
        plan: { win, from, where, turns, decel },
        status: "drawn", drawnBy: usernameFromToken(event), drawnAt: new Date(), loggedAt: new Date(), byServer: true
    };
    await draws.updateOne({ id }, { $setOnInsert: row }, { upsert: true });
    const saved = await draws.findOne({ id }, { projection: { _id: 0 } });
    return json(201, { draw: saved, plan: planOf(saved) });
}
// The spin to animate: the stored plan (the replay's numbers for a draw made before plans were kept).
function planOf(row) {
    const p = row && (row.plan || row.replay);
    return p ? { win: p.win, from: p.from, where: p.where, turns: p.turns, decel: p.decel } : null;
}

/* A draw set aside: spun again, or the winner wasn't in the room. A saved
   draw stays saved (409); voiding twice is the same answer. */
async function handleDrawVoid(event, db, q) {
    const id = text(q.id);
    if (!DRAW_ID.test(id)) return json(400, { error: "Which draw?" });
    const body = bodyOf(event);
    if (!body) return json(400, { error: "Invalid request body" });
    const reason = text(body.reason);
    if (!DRAW_REASONS.includes(reason)) return json(400, { error: "reason must be respin or absent" });
    const draws = db.collection(DRAWS);
    const res = await draws.updateOne({ id, status: "drawn" },
        { $set: { status: "void", reason, voidedBy: usernameFromToken(event), voidedAt: new Date() } });
    const row = await draws.findOne({ id }, { projection: { _id: 0 } });
    if (!row) return json(404, { error: "That draw isn't in the log." });
    if (!res.matchedCount && row.status !== "void") return json(409, { error: "That draw is saved as the winner, so it stays.", draw: row });
    return json(200, { draw: row });
}

/* Mark as Winner. EVERY approved entry the entrant has for the event, not
   just the newest (2 Nov 2026, the bug scan): marking one left the other,
   an entry and its correction, approved, and so on the next wheel. The ids
   the wheel sent must all be this event's and approved (or already
   winners); the rest of that name's approved entries for the event go with
   them. The draw, when named, is marked saved. */
async function handleWinner(event, db, q) {
    /* BY THE DRAW (3 Nov 2026, the bug scan): the winner is the draw's own
       name and entries, read here from the log, never the ids the page
       sends; and only a draw that is in the log, this event's, and drawn
       (or already saved) is saved. A voided draw, or none, marks nobody. */
    const drawId = text(q.draw);
    if (!DRAW_ID.test(drawId)) return json(400, { error: "Which draw?" });
    const draws = db.collection(DRAWS);
    const draw = await draws.findOne({ id: drawId }, { projection: { _id: 0 } });
    if (!draw) return json(404, { error: "That draw isn't in the log." });
    const body = bodyOf(event) || {};
    const said = body.eventId === undefined ? draw.eventId : wheelEvent(body.eventId);
    if (said !== draw.eventId) return json(409, { error: "That draw is from another event. Refresh the wheel.", stale: true });
    if (draw.status !== "drawn" && draw.status !== "saved") return json(409, { error: "That draw was set aside, so it can't be saved as the winner.", draw });
    const eventId = draw.eventId;
    const ids = Array.isArray(draw.entryIds) ? draw.entryIds : [];
    if (!ids.length) return json(409, { error: "A name typed in by hand has no entries to mark.", draw });
    const NO_LONGER = "One of the winner's entries is no longer approved. Refresh the wheel.";
    const entries = db.collection(COLLECTION);
    const key = nameFold(draw.name);
    /* Every approved entry of the winner's for the event: theirs by id, by
       their name however it was written, and by their account under another
       spelling (entrantGroups, 18 Dec 2026, the bug scan). */
    const approved = await approvedRows(db, eventId);
    const theirs = entrantGroups(approved).filter(g => g.keys.has(key) || g.rows.some(x => ids.includes(x.id))).flatMap(g => g.rows);
    if (!ids.every(eid => theirs.some(x => x.id === eid))) {
        return json(409, { error: NO_LONGER, draw, stale: true });
    }
    /* Checked again at saving (16 Dec 2026, the bug scan): a draw left
       unsaved in another tab could otherwise save a winner past the event's
       number, or someone given a place since the spin. */
    const already = theirs.some(x => x.status === "winner");
    const HAS_PLACE = `${draw.name} has a top place now, so they can't be a wheel winner too.`;
    if (entrantsOf(approved.filter(hasPlace))({ rows: theirs })) {
        return json(409, { error: HAS_PLACE, draw });
    }
    const limit = (await resultsOf(db, eventId)).wheelWinners;
    const ALL_PICKED = `All ${limit} wheel winner${limit === 1 ? " is" : "s are"} picked already. Raise the number in Event Entries to save this one.`;
    if (!already && limit > 0 && wheelWinners(approved).length >= limit) return json(409, { error: ALL_PICKED, draw });
    const who = usernameFromToken(event);
    const now = new Date();
    const res = await entries.updateMany(
        { eventId, status: "reviewed", id: { $in: theirs.map(x => x.id) }, place: { $in: [null, 0] } },
        { $set: { status: "winner", reviewedBy: who, reviewedAt: now } }
    );
    /* LOOKED AT AGAIN, now it's written (26 Dec 2026, the bug scan): two winners
       saved at once went past the event's number, and one rejected or given a
       place at the same moment left the log saying "saved" with nobody a
       winner. Put back as they were, and refused, unless it holds. Past the
       number, the latest gives way and an earlier one waits for that; a win is
       kept only once no more than the number are seen, as in keepsPlace. */
    const undo = async () => {
        for (const x of already ? [] : theirs.filter(y => y.status === "reviewed")) {
            await entries.updateOne({ id: x.id, status: "winner" }, {
                $set: { status: "reviewed", ...(x.reviewedBy ? { reviewedBy: x.reviewedBy } : {}), ...(x.reviewedAt ? { reviewedAt: x.reviewedAt } : {}) },
                ...(x.reviewedBy && x.reviewedAt ? {} : { $unset: { ...(x.reviewedBy ? {} : { reviewedBy: "" }), ...(x.reviewedAt ? {} : { reviewedAt: "" }) } })
            });
        }
    };
    // Rejected as a winner since the spin, or as this was saved: no win on any entry of theirs.
    const LOST = `${draw.name} won and was then rejected, so they can't be saved as a winner.`;
    const hasLost = async () => entrantsOf(await lostRows(db, eventId))({ rows: theirs });
    const mine = g => g.rows.some(x => theirs.some(y => y.id === x.id));
    const wonAt = g => Math.min(...g.rows.filter(x => x.status === "winner").map(x => new Date(x.reviewedAt || 0).getTime()));
    for (let go = 0; ; go++) {
        const rows = await approvedRows(db, eventId);
        const own = rows.filter(x => theirs.some(y => y.id === x.id));
        if (await hasLost()) {
            await undo();
            if (already) await entries.updateMany({ eventId, status: "winner", id: { $in: theirs.map(x => x.id) } }, { $set: { status: "reviewed" } });
            return json(409, { error: LOST, draw, stale: true });
        }
        if (entrantsOf(rows.filter(hasPlace))({ rows: theirs })) { await undo(); return json(409, { error: HAS_PLACE, draw }); }
        if (!own.some(x => x.status === "winner")) return json(409, { error: NO_LONGER, draw, stale: true });
        const won = wheelWinners(rows);
        if (already || !(limit > 0) || won.length <= limit) break;
        const rank = won.sort((a, b) => wonAt(a) - wonAt(b) || (a.rows[0].id < b.rows[0].id ? -1 : 1)).findIndex(mine);
        if (rank >= limit || go >= PLACE_TRIES) { await undo(); return json(409, { error: ALL_PICKED, draw }); }
        await new Promise(r => setTimeout(r, 40 + Math.floor(Math.random() * 60)));
    }
    const logged = await draws.updateOne({ id: drawId, status: "drawn" }, { $set: { status: "saved", savedBy: who, savedAt: now } });
    if (!logged.matchedCount) {
        // Set aside while it was being saved.
        const late = await draws.findOne({ id: drawId }, { projection: { _id: 0 } });
        if (!late || late.status !== "saved") { await undo(); return json(409, { error: "That draw was set aside, so it can't be saved as the winner.", draw: late || draw }); }
    }
    return json(200, { marked: res.modifiedCount || 0, draw: await draws.findOne({ id: drawId }, { projection: { _id: 0 } }) });
}

// --------------------------------------------------------------- handler

exports.handler = async (event) => {
    // Before anything is waited for: a busy database can't make an entry late (26 Dec 2026).
    const arrived = Date.now();
    let db;
    try {
        db = await getDb();
        // Built by the requests that write, not by an anonymous read.
        if (event.httpMethod !== "GET") await ensureIndexes(db);
    } catch (e) {
        console.error("event-entries: database connection failed", e);
        return json(503, { error: UNSAVED });
    }
    const q = event.queryStringParameters || {};

    try {
        // The wheel's reads are one query each (2 Nov 2026); the list's
        // own read, every minute, does the sweep.
        if (event.httpMethod === "GET" && q.names === "1") return await handleNames(event, db, q);
        if (event.httpMethod === "GET" && q.action === "draws") return await handleDrawList(event, db, q);
        if (event.httpMethod === "GET" && q.action === "draw") return await handleDrawOne(event, db, q);
        if (event.httpMethod === "GET" && q.action === "pulse") return await handlePulse(event, db);
        if (event.httpMethod === "GET" && q.action === "results") return await handleResults(event, db, q);

        // Not for the form's own ask: hundreds at once as entries open (26 Dec 2026).
        if (event.httpMethod === "POST" || (event.httpMethod === "GET" && q.action !== "open")) await forgetOldSenders(db);

        if (event.httpMethod === "POST") return await handlePost(event, db, arrived);

        if (event.httpMethod === "GET") {
            if (q.action === "open") {
                const state = await entryState(db);
                /* A time set in the Warren is told only as "ask again by
                   then", never more than ten minutes ahead (16 Dec 2026):
                   the form still opens on the minute, and the time stays
                   unannounced. */
                const own = !state.ev ? null : state.ev.shut === "before" ? state.ev.opensAt : !state.ev.shut ? state.ev.closesAt : null;
                const change = [own ? { at: Date.parse(own), quiet: !!state.ev.quiet } : null, state.next || null].filter(Boolean)
                    .sort((a, b) => a.at - b.at || Number(b.quiet) - Number(a.quiet))[0];
                /* A FEW SECONDS AT THE EDGE (26 Dec 2026, the opening rush): every
                   form open asks as entries open, and each ask ran the function
                   and held database connections, of which there are 500. The same
                   answer for everybody, so one is kept OPEN_EDGE_S, and never
                   past a change that is coming: it is gone by two seconds before
                   it, even if the edge counts its copy's time over again. One
                   worked out before a change and answered after it isn't kept.
                   A change made in the Warren shows within those seconds, and
                   every send is judged by the setting itself. */
                const keep = Math.min(OPEN_EDGE_S, change ? Math.floor((change.at - Date.now() - 2000) / 2000) : OPEN_EDGE_S);
                const changesAt = !change ? null : new Date(change.quiet ? Math.min(change.at, Date.now() + 10 * 60 * 1000) : change.at).toISOString();
                const answer = json(200, {
                    event: state.ev ? { id: state.ev.id, title: state.ev.title } : null,
                    closed: state.closed,
                    album: state.album,
                    ...(state.closed ? { message: state.message } : {}),
                    // When the answer next changes by itself, so an open form can ask again then.
                    ...(changesAt ? { changesAt } : {}),
                    /* That moment is this event's opening (26 Dec 2026, the opening
                       rush): the form opens by itself then, and needn't wait for
                       an answer from a busy database to do it. */
                    ...(changesAt && state.closed && state.ev && state.ev.shut === "before" && Date.parse(changesAt) === change.at ? { opens: true } : {})
                });
                // `action` alone names it: a made-up parameter is no way round the copy.
                if (keep > 0) Object.assign(answer.headers, { "Netlify-CDN-Cache-Control": `public, durable, s-maxage=${keep}`, "Netlify-Vary": "query=action" });
                return answer;
            }
            return await handleList(event, db, q);
        }

        if (event.httpMethod !== "PUT" && event.httpMethod !== "DELETE") return json(405, { error: "Method not allowed" });
        if (!(await canWrite(event))) return await refuseWrite(event);

        if (event.httpMethod === "PUT") {
            if (q.action === "open") return await handleOpen(event, db);
            if (q.action === "album") return await handleAlbum(event, db, q);
            if (q.action === "draw") return await handleDrawLog();
            if (q.action === "spin") return await handleSpin(event, db, q);
            if (q.action === "void-draw") return await handleDrawVoid(event, db, q);
            if (q.action === "winner") return await handleWinner(event, db, q);
            if (q.action === "prize") return await handlePrize(event, db, q);
            if (q.action === "results") return await handleResultsSave(event, db, q);
            if (q.action === "times") return await handleTimes(event, db, q);
            if (q.action) return json(400, { error: "Unknown action" });
            const id = text(q.id);
            if (!id) return json(400, { error: "Missing entry id" });
            return await handleReview(event, db, id);
        }

        // DELETE: the picture first — a row without its picture is harmless,
        // a picture no row points at is litter nothing will ever sweep.
        const id = text(q.id);
        if (!id) return json(400, { error: "Missing entry id" });
        const entries = db.collection(COLLECTION);
        const row = await entries.findOne({ id }, { projection: { _id: 0, id: 1, image: 1, album: 1, status: 1, eventId: 1 } });
        if (!row) return json(404, { error: "No such entry" });
        const key = row.image && typeof row.image.key === "string" ? row.image.key : "";
        // A single entry's small copy (16 Dec 2026) goes with it.
        const smallKey = row.image && typeof row.image.smallKey === "string" && row.image.smallKey.startsWith(KEY_PREFIX) ? row.image.smallKey : "";
        /* A failed delete keeps the row (30 Sept 2026). The store answers a
           key that is already gone without throwing, so a throw here is the
           store being unreachable — and carrying on to delete the row made
           exactly the orphan the order above exists to prevent. The Warren
           says "Not deleted", and pressing Delete again finishes it. */
        if (row.album || key.startsWith(KEY_PREFIX) || smallKey) {
            try {
                if (row.album) await Albums.deletePictures(imagesStore(), row.id, row.album.count);
                else await Promise.all([key, smallKey].filter(k => k.startsWith(KEY_PREFIX)).map(k => imagesStore().delete(k)));
            } catch (e) {
                console.error("event-entries: picture delete failed", key, e && e.message);
                return json(503, { error: "The picture couldn't be deleted just now. Try again in a minute." });
            }
        }
        // A winner's: the win goes from their other entry too (26 Dec 2026, as in
        // review). First, so a failure here leaves Delete to be pressed again.
        const others = row.status === "winner" ? await alsoWinning(db, row.eventId, id) : [];
        if (others.length) {
            await entries.updateMany({ eventId: row.eventId, id: { $in: others }, status: "winner" },
                { $set: { status: "reviewed", reviewedBy: usernameFromToken(event), reviewedAt: new Date() } });
        }
        await entries.deleteOne({ id });
        return json(200, { deleted: id });
    } catch (e) {
        console.error("event-entries: request failed", e);
        if (isAuthUnavailable(e)) return AUTH_UNAVAILABLE;
        /* ...and so is the database dropping mid-request (1 Oct 2026), as
           bans.js, auth.js and players-admin.js tell it apart: an entrant is
           told to try again in a minute rather than that something went
           wrong with their entry, and the Warren gets the 503 it retries. */
        if (e && /^Mongo/.test(e.name || "")) {
            return event.httpMethod === "POST" ? json(503, { error: UNSAVED }) : AUTH_UNAVAILABLE;
        }
        return json(500, { error: "Something went wrong with that entry." });
    }
};

/* Failures reported to /warren's Errors tab: see withErrorReporting in
   _errors.js. Last, so it wraps the handler as finally defined above. */
exports.handler = require("./_errors").withErrorReporting("event-entries", exports.handler);
// For _article-embeds.js's rebuild of an old draw (30 Nov 2026).
exports.approvedEntrants = approvedEntrants;
exports.disqualifiedIn = disqualifiedIn;
// For event-albums.js: what a submission's link says (16 Dec 2026).
exports.standingOf = standingOf;
exports.standingFor = standingFor;
exports.resultsOf = resultsOf;
// For event-albums.js and album-sweep.js.
Object.assign(exports, { COLLECTION, IMAGE_MAX_BYTES, BODY_MAX_CHARS, text, sniff, sameOrigin, ensureIndexes, buildIndexes, entryState, withinByteQuota, habboNameOf, capsFor, keepsPlaces, indexesOnce, ROWS_MAX, sentAt });
