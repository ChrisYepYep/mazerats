/* EVENT ALBUMS (11 Dec 2026, the owner's): an event entry of many
   pictures instead of one, for the events the Warren sets to take them, seen
   by anybody with its link, /submission/<token>.
   People are told "submission", never "album" (the owner's, 11 Dec 2026).

   An album is an event_entries row like any other, judged, drawn and deleted
   as one, with `album` beside its `image` (the first picture, for the
   Warren's thumbnail):

     album: { token, count, bytes, gone? }

   The pictures are in the image store under entries/albums/<entry id>/,
   numbered from 01, each with a small copy ("01t") for the grid. entries/ is
   closed to the public in image.js: the only public way to one is
   event-albums.js, by the album's link, which asks the database first, so a
   deleted album's link stops working.

   Kept KEEP_DAYS after the event ends, then the pictures go and the row stays
   with `gone` set: it may have won, and the draw log names it.

   Here: what event-albums.js (sending and viewing), event-entries.js (the
   Warren) and album-sweep.js (the clean-up) all need. */
const crypto = require("crypto");

/* How many pictures an event's submission may have: the Warren's number for
   that event (22 Dec 2026, the owner's), or ALBUM_MAX when none is set.
   ALBUM_CEILING is the most that can be set, and so the most any row has. */
const ALBUM_MAX = 40;
const ALBUM_LEAST = 2;
const ALBUM_CEILING = 100;
const KEEP_DAYS = 60;
const DAY_MS = 24 * 60 * 60 * 1000;
// How long an event with no usable end date runs: js/event-status.js's rule.
const DEFAULT_EVENT_MS = 3 * 60 * 60 * 1000;

const CONFIG = "event_entries_config";
const DRAFTS = "event_album_drafts";
const KEY_PREFIX = "entries/albums/";

/* No 0/O, 1/l/I, and no marks: it gets read out, and a link ending in "-"
   loses it in some apps. 16 of 55 characters is 92 bits. */
const LETTERS = "abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const TOKEN = /^[A-Za-z0-9]{16}$/;
function newToken() {
    let out = "";
    while (out.length < 16) out += LETTERS[crypto.randomInt(LETTERS.length)];
    return out;
}

const pictureKey = (id, n, small) => `${KEY_PREFIX}${id}/${String(n).padStart(2, "0")}${small ? "t" : ""}`;
function pictureKeys(id, count) {
    const keys = [];
    for (let n = 1; n <= Math.min(ALBUM_CEILING, count); n++) keys.push(pictureKey(id, n, false), pictureKey(id, n, true));
    return keys;
}

/* Every picture of one album, ten at a time. The store answers a key that is
   already gone without throwing, so a throw is the store being unreachable,
   and the caller keeps its row to try again. */
async function deletePictures(store, id, count) {
    const keys = pictureKeys(id, count);
    for (let i = 0; i < keys.length; i += 10) await Promise.all(keys.slice(i, i + 10).map(k => store.delete(k)));
}

/* An entry's pictures into the store, [{ key, bytes, contentType }], each
   tried again if it isn't taken (26 Dec 2026, the bug scan): with a launch
   night's pictures arriving at once, one short refusal was the entrant's to
   deal with. At most twice more, at odd moments so they don't all come back
   together, and none begun after TRY_AGAIN_MS: the function's own time is
   short, and the console waits ninety seconds at least. */
const TRY_AGAIN_MS = 5000;
async function storePictures(store, list) {
    const until = Date.now() + TRY_AGAIN_MS;
    await Promise.all(list.map(async p => {
        for (let go = 1; ; go++) {
            try {
                return await store.set(p.key, p.bytes, { metadata: { contentType: p.contentType } });
            } catch (e) {
                const rest = go * (300 + Math.floor(Math.random() * 700));
                if (go >= 3 || Date.now() + rest > until) throw e;
                await new Promise(r => setTimeout(r, rest));
            }
        }
    }));
}

/* An event's running time, [start, end) in ms, or null for an event with no
   usable start date. */
function spanOf(ev) {
    const start = ev && ev.date ? Date.parse(ev.date) : NaN;
    if (!Number.isFinite(start)) return null;
    let end = ev.endDate ? Date.parse(ev.endDate) : NaN;
    if (!Number.isFinite(end) || end <= start) end = start + DEFAULT_EVENT_MS;   // as js/event-status.js
    return { start, end };
}

/* When an album's pictures go: KEEP_DAYS after its event ends, as the event's
   dates stand now. Counted from when it was sent for one with no event, or
   whose event has no date or has been deleted. */
function deletesAt(row, ev) {
    const sent = new Date(row.createdAt).getTime();
    const span = spanOf(ev);
    return new Date(Math.max(sent, span ? span.end : 0) + KEEP_DAYS * DAY_MS);
}

/* Which events take albums: their ids, "none" for entries filed under no
   event. One row, so reading it is one lookup. */
const albumEvents = async db => eventsIn([await db.collection(CONFIG).findOne({ _id: "albums" })]);
// The same, from the rows of configFilter below.
function eventsIn(rows) {
    const row = rows.find(r => r && r._id === "albums");
    return row && Array.isArray(row.events) ? row.events.filter(x => typeof x === "string") : [];
}
/* The most pictures for each of these events, { id: number }. A row each, so
   two saved at once can't undo one another; kept while an event takes one
   picture, so switching it back finds the number again. */
const maxRow = id => `album-max:${id}`;
const fairMax = n => Number.isInteger(n) && n >= ALBUM_LEAST && n <= ALBUM_CEILING;
async function albumMaxes(db, ids) {
    const rows = ids.length ? await db.collection(CONFIG).find({ _id: { $in: ids.map(maxRow) } }).toArray() : [];
    const set = new Map(rows.map(r => [r._id, r.max]));
    return Object.fromEntries(ids.map(id => [id, fairMax(set.get(maxRow(id))) ? set.get(maxRow(id)) : ALBUM_MAX]));
}
/* How many pictures this event takes; 0 when it takes one, as an ordinary
   entry. From the rows of configFilter, read once for the lot (26 Dec 2026,
   the opening rush): `also` is any other row of the settings wanted with them. */
const configFilter = also => ({ $or: [{ _id: { $in: ["albums", ...also] } }, { _id: { $regex: "^album-max:" } }] });
function takenBy(rows, ev) {
    const id = ev ? ev.id : "none";
    const on = rows.find(r => r._id === "albums"), max = (rows.find(r => r._id === maxRow(id)) || {}).max;
    if (!on || !Array.isArray(on.events) || !on.events.includes(id)) return 0;
    return fairMax(max) ? max : ALBUM_MAX;
}

module.exports = {
    ALBUM_MAX, ALBUM_LEAST, ALBUM_CEILING, KEEP_DAYS, DAY_MS, CONFIG, DRAFTS, TOKEN,
    newToken, pictureKey, pictureKeys, deletePictures, storePictures, spanOf, deletesAt, albumEvents, eventsIn, albumMaxes, maxRow, fairMax, configFilter, takenBy
};
