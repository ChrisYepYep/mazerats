/* First-party interaction logging: which parts of the site actually get used.

   Every constraint here is one the privacy policy makes in writing, so if you
   change the behaviour, change the policy with it:

     · No IP and no account is stored against an event. The endpoint
       (netlify/functions/track.js) drops the address rather than recording
       it, so these rows cannot be tied back to a person.
     · The only identifier is a random value in sessionStorage. It dies with
       the tab — there is nothing that survives a visit, so there is no way
       to recognise a returning visitor or follow one across sites.
     · Search TERMS are never sent, only the fact that a search happened. A
       search box is free text and people put anything in one.
     · Do Not Track and Global Privacy Control are honoured. If either is
       set, nothing is collected at all — not a reduced set, nothing.
     · So is the privacy policy's own switch (3 Dec 2026, the owner's: let
       people say no, "making it clear that we only log clicks to help improve
       the website"). It sets localStorage mazerats_no_clicklog to "1"; that
       is read before anything is sent, every time, so turning it off part-way
       through a visit stops the rest. js/presence-live.js obeys it too.
     · The admin page is never tracked. It is a tool, and what admins do is
       already recorded properly in the audit log.

   Events are buffered and flushed together rather than sent per click, so a
   busy reader costs a handful of requests rather than a hundred. */
(function () {
    "use strict";

    // Anything that isn't a public page of the site is out of scope.
    if (document.body.dataset.page === "admin") return;

    /* Opting out is not a preference to be weighed against ours — if either
       signal is set, this file does nothing for the rest of the visit. */
    const optedOut =
        navigator.globalPrivacyControl === true ||
        navigator.doNotTrack === "1" ||
        window.doNotTrack === "1" ||
        navigator.msDoNotTrack === "1";
    if (optedOut) return;
    const switchedOff = function () {
        try { return localStorage.getItem("mazerats_no_clicklog") === "1"; } catch (e) { return false; }
    };
    if (switchedOff()) return;

    /* The owner's own browsers (30 Nov 2026, his: his visits are not the
       site's figures). A browser signed in to the Warren as ChrisYepYep sends
       nothing; the server also drops anything signed in as his Discord-linked
       ChrisYepYep account (netlify/functions/_not-tracked.js). Read
       off the token's own payload, which names its account; nothing is asked. */
    try {
        const token = localStorage.getItem("mazerats_admin_token");
        const part = token && token.split(".")[1];
        if (part) {
            const claims = JSON.parse(atob(part.replace(/-/g, "+").replace(/_/g, "/")));
            if (claims && typeof claims.sub === "string" && /^\s*chris\s*yep\s*yep\s*$/i.test(claims.sub)) return;
        }
    } catch (e) { /* not readable: counted, and the server decides */ }

    /* A machine, not a visitor (10 Oct 2026, the bug scan): the Warren's
       Activity counts had crawlers in them. The same tests js/error-report.js
       makes in robot() — automation saying so itself, a user agent that
       names a crawler, and an iPhone at a pixel ratio under 2, which no
       real iPhone has. Nothing is sent for the visit. Server-side, track.js
       turns away the same user agents. */
    try {
        const ua = navigator.userAgent || "";
        if (navigator.webdriver === true
            || /bot|crawl|spider|slurp|headless|lighthouse/i.test(ua)
            || (/iPhone|iPod/.test(ua) && (window.devicePixelRatio || 1) < 2)) return;
    } catch (e) { /* counted as a visitor */ }

    const SESSION_KEY = "mazerats_session";
    const ENDPOINT = "/.netlify/functions/track";
    // Half a minute to two and a half (26 Dec 2026, the opening rush; it was four
    // seconds): one request where there were several, and a crowd's don't land with its
    // page loads. What is left when the visit ends is sent then, below. It waits for an
    // open entry form too.
    const FLUSH_MS = 30000 + Math.floor(Math.random() * 120000);
    const entering = function () {
        return ["entry", "sending"].some(function (n) {
            const el = document.getElementById("console-page-" + n);
            return !!el && el.getClientRects().length > 0;
        });
    };
    const MAX_BUFFER = 20;

    /* Random, and scoped to sessionStorage so it is gone when the tab closes.
       Deliberately NOT localStorage: a persistent id would turn this from
       "what gets used" into "what this person does", which is the line the
       policy draws. */
    let session = null;
    try {
        session = sessionStorage.getItem(SESSION_KEY);
        if (!session) {
            session = Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
            sessionStorage.setItem(SESSION_KEY, session);
        }
    } catch (e) {
        // Private mode, or storage refused. Carry on without an id: the rows
        // are still useful in aggregate, just not groupable into visits.
        session = null;
    }

    let buffer = [];
    let timer = null;

    function due() {
        if (entering()) { timer = setTimeout(due, 20000); return; }
        flush(false);
    }

    function flush(useBeacon) {
        if (!buffer.length) return;
        if (switchedOff()) { buffer = []; return; }
        const payload = JSON.stringify({ session: session, events: buffer });
        buffer = [];
        clearTimeout(timer);
        timer = null;
        try {
            // sendBeacon survives the page going away, which is exactly when
            // the last few events of a visit would otherwise be lost.
            if (useBeacon && navigator.sendBeacon) {
                navigator.sendBeacon(ENDPOINT, new Blob([payload], { type: "application/json" }));
                return;
            }
            fetch(ENDPOINT, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: payload,
                keepalive: true,
            }).catch(function () { /* analytics must never surface an error */ });
        } catch (e) { /* likewise */ }
    }

    /* name  what happened  ("maze", "tab", "photo", "furni", "search"…)
       label which thing    (an id or a short label; never free text a
             visitor typed) */
    function track(name, label) {
        if (switchedOff()) { buffer = []; return; }
        buffer.push({
            name: String(name).slice(0, 40),
            label: label == null ? null : String(label).slice(0, 80),
            at: Date.now(),
        });
        if (buffer.length >= MAX_BUFFER) return flush(false);
        if (!timer) timer = setTimeout(due, FLUSH_MS);
    }

    window.Track = { event: track };

    /* Which page, and nothing about how you got here.

       The archive's own page view waits until home.html's gate has let the
       visitor IN (28 Sept 2026). This ran as soon as the file loaded, while
       the gate was still asking whether the site was open — and a Coming
       Soon or Maintenance visitor sent back to the landing page had already
       been counted as a visit to the archive, flushed on the way out. Umami
       was moved behind the gate for exactly this reason; this was missed.
       Every other page counts at once, as before. */
    const page = document.body.dataset.page || "unknown";
    if (page === "home" && !window.__mrRevealed) {
        document.addEventListener("mazerats:revealed", function () { track("page", page); }, { once: true });
    } else {
        track("page", page);
    }

    /* One delegated listener rather than a hook in every component: anything
       that wants to be counted marks itself up with data-track, so adding a
       new one is a markup change and this file never grows. */
    document.addEventListener("click", function (e) {
        const el = e.target.closest("[data-track]");
        if (!el) return;
        track(el.dataset.track, el.dataset.trackLabel || null);
    }, true);

    // Send what is left when the visit ends. visibilitychange fires reliably
    // on mobile where unload often does not.
    document.addEventListener("visibilitychange", function () {
        if (document.visibilityState === "hidden") flush(true);
    });
    window.addEventListener("pagehide", function () { flush(true); });
})();
