/* The Warren's player list and the guessed Habbo (24 Dec 2026, the bug scan), on an in-memory database.
   Never touches the real one, nor Habbo Origins.
     - a view-only account is sent no Discord id, name, @username or avatar, and can't confirm a name by
       searching or sorting for it; owners and admins see all of it (players-admin.js);
     - a Habbo turned down with "That's not me", or by an admin, is never guessed for that player again,
       whatever they change their nickname to (habbo-verify.js, players-admin.js, _habbo-guess.js).
   node tools/test-players-admin.js */
"use strict";
const assert = require("assert"), path = require("path"), Module = require("module");
process.env.SESSION_SECRET = "test-only";
for (const k of Object.keys(process.env)) if (/MONGO|BLOBS/i.test(k)) delete process.env[k];

const store = {};
const clone = x => (x == null ? x : JSON.parse(JSON.stringify(x)));
const get = (d, k) => k.split(".").reduce((o, p) => (o == null ? undefined : o[p]), d);
const test = (v, c) => {
    if (c && typeof c === "object") return Object.entries(c).every(([op, want]) => {
        if (op === "$options") return true;
        if (op === "$in") return want.includes(v === undefined ? null : v);
        if (op === "$ne") return v !== want;
        if (op === "$exists") return (v !== undefined) === want;
        if (op === "$type") return typeof v === want;
        if (op === "$gte") return v >= want;
        if (op === "$lt") return v !== undefined && v < want;
        if (op === "$regex") return typeof v === "string" && new RegExp(want, c.$options || "").test(v);
        throw new Error("operator not stood in for: " + op);
    });
    return c === null ? v == null : v === c;
};
const matches = (d, q) => Object.entries(q || {}).every(([k, v]) =>
    k === "$or" ? v.some(x => matches(d, x)) : k === "$and" ? v.every(x => matches(d, x)) : test(get(d, k), v));
const put = (d, k, v) => { const p = k.split("."), last = p.pop(); let o = d; for (const x of p) o = o[x] = o[x] || {}; if (v === undefined) delete o[last]; else o[last] = clone(v); };
const coll = name => {
    const all = () => (store[name] = store[name] || []);
    return {
        find(q) {
            let rows = all().filter(d => matches(d, q));
            const c = {
                sort(s) { rows.sort((a, b) => { for (const [k, dir] of Object.entries(s)) { const x = a[k] || "", y = b[k] || ""; if (x !== y) return (x < y ? -1 : 1) * dir; } return 0; }); return c; },
                skip(n) { rows = rows.slice(n); return c; },
                limit(n) { rows = rows.slice(0, n); return c; },
                toArray: async () => clone(rows)
            };
            return c;
        },
        aggregate: () => ({ toArray: async () => [] }),
        async findOne(q) { return clone(all().find(d => matches(d, q)) || null); },
        async countDocuments(q) { return all().filter(d => matches(d, q)).length; },
        async updateOne(q, u) {
            const d = all().find(x => matches(x, q));
            if (!d) return { matchedCount: 0 };
            Object.entries(u.$set || {}).forEach(([k, v]) => put(d, k, v));
            Object.keys(u.$unset || {}).forEach(k => put(d, k, undefined));
            return { matchedCount: 1 };
        }
    };
};
const ROLES = { owner: ["site", "atlas"], admin: ["site", "atlas"], viewer: [] };
const tokenOf = e => e.headers["x-admin-token"];
const isBob = n => String(n).toLowerCase() === "bob";
const fakes = {
    "./_db": { getDb: async () => ({ collection: coll }), ensureUniqueIndex: async () => {} },
    "./_auth": {
        isAuthorized: e => tokenOf(e) in ROLES, roleOf: async e => tokenOf(e), WRITE_SCOPES: ROLES,
        usernameFromToken: tokenOf, sessionOf: () => "s", isAuthUnavailable: () => false,
        refuseWrite: async () => ({ statusCode: 403, body: '{"error":"view only"}' }),
        forbidden: error => ({ statusCode: 403, body: JSON.stringify({ error }) }),
        UNAUTHORIZED: { statusCode: 401, body: "{}" }, AUTH_UNAVAILABLE: { statusCode: 503, body: "{}" }
    },
    "./_audit": { record: async () => {} },
    "./_errors": { withErrorReporting: (n, f) => f },
    "./habbo": {
        lookupOriginsName: async (db, hotel, name) => (hotel === "COM" && isBob(name) ? { found: true, profile: { name: "Bob" } } : { found: false }),
        fetchOriginsProfile: async () => ({ found: false }), ORIGINS_HOSTS: { COM: "x" }
    }
};
const load0 = Module._load;
Module._load = function (req, parent, ...r) {
    const key = req.replace(/\.js$/, "");
    if (fakes[key] && parent && /netlify[\\/]functions/.test(parent.filename)) return fakes[key];
    return load0.call(this, req, parent, ...r);
};
const FN = path.join(__dirname, "..", "netlify", "functions");
const P = require(path.join(FN, "_player.js"));
const Admin = require(path.join(FN, "players-admin.js"));
const Verify = require(path.join(FN, "habbo-verify.js"));
const { guessFor } = require(path.join(FN, "_habbo-guess.js"));

const ID = "123456789012345678", ID2 = "223456789012345678";
const person = (id, name, username, more) => ({ id, name, username, nameKey: P.nameKey(name), usernameKey: P.nameKey(username), avatar: `https://cdn.discordapp.com/avatars/${id}/a.png`, ...more });
const call = async (token, qs, body) => {
    const r = await Admin.handler({ httpMethod: body ? "PUT" : "GET", headers: { "x-admin-token": token }, queryStringParameters: qs || {}, body: body && JSON.stringify(body) });
    return { status: r.statusCode, body: JSON.parse(r.body) };
};
const DB = { collection: coll };
const row = () => store.players[0];
const guess = async () => guessFor(DB, clone(row()));
const playerIs = p => { store.players = [p]; };
const notMe = () => Verify.handler({
    httpMethod: "POST", body: '{"action":"notme"}', queryStringParameters: {},
    headers: { host: "x.test", cookie: `${P.COOKIE}=${P.signPlayer({ id: ID, name: "N", nick: row().nick })}` }
});

(async () => {
    store.players = [
        person(ID, "Secret Display", "secret_handle", { seenAt: "2026-12-01T00:00:00Z", joinedAt: "2026-10-01T00:00:00Z" }),
        person(ID2, "Another Person", "another_handle", { nick: "Ratty", nickKey: P.nameKey("Ratty"), seenAt: "2026-12-20T00:00:00Z" })
    ];

    /* a viewer: nothing from Discord, in the list or the detail */
    const list = await call("viewer");
    assert.strictEqual(list.body.players.length, 2);
    for (const p of list.body.players) assert.deepStrictEqual([p.id, p.name, p.username, p.avatar], [null, null, null, null]);
    assert.deepStrictEqual(list.body.players.map(p => p.displayName), ["Ratty", "Someone"]);
    const one = await call("viewer", { id: list.body.players[1].ref });
    assert.strictEqual(one.status, 200);
    for (const text of [list, one].map(r => JSON.stringify(r.body))) {
        assert(!/Secret|secret_|Another|another_|23456789012345678/.test(text), "a Discord name or id reached a viewer");
    }
    /* nor by asking for one */
    for (const q of ["Secret Display", "secretdisplay", "secret_handle", "@secret_handle", "Another", ID]) {
        assert.strictEqual((await call("viewer", { q })).body.total, 0, "viewer search found " + q);
    }
    assert.strictEqual((await call("viewer", { q: "ratty" })).body.total, 1, "a nickname is still found");
    assert.deepStrictEqual((await call("viewer", { sort: "name" })).body.players.map(p => p.displayName), ["Ratty", "Someone"], "last seen, not by Discord name");

    /* owners and admins: all of it, as before */
    for (const role of ["owner", "admin"]) {
        const got = (await call(role, { sort: "name" })).body.players;
        assert.deepStrictEqual(got.map(p => [p.id, p.ref, p.name, p.username, p.displayName]), [
            [ID2, ID2, "Another Person", "another_handle", "Ratty"], [ID, ID, "Secret Display", "secret_handle", "Secret Display"]]);
        assert(got.every(p => p.avatar));
        for (const q of ["Secret Display", "secretdisplay", "@secret_handle", ID.slice(0, 6)]) {
            assert.strictEqual((await call(role, { q })).body.total, 1, role + " search missed " + q);
        }
    }
    console.log("Discord names kept from viewers: ok");

    /* "That's not me" holds through any change of nickname */
    playerIs({ id: ID, nick: "Bob" });
    assert.strictEqual((await guess()).name, "Bob");
    assert.strictEqual((await notMe()).statusCode, 200);
    for (const nick of ["Bob", "bob", "Carol", "Bob"]) { row().nick = nick; assert.strictEqual(await guess(), null, "guessed again as " + nick); }
    assert.deepStrictEqual(row().habboGuess.not, [{ name: "Bob", hotel: "COM" }]);

    /* and so does an admin's Reject, keeping what was on the list, ten at most */
    const old = Array.from({ length: 10 }, (_, i) => ({ name: "Old" + i, hotel: "COM" }));
    playerIs({ id: ID, nick: "Bob", habboGuess: { name: "Bob", hotel: "COM", forNick: "Bob", at: new Date().toISOString(), state: "declined", not: old } });
    assert.strictEqual((await call("viewer", {}, { id: ID, habboGuess: "reject", seen: "Bob" })).status, 403);
    assert.strictEqual((await call("admin", {}, { id: ID, habboGuess: "reject", seen: "Bob" })).status, 200);
    assert.deepStrictEqual(row().habboGuess.not, [...old.slice(1), { name: "Bob", hotel: "COM" }]);
    row().nick = "bob";
    assert.strictEqual(await guess(), null);
    console.log("a Habbo turned down stays turned down: ok");
})().catch(e => { console.error(e); process.exit(1); });
