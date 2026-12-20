/* "One more thing..." (netlify/functions/settings.js, 18 Dec 2026) against an in-memory database: nothing here
   reaches the real one. The switch alone decides whether a visitor is sent the names, whatever the date.
   node tools/test-one-more.js */
"use strict";
const Module = require("module"), path = require("path"), assert = require("assert");
process.env.SESSION_SECRET = "test-secret-only";
let site = null;
const clone = x => x == null ? x : JSON.parse(JSON.stringify(x));
const fakes = {
    "./_db": { getDb: async () => ({ collection: () => ({ findOne: async () => clone(site), updateOne: async (f, u) => { site = { ...(site || { _id: "site" }), ...clone(u.$set) }; return { matchedCount: 1 }; } }) }) },
    "./_auth": {
        isAuthorized: e => ["admin", "viewer"].includes(e.headers["x-admin-token"]), hasAccount: async e => ["admin", "viewer"].includes(e.headers["x-admin-token"]),
        canWrite: async e => e.headers["x-admin-token"] === "admin", refuseWrite: async () => ({ statusCode: 403, headers: {}, body: "{}" }),
        UNAUTHORIZED: { statusCode: 401, headers: {}, body: "{}" }, AUTH_UNAVAILABLE: { statusCode: 503, headers: {}, body: "{}" }, isAuthUnavailable: () => false
    },
    "./_errors": { withErrorReporting: (n, f) => f }
};
const load0 = Module._load;
Module._load = function (req, parent, ...r) { if (fakes[req] && parent && /netlify[\\/]functions/.test(parent.filename)) return fakes[req]; return load0.call(this, req, parent, ...r); };
const real = Date.now; let day = Date.UTC(2026, 11, 19);
Date.now = () => day + (real() % 1000);
const fn = require(path.join(__dirname, "..", "netlify", "functions", "settings.js"));
const call = async (method, body, token = "admin") => {
    day += 5000;        // past the few seconds an answer is kept for
    const r = await fn.handler({ httpMethod: method, headers: { host: "x.test", "x-admin-token": token }, queryStringParameters: {}, body: body && JSON.stringify(body), path: "/" });
    return { status: r.statusCode, body: JSON.parse(r.body), text: r.body, headers: r.headers };
};
const bare = (o) => { const { at, ...rest } = o; return rest; };      // the Warren's answer has the stamp too
const OFF = { on: false, hosts: [], colours: [] }, OWN = ["#ffcc5c", "#6bff94", "#ff80c7"];
(async () => {
    assert.deepStrictEqual((await call("GET", null, "")).body.oneMore, OFF, "nothing set is off");
    assert.strictEqual((await call("PUT", { oneMoreOn: true })).status, 400, "no names, no switching on");
    assert.strictEqual((await call("PUT", { oneMoreHosts: ["A"] }, "")).status, 401);
    assert.strictEqual((await call("PUT", { oneMoreHosts: ["A"] }, "viewer")).status, 403);
    for (const bad of ["A", [1], ["x".repeat(25)], Array.from({ length: 9 }, (x, i) => "n" + i)]) assert.strictEqual((await call("PUT", { oneMoreHosts: bad })).status, 400);
    assert.strictEqual((await call("PUT", { oneMoreOn: "yes" })).status, 400);
    let r = await call("PUT", { oneMoreHosts: [" HostOne ", "HostTwo", "", "HostOne", "<b>Three"] });
    assert.deepStrictEqual(bare(r.body.oneMore), { on: false, hosts: ["HostOne", "HostTwo", "bThree"], colours: OWN });
    // Two tabs (20 Dec 2026): a save from a page that read older names is refused, with the newer ones.
    const first = r.body.oneMore.at;
    assert.ok(first, "the Warren is told when");
    r = await call("PUT", { oneMoreHosts: ["HostOne", "HostTwo", "bThree", "Four"], oneMoreBase: first });
    assert.strictEqual(r.status, 200); const second = r.body.oneMore.at; assert.notStrictEqual(second, first);
    r = await call("PUT", { oneMoreHosts: ["HostOne"], oneMoreBase: first });
    assert.strictEqual(r.status, 409, "an older tab"); assert.deepStrictEqual(r.body.oneMore.hosts, ["HostOne", "HostTwo", "bThree", "Four"]);
    assert.strictEqual((await call("PUT", { oneMoreHosts: ["HostOne"], oneMoreBase: 5 })).status, 400);
    r = await call("PUT", { oneMoreHosts: ["HostOne", "HostTwo", "bThree"], oneMoreBase: second });
    assert.strictEqual(r.status, 200, "its own stamp"); assert.ok(!JSON.stringify((await call("GET", null, "")).body).includes(r.body.oneMore.at), "visitors are not told");
    delete site.oneMoreColours;          // names saved before there were colours
    r = await call("PUT", { oneMoreOn: true });
    assert.strictEqual(r.body.oneMore.on, true);
    r = await call("GET", null, "");
    assert.deepStrictEqual(r.body.oneMore, { on: true, hosts: ["HostOne", "HostTwo", "bThree"], colours: OWN }, "on is on for a visitor on the 19th");
    r = await call("GET", null, "admin");
    assert.strictEqual(r.body.oneMore.hosts.length, 3, "the Warren sees them"); assert.match(JSON.stringify(r.headers), /no-store/);
    // Their colours: one to a name, kept with it, and by a Warren that does not know of them.
    for (const bad of ["#ffffff", ["#ffffff"], ["#ffffff", "red"], ["#ffffff", 1]]) assert.strictEqual((await call("PUT", { oneMoreHosts: ["A", "B"], oneMoreColours: bad })).status, 400);
    assert.strictEqual((await call("PUT", { oneMoreColours: ["#ffffff"] })).status, 400, "not without the names");
    r = await call("PUT", { oneMoreHosts: ["HostTwo", "", "HostOne", "HostTwo"], oneMoreColours: ["#AA0011", "#000000", "#00bb22", "#123456"] });
    assert.deepStrictEqual(bare(r.body.oneMore), { on: true, hosts: ["HostTwo", "HostOne"], colours: ["#aa0011", "#00bb22"] });
    r = await call("PUT", { oneMoreHosts: ["HostOne", "HostNew", "HostTwo"] });
    assert.deepStrictEqual(r.body.oneMore.colours, ["#00bb22", "#6bff94", "#aa0011"], "each keeps its own");
    assert.strictEqual((await call("PUT", { oneMoreHosts: [] })).status, 400, "not emptied while on");
    for (const on of [true, false]) {
        await call("PUT", { oneMoreOn: on });
        for (const d of [1, 20, 25, 40, 200]) {
            day = Date.UTC(2026, 11, d, 12);
            r = await call("GET", null, "");
            assert.strictEqual(r.body.oneMore.on, on, `${on ? "on" : "off"}, December ${d}`);
            assert.strictEqual(r.text.includes("HostOne"), on, "the names go out only while it is on");
        }
    }
    assert.deepStrictEqual(bare((await call("PUT", { oneMoreHosts: [] })).body.oneMore), OFF);
    console.log("one more thing: ok");
})().catch(e => { console.error(e); process.exit(1); });
