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
     picture  { id, secret, n, dataUrl, small }  ->  200 { n }
              Picture n of count, PNG or JPG, 4MB at most, as event-entries
              takes; `small` is the page's own little copy for the grid, left
              out if it isn't a fair one. Sent again, it is written again: a
              retry never does harm.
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

   SEEING
   GET ?mine=1      The signed-in player's own albums, newest first.
   GET ?a=<token>   { name, event, count, createdAt, sentAt, deletesAt }
   GET ?a=<token>&n=<n>[&small=1]   One picture. */
const crypto = require("crypto");
const { isHidden } = require("./_hidden");
const { getDb, ensureUniqueIndex, ensureIndex } = require("./_db");
const { livePlayerFrom, playerFrom } = require("./_player");
const { clientIp, clientNet } = require("./_net");
const { writeRefusal } = require("./_bans");
const { SECURITY_HEADERS, headersFor } = require("./_headers");
const { imagesStore } = require("./_images");
const { strip } = require("./_strip-image");
const A = require("./_albums");
const E = require("./event-entries");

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
const UNSAVED = "Your pictures couldn't be saved just now. Try again in a minute.";
const LOST = "That took too long, so it has to be sent again from the start.";

// Hex only: two texts of one length can be different numbers of bytes, which timingSafeEqual throws on.
const SECRET = /^[0-9a-f]{48}$/;
const same = (a, b) => typeof a === "string" && typeof b === "string" && SECRET.test(a) && SECRET.test(b) && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));

let indexing = null;
function ensureIndexes(db) {
    if (!indexing) {
        const attempt = p => Promise.resolve().then(p).catch(e => console.error("event-albums: index unavailable", e && e.message));
        indexing = Promise.all([
            attempt(() => ensureUniqueIndex(db.collection(A.DRAFTS), "id")),
            attempt(() => ensureIndex(db.collection(A.DRAFTS), { createdAt: 1 })),
            attempt(() => ensureIndex(db.collection(E.COLLECTION), { "album.token": 1 }))
        ]);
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
        if (await drop(db, d)) over--;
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
    // Made an entry, and only the draft's own `done` was missed.
    if (await db.collection(E.COLLECTION).findOne({ id: d.id }, { projection: { _id: 0, id: 1 } })) {
        await drafts.updateOne({ id: d.id }, { $set: { done: true } });
        return true;
    }
    const res = await drafts.updateOne({
        id: d.id, done: { $exists: false }, dropped: { $exists: false },
        $or: [{ finishing: { $exists: false } }, { finishing: { $lt: new Date(Date.now() - FINISH_MS) } }]
    }, { $set: { dropped: true } });
    if (!res.matchedCount) return false;
    try { await A.deletePictures(imagesStore(), d.id, d.count); } catch (e) { console.error("event-albums: a replaced draft's pictures wait for the sweep", e && e.message); }
    return true;
}

async function start(event, db, body, pressedAt) {
    const ref = typeof body.ref === "string" && REF.test(body.ref) ? body.ref : null;
    const player = playerFrom(event);
    /* The same press, its answer lost on the way: its draft as it was begun,
       even if entries have closed since. */
    const already = async () => {
        const d = ref && await db.collection(A.DRAFTS).findOne({ id: idOf(ref) });
        if (!d) return null;
        const theirs = d.count === body.count && d.habboName === E.habboNameOf(body.habboName).name && (d.from ? d.from.id : null) === (player ? player.id : null);
        return theirs && await draftOf(db, { id: d.id, secret: d.secret }) ? json(201, { id: d.id, secret: d.secret }) : json(410, { error: LOST, restart: true });
    };
    const prior = await already();
    if (prior) return prior;

    // Open or closed as it was when Send was pressed, however long the database took to answer (26 Dec 2026).
    const state = await E.entryState(db, pressedAt.getTime());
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

    const refusal = await writeRefusal(db, event, player ? player.id : null, { game: true });
    if (refusal) return refusal;

    const ip = clientIp(event), net = clientNet(event);
    const caps = E.capsFor(db, { player, net, ev: state.ev, habboName: named.name });
    const over = await caps.before();
    if (over) return over;
    const drafts = db.collection(A.DRAFTS);
    const since = { $gte: new Date(Date.now() - DRAFT_MS) };
    const open = { createdAt: since, done: { $exists: false }, dropped: { $exists: false } };
    const mine = player ? { ...open, "from.id": player.id } : net ? { ...open, net, from: null } : null;
    const BUSY = "You have submissions that were started and not finished. Wait a while, then try again.";
    // Signed out, the ones in the way may be somebody else's on the same address.
    const FULL = player ? BUSY : "Lots of submissions are being sent from your network just now. Sign in to send yours, or try again in a little while.";
    const owns = player ? d => !!(d.from && d.from.id === player.id) : d => !d.from && d.nameKey === caps.nameKey;
    const quiet = d => !player && !d.from && !(d.heldAt && Date.now() - new Date(d.heldAt).getTime() < HELD_MS);
    const openNow = async filter => drafts.find(filter, { projection: { _id: 0, id: 1, count: 1, "from.id": 1, nameKey: 1, createdAt: 1, touchedAt: 1, heldAt: 1 } }).limit(100).toArray();
    if (mine) {
        const rows = await openNow(mine);
        if (rows.length >= DRAFTS_MINE) {
            if (await drafts.countDocuments({ ...mine, dropped: true }) >= DROPPED_MAX) return json(429, { error: BUSY });
            if (!await makeRoom(db, rows, DRAFTS_MINE, owns, quiet)) return json(429, { error: FULL });
        }
    }
    if (net) {
        const rows = await openNow({ ...open, net });
        if (rows.length >= DRAFTS_NET) {
            if (await drafts.countDocuments({ ...open, net, dropped: true }) >= DROPPED_MAX) return json(429, { error: BUSY });
            if (!await makeRoom(db, rows, DRAFTS_NET, owns, quiet)) return json(429, { error: player ? "Lots of submissions are being sent from your network just now. Try again in a little while." : FULL });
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
        from: player ? { id: player.id, name: player.name, username: player.username || null, nick: player.nick || null, verified: true } : null,
        ip, net,
        pressedAt,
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
    const kept = (!mine || await E.keepsPlace(drafts, mine, draft.id, DRAFTS_MINE)) &&
        (!net || await E.keepsPlace(drafts, { ...open, net }, draft.id, DRAFTS_NET));
    if (!kept) {
        await drafts.deleteOne({ id: draft.id });
        return json(429, { error: FULL });
    }
    return json(201, { id: draft.id, secret: draft.secret });
}

async function draftOf(db, body) {
    if (typeof body.id !== "string" || !ID.test(body.id)) return null;
    const draft = await db.collection(A.DRAFTS).findOne({ id: body.id });
    if (!draft || !same(draft.secret, body.secret)) return null;
    // Its place went to a newer one (makeRoom): the send starts again.
    if (draft.dropped) return null;
    /* Not one the hourly sweep may be deleting (16 Dec 2026, the bug scan):
       it takes drafts past DRAFT_MS, and one still taking pictures, or being
       finished, as it ran lost them after the entry had its link. A minute
       short of that, the send starts again (the console does so by itself);
       a finished one still answers with its link. */
    const now = Date.now();
    const quiet = now - new Date(draft.touchedAt || draft.createdAt).getTime();
    const age = now - new Date(draft.createdAt).getTime();
    if (!draft.done && !(quiet < DRAFT_MS - 60 * 1000 && age < DRAFT_LONGEST_MS - 60 * 1000)) return null;
    return draft;
}

const MAX_SENDS = 6;        // sends of one picture to one draft
const DATA_URL = /^data:[^;,]+;base64,([A-Za-z0-9+/=]*)$/;
const bytesOf = dataUrl => { const m = DATA_URL.exec(E.text(dataUrl)); return m ? Buffer.from(m[1], "base64") : null; };

async function picture(event, db, body) {
    const draft = await draftOf(db, body);
    if (!draft) return json(410, { error: LOST, restart: true });
    if (draft.done) return json(409, { error: "That submission has been sent already." });
    const n = body.n;
    if (!Number.isInteger(n) || n < 1 || n > draft.count) return json(400, { error: "Invalid request body" });

    const raw = bytesOf(body.dataUrl);
    if (!raw || !raw.length) return json(400, { error: `Picture ${n} is empty.`, n });
    if (raw.length > E.IMAGE_MAX_BYTES) return json(400, { error: `Picture ${n} is too big. Keep each under 4MB.`, n });
    const kind = E.sniff(raw);
    const clean = kind && strip(raw, kind.mime);
    if (!clean) return json(400, { error: `Picture ${n} couldn't be read. Use PNG or JPG.`, n });
    const littleRaw = bytesOf(body.small);
    const littleSniff = littleRaw && littleRaw.length <= SMALL_MAX ? E.sniff(littleRaw) : null;
    /* Stripped as the full picture is (13 Dec 2026, the bug scan): the small
       copy is served by the same public link, and went out with whatever
       notes (a camera's place, say) the sender's file carried. */
    const little = littleSniff ? strip(littleRaw, littleSniff.mime) : null;
    const littleKind = little ? littleSniff : null;

    /* A picture sent again (the console retries one whose answer was lost) is
       counted for only what it adds (16 Dec 2026, the bug scan): it replaces
       the one already written, which was counted when it came. */
    const before = draft.pictures && draft.pictures[n] && Number(draft.pictures[n].bytes) > 0 ? Number(draft.pictures[n].bytes) : 0;
    /* But not without end (20 Dec 2026, the bug scan): each send is written
       out again, while only its growth was counted, so one slot could be sent
       over and over for free. The console itself tries a picture 3 times. */
    const sends = draft.pictures && draft.pictures[n] ? (Number(draft.pictures[n].sends) || 1) : 0;
    if (sends >= MAX_SENDS) return json(429, { error: `Picture ${n} has been sent too many times. Start the submission again.`, n, restart: true });
    const charge = Math.max(0, clean.length - before);
    const quota = charge ? await E.withinByteQuota(db, draft.from ? `p:${draft.from.id}` : draft.net, charge, quotaFor(draft)) : () => Promise.resolve();
    if (typeof quota !== "function") {
        return json(429, { error: quota.over === "site" ? "Lots of pictures have arrived today, so the site is full up for now. Try again later."
            : "That's as many pictures as can be sent today. Try again tomorrow." });
    }
    try {
        await A.storePictures(imagesStore(), [
            { key: A.pictureKey(draft.id, n, false), bytes: clean, contentType: kind.mime },
            ...(littleKind ? [{ key: A.pictureKey(draft.id, n, true), bytes: little, contentType: littleKind.mime }] : [])
        ]);
    } catch (e) {
        await quota();
        console.error("event-albums: picture store failed", e && e.message);
        return json(503, { error: UNSAVED });
    }
    // Another picture in the place of one already here: it wasn't chosen when Send was pressed.
    const sum = crypto.createHash("sha256").update(clean).digest("hex");
    const was = draft.pictures && draft.pictures[n];
    const swapped = !!(was && was.sum && was.sum !== sum);
    await db.collection(A.DRAFTS).updateOne({ id: draft.id }, {
        $set: { [`pictures.${n}`]: { type: kind.mime, bytes: clean.length, small: Boolean(littleKind), sends: sends + 1, sum }, touchedAt: new Date(), ...(swapped ? { pressedAt: new Date() } : {}) }
    });
    return json(200, { n });
}

/* Asked again while the first is still being checked against the limits (26
   Dec 2026, the bug scan): its entry is there, but may yet be taken back, and
   the link given was then a dead one. Waits a little for it: the entry once
   it is settled, null if it was taken back, undefined if it still isn't (the
   console asks again). One whose finish stopped half way counts as settled
   after SETTLE_MS. */
const SETTLE_MS = 15 * 1000;
async function settled(db, id) {
    for (let go = 0; go < 12; go++) {
        if (go) await new Promise(r => setTimeout(r, 250));
        // The draft first: once it is done, the entry read after it is the last word.
        const d = await db.collection(A.DRAFTS).findOne({ id }, { projection: { _id: 0, done: 1, finishing: 1 } });
        const row = await db.collection(E.COLLECTION).findOne({ id });
        if (!row) return null;
        if (!d || d.done || !d.finishing || Date.now() - new Date(d.finishing).getTime() > SETTLE_MS) return row;
    }
    return undefined;
}

async function finish(event, db, body) {
    const draft = await draftOf(db, body);
    if (!draft) return json(410, { error: LOST, restart: true });
    const entries = db.collection(E.COLLECTION);
    const drafts = db.collection(A.DRAFTS);
    const answer = row => json(201, {
        token: row.album.token, count: row.album.count,
        event: row.eventId ? { id: row.eventId, title: row.eventTitle || row.eventId } : null,
        ...(row.eventId ? { correction: row.correction === true } : {})
    });
    const made = await entries.findOne({ id: draft.id });
    if (made && made.album) {
        const row = await settled(db, draft.id);
        if (row) return answer(row);
        if (row === undefined) return json(503, { error: UNSAVED });
        // Taken back: asked afresh below, for the refusal in its own words.
    }
    if (draft.done) return json(410, { error: "That submission has been deleted." });

    const missing = [];
    let bytes = 0;
    const small = [];
    for (let n = 1; n <= draft.count; n++) {
        const p = draft.pictures && draft.pictures[n];
        if (!p) { missing.push(n); continue; }
        bytes += p.bytes || 0;
        if (p.small) small.push(n);
    }
    if (missing.length) return json(409, { error: "Some of the pictures didn't arrive.", missing });

    // Banned, or signed out, since it started.
    const refusal = await writeRefusal(db, event, draft.from ? draft.from.id : null, { game: true });
    if (refusal) return refusal;

    // Claimed, so that it can't be replaced while it becomes an entry (drop).
    const claim = await drafts.updateOne({ id: draft.id, dropped: { $exists: false } }, { $set: { finishing: new Date() } });
    if (!claim.matchedCount) return json(410, { error: LOST, restart: true });

    const caps = E.capsFor(db, { player: draft.from, net: draft.net, ev: draft.ev, habboName: draft.habboName, keeps: true });
    const entry = {
        id: draft.id,
        habboName: draft.habboName,
        nameKey: caps.nameKey,
        eventId: draft.ev ? draft.ev.id : null,
        eventTitle: draft.ev ? draft.ev.title : null,
        image: { key: A.pictureKey(draft.id, 1, small.includes(1)), contentType: draft.pictures[1].type, bytes: draft.pictures[1].bytes },
        // `small`: the pictures that have a little copy.
        album: { token: A.newToken(), count: draft.count, bytes, small },
        from: draft.from,
        ip: draft.ip,
        net: draft.net,
        status: "new",
        note: "",
        // When they pressed Send (WHEN IT WAS SENT, above): forty pictures take a while to arrive.
        startedAt: draft.pressedAt || draft.createdAt || null,
        createdAt: new Date()
    };
    try {
        await entries.insertOne({ ...entry });
    } catch (e) {
        // Pressed twice: the other one made it.
        if (!e || e.code !== 11000) throw e;
        const row = await settled(db, draft.id);
        return row && row.album ? answer(row) : json(503, { error: UNSAVED });
    }
    /* Taken back, the entrant's other entry is marked again (16 Dec 2026, the
       stress test): it may have been marked the correction of this one. */
    const takeBack = () => entries.deleteOne({ id: entry.id }).then(() => caps.remark().catch(() => {}));
    let over;
    try {
        over = await caps.after(entry);
    } catch (e) {
        await takeBack().catch(() => {});
        throw e;
    }
    // Its pictures go with the draft, at the next sweep.
    if (over) {
        await takeBack();
        // To be sent again after a wait: the draft keeps its pictures and Send time, its two hours count from now.
        if (caps.canWait) await drafts.updateOne({ id: draft.id }, { $set: { touchedAt: new Date(), heldAt: new Date() } }).catch(() => {});
        return over;
    }
    /* Forgotten (player-forget.js) while it was finishing (26 Dec 2026, the bug
       scan): the draft has lost whose it was, so the entry does too. */
    try {
        const now = await drafts.findOneAndUpdate({ id: draft.id }, { $set: { done: true } }, { returnDocument: "after", projection: { _id: 0, from: 1 } });
        if (entry.from && now && !now.from) await entries.updateOne({ id: entry.id }, { $set: { from: null } });
    } catch (e) { console.error("event-albums: the draft wasn't marked done", e && e.message); }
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
        const db = await getDb();
        if (method === "GET") {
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
        if (body.op === "picture") return await picture(event, db, body);
        await Promise.all([ensureIndexes(db), E.ensureIndexes(db)]);
        if (body.op === "start") return await start(event, db, body, now);
        if (body.op === "finish") return await finish(event, db, body);
        return json(400, { error: "Invalid request body" });
    } catch (e) {
        console.error("event-albums: request failed", e);
        return json(503, { error: method === "GET" ? "The submission couldn't be opened just now. Try again in a minute." : UNSAVED });
    }
};

/* Failures reported to /warren's Errors tab: see withErrorReporting in
   _errors.js. Last, so it wraps the handler as finally defined above. */
exports.handler = require("./_errors").withErrorReporting("event-albums", exports.handler);
exports.DRAFT_MS = DRAFT_MS;
exports.DRAFT_LONGEST_MS = DRAFT_LONGEST_MS;
