/* ===========================================================
   Maze Rats — a hidden event (19 Dec 2026, the owner's: a button on every
   event row in the Warren that "hides the event everywhere on the site
   including the upcoming events ticker")

   `hidden: true` on the event, set only by events.js's own request (PUT
   { eventHidden: id, hidden }), never by an ordinary save. The Warren still
   has the event whole. Nothing a visitor can ask for names it:
     events.js           left out of the public list, which is what the
                         ticker, the archive, search, the timeline, What's
                         New, the spotlight and the year in review all read
     share.js            its address is a 404, as one that never existed
     sitemap.js          not listed
     guides.js           a guide's button to it goes while it is hidden
     articles.js         and an article's, and a prize wheel's title
     whats-new.js        its notes and changes
     contributors.js     its credits
     dead-ends.js        its missing pieces
     profiles.js         its host's Event Host badge
     event-entries.js    never the event an entry is for
     event-albums.js     a submission is shown without its name
     whats-new-discord   not posted
     settings.js         its key in Recently added's pins and hidden
     convert.js          shown again first, or the maze would be public
   The links themselves are kept, so showing it again puts it all back.
   =========================================================== */
"use strict";

const FIELD = "hidden";
const isHidden = doc => !!doc && doc[FIELD] === true;
// The filter clause for "not hidden".
const NOT_HIDDEN = { [FIELD]: { $ne: true } };

/* Which of these event ids are hidden, as a Set. The events are only asked
   about when there is one to ask for; unreadable, all of them are, as
   nothing can say which are public. */
async function hiddenAmong(db, named) {
    const ids = [...new Set(named.filter(Boolean))];
    if (!ids.length) return new Set();
    try {
        const rows = await db.collection("events").find({ id: { $in: ids } }, { projection: { _id: 0, id: 1, [FIELD]: 1 } }).toArray();
        return new Set(rows.filter(isHidden).map(r => r.id));
    } catch (e) {
        console.error("hidden: events unreadable", e);
        return new Set(ids);
    }
}

/* Takes out what names a hidden event from a list about to be sent:
   `idOf(x)` is the event x names (or ""), `drop(x)` lets go of it. */
async function withoutHidden(db, list, idOf, drop) {
    const hidden = await hiddenAmong(db, list.map(idOf));
    return hidden.size ? list.map(x => (hidden.has(idOf(x)) ? drop(x) : x)) : list;
}

// The events hidden now, for answers that name several in one go. A Map of id to title.
async function hiddenEvents(db) {
    const rows = await db.collection("events").find({ [FIELD]: true }, { projection: { _id: 0, id: 1, title: 1 } }).toArray();
    return new Map(rows.map(r => [r.id, r.title || r.id]));
}

/* Every address a hidden event answers to: its id, its slug and its old ones.
   Worked out over all of them, as events.js does, since one saved before
   addresses were kept has only the one its name gives. */
async function hiddenAddresses(db) {
    const rows = await db.collection("events").find({ [FIELD]: true }, { projection: { _id: 0, id: 1 } }).toArray();
    if (!rows.length) return new Set();
    const { assignSlugs, loadRetired, PROJECTION } = require("./_slugs");
    const all = await db.collection("events").find({}, { projection: { ...PROJECTION, [FIELD]: 1 } }).toArray();
    const slugs = assignSlugs(all, "event", await loadRetired(db, "event"));
    return new Set(all.filter(isHidden).flatMap(e => [e.id, slugs.get(e.id), e.slug, ...(Array.isArray(e.slugAliases) ? e.slugAliases : [])]).filter(Boolean).map(a => String(a).toLowerCase()));
}

/* A link in written text ([words](event:id), js/guide-text.js) to a hidden
   event: just its words (20 Dec 2026, the owner's). It went to the 404. */
const LINK = /\[([^\]\n]+)\]\(((?:[^()\s]|\([^()\s]*\))+)\)/g;
/* And the same event by its full address, https://mazerats.net/event/<slug>
   (22 Dec 2026), which guide-text.js reads as the site's own: by its slug, an
   old one or its id, all of which open it. */
const NAMES_EVENT = /\]\((?:event:|https?:\/\/(?:www\.)?mazerats\.net\/event\/)/i;
const eventOf = to => {
    const m = /^(?:event:|https?:\/\/(?:www\.)?mazerats\.net\/event\/)([^/?#]+)/i.exec(to);
    if (!m) return "";
    try { return decodeURIComponent(m[1]).toLowerCase(); } catch (e) { return ""; }
};
const unlinkHidden = (text, hidden) => (typeof text !== "string" || !NAMES_EVENT.test(text) ? text
    : text.replace(LINK, (all, words, to) => { const e = eventOf(to); return e && hidden.has(e) ? words : all; }));
// Every text in a list that may hold such links, through unlinkHidden. A failed read takes every event link out.
async function unlinkAll(db, list, texts, put) {
    if (!list.some(x => texts(x).some(t => typeof t === "string" && NAMES_EVENT.test(t)))) return list;
    let hidden;
    try { hidden = await hiddenAddresses(db); } catch (e) { console.error("hidden: events unreadable", e); hidden = { has: () => true, size: 1 }; }
    return hidden.size ? list.map(x => put(x, (t) => unlinkHidden(t, hidden))) : list;
}

module.exports = { FIELD, isHidden, NOT_HIDDEN, hiddenAmong, withoutHidden, hiddenEvents, unlinkHidden, unlinkAll };
