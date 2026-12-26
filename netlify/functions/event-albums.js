/* /.netlify/functions/event-albums: an event entry of many pictures, sent one
   picture a request, and seen by its link (11 Dec 2026, the owner's). What an
   album is and where it is kept: _albums.js. Which event takes one, and who
   may enter it, is event-entries.js's, whose own checks are used here.

   SENDING, from the console's Event Submission (js/console-album.js). Each is
   a POST of JSON with an `op`:

     start    { habboName, count, website, ref }  ->  201 { id, secret }
              Every check an entry has: entries open, not banned, the caps,
              two entries an event. Nothing is an entry yet, only a draft.
              `ref` (24 Dec 2026): 32 hex digits, new at each press of Send.
              Asked again with it (the answer was lost), the same draft.
              Turned away for now (a limit a wait clears, or no answer from the
              database), the refusal has `pressed`: when this Send came in, signed.
              Sent back in the next `start` of the same ref, it is the Send time.
     picture  { id, secret, n, dataUrl, small }  ->  200 { n }
              Picture n of count, PNG or JPG, 4MB at most, as event-entries
              takes; `small` is the page's own little copy for the grid, left
              out if it isn't a fair one. Sent again, it is written again: a
              retry never does harm.
     pictures { id, secret, list: [{ n, dataUrl, small }, ...] }  ->  200 { sent }
              Up to eight in one request, 5.75MB of it: all taken, or none.
     finish   { id, secret }  ->  201 { token, count, event, correction }
              Or 409 { missing: [n, ...] }. The entry is made here and the
              link works from now on. It is final: the draft takes no more
              pictures. Asked again, the same answer.

   An event that closes while an album is on its way still takes it: it was
   open when the sending started. A draft never finished is deleted, pictures
   and all, once nothing has come for two hours (album-sweep.js).

   WHEN IT WAS SENT (24 Dec 2026, the owner's): places for the fastest go by
   when Send was pressed, not by when the last picture arrived. That is
   `pressedAt` on the draft and `startedAt` on the entry: this server's clock
   as `start` came in, never a time the page gives. It stays through a dropped
   connection and Send again. A changed form is a new `start` (js/console-album.js),
   and a picture sent again as a different one moves it to then, so a time
   can't be taken first and the pictures swapped after. `createdAt` is still
   when the last arrived: the limits and the deletion dates count from it.
   `album.lastAt` is when the last of its pictures did, for the Warren.

   SEEING
   GET ?mine=1      The signed-in player's own albums, newest first.
   GET ?a=<token>   { name, event, count, createdAt, sentAt, deletesAt }
   GET ?a=<token>&n=<n>[&small=1]   One picture. */
const crypto = require("crypto");
const { isHidden } = require("./_hidden");
const { getDb, patient, ensureUniqueIndex, ensureIndex } = require("./_db");
const { livePlayerFrom, playerFrom } = require("./_player");
const { clientIp, clientNet } = require("./_net");
const { writeRefusal } = require("./_bans");
const { SECURITY_HEADERS, headersFor } = require("./_headers");
const { imagesStore } = require("./_images");
const { strip } = require("./_strip-image");
const A = require("./_albums");
const E = require("./event-entries");

// A busy database is waited for (_db.js); the tests' stand-in has no such thing.
if (patient) patient();

const json = (statusCode, data) => ({
    statusCode,
    headers: { ...SECURITY_HEADERS, "Cache-Control": "no-store" },
    body: JSON.stringify(data)
});

const SMALL_MAX = 120 * 1024;
const DRAFT_MS = 2 * 60 * 60 * 1000;
// Counted from its last picture (22 Dec 2026, the bug scan): a slow send was
// dropped while still arriving. This is the most from its start.
const DRAFT_LONGEST_MS = 12 * 60 * 60 * 1000;
// Albums one sender, and one network, may have on the way at once.
const DRAFTS_MINE = 4;
const DRAFTS_NET = 12;
/* Past those, a new one takes the place of an old one (18 Dec 2026, the bug
   scan; makeRoom). Signed out, somebody else's on the same address only once
   nothing has been heard of it for this long: a picture has five minutes to
   arrive (js/api.js uploadTimeout) and the console tries it again. */
const QUIET_MS = 10 * 60 * 1000;
/* Refused at its last step until the connection's ten minutes are up, a draft
   is waiting, not given up (26 Dec 2026): nobody else's takes its place for
   this long, or it would lose its pictures and Send time as they waited. */
const HELD_MS = 15 * 60 * 1000;
// Their own need only not be this moment's: several started at once keep to the limit.
const OWN_QUIET_MS = 5 * 1000;
// Longer than a function may run: a finish begun this long ago isn't running.
const FINISH_MS = 60 * 1000;
// Replaced drafts one sender may leave for the sweep, within DRAFT_MS.
const DROPPED_MAX = 40;
/* Forty pictures at the 4MB limit is 160MB, and an entrant has two goes at an
   event. The site's own ceiling is what a whole launch night could send:
   40GB since 16 Dec 2026 (the stress test), as 500 entrants of forty
   pictures at about 1MB is 20GB, and 10GB told half of them the site was full.
   An event set to take more than forty raises it with the number (22 Dec 2026,
   the owner's): 1GB a picture, so 100GB at a hundred. */
const QUOTA = { sender: 400 * 1024 * 1024, site: 40 * 1024 * 1024 * 1024, kind: "a" };
// An event set to take more than forty has room for its own two goes (22 Dec 2026).
const quotaFor = draft => ({
    ...QUOTA,
    sender: Math.max(QUOTA.sender, 2 * draft.count * E.IMAGE_MAX_BYTES),
    site: Math.max(QUOTA.site, (draft.most || draft.count) * 1024 * 1024 * 1024)
});
const MINE_MAX = 50;
const ID = /^[0-9a-f-]{36}$/;
const REF = /^[0-9a-f]{32}$/;
// A press's draft id, the same each time it is asked, so the unique index keeps it to one.
const idOf = ref => crypto.createHash("sha256").update("event-album:" + ref).digest("hex").slice(0, 32).replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5");
/* A SEND TURNED AWAY KEEPS ITS TIME (26 Dec 2026, the second scan). A limit or
   a busy database at `start` left nothing behind, so the entrant's next Send
   was their first. The time this server saw goes back with the refusal, signed
   for that sender, press (ref), name, number of pictures and event, and good
   for as long as a draft is. Only this server can make one, and it holds the
   moment a real Send came in, so nobody can be earlier than they were; one
   from before the event opened, or for another event, is not taken (start). */
const pressMac = (event, body, at, ev) => {
    const secret = process.env.SESSION_SECRET, player = playerFrom(event), net = clientNet(event);
    if (!secret || !(player || net) || typeof body.ref !== "string" || !REF.test(body.ref)) return null;
    const claims = JSON.stringify([player ? `p:${player.id}` : `n:${net}`, body.ref, E.habboNameOf(body.habboName).name || "", body.count, at, ev]);
    return crypto.createHmac("sha256", secret).update("mazerats-entry-press:1:" + claims).digest("hex");
};
// `ev`: the event's id, "" while the database hasn't said which.
function signPress(event, body, press) {
    const mac = pressMac(event, body, press.at, press.ev);
    return mac && [press.at, mac, encodeURIComponent(press.ev)].join(".");
}
function readPress(event, body, now) {
    const m = typeof body.pressed === "string" && /^(\d{13})\.([0-9a-f]{64})\.([^.]{0,600})$/.exec(body.pressed);
    if (!m) return null;
    const at = Number(m[1]);
    let ev;
    try { ev = decodeURIComponent(m[3]); } catch (e) { return null; }
    const mac = pressMac(event, body, at, ev);
    if (!mac || !crypto.timingSafeEqual(Buffer.from(mac), Buffer.from(m[2]))) return null;
    return at <= now && now - at < DRAFT_MS ? { at, ev } : null;
}
// Longer than this and `start` answers without the rest, while it still can: a function is stopped at sixty seconds.
const START_MS = 45 * 1000;
const UNSAVED = "Your pictures couldn't be saved just now. Try again in a minute.";
const LOST = "That took too long, so it has to be sent again from the start.";

// Hex only: two texts of one length can be different numbers of bytes, which timingSafeEqual throws on.
const SECRET = /^[0-9a-f]{48}$/;
const same = (a, b) => typeof a === "string" && typeof b === "string" && SECRET.test(a) && SECRET.test(b) && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));

let indexing = null;
function ensureIndexes(db) {
    if (!indexing) {
        const drafts = db.collection(A.DRAFTS);
        indexing = E.indexesOnce(db, "albums", async () => {
            let all = true;
            const attempt = p => Promise.resolve().then(p).catch(e => { all = false; console.error("event-albums: index unavailable", e && e.message); });
            await Promise.all([
                attempt(() => ensureUniqueIndex(drafts, "id")),
                attempt(() => ensureIndex(drafts, { createdAt: 1 })),
                // Open ones, for each start: hundreds are on the way on an opening night.
                attempt(() => ensureIndex(drafts, { net: 1, createdAt: 1 })),
                attempt(() => ensureIndex(drafts, { "from.id": 1, createdAt: 1 })),
                attempt(() => ensureIndex(db.collection(E.COLLECTION), { "album.token": 1 })),
                attempt(async () => { if (!await E.buildIndexes(db)) all = false; })
            ]);
            return all;
        }).catch(() => {});
    }
    return indexing;
}

// ------------------------------------------------------------------ sending

/* ROOM FOR ONE MORE (18 Dec 2026, the bug scan): four sends that failed and
   were begun again locked an entrant out for up to two hours. The sender's
   own draft heard from longest ago is replaced; signed out, "own" is the same
   Habbo name on the address, and then any signed-out one gone quiet. True
   once fewer than `limit` of the `rows` are open. */
async function makeRoom(db, rows, limit, owns, quiet) {
    const heard = d => new Date(d.touchedAt || d.createdAt).getTime();
    const oldest = rows.slice().sort((a, b) => heard(a) - heard(b));
    const silent = (d, ms) => Date.now() - heard(d) > ms;
    const mayGo = oldest.filter(d => owns(d) && silent(d, OWN_QUIET_MS)).concat(oldest.filter(d => !owns(d) && quiet(d) && silent(d, QUIET_MS)));
    let over = rows.length - limit + 1;
    for (const d of mayGo) {
        if (over <= 0) break;
        if (await drop(db, d)) { d.gone = true; over--; }
    }
    return over <= 0;
}

/* One unfinished draft given up: marked first, so nothing more is taken for
   it and it can't be finished (finish claims the same way), then its pictures
   deleted. The row stays for the hourly sweep, which deletes them again: a
   picture being stored at this moment would outlive it. The day's bytes it
   used stay counted, as they do for a draft the sweep takes, so starting over
   is no way round the ceilings. */
async function drop(db, d) {
    const drafts = db.collection(A.DRAFTS);
    // Made an entry, but perhaps never checked against the limits: its own finish decides (26 Dec 2026).
    if (await db.collection(E.COLLECTION).findOne({ id: d.id }, { projection: { _id: 0, id: 1 } })) return false;
    const res = await drafts.updateOne({
        id: d.id, done: { $exists: false }, dropped: { $exists: false },
        $or: [{ finishing: { $exists: false } }, { finishing: { $lt: new Date(Date.now() - FINISH_MS) } }]
    }, { $set: { dropped: true } });
    if (!res.matchedCount) return false;
    try { await A.deletePictures(imagesStore(), d.id, d.count); } catch (e) { console.error("event-albums: a replaced draft's pictures wait for the sweep", e && e.message); }
    return true;
}

// `again`: they have an entry in already, so the page warns them before it sends (26 Dec 2026).
const begun = d => ({ id: d.id, secret: d.secret, ...(d.again ? { again: true } : {}) });
/* `press`: { at, ev }, this Send's time, moved back to the first one's when the
   page has it signed. `wait` is set on it when a refusal is one to wait out. */
async function start(event, db, body, press) {
    const ref = typeof body.ref === "string" && REF.test(body.ref) ? body.ref : null;
    const player = playerFrom(event);
    /* The same press, its answer lost on the way: its draft as it was begun,
       even if entries have closed since. */
    const already = async () => {
        const d = ref && await db.collection(A.DRAFTS).findOne({ id: idOf(ref) });
        if (!d) return null;
        const theirs = d.count === body.count && d.habboName === E.habboNameOf(body.habboName).name && (d.from ? d.from.id : null) === (player ? player.id : null);
        return theirs && inTime(d) ? json(201, begun(d)) : json(410, { error: LOST, restart: true });
    };
    // Open or closed as it was when Send was pressed, however long the database took to answer (26 Dec 2026).
    const first = readPress(event, body, press.at);
    let [prior, state] = await Promise.all([already(), E.entryState(db, first ? first.at : press.at)]);
    if (prior) return prior;
    if (first && (state.closed || (first.ev && first.ev !== (state.ev ? state.ev.id : "none")))) {
        // Not open then, or for another event: this Send is the first that counts.
        state = await E.entryState(db, press.at);
    } else if (first) press.at = first.at;
    press.ev = state.ev ? state.ev.id : "none";
    if (state.closed) return json(403, { error: state.message, closed: true });
    if (!state.album) return json(409, { error: "This event takes one picture now. Choose it and send again.", album: false });
    // A quiet success for the honeypot; its pictures find no draft.
    if (E.text(body.website).trim()) return json(201, { id: crypto.randomUUID(), secret: crypto.randomBytes(24).toString("hex") });

    const named = E.habboNameOf(body.habboName);
    if (named.error) return json(400, { error: named.error });
    const count = body.count;
    if (!Number.isInteger(count) || count < 1) return json(400, { error: "Add some pictures of your entry." });
    // `album` has the form ask again how many it may be: the Warren may have just lowered it.
    if (count > state.album) return json(409, { error: `You can send up to ${state.album} pictures. Remove some and send again.`, album: true });

    const ip = clientIp(event), net = clientNet(event);
    // A page that sends `pressed`, even empty, keeps the time: its refusal may say so.
    const caps = E.capsFor(db, { player, net, ev: state.ev, habboName: named.name, keeps: typeof body.pressed === "string" && !!signPress(event, body, press) });
    const drafts = db.collection(A.DRAFTS);
    const since = { $gte: new Date(Date.now() - DRAFT_MS) };
    const open = { createdAt: since, done: { $exists: false }, dropped: { $exists: false } };
    const mine = player ? { ...open, "from.id": player.id } : net ? { ...open, net, from: null } : null;
    const BUSY = "You have submissions that were started and not finished. Wait a while, then try again.";
    // Signed out, the ones in the way may be somebody else's on the same address.
    const FULL = player ? BUSY : "Lots of submissions are being sent from your network just now. Sign in to send yours, or try again in a little while.";
    const owns = player ? d => !!(d.from && d.from.id === player.id) : d => !d.from && d.nameKey === caps.nameKey;
    const quiet = d => !player && !d.from && !(d.heldAt && Date.now() - new Date(d.heldAt).getTime() < HELD_MS);
    // The sender's own and the network's, in one read (26 Dec 2026, the opening rush).
    const either = [...(player ? [{ "from.id": player.id }] : []), ...(net ? [{ net }] : [])];
    const openNow = async () => (either.length ? drafts.find({ ...open, $or: either }, { projection: { _id: 0, id: 1, count: 1, net: 1, "from.id": 1, nameKey: 1, createdAt: 1, touchedAt: 1, heldAt: 1 } })
        .sort({ createdAt: 1, id: 1 }).limit(E.ROWS_MAX).toArray() : []);
    const isMine = d => (player ? !!d.from && d.from.id === player.id : !d.from && d.net === net);
    const onNet = d => !!net && d.net === net;
    // Asked together, to be answered sooner; a ban is still said first.
    const [refusal, over, rows] = await Promise.all([writeRefusal(db, event, player ? player.id : null, { game: true }), caps.before(), openNow()]);
    if (refusal) return refusal;
    if (over) { press.wait = caps.canWait; return over; }
    const later = error => { press.wait = true; return json(429, { error }); };
    if (mine) {
        const theirs = rows.filter(isMine);
        if (theirs.length >= DRAFTS_MINE) {
            if (await drafts.countDocuments({ ...mine, dropped: true }) >= DROPPED_MAX) return later(BUSY);
            if (!await makeRoom(db, theirs, DRAFTS_MINE, owns, quiet)) return later(FULL);
        }
    }
    if (net) {
        const theirs = rows.filter(d => onNet(d) && !d.gone);
        if (theirs.length >= DRAFTS_NET) {
            if (await drafts.countDocuments({ ...open, net, dropped: true }) >= DROPPED_MAX) return later(BUSY);
            if (!await makeRoom(db, theirs, DRAFTS_NET, owns, quiet)) return later(player ? "Lots of submissions are being sent from your network just now. Try again in a little while." : FULL);
        }
    }

    const draft = {
        id: ref ? idOf(ref) : crypto.randomUUID(),
        secret: crypto.randomBytes(24).toString("hex"),
        habboName: named.name,
        nameKey: caps.nameKey,
        ev: state.ev ? { id: state.ev.id, title: state.ev.title } : null,
        count,
        most: state.album,          // what the event took when it began, for the day's limit (quotaFor)
        pictures: {},
        ...(caps.again ? { again: true } : {}),
        from: player ? { id: player.id, name: player.name, username: player.username || null, nick: player.nick || null, verified: true } : null,
        ip, net,
        pressedAt: new Date(press.at),
        createdAt: new Date()
    };
    try {
        await drafts.insertOne(draft);
    } catch (e) {
        // Asked twice at once: the other one began it.
        const other = e && e.code === 11000 ? await already() : null;
        if (!other) throw e;
        return other;
    }
    /* Counted again now it's in (16 Dec 2026, the stress test): ten started at
       once all counted none before them and opened 5 to 9. The earliest keep
       theirs (event-entries.js keepsPlace); the rest are taken back. */
    if (either.length && (await E.keepsPlaces(openNow, draft.id, [...(mine ? [{ of: isMine, limit: DRAFTS_MINE }] : []), { of: onNet, limit: DRAFTS_NET }])).rule) {
        await drafts.deleteOne({ id: draft.id });
        return later(FULL);
    }
    return json(201, begun(draft));
}

/* `start`, and the Send time with any refusal that a wait clears, however it
   came about: thrown, answered 503, or not answered in START_MS. */
async function startOrWait(event, body, now) {
    const press = { at: now.getTime(), ev: "" };
    // Turned away before the first one's time was looked at: it is handed back as it was.
    const known = readPress(event, body, press.at);
    let timer, res;
    try {
        res = await Promise.race([
            getDb().then(async db => { await ensureIndexes(db); return start(event, db, body, press); }),
            new Promise(r => { timer = setTimeout(r, START_MS, null); })
        ]);
        if (!res) console.error("event-albums: start took too long");
    } catch (e) {
        console.error("event-albums: request failed", e);
    } finally {
        clearTimeout(timer);
    }
    if (!res) res = json(503, { error: UNSAVED });
    if (res.statusCode !== 503 && !(res.statusCode === 429 && press.wait)) return res;
    const pressed = signPress(event, body, press.ev || !known ? press : known);
    return pressed ? { ...res, body: JSON.stringify({ ...JSON.parse(res.body), pressed }) } : res;
}

async function draftOf(db, body) {
    if (typeof body.id !== "string" || !ID.test(body.id)) return null;
    const draft = await db.collection(A.DRAFTS).findOne({ id: body.id });
    return draft && same(draft.secret, body.secret) && inTime(draft) ? draft : null;
}
function inTime(draft) {
    // Its place went to a newer one (makeRoom): the send starts again.
    if (draft.dropped) return false;
    /* Not one the hourly sweep may be deleting (16 Dec 2026, the bug scan):
       it takes drafts past DRAFT_MS, and one still taking pictures, or being
       finished, as it ran lost them after the entry had its link. A minute
       short of that, the send starts again (the console does so by itself);
       a finished one still answers with its link. */
    const now = Date.now();
    const quiet = now - new Date(draft.touchedAt || draft.createdAt).getTime();
    const age = now - new Date(draft.createdAt).getTime();
    return !!draft.done || (quiet < DRAFT_MS - 60 * 1000 && age < DRAFT_LONGEST_MS - 60 * 1000);
}

/* Set aside from the day's bytes at a time (26 Dec 2026, the opening rush):
   the two day counters were written for every picture, half of all the calls
   an entry made. A draft now takes some for the pictures to come, about what
   the rest would need at this one's size and no more than this, and asks again
   when they are used. `paid` and `used` on the draft; never used before paid. */
const SET_ASIDE = 8 * 1024 * 1024;
const MAX_SENDS = 6;        // sends of one picture to one draft
const DATA_URL = /^data:[^;,]+;base64,([A-Za-z0-9+/=]*)$/;
const bytesOf = dataUrl => { const m = DATA_URL.exec(E.text(dataUrl)); return m ? Buffer.from(m[1], "base64") : null; };

/* One picture as it was sent, read through and cleaned, or { error } in words
   for the entrant. Before the database is asked anything: a bad one costs it nothing. */
function readPicture(p) {
    const n = p && p.n;
    if (!Number.isInteger(n) || n < 1 || n > A.ALBUM_CEILING) return { error: "Invalid request body" };
    const raw = bytesOf(p.dataUrl);
    if (!raw || !raw.length) return { error: `Picture ${n} is empty.`, n };
    if (raw.length > E.IMAGE_MAX_BYTES) return { error: `Picture ${n} is too big. Keep each under 4MB.`, n };
    const kind = E.sniff(raw);
    const clean = kind && strip(raw, kind.mime);
    if (!clean) return { error: `Picture ${n} couldn't be read. Use PNG or JPG.`, n };
    const littleRaw = bytesOf(p.small);
    const littleSniff = littleRaw && littleRaw.length <= SMALL_MAX ? E.sniff(littleRaw) : null;
    /* Stripped as the full picture is (13 Dec 2026, the bug scan): the small
       copy is served by the same public link, and went out with whatever
       notes (a camera's place, say) the sender's file carried. */
    const little = littleSniff ? strip(littleRaw, littleSniff.mime) : null;
    return { n, clean, type: kind.mime, sum: crypto.createHash("sha256").update(clean).digest("hex"), little, littleType: little ? littleSniff.mime : null };
}

/* `body.list`: several pictures in one request (26 Dec 2026, the opening
   rush), or the one picture of `body` itself. Taken together or not at all;
   the calls to the database are the same for eight as for one. */
const LIST_MAX = 8;
async function pictures(event, getDatabase, body) {
    const list = body.op === "pictures" ? body.list : [body];
    if (!Array.isArray(list) || !list.length || list.length > LIST_MAX) return json(400, { error: "Invalid request body" });
    const read = list.map(readPicture);
    const db = await getDatabase();
    const asked = Date.now();
    const draft = await draftOf(db, body);
    if (!draft) return json(410, { error: LOST, restart: true });
    if (draft.done) return json(409, { error: "That submission has been sent already." });
    if (read.some(p => p.n > draft.count) || new Set(read.map(p => p.n)).size !== read.length) return json(400, { error: "Invalid request body" });
    const bad = read.find(p => p.error);
    if (bad) return json(400, bad);

    const had = draft.pictures || {};
    /* A picture sent again (the console retries one whose answer was lost) is
       counted for only what it adds (16 Dec 2026, the bug scan): it replaces
       the one already written, which was counted when it came.
       But not without end (20 Dec 2026, the bug scan): each send is written
       out again, while only its growth was counted, so one slot could be sent
       over and over for free. */
    const worn = read.find(p => had[p.n] && (Number(had[p.n].sends) || 1) >= MAX_SENDS);
    if (worn) return json(429, { error: `Picture ${worn.n} has been sent too many times. Start the submission again.`, n: worn.n, restart: true });
    const charge = read.reduce((sum, p) => sum + Math.max(0, p.clean.length - (had[p.n] && Number(had[p.n].bytes) || 0)), 0);
    const ask = bytes => E.withinByteQuota(db, draft.from ? `p:${draft.from.id}` : draft.net, bytes, quotaFor(draft));
    const full = quota => json(429, { error: quota.over === "site" ? "Lots of pictures have arrived today, so the site is full up for now. Try again later."
        : "That's as many pictures as can be sent today. Try again tomorrow." });
    const need = charge - Math.max(0, (Number(draft.paid) || 0) - (Number(draft.used) || 0));
    let aside = 0, quota = () => Promise.resolve();
    if (need > 0) {
        const rest = Math.max(1, draft.count - Object.keys(had).length);
        aside = Math.max(need, Math.min(SET_ASIDE, Math.ceil(charge / read.length) * rest));
        quota = await ask(aside);
        // Near the limit there may be room for these alone.
        if (typeof quota !== "function" && aside > need) quota = await ask(aside = need);
        if (typeof quota !== "function") return full(quota);
    }
    /* The database failing from here on gives back what was set aside (26 Dec
       2026, the review): it stayed counted, up to 8MB a try, until the sender's
       day was spent on pictures never kept. */
    try {
        const drafts = db.collection(A.DRAFTS);
        /* Another picture in the place of one already here: it wasn't chosen when
           Send was pressed. Its time is moved before it is stored, and not while
           the send is being finished (26 Dec 2026, the second scan: one that landed
           as `finish` ran had the old time). */
        if (read.some(p => had[p.n] && had[p.n].sum && had[p.n].sum !== p.sum)) {
            const moved = await drafts.updateOne({
                id: draft.id, done: { $exists: false }, dropped: { $exists: false },
                $or: [{ finishing: { $exists: false } }, { finishing: { $lt: new Date(Date.now() - FINISH_MS) } }]
            }, { $set: { pressedAt: new Date() } });
            if (!moved.matchedCount) { await quota(); return json(409, { error: "That submission has been sent already." }); }
        }
        let ms = Date.now() - asked;
        try {
            await A.storePictures(imagesStore(), read.flatMap(p => [
                { key: A.pictureKey(draft.id, p.n, false), bytes: p.clean, contentType: p.type },
                ...(p.little ? [{ key: A.pictureKey(draft.id, p.n, true), bytes: p.little, contentType: p.littleType }] : [])
            ]));
        } catch (e) {
            await quota();
            console.error("event-albums: picture store failed", e && e.message);
            return json(503, { error: UNSAVED });
        }
        const set = { touchedAt: new Date() };
        for (const p of read) {
            const was = had[p.n];
            set[`pictures.${p.n}`] = { type: p.type, bytes: p.clean.length, small: Boolean(p.little), sends: (was ? Number(was.sends) || 1 : 0) + 1, sum: p.sum, at: was && was.sum === p.sum && was.at ? was.at : new Date() };
        }
        const wrote = Date.now();
        const now = await drafts.findOneAndUpdate({ id: draft.id }, { $set: set, $inc: { used: charge, paid: aside } }, { returnDocument: "after", projection: { _id: 0, used: 1, paid: 1 } });
        ms += Date.now() - wrote;
        quota = () => Promise.resolve();        // on the draft now, as `paid`
        // Several arriving together counted on the same bytes: the rest is asked for now, and without it these aren't kept.
        const owed = now ? now.used - now.paid : 0;
        if (owed > 0) {
            const more = await ask(owed);
            if (typeof more !== "function") {
                await drafts.updateOne({ id: draft.id }, { $unset: Object.fromEntries(read.map(p => [`pictures.${p.n}`, ""])), $inc: { used: -charge } });
                return full(more);
            }
            quota = more;
            await drafts.updateOne({ id: draft.id }, { $inc: { paid: owed } });
        }
        // `ms`: how long the database took, for the page to go slower when it is busy (js/console-album.js).
        return json(200, { ...(body.op === "pictures" ? { sent: read.map(p => p.n) } : { n: read[0].n }), ms });
    } catch (e) {
        await quota();
        throw e;
    }
}

/* ONE FINISH AT A TIME, AND ONLY IT DECIDES (26 Dec 2026, the second scan).
   Pressed twice, the second waits for what the first decides: a link given
   while it was still being checked was a dead one when the entry was taken
   back. Whoever is finishing holds the draft (`finishing`, `claim`) and marks
   it `done` once the entry has passed every limit; only then is a link given.
   One that stopped half way loses its hold after SETTLE_MS, and the next takes
   up the entry it left and checks it itself, so none is kept unchecked; the
   slow one, back later, finds its hold gone and changes nothing. */
const SETTLE_MS = 15 * 1000;

async function finish(event, db, body) {
    const draft = await draftOf(db, body);
    if (!draft) return json(410, { error: LOST, restart: true });
    const entries = db.collection(E.COLLECTION);
    const drafts = db.collection(A.DRAFTS);
    const again = () => json(503, { error: UNSAVED });
    const answer = row => json(201, {
        token: row.album.token, count: row.album.count,
        event: row.eventId ? { id: row.eventId, title: row.eventTitle || row.eventId } : null,
        ...(row.eventId ? { correction: row.correction === true } : {})
    });
    const sent = async () => {
        const row = await entries.findOne({ id: draft.id });
        return row && row.album ? answer(row) : json(410, { error: "That submission has been deleted." });
    };
    if (draft.done) return sent();

    const missing = [];
    for (let n = 1; n <= draft.count; n++) if (!(draft.pictures && draft.pictures[n])) missing.push(n);
    if (missing.length) return json(409, { error: "Some of the pictures didn't arrive.", missing });

    // Banned, or signed out, since it started.
    const refusal = await writeRefusal(db, event, draft.from ? draft.from.id : null, { game: true });
    if (refusal) return refusal;

    // Held, so that it can't be replaced while it becomes an entry (drop) and nobody else finishes it.
    const claim = crypto.randomBytes(12).toString("hex");
    let held = null;
    for (let go = 0; go < 10 && !held; go++) {
        if (go) {
            await new Promise(r => setTimeout(r, 300));
            const d = await drafts.findOne({ id: draft.id }, { projection: { _id: 0, done: 1, dropped: 1 } });
            if (!d || d.dropped) return json(410, { error: LOST, restart: true });
            if (d.done) return sent();
        }
        held = await drafts.findOneAndUpdate({
            id: draft.id, done: { $exists: false }, dropped: { $exists: false },
            $or: [{ finishing: { $exists: false } }, { finishing: { $lt: new Date(Date.now() - SETTLE_MS) } }]
        }, { $set: { finishing: new Date(), claim } }, { returnDocument: "after" });
    }
    if (!held) return again();
    const mine = { id: draft.id, claim, done: { $exists: false } };
    // Let go, for whoever asks next. `set`: what else it leaves on the draft.
    const letGo = set => drafts.updateOne(mine, { ...(set ? { $set: set } : {}), $unset: { finishing: "", claim: "" } });

    let bytes = 0, lastAt = null;
    const small = [];
    for (let n = 1; n <= held.count; n++) {
        const p = held.pictures[n];
        // Taken out since it was looked at (the day's bytes ran out).
        if (!p) { await letGo(); return json(409, { error: "Some of the pictures didn't arrive.", missing: [n] }); }
        bytes += p.bytes || 0;
        if (p.small) small.push(n);
        if (p.at && (!lastAt || p.at > lastAt)) lastAt = p.at;
    }
    const caps = E.capsFor(db, { player: held.from, net: held.net, ev: held.ev, habboName: held.habboName, keeps: true });
    let entry = {
        id: held.id,
        habboName: held.habboName,
        nameKey: caps.nameKey,
        eventId: held.ev ? held.ev.id : null,
        eventTitle: held.ev ? held.ev.title : null,
        image: { key: A.pictureKey(held.id, 1, small.includes(1)), contentType: held.pictures[1].type, bytes: held.pictures[1].bytes },
        // `small`: the pictures that have a little copy. `lastAt`: when the last picture came in.
        album: { token: A.newToken(), count: held.count, bytes, small, ...(lastAt ? { lastAt } : {}) },
        from: held.from,
        ip: held.ip,
        net: held.net,
        status: "new",
        note: "",
        // When they pressed Send (WHEN IT WAS SENT, above): forty pictures take a while to arrive.
        startedAt: held.pressedAt || held.createdAt || null,
        createdAt: new Date()
    };
    try {
        await entries.insertOne({ ...entry });
    } catch (e) {
        // Left there by one that stopped half way: taken up as it is, and checked like any other.
        const left = e && e.code === 11000 ? await entries.findOne({ id: held.id }) : null;
        if (!left || !left.album) { await letGo().catch(() => {}); throw e; }
        entry = left;
    }
    /* Taken back, the entrant's other entry is marked again (16 Dec 2026, the
       stress test): it may have been marked the correction of this one. False
       when the hold is gone, and the entry somebody else's to decide. */
    const takeBack = async () => {
        const res = await drafts.updateOne(mine, { $set: { finishing: new Date() } });
        if (!res.matchedCount) return false;
        const go = () => entries.deleteOne({ id: entry.id });
        await go().catch(() => new Promise(r => setTimeout(r, 400)).then(go));
        await caps.remark().catch(() => {});
        return true;
    };
    let over;
    try {
        over = await caps.after(entry);
    } catch (e) {
        await takeBack().then(ok => ok && letGo()).catch(() => {});
        throw e;
    }
    // Its pictures go with the draft, at the next sweep.
    if (over) {
        if (!await takeBack()) return again();
        // To be sent again after a wait: the draft keeps its pictures and Send time, its two hours count from now.
        await letGo(caps.canWait ? { touchedAt: new Date(), heldAt: new Date() } : null).catch(() => {});
        return over;
    }
    /* Marked before its link is given. Not marked, it is asked for again: the
       next finish finds the entry here and checks it. */
    const mark = () => drafts.findOneAndUpdate(mine, { $set: { done: true } }, { returnDocument: "after", projection: { _id: 0, from: 1 } });
    const now = await mark().catch(() => mark());
    if (!now) return again();
    /* Forgotten (player-forget.js) while it was finishing (26 Dec 2026, the bug
       scan): the draft has lost whose it was, so the entry does too. */
    if (entry.from && !now.from) await entries.updateOne({ id: entry.id }, { $set: { from: null } }).catch(e => console.error("event-albums: a forgotten player's entry kept its name", e && e.message));
    return answer(entry);
}

// ------------------------------------------------------------------- seeing

async function eventsById(db, ids) {
    const list = ids.length ? await db.collection("events").find({ id: { $in: ids } }, { projection: { _id: 0, id: 1, title: 1, date: 1, endDate: 1, hidden: 1 } }).toArray() : [];
    return new Map(list.map(ev => [ev.id, ev]));
}
// A hidden event is not named (_hidden.js).
const titleOf = (row, ev) => isHidden(ev) ? null : (ev && ev.title) || row.eventTitle || null;

async function mine(event, db) {
    const player = await livePlayerFrom(db, event);
    if (!player) return json(200, { albums: [], signedIn: false });
    const rows = await db.collection(E.COLLECTION)
        .find({ "from.id": player.id, "album.token": { $exists: true }, "album.gone": { $ne: true } }, { projection: { _id: 0, eventId: 1, eventTitle: 1, album: 1, createdAt: 1, startedAt: 1 } })
        .sort({ createdAt: -1 }).limit(MINE_MAX).toArray();
    const events = await eventsById(db, [...new Set(rows.map(r => r.eventId).filter(Boolean))]);
    return json(200, {
        signedIn: true,
        albums: rows.filter(r => A.deletesAt(r, events.get(r.eventId)).getTime() > Date.now()).map(r => ({
            token: r.album.token, count: r.album.count, createdAt: r.createdAt, sentAt: E.sentAt(r),
            event: titleOf(r, events.get(r.eventId)), deletesAt: A.deletesAt(r, events.get(r.eventId))
        }))
    });
}

/* Ten minutes at the edge and an hour in a browser, not the archive
   pictures' day: a taken-down album has to be gone soon. */
const PICTURE_HEADERS = {
    "Cache-Control": "public, max-age=3600",
    "Netlify-CDN-Cache-Control": "public, durable, s-maxage=600",
    "Netlify-Vary": "query=a|n|small",
    "X-Robots-Tag": "noindex"
};
const noPicture = (code, words) => ({ statusCode: code, headers: headersFor("text/plain; charset=utf-8", { "Cache-Control": "no-store" }), body: words });

async function see(db, q) {
    const wantsPicture = q.n !== undefined;
    const no = () => (wantsPicture ? noPicture(404, "Not found") : json(404, { error: "There's no submission here." }));
    if (!A.TOKEN.test(String(q.a))) return no();
    const row = await db.collection(E.COLLECTION).findOne({ "album.token": q.a },
        { projection: { _id: 0, id: 1, habboName: 1, eventId: 1, eventTitle: 1, album: 1, createdAt: 1, startedAt: 1, status: 1, place: 1, reason: 1, "from.id": 1 } });
    if (!row || !row.album) return no();
    const gone = () => (wantsPicture ? no() : json(410, { error: "This submission's pictures have been deleted.", gone: true }));
    if (row.album.gone) return gone();
    /* Past the day the page gives, and only waiting for the hourly sweep (26
       Dec 2026, the bug scan). None is due within KEEP_DAYS of being sent, so
       a picture's request doesn't read the event until then. */
    if (Date.now() - new Date(row.createdAt).getTime() >= A.KEEP_DAYS * A.DAY_MS) {
        const ev = row.eventId ? (await eventsById(db, [row.eventId])).get(row.eventId) : null;
        if (A.deletesAt(row, ev).getTime() <= Date.now()) return gone();
    }

    if (!wantsPicture) {
        const [ev, results] = await Promise.all([
            row.eventId ? eventsById(db, [row.eventId]).then(m => m.get(row.eventId)) : null,
            E.standingFor(db, row)
        ]);
        return json(200, {
            name: row.habboName, event: titleOf(row, ev), count: row.album.count,
            createdAt: row.createdAt, sentAt: E.sentAt(row), deletesAt: A.deletesAt(row, ev),
            // ENTRY PENDING, ENTRY APPROVED, 1ST PLACE... (16 Dec 2026; "" for none).
            standing: results,
            // A rejected entry's comment, said under the pill.
            ...(row.status === "rejected" && row.reason ? { reason: String(row.reason) } : {})
        });
    }
    const n = /^\d{1,3}$/.test(q.n) ? Number(q.n) : 0;
    if (n < 1 || n > row.album.count) return no();
    const small = q.small === "1" && (row.album.small || []).includes(n);
    const read = () => imagesStore().getWithMetadata(A.pictureKey(row.id, n, small), { type: "arrayBuffer" });
    let found;
    try {
        found = await read().catch(() => new Promise(r => setTimeout(r, 150)).then(read));
    } catch (e) {
        console.error("event-albums: picture read failed", e && e.message);
        return json(503, { error: "That picture couldn't be read just now." });
    }
    if (!found) return no();
    const type = found.metadata && found.metadata.contentType === "image/png" ? "image/png" : "image/jpeg";
    return { statusCode: 200, headers: headersFor(type, PICTURE_HEADERS), body: Buffer.from(found.data).toString("base64"), isBase64Encoded: true };
}

exports.handler = async (event) => {
    const method = event.httpMethod;
    if (method !== "GET" && method !== "POST") return json(405, { error: "Method not allowed" });
    const q = event.queryStringParameters || {};
    // Before anything is waited for: a busy database is no part of how fast they were.
    const now = new Date();
    try {
        if (method === "GET") {
            const db = await getDb();
            if (q.mine === "1") return await mine(event, db);
            return await see(db, q);
        }
        if (!E.sameOrigin(event)) return json(403, { error: "Not from this site" });
        let raw = event.body || "";
        if (event.isBase64Encoded) raw = Buffer.from(raw, "base64").toString("utf8");
        if (raw.length > E.BODY_MAX_CHARS) return json(413, { error: "That picture is too big. Keep each under 4MB." });
        let body;
        try { body = JSON.parse(raw || "{}"); } catch (e) { return json(400, { error: "Invalid request body" }); }
        if (!body || typeof body !== "object" || Array.isArray(body)) return json(400, { error: "Invalid request body" });
        if (body.op === "start") return await startOrWait(event, body, now);
        if (!["picture", "pictures", "finish"].includes(body.op)) return json(400, { error: "Invalid request body" });
        if (body.op === "picture" || body.op === "pictures") return await pictures(event, getDb, body);
        const db = await getDb();
        await ensureIndexes(db);
        return await finish(event, db, body);
    } catch (e) {
        console.error("event-albums: request failed", e);
        return json(503, { error: method === "GET" ? "The submission couldn't be opened just now. Try again in a minute." : UNSAVED });
    }
};

/* Failures reported to /warren's Errors tab: see withErrorReporting in
   _errors.js. Last, so it wraps the handler as finally defined above. */
/* Once a minute an instance (26 Dec 2026, the opening rush): a report is half
   a dozen calls to the database, and a 503 here is mostly that database being
   busy, so hundreds of them made it busier. */
const REPORT_EVERY_MS = 60 * 1000;
let failedAt = -Infinity;
const answered = async (event, ...rest) => {
    const res = await handle(event, ...rest);
    if (res.statusCode >= 500) failedAt = Date.now();
    return res;
};
const handle = exports.handler;
const reporting = require("./_errors").withErrorReporting("event-albums", answered);
exports.handler = async (event, ...rest) => (Date.now() - failedAt < REPORT_EVERY_MS
    ? await require("./_ratelimit").checkRateLimit("event-albums", event) || answered(event, ...rest)
    : reporting(event, ...rest));
exports.DRAFT_MS = DRAFT_MS;
exports.DRAFT_LONGEST_MS = DRAFT_LONGEST_MS;
