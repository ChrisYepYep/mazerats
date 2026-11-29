/* Guest Rats and sign-ins that run out (30 Nov 2026, the bug scan), on an
   in-memory database. Never touches the real one.
     - an expired sign-in is "signed out", never this browser's Guest Rat
       (_player.js sessionLapsed, _guest.js dailyPlayerFrom);
     - "Play as a guest" then clears the old sign-in cookie (daily-guest.js);
     - three new guests a day from one network, and a Pura Panic number that
       has never played a daily counts as one (daily-guest.js).
   node tools/test-guest-rats.js */
"use strict";
const assert = require("assert");
const path = require("path");
const Module = require("module");
const jwt = require("jsonwebtoken");
process.env.SESSION_SECRET = "test-only";
for (const k of Object.keys(process.env)) if (/MONGO|BLOBS/i.test(k)) delete process.env[k];

const store = {};
const matches = (d, q) => Object.entries(q || {}).every(([k, v]) => d[k] === v);
function coll(name) {
    const S = () => (store[name] = store[name] || []);
    return {
        async findOne(q) { return S().find(d => matches(d, q)) || null; },
        find(q) { return { toArray: async () => S().filter(d => matches(d, q)) }; },
        async findOneAndUpdate(f, u, o = {}) {
            let d = S().find(x => matches(x, f));
            if (!d) { if (!o.upsert) return null; d = { ...f, ...(u.$setOnInsert || {}) }; S().push(d); }
            for (const [k, v] of Object.entries(u.$inc || {})) d[k] = (d[k] || 0) + v;
            return { ...d };
        },
        async createIndex() {}
    };
}
const db = { collection: coll };
const fakes = {
    "./_db": { getDb: async () => db },
    "./_bans": { writeRefusal: async () => null, netHashFor: e => "net:" + e.headers["x-nf-client-connection-ip"] },
    "./_errors": { withErrorReporting: (n, f) => f }
};
const load0 = Module._load;
Module._load = function (req, parent, ...r) { if (fakes[req] && parent && /netlify[\\/]functions/.test(parent.filename)) return fakes[req]; return load0.call(this, req, parent, ...r); };
const FN = path.join(__dirname, "..", "netlify", "functions");
const P = require(path.join(FN, "_player.js"));
const G = require(path.join(FN, "_guest.js"));
const dailyGuest = require(path.join(FN, "daily-guest.js")).handler;

const now = Math.floor(Date.now() / 1000);
const live = P.signPlayer({ id: "123456789012345678", name: "N", nick: "Nicky", sv: 5 });
const expired = jwt.sign({ sub: "123456789012345678", name: "N", iat: now - 31 * 86400, exp: now - 86400 }, process.env.SESSION_SECRET, { audience: P.AUDIENCE });
const someoneElses = jwt.sign({ sub: "1", exp: now - 10 }, "another-secret", { audience: P.AUDIENCE });
const rat = G.signRat(7);
const ev = (cookie, ip = "198.51.100.20", body = {}) => ({ httpMethod: "POST", headers: { host: "x.test", cookie, "x-nf-client-connection-ip": ip }, queryStringParameters: {}, body: JSON.stringify(body) });

(async () => {
    /* the cookie outlives its sign-in by a week, so a lapse can be told from "never signed in" */
    assert.strictEqual(Number(/Max-Age=(\d+)/.exec(P.setCookie("x"))[1]), P.MAX_AGE + P.LAPSE_GRACE);
    assert.strictEqual(P.sessionLapsed(ev(`mr_player=${expired}`)), true, "expired is lapsed");
    assert.strictEqual(P.sessionLapsed(ev(`mr_player=${live}`)), false, "live is not");
    assert.strictEqual(P.sessionLapsed(ev(`mr_player=${someoneElses}`)), false, "a token we didn't sign is not ours to call lapsed");
    assert.strictEqual(P.sessionLapsed(ev("")), false, "no cookie is not lapsed");

    assert.strictEqual(G.dailyPlayerFrom(ev(`mr_player=${live}; mr_guest=${rat}`)).id, "123456789012345678");
    assert.strictEqual(G.dailyPlayerFrom(ev(`mr_player=${expired}; mr_guest=${rat}`)), null, "a lapsed sign-in is nobody, not the guest");
    assert.strictEqual(await G.liveDailyPlayerFrom(db, ev(`mr_player=${expired}; mr_guest=${rat}`)), null);
    assert.strictEqual(G.dailyPlayerFrom(ev(`mr_guest=${rat}`)).id, "guestrat:7", "a guest is still a guest");
    assert.strictEqual(G.dailyPlayerFrom(ev(`mr_player=${someoneElses}; mr_guest=${rat}`)).id, "guestrat:7");
    console.log("lapsed sign-ins: ok");

    /* Play as a guest after a lapse: the guest, and the old cookie cleared */
    let r = await dailyGuest(ev(`mr_player=${expired}; mr_guest=${rat}`));
    assert.strictEqual(r.statusCode, 200);
    const cookies = r.multiValueHeaders["Set-Cookie"];
    assert.ok(cookies.some(c => /^mr_guest=ey/.test(c)) && cookies.some(c => /^mr_player=;.*Max-Age=0/.test(c)), JSON.stringify(cookies));
    r = await dailyGuest(ev(`mr_guest=${rat}`));
    assert.deepStrictEqual(r.multiValueHeaders["Set-Cookie"].length, 1, "no sign-in cookie touched without a lapse");
    console.log("play as a guest after a lapse: ok");

    /* three new a day from one network */
    const codes = [];
    for (let i = 0; i < 4; i++) codes.push((await dailyGuest(ev("", "203.0.113.50"))).statusCode);
    assert.deepStrictEqual(codes, [200, 200, 200, 429]);
    assert.strictEqual((await dailyGuest(ev(`mr_guest=${rat}`, "203.0.113.50"))).statusCode, 200, "a browser with its guest is never counted");
    const pura = G.signRat(99);
    assert.strictEqual((await dailyGuest(ev("", "203.0.113.50", { rat: pura }))).statusCode, 429, "a Pura number new to the dailies counts");
    store.daily_starts = [{ playerId: "guestrat:99", game: "guess", day: "2026-11-29" }];
    assert.strictEqual((await dailyGuest(ev("", "203.0.113.50", { rat: pura }))).statusCode, 200, "one that has played a day is coming back");
    console.log("three new guests a day: ok");
    console.log("ALL GOOD");
})().catch(e => { console.error(e); process.exit(1); });
