/* THE TWO-MINUTE WARNING (30 Oct 2026, the owner's: "If the site is in
   maintenance, but users are on the site, have it display a message dropping
   down from the top bar that says something like 'Maintenance! Site will be
   offline in [2 minute countdown]', after the 2 minute countdown, kick them
   to the landing page").

   home.html's gate only asks once, while the page loads, so a visitor who
   was already in kept the archive for as long as they kept the tab. Now an
   open page asks the settings again every POLL_MS (and the moment a hidden
   tab is looked at again). When it hears Maintenance it drops the warning
   down under the top bar and counts to the moment settings.js stamped
   (maintenanceKickAt: two minutes after the switch), then goes to the
   landing page. Switched back before then, the warning goes away again.

   An admin signed in to the Warren is warned too, but stays: the gate lets
   them in during Maintenance anyway.

   While the warning is up the page tells presence.js it is still here
   every PING_MS, so the Warren can count who is left (js/admin.js). The id
   is random, made for this tab, and never stored; the server forgets it
   two minutes after the last ping, or as soon as this page says goodbye. */
(function () {
    "use strict";
    /* The archive, and Fallin' Furni's own page (30 Oct 2026, the bug scan:
       it is shut by the same switch, and its players were neither warned
       nor moved). Not inside the homepage's game window, which is the same
       page in a frame: the homepage around it does the warning and the move. */
    /* And the atlas (30 Nov 2026, the owner's: Maintenance shuts /wizard now
       too; see the gate at the top of wizard.html). */
    const page = document.body.dataset.page;
    if (page !== "home" && page !== "wizard" && !(page === "fallinfurni" && window.top === window)) return;

    const POLL_MS = 30000;
    const PING_MS = 10000;
    const WARN_MS = 2 * 60 * 1000;      // the same as _maintenance.js
    // However late a tab hears it (asleep, or its clock behind), it is
    // shown the warning for at least this long before it is moved.
    const LEAST_MS = 20000;
    const PRESENCE = "/.netlify/functions/presence";

    let id = "";
    try {
        const bytes = new Uint8Array(12);
        crypto.getRandomValues(bytes);
        id = Array.from(bytes, b => (b % 36).toString(36)).join("") + Date.now().toString(36).slice(-4);
    } catch (e) { id = ""; }

    /* THE SERVER'S CLOCK (30 Oct 2026, the bug scan). The kick time is the
       server's, and a phone three minutes slow counted to it three minutes
       late (and stayed in the Warren's count all that while). Each ping's
       answer says the server's time; the difference, taken at the middle of
       the round trip, is added to this device's clock from then on. */
    let skew = 0;
    const now = () => Date.now() + skew;

    let deadline = 0;           // when this tab goes to the landing page; 0 = no warning
    let admin = null;           // null until asked; then true or false
    let bar = null, timeEl = null, ticker = 0, pinger = 0, poller = 0, pinged = false, gone = false;
    // The owner's popup message (settings.maintenanceMessage), and its window: see showPopup.
    let message = "", pop = null, popTimeEl = null, popFrom = null;

    function bucketUrl() {
        return "/.netlify/functions/settings?fresh=" + Math.floor(Date.now() / 10000);
    }

    /* What the last ping heard, and when it was sent (30 Oct 2026, the bug
       scan). A ping is never cached; a poll's answer can be as old as its
       ten-second bucket at the edge. So just after the switch went back, a
       poll could still say Maintenance and drop the warning again (or, just
       after it went on, take it away), until the next ping put it right. A
       poll that disagrees with a ping sent since its bucket began is the
       older word, and is let go. */
    let sureAt = 0, sureMaint = false;

    /* ON A 10s LEASH, ONE AT A TIME (13 Dec 2026, the bug scan): on a
       network that swallows requests the 30s poll and the 10s ping never
       came back, and every tick sent another, piling up. Each is aborted
       after 10 seconds (in the catch like any failure; the error reporter
       ignores aborts), and a tick that finds the last still out skips. */
    const LEASH_MS = 10000;
    function leash() {
        const ctl = typeof AbortController === "function" ? new AbortController() : null;
        const timer = ctl ? setTimeout(() => ctl.abort(), LEASH_MS) : 0;
        return { signal: ctl ? ctl.signal : undefined, done: () => clearTimeout(timer) };
    }
    let polling = false, pinging = false;

    async function poll() {
        if (gone || polling) return;
        polling = true;
        const bucketStart = Math.floor(Date.now() / 10000) * 10000;
        const l = leash();
        try {
            /* A background poll to the error reporter (1 Nov 2026): a phone
               tab in the background, its network cut by the browser, filed
               "Network failure on settings" for a poll the next one covers.
               Now only a run of failures is filed (js/error-report.js). */
            const res = await fetch(bucketUrl(), { cache: "no-store", headers: { "X-Background": "1" }, signal: l.signal });
            if (!res.ok) return;
            const s = await res.json();
            if (!s || typeof s.landingState !== "string") return;
            if (sureAt >= bucketStart && (s.landingState === "maintenance") !== sureMaint) return;
            if (typeof s.maintenanceMessage === "string") message = s.maintenanceMessage;
            heard(s.landingState, s.maintenanceKickAt);
        } catch (e) { /* the next poll asks again */ }
        finally { l.done(); polling = false; }
    }

    function heard(state, kickAt) {
        if (state !== "maintenance") { stand(); return; }
        const at = Date.parse(kickAt);
        const due = Math.max(Number.isFinite(at) ? at : now() + WARN_MS, now() + LEAST_MS);
        // Kept once set: a later answer only moves it if the switch was
        // turned off and on again (a later stamp), never nearer by a slow clock.
        if (!deadline || (Number.isFinite(at) && at > deadline)) deadline = due;
        warn();
    }

    // Switched back before the count ran out.
    function stand() {
        if (!deadline) return;
        deadline = 0;
        clearInterval(ticker); clearInterval(pinger);
        ticker = pinger = 0;
        goodbye();
        closePopup();
        if (bar) {
            bar.classList.remove("mw-open");
            setTimeout(() => { if (!deadline && bar) { bar.remove(); bar = null; } }, 400);
        }
    }

    async function isAdmin() {
        if (admin !== null) return admin;
        let token = null;
        try { token = localStorage.getItem("mazerats_admin_token"); } catch (e) { /* private mode */ }
        if (!token) return (admin = false);
        try {
            // On a leash (30 Oct 2026, the bug scan): a hung check left this
            // tab uncounted, asking again on every poll.
            const ctl = typeof AbortController === "function" ? new AbortController() : null;
            if (ctl) setTimeout(() => ctl.abort(), 8000);
            const res = await fetch("/.netlify/functions/auth", {
                signal: ctl ? ctl.signal : undefined,
                method: "POST",
                headers: { "Content-Type": "application/json", "x-admin-token": token },
                body: JSON.stringify({ action: "verify" })
            });
            /* Only a refusal is "not an admin" (16 Dec 2026, the bug scan): a 5xx
               from a database blip was kept as the answer for the whole page, and
               a signed-in admin was moved to the landing page with everybody else.
               Anything else is asked again on the next poll, as a failure is. */
            if (!res.ok && res.status !== 401 && res.status !== 403) return false;
            const r = res.ok ? await res.json() : null;
            admin = !!(r && r.username);
        } catch (e) {
            // Unanswered: asked again on the next poll, and moved meanwhile
            // only if the count runs out before then.
            return false;
        }
        return admin;
    }

    async function warn() {
        draw();
        showPopup();
        if (!ticker) { ticker = setInterval(tick, 1000); tick(); }
        const isA = await isAdmin();
        if (!deadline) return;
        if (bar) bar.classList.toggle("mw-admin", isA);
        if (pop) pop.classList.toggle("mw-admin", isA);
        if (isA || !id) return;
        if (!pinger) { pinger = setInterval(ping, PING_MS); ping(); }
    }

    function draw() {
        /* Still here from a stand-down less than 400ms ago (30 Oct 2026, the
           bug scan): dropped down again, or it counted on out of sight. And
           an admin's bar that had said everybody was moved goes back to the
           count when the switch is turned off and on again (a later stamp). */
        if (bar) {
            bar.classList.add("mw-open");
            bar.querySelector(".mw-text").textContent = "Site will be offline in";
            return;
        }
        bar = document.createElement("div");
        bar.className = "mw-bar";
        bar.setAttribute("role", "alert");
        bar.innerHTML =
            '<span class="mw-title">Maintenance!</span> ' +
            '<span class="mw-text">Site will be offline in</span> ' +
            '<span class="mw-time" aria-hidden="true">2:00</span>' +
            '<span class="mw-sr"></span>' +
            '<span class="mw-stay">You\'re signed in, so you\'ll stay.</span>';
        timeEl = bar.querySelector(".mw-time");
        // Read out once, in words, rather than a number changing every second.
        const mins = Math.round(Math.max(0, deadline - now()) / 60000);
        bar.querySelector(".mw-sr").textContent = mins >= 1 ? " about " + (mins === 1 ? "a minute" : mins + " minutes") + "." : " under a minute.";
        place();
        document.body.appendChild(bar);
        // Two frames, so the drop is seen from the top bar rather than appearing.
        requestAnimationFrame(() => requestAnimationFrame(() => bar && bar.classList.add("mw-open")));
    }

    /* Hung from the bottom of the top bar, wherever that is on this screen;
       from the very top while something covers the bar (30 Oct 2026, the bug
       scan: a game window over the header, Fallin' Furni enlarged or on a
       phone, had the warning hanging over its room). */
    function place() {
        if (!bar) return;
        const header = document.querySelector(".site-header");
        const r = header ? header.getBoundingClientRect() : null;
        let top = r ? Math.max(0, Math.round(r.bottom)) : 0;
        if (r && top > 0 && typeof document.elementFromPoint === "function") {
            const at = document.elementFromPoint(Math.round(window.innerWidth / 2), Math.max(0, Math.round(r.bottom) - 3));
            // The popup's dim layer over the header is not something covering it (1 Dec 2026, the bug scan).
            if (!at || (!header.contains(at) && !(pop && pop.contains(at)))) top = 0;
        }
        bar.style.top = top + "px";
    }
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, { passive: true });

    function tick() {
        if (!deadline) return;
        place();      // a game window may have opened over the top bar
        const left = Math.max(0, deadline - now());
        const secs = Math.ceil(left / 1000);
        if (timeEl) timeEl.textContent = Math.floor(secs / 60) + ":" + String(secs % 60).padStart(2, "0");
        if (popTimeEl) popTimeEl.textContent = Math.floor(secs / 60) + ":" + String(secs % 60).padStart(2, "0");
        if (left > 0) return;
        if (admin) {
            if (bar) bar.querySelector(".mw-text").textContent = "Visitors have been moved to the landing page.";
            if (timeEl) timeEl.textContent = "";
            clearInterval(ticker); ticker = 0;
            return;
        }
        leave();
    }

    /* THE OWNER'S MESSAGE, IN THE MIDDLE OF THE PAGE (30 Nov 2026, his: "a
       custom message that pops up when the maintenance countdown triggers").
       Written in the Warren beside the Maintenance switch; empty means no
       popup, only the bar. Drawn as the site's own window, with its own
       countdown and an OK in the site's brown button (.view-switch-btn).

       OK, the window's X, Escape or a press on the dimmed page closes it,
       and that is all they do: the bar above goes on counting, and the page
       still goes to the landing page when it runs out. Shown once per
       Maintenance in a tab (sessionStorage, by the kick time), so the next
       poll does not bring it back; switched off and on again, it shows again. */
    function popupKey() { return "mazerats_mw_popup:" + deadline; }
    function showPopup() {
        if (pop || !deadline || !message || gone) return;
        // Where focus was, to hand it back on closing (1 Dec 2026, the bug scan: it fell to <body>, outside a sheet still open behind).
        popFrom = document.activeElement && document.activeElement !== document.body ? document.activeElement : null;
        try { if (sessionStorage.getItem(popupKey())) return; } catch (e) { /* shown, and remembered for this page only */ }
        pop = document.createElement("div");
        pop.className = "mw-pop";
        pop.innerHTML =
            '<div class="modal mw-pop-window" role="dialog" aria-modal="true" aria-labelledby="mw-pop-title" aria-describedby="mw-pop-msg">' +
                '<div class="chrome-titlebar"><h2 id="mw-pop-title">Maintenance</h2>' +
                '<button type="button" class="chrome-close" aria-label="Close"><img src="/assets/img/modal_topclose_x.png" alt="" aria-hidden="true"></button></div>' +
                '<div class="chrome-frame"><p class="mw-pop-msg" id="mw-pop-msg"></p>' +
                '<p class="mw-pop-when">The site goes offline in <b class="mw-pop-time">2:00</b></p>' +
                '<p class="mw-pop-stay">You\'re signed in, so you\'ll stay.</p>' +
                '<button type="button" class="view-switch-btn mw-pop-ok">OK</button></div>' +
            '</div>';
        // Text, never markup: the message is typed in the Warren.
        pop.querySelector(".mw-pop-msg").textContent = message;
        popTimeEl = pop.querySelector(".mw-pop-time");
        if (admin) pop.classList.add("mw-admin");
        const close = () => closePopup(true);
        pop.querySelector(".mw-pop-ok").addEventListener("click", close);
        pop.querySelector(".chrome-close").addEventListener("click", close);
        let downOnDim = false;
        pop.addEventListener("pointerdown", e => { downOnDim = e.target === pop; });
        pop.addEventListener("click", e => { if (e.target === pop && downOnDim) close(); });
        pop.addEventListener("keydown", e => { if (e.key === "Escape") { e.stopPropagation(); close(); } });
        registerEscape();
        document.body.appendChild(pop);
        tick();
        requestAnimationFrame(() => requestAnimationFrame(() => {
            if (!pop) return;
            pop.classList.add("mw-pop-open");
            try { pop.querySelector(".mw-pop-ok").focus({ preventScroll: true }); } catch (e) { /* focus is a nicety */ }
            try { if (window.FocusTrap) window.FocusTrap.refresh(); } catch (e) { /* the trap's own business */ }
        }));
    }
    /* With the site's own Escape handling, which listens first and closes the front window (1 Dec 2026, the bug scan: with a
       maze window open behind, Escape closed that and left the popup up). The popup's own listener stays for a page without it. */
    let escapeRegistered = false;
    function registerEscape() {
        if (escapeRegistered || !window.EscapeLayers || typeof EscapeLayers.register !== "function") return;
        escapeRegistered = true;
        EscapeLayers.register({ elements: () => (pop ? [pop] : []), close: () => closePopup(true) });
    }

    function closePopup(byHand) {
        if (!pop) return;
        if (byHand) { try { sessionStorage.setItem(popupKey(), "1"); } catch (e) { /* private mode */ } }
        const was = pop, back = popFrom;
        popFrom = null;
        if (back && back.isConnected) { try { back.focus({ preventScroll: true }); } catch (e) { /* nowhere to hand it */ } }
        pop = null;
        popTimeEl = null;
        was.classList.remove("mw-pop-open");
        setTimeout(() => was.remove(), 200);
    }

    async function ping() {
        if (!deadline || gone || pinging) return;
        pinging = true;
        pinged = true;
        const sentAt = Date.now();
        const l = leash();
        try {
            const res = await fetch(PRESENCE, {
                signal: l.signal,
                method: "POST",
                // The next ping covers a missed one, as for the poll above.
                headers: { "Content-Type": "application/json", "X-Background": "1" },
                body: JSON.stringify({ id })
            });
            const r = res.ok ? await res.json() : null;
            const serverAt = r && Date.parse(r.now);
            if (Number.isFinite(serverAt)) skew = serverAt - (sentAt + Date.now()) / 2;
            // The ping is a poll too: switched back, or a later stamp.
            if (r && r.ok === false && r.landingState) { sureAt = sentAt; sureMaint = r.landingState === "maintenance"; heard(r.landingState, ""); }
            else if (r && r.ok) { sureAt = sentAt; sureMaint = true; heard("maintenance", r.kickAt || ""); }
        } catch (e) { /* counted as gone after a while; the count goes on */ }
        finally { l.done(); pinging = false; }
    }

    function goodbye() {
        if (!pinged || !id) return;
        pinged = false;
        const body = JSON.stringify({ id, leaving: true });
        try {
            if (navigator.sendBeacon && navigator.sendBeacon(PRESENCE, new Blob([body], { type: "application/json" }))) return;
        } catch (e) { /* fetch below */ }
        try { fetch(PRESENCE, { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: true }); } catch (e) { /* the row expires */ }
    }

    // As home.html's gate bounces: said to the error reporter and to the landing page first.
    function leave() {
        if (gone) return;
        gone = true;
        clearInterval(ticker); clearInterval(pinger); clearInterval(poller);
        goodbye();
        try { localStorage.setItem("mazerats_landing_state", "maintenance"); } catch (e) { /* private mode */ }
        try { sessionStorage.setItem("mazerats_bounced", String(Date.now())); } catch (e) { /* the landing page's own guard */ }
        try { if (window.MazeErrors && typeof MazeErrors.leaving === "function") MazeErrors.leaving("/"); } catch (e) { /* never worth staying */ }
        location.replace("/");
    }

    window.addEventListener("pagehide", goodbye);
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") poll(); });
    // Hidden tabs too (a browser slows them to about once a minute): a tab
    // left in the background is still a visitor to move.
    poller = setInterval(poll, POLL_MS);
})();
