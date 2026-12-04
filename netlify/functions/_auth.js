/* Checks the session token sent by the admin page on every write request
   (see auth.js for how that token gets issued via username/password login,
   and _db.js's "admins" collection for where accounts are stored). The
   token is a JWT signed with SESSION_SECRET, so verifying it here needs no
   database round-trip and naturally rejects once it expires. */
const { signToken, verifyToken } = require("./_player.js");
const { getDb } = require("./_db.js");
const { recordWrite } = require("./_audit.js");
const { SECURITY_HEADERS } = require("./_headers");

/* The audience every admin session token carries, and the one thing that
   tells it apart from every other JWT this site signs.

   There are three kinds, all signed with the same SESSION_SECRET: the admin
   session minted in auth.js, the player cookie minted in _player.js, and the
   short-lived OAuth state in discord-auth.js. The player cookie was always
   namespaced ("mazerats-player") and its verifier refused anything without
   that — but this verifier checked nothing beyond the signature, so the
   namespacing only ever worked in one direction. A player cookie is an
   HttpOnly cookie a signed-in visitor can nonetheless read out of their own
   browser, and its `sub` is their Discord id; pasted into x-admin-token it
   verified here, and the id became a "username". That id has no admins row,
   and lookUpRole used to read a missing row as "admin" — so any Discord
   account could write to the archive.

   Now each kind names its audience and each verifier demands its own. No
   transition allowance for the audience-less admin tokens already issued:
   accepting "no aud" for a while would also accept the OAuth state token,
   which has none either, and the cost of being strict is only that anyone
   signed in to the admin at deploy time signs in again — sessions last
   48 hours regardless.

   Since 4 Dec 2026 (the bug scan) each kind is also signed with its own key
   derived from SESSION_SECRET: ONE KEY PER KIND OF TOKEN in _player.js. */
const ADMIN_AUDIENCE = "mazerats-admin";

/* `version` is the account's stored tokenVersion (see tokenIsCurrent below),
   carried in the token as `tv` so a password change can retire every token
   minted before it. Absent when the account has none, which is what every
   token issued before this existed looks like too. */
function signAdminToken(username, version) {
    /* `sid`, a random id for this sign-in (scan 18 Nov evening): two sign-ins
       of one account in the same second had the same sub and iat, so they
       were one session to Log out (sessionKey below), and logging out of one
       logged out the other. */
    const payload = { sub: username, sid: require("crypto").randomBytes(9).toString("base64url") };
    if (version !== undefined && version !== null) payload.tv = String(version);
    /* 48 hours, not 12 (2 Nov 2026, the owner's call): a working day plus
       the next one without signing in again mid-task. A password change
       still ends every session at once (tokenIsCurrent below), and roles
       and deleted accounts are looked up on every write, so the longer life
       only lengthens how long a lost token works: and since 3 Nov 2026 (the
       bug scan) Log out ends its session on the server (endSession below). */
    // Its own key (4 Dec 2026, the bug scan): see ONE KEY PER KIND OF TOKEN in _player.js.
    return signToken("admin", payload, {
        expiresIn: "48h", audience: ADMIN_AUDIENCE, algorithm: "HS256"
    });
}

/* ---- A SESSION ENDS WHEN THE PASSWORD DOES.

   A JWT cannot be taken back, so without this a password reset changed
   nothing for 48 hours: whoever had the old token — the very person the
   reset was meant to shut out — kept every power it carried. The same went
   for an account deleted and then created again under the same name, whose
   new row answered for the old row's tokens.

   So each account row keeps a tokenVersion, every token carries the version
   it was minted under, and the two must be equal. auth.js gives the row a
   fresh random version on every password change and on every account it
   creates; tokens minted before that carry the old one and stop working at
   their next request.

   Rows written before this existed have no tokenVersion, and neither do the
   tokens already out in the wild — undefined equals undefined, so everybody
   signed in at deploy time stays signed in until their password changes. */
function tokenIsCurrent(admin, payload) {
    if (!admin || !payload) return false;
    const stored = admin.tokenVersion === undefined || admin.tokenVersion === null ? null : String(admin.tokenVersion);
    const carried = payload.tv === undefined || payload.tv === null ? null : String(payload.tv);
    return stored === carried;
}

/* A valid, unexpired admin token — which is NOT the same as a live account.
   This is answered from the token alone, so an account deleted mid-session
   still passes here until its token expires (up to 48 hours). Everything
   that changes something goes through canWrite, which does look the account
   up; reads that hand out anything personal (messages, IPs, the admin list)
   use hasAccount below instead, and what asks on many requests hasLiveSession.
   Every other isAuthorized is a first check before one of those. */
function isAuthorized(event) {
    return Boolean(usernameFromToken(event));
}

function tokenPayload(event) {
    const token = (event && event.headers && event.headers["x-admin-token"]) || "";
    if (!token || !process.env.SESSION_SECRET) return null;
    try {
        /* The algorithm is named rather than inferred. jsonwebtoken 9 already
           refuses to verify an asymmetric token against a string secret, so
           this is not today's bug — it is the one where a future version, or
           a swap to a key object, quietly widens what counts as a valid
           signature. A token that is not HS256 is not ours.

           The audience is required, not merely checked when present: see
           ADMIN_AUDIENCE above. */
        // The admin key, or SESSION_SECRET itself for a session signed before 4 Dec 2026 (verifyToken in _player.js).
        return verifyToken("admin", token, {
            algorithms: ["HS256"], audience: ADMIN_AUDIENCE
        });
    } catch (e) {
        return null;
    }
}

/* Text or nothing (30 Oct 2026): `sub` goes straight into
   admins.findOne({ username }) in lookUpRole, where an object such as
   { $ne: null } would match the first account on file. Nothing this site
   signs can carry one today, so this is the belt to the signature's braces. */
function usernameFromToken(event) {
    const payload = tokenPayload(event);
    return (payload && typeof payload.sub === "string" && payload.sub) || null;
}

/* Which sign-in a request belongs to. The JWT's issued-at claim is minted
   once per login and never changes for the life of that token, so it
   identifies a session without anything having to store one. */
function sessionOf(event) {
    const payload = tokenPayload(event);
    return (payload && payload.iat) || null;
}

/* The four roles. Lives here rather than in auth.js because it is no
   longer only auth.js that cares: any function that restricts something
   needs the same answer, and two copies of "who counts as what" is exactly
   the sort of thing that drifts apart. auth.js imports these.

     owner   — everything, including managing accounts and running scans.
     admin   — everything except account deletion, granting owner, and scans.
     viewer  — read-only. Can log in and look at the admin page and the site,
               and nothing else: every write endpoint refuses them (see
               canWrite below, which is what actually enforces it — the admin
               page hiding its buttons is only a courtesy).
     wizard  — the atlas, and nothing else. Reads everything a viewer
               reads; writes only through netlify/functions/wizard.js. See
               WRITE_SCOPES below for how that line is actually drawn.

   An unrecognised stored role reads as "admin" rather than as itself, so a
   typo in the database can never invent a role with undefined powers. */
const PERMANENT_OWNER = "ChrisYepYep";
const ROLES = ["owner", "admin", "viewer", "wizard"];

function resolveRole(admin) {
    if (admin && admin.username === PERMANENT_OWNER) return "owner";
    const role = admin && admin.role;
    return ROLES.includes(role) ? role : "admin";
}

/* What each role may CHANGE, by area of the site. Read access is not in
   here at all — every role that can log in can read everything, which is
   what a viewer is for.

   Three scopes today: "site" is the archive and everything around it
   (mazes, events, contributors, settings, bans, other people's accounts),
   "wizard" is the atlas at /wizard and nothing else, and "self" is
   the caller's own password. A guard with no scope means "site", so every
   endpoint written before this existed keeps exactly the rule it had — an
   owner or admin, nobody else.

   Owners and admins carry every scope by being listed with every scope
   rather than a "*": a wildcard makes adding a fourth area a silent grant
   to every existing account, and the whole point of the list is that
   widening someone's powers has to be typed out on purpose.

   A viewer carries "self" and nothing else. It used to carry nothing, which
   meant a viewer whose password had leaked — or who simply wanted a better
   one — had to ask an owner to reset it, and the owner then knew it. Their
   own password is not "changing the site"; it is the one thing on here
   that is theirs. The only guard that asks for "self" is auth.js's PUT, and
   only when the row it changes is the caller's own. */
const WRITE_SCOPES = {
    owner: ["site", "wizard", "self"],
    admin: ["site", "wizard", "self"],
    wizard: ["wizard", "self"],
    viewer: ["self"]
};

/* Unlike isAuthorized, these can't be answered from the token alone: the
   JWT carries only the username, and roles can change after it was issued
   (an account demoted mid-session would otherwise keep its old powers for
   up to 48 hours). One indexed lookup per call, on actions that are rare
   and slow anyway.

   Memoized on the request object, because a single request can now ask more
   than once: canWrite asks to decide, and refuseWrite asks again to word the
   refusal. The cache lives on `event`, which Netlify builds fresh per
   invocation, so it cannot outlive the request it belongs to the way a
   module-level cache on a warm container would. */
const ROLE_CACHE = Symbol("role");

async function roleOf(event) {
    if (event && Object.prototype.hasOwnProperty.call(event, ROLE_CACHE)) {
        return event[ROLE_CACHE];
    }
    const role = await lookUpRole(event);
    if (event) event[ROLE_CACHE] = role;
    return role;
}

/* A SESSION ENDS AT LOG OUT (3 Nov 2026, the bug scan). A token used to
   stay good until it ran out, 48 hours, however its admin had logged out;
   a copy of it could still write. Log out (auth.js, action "logout") now
   records that one session, by account and the token's issued-at time,
   which are the same for its life (see sessionOf), and a recorded session
   is signed out wherever the account is looked up (lookUpRole below, and so
   hasAccount, canWrite and roleOf, and hasLiveSession for what asks often).
   Rows go by themselves once the token would have expired anyway (a TTL index
   on expireAt). */
const ENDED_SESSIONS = "admin_ended_sessions";
// A token from before `sid` keeps the key it was logged out under.
const sessionKey = payload => `${payload.sub}:${payload.iat}${typeof payload.sid === "string" && payload.sid ? `:${payload.sid}` : ""}`;
async function sessionEnded(db, payload) {
    if (!payload || typeof payload.sub !== "string" || !payload.iat) return false;
    return Boolean(await db.collection(ENDED_SESSIONS).findOne({ _id: sessionKey(payload) }, { projection: { _id: 1 } }));
}
async function endSession(db, payload) {
    if (!payload || typeof payload.sub !== "string" || !payload.iat) return;
    const col = db.collection(ENDED_SESSIONS);
    await col.createIndex({ expireAt: 1 }, { expireAfterSeconds: 0 }).catch(() => {});
    const expireAt = new Date(((Number(payload.exp) || 0) * 1000) || Date.now() + 48 * 60 * 60 * 1000);
    await col.updateOne({ _id: sessionKey(payload) }, { $setOnInsert: { at: new Date(), expireAt } }, { upsert: true });
    liveSessions.clear();
}

/* hasAccount, for what asks on many requests: the rate limit's exemption, who
   made a palette, the maintenance count. The signature alone used to answer
   those, so a logged-out or deleted admin's token kept them until it ran out.

   Remembered for a minute per warm instance, so an admin clicking about costs
   a lookup a minute rather than two per request, and a session ended on
   another instance is believed within that minute. A request with no token, or
   a forged one, stops at the signature and never reaches the database: this
   costs the public nothing. Throws as lookUpRole does when the database can't
   be asked. */
const LIVE_SESSION_MS = 60 * 1000;
const LIVE_SESSIONS_MAX = 500;
const liveSessions = new Map();
async function hasLiveSession(event) {
    const payload = tokenPayload(event);
    if (!payload || typeof payload.sub !== "string" || !payload.sub) return false;
    const key = `${sessionKey(payload)}:${payload.tv === undefined ? "" : payload.tv}`;
    return (await liveRole(event, key)) !== null;
}
/* The role of a live session, remembered the same way. The rate limit's
   exemption asks for this (scan 18 Nov evening): only an owner or admin's
   bulk work is exempt, not a view-only or Atlas account. */
async function liveSessionRole(event) {
    const payload = tokenPayload(event);
    if (!payload || typeof payload.sub !== "string" || !payload.sub) return null;
    return liveRole(event, `${sessionKey(payload)}:${payload.tv === undefined ? "" : payload.tv}`);
}
async function liveRole(event, key) {
    const known = liveSessions.get(key);
    if (known && Date.now() - known.at < LIVE_SESSION_MS) return known.role;
    const role = await roleOf(event);
    if (liveSessions.size >= LIVE_SESSIONS_MAX) liveSessions.clear();
    liveSessions.set(key, { role, at: Date.now() });
    return role;
}

async function lookUpRole(event) {
    const payload = tokenPayload(event);
    const username = usernameFromToken(event);
    if (!username) return null;
    try {
        const db = await getDb();
        const admin = await db.collection("admins").findOne({ username });
        /* A token minted before the account's last password change is a
           signed-out session, exactly as one for a deleted account is. See
           tokenIsCurrent above. So is one logged out (sessionEnded). */
        if (admin && !tokenIsCurrent(admin, payload)) return null;
        if (admin && await sessionEnded(db, payload)) return null;
        /* No row, no role. This used to be resolveRole(admin || { username }),
           which read a missing account as "admin" — so a deleted account kept
           full write access for the rest of its token's life, and any token
           whose subject had never been an account at all (see ADMIN_AUDIENCE)
           was promoted on the spot. The permanent owner needs no exception:
           every way in through auth.js, bootstrap included, goes through a
           stored row first. */
        return admin ? resolveRole(admin) : null;
    } catch (e) {
        /* A database that can't be reached is not permission to proceed —
           but it is not "no such account" either, and this used to say it
           was. Returning null here made hasAccount false, the caller
           answered 401, and js/admin.js reads a 401 as a dead session and
           wipes the token: a two-second Atlas blip signed every admin out
           mid-edit, unsaved work and all.

           So it throws, tagged, and the handler answers 503 (see
           AUTH_UNAVAILABLE below), which the admin page treats as "try
           again" and leaves the session alone. Still fails closed: a
           thrown guard lets nothing through. Not memoised by roleOf, so a
           retry within the same request would ask again. */
        console.error("_auth: role lookup failed", e);
        throw authUnavailableError(e);
    }
}

/* The tag on a role lookup that could not be answered, and the reply for
   it. Handlers catch around their guards (usually around the whole body)
   and answer with AUTH_UNAVAILABLE when isAuthUnavailable(e) — or with any
   JSON 503 at all: the one thing that matters is that it is not a 401 or a
   403, both of which the admin page would act on as the truth.

   A handler that does not catch it still does not sign anybody out: the
   platform answers a 500-class error, never a 401. */
function authUnavailableError(cause) {
    const err = new Error("Account lookup unavailable");
    err.authUnavailable = true;
    err.cause = cause;
    return err;
}

function isAuthUnavailable(e) {
    return Boolean(e && e.authUnavailable);
}

const AUTH_UNAVAILABLE = {
    statusCode: 503,
    headers: { ...SECURITY_HEADERS, "Retry-After": "5" },
    body: JSON.stringify({ error: "The database is unavailable just now. Please try again in a moment." })
};

async function isOwner(event) {
    return (await roleOf(event)) === "owner";
}

/* isOwner, for the owner-only endpoints that CHANGE something — the level
   editor, the furni scans and refreshes. Those never pass through canWrite,
   so they never reached the one place the action log is written, and the
   most privileged writes on the site were the only ones that left no trace.
   Same briefly-awaited record canWrite makes: it cannot fail the request,
   and holds it up by AUDIT_WAIT_MS at most (see _audit.js). isOwner stays as
   it was for the owner-only READS. */
async function isOwnerWrite(event) {
    const owner = await isOwner(event);
    if (owner) await recordWrite(event, usernameFromToken(event), sessionOf(event));
    return owner;
}

/* isAuthorized plus "and the account still exists". One lookup (memoized
   with everything else in roleOf), for the reads where a deleted account
   still being able to look for two days actually matters. */
async function hasAccount(event) {
    return (await roleOf(event)) !== null;
}

/* The guard every mutating endpoint uses in place of isAuthorized. Reads
   still go through isAuthorized, because a viewer is allowed to read — that
   is the entire point of the role.

   The scope defaults to "site", so a call written as canWrite(event) means
   what it has always meant. netlify/functions/wizard.js passes "wizard". */
async function canWrite(event, scope = "site") {
    const role = await roleOf(event);
    const allowed = (WRITE_SCOPES[role] || []).includes(scope);
    /* Every mutating endpoint on the site passes through here, which makes it
       the one place an action log can be kept without threading a call
       through ten handlers — and the one place that cannot be forgotten when
       an eleventh is added. Awaited, but capped: this was fire-and-forget,
       and Netlify freezes an instance the moment its handler returns, so
       a write still in flight went unrecorded as often as not. It still can
       never take a save down (record swallows its own errors), and holds
       one up by AUDIT_WAIT_MS at most — see _audit.js. */
    if (allowed && !event.quietWrite) await recordWrite(event, usernameFromToken(event), sessionOf(event));
    return allowed;
}

const UNAUTHORIZED = {
    statusCode: 401,
    headers: SECURITY_HEADERS,
    body: JSON.stringify({ error: "Unauthorized" })
};

// 403, not 401: the caller IS logged in and their token is fine — the
// account simply isn't allowed this action. A 401 would send the admin page
// into its "session expired, log in again" path, which would be a lie and
// would log a working session out.
const forbidden = (message) => ({
    statusCode: 403,
    headers: SECURITY_HEADERS,
    body: JSON.stringify({ error: message })
});

// What a write endpoint returns to a viewer. Its own constant because a
// dozen call sites would otherwise each word it slightly differently.
const READ_ONLY = forbidden("This account is view-only and cannot make changes.");

// And what one returns to an account that CAN write, just not here — a
// atlas account reaching an archive endpoint. Told apart from the above
// because "view-only" would be a plain untruth to somebody who has just
// finished saving a room on the map.
const OUT_OF_SCOPE = forbidden("This account can only make changes to the atlas.");

/* The refusal that fits the caller, for endpoints that care to be accurate
   about it. Free of charge after canWrite: roleOf is memoized per request,
   so this is a property read rather than a second trip to the database.

   Endpoints written before scopes existed keep returning READ_ONLY, which
   stays correct for them in the case that actually happens — a viewer. A
   atlas account is refused by those too, just with a slightly blunt
   message, and only ever by hand-crafting the request: the admin page never
   shows it a control that would send one.

   And no role at all is no account: a token whose account was deleted, or
   minted before its password last changed, has a perfectly valid signature
   and so passes isAuthorized, then fails canWrite with a null role. That
   used to fall through to the 403 — "view-only", or "atlas only" — so the
   admin page kept a dead session and told its user something untrue about
   it. A 401 is the answer the page acts on by signing out, which is what
   that session is. Endpoints that still return READ_ONLY directly should
   come through here instead to get this right. */
async function refuseWrite(event) {
    const role = await roleOf(event);
    if (role === null) return UNAUTHORIZED;
    return role === "viewer" ? READ_ONLY : OUT_OF_SCOPE;
}

module.exports = {
    isAuthorized, hasAccount, usernameFromToken, sessionOf, UNAUTHORIZED,
    ADMIN_AUDIENCE, signAdminToken, tokenPayload, tokenIsCurrent,
    PERMANENT_OWNER, ROLES, resolveRole, roleOf, isOwner, isOwnerWrite, canWrite,
    forbidden, READ_ONLY, OUT_OF_SCOPE, refuseWrite, WRITE_SCOPES,
    AUTH_UNAVAILABLE, isAuthUnavailable, sessionEnded, endSession, hasLiveSession, liveSessionRole
};
