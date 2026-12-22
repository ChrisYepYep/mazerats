/* album-sweep: event albums past their time (11 Dec 2026; _albums.js).

   A SCHEDULED function (netlify.toml: hourly), never called over HTTP. Two
   jobs, oldest first, and whatever it runs out of time for waits an hour:

     - an album whose event ended sixty days ago loses its pictures, and its
       link says so. The entry itself stays, for the winners and the draw log;
     - an album started and never finished goes, pictures and all, once
       nothing has come for two hours, or twelve after it began.

   Never from a local run: netlify dev talks to the live database and the
   live store. */
const { getDb } = require("./_db");
const { imagesStore } = require("./_images");
const A = require("./_albums");
const { COLLECTION } = require("./event-entries");
const { DRAFT_MS, DRAFT_LONGEST_MS } = require("./event-albums");

const TIME_MS = 20000;

async function sweep(db, store, now = Date.now()) {
    const until = Date.now() + TIME_MS;
    const entries = db.collection(COLLECTION), drafts = db.collection(A.DRAFTS);
    const done = { albums: 0, drafts: 0 };

    const old = await drafts.find({ createdAt: { $lt: new Date(now - DRAFT_MS) }, $or: [
        { touchedAt: { $exists: false } }, { touchedAt: { $lt: new Date(now - DRAFT_MS) } }, { createdAt: { $lt: new Date(now - DRAFT_LONGEST_MS) } }
    ] }, { projection: { _id: 0, id: 1, count: 1 } })
        .sort({ createdAt: 1 }).limit(100).toArray();
    for (const d of old) {
        if (Date.now() > until) return done;
        // Finished: the pictures are the entry's now, and only the draft goes.
        if (!await entries.findOne({ id: d.id }, { projection: { _id: 0, id: 1 } })) await A.deletePictures(store, d.id, d.count);
        await drafts.deleteOne({ id: d.id });
        done.drafts++;
    }

    // None sent in the last sixty days can be due.
    const rows = await entries.find(
        { "album.token": { $exists: true }, "album.gone": { $ne: true }, createdAt: { $lt: new Date(now - A.KEEP_DAYS * A.DAY_MS) } },
        { projection: { _id: 0, id: 1, eventId: 1, createdAt: 1, album: 1 } }
    ).sort({ createdAt: 1 }).limit(2000).toArray();
    const ids = [...new Set(rows.map(r => r.eventId).filter(Boolean))];
    const events = ids.length ? await db.collection("events").find({ id: { $in: ids } }, { projection: { _id: 0, id: 1, date: 1, endDate: 1 } }).toArray() : [];
    const byId = new Map(events.map(ev => [ev.id, ev]));
    for (const r of rows) {
        if (A.deletesAt(r, byId.get(r.eventId)).getTime() > now) continue;
        if (Date.now() > until) return done;
        await A.deletePictures(store, r.id, r.album.count);
        await entries.updateOne({ id: r.id }, { $set: { "album.gone": true, image: null } });
        done.albums++;
    }
    return done;
}

exports.sweep = sweep;
exports.handler = async () => {
    if (process.env.NETLIFY_DEV === "true") return { statusCode: 200, body: JSON.stringify({ skipped: "not from netlify dev" }) };
    try {
        const done = await sweep(await getDb(), imagesStore());
        if (done.albums || done.drafts) console.log("album-sweep:", JSON.stringify(done));
        return { statusCode: 200, body: JSON.stringify(done) };
    } catch (e) {
        console.error("album-sweep: run failed", e);
        return { statusCode: 500, body: JSON.stringify({ error: "run failed" }) };
    }
};
