/* ===========================================================
   Maze Rats — a deleted maze or event's links let go (13 Dec 2026, the bug
   scan)

   A guide links one maze or event (linkKind/linkId/linkTitle, guides.js)
   and an article one of each (mazeId/eventId, articles.js). Deleting the
   record left them naming it: the guide's pill led to a 410, and the next
   save of that guide or article was refused with "isn't in the archive any
   more - pick it again". Now the DELETE in rooms.js and events.js clears
   them, the way convert.js moves them on a conversion (and, like it,
   without moving the guide's or article's own version or Updated date: a
   link to nothing is not news).

   Best-effort, after the delete: the record is gone either way, and a link
   left behind is the old behaviour, not a new fault.
   =========================================================== */
"use strict";

async function unlinkDeleted(db, kind, id) {
    const did = {};
    try {
        const res = await db.collection("guides").updateMany(
            { linkKind: kind, linkId: id },
            { $set: { linkKind: "", linkId: "", linkTitle: "" } }
        );
        did.guides = res.modifiedCount;
    } catch (e) {
        console.error(`unlink: guides naming ${kind}:${id}`, e);
        did.guides = "failed";
    }
    try {
        const field = kind === "maze" ? "mazeId" : "eventId";
        const res = await db.collection("articles").updateMany({ [field]: id }, { $set: { [field]: "" } });
        did.articles = res.modifiedCount;
    } catch (e) {
        console.error(`unlink: articles naming ${kind}:${id}`, e);
        did.articles = "failed";
    }
    /* An event's own entry times (16 Dec 2026, event-entries.js handleTimes)
       go with it (the bug scan, 16 Dec 2026): left, a deleted event's opening
       time still woke every open entry form (nextOpening there) to ask again
       for an event that no longer exists. Its prize, draws and results stay,
       as the wheel's history. */
    if (kind === "event") {
        try {
            const res = await db.collection("event_entry_prizes").updateOne(
                { _id: id, $or: [{ entryOpens: { $exists: true } }, { entryCloses: { $exists: true } }] },
                { $unset: { entryOpens: "", entryCloses: "" } }
            );
            did.entryTimes = res.modifiedCount;
        } catch (e) {
            console.error(`unlink: entry times of event:${id}`, e);
            did.entryTimes = "failed";
        }
    }
    return did;
}

module.exports = { unlinkDeleted };
