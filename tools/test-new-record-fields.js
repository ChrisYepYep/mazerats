/* A new maze or event is built from an allow-list (4 Dec 2026, the owner's, from the bug scan): NEW_ROOM_FIELDS in
   netlify/functions/rooms.js and NEW_EVENT_FIELDS in events.js. Proves, against an in-memory database (nothing here
   reaches the real one: local dev points at production Mongo):
     - every field submitForm in js/admin.js sends for a new maze / event is stored and comes back on the GET,
     - the server's own fields (slug, slugAliases, slugManual, createdAt, id, furni from the patch) are there,
     - anything else in the body (an unknown field, the server's bookkeeping, a client createdAt) is not.
   The bodies below are built the way submitForm builds them; if a field is added there, add it here and to the list.
   node tools/test-new-record-fields.js */
"use strict";
const Module = require("module"), path = require("path"), assert = require("assert");
process.env.SESSION_SECRET = "test-secret-only";
const store = { rooms: [], events: [], retired_addresses: [], settings: [{ _id: "site" }] };
const clone = x => x == null ? x : JSON.parse(JSON.stringify(x));
const matches = (d, q) => Object.entries(q || {}).every(([k, v]) => {
    if (v && typeof v === "object" && "$in" in v) return v.$in.includes(d[k] === undefined ? null : d[k]);
    if (v && typeof v === "object" && "$exists" in v) return (d[k] !== undefined) === v.$exists;
    return d[k] === v;
});
const coll = name => (store[name] = store[name] || [], {
    find(q) { const rows = () => clone(store[name].filter(d => matches(d, q))); const c = { toArray: async () => rows(), sort: () => c, limit: () => c, project: () => c }; return c; },
    async findOne(q) { return clone(store[name].find(d => matches(d, q))) || null; },
    async insertOne(doc) {
        if (store[name].some(d => d.id === doc.id)) { const e = new Error("dup"); e.code = 11000; throw e; }
        doc._id = "oid" + store[name].length; store[name].push(clone(doc)); return { insertedId: doc._id };
    },
    async updateOne() { return { matchedCount: 0 }; }, async updateMany() { return { matchedCount: 0 }; },
    async createIndex() {}, async countDocuments(q) { return store[name].filter(d => matches(d, q)).length; }
});
const fakes = {
    "./_db": { getDb: async () => ({ collection: n => coll(n) }), ensureUniqueIndex: async () => {} },
    "./_db.js": { getDb: async () => ({ collection: n => coll(n) }), ensureUniqueIndex: async () => {} },
    "./_auth": {
        isAuthorized: e => e.headers["x-admin-token"] === "admin", hasAccount: async e => e.headers["x-admin-token"] === "admin",
        canWrite: async e => e.headers["x-admin-token"] === "admin",
        refuseWrite: async () => ({ statusCode: 403, headers: {}, body: "{}" }),
        UNAUTHORIZED: { statusCode: 401, headers: {}, body: "{}" },
        AUTH_UNAVAILABLE: { statusCode: 503, headers: {}, body: "{}" }, isAuthUnavailable: () => false
    },
    "./_errors": { withErrorReporting: (n, f) => f }
};
const load0 = Module._load;
Module._load = function (req, parent, ...r) { if (fakes[req] && parent && /netlify[\\/]functions/.test(parent.filename)) return fakes[req]; return load0.call(this, req, parent, ...r); };
const FN = path.join(__dirname, "..", "netlify", "functions");
const rooms = require(path.join(FN, "rooms.js")), events = require(path.join(FN, "events.js"));
const call = async (fn, method, body, qs = {}) => {
    const r = await fn.handler({ httpMethod: method, headers: { host: "x.test", "x-admin-token": "admin" }, queryStringParameters: qs, body: body === undefined ? undefined : JSON.stringify(body), path: "/" });
    return { status: r.statusCode, body: r.body ? JSON.parse(r.body) : null };
};

const IMG = n => `/.netlify/functions/image?key=rooms/new-maze/${n}.png`;
// What the server must never take from a create, alongside the payload. Each would have been stored by `{ ...body }`
// had it not been on the old deny-list, or (the first three) even though it was not.
const JUNK = { evil: "<script>", furniComplete: true, spotlightOrder: 3, createdAt: "2001-01-01T00:00:00.000Z", updatedAt: "2001-01-01T00:00:00.000Z",
    changes: ["x"], pastChanges: [], _baseUpdatedAt: "", slugAt: "", id: "someone-elses", _id: "x", furniRev: 9, slugAliases: ["stolen"], spotlightAt: "2001-01-01T00:00:00Z", converting: "2001-01-01T00:00:00.000Z" };

(async () => {
    /* a new maze, as submitForm sends it (editId null, so `existing` is {}) */
    const maze = {
        status: "open", hotel: "ALL", tags: ["Classic", "Long"], thumb: IMG(0), description: "A maze.", details: "Some details.",
        collab: false, name: "New Maze", creator: "SomeRat",
        slug: "new-maze", _slugAuto: true,                         // form._address.payload()
        added: "2026-11", difficulty: "hard", linksReferences: "https://example.com/ref",
        gallery: [{ image: IMG(1), label: "Room 1", oldVersions: [] }],
        relatedImages: [{ image: IMG(2), label: "Map" }],
        entrance: { image: IMG(3), label: "Entrance", oldVersions: [] },
        finish: { image: IMG(4), label: "Finish", oldVersions: [] },
        furniPatch: { [IMG(1)]: { base: null, draft: { furni: [{ name: "Armchair", className: "chair_norja", url: "https://furniindex.com/x", at: [1, 2] }] } } }
    };
    let r = await call(rooms, "POST", { ...maze, ...JUNK });
    assert.strictEqual(r.status, 201, JSON.stringify(r.body));
    const storedRoom = store.rooms[0];
    for (const k of Object.keys(maze)) {
        if (k === "furniPatch" || k === "_slugAuto") continue;
        assert.deepStrictEqual(storedRoom[k], maze[k], "maze field kept: " + k);
    }
    assert.ok(storedRoom.furni && storedRoom.furni[IMG(1)], "the furni patch is applied to the new maze");
    assert.strictEqual(storedRoom.slug, "new-maze");
    assert.deepStrictEqual(storedRoom.slugAliases, [], "aliases are the server's, not the body's");
    assert.strictEqual(storedRoom.slugManual, false);
    assert.strictEqual(storedRoom.id, "new-maze", "the id is the server's");
    assert.notStrictEqual(storedRoom.createdAt, JUNK.createdAt, "createdAt is the server's");
    for (const k of ["evil", "furniComplete", "spotlightOrder", "updatedAt", "changes", "pastChanges", "_baseUpdatedAt", "slugAt", "furniRev", "spotlightAt", "furniPatch", "_slugAuto"]) {
        assert.ok(!(k in storedRoom), "maze field dropped: " + k);
    }
    assert.ok(!("_id" in r.body), "no _id in the answer");
    assert.strictEqual(r.body.name, "New Maze", "the answer is the new record");
    // And it comes back on the GET as the Warren reads it.
    r = await call(rooms, "GET", undefined, { full: "1", id: "new-maze" });
    const got = r.body && (r.body.rooms ? r.body.rooms.find(x => x.id === "new-maze") : (Array.isArray(r.body) ? r.body.find(x => x.id === "new-maze") : r.body));
    assert.ok(got, "the new maze reads back: " + JSON.stringify(r.body).slice(0, 200));
    for (const k of ["name", "creator", "added", "status", "hotel", "collab", "difficulty", "tags", "thumb", "description", "details", "linksReferences", "gallery", "relatedImages", "entrance", "finish", "slug"]) {
        assert.deepStrictEqual(got[k], maze[k], "maze field reads back: " + k);
    }
    console.log("new maze: ok");

    /* a new event, as submitForm sends it */
    const ev = {
        status: "upcoming", hotel: "ALL", tags: ["Contest"], thumb: IMG(5), description: "An event.", details: "",
        title: "New Event", host: "SomeRat", slug: "new-event", _slugAuto: true,
        date: "2026-12-20T18:00:00Z", endDate: "2026-12-20T20:00:00Z",
        spotlight: true, spotlightFrom: "2026-12-10T08:00:00Z", spotlightUntil: "2026-12-20T20:00:00Z",
        spotlightCaption: "Come along", spotlightColour: "#ebe8ff", spotlightCaptionAt: "top", spotlightCaptionAtHome: "bottom",
        ecSeason: "s2",
        article: { url: "https://www.habbo.com/community/article/1/x", title: "News", body: "<p>Hello</p>" },
        linksReferences: "", gallery: [], relatedImages: [], entrance: null, finish: null
    };
    r = await call(events, "POST", { ...ev, ...JUNK, furniPatch: maze.furniPatch });
    assert.strictEqual(r.status, 201, JSON.stringify(r.body));
    const storedEvent = store.events[0];
    for (const k of Object.keys(ev)) {
        if (k === "_slugAuto" || k === "article") continue;
        // checkSpotlight writes its instants as toISOString (milliseconds and all): the same moment.
        if (k === "spotlightFrom" || k === "spotlightUntil") { assert.strictEqual(Date.parse(storedEvent[k]), Date.parse(ev[k]), "event field kept: " + k); continue; }
        assert.deepStrictEqual(storedEvent[k], ev[k], "event field kept: " + k);
    }
    assert.ok(storedEvent.article && /Hello/.test(storedEvent.article.body), "the article is kept (sanitised)");
    assert.strictEqual(storedEvent.id, "new-event");
    assert.deepStrictEqual(storedEvent.slugAliases, []);
    assert.strictEqual(storedEvent.slugManual, false);
    for (const k of ["evil", "furniComplete", "spotlightOrder", "updatedAt", "changes", "pastChanges", "_baseUpdatedAt", "slugAt", "furniRev", "spotlightAt", "furniPatch", "furni", "_slugAuto"]) {
        assert.ok(!(k in storedEvent), "event field dropped: " + k);
    }
    assert.notStrictEqual(storedEvent.createdAt, JUNK.createdAt);
    console.log("new event: ok");

    /* a maze with only a name, as the smallest create: nothing invented */
    r = await call(rooms, "POST", { name: "Bare" });
    assert.strictEqual(r.status, 201);
    assert.deepStrictEqual(Object.keys(store.rooms[1]).filter(k => k !== "_id").sort(), ["createdAt", "id", "name", "slug", "slugAliases", "slugManual"]);
    console.log("bare maze: ok");

    console.log("test-new-record-fields: all ok");
})().catch(e => { console.error(e); process.exit(1); });
