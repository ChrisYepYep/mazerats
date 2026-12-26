/* The landing page's custom spotlights (netlify/functions/_custom-spotlights.js, through settings.js and events.js)
   against an in-memory database: nothing here reaches the real one (local dev points at production Mongo).
   node tools/test-custom-spotlights.js */
"use strict";
const Module = require("module"), path = require("path"), assert = require("assert");
process.env.SESSION_SECRET = "test-secret-only";
const store = { settings: [{ _id: "site", landingState: "coming-soon" }], events: [{ id: "ev1", title: "Event one", spotlight: true, thumb: "/a.png" }, { id: "ev2", title: "Event two" }] };
const clone = x => x == null ? x : JSON.parse(JSON.stringify(x));
const get = (d, k) => k.split(".").reduce((o, p) => (o == null ? undefined : o[p]), d);
const test = (val, cond) => {
    if (cond && typeof cond === "object" && !(cond instanceof RegExp) && !Array.isArray(cond)) {
        if ("$in" in cond) return cond.$in.includes(val === undefined ? null : val);
        if ("$nin" in cond) return !cond.$nin.includes(val);
        if ("$exists" in cond) return (val !== undefined) === cond.$exists;
    }
    if (cond instanceof RegExp) return Array.isArray(val) ? val.some(v => cond.test(v)) : typeof val === "string" && cond.test(val);
    if (cond === null) return val === null || val === undefined;
    return val === cond;
};
const matches = (d, q) => Object.entries(q).every(([k, v]) => {
    if (k === "$or") return v.some(sub => matches(d, sub));
    const parts = k.split("."); if (parts.length === 2 && Array.isArray(d[parts[0]])) return d[parts[0]].some(x => test(x && x[parts[1]], v));
    return test(get(d, k), v);
});
const upd = (d, u) => { Object.entries(u.$set || {}).forEach(([k, v]) => { d[k] = clone(v); }); Object.keys(u.$unset || {}).forEach(k => { delete d[k]; }); Object.entries(u.$inc || {}).forEach(([k, v]) => { d[k] = (d[k] || 0) + v; }); };
const coll = name => (store[name] = store[name] || [], {
    find(q) { return { toArray: async () => clone(store[name].filter(d => matches(d, q))) }; },
    async findOne(q) { return clone(store[name].find(d => matches(d, q))); },
    async countDocuments(q) { return store[name].filter(d => matches(d, q)).length; },
    async updateOne(f, u, o = {}) { let d = store[name].find(x => matches(x, f)); if (!d) { if (!o.upsert) return { matchedCount: 0 }; d = { ...f }; store[name].push(d); } upd(d, u); return { matchedCount: 1 }; },
    async updateMany(f, u) { const rows = store[name].filter(x => matches(x, f)); rows.forEach(d => upd(d, u)); return { matchedCount: rows.length }; },
    async findOneAndUpdate(f, u, o = {}) { const d = store[name].find(x => matches(x, f)); if (!d) return null; const was = clone(d); upd(d, u); return o.returnDocument === "before" ? was : clone(d); },
    async bulkWrite(ops) { for (const op of ops) await this.updateOne(op.updateOne.filter, op.updateOne.update); }
});
for (const n of ["rooms", "guides", "daily_deals", "dead_end_leads", "wizard", "whats_new", "articles"]) store[n] = [];
const fakes = {
    "./_db": { getDb: async () => ({ collection: n => coll(n) }), ensureUniqueIndex: async () => {} },
    "./_db.js": { getDb: async () => ({ collection: n => coll(n) }), ensureUniqueIndex: async () => {} },
    "./_auth": {
        isAuthorized: e => ["admin", "viewer"].includes(e.headers["x-admin-token"]),
        hasAccount: async e => ["admin", "viewer"].includes(e.headers["x-admin-token"]),
        canWrite: async e => e.headers["x-admin-token"] === "admin",
        refuseWrite: async () => ({ statusCode: 403, headers: {}, body: JSON.stringify({ error: "view only" }) }),
        UNAUTHORIZED: { statusCode: 401, headers: {}, body: JSON.stringify({ error: "sign in" }) },
        AUTH_UNAVAILABLE: { statusCode: 503, headers: {}, body: "{}" }, isAuthUnavailable: () => false
    },
    "./_errors": { withErrorReporting: (n, f) => f }
};
const load0 = Module._load;
Module._load = function (req, parent, ...r) { if (fakes[req] && parent && /netlify[\\/]functions/.test(parent.filename)) return fakes[req]; return load0.call(this, req, parent, ...r); };
const FN = path.join(__dirname, "..", "netlify", "functions");
const settings = require(path.join(FN, "settings.js")), events = require(path.join(FN, "events.js"));
const CS = require(path.join(FN, "_custom-spotlights.js"));
const call = async (fn, method, body, token = "admin", qs = {}) => {
    const r = await fn.handler({ httpMethod: method, headers: { host: "x.test", "x-admin-token": token }, queryStringParameters: qs, body: body === undefined ? undefined : JSON.stringify(body), path: "/" });
    return { status: r.statusCode, body: JSON.parse(r.body), headers: r.headers || {} };
};
const PIC = "/.netlify/functions/image?key=rooms/spotlight-the-hallway/1-plaque.png";
const good = { name: "The Hallway", link: "/hallway", thumb: PIC, spotlight: true, spotlightCaption: "Walk the ^1st^ floor", spotlightColour: "#ffcc00", spotlightCaptionAt: "top" };

(async () => {
    /* links: only http(s) or one leading "/" */
    for (const ok of ["/hallway", "/event/the-launch", "/?landing", "https://example.com/x?y=1", "http://example.com"]) assert.ok(CS.cleanLink(ok), "allowed: " + ok);
    for (const bad of ["//evil.example", "/\\evil.example", "javascript:alert(1)", "JavaScript:alert(1)", "data:text/html,x", "mailto:a@b.c", "hallway", "ftp://x.y", "https://", "/a b", "/a\"b", "https://u:p@x.y", " ", "", "/" + "x".repeat(600), "https://x.y/<script>"]) assert.strictEqual(CS.cleanLink(bad), null, "refused: " + JSON.stringify(bad).slice(0, 40));
    console.log("links: ok");

    /* writes are for admins */
    let r = await call(settings, "PUT", { spotlightSave: good }, "");
    assert.strictEqual(r.status, 401, "no token");
    r = await call(settings, "PUT", { spotlightSave: good }, "viewer");
    assert.strictEqual(r.status, 403, "view only");
    assert.ok(!store.settings[0].spotlights, "nothing written by either");

    /* bad bodies refused, nothing stored */
    const refuse = async (body, why, status = 400) => { const x = await call(settings, "PUT", body); assert.strictEqual(x.status, status, why + " " + JSON.stringify(x.body)); return x; };
    await refuse({ spotlightSave: { ...good, link: "javascript:alert(1)" } }, "a javascript: link");
    await refuse({ spotlightSave: { ...good, link: "//evil.example/x" } }, "a // link");
    await refuse({ spotlightSave: { ...good, link: "" } }, "no link");
    await refuse({ spotlightSave: { ...good, thumb: "data:image/png;base64,AAAA" } }, "a data: picture");
    await refuse({ spotlightSave: { ...good, thumb: "" } }, "no picture");
    await refuse({ spotlightSave: { ...good, name: "" } }, "no name");
    await refuse({ spotlightSave: { ...good, name: "x".repeat(61) } }, "a long name");
    await refuse({ spotlightSave: { ...good, spotlightCaption: "x".repeat(81) } }, "a long caption");
    await refuse({ spotlightSave: { ...good, spotlightColour: "red" } }, "a colour that isn't hex");
    await refuse({ spotlightSave: { ...good, spotlightFrom: "2026-12-01" } }, "a zoneless date");
    await refuse({ spotlightSave: { ...good, spotlightFrom: "2026-12-02T08:00:00Z", spotlightUntil: "2026-12-01T08:00:00Z" } }, "an end before the start");
    await refuse({ spotlightSave: good, landingState: "enter" }, "a spotlight change with something else");
    await refuse({ spotlightSave: "nope" }, "not an object");
    assert.ok(!store.settings[0].spotlights || !store.settings[0].spotlights.length, "nothing stored by a refusal");
    assert.strictEqual(store.settings[0].landingState, "coming-soon", "the other settings untouched");
    console.log("validation: ok");

    /* save, list, edit */
    r = await call(settings, "PUT", { spotlightSave: { ...good, id: undefined, spotlightOrder: 3, evil: "<x>" } });
    assert.strictEqual(r.status, 200, JSON.stringify(r.body));
    const id = r.body.spotlight.id;
    assert.ok(CS.ID_RX.test(id), "the server names it");
    assert.strictEqual(r.body.spotlights.length, 1);
    assert.strictEqual(r.body.spotlight.link, "/hallway");
    assert.strictEqual(r.body.spotlight.spotlightCaption, "Walk the ^1st^ floor");
    assert.strictEqual(r.body.spotlight.spotlightOrder, undefined, "a place is the order's alone");
    assert.strictEqual(r.body.spotlight.evil, undefined, "unknown fields dropped");
    r = await call(settings, "PUT", { spotlightSave: { ...good, name: "Second", link: "https://example.com/page" } });
    const id2 = r.body.spotlight.id;
    assert.strictEqual(r.body.spotlights.length, 2);
    r = await call(settings, "PUT", { spotlightSave: { id, spotlight: false } });
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.body.spotlight.spotlight, false, "switched off");
    assert.strictEqual(r.body.spotlight.link, "/hallway", "an edit keeps what it didn't send");
    r = await call(settings, "PUT", { spotlightSave: { id, spotlight: true, link: "/hallway?from=spot" } });
    assert.strictEqual(r.body.spotlight.link, "/hallway?from=spot");
    /* two admins, one spotlight (22 Dec 2026): the second is told, with the one that stands, and may save over it */
    const openedAt = r.body.spotlight.updatedAt;
    await new Promise(res => setTimeout(res, 5));
    r = await call(settings, "PUT", { spotlightSave: { id, name: "Theirs", base: openedAt } });
    assert.strictEqual(r.status, 200); const theirs = r.body.spotlight.updatedAt;
    r = await call(settings, "PUT", { spotlightSave: { id, name: "Mine", base: openedAt } });
    assert.strictEqual(r.status, 409); assert.strictEqual(r.body.current.name, "Theirs"); assert.strictEqual(r.body.current.updatedAt, theirs);
    r = await call(settings, "PUT", { spotlightSave: { id, name: "The Hallway", base: theirs } });
    assert.strictEqual(r.status, 200); assert.strictEqual(r.body.spotlight.base, undefined);
    await refuse({ spotlightSave: { id: "nosuchone1", name: "x" } }, "an edit of one that isn't there", 404);
    await refuse({ spotlightSave: { id: "../../etc" } }, "a made-up id");

    /* the public read carries only the ones showing now, edge-cached as before (30 Nov 2026) */
    r = await call(settings, "PUT", { spotlightSave: { ...good, name: "Later", spotlightFrom: "2099-01-01T00:00:00Z" } });
    const idLater = r.body.spotlight.id;
    r = await call(settings, "PUT", { spotlightSave: { ...good, name: "Over", spotlightUntil: "2000-01-02T00:00:00Z", spotlightFrom: "2000-01-01T00:00:00Z" } });
    const idOver = r.body.spotlight.id;
    await new Promise(res => setTimeout(res, 3100));      // past settings.js's 3s memo
    r = await call(settings, "GET", undefined, "");
    assert.strictEqual(r.status, 200);
    assert.deepStrictEqual(r.body.spotlights.map(s => s.id).sort(), [id, id2].sort(), "a visitor gets only the ones on and in their dates");
    await call(settings, "PUT", { spotlightSave: { id, spotlight: false } });
    await new Promise(res => setTimeout(res, 3100));
    r = await call(settings, "GET", undefined, "");
    assert.deepStrictEqual(r.body.spotlights.map(s => s.id), [id2], "one switched off is not sent to visitors");
    await call(settings, "PUT", { spotlightSave: { id, spotlight: true } });
    assert.ok(r.body.spotlights.every(s => s.id && s.thumb && s.link && s.spotlight === true));
    assert.strictEqual(r.body.landingState, "coming-soon");
    assert.ok(/max-age|s-maxage/i.test(JSON.stringify(r.headers)), "still cached at the edge");
    /* the Warren's read, with its token: every one, never kept by the edge */
    r = await call(settings, "GET", undefined, "viewer");
    assert.strictEqual(r.body.spotlights.length, 4, "the Warren gets all four, off, later and over too");
    assert.strictEqual(r.headers["Cache-Control"], "private, no-store");
    assert.ok(!r.headers["Netlify-CDN-Cache-Control"], "not at the edge");
    r = await call(settings, "GET", undefined, "forged");
    assert.strictEqual(r.body.spotlights.length, 2, "a token that isn't an account's is a visitor (the two showing)");
    /* when to ask again (26 Dec 2026): only within ten minutes of a slide starting or ending, and never the Warren's */
    const T = Date.parse("2026-12-26T18:55:00Z"), iso = min => new Date(T + min * 60000).toISOString();
    const slides = (...l) => ({ spotlights: l.map((s, i) => ({ id: "slide0" + i, name: "s", thumb: PIC, link: "/x", spotlight: true, ...s })) });
    const at = (...l) => CS.spotlightsChangeAt(slides(...l), T);
    assert.strictEqual(at({ spotlightFrom: iso(5) }), iso(5), "a start in five minutes");
    assert.strictEqual(at({ spotlightFrom: iso(11) }), null, "a start further off isn't given away");
    assert.strictEqual(at({ spotlightUntil: iso(4) }, { spotlightFrom: iso(5) }), iso(4), "the sooner, an end counted");
    assert.strictEqual(at({ spotlightFrom: iso(5), spotlight: false }), null, "one switched off says nothing");
    assert.strictEqual(at({ spotlightFrom: iso(0), spotlightUntil: iso(9) }), iso(9), "one just started: its end");
    assert.strictEqual(at({ spotlightUntil: iso(0) }, {}), null, "one just over, and one with no dates");
    assert.strictEqual(CS.spotlightsChangeAt(null, T), null);
    const soon = new Date(Date.now() + 5 * 60000).toISOString();
    assert.strictEqual(r.body.changesAt, undefined, "nothing near: nothing said");
    r = await call(settings, "PUT", { spotlightSave: { ...good, name: "Secret", link: "/secret", spotlightFrom: soon } });
    const idSoon = r.body.spotlight.id;
    await new Promise(res => setTimeout(res, 3100));
    r = await call(settings, "GET", undefined, "");
    assert.strictEqual(r.body.changesAt, soon);
    assert.ok(!/Secret|\/secret/.test(JSON.stringify(r.body)), "the time and nothing else of it");
    assert.strictEqual((await call(settings, "GET", undefined, "viewer")).body.changesAt, undefined);
    await call(settings, "PUT", { spotlightDelete: idSoon });
    console.log("when to ask again: ok");
    await call(settings, "PUT", { spotlightDelete: idLater });
    await call(settings, "PUT", { spotlightDelete: idOver });
    console.log("save, edit, public read: ok");

    /* pictures: the site's own only (30 Nov 2026) */
    for (const bad of ["https://example.com/a.png", "http://example.com/a.png", "/.netlify/images?url=https://example.com/a.png", "/.netlify/functions/image?key=../x", "/.netlify/functions/other", "//example.com/a.png"]) {
        const x = await refuse({ spotlightSave: { ...good, thumb: bad } }, "an outside picture " + bad);
        assert.ok(/has to be uploaded/.test(x.body.error), "worded as the Warren's: " + x.body.error);
    }
    for (const ok of [PIC, "/assets/img/og-hallway.jpg", "assets/img/og-hallway.jpg"]) assert.ok(CS.sitePicture(ok), "allowed: " + ok);
    console.log("pictures: ok");

    /* the order: events and custom spotlights interleaved */
    r = await call(events, "PUT", { spotlightOrder: ["spot:" + id2, "ev1", "spot:" + id] });
    assert.strictEqual(r.status, 200, JSON.stringify(r.body));
    assert.strictEqual(store.events.find(e => e.id === "ev1").spotlightOrder, 1, "the event's place in the whole list");
    const placed = Object.fromEntries(store.settings[0].spotlights.map(s => [s.id, s.spotlightOrder]));
    assert.strictEqual(placed[id2], 0); assert.strictEqual(placed[id], 2);
    r = await call(events, "PUT", { spotlightOrder: ["spot:nosuchone1"] });
    assert.strictEqual(r.status, 409, "a deleted custom one");
    r = await call(events, "PUT", { spotlightOrder: ["spot:" + id2] }, "viewer");
    assert.strictEqual(r.status, 403, "the order is for admins too");
    r = await call(events, "PUT", { spotlightOrder: ["ev1"] });
    assert.strictEqual(r.status, 200);
    assert.ok(store.settings[0].spotlights.every(s => s.spotlightOrder === undefined), "custom ones left out lose their places");
    /* articles in the order (4 Dec 2026): placed in the whole list, unplaced when left out, a missing one refused */
    store.articles.push({ id: "art1", title: "An article", spotlight: true, rev: 3 }, { id: "art2", title: "Another" });
    r = await call(events, "PUT", { spotlightOrder: ["article:art1", "ev1", "spot:" + id] });
    assert.strictEqual(r.status, 200, JSON.stringify(r.body));
    assert.strictEqual(store.articles.find(a => a.id === "art1").spotlightOrder, 0, "the article's place in the whole list");
    assert.strictEqual(store.articles.find(a => a.id === "art1").rev, 3, "a place is not an edit");
    assert.strictEqual(store.events.find(e => e.id === "ev1").spotlightOrder, 1);
    assert.strictEqual(store.events.find(e => e.id === "article:art1"), undefined, "never taken for an event");
    r = await call(events, "PUT", { spotlightOrder: ["article:nosuch"] });
    assert.strictEqual(r.status, 409, "a deleted article");
    assert.strictEqual(store.articles.find(a => a.id === "art1").spotlightOrder, 0, "a refused order writes nothing");
    r = await call(events, "PUT", { spotlightOrder: ["ev1"] });
    assert.strictEqual(r.status, 200);
    assert.ok(store.articles.every(a => a.spotlightOrder === undefined), "articles left out lose their places");
    console.log("order: ok");

    /* the picture counts as in use */
    const upload = require(path.join(FN, "upload.js"));
    assert.strictEqual(await upload.isInUse(await fakes["./_db"].getDb(), "rooms/spotlight-the-hallway/1-plaque.png"), true, "a spotlight's picture is in use");

    /* delete */
    r = await call(settings, "PUT", { spotlightDelete: id2 }, "viewer");
    assert.strictEqual(r.status, 403);
    r = await call(settings, "PUT", { spotlightDelete: id2 });
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.body.spotlights.length, 1);
    await refuse({ spotlightDelete: id2 }, "deleted twice", 404);
    r = await call(settings, "PUT", { spotlightDelete: id });
    assert.strictEqual(r.body.spotlights.length, 0);
    assert.strictEqual(await upload.isInUse(await fakes["./_db"].getDb(), "rooms/spotlight-the-hallway/1-plaque.png"), false, "free once deleted");

    /* at most 20 */
    /* one spotlight on or off from Controls (17 Dec 2026) */
    store.guides.push({ id: "gd1", title: "A guide", spotlight: false, rev: 5 });
    const ev2 = () => store.events.find(e => e.id === "ev2");
    r = await call(events, "PUT", { spotlightSwitch: "ev2", on: true });
    assert.strictEqual(r.status, 200, JSON.stringify(r.body));
    assert.strictEqual(ev2().spotlight, true);
    assert.ok(ev2().spotlightAt && r.body.spotlightAt === ev2().spotlightAt, "stamped, so an open editor's old tick is refused");
    assert.strictEqual(ev2().title, "Event two", "nothing else touched");
    /* a form left open across a switch (18 Dec 2026): refused with the stamp it opened at, saved with the new one */
    assert.strictEqual(r.body.before, "", "never switched before");
    const opened = ev2().spotlightAt;
    const form = (spotlight, spotlightAt, details) => call(events, "PUT", { id: "ev2", title: "Event two", _baseUpdatedAt: ev2().updatedAt || "", spotlight, spotlightAt, details });
    await new Promise(res => setTimeout(res, 5));
    r = await call(events, "PUT", { spotlightSwitch: "ev2", on: false });
    assert.strictEqual(r.body.before, opened, "the stamp just before the switch");
    assert.strictEqual((await form(true, opened, "typed")).status, 409, "the old tick is not put back");
    assert.strictEqual(ev2().spotlight, false);
    assert.strictEqual((await form(false, r.body.spotlightAt, "typed")).status, 200, "the form that took the switch saves");
    assert.strictEqual(ev2().details, "typed", "with what was typed in it");
    r = await call(events, "PUT", { spotlightSwitch: "ev2", on: true });
    r = await call(events, "PUT", { spotlightSwitch: "article:art2", on: true });
    assert.strictEqual(r.status, 200);
    assert.strictEqual(store.articles.find(a => a.id === "art2").spotlight, true);
    assert.strictEqual(r.body.rev, 1, "an article's rev moves");
    r = await call(events, "PUT", { spotlightSwitch: "guide:gd1", on: true });
    assert.strictEqual(store.guides[0].spotlight, true);
    assert.strictEqual(store.guides[0].rev, 6);
    r = await call(events, "PUT", { spotlightSwitch: "ev2", on: false });
    assert.strictEqual(ev2().spotlight, false);
    assert.strictEqual((await call(events, "PUT", { spotlightSwitch: "nosuch", on: true })).status, 404);
    assert.strictEqual((await call(events, "PUT", { spotlightSwitch: "guide:nosuch", on: true })).status, 404);
    assert.strictEqual((await call(events, "PUT", { spotlightSwitch: "ev2", on: "yes" })).status, 400, "on is a boolean");
    assert.strictEqual((await call(events, "PUT", { spotlightSwitch: "ev2", on: true, title: "x" })).status, 400, "nothing else rides along");
    assert.strictEqual((await call(events, "PUT", { spotlightSwitch: "spot:" + id, on: true })).status, 400, "custom ones switch in the settings");
    assert.strictEqual((await call(events, "PUT", { spotlightSwitch: "ev2", on: true }, "viewer")).status, 403);
    assert.strictEqual(ev2().spotlight, false, "a viewer changes nothing");
    /* an event's own spotlight picture (17 Dec 2026): kept, and a script address dropped */
    r = await call(events, "PUT", { id: "ev2", spotlightImage: "/.netlify/functions/image?key=events/ev2/wide.png" });
    assert.strictEqual(r.status, 200, JSON.stringify(r.body));
    assert.strictEqual(ev2().spotlightImage, "/.netlify/functions/image?key=events/ev2/wide.png");
    r = await call(events, "PUT", { id: "ev2", spotlightImage: "javascript:alert(1)" });
    assert.strictEqual(ev2().spotlightImage, "", "a script address is dropped");
    /* another website's picture refused (18 Dec 2026), one already stored kept through an unrelated edit */
    const OUT = "https://example.com/wide.png";
    r = await call(events, "PUT", { id: "ev2", spotlightImage: OUT });
    assert.strictEqual(r.status, 400);
    assert.strictEqual(r.body.error, CS.cleanItem({ ...good, thumb: OUT }).error, "in the custom spotlights' words");
    assert.strictEqual((await call(events, "POST", { title: "New", spotlightImage: OUT })).status, 400, "nor on a new event");
    store.events.find(e => e.id === "ev2").spotlightImage = OUT;
    r = await call(events, "PUT", { id: "ev2", spotlightImage: OUT, details: "edited" });
    assert.strictEqual(r.status, 200, JSON.stringify(r.body));
    assert.strictEqual(ev2().details, "edited");
    assert.strictEqual((await call(events, "PUT", { id: "ev2", spotlightImage: "" })).status, 200, "and it can be cleared");
    console.log("spotlight switch + event spotlight picture: ok");
    for (let i = 0; i < CS.MAX_CUSTOM_SPOTLIGHTS; i++) assert.strictEqual((await call(settings, "PUT", { spotlightSave: { ...good, name: "n" + i } })).status, 200);
    await refuse({ spotlightSave: good }, "the 21st");
    console.log("delete, limit, picture in use: ok");
    console.log("ALL GOOD");
})().catch(e => { console.error(e); process.exit(1); });
