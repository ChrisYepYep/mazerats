/* The Christmas pop-ups' and Year in Review's settings (js/festive.js, netlify/functions/settings.js; 19 Dec 2026)
   against an in-memory database: nothing here reaches the real one.   node tools/test-festive.js */
"use strict";
const Module = require("module"), path = require("path"), assert = require("assert"), fs = require("fs");
process.env.SESSION_SECRET = "test-secret-only";
let site = null;
const clone = x => x == null ? x : JSON.parse(JSON.stringify(x));
const fakes = {
    "./_db": { getDb: async () => ({ collection: () => ({ findOne: async () => clone(site),
        updateOne: async (f, u) => { if (site && "festiveAt" in f && (site.festiveAt || null) !== f.festiveAt) return { matchedCount: 0 }; site = { ...(site || { _id: "site" }), ...clone(u.$set) }; return { matchedCount: 1 }; } }) }) },
    "./_auth": { isAuthorized: e => ["admin", "viewer"].includes(e.headers["x-admin-token"]), hasAccount: async e => ["admin", "viewer"].includes(e.headers["x-admin-token"]),
        canWrite: async e => e.headers["x-admin-token"] === "admin", refuseWrite: async () => ({ statusCode: 403, headers: {}, body: "{}" }),
        UNAUTHORIZED: { statusCode: 401, headers: {}, body: "{}" }, AUTH_UNAVAILABLE: { statusCode: 503, headers: {}, body: "{}" }, isAuthUnavailable: () => false },
    "./_errors": { withErrorReporting: (n, f) => f }
};
const load0 = Module._load;
Module._load = function (req, parent, ...r) { if (fakes[req] && parent && /netlify[\\/]functions/.test(parent.filename)) return fakes[req]; return load0.call(this, req, parent, ...r); };
const RealDate = Date; let skip = 0;
const now0 = Date.now;
Date.now = () => now0() + skip;
// A save's stamp must move on too, as it would between two real ones.
global.Date = class extends RealDate { constructor(...a) { if (a.length) super(...a); else super(Date.now()); } };
const fn = require("../netlify/functions/settings.js"), F = require("../js/festive.js");
const call = async (method, body, token = "admin") => {
    skip += 5000;
    const r = await fn.handler({ httpMethod: method, headers: { host: "x.test", "x-admin-token": token }, queryStringParameters: {}, body: body && JSON.stringify(body), path: "/" });
    return { status: r.statusCode, body: JSON.parse(r.body) };
};
const on = (m, d, f = F.DEFAULTS) => F.which(f, new Date(2026, m - 1, d, 12));
(async () => {
    assert.strictEqual(typeof F.clean(F.DEFAULTS), "object", "what is written passes its own checks: " + F.clean(F.DEFAULTS));
    assert.deepStrictEqual([20, 21, 23, 24, 25, 26, 27].map(d => on(12, d)), [null, "soon", "soon", "eve", "day", "box", null]);
    // Over the new year, switched on, and the more particular one winning.
    const f = F.merge({ messages: { review: { on: true, from: "12-20", to: "01-05" } } });
    assert.deepStrictEqual([on(12, 20, f), on(12, 25, f), on(1, 5, f), on(1, 6, f)], [null, "day", null, null]);
    // The Year in Review never stands in for a Christmas message: it comes after it.
    const q = (m, d, g = f) => F.queue(g, new Date(m === 1 ? 2027 : 2026, m - 1, d, 12));
    assert.deepStrictEqual([q(12, 19), q(12, 20), q(12, 25), q(1, 5), q(12, 25, F.DEFAULTS)], [[], ["review"], ["day", "review"], ["review"], ["day"]]);
    for (const k of F.XMAS) assert.strictEqual(F.merge({ messages: { [k]: { does: "review" } } }).messages[k].does, "fireworks", "a button set to the show before 20 Dec 2026");
    const daily = F.merge({ again: "daily" }), on25 = new Date(2026, 11, 25), on26 = new Date(2026, 11, 26);
    assert.notStrictEqual(F.stamp(daily, "box", on25), F.stamp(daily, "box", on26)); assert.strictEqual(F.stamp(daily, "review", on25), F.stamp(daily, "review", on26), "its own how often");
    // The Year in Review opens in its own year and no other; the Christmas messages every year (22 Dec 2026).
    const inYear = (y, m, d, g = f) => F.queue(g, new Date(y, m - 1, d, 12)), f27 = F.merge({ messages: { review: { on: true, year: 2027, from: "12-20", to: "01-05" } } });
    assert.deepStrictEqual([inYear(2026, 12, 25), inYear(2027, 1, 5), inYear(2027, 12, 25), inYear(2026, 1, 5)], [["day", "review"], ["review"], ["day"], []]);
    assert.deepStrictEqual([inYear(2026, 12, 25, f27), inYear(2027, 12, 25, f27), inYear(2028, 1, 5, f27)], [["day"], ["day", "review"], ["review"]]);
    assert.deepStrictEqual(F.days(f).map(x => x.length), [2, 2, 2, 2, 3]); assert.strictEqual(typeof F.clean(F.merge({ messages: { review: { year: 2027 } } })), "object");
    for (const year of [2025, 2100, "2026", 2026.5]) { const w = F.merge(null); w.messages.review.year = year; assert.strictEqual(typeof F.clean(w), "string", "year " + year); }
    // Paragraphs: as written, and one long block broken up without losing a word.
    for (const k of F.KINDS) { const ps = F.paragraphs(F.DEFAULTS.messages[k].text), one = F.paragraphs(ps.join(" ")); assert.ok(ps.length > 1 && ps.every(p => p.length < 240), k); assert.strictEqual(one.join(" "), ps.join(" ")); if (k !== "review") assert.deepStrictEqual(one, ps, k); }
    assert.deepStrictEqual(F.paragraphs("Short. And sweet."), ["Short. And sweet."]); assert.strictEqual(F.paragraphs("no stops at all ".repeat(40)).length, 1);
    assert.strictEqual(F.stamp(f, "review", new Date(2026, 11, 31)), F.stamp(f, "review", new Date(2027, 0, 2)), "one run, one showing");
    assert.notStrictEqual(F.stamp(f, "day", new Date(2026, 11, 25)), F.stamp(f, "day", new Date(2027, 11, 25)), "again next year");
    assert.strictEqual(on(12, 25, F.merge({ on: false })), null);
    // The show's parts are the ones the show has.
    const scenes = fs.readFileSync(path.join(__dirname, "../js/xmas-popup.js"), "utf8").replace(/\r\n/g, "\n").split("scenes: [")[1].split("\n    };")[0];
    assert.deepStrictEqual([...scenes.matchAll(/\["(event|maze)", "([\w-]+)"/g)].map(m => m[1] + " " + m[2]), F.PARTS.map(p => p.id));

    let r = await call("GET", null, "");
    assert.strictEqual(r.body.festive, null); assert.strictEqual(r.body.festiveDays.length, 4);
    const whole = F.merge(null); whole.messages.eve.head = "Hello <b>"; whole.show.hide = ["maze snake-maze", "nonsense"];
    const put = (festive, festiveBase = (site && site.festiveAt) || "", token = "admin") => call("PUT", { festive, festiveBase }, token);
    assert.strictEqual((await put(whole, "", "nobody")).status, 401); assert.strictEqual((await put(whole, "", "viewer")).status, 403);
    r = await put(whole);
    assert.strictEqual(r.status, 200, JSON.stringify(r.body));
    assert.deepStrictEqual(r.body.festive, { messages: { eve: { head: "Hello <b>" } }, show: { hide: ["maze snake-maze"] } }, "only what changed is kept");
    assert.strictEqual((await put(whole, "")).status, 409, "over someone else's"); assert.strictEqual((await call("PUT", { festive: whole })).status, 400, "with no base");
    assert.strictEqual((await call("PUT", { festive: whole, festiveBase: "", landingState: "enter" })).status, 400, "on its own");
    const bad = [["head", ""], ["head", "x".repeat(61)], ["from", "02-30"], ["from", "13-01"], ["does", "explode"], ["on", "yes"], ["picture", "https://x.test/a.png"], ["picture", "javascript:alert(1)"], ["picture", "/.netlify/functions/image?key=rooms/../x"]];
    for (const [k, v] of bad) { const w = F.merge(null); w.messages.day[k] = v; assert.strictEqual((await put(w)).status, 400, k + " " + v); }
    for (const c of [{ show: { hide: F.PARTS.slice(0, 13).map(p => p.id) } }, { show: { volume: 0 } }, { wait: 1.5 }, { pages: "all" }]) assert.strictEqual((await put(c)).status, 400, JSON.stringify(c));
    const ok = F.merge(null); ok.messages.day.picture = "/.netlify/functions/image?key=rooms/popup-day/1-a.png"; ok.messages.day.sign = ""; ok.on = false;
    r = await put(ok);
    assert.strictEqual(r.status, 200, JSON.stringify(r.body)); assert.deepStrictEqual(r.body.festiveDays, [], "switched off, nothing to fetch");
    assert.strictEqual((await call("GET", null, "")).body.festive.messages.day.sign, "");
    r = await put(F.merge(null)); assert.strictEqual(r.body.festive, null, "back as written is nothing stored");
    site.festive = { messages: { eve: { head: 7, from: "99-99" }, zzz: 1 } };
    assert.strictEqual((await call("GET", null, "")).body.festive, null, "a bad record is left out, not served");
    console.log("festive: ok");
})().catch(e => { console.error(e); process.exit(1); });
