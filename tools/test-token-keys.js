/* One key per kind of token, and PKCE on the Discord sign-in (4 Dec 2026, the owner's, from the bug scan).
   See ONE KEY PER KIND OF TOKEN in netlify/functions/_player.js. Proves:
     - a token signed with SESSION_SECRET itself (everything issued before) still verifies, for every kind;
     - new tokens are signed with the kind's derived key, and not with SESSION_SECRET;
     - a token of one kind never verifies as another, whatever audience it carries;
     - expiry and audience are still enforced on the legacy path;
     - the sign-in sends an S256 challenge, keeps the verifier in the attempt's HttpOnly cookie, and sends it on the exchange.
   Nothing here reaches a database or Discord. node tools/test-token-keys.js */
"use strict";
const Module = require("module"), path = require("path"), assert = require("assert"), crypto = require("crypto");
const jwt = require("jsonwebtoken");
const SECRET = "test-secret-only";
process.env.SESSION_SECRET = SECRET;
process.env.DISCORD_CLIENT_ID = "123";
process.env.DISCORD_CLIENT_SECRET = "client-secret-test";
process.env.DISCORD_REDIRECT_ORIGIN = "https://x.test";

const fakes = {
    "./_db": { getDb: async () => { throw new Error("no database in this test"); }, ensureUniqueIndex: async () => {} },
    "./_db.js": { getDb: async () => { throw new Error("no database in this test"); }, ensureUniqueIndex: async () => {} },
    "./_errors": { withErrorReporting: (n, f) => f }
};
const load0 = Module._load;
Module._load = function (req, parent, ...r) { if (fakes[req] && parent && /netlify[\\/]functions/.test(parent.filename)) return fakes[req]; return load0.call(this, req, parent, ...r); };
const FN = path.join(__dirname, "..", "netlify", "functions");
const P = require(path.join(FN, "_player.js"));
const A = require(path.join(FN, "_auth.js"));
const G = require(path.join(FN, "_guest.js"));
const discord = require(path.join(FN, "discord-auth.js"));

const AUD = { admin: A.ADMIN_AUDIENCE, player: P.AUDIENCE, guestrat: G.RAT_AUDIENCE, "oauth-state": "mazerats-oauth-state" };
const cookieEvent = (name, value) => ({ headers: { cookie: `${name}=${encodeURIComponent(value)}` } });
// Each kind's own verifier, as the site calls it. Truthy when the token is accepted.
const VERIFY = {
    admin: t => A.tokenPayload({ headers: { "x-admin-token": t } }),
    player: t => P.playerFrom(cookieEvent(P.COOKIE, t)),
    guestrat: t => G.readRat(t),
    "oauth-state": t => { try { return P.verifyToken("oauth-state", t, { algorithms: ["HS256"], audience: AUD["oauth-state"] }); } catch (e) { return null; } }
};
const CLAIMS = { admin: { sub: "someone", sid: "abc" }, player: { sub: "1234", name: "Rat" }, guestrat: { n: 7 }, "oauth-state": { nonce: "ab".repeat(16), to: "/" } };

(async () => {
    /* keys: one per kind, all different, none the secret itself, unknown kinds refused */
    const keys = P.TOKEN_KINDS.map(k => P.tokenKey(k));
    assert.strictEqual(new Set(keys).size, 4, "four different keys");
    assert.ok(!keys.includes(SECRET), "no kind signs with SESSION_SECRET itself");
    assert.throws(() => P.tokenKey("nope"), /unknown kind/);
    console.log("keys: ok");

    /* old tokens (SESSION_SECRET itself) still verify, so nobody is signed out */
    const legacy = k => jwt.sign(CLAIMS[k], SECRET, { audience: AUD[k], expiresIn: 3600 });
    for (const k of P.TOKEN_KINDS) assert.ok(VERIFY[k](legacy(k)), "legacy " + k + " still verifies");
    // A Guest Rat token from before carries no expiry, as Pura Panic's always did.
    assert.strictEqual(G.readRat(jwt.sign({ n: 9 }, SECRET, { audience: G.RAT_AUDIENCE, algorithm: "HS256" })), 9, "a legacy Guest Rat keeps its number");
    // A player whose old cookie ran out is still told so (sessionLapsed), not taken for a stranger.
    const lapsed = jwt.sign({ sub: "1234", name: "Rat", exp: Math.floor(Date.now() / 1000) - 60 }, SECRET, { audience: P.AUDIENCE });
    assert.strictEqual(P.playerFrom(cookieEvent(P.COOKIE, lapsed)), null, "an expired legacy cookie is not a session");
    assert.strictEqual(P.sessionLapsed(cookieEvent(P.COOKIE, lapsed)), true, "an expired legacy cookie reads as lapsed");
    // Expiry and audience still hold on the legacy path.
    assert.strictEqual(A.tokenPayload({ headers: { "x-admin-token": jwt.sign({ sub: "x", exp: Math.floor(Date.now() / 1000) - 5 }, SECRET, { audience: A.ADMIN_AUDIENCE }) } }), null, "expired legacy admin refused");
    assert.strictEqual(A.tokenPayload({ headers: { "x-admin-token": jwt.sign({ sub: "x" }, SECRET) } }), null, "legacy admin without audience refused");
    assert.strictEqual(A.tokenPayload({ headers: { "x-admin-token": jwt.sign({ sub: "x" }, SECRET, { audience: P.AUDIENCE }) } }), null, "legacy player token refused as admin");
    assert.strictEqual(A.tokenPayload({ headers: { "x-admin-token": jwt.sign({ sub: "x" }, "another-secret", { audience: A.ADMIN_AUDIENCE }) } }), null, "a stranger's secret refused");
    assert.strictEqual(A.tokenPayload({ headers: { "x-admin-token": jwt.sign({ sub: "x" }, SECRET, { audience: A.ADMIN_AUDIENCE, algorithm: "HS512" }) } }), null, "HS512 refused");
    console.log("legacy tokens: ok");

    /* new tokens sign with the derived key, not the secret */
    const fresh = {
        admin: A.signAdminToken("someone", "v1"),
        player: P.signPlayer({ id: "1234", name: "Rat" }),
        guestrat: G.signRat(7),
        "oauth-state": P.signToken("oauth-state", CLAIMS["oauth-state"], { audience: AUD["oauth-state"], expiresIn: 600 })
    };
    for (const k of P.TOKEN_KINDS) {
        assert.ok(VERIFY[k](fresh[k]), "new " + k + " verifies");
        assert.ok(jwt.verify(fresh[k], P.tokenKey(k), { audience: AUD[k] }), "new " + k + " is signed with its own key");
        assert.throws(() => jwt.verify(fresh[k], SECRET, { audience: AUD[k] }), /invalid signature/, "new " + k + " is not signed with SESSION_SECRET");
        assert.strictEqual(jwt.decode(fresh[k], { complete: true }).header.alg, "HS256", k + " is HS256");
    }
    assert.strictEqual(A.tokenPayload({ headers: { "x-admin-token": fresh.admin } }).tv, "v1", "admin claims intact");
    assert.strictEqual(P.playerFrom(cookieEvent(P.COOKIE, fresh.player)).id, "1234", "player claims intact");
    assert.strictEqual(G.readRat(fresh.guestrat), 7, "guest number intact");
    console.log("new tokens: ok");

    /* a token of one kind never verifies as another: signed with kind A's key, even with kind B's audience and claims */
    for (const a of P.TOKEN_KINDS) for (const b of P.TOKEN_KINDS) {
        if (a === b) continue;
        const forged = P.signToken(a, CLAIMS[b], { audience: AUD[b], expiresIn: 600 });
        assert.ok(!VERIFY[b](forged), `${a} key never verifies as ${b}`);
        assert.ok(!VERIFY[b](fresh[a]), `a real ${a} token is not a ${b}`);
    }
    console.log("kinds kept apart: ok");

    /* PKCE: the start */
    const start = await discord.handler({ httpMethod: "GET", path: "/auth/discord/start", headers: { host: "x.test" }, queryStringParameters: { to: "/home" } });
    assert.strictEqual(start.statusCode, 302);
    const loc = new URL(start.headers.Location);
    assert.strictEqual(loc.searchParams.get("code_challenge_method"), "S256");
    const challenge = loc.searchParams.get("code_challenge");
    assert.ok(/^[A-Za-z0-9_-]{43}$/.test(challenge), "a challenge");
    const state = loc.searchParams.get("state");
    const claims = VERIFY["oauth-state"](state);
    assert.ok(claims && claims.pk === true, "state says PKCE");
    assert.throws(() => jwt.verify(state, SECRET, { audience: AUD["oauth-state"] }), /invalid signature/, "state signed with its own key");
    const setCookie = start.multiValueHeaders["Set-Cookie"][0];
    assert.ok(/HttpOnly; Secure; SameSite=Lax/.test(setCookie), "the verifier's cookie is HttpOnly");
    const [cName, cValue] = setCookie.split(";")[0].split("=");
    const [nonce, verifier] = cValue.split(".");
    assert.strictEqual(nonce, claims.nonce, "the cookie carries the nonce");
    assert.strictEqual(crypto.createHash("sha256").update(verifier).digest("base64url"), challenge, "challenge = S256(verifier)");
    assert.ok(!loc.toString().includes(verifier), "the verifier never goes to Discord on the redirect");

    /* PKCE: the callback sends the verifier on the token exchange */
    const sent = [];
    global.fetch = async (url, opts) => { sent.push({ url: String(url), body: opts && opts.body ? String(opts.body) : "" }); return { ok: false, json: async () => ({}) }; };
    const back = (st, cookie) => discord.handler({ httpMethod: "GET", path: "/auth/discord/callback", headers: { host: "x.test", cookie, "x-forwarded-for": "203.0.113." + (sent.length + 1) }, queryStringParameters: { code: "c0de", state: st } });
    let r = await back(state, `${cName}=${cValue}`);
    assert.strictEqual(r.statusCode, 302);
    assert.strictEqual(sent.length, 1, "one token exchange");
    const form = new URLSearchParams(sent[0].body);
    assert.strictEqual(form.get("code_verifier"), verifier, "verifier sent on the exchange");
    assert.strictEqual(form.get("code"), "c0de");

    // A PKCE state with the cookie cut down to the nonce: refused before Discord is asked.
    const start2 = await discord.handler({ httpMethod: "GET", path: "/auth/discord/start", headers: { host: "x.test" }, queryStringParameters: {} });
    const st2 = new URL(start2.headers.Location).searchParams.get("state");
    const [n2, v2] = start2.multiValueHeaders["Set-Cookie"][0].split(";")[0].split("=");
    r = await back(st2, `${n2}=${v2.split(".")[0]}`);
    assert.ok(/signin=failed/.test(r.headers.Location), "no verifier, no sign-in");
    assert.strictEqual(sent.length, 1, "and Discord never asked");

    // An attempt begun before the deploy: legacy state (no pk), bare nonce cookie. Exchanged without a verifier.
    const oldNonce = crypto.randomBytes(16).toString("hex");
    const oldState = jwt.sign({ nonce: oldNonce, to: "/", retried: false }, SECRET, { expiresIn: 600, audience: AUD["oauth-state"] });
    r = await back(oldState, `mr_oauth_${oldNonce.slice(0, 12)}=${oldNonce}`);
    assert.strictEqual(sent.length, 2, "an in-flight legacy attempt still reaches the exchange");
    assert.strictEqual(new URLSearchParams(sent[1].body).get("code_verifier"), null, "with no verifier, as its authorise had no challenge");
    console.log("PKCE: ok");

    console.log("test-token-keys: all ok");
})().catch(e => { console.error(e); process.exit(1); });
