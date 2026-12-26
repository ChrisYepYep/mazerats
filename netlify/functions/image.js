/* /.netlify/functions/image — serves images uploaded via upload.js out of
   Netlify Blobs. Public (the site needs to display them to every visitor). */
const { imagesStore } = require("./_images");
const { headersFor } = require("./_headers");
const { hasAccount } = require("./_auth");
const { isSafeKey } = require("./_keys");

/* Keys under tips/ are pictures sent in by the public and not yet looked at
   by anybody. Until an admin has approved one and it has been given a key
   of its own, it is not the site's to show: served openly, this endpoint
   would be free hosting for whatever a stranger chose to upload, on the
   site's own domain. So these need an admin token, and are never cached by
   anyone — not the browser, and above all not the CDN, which would
   otherwise hand the copy it made for the admin to the next person to ask. */
/* entries/ is the same kind of thing (30 Sept 2026): the pictures sent with
   the console's Event Submission (netlify/functions/event-entries.js), read
   only by the admins judging them. */
const PRIVATE_PREFIXES = ["tips/", "entries/"];
const PRIVATE_HEADERS = { "Cache-Control": "private, no-store" };

/* How long a public image lives in caches — and why the edge is told less
   than the browser.

   This used to be `public, max-age=31536000, immutable` and nothing else,
   which Netlify's edge honours as its own lifetime too. The keys are
   timestamped and never rewritten, so as far as FRESHNESS goes that was
   right — but a delete never took effect: the edge kept serving the copy
   it had for a year, so a picture removed because it should not be public
   (a wrong upload, somebody's face, a request to take it down) went on
   being public at the same address.

   The edge now gets its own, much shorter life via Netlify-CDN-Cache-
   Control, which it obeys in place of Cache-Control and does not pass on to
   the browser: an hour fresh, then served stale for up to a day while it
   re-asks in the background. A deleted blob answers 404 with no-store, so
   the first request after the hour replaces the cached copy and the image
   is gone from the site within about an hour of the delete.

   Why not a cache tag and a purge on delete: purging needs @netlify/
   functions' purgeCache and a purge token, neither of which this site has,
   and an hour is fine for a takedown on a site this size.

   The browser keeps a week, not a year, and no `immutable`. Its copy is
   only ever seen again by the one person who already saw it, and only at
   an address the site no longer links to, so it can afford to be long —
   just not so long that it outlives any reason to keep it. */
/* `durable` (1 Oct 2026): without it the edge's copy is per node and the
   shared durable layer is bypassed — see CDN_CACHE in _cache.js — so every
   node that had not yet seen a picture read it out of Blobs again. The
   hour is the same hour in either layer, so a takedown still lands within
   it. */
/* Netlify-Vary (2 Oct 2026, final scan): keyed on `key` alone, as every
   other cached GET now is (see `vary` in _cache.js). Without it the edge
   keyed on the whole query string, so `&x=<random>` on any picture was a
   Blobs read and the whole file sent again, every time. */
const PUBLIC_IMAGE_HEADERS = {
    "Cache-Control": "public, max-age=604800",
    "Netlify-CDN-Cache-Control": "public, durable, s-maxage=3600, stale-while-revalidate=86400",
    "Netlify-Vary": "query=key"
};

/* Image Hosting's pictures (hosted/, 16 Dec 2026; hosted-images.js) keep
   their address when one is deleted and the name used again, so a browser
   keeps its copy an hour, not a week. */
const HOSTED_IMAGE_HEADERS = { ...PUBLIC_IMAGE_HEADERS, "Cache-Control": "public, max-age=3600" };

const refuse = (statusCode, body) => ({
    statusCode,
    headers: headersFor("text/plain; charset=utf-8", { "Cache-Control": "no-store" }),
    body
});

// A "try again" answer, as JSON so the Errors tab report carries the cause.
const unavailable = cause => ({
    statusCode: 503,
    headers: headersFor("application/json; charset=utf-8", { "Cache-Control": "no-store", "Retry-After": "5" }),
    body: JSON.stringify({ error: "Image unavailable", cause })
});

exports.handler = async (event) => {
    // Through refuse, so this answer carries the security headers too.
    // HEAD too (22 Dec 2026): some link checkers ask that way, and read the refusal as a dead link.
    const head = event.httpMethod === "HEAD";
    if (event.httpMethod !== "GET" && !head) return refuse(405, "Method not allowed");

    let key = (event.queryStringParameters || {}).key;
    /* An Image Hosting address (/i/<path>, netlify.toml) that came with a
       query of its own (a ?r= retry, a site adding ?width=) arrives without
       the rewrite's key=, so it is read off the address instead. */
    if (!key) {
        const m = /^\/i\/([^?#]+)$/.exec(event.path || "");
        if (m) { try { key = "hosted/" + decodeURIComponent(m[1]); } catch (e) { key = ""; } }
    }
    if (!key) return refuse(400, "Missing key");
    /* The tips/ check below is a prefix test, and it is only sound if the key
       the store fetches is the key that was tested. It was not: the store
       puts the key into a URL, which resolves "./tips/x" and "%2e/tips/x" to
       "tips/x", so the old blacklist (no "..", no leading "/") let anyone
       read unreviewed uploads. isSafeKey is a strict whitelist; see _keys.js. */
    if (!isSafeKey(key)) return refuse(400, "Invalid key");

    const isPrivate = PRIVATE_PREFIXES.some(p => key.startsWith(p));
    /* hasAccount rather than isAuthorized: a token outliving its account
       (deleted, or its password reset) must not keep reading unreviewed
       uploads. It costs one indexed lookup, paid only on tips/ keys — which
       only the admin page ever asks for — so the public image path never
       touches the database. */
    if (isPrivate) {
        /* hasAccount throws when the lookup itself cannot be made (see
           lookUpRole in _auth.js): that is "try again", not "not found". */
        let ok;
        try {
            ok = await hasAccount(event);
        } catch (e) {
            return unavailable("account lookup: " + String(e && e.message || e).slice(0, 160));
        }
        if (!ok) return refuse(404, "Not found");
    }

    /* Opening the store is inside the try as well (4 Nov 2026, the bug scan):
       one that cannot be opened is the same "try again" as one that cannot be
       read, and it was a bare 502. */
    /* One more try after a short pause (16 Nov 2026): the Warren's Errors tab
       caught a 503 here that failed in 5ms, a Blobs blip rather than a missing
       picture, and the visitor got a broken image for it. The 503 now says
       which step failed and why (`cause`, read by errorFieldOf in _errors.js),
       where the bare text left the report as "HTTP 503 from image". */
    let result;
    /* Image Hosting's pictures are read strongly (16 Dec 2026): the store is
       eventually consistent, so a picture shown the moment it was uploaded
       (the Warren lists it straight away) read as "not found" for a few
       seconds, and the Errors tab filled with "A picture failed to load".
       The edge still caches these for an hour, so this costs little. */
    const strong = key.startsWith("hosted/");
    const read = async () => {
        if (strong) {
            try { return await imagesStore().getWithMetadata(key, { type: "arrayBuffer", consistency: "strong" }); }
            catch (e) { if (e.blobsTimedOut) throw e; /* else not offered here: the ordinary read below, as hallway.js does */ }
        }
        return imagesStore().getWithMetadata(key, { type: "arrayBuffer" });
    };
    try {
        /* Twice more, the second after longer (20 Dec 2026): Blobs answered 503
           for about three seconds on 13 Dec, past the one 150ms retry. */
        for (const wait of [0, 150, 900]) {
            if (wait) await new Promise(r => setTimeout(r, wait));
            try { result = await read(); break; } catch (e) { if (wait === 900 || e.blobsTimedOut) throw e; }
        }
    } catch (e) {
        console.error("image: read failed for", key, e.message);
        return unavailable("blobs read: " + String(e && e.message || e).slice(0, 160));
    }
    if (!result) return refuse(404, "Not found");

    /* The Content-Type comes out of the blob's stored metadata, which is to
       say out of whatever upload.js wrote when the file arrived. That is a
       narrow list — PNG, JPEG, GIF, WebP, enforced there — so this cannot
       currently serve anything a browser would treat as a document.

       `nosniff` (and the rest, via headersFor) is the guard for the day that
       stops being true: without it a browser is free to disregard the type
       above and decide for itself what the bytes are, which for a file
       somebody uploaded and this function serves from the site's OWN origin
       is the difference between a picture and a script. The [[headers]] block
       in netlify.toml does not reach function responses — checked against
       production — so it has to be said here. */
    const contentType = (result.metadata && result.metadata.contentType) || "application/octet-stream";
    const caching = isPrivate ? PRIVATE_HEADERS : key.startsWith("hosted/") ? HOSTED_IMAGE_HEADERS : PUBLIC_IMAGE_HEADERS;
    // The same headers with its size and no body, as video.js answers; kept by no edge, so it is never given for the picture.
    if (head) return { statusCode: 200, headers: headersFor(contentType, { "Cache-Control": "no-store", "Content-Length": String(result.data.byteLength) }), body: "" };
    return {
        statusCode: 200,
        headers: headersFor(contentType, caching),
        body: Buffer.from(result.data).toString("base64"),
        isBase64Encoded: true
    };
};

/* Failures reported to /warren's Errors tab (28 Sept 2026): see
   withErrorReporting in _errors.js. Last, so it wraps the handler as finally
   defined above; what the handler answers — these bytes included — is
   unchanged. */
exports.handler = require("./_errors").withErrorReporting("image", exports.handler);
