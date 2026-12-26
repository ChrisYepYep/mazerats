/* Draggable Habbo-style "console" modal — opened via the header's console
   button (see home.html/style.css's .header-console-btn), built from the
   cnsl-* sprite set in assets/img/console/. Self-contained (own file, not
   folded into home.js) since it's a fairly independent feature: its own
   open/close, drag, tab pages, and the contributors read; the Add Maze Info,
   Missing Pieces and Profile pages are built by their own files
   (js/console-info.js, js/console-profile.js). */
document.addEventListener("DOMContentLoaded", () => {
    const modal = document.getElementById("console-modal");
    const openBtn = document.getElementById("header-console-btn");
    if (!modal || !openBtn) return; // page doesn't have the console (e.g. warren.html)

    const frame = document.getElementById("console-frame");
    const closeBtn = document.getElementById("console-close-btn");
    const tabButtons = document.querySelectorAll(".console-tab-btn");
    const screenScroll = document.getElementById("console-screen-scroll");
    const pages = {
        // What the CONTACT tab lands on: the choice between the two reasons
        // anyone opens it.
        contact: document.getElementById("console-page-contact"),
        people: document.getElementById("console-page-people"),
        privacy: document.getElementById("console-page-privacy"),
        // The signed-in player's page, built by js/console-profile.js
        // whenever it is shown (see the console:page event below).
        profile: document.getElementById("console-page-profile"),
        // Not tab-reachable — only ever shown by the Send button on
        // success, and left out of the tabButtons active-state match
        // below since no tab's data-page is "thanks".
        thanks: document.getElementById("console-page-thanks"),
        // Between Send and the thanks (5 Oct 2026; startSending below).
        sending: document.getElementById("console-page-sending"),
        // The pages behind that choice. None is a tab of its own; CONTACT
        // stays lit while any shows, because all of them are still that tab
        // (see CONTACT_PAGES below). info and missing are built by
        // js/console-info.js.
        message: document.getElementById("console-page-message"),
        info: document.getElementById("console-page-info"),
        missing: document.getElementById("console-page-missing"),
        // Event Submission (30 Sept 2026), wired further down this file.
        entry: document.getElementById("console-page-entry"),
        // A notification waiting to be read (5 Oct 2026; NOTIFICATIONS
        // below). Not a tab, like thanks.
        notice: document.getElementById("console-page-notice"),
        // The PROFILE tab's own page, a choice of Notifications or Edit
        // Profile (5 Oct 2026, the owner's), and the Notifications list.
        me: document.getElementById("console-page-me"),
        notices: document.getElementById("console-page-notices")
    };

    // Notifications waiting, oldest first (NOTIFICATIONS, near the end).
    // Declared up here because openConsole reads it.
    let notices = [];

    // Which pages belong to the CONTACT tab, so the row of tab lights keeps
    // saying where you are rather than going blank on a sub-page.
    const CONTACT_PAGES = ["contact", "message", "info", "missing", "entry", "sending"];
    // And the PROFILE tab's: its landing page, Edit Profile and the list.
    const PROFILE_PAGES = ["me", "profile", "notices", "notice"];
    /* Where the console lands: the Profile tab's page of two choices, or,
       on a page that has no such page (fallinfurni.html loads this file
       too, with the console as it was), Edit Profile as it always did —
       a missing page would leave the screen blank (the bug scan, 5 Oct
       2026). */
    const landingPage = () => (pages.me ? "me" : "profile");
    const FORM_PAGES = ["entry", "message", "info", "profile"];

    function clearPrivacyHash() {
        if (location.hash === "#privacy") {
            // Keeping the state: home.js marks its windows and views in it.
            history.replaceState(history.state, "", location.pathname + location.search);
        }
    }

    function showPage(name) {
        // An entry on its way, or sent while they were elsewhere (entryStandIn).
        if (name === "entry" && entryStandIn()) return;
        // The footer's Privacy Policy link parks a "#privacy" hash in the
        // URL to trigger opening straight to this page (see
        // openPrivacyFromHash below) — once the console-screen moves on to
        // a different page, that hash no longer describes what's showing,
        // so clear it. Left alone while name is still "privacy" itself,
        // including the very showPage("privacy") call that hash triggers.
        if (name !== "privacy") clearPrivacyHash();
        /* Where the focus is, before its page is hidden (13 Dec 2026, the
           bug scan): Contact Us, Send, OK, Back and the rest hid the very
           button pressed, and focus fell to the page body. Moved only when
           it was in the console: on a page now going away, or parked on the
           frame by the last change (Sending..., which has no button). */
        const active = document.activeElement;
        const fromKey = active && modal.contains(active)
            ? Object.keys(pages).find(key => pages[key] && pages[key].contains(active)) : null;
        const moveFocus = modal.style.display === "block" && pages[name]
            && ((fromKey && fromKey !== name) || (focusParked && active === frame));
        focusParked = false;
        Object.entries(pages).forEach(([key, el]) => {
            // A page missing from this page's HTML is skipped rather than
            // thrown on, which would stop every tab from switching at all.
            if (!el) return;
            // The thanks page uses a flex column (see .console-page-thanks)
            // so its OK button can be pinned to the bottom — an inline
            // style here would otherwise beat that rule outright regardless
            // of specificity, forcing it back to a plain block.
            el.style.display = key !== name ? "none" : (key === "thanks" || key === "notice" || key === "notices" || key === "sending" ? "flex" : "block");
        });
        // On a page with no Profile landing (fallinfurni.html) the tab is
        // still data-page="profile" (5 Oct 2026, the bug scan: it never lit).
        const litTab = CONTACT_PAGES.includes(name) ? "contact" : PROFILE_PAGES.includes(name) ? (pages.me ? "me" : "profile") : name;
        tabButtons.forEach(btn => btn.classList.toggle("active", btn.dataset.page === litTab));
        // All four pages share one scrollable container (#console-screen-
        // scroll) — its scrollTop otherwise carries over from whichever
        // page was showing before, and the browser clamps that straight to
        // the new page's own max scroll, landing it scrolled to the bottom
        // instead of a fresh page starting at the top.
        if (screenScroll) screenScroll.scrollTop = 0;
        // For the pages other files build, which want to fill themselves
        // each time they are shown rather than once at load.
        document.dispatchEvent(new CustomEvent("console:page", { detail: { name } }));
        // After the event, so a page built on it has its buttons. A caller
        // that focuses a field of its own afterwards still wins.
        if (moveFocus) {
            const page = pages[name];
            const ok = name === "thanks" ? document.getElementById("console-thanks-ok") : null;
            /* A form starts at its heading (26 Dec 2026, the second scan): its
               first button is past the fields, and can be a picture's Remove
               or Back, where a stray Enter loses pictures or the time Send was
               pressed. Not its first field, which raises a phone's keyboard. */
            const title = FORM_PAGES.includes(name) ? page.querySelector(".console-page-title") : null;
            if (title) title.tabIndex = -1;
            // Never Sending...'s Cancel: a second press of Enter on Send would be on it.
            const target = name === "sending" ? null : title || (canTakeFocus(ok) ? ok : null)
                || Array.from(page.querySelectorAll("button:not([disabled])")).find(canTakeFocus);
            if (target) target.focus({ preventScroll: true });
            else if (frame) { frame.focus({ preventScroll: true }); focusParked = true; }
        }
    }
    // Focus put on the frame by showPage for want of a button (above).
    let focusParked = false;

    tabButtons.forEach(btn => {
        btn.addEventListener("click", () => showPage(btn.dataset.page));
    });

    // ---------- default position ----------

    // Anchored to #browse-window (the main chrome window) rather than a
    // fixed spot in the viewport — sits just off its right edge, vertically
    // centered to it. Computed fresh (via getBoundingClientRect, so it
    // accounts for the window's actual responsive position) every time the
    // console opens, right up until the user drags it somewhere themselves
    // — from then on their placement sticks across closes/reopens, same as
    // before, instead of snapping back to this default. Declared here,
    // ahead of openConsole below, since openPrivacyFromHash can call
    // openConsole synchronously during this same setup pass (a page loaded
    // straight at #privacy) — any later and hasBeenDragged would still be
    // in its temporal dead zone at that point.
    let hasBeenDragged = false;

    // Below this the browse window is nearly the full width of the screen,
    // so there is no "beside it" to sit in. Matches the phone breakpoint
    // css/style.css uses throughout.
    const CONSOLE_PHONE_MAX = 640;

    function positionConsoleDefault() {
        const maxLeft = Math.max(0, window.innerWidth - modal.offsetWidth);
        const maxTop = Math.max(0, window.innerHeight - modal.offsetHeight);

        /* On a phone the console is centred on the screen instead of
           anchored beside the browse window. Anchoring put its right edge
           exactly on the viewport boundary with 118px of page beside it on
           a 375px screen — and until it could be dragged by touch at all
           (see the drag below) there was no way to move it off there. */
        if (window.innerWidth <= CONSOLE_PHONE_MAX) {
            modal.style.left = Math.round(Math.min(maxLeft, Math.max(0, (window.innerWidth - modal.offsetWidth) / 2))) + "px";
            // Held nearer the top than the middle: a phone keyboard opening
            // for the Contact form takes the bottom half of the screen.
            modal.style.top = Math.round(Math.min(maxTop, Math.max(0, window.innerHeight * 0.16))) + "px";
            modal.style.transform = "none";
            return;
        }

        const chromeWindow = document.getElementById("browse-window");
        if (!chromeWindow) return;
        const winRect = chromeWindow.getBoundingClientRect();
        // Nudged 128px left and 40px up from dead-flush-and-centered on the
        // window's right edge, purely by eye/preference.
        const left = winRect.right - 128;
        const top = winRect.top + winRect.height / 2 - modal.offsetHeight / 2 - 40;
        modal.style.left = Math.min(maxLeft, Math.max(0, left)) + "px";
        modal.style.top = Math.min(maxTop, Math.max(0, top)) + "px";
        modal.style.transform = "none";
    }

    // Nothing used to reclamp the console's position on a browser window
    // resize — open it at a wide viewport, then shrink the window without
    // closing it, and it stayed exactly where it was, potentially entirely
    // outside the new (smaller) viewport with no way to drag it back short
    // of reloading the page. Reuses the exact same clamping math the drag
    // handler below already applies on every mousemove.
    /* RE-PLACED, NOT PINNED TO AN EDGE (10 Oct 2026, the bug scan). The
       clamp above only pushed a console that had gone off-screen back to
       the nearest edge, so a phone turned sideways and back left it
       squashed against one side until it was shut and opened again. Now:
       one never dragged follows its default place (positionConsoleDefault,
       where it opens — centred on a phone) on every resize; one that was
       dragged keeps its place while it still fits whole, and if it no
       longer does, goes back to that default place, as on opening, rather
       than to an edge. Not mid-drag (the drag clamps itself). Only when
       the WIDTH has changed (a rotation, a window resized): a phone
       keyboard opening for the Contact form changes just the height, and
       that keeps the old nudge back on-screen, so the form does not jump
       about under the typing. A rotation is asked about again a moment
       later too: some phones fire orientationchange before the new
       innerWidth is in. */
    let placedForWidth = window.innerWidth;
    function clampConsoleToViewport() {
        if (modal.style.display !== "block") return; // closed — nothing to reposition
        if (dragging) return;
        const widthChanged = window.innerWidth !== placedForWidth;
        placedForWidth = window.innerWidth;
        if (widthChanged && !hasBeenDragged) { positionConsoleDefault(); return; }
        const rect = modal.getBoundingClientRect();
        const maxLeft = Math.max(0, window.innerWidth - modal.offsetWidth);
        const maxTop = Math.max(0, window.innerHeight - modal.offsetHeight);
        const left = Math.min(maxLeft, Math.max(0, rect.left));
        const top = Math.min(maxTop, Math.max(0, rect.top));
        if (left === rect.left && top === rect.top) return; // already fully on-screen
        if (widthChanged) {
            hasBeenDragged = false;
            positionConsoleDefault();
            return;
        }
        modal.style.left = left + "px";
        modal.style.top = top + "px";
        modal.style.transform = "none";
    }
    window.addEventListener("resize", clampConsoleToViewport);
    window.addEventListener("orientationchange", () => {
        clampConsoleToViewport();
        setTimeout(clampConsoleToViewport, 300);
    });

    // ---------- open/close ----------

    let dataLoaded = false;

    /* Where focus goes back to on closing. Closing (X or Escape) used to
       leave focus on a button that had just been hidden, which drops a
       keyboard user at the top of the page. Recorded only on a real open,
       not on a page change inside an open console. */
    let opener = null;

    /* A WINDOW TO A SCREEN READER, AND FOCUS INSIDE IT (27 Oct 2026, the
       overnight audit). It was a plain <div>: nothing announced a window
       or its name on opening, and focus stayed on the header button behind
       it, so Tab went on through the page underneath. Named by its title,
       as the Profiles window is; not aria-modal, since it is not modal (the
       page behind stays usable; see FLOATING in js/site.js). The frame
       takes the focus itself, with no ring (style.css), so nothing about
       how it looks changes; closing already hands it back (closeConsole). */
    if (frame) {
        frame.setAttribute("role", "dialog");
        if (document.getElementById("console-drag-handle-title")) frame.setAttribute("aria-labelledby", "console-drag-handle-title");
        frame.setAttribute("tabindex", "-1");
    }
    function focusConsole() {
        if (!frame || modal.style.display !== "block") return;
        // A page that has already put focus on its own field (Set a nickname) keeps it.
        if (modal.contains(document.activeElement)) return;
        frame.focus({ preventScroll: true });
    }

    function openConsole(defaultPage) {
        const opening = modal.style.display !== "block";
        if (opening) {
            if (window.Track && typeof Track.event === "function") Track.event("console-open", defaultPage || "home");
            const active = document.activeElement;
            opener = active && active !== document.body && !modal.contains(active) ? active : null;
        }
        modal.style.display = "block";
        // Lands on Profile by default, the first tab — otherwise the tab buttons' own
        // .active state (only ever changed by clicking one) could disagree
        // with which page is actually showing after a close/reopen that
        // happened to follow a click on a different tab. openPrivacyFromHash
        // below passes "privacy" instead, landing there directly rather
        // than flashing through Profile first (which would also clear the
        // #privacy hash immediately via showPage's own cleanup, before the
        // privacy page ever actually showed).
        // A notification waiting goes first, unless the console was opened
        // for something particular (privacy, an entry link).
        showPage(!defaultPage && notices.length && pages.notice ? "notice" : (defaultPage || landingPage()));
        if (!defaultPage && notices.length && pages.notice) showNotice();
        /* A dragged one is checked as on a resize (10 Oct 2026): a width
           changed while it was shut takes it back to its default place if
           it no longer fits. */
        if (!hasBeenDragged) { positionConsoleDefault(); placedForWidth = window.innerWidth; }
        else clampConsoleToViewport();
        // loadContributors sets dataLoaded itself, and only on a list that
        // actually arrived — so a failed read is asked again on the next open.
        if (!dataLoaded) loadContributors();
        // Only on a real open: a page change inside an open console leaves focus where it is.
        if (opening) {
            focusConsole();
            /* Opened on arrival (#privacy, #submit-entry) while home.html's
               gate still hides the page, focus() did nothing: again once
               it is shown, unless the focus has gone somewhere since. */
            if (!window.__mrRevealed) {
                document.addEventListener("mazerats:revealed", () => {
                    const a = document.activeElement;
                    if (!a || a === document.body || a === document.documentElement) focusConsole();
                }, { once: true });
            }
        }
    }

    // Something the opener can no longer take: gone from the page, hidden,
    // or inside an inert region (the closed side menu, see wireSideMenu in
    // js/home.js). focus() on any of those silently does nothing.
    function canTakeFocus(el) {
        return !!(el && document.body.contains(el) && typeof el.focus === "function"
            && el.getClientRects().length && !(el.closest && el.closest("[inert]")));
    }

    /* opts.keepFocus is for a caller closing the console in order to open
       another window, which takes focus itself; handing it back to the
       opener would pull it out from under that window. And even without
       it, focus is only restored if it is still in the console (or lost to
       the body): anything that has already taken it elsewhere keeps it. */
    function closeConsole(opts) {
        const active = document.activeElement;
        const hadFocus = !active || active === document.body || modal.contains(active);
        modal.style.display = "none";
        clearPrivacyHash();
        const back = opener;
        opener = null;
        /* Said aloud, as console:page is (29 Sept 2026): a page that works
           while it is shown needs to know it no longer is. The Profile
           (js/console-profile.js) kept `showing` true after the console
           shut, and refetched player-profile at every later sign-in
           announcement for a window nobody could see. Before the focus
           return below, which may end the function early. */
        try { document.dispatchEvent(new CustomEvent("console:close")); } catch (e) { /* no listeners, no loss */ }
        if ((opts && opts.keepFocus) || !hadFocus) return;
        let landing = canTakeFocus(back) ? back : null;
        if (!landing && back && back.closest && back.closest("#side-menu")) {
            landing = document.getElementById("side-spine");
        }
        if (!canTakeFocus(landing)) landing = document.getElementById("header-console-btn");
        if (canTakeFocus(landing)) landing.focus({ preventScroll: true });
    }

    openBtn.addEventListener("click", () => openConsole());
    // Wrapped, so the click event is not read as closeConsole's options.
    closeBtn.addEventListener("click", () => closeConsole());

    /* Escape closes it, like every other modal on the site — the room modal,
       the lightbox and both of the landing page's own modals all do, and
       this was the one that only answered its X.

       Through the shared top-most-layer rule (EscapeLayers, js/site.js)
       rather than a listener of its own. This used to step aside whenever
       the room modal was open, on the belief that the modal was in front —
       but the console sits at z-index 200 against the overlay's 100, so it
       is the one in front, and Escape was closing the window BEHIND it.
       The shared rule compares where each actually paints. */
    if (window.EscapeLayers) {
        window.EscapeLayers.register({
            elements: () => modal.style.display === "block" ? [modal] : [],
            close: () => closeConsole()
        });
    }

    // The footer's Privacy Policy link (js/site.js) points at
    // "#privacy" on this page — a same-page hash change if already here,
    // a normal navigation otherwise — so this needs to run both at load
    // and on hashchange, same pattern as js/home.js's own openEventFromHash.
    function openPrivacyFromHash() {
        if (location.hash === "#submit-entry") return openEntryFromHash();
        /* /home#contact-us: the Contact Us form itself (2 Dec 2026, the
           owner's), where the 404 page sends a visitor to report a broken
           link. Taken off the address once open, as #submit-entry is. */
        if (location.hash === "#contact-us") {
            if (!pages.message) return;
            openConsole("message");
            try { history.replaceState(history.state, "", location.pathname + location.search); } catch (e) { /* a sandboxed frame */ }
            return;
        }
        if (location.hash !== "#privacy") return;
        openConsole("privacy");
    }
    window.addEventListener("hashchange", openPrivacyFromHash);

    /* /home#submit-entry opens the console on its Event Submission page
       (30 Sept 2026, the owner's) — what a description's
       [words](console:entry) link points at (see js/guide-text.js), so an
       event can say "Submit your entry" and mean it. Taken back off the
       address once it has opened, as #nickname is, so a refresh does not
       open it again. */
    function openEntryFromHash() {
        if (location.hash !== "#submit-entry") return;
        // Only home.html has the page. Fallin' Furni's console has none, and
        // opening it there showed an empty screen with no tab lit.
        if (!pages.entry) return;
        openConsole("entry");
        // Back from Sign in on that page (entrySignIn): its name again.
        restoreEntryName();
        try { history.replaceState(history.state, "", location.pathname + location.search); } catch (e) { /* a sandboxed frame */ }
    }

    // The same link clicked on this page: straight to the page, with no
    // navigation — from inside a maze or event window the address is that
    // record's, so a plain link would reload the archive to get here. The
    // window it was pressed in is left open underneath.
    document.addEventListener("click", e => {
        const a = e.target && e.target.closest ? e.target.closest("a[data-console-page]") : null;
        if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        // A page this console lacks: the link's own address takes them there.
        const name = a.dataset.consolePage;
        if (!Object.prototype.hasOwnProperty.call(pages, name) || !pages[name]) return;
        e.preventDefault();
        openConsole(name);
    });
    // The first look is at the END of this handler (30 Sept 2026), not here.
    // From here, a page loaded at #privacy opened the console before
    // loadContributors' own consts (contributorsListEl, contributorsAsking)
    // existed: a ReferenceError inside it (an unhandled rejection, and an
    // error report) and a People page stuck on its placeholder until the
    // console was shut and opened again.

    // ---------- drag ----------

    /* Anywhere on the yellow chrome drags the console — everything that
       shouldn't (buttons, form fields, the screen itself, its own
       scrollbar) is excluded by the closest() check below, rather than
       requiring the drag to start on one specific narrow handle.

       Pointer events, not mouse events. A touch drag emits touchmove and no
       mousemove at all, so on a phone the chrome could be pressed and the
       console would simply never move — it was undraggable on every
       touchscreen, which is the same bug the photo frames and furni cards
       already had and were fixed for (see startFrameDrag in js/home.js).
       The pointer is captured on the frame so the moves and the release
       still arrive after the finger leaves it, and .console-frame carries
       touch-action: none in the CSS, without which the browser claims the
       gesture as a page scroll and cancels the stream mid-drag. */
    let dragging = false;
    let dragPointerId = null;
    let dragOffsetX = 0;
    let dragOffsetY = 0;

    frame.addEventListener("pointerdown", (e) => {
        // Touch and pen report button 0 like a left click; this only rejects
        // a genuine middle or right mouse button.
        if (e.pointerType === "mouse" && e.button !== 0) return;
        if (e.target.closest("button, input, textarea, .console-screen")) return;
        dragging = true;
        dragPointerId = e.pointerId;
        hasBeenDragged = true;
        frame.classList.add("is-dragging");
        const rect = modal.getBoundingClientRect();
        dragOffsetX = e.clientX - rect.left;
        dragOffsetY = e.clientY - rect.top;
        // Switches from the initial centered transform to an explicit
        // left/top the first time it's dragged, anchored at the exact
        // spot it already visually occupied so there's no jump.
        modal.style.left = rect.left + "px";
        modal.style.top = rect.top + "px";
        modal.style.transform = "none";
        document.body.style.userSelect = "none";
        if (frame.setPointerCapture) {
            try { frame.setPointerCapture(e.pointerId); } catch (err) { /* already gone */ }
        }
        e.preventDefault();
    });

    window.addEventListener("pointermove", (e) => {
        if (!dragging || e.pointerId !== dragPointerId) return;
        const maxLeft = Math.max(0, window.innerWidth - modal.offsetWidth);
        const maxTop = Math.max(0, window.innerHeight - modal.offsetHeight);
        const left = Math.min(maxLeft, Math.max(0, e.clientX - dragOffsetX));
        const top = Math.min(maxTop, Math.max(0, e.clientY - dragOffsetY));
        modal.style.left = left + "px";
        modal.style.top = top + "px";
    });

    function endDrag(e) {
        if (!dragging || (e && e.pointerId !== dragPointerId)) return;
        dragging = false;
        dragPointerId = null;
        frame.classList.remove("is-dragging");
        document.body.style.userSelect = "";
    }

    window.addEventListener("pointerup", endDrag);
    // A cancelled pointer (the browser taking the gesture, a call arriving)
    // must not leave the console stuck to the finger.
    window.addEventListener("pointercancel", endDrag);

    // ---------- contact page ----------

    const messageInput = document.getElementById("console-contact-message");
    const usernameInput = document.getElementById("console-contact-username");
    const discordInput = document.getElementById("console-contact-discord");
    const hpInput = document.getElementById("console-contact-hp");
    const cancelBtn = document.getElementById("console-contact-cancel");
    const sendBtn = document.getElementById("console-contact-send");
    const statusEl = document.getElementById("console-contact-status");
    const thanksOkBtn = document.getElementById("console-thanks-ok");
    // The message page's form, whole. A page without it (or with half of
    // it) skips wiring the form rather than throwing here — which would
    // stop this handler before MazeConsole below is ever assigned, and take
    // the Add Maze Info and Missing Pieces pages down with it.
    const contactFormReady = !!(messageInput && usernameInput && discordInput && hpInput
        && cancelBtn && sendBtn && statusEl);

    /* The two forms' status lines are role="status" live regions, hidden
       (display:none) until there is something to say — and a screen reader
       often skips a region that enters the page with its words already in
       it. So (1 Oct 2026) the line is shown FIRST and its words set a frame
       later, as a change it will announce. Text the same as what is there
       is cleared at once, or the repeat (a second identical error) would
       be no change at all. A newer say, or a hide, cancels a pending one;
       liveText is what the line is about to say, for whoever asks before
       the frame. A hidden tab gets no frames, so it is set straight away. */
    const liveFrames = new WeakMap();
    const liveText = new WeakMap();
    function liveSay(el, text, isError) {
        if (liveFrames.has(el)) cancelAnimationFrame(liveFrames.get(el));
        liveFrames.delete(el);
        liveText.set(el, text || "");
        if (!text) {
            el.textContent = "";
            el.classList.toggle("is-error", Boolean(isError));
            el.style.display = "none";
            return;
        }
        el.style.display = "block";
        const put = () => {
            liveFrames.delete(el);
            el.textContent = text;
            el.classList.toggle("is-error", Boolean(isError));
        };
        if (document.hidden || typeof requestAnimationFrame !== "function") { put(); return; }
        if (el.textContent === text) el.textContent = "";
        liveFrames.set(el, requestAnimationFrame(put));
    }

    function showStatus(text, isError) {
        liveSay(statusEl, text, isError);
    }
    function hideStatus() {
        liveSay(statusEl, "");
    }

    /* Signed in, the Discord field has nothing left to ask. The name is
       already known, and the copy the server records is taken from the
       session rather than from this box — so leaving an editable field
       here would be inviting someone to type a name that would then be
       ignored.

       Swapped rather than prefilled, for that reason: a filled-in field
       looks editable, and this one is not. */
    const discordField = document.getElementById("console-contact-discord-field");
    const signedAsEl = document.getElementById("console-contact-signed-as");

    function paintContactIdentity(player) {
        if (!discordField || !signedAsEl) return;
        if (player) {
            discordField.hidden = true;
            signedAsEl.hidden = false;
            // A comma, not a dash: this line is set in Volter Goldfish, which
            // draws U+2014 as a musical note (see PICTURE_GLYPHS in js/site.js).
            // The nickname, never the Discord name (5 Oct 2026, the owner's),
            // as the event entry form has it.
            signedAsEl.textContent = `Sending as ${player.nick || "you"}, signed in with Discord.`;
        } else {
            discordField.hidden = false;
            signedAsEl.hidden = true;
            signedAsEl.textContent = "";
        }
    }

    if (window.Account) {
        paintContactIdentity(Account.current);
        Account.onChange(paintContactIdentity);
        Account.ready();
    }

    // Back to the choice screen, and empties the form on the way — coming
    // back to a half-written message you had already abandoned is worse
    // than starting again.
    if (contactFormReady) cancelBtn.addEventListener("click", () => {
        messageInput.value = "";
        usernameInput.value = "";
        discordInput.value = "";
        hideStatus();
        showPage("contact");
    });

    // The ways out of the choice screen. The two Missing Pieces pages are
    // js/console-info.js's; it fills them before they are shown.
    const choiceContactBtn = document.getElementById("console-choice-contact");
    const choiceInfoBtn = document.getElementById("console-choice-info");
    const choiceMissingBtn = document.getElementById("console-choice-missing");
    if (choiceContactBtn) choiceContactBtn.addEventListener("click", () => showPage("message"));
    if (choiceInfoBtn) choiceInfoBtn.addEventListener("click", () => MazeConsole.openInfo(null));
    if (choiceMissingBtn) choiceMissingBtn.addEventListener("click", () => MazeConsole.openMissing());

    // Saved server-side (netlify/functions/contact.js -> MongoDB, visible
    // on the admin page) and, if the function has RESEND_API_KEY/
    // CONTACT_NOTIFY_EMAIL configured, forwarded on as an email — that
    // recipient address lives only in Netlify's own environment variables,
    // never in this file or anywhere else client-side.
    if (contactFormReady) sendBtn.addEventListener("click", async () => {
        const message = messageInput.value.trim();
        if (!message) {
            // Said too (16 Dec 2026, the bug scan), as Event Submission says
            // a missing name: the focus alone was the only answer.
            showStatus("Write your message first.", true);
            messageInput.focus();
            return;
        }
        sendBtn.disabled = true;
        // The sent sound and the Sending... screen at once (5 Oct 2026, the
        // owner's): a cold function can take seconds. Success leaves it for
        // Thanks; a failure comes back here to say why.
        hideStatus();
        MazeConsole.startSending("message");
        try {
            await Api.submitContactMessage(message, usernameInput.value.trim(), discordInput.value.trim(), hpInput.value);
            messageInput.value = "";
            usernameInput.value = "";
            discordInput.value = "";
            hideStatus();
            // The Contact form's own confirmation (6 Oct 2026, the owner's
            // wording), given here rather than by changing the thanks page's
            // default, which other forms fall back on. Not if the visitor
            // has gone elsewhere meanwhile.
            if (MazeConsole.stillSending("message")) MazeConsole.showThanks("Response received. Thank you for contacting Maze Rats.");
        } catch (e) {
            MazeConsole.failedSending("message");
            // A blocked sender (403 { banned }) gets the site's own "Can't
            // Send" notice instead of the raw words (29 Sept 2026).
            if (window.Account && Account.writeRefused && Account.writeRefused(e.status, e.data, "send")) {
                hideStatus();
            } else if (e.status === 401) {
                /* A session the server has revoked (30 Sept 2026; see
                   writeRefusal in _bans.js), which answered with the cookie
                   cleared: the page is told, as the Event Submission page
                   tells it, and the message stays in its box. */
                if (window.Account && typeof Account.refresh === "function") Account.refresh();
                showStatus("You were signed out. Press Send again to send it without an account.", true);
            } else {
                showStatus(e.message || "Something went wrong. Try again in a moment.", true);
            }
        } finally {
            sendBtn.disabled = false;
        }
    });

    const thanksMessageEl = document.getElementById("console-thanks-message");
    const THANKS_DEFAULT = thanksMessageEl ? thanksMessageEl.textContent : "";
    const thanksNoteEl = document.getElementById("console-thanks-note");
    const thanksLinkEl = document.getElementById("console-thanks-link");
    if (thanksOkBtn) thanksOkBtn.addEventListener("click", () => showPage("contact"));

    /* The console, for the rest of the page. js/console-info.js fills the
       Add Maze Info and Missing Pieces pages and assigns openInfo and
       openMissing below; js/home.js calls them from a maze's INCOMPLETE tab
       and from the side menu. Those two are stubs until console-info.js has
       run, which is at DOMContentLoaded like this file — nothing can press
       a button before then. */
    /* THE CONSOLE'S SOUNDS (5 Oct 2026, the owner's): Habbo's own console
       sounds, cut from his clip — "sent" the moment a console form is sent
       (startSending, below: Contact Us, Add Maze Info, an event entry), and
       "notice" when a notification arrives (checkNotices). The clip was
       recorded low (peaking at 0.15 of full scale), and even 0.6 of it was
       "reallyyyy quiet" through speakers and headphones (the owner, 5 Oct
       2026), so the two files were raised six times, to peak at 0.9; then
       "lower the volume a bit": they play at 0.5 of that. A browser lets a page make no sound
       until the visitor has clicked, tapped or typed on it: one refused is
       kept and played at the first of those instead (a notification that
       came while they were away, met on their way back in). */
    const SOUND_VOLUME = 0.5;
    // ?v=2: the louder files, past anything the browser kept of the quiet ones.
    const SOUNDS = { sent: "/assets/sounds/console-sent.wav?v=2", notice: "/assets/sounds/console-notice.wav?v=2" };
    const soundEls = {};
    let soundWaiting = null;
    function playSound(name) {
        if (!SOUNDS[name] || typeof Audio !== "function") return;
        const el = soundEls[name] || (soundEls[name] = new Audio(SOUNDS[name]));
        el.volume = SOUND_VOLUME;
        try { el.currentTime = 0; } catch (e) { /* not loaded yet */ }
        const played = el.play();
        if (played && typeof played.catch === "function") {
            played.catch(err => { if (err && err.name === "NotAllowedError") waitForGesture(name); });
        }
    }
    function waitForGesture(name) {
        if (soundWaiting) { soundWaiting = name; return; }
        soundWaiting = name;
        const go = () => {
            ["pointerdown", "keydown", "touchend"].forEach(t => document.removeEventListener(t, go, true));
            const n = soundWaiting;
            soundWaiting = null;
            playSound(n);
        };
        ["pointerdown", "keydown", "touchend"].forEach(t => document.addEventListener(t, go, true));
    }

    // The send on the Sending... screen, and when it went up (startSending).
    const SENDING_MIN_MS = 900;
    let sendingFrom = null;
    let sendingAt = 0;
    // startSending's frame, until it words the page (see there).
    let sendingFrame = 0;
    /* CANCEL (26 Dec 2026, the owner's), on an event entry's Sending... only.
       `sendingStop` stops that send, and is null once its final step has been
       asked for: there may be an entry from then on, so the button greys
       rather than promise otherwise. Greyed, not taken away: nothing moves. */
    const sendingCancelBtn = document.getElementById("console-sending-cancel");
    let sendingStop = null;
    function paintSendingCancel() {
        if (!sendingCancelBtn) return;
        sendingCancelBtn.hidden = sendingFrom !== "entry";
        const had = document.activeElement === sendingCancelBtn;
        sendingCancelBtn.disabled = !sendingStop;
        // Greyed under the focus, it would drop it, and the thanks' OK would not get it (showPage).
        if (had && !sendingStop && frame) { frame.focus({ preventScroll: true }); focusParked = true; }
    }
    if (sendingCancelBtn) sendingCancelBtn.addEventListener("click", () => {
        // The second half of a double press on Send.
        if (!sendingStop || Date.now() - sendingAt < 500) return;
        sendingStop();
    });
    const sendingShowing = () => !!(pages.sending && pages.sending.style.display !== "none" && modal.style.display === "block");

    const MazeConsole = window.MazeConsole = {
        open(page) {
            if (modal.style.display === "block") showPage(page || "contact");
            else openConsole(page);
        },
        showPage,
        // The thanks page with its own sentence, then its default again for
        // the next time the Contact form uses it.
        // `note`: a second line under it, in the screen's ordinary weight.
        // `extra`: an element under those (an album's link).
        showThanks(text, note, extra) {
            const go = () => {
                sendingFrom = null;
                if (thanksMessageEl) thanksMessageEl.textContent = text || THANKS_DEFAULT;
                if (thanksNoteEl) { thanksNoteEl.textContent = note || ""; thanksNoteEl.hidden = !note; }
                if (thanksLinkEl) { thanksLinkEl.replaceChildren(...(extra ? [extra] : [])); thanksLinkEl.hidden = !extra; }
                /* Said with its OK, which showPage focuses (13 Dec 2026, the
                   bug scan): the page had no live region and nothing read it. */
                if (thanksOkBtn) {
                    const said = [thanksMessageEl && thanksMessageEl.id, note && thanksNoteEl && thanksNoteEl.id].filter(Boolean).join(" ");
                    if (said) thanksOkBtn.setAttribute("aria-describedby", said);
                    else thanksOkBtn.removeAttribute("aria-describedby");
                }
                showPage("thanks");
            };
            // Sending... stays up for a moment at least, so a quick answer
            // does not flash it past unread.
            const wait = sendingShowing() ? Math.max(0, SENDING_MIN_MS - (Date.now() - sendingAt)) : 0;
            if (!wait) { go(); return; }
            setTimeout(() => { if (sendingShowing()) go(); }, wait);
        },
        /* SENDING (5 Oct 2026, the owner's): the moment a form's Send is
           pressed and the form has passed its own checks, the sent sound and
           the Sending... screen — then the thanks when it lands
           (showThanks), or straight back to the form with the problem said
           there (failedSending). `from` is the page it was sent from. */
        startSending(from) {
            sendingFrom = from;
            sendingAt = Date.now();
            paintSendingCancel();
            /* Shown empty and worded a frame later, as liveSay does (13 Dec
               2026, the bug scan): the page is a role="status" region, and
               one that appears with its words already in it is often not
               read out. */
            const el = pages.sending && pages.sending.querySelector(".console-sending-message");
            if (el && !document.hidden && typeof requestAnimationFrame === "function") {
                if (sendingFrame) cancelAnimationFrame(sendingFrame);
                el.textContent = "";
                sendingFrame = requestAnimationFrame(() => { sendingFrame = 0; el.textContent = "Sending…"; });
            } else MazeConsole.sendingSay("");
            playSound("sent");
            showPage("sending");
        },
        // Progress on the Sending... screen ("Sending image 2 of 3..."); empty
        // puts back the plain "Sending...". A say here beats startSending's
        // pending one.
        sendingSay(text) {
            if (sendingFrame) { cancelAnimationFrame(sendingFrame); sendingFrame = 0; }
            const el = pages.sending && pages.sending.querySelector(".console-sending-message");
            if (el) el.textContent = text || "Sending…";
        },
        // Whether this page's send is the one still on screen — false once the
        // visitor has left it (another tab, the console shut).
        stillSending(from) { return sendingFrom === from && sendingShowing(); },
        // Back to the form, for its own words about what went wrong.
        failedSending(from) {
            const showing = MazeConsole.stillSending(from);
            /* Only this form's own send is let go (26 Oct 2026). Sent from
               another form meanwhile (an entry's picture still going up while
               a Contact message was sent from the tabs), the failure of the
               first emptied sendingFrom under the second, whose success then
               found nothing "still sending" and left Sending... up for good. */
            if (sendingFrom === from) sendingFrom = null;
            if (showing) showPage(from);
            return showing;
        },
        resetThanks() {
            if (thanksMessageEl) thanksMessageEl.textContent = THANKS_DEFAULT;
            if (thanksNoteEl) { thanksNoteEl.textContent = ""; thanksNoteEl.hidden = true; }
            if (thanksLinkEl) { thanksLinkEl.replaceChildren(); thanksLinkEl.hidden = true; }
        },
        openInfo() { MazeConsole.open("info"); },
        openMissing() { MazeConsole.open("missing"); },
        openProfile() { MazeConsole.open("profile"); },
        // close({ keepFocus: true }) when closing to open another window.
        close: (opts) => closeConsole(opts)
    };

    // ---------- event submission (30 Sept 2026) ----------

    /* A Habbo Origins username and one picture, sent to
       netlify/functions/event-entries.js — signed in or not. The server
       decides which event it is for (the one the admins have opened in the
       Warren, or the one event running right now); this page only asks, to
       say "Entering: ..." above the form, and says nothing when there is no
       such event. The picture is sent in the same request as the name: a
       single 4MB picture fits a function's body, and anything bigger that
       is shrunk here first (shrinkToFit). */
    const entryUsername = document.getElementById("console-entry-username");
    const entryImage = document.getElementById("console-entry-image");
    const entryHp = document.getElementById("console-entry-hp");
    const entryCancel = document.getElementById("console-entry-cancel");
    const entrySend = document.getElementById("console-entry-send");
    const entryStatus = document.getElementById("console-entry-status");
    const entryEventEl = document.getElementById("console-entry-event");
    const entrySignedAs = document.getElementById("console-entry-signed-as");
    const entryClosedEl = document.getElementById("console-entry-closed");
    const entryFormReady = !!(entryUsername && entryImage && entryHp && entryCancel && entrySend && entryStatus);

    /* AN ALBUM (11 Dec 2026, the owner's): the Warren can set an event to take
       up to forty pictures and give back a link to them. The picture part of
       the form, and sending it, are then js/console-album.js's (EntryAlbum). */
    const entrySingle = document.getElementById("console-entry-single");
    let entryAlbum = false;
    function setEntryAlbum(max) {
        entryAlbum = !!(max > 0 && window.EntryAlbum);
        if (entrySingle) entrySingle.hidden = entryAlbum;
        if (window.EntryAlbum) EntryAlbum.take(entryAlbum ? max : 0);
        paintEntryIdentity(window.Account ? Account.current : null);
    }

    const ENTRY_IMAGE_MAX = 4 * 1024 * 1024;
    // PNG and JPG only (30 Sept 2026, the owner's) — the server holds the
    // same line by the file's own bytes; see SIGNATURES in event-entries.js.
    // The last two are a JPEG's name on some Windows set-ups.
    const ENTRY_TYPES = ["image/png", "image/jpeg", "image/jpg", "image/pjpeg"];
    const ENTRY_EXTENSION = /\.(png|jpe?g)$/i;

    function entrySay(text, isError) {
        if (!entryStatus) return;
        // Shown first, worded a frame later: see liveSay above.
        liveSay(entryStatus, text, isError);
        /* Every problem is brought into view (26 Dec 2026, the bug scan): a
           failed send came back to the top of the form with its reason out of
           sight at the foot. Not from under someone typing their name. */
        if (isError && text && document.activeElement !== entryUsername) entryStatusInView();
    }

    /* An album's form can be screens long, with that line at its foot. Once
       it is worded (liveSay's frame). */
    function entryStatusInView() {
        entryStatus.style.scrollMarginBottom = "8px";       // clear of the screen's rim
        setTimeout(() => entryStatus.scrollIntoView({ block: "nearest" }), 80);
    }

    /* NO NAME (26 Dec 2026, the second scan): asked under the name box, which
       takes the focus, with both in sight. It was asked beside Send, screens
       below the box. An older page without the line has it there still. */
    const ENTRY_NAME_ASK = "What's your Habbo name?";
    const entryNameLine = document.getElementById("console-entry-name-status") || entryStatus;
    function askEntryName() {
        entrySay("");
        liveSay(entryNameLine, ENTRY_NAME_ASK, true);
        entryUsername.focus({ preventScroll: true });
        if (entryNameLine === entryStatus) return;
        const label = document.querySelector('label[for="console-entry-username"]') || entryUsername;
        label.style.scrollMarginTop = "8px";        // clear of the screen's rim
        label.scrollIntoView({ block: "start" });
    }
    // Answered: the question goes.
    function entryNameAsked() {
        if (entryNameLine && liveText.get(entryNameLine) === ENTRY_NAME_ASK) liveSay(entryNameLine, "");
    }

    /* SIGNING IN FROM HERE (16 Dec 2026, the bug scan): the trip to Discord
       used to come back to /home with the console shut, the typed Habbo name
       and every picked picture gone. It now comes back to #submit-entry,
       which reopens this page (openEntryFromHash), and the name rides along
       in this tab's sessionStorage. A browser can't carry picked files over
       a page load, so when there are some it says so first. */
    const ENTRY_NAME_KEPT = "mazerats_entry_name";
    async function entrySignIn() {
        if (!window.Account) return;
        const picked = entryPicked();
        if (picked && typeof Account.notice === "function") {
            const go = await Account.notice({
                title: "Sign In",
                html: `<p class="notice-lines">Signing in takes you to Discord and back. Your Habbo name comes back with you, but ${picked === 1 ? "your picture" : `your ${picked} pictures`} will need picking again.</p>`,
                actions: [{ label: "Sign in", value: "go", lead: true }, { label: "Stay here", value: "stay" }]
            });
            if (go !== "go") return;
        }
        const name = entryUsername ? entryUsername.value.trim() : "";
        try {
            // Empty too: its being there says this form began the trip (below).
            sessionStorage.setItem(ENTRY_NAME_KEPT, name);
        } catch (e) { /* storage refused: only the name is lost */ }
        entryLetGo = true;
        Account.signIn("/home#submit-entry");
        // Refused (a ban), or back from Discord to this same page: the pictures are still here.
        setTimeout(() => { entryLetGo = false; }, 3000);
    }
    /* Every other Sign in on the page, with this form begun, is this one (26
       Dec 2026, the second scan): the header's and the Profile's went without
       a word on an iPhone and came back to an empty, shut form. Asked by
       Account.signIn (js/account.js); true means it is dealt with here. */
    if (window.Account && pages.entry) Account.signInFrom = () => {
        if (!entryBegun()) return false;
        entrySignIn();
        return true;
    };
    /* Back from one that was cancelled or failed: discord-auth returns those
       to /home, not to the page they left, and the form stayed shut. */
    function openEntryFromFailedSignIn() {
        let mine = false;
        try { mine = sessionStorage.getItem(ENTRY_NAME_KEPT) !== null; } catch (e) { /* nothing kept, then */ }
        if (!mine || !pages.entry || !window.Account || !Account.signInFailed || location.hash) return;
        openConsole("entry");
        restoreEntryName();
    }
    // Back from that trip: the name put back, if the box is still empty.
    function restoreEntryName() {
        let kept = null;
        try {
            kept = sessionStorage.getItem(ENTRY_NAME_KEPT);
            sessionStorage.removeItem(ENTRY_NAME_KEPT);
        } catch (e) { return; }
        if (!kept || !entryUsername || entryUsername.value) return;
        const most = entryUsername.maxLength > 0 ? entryUsername.maxLength : 60;
        entryUsername.value = kept.slice(0, most);
    }

    function paintEntryIdentity(player) {
        if (!entrySignedAs) return;
        /* Shown signed out too (5 Oct 2026, the owner's wording): only an
           entry sent signed in can be told it was approved (the console
           notification; see event-entries.js), so a signed-out entrant is
           told so before sending. Signed in, the nickname, never the Discord
           name (nicknames apply to the whole site). A comma, not a dash:
           Volter draws U+2014 as a picture. */
        /* One line each (16 Dec 2026, the owner's): the page fits the
           screen without a scroll when closed or taking one picture. The
           screen is ~35 characters wide; Sign in is a button, as Add Maze
           Info's is. */
        entrySignedAs.hidden = false;
        /* Redrawn on every showing (setEntryAlbum, when the event's answer
           lands), and showPage has often just put focus on this very Sign in,
           the page's first button: the new one takes it back rather than
           letting it fall to the page (16 Dec 2026, the bug scan). */
        const hadFocus = entrySignedAs.contains(document.activeElement);
        if (player) {
            entrySignedAs.textContent = `Sending as ${player.nick || "you"}.`;
            return;
        }
        entrySignedAs.textContent = "";
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "console-link-btn";
        btn.textContent = "Sign in";
        btn.addEventListener("click", entrySignIn);
        entrySignedAs.append(btn, entryAlbum ? " to hear once it's approved and keep your link here." : " to hear once it's approved.");
        if (hadFocus) btn.focus({ preventScroll: true });
    }
    if (window.Account) {
        paintEntryIdentity(Account.current);
        Account.onChange(player => {
            paintEntryIdentity(player);
            if (entryFormReady) paintEntryLock();       // somebody else's, or nobody's, now
            if (entryShowing && window.EntryAlbum) EntryAlbum.paintMine();
        });
    }

    /* CLOSED (30 Sept 2026, the owner's): the Warren can shut entries
       altogether. The page then says so and its form is disabled, rather
       than letting somebody fill it in to be refused at Send. Learnt from
       ?action=open each time the page is shown, and from a POST refused
       with { closed: true } (closed while the page sat open). */
    /* The server's own words when it gives them (2 Oct 2026): a picked
       event opens and closes with its dates, so "closed" can be "Entries
       for Vermin's Vault open at 19:05 UTC on 3 October." */
    let ENTRY_CLOSED = "Entries are closed just now.";
    let entryClosed = false;
    /* PART SENT WHEN IT CLOSED (18 Dec 2026, the bug scan). A submission cut
       off by a bad connection could not be finished once its event closed:
       Send was disabled, or on Automatic the pictures were dropped, though
       the server still takes the rest (event-albums.js). While one is held
       the form is kept as it was with only Send and Cancel working, until it
       is sent, cleared or refused for good. entryMoved: closed isn't the
       word, but entries go to another event now, or are one picture.
       entryUnsure: a single picture whose answer never came, which may have
       been kept: Send again finds out (the same clientRef). */
    let entryMoved = false;
    let entryUnsure = false;
    let entryEventId = null;        // the event the form was last painted for
    function entryHeld() {
        if (entryAlbum) return !!(window.EntryAlbum && typeof EntryAlbum.held === "function" && EntryAlbum.held(entryUsername.value.trim()));
        return entryUnsure && !!entryRef;
    }
    function setEntryClosed(closed, message) {
        const was = entryClosed;
        const wasSaying = ENTRY_CLOSED;
        entryClosed = Boolean(closed);
        if (entryClosed && typeof message === "string" && message.trim()) ENTRY_CLOSED = message.trim();
        if (!entryFormReady) return;
        paintEntryLock();
        paintEntryDrop();
        if (liveText.get(entryStatus) === wasSaying && (entryClosed || was)) entrySay("");
    }
    function paintEntryLock() {
        const held = entryHeld();
        const locked = entryClosed || (entryMoved && held);
        entryUsername.disabled = locked;
        entryImage.disabled = locked;
        if (window.EntryAlbum) EntryAlbum.lock(locked);
        entrySend.disabled = entrySending || (entryClosed && !held);
        paintEntryFull(locked);
        paintEntryAgain(locked);
        /* Said at the top of the page (16 Dec 2026), not in the status line
           under Send. One that was said there before is taken away. */
        if (entryClosedEl) {
            entryClosedEl.hidden = !locked && !entryFull;
            entryClosedEl.textContent = !locked ? entryFull : !held ? ENTRY_CLOSED
                : entryAlbum ? "Entries have closed, but yours was already on its way. Press Send again to finish."
                : "Entries have closed. Yours may have arrived in time: press Send again to find out.";
        }
    }

    /* BOTH ENTRIES USED (26 Dec 2026, the owner's yes): a third was refused only
       at Send, with its pictures chosen and gone up. Now said in place of the
       form, with YOUR SUBMISSIONS under it, to an account the server has said
       it of: by its own list, asked for already (EntryAlbum.sentTo), or by a
       refusal just now (entryRefused). The form shows whenever that isn't
       certain, or has something in it, and Send still decides. Signed out it is
       whoever is at the screen, so it is only said once the same name is typed,
       and nothing is held back. */
    let entryFull = "";             // the words, while they stand in for the form
    let entryRefused = null;        // { who, event, at, had }: an account's, for ten minutes or until its list gets shorter
    const entryNamesFull = new Set();
    let entryTitle = "", entryClock = NaN;      // the open event's title; the server's time less this page's
    const entryWho = () => (window.Account && Account.current && Account.current.id != null ? String(Account.current.id) : null);
    const entryFullWords = () => `You've already sent two entries for ${entryTitle}: your entry and its correction. That's as many as there can be.`;
    const entryNameFull = () => `${entryEventId}|${entryUsername.value.trim().toLowerCase()}`;
    // A second entry accepted, or a third refused: nobody asks again to know it.
    function noteEntryFull(name) {
        const who = entryWho();
        if (!entryEventId || !entryTitle) return;
        if (who) entryRefused = { who, event: entryEventId, at: performance.now(), had: 0 };
        else entryNamesFull.add(`${entryEventId}|${name.toLowerCase()}`);
    }
    function paintEntryFull(locked) {
        const who = entryWho();
        const refused = !!entryRefused && entryRefused.who === who && entryRefused.event === entryEventId && performance.now() - entryRefused.at < 10 * 60 * 1000;
        const listed = !entryBegun() && !!window.EntryAlbum && typeof EntryAlbum.sentTo === "function"
            && EntryAlbum.sentTo(entryTitle, performance.now() + entryClock) >= 2;
        entryFull = who && !locked && !entrySending && entryKnown && entryTitle && (refused || listed) ? entryFullWords() : "";
        const stay = [entryEventEl, entryClosedEl, entryAgainEl, entryStatus, entryNameLine, document.getElementById("console-entry-mine"), entryCancel.parentElement];
        const page = pages.entry;
        const at = document.activeElement;
        Array.from(page.children).forEach(el => {
            if (stay.includes(el) || el.matches(".console-page-title, .console-hashline")) return;
            el.style.display = entryFull ? "none" : "";
        });
        entrySend.style.display = entryFull ? "none" : "";
        if (!entryFull) return;
        entrySay("");
        entryNameAsked();
        // Focus was on something now away.
        if (page.contains(at) && !canTakeFocus(at)) {
            const title = page.querySelector(".console-page-title");
            title.tabIndex = -1;
            title.focus({ preventScroll: true });
        }
    }

    /* ALREADY ENTERED (26 Dec 2026, the owner's words): said at the top of the
       form each time it opens to somebody with one in for this event. Signed
       in, by their own list, as above. Signed out, by this browser: which event
       its last entry was for and when, in localStorage, until entries open for
       another event or for 60 days. A single picture sent signed in isn't on
       that list, so it is kept with the account's id while the tab is open. */
    const ENTRY_AGAIN = "You've already sent an entry. Only send another to fix a genuine mistake, or if something went wrong the first time. Sending an unfinished entry early to get ahead won't work, and you'll be disqualified if we believe you've done so.";
    const ENTRY_SENT = "mazerats_entry_sent";
    let entrySent = null;           // { event, who, album }: sent from this page
    const entryAgainEl = document.createElement("p");
    entryAgainEl.className = "console-entry-closed";
    entryAgainEl.id = "console-entry-again";
    entryAgainEl.setAttribute("role", "status");
    entryAgainEl.style.display = "none";
    if (entryClosedEl) entryClosedEl.after(entryAgainEl);
    // Clear of the event's name above.
    [entryClosedEl, entryAgainEl].forEach(el => { if (el) el.style.marginTop = "0.375rem"; });
    function noteEntrySent(event, album) {
        const who = entryWho();
        entrySent = { event, who, album };
        try {
            if (!who) localStorage.setItem(ENTRY_SENT, JSON.stringify({ event, at: Date.now() }));
            else if (!album) sessionStorage.setItem(ENTRY_SENT, JSON.stringify({ event, at: Date.now(), who }));
        } catch (e) { /* storage refused: known until the page is left */ }
    }
    function entryInAlready() {
        const who = entryWho();
        if (!entryEventId) return false;
        if (entrySent && entrySent.event === entryEventId && entrySent.who === who) return true;
        if (who && window.EntryAlbum && typeof EntryAlbum.sentTo === "function" && EntryAlbum.sentTo(entryTitle, performance.now() + entryClock) > 0) return true;
        try {
            const box = who ? sessionStorage : localStorage;
            const row = JSON.parse(box.getItem(ENTRY_SENT) || "null");
            if (!row) return false;
            if (row.event !== entryEventId || !(Date.now() - row.at < 60 * 24 * 60 * 60 * 1000)) { box.removeItem(ENTRY_SENT); return false; }
            return !who || row.who === who;
        } catch (e) { return false; }
    }
    function paintEntryAgain(locked) {
        if (entrySending) return;
        // Or with a name that has used both: told that, under the box.
        const both = !!entryFull || (!entryWho() && entryNamesFull.has(entryNameFull()));
        const text = entryShowing && entryKnown && !locked && !both && entryInAlready() ? ENTRY_AGAIN : "";
        if ((liveText.get(entryAgainEl) || "") !== text) liveSay(entryAgainEl, text);
    }

    /* The single picture's drop box: what was chosen, with a little copy
       of it, or what to do. */
    const entryThumb = document.getElementById("console-entry-thumb");
    const entryDropMain = document.getElementById("console-entry-drop-main");
    const entryDropSub = document.getElementById("console-entry-drop-sub");
    let entryThumbUrl = "";
    // Worded for a finger or a mouse, whichever this device is used with (26 Dec 2026, the owner's).
    const touchFirst = () => window.matchMedia("(pointer: coarse)").matches;
    function paintEntryDrop() {
        paintEntryLeave();
        if (!entryThumb || !entryDropMain || !entryDropSub || !entryImage) return;
        const file = entryImage.files && entryImage.files[0];
        if (entryThumbUrl) { URL.revokeObjectURL(entryThumbUrl); entryThumbUrl = ""; }
        if (file && ENTRY_TYPES.includes(file.type)) {
            entryThumbUrl = URL.createObjectURL(file);
            entryThumb.src = entryThumbUrl;
            entryThumb.hidden = false;
        } else {
            entryThumb.removeAttribute("src");
            entryThumb.hidden = true;
        }
        if (file) {
            entryDropMain.textContent = file.name || "Your picture";
            const kb = file.size / 1024;
            entryDropSub.textContent = (kb >= 1024 ? `${(kb / 1024).toFixed(1)}MB` : `${Math.max(1, Math.round(kb))}KB`) + ", " + (touchFirst() ? "tap" : "click") + " to change";
        } else {
            entryDropMain.textContent = touchFirst() ? "Tap to add your entry" : "Drop your entry or click";
            entryDropSub.textContent = "PNG or JPG, up to 4MB";
        }
    }

    /* LEAVING WITH PICTURES PICKED (26 Dec 2026, the owner's): the browser's
       own warning, for a reload or a link, from the first picture chosen until
       they are sent or cleared. Not for this form's Sign in, which has asked
       already (entrySignIn). Listened for only while there is something to
       lose. */
    let entryLetGo = false;
    const entryPicked = () => (entryAlbum
        ? (window.EntryAlbum && typeof EntryAlbum.count === "function" ? EntryAlbum.count() : 0)
        : (entryImage && entryImage.files ? entryImage.files.length : 0));
    // Anything in the form that would be missed.
    const entryBegun = () => !!(entryPicked() || (entryUsername && entryUsername.value.trim()));
    const entryLeaving = e => { if (entryLetGo) return; e.preventDefault(); e.returnValue = ""; };
    function paintEntryLeave() {
        window[entrySending || entryPicked() ? "addEventListener" : "removeEventListener"]("beforeunload", entryLeaving);
    }

    /* Whether the Event Submission page is what the console shows now —
       see console:page and console:close below. A send that answers after
       the visitor has gone to another page, or shut the console, doesn't
       pull them back (30 Sept 2026): it is there when they next open Event
       Submission (entryStandIn). */
    let entryShowing = false;

    /* AWAY WHILE IT SENDS (26 Dec 2026, the bug scan). Event Submission opened
       again mid-send showed the form with Send greyed and no word of the send,
       and Back emptied it while the pictures still went. It is now the
       Sending... screen until the answer, then the thanks with its link, once.
       A send that failed has its form as it was, and the reason. */
    let entryInFlight = false;
    let entryProgress = "";
    let entryThanks = null;         // showThanks's arguments, until they have been shown
    let entryUnread = false;        // the form's problem was written while they were away
    function entryStandIn() {
        if (entryInFlight) {
            sendingFrom = "entry";
            sendingAt = Date.now();
            paintSendingCancel();
            MazeConsole.sendingSay(entryProgress);
            showPage("sending");
            return true;
        }
        if (entryThanks) {
            MazeConsole.showThanks(...entryThanks);
            return true;
        }
        return false;
    }

    /* Asked each time the page is shown: the event can change while the
       site is open. A failed ask leaves the form as it stands and is made
       again (askEntryAgain).
       Fetched here rather than through Api.getEventEntryOpen, which hands
       back only the event and not `closed`. */
    let entryAsk = 0;
    async function askEntryOpen() {
        const ctrl = typeof AbortController === "function" ? new AbortController() : null;
        const timer = ctrl ? setTimeout(() => ctrl.abort(), 10000) : null;
        try {
            const res = await fetch("/.netlify/functions/event-entries?action=open", {
                headers: { Accept: "application/json" },
                credentials: "same-origin",
                cache: "no-store",
                ...(ctrl ? { signal: ctrl.signal } : {})
            });
            if (!res.ok) throw new Error(String(res.status));
            const data = await res.json();
            // The server's clock, from its Date header, when it gives one.
            let serverNow = NaN;
            try { serverNow = Date.parse(res.headers && res.headers.get ? res.headers.get("date") || "" : ""); } catch (e) { serverNow = NaN; }
            return {
                serverNow,
                event: data && data.event && typeof data.event === "object" ? data.event : null,
                closed: Boolean(data && data.closed === true),
                album: data && Number.isInteger(data.album) ? data.album : 0,
                message: data && typeof data.message === "string" ? data.message : "",
                opens: Boolean(data && data.opens === true),
                changesAt: data && typeof data.changesAt === "string" ? Date.parse(data.changesAt) : NaN
            };
        } finally {
            if (timer) clearTimeout(timer);
        }
    }
    async function paintEntryEvent() {
        if (!entryEventEl && !entryFormReady) return;
        const mine = ++entryAsk;
        clearTimeout(entryRecheck);
        entryRecheckAt = Infinity;
        entryAskedAt = performance.now();
        // `entryOpening` is left: the time it was given still stands if this ask gets no answer.
        let answer = null;
        try { answer = await askEntryOpen(); } catch (e) { answer = null; }
        if (mine !== entryAsk) return;
        if (!answer) {
            entryFails++;
            // Which form it is isn't known yet: neither is shown, and this says why.
            if (!entryKnown && entryShowing) entrySay(ENTRY_ASKING);
            // About 5s, 10s, 20s, 40s, then a minute, each up to half as long again or as short.
            askEntryAgain(Math.min(60000, 5000 * 2 ** Math.min(4, entryFails - 1)) * (0.5 + Math.random()));
            return;
        }
        entryFails = 0;
        if (liveText.get(entryStatus) === ENTRY_ASKING) entrySay("");
        const ev = answer && answer.event;
        const title = ev && typeof ev.title === "string" ? ev.title.trim() : "";
        const evId = ev && typeof ev.id === "string" ? ev.id : null;
        /* A part-sent submission still goes to the event it was started for:
           the form stays that event's until it is done with (see entryMoved). */
        const held = entryAlbum && entryHeld();
        entryMoved = held && (!(answer.album > 0) || evId !== entryEventId);
        if (!entryMoved) { entryEventId = evId; entryTitle = title; }
        entryClock = answer.serverNow - performance.now();
        if (entryEventEl && !entryMoved) {
            entryEventEl.hidden = !title;
            entryEventEl.textContent = title ? `Entering: ${title}` : "";
        }
        // Not under a send: its pictures are the ones the form had.
        /* Nor when entries are closed for now (the Warren's Closed, or the event
           hidden: no album is named then) with pictures picked (24 Dec 2026, the
           bug scan): it emptied the form, and opening again didn't bring them back. */
        const paused = answer.closed && !(answer.album > 0) && entryAlbum && EntryAlbum.count() > 0;
        if (!entrySending && !entryMoved && !paused) { setEntryAlbum(answer.album); entryKnown = true; }
        setEntryClosed(answer.closed, answer.message);
        /* A picked event opens and shuts at its own times (2 Oct 2026): a
           form left showing asks again just after, so 19:05 opens it without
           a reopen. Only while the page shows, and within a day. */
        /* Timed by the server's clock, not this device's (2 Oct 2026): a
           device running fast asked again before 19:05, was told "not yet"
           with a changesAt already behind it, and re-asked every 1.5s until
           the server agreed — all evening, for a clock hours out. A time
           already past by the server's clock is asked again in 10s. Up to
           3s more at random, so every form left open doesn't ask in the
           same second; few of them first (the square root, 26 Dec 2026), as
           the first one's answer is kept at the edge for the rest. */
        const now = Number.isFinite(answer.serverNow) ? answer.serverNow : Date.now();
        const wait = answer.changesAt - now;
        /* OPENS BY ITSELF (26 Dec 2026, the opening rush): the form has all it
           needs already, so at the moment it was told it opens, and asks after,
           over more seconds, as nobody is waiting on that answer. The server's
           Date is whole seconds, rounded down, so this is never early. */
        const opens = answer.opens && answer.closed && entryKnown && wait > 0 && wait < 24 * 60 * 60 * 1000;
        clearTimeout(entryOpening);
        if (opens) entryOpening = setTimeout(() => { if (entryClosed) setEntryClosed(false); }, wait + 400);
        if (Number.isFinite(wait) && wait < 24 * 60 * 60 * 1000) askEntryAgain((wait > 0 ? wait + 1500 : 10000) + Math.floor(Math.sqrt(Math.random()) * (opens ? 12000 : 3000)));
    }
    /* ASKED AGAIN (26 Dec 2026, the bug scan). One ask that failed was the
       last: a form waiting for its event to open stayed shut. There is one
       timer, and a sooner ask takes a later one's place, never the other way. */
    let entryOpening = 0;           // the timer that opens the form at its time
    let entryRecheck = 0, entryRecheckAt = Infinity, entryAskedAt = -Infinity, entryFails = 0;
    let entryKnown = false;         // the server has said which form it is
    const ENTRY_ASKING = "Can't reach the server just now. Trying again…";
    const ENTRY_ASK_GAP_MS = 10000;
    function askEntryAgain(ms) {
        if (!entryShowing) return;
        const at = performance.now() + ms;
        if (at >= entryRecheckAt) return;
        clearTimeout(entryRecheck);
        entryRecheckAt = at;
        entryRecheck = setTimeout(() => { entryRecheckAt = Infinity; if (entryShowing) paintEntryEvent(); }, ms);
    }
    /* Back at the tab, a phone woken, the connection back: timers may have
       stood still. Ten seconds from the last ask at the soonest, however often
       the tab is switched, and a little apart from everyone else's. */
    function askEntryBack() {
        if (document.hidden) return;
        askEntryAgain(Math.max(0, ENTRY_ASK_GAP_MS - (performance.now() - entryAskedAt)) + Math.random() * 1500);
    }
    document.addEventListener("visibilitychange", askEntryBack);
    window.addEventListener("online", askEntryBack);

    function readFileAsDataUrl(blob) {
        return new Promise((resolve, reject) => {
            const r = new FileReader();
            r.onload = () => resolve(r.result);
            r.onerror = () => reject(new Error("Couldn't read that file."));
            r.readAsDataURL(blob);
        });
    }

    // Decoded bytes of a base64 data: URL, near enough.
    function dataUrlBytes(dataUrl) {
        const comma = dataUrl.indexOf(",");
        return Math.floor((dataUrl.length - comma - 1) * 3 / 4);
    }

    /* A picture over the cap, redrawn smaller as a JPEG until it fits.
       Anything the browser cannot draw is refused in words. */
    async function shrinkToFit(file) {
        const url = URL.createObjectURL(file);
        try {
            const img = await new Promise((resolve, reject) => {
                const im = new Image();
                im.onload = () => resolve(im);
                im.onerror = () => reject(new Error("That picture couldn't be read. Try a PNG or JPG."));
                im.src = url;
            });
            let scale = Math.min(1, 2560 / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
            for (let attempt = 0; attempt < 6; attempt++) {
                const canvas = document.createElement("canvas");
                canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
                canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
                const ctx = canvas.getContext("2d");
                ctx.fillStyle = "#ffffff";          // a JPEG has no transparency
                ctx.fillRect(0, 0, canvas.width, canvas.height);
                ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
                const dataUrl = canvas.toDataURL("image/jpeg", 0.9);
                canvas.width = canvas.height = 0;   // a phone keeps its memory until then
                if (dataUrlBytes(dataUrl) <= ENTRY_IMAGE_MAX) return dataUrl;
                scale *= 0.75;
            }
        } finally {
            URL.revokeObjectURL(url);
        }
        throw new Error("That picture is too big. Keep it under 4MB.");
    }
    // One big picture opened at a time (26 Dec 2026): three phone photos at once can be 500MB.
    let shrinking = Promise.resolve();
    function shrinkInTurn(file) {
        const mine = shrinking.then(() => shrinkToFit(file));
        shrinking = mine.catch(() => {});
        return mine;
    }

    /* The same entry sent twice — a timeout whose request had landed, a
       double press — is one entry: entryRef names this submission, is kept
       through retries, and is dropped by any change to the form or a
       success, as Add Maze Info's clientRef is (js/console-info.js). */
    let entryRef = null;
    let entrySending = false;
    function newEntryRef() {
        try {
            if (window.crypto && typeof crypto.randomUUID === "function") return crypto.randomUUID();
        } catch (e) { /* fall through */ }
        return Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 12) + Math.random().toString(36).slice(2, 12);
    }

    /* A SINGLE PICTURE'S LITTLE COPY (16 Dec 2026, the bug scan): sent with
       the picture as `small`, made exactly as an album's are (EntryAlbum.
       smallOf, js/console-album.js), so the Warren's list can show it rather
       than the full picture. Left out when it can't be made, or when it
       would take the request past the server's body limit (BODY_MAX_CHARS in
       netlify/functions/event-entries.js: a 4MB picture is ~5.6MB as text,
       and a little copy at most ~150KB more). An older server ignores it. */
    const ENTRY_BODY_MAX = Math.floor(5.75 * 1024 * 1024);
    // The one request is the entry itself, so Cancel ends as it goes out (`last`).
    async function sendSingleEntry(habboName, file, read, signal, last, again) {
        const dataUrl = await read(file);
        let small = null;
        if (window.EntryAlbum && typeof EntryAlbum.smallOf === "function") {
            try { small = await EntryAlbum.smallOf(file); } catch (e) { small = null; }
        }
        const body = { habboName, dataUrl, website: entryHp.value, clientRef: entryRef };
        // 4KB for the name, the ref and the JSON around them.
        if (typeof small === "string" && dataUrl.length + small.length + 4096 <= ENTRY_BODY_MAX) body.small = small;
        if (signal.aborted) return null;        // the form is back already
        last();
        try {
            return await Api.submitEventEntry({ ...body, ask: true });
        } catch (e) {
            if (!(e && e.status === 409 && e.data && e.data.again === true)) throw e;
        }
        // Not kept: they have one in already, and are asked (again, below).
        if (!await again()) throw Object.assign(new Error("Cancelled. Nothing was submitted."), { cancelled: true });
        return Api.submitEventEntry(body);
    }

    function clearEntryForm() {
        entryUsername.value = "";
        try { entryImage.value = ""; } catch (e) { /* some browsers refuse; harmless */ }
        if (window.EntryAlbum) EntryAlbum.clear();
        entryHp.value = "";
        entryRef = null;
        entryUnsure = false;
        entryMaybe = false;
        entrySay("");
        entryNameAsked();
        paintEntryDrop();
    }
    /* A final step that went unanswered: there may be an entry, so no later
       send of this form offers Cancel, which would say there isn't. */
    let entryMaybe = false;

    /* A change made while a send is in flight is held until it answers, as
       editedSubmission does in js/console-info.js (30 Sept 2026): it used to
       be ignored, so after a failed send the fixed name went out under the
       old ref, and the server answered with the first entry as it was. */
    let entryEditedWhileSending = false;
    function entryEdited() {
        if (entrySending) entryEditedWhileSending = true;
        else { entryRef = null; entryUnsure = false; }
    }

    if (entryFormReady) {
        if (window.EntryAlbum) EntryAlbum.onChange(text => {
            // One already on its way can still have a refused picture replaced.
            if (entryClosed && !entryHeld()) return;
            entrySay(text, Boolean(text));
        });
        if (window.EntryAlbum) EntryAlbum.onCount(paintEntryLeave);
        if (window.EntryAlbum && typeof EntryAlbum.onMine === "function") EntryAlbum.onMine(known => {
            if (entrySending) return;
            if (known && entryTitle) {
                // Fewer than there were: one has been deleted, and the server may take another.
                const n = EntryAlbum.sentTo(entryTitle, performance.now() + entryClock);
                if (entryRefused && n < entryRefused.had) entryRefused = null;
                else if (entryRefused) entryRefused.had = n;
                if (!n && entrySent && entrySent.album && entrySent.who === entryWho()) entrySent = null;
            }
            paintEntryLock();
        }, () => {
            entrySent = null;
            try { localStorage.removeItem(ENTRY_SENT); } catch (e) { /* nothing kept, then */ }
            if (!entrySending) paintEntryLock();
        });
        paintEntryDrop();
        entryUsername.addEventListener("input", entryEdited);
        entryUsername.addEventListener("input", () => {
            if (entryUsername.value.trim()) entryNameAsked();
            if (entryNameLine === entryStatus) return;
            // Signed out, the name that has sent both (BOTH ENTRIES USED, above).
            if (!entryWho() && entryNamesFull.has(entryNameFull())) liveSay(entryNameLine, entryFullWords(), true);
            else if (liveText.get(entryNameLine) === entryFullWords()) liveSay(entryNameLine, "");
            paintEntryAgain(entryClosed);
        });
        /* Enter moves on to the pictures (26 Dec 2026, the owner's yes) and never
           sends. As the key comes up: held down, it would press what it moved to. */
        let entryEnter = false;
        entryUsername.addEventListener("keydown", e => { if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); if (!e.repeat) entryEnter = true; } });
        entryUsername.addEventListener("blur", () => { entryEnter = false; });
        entryUsername.addEventListener("keyup", e => {
            if (e.key !== "Enter" || !entryEnter) return;
            entryEnter = false;
            const next = entryAlbum ? document.querySelector("#console-entry-album input[type=file]") : entryImage;
            if (!next || next.disabled || !canTakeFocus(next)) return;
            next.focus({ preventScroll: true });
            next.parentElement.scrollIntoView({ block: "nearest" });
        });
        entryImage.addEventListener("change", () => { entryEdited(); paintEntryDrop(); if (!entryClosed) entrySay(""); });
        /* A file dragged over either drop box lights it. The drop itself is
           the file input's own: it fills the box. */
        document.querySelectorAll("#console-page-entry .console-drop").forEach(drop => {
            const input = drop.querySelector("input[type=file]");
            if (!input) return;
            const off = () => drop.classList.remove("is-over");
            input.addEventListener("dragenter", () => { if (!input.disabled) drop.classList.add("is-over"); });
            input.addEventListener("dragleave", off);
            input.addEventListener("drop", off);
            input.addEventListener("change", off);
        });
        entryCancel.addEventListener("click", async () => {
            /* Asked first with pictures picked (26 Dec 2026, the owner's yes);
               the X keeps them. Not when both entries are used. */
            const picked = entrySending || entryFull ? 0 : entryPicked();
            if (picked && window.Account && typeof Account.notice === "function") {
                const go = await Account.notice({
                    title: "Go Back",
                    html: `<p class="notice-lines">Going back takes ${picked === 1 ? "your picture" : `your ${picked} pictures`} out of the form. You'd need to pick ${picked === 1 ? "it" : "them"} again.</p>`,
                    actions: [{ label: "Stay here", value: "stay", lead: true }, { label: "Go back", value: "go" }]
                });
                if (go !== "go" || !entryShowing) return;
            }
            // One being sent keeps its form: a failed send needs it.
            if (!entrySending) clearEntryForm();
            showPage("contact");
        });

        entrySend.addEventListener("click", async () => {
            if (entrySending) return;
            if (entryClosed && !entryHeld()) { paintEntryLock(); return; }
            const habboName = entryUsername.value.trim();
            if (!habboName) {
                askEntryName();
                return;
            }
            // Which form it is hasn't been answered yet.
            if (!entryKnown) {
                entrySay(ENTRY_ASKING);
                askEntryBack();
                return;
            }
            const album = entryAlbum;
            const file = !album && entryImage.files && entryImage.files[0];
            const wrong = album ? EntryAlbum.problem() : "";
            if (wrong) {
                entrySay(wrong, true);
                return;
            }
            if (!album && !file) {
                entrySay("Add a picture of your entry.", true);
                return;
            }
            // A 0-byte file: said here, not sent to be refused.
            if (file && !file.size) {
                entrySay("That file is empty.", true);
                return;
            }
            // A type the browser gives is taken at its word; with none (some
            // Windows set-ups), the file's own extension decides.
            if (file && (file.type ? ENTRY_TYPES.indexOf(file.type) === -1 : !ENTRY_EXTENSION.test(file.name || ""))) {
                entrySay("Pictures only: PNG or JPG.", true);
                return;
            }
            entrySending = true;
            entrySend.disabled = true;
            if (!entryRef) entryRef = newEntryRef();
            const stop = new AbortController();
            let asked = false;      // for the entry itself: past cancelling
            let failed = false;     // and not by Cancel
            const last = () => { asked = true; sendingStop = null; paintSendingCancel(); };
            sendingStop = entryMaybe ? null : () => stop.abort();
            /* The server knows of an entry this browser didn't: the same warning,
               asked before a picture goes. Once a Send, and not of somebody the
               form has just told. Anything but Send it is Cancel. */
            let warned = liveText.get(entryAgainEl) === ENTRY_AGAIN;
            const again = async () => {
                if (warned || !window.Account || typeof Account.notice !== "function") return true;
                warned = true;
                entrySent = { event: entryEventId, who: entryWho(), album: false };      // the form says so from now on
                return await Account.notice({
                    title: "Send Another?",
                    html: `<p class="notice-lines">${ENTRY_AGAIN}</p>`,
                    // Cancel first: it takes the focus, so a second Enter can't answer unread.
                    actions: [{ label: "Cancel", value: null, lead: true }, { label: "Send it", value: "send" }]
                }) === "send";
            };
            try {
                // The sent sound and the Sending... screen at once (5 Oct
                // 2026, the owner's); see startSending.
                entrySay("");
                MazeConsole.startSending("entry");
                entryInFlight = true;
                entryProgress = "";
                const read = f => (f.size > ENTRY_IMAGE_MAX ? shrinkInTurn(f) : readFileAsDataUrl(f));
                const sent = album
                    ? await EntryAlbum.send({
                        habboName, website: entryHp.value, read, signal: stop.signal, last, again,
                        say: text => { entryProgress = text; if (MazeConsole.stillSending("entry")) MazeConsole.sendingSay(text); }
                    })
                    : await EntryAlbum.unless(stop.signal, sendSingleEntry(habboName, file, read, stop.signal, last, again));
                entryInFlight = false;
                if (sent && sent.event) noteEntrySent(sent.event.id, album);
                if (sent && sent.event && sent.correction === true) noteEntryFull(habboName);
                // Cleared either way, so a return visit starts fresh.
                clearEntryForm();
                /* Two entries an event (2 Oct 2026): the first says one more
                   can follow to correct it, the correction that it's the last. */
                const forEvent = sent && sent.event && typeof sent.correction === "boolean";
                /* The approval comes as a console notification (5 Oct 2026,
                   the owner's; notifications.js) — to whoever was signed in
                   to send it, so only they are promised one. */
                const willNotify = !!(window.Account && Account.current);
                entryThanks = [!forEvent ? (album ? "Pictures Submitted" : "Entry Submitted")
                    : sent.correction ? "Correction Submitted. That's both of your entries for this event."
                    : `${album ? "Pictures" : "Entry"} Submitted. If you need to correct it, you can send one more.`,
                    !album ? (willNotify ? "We'll notify you when your entry has been approved." : "")
                        : willNotify ? "We'll notify you when it's approved. Your link is kept under Contact, Event Submission."
                        : "Copy your link now. If you lose it, send us a message and we'll find it for you.",
                    album ? EntryAlbum.linkBox(sent.token) : null];
                // Gone elsewhere while it sent: there when they come back (entryStandIn).
                if (MazeConsole.stillSending("entry")) MazeConsole.showThanks(...entryThanks);
            } catch (e) {
                entryInFlight = false;
                sendingStop = null;
                failed = !(e && e.cancelled);
                // Back to the form, if the visitor is still waiting on it, to
                // say what went wrong there (entryShowing follows).
                MazeConsole.failedSending("entry");
                // Changed on its way: the retry is a new entry (entryEdited).
                if (entryEditedWhileSending) entryRef = null;
                const status = e && e.status;
                if (e && e.cancelled) asked = false;        // told by the server that it kept nothing
                // No answer, or a server's bad moment: it may have been kept.
                if (asked && (!status || status >= 500)) entryMaybe = true;
                entryUnsure = !album && asked && !!entryRef && (!status || status >= 500);
                // Not the network's limit, which signing in gets past.
                if (e && e.data && e.data.eventFull === true && e.message === entryFullWords()) noteEntryFull(habboName);
                const closedNow = status === 403 && e.data && e.data.closed === true;
                // The Warren has changed what the event takes: the form follows.
                if (status === 409 && e.data && typeof e.data.album === "boolean") setTimeout(paintEntryEvent, 0);
                // A session revoked or forgotten while the tab sat open: the
                // page is told who it is now, whether or not it is showing.
                if (status === 401 && window.Account && typeof Account.refresh === "function") Account.refresh();
                if (closedNow) setEntryClosed(true, e.message);
                // Left mid-send: said on the form, and brought into view when they come back.
                entryUnread = !entryShowing;
                if (closedNow) {
                    // setEntryClosed has said so.
                } else if (e && e.cancelled) {
                    entrySay(e.message);
                    entryStatusInView();
                    // Not on the form's first button, which can be a picture's Remove.
                    if (frame && modal.contains(document.activeElement)) { frame.focus({ preventScroll: true }); focusParked = true; }
                } else if (status === 401) {
                    // Begun already, it is still the account's own.
                    entrySay(album && EntryAlbum.begun() ? "You were signed out. Press Send again to finish."
                        : "You were signed out. Press Send again to enter without an account.", true);
                } else if (entryShowing && window.Account && Account.writeRefused && Account.writeRefused(e.status, e.data, "send")) {
                    // A blocked sender gets the site's own "Can't Send" window.
                    entrySay("");
                } else {
                    entrySay((e && e.message) || "Something went wrong. Try again in a moment.", true);
                }
            } finally {
                entrySending = false;
                entryEditedWhileSending = false;
                paintEntryLeave();
                paintEntryLock();
                /* A failed send puts the focus on Send, now it can take it (26
                   Dec 2026, the second scan); showPage left it on the heading.
                   A cancelled one is on the frame: its next Enter isn't a Send. */
                const on = document.activeElement;
                if (failed && entryShowing && on && on.matches("#console-page-entry .console-page-title") && canTakeFocus(entrySend)) {
                    entrySend.focus({ preventScroll: true });
                }
                // Sent, or refused for good, and the form has moved on: its turn now.
                if (entryMoved && !entryHeld() && entryShowing) paintEntryEvent();
            }
        });
    }

    /* A FILE DROPPED NEXT TO A DROP BOX (16 Dec 2026, the bug scan): the
       browser's own answer to a file let go anywhere but an enabled file
       input is to open it in the tab, leaving the site — and with it a form
       of forty pictures picked, a name typed. A few pixels off the box, or
       onto one disabled (entries closed, the album full), was enough. So a
       file dragged over anything else on the page is refused (the no-entry
       cursor) and its drop does nothing. Only drags carrying files: text
       and links dragged within the page are left alone, and an enabled
       file input still takes its drop as before. */
    const carriesFiles = e => {
        const types = e.dataTransfer && e.dataTransfer.types;
        return !!types && Array.prototype.indexOf.call(types, "Files") !== -1;
    };
    const takesFiles = t => !!(t && t.tagName === "INPUT" && t.type === "file" && !t.disabled);
    ["dragover", "drop"].forEach(type => window.addEventListener(type, e => {
        if (e.defaultPrevented || !carriesFiles(e) || takesFiles(e.target)) return;
        e.preventDefault();
        if (type === "dragover" && e.dataTransfer) e.dataTransfer.dropEffect = "none";
    }));

    const choiceEntryBtn = document.getElementById("console-choice-entry");
    if (choiceEntryBtn) choiceEntryBtn.addEventListener("click", () => showPage("entry"));
    document.addEventListener("console:page", e => {
        entryShowing = Boolean(e.detail && e.detail.name === "entry");
        // Said again each time the form opens.
        liveSay(entryAgainEl, "");
        if (entryShowing) {
            if (entryFormReady) paintEntryLock();
            paintEntryEvent();
            if (window.EntryAlbum) EntryAlbum.paintMine();
            if (entryUnread) { entryUnread = false; entryStatusInView(); }
        } else if (entryThanks && e.detail && e.detail.name === "thanks" && thanksMessageEl && thanksMessageEl.textContent === entryThanks[0]) {
            entryThanks = null;     // seen
        }
    });
    document.addEventListener("console:close", () => { entryShowing = false; clearTimeout(entryRecheck); entryRecheckAt = Infinity; });

    // ---------- contributors page ----------

    const contributorsListEl = document.getElementById("console-contributors-list");

    // Contributors are admin-entered, not visitor-submitted, but this page
    // is public (every visitor can open it, unlike the admin-only list this
    // same data also renders into) — escaping here keeps a bad paste or a
    // compromised admin account from running in every visitor's browser
    // instead of just the admin's own session.
    function escapeHtml(str) {
        return String(str).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    }

    /* What a contributor's total is a total OF, from the kinds of work they
       are credited with.

       The page used to call every total "Mazes" regardless — someone
       credited only for event images still read as "9 Mazes". A collab is a
       maze, so Collab Images counts on that side too; Historical Data and
       Web Development belong to neither, and get the neutral word rather
       than being forced onto one. */
    const MAZE_TYPES = ["Room Images", "Collab Images"];
    const EVENT_TYPES = ["Event Images"];

    function contributionUnit(types, total) {
        const list = types || [];
        const mazes = list.some(t => MAZE_TYPES.includes(t));
        const events = list.some(t => EVENT_TYPES.includes(t));
        if (mazes && events) return "Mazes / Events";
        if (mazes) return total === 1 ? "Maze" : "Mazes";
        if (events) return total === 1 ? "Event" : "Events";
        return total === 1 ? "Contribution" : "Contributions";
    }

    /* One contributor: who and how much on the first line, what kind of
       work underneath.

       It used to be a name with "- 22 Mazes" hyphenated onto the end of it,
       reading as part of the name, and then the types as a comma sentence
       that wrapped to three lines in a 183px column and swamped the entry.
       The number behind it was hand-typed with nothing to back it; the admin
       page now records which mazes and which events a person actually
       worked on (see js/admin.js) and the total follows from those. */
    function contributorHtml(contributor) {
        const total = contributor.count || 0;
        const unit = contributionUnit(contributor.types, total);

        // Types as chips rather than a comma run: they are labels, not prose.
        const types = (contributor.types || [])
            .map(t => `<span class="console-contributor-tag">${escapeHtml(t)}</span>`)
            .join("");

        return `
            <div class="console-contributor">
                <p class="console-contributor-head">
                    <span class="console-contributor-name">${escapeHtml(contributor.username)}</span>
                    <span class="console-contributor-count">${escapeHtml(total)} <span class="console-contributor-unit">${escapeHtml(unit)}</span></span>
                </p>
                ${types ? `<p class="console-contributor-types">${types}</p>` : ""}
            </div>
        `;
    }

    /* A failed read is not an empty list. Api.getContributors falls back to
       [] and records "contributor data" in Api._degraded, and this used to
       take that [] at its word: "No contributors listed yet." for the rest
       of the visit, with dataLoaded already set so nothing ever asked
       again. Now a failure says so, in the Missing Pieces page's words
       (js/console-info.js), with a Retry — and dataLoaded stays unset, so
       reopening the console asks again too. */
    let contributorsAsking = false;

    async function loadContributors() {
        if (!contributorsListEl || contributorsAsking) return;
        contributorsAsking = true;
        let contributors;
        try {
            contributors = await Api.getContributors();
        } finally {
            contributorsAsking = false;
        }
        const failed = !Array.isArray(contributors)
            || (Api._degraded && Api._degraded.has("contributor data"));
        if (failed) {
            contributorsListEl.innerHTML = `
                <p class="console-blurb">The list couldn't be reached just now.</p>
                <button type="button" class="console-btn" data-contributors-retry>Try again</button>`;
            return;
        }
        dataLoaded = true;
        if (!contributors.length) {
            contributorsListEl.innerHTML = '<p class="console-empty-page" style="height:auto;padding:14px 0;">No contributors listed yet.</p>';
            return;
        }
        // Most contributions first; ties broken alphabetically by username
        // so the order stays stable/predictable rather than falling back
        // to whatever order the API happened to return them in.
        const sorted = contributors.slice().sort((a, b) =>
            (b.count || 0) - (a.count || 0) || (a.username || "").localeCompare(b.username || "")
        );
        // .console-dotline between each contributor, not after the last one.
        contributorsListEl.innerHTML = sorted
            .map(contributorHtml)
            .join('<div class="console-dotline"></div>');
    }

    if (contributorsListEl) {
        contributorsListEl.addEventListener("click", e => {
            if (!e.target.closest("[data-contributors-retry]")) return;
            contributorsListEl.innerHTML = '<p class="console-blurb">Loading…</p>';
            loadContributors();
        });
    }

// ---------- privacy page ----------

// Text and markup both come from js/privacy-content.js, shared with the
// landing page's own privacy modal (js/welcome.js) so the two can never
// drift apart. Rendered once at load rather than on each open — it never
// changes between opens.
if (typeof renderPrivacySections === "function") {
    renderPrivacySections(document.getElementById("console-privacy-body"));
}

    // ---------- NOTIFICATIONS (5 Oct 2026, the owner's) ----------
    /* What netlify/functions/notifications.js has waiting for this visitor:
       an event entry approved, or a notice sent from the Warren. While one
       is unread the header's console button wears its alert picture, and
       opening the console shows it first, centred on the screen, with an
       OK. One at a time; OK marks it seen, on the account when signed in,
       and in this browser when signed out (a notice for everyone reaches
       somebody signed out too, and only the browser can remember them;
       10 Oct 2026, see noticeAcct). Asked on
       load, on signing in or out, and when the tab comes back after a
       while. */
    const NOTICE_URL = "/.netlify/functions/notifications";
    const NOTICE_SEEN_KEY = "mazerats_notices_seen";
    // Asked about every three minutes while the tab is in view (every minute
    // until 26 Dec 2026; the owner's yes); on coming back to the tab, at once
    // if the last answer is over 15 seconds old (see LIVE below).
    const NOTICE_POLL_MS = 3 * 60 * 1000;
    const NOTICE_RECHECK_MS = 15 * 1000;
    const NOTICE_RECHECK_OUT_MS = 10 * 60 * 1000;
    const ICON = "/assets/img/console-icon.png";
    const ICON_ALERT = "/assets/img/console-icon-alert.gif";
    const noticeTextEl = document.getElementById("console-notice-text");
    const noticeCountEl = document.getElementById("console-notice-count");
    // Back and Next (5 Oct 2026, the owner's), at the foot as the list's
    // Back and Delete are: both mark the one showing read; Next goes on to
    // the next unread, and is greyed when there is none.
    const noticeBackBtn = document.getElementById("console-notice-back");
    const noticeNextBtn = document.getElementById("console-notice-next");
    const noticeDeleteBtn = document.getElementById("console-notice-delete");
    const openImg = openBtn.querySelector("img");

    /* PER ACCOUNT, NOT PER BROWSER (10 Oct 2026, the owner's: "should be
       account, surely?"). The lists below used to be laid over every
       answer, signed in or not, so on a shared computer a notice for
       everyone that one player read or deleted was hidden from the next,
       and a player's read ones differed from device to device. Now a
       signed-in answer is taken as the account has it (noticesSeen and
       noticesDeleted on their players row, notifications.js), and this
       browser's lists are the signed-out visitor's only: read from and
       written to just while signed out. noticeAcct is whose the last
       answer was: undefined before one, null signed out, else the
       server's opaque tag for the account (`acct`). Nothing is merged on
       signing in: these lists never said whose they were, and whatever a
       player marked while signed in reached their account already. */
    let noticeAcct;
    const browserKeeps = () => noticeAcct === null;
    /* What was read or deleted on this page since the last sign-in or
       sign-out: a check that answers before the account has taken a read
       does not bring the notice straight back. In memory only, emptied
       when who is signed in changes (deletedHere, below, is the same for
       Delete). */
    let markedHere = new Set();
    /* The quiet notices still unread (2 Nov 2026): never queued or alerted,
       only counted into the Notifications button's badge (paintNoticeIcon)
       and marked in the list. Ids from the check (quietUnread in
       notifications.js), less what this visitor has read here. */
    let quietUnread = [];
    function localSeen() {
        try { return JSON.parse(localStorage.getItem(NOTICE_SEEN_KEY) || "[]") || []; } catch (e) { return []; }
    }
    function rememberSeen(nid) {
        markedHere.add(nid);
        quietUnread = quietUnread.filter(x => x !== nid);
        if (!browserKeeps()) return;
        try {
            const list = localSeen().filter(x => x !== nid);
            list.push(nid);
            localStorage.setItem(NOTICE_SEEN_KEY, JSON.stringify(list.slice(-100)));
        } catch (e) { /* private mode: the account still has it, if signed in */ }
    }
    /* Deleted from the Notifications list (5 Oct 2026, the owner's): for
       this visitor only. Signed in, the account keeps it (noticesDeleted);
       signed out, the browser does (10 Oct 2026: no longer both). */
    // The notices the arrival sound has already played for (checkNotices).
    // Still this browser's, but one list per account (10 Oct 2026): the
    // signed-out visitor's under the plain key, a player's under their tag.
    const NOTICE_CHIMED_KEY = "mazerats_notices_chimed";
    const chimedKey = () => (noticeAcct ? `${NOTICE_CHIMED_KEY}:${noticeAcct}` : NOTICE_CHIMED_KEY);
    /* An account's list, the first time it is asked for, starts as a copy
       of the plain one (10 Oct 2026): before the split every player's
       sounds were kept there, and starting empty played them all again.
       Copied, not moved: the plain list is still the signed-out one's. */
    function localChimed() {
        const key = chimedKey();
        try {
            if (key !== NOTICE_CHIMED_KEY && localStorage.getItem(key) === null) {
                const plain = localStorage.getItem(NOTICE_CHIMED_KEY);
                if (plain !== null) localStorage.setItem(key, plain);
            }
        } catch (e) { /* private mode: it may play again on the next visit */ }
        try { return JSON.parse(localStorage.getItem(key) || "[]") || []; } catch (e) { return []; }
    }
    function rememberChimed(nids) {
        try {
            const list = localChimed().filter(x => !nids.includes(x)).concat(nids);
            localStorage.setItem(chimedKey(), JSON.stringify(list.slice(-100)));
        } catch (e) { /* private mode: it may play again on the next visit */ }
    }
    const NOTICE_DELETED_KEY = "mazerats_notices_deleted";
    function localDeleted() {
        try { return JSON.parse(localStorage.getItem(NOTICE_DELETED_KEY) || "[]") || []; } catch (e) { return []; }
    }
    let deletedHere = new Set();
    function rememberDeleted(nid) {
        deletedHere.add(nid);
        if (!browserKeeps()) return;
        try {
            const list = localDeleted().filter(x => x !== nid);
            list.push(nid);
            localStorage.setItem(NOTICE_DELETED_KEY, JSON.stringify(list.slice(-100)));
        } catch (e) { /* private mode: the account still has it, if signed in */ }
    }

    /* A notice's words as markup: escaped, then **this** in the bold cut
       (5 Oct 2026, the owner's: the Warren's Bold button writes the
       asterisks; js/admin-notifications.js previews with the same rule). In
       one span, because the line is a flex box that would otherwise make
       each bold run an item of its own. */
    function noticeHtml(text) {
        const safe = String(text || "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
        return `<span class="console-notice-inner">${safe.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")}</span>`;
    }

    function paintNoticeIcon() {
        const n = notices.length;
        if (openImg) openImg.src = n ? ICON_ALERT : ICON;
        openBtn.classList.toggle("has-notice", n > 0);
        openBtn.setAttribute("aria-label", n ? `Console: ${n} new ${n === 1 ? "notification" : "notifications"}` : "Console");
        paintUnreadBadge();
    }

    /* THE UNREAD BADGE (2 Nov 2026, the owner's): on the Profile page's
       Notifications button, how many are unread, the quiet ones included
       (they alert nobody, so this is the one place they are counted). */
    const choiceNoticesBtn = document.getElementById("console-choice-notices");
    function unreadCount() {
        return notices.length + quietUnread.length;
    }
    function paintUnreadBadge() {
        if (!choiceNoticesBtn) return;
        const n = unreadCount();
        let badge = choiceNoticesBtn.querySelector(".console-unread-badge");
        if (!n) {
            if (badge) badge.remove();
            choiceNoticesBtn.removeAttribute("aria-label");
            return;
        }
        if (!badge) {
            badge = document.createElement("span");
            badge.className = "console-unread-badge";
            badge.setAttribute("aria-hidden", "true");
            choiceNoticesBtn.appendChild(badge);
        }
        badge.textContent = n > 99 ? "99+" : String(n);
        choiceNoticesBtn.setAttribute("aria-label", `Notifications, ${n} unread`);
    }

    // The nid on screen, so OK marks THAT one read even if a check has
    // changed the queue under it since (the bug scan, 5 Oct 2026).
    let shownNid = null;
    /* The same page shows one picked from the Notifications list (5 Oct
       2026, the owner's: "View" on a preview). viewing holds it while it
       is up; Back goes back to the list, and Delete stands in for Next. */
    let viewing = null;
    /* From the list (the owner's, 5 Oct 2026): Next as well, beside Back,
       on to the next one down the list, and Delete at the right. */
    function noticeButtons(fromList) {
        if (pages.notice) pages.notice.classList.toggle("is-viewing", fromList);
        if (noticeDeleteBtn) noticeDeleteBtn.hidden = !fromList;
    }
    function showNotice() {
        viewing = null;
        noticeButtons(false);
        const n = notices[0];
        shownNid = n ? n.nid : null;
        if (!n) { leaveNotices(); return; }
        if (noticeTextEl) noticeTextEl.innerHTML = noticeHtml(n.text);
        if (noticeCountEl) {
            noticeCountEl.hidden = notices.length < 2;
            noticeCountEl.textContent = `${notices.length - 1} more after this`;
        }
        if (noticeNextBtn) noticeNextBtn.disabled = notices.length < 2;
        const focusBtn = noticeNextBtn && !noticeNextBtn.disabled ? noticeNextBtn : noticeBackBtn;
        if (focusBtn && modal.style.display === "block") focusBtn.focus({ preventScroll: true });
    }
    // Off the notice page to the Profile tab's page, with focus on its first
    // button rather than lost with the OK it hid.
    function leaveNotices() {
        showPage(landingPage());
        if (modal.style.display !== "block") return;
        const first = pages.me && pages.me.querySelector("button");
        if (first) first.focus({ preventScroll: true });
    }
    const noticePageShowing = () => !!(pages.notice && pages.notice.style.display !== "none" && modal.style.display === "block");

    /* Each check is its own: one started after a sign-in or sign-out is
       never answered with one that left before it (checkGen), and the
       queue is emptied the moment who is signed in changes, so the last
       player's own notices are not left on a shared computer while the
       new answer is on its way (the bug scan, 5 Oct 2026). */
    let noticeCheckedAt = 0;
    // When a signed-in player's next is due: a little either side of NOTICE_POLL_MS,
    // afresh each time, so open pages don't fall into step.
    let noticeDueAt = Infinity;
    let checkGen = 0;
    // Who the queue is for: undefined until Account's first answer, null for
    // somebody signed out (see the Account.onChange near the end).
    let noticedFor;
    function checkNotices() {
        // A page without the notice pages (fallinfurni.html) has nowhere to show one.
        if (!pages.notice || !noticeBackBtn) return Promise.resolve();
        const mine = ++checkGen;
        noticeCheckedAt = Date.now();
        noticeDueAt = noticeCheckedAt + NOTICE_POLL_MS * (0.8 + Math.random() * 0.4);
        /* A leash, and marked as a background poll (10 Oct 2026): with
           neither, a slow spell held this request for the platform's whole
           thirty seconds and each failure went to the Warren as a site
           error, though the next check was fine. js/error-
           report.js files background polls only after a run of failures. */
        const leash = typeof AbortSignal !== "undefined" && AbortSignal.timeout ? AbortSignal.timeout(10000) : undefined;
        /* Known to be signed out: the copy kept at the edge, which is the
           same for everybody signed out and costs no function run. */
        const url = noticedFor === null ? NOTICE_URL + "?public=1" : NOTICE_URL;
        return fetch(url, { credentials: "same-origin", headers: { Accept: "application/json", "X-Background": "1" }, cache: "no-store", signal: leash })
            .then(res => (res.ok ? res.json() : null))
            .then(data => {
                if (mine !== checkGen || !data || !Array.isArray(data.notices)) return;
                noticeAcct = data.signedIn ? String(data.acct || "account") : null;
                const seen = new Set([...markedHere, ...deletedHere, ...(browserKeeps() ? [...localSeen(), ...localDeleted()] : [])]);
                notices = data.notices.filter(n => n && n.nid && !seen.has(n.nid));
                quietUnread = (Array.isArray(data.quietUnread) ? data.quietUnread : []).filter(nid => typeof nid === "string" && !seen.has(nid));
                paintNoticeIcon();
                // The sound, once for each notice however often it is asked
                // about: a reload or another tab does not play it again.
                const chimed = new Set(localChimed());
                const fresh = notices.filter(n => !chimed.has(n.nid));
                if (fresh.length) {
                    rememberChimed(fresh.map(n => n.nid));
                    playSound("notice");
                }
                // On the notice page: what it shows follows the new queue.
                if (noticePageShowing() && !viewing && (!notices.length || notices[0].nid !== shownNid)) showNotice();
            })
            .catch(() => { /* asked again later; nothing to show meanwhile */ });
    }

    function markShownSeen() {
        const i = notices.findIndex(x => x.nid === shownNid);
        const n = i >= 0 ? notices.splice(i, 1)[0] : null;
        if (n) {
            rememberSeen(n.nid);
            fetch(NOTICE_URL, {
                method: "POST",
                credentials: "same-origin",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ seen: [n.nid] })
            }).catch(() => { /* the browser has it; the account learns next time */ });
        }
        paintNoticeIcon();
    }
    if (noticeBackBtn) {
        // Back to the Profile tab's page; any others still unread wait,
        // and the console button keeps its alert picture for them.
        noticeBackBtn.addEventListener("click", () => {
            if (viewing) {
                viewing = null;
                showPage("notices");
                if (noticesViewBtn && !noticesViewBtn.hidden && modal.style.display === "block") noticesViewBtn.focus({ preventScroll: true });
                return;
            }
            markShownSeen();
            leaveNotices();
        });
    }
    if (noticeNextBtn) {
        noticeNextBtn.addEventListener("click", () => {
            if (noticeNextBtn.disabled) return;
            if (viewing) {
                const after = listedAfter(viewing.nid);
                if (after) { pickNotice(after); viewNotice(after); }
                return;
            }
            markShownSeen();
            if (notices.length) showNotice(); else leaveNotices();
            if (screenScroll) screenScroll.scrollTop = 0;
        });
    }

    /* THE PROFILE TAB'S PAGE and THE NOTIFICATIONS LIST (5 Oct 2026, the
       owner's): Profile lands on a choice of two, as Contact does —
       Notifications, every notice this visitor has been sent, newest first
       (read ones too), and Edit Profile. Each has a Back to the choice. */
    const noticesListEl = document.getElementById("console-notices-list");
    const fmtNoticeDay = iso => {
        const t = Date.parse(iso);
        return Number.isFinite(t) ? new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : "";
    };
    const NO_NOTICES = `<p class="console-blurb console-notices-empty">No notifications yet.</p>`;
    let historyGen = 0;
    // What the list was sent, by nid, for View to open.
    let listed = new Map();
    /* One preview picked at a time (5 Oct 2026, the owner's): a click draws
       a border round it and brings up View at the bottom right (not there
       at all until one is picked); a second click on it lets it go. */
    const noticesViewBtn = document.getElementById("console-notices-view");
    let pickedNid = null;
    function pickNotice(nid) {
        pickedNid = nid;
        if (noticesListEl) noticesListEl.querySelectorAll(".console-notices-item").forEach(el => {
            const on = el.dataset.nid === nid;
            el.classList.toggle("is-picked", on);
            el.setAttribute("aria-pressed", String(on));
        });
        if (noticesViewBtn) noticesViewBtn.hidden = !nid;
    }
    /* UNREAD IN THE LIST, AND MARK ALL READ (2 Nov 2026, the owner's). A
       notice is unread until the account (its `seen` in the list's answer)
       or, signed out, this browser (mazerats_notices_seen) has it read, or
       it was read on this page. Unread ones say New beside their date, and
       a line over the list counts them, with Mark all read: every unread
       one in the list read at once, through the same POST { seen } the OK
       and View use (notifications.js caps it at fifty, the list at thirty). */
    function listedUnread(n) {
        if (!n || n.seen || markedHere.has(n.nid) || deletedHere.has(n.nid)) return false;
        return !(browserKeeps() && localSeen().includes(n.nid));
    }
    function noticesHeadHtml(unread) {
        if (!unread) return "";
        return `<div class="console-notices-head">
                    <span class="console-notices-count">${unread} unread</span>
                    <button type="button" class="console-notices-markall" id="console-notices-markall">Mark all read</button>
                </div>`;
    }
    // Read on the server too: the account, if there is one (signed out, the
    // function answers 200 and the browser has it already).
    function postSeen(nids) {
        if (!nids.length) return;
        fetch(NOTICE_URL, {
            method: "POST",
            credentials: "same-origin",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ seen: nids })
        }).catch(() => { /* the browser has it; the account learns next time */ });
    }
    function markAllRead() {
        const nids = [...listed.values()].filter(listedUnread).map(n => n.nid);
        if (!nids.length) return;
        nids.forEach(rememberSeen);
        notices = notices.filter(n => !nids.includes(n.nid));
        paintNoticeIcon();
        postSeen(nids);
        if (noticesListEl) {
            noticesListEl.querySelectorAll(".console-notices-item.is-unread").forEach(el => {
                el.classList.remove("is-unread");
                const tag = el.querySelector(".console-notices-new");
                if (tag) tag.textContent = "";
            });
            const head = noticesListEl.querySelector(".console-notices-head");
            if (head) head.remove();
        }
        // Focus was on the button just taken away: onto the list's first notice.
        const first = noticesListEl && noticesListEl.querySelector(".console-notices-item");
        if (first && modal.style.display === "block") first.focus({ preventScroll: true });
    }
    // One read from the list: its New and the count over the list follow.
    function unmarkListed(nid) {
        if (!noticesListEl) return;
        const el = noticesListEl.querySelector(`.console-notices-item[data-nid="${nid}"]`);
        if (el) {
            el.classList.remove("is-unread");
            const tag = el.querySelector(".console-notices-new");
            if (tag) tag.textContent = "";
        }
        const left = [...listed.values()].filter(listedUnread).length;
        const head = noticesListEl.querySelector(".console-notices-head");
        if (head && !left) head.remove();
        else if (head) head.querySelector(".console-notices-count").textContent = `${left} unread`;
    }
    function showNoticeHistory() {
        showPage("notices");
        pickNotice(null);
        if (!noticesListEl) return;
        const mine = ++historyGen;
        noticesListEl.innerHTML = `<p class="console-blurb">Loading…</p>`;
        // With a time limit (5 Oct 2026, the bug scan): one that never
        // answered left "Loading..." up until the page was left.
        const limit = typeof AbortSignal !== "undefined" && AbortSignal.timeout ? AbortSignal.timeout(15000) : undefined;
        fetch(NOTICE_URL + "?all=1", { credentials: "same-origin", headers: { Accept: "application/json" }, cache: "no-store", signal: limit })
            .then(res => (res.ok ? res.json() : Promise.reject(new Error(String(res.status)))))
            .then(data => {
                if (mine !== historyGen) return;
                if (data) noticeAcct = data.signedIn ? String(data.acct || "account") : null;
                const gone = new Set([...deletedHere, ...(browserKeeps() ? localDeleted() : [])]);
                const list = ((data && Array.isArray(data.notices)) ? data.notices : []).filter(n => n && n.nid && !gone.has(n.nid));
                listed = new Map(list.map(n => [n.nid, n]));
                const unread = list.filter(listedUnread).length;
                /* Previews (5 Oct 2026, the owner's): two lines of each at
                   most; picked, View opens it whole on the notification
                   page. data-crumb (10 Oct 2026): a press on one used to put
                   the first thirty characters of the notice in the error
                   report's click breadcrumb (js/error-report.js), and one
                   sent to chosen players can name them. */
                noticesListEl.innerHTML = list.length
                    ? noticesHeadHtml(unread) + list.map(n => `
                        <button type="button" class="console-notices-item${listedUnread(n) ? " is-unread" : ""}" data-nid="${n.nid}" data-crumb="Notification" aria-pressed="false">
                            <span class="console-notices-day">${fmtNoticeDay(n.at)}<span class="console-notices-new">${listedUnread(n) ? " New" : ""}</span></span>
                            <span class="console-notices-text">${noticeHtml(n.text)}</span>
                        </button>`).join('<div class="console-dotline"></div>')
                    : NO_NOTICES;
            })
            .catch(() => {
                if (mine !== historyGen) return;
                noticesListEl.innerHTML = `<p class="console-blurb">Your notifications couldn't be loaded just now. Try again in a moment.</p>`;
            });
    }
    // One from the list, whole, on the notification page. An unread one is
    // read now, so it leaves the queue and the console icon settles.
    // The one below it in the list, or null at the bottom.
    function listedAfter(nid) {
        const ids = [...listed.keys()];
        const i = ids.indexOf(nid);
        return i >= 0 && i + 1 < ids.length ? ids[i + 1] : null;
    }
    function viewNotice(nid) {
        const n = listed.get(nid);
        if (!n || !pages.notice) return;
        viewing = n;
        shownNid = null;
        if (noticeTextEl) noticeTextEl.innerHTML = noticeHtml(n.text);
        if (noticeCountEl) noticeCountEl.hidden = true;
        noticeButtons(true);
        if (noticeNextBtn) noticeNextBtn.disabled = !listedAfter(nid);
        showPage("notice");
        if (screenScroll) screenScroll.scrollTop = 0;
        const i = notices.findIndex(x => x.nid === nid);
        /* Any unread one, not only a queued alert (2 Nov 2026): a quiet
           notice opened here was never marked read, so it stayed New and
           counted in the badge however often it was read. */
        if (i >= 0 || listedUnread(n)) {
            if (i >= 0) notices.splice(i, 1);
            rememberSeen(nid);
            paintNoticeIcon();
            unmarkListed(nid);
            postSeen([nid]);
        }
        if (noticeBackBtn && modal.style.display === "block") noticeBackBtn.focus({ preventScroll: true });
    }
    if (noticesListEl) {
        noticesListEl.addEventListener("click", e => {
            if (e.target.closest(".console-notices-markall")) { markAllRead(); return; }
            const item = e.target.closest(".console-notices-item");
            if (item) pickNotice(item.dataset.nid === pickedNid ? null : item.dataset.nid);
        });
    }
    if (noticesViewBtn) noticesViewBtn.addEventListener("click", () => { if (pickedNid) viewNotice(pickedNid); });
    // Delete, on one opened from the list: for this visitor only, then back
    // to the list without it.
    if (noticeDeleteBtn) {
        noticeDeleteBtn.addEventListener("click", () => {
            const n = viewing;
            if (!n) return;
            const nid = n.nid;
            viewing = null;
            listed.delete(nid);
            const item = noticesListEl && noticesListEl.querySelector(`.console-notices-item[data-nid="${nid}"]`);
            if (item) {
                // The dotted line that went with it: the one before, or for
                // the first notice, the one after.
                // (The first notice's previous sibling can be the unread line
                // over the list, 2 Nov 2026, so each side is tried.)
                const isLine = el => el && el.classList.contains("console-dotline");
                const line = isLine(item.previousElementSibling) ? item.previousElementSibling : item.nextElementSibling;
                if (isLine(line)) line.remove();
                item.remove();
                unmarkListed(nid);
                if (!noticesListEl.querySelector(".console-notices-item")) noticesListEl.innerHTML = NO_NOTICES;
            }
            pickNotice(null);
            rememberDeleted(nid);
            rememberSeen(nid);
            const i = notices.findIndex(x => x.nid === nid);
            if (i >= 0) { notices.splice(i, 1); paintNoticeIcon(); }
            fetch(NOTICE_URL, {
                method: "POST",
                credentials: "same-origin",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ deleted: [nid] })
            }).catch(() => { /* the browser has it; the account learns next time */ });
            showPage("notices");
            const back = document.getElementById("console-notices-back");
            if (back && modal.style.display === "block") back.focus({ preventScroll: true });
        });
    }
    const onClick = (id, fn) => { const el = document.getElementById(id); if (el) el.addEventListener("click", fn); };
    onClick("console-choice-notices", showNoticeHistory);
    onClick("console-choice-edit", () => showPage("profile"));
    onClick("console-notices-back", () => { pickNotice(null); showPage(landingPage()); });
    onClick("console-profile-back", () => showPage(landingPage()));

    // After the page has settled, then whenever who is signed in changes —
    // the old queue dropped at once (see checkGen).
    /* Only when the player has CHANGED (5 Oct 2026, the bug scan). Account
       announces on every answer — a nickname saved, a retry, "online", a
       re-check — and each one used to empty the queue and pull a player off
       the notification they were reading. A real change also clears the
       Notifications list, which used to stay on screen after a sign-out
       with the last player's own notices in it (and a list read still on
       its way is dropped, historyGen). The first answer only asks if the
       load-time check has not already. */
    const whoNow = () => (window.Account && Account.current && Account.current.id != null ? String(Account.current.id) : null);
    /* Not while the tab is hidden (1 Nov 2026, the bug scan): a page opened
       in a background tab asked anyway. The visibilitychange below asks the
       moment it is shown, since nothing has been asked yet.
       Account's first answer asks as soon as it comes, and it says who is
       asking, so this only steps in when it is late: 1.5s without an Account
       to wait for, 12s with one: `me` allows ten, and asking past a slow one only
       added to what was slow (26 Dec 2026; it was 6s). */
    const accountAnswers = window.Account && typeof Account.onChange === "function";
    setTimeout(() => { if (!noticeCheckedAt && !document.hidden && noticedFor === undefined) checkNotices(); }, accountAnswers ? 12000 : 1500);
    /* A PLAYER ALREADY SIGNED IN WHEN THE PAGE OPENS (26 Dec 2026, the opening
       rush): theirs waits ten seconds to two minutes, so a crowd's checks don't
       land with its page loads. At once for one who has just signed in, and for
       one who opens the console first. */
    // Not while the entry form is open or sending: that goes first.
    const entryBusy = () => entryShowing || entrySending;
    document.addEventListener("console:page", e => {
        if (!noticeCheckedAt && noticedFor && modal.style.display === "block" && !(e.detail && e.detail.name === "entry")) checkNotices();
    });
    if (accountAnswers) {
        Account.onChange(() => {
            const id = whoNow();
            if (id === noticedFor) return;
            const first = noticedFor === undefined;
            noticedFor = id;
            if (first) {
                if (noticeCheckedAt || document.hidden) return;
                if (id === null || Account.justSignedIn) checkNotices();
                else noticeDueAt = Date.now() + 10000 + Math.random() * 110000;
                return;
            }
            notices = [];
            quietUnread = [];
            noticeAcct = undefined;
            markedHere = new Set();
            deletedHere = new Set();
            paintNoticeIcon();
            if (noticePageShowing()) leaveNotices();
            historyGen++;
            viewing = null;
            listed = new Map();
            pickNotice(null);
            if (noticesListEl) noticesListEl.innerHTML = "";
            if (pages.notices && pages.notices.style.display !== "none") showPage(landingPage());
            checkNotices();
        });
    }
    /* LIVE (5 Oct 2026, the owner's): asked again about every NOTICE_POLL_MS
       while the tab is in view, so a notification sent from the Warren turns up
       within about three minutes without a reload. Nothing is asked while the tab is
       hidden; coming back to it asks at once, if the last answer is more
       than NOTICE_RECHECK_MS old.

       A signed-in player only (4 Nov 2026, the bug scan). Somebody signed out
       is sent notices for everyone alone, on load, and on coming back to the
       tab after NOTICE_RECHECK_OUT_MS; about 51 polls an hour per open tab
       was a lot to spend on those. Signing in asks at once and starts this. */
    // A short tick rather than one of NOTICE_POLL_MS: the checks made on
    // load and on signing in set the clock, and a tick a whole interval
    // long fell just short of it each time and waited a second interval.
    setInterval(() => {
        if (noticedFor !== null && document.visibilityState === "visible" && Date.now() >= noticeDueAt && !entryBusy()) checkNotices();
    }, 10 * 1000);
    document.addEventListener("visibilitychange", () => {
        const gap = noticedFor === null ? NOTICE_RECHECK_OUT_MS : NOTICE_RECHECK_MS;
        if (document.visibilityState === "visible" && (!noticeCheckedAt || Date.now() - noticeCheckedAt > gap) && !entryBusy()) checkNotices();
    });

    // A page loaded straight at #privacy — see the note by the hashchange
    // listener above for why this waits until everything is set up.
    openPrivacyFromHash();
    openEntryFromFailedSignIn();
});
