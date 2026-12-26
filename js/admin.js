/* Admin panel logic for warren.html (served at /warren) — add/edit/delete mazes and events.
   Everything here writes live to MongoDB via the Netlify Functions in
   netlify/functions/ (see js/api.js) — no local-only staging anymore.
   Write requests are gated by a session token from logging in with a
   username/password (see netlify/functions/auth.js and _auth.js); sessions
   expire automatically after 48 hours. Image uploads (thumbnails,
   room-by-room gallery shots) go through netlify/functions/upload.js into
   Netlify Blobs — see js/api.js's uploadImage/deleteImage. */
document.addEventListener("DOMContentLoaded", () => {

    // Rooms/events/admins/contributors are all admin-entered (a single
    // trusted operator), so the risk here is low — but every list below
    // still renders its fields via innerHTML, so escaping keeps a stray
    // "<"/"&" in a title or description from breaking the row's own markup,
    // and stops a bad paste or a compromised admin account (see
    // netlify/functions/auth.js's owner/admin role split) from running in
    // the admin's own authenticated session next time the list renders.
    function escapeHtml(str) {
        return String(str).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    }

    /* For a stored address about to become a src or an href. Escaping stops
       it breaking out of the attribute, but says nothing about what the
       attribute then points at — "javascript:" or "data:" survive escaping
       untouched. So only the two shapes this panel ever legitimately stores
       are let through: an absolute http(s) address (FurniIndex icons, Blob
       URLs) and a path on this site ("/assets/…", "assets/…"). Anything else
       becomes "", which draws as a missing picture rather than running. */
    function safeUrl(url) {
        const s = String(url || "").trim();
        if (!s) return "";
        if (/^https?:\/\//i.test(s)) return s;
        // Protocol-relative ("//evil.example") would be another host, and a
        // colon before the first slash is a scheme of some kind.
        // Browsers read a backslash as a slash here, so "/\evil.example" and
        // "\\evil.example" are that other host too (30 Oct 2026, the bug scan).
        if (/^[\/\\]{2}/.test(s)) return "";
        const firstSlash = s.indexOf("/");
        const colon = s.indexOf(":");
        if (colon !== -1 && (firstSlash === -1 || colon < firstSlash)) return "";
        return s;
    }

    /* The hand-add picker's icon, from FurniIndex's new public API by
       classname (1 Oct 2026; see netlify/functions/_furni-payload.js for the
       site's side). The stored icon is still what gets saved — it is the
       record's identity — and is put back if the new API has no icon for
       this furni (the error listener below, on data-fallback). */
    /* A stored furni picture, drawable (5 Oct 2026, the owner's: FurniIndex is
       switching its old host off, and the site's security policy no longer
       loads from it). The records keep their old addresses — they are data —
       so an old one is drawn through furni-shown.js, which redirects to the
       new API's picture or the site's own copy, as the public site shows it. */
    function shownFurni(url, className) {
        if (typeof url !== "string" || !/^https:\/\/furniindex\.com\/image\//.test(url)) return url || "";
        return "/.netlify/functions/furni-shown?u=" + encodeURIComponent(url) + (className ? "&c=" + encodeURIComponent(className) : "");
    }

    function pickerIcon(f) {
        return f && f.className
            ? "https://api.furniindex.com/furni/" + encodeURIComponent(f.className) + "/icon"
            : (f && f.icon) || "";
    }
    /* A picker row for a furni FurniIndex has no picture of (2 Oct 2026, the
       owner's): greyed out and disabled, saying why, instead of a broken
       picture that would go on to the site if it were added. Decided by its
       icon failing to load, so a furni gains its row back by itself as soon
       as FurniIndex has a picture. */
    function markNoPicture(img) {
        const btn = img && img.closest && img.closest(".admin-furni-result");
        if (!btn || btn.classList.contains("is-added")) return;
        btn.classList.add("is-nopicture");
        btn.disabled = true;
        btn.title = "FurniIndex has no picture of this furni yet, so it can't be added until it does.";
        const hint = btn.querySelector(".admin-hint");
        if (hint) hint.textContent = "No picture yet";
    }
    // Whether an unlisted row's icon loaded, waiting for one still loading.
    function hasPicture(img) {
        if (!img) return Promise.resolve(false);
        if (img.complete) return Promise.resolve(img.naturalWidth > 0);
        img.loading = "eager";
        return new Promise(resolve => {
            const done = good => { clearTimeout(timer); img.removeEventListener("load", onLoad); img.removeEventListener("error", onError); resolve(good); };
            const onLoad = () => done(img.naturalWidth > 0);
            const onError = () => done(false);
            const timer = setTimeout(() => done(false), 8000);
            img.addEventListener("load", onLoad);
            img.addEventListener("error", onError);
        });
    }
    document.addEventListener("error", e => {
        const img = e.target;
        if (img && img.tagName === "IMG" && img.dataset && img.dataset.unlisted) { markNoPicture(img); return; }
        if (!img || img.tagName !== "IMG" || !img.dataset || !img.dataset.fallback) return;
        // "empty" is no address: a Players face, which js/admin-players.js swaps for its empty circle.
        if (img.dataset.fallback === "empty") return;
        const back = safeUrl(img.dataset.fallback);
        delete img.dataset.fallback;
        if (back && img.src !== back) img.src = back;
    }, true);

    // localStorage, not sessionStorage — an admin checking the live site
    // (home.html, see the pre-load Coming Soon/Maintenance gate in its own
    // <head>) in a second tab or window needs this same token there too;
    // sessionStorage is scoped per-tab and wouldn't be visible outside the
    // tab actually used to log in.
    const TOKEN_KEY = "mazerats_admin_token";
    const loginModal = document.getElementById("login-modal");
    const loginForm = document.getElementById("login-form");
    const loginError = document.getElementById("login-error");
    const adminContent = document.getElementById("admin-content");
    const logoutBtn = document.getElementById("logout-btn");
    const furniSidebar = document.getElementById("furni-sidebar");
    const furniScanAllBtn = document.getElementById("furni-scan-all-btn");
    const furniScanStatus = document.getElementById("furni-scan-status");
    const furniScanNewBtn = document.getElementById("furni-scan-new-btn");
    const furniScanAddBtn = document.getElementById("furni-scan-add-btn");
    const furniScanLocalEl = document.getElementById("furni-scan-local");
    const furniScanRemoteEl = document.getElementById("furni-scan-remote");
    const furniProgress = document.getElementById("furni-progress");
    const furniProgressFill = document.getElementById("furni-progress-fill");
    const furniProgressLabel = document.getElementById("furni-progress-label");
    const adminsListEl = document.getElementById("admins-list");
    const adminsFormEl = document.getElementById("admins-form");
    const adminsAddBtn = document.getElementById("admins-add-btn");
    /* Forget a player lived here, under the Admins list, until 29 Sept
       2026. It is an action on each player in the Players tab now
       (js/admin-players.js), which is told about sign-outs and role changes
       through window.AdminPlayers below. */
    const contributorsListEl = document.getElementById("contributors-list");
    const contributorsFormEl = document.getElementById("contributors-form");
    const contributorsAddBtn = document.getElementById("contributors-add-btn");
    const contactMessagesListEl = document.getElementById("contact-messages-list");
    const bansListEl = document.getElementById("bans-list");
    const adminRailEl = document.getElementById("admin-rail");
    const adminSessionUserEl = document.getElementById("admin-session-user");
    const landingToggleEl = document.getElementById("landing-toggle");
    // Its "Users: N" line (14 Nov 2026), up here because sign-in reads it straight away (see readUsers).
    const landingUsers = document.getElementById("landing-users");
    /* The landing buttons only — NOT every .btn-enter-mini on the page. The
       Fallin' Furni switch below borrows the same class for the same look, and
       a bare class selector would have swept it into the landing toggle's
       "which one is active" bookkeeping and disabled it on every save. */
    // [data-state]: the card also holds the Maintenance-wording buttons (4 Oct 2026).
    const landingToggleBtns = document.querySelectorAll("#landing-toggle .btn-enter-mini[data-state]");
    const landingToggleStatus = document.getElementById("landing-toggle-status");
    // What Maintenance says (4 Oct 2026): see setMaintenanceNote.
    const maintenanceNoteBtns = document.querySelectorAll("#maintenance-note-toggle .btn-enter-mini");
    const maintenanceNoteStatus = document.getElementById("maintenance-note-status");
    // The Maintenance popup's message (30 Nov 2026): see setMaintenanceMessage.
    const maintenanceMessageEl = document.getElementById("maintenance-message");
    const maintenanceMessageSave = document.getElementById("maintenance-message-save");
    const maintenanceMessageCount = document.getElementById("maintenance-message-count");
    const maintenanceMessageStatus = document.getElementById("maintenance-message-status");
    const launchAtEl = document.getElementById("launch-at");
    const launchAtInput = document.getElementById("launch-at-input");
    const launchAtSave = document.getElementById("launch-at-save");
    const launchAtClear = document.getElementById("launch-at-clear");
    const launchAtStatus = document.getElementById("launch-at-status");
    // Fallin' Furni's own launch date, beside its switch. The same controls
    // as the site countdown above, saving settings.ffLaunchAt instead.
    const ffLaunchAtEl = document.getElementById("ff-launch-at");
    const ffLaunchAtInput = document.getElementById("ff-launch-at-input");
    const ffLaunchAtSave = document.getElementById("ff-launch-at-save");
    const ffLaunchAtClear = document.getElementById("ff-launch-at-clear");
    const ffLaunchAtStatus = document.getElementById("ff-launch-at-status");

    // Pura Panic's hidden/live switch (6 Oct 2026).
    const puraCardEl = document.getElementById("pura-state-card");
    const puraBtns = document.querySelectorAll(".pura-state-btn");
    const puraStatus = document.getElementById("pura-state-status");
    // Rat Race's, the same (11 Oct 2026).
    const ratCardEl = document.getElementById("rat-state-card");
    const ratBtns = document.querySelectorAll(".rat-state-btn");
    const ratStatus = document.getElementById("rat-state-status");
    const hallwayCardEl = document.getElementById("hallway-state-card");
    const hallwayBtns = document.querySelectorAll(".hallway-state-btn");
    const hallwayStatus = document.getElementById("hallway-state-status");
    const hallwayXmasBtns = document.querySelectorAll(".hallway-xmas-btn");
    const oneMoreCard = document.getElementById("one-more-card"), oneMoreBtns = document.querySelectorAll(".one-more-btn");
    const oneMoreBox = document.getElementById("one-more-hosts"), oneMoreAdd = document.getElementById("one-more-add"), oneMoreSave = document.getElementById("one-more-save"), oneMoreStatus = document.getElementById("one-more-status");
    // Fallin' Furni's own live/maintenance switch, in the game's rail group.
    const ffToggleEl = document.getElementById("ff-state-toggle");
    const ffToggleBtns = document.querySelectorAll(".ff-state-btn");
    const ffToggleStatus = document.getElementById("ff-state-status");
    // The switch-against-launch-date warning — its own line, see
    // sayFfMismatch and the note in warren.html.
    const ffMismatchEl = document.getElementById("ff-state-warning");
    // And the landing switch's against the site's launch date (1 Oct 2026)
    // — see sayLandingMismatch.
    const landingMismatchEl = document.getElementById("landing-state-warning");
    // The site-wide palette switch, beneath the landing one.
    const themeToggleEl = document.getElementById("theme-toggle");
    const themeToggleBtns = document.querySelectorAll(".theme-btn");
    const themeToggleStatus = document.getElementById("theme-toggle-status");
    // Its second row: the palettes saved in Recolour (28 Sept 2026).
    const paletteToggleRow = document.getElementById("palette-toggle-saved");
    const paletteToggleEmpty = document.getElementById("palette-toggle-empty");
    // The spotlight's order (27 Oct 2026): see renderSpotlightOrder.
    const spotOrderEl = document.getElementById("spotlight-order");
    const spotOrderList = document.getElementById("spotlight-order-list");
    const spotOrderSave = document.getElementById("spotlight-order-save");
    const spotOrderStatus = document.getElementById("spotlight-order-status");
    /* The custom spotlights in the same card (29 Nov 2026): see CUSTOM
       SPOTLIGHTS. Up here, before anything can draw the order, which reads
       them. As the settings answer last gave them; not loaded until then. */
    const spotCustomList = document.getElementById("spot-custom-list");
    // Every spotlight's On/Off (17 Dec 2026): see ON AND OFF FOR EVERY SPOTLIGHT.
    const spotSwitchList = document.getElementById("spot-switch-list");
    const spotSwitchPick = document.getElementById("spot-switch-pick");
    const spotSwitchOn = document.getElementById("spot-switch-on");
    const spotSwitchStatus = document.getElementById("spot-switch-status");
    const spotSwitchBusy = new Set();
    const spotSwitchHistory = document.getElementById("spot-switch-history");
    const spotSwitchHistoryList = document.getElementById("spot-switch-history-list");
    const spotSwitchHistoryCount = document.getElementById("spot-switch-history-count");
    const spotCustomAdd = document.getElementById("spot-custom-add");
    const spotCustomForm = document.getElementById("spot-custom-form");
    const spotCustomStatus = document.getElementById("spot-custom-status");
    let customSpots = [];
    let customSpotsLoaded = false;
    /* The published articles ticked for the spotlight, for its order (4 Dec
       2026, the owner's), as "article:<id>". Read from the public list when
       the Controls are shown, at most once a minute. */
    let spotArticles = [];
    let spotGuides = [];        // the guides ticked for the spotlight, for its order (12 Dec 2026)
    let spotArticlesLoaded = false;
    let spotArticlesReadAt = 0;
    /* Which read of them is the latest, and whether it is still out (18 Dec
       2026, the bug scan): one that set off before a switch or a save could
       land after it and draw the old state. See spotWritten. */
    let spotRead = 0;
    let spotReadOut = false;
    let spotSwitchFocus = "";   // the switch pressed, for the keyboard's place (renderSpotSwitches)

    /* ---- the Nav and Control tabs.

       They open on hover, which is a CSS job and stays one — see .admin-tab
       in style.css. This is only what hover cannot do:

         · TOUCH has no hover. A tap toggles the panel open and locked, so
           the bar works on a tablet at all.
         · A tap or click anywhere else closes it again, which is what
           every menu on every platform does and what a finger expects.
         · Escape closes it and puts focus back on the tab, so a keyboard
           user is never left inside a panel they cannot leave.

       Choosing a section closes the Nav panel too: the whole point of
       pressing Mazes is to look at the mazes, not at the menu in front of
       them. The Control panel deliberately does NOT close on use — setting
       the palette and then the landing state is one visit, not two.

       (26 Oct 2026: since the workshop redesign the tabs left are Glyphs
       and your account in the top bar; the sections are the rail and the
       Controls a section of their own. A rail press still closes any
       open tab, below.) */
    const adminTabs = Array.from(document.querySelectorAll(".admin-tab"));

    function closeAdminTabs(except) {
        adminTabs.forEach(tab => {
            if (tab === except) return;
            tab.classList.remove("is-open");
            const btn = tab.querySelector(".admin-tab-btn");
            if (btn) btn.setAttribute("aria-expanded", "false");
        });
    }

    adminTabs.forEach(tab => {
        const btn = tab.querySelector(".admin-tab-btn");
        if (!btn) return;
        btn.addEventListener("click", (e) => {
            e.stopPropagation();
            const open = !tab.classList.contains("is-open");
            closeAdminTabs(tab);
            tab.classList.remove("is-dismissed");
            tab.classList.toggle("is-open", open);
            btn.setAttribute("aria-expanded", open ? "true" : "false");
        });
        // An Escape dismissal (see the keydown below) lasts until focus
        // leaves the tab altogether; coming back to it opens it as usual.
        tab.addEventListener("focusout", (e) => {
            if (!tab.contains(e.relatedTarget)) tab.classList.remove("is-dismissed");
        });
        // Leaving with the pointer drops the lock as well, so a tab opened by
        // tapping does not stay stuck open for a mouse user afterwards.
        tab.addEventListener("mouseleave", () => {
            tab.classList.remove("is-open");
            btn.setAttribute("aria-expanded", "false");
        });
    });

    /* Looked up here rather than reusing adminNavEl, which is declared with
       const several thousand lines below this — reading it from up here is a
       temporal dead zone crash at load, and one that `node --check` cannot
       see because the syntax is perfectly valid. */
    const navForTabs = document.getElementById("admin-nav");
    if (navForTabs) navForTabs.addEventListener("click", () => closeAdminTabs(null));

    document.addEventListener("click", (e) => {
        if (!e.target.closest(".admin-tab")) closeAdminTabs(null);
    });

    /* Escape, for a panel open by either route: locked open by a tap
       (.is-open), or open only because focus is inside it — the CSS opens a
       tab on :focus-within too, and that one Escape used to ignore, so a
       keyboard user tabbing through the Nav could not shut it at all.

       Putting focus back on the tab button would leave focus within the
       tab and so leave it open, which is what .is-dismissed is for: it
       overrides :focus-within (see .admin-tab.is-dismissed in style.css)
       until focus leaves the tab or the button is pressed again. */
    document.addEventListener("keydown", (e) => {
        if (e.key !== "Escape") return;
        const focused = document.activeElement && document.activeElement.closest
            ? document.activeElement.closest(".admin-tab") : null;
        const open = document.querySelector(".admin-tab.is-open") || focused;
        if (!open) return;
        // A dialog is open over the page — its own Escape handles that.
        if (document.querySelector(".modal-overlay.open")) return;
        closeAdminTabs(null);
        open.classList.add("is-dismissed");
        const btn = open.querySelector(".admin-tab-btn");
        if (btn) btn.focus();
    });

    /* ---- the glyph grid, by keyboard (27 Oct 2026, the bug scan).

       The Glyphs menu no longer opens on focus (css/warren.css), only on a
       click, a tap or Enter; and its 147 glyphs were 147 Tab stops. Now the
       grid is ONE stop — the glyph last used, or the first — and the arrow
       keys move inside it, Home and End to either end; Tab leaves it. The
       buttons are js/glyph-palette.js's, built after this runs, so they are
       given their tabindex when they arrive. And a menu opened from the
       keyboard closes when focus leaves it (an insert hands focus back to
       the field), rather than staying open over the page; one opened by a
       click or a tap stays, as before, for the next glyph. */
    const glyphList = document.getElementById("glyph-palette-list");
    const glyphTab = glyphList ? glyphList.closest(".admin-tab") : null;
    if (glyphList && glyphTab) {
        const glyphBtns = () => Array.from(glyphList.querySelectorAll(".glyph-btn"));
        const rove = to => glyphBtns().forEach(b => { b.tabIndex = b === to ? 0 : -1; });
        const settle = () => {
            const all = glyphBtns();
            if (all.length && !all.some(b => b.tabIndex === 0)) rove(all[0]);
        };
        new MutationObserver(settle).observe(glyphList, { childList: true, subtree: true });
        settle();
        glyphList.addEventListener("focusin", e => {
            const b = e.target.closest(".glyph-btn");
            if (b) rove(b);
        });
        glyphList.addEventListener("keydown", e => {
            const cur = e.target.closest(".glyph-btn");
            if (!cur || e.altKey || e.ctrlKey || e.metaKey) return;
            const all = glyphBtns();
            const i = all.indexOf(cur);
            let to = null;
            if (e.key === "ArrowRight") to = all[i + 1];
            else if (e.key === "ArrowLeft") to = all[i - 1];
            else if (e.key === "Home") to = all[0];
            else if (e.key === "End") to = all[all.length - 1];
            else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                /* By position, not a column count: the three groups are
                   grids of their own, of different lengths, with a heading
                   between, so the row above or below is found on screen and
                   the glyph in it nearest the same column is taken. */
                const down = e.key === "ArrowDown";
                const at = cur.getBoundingClientRect();
                const mid = at.left + at.width / 2;
                let rowTop = null;
                for (const b of all) {
                    const r = b.getBoundingClientRect();
                    const beyond = down ? r.top > at.top + 2 : r.top < at.top - 2;
                    if (beyond && (rowTop === null || (down ? r.top < rowTop : r.top > rowTop))) rowTop = r.top;
                }
                if (rowTop !== null) {
                    let best = Infinity;
                    for (const b of all) {
                        const r = b.getBoundingClientRect();
                        if (Math.abs(r.top - rowTop) > 2) continue;
                        const d = Math.abs(r.left + r.width / 2 - mid);
                        if (d < best) { best = d; to = b; }
                    }
                }
            } else return;
            e.preventDefault();
            if (to) { rove(to); to.focus(); }
        });
        const glyphBtn = glyphTab.querySelector(".admin-tab-btn");
        if (glyphBtn) glyphBtn.addEventListener("click", e => {
            // detail is 0 for a click made by Enter or Space.
            glyphTab.dataset.byKey = e.detail === 0 ? "1" : "";
        });
        glyphTab.addEventListener("focusout", e => {
            if (!glyphTab.dataset.byKey || glyphTab.contains(e.relatedTarget)) return;
            glyphTab.dataset.byKey = "";
            glyphTab.classList.remove("is-open");
            if (glyphBtn) glyphBtn.setAttribute("aria-expanded", "false");
        });
    }

    /* ---- your own account.

       Log out, and change your own password. Both are about the PERSON using
       the page rather than about the site, which is why they live behind the
       username rather than among the controls.

       Changing your own password needs no special powers: the endpoint reads
       a PUT whose username matches the caller's as the "self" scope, so even
       a view-only account can do it (see netlify/functions/auth.js). That is
       also why the field is not in the Admins tab — that tab is for resetting
       OTHER people's, which is a different permission entirely. */
    const selfPasswordInput = document.getElementById("self-password");
    const selfPasswordCurrentInput = document.getElementById("self-password-current");
    // The new one typed a second time — see the note in warren.html.
    const selfPasswordConfirmInput = document.getElementById("self-password-confirm");
    const selfPasswordBtn = document.getElementById("self-password-btn");
    const selfPasswordStatus = document.getElementById("self-password-status");

    /* A password field's REAL value. js/password-field.js used to turn every
       password input into a text field that drew "••••" and kept the real
       string to itself, so .value gave back the mask. Since 30 Sept 2026 the
       field stays a real password input and .value is the password; these
       two stay so a clear also puts the mask back. */
    function passwordValue(input) {
        return window.PasswordField ? window.PasswordField.value(input) : (input ? input.value : "");
    }
    function clearPassword(input) {
        if (window.PasswordField) window.PasswordField.clear(input);
        else if (input) input.value = "";
    }

    function sayPassword(message, ok) {
        if (!selfPasswordStatus) return;
        selfPasswordStatus.textContent = message;
        selfPasswordStatus.style.display = message ? "block" : "none";
        selfPasswordStatus.classList.toggle("is-bad", !ok);
    }

    async function saveOwnPassword() {
        if (!selfPasswordInput) return;
        // Enter in either field reaches here too, and does not care that the
        // button is disabled mid-save.
        if (selfPasswordBtn.disabled) return;
        const next = passwordValue(selfPasswordInput);
        const current = passwordValue(selfPasswordCurrentInput);
        // The server refuses a change to your own password without the
        // current one (see auth.js); asked for here first so the answer is
        // immediate rather than a round trip away.
        if (selfPasswordCurrentInput && !current) { sayPassword("Type your current password first.", false); return; }
        // Checked here only to save a round trip and give a faster answer;
        // the endpoint enforces its own rules regardless of what this says.
        if (next.length < 8) { sayPassword("At least 8 characters.", false); return; }
        /* Typed twice, and the two must agree. The field shows only bullets,
           so a slip could not be seen — and the change retires every session
           this account has, this one included, so a mistyped new password
           was a lock-out with no signed-in screen left to fix it from. The
           Admins tab's reset form has always asked for a confirmation; this
           one never did. Skipped only if the page has no confirm field. */
        if (selfPasswordConfirmInput && passwordValue(selfPasswordConfirmInput) !== next) {
            sayPassword("The new passwords don't match — type it the same both times.", false);
            return;
        }
        selfPasswordBtn.disabled = true;
        sayPassword("Saving…", true);
        try {
            const changed = await Api.resetAdminPassword(adminToken, currentUsername, next, current);
            // A password change retires every session this account had,
            // this one included, so the reply carries a replacement.
            if (changed && changed.token) {
                adminToken = changed.token;
                writeToken(adminToken);
            }
            // Cleared on success, so a new password is never left sitting in
            // a field on an unattended screen — through the module, so its
            // own copy of the value goes too (see passwordValue).
            clearSelfPasswordFields();
            sayPassword("Password changed.", true);
        } catch (err) {
            // A wrong current password is a 403 with its own message, and
            // falls through to be said here; only 401 means the session.
            // So does the server's throttle on repeated tries (429).
            if (err.status === 401) { lockOut(); return; }
            if (err.status === 429) {
                sayPassword(err.message || "Too many tries — wait a minute, then try again.", false);
                return;
            }
            sayPassword(err.message || "Couldn't change it.", false);
        } finally {
            selfPasswordBtn.disabled = false;
        }
    }

    // All three, through the module (see passwordValue) — used on success,
    // and by lockOut and doLogout so a password is never left typed into a
    // tab the next person to sit down can open.
    function clearSelfPasswordFields() {
        clearPassword(selfPasswordInput);
        clearPassword(selfPasswordCurrentInput);
        clearPassword(selfPasswordConfirmInput);
    }

    if (selfPasswordBtn) selfPasswordBtn.addEventListener("click", saveOwnPassword);
    [selfPasswordCurrentInput, selfPasswordInput, selfPasswordConfirmInput].forEach(input => {
        if (!input) return;
        // Enter saves, and must not reach anything else — see the furni
        // search for the same trap, though there is no form around this one.
        input.addEventListener("keydown", (e) => {
            if (e.key !== "Enter") return;
            e.preventDefault();
            saveOwnPassword();
        });
    });

    const floatingActionsEl = document.getElementById("floating-actions");
    const floatingSaveBtn = document.getElementById("floating-save-btn");
    const floatingCancelBtn = document.getElementById("floating-cancel-btn");

    /* The token, read and written behind a guard.

       Every other store on the site is wrapped (see loadWalked in js/home.js,
       the session id in js/track.js, the landing state in js/api.js); this
       one was bare, and a browser set to block site data throws on the very
       first line rather than returning null. That took the whole admin panel
       down before it had drawn anything — with no message, because the
       script that would have shown one had already stopped. Signing in
       simply will not persist in that browser, which is a far smaller
       problem than the page not loading. */
    function readToken() {
        try { return localStorage.getItem(TOKEN_KEY) || ""; } catch (e) { return ""; }
    }
    function writeToken(value) {
        try {
            if (value) localStorage.setItem(TOKEN_KEY, value);
            else localStorage.removeItem(TOKEN_KEY);
        } catch (e) { /* blocked or full: the session lasts this page only */ }
    }

    let adminToken = readToken();
    let currentUsername = "";
    let currentUserRole = "admin";
    let workingRooms = [];
    let workingEvents = [];
    let workingAdmins = [];
    let workingContributors = [];
    let workingContactMessages = [];
    let workingBans = [];
    // Whether workingRooms/workingEvents are the real archive or the empty
    // stand-in a failed load leaves behind — see openContributorForm.
    let archiveLoadedOk = false;
    let roomsQuery = "";
    let roomsSortBy = "name";
    let eventsSortBy = "date-desc";
    const roomsSearchInput = document.getElementById("rooms-search");
    const roomsSortSelect = document.getElementById("rooms-sort");
    const eventsSortSelect = document.getElementById("events-sort");
    // Which of "rooms"/"events" the floating Save/Cancel currently act on —
    // null whenever neither form is open (they're hidden then too).
    let activeFormKey = null;

    // Kept in this exact order everywhere (easiest → hardest) — js/home.js
    // has its own copy of the value/label pairs for rendering the pill.
    // Same order used by the rooms-sort dropdown's difficulty options and by
    // the public site's own room-sort (js/home.js) — kept in sync manually
    // since each file already has its own small copy of the difficulty list.
    // Impossible (5 Oct 2026, the owner's): a maze nobody can finish; see isImpossible in js/home.js.
    const DIFFICULTY_ORDER = ["easy", "medium", "hard", "very-hard", "extreme", "impossible"];

    const MONTH_NAMES = [
        "January", "February", "March", "April", "May", "June",
        "July", "August", "September", "October", "November", "December"
    ];

    // A maze's opening date is stored as "YYYY-MM-DD", or "YYYY-MM" when the
    // exact day isn't known (the admin form's Day dropdown left on "—") —
    // js/home.js's formatMazeDate shows the day-less form as just "Month
    // Year" on the public site instead of guessing a day.
    function parseMazeDate(dateStr) {
        const full = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr || "");
        if (full) return { year: full[1], month: full[2], day: full[3] };
        const monthOnly = /^(\d{4})-(\d{2})$/.exec(dateStr || "");
        if (monthOnly) return { year: monthOnly[1], month: monthOnly[2], day: "" };
        return { year: "", month: "", day: "" };
    }

    const DIFFICULTY_OPTIONS = [
        ["", "Not rated"],
        ["easy", "Easy"],
        ["medium", "Medium"],
        ["hard", "Hard"],
        ["very-hard", "Very Hard"],
        ["extreme", "Extreme"],
        ["impossible", "Impossible"]
    ];

    // The hotels this archive covers, as a fixed list rather than the free
    // text field this used to be — the values are matched exactly
    // elsewhere (netlify/functions/habbo.js maps them to the Origins hotel
    // to look a builder up on), so a typo or an old spelling like
    // "Origins" silently cost that maze its builder cards.
    const HOTEL_OPTIONS = [
        ["", "Unknown"],
        ["ALL", "ALL"],     // on every hotel (11 Dec 2026)
        ["COM", "COM"],
        ["ES", "ES"],
        ["BR", "BR"]
    ];

    /* Which kind of event this is. Absence is Regular — every event that
       existed before this was added has no field at all, and reads as one
       without a migration.

       Only the EC seasons change anything: they give the event its badge
       and name plate in a list row, and its badge and a wash of the
       badge's own green in the modal (see .ec-title / .modal.is-ec in
       css/style.css). Regular events are untouched. */
    const EC_SEASON_OPTIONS = [["", "Regular"], ["s1", "EC S1"], ["s2", "EC S2"]];

    const COLLECTIONS = {
        rooms: {
            singular: "Maze",
            plural: "Mazes",
            fieldMap: { title: "name", subtitle: "creator", date: "added" },
            titleLabel: "Maze Name",
            subtitleLabel: "Creator (Habbo username)",
            dateLabel: "Date opened",
            /* Collab is not a status any more (4 Oct 2026, the owner's): a
               maze is a collab or not (the Collab maze box, `collab`), and
               open, closed or unknown either way. */
            statusOptions: [["open", "Open"], ["closed", "Closed"], ["unknown", "Unknown"]],
            getAll: () => workingRooms,
            // The stored records as they are now — see refreshAfterConflict.
            // With the deleted mazes' addresses (readFullWithRetired).
            getFull: () => readFullWithRetired("rooms"),
            create: item => Api.createRoom(adminToken, item),
            update: item => Api.updateRoom(adminToken, item),
            remove: id => Api.deleteRoom(adminToken, id),
            listEl: document.getElementById("rooms-list"),
            formEl: document.getElementById("rooms-form"),
            addBtn: document.getElementById("rooms-add-btn")
        },
        events: {
            singular: "Event",
            plural: "Events",
            fieldMap: { title: "title", subtitle: "host", date: "date" },
            titleLabel: "Event title",
            subtitleLabel: "Host (Habbo username)",
            statusOptions: [["upcoming", "Upcoming"], ["past", "Past"], ["archive", "Archive"]],
            getAll: () => workingEvents,
            getFull: () => readFullWithRetired("events"),
            create: item => Api.createEvent(adminToken, item),
            update: item => Api.updateEvent(adminToken, item),
            remove: id => Api.deleteEvent(adminToken, id),
            listEl: document.getElementById("events-list"),
            formEl: document.getElementById("events-form"),
            addBtn: document.getElementById("events-add-btn")
        }
    };

    /* The deleted records' addresses, per collection (28 Sept 2026).

       Deleting a maze or event reserves every address it answered to
       (retired_addresses; see _slugs.js), and the server refuses a save
       that would hand one out again. The Address field did not know them,
       so an address a deleted maze once had passed the check as it was
       typed and failed on Save, and a new maze following a deleted one's
       name was silently given "-2". The admin read now asks for them
       (?full=1&retired=1 answers { records, retired }) and the field treats
       them as taken — see js/admin-address.js.

       Through Api._write with the URL spelt out, as js/admin-guides.js and
       js/admin-dead-ends.js already read their own endpoints: Api's
       getRoomsFull / getEventsFull keep answering a bare list, which the
       image clean-up (freshReferencedKeys) and the Missing Pieces panel
       still read. A bare list from a server without &retired=1 is taken
       as it is, with no retired addresses known, which is how the page
       behaved before: the save still checks. */
    const retiredAddresses = { rooms: [], events: [] };
    /* &lite=1 on the mazes (2 Nov 2026, the owner's "load times are
       typically quite slow"): the furni detections are about 96% of the
       archive's full read, ~3.7MB of a ~3.8MB answer, and nothing on the
       Warren uses them but one maze's editor. A server that knows lite=1
       sends each maze's furni as its pictures alone, every one marked
       { lite: true } (enough for the scan counts), and the editor reads the
       maze whole when it is opened (readFullRoom). A server that does not
       know it answers in full, as before, and nothing is read twice. */
    const RETIRED_URLS = {
        rooms: "/.netlify/functions/rooms?full=1&retired=1&lite=1",
        events: "/.netlify/functions/events?full=1&retired=1"
    };
    const isLiteFurni = v => !!v && typeof v === "object" && v.lite === true;
    function isLiteRoom(room) {
        return !!(room && room.furni && typeof room.furni === "object" && Object.values(room.furni).some(isLiteFurni));
    }
    /* A maze read lite, read whole before its editor opens. Resolves true
       when the editor may open: whole already, or now. The Edit button says
       "Opening…" meanwhile. A server that answers the whole list rather
       than one maze (one from before ?id=) puts every maze back whole. */
    async function readFullRoom(id, btn) {
        if (!isLiteRoom(workingRooms.find(r => r.id === id))) return true;
        const used = adminToken;   // see lockOutFor
        const label = btn ? btn.textContent : "";
        if (btn) { btn.disabled = true; btn.textContent = "Opening…"; }
        try {
            const data = await Api._write("/.netlify/functions/rooms?full=1&id=" + encodeURIComponent(id), "GET", used);
            const whole = Array.isArray(data) ? data : [data];
            if (!whole.some(r => r && r.id === id)) throw new Error("That maze couldn't be read just now. Reload the page and try again.");
            whole.forEach(record => {
                const at = record ? workingRooms.findIndex(r => r.id === record.id) : -1;
                if (at !== -1 && isLiteRoom(workingRooms[at])) workingRooms[at] = record;
            });
            return adminToken === used;
        } catch (err) {
            if (err && err.status === 401) { lockOutFor(used); return false; }
            await sayProblem((err && err.message) || "That maze couldn't be read just now. Try again.");
            return false;
        } finally {
            if (btn) { btn.disabled = false; btn.textContent = label; }
        }
    }
    async function readFullWithRetired(key) {
        const data = await Api._write(RETIRED_URLS[key], "GET", adminToken);
        if (Array.isArray(data)) return data;
        retiredAddresses[key] = Array.isArray(data && data.retired) ? data.retired : [];
        return Array.isArray(data && data.records) ? data.records : [];
    }

    /* A record just deleted from this page: its addresses go on the local
       list at once, as retireAddresses put them on the server's — the one
       it was at, its stored slug, every old one and its id — so a new
       record given the same name straight afterwards already shows the -2
       it will get, without waiting for the next full read. */
    function retireLocally(key, item) {
        if (!item || !retiredAddresses[key]) return;
        const add = [item.slug, ...(Array.isArray(item.slugAliases) ? item.slugAliases : []), item.id]
            .filter(s => typeof s === "string" && s);
        retiredAddresses[key] = [...new Set(retiredAddresses[key].concat(add))];
    }

    // ---------- login ----------

    loginForm.addEventListener("submit", async e => {
        e.preventDefault();
        const formData = new FormData(loginForm);
        const username = (formData.get("username") || "").trim();
        const password = formData.get("password");
        loginError.style.display = "none";
        const submitBtn = loginForm.querySelector("button[type=submit]");
        submitBtn.disabled = true;
        submitBtn.textContent = "Checking…";

        try {
            const result = await Api.login(username, password);
            /* A different person signing in over a session that ran out —
               see lastSignedInAs. Worked out before the new account is
               installed, and acted on after, so the panels reload as it. */
            const switched = !!lastSignedInAs && lastSignedInAs !== result.username;
            adminToken = result.token;
            currentUsername = result.username;
            currentUserRole = result.role || "admin";
            lastSignedInAs = result.username;
            writeToken(adminToken);
            /* Emptied the moment it has done its job. It used to keep the
               password, so the next "Session expired" box — two days
               later, on a screen that may have been left unattended — opened
               already filled in, one press of Unlock from signed in. The
               reset empties the field, and js/password-field.js's reset
               listener puts its mask back. */
            loginForm.reset();
            if (switched) resetAccountPanels();
            await enterAdmin();
        } catch (err) {
            /* Only a failure of the login itself belongs in the login box.
               Once enterAdmin has run, the modal is closed and anything
               written into it is invisible — so a later failure is said in
               the panel instead. (enterAdmin catches its own loading errors;
               this is the backstop for anything it did not foresee.) */
            if (!loginModal.classList.contains("open")) {
                showLoadBanner("Something went wrong opening the panel: " +
                    (err.message || "unknown error") + ". Reload the page to try again.");
                return;
            }
            loginError.textContent = err.message || "Wrong username or password — try again.";
            loginError.style.display = "block";
        } finally {
            submitBtn.disabled = false;
            submitBtn.textContent = "Unlock";
        }
    });

    /* A token this tab took over from another one (3 Oct 2026) — see the
       storage listener below — and when. A request this tab sent with its
       OLD token may still be out when the new one is adopted; its 401 used
       to land in lockOut and throw the fresh token away with it (and, with
       it, the other tab's). For a minute after adopting, a 401 is checked
       against the server first, and only a token the server refuses is
       dropped. */
    let adoptedToken = "";
    let adoptedAt = 0;
    let adoptedRecheck = null;
    const ADOPT_GRACE_MS = 60 * 1000;

    /* A read's 401, only for the token it was sent with (10 Oct 2026, the
       bug scan), as the furni poll already does. A read sent before a lock-out
       can answer after the same admin has signed back in, and its 401 then
       signed the fresh session out. A refused token that is no longer this
       tab's says nothing about the one it has now. */
    function lockOutFor(tokenUsed) {
        if (tokenUsed && adminToken === tokenUsed) lockOut();
    }

    function lockOut() {
        if (adoptedToken && adoptedToken === adminToken && Date.now() - adoptedAt < ADOPT_GRACE_MS) {
            if (adoptedRecheck) return;
            const held = adminToken;
            /* Only a 401 or 403 is "refused" (5 Oct 2026, the bug scan): a
               blip on the check (a timeout, a 500, a 503) is not an answer,
               and taking it as one signed this tab — and, through the
               shared token, every other tab — out of a session that was
               fine. A blip leaves the session as it is. */
            adoptedRecheck = Api.verifySession(held).then(r => !!r, err => !(err && (err.status === 401 || err.status === 403))).then(ok => {
                adoptedRecheck = null;
                if (adminToken !== held) return;
                if (!ok) { adoptedToken = ""; lockOut(); }
            });
            return;
        }
        adoptedToken = "";
        /* The furni scan's poll stops here. It kept firing every 2.5s with
           the dead token, and each 401 came back through this function and
           rewrote the login box — clearing whatever error it was showing and
           re-opening a modal the admin was part-way through typing into.
           applyRoleVisibility starts it again on the next sign-in. */
        stopFurniPolling();
        /* Any Are You Sure? still up is answered No and taken down first
           (30 Sept 2026): while it was open everything else on the page was
           inert, the sign-in box included, so the admin could neither see
           nor type into it. Its caller then does nothing, as for any No. */
        if (cancelOpenDialog) cancelOpenDialog();
        // And an Event Entries picture open full size, whose lightbox sits
        // over the sign-in box (30 Sept 2026) — see closeViewer there.
        if (window.AdminEntries && typeof window.AdminEntries.closeViewer === "function") window.AdminEntries.closeViewer();
        /* The stored token is only cleared if it is still the one THIS tab
           was using (3 Oct 2026). Two tabs share it: once the session ran
           out and the admin signed in again in the other one, this tab's
           next 401 wiped the new token from storage — and the other tab's
           side panels, reading it from there, were signed out too. */
        if (readToken() === adminToken) writeToken("");
        adminToken = "";
        currentUsername = "";
        currentUserRole = "admin";
        /* The role's classes come off with the role. Left on, a view-only
           or Albus account's own sign-in box was greyed out — the Unlock
           button matches `body.is-viewer .admin-form-actions button` — and
           the keyboard click-blocker below cancelled its submit, so that
           account could not sign back in at all. applyRoleVisibility puts
           them back for whoever signs in. */
        document.body.classList.remove("is-viewer", "is-albus");
        adminContent.style.display = "none";
        if (adminRailEl) adminRailEl.style.display = "none";
        landingToggleEl.style.display = "none";
        if (launchAtEl) launchAtEl.style.display = "none";
        if (ffLaunchAtEl) ffLaunchAtEl.style.display = "none";
        if (ffToggleEl) ffToggleEl.style.display = "none";
        if (puraCardEl) puraCardEl.style.display = "none";
        if (ratCardEl) ratCardEl.style.display = "none";
        if (hallwayCardEl) hallwayCardEl.style.display = "none";
        if (oneMoreCard) oneMoreCard.style.display = "none";
        if (themeToggleEl) themeToggleEl.style.display = "none";
        if (spotOrderEl) spotOrderEl.style.display = "none";
        /* Passwords out of every field, and the run log out of its tables
           (ffClear) — the next person to sign in on this tab may not be
           this one. The open edits are deliberately KEPT: the point of
           this box over a reload is that the same admin signs back in and
           carries on. If somebody else signs in instead, the login handler
           clears those as well (resetAccountPanels).

           The sign-in box is only emptied when it is not already up: a
           second 401 arriving from a request that was already in flight
           must not wipe what the admin is part-way through typing into it. */
        if (!loginModal.classList.contains("open")) loginForm.reset();
        clearSelfPasswordFields();
        // The Admins form stays as it is under the sign-in box, for signing
        // back in to; the passwords typed into it do not.
        adminsFormEl.querySelectorAll('input[type="password"]').forEach(clearPassword);
        sayPassword("", true);
        ffClear();
        puraClear();
        // A player looked up to be forgotten: personal details, cleared for
        // the same reason as the run log (28 Sept 2026). In the Players tab
        // since 29 Sept 2026 (js/admin-players.js).
        if (window.AdminPlayers) window.AdminPlayers.clearPrivate();
        const wasOpen = loginModal.classList.contains("open");
        loginModal.classList.add("open");
        loginError.textContent = "Session expired — log in again.";
        loginError.style.display = "block";
        // Straight into the username box — but only as the box goes up, so
        // a second 401 does not pull focus out of the password mid-typing.
        const userBox = loginForm.querySelector('input[name="username"]');
        if (!wasOpen && userBox) userBox.focus();
    }

    /* Who was signed in on this tab last, kept through a lockOut (which
       clears currentUsername) and cleared by a log out. It is how the login
       handler tells "the same admin, back after the session ran out" — whose
       open edits are waiting under the sign-in box — from somebody else
       sitting down at it, for whom they are not. */
    let lastSignedInAs = "";

    /* Everything a different account must not inherit from the last one:
       the run log, the Missing Pieces and Guides panels (each reloads as the
       new account the next time it is shown), and any form left open by the
       last person — which the new one would otherwise be able to save under
       their own name. The forms are closed without deleting their uploads:
       those were the other account's, and a view-only successor could not
       delete them anyway, so they are left rather than half-cleaned. */
    /* The lists already drawn from the last account's reads (5 Oct 2026,
       the bug scan): the arrays were emptied, but what they had drawn stayed
       in the DOM until the next account's reads came back — an owner's
       contact messages and bans, unredacted, in front of a viewer who had
       signed in over a lock-out. */
    function clearRenderedLists() {
        [adminsListEl, contactMessagesListEl, bansListEl].forEach(el => { if (el) el.innerHTML = ""; });
        contactMessagesReadAt = 0;
        if (contactMessagesUpdatedEl) contactMessagesUpdatedEl.textContent = "";
        Object.keys(COLLECTIONS).forEach(key => { const l = COLLECTIONS[key].listEl; if (l) l.innerHTML = ""; });
    }

    /* Bumped whenever the account changes (10 Oct 2026, the bug scan): a
       read set off by the last account — the admins list, the messages, the
       bans, the daily games — that lands after a log out or a switch is not
       drawn, nor kept, for whoever is signed in by then. See sameAccount. */
    let accountGen = 0;
    const sameAccount = gen => gen === accountGen && !!adminToken;

    function resetAccountPanels() {
        accountGen++;
        clearRenderedLists();
        clearDaily();
        ffClear();
        puraClear();
        clearActivity();
        refusedUploads.clear();
        furniRescue.clear();
        Object.keys(COLLECTIONS).forEach(key => closeForm(key));
        closeAdminsForm();
        closeContributorsForm();
        // A Maintenance popup message typed and not saved goes too (4 Dec 2026, the bug scan).
        if (maintenanceMessageEl && maintenanceMessageEl.value !== maintenanceMessageSaved) {
            maintenanceMessageEl.value = maintenanceMessageSaved;
            countMaintenanceMessage();
        }
        if (oneMoreDirty()) paintOneMore(JSON.parse(oneMoreSaved));
        resetLaunchFields();
        if (window.AdminDeadEnds) window.AdminDeadEnds.reset();
        if (window.AdminGuides) window.AdminGuides.reset();
        if (window.AdminErrors) window.AdminErrors.reset();
        if (window.AdminPlayers) window.AdminPlayers.reset();
        // The Event Entries panel (js/admin-entries.js, 30 Sept 2026).
        if (window.AdminEntries) window.AdminEntries.reset();
        // Pura Panic's Scores to look at (js/admin-pura-flags.js, 3 Nov 2026).
        if (window.AdminPuraFlags) window.AdminPuraFlags.reset();
        if (window.AdminWhatsNew) window.AdminWhatsNew.reset();
        if (window.AdminDailyPosts) window.AdminDailyPosts.reset();
        // The Notifications panel (js/admin-notifications.js, 5 Oct 2026).
        if (window.AdminNotifications) window.AdminNotifications.reset();
        // The Bans tab's Add a ban and open Change forms (29 Sept 2026).
        resetBanForms();
        // The Recolour editor's palette and preview (1 Oct 2026) — the same
        // inheritance, after a lock-out with somebody else signing in.
        if (typeof AdminRecolour !== "undefined" && AdminRecolour && typeof AdminRecolour.reset === "function") AdminRecolour.reset();
        // The Atlas editor's unsaved moves and typing (27 Oct 2026, the bug
        // scan): its forms carry typing across a reload, so they carried it
        // across to the next account too.
        if (window.AdminWizard && typeof window.AdminWizard.reset === "function") window.AdminWizard.reset();
        /* And an unsaved spotlight order (30 Oct 2026, the bug scan): kept
           through a lock-out, it was handed to whoever signed in next, with
           Save lit for an order they never made. */
        spotOrderDraft = null;
        sayOrderStatus("");
        // And a custom spotlight's open form and its list (29 Nov 2026), the same way.
        resetCustomSpots(true);
        // And the skins' unsaved dates, the same way (js/admin-skin.js).
        if (window.AdminSkin && typeof window.AdminSkin.reset === "function") window.AdminSkin.reset();
        // And the homepage menu's unsaved layout (js/admin-menu.js, 30 Oct 2026).
        if (window.AdminMenu && typeof window.AdminMenu.reset === "function") window.AdminMenu.reset();
        // And the Christmas messages' and the Year in Review's (js/admin-festive.js, 19 Dec 2026).
        if (window.AdminFestive) window.AdminFestive.reset();
        // And an Origins News draft left open (js/admin-origins.js, 16 Dec 2026 scan).
        if (window.AdminEcshopReset) window.AdminEcshopReset();
        if (window.AdminOrigins && typeof window.AdminOrigins.reset === "function") window.AdminOrigins.reset();
    }

    /* The panels that live in files of their own (js/admin-guides.js,
       js/admin-dead-ends.js) hand a 401 back here, so an expired session
       gets the same sign-in box — over the page, with the edit still in it
       underneath — rather than a "reload" button that threw the edit away.
       Recolour already had this, passed to it in showPanel. */
    window.AdminLockOut = () => lockOut();

    /* The Errors panel (js/admin-errors.js, 28 Sept 2026) needs two more
       things from here: who is signed in — its Resolve and Ignore are for
       admins and owners, its Delete for the owner alone, and body.is-viewer
       only says the first — and the page's own Yes/No dialog, rather than
       the browser's confirm(), for its deletes. Read-only; neither lets the
       panel change anything here. */
    window.AdminRole = () => currentUserRole;
    // And their name (2 Nov 2026): a new article's preview byline (js/admin-articles.js).
    window.AdminUsername = () => currentUsername;
    window.AdminConfirm = (message, opts) => showConfirmDialog(message, opts);
    /* And the rest of the page's own boxes (30 Sept 2026), so the panels in
       files of their own (guides, Missing Pieces, Recolour, the Wizard) stop
       using the browser's alert() and prompt(): AdminAlert(markup, title)
       is the one-button box, AdminPrompt(markup, opts) the one with a text
       box, resolving the text or null. AdminBanIp(ip, opts) is a message's
       Ban IP — level, length and reason — for a Missing Pieces lead, and
       resolves true once the ban is saved. */
    window.AdminAlert = (message, title) => showInfoDialog(message, title || "Something Went Wrong");
    window.AdminPrompt = (message, opts) => showPromptDialog(message, opts);
    window.AdminBanIp = (ip, opts) => banIp(ip, opts);
    /* And the other half (30 Sept 2026): a lead's button said Ban IP even
       for an address already banned. AdminIsBanned(ip) is the very check a
       contact message's button uses, and AdminUnbanIp(ip) its Unban IP,
       resolving true once the bans are lifted. "mazerats:bans-changed" is
       sent whenever the ban list is re-read, so the label can follow. */
    window.AdminIsBanned = ip => isBanned(ip);
    window.AdminUnbanIp = ip => unbanIp(ip);
    /* And the session itself (3 Oct 2026). The panels in files of their own
       read the token out of localStorage on every request, so they followed
       whatever another tab last stored rather than this tab's own session —
       and, with storage blocked, sent nothing at all. AdminToken() is the
       token this tab is actually using; they ask for it here instead. */
    window.AdminToken = () => adminToken;

    /* Another tab signing in, out, or changing its password (3 Oct 2026).
       This tab only read the stored token at load, so two tabs drifted
       apart: one would sit on an expired token while the other held a good
       one. A new token is checked with the server first and taken over only
       if it is the same account (and role) this tab is signed in as — or, on
       a tab showing the sign-in box, the account last signed in here; a
       different account in another tab leaves this one's session as it is.
       This tab's own token being taken out of storage is the other tab
       having been signed out of this same session, and this tab follows. */
    let storageCheck = 0;
    window.addEventListener("storage", e => {
        if (e.key !== TOKEN_KEY || loggingOut) return;
        const next = e.newValue || "";
        if (next === adminToken) return;
        const check = ++storageCheck;
        if (!next) {
            if (!adminToken || e.oldValue !== adminToken) return;
            adoptedToken = "";
            lockOut();
            loginError.textContent = "Signed out in another tab — log in again.";
            return;
        }
        Api.verifySession(next).then(result => {
            if (check !== storageCheck || loggingOut || !result) return;
            if (readToken() !== next || adminToken === next) return;
            const role = result.role || "admin";
            if (adminToken) {
                if (result.username !== currentUsername || role !== currentUserRole) return;
                adminToken = next;
                adoptedToken = next;
                adoptedAt = Date.now();
                return;
            }
            if (lastSignedInAs && result.username !== lastSignedInAs) return;
            adminToken = next;
            adoptedToken = next;
            adoptedAt = Date.now();
            currentUsername = result.username;
            currentUserRole = role;
            lastSignedInAs = result.username;
            loginForm.reset();
            loginError.style.display = "none";
            enterAdmin().catch(err => showLoadBanner("Something went wrong opening the panel: " +
                ((err && err.message) || "unknown error") + ". Reload the page to try again."));
        }, () => { /* unreachable server: nothing is changed on a guess */ });
    });

    /* Logging out used to close every form on the spot: unsaved work gone
       without a question, and every picture uploaded during the edit left
       in storage for good, because closeForm only forgets the list of them.
       Now it asks first, as Cancel does, refuses while a save is still in
       flight (see refuseWhileSaving), and discards the uploads properly —
       awaited, because the discard's deletes need the token this is about
       to throw away. */
    let loggingOut = false;

    /* While the discards below are out (a full read of the archive, then
       the deletes), the page is held still: the button says so, and every
       click, key and submit is swallowed before it reaches anything. It
       used to stay live — so a + Add Maze pressed in those seconds opened a
       fresh form, the admin typed into it, and the log out then closed it
       without a word when the awaits came back. body.is-logging-out is
       there for the stylesheet to dim the page by. */
    function setLoggingOut(on) {
        loggingOut = on;
        if (logoutBtn) {
            logoutBtn.disabled = on;
            logoutBtn.textContent = on ? "Logging out…" : "Log out";
        }
        document.body.classList.toggle("is-logging-out", on);
        if (on) document.body.setAttribute("aria-busy", "true");
        else document.body.removeAttribute("aria-busy");
        document.body.style.cursor = on ? "progress" : "";
    }
    ["click", "dblclick", "auxclick", "keydown", "beforeinput", "submit", "paste", "drop", "dragstart"].forEach(type => {
        document.addEventListener(type, e => {
            if (!loggingOut) return;
            e.preventDefault();
            e.stopPropagation();
        }, true);
    });

    async function doLogout() {
        if (loggingOut) return;
        const keys = Object.keys(COLLECTIONS);
        /* The Guides editor lives in js/admin-guides.js and has its own
           unsaved-changes check, which logging out never asked: a guide
           half-written was simply lost. It is asked here beside the maze
           and event forms (window.AdminGuides). */
        const guides = window.AdminGuides || null;
        const refused = () => keys.some(refuseWhileSaving) || !!(guides && guides.refuseWhileSaving());
        /* The contributor form too, and a Missing Pieces record editor
           (30 Sept 2026) — see isContributorFormDirty and isEditorDirty in
           js/admin-dead-ends.js. */
        const deadEnds = window.AdminDeadEnds && typeof window.AdminDeadEnds.isDirty === "function" ? window.AdminDeadEnds : null;
        // And a half-written What's New post (4 Oct 2026; js/admin-whats-new.js).
        const whatsNew = window.AdminWhatsNew || null;
        const dirty = () => keys.some(isFormDirty) || isContributorFormDirty() ||
            !!(deadEnds && deadEnds.isDirty()) || !!(guides && guides.isDirty()) ||
            !!(whatsNew && whatsNew.isDirty());
        const saving = () => keys.some(key => COLLECTIONS[key].formEl._saving) || !!(guides && guides.isSaving());
        /* A Recolour palette with unsaved edits (30 Sept 2026) is asked
           about too — its own beforeunload guards a reload, and a log out
           dropped the lot without a word. Asked once and not in the loop's
           dirty(): nothing here closes the palette editor, so its flag
           would still be up after the awaits and the loop would never end. */
        const recolour = typeof AdminRecolour !== "undefined" && AdminRecolour && AdminRecolour.state ? AdminRecolour : null;
        let paletteAsked = false;
        const paletteDirty = () => !paletteAsked && !!(recolour && recolour.state.dirty);
        /* And a half-written notification (26 Oct 2026; js/admin-
           notifications.js), asked the same once-only way: its draft is
           only emptied by resetAccountPanels, after the loop. */
        const notices = window.AdminNotifications && typeof window.AdminNotifications.isDirty === "function" ? window.AdminNotifications : null;
        const noticeDirty = () => !paletteAsked && !!(notices && notices.isDirty());
        /* And the Atlas editor's unsaved moves and typing (27 Oct 2026, the
           bug scan; isDirty in js/admin-wizard.js), the same once-only way:
           nothing in the loop closes its forms either, and resetAccountPanels
           empties them after it. */
        const wizard = window.AdminWizard && typeof window.AdminWizard.isDirty === "function" ? window.AdminWizard : null;
        const wizardDirty = () => !paletteAsked && !!(wizard && wizard.isDirty());
        /* And a moved spotlight order not yet saved, and the skins' dates
           (30 Oct 2026, the bug scan; js/admin-skin.js), the same once-only
           way: resetAccountPanels drops both after the loop. */
        const skins = window.AdminSkin && typeof window.AdminSkin.isDirty === "function" ? window.AdminSkin : null;
        const menuCard = window.AdminMenu && typeof window.AdminMenu.isDirty === "function" ? window.AdminMenu : null;
        /* And a half-typed ban, or a player's edit not saved: resetAccountPanels empties those too. */
        const players = window.AdminPlayers && typeof window.AdminPlayers.isDirty === "function" ? window.AdminPlayers : null;
        const settingsDirty = () => !paletteAsked && (spotOrderChanged() || customSpotDirty() || !!(skins && skins.isDirty()) || !!(menuCard && menuCard.isDirty()) || !!(window.AdminFestive && window.AdminFestive.isDirty())
            || bansDirty() || !!(players && players.isDirty()) || maintenanceMessageDirty() || oneMoreDirty() || launchDirty()
            // And an Origins draft, and an event's entry times and results (22 Dec 2026, the bug scan).
            || !!(window.AdminOrigins && window.AdminOrigins.isDirty()) || !!(window.AdminEntries && window.AdminEntries.isDirty())
            // And pictures still going up in Image Hosting.
            || !!(window.AdminHosting && window.AdminHosting.isBusy()));
        let loggedOut = false;
        try {
            /* Round again if, once the awaits are back, something is open
               and changed after all. Nothing should be — the page is held
               still meanwhile — but closing a form is the one thing here
               that loses work, so the question is asked again rather than
               assumed, with the page released for the dialog. Declining it
               leaves this admin signed in: nothing has been dropped yet. */
            for (;;) {
                if (refused()) return;
                if (dirty() || paletteDirty() || noticeDirty() || wizardDirty() || settingsDirty()) {
                    const ok = await showConfirmDialog("Log out and discard your unsaved changes? Anything you have added or edited since opening it will be lost.", { danger: true });
                    if (!ok) return;
                    paletteAsked = true;
                    if (refused()) return;
                }
                setLoggingOut(true);
                // Each discard takes its list off the form synchronously; the
                // forms are then closed BEFORE the awaits, or the check inside
                // would find the pictures still in use by the very form being
                // thrown away and spare every one of them.
                const discards = keys.map(key => discardFormUploads(key));
                keys.forEach(key => closeForm(key));
                // Closed here, not only below: left open, dirty() would
                // still be true after the awaits and this would go round
                // for ever. It has no uploads to discard.
                closeContributorsForm();
                if (deadEnds) deadEnds.dropEditor();
                // Its deletes go out at once, with the token still valid.
                if (guides) guides.close();
                if (whatsNew) whatsNew.close();
                // A refused save's parked pictures, and its rescued furni.
                discards.push(forgetRefusedEdits());
                await Promise.all(discards);
                if (!dirty() && !saving()) break;
                setLoggingOut(false);
            }
            loggedOut = true;
        } finally {
            if (!loggedOut) setLoggingOut(false);
        }
        stopFurniPolling();
        /* And the session ended on the server (3 Nov 2026, the bug scan): a
           token copied before Log out stopped working only when it ran out,
           48 hours on. Not waited for: the page is signed out either way. */
        if (adminToken) Api.endSession(adminToken).catch(() => {});
        // Only this tab's own session (3 Oct 2026): a newer one signed in
        // from another tab, which this tab never used, is left alone — see
        // the same check in lockOut.
        if (readToken() === adminToken) writeToken("");
        adminToken = "";
        adoptedToken = "";
        currentUsername = "";
        currentUserRole = "admin";
        workingRooms = [];
        workingEvents = [];
        archiveLoadedOk = false;
        workingAdmins = [];
        workingContributors = [];
        workingContactMessages = [];
        Object.keys(COLLECTIONS).forEach(key => closeForm(key));
        closeAdminsForm();
        closeContributorsForm();
        adminContent.style.display = "none";
        if (adminRailEl) adminRailEl.style.display = "none";
        landingToggleEl.style.display = "none";
        if (launchAtEl) launchAtEl.style.display = "none";
        if (ffLaunchAtEl) ffLaunchAtEl.style.display = "none";
        if (ffToggleEl) ffToggleEl.style.display = "none";
        if (puraCardEl) puraCardEl.style.display = "none";
        if (ratCardEl) ratCardEl.style.display = "none";
        if (hallwayCardEl) hallwayCardEl.style.display = "none";
        if (oneMoreCard) oneMoreCard.style.display = "none";
        if (themeToggleEl) themeToggleEl.style.display = "none";
        if (spotOrderEl) spotOrderEl.style.display = "none";
        spotOrderDraft = null;
        resetCustomSpots(true);
        // The role's classes too — see lockOut for what they did to the
        // sign-in box of a view-only account.
        document.body.classList.remove("is-viewer", "is-albus");
        // Nothing of this account's is left for the next one: the run log,
        // and the panels in their own files (both reload when next shown,
        // as whoever is signed in by then).
        lastSignedInAs = "";
        /* Everything an account switch clears, cleared here too (5 Oct
           2026, the bug scan): this kept its own shorter list, which left
           the Bans tab's half-filled forms and the Notifications draft for
           whoever signed in next. The palette editor, asked about above
           (1 Oct 2026), is in it. */
        resetAccountPanels();
        workingBans = [];
        clearRenderedLists();
        loginModal.classList.add("open");
        loginError.style.display = "none";
        loginForm.reset();
        // Not in a form, so the reset above does not reach them.
        clearSelfPasswordFields();
        sayPassword("", true);
        setLoggingOut(false);
    }

    /* ---------- activity log (owner only) ----------

       Admin accounts only: sign-ins, sessions and changes. The server refuses
       a non-owner outright (see netlify/functions/admin-activity.js), so this
       is presentation; the tab is hidden for anyone else by
       applyRoleVisibility rather than showing a panel that would only 403. */
    const activityNavBtn = document.getElementById("activity-nav-btn");
    const activitySummaryEl = document.getElementById("activity-summary");
    const activitySessionsEl = document.getElementById("activity-sessions");
    const activityEventsEl = document.getElementById("activity-events");
    const activityRefreshBtn = document.getElementById("activity-refresh-btn");
    const activityRangeEl = document.getElementById("activity-range");

    /* UTC, and labelled so (1 Oct 2026). Activity was the one panel giving
       the reader's own local time with no zone beside it, while Errors,
       Players, Bans and Entries all say UTC — so two admins in different
       zones read the same row as two different times. The local time is
       on hover, as it is in those panels (formatWhenLocal, for title=). */
    function formatWhen(iso) {
        const d = new Date(iso);
        if (isNaN(d)) return "—";
        return d.toLocaleString("en-GB", {
            timeZone: "UTC", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false
        }).replace(",", "") + " UTC";
    }
    function formatWhenLocal(iso) {
        const d = new Date(iso);
        if (isNaN(d)) return "";
        return d.toLocaleString("en-GB", {
            day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false, timeZoneName: "short"
        }) + " (your time)";
    }

    // Reads as a duration rather than a number of seconds — "under a minute"
    // is the honest answer for most single-action sessions.
    function formatDuration(seconds) {
        if (!seconds || seconds < 60) return "under a minute";
        const m = Math.round(seconds / 60);
        if (m < 60) return m + " min";
        const h = Math.floor(m / 60);
        return h + "h " + (m % 60) + "m";
    }

    // The browser family is the useful part of a user-agent string; the rest
    // is noise, and storing more of it than this would be a fingerprint.
    function browserOf(agent) {
        if (!agent) return "";
        if (/Edg\//.test(agent)) return "Edge";
        if (/OPR\//.test(agent)) return "Opera";
        if (/Firefox\//.test(agent)) return "Firefox";
        if (/Chrome\//.test(agent)) return "Chrome";
        if (/Safari\//.test(agent)) return "Safari";
        return "other";
    }

    const ACTIVITY_LABELS = {
        "login": "Signed in",
        "login-failed": "Failed sign-in",
        "session": "Opened the admin",
        "logout": "Logged out",
        "write": "Changed something",
    };

    // A bar per row, sized against the biggest count, so the shape of the
    // list is readable at a glance without a charting library.
    function activityBars(rows, empty) {
        if (!rows || !rows.length) return '<p class="admin-empty">' + empty + '</p>';
        const max = Math.max.apply(null, rows.map(r => r.n)) || 1;
        return rows.map(r => '' +
            '<div class="admin-visitor-row">' +
                '<span class="admin-visitor-label">' + escapeHtml(r.label || r.name || r.day || "—") + '</span>' +
                '<span class="admin-visitor-bar"><i style="width:' + Math.round((r.n / max) * 100) + '%"></i></span>' +
                '<span class="admin-visitor-count">' + r.n + '</span>' +
            '</div>').join("");
    }

    let activityRangeLabel = "";

    /* ---------- ACTIVITY: what visitors do (rebuilt 7 Oct 2026) ----------

       The owner's brief: "a full overhaul… intuitive UI, good readability of
       the stats, and plenty of stats" — starting from "do we track how many
       people opened Pura Panic? 'Opened but didn't play' stats". Four tabs
       over one read (netlify/functions/admin-activity.js, whose visitor half
       is worked out in _visitor-stats.js):

         Overview   headline tiles (each against the window just before),
                    visits and interactions per day, when people come (a
                    weekday × hour map), how deep and how long visits go,
                    which pages
         Features   how many visits used each feature, the menu, and the
                    most opened mazes, events, furni, guides, boards…
         Games      Pura Panic's funnel (opened → played → finished, and
                    the visits that opened it and went no further), who
                    played and how far; the daily games game by game; what
                    a visit does after opening a maze
         Admins     the admin accounts' sign-ins and changes, as before,
                    with the failed sign-ins summarised

       One colour for magnitude (the Warren's amber, light to dark), text in
       the parchment inks, every bar and cell with its exact figure on hover
       and the headline numbers written out, never colour alone. */
    const actPaneEls = {
        overview: document.getElementById("act-overview"),
        features: document.getElementById("act-features"),
        games: document.getElementById("act-games")
        // The Hallway has its own section since 30 Nov 2026 (THE HALLWAY, below).
    };
    const actFailedEl = document.getElementById("activity-failed");
    const ACT_TAB_KEY = "mazerats_admin_activity_tab";

    // The tabs: remembered on this browser, as the Warren's panels are.
    function showActTab(name) {
        document.querySelectorAll("[data-act-tab]").forEach(b => {
            const on = b.dataset.actTab === name;
            b.classList.toggle("active", on);
            b.setAttribute("aria-selected", String(on));
        });
        document.querySelectorAll("[data-act-pane]").forEach(p => { p.hidden = p.dataset.actPane !== name; });
        try { localStorage.setItem(ACT_TAB_KEY, name); } catch (e) { /* this visit only */ }
    }
    document.querySelectorAll("[data-act-tab]").forEach(b => b.addEventListener("click", () => showActTab(b.dataset.actTab)));
    (function () {
        let saved = null;
        try { saved = localStorage.getItem(ACT_TAB_KEY); } catch (e) { /* none */ }
        if (saved && document.querySelector(`[data-act-tab="${saved}"]`)) showActTab(saved);
    })();

    // Friendly names for what js/track.js records (netlify/functions/track.js, EVENT_NAMES).
    const FEATURE_NAMES = {
        "page": "Viewed a page",
        "hallway_key_found": "Hallway: found the lift key", "hallway_gallery_enter": "Hallway: went into the Events Gallery", "hallway_gallery_placard": "Hallway: opened an event from a gallery placard", "hallway_lost_found": "Hallway: found the lost thing", "hallway_lost_handed": "Hallway: handed it in", "hallway_lost_missed": "Hallway: ran out of time", "hallway_lost_start": "Hallway: took on a lost thing", "hallway_lost_swap": "Hallway: asked for a different one", "hallway_lost_clue": "Hallway: asked Vincent for a clue", "hallway_arcade_ff": "Hallway: arcade, Fallin' Furni", "hallway_arcade_pura": "Hallway: arcade, Pura Panic", "hallway_arcade_guess": "Hallway: arcade, Guess the Maze", "hallway_arcade_odd": "Hallway: arcade, Odd One Out", "hallway_arcade_scout": "Hallway: arcade, Scout's Trail", "hallway_arcade_quiz": "Hallway: arcade, Quiz Night", "hallway_arrow": "Hallway: went through an arrow tile", "hallway_scrap": "Hallway: read a scrap", "hallway_clue": "Hallway: solved a clue", "hallway_hunt_done": "Hallway: finished a hunt",
        "search": "Searched the archive",
        "tab": "Switched archive tab",
        "whats-new": "Opened What's New",
        "timeline": "Opened the Timeline",
        "maze-open": "Opened a maze",
        "event-open": "Opened an event",
        "photo-open": "Enlarged a photo",
        "furni-open": "Opened a furni",
        "furni-browse": "Browsed the furni",
        "furni-also-list": "Followed 'also in'",
        "walked-toggle": "Marked a maze completed",
        "saved-toggle": "Saved a maze for later",
        "fav-toggle": "Favourited a maze",
        "share-copy": "Copied a share link",
        "pets-share": "Copied a pet's link (Habbo Pets)",
        "pets-save": "Saved a pet's picture (Habbo Pets)",
        "daily-open": "Opened a daily game",
        "daily-finish": "Finished a daily game",
        "daily-share": "Shared a daily result",
        "menu": "Used the menu",
        "guide-open": "Opened a guide",
        "article-open": "Opened an article",
        "boards-open": "Opened the Leaderboards",
        "console-open": "Opened the Console",
        "profile-open": "Opened a profile",
        "glyphs-open": "Opened Alt Codes",
        "pura-open": "Opened Pura Panic",
        "pura-play": "Started a Pura Panic game",
        "pura-continue": "Continued a Pura Panic game",
        "pura-finish": "Finished a Pura Panic game",
        "pura-submit": "Submit score (leave prompt)",
        "pura-board": "Pura Panic leaderboard",
        "pura-name": "Chose a Pura Panic name",
        "pura-lights": "Pura Panic lights",
        "bat-start": "Found the bat game",
        "hallway-open": "Opened the Hallway",
        "bat-end": "Ended a bat game",
        "bat-share": "Copied or saved the bat game's card",
        // The game windows opening (26 Oct 2026; js/home.js countOpen, js/rat-race.js).
        "ff-open": "Opened Fallin' Furni",
        "scout-open": "Opened Scout's Trail",
        "advent-open": "Pressed Advent",
        "advent-door": "Opened an advent door",
        // The archive's opening view (30 Oct 2026; js/home.js renderOpening).
        "opening": "Used the opening view",
        // The bulb in the archive window (30 Oct 2026).
        "dark": "Switched dark mode",
        // The homepage's Style tab (20 Nov 2026; js/style-tab.js).
        "style": "Picked a style",
        // A landing page spotlight pressed (29 Nov 2026; js/welcome.js spotlightSlide).
        "spotlight_open": "Pressed a spotlight (landing page or homepage)"
    };
    const PAGE_NAMES = {
        home: "The archive", welcome: "Landing page", wizard: "Atlas", legal: "Privacy & terms",
        notfound: "Page not found", fallinfurni: "Fallin' Furni", habbopets: "Habbo Pets", admin: "The Warren"
    };
    const LABEL_NAMES = {
        "pura-play": { "signed-in": "Signed in", "habbo": "As their Habbo", "guest-rat": "As a Guest Rat", "unnamed": "Not named" },
        "pura-name": { "habbo": "Proved their Habbo", "guest-rat": "Play as a guest" },
        "pura-lights": { "off": "Turned the lights off", "on": "Turned them back on" },
        "profile-open": { "self": "Their own", "other": "Somebody else's" },
        "daily-open": { odd: "Odd One Out", guess: "Guess the Maze" },
        "boards-open": { all: "All dailies", guess: "Guess the Maze", odd: "Odd One Out", ff: "Fallin' Furni", pura: "Pura Panic" },
        "ff-open": { menu: "From the menu", link: "From a link", route: "At /fallinfurni", boards: "From the leaderboards", opening: "From the opening view", other: "Other" },
        "opening": {
            title: "The window's title (back to it)", surprise: "Surprise me", spotlight: "A spotlight", now: "On now", added: "Recently added",
            guess: "Guess the Maze", odd: "Odd One Out", ff: "Fallin' Furni", pura: "Pura Panic", boards: "Leaderboards",
            events: "All events", whatsnew: "What's New", refresh: "Refresh featured", open: "Open mazes", archived: "Archived",
            collab: "Collabs", timeline: "Timeline", furni: "Furni", missing: "Missing Pieces"
        },
        "dark": { on: "Turned it on", off: "Turned it off" },
        "style": { classic: "Classic", gta: "Vice City", halloween: "Halloween", xmas: "Christmas" },
        "spotlight_open": { event: "An event", article: "An article", custom: "A custom spotlight" },
        // The bat game's score, as the band js/skin-halloween.js sends (never the score itself).
        "bat-end": { "0-99": "Under 100", "100-499": "100–499", "500-999": "500–999", "1000-2499": "1,000–2,499", "2500+": "2,500 or more" },
        // Whether the Advent button found them signed in (js/skin-xmas-advent.js).
        "advent-open": { "signed-in": "Signed in: the calendar opened", "signed-out": "Signed out: asked to sign in" },
        // Each door by its number.
        "advent-door": Object.fromEntries(Array.from({ length: 24 }, (_, i) => [String(i + 1), "Door " + (i + 1)]))
    };
    const ACT_DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
    const actNum = n => Number(n || 0).toLocaleString("en-GB");
    const actPct = (n, of) => (of ? Math.round((n / of) * 100) : 0);
    const actPlural = (n, one, many) => actNum(n) + " " + (n === 1 ? one : many);
    const actDay = d => new Date(d + "T00:00:00Z").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

    function actWait(secs) {
        if (!secs) return "—";
        if (secs < 60) return Math.round(secs) + "s";
        const m = Math.round(secs / 60);
        return m < 60 ? m + " min" : Math.floor(m / 60) + "h " + (m % 60) + "m";
    }

    // Up or down against the window before (prevWords says which), in words as well as an arrow.
    function actDelta(now, before, prevWords) {
        if (before === null || before === undefined) return "";
        if (!before && !now) return '<span class="act-delta">no change</span>';
        if (!before) return '<span class="act-delta is-up" title="Nothing in ' + escapeHtml(prevWords) + '">▲ new</span>';
        const p = Math.round(((now - before) / before) * 100);
        const cls = p > 0 ? "is-up" : p < 0 ? "is-down" : "";
        return '<span class="act-delta ' + cls + '" title="' + actNum(before) + ' in ' + escapeHtml(prevWords) + '">' +
            (p > 0 ? "▲ " : p < 0 ? "▼ " : "") + Math.abs(p) + "% vs before</span>";
    }

    function actTile(label, value, sub, extra, warn) {
        return '<div class="act-tile' + (warn ? " is-warn" : "") + '">' +
            '<span class="act-tile-label">' + escapeHtml(label) + '</span>' +
            '<strong class="act-tile-value">' + value + '</strong>' +
            (sub ? '<span class="act-tile-sub">' + sub + '</span>' : "") +
            (extra || "") +
        '</div>';
    }

    function actCard(title, body, wide) {
        return '<div class="act-card' + (wide ? " is-wide" : "") + '"><h4 class="admin-visitor-head">' + escapeHtml(title) + '</h4>' + body + '</div>';
    }

    /* Part-days (1 Dec 2026, the owner's): the last column is today so far,
       and the first starts part-way through its day when the range began at
       a time rather than at midnight (Past 24 hours / 7 / 30 days). Said on
       hover and drawn hatched (.is-part), so the ends don't read as a drop.
       Returns the words, or "" for a whole day. */
    function actPartOf(days, i, since) {
        const words = [];
        if (i === 0 && since) {
            const s = new Date(since);
            if (!isNaN(s) && s.toISOString().slice(0, 10) === days[0].day && (s.getUTCHours() || s.getUTCMinutes() || s.getUTCSeconds()))
                words.push("from " + String(s.getUTCHours()).padStart(2, "0") + ":" + String(s.getUTCMinutes()).padStart(2, "0") + " UTC");
        }
        if (i === days.length - 1 && days[i].day === new Date().toISOString().slice(0, 10)) words.push("so far today");
        return words.join(", ");
    }

    // Columns over days, one series, the figure on hover and the axis below.
    function actColumns(days, key, unit, since) {
        if (!days.length || !days.some(d => d[key])) return '<p class="admin-empty">Nothing yet.</p>';
        const max = Math.max(...days.map(d => d[key])) || 1;
        const cols = days.map((d, i) => {
            const part = actPartOf(days, i, since);
            return '<i class="act-col' + (part ? " is-part" : "") + '" style="height:' + Math.max(d[key] ? 3 : 0, Math.round((d[key] / max) * 100)) + '%" title="' +
                escapeHtml(actDay(d.day) + (part ? " (" + part + ")" : "") + ": " + actPlural(d[key], unit[0], unit[1])) + '"></i>';
        }).join("");
        const total = days.reduce((n, d) => n + d[key], 0);
        return '<div class="act-cols" role="img" aria-label="' + escapeHtml(actPlural(total, unit[0], unit[1]) + " over " + days.length + " days, at most " + actNum(max) + " in a day") + '">' + cols + '</div>' +
            '<div class="act-axis"><span>' + escapeHtml(actDay(days[0].day)) + '</span><span>busiest ' + actNum(max) + '</span><span>' + escapeHtml(actDay(days[days.length - 1].day)) + '</span></div>';
    }

    // Weekday × hour, darker for busier: one hue, the count on hover.
    function actHeatmap(cells) {
        if (!cells.length) return { html: '<p class="admin-empty">Nothing yet.</p>', note: "" };
        const at = new Map(cells.map(c => [c.w + ":" + c.h, c.n]));
        const max = Math.max(...cells.map(c => c.n)) || 1;
        let rows = "";
        for (let w = 1; w <= 7; w++) {
            let row = '<span class="act-heat-day">' + ACT_DAYS[w - 1] + '</span>';
            for (let h = 0; h < 24; h++) {
                const n = at.get(w + ":" + h) || 0;
                const a = n ? 0.15 + 0.85 * (n / max) : 0;
                row += '<i class="act-heat-cell" title="' + ACT_DAYS[w - 1] + " " + String(h).padStart(2, "0") + ":00–" + String((h + 1) % 24).padStart(2, "0") + ':00 UTC: ' + actPlural(n, "interaction", "interactions") +
                    '"><b style="opacity:' + a.toFixed(2) + '"></b></i>';
            }
            rows += '<div class="act-heat-row">' + row + '</div>';
        }
        const hours = '<div class="act-heat-row act-heat-hours"><span class="act-heat-day"></span>' +
            Array.from({ length: 24 }, (_, h) => '<span>' + (h % 6 === 0 ? String(h).padStart(2, "0") : "") + '</span>').join("") + '</div>';
        // The busiest day and hour, said in words.
        const byDay = [0, 0, 0, 0, 0, 0, 0], byHour = new Array(24).fill(0);
        cells.forEach(c => { byDay[c.w - 1] += c.n; byHour[c.h] += c.n; });
        const bd = byDay.indexOf(Math.max(...byDay)), bh = byHour.indexOf(Math.max(...byHour));
        const note = "Busiest on " + ["Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays", "Sundays"][bd] +
            ", and at " + String(bh).padStart(2, "0") + ":00–" + String((bh + 1) % 24).padStart(2, "0") + ":00 UTC.";
        return { html: '<div class="act-heat">' + rows + hours + '</div>', note };
    }

    // A list of bars with the figure written out; `of` adds a share of it.
    /* Rows that are all nought are empty too (10 Oct 2026): the depth and
       length cards always send their six bands, and an empty range drew
       six "0 0%" bars instead of the sentence. */
    function actBars(rows, empty, of) {
        if (!rows || !rows.some(r => r.n)) return '<p class="admin-empty">' + escapeHtml(empty) + '</p>';
        const max = Math.max(...rows.map(r => r.n)) || 1;
        return rows.map(r => '' +
            '<div class="admin-visitor-row" title="' + escapeHtml(r.label + ": " + (r.tip || actNum(r.n))) + '">' +
                '<span class="admin-visitor-label">' + escapeHtml(r.label) + '</span>' +
                '<span class="admin-visitor-bar"><i style="width:' + Math.round((r.n / max) * 100) + '%"></i></span>' +
                '<span class="admin-visitor-count">' + actNum(r.n) + (of ? ' <span class="act-share">' + actPct(r.n, of) + '%</span>' : "") + '</span>' +
            '</div>').join("");
    }

    // A funnel: each step against the first, and what share went on from the step before.
    /* Each funnel says its own empty sentence (10 Oct 2026): "Nobody has
       started yet" read oddly under the mazes. */
    function actFunnel(steps, empty) {
        const first = steps[0].n || 0;
        if (!first) return '<p class="admin-empty">' + escapeHtml(empty || "Nobody has started yet in this range.") + '</p>';
        return '<div class="act-funnel">' + steps.map((s, i) => {
            const on = i ? actPct(s.n, steps[i - 1].n) : 100;
            return '<div class="act-step" title="' + escapeHtml(s.label + ": " + actPlural(s.n, "visit", "visits") + (i ? ", " + on + "% of the step before" : "")) + '">' +
                '<span class="act-step-label">' + escapeHtml(s.label) + '</span>' +
                '<span class="act-step-bar"><i style="width:' + Math.max(s.n ? 2 : 0, actPct(s.n, first)) + '%"></i></span>' +
                '<span class="act-step-n">' + actNum(s.n) + '</span>' +
                '<span class="act-step-pct">' + (i ? on + "% went on" : "") + '</span>' +
            '</div>';
        }).join("") + '</div>';
    }

    // Ordered by what is shown (visits), most first.
    const actLabels = (v, name, map, limit) => ((v.labels && v.labels[name]) || []).slice().sort((a, b) => b.visits - a.visits || b.events - a.events).slice(0, limit || 10)
        .map(r => ({ label: (map && map[r.label]) || r.label, n: r.visits, tip: actPlural(r.visits, "visit", "visits") + ", " + actPlural(r.events, "time", "times") }));

    function renderVisitors(v, range, since) {
        Object.values(actPaneEls).forEach(el => { if (el) el.innerHTML = ""; });
        if (!v) return;
        if (v.error) { actPaneEls.overview.innerHTML = '<p class="admin-empty">' + escapeHtml(v.error) + '</p>'; return; }
        const t = v.totals, p = v.previous, f = v.funnels;
        /* What the arrows compare with, said on hover (1 Dec 2026, the
           owner's): Today and This week are put against the same span a day /
           a week earlier, every other range against the time just before. */
        const utcAt = (iso, withDay) => { const d = new Date(iso); return (withDay ? ACT_DAYS[(d.getUTCDay() + 6) % 7] + " " : "") + String(d.getUTCHours()).padStart(2, "0") + ":" + String(d.getUTCMinutes()).padStart(2, "0"); };
        const prevWords = p && p.from && p.until && range === "today" ? "the same hours yesterday (" + utcAt(p.from) + "–" + utcAt(p.until) + " UTC)"
            : p && p.from && p.until && range === "week" ? "the same part of last week (" + utcAt(p.from, true) + " – " + utcAt(p.until, true) + " UTC)"
            : "the same length of time just before";

        /* ---- Overview */
        const heat = actHeatmap(v.heat);
        actPaneEls.overview.innerHTML =
            '<div class="act-tiles">' +
                actTile("Visits", actNum(t.visits), escapeHtml(activityRangeLabel), actDelta(t.visits, p && p.visits, prevWords)) +
                actTile("Interactions", actNum(t.events), "clicks and views", actDelta(t.events, p && p.events, prevWords)) +
                actTile("Per visit", t.perVisit, "things done, on average") +
                actTile("Typical visit", actWait(t.engagedMedianSecs), "of those doing more than one thing") +
                actTile("One-click visits", actPct(t.oneThing, t.visits) + "%", actNum(t.oneThing) + " looked at one page and left") +
                actTile("Right now", actNum(v.liveNow), "visits active in the last 15 min") +
            '</div>' +
            '<div class="act-grid">' +
                actCard("Visits per day", actColumns(v.byDay, "visits", ["visit", "visits"], since), true) +
                actCard("Interactions per day", actColumns(v.byDay, "events", ["interaction", "interactions"], since), true) +
                actCard("When people visit (UTC)", heat.html + (heat.note ? '<p class="admin-hint act-note">' + escapeHtml(heat.note) + '</p>' : ""), true) +
                actCard("How much a visit does", actBars(v.depth.map(r => ({ label: r.label, n: r.n })), "Nothing yet.", t.visits)) +
                actCard("How long a visit lasts", actBars(v.length.map(r => ({ label: r.label, n: r.n })), "Nothing yet.", t.visits) +
                    '<p class="admin-hint act-note">First click to last, so a single page view is under 10 seconds.</p>') +
                actCard("Pages", actBars(actLabels(v, "page", PAGE_NAMES), "No pages yet.", t.visits)) +
            '</div>';

        /* ---- Features */
        const reach = v.features.filter(r => r.name !== "page")
            .map(r => ({ label: FEATURE_NAMES[r.name] || r.name, n: r.visits, tip: actPlural(r.visits, "visit", "visits") + ", used " + actPlural(r.events, "time", "times") }))
            .sort((a, b) => b.n - a.n);
        actPaneEls.features.innerHTML =
            '<div class="act-grid">' +
                actCard("What visits used", actBars(reach, "Nothing used yet.", t.visits) +
                    '<p class="admin-hint act-note">Visits that used each feature at least once, and that as a share of every visit. Hover for how many times.</p>', true) +
                actCard("The menu", actBars(actLabels(v, "menu", null, 15), "Nobody has used the menu yet in this range.", t.visits)) +
                actCard("Most opened mazes", actBars(actLabels(v, "maze-open"), "No mazes opened yet.")) +
                actCard("Most opened events", actBars(actLabels(v, "event-open"), "No events opened yet.")) +
                actCard("Most opened furni", actBars(actLabels(v, "furni-open"), "No furni opened yet.")) +
                actCard("Guides", actBars(actLabels(v, "guide-open"), "No guides opened yet.")) +
                actCard("Articles", actBars(actLabels(v, "article-open"), "No articles opened yet.")) +
                actCard("Leaderboards opened at", actBars(actLabels(v, "boards-open", LABEL_NAMES["boards-open"]), "Not opened yet.")) +
                actCard("Console pages", actBars(actLabels(v, "console-open"), "The Console hasn't been opened yet.")) +
                actCard("Profiles", actBars(actLabels(v, "profile-open", LABEL_NAMES["profile-open"]), "No profiles opened yet.")) +
                actCard("Archive tabs", actBars(actLabels(v, "tab"), "No tabs switched yet.")) +
                // Which look and which way the bulb (20 Nov 2026, the owner's
                // approval of the scan's cards): only "Picked a style" and
                // "Switched dark mode" were counted before.
                actCard("Styles picked", actBars(actLabels(v, "style", LABEL_NAMES.style), "No styles picked yet.") +
                    '<p class="admin-hint act-note">Visits where someone chose that look on the Style tab.</p>') +
                actCard("Dark mode", actBars(actLabels(v, "dark", LABEL_NAMES.dark), "Nobody has pressed the bulb yet.") +
                    '<p class="admin-hint act-note">Visits where someone pressed the dark-mode bulb.</p>') +
                // The opening view's pieces, how Fallin' Furni was reached and which
                // kind of spotlight was pressed (1 Dec 2026, the owner's): counted
                // since 30 Oct, 26 Oct and 29 Nov, never shown until now.
                actCard("Opening view", actBars(actLabels(v, "opening", LABEL_NAMES.opening, 20), "Nothing pressed on the opening view yet.") +
                    '<p class="admin-hint act-note">What was pressed on the archive\'s opening view.</p>') +
                actCard("Fallin' Furni opened from", actBars(actLabels(v, "ff-open", LABEL_NAMES["ff-open"]), "Fallin' Furni hasn't been opened yet.") +
                    '<p class="admin-hint act-note">How visits got to the Fallin\' Furni window.</p>') +
                actCard("Spotlights pressed", actBars(actLabels(v, "spotlight_open", LABEL_NAMES.spotlight_open), "No spotlights pressed yet.") +
                    '<p class="admin-hint act-note">Spotlights pressed on the landing page or the homepage, by kind.</p>') +
            '</div>';

        /* ---- Games */
        const pura = f.pura;
        // An answer from before the bat game existed has no bats.
        const bats = f.bats || { started: 0, ended: 0, shared: 0 };
        const advent = f.advent || { opened: 0, doors: 0 };
        const levels = ((v.labels && v.labels["pura-finish"]) || []).reduce((acc, r) => {
            const l = Number(r.label) || 1;
            const band = l <= 1 ? "Level 1" : l <= 3 ? "Levels 2–3" : l <= 5 ? "Levels 4–5" : l <= 10 ? "Levels 6–10" : l <= 20 ? "Levels 11–20" : "Level 21+";
            acc[band] = (acc[band] || 0) + r.events;
            return acc;
        }, {});
        const levelRows = ["Level 1", "Levels 2–3", "Levels 4–5", "Levels 6–10", "Levels 11–20", "Level 21+"].filter(k => levels[k]).map(k => ({ label: k, n: levels[k], tip: actPlural(levels[k], "game", "games") }));
        const dailyGames = ["guess", "odd"].map(gk => {
            const find = (name) => ((v.labels && v.labels[name]) || []).find(r => r.label === gk) || { visits: 0 };
            const o = find("daily-open").visits, fi = find("daily-finish").visits, sh = find("daily-share").visits;
            return '<tr><th scope="row">' + escapeHtml(LABEL_NAMES["daily-open"][gk]) + '</th><td class="ff-num">' + actNum(o) + '</td><td class="ff-num">' + actNum(fi) +
                '</td><td class="ff-num">' + (o ? actPct(fi, o) + "%" : "—") + '</td><td class="ff-num">' + actNum(sh) + '</td></tr>';
        }).join("");
        actPaneEls.games.innerHTML =
            '<h3 class="admin-subheading">Pura Panic</h3>' +
            '<div class="act-tiles">' +
                actTile("Opened it", actNum(pura.opened), "visits", actDelta(pura.opened, p && p.puraOpen, prevWords)) +
                actTile("Played", actNum(pura.played), actPct(pura.played, pura.opened) + "% of those who opened it", actDelta(pura.played, p && p.puraPlay, prevWords)) +
                actTile("Opened but didn't play", actNum(pura.openedOnly), actPct(pura.openedOnly, pura.opened) + "% of those who opened it", "", pura.openedOnly > pura.played) +
                actTile("Played but didn't finish", actNum(pura.playedNotFinished), "left mid-game, in the visit", "") +
                actTile("Continued a game", actNum(pura.continued), "picked up after leaving") +
                actTile("Leaderboard", actNum(pura.board), "visits that looked at it") +
            '</div>' +
            '<div class="act-grid">' +
                actCard("From opening to finishing", actFunnel([
                    { label: "Opened Pura Panic", n: pura.opened },
                    { label: "Started a game", n: pura.openThenPlay },
                    { label: "Finished a game", n: Math.min(pura.finished, pura.openThenPlay) }
                ], "Nobody opened Pura Panic in this range.") + '<p class="admin-hint act-note">Visits, each counted once however many games they played. Submit Score was used in ' + actPlural(pura.submitted, "visit", "visits") + '.</p>', true) +
                actCard("Who played", actBars(actLabels(v, "pura-play", LABEL_NAMES["pura-play"]), "No games yet.")) +
                actCard("Where games ended", actBars(levelRows, "No games finished yet.") + '<p class="admin-hint act-note">Every finished game, by the level it reached.</p>') +
                actCard("Names chosen", actBars(actLabels(v, "pura-name", LABEL_NAMES["pura-name"]), "No names chosen yet.")) +
                actCard("Lights", actBars(actLabels(v, "pura-lights", LABEL_NAMES["pura-lights"]), "Nobody has touched the lights yet.")) +
            '</div>' +
            '<p class="act-more"><button type="button" class="admin-action-pill" data-act-goto="puradata">Scores, players and every game: the Pura Panic page →</button></p>' +

            '<h3 class="admin-subheading admin-subheading-spaced">Daily games</h3>' +
            '<div class="act-grid">' +
                actCard("Opened, finished, shared", actFunnel([
                    { label: "Opened a daily game", n: f.daily.opened },
                    { label: "Finished it", n: f.daily.openThenFinish },
                    // Never more than finished (1 Dec 2026, the bug scan), as the Pura funnel holds it.
                    { label: "Shared the result", n: Math.min(f.daily.finishThenShare, f.daily.openThenFinish) }
                ], "No daily games opened in this range."), true) +
                actCard("Game by game", '<div class="ff-table-wrap"><table class="ff-table act-table"><thead><tr><th scope="col">Game</th><th scope="col" class="ff-num">Opened</th><th scope="col" class="ff-num">Finished</th><th scope="col" class="ff-num">Finish rate</th><th scope="col" class="ff-num">Shared</th></tr></thead><tbody>' +
                    dailyGames + '</tbody></table></div><p class="admin-hint act-note">Visits. More on each player in the Daily page.</p>', true) +
            '</div>' +

            /* The Halloween skin's secret bat game (25 Oct 2026): visits that hit a
               bat, ended a game (End game, or leaving the page mid-game) and
               opened its card; and how the games scored, by band. */
            '<h3 class="admin-subheading admin-subheading-spaced">Bat game (Halloween)</h3>' +
            '<div class="act-grid">' +
                actCard("Hit a bat, ended, shared", actFunnel([
                    { label: "Hit their first bat", n: bats.started },
                    { label: "Ended a game", n: Math.min(bats.ended, bats.started) },
                    { label: "Copied or saved the card", n: Math.min(bats.shared, bats.started) }
                ], "Nobody found the bat game in this range.") + '<p class="admin-hint act-note">Visits. The game only shows while the Halloween skin is on.</p>', true) +
                actCard("Scores", actBars(actLabels(v, "bat-end", LABEL_NAMES["bat-end"]), "No bat games ended yet.") + '<p class="admin-hint act-note">Every game that ended, by its final score.</p>') +
            '</div>' +

            /* The Christmas skin's advent calendar (26 Oct 2026): visits that
               pressed Advent and went on to open a door; whether Advent found
               them signed in; and which doors were opened. */
            '<h3 class="admin-subheading admin-subheading-spaced">Advent calendar (Christmas)</h3>' +
            '<div class="act-grid">' +
                actCard("Pressed Advent, opened a door", actFunnel([
                    { label: "Pressed Advent", n: advent.opened },
                    { label: "Opened a door", n: Math.min(advent.doors, advent.opened) }
                ], "Nobody pressed Advent in this range.") + '<p class="admin-hint act-note">Visits. The button only shows in December, while the Christmas skin is on.</p>', true) +
                actCard("Signed in?", actBars(actLabels(v, "advent-open", LABEL_NAMES["advent-open"]), "Nobody pressed Advent yet.")) +
                actCard("Doors opened", actBars(actLabels(v, "advent-door", LABEL_NAMES["advent-door"], 24), "No doors opened yet.")) +
            '</div>' +

            '<h3 class="admin-subheading admin-subheading-spaced">Mazes</h3>' +
            '<div class="act-grid">' +
                actCard("After opening a maze, in the same visit", actFunnel([
                    { label: "Opened a maze", n: f.mazes.opened },
                    { label: "Marked one completed", n: f.mazes.walked },
                    { label: "Saved one for later", n: f.mazes.saved },
                    { label: "Favourited one", n: f.mazes.fav }
                ], "No mazes opened in this range.") + '<p class="admin-hint act-note">Each step against the visits that opened a maze; "went on" is against the step above. A share link was copied in ' + actPlural(f.mazes.shared, "visit", "visits") + '.</p>', true) +
            '</div>';
    }

    /* ---------- ACTIVITY › HALLWAY (30 Nov 2026, the owner's: "build in a lost property
       section into the activity section, with plenty of data that is displayed
       intuitively, cleanly, and professionally") ----------

       Lost Property first, then the rest of the Hallway, from the same read and period
       as the other tabs (netlify/functions/_hallway-stats.js says where every figure
       comes from). Two kinds of source, and each card says which it is: the visitor
       log (per day, per visit, a sample: Do Not Track isn't counted) and the game's own
       records (the board, the finders, the ducks, the coins: complete, by week). Names
       as the in-game board gives them. Duck pictures are the Hallway's own sprites,
       from its lost.json, drawn at twice their size. */
    const HW_ART = "/assets/hallway/app/art/ideas/";
    let hwArt = null;        // k -> { f, w, h }, once read
    let hwArtAsk = null;
    function hwLoadArt() {
        if (hwArt) return Promise.resolve(hwArt);
        if (!hwArtAsk) {
            hwArtAsk = fetch(HW_ART + "lost.json", { cache: "force-cache" })
                .then(r => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
                .then(list => { hwArt = new Map((Array.isArray(list) ? list : []).filter(t => t && t.k && t.f).map(t => [t.k, t])); return hwArt; })
                .catch(() => { hwArtAsk = null; return null; });   // no pictures this time: names alone, asked again next draw
        }
        return hwArtAsk;
    }
    // A placeholder the picture is put into once lost.json is in.
    const hwPic = k => '<span class="hw-pic" data-hw-k="' + escapeHtml(k) + '" aria-hidden="true"></span>';
    function hwFillPics(root) {
        hwLoadArt().then(art => {
            if (!art || !root.isConnected) return;
            root.querySelectorAll("[data-hw-k]").forEach(el => {
                const t = art.get(el.dataset.hwK);
                if (!t || el.firstChild) return;
                const img = document.createElement("img");
                /* the client's full-size picture where there is one (30 Nov 2026), else the small one at twice its size */
                img.src = HW_ART + "lost/" + encodeURIComponent(t.F || t.f);
                img.alt = "";
                img.decoding = "async";
                /* Not lazy: fifty sprites of a few hundred bytes, and in the Warren's own scrolling
                   pane a lazy one on a phone never asked for itself. */
                if (t.F && t.FW && t.FH) { img.width = t.FW; img.height = t.FH; } else if (t.w && t.h) { img.width = t.w * 2; img.height = t.h * 2; }
                el.appendChild(img);
            });
        });
    }

    // A column a day: handed in, ran out of time, and the rest of the searches started that day.
    function hwStack(days, since) {
        if (!days.length || !days.some(d => d.started || d.handed || d.missed)) return '<p class="admin-empty">No searches in this range.</p>';
        const tall = d => Math.max(d.started, d.handed + d.missed);
        const max = Math.max(...days.map(tall)) || 1;
        const cols = days.map((d, i) => {
            const other = Math.max(0, d.started - d.handed - d.missed);
            const seg = (n, cls) => (n ? '<b class="hw-seg ' + cls + '" style="height:' + ((n / max) * 100).toFixed(2) + '%"></b>' : "");
            // The ends of the range as part-days, as actColumns marks them (1 Dec 2026, the owner's).
            const part = actPartOf(days, i, since);
            const tip = actDay(d.day) + (part ? " (" + part + ")" : "") + ": " + actPlural(d.started, "search", "searches") + " started, " + actNum(d.handed) + " handed in, " + actNum(d.missed) + " ran out of time" + (d.found > d.handed ? ", " + actNum(d.found) + " picked up" : "");
            return '<i class="hw-stack-col' + (part ? " is-part" : "") + '" title="' + escapeHtml(tip) + '">' + seg(d.handed, "is-handed") + seg(d.missed, "is-missed") + seg(other, "is-other") + '</i>';
        }).join("");
        const sum = k => days.reduce((n, d) => n + d[k], 0);
        return '<div class="hw-legend" aria-hidden="true"><span><i class="is-handed"></i>Handed in</span><span><i class="is-missed"></i>Ran out of time</span><span><i class="is-other"></i>Left, swapped out or still going</span></div>' +
            '<div class="act-cols hw-stack" role="img" aria-label="' + escapeHtml(actPlural(sum("started"), "search", "searches") + " started over " + days.length + " days: " + actNum(sum("handed")) + " handed in, " + actNum(sum("missed")) + " ran out of time") + '">' + cols + '</div>' +
            '<div class="act-axis"><span>' + escapeHtml(actDay(days[0].day)) + '</span><span>busiest ' + actNum(max) + '</span><span>' + escapeHtml(actDay(days[days.length - 1].day)) + '</span></div>';
    }

    // A table with the figures right-aligned, in the Fallin' Furni page's own table look.
    function hwTable(head, rows, empty) {
        if (!rows.length) return '<p class="admin-empty">' + escapeHtml(empty) + '</p>';
        return '<div class="ff-table-wrap"><table class="ff-table act-table hw-table"><thead><tr>' +
            head.map(([label, num]) => '<th scope="col"' + (num ? ' class="ff-num"' : "") + '>' + escapeHtml(label) + '</th>').join("") +
            '</tr></thead><tbody>' + rows.join("") + '</tbody></table></div>';
    }
    // A card at half the row, for the tables that need the room (a card's own min is a third).
    const hwHalf = (title, body) => '<div class="act-card hw-half"><h4 class="admin-visitor-head">' + escapeHtml(title) + '</h4>' + body + '</div>';
    const hwWho = (name, visitor, banned) => escapeHtml(name || "Someone") +
        (visitor && !/^Visitor\b/.test(name || "") ? ' <span class="hw-chip">Visitor</span>' : "") + (banned ? ' <span class="hw-chip is-bad">banned</span>' : "");

    // Bars with a picture in front of each name.
    function hwPicBars(rows, empty, of) {
        if (!rows.length || !rows.some(r => r.n)) return '<p class="admin-empty">' + escapeHtml(empty) + '</p>';
        const max = Math.max(...rows.map(r => r.n)) || 1;
        return rows.map(r => '<div class="admin-visitor-row hw-pic-row" title="' + escapeHtml(r.label + ": " + r.tip) + '">' +
            '<span class="admin-visitor-label">' + hwPic(r.k) + '<span class="hw-pic-name">' + escapeHtml(r.label) + '</span></span>' +
            '<span class="admin-visitor-bar"><i style="width:' + Math.round((r.n / max) * 100) + '%"></i></span>' +
            '<span class="admin-visitor-count">' + actNum(r.n) + (of ? ' <span class="act-share">' + actPct(r.n, of) + '%</span>' : "") + '</span></div>').join("");
    }

    /* the Hallway section's Overview (it was Activity's Hallway tab until 30 Nov 2026): the search log's headline, then all this */
    function renderHallwayOverview(h, searchLog) {
        const el = hwPaneEls.overview;
        if (!el) return;
        el.innerHTML = "";
        const head = hwLogHead(searchLog);
        if (!h) { el.innerHTML = head; return; }
        if (h.error) { el.innerHTML = head + '<p class="admin-empty">' + escapeHtml(h.error) + '</p>'; return; }
        const L = h.lost, T = L.totals, D = h.ducks, W = h.who, HW = h.hallway;
        const range = escapeHtml(hallwayRangeLabel);
        const log = '<p class="admin-hint act-note">From the visitor log: a sample, as on the other tabs.</p>';
        const records = words => '<p class="admin-hint act-note">' + escapeHtml(words) + '</p>';
        const weekWords = d => new Date(d + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

        /* ---- Lost Property */
        const quiet = !T.started && !T.handed && !h.board.rows.length && !D.players;
        const clueRows = L.byClues.filter(c => c.searches).map(c => '<tr><td class="hw-name">' + (c.clues === 3 ? "All 3" : c.clues === 0 ? "None" : c.clues) + '</td>' +
            '<td class="ff-num">' + actNum(c.searches) + '</td><td class="ff-num">' + actNum(c.handed) + '</td>' +
            '<td class="ff-num">' + (c.searches ? actPct(c.handed, c.searches) + "%" : "—") + '</td>' +
            '<td class="ff-num">' + (c.handed ? actWait(c.medianSecs) : "—") + '</td>' +
            '<td class="ff-num">' + (c.handed ? actNum(c.medianPoints) : "—") + '</td></tr>');
        const swapRows = L.bySwaps.filter(s => s.searches).map(s => '<tr><td class="hw-name">' + (s.swaps === 2 ? "Both" : s.swaps === 0 ? "None" : "One") + '</td>' +
            '<td class="ff-num">' + actNum(s.searches) + '</td><td class="ff-num">' + actNum(s.handed) + '</td>' +
            '<td class="ff-num">' + actPct(s.handed, s.searches) + '%</td></tr>');
        const outcomeTotal = T.outcomes.handed + T.outcomes.missed + T.outcomes.left;

        let html = head + '<h3 class="admin-subheading admin-subheading-spaced">Lost Property, from the visitor log and the board</h3>' +
            (quiet ? '<p class="admin-hint hw-quiet">Nobody has searched for anything in this range yet. The figures fill in as people play; the board and the ducks below count every week since it opened.</p>' : "") +
            '<div class="act-tiles">' +
                actTile("Searches started", actNum(T.started), range) +
                actTile("Handed in", actNum(T.handed), T.started ? T.findRate + "% of searches started" : "no searches yet") +
                actTile("Ran out of time", actNum(T.missed), T.started ? actPct(T.missed, T.started) + "% of searches started" : "—", "", T.started && T.missed > T.handed) +
                actTile("Typical find", T.timedFinds ? actWait(T.medianFindSecs) : "—", T.timedFinds ? "median, start to desk, of " + actPlural(T.timedFinds, "find", "finds") : "no timed finds yet") +
                actTile("Typical score", T.timedFinds ? actNum(T.medianPoints) : "—", "points a find, median (of 1,430)") +
                actTile("Searching now", actNum(T.openNow), "searches on the clock") +
            '</div>' +
            '<div class="act-grid">' +
                actCard("Searches per day", hwStack(L.byDay, hwData && hwData.since) + log, true) +
                actCard("From taking it on to handing it in", actFunnel([
                    { label: "Took something on", n: L.visitFunnel.started },
                    { label: "Picked it up", n: Math.min(L.visitFunnel.found, L.visitFunnel.started) },
                    { label: "Handed it in", n: Math.min(L.visitFunnel.handed, L.visitFunnel.started) }
                ], "Nobody took anything on in this range.") +
                    '<p class="admin-hint act-note">Visits, each counted once. ' + actPlural(L.visitFunnel.missed, "visit", "visits") + ' ran out of time at least once.</p>') +
                actCard("How searches ended", actBars([
                    { label: "Handed in", n: T.outcomes.handed },
                    { label: "Ran out of time", n: T.outcomes.missed },
                    { label: "Left, or started another", n: T.outcomes.left }
                ], "No searches yet.", outcomeTotal) +
                    '<p class="admin-hint act-note">Each search put back together from one visit.' + (T.orphanHanded ? " " + (T.orphanHanded === 1 ? "1 hand-in came in a later visit than its start, and isn't" : actNum(T.orphanHanded) + " hand-ins came in a later visit than their start, and aren't") + " in here." : "") + '</p>') +
                actCard("How long a find takes", actBars(L.findTimes, "No timed finds yet.", T.timedFinds) +
                    '<p class="admin-hint act-note">From taking it on to the desk. The desk opens after 2 minutes and the clock runs out at 15.</p>') +
            '</div>' +

            '<h3 class="admin-subheading admin-subheading-spaced">Clues and swaps</h3>' +
            '<div class="act-tiles">' +
                actTile("Clues asked", actNum(T.clues), actPlural(L.clueVisits, "visit", "visits") + ", from Vincent") +
                actTile("Clues a search", T.started ? (Math.round((T.clues / T.started) * 10) / 10).toLocaleString("en-GB") : "—", "on average, of 3 allowed") +
                actTile("Swaps", actNum(T.swaps), actPlural(L.swapVisits, "visit", "visits") + ' asked for "a different one"') +
            '</div>' +
            '<div class="act-grid">' +
                actCard("Points against clues used", hwTable([["Clues used"], ["Searches", 1], ["Handed in", 1], ["Find rate", 1], ["Typical time", 1], ["Typical points", 1]], clueRows, "No searches yet.") +
                    '<p class="admin-hint act-note">Every clue not needed is worth 150 points, and speed up to 900 more. Points worked out from each search\'s time and clues, with the game\'s own sum.</p>', true) +
                actCard("Swaps used", hwTable([["Swaps"], ["Searches", 1], ["Handed in", 1], ["Find rate", 1]], swapRows, "No searches yet.") +
                    '<p class="admin-hint act-note">Two a search, on the same clock.</p>') +
            '</div>';

        /* ---- Ducks and coins */
        const most = D.rows.slice(0, 8).map(r => ({ k: r.k, label: r.name, n: r.players, tip: actPlural(r.players, "player", "players") }));
        const least = D.rows.slice().reverse().slice(0, 8).map(r => ({ k: r.k, label: r.name, n: r.players, tip: actPlural(r.players, "player", "players") }));
        const leastHtml = D.players
            ? least.map(r => '<div class="admin-visitor-row hw-pic-row" title="' + escapeHtml(r.label + ": " + r.tip) + '"><span class="admin-visitor-label">' + hwPic(r.k) + '<span class="hw-pic-name">' + escapeHtml(r.label) + '</span></span>' +
                '<span class="admin-visitor-bar"><i style="width:' + Math.round((r.n / Math.max(1, most.length ? most[0].n : 1)) * 100) + '%"></i></span><span class="admin-visitor-count">' + actNum(r.n) + '</span></div>').join("")
            : '<p class="admin-empty">No ducks handed in yet.</p>';
        const coinTotal = h.coins.rows.reduce((n, c) => n + c.n, 0);
        const gallery = '<div class="hw-ducks">' + D.rows.map(r => '<span class="hw-duck' + (r.players ? "" : " is-none") + '" title="' + escapeHtml(r.name + ": " + actPlural(r.players, "player", "players") + " handed it in") + '">' +
            hwPic(r.k) + '<b>' + actNum(r.players) + '</b><span class="hw-duck-name">' + escapeHtml(r.name) + '</span></span>').join("") + '</div>';
        html += '<h3 class="admin-subheading admin-subheading-spaced">Ducks and coins</h3>' +
            '<div class="act-tiles">' +
                actTile("Every duck", actNum(D.allDucks), "players with all " + D.total) +
                actTile("Have a duck", actNum(D.players), "players with at least one") +
                actTile("Ducks each", D.players ? actNum(D.medianPerPlayer) : "—", "median, of those with any") +
                actTile("Coins handed in", actNum(coinTotal), actPlural(h.coins.players, "signed-in player", "signed-in players") + " with a record") +
            '</div>' +
            '<div class="act-grid">' +
                actCard("Found most", hwPicBars(most, "No ducks handed in yet.", D.players)) +
                actCard("Found least", leastHtml + '<p class="admin-hint act-note">Players who have handed each in, fewest first.</p>') +
                actCard("Ducks per player", actBars(D.perPlayer, "No ducks handed in yet.", D.players) + records("Of " + D.total + " ducks. Coins only start once every duck is in.")) +
                actCard("Coins by kind", hwPicBars(h.coins.rows.map(c => ({ k: c.k, label: c.name, n: c.n, tip: actPlural(c.n, "coin", "coins") + ", " + actPlural(c.players, "player", "players") })), "No coins handed in yet.", coinTotal) +
                    records("Signed-in players' records only: a Visitor's coins stay in their browser.")) +
                actCard("Every duck, most found first", gallery + records("Players who have handed each one in, ever, from the game's own lists. A Visitor's list goes after 56 days away."), true) +
            '</div>';

        /* ---- Players and the board */
        const boardRows = h.board.rows.map(r => '<tr><td class="ff-num">' + r.rank + '</td><td class="hw-name">' + hwWho(r.name, r.visitor) + '</td><td class="ff-num">' + actNum(r.points) + '</td><td class="ff-num">' + actNum(r.finds) + '</td><td class="ff-num">' + actNum(r.best) + '</td></tr>');
        const topRows = h.top.map(r => '<tr><td class="ff-num">' + r.rank + '</td><td class="hw-name">' + hwWho(r.name, r.visitor, r.banned) + '</td><td class="ff-num">' + actNum(r.finds) + '</td><td class="ff-num">' + actNum(r.points) + '</td><td class="ff-num">' + actNum(r.weeks) + '</td><td class="ff-num">' + actNum(r.best) + '</td></tr>');
        const finds = W.playerFinds + W.visitorFinds;
        html += '<h3 class="admin-subheading admin-subheading-spaced">Players and the board</h3>' +
            '<div class="act-tiles">' +
                actTile("Signed-in players", actNum(W.players), "found something, weeks in this range") +
                actTile("Visitors", actNum(W.visitors), "played signed out") +
                actTile("Signed-in share", finds ? actPct(W.playerFinds, finds) + "%" : "—", "of " + actPlural(finds, "find", "finds") + " on the board") +
                actTile("Came back", actNum(W.returning), "from an earlier week") +
                actTile("New", actNum(W.newcomers), "first week in this range") +
                actTile("Points scored", actNum(W.points), "on the board, weeks in this range") +
            '</div>' +
            '<div class="act-grid">' +
                hwHalf("This week's board, " + weekWords(h.board.from) + " to " + weekWords(h.board.to), hwTable([["#", 1], ["Player"], ["Points", 1], ["Finds", 1], ["Best", 1]], boardRows, "Nobody is on this week's board yet.") +
                    records("As the game shows it: banned players left off, each under their nickname now.")) +
                hwHalf("Top finders, all time", hwTable([["#", 1], ["Player"], ["Finds", 1], ["Points", 1], ["Weeks", 1], ["Best", 1]], topRows, "Nobody has found anything yet.") +
                    records("Finds that counted on a weekly board, every week since it opened.")) +
                actCard("Signed in or Visitor", actBars([
                    { label: "Signed in", n: W.playerFinds, tip: actPlural(W.players, "player", "players") },
                    { label: "Visitors", n: W.visitorFinds, tip: actPlural(W.visitors, "Visitor", "Visitors") }
                ], "Nothing found yet.", finds) + records("Finds on the board, weeks in this range. " + actPlural(W.multiWeek, "player has", "players have") + " played in more than one week, of " + actNum(W.everyone) + " ever.")) +
            '</div>';

        /* ---- The rest of the Hallway */
        const huntRows = (HW.hunts.byHunt || []).map(x => ({ label: x.id, n: x.started, tip: actPlural(x.started, "player", "players") + " started it, " + actNum(x.done) + " finished" }));
        html += '<h3 class="admin-subheading admin-subheading-spaced">The rest of the Hallway</h3>' +
            '<div class="act-tiles">' +
                actTile("Hallway visits", actNum(HW.visits), range) +
                actTile("Lift key found", actNum(HW.key.visits), actPlural(HW.key.holders, "signed-in player holds", "signed-in players hold") + " it") +
                actTile("Asked Vincent", actNum(HW.vincent.visits), actPlural(HW.vincent.clues, "clue", "clues") + " in all") +
                actTile("Events Gallery", actNum(HW.gallery.enter), "visits went in") +
                actTile("Hunts finished", actNum(HW.hunts.doneVisits), actPlural(HW.hunts.scrapVisits, "visit", "visits") + " read a scrap") +
            '</div>' +
            '<div class="act-grid">' +
                actCard("Hallway visits per day", actColumns(HW.byDay, "visits", ["visit", "visits"], hwData && hwData.since) + '<p class="admin-hint act-note">Visits that opened the Hallway or did anything in it.</p>', true) +
                actCard("Arcade machines", actBars(HW.arcade.map(a => ({ label: a.label, n: a.n, tip: actPlural(a.n, "visit", "visits") + ", " + actPlural(a.events, "time", "times") })), "Nobody has played the arcade yet.", HW.visits)) +
                actCard("Events Gallery", actBars([
                    { label: "Went in", n: HW.gallery.enter, tip: actPlural(HW.gallery.enterEvents, "time", "times") },
                    { label: "Opened an event from a placard", n: HW.gallery.placard, tip: actPlural(HW.gallery.placardEvents, "time", "times") }
                ], "Nobody went into the gallery yet.", HW.visits)) +
                actCard("Hunts", actBars([
                    { label: "Read a scrap", n: HW.hunts.scrapVisits, tip: actPlural(HW.hunts.scraps, "scrap", "scraps") },
                    { label: "Finished a hunt", n: HW.hunts.doneVisits, tip: actPlural(HW.hunts.done, "hunt", "hunts") }
                ], "No hunts in this range.", HW.visits) +
                    (huntRows.length ? '<h4 class="admin-visitor-head hw-subhead">Each hunt, signed-in players, ever</h4>' + actBars(huntRows, "") : "")) +
                actCard("Getting about", actBars([
                    { label: "Found the lift key", n: HW.key.visits, tip: actPlural(HW.key.events, "time", "times") },
                    { label: "Went through an arrow tile", n: HW.arrows.visits, tip: actPlural(HW.arrows.events, "time", "times") }
                ], "Nothing yet.", HW.visits) + '<p class="admin-hint act-note">Visits. The rooms behind the doors aren\'t counted yet.</p>') +
            '</div>' +
            '<p class="admin-hint act-note hw-foot">Names are the game\'s own, from its board and records, not the visitor log. Weeks run Monday to Sunday (UTC), and a range takes in every week it touches.' +
                (h.truncated ? " Only the newest Hallway rows of the visitor log were read." : "") + '</p>';

        el.innerHTML = html;
        hwFillPics(el);
    }

    /* ---------- THE HALLWAY (30 Nov 2026, the owner's: "give the Hallway its own section in the Warren", with every player's hiding
       spots tracked, "plus anything more that you can think of", "intuitive, clear, and clean") ----------

       One read (netlify/functions/admin-hallway.js), five views:
         Overview         the figures Activity's Hallway tab had (renderHallwayOverview), with the search log's headline on top
         Hiding spots     a map of each floor with every spot drawn where it is (shape and colour say how it's going, size how often it's
                          dealt), the spots that want a look, and every spot in a table
         Searches         the ones on the clock now, then each search: who, what, where, the swaps, when each clue came, how it ended
         Players          each player's searches in one row; "Their searches" filters the Searches view to them
         Ducks and coins  each thing: how often sent for, found, missed, swapped away from
       Owner-only, as Activity is (canReadActivity): it names players and says where each was sent. */
    const hallwayNavBtn = document.getElementById("hallway-nav-btn");
    const hallwayRangeEl = document.getElementById("hallway-range");
    const hallwayRefreshBtn = document.getElementById("hallway-refresh-btn");
    const hwPaneEls = { overview: document.getElementById("hw-overview"), spots: document.getElementById("hw-spots"), searches: document.getElementById("hw-searches"), players: document.getElementById("hw-players"), items: document.getElementById("hw-items") };
    const HW_TAB_KEY = "mazerats_admin_hallway_tab";
    let hallwayRangeLabel = "", hwSeq = 0, hwData = null;
    const hwState = { floor: null, spot: null, spotSort: "look", spotFloor: "", searchPlayer: "", searchStatus: "", searchSpot: "", itemSort: "dealt" };

    function showHwTab(name) {
        document.querySelectorAll("[data-hw-tab]").forEach(b => { const on = b.dataset.hwTab === name; b.classList.toggle("active", on); b.setAttribute("aria-selected", String(on)); });
        document.querySelectorAll("[data-hw-pane]").forEach(p => { p.hidden = p.dataset.hwPane !== name; });
        try { localStorage.setItem(HW_TAB_KEY, name); } catch (e) { /* this visit only */ }
        if (name === "spots" && hwData && hwData.log && !hwData.log.error) hwDrawMap();      // drawn to the pane's width, which it only has when showing
    }
    document.querySelectorAll("[data-hw-tab]").forEach(b => b.addEventListener("click", () => showHwTab(b.dataset.hwTab)));
    (function () { let saved = null; try { saved = localStorage.getItem(HW_TAB_KEY); } catch (e) { /* none */ } if (saved && document.querySelector(`[data-hw-tab="${saved}"]`)) showHwTab(saved); })();

    function clearHallway() { hwSeq++; hwData = null; Object.values(hwPaneEls).forEach(el => { if (el) el.innerHTML = ""; }); }
    async function loadHallway() {
        if (!canReadActivity()) return;
        const mine = ++hwSeq, used = adminToken;
        Object.values(hwPaneEls).forEach(el => { if (el) el.innerHTML = '<p class="admin-empty">Loading…</p>'; });
        try {
            const data = await Api.getAdminHallway(used, hallwayRangeEl && hallwayRangeEl.value);
            if (mine !== hwSeq || !canReadActivity()) return;
            hwData = data; hallwayRangeLabel = RANGE_WORDS[data.range] || "";
            renderHallwayAll();
        } catch (err) {
            if (mine !== hwSeq) return;
            if (err.status === 401) { lockOutFor(used); return; }
            const why = escapeHtml(err.message || "Couldn't load the Hallway's figures.");
            Object.values(hwPaneEls).forEach(el => { if (el) el.innerHTML = '<p class="admin-empty">' + why + '</p>'; });
        }
    }
    if (hallwayRefreshBtn) hallwayRefreshBtn.addEventListener("click", loadHallway);
    if (hallwayRangeEl) hallwayRangeEl.addEventListener("change", loadHallway);

    function renderHallwayAll() {
        const d = hwData; if (!d) return;
        renderHallwayOverview(d.overview, d.log);
        const L = d.log;
        if (!L || L.error) { ["spots", "searches", "players", "items"].forEach(k => { hwPaneEls[k].innerHTML = '<p class="admin-empty">' + escapeHtml((L && L.error) || "No search log yet.") + '</p>'; }); return; }
        renderHwSpots(); renderHwSearches(); renderHwPlayers(); renderHwItems();
        const tab = document.querySelector("[data-hw-tab].active"); if (tab && tab.dataset.hwTab === "spots") hwDrawMap();
    }

    /* ---- shared bits */
    const hwSpotKey = s => (s.level == null ? s.name : s.level) + "|" + s.x + "|" + s.y;
    const hwSpotName = s => escapeHtml((s.name || "?") + " " + s.x + ", " + s.y);
    /* The answer's own names first (1 Dec 2026, the bug scan): the Searches view is drawn before lost.json (hwArt) has loaded, and
       showed "laduck_c37" until a filter was changed. */
    const hwThingName = k => {
        const items = hwData && hwData.log && Array.isArray(hwData.log.items) ? hwData.log.items : null;
        const i = items && items.find(t => t && t.k === k);
        if (i && i.name) return i.name;
        const t = hwArt && hwArt.get(k); return t && t.name ? t.name : k;
    };
    const HW_STATUS = {
        handed: ["Handed in", "is-good"], late: ["Handed in late", "is-mid"], capped: ["Past the day's cap", "is-mid"],
        missed: ["Ran out of time", "is-bad"], left: ["Left the Hallway", "is-quiet"], live: ["On the clock", "is-live"]
    };
    const hwStatus = st => { const s = HW_STATUS[st] || [st, ""]; return '<span class="hw-chip ' + s[1] + '">' + escapeHtml(s[0]) + '</span>'; };
    const hwRate = (n) => (n === null || n === undefined ? "—" : n + "%");
    const hwClock = secs => Math.floor(secs / 60) + ":" + String(Math.round(secs % 60)).padStart(2, "0");
    const hwGo = tab => { const b = document.querySelector('[data-hw-tab="' + tab + '"]'); if (b) b.click(); };
    /* how a spot is going, as the map draws it: a shape AND a colour, so it never rests on colour alone */
    function hwSpotStatus(s) {
        if (s.unreachable) return "unreachable";
        if (!s.dealt) return "none";
        if (s.flag && (s.flag.k === "never" || s.flag.k === "hard")) return "bad";
        if (s.findRate === null) return "pending";
        if (s.findRate < 60 || s.flag) return "mid";
        return "good";
    }
    const HW_SPOT_WORDS = { good: "Found most times", mid: "Found some of the time, or slow", bad: "Mostly or never found", pending: "Dealt, nothing finished yet", none: "Not dealt in this range", unreachable: "Can't be reached" };

    /* ---- Overview: the search log's headline, then what Activity's Hallway tab had */
    function hwHourBars(list, unit, label) {
        if (!list || !list.some(n => n)) return '<p class="admin-empty">Nothing yet.</p>';
        const max = Math.max(...list) || 1;
        return '<div class="act-cols" role="img" aria-label="' + escapeHtml(label) + '">' + list.map((n, i) => '<i class="act-col" style="height:' + Math.max(n ? 3 : 0, Math.round((n / max) * 100)) + '%" title="' + escapeHtml(unit(i) + ": " + actNum(n)) + '"></i>').join("") + '</div>';
    }
    function hwLogHead(L) {
        if (!L || L.error) return '<p class="admin-empty">' + escapeHtml((L && L.error) || "") + '</p>';
        const T = L.totals, range = escapeHtml(hallwayRangeLabel);
        const look = T.spotsFlagged ? '<button type="button" class="hw-linkish" data-hw-go="spots">' + actPlural(T.spotsFlagged, "spot wants", "spots want") + ' a look →</button>' : "every spot looks fine";
        return '<h3 class="admin-subheading">Lost Property, from the game\'s own log</h3>' +
            (T.searches ? "" : '<p class="admin-hint hw-quiet">No searches logged in this range. The log began on 30 Nov 2026: every search from then on, signed in or not, is here.</p>') +
            '<div class="act-tiles">' +
                actTile("Searches", actNum(T.searches), range) +
                actTile("Found", T.ended ? hwRate(T.findRate) : "—", T.ended ? actNum(T.found) + " of " + actPlural(T.ended, "finished search", "finished searches") : "none finished yet") +
                actTile("Typical find", T.medianSecs ? actWait(T.medianSecs) : "—", "median, the clock to the desk") +
                actTile("Clues a search", T.ended ? String(T.avgClues) : "—", "on average, of 3") +
                actTile("Players", actNum(T.players + T.visitors), actNum(T.players) + " signed in, " + actNum(T.visitors) + " Visitors") +
                actTile("On the clock now", actNum(L.live.length), L.live.length ? '<button type="button" class="hw-linkish" data-hw-go="searches">see them →</button>' : "nobody searching") +
                actTile("Hiding spots", actNum(T.spotsDealt) + " / " + actNum(T.spotsOnMap), "dealt in this range, of those on the map; " + look, "", T.spotsFlagged > 0) +
            '</div>' +
            '<div class="act-grid">' +
                actCard("How searches ended", actBars([
                    { label: "Handed in", n: T.handed }, { label: "Handed in late (no points)", n: T.late }, { label: "Past the day's cap", n: T.capped },
                    { label: "Ran out of time", n: T.missed }, { label: "Left the Hallway mid-search", n: T.left }, { label: "Still on the clock", n: T.live }
                ].filter(r => r.n), "No searches yet.", T.searches) + '<p class="admin-hint act-note">"Left" is a search whose page closed and never came back before its 15 minutes were up. ' + actPlural(T.resumes, "search was", "searches were") + ' picked up again after leaving; ' + actPlural(T.carried, "moved", "moved") + ' to an account when a Visitor signed in mid-search.</p>') +
                actCard("When searches start (UTC)", hwHourBars(L.byHour, h => String(h).padStart(2, "0") + ":00", "Searches started by hour of the day") + '<div class="act-axis"><span>00:00</span><span>12:00</span><span>23:00</span></div>') +
                actCard("When Vincent's clues are asked", hwHourBars(L.clueTimes, m => "Minute " + (m + 1) + (m === 14 ? " or later" : ""), "Clues by minute of the search") + '<div class="act-axis"><span>1st minute</span><span>8th</span><span>15th</span></div><p class="admin-hint act-note">Each clue by how far into its search it came.</p>') +
            '</div>';
    }

    /* ---- Hiding spots */
    function renderHwSpots() {
        const el = hwPaneEls.spots, L = hwData.log, spots = L.spots;
        const floors = L.levels.filter(l => l.k >= 0).map(l => ({ ...l, n: spots.filter(s => String(s.level) === l.id).length })).filter(l => l.n || !l.gallery);
        if (!hwState.floor || !floors.some(f => f.id === hwState.floor)) { const busiest = floors.slice().sort((a, b) => b.n - a.n)[0]; hwState.floor = busiest ? busiest.id : null; }
        const flagged = spots.filter(s => s.flag);
        const T = L.totals;
        const lookCards = flagged.length ? '<div class="hw-look">' + flagged.slice(0, 12).map(s => '<div class="hw-look-card is-' + hwSpotStatus(s) + '">' +
            '<span class="hw-look-head">' + hwMarkerSvg(hwSpotStatus(s)) + '<b>' + hwSpotName(s) + '</b><span class="hw-chip ' + (s.flag.k === "unreachable" || s.flag.k === "never" || s.flag.k === "hard" ? "is-bad" : "is-mid") + '">' + escapeHtml(s.flag.label) + '</span></span>' +
            '<span class="hw-look-why">' + escapeHtml(s.flag.why) + '</span>' +
            '<span class="hw-look-acts"><button type="button" class="hw-linkish" data-hw-spot="' + escapeHtml(hwSpotKey(s)) + '">Show on the map</button>' + (s.dealt ? ' · <button type="button" class="hw-linkish" data-hw-spot-searches="' + escapeHtml(hwSpotKey(s)) + '">Its searches</button>' : "") + '</span></div>').join("") + '</div>' +
            (flagged.length > 12 ? '<p class="admin-hint act-note">And ' + (flagged.length - 12) + ' more, at the top of the table below.</p>' : "")
            : '<p class="admin-hint hw-quiet">Nothing wants a look: no spot has been sent to three times without a find, none is mostly missed or often swapped away from, and every spot can be reached.</p>';
        el.innerHTML =
            '<div class="act-tiles">' +
                actTile("On the map", actNum(T.spotsOnMap), "hiding spots, as published") +
                actTile("Dealt", actNum(T.spotsDealt), hallwayRangeLabel) +
                actTile("Never dealt", actNum(spots.filter(s => s.onMap && !s.dealt).length), "in this range") +
                actTile("Want a look", actNum(flagged.length), "see below", "", flagged.length > 0) +
            '</div>' +
            '<h3 class="admin-subheading admin-subheading-spaced">Want a look</h3>' + lookCards +
            '<h3 class="admin-subheading admin-subheading-spaced">The map</h3>' +
            (L.mapNote ? '<p class="admin-hint">' + escapeHtml(L.mapNote) + '</p>' : "") +
            '<div class="hw-floors" role="group" aria-label="Floor">' + floors.map(f => '<button type="button" class="btn-enter-mini' + (f.id === hwState.floor ? " active" : "") + '" data-hw-floor="' + escapeHtml(f.id) + '" aria-pressed="' + (f.id === hwState.floor) + '">' + escapeHtml(f.name) + ' <span class="hw-floor-n">' + f.n + '</span></button>').join("") + '</div>' +
            '<div class="hw-map-wrap"><canvas class="hw-map" id="hw-map" role="img" aria-label="Hiding spots on this floor"></canvas><div class="hw-map-tip" id="hw-map-tip" hidden></div></div>' +
            '<div class="hw-legend hw-map-legend">' + ["good", "mid", "bad", "pending", "none", "unreachable"].map(k => '<span>' + hwMarkerSvg(k) + escapeHtml(HW_SPOT_WORDS[k]) + '</span>').join("") + '<span class="hw-legend-size">Bigger: dealt more often</span></div>' +
            '<div id="hw-spot-detail"></div>' +
            '<h3 class="admin-subheading admin-subheading-spaced">Every spot</h3>' +
            '<div class="hw-filters"><label>Floor <select data-hw-set="spotFloor"><option value="">Every floor</option>' + floors.map(f => '<option value="' + escapeHtml(f.id) + '"' + (hwState.spotFloor === f.id ? " selected" : "") + '>' + escapeHtml(f.name) + '</option>').join("") + '</select></label>' +
                '<label>Order <select data-hw-set="spotSort">' + [["look", "Wants a look first"], ["dealt", "Dealt most"], ["rate", "Found least"], ["slow", "Slowest to find"], ["place", "Floor and place"]].map(([v, t]) => '<option value="' + v + '"' + (hwState.spotSort === v ? " selected" : "") + '>' + t + '</option>').join("") + '</select></label></div>' +
            '<div id="hw-spot-table"></div>';
        hwSpotTable(); hwSpotDetail(); hwFillPics(el);
    }
    function hwSpotTable() {
        const box = document.getElementById("hw-spot-table"); if (!box) return;
        let list = hwData.log.spots.filter(s => !hwState.spotFloor || String(s.level) === hwState.spotFloor);
        const by = { look: (a, b) => (b.flag ? 1 : 0) - (a.flag ? 1 : 0) || b.dealt - a.dealt, dealt: (a, b) => b.dealt - a.dealt, rate: (a, b) => (a.findRate === null ? 999 : a.findRate) - (b.findRate === null ? 999 : b.findRate) || b.ended - a.ended,
            slow: (a, b) => b.medianSecs - a.medianSecs, place: (a, b) => String(a.name).localeCompare(String(b.name)) || a.x - b.x || a.y - b.y }[hwState.spotSort];
        list = list.slice().sort(by);
        const rows = list.map(s => '<tr data-hw-row="' + escapeHtml(hwSpotKey(s)) + '"' + (hwState.spot === hwSpotKey(s) ? ' class="is-picked"' : "") + '>' +
            '<td class="hw-name"><button type="button" class="hw-linkish" data-hw-spot="' + escapeHtml(hwSpotKey(s)) + '">' + hwMarkerSvg(hwSpotStatus(s)) + hwSpotName(s) + '</button>' + (s.flag ? ' <span class="hw-chip ' + (["never", "hard", "unreachable"].includes(s.flag.k) ? "is-bad" : "is-mid") + '" title="' + escapeHtml(s.flag.why) + '">' + escapeHtml(s.flag.label) + '</span>' : "") + (s.onMap ? "" : ' <span class="hw-chip is-quiet" title="Not on the published map any more">removed</span>') + '</td>' +
            '<td class="ff-num">' + actNum(s.dealt) + '</td><td class="ff-num">' + actNum(s.found) + '</td><td class="ff-num">' + actNum(s.missed) + '</td><td class="ff-num">' + actNum(s.left) + '</td><td class="ff-num">' + actNum(s.swappedAway) + '</td>' +
            '<td class="ff-num">' + hwRate(s.findRate) + '</td><td class="ff-num">' + (s.medianSecs ? actWait(s.medianSecs) : "—") + '</td><td class="ff-num">' + (s.ended ? s.avgClues : "—") + '</td>' +
            '<td class="ff-num">' + (s.last ? escapeHtml(formatWhen(s.last)) : "—") + '</td></tr>');
        box.innerHTML = hwTable([["Spot"], ["Dealt", 1], ["Found", 1], ["Missed", 1], ["Left", 1], ["Swapped away", 1], ["Find rate", 1], ["Typical find", 1], ["Clues", 1], ["Last dealt", 1]], rows, "No spots on this floor.") +
            '<p class="admin-hint act-note">Dealt: each time a search was sent there, swaps included. Found, missed and left count the searches that ended there; swapped away, the times someone asked for a different one instead. Find rate is of those that ended.</p>';
    }
    function hwSpotDetail() {
        const box = document.getElementById("hw-spot-detail"); if (!box) return;
        const s = hwState.spot && hwData.log.spots.find(q => hwSpotKey(q) === hwState.spot);
        if (!s) { box.innerHTML = '<p class="admin-hint act-note">Hover a spot for its figures; press one for more.</p>'; return; }
        box.innerHTML = '<div class="hw-spot-card"><div class="hw-spot-card-head">' + hwMarkerSvg(hwSpotStatus(s)) + '<b>' + hwSpotName(s) + '</b>' + (s.flag ? ' <span class="hw-chip ' + (["never", "hard", "unreachable"].includes(s.flag.k) ? "is-bad" : "is-mid") + '">' + escapeHtml(s.flag.label) + '</span>' : "") +
            '<button type="button" class="hw-x" data-hw-spot="" aria-label="Close">×</button></div>' +
            (s.flag ? '<p class="admin-hint">' + escapeHtml(s.flag.why) + '</p>' : "") +
            '<div class="hw-spot-figs"><span><b>' + actNum(s.dealt) + '</b> dealt</span><span><b>' + actNum(s.found) + '</b> found</span><span><b>' + actNum(s.missed) + '</b> missed</span><span><b>' + actNum(s.left) + '</b> left</span><span><b>' + actNum(s.swappedAway) + '</b> swapped away</span><span><b>' + hwRate(s.findRate) + '</b> find rate</span><span><b>' + (s.medianSecs ? actWait(s.medianSecs) : "—") + '</b> typical find</span></div>' +
            (s.items.length ? '<p class="hw-spot-items"><span class="admin-hint">Sent for here:</span> ' + s.items.map(i => '<span class="hw-item-pill" title="' + escapeHtml(hwThingName(i.k) + ": " + actPlural(i.n, "time", "times")) + '">' + hwPic(i.k) + actNum(i.n) + '</span>').join("") + '</p>' : "") +
            (s.dealt ? '<button type="button" class="admin-action-pill" data-hw-spot-searches="' + escapeHtml(hwSpotKey(s)) + '">Its searches →</button>' : "") + '</div>';
        hwFillPics(box);
    }

    /* the markers, for the map's legend and rows: the same shapes the canvas draws */
    const HW_MARK = { good: "#7ee081", mid: "#ffb347", bad: "#ff6a5f", pending: "#b4b0a6", none: "#8a877f", unreachable: "#ff6a5f" };
    function hwMarkerSvg(k) {
        const c = HW_MARK[k] || "#8a877f", sh = {
            good: '<circle cx="6" cy="6" r="4.5" fill="' + c + '"/>', mid: '<path d="M6 1 L11 6 L6 11 L1 6 Z" fill="' + c + '"/>', bad: '<path d="M6 1 L11 10.5 L1 10.5 Z" fill="' + c + '"/>',
            pending: '<circle cx="6" cy="6" r="3" fill="' + c + '"/>', none: '<circle cx="6" cy="6" r="4" fill="none" stroke="' + c + '" stroke-width="1.5"/>', unreachable: '<path d="M2 2 L10 10 M10 2 L2 10" stroke="' + c + '" stroke-width="2" stroke-linecap="round"/>'
        }[k] || "";
        return '<svg class="hw-mark" viewBox="0 0 12 12" width="12" height="12" aria-hidden="true">' + sh + '</svg>';
    }
    let hwMapGeo = null;
    function hwDrawMap() {
        const cv = document.getElementById("hw-map"); if (!cv || !hwData || !hwData.log) return;
        const L = hwData.log, lvl = L.levels.find(l => l.id === hwState.floor); const wrap = cv.parentNode;
        if (!lvl || !wrap.clientWidth) { hwMapGeo = null; return; }
        /* the game's own view: x runs down-right, y down-left, a tile twice as wide as it's tall */
        const P = (x, y) => [x - y, (x + y) / 2];
        const cells = lvl.cells.map(c => c.split(",").map(Number)).filter(c => c.length === 2 && isFinite(c[0]) && isFinite(c[1]));
        const spots = L.spots.filter(s => String(s.level) === lvl.id);
        let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
        const grow = (x, y) => { const p = P(x, y); x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); };
        for (const [cx, cy] of cells) { grow(cx * 2, cy * 2); grow(cx * 2 + 2, cy * 2); grow(cx * 2, cy * 2 + 2); grow(cx * 2 + 2, cy * 2 + 2); }
        for (const s of spots) grow(s.x + .5, s.y + .5);
        if (!isFinite(x0)) { hwMapGeo = null; return; }
        const W = Math.min(1100, wrap.clientWidth), pad = 14, k = Math.min((W - pad * 2) / Math.max(1, x1 - x0), (560 - pad * 2) / Math.max(1, y1 - y0)), H = Math.round((y1 - y0) * k + pad * 2);
        const dpr = window.devicePixelRatio || 1; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); cv.style.width = W + "px"; cv.style.height = H + "px";
        const g = cv.getContext("2d"); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
        const S = (x, y) => { const p = P(x, y); return [pad + (p[0] - x0) * k, pad + (p[1] - y0) * k]; };
        /* the floor: each 2 by 2 cell a diamond, filled, with the faintest edge so the shape of the rooms reads */
        g.fillStyle = "#2a2f37"; g.strokeStyle = "#363b44"; g.lineWidth = 1;
        g.beginPath(); for (const [cx, cy] of cells) { const a = S(cx * 2, cy * 2), b = S(cx * 2 + 2, cy * 2), c = S(cx * 2 + 2, cy * 2 + 2), d = S(cx * 2, cy * 2 + 2); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.lineTo(c[0], c[1]); g.lineTo(d[0], d[1]); g.closePath(); } g.fill();
        /* the spots, smallest last-drawn first so a busy one never hides a quiet one: a ring of the floor's colour round each (2px) */
        const maxDealt = Math.max(1, ...spots.map(s => s.dealt));
        const marks = spots.map(s => { const st = hwSpotStatus(s), p = S(s.x + .5, s.y + .5), r = st === "none" || st === "unreachable" ? 4.5 : 4.5 + 5 * Math.sqrt(s.dealt / maxDealt); return { s, st, x: p[0], y: p[1], r }; })
            .sort((a, b) => b.r - a.r);
        for (const m of marks) {
            const c = HW_MARK[m.st], picked = hwState.spot === hwSpotKey(m.s); g.lineWidth = 2;
            g.beginPath();
            if (m.st === "mid") { g.moveTo(m.x, m.y - m.r); g.lineTo(m.x + m.r, m.y); g.lineTo(m.x, m.y + m.r); g.lineTo(m.x - m.r, m.y); g.closePath(); }
            else if (m.st === "bad") { g.moveTo(m.x, m.y - m.r); g.lineTo(m.x + m.r * .95, m.y + m.r * .75); g.lineTo(m.x - m.r * .95, m.y + m.r * .75); g.closePath(); }
            else if (m.st === "unreachable") { const q = m.r * .8; g.moveTo(m.x - q, m.y - q); g.lineTo(m.x + q, m.y + q); g.moveTo(m.x + q, m.y - q); g.lineTo(m.x - q, m.y + q); }
            else g.arc(m.x, m.y, m.st === "pending" ? Math.min(m.r, 3.5) : m.r, 0, Math.PI * 2);
            if (m.st === "none") { g.strokeStyle = c; g.lineWidth = 1.5; g.stroke(); }
            else if (m.st === "unreachable") { g.strokeStyle = "#15171b"; g.lineWidth = 4.5; g.lineCap = "round"; g.stroke(); g.strokeStyle = c; g.lineWidth = 2; g.stroke(); }
            else { g.strokeStyle = "#15171b"; g.stroke(); g.fillStyle = c; g.fill(); }
            if (picked) { g.beginPath(); g.arc(m.x, m.y, m.r + 5, 0, Math.PI * 2); g.strokeStyle = "#f2cc4e"; g.lineWidth = 2; g.stroke(); }
        }
        hwMapGeo = { marks, W, H };
        cv.setAttribute("aria-label", lvl.name + ": " + actPlural(spots.length, "hiding spot", "hiding spots") + ", " + spots.filter(s => s.flag).length + " wanting a look. The table below lists them all.");
    }
    function hwMarkAt(e) {
        const cv = document.getElementById("hw-map"); if (!cv || !hwMapGeo) return null;
        const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; let best = null, bd = 1e9;
        for (const m of hwMapGeo.marks) { const d = Math.hypot(m.x - x, m.y - y); if (d <= m.r + 6 && d < bd) { bd = d; best = m; } }
        return best;
    }
    document.addEventListener("mousemove", e => {
        if (!e.target || e.target.id !== "hw-map") { const t = document.getElementById("hw-map-tip"); if (t && !t.hidden) t.hidden = true; return; }
        const m = hwMarkAt(e), tip = document.getElementById("hw-map-tip"); e.target.style.cursor = m ? "pointer" : "";
        if (!m) { tip.hidden = true; return; }
        const s = m.s;
        tip.innerHTML = '<b>' + hwSpotName(s) + '</b><span>' + escapeHtml(HW_SPOT_WORDS[m.st]) + '</span>' +
            (s.dealt ? '<span>Dealt ' + actNum(s.dealt) + ' · found ' + actNum(s.found) + ' · missed ' + actNum(s.missed) + (s.left ? ' · left ' + actNum(s.left) : "") + (s.findRate !== null ? ' · ' + s.findRate + '%' : "") + '</span>' + (s.medianSecs ? '<span>Typical find ' + actWait(s.medianSecs) + '</span>' : "") : "") +
            (s.flag ? '<span class="hw-tip-flag">' + escapeHtml(s.flag.label) + '</span>' : "");
        tip.hidden = false;
        const wr = e.target.parentNode.getBoundingClientRect(), tx = Math.min(wr.width - tip.offsetWidth - 4, Math.max(4, m.x + 14)), ty = m.y - tip.offsetHeight - 10 < 0 ? m.y + 14 : m.y - tip.offsetHeight - 10;
        tip.style.left = tx + "px"; tip.style.top = ty + "px";
    });
    window.addEventListener("resize", () => { if (hwPaneEls.spots && !hwPaneEls.spots.hidden && hwData) hwDrawMap(); });

    /* ---- Searches */
    function renderHwSearches() {
        const el = hwPaneEls.searches, L = hwData.log;
        const people = L.players.slice().sort((a, b) => String(a.name).localeCompare(String(b.name)));
        const live = L.live.map(r => '<div class="hw-live-card">' + hwPic(r.k) + '<span><b>' + hwWho(r.name, r.visitor) + '</b><span class="admin-hint">' + escapeHtml(hwThingName(r.k)) + ' at ' + hwSpotName(r.spot) + '</span><span class="admin-hint">' + (r.mins >= 15 ? "in its last seconds" : actPlural(r.mins, "minute", "minutes") + " in") + (r.clueAt.length ? ", " + actPlural(r.clueAt.length, "clue", "clues") : "") + (r.swappedFrom.length ? ", swapped " + r.swappedFrom.length + "×" : "") + '</span></span></div>').join("");
        el.innerHTML = '<h3 class="admin-subheading">On the clock now</h3>' +
            (live ? '<div class="hw-live">' + live + '</div>' : '<p class="admin-hint hw-quiet">Nobody is searching right now.</p>') +
            '<h3 class="admin-subheading admin-subheading-spaced">Every search</h3>' +
            '<div class="hw-filters"><label>Player <select data-hw-set="searchPlayer"><option value="">Everyone</option>' + people.map(p => '<option value="' + p.n + '"' + (String(hwState.searchPlayer) === String(p.n) ? " selected" : "") + '>' + escapeHtml(p.name) + (p.visitor && !/^Visitor\b/.test(p.name) ? " (Visitor)" : "") + '</option>').join("") + '</select></label>' +
                '<label>Ended <select data-hw-set="searchStatus"><option value="">Any way</option>' + Object.entries(HW_STATUS).map(([k, v]) => '<option value="' + k + '"' + (hwState.searchStatus === k ? " selected" : "") + '>' + v[0] + '</option>').join("") + '</select></label>' +
                (hwState.searchSpot ? '<span class="hw-filter-pill">At ' + hwSpotName(hwData.log.spots.find(s => hwSpotKey(s) === hwState.searchSpot) || { name: "a spot", x: "", y: "" }) + ' <button type="button" class="hw-x" data-hw-clear="searchSpot" aria-label="Show every spot">×</button></span>' : "") +
            '</div><div id="hw-search-list"></div>';
        hwSearchList(); hwFillPics(el);
    }
    function hwSearchList() {
        const box = document.getElementById("hw-search-list"); if (!box) return;
        const L = hwData.log, f = hwState;
        const list = L.searches.filter(r => (!f.searchPlayer || String(r.p) === String(f.searchPlayer)) && (!f.searchStatus || r.status === f.searchStatus) &&
            (!f.searchSpot || hwSpotKey(r.spot) === f.searchSpot || r.swappedFrom.some(g => hwSpotKey(g.spot) === f.searchSpot)));
        const rows = list.map(r => '<tr><td class="ff-num">' + escapeHtml(formatWhen(r.t0)) + '</td>' +
            '<td class="hw-name"><button type="button" class="hw-linkish" data-hw-player="' + r.p + '">' + hwWho(r.name, r.visitor) + '</button>' + (r.carried ? ' <span class="hw-chip is-quiet" title="Started as a Visitor, then signed in">signed in mid-way</span>' : "") + '</td>' +
            '<td class="hw-name"><span class="hw-thing">' + hwPic(r.k) + escapeHtml(hwThingName(r.k)) + '</span></td>' +
            '<td class="hw-name"><button type="button" class="hw-linkish" data-hw-spot="' + escapeHtml(hwSpotKey(r.spot)) + '">' + hwSpotName(r.spot) + '</button>' +
                (r.swappedFrom.length ? '<span class="hw-swapped">after ' + r.swappedFrom.map(g => escapeHtml(hwThingName(g.k)) + " at " + hwSpotName(g.spot)).join(", then ") + '</span>' : "") + '</td>' +
            '<td class="ff-num" title="' + escapeHtml(r.clueAt.length ? "At " + r.clueAt.map(hwClock).join(", ") + " into the search" : "No clues") + '">' + r.clueAt.length + (r.clueAt.length ? '<span class="hw-sub">' + r.clueAt.map(hwClock).join(" ") + '</span>' : "") + '</td>' +
            '<td>' + hwStatus(r.status) + (r.resumes ? '<span class="hw-sub">came back ' + r.resumes + '×</span>' : "") + '</td>' +
            '<td class="ff-num">' + (r.secs ? hwClock(r.secs) : r.status === "live" ? actNum(r.mins) + " min in" : "—") + '</td>' +
            '<td class="ff-num">' + (r.points ? actNum(r.points) : "—") + '</td></tr>');
        box.innerHTML = hwTable([["Started", 1], ["Player"], ["Sent for"], ["Where"], ["Clues", 1], ["How it ended"], ["Time", 1], ["Points", 1]], rows, "No searches match.") +
            '<p class="admin-hint act-note">Newest first' + (L.searches.length >= 400 ? ", the newest 400 of the range" : "") + '. Under each clue count, when it came (minutes:seconds in); a search sent elsewhere by a swap lists where it was first. Times are UTC.</p>';
        hwFillPics(box);
    }

    /* ---- Players */
    function renderHwPlayers() {
        const el = hwPaneEls.players, L = hwData.log;
        /* Spots is on the row's hover, not a column of its own (1 Dec 2026, the
           owner's): twelve columns needed a sideways scroll at 1280 wide. */
        const rows = L.players.map(p => '<tr title="' + escapeHtml("Sent to " + actPlural(p.spots, "different hiding spot", "different hiding spots")) + '"><td class="hw-name"><button type="button" class="hw-linkish" data-hw-player="' + p.n + '">' + hwWho(p.name, p.visitor) + '</button></td>' +
            '<td class="ff-num">' + actNum(p.searches) + '</td><td class="ff-num">' + actNum(p.handed + p.late + p.capped) + '</td><td class="ff-num">' + actNum(p.missed) + '</td><td class="ff-num">' + actNum(p.left) + '</td>' +
            '<td class="ff-num">' + hwRate(p.findRate) + '</td><td class="ff-num">' + (p.searches ? (Math.round((p.clues / p.searches) * 10) / 10) : "—") + '</td><td class="ff-num">' + actNum(p.swaps) + '</td>' +
            '<td class="ff-num">' + (p.medianSecs ? actWait(p.medianSecs) : "—") + '</td><td class="ff-num">' + actNum(p.points) + '</td>' +
            '<td class="ff-num">' + escapeHtml(formatWhen(p.last)) + '</td></tr>');
        const T = hwData.log.totals;
        el.innerHTML = '<div class="act-tiles">' + actTile("Players", actNum(T.players + T.visitors), hallwayRangeLabel) + actTile("Signed in", actNum(T.players), "with Discord") + actTile("Visitors", actNum(T.visitors), "played signed out") +
            actTile("Searches each", (T.players + T.visitors) ? String(Math.round((T.searches / (T.players + T.visitors)) * 10) / 10) : "—", "on average") + '</div>' +
            hwTable([["Player"], ["Searches", 1], ["Found", 1], ["Missed", 1], ["Left", 1], ["Find rate", 1], ["Clues each", 1], ["Swaps", 1], ["Typical find", 1], ["Points", 1], ["Last played", 1]], rows, "Nobody has searched in this range.") +
            '<p class="admin-hint act-note">Press a name for their searches: every spot they were sent to, what for, and how each went. Hover a row for how many different hiding spots they were sent to. Names as the game gives them.</p>';
    }

    /* ---- Ducks and coins */
    function renderHwItems() {
        const el = hwPaneEls.items, list = hwData.log.items.slice();
        const by = { dealt: (a, b) => b.dealt - a.dealt, rate: (a, b) => (a.findRate === null ? 999 : a.findRate) - (b.findRate === null ? 999 : b.findRate), slow: (a, b) => b.medianSecs - a.medianSecs, name: (a, b) => a.name.localeCompare(b.name) }[hwState.itemSort];
        const rows = list.sort(by).map(t => '<tr><td class="hw-name"><span class="hw-thing">' + hwPic(t.k) + escapeHtml(t.name) + '</span>' + (t.kind === "coin" ? ' <span class="hw-chip is-quiet">coin</span>' : "") + '</td>' +
            '<td class="ff-num">' + actNum(t.dealt) + '</td><td class="ff-num">' + actNum(t.found) + '</td><td class="ff-num">' + actNum(t.missed) + '</td><td class="ff-num">' + actNum(t.swappedAway) + '</td>' +
            '<td class="ff-num">' + hwRate(t.findRate) + '</td><td class="ff-num">' + (t.medianSecs ? actWait(t.medianSecs) : "—") + '</td></tr>');
        el.innerHTML = '<div class="hw-filters"><label>Order <select data-hw-set="itemSort">' + [["dealt", "Sent for most"], ["rate", "Found least"], ["slow", "Slowest to find"], ["name", "A to Z"]].map(([v, t]) => '<option value="' + v + '"' + (hwState.itemSort === v ? " selected" : "") + '>' + t + '</option>').join("") + '</select></label></div>' +
            hwTable([["Thing"], ["Sent for", 1], ["Found", 1], ["Missed", 1], ["Swapped away", 1], ["Find rate", 1], ["Typical find", 1]], rows, "Nothing yet.") +
            '<p class="admin-hint act-note">From the search log, ' + escapeHtml(hallwayRangeLabel) + '. Who has found each duck, ever, is on the Overview.</p>';
        hwFillPics(el);
    }

    /* ---- what the views' buttons and boxes do */
    document.addEventListener("click", e => {
        const t = e.target.closest("[data-hw-go],[data-hw-floor],[data-hw-spot],[data-hw-spot-searches],[data-hw-player],[data-hw-clear]");
        if (!t || !hwData) return;
        if (t.dataset.hwGo) { hwGo(t.dataset.hwGo); return; }
        if (t.dataset.hwFloor) { hwState.floor = t.dataset.hwFloor; renderHwSpots(); hwDrawMap(); return; }
        if (t.dataset.hwSpotSearches !== undefined) { hwState.searchSpot = t.dataset.hwSpotSearches; hwState.searchPlayer = ""; hwState.searchStatus = ""; renderHwSearches(); hwGo("searches"); return; }
        if (t.dataset.hwPlayer !== undefined) { hwState.searchPlayer = t.dataset.hwPlayer; hwState.searchSpot = ""; hwState.searchStatus = ""; renderHwSearches(); hwGo("searches"); return; }
        if (t.dataset.hwClear) { hwState[t.dataset.hwClear] = ""; renderHwSearches(); return; }
        if (t.dataset.hwSpot !== undefined) {
            const key = t.dataset.hwSpot, s = key && hwData.log.spots.find(q => hwSpotKey(q) === key);
            hwState.spot = s ? key : null;
            if (s && String(s.level) !== hwState.floor) { hwState.floor = String(s.level); renderHwSpots(); } else { hwSpotTable(); hwSpotDetail(); }
            hwGo("spots"); hwDrawMap();
            const d = document.getElementById("hw-spot-detail"); if (s && d) d.scrollIntoView({ block: "nearest", behavior: "smooth" });
        }
    });
    document.addEventListener("click", e => {
        if (!e.target || e.target.id !== "hw-map") return;
        const m = hwMarkAt(e); hwState.spot = m ? hwSpotKey(m.s) : null; hwSpotTable(); hwSpotDetail(); hwDrawMap();
    });
    document.addEventListener("change", e => {
        const k = e.target && e.target.dataset && e.target.dataset.hwSet; if (!k || !hwData) return;
        hwState[k] = e.target.value;
        if (k === "spotFloor" || k === "spotSort") hwSpotTable(); else if (k === "itemSort") renderHwItems(); else hwSearchList();
    });

    // The Games tab's way to the Pura Panic page.
    document.addEventListener("click", e => {
        const b = e.target.closest("[data-act-goto]");
        if (!b) return;
        const nav = document.querySelector('.chrome-nav-btn[data-panel="' + b.dataset.actGoto + '"]');
        if (nav) nav.click();
    });

    // The failed sign-ins, by address and by name (admin-activity.js has worked these out all along).
    function renderFailed(fl) {
        if (!actFailedEl) return;
        if (!fl || !fl.total) { actFailedEl.innerHTML = ""; return; }
        const rows = (list, key) => list.map(r => ({ label: r[key] || "—", n: r.n, tip: actPlural(r.n, "try", "tries") + ", last " + formatWhen(r.last) }));
        actFailedEl.innerHTML = '<div class="act-grid">' +
            actCard("Failed sign-ins by address", actBars(rows(fl.byIp, "ip"), "None.")) +
            actCard("Failed sign-ins by name tried", actBars(rows(fl.byName, "username"), "None.")) +
        '</div>';
    }

    const RANGE_WORDS = {
        "24h": "in the past 24 hours",
        "today": "today",
        "week": "this week",
        "7d": "in the past 7 days",
        "30d": "in the past 30 days",
        "all": "in everything still kept",
    };

    function renderActivity(data) {
        activityRangeLabel = RANGE_WORDS[data.range] || "";
        renderVisitors(data.visitors, data.range, data.since);
        renderFailed(data.failedLogins);
        const c = data.counts || {};
        activitySummaryEl.innerHTML = "" +
            '<span class="admin-activity-stat"><strong>' + c.sessions + '</strong> ' + (c.sessions === 1 ? "session" : "sessions") + '</span>' +
            '<span class="admin-activity-stat"><strong>' + c.logins + '</strong> ' + (c.logins === 1 ? "sign-in" : "sign-ins") + '</span>' +
            '<span class="admin-activity-stat' + (c.failedLogins ? " is-warn" : "") + '"><strong>' +
                c.failedLogins + '</strong> failed</span>' +
            '<span class="admin-activity-stat"><strong>' + c.writes + '</strong> ' + (c.writes === 1 ? "change" : "changes") + '</span>' +
            '<span class="admin-hint">' + escapeHtml(activityRangeLabel) + '</span>' +
            (data.truncated ? '<span class="admin-hint">showing the most recent ' + c.events + '</span>' : "");

        if (!data.sessions.length) {
            activitySessionsEl.innerHTML = '<p class="admin-empty">No sessions recorded yet.</p>';
        } else {
            activitySessionsEl.innerHTML = data.sessions.map(s => '' +
                '<div class="chrome-list-row admin-row admin-activity-row">' +
                    '<div class="row-info">' +
                        '<h3>' + escapeHtml(s.username) + '</h3>' +
                        '<p class="row-creator"><span title="' + escapeHtml(formatWhenLocal(s.startedAt)) + '">' + escapeHtml(formatWhen(s.startedAt)) + '</span>' +
                            ' &middot; active for ' + escapeHtml(formatDuration(s.activeSeconds)) + '</p>' +
                    '</div>' +
                    '<div class="row-side">' +
                        '<span class="admin-activity-meta">' + s.writes + ' change' + (s.writes === 1 ? "" : "s") + '</span>' +
                        '<span class="admin-activity-meta">' + escapeHtml(s.ip || "no address") + '</span>' +
                        '<span class="admin-activity-meta">' + escapeHtml(browserOf(s.agent)) + '</span>' +
                    '</div>' +
                '</div>').join("");
        }

        if (!data.events.length) {
            activityEventsEl.innerHTML = '<p class="admin-empty">Nothing logged yet.</p>';
        } else {
            activityEventsEl.innerHTML = data.events.map(e => {
                const what = e.type === "write"
                    ? e.method + " " + (e.endpoint || "") + (e.target ? " → " + e.target : "")
                    : (e.reason || e.note || "");
                return '' +
                    '<div class="chrome-list-row admin-row admin-activity-row' +
                        (e.type === "login-failed" ? " is-warn" : "") + '">' +
                        '<div class="row-info">' +
                            '<h3>' + escapeHtml(ACTIVITY_LABELS[e.type] || e.type) +
                                (e.username ? ' <span class="admin-you-tag">' + escapeHtml(e.username) + '</span>' : "") + '</h3>' +
                            (what ? '<p class="row-creator">' + escapeHtml(what) + '</p>' : "") +
                        '</div>' +
                        '<div class="row-side">' +
                            '<span class="admin-activity-meta" title="' + escapeHtml(formatWhenLocal(e.at)) + '">' + escapeHtml(formatWhen(e.at)) + '</span>' +
                            '<span class="admin-activity-meta">' + escapeHtml(e.ip || "") + '</span>' +
                        '</div>' +
                    '</div>';
            }).join("");
        }
    }

    /* Only the newest read is drawn (1 Oct 2026, night scan): "All" is the
       slow one, and a range changed back to "24h" while it was out was then
       painted over by it, under the 24h choice. */
    let activitySeq = 0;
    /* Emptied when the account changes (doLogout, resetAccountPanels): it
       holds every admin's addresses, and stayed in the page, hidden, under
       a non-owner signing in next. */
    function clearActivity() {
        activitySeq++;
        [activitySummaryEl, activitySessionsEl, activityEventsEl, actFailedEl, ...Object.values(actPaneEls)].forEach(el => { if (el) el.innerHTML = ""; });
        clearHallway();      // the Hallway section names players too (30 Nov 2026)
    }
    async function loadActivity() {
        if (!canReadActivity()) return;
        const mine = ++activitySeq;
        const used = adminToken;   // see lockOutFor
        /* Every tab says it is loading, not only the Admins tab (10 Oct
           2026): Overview, Features and Games kept the last range's
           figures under the new range's name until the read came back,
           and kept them for good when it failed. */
        activitySummaryEl.innerHTML = '<span class="admin-hint">Loading…</span>';
        Object.values(actPaneEls).forEach(el => { if (el) el.innerHTML = '<p class="admin-empty">Loading…</p>'; });
        try {
            const data = await Api.getAdminActivity(used, activityRangeEl && activityRangeEl.value);
            // Nor drawn for an account that is no longer an owner's: a read
            // landing after a sign-out would leave the log's addresses in
            // the hidden panel for whoever signs in next.
            if (mine !== activitySeq || !canReadActivity()) return;
            renderActivity(data);
        } catch (err) {
            if (mine !== activitySeq) return;
            if (err.status === 401) { lockOutFor(used); return; }
            const why = escapeHtml(err.message || "Couldn't load the activity log.");
            activitySummaryEl.innerHTML = '<span class="admin-hint">' + why + '</span>';
            activitySessionsEl.innerHTML = "";
            activityEventsEl.innerHTML = "";
            if (actFailedEl) actFailedEl.innerHTML = "";
            Object.values(actPaneEls).forEach(el => { if (el) el.innerHTML = '<p class="admin-empty">' + why + '</p>'; });
        }
    }

    if (activityRefreshBtn) activityRefreshBtn.addEventListener("click", loadActivity);
    if (activityRangeEl) activityRangeEl.addEventListener("change", loadActivity);

    /* ---------- Fallin' Furni: the run log ----------

       Everything on this panel comes from ff-runs.js in one request, already
       aggregated. The page formats; it does not calculate. That split is on
       purpose — a percentage worked out here and again in the endpoint is a
       percentage that will eventually disagree with itself.

       Loaded when the panel is first opened rather than on sign-in: it is the
       heaviest read on the page and most visits to the admin never look at
       it. */
    const ffRangeEl = document.getElementById("ff-range");
    const ffRefreshBtn = document.getElementById("ff-refresh-btn");
    const ffSummaryEl = document.getElementById("ff-summary");
    const ffChartsEl = document.getElementById("ff-charts");
    const ffLevelsEl = document.getElementById("ff-levels-table");
    const ffPlayersEl = document.getElementById("ff-players-table");
    const ffAddressesEl = document.getElementById("ff-addresses-table");
    const ffRunsEl = document.getElementById("ff-runs");
    const ffKeepEl = document.getElementById("ff-keep-days");

    // mm:ss, and h:mm:ss only once there is an hour to show.
    function ffClock(ms) {
        const total = Math.max(0, Math.round((ms || 0) / 1000));
        const h = Math.floor(total / 3600);
        const m = Math.floor((total % 3600) / 60);
        const s = total % 60;
        const pad = n => String(n).padStart(2, "0");
        return h ? h + ":" + pad(m) + ":" + pad(s) : m + ":" + pad(s);
    }

    function ffDate(iso) {
        const d = new Date(iso);
        if (isNaN(d)) return "—";
        // UTC with the label, as the Warren's other panels say a time.
        return formatWhen(iso);
    }

    /* The game's own words for how a round ended, said in English. An
       unrecognised token is shown as-is rather than hidden: a new ending
       added to the game should appear here as something odd to look up, not
       vanish into a blank cell. */
    /* Two generations of words. "time", "poi" and "quit" are what the game
       sends today — see endedBecause in js/room-game.js, and the "quit" that
       js/fallinfurni.js stamps on the round a player walks out of. The older
       four (seated/timeout/wrong/decoy) are from before the rules settled:
       nothing sends them now, but rows recorded then still carry them, and a
       range reaching back that far should read the same as one that does
       not. "poi" is the original's auto-kick chair — the one seat that ends
       the round the moment it is sat on — so it is named for what the
       player did, not for the internal role name. */
    const FF_WHY = {
        time: "Ran out of time",
        poi: "Sat on the auto-kick chair",
        quit: "Walked away",
        complete: "Finished",
        seated: "All seats taken",
        timeout: "Ran out of time",
        wrong: "Sat in the wrong seat",
        decoy: "Sat on a decoy"
    };
    const ffWhy = w => FF_WHY[w] || w || "—";

    // "Anonymous" is a real row, not a missing one: how many runs were NOT
    // signed in is the first thing anybody asks of a leaderboard game.
    const ffName = n => n || "Anonymous";

    function ffStat(n, one, many, warn) {
        return '<span class="admin-activity-stat' + (warn && n ? " is-warn" : "") + '">' +
            '<strong>' + n + '</strong> ' + (n === 1 ? one : many) + '</span>';
    }

    function ffRenderSummary(d) {
        const t = d.totals;
        const pct = t.finished ? Math.round((t.won / t.finished) * 100) : 0;
        ffSummaryEl.innerHTML =
            ffStat(t.runs, "run", "runs") +
            ffStat(t.players, "signed-in player", "signed-in players") +
            /* Only when there are any. A site where nobody plays signed out
               should not carry a permanent "0 named without signing in". */
            ((t.namedAnon || 0) ? ffStat(t.namedAnon, "named without signing in",
                "named without signing in") : "") +
            ffStat(t.levelsPlayed, "round played", "rounds played") +
            '<span class="admin-activity-stat"><strong>' + pct + '%</strong> of finished runs won</span>' +
            '<span class="admin-activity-stat"><strong>' + t.medianCleared + '</strong> levels cleared, typically</span>' +
            '<span class="admin-activity-stat"><strong>' + ffClock(t.medianMs) + '</strong> median run</span>' +
            '<span class="admin-activity-stat"><strong>' + t.bestCleared + '</strong> best run</span>' +
            ffStat(t.touch, "run on a touchscreen", "runs on a touchscreen") +
            ffStat(t.addresses || 0, "address", "addresses") +
            /* Warned, because it is the only figure here that is ever a
               reason to go and look at something. Zero shows nothing at all
               rather than "0 shared", which would read as a finding. */
            ((t.sharedAddresses || 0)
                ? ffStat(t.sharedAddresses, "address with several accounts",
                    "addresses with several accounts", true)
                : "") +
            ((t.noAddress || 0)
                ? ffStat(t.noAddress, "run with no address", "runs with no address")
                : "") +
            (d.truncated ? '<span class="admin-activity-stat is-warn"><strong>!</strong> only the newest runs are shown</span>' : "");
    }

    function ffRenderCharts(d) {
        const t = d.totals;
        const signedOut = t.runs - t.signedIn;
        /* Wrapped in .admin-visitor-grid, which is what makes the four of
           them sit side by side — the class on the container is only a
           margin. Without it they stack, and a month of daily bars pushes
           everything else off the bottom of the panel. */
        ffChartsEl.innerHTML = '<div class="admin-visitor-grid">' +
            '<div><h4 class="admin-visitor-head">Runs per day</h4>' +
                activityBars(d.byDay, "Nothing played yet.") + '</div>' +
            '<div><h4 class="admin-visitor-head">How runs ended</h4>' +
                activityBars(d.byOutcome.map(r => ({ label: ffOutcome(r.label), n: r.n })), "Nothing yet.") + '</div>' +
            '<div><h4 class="admin-visitor-head">Why rounds were lost</h4>' +
                activityBars(d.byWhy.map(r => ({ label: ffWhy(r.label), n: r.n })), "No rounds lost yet.") + '</div>' +
            '<div><h4 class="admin-visitor-head">Signed in?</h4>' +
                activityBars([
                    { label: "Signed in", n: t.signedIn },
                    { label: "Anonymous", n: signedOut }
                ], "Nothing yet.") + '</div>' +
            '</div>';
    }

    const FF_OUTCOME = { won: "Cleared every level", lost: "Out of lives", abandoned: "Walked away" };
    const ffOutcome = o => FF_OUTCOME[o] || o;

    function ffRenderLevels(d) {
        const body = ffLevelsEl.querySelector("tbody");
        if (!d.byLevel.length) {
            body.innerHTML = '<tr><td colspan="7" class="admin-empty">No rounds played yet.</td></tr>';
            return;
        }
        body.innerHTML = d.byLevel.map(l => {
            /* The clear rate is the number this table exists for, so it is
               also the one thing coloured: under half is a level most people
               do not get past. */
            const cls = l.clearPct < 50 ? " ff-bad" : (l.clearPct > 90 ? " ff-good" : "");
            return '<tr>' +
                /* The id under the name, quietly. Two rows can legitimately
                   show the same name now — a level renamed to something a
                   deleted one used to be called — and without the id there
                   would be no way to tell which was which. */
                '<td>' + escapeHtml(l.name) +
                    (l.id ? '<br><span class="admin-hint">' + escapeHtml(l.id) + '</span>' : "") + '</td>' +
                '<td class="ff-num">' + l.plays + '</td>' +
                '<td class="ff-num' + cls + '">' + l.clearPct + '%</td>' +
                '<td class="ff-num">' + ffClock(l.medianSeconds * 1000) + '</td>' +
                '<td class="ff-num">' + l.seatPct + '%</td>' +
                '<td class="ff-num">' + l.retries + '</td>' +
                '<td>' + (l.why.length
                    ? l.why.map(w => escapeHtml(ffWhy(w.label)) + " \u00d7" + w.n).join(", ")
                    : '<span class="admin-hint">Never lost</span>') + '</td>' +
            '</tr>';
        }).join("");
    }

    function ffRenderPlayers(d) {
        const body = ffPlayersEl.querySelector("tbody");
        if (!d.byPlayer.length) {
            body.innerHTML = '<tr><td colspan="7" class="admin-empty">Nobody has played yet.</td></tr>';
            return;
        }
        /* WHO THE ROW IS, in the three flavours ff-runs.js can tell apart.

           The distinction is the point of the column, so it is carried in the
           label rather than left to be inferred from a name: a checked Discord
           account, a habbo name somebody typed about themselves, and the rest.
           "said in the game" is doing real work — it is the difference between
           a name the site established and a name it was handed. */
        /* The Origins hotel, when it isn't the English one (30 Sept 2026):
           the same name on two hotels is two players, and without this they
           showed as two identical lines. */
        const hotelOf = (h) => (h && h !== "COM" ? " (" + escapeHtml(h) + ")" : "");
        const whoCell = (p) => {
            if (p.kind === "player") {
                return escapeHtml(p.name) +
                    (p.habbo ? ' <span class="admin-hint">as ' + escapeHtml(p.habbo) + hotelOf(p.hotel) + ' in the game</span>' : "");
            }
            if (p.kind === "habbo") {
                return escapeHtml(p.habbo) + hotelOf(p.hotel) +
                    ' <span class="admin-hint">said in the game, not signed in</span>';
            }
            return 'Anonymous <span class="admin-hint">(signed out, no score yet to number them)</span>';
        };
        body.innerHTML = d.byPlayer.map(p => '<tr>' +
            '<td>' + whoCell(p) + '</td>' +
            '<td class="ff-num">' + p.runs + '</td>' +
            '<td class="ff-num">' + p.best + '</td>' +
            '<td class="ff-num">' + Number(p.bestPoints || 0).toLocaleString("en-GB") + '</td>' +
            '<td class="ff-num">' + ffClock(p.totalMs) + '</td>' +
            '<td>' + escapeHtml(ffDate(p.first)) + '</td>' +
            '<td>' + escapeHtml(ffDate(p.last)) + '</td>' +
        '</tr>').join("");
    }

    /* ---- ADDRESSES.

       Every other table here groups by what the run SAYS about who played it.
       This one groups by where it came from, which is the only grouping that
       survives somebody signing in under a second name.

       The row that matters is the one with two or more accounts on it, so
       those are marked and sorted to the top by the endpoint. The marking is
       deliberately "worth a look" rather than "caught": everything in the
       hint above this table about families, halls and mobile networks is
       true, and a red flag on an office wifi point would be a false
       accusation the panel had no way to withdraw.

       Runs from before addresses were recorded have no address at all. They
       are shown as their own row and labelled, rather than dropped — a table
       that silently omitted them would read as "nobody played" for every
       range that reaches back past this change. */
    function ffRenderAddresses(d) {
        if (!ffAddressesEl) return;
        const body = ffAddressesEl.querySelector("tbody");
        const rows = d.byIp || [];
        /* The server sends addresses only to accounts that may see them
           (personal: false for the rest — see ff-runs.js), and an empty
           table would otherwise read as "nobody played". */
        if (d.personal === false) {
            body.innerHTML = '<tr><td colspan="7" class="admin-empty">Addresses are shown to owners and admins only.</td></tr>';
            return;
        }
        if (!rows.length) {
            body.innerHTML = '<tr><td colspan="7" class="admin-empty">No runs in this range.</td></tr>';
            return;
        }
        body.innerHTML = rows.map(a => {
            /* Two lists, kept apart. Accounts are what the site checked;
               habbo names are what people said. Merging them into one column
               of names would make an address look like it had six identities
               on it when it has one account and that account's own habbo name
               written underneath — the opposite of what this table is for. */
            const accounts = a.players.length
                ? a.players.map(p => escapeHtml(p.label) + ' <span class="admin-hint">×' + p.n + '</span>').join(", ")
                : '<span class="admin-hint">Nobody signed in</span>';
            const habbos = (a.habbos || []).length
                ? '<div class="admin-hint">In the game: ' +
                  a.habbos.map(h => escapeHtml(h.label) + ' ×' + h.n).join(", ") + '</div>'
                : "";
            const who = accounts + habbos;
            return '<tr>' +
                '<td>' + (a.ip
                    ? '<code>' + escapeHtml(a.ip) + '</code>' +
                      (a.shared ? ' <span class="admin-activity-stat is-warn"><strong>' + a.named + '</strong> accounts</span>' : "")
                    : '<span class="admin-hint">Not recorded</span>') + '</td>' +
                '<td>' + who + '</td>' +
                '<td class="ff-num">' + a.runs + '</td>' +
                '<td class="ff-num">' + a.anon + '</td>' +
                '<td class="ff-num">' + a.bestCleared + '</td>' +
                '<td>' + escapeHtml(ffDate(a.first)) + '</td>' +
                '<td>' + escapeHtml(ffDate(a.last)) + '</td>' +
            '</tr>';
        }).join("");
    }

    /* One run, with its rounds folded away inside a <details>. Everything is
       in the markup from the start rather than fetched when it opens: the
       rounds came down with the run, and sixty collapsed lists cost less than
       sixty requests would. */
    function ffRenderRuns(d) {
        if (!d.recent.length) {
            ffRunsEl.innerHTML = '<p class="admin-empty">No runs in this range.</p>';
            return;
        }
        ffRunsEl.innerHTML = d.recent.map(r => {
            const rounds = (r.levels || []).map((lv, i) =>
                '<tr>' +
                    '<td class="ff-num">' + (i + 1) + '</td>' +
                    '<td>' + escapeHtml(lv.name) + (lv.retried ? ' <span class="admin-hint">(retry)</span>' : "") + '</td>' +
                    '<td>' + (lv.won ? '<span class="ff-good">Cleared</span>' : '<span class="ff-bad">' + escapeHtml(ffWhy(lv.why)) + '</span>') + '</td>' +
                    '<td class="ff-num">' + lv.seats + '/' + lv.seatsOf + '</td>' +
                    '<td class="ff-num">' + lv.seconds + 's of ' + lv.allowed + 's</td>' +
                    '<td class="ff-num">' + (lv.penalty ? "+" + lv.penalty + "s" : "—") + '</td>' +
                    '<td class="ff-num">' + Number(lv.points || 0).toLocaleString("en-GB") + '</td>' +
                '</tr>').join("");

            return '<details class="ff-run">' +
                '<summary>' +
                    /* Signed in shows the account; signed out shows the name
                       given in the game, marked with a question mark so the
                       row never reads as a checked identity. Neither means
                       "Anonymous" any more unless nothing was given at all. */
                    '<span class="ff-run-who">' +
                        (r.player ? escapeHtml(r.player)
                            : r.habbo ? escapeHtml(r.habbo) + (r.hotel && r.hotel !== "COM" ? " (" + escapeHtml(r.hotel) + ")" : "") + '<span class="admin-hint" title="Typed into the game, not signed in">?</span>'
                            : "Anonymous") +
                    '</span>' +
                    '<span class="ff-run-tag ff-' + escapeHtml(r.outcome) + '">' + escapeHtml(ffOutcome(r.outcome)) + '</span>' +
                    '<span class="ff-run-meta">' + r.cleared + ' cleared</span>' +
                    '<span class="ff-run-meta">' + Number(r.points || 0).toLocaleString("en-GB") + ' pts</span>' +
                    '<span class="ff-run-meta">' + ffClock(r.ms) + '</span>' +
                    '<span class="ff-run-meta">' + escapeHtml(ffDate(r.at)) + '</span>' +
                '</summary>' +
                '<div class="ff-run-body">' +
                    '<p class="admin-hint">' +
                        'Lives: ' + (r.lives ? r.lives.spent : 0) + ' spent, ' +
                        (r.lives ? r.lives.won : 0) + ' earned, ' +
                        (r.lives ? r.lives.left : 0) + ' left. ' +
                        (r.client && r.client.w ? r.client.w + "\u00d7" + r.client.h + " window" : "Window size not recorded") +
                        (r.client && r.client.touch ? ", touchscreen." : ".") +
                    '</p>' +
                    '<div class="ff-table-wrap"><table class="ff-table">' +
                        '<thead><tr><th class="ff-num">#</th><th>Level</th><th>How it ended</th>' +
                        '<th class="ff-num">Seats</th><th class="ff-num">Time</th>' +
                        '<th class="ff-num">Penalty</th><th class="ff-num">Points</th></tr></thead>' +
                        '<tbody>' + rounds + '</tbody>' +
                    '</table></div>' +
                '</div>' +
            '</details>';
        }).join("");
    }

    function ffRender(d) {
        if (ffKeepEl) ffKeepEl.textContent = String(d.keepDays || 60);
        ffRenderSummary(d);
        ffRenderCharts(d);
        ffRenderLevels(d);
        ffRenderPlayers(d);
        ffRenderAddresses(d);
        ffRenderRuns(d);
    }

    let ffLoaded = false;
    let recolourMounted = false;

    /* Counted, like the Missing Pieces panel's loads: a read still out when
       the session ends (see ffClear) must not draw the last account's run
       log — addresses and all — over the next one's panel. */
    let ffLoadGen = 0;
    // The range on screen: if another won't load, its figures don't stay under the new one's name (26 Dec 2026).
    let ffShown = null, puraShown = null;

    async function loadFallinFurni() {
        if (!adminToken) return;
        const gen = ++ffLoadGen;
        const used = adminToken, range = ffRangeEl && ffRangeEl.value;   // see lockOutFor
        ffSummaryEl.innerHTML = '<span class="admin-hint">Loading…</span>';
        try {
            const data = await Api.getFallinFurniRuns(used, range);
            if (gen !== ffLoadGen) return;
            ffRender(data);
            ffLoaded = true;
            ffShown = range;
        } catch (err) {
            if (gen !== ffLoadGen) return;
            if (err.status === 401) { lockOutFor(used); return; }
            if (ffShown !== range) ffClear();
            ffSummaryEl.innerHTML = '<span class="admin-hint">' +
                escapeHtml(err.message || "Couldn't load the run log.") + '</span>';
        }
    }

    /* The run log, emptied and marked unloaded. It was loaded once per page
       (ffLoaded), so after a log out, or a session running out, the tables
       stayed filled for whoever signed in next on the same tab: an owner's
       view of every player's address, read by a view-only account that the
       server would never have sent them to. Called by lockOut and doLogout;
       the next showing of the panel reads it again as the new account. */
    function ffClear() {
        ffLoadGen++;
        ffLoaded = false;
        ffShown = null;
        if (ffSummaryEl) ffSummaryEl.innerHTML = "";
        if (ffChartsEl) ffChartsEl.innerHTML = "";
        [ffLevelsEl, ffPlayersEl, ffAddressesEl].forEach(table => {
            const body = table && table.querySelector("tbody");
            if (body) body.innerHTML = "";
        });
        if (ffRunsEl) ffRunsEl.innerHTML = "";
    }

    if (ffRefreshBtn) ffRefreshBtn.addEventListener("click", loadFallinFurni);

    /* ---------- Pura Panic's figures (6 Oct 2026, the owner's: "make sure I
       can see cool data in there, even more so as the game is in beta").
       netlify/functions/pura-stats.js works everything out; this only draws
       it, with the Fallin' Furni page's pieces (ffStat, ffClock, ffDate,
       activityBars), so the two read alike. */
    const puraRangeEl = document.getElementById("pura-range");
    const puraRefreshBtn = document.getElementById("pura-refresh-btn");
    const puraSummaryEl = document.getElementById("pura-summary");
    const puraChartsEl = document.getElementById("pura-charts");
    const puraBoardEl = document.getElementById("pura-board-table");
    const puraPlayersEl = document.getElementById("pura-players-table");
    const puraGamesEl = document.getElementById("pura-games-table");
    const puraStateEl = document.getElementById("pura-state-pill");
    const puraKeepEl = document.getElementById("pura-keep-days");
    let puraLoaded = false;
    let puraLoadGen = 0;
    const puraNum = n => Number(n || 0).toLocaleString("en-GB");
    const puraBig = (n, words) => '<span class="admin-activity-stat"><strong>' + n + '</strong> ' + words + '</span>';

    // Who a row is, in the three kinds pura-stats.js tells apart.
    function puraWho(p) {
        if (p.kind === "rat" || (!p.kind && p.rat)) return "Guest Rat " + escapeHtml(String(p.rat || (p.name || "").replace(/^Guest Rat /, ""))) + ' <span class="admin-hint">played as a guest</span>';
        if (p.kind === "player" || (!p.kind && p.name)) return escapeHtml(p.name || "Someone");
        const habbo = p.habbo || (p.kind === "habbo" ? p.name : null);
        if (habbo) {
            return escapeHtml(habbo) + (p.hotel && p.hotel !== "COM" ? " (" + escapeHtml(p.hotel) + ")" : "") +
                ' <span class="admin-hint">signed out, proved by motto</span>';
        }
        return 'Anonymous <span class="admin-hint">(signed out, no score yet to number them)</span>';
    }

    function puraRender(d) {
        const t = d.totals;
        if (puraStateEl) puraStateEl.textContent = d.state === "live" ? "· Live" : "· In maintenance";
        if (puraKeepEl) puraKeepEl.textContent = d.keepDays || 180;
        puraSummaryEl.innerHTML =
            ffStat(t.games, "game finished", "games finished") +
            ffStat(t.starts, "game started", "games started") +
            puraBig(t.finishedPct + "%", "of started games finished") +
            /* Games saved on the way and never finished (10 Oct 2026):
               pura-stats.js now counts them apart from the finished ones,
               which is all the figures above and the medians below count. */
            (t.left !== undefined ? ffStat(t.left, "game left part-way", "games left part-way") : "") +
            ffStat(t.players, "signed-in player", "signed-in players") +
            ffStat(t.signedOutGames, "game signed out", "games signed out") +
            puraBig(puraNum(t.medianScore), "points, typically") +
            puraBig(t.medianLevel, "level reached, typically") +
            puraBig(ffClock(t.medianMs), "median game") +
            puraBig(puraNum(t.bestScore), "best score") +
            puraBig(t.topLevel + (d.maxLevel && t.topLevel >= d.maxLevel ? " (max speed)" : ""), "highest level") +
            puraBig(ffClock(t.longestMs), "longest game") +
            puraBig(puraNum(t.rows), "rows cleared") +
            puraBig(puraNum(t.pieces), "pieces placed") +
            puraBig(ffClock(t.playedMs), "played in all") +
            puraBig(t.rowsPerMin, "rows a minute") +
            ffStat(t.chains, "chain clear", "chain clears") +
            ffStat(t.resumed || 0, "game left and picked up again", "games left and picked up again") +
            ffStat(t.noRows, "game with no rows", "games with no rows", true) +
            puraBig(t.touchPct + "%", "on a touchscreen") +
            puraBig(t.darkPct + "%", "with the lights off") +
            puraBig(t.mutedPct + "%", "with the music muted") +
            (d.truncated ? '<span class="admin-activity-stat is-warn"><strong>!</strong> only the newest games are counted</span>' : "");
        puraChartsEl.innerHTML = '<div class="admin-visitor-grid">' +
            '<div><h4 class="admin-visitor-head">Games per day</h4>' + activityBars(d.gamesByDay, "Nothing played yet.") + '</div>' +
            '<div><h4 class="admin-visitor-head">Plays pressed per day</h4>' + activityBars(d.startsByDay, "Nothing started yet.") + '</div>' +
            '<div><h4 class="admin-visitor-head">Where games ended</h4>' + activityBars(d.byLevel, "Nothing yet.") + '</div>' +
            '<div><h4 class="admin-visitor-head">Clears</h4>' + activityBars(d.clears, "No rows cleared yet.") + '</div>' +
            '<div><h4 class="admin-visitor-head">How games ended</h4>' + activityBars(d.ended, "Nothing yet.") + '</div>' +
            '<div><h4 class="admin-visitor-head">Who played</h4>' + activityBars(d.signedIn, "Nothing yet.") + '</div>' +
            '<div><h4 class="admin-visitor-head">Played on</h4>' + activityBars(d.devices, "Nothing yet.") + '</div>' +
            '</div>';

        const board = puraBoardEl.querySelector("tbody");
        board.innerHTML = d.board.length ? d.board.map((r, i) => '<tr>' +
            '<td>' + (i + 1) + '</td>' +
            '<td>' + escapeHtml(r.name || "Someone") +
                (r.guest ? ' <span class="admin-hint">signed out</span>' : "") +
                (r.hidden ? ' <span class="admin-hint">hidden from the board (banned or no nickname)</span>' : "") + '</td>' +
            '<td class="ff-num">' + puraNum(r.score) + '</td>' +
            '<td class="ff-num">' + puraNum(r.rows) + '</td>' +
            '<td class="ff-num">' + (r.level || 1) + '</td>' +
            '<td class="ff-num">' + puraNum(r.pieces) + '</td>' +
            '<td class="ff-num">' + ffClock(r.ms) + '</td>' +
            '<td>' + ffDate(r.at) + '</td>' +
        '</tr>').join("") : '<tr><td colspan="8" class="admin-empty">Nobody is on the board yet.</td></tr>';

        const players = puraPlayersEl.querySelector("tbody");
        players.innerHTML = d.byPlayer.length ? d.byPlayer.map(p => '<tr>' +
            '<td>' + puraWho(p) + '</td>' +
            '<td class="ff-num">' + p.games + '</td>' +
            '<td class="ff-num">' + puraNum(p.best) + '</td>' +
            '<td class="ff-num">' + p.bestLevel + '</td>' +
            '<td class="ff-num">' + puraNum(p.rows) + '</td>' +
            '<td class="ff-num">' + ffClock(p.ms) + '</td>' +
            '<td>' + ffDate(p.first) + '</td>' +
            '<td>' + ffDate(p.last) + '</td>' +
        '</tr>').join("") : '<tr><td colspan="8" class="admin-empty">Nobody has played yet.</td></tr>';

        const games = puraGamesEl.querySelector("tbody");
        games.innerHTML = d.recent.length ? d.recent.map(g => '<tr>' +
            '<td>' + ffDate(g.at) + '</td>' +
            '<td>' + puraWho(g) + '</td>' +
            '<td class="ff-num">' + puraNum(g.score) + '</td>' +
            '<td class="ff-num">' + puraNum(g.rows) + '</td>' +
            '<td class="ff-num">' + g.level + '</td>' +
            '<td class="ff-num">' + ffClock(g.ms) + '</td>' +
            '<td>' + (g.clears || []).join(" / ") + '</td>' +
            '<td class="ff-num">' + g.chains + '</td>' +
            '<td>' + (g.ended === "quit" ? "Ended from pause" : g.ended === "closed" ? "Left mid-game (saved)" : "Topped out") + '</td>' +
            '<td>' + [g.touch ? "Touch" : "Keys", g.dark ? "lights off" : "", g.muted ? "muted" : ""].filter(Boolean).join(", ") + '</td>' +
        '</tr>').join("") : '<tr><td colspan="10" class="admin-empty">No games finished yet.</td></tr>';
    }

    async function loadPura() {
        if (!adminToken) return;
        const gen = ++puraLoadGen;
        const used = adminToken, range = puraRangeEl && puraRangeEl.value;   // see lockOutFor
        puraSummaryEl.innerHTML = '<span class="admin-hint">Loading…</span>';
        try {
            const data = await Api.getPuraStats(used, range);
            if (gen !== puraLoadGen) return;
            puraRender(data);
            puraLoaded = true;
            puraShown = range;
        } catch (err) {
            if (gen !== puraLoadGen) return;
            if (err.status === 401) { lockOutFor(used); return; }
            if (puraShown !== range) puraClear();
            puraSummaryEl.innerHTML = '<span class="admin-hint">' +
                escapeHtml(err.message || "Couldn't load Pura Panic's figures.") + '</span>';
        }
    }

    // Emptied on a log out or a lapsed session, as the Fallin' Furni log is.
    function puraClear() {
        puraLoadGen++;
        puraLoaded = false;
        puraShown = null;
        if (puraStateEl) puraStateEl.textContent = "";
        if (puraSummaryEl) puraSummaryEl.innerHTML = "";
        if (puraChartsEl) puraChartsEl.innerHTML = "";
        [puraBoardEl, puraPlayersEl, puraGamesEl].forEach(table => {
            const body = table && table.querySelector("tbody");
            if (body) body.innerHTML = "";
        });
    }

    if (puraRefreshBtn) puraRefreshBtn.addEventListener("click", loadPura);
    if (puraRangeEl) puraRangeEl.addEventListener("change", loadPura);
    if (ffRangeEl) ffRangeEl.addEventListener("change", loadFallinFurni);

    /* Running a furni scan is owner-only — see the handler in
       netlify/functions/furni-scan-local.js, which is where the rule
       actually lives. Everything here is presentation: a standard admin
       never sees a scan control rather than seeing one that 403s. They keep
       full use of the furni EDITOR (hide/remove/add by hand) — it is only
       starting a scan that is restricted. */
    function canScanFurni() {
        return currentUserRole === "owner";
    }

    /* ---------- our copy of FurniIndex's catalogue (2 Oct 2026) ----------

       It refreshes itself once a day (furni-catalogue.js, MAX_AGE_MS); this
       card says when it last did and fetches it now on the owner's say-so,
       so furni FurniIndex has just listed get their link, date and motto
       on the site without waiting for tomorrow. Owner-only, as the
       function's ?refresh=1 is — the same line as the scans. */
    const furniCatalogueCard = document.getElementById("furni-catalogue-card");
    const furniCatalogueBtn = document.getElementById("furni-catalogue-refresh-btn");
    const furniCatalogueStatus = document.getElementById("furni-catalogue-status");
    const catalogueWhen = ms => {
        const t = Number(ms);
        if (!Number.isFinite(t) || !t) return "";
        return new Date(t).toLocaleString("en-GB", {
            timeZone: "UTC", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false
        }).replace(",", "") + " UTC";
    };
    const catalogueLine = info => `${Number(info.count || 0).toLocaleString("en-GB")} furni, fetched ${catalogueWhen(info.fetchedAt)}. It refreshes itself once a day.`;
    let furniCatalogueAsk = 0;
    async function showFurniCatalogueInfo() {
        if (!furniCatalogueStatus) return;
        const mine = ++furniCatalogueAsk;
        try {
            const info = await Api.getFurniCatalogueInfo();
            if (mine === furniCatalogueAsk) furniCatalogueStatus.textContent = catalogueLine(info);
        } catch (e) {
            if (mine === furniCatalogueAsk) furniCatalogueStatus.textContent = "Couldn't read the catalogue just now.";
        }
    }
    if (furniCatalogueBtn) furniCatalogueBtn.addEventListener("click", async () => {
        if (!canScanFurni()) return;
        furniCatalogueBtn.disabled = true;
        furniCatalogueAsk++;   // an older read answering late mustn't overwrite this
        let before = null;
        try { before = await Api.getFurniCatalogueInfo(); } catch (e) { /* the count is a nicety */ }
        furniCatalogueStatus.textContent = "Fetching the catalogue from FurniIndex…";
        try {
            const after = await Api.refreshFurniCatalogue(adminToken);
            const gained = before && Number.isFinite(before.count) ? after.count - before.count : null;
            furniCatalogueStatus.textContent = `Refreshed: ${catalogueLine(after).replace(/ It refreshes itself once a day\.$/, "")}` +
                (gained > 0 ? ` ${gained} more than before.` : gained === 0 ? " Nothing new since the last copy." : "") +
                " Furni cards pick it up within about 3 minutes.";
        } catch (err) {
            if (err.status === 401) { lockOut(); return; }
            furniCatalogueStatus.textContent = (err && err.message) || "The refresh didn't work. Try again in a minute.";
        } finally {
            furniCatalogueBtn.disabled = false;
        }
    });

    /* A scan runs on the machine serving this page, so it can only be
       started from a page this machine is serving. Judged by hostname
       rather than by asking the server: the answer never changes for the
       life of the page, and a button that appears and then explains itself
       away after a round trip is worse than one that was never there.

       The server refuses regardless (netlify/functions/furni-scan-local.js
       returns 501 when NETLIFY_DEV is unset) — this only decides which of
       the two explanations the owner sees. */
    function isLocalSite() {
        return ["localhost", "127.0.0.1", "[::1]", "::1"].includes(location.hostname);
    }

    function updateFurniLocality() {
        const local = isLocalSite();
        if (furniScanLocalEl) furniScanLocalEl.hidden = !local;
        if (furniScanRemoteEl) furniScanRemoteEl.hidden = local;
    }

    // The activity log answers "what have my admins been doing", which is an
    // owner's question about their colleagues, not an admin's about
    // themselves. Same rule as the scan, named separately so the reason each
    // one is restricted stays legible.
    function canReadActivity() {
        return currentUserRole === "owner";
    }

    /* A view-only account can read every screen here and change nothing. The
       rule is enforced server-side — every write endpoint refuses them, see
       canWrite in netlify/functions/_auth.js — so everything below is about
       not showing somebody a page full of buttons that would only fail.

       Done with a class on <body> rather than by editing each of the dozen
       renderers that emit an Edit or Delete button: a blanket rule cannot be
       forgotten when the next list is added, whereas a per-renderer check
       silently isn't there.

       An Albus account reads as view-only HERE, which is exactly right —
       the archive, the events, the accounts and the settings are all
       read-only to it. The one place it is not is the atlas panel, and
       that exception is made in the stylesheet (body.is-albus, see
       css/wizard.css) rather than by weakening this: the blanket rule stays
       blanket, and the exception is one selector naming one panel. */
    function canWrite() {
        return currentUserRole === "owner" || currentUserRole === "admin";
    }

    // And the other half of that line: who may change the atlas.
    // Mirrors WRITE_SCOPES in netlify/functions/_auth.js, which is where the
    // rule is actually enforced.
    function canWriteWizard() {
        return canWrite() || currentUserRole === "wizard";
    }

    /* The greying-out in the CSS uses pointer-events: none, which stops a
       mouse but says nothing about tabbing to a button and pressing Enter —
       that still fires a click, on the button itself.

       So rather than keep a second copy of the list of disabled controls in
       here (two lists that would drift apart the first time either was
       edited), this asks the CSS: if the element the click landed on is
       pointer-inert, the stylesheet has already decided it is off, and the
       click is dropped. A mouse click can never reach such an element in the
       first place, so in practice this only ever fires for the keyboard. */
    document.addEventListener("click", e => {
        if (!document.body.classList.contains("is-viewer")) return;
        /* Never the sign-in box. Its Unlock button sits in an
           .admin-form-actions like any other form's, so the view-only
           greying caught it, and this then cancelled the one press a
           view-only account needed to sign back in after its session ran
           out. lockOut and doLogout now take the class off as well; this
           is the backstop for anything that puts the box up without them. */
        if (e.target.closest("#login-form")) return;
        const control = e.target.closest("button, a");
        if (!control || getComputedStyle(control).pointerEvents !== "none") return;
        e.preventDefault();
        e.stopPropagation();
    }, true);

    function applyRoleVisibility() {
        const owner = canScanFurni();
        document.body.classList.toggle("is-viewer", !canWrite());
        /* The two launch dates, read-only to a view-only account (2 Nov 2026,
           the bug scan): their Save and Clear were greyed, but the boxes
           took typing, and the date picker opened. */
        // And the Maintenance popup's message (4 Dec 2026, the bug scan).
        [launchAtInput, ffLaunchAtInput, maintenanceMessageEl].forEach(input => { if (input) input.readOnly = !canWrite(); });
        if (oneMoreBox) paintOneMore(oneMoreRows());
        // Lifts the blanket greying back off the atlas panel alone. See
        // canWrite above for why the exception lives in a class rather than
        // in the rule.
        document.body.classList.toggle("is-albus", currentUserRole === "wizard");
        // Site Health's Speed isn't open to an Albus account (speed-checks.js), so its tab isn't offered (26 Dec 2026).
        const speedTab = document.querySelector('[data-wr-tabs="errors"] [data-wr-tab="speed"]');
        if (speedTab) {
            speedTab.hidden = currentUserRole === "wizard";
            if (speedTab.hidden && speedTab.classList.contains("active") && window.WarrenTabs) window.WarrenTabs.show("errors", "errors");
        }
        if (activityNavBtn) activityNavBtn.hidden = !canReadActivity();
        if (hallwayNavBtn) hallwayNavBtn.hidden = !canReadActivity();      // owner-only, as Activity (30 Nov 2026)
        /* And what an owner's read left in it goes (10 Oct 2026, the bug
           scan). An account demoted while its session had run out signs
           back in as itself — not a switch, so resetAccountPanels never ran
           — and the log, every admin's addresses in it, stayed in the page. */
        if (!canReadActivity()) clearActivity();
        if (furniSidebar) furniSidebar.hidden = !owner;
        // Its page has nothing on it for anybody else.
        const furniNavBtn = document.getElementById("furni-nav-btn");
        if (furniNavBtn) furniNavBtn.hidden = !owner;
        // Its line is read when the Controls are first opened (PANEL_LOADS).
        if (furniCatalogueCard) furniCatalogueCard.hidden = !owner;
        /* The Players tab (js/admin-players.js, 29 Sept 2026) draws its
           write buttons and the owner's Forget from the role, so it is
           told when that is known or has changed; it empties anything an
           owner looked up there when the account is not one. */
        if (window.AdminPlayers) window.AdminPlayers.roleChanged();
        /* The account tab's change-password box stays for EVERY role, view
           only included: changing your own password is the "self" scope,
           which WRITE_SCOPES in _auth.js gives to all of them. Nothing here
           hides or greys it, and #self-password-btn is deliberately not in
           the is-viewer list in style.css. */
        if (owner) updateFurniLocality();
        // Only an owner has anything to poll for, and furni-scan-status
        // would just be an authenticated request answering "nothing" every
        // 2.5s for everyone else. An owner's polling starts with the
        // Controls, where its card is (PANEL_LOADS, 2 Nov 2026).
        if (!owner) stopFurniPolling();
        /* An Albus account opens on the one panel it came here to use.
           Landing on Mazes — a list it can read and not touch — would say
           the account was mostly broken rather than mostly elsewhere.
           Otherwise, whatever was open last time. */
        const opening = currentUserRole === "wizard" ? "wizard" : rememberedPanel();
        if (opening) showPanel(opening);
        /* Nothing to go back to, and the panel still showing is one this
           account may not open (10 Oct 2026, the bug scan: Activity, left up
           for a demoted owner signing back in) — the first panel instead. */
        else if (shownPanel && !navButtonShown(shownPanel)) showPanel("rooms");
    }

    /* A load that failed has to look different from a load that found
       nothing. Every list below has an empty state ("No messages yet.", "No
       contributors added yet.") and, before this, a failed read left either
       that or a blank box — both of which say something untrue about the
       data. These two write the failure where the list would have been, and
       one line across the top of the panel for the failure that matters
       most (the archive itself). Built with textContent: an error message
       can quote the server, and is not markup. */
    function showLoadFailure(listEl, message) {
        if (!listEl) return;
        listEl.innerHTML = "";
        const line = document.createElement("p");
        line.className = "admin-empty admin-form-error";
        line.setAttribute("role", "alert");
        line.textContent = message;
        listEl.appendChild(line);
    }

    let loadBannerEl = null;
    function showLoadBanner(message) {
        if (!adminContent) return;
        if (!loadBannerEl) {
            loadBannerEl = document.createElement("p");
            loadBannerEl.className = "admin-form-error admin-load-banner";
            loadBannerEl.setAttribute("role", "alert");
            loadBannerEl.style.padding = "10px 14px";
            loadBannerEl.style.margin = "0 0 12px";
            loadBannerEl.style.border = "1px solid currentColor";
        }
        loadBannerEl.textContent = message;
        /* At the top of the stage, the section's own scroller (26 Oct 2026).
           Put before the workshop's body, inside #admin-content, it sat above
           a rail and stage that are the whole height of their row, so it
           pushed both that far down under the status line: the foot of every
           list, and the floating Save bar, out of reach. */
        (adminContent.querySelector(".admin-stage") || adminContent).prepend(loadBannerEl);
    }
    function clearLoadBanner() {
        if (loadBannerEl) loadBannerEl.remove();
    }

    async function enterAdmin() {
        loginModal.classList.remove("open");
        adminContent.style.display = "block";
        /* Every top-bar menu shut (26 Oct 2026). Log out is pressed inside
           the account menu, which kept its .is-open under the sign-in box;
           signing back in with Enter (no click to close it) brought the
           workshop back with that menu hanging open over the section. */
        closeAdminTabs(null);
        if (adminRailEl) adminRailEl.style.display = "flex";
        if (adminSessionUserEl) {
            adminSessionUserEl.textContent = currentUsername || "";
            // Every role by its own name (1 Oct 2026): this said "Admin" for
            // View only and Albus accounts, which can't change anything.
            adminSessionUserEl.title = ROLE_LABELS[currentUserRole] || "Admin";
        }
        landingToggleEl.style.display = "flex";
        // Signed in onto Controls: its "Users" line read now that the card is shown (see readUsers).
        readUsers();
        if (launchAtEl) launchAtEl.style.display = "flex";
        if (ffLaunchAtEl) ffLaunchAtEl.style.display = "flex";
        if (ffToggleEl) ffToggleEl.style.display = "block";
        if (puraCardEl) puraCardEl.style.display = "flex";
        if (ratCardEl) ratCardEl.style.display = "flex";
        if (hallwayCardEl) hallwayCardEl.style.display = "flex";
        if (oneMoreCard) oneMoreCard.style.display = "flex";
        if (themeToggleEl) themeToggleEl.style.display = "flex";
        if (spotOrderEl) spotOrderEl.style.display = "flex";
        // "Reading the custom spotlights…" until loadLandingState brings them (29 Nov 2026).
        renderCustomSpots();
        /* The glyph palette used to be shown here, when it was a docked
           column of its own. It is a tab panel now: the strip is what login
           reveals (#admin-rail above) and the panel opens with its tab. */
        // The full records, not the packed public ones — the furni editor
        // works on coverage, hidden flags and the rest, none of which the
        // site's own payload carries.
        /* Caught here, and not left to the caller. By this line the login
           modal is already closed, so an error thrown out of here landed in
           the login form's catch and wrote itself into a modal nobody could
           see — and, because the loaders below never ran, left every other
           panel blank as well. From the stored-token path at the bottom of
           the file it was worse: an unhandled rejection and a silent, empty
           panel.

           A 401 is the session having gone between the token check and this
           read, and gets the same "Session expired" login as everywhere
           else. Anything else is the archive failing to load, which is said
           plainly in the panel and in the two lists it would have filled
           (an empty list would otherwise read as "No mazes yet — add the
           first one below", which is precisely the wrong thing to believe
           with the database briefly unreachable). Everything else still
           loads: the messages, bans and settings have nothing to do with
           whether the maze list came back. */
        clearLoadBanner();
        /* Only what the opening section needs (2 Nov 2026, the owner's "load
           times are typically quite slow"). Signing in used to read every
           section's data at once, ~25 requests, the second half of them
           queued behind the archive. Each section's own reads now go when
           it is first opened (loadForPanel, below); the badges read
           themselves (their own files); the settings are read alongside the
           archive rather than after it, as they set the switches and the
           theme. */
        lazyLoaded.clear();
        if (Date.now() - settingsTriedAt >= SWITCH_REREAD_MS) loadLandingState();
        const opensOn = currentUserRole === "wizard" ? "wizard" : (rememberedPanel() || shownPanel);
        if (opensOn) loadForPanel(opensOn);
        let archiveLoaded = false;
        const used = adminToken;   // see lockOutFor
        let archiveSettle;
        archiveReady = new Promise(resolve => { archiveSettle = resolve; });
        try {
            // With the deleted records' addresses — see readFullWithRetired.
            const [rooms, events] = await Promise.all([
                readFullWithRetired("rooms"),
                readFullWithRetired("events")
            ]);
            workingRooms = rooms;
            workingEvents = events;
            archiveLoaded = true;
            archiveLoadedOk = true;
            archiveSettle(true);
        } catch (err) {
            archiveSettle(false);
            if (err && err.status === 401) { lockOutFor(used); return; }
            workingRooms = [];
            workingEvents = [];
            archiveLoadedOk = false;
            showLoadBanner("Couldn't load the mazes and events" +
                (err && err.message ? " (" + err.message + ")" : "") +
                ". Nothing has been changed — reload the page to try again.");
        }
        /* Signed out while the archive was being read (10 Oct 2026, the bug
           scan): another tab's log out, or a 401 from a request already out.
           Carrying on set off every loader below with no token, each 401
           landing in lockOut again and writing "Session expired" over the
           box's own reason ("Signed out in another tab"). The next sign-in
           runs this again from the top. */
        if (!adminToken) return;
        if (archiveLoaded) {
            renderList("rooms");
            renderList("events");
        } else {
            ["rooms", "events"].forEach(key => {
                showLoadFailure(COLLECTIONS[key].listEl,
                    "Couldn't load the " + COLLECTIONS[key].plural.toLowerCase() + ". Reload the page to try again.");
            });
        }
        // Shows the opening section, whose reads loadForPanel has already set off.
        applyRoleVisibility();
    }

    /* Each section's reads, made the first time it is shown after a sign-in
       (2 Nov 2026). Cleared by enterAdmin, so signing in again, as somebody
       else or after the session ran out, reads afresh as it always did.
       Sections not here read for themselves: the archive (enterAdmin), the
       panels in files of their own (they watch their `hidden`), and the
       ones showPanel re-reads on every showing (Bans, the Console's
       contributors, the run logs). */
    const lazyLoaded = new Set();
    /* The archive as read at sign-in, for Missing Pieces' first opening
       (js/admin-dead-ends.js), which read all of it a second time. Waits for
       the read under way; null when it failed or nobody is signed in, and
       the panel reads its own. Copies of the lists, not the lists. */
    let archiveReady = null;
    window.AdminArchiveCopy = () => (archiveReady || Promise.resolve(false)).then(ok =>
        ok && archiveLoadedOk && adminToken ? { rooms: workingRooms.slice(), events: workingEvents.slice() } : null);
    const PANEL_LOADS = {
        wizard: () => openWizardPanel(),
        guides: () => openFilesPanel("guides"),
        whatsnew: () => openFilesPanel("whatsnew"),
        notifications: () => openFilesPanel("notifications"),
        origins: () => openFilesPanel("origins"),
        hosting: () => openFilesPanel("hosting"),
        ecshop: () => { if (window.AdminEcshopReload) window.AdminEcshopReload(); else openFilesPanel("ecshop"); },
        // Flowcharts (16 Dec 2026): its own page in a frame, signed in through
        // this page's Api and AdminToken (flowcharts.html, js/flowcharts.js).
        flowcharts: () => {
            const box = document.getElementById("fc-frame-box");
            if (!box || box.querySelector("iframe")) return;
            const f = document.createElement("iframe");
            f.className = "fc-frame";
            f.title = "Flowcharts editor";
            f.src = "flowcharts.html?v=4";
            box.appendChild(f);
        },
        activity: () => loadActivity(),
        hallwaydata: () => loadHallway(),
        admins: () => loadAdmins(),
        daily: () => { loadDaily(); if (window.AdminDailyPosts) window.AdminDailyPosts.open(); },
        // Each message row's Ban/Unban asks the ban list, and so does a
        // Missing Pieces lead's (js/admin-dead-ends.js, via bans-changed).
        messages: () => { loadContactMessages(); bansOnce(); },
        deadends: () => bansOnce(),
        /* The catalogue line and the scan's progress are both cards in the
           Controls. The scan status used to be polled from sign-in for two
           minutes, every 2.5 seconds, whichever section was open. */
        // The palette card's second row (read on sign-in until now).
        seasonal: () => loadSavedPalettes(),
        furni: () => {
            if (!canScanFurni()) return;
            showFurniCatalogueInfo();
            if (!furniPollTimer) startFurniPolling();
        }
    };
    function bansOnce() {
        if (lazyLoaded.has("bans-data")) return;
        lazyLoaded.add("bans-data");
        loadBans();
    }
    function loadForPanel(name) {
        if (!adminToken || lazyLoaded.has(name)) return;
        lazyLoaded.add(name);
        if (name === "bans") lazyLoaded.add("bans-data");
        if (PANEL_LOADS[name]) PANEL_LOADS[name]();
    }

    /* ---------- the atlas panel ----------

       js/admin-wizard.js is a separate file with its own state, and this is
       the whole of the join between them: it gets the session, the role and
       the shared furniture, and nothing else in this file knows it exists.
       Written as one handover rather than as a pile of globals so there is
       exactly one place to look when the two have to agree about something.

       The token is passed as a function, not a value. A session can be
       renewed or dropped while the panel is open, and a copy taken at
       start-up would be the old one for the rest of the sitting.

       Called on every enterAdmin, which includes signing back in after the
       session ran out. AdminWizard.init is safe to call twice: the second
       call swaps in this context and reloads, rather than building a second
       map engine with a second set of listeners (which is what it did, and
       every drag and keypress then ran twice). */
    /* Scripts and stylesheets fetched when a section first needs them (2 Nov
       2026). The atlas (map engine, editor, GIF maker: ~105KB compressed,
       with css/wizard.css another 27KB) and the Recolour editor (~43KB)
       were parsed on every visit to the Warren, though most visits open
       neither. In the order given, each after the last has run, as the
       <script> tags they replace were. One promise per file, so a second
       opening while they arrive waits for the same ones; a failure is
       forgotten, so the next opening tries again. */
    const lazyFiles = new Map();
    function loadFile(src) {
        if (!lazyFiles.has(src)) {
            const done = new Promise((resolve, reject) => {
                const css = /\.css(\?|$)/.test(src);
                const el = document.createElement(css ? "link" : "script");
                if (css) {
                    el.rel = "stylesheet";
                    el.href = src;
                } else {
                    el.src = src;
                    el.async = false;
                }
                el.onload = resolve;
                el.onerror = () => {
                    el.remove();
                    lazyFiles.delete(src);
                    reject(new Error("Couldn't load " + src.replace(/\?.*$/, "") + ". Check the connection and open the section again."));
                };
                /* A stylesheet goes before css/warren.css, where its <link>
                   was: the workshop's rules must still win a tie with it. */
                const before = css && document.querySelector('link[href^="css/warren.css"]');
                if (before) before.parentNode.insertBefore(el, before);
                else document.head.appendChild(el);
            });
            lazyFiles.set(src, done);
        }
        return lazyFiles.get(src);
    }
    function loadFiles(list) {
        return list.reduce((p, src) => p.then(() => loadFile(src)), Promise.resolve());
    }
    // Keep the ?v= numbers in step with the files, as the <script> tags were.
    const WIZARD_FILES = ["css/wizard.css?v=9", "js/wizard-map.js?v=5", "js/admin-wizard.js?v=8", "js/gif-encode.js?v=3", "js/wizard-gif.js?v=3"];
    /* css/wizard.css first: the editor catalogues every colour in the
       stylesheets it finds, and the atlas's were always among them. */
    const RECOLOUR_FILES = ["css/wizard.css?v=9", "js/recolour.js?v=2", "js/admin-recolour.js?v=8"];

    /* Sections that live in files of their own and mount themselves when
       they find their panel showing: fetched on first opening, and they
       take it from there. guide-text.js stays a <script>: the maze list and
       the formatting bar use it too. */
    const PANEL_FILES = {
        guides: ["js/guides-starter.js?v=2", "js/admin-guides.js?v=16"],
        // The Articles section's editor and its text format first (2 Nov 2026), which the log reads.
        whatsnew: ["js/article-text.js?v=15", "js/admin-articles.js?v=21", "js/admin-whats-new.js?v=9"],
        notifications: ["js/admin-notifications.js?v=4"],
        // Origins News (16 Dec 2026): the drafter, its text format and the Origins page look-alike.
        origins: ["js/origins-text.js?v=1", "js/origins-render.js?v=2", "js/admin-origins.js?v=7"],
        // Image Hosting (16 Dec 2026): pictures at /i/<folder>/<name>, with folders.
        hosting: ["js/admin-hosting.js?v=7"],
        // EC Shop (22 Dec 2026): the product code password, changes and record.
        ecshop: ["js/admin-ecshop.js?v=3"]
    };
    // A section's files without opening it (12 Dec 2026: Controls' Recently added reads What's New's records).
    window.AdminLoadPanelFiles = name => (PANEL_FILES[name] ? loadFiles(PANEL_FILES[name]) : Promise.resolve());
    function openFilesPanel(name) {
        const host = document.querySelector(`.admin-panel[data-panel="${name}"]`);
        const note = document.createElement("p");
        note.className = "admin-empty wr-lazy-note";
        note.textContent = "Loading…";
        if (host) host.appendChild(note);
        loadFiles(PANEL_FILES[name]).then(() => note.remove(), err => {
            lazyLoaded.delete(name);   // tried again on the next opening
            note.textContent = err.message;
            note.setAttribute("role", "alert");
        });
    }

    let wizardStarted = false;
    /* The atlas letters room names in Caveat exactly as /wizard does: without
       it the editor draws the map in a fallback serif, and what you arrange is
       meant to be what you get. Declared in css/style.css and served from
       /assets/fonts/ (no longer Google's, 16 Nov 2026); a declared face only
       downloads once something asks for it, so it is asked for here and not
       on every visit. Waited for, briefly: the map measures its labels once
       the font is in, and if it fails it goes on without. */
    function loadAtlasFont() {
        if (!document.fonts || !document.fonts.load) return Promise.resolve();
        const timeout = new Promise(resolve => setTimeout(resolve, 3000));
        const load = Promise.all([
            document.fonts.load("500 22px Caveat"),
            document.fonts.load("700 22px Caveat")
        ]).catch(() => {});
        return Promise.race([load, timeout]);
    }
    async function openWizardPanel() {
        const host = document.querySelector('.admin-panel[data-panel="wizard"]');
        const note = host && !wizardStarted ? document.createElement("p") : null;
        if (note) {
            note.className = "admin-empty wr-lazy-note";
            note.textContent = "Loading the atlas…";
            host.appendChild(note);
        }
        try {
            await loadAtlasFont();
            await loadFiles(WIZARD_FILES);
        } catch (err) {
            lazyLoaded.delete("wizard");   // tried again on the next opening
            if (note) { note.textContent = err.message; note.setAttribute("role", "alert"); }
            return;
        }
        if (note) note.remove();
        if (!adminToken) return;
        startWizardPanel();
        wizardStarted = true;
        if (shownPanel === "wizard") AdminWizard.onShown();
    }

    function startWizardPanel() {
        if (typeof AdminWizard === "undefined") return;
        AdminWizard.init({
            api: Api,
            token: () => adminToken,
            canWrite: canWriteWizard,
            escapeHtml,
            lockOut,
            wireDropzone,
            confirm: showConfirmDialog,
            // Bound to the wizard folder here rather than at each of the
            // half-dozen call sites inside the panel: everything that panel
            // uploads belongs there, and a forgotten argument would be an
            // upload an Albus account is refused for reasons that would take
            // an afternoon to work out.
            uploadImage: (prefix, file) => uploadImageFile(prefix, file, "wizard")
        });
    }

    // ---------- image uploads ----------

    function readFileAsDataUrl(file) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.onerror = () => reject(new Error("Couldn't read that file."));
            reader.readAsDataURL(file);
        });
    }

    /* folder decides where the image is filed and, with it, who is allowed
       to put it there: "rooms" (the default — the archive) needs a full
       admin, "wizard" needs only the atlas scope, which is what lets an
       Albus account upload a room picture without gaining the run of the
       maze archive's storage. See FOLDER_SCOPES in
       netlify/functions/upload.js. */
    /* The most an upload may be, and it is the browser's job to know it.

       This has to match MAX_BYTES in netlify/functions/upload.js, and that
       limit is itself set by what Netlify will carry: a function's request
       payload caps at 6MB, and an image travels as base64 inside JSON, which
       is four bytes on the wire for every three of picture. So 4MB of image
       is about 5.5MB of request — the most that fits with room to spare.

       The check belongs HERE rather than only on the server because of what
       happens without it. Nothing stopped a thirty-megabyte PNG being read
       into a data URL, turned into a forty-megabyte string and posted in one
       piece; the server has to buffer the whole thing before it can reach
       the line that would have rejected it, and locally that is enough to
       take the dev server down with it. A limit you can only discover by
       exceeding it is not a limit, it is a trap. */
    const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;

    // What a picture is allowed to grow to before it is scaled down. Wide
    // enough for an illustration across the whole atlas sheet, and for a
    // room screenshot at more than life size.
    const MAX_UPLOAD_EDGE = 3000;

    const readableSize = bytes => bytes >= 1024 * 1024
        ? (bytes / 1024 / 1024).toFixed(1) + "MB"
        : Math.max(1, Math.round(bytes / 1024)) + "KB";

    /* Brings an oversized picture under the limit by making it smaller, and
       says so, rather than refusing it.

       Refusing was the other option and it is worse for what this is for:
       the pictures being uploaded are illustrations and screenshots, they
       come off a camera or a canvas at whatever size that tool used, and
       "make it smaller yourself and come back" is a task nobody wants in
       the middle of laying out a map.

       The FORMAT is kept — a PNG stays a PNG — because the map's art is
       flat colour and pixel edges, and quietly re-encoding that as JPEG
       would soften every one of them. Only the dimensions come down, in
       steps, until it fits. */
    async function shrinkForUpload(file) {
        const bitmap = await createImageBitmap(file).catch(() => null);
        if (!bitmap) return null;

        const type = file.type === "image/jpeg" ? "image/jpeg" : "image/png";
        let scale = Math.min(1, MAX_UPLOAD_EDGE / Math.max(bitmap.width, bitmap.height));

        for (let attempt = 0; attempt < 6; attempt++) {
            const w = Math.max(1, Math.round(bitmap.width * scale));
            const h = Math.max(1, Math.round(bitmap.height * scale));
            const canvas = document.createElement("canvas");
            canvas.width = w;
            canvas.height = h;
            const ctx2d = canvas.getContext("2d");
            ctx2d.imageSmoothingQuality = "high";
            ctx2d.drawImage(bitmap, 0, 0, w, h);

            const blob = await new Promise(res => canvas.toBlob(res, type, 0.92));
            if (!blob) return null;
            if (blob.size <= MAX_UPLOAD_BYTES) {
                bitmap.close && bitmap.close();
                return { blob, width: w, height: h };
            }
            // Still too big: take another 25% off and try again.
            scale *= 0.75;
        }
        bitmap.close && bitmap.close();
        return null;
    }

    async function uploadImageFile(prefix, file, folder) {
        let toSend = file;
        let notice = "";

        if (file.size > MAX_UPLOAD_BYTES) {
            const original = readableSize(file.size);
            const smaller = await shrinkForUpload(file);
            if (!smaller) {
                throw new Error(`That image is ${original}, and the most that can be uploaded is `
                    + `${readableSize(MAX_UPLOAD_BYTES)}. It couldn't be scaled down automatically — `
                    + `save it smaller and try again.`);
            }
            toSend = new File([smaller.blob], file.name, { type: smaller.blob.type });
            notice = `That image was ${original}, over the ${readableSize(MAX_UPLOAD_BYTES)} limit — `
                + `uploaded at ${smaller.width}×${smaller.height} (${readableSize(toSend.size)}) instead.`;
        }

        const dataUrl = await readFileAsDataUrl(toSend);
        const result = await Api.uploadImage(adminToken, prefix, toSend.name, dataUrl, folder);
        /* Handed back rather than announced from in here. Every caller shows
           its own progress in its own place — a little "Uploading…" beside
           the field being filled — and there is no one banner for this to
           put a message in. Callers that have somewhere to say it, say it;
           the rest ignore it and the upload simply works. */
        if (notice) result.notice = notice;
        return result;
    }

    /* For the panels that live in files of their own (js/admin-guides.js):
       the same upload, shrinking included, so a guide picture that is too
       big is handled exactly as a maze picture is. */
    window.AdminUpload = (prefix, file, folder) => uploadImageFile(prefix, file, folder);

    function blobKeyFromUrl(url) {
        const m = /\/\.netlify\/functions\/image\?key=([^&]+)/.exec(url || "");
        return m ? decodeURIComponent(m[1]) : null;
    }

    // Fire-and-forget cleanup delete, used everywhere an image is being
    // discarded/replaced (bookend removal, gallery row removal, old-version
    // pruning, room/event deletion). Unlike every other admin-gated call in
    // this file, these used to swallow every error including a 401 — a
    // session expiring mid-edit would fail the delete silently, leaving the
    // orphaned blob in storage with no indication anything went wrong.
    // Routed through the same lockOut() the rest of the file uses instead.
    //
    // …and then taken back out of it. Every caller is a BACKGROUND job that
    // nobody is waiting on (a save's clean-up, a discarded edit, an orphaned
    // upload), and each can finish after the session it started in has
    // ended: a delete sent after a log out, or with a token that a change of
    // password had just retired, came back 401 and threw the sign-in box up
    // over a perfectly good session — or over the login screen itself. So a
    // failure here is never a lockOut. A session that really has expired is
    // found by the next thing the admin does, which does lock out. The
    // callers that wait on the database first (freshReferencedKeys) check
    // that the same person is still signed in before they get here.
    //
    // A 409 is the server refusing to delete a picture a record still uses
    // (upload.js answers { inUse: true }: another maze, event or guide took
    // it on after this page last looked). That is not a failure at all —
    // the picture is meant to stay — so it is left, silently, and above all
    // never read as a signed-out session. Api._write surfaces it as
    // err.status 409 (and err.data.inUse, where js/api.js passes the body
    // on); either is enough. A 503 is upload.js unable to ask the database
    // whether anything uses the picture, so it keeps it: the same outcome,
    // left the same way.
    function deleteImageSafe(key) {
        if (!adminToken) return;
        Api.deleteImage(adminToken, key).catch(err => {
            if (err && (err.status === 409 || err.status === 503 || (err.data && err.data.inUse))) return; // kept: leave it
            /* anything else: see above */
        });
    }

    /* ---------- deleting pictures only once the record agrees ----------

       Removing a picture in the maze/event form used to delete it from
       storage THERE AND THEN — a gallery row, an older version, the
       entrance or finish, a related image, the bookend bumped by "Delete
       it". The record still pointed at it until Save. So pressing Cancel, a
       failed save, or simply closing the tab left the stored record naming a
       picture that no longer existed: a broken image on the live site, for
       an edit that was never made.

       Now the form keeps a list instead. Every removal (and every
       replacement) QUEUES the old key on the form, and nothing is deleted
       until a save has actually succeeded — and even then only the keys that
       no longer appear anywhere in the saved record, nor in any other loaded
       maze or event (a thumbnail field can be pointed at another record's
       picture by hand, and deleting that would break the other one).

       Only keys this form is entitled to delete are ever deleted: ones the
       stored record held when the form opened, and ones uploaded while it
       was open. A picture added by address ("Add from URL", e.g. a Missing
       Pieces copy) and then removed again before saving belongs to nobody
       yet, and is left alone. */
    function imageKeysOf(record) {
        const keys = new Set();
        if (!record) return keys;
        const add = url => { const k = blobKeyFromUrl(url); if (k) keys.add(k); };
        const withOld = entry => {
            if (!entry) return;
            add(typeof entry === "string" ? entry : entry.image);
            if (typeof entry === "object") (entry.oldVersions || []).forEach(v => add(v && (typeof v === "string" ? v : v.image)));
        };
        add(record.thumb);
        add(record.spotlightImage);     // an event's own spotlight picture (17 Dec 2026)
        withOld(record.entrance);
        withOld(record.finish);
        (record.gallery || []).forEach(withOld);
        (record.relatedImages || []).forEach(r => add(r && (typeof r === "string" ? r : r.image)));
        return keys;
    }

    // Every picture key any loaded maze or event still points at.
    function allReferencedKeys() {
        const keys = new Set();
        workingRooms.concat(workingEvents).forEach(item => imageKeysOf(item).forEach(k => keys.add(k)));
        return keys;
    }

    /* The same, but asked of the database at the moment of deciding.

       workingRooms/workingEvents are the lists read at sign-in. Another
       admin (or this one, in a second tab) can have pointed a record at a
       picture since — a thumbnail aimed at somebody else's room, a Missing
       Pieces copy added by URL — and "not in my copy of the archive" is not
       "not used". Deleting a blob is the one thing here that cannot be
       undone, so it is checked against the stored records as they are now,
       the same full read the panel loads with, just before any delete.

       The loaded lists are counted too, which can only make it more
       careful. If the read fails, the answer is null and the caller deletes
       NOTHING: an orphan left in storage costs a few kilobytes, a picture
       deleted from under a live record is a broken maze. */
    /* Only ever called from background clean-up (see deleteImageSafe), so a
       401 is not a lockOut here either, and the answer is null — delete
       nothing — if the account signed in has changed while the read was
       out: logged out, or somebody else signed in on this tab. The same
       person with a new token (their own password change, or signing back
       in after the session ran out) carries on; the deletes that follow are
       synchronous, so they go with that person's current token. */
    async function freshReferencedKeys() {
        const who = currentUsername;
        if (!adminToken || !who) return null;
        let rooms, events;
        try {
            [rooms, events] = await Promise.all([Api.getRoomsFull(adminToken), Api.getEventsFull(adminToken)]);
        } catch (err) {
            return null;
        }
        if (!adminToken || currentUsername !== who) return null;
        const keys = allReferencedKeys();
        (rooms || []).concat(events || []).forEach(item => imageKeysOf(item).forEach(k => keys.add(k)));
        return keys;
    }

    // What an open form currently points at, drafts included.
    function formImageKeys(formEl) {
        if (!formEl || !formEl.classList.contains("is-open")) return new Set();
        const value = name => {
            const el = formEl.querySelector(`[name="${name}"]`);
            return el ? el.value : "";
        };
        return imageKeysOf({
            thumb: value("thumb"),
            spotlightImage: value("spotlightImage"),
            entrance: { image: value("entranceImage"), oldVersions: formEl._entranceOldVersions || [] },
            finish: { image: value("finishImage"), oldVersions: formEl._finishOldVersions || [] },
            gallery: formEl._galleryDraft || [],
            relatedImages: formEl._relatedDraft || []
        });
    }

    function queueImageDelete(formEl, url) {
        const key = blobKeyFromUrl(url);
        if (key && formEl && formEl._pendingDeletes) formEl._pendingDeletes.add(key);
    }

    function noteUpload(formEl, url) {
        const key = blobKeyFromUrl(url);
        if (key && formEl && formEl._sessionUploads) formEl._sessionUploads.add(key);
    }

    /* An upload that finished after the row it was for went away — removed,
       or promoted to the entrance/finish — while it was on its way up. The
       picture belongs to nothing and never will, so it is deleted at once
       rather than being written into whichever row now sits at the index it
       started from (which is what used to happen: the upload captured `i`,
       and by the time it landed draft[i] was a different room). */
    function dropOrphanUpload(url) {
        const key = blobKeyFromUrl(url);
        if (key && adminToken) deleteImageSafe(key);
    }

    /* THE LAST PICTURE CHOSEN WINS (26 Dec 2026, the second scan). A second one
       picked for the same place while the first was still uploading lost to
       whichever landed last. `slot` is the place, its file box or its row in a
       draft; the answer says whether this pick is still the newest for it. */
    const newestPick = new WeakMap();
    function pickFor(slot) {
        const pick = {};
        newestPick.set(slot, pick);
        return () => newestPick.get(slot) === pick;
    }

    /* Typing carried across a redraw of a gallery-style list (26 Dec 2026, the
       second scan). A batch redraws its list as each picture lands, and the
       cursor went from a name being typed. Call it before the redraw, and what
       it returns after; each row's `_entry` is the draft object it is for. */
    function holdTyping(listEl) {
        const el = document.activeElement;
        if (!el || !(el.tagName === "TEXTAREA" || (el.tagName === "INPUT" && /^(text|search)$/.test(el.type)))) return () => {};
        const inList = listEl.contains(el);
        const rowOf = (scope, sel) => { const r = el.closest(sel); return r && scope.contains(r) ? r._entry : null; };
        const entry = inList ? rowOf(listEl, "[data-index]") : null, version = inList ? rowOf(listEl, "[data-sub-index]") : null;
        const at = [el.selectionStart, el.selectionEnd, el.selectionDirection];
        return () => {
            let to = el.isConnected ? el : null;
            if (!to && entry) {
                let scope = Array.from(listEl.querySelectorAll("[data-index]")).find(r => r._entry === entry);
                if (scope && version) scope = Array.from(scope.querySelectorAll("[data-sub-index]")).find(r => r._entry === version);
                to = scope && Array.from(scope.querySelectorAll("input")).find(i => i.className === el.className);
            }
            if (!to || document.activeElement === to) return;
            to.focus({ preventScroll: true });
            if (to !== el) to.setSelectionRange(...at);
        };
    }

    /* A room picture replaced in place keeps that room's furni.

       Furni is recorded against the picture's ADDRESS, so a new upload in
       the same slot is, as far as the record is concerned, a different room
       with nothing in it — and the save's orphan pruning then dropped the
       old address's furni as belonging to no picture. Every hand-added
       piece in that room went with it. The entry moves to the new address
       instead; submitForm's furniPatch then sends the new key set and the
       old one null.

       The move is remembered too (_furniMoves: new address -> the address
       the record was opened at), so the save can say where it came from:
       the patch entry for the new address carries `from`, and rooms.js
       applies the admin's changes to whatever is stored at the old address
       NOW — a scan that finished that room while the form was open moves
       across with it rather than being lost. A record moved twice still
       names the address it was opened at. */
    // The furni list redrawn if the form's rooms changed — see _syncFurniRooms.
    function syncFurniRooms(formEl) {
        if (formEl && typeof formEl._syncFurniRooms === "function") formEl._syncFurniRooms();
    }

    function moveFurniKey(formEl, oldUrl, newUrl) {
        const draft = formEl && formEl._furniDraft;
        if (!draft || !oldUrl || !newUrl || oldUrl === newUrl || !draft[oldUrl]) return;
        const moves = formEl._furniMoves || (formEl._furniMoves = new Map());
        if (!draft[newUrl]) {
            draft[newUrl] = draft[oldUrl];
            moves.set(newUrl, moves.get(oldUrl) || oldUrl);
        }
        moves.delete(oldUrl);
        delete draft[oldUrl];
        if (formEl._renderFurni) formEl._renderFurni();
    }

    /* ---------- furni, saved piece by piece ----------

       A save sends each room it changed as { base, draft }: the room's
       record as this form opened it, and as the admin left it. rooms.js
       applies only the difference to the record stored at that moment
       (netlify/functions/_furni-merge.js), so a furni scan that rewrote the
       room while the form was open keeps what it found, and the admin's
       adds, removals and Hide/Show land on top.

       It used to send the room's whole record, which replaced the stored
       one: hide one false positive in a room the scan had just redone, and
       every new detection in that room went.

       mergeFurniRecord and furniPieceKey are _furni-merge.js's mergeRecord
       and pieceKey, repeated here for putting a refused save's changes
       back on top of the newer record (applyFurniRescue). Keep them in
       step; see that file for why a piece is keyed by its furni, its icon
       and where it stands. */
    const furniOwn = (o, k) => !!o && Object.prototype.hasOwnProperty.call(o, k);
    const furniIsObj = v => !!v && typeof v === "object" && !Array.isArray(v);
    const FURNI_UNSAFE = new Set(["__proto__", "constructor", "prototype"]);

    function furniPieceKey(f) {
        if (!furniIsObj(f)) return "";
        const what = f.url || f.className || f.name || "";
        const at = Array.isArray(f.at) ? f.at.join(",") : "";
        return what + "|" + (f.icon || "") + "|" + at;
    }

    function furniKeyed(items) {
        const seen = new Map();
        return (Array.isArray(items) ? items : []).map(f => {
            const k = furniPieceKey(f);
            const n = (seen.get(k) || 0) + 1;
            seen.set(k, n);
            return [n === 1 ? k : k + "#" + n, f];
        });
    }

    function furniWithChanges(target, base, draft, skip) {
        const out = { ...(furniIsObj(target) ? target : {}) };
        const b = furniIsObj(base) ? base : {};
        const d = furniIsObj(draft) ? draft : {};
        new Set([...Object.keys(b), ...Object.keys(d)]).forEach(k => {
            if (FURNI_UNSAFE.has(k) || (skip && k === skip)) return;
            if (JSON.stringify(b[k]) === JSON.stringify(d[k])) return;
            if (furniOwn(d, k)) out[k] = d[k];
            else delete out[k];
        });
        return out;
    }

    function mergeFurniRecord(current, base, draft) {
        const cur = furniIsObj(current) ? current : null;
        const b = furniIsObj(base) ? base : {};
        const d = furniIsObj(draft) ? draft : {};
        const out = furniWithChanges(cur || {}, b, d, "items");
        const baseItems = new Map(furniKeyed(b.items));
        const draftItems = new Map(furniKeyed(d.items));
        const items = [];
        const kept = new Set();
        for (const [k, f] of furniKeyed(cur ? cur.items : [])) {
            if (baseItems.has(k) && !draftItems.has(k)) continue;
            items.push(baseItems.has(k) && furniIsObj(f) ? furniWithChanges(f, baseItems.get(k), draftItems.get(k)) : f);
            kept.add(k);
        }
        for (const [k, f] of draftItems) {
            if (!baseItems.has(k) && !kept.has(k)) items.push(f);
        }
        out.items = items;
        return out;
    }

    /* The furniPatch for a save. `original` is the furni as the form opened
       it, `draft` as the editor has it now, `keep` every picture address
       the saved record will still have (old versions included), `moves`
       the form's _furniMoves. Returns { patch, dropped }.

         - a room whose record changed: { base, draft }, with `from` when it
           was moved from another address (see moveFurniKey),
         - a record for a picture the maze no longer has (an orphan), or one
           removed from the draft: null, which rooms.js reads as "remove
           this picture's record". `dropped` counts the orphans. */
    function buildFurniPatch(original, draft, keep, moves) {
        const patch = {};
        let dropped = 0;
        for (const [image, record] of Object.entries(draft || {})) {
            if (!keep.has(image)) continue;
            if (JSON.stringify(record) === JSON.stringify(original[image])) continue;
            const from = moves && moves.get(image);
            const movedFrom = !furniOwn(original, image) && from && furniOwn(original, from) ? from : null;
            const entry = {
                base: movedFrom ? original[movedFrom] : (furniOwn(original, image) ? original[image] : null),
                draft: record
            };
            if (movedFrom) entry.from = movedFrom;
            patch[image] = entry;
        }
        for (const image of new Set([...Object.keys(original || {}), ...Object.keys(draft || {})])) {
            if (!keep.has(image)) {
                patch[image] = null;
                dropped++;
            } else if (!furniOwn(draft, image) && furniOwn(original, image)) {
                patch[image] = null;
            }
        }
        return { patch, dropped };
    }

    /* Every upload the maze/event form makes goes through here, for two
       reasons that both come down to an upload outliving the moment it was
       started in.

       Counted, so Save can refuse while one is still in flight (see
       uploadsPending). Pressed half-way through a batch of gallery files,
       Save used to write the record with the pictures that had landed so
       far and close the form — and the rest kept arriving, into a draft
       that no longer belonged to anything, and sat in storage for good.

       Tied to the form's opening, so an upload that lands after the form
       was closed, or reopened on a different record, is not written into
       whatever the form now holds. openForm gives every opening a fresh
       _openSession object; if the one this upload started under is not
       the one there now, the picture belongs to an edit that has gone —
       it is deleted again and the caller told to stop (a batch loop stops
       at the first such file rather than uploading the rest). */
    async function formUpload(formEl, prefix, file) {
        const session = formEl && formEl._openSession;
        if (!session) return uploadImageFile(prefix, file);
        session.uploads++;
        let result;
        try {
            result = await uploadImageFile(prefix, file);
        } finally {
            session.uploads--;
        }
        if (formEl._openSession !== session) {
            const key = blobKeyFromUrl(result && result.url);
            if (key && adminToken) deleteImageSafe(key);
            throw Object.assign(new Error("The form was closed before this upload finished, so it was not kept."), { stale: true });
        }
        /* Every caller writes the picture into its draft straight after
           this resolves, before a timer can run, so the floating bar's
           label is re-measured then (1 Oct 2026, final fixes): it stayed
           "Editing" after a gallery or bookend upload landed. */
        setTimeout(syncFloatingLabel, 0);
        return result;
    }

    function uploadsPending(formEl) {
        return !!(formEl && formEl._openSession && formEl._openSession.uploads > 0);
    }

    /* After a successful save: the queued keys this form may delete, plus
       anything uploaded during the edit that the saved record does not use
       (uploaded, then replaced again before saving), minus everything still
       referenced anywhere. Called with the sets captured before closeForm
       wipes them. "Anywhere" is asked of the database — see
       freshReferencedKeys — so this is async, and nothing waits on it. */
    async function flushPendingDeletes(pendingDeletes, sessionUploads, storedKeys) {
        const doomed = new Set();
        pendingDeletes.forEach(k => {
            if (storedKeys.has(k) || sessionUploads.has(k)) doomed.add(k);
        });
        sessionUploads.forEach(k => doomed.add(k));
        if (!doomed.size) return;
        const referenced = await freshReferencedKeys();
        if (!referenced) return;
        // Whatever an open form now points at is spared as well: the read
        // above took a moment, and a picture can be added by URL meanwhile.
        Object.keys(COLLECTIONS).forEach(other => formImageKeys(COLLECTIONS[other].formEl).forEach(k => referenced.add(k)));
        doomed.forEach(k => { if (!referenced.has(k)) deleteImageSafe(k); });
    }

    /* Throwing an edit away. Pictures uploaded during it were never saved
       into any record, so they would otherwise sit in storage for good —
       they are deleted here, as long as that is plainly safe: nothing loaded
       points at them, the other collection's open form is not using one, and
       no save of this form failed in a way that leaves it unknown whether
       the server stored it (a dropped connection or a server error can land
       AFTER the write — deleting then would break a saved record). The
       queued removals are simply forgotten: the stored record still uses
       those pictures.

       The bookkeeping is taken off the form at once, so the caller can
       close or reopen it straight away; the deciding and deleting happen
       after the database has been asked (freshReferencedKeys). Returns that
       promise, which only logout waits for — its deletes need the token. */
    async function discardFormUploads(key) {
        const formEl = COLLECTIONS[key] && COLLECTIONS[key].formEl;
        if (!formEl || !formEl._sessionUploads) return;
        const uploads = formEl._sessionUploads;
        formEl._sessionUploads = new Set();
        if (formEl._pendingDeletes) formEl._pendingDeletes.clear();
        if (formEl._saveAmbiguous || !adminToken || !uploads.size) return;
        const referenced = await freshReferencedKeys();
        if (!referenced) return;
        // Read after the await: by now this form may have been reopened and
        // be using one of these again (added back by URL), which spares it.
        Object.keys(COLLECTIONS).forEach(other => formImageKeys(COLLECTIONS[other].formEl).forEach(k => referenced.add(k)));
        uploads.forEach(k => { if (!referenced.has(k)) deleteImageSafe(k); });
    }

    /* ---------- what a refused (409) save leaves behind ----------

       See the 409 branch in submitForm for why. Both are keyed by
       "rooms:<id>" / "events:<id>", held for this page only, and dropped
       when the account changes (forgetRefusedEdits). */
    const refusedUploads = new Map();   // record -> Set of image keys
    const furniRescue = new Map();      // record -> { patch }
    const rescueKeyOf = (key, id) => key + ":" + id;

    function parkRefusedUploads(key, id, uploads) {
        if (!uploads || !uploads.size) return;
        const k = rescueKeyOf(key, id);
        const parked = refusedUploads.get(k) || new Set();
        uploads.forEach(u => parked.add(u));
        refusedUploads.set(k, parked);
    }

    // The next opening of the record takes them on as its own uploads, so
    // its Save or Cancel clears whatever it does not end up using.
    function takeParkedUploads(formEl, key, id) {
        const k = rescueKeyOf(key, id);
        const parked = refusedUploads.get(k);
        if (!parked || !formEl._sessionUploads) return;
        parked.forEach(u => formEl._sessionUploads.add(u));
        refusedUploads.delete(k);
    }

    /* The refused furni changes, laid back over the record as it is stored
       now — merged piece by piece, as rooms.js merges a save
       (mergeFurniRecord), not room by room. A room the other person ALSO
       changed keeps their changes and gains this admin's: it used to be
       replaced whole by this admin's copy, which undid theirs there. A
       room this admin's save removed is removed. Applied after the form's
       opening snapshot, so the form reads as changed and Cancel asks
       before throwing them away a second time.

       Every entry reads the draft as it was before any of them, so a
       moved room's null for its old address cannot remove the record the
       new address is built from; and the move is remembered, so the next
       save sends `from` as the refused one did.

       A null in the refused patch is NOT restored (28 Sept 2026). Those
       nulls only ever come from GALLERY changes in the refused save — a
       room removed, or a picture replaced in place — and the rescue does
       not bring gallery changes back: the form reopens on the other
       admin's record, with that room still in it. Deleting its furni
       from the draft anyway left the room on screen with its furni gone,
       and the next save sent `room: null`, so the server dropped the
       room's whole furni record — data loss the admin never saw. If the
       admin redoes the removal, the next save's orphan pruning
       (buildFurniPatch) works the nulls out from the gallery they
       actually have. The notice likewise counts only rooms the reopened
       record shows: a room restored under an address it does not show
       (a replacement the other save never had) is pruned on Save, so
       telling the admin it is "back" would be untrue. */
    function applyFurniRescue(formEl, key, id) {
        const k = rescueKeyOf(key, id);
        const rescue = furniRescue.get(k);
        const draft = formEl._furniDraft;
        if (!rescue || !draft) return;
        furniRescue.delete(k);
        const fresh = JSON.parse(JSON.stringify(draft));
        const moves = formEl._furniMoves || (formEl._furniMoves = new Map());
        const shown = rescueShownRooms(formEl);
        let restored = 0;
        for (const [image, entry] of Object.entries(rescue.patch)) {
            if (FURNI_UNSAFE.has(image)) continue;
            if (entry === null) continue;
            const here = furniOwn(fresh, image);
            const from = !here && entry.from && furniOwn(fresh, entry.from) ? entry.from : null;
            draft[image] = mergeFurniRecord(here ? fresh[image] : from ? fresh[from] : undefined, entry.base, entry.draft);
            if (from) moves.set(image, from);
            /* Only a room the rescue actually changed is counted (2 Oct
               2026, launch-eve scan). A save whose answer was lost (a
               timeout) has landed, so its retry is refused as "someone
               else's" — and the stored record already holds every change:
               the notice said they were "back" on rooms it left as they
               were, asking for a Save that had nothing to save. */
            if (shown.has(image) && JSON.stringify(draft[image]) !== JSON.stringify(here ? fresh[image] : undefined)) restored++;
        }
        if (formEl._renderFurni) formEl._renderFurni();
        if (!restored) return;
        formNotice(formEl, "Your furni changes from the refused save are back on " + restored +
            (restored === 1 ? " room" : " rooms") + ", on top of the other save's. Check them, then Save.");
    }

    // The room pictures the reopened form shows: the same set a Save keeps
    // furni for (entrance, finish, gallery, and their older versions), read
    // from the form as it stands, so it is the other admin's record.
    function rescueShownRooms(formEl) {
        const shown = new Set();
        const note = img => { if (img) shown.add(String(img).trim()); };
        const field = name => {
            const el = formEl.querySelector ? formEl.querySelector(`[name="${name}"]`) : null;
            return el ? el.value : "";
        };
        const withOld = (image, olds) => {
            note(image);
            (olds || []).forEach(v => note(v && v.image));
        };
        withOld(field("entranceImage"), formEl._entranceOldVersions);
        withOld(field("finishImage"), formEl._finishOldVersions);
        (formEl._galleryDraft || []).forEach(g => g && withOld(g.image, g.oldVersions));
        return shown;
    }

    /* On a log out or a change of account. The parked pictures are
       discarded as a Cancel would (only what nothing points at), with the
       token that uploaded them — so this is awaited by doLogout before it
       drops the token. */
    async function forgetRefusedEdits() {
        const parked = new Set();
        refusedUploads.forEach(set => set.forEach(u => parked.add(u)));
        refusedUploads.clear();
        furniRescue.clear();
        if (!parked.size || !adminToken) return;
        const referenced = await freshReferencedKeys();
        if (!referenced) return;
        Object.keys(COLLECTIONS).forEach(other => formImageKeys(COLLECTIONS[other].formEl).forEach(k => referenced.add(k)));
        parked.forEach(k => { if (!referenced.has(k)) deleteImageSafe(k); });
    }

    // Wraps a file input in a much larger drag-and-drop target instead of
    // leaving it as the browser's own tiny "Choose File" control — used for
    // every image upload on the page (thumbnail, entrance/finish, gallery
    // rooms, older versions). Wrapping in a <label> means clicking anywhere
    // in it still opens the native picker with zero extra JS; dropping a
    // file sets the input's own .files (via a real DataTransfer, the only
    // way to do that from script) and fires "change", so every existing
    // upload flow keyed off that input needs no changes at all.
    //
    // Dropping (or picking) a file only ever selects it — it never uploads
    // on its own. Flows with their own explicit Add/Upload button (the
    // gallery "+ Add" flows, bookend upload, older versions) upload only
    // once that button is actually pressed; wireThumbUpload's own change
    // handler is the one exception (it has no separate button to press),
    // unaffected either way by drag vs. click-to-browse.
    // Puts a dropzone's label back to its "drop something here" prompt.
    // wireDropzone swaps that for the chosen file's name on selection, which
    // is right while a file is waiting to be acted on — but wrong once it
    // has been uploaded and the zone is free again.
    function resetDropzoneText(fileInput) {
        const text = fileInput && fileInput.closest(".admin-dropzone")
            ? fileInput.closest(".admin-dropzone").querySelector(".admin-dropzone-text")
            : null;
        if (text) text.textContent = DROPZONE_PLACEHOLDER;
    }

    const DROPZONE_PLACEHOLDER = "Drag & drop an image here, or click to browse";

    function wireDropzone(fileInput) {
        if (!fileInput || fileInput.closest(".admin-dropzone")) return;
        const label = document.createElement("label");
        label.className = "admin-dropzone";
        const text = document.createElement("span");
        text.className = "admin-dropzone-text";
        const placeholder = DROPZONE_PLACEHOLDER;
        text.textContent = placeholder;

        fileInput.insertAdjacentElement("beforebegin", label);
        label.appendChild(fileInput);
        label.appendChild(text);

        fileInput.addEventListener("change", () => {
            const n = fileInput.files.length;
            text.textContent = n > 1 ? `${n} files selected` : n === 1 ? fileInput.files[0].name : placeholder;
        });

        ["dragenter", "dragover"].forEach(evt => label.addEventListener(evt, e => {
            e.preventDefault();
            label.classList.add("dragover");
        }));
        ["dragleave", "drop"].forEach(evt => label.addEventListener(evt, e => {
            e.preventDefault();
            label.classList.remove("dragover");
        }));
        label.addEventListener("drop", e => {
            const files = e.dataTransfer.files;
            if (!files.length) return;
            // A single-file input just takes the first file dropped even if
            // several were dragged in together; a multi-file one (the
            // gallery's own batch-upload input) keeps them all.
            const dt = new DataTransfer();
            if (fileInput.multiple) {
                Array.from(files).forEach(f => dt.items.add(f));
            } else {
                dt.items.add(files[0]);
            }
            fileInput.files = dt.files;
            fileInput.dispatchEvent(new Event("change", { bubbles: true }));
        });
    }

    // A room's older-version images are simpler than the room itself —
    // just an image + optional label, no bonus/run-through/entrance-finish
    // promotion — so they get their own lightweight normalizer, nested
    // inside normalizeGalleryEntry below rather than a full second copy of
    // normalizeGalleryEntry's shape.
    /* The three normalisers below spread the stored entry FIRST and then
       set the fields the editor understands. They used to build a fresh
       object from only those fields, so any other sub-key on an entry — one
       a later feature adds, or one written by a script — was silently
       dropped the next time anybody pressed Save on the record. */
    function normalizeOldVersionEntry(entry) {
        if (typeof entry === "string") return { image: entry, label: "" };
        return { ...entry, image: entry.image, label: entry.label || "" };
    }

    // Gallery entries used to be plain image path strings; the editor below
    // stores {image, label} objects instead so labels aren't tied to a
    // filename. Normalize both shapes so older seeded rooms keep working.
    //
    // Only the legacy STRING shape gets a label made up from its filename.
    // An object entry keeps the label it has, empty included: `label ||
    // derive(...)` turned a deliberately blank label back into "Room 12"
    // every time the maze was opened, so an untouched save quietly changed
    // the record.
    function normalizeGalleryEntry(entry) {
        if (typeof entry === "string") return { image: entry, label: deriveGalleryLabel(entry), bonus: false, runThrough: false, oldVersions: [] };
        return {
            ...entry,
            image: entry.image,
            label: entry.label == null ? "" : String(entry.label),
            bonus: !!entry.bonus,
            runThrough: !!entry.runThrough,
            oldVersions: (entry.oldVersions || []).map(normalizeOldVersionEntry)
        };
    }

    // Related Images are a flat {image, name} list — no ordering rules, no
    // bonus/run-through flags, no older versions. Deliberately a much
    // smaller thing than the room-by-room gallery above, since these are
    // extra pictures hung off a maze/event rather than part of its sequence.
    function normalizeRelatedEntry(entry) {
        if (typeof entry === "string") return { image: entry, name: "" };
        return { ...entry, image: entry.image || "", name: entry.name || "" };
    }

    /* "Add from URL" — for a picture that is already in the archive's own
       storage but in no record yet. The Missing Pieces panel copies a lead's
       screenshots into storage when it is accepted and lists the addresses,
       but the gallery and related images only took uploads, so there was
       nowhere to paste them. Only this site's own image address is accepted
       (/.netlify/functions/image?key=rooms/…), absolute or relative, and it
       is stored in exactly the relative shape an upload produces. Returns
       the address, or null with a reason. */
    function archiveImageFromUrl(raw) {
        const text = String(raw || "").trim();
        if (!text) return { error: "Paste an image address first." };
        let u;
        try { u = new URL(text, location.origin); } catch (e) { return { error: "That isn't an address." }; }
        const ours = u.origin === location.origin || /^(www\.)?mazerats\.net$/i.test(u.hostname);
        const key = u.searchParams.get("key") || "";
        if (!ours || u.pathname !== "/.netlify/functions/image" ||
            !/^rooms\/[A-Za-z0-9._\/ -]+$/.test(key) || key.includes("..")) {
            return { error: "Only this site's own archive images can be added by address — one starting /.netlify/functions/image?key=rooms/" };
        }
        return { url: `/.netlify/functions/image?key=${key}` };
    }

    // Mirrors wireGalleryEditor's shape (draft array on the form element,
    // re-render on every change) and reuses its row classes for styling, but
    // without the reordering, promotion and sub-panel machinery none of
    // which applies here.
    function wireRelatedEditor(formEl, uploadPrefix) {
        const listEl = formEl.querySelector(".admin-related-list");
        if (!listEl) return;
        const fileInput = formEl.querySelector(".admin-related-new-file");
        const status = formEl.querySelector(".admin-related-status");
        wireDropzone(fileInput);

        function renderRelatedList() {
            const draft = formEl._relatedDraft;
            if (!draft.length) {
                listEl.innerHTML = `<p class="admin-empty">No related images added yet.</p>`;
                return;
            }
            const typing = holdTyping(listEl);
            listEl.innerHTML = draft.map((r, i) => `
                <div class="admin-gallery-row" data-index="${i}">
                    <div class="admin-gallery-row-top">
                        <span class="admin-gallery-drag-handle admin-related-drag-handle" draggable="true" title="Drag to reorder">&#9776;</span>
                        <label class="admin-gallery-thumb admin-gallery-thumb-filled" style="background-image:url('${imgCdn(r.image, 100, 100, 55)}');">
                            <!-- Carries .admin-gallery-thumb-file too: that
                                 class is what hides the native control so
                                 the thumbnail itself is the click target. -->
                            <input type="file" class="admin-gallery-thumb-file admin-related-thumb-file" accept="image/png,image/jpeg,image/gif,image/webp">
                            <span class="admin-gallery-thumb-replace-text">Replace image</span>
                        </label>
                        <input type="text" class="admin-gallery-label admin-related-name" value="${escapeHtml(r.name || "")}" placeholder="Image name">
                    </div>
                    <div class="admin-gallery-actions-secondary">
                        <button type="button" class="admin-pill-btn admin-related-up" ${i === 0 ? "disabled" : ""} title="Move up">&#9650; Up</button>
                        <button type="button" class="admin-pill-btn admin-related-down" ${i === draft.length - 1 ? "disabled" : ""} title="Move down">&#9660; Down</button>
                        <button type="button" class="admin-pill-btn admin-pill-danger admin-related-remove" title="Remove">Remove</button>
                    </div>
                </div>
            `).join("");

            listEl.querySelectorAll(".admin-gallery-row").forEach(row => {
                const i = Number(row.dataset.index);
                row._entry = draft[i];
                row.querySelector(".admin-related-name").addEventListener("input", e => {
                    draft[i].name = e.target.value;
                });
                row.querySelector(".admin-related-remove").addEventListener("click", () => {
                    // Queued, not deleted: the saved record still uses it
                    // until Save — see imageKeysOf.
                    queueImageDelete(formEl, draft[i].image);
                    draft.splice(i, 1);
                    renderRelatedList();
                });

                // The order here is the order the photo icons appear in on
                // the public site, left to right.
                row.querySelector(".admin-related-up").addEventListener("click", () => {
                    if (i === 0) return;
                    [draft[i - 1], draft[i]] = [draft[i], draft[i - 1]];
                    renderRelatedList();
                });
                row.querySelector(".admin-related-down").addEventListener("click", () => {
                    if (i === draft.length - 1) return;
                    [draft[i + 1], draft[i]] = [draft[i], draft[i + 1]];
                    renderRelatedList();
                });

                // Drag to reorder, same handle-and-row arrangement the
                // room gallery uses. The Files guard matters for the same
                // reason it does there: dragging an image from the desktop
                // onto a row bubbles dragover/drop up here too, and without
                // it that would be read as a reorder from index 0 — the
                // getData call returns "" for a file drag, and Number("")
                // is 0 rather than NaN.
                const dragHandle = row.querySelector(".admin-related-drag-handle");
                dragHandle.addEventListener("dragstart", e => {
                    e.dataTransfer.effectAllowed = "move";
                    e.dataTransfer.setData("application/x-mazerats-related", String(i));
                    row.classList.add("dragging");
                });
                dragHandle.addEventListener("dragend", () => row.classList.remove("dragging"));

                row.addEventListener("dragover", e => {
                    if (!e.dataTransfer.types.includes("application/x-mazerats-related")) return;
                    e.preventDefault();
                    e.dataTransfer.dropEffect = "move";
                    const before = e.clientY < row.getBoundingClientRect().top + row.offsetHeight / 2;
                    row.classList.toggle("drag-over-top", before);
                    row.classList.toggle("drag-over-bottom", !before);
                });
                row.addEventListener("dragleave", () => {
                    row.classList.remove("drag-over-top", "drag-over-bottom");
                });
                row.addEventListener("drop", e => {
                    if (!e.dataTransfer.types.includes("application/x-mazerats-related")) return;
                    e.preventDefault();
                    row.classList.remove("drag-over-top", "drag-over-bottom");
                    const from = Number(e.dataTransfer.getData("application/x-mazerats-related"));
                    if (!Number.isInteger(from) || from < 0 || from >= draft.length || from === i) return;
                    const before = e.clientY < row.getBoundingClientRect().top + row.offsetHeight / 2;
                    let to = before ? i : i + 1;
                    if (from < to) to--;
                    const [moved] = draft.splice(from, 1);
                    draft.splice(to, 0, moved);
                    renderRelatedList();
                });
                row.querySelector(".admin-related-thumb-file").addEventListener("change", async e => {
                    const file = e.target.files[0];
                    if (!file) return;
                    // The entry itself, not its index: the list can be
                    // reordered or have rows removed while this uploads.
                    const entry = draft[i], newest = pickFor(entry);
                    status.textContent = "Uploading…";
                    status.style.display = "block";
                    try {
                        const { url } = await formUpload(formEl, uploadPrefix, file);
                        const current = formEl._relatedDraft || [];
                        if (!current.includes(entry)) {
                            dropOrphanUpload(url);
                            status.textContent = "That image was removed while its new picture uploaded, so the upload was not kept.";
                            return;
                        }
                        if (!newest()) { dropOrphanUpload(url); return; }
                        noteUpload(formEl, url);
                        queueImageDelete(formEl, entry.image);
                        entry.image = url;
                        status.style.display = "none";
                        renderRelatedList();
                    } catch (err) {
                        if (err.status === 401) { lockOut(); return; }
                        if (newest()) status.textContent = err.message || "Upload failed.";
                    } finally {
                        // A retry with the same file (10 Oct 2026) — see wireBookendUpload.
                        if (newest()) e.target.value = "";
                    }
                });
            });
        }

        // Uploads the moment files land, rather than staging them behind an
        // "Add" button. The two-step version read as broken: choosing a file
        // changed nothing on screen except the dropzone's own label, so there
        // was no sign anything had happened until you found the separate
        // button below it. This is the same auto-upload the entrance/finish
        // fields already use — drop images, rows appear, name them in place.
        fileInput.addEventListener("change", async () => {
            const files = Array.from(fileInput.files).sort((a, b) =>
                a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" })
            );
            if (!files.length) return;

            status.style.display = "block";
            try {
                for (let f = 0; f < files.length; f++) {
                    status.textContent = files.length > 1
                        ? `Uploading ${f + 1} of ${files.length}…`
                        : "Uploading…";
                    const { url } = await formUpload(formEl, uploadPrefix, files[f]);
                    noteUpload(formEl, url);
                    // Named after the file to start with — a real name beats
                    // an empty box, and it's editable in the row right away.
                    formEl._relatedDraft.push({
                        image: url,
                        name: files[f].name.replace(/\.[a-z0-9]+$/i, "")
                    });
                    // Rendered per file, so a batch fills in visibly as it
                    // goes instead of sitting still until the last one lands.
                    renderRelatedList();
                }
                status.style.display = "none";
            } catch (err) {
                if (err.status === 401) { lockOut(); return; }
                status.textContent = err.message || "Upload failed.";
            } finally {
                // Cleared so re-picking the same file fires "change" again,
                // and the dropzone goes back to inviting the next drop
                // rather than naming the file it has already dealt with.
                fileInput.value = "";
                resetDropzoneText(fileInput);
            }
        });

        // A picture already in the archive's storage, by address — see
        // archiveImageFromUrl. Named from the last part of its key.
        const urlInput = formEl.querySelector(".admin-related-url");
        const urlBtn = formEl.querySelector(".admin-related-url-btn");
        if (urlInput && urlBtn) {
            const addFromUrl = () => {
                const got = archiveImageFromUrl(urlInput.value);
                status.style.display = "block";
                if (got.error) { status.textContent = got.error; return; }
                const draft = formEl._relatedDraft;
                if (draft.some(r => r.image === got.url)) { status.textContent = "That picture is already in the list."; return; }
                draft.push({ image: got.url, name: deriveGalleryLabel(got.url.split("/").pop()) });
                urlInput.value = "";
                status.style.display = "none";
                renderRelatedList();
            };
            urlBtn.addEventListener("click", addFromUrl);
            // Enter adds, and must not submit the maze — the same trap as
            // the gallery's own label field.
            urlInput.addEventListener("keydown", e => {
                if (e.key !== "Enter") return;
                e.preventDefault();
                addFromUrl();
            });
        }

        renderRelatedList();
    }

    /* What the furni scan found, per room image, with a way to correct it —
       and to add furni the scan will never find.

       Scanning is confident but not infallible — a sprite that shares enough
       pixels with whatever is behind it can land a false hit — so each
       detection can be hidden (kept in the record but not shown on the site)
       or removed outright. Hiding is the safer of the two: a rescan will
       find a false positive again, and a hidden one stays hidden with its
       reasoning visible, where a removed one silently comes back.

       The other direction is adding by hand, which is the only way to record
       furni the scan cannot see: anything under a lighting effect (those
       images are skipped wholesale), anything mostly hidden behind something
       else, and every room in a maze nobody has scanned yet. Hand-added
       entries carry manual: true, which is what keeps them alive through a
       rescan — see tools/furni-scan-local.js, which merges
       them back over its own results rather than replacing them. */
    /* What makes one furni one furni.

       NOT the name. Habbo gives every colourway in a family the same one —
       four Armchairs, seven Heart Sofas, two Telephone Boxes, seventeen such
       names in the archive as it stands — and keying on it meant adding any
       one of them marked the whole family as already added, greyed the rest
       out, and had addFurni refuse them for good measure. The other colours
       simply could not be recorded.

       The catalogue tells them apart perfectly well: every variant has its
       own FurniIndex page and its own furni line. This is the same key
       furniKeyOf uses in js/home.js, which is what the reverse index and the
       archive's furni browser are built on, so the admin and the public site
       agree about what counts as one piece. */
    // className before name (1 Oct 2026): same-named colours ("Telephone
    // Box") are different furni, and one not yet on FurniIndex has no url.
    const furniKey = f => (f && (f.url || f.className || f.name)) || "";
    /* Whether two entries are the same furni, for the picker's "added" and
       addFurni's refusal (1 Oct 2026, night scan). Not furniKey equality: a
       furni added by hand before FurniIndex listed it is stored with no url
       (keyed by its classname), and once it IS listed the catalogue's row
       for it has a url — two keys for one furni, so the picker offered it
       again and addFurni recorded it twice in the same room. A url decides
       when both sides have one, a classname when both have that, and only
       then the key as before. */
    /* A classname first, and a url only compared by its letters (5 Oct
       2026). Since the catalogue moved to FurniIndex's new API it spells 124
       page links differently from the ones stored before (…/gate-(lockable)
       for …/gate-lockable, …/bar%2Fdesk for …/bardesk), and its classnames
       are all lower case where stored ones may not be (doorB) — either would
       have made a furni already in the room look new to the picker. */
    const pageOf = u => {
        let s = String(u || "");
        try { s = decodeURIComponent(s); } catch (e) { /* as it stands */ }
        return s.toLowerCase().replace(/^.*?\/furni\//, "").replace(/[^a-z0-9]+/g, "");
    };
    const sameFurni = (a, b) => {
        if (!a || !b) return false;
        if (a.className && b.className) return a.className.toLowerCase() === b.className.toLowerCase();
        if (a.url && b.url) return pageOf(a.url) === pageOf(b.url);
        return furniKey(a) === furniKey(b);
    };

    function wireFurniEditor(formEl, item) {
        const wrap = formEl.querySelector(".admin-furni-field");
        if (!wrap) return;
        const listEl = wrap.querySelector(".admin-furni-list");
        formEl._furniDraft = JSON.parse(JSON.stringify(item.furni || {}));
        // Which rooms are expanded. Every room starts collapsed to a single
        // tab: a scanned maze can run to a hundred-odd detections, which
        // buries the rest of the form. Kept out here because Hide and Remove
        // both re-render, and rebuilding from scratch would otherwise close
        // the room being worked on after every click.
        const openRooms = new Set();
        // Which room's "add by hand" picker is open, if any. Only ever one:
        // two open search boxes in a column of rooms is more noise than help,
        // and the results list is tall.
        let pickerFor = null;

        /* The picker's own search survives a re-render.

           Adding a furni calls render(), which rebuilds this whole list —
           and that used to throw the search box and its results away, so
           adding one item out of a set closed the results and the query had
           to be typed again for the next. A furni line is exactly the case
           where several get added at once, so that was the wrong default.

           Holding the query and the last result set here lets wirePicker
           put both back after every render. Deliberately NOT the picker's
           own DOM state read back out: the elements are destroyed by the
           rebuild, so the only place this can live is outside them. */
        let pickerQuery = "";
        let pickerResults = [];
        /* How far down the results list was scrolled (5 Oct 2026, the
           owner's): an add rebuilds the panel, and the redrawn list started
           back at the top, away from the furni just clicked. Read before the
           rebuild (addFurni), put back after the redraw (wirePicker), and
           forgotten when a new search starts. */
        let pickerScrollTop = 0;
        /* The search's own bookkeeping lives out here too (1 Oct 2026, night
           scan). It was inside wirePicker, so every render — an add, a Hide
           in another room — started a fresh counter and stranded the old
           picker's: a search still in its 250ms wait, or still out, when an
           add re-rendered landed in the old, detached results box. The new
           box kept the previous results under the new words ("sofa" over
           the chairs) with nothing pending. Now the newest search always
           draws into whichever picker is on screen (pickerView), and one
           still waiting is carried over to it. */
        let pickerSeq = 0;
        let pickerTimer = null;
        let pickerView = null;
        let pickerSearchFor = null;
        let pickerSearching = false;
        // Set by the two buttons that open the picker, so the render they
        // cause brings it into view — see revealPicker.
        let revealPickerNext = false;
        // Which pictures the list was last drawn for — see _syncFurniRooms.
        let shownRooms = "";
        const roomsSignature = rooms => JSON.stringify(rooms.map(r => [r.image, r.label]));

        // Room images in the order they appear on the site, so this reads in
        // the same order as the gallery above rather than by object key.
        //
        // The entrance and finish come from the FORM's fields, as the
        // gallery already came from its draft. They were read from the
        // stored record, so a replaced entrance still listed the old
        // picture's furni here, and the new one had no tab to add furni to
        // until the maze had been saved and reopened.
        function imagesInOrder() {
            const out = [];
            const field = name => {
                const el = formEl.querySelector(`input[name="${name}"]`);
                return el ? el.value.trim() : "";
            };
            const bookendImage = kind => formEl.querySelector(`input[name="${kind}Image"]`)
                ? field(kind + "Image")
                : ((item[kind] && item[kind].image) || "");
            const entranceImage = bookendImage("entrance");
            const finishImage = bookendImage("finish");
            if (entranceImage) out.push({ image: entranceImage, label: "Entrance" });
            (formEl._galleryDraft || item.gallery || []).forEach((g, i) => {
                if (g.image) out.push({ image: g.image, label: g.label || ("Room " + (i + 1)) });
            });
            if (finishImage) out.push({ image: finishImage, label: "Finish" });
            return out;
        }

        // A room with no record at all is a normal state now rather than an
        // absence — you can add furni to a room nothing has ever scanned —
        // so every write goes through this instead of assuming a record.
        function recordFor(image) {
            const draft = formEl._furniDraft;
            if (!draft[image]) draft[image] = { items: [] };
            if (!draft[image].items) draft[image].items = [];
            return draft[image];
        }

        function render() {
            const draft = formEl._furniDraft;
            // Every room image, not only the ones carrying a record: an
            // unscanned room still needs somewhere to add furni by hand.
            const rooms = imagesInOrder();
            shownRooms = roomsSignature(rooms);
            if (!rooms.length) {
                listEl.innerHTML = '<p class="admin-empty">Add some room images first — furni is recorded against them.</p>';
                return;
            }
            listEl.innerHTML = rooms.map(({ image, label }) => {
                const rec = draft[image] || {};
                const items = rec.items || [];
                const shown = items.filter(i => !i.hidden).length;
                let note = "";
                if (rec.skipped === "lighting-effects") {
                    note = '<p class="admin-hint">Skipped: this screenshot has lighting effects on it (' + escapeHtml(rec.roomColours) + ' colours), which shifts every pixel and makes exact matching impossible. Anything in it has to be added by hand.</p>';
                } else if (rec.error) {
                    note = '<p class="admin-hint">Failed: ' + escapeHtml(rec.error) + '</p>';
                } else if (!rec.scannedAt && !items.length) {
                    note = '<p class="admin-hint">Not scanned yet — you can still add furni by hand.</p>';
                }
                const open = openRooms.has(image);
                /* Only an open room's rows are drawn (1 Oct 2026, night scan).
                   A shut room's panel is display: none, but its rows were
                   built all the same — and with The Little Maze at 3,100
                   pieces over 102 rooms, every Hide, Remove or add rebuilt
                   all of them and made 3,100 pictures, each one fetched on
                   opening the maze although none could be seen. The rows of
                   a room are drawn when it is opened, which re-renders. */
                const rows = !open ? "" : items.map((f, i) => '' +
                    '<div class="admin-furni-item ' + (f.hidden ? "is-hidden" : "") + (f.manual ? " is-manual" : "") + '" data-image="' + escapeHtml(image) + '" data-index="' + i + '">' +
                        '<img src="' + escapeHtml(safeUrl(shownFurni(f.sprite || f.icon, f.className))) + '" alt="" loading="lazy" decoding="async">' +
                        '<span class="admin-furni-name">' + escapeHtml(f.name || "") + '</span>' +
                        // A hand-added entry has no coverage to report, and
                        // showing it as "0%" read as a failed match rather
                        // than as something deliberately put there.
                        '<span class="admin-furni-score">' + (f.manual ? "by hand" : Math.round((f.coverage || 0) * 100) + "%") + '</span>' +
                        '<button type="button" class="admin-pill-btn admin-furni-hide">' + (f.hidden ? "Show" : "Hide") + '</button>' +
                        '<button type="button" class="admin-pill-btn admin-pill-danger admin-furni-remove">Remove</button>' +
                    '</div>').join("");
                const picking = pickerFor === image;
                const summary = items.length ? shown + ' shown of ' + items.length : 'nothing yet';
                return '' +
                    '<div class="admin-furni-room' + (open ? " is-open" : "") + '">' +
                        '<div class="admin-furni-room-head">' +
                            // The whole head is the toggle, with the buttons
                            // inside it stopping the click so "Remove all"
                            // never doubles as a collapse.
                            '<button type="button" class="admin-furni-toggle" data-image="' + escapeHtml(image) + '" aria-expanded="' + open + '">' +
                                '<span class="admin-furni-caret" aria-hidden="true"></span>' +
                                /* The room this furni list belongs to, as a
                                   picture. The label is a filename, which
                                   says which room only if you happen to
                                   remember what that file looks like —
                                   whereas the whole job here is deciding
                                   whether a piece really is in THIS room.

                                   Fetched at the size it grows to on hover
                                   rather than at thumbnail size, so the
                                   enlarged look is the real picture and not
                                   a 40px one blown up. aria-hidden because
                                   the label beside it already names the
                                   room; a screen reader gains nothing from
                                   a second copy. */
                                (image
                                    ? '<img class="admin-furni-thumb" src="' + escapeHtml(imgCdn(image, 200, null, 60)) + '" alt="" aria-hidden="true" loading="lazy" decoding="async">'
                                    : '') +
                                '<strong>' + escapeHtml(label) + '</strong>' +
                                '<span class="admin-hint">' + summary + '</span>' +
                            '</button>' +
                            // On the head, not in the panel: a room tab is
                            // collapsed until you click it, so a control that
                            // only appears once it is open cannot tell you it
                            // is there in the first place. This opens the room
                            // and its picker in one go.
                            '<button type="button" class="admin-pill-btn admin-furni-add-head" data-image="' + escapeHtml(image) + '" title="Add furni to this room by hand">+ Add Furni</button>' +
                            (items.length ? '<button type="button" class="admin-pill-btn admin-pill-danger admin-furni-clear" data-image="' + escapeHtml(image) + '">Remove all</button>' : '') +
                        '</div>' +
                        '<div class="admin-furni-panel">' + note +
                            '<div class="admin-furni-items">' + rows + '</div>' +
                            '<div class="admin-furni-add">' +
                                '<button type="button" class="admin-pill-btn admin-furni-add-toggle" data-image="' + escapeHtml(image) + '">' + (picking ? "Done adding" : "+ Add furni by hand") + '</button>' +
                                (picking ? '' +
                                    '<div class="admin-furni-picker">' +
                                        '<input type="text" class="admin-furni-search" placeholder="Search by name or furni line…" autocomplete="off">' +
                                        '<p class="admin-hint admin-furni-picker-status">Type at least two letters — a furni line works too, like "alhambra".</p>' +
                                        '<div class="admin-furni-results"></div>' +
                                    '</div>' : '') +
                            '</div>' +
                        '</div>' +
                    '</div>';
            }).join("");

            listEl.querySelectorAll(".admin-furni-toggle").forEach(btn => {
                btn.addEventListener("click", () => {
                    const image = btn.dataset.image;
                    if (openRooms.has(image)) openRooms.delete(image);
                    else openRooms.add(image);
                    // Collapsing the room the picker is in closes the picker
                    // too, rather than leaving it live inside a shut panel.
                    if (!openRooms.has(image) && pickerFor === image) pickerFor = null;
                    render();
                });
            });
            listEl.querySelectorAll(".admin-furni-item").forEach(row => {
                const image = row.dataset.image;
                const idx = Number(row.dataset.index);
                row.querySelector(".admin-furni-hide").addEventListener("click", () => {
                    const f = draft[image].items[idx];
                    f.hidden = !f.hidden;
                    render();
                });
                row.querySelector(".admin-furni-remove").addEventListener("click", () => {
                    draft[image].items.splice(idx, 1);
                    render();
                });
            });
            listEl.querySelectorAll(".admin-furni-clear").forEach(btn => {
                btn.addEventListener("click", async () => {
                    const image = btn.dataset.image;
                    if (!await showConfirmDialog("Remove every furni recorded for this room image? A rescan would find the detected ones again, but anything added by hand would be gone for good.")) return;
                    draft[image].items = [];
                    render();
                });
            });
            listEl.querySelectorAll(".admin-furni-add-head").forEach(btn => {
                btn.addEventListener("click", () => {
                    const image = btn.dataset.image;
                    openRooms.add(image);
                    pickerFor = image;
                    pickerQuery = "";
                    pickerResults = [];
                    revealPickerNext = true;
                    render();
                });
            });
            listEl.querySelectorAll(".admin-furni-add-toggle").forEach(btn => {
                btn.addEventListener("click", () => {
                    const image = btn.dataset.image;
                    pickerFor = pickerFor === image ? null : image;
                    pickerQuery = "";
                    pickerResults = [];
                    // Opening the picker on a collapsed room would put it
                    // somewhere nobody can see.
                    if (pickerFor) openRooms.add(image);
                    revealPickerNext = !!pickerFor;
                    render();
                });
            });

            /* A search still waiting or out belongs to the picker it was
               typed into: one that has closed, or moved to another room with
               an empty box, must not have it land (see pickerSeq). */
            if (pickerFor !== pickerSearchFor) {
                pickerSearchFor = pickerFor;
                pickerSeq++;
                pickerSearching = false;
                clearTimeout(pickerTimer);
                pickerTimer = null;
            }
            if (pickerFor) wirePicker(pickerFor);
            if (revealPickerNext) {
                revealPickerNext = false;
                revealPicker(true);
            }
        }

        /* Bring the search into view when it opens (30 Sept 2026).

           The picker opens at the foot of its room's panel, under every furni
           the room already has — so on the last few rooms of a long maze it
           opened below the bottom of the stage, behind the floating Save bar,
           and every search began with scrolling down to find the box. The
           focus call in wirePicker cannot help: it has to use preventScroll
           (see there), and the browser's own "scroll into view" would only
           bring the input to the very edge anyway, with the results that
           arrive a moment later landing out of sight beneath it.

           So this scrolls the stage by hand, and only as far as it must: far
           enough that the box AND the room its results will need (the 220px
           scroller, .admin-furni-results) sit above the Save bar, but never so
           far that the box itself goes off the top. Called on opening
           (reserve=true: the results are not there yet, so their room is
           kept for them) and again whenever results are drawn. Smooth on
           opening, so the page is seen to move to the box rather than jump. */
        const RESULTS_ROOM = 260;
        function revealPicker(reserve) {
            const picker = listEl.querySelector(".admin-furni-picker");
            const stage = wrap.closest(".admin-stage");
            if (!picker || !stage) return;
            /* Under 860px the stage is overflow: visible and the PAGE scrolls
               (see the narrow block in css/style.css), so scrolling the stage
               did nothing there and the box opened out of sight as before.
               The window is scrolled instead, measured against the viewport
               less whatever stays pinned at its top (30 Sept 2026). */
            const ownScroll = /auto|scroll/.test(getComputedStyle(stage).overflowY);
            const scroller = ownScroll ? stage : window;
            /* What stays pinned: the workshop's top bar and the strip of sections
               under it, and its status line at the foot (css/warren.css, 25 Oct
               2026; the site header this used to measure is gone from the page). */
            const stuck = (sel) => [...document.querySelectorAll(sel)].filter((el) => /sticky|fixed/.test(getComputedStyle(el).position)).map((el) => el.getBoundingClientRect());
            let pinned = 0, foot = window.innerHeight;
            if (!ownScroll) {
                for (const r of stuck(".site-header, .wr-top, #admin-nav")) pinned = Math.max(pinned, r.bottom);
                for (const r of stuck(".wr-status")) foot = Math.min(foot, r.top);
            }
            const view = ownScroll ? stage.getBoundingClientRect() : { top: pinned, bottom: foot };
            const bar = document.querySelector(".admin-floating-actions.open");
            const floor = Math.min(view.bottom, bar ? bar.getBoundingClientRect().top : Infinity) - 12;
            const ceiling = view.top + 12;
            const input = picker.querySelector(".admin-furni-search");
            const box = picker.getBoundingClientRect();
            const top = (input || picker).getBoundingClientRect().top;
            const bottom = Math.max(box.bottom, reserve ? top + RESULTS_ROOM : box.bottom);
            let by = 0;
            if (bottom > floor) by = bottom - floor;
            if (top - by < ceiling) by = top - ceiling;
            if (Math.abs(by) < 1) return;
            const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
            scroller.scrollBy({ top: by, behavior: reserve && !reduce ? "smooth" : "auto" });
        }

        /* The search box inside one room's panel. Deliberately does NOT go
           through render() on each keystroke — that rebuilds the whole list
           and would take the focus (and the half-typed word) with it. Only
           the results container is redrawn. */
        function wirePicker(image) {
            const picker = listEl.querySelector(".admin-furni-picker");
            if (!picker) return;
            const input = picker.querySelector(".admin-furni-search");
            const status = picker.querySelector(".admin-furni-picker-status");
            const results = picker.querySelector(".admin-furni-results");

            /* Put the search back exactly as it was before the re-render,
               so adding one furni from a set of results leaves the rest
               sitting there to be added too. setSelectionRange keeps the
               caret at the end rather than selecting the whole query, which
               would make the next keystroke wipe it. */
            input.value = pickerQuery;
            /* preventScroll, because this input is brand new every render and
               focusing a new element makes the browser scroll it into view —
               which is a second, competing opinion about where the page
               should sit, fighting the one addFurni below is enforcing. */
            input.focus({ preventScroll: true });
            input.setSelectionRange(input.value.length, input.value.length);

            // pickerSeq rises with every search started, and a response is
            // only drawn if it is still the newest — otherwise a slow "ch"
            // landing after a fast "chair" would replace the right results
            // with stale ones. Held outside, with the timer: see pickerSeq.

            function drawResults(items) {
                if (!items.length) {
                    results.innerHTML = "";
                    status.textContent = "Nothing matches that.";
                    return;
                }
                // Read, not recordFor: opening the picker on a room must
                // not leave an empty record behind on a room nobody added to.
                const roomItems = (formEl._furniDraft[image] || {}).items || [];
                const already = { has: f => roomItems.some(x => sameFurni(x, f)) };

                /* Which of these results share a display name, so only those
                   have to carry their furni line as well.

                   Habbo gives a whole colourway family one name: four
                   Armchairs, seven Heart Sofas, two Gates (lockable). Left
                   as bare names they are four identical rows, and picking
                   the right one is guesswork — so the ones that clash say
                   which they are, and the rest stay as they were. */
                const nameCount = {};
                items.forEach(f => { nameCount[f.name] = (nameCount[f.name] || 0) + 1; });

                results.innerHTML = items.map((f, i) => {
                    const isAdded = already.has(f);
                    const line = nameCount[f.name] > 1 && f.className
                        ? '<span class="admin-furni-result-class">' + escapeHtml(f.className) + '</span>'
                        : '';
                    return '' +
                    '<button type="button" class="admin-furni-result' + (isAdded ? " is-added" : "") + '" data-index="' + i + '"' + (isAdded ? " disabled" : "") + '>' +
                        /* Lazy, because the result list is no longer capped —
                           a broad search draws three hundred rows, and every
                           icon is a request to api.furniindex.com. The pane is a
                           220px scroller (.admin-furni-results), so all but
                           the first handful are genuinely off screen and the
                           rest arrive as they are scrolled to. */
                        /* Not on Furni Index yet: its icon is the only picture
                           there is, so it has no fallback, and failing to load
                           greys the row out (markNoPicture). */
                        (f.notListed
                            ? '<img src="' + escapeHtml(safeUrl(pickerIcon(f))) + '" data-unlisted="1" alt="" loading="lazy" decoding="async">'
                            : '<img src="' + escapeHtml(safeUrl(pickerIcon(f))) + '" data-fallback="' + escapeHtml(safeUrl(shownFurni(f.icon, f.className))) + '" alt="" loading="lazy" decoding="async">') +
                        '<span class="admin-furni-result-name">' + escapeHtml(f.name || "") + line + '</span>' +
                        // A furni FurniIndex hasn't catalogued yet (1 Oct 2026),
                        // from Habbo's own list: it can still be added, by name
                        // and classname, and gets its link once it's listed.
                        '<span class="admin-hint">' + (isAdded ? "added" : f.notListed ? "Not on Furni Index yet" : escapeHtml((f.releaseDate || "").slice(0, 4))) + '</span>' +
                    '</button>';
                }).join("");
                results.querySelectorAll(".admin-furni-result").forEach(btn => {
                    btn.addEventListener("click", async () => {
                        const f = items[Number(btn.dataset.index)];
                        /* A furni with no picture can't be added (2 Oct 2026):
                           one clicked before its lazy icon has answered is
                           asked first, and added only if a picture arrives. */
                        if (f && f.notListed && !(await hasPicture(btn.querySelector("img")))) return;
                        addFurni(image, f);
                    });
                });
                const added = items.filter(f => already.has(f)).length;
                status.textContent = items.length + " match" + (items.length === 1 ? "" : "es")
                    + (added ? ` — ${added} added` : "")
                    + " — click to add, and keep clicking for more.";
                revealPicker(false);
            }

            // This picker is the one on screen now: the newest search draws
            // into it, whichever render it was started under.
            pickerView = {
                draw: drawResults,
                fail: message => {
                    results.innerHTML = "";
                    status.textContent = message;
                }
            };

            // Redraw whatever the last search found, so the results are
            // still there after adding one of them.
            if (pickerResults.length) {
                drawResults(pickerResults);
                results.scrollTop = pickerScrollTop;
            }
            // And say so if a newer one is still on its way (see pickerSeq).
            if (pickerTimer || pickerSearching) status.textContent = "Searching…";

            /* The request itself, lifted out of the debounce so that Enter
               below can run it immediately instead of duplicating it. */
            async function runSearch(q) {
                pickerTimer = null;
                const mine = ++pickerSeq;
                pickerSearching = true;
                status.textContent = "Searching…";
                try {
                    const data = await Api.getFurniCatalogue(q);
                    if (mine !== pickerSeq) return;
                    pickerSearching = false;
                    pickerResults = data.items || [];
                    if (pickerView) pickerView.draw(pickerResults);
                } catch (err) {
                    if (mine !== pickerSeq) return;
                    pickerSearching = false;
                    pickerResults = [];
                    if (pickerView) pickerView.fail(err.message || "Couldn't reach the furni catalogue.");
                }
            }

            /* One still waiting out its 250ms when this picker was drawn
               was the old picker's timer; it is started again here, from
               the words now in the box, so it lands in this one. */
            if (pickerTimer) {
                clearTimeout(pickerTimer);
                const q = pickerQuery.trim();
                pickerTimer = q.length >= 2 ? setTimeout(() => runSearch(q), 250) : null;
            }

            input.addEventListener("input", () => {
                const q = input.value.trim();
                pickerQuery = input.value;
                pickerScrollTop = 0;
                clearTimeout(pickerTimer);
                pickerTimer = null;
                if (q.length < 2) {
                    // And one already out is dropped when it lands.
                    pickerSeq++;
                    pickerSearching = false;
                    pickerResults = [];
                    results.innerHTML = "";
                    status.textContent = "Type at least two letters.";
                    return;
                }
                // Waits for a pause in typing: the catalogue is proxied and
                // cached, but it is still a request per keystroke otherwise.
                pickerTimer = setTimeout(() => runSearch(q), 250);
            });

            /* Enter searches, and must never reach the form.

               This input is rendered inside #rooms-form, and a form with a
               submit button in it submits when Enter is pressed in any text
               field. So typing a furni name and pressing Enter — the most
               natural thing there is to do in a search box — saved the maze
               and closed the editor, before the search had even run.

               preventDefault stops that. Running the search on the spot is
               what the keypress plainly meant, and it skips the 250ms
               debounce rather than swallowing the key and doing nothing,
               which would look just as broken from the outside. */
            input.addEventListener("keydown", e => {
                if (e.key !== "Enter") return;
                e.preventDefault();
                const q = input.value.trim();
                clearTimeout(pickerTimer);
                pickerTimer = null;
                if (q.length < 2) {
                    status.textContent = "Type at least two letters.";
                    return;
                }
                runSearch(q);
            });
        }

        /* Records one catalogue entry against a room image, in the same shape
           the scan writes, so the site needs to know nothing about where an
           entry came from (see renderFurniStrip in js/home.js). sprite is the
           first state/rotation's room-scale art — the scan uses whichever
           rotation it actually matched, and that is not a choice anyone can
           make for a furni that was never detected. */
        function addFurni(image, f) {
            const rec = recordFor(image);
            if ((rec.items || []).some(x => sameFurni(x, f))) return;
            rec.items.push({
                name: f.name,
                motto: f.motto || "",
                icon: f.icon,
                // A not-yet-catalogued furni has no sprite grid; it brings its
                // new-API picture instead (see furni-catalogue.js ?unlisted=1).
                sprite: (f.largeImages && f.largeImages[0] && f.largeImages[0][0]) || f.sprite || null,
                url: f.url || "",
                releaseDate: f.releaseDate || "",
                className: f.className || "",
                manual: true,
                addedAt: new Date().toISOString()
            });

            /* Keep the picker where it is on screen.

               Adding a furni puts a chip in the list ABOVE the search box, so
               the box and the results underneath it move down by exactly that
               chip's height — 25 to 32px, measured. The page never scrolls;
               the content grows and shoves the thing you are aiming at out
               from under the pointer, so the next furni you meant to click has
               moved by the time you click it. On a maze with a hundred rooms
               that happens on every single add.

               Nothing here can know the chip's height in advance — it depends
               on how long the furni's name is and whether it wraps — so it is
               measured rather than assumed: where the box was before the
               rebuild, where it is after, and the difference handed to the
               scroller. Which is what the browser's own scroll anchoring
               would do, if the whole list were not being replaced out from
               under it on every add. */
            const anchor = () => {
                const el = listEl.querySelector(".admin-furni-search");
                return el ? el.getBoundingClientRect().top : null;
            };
            // The admin's scroll container is .admin-stage, not the document —
            // body is overflow: hidden here. Falls back to the page for any
            // future layout that does not have one.
            /* And for the narrow one (26 Oct 2026): under 860px the stage is
               overflow: visible and the PAGE scrolls, as revealPicker above
               already allows for, so the drift was handed to a box that
               cannot scroll and the picker jumped by a chip on every add on
               a phone. Whichever of the two is actually scrolling gets it. */
            const stageEl = wrap.closest(".admin-stage");
            const scroller = stageEl && /auto|scroll/.test(getComputedStyle(stageEl).overflowY)
                ? stageEl : document.scrollingElement;
            const was = anchor();
            // And the results list's own scroll, which the rebuild resets.
            const resultsEl = listEl.querySelector(".admin-furni-results");
            pickerScrollTop = resultsEl ? resultsEl.scrollTop : 0;

            render();

            const now = anchor();
            if (scroller && was != null && now != null) {
                const drift = now - was;
                /* The page at once, not through html's scroll-behavior:
                   smooth (css/style.css), which would let the picker be seen
                   to slide away and back. */
                if (drift && scroller === stageEl) scroller.scrollTop += drift;
                else if (drift) window.scrollBy({ top: drift, behavior: "instant" });
            }
        }

        // So a picture replaced elsewhere in the form can redraw this list
        // once its furni has moved to the new address — see moveFurniKey.
        formEl._renderFurni = render;
        /* And redrawn when the form's room pictures change (10 Oct 2026, the
           bug scan). imagesInOrder reads the form as it stands, but only
           when this list is drawn, and nothing drew it on a gallery or
           bookend change: a room added, uploaded into, promoted to the
           entrance or removed kept the list as it was — no tab to add furni
           to the new picture, a tab still offered for the one removed —
           until something else redrew it. Only when the rooms it would
           list have changed (their pictures, order or names), so a Bonus
           press does not rebuild it (and pull the focus into an open
           picker). */
        formEl._syncFurniRooms = () => {
            if (formEl._renderFurni === render && roomsSignature(imagesInOrder()) !== shownRooms) render();
        };
        render();
    }

    /* `field` (17 Dec 2026): "thumb", or an event's own "spotlightImage",
       each in its own .admin-thumb-upload box marked data-pic with its name. */
    function wireThumbUpload(formEl, uploadPrefix, field = "thumb") {
        const box = formEl.querySelector(`.admin-thumb-upload[data-pic="${field}"]`) || formEl;
        const fileInput = box.querySelector(".admin-thumb-file");
        const textInput = box.querySelector(`input[name="${field}"]`);
        const status = box.querySelector(".admin-thumb-status");
        if (!fileInput || !textInput) return;
        wireDropzone(fileInput);
        fileInput.addEventListener("change", async () => {
            const file = fileInput.files[0];
            if (!file) return;
            const newest = pickFor(fileInput);
            status.textContent = "Uploading…";
            try {
                const { url } = await formUpload(formEl, uploadPrefix, file);
                if (!newest()) { dropOrphanUpload(url); return; }
                noteUpload(formEl, url);
                // The thumbnail it replaces goes on the after-save list.
                queueImageDelete(formEl, textInput.value);
                textInput.value = url;
                status.textContent = "Uploaded";
            } catch (err) {
                if (err.status === 401) { lockOut(); return; }
                if (newest()) status.textContent = err.message || "Upload failed.";
            } finally {
                // So the same file can be picked again to retry (10 Oct
                // 2026, the bug scan) — see wireBookendUpload.
                if (newest()) {
                    fileInput.value = "";
                    resetDropzoneText(fileInput);
                }
            }
        });
    }

    /* Another website's picture, said beside the event's Spotlight picture
       box as it is typed (18 Dec 2026, the bug scan; SPOT_CUSTOM_PIC_FAULT):
       it saved, and then never showed. submitForm refuses a new one. One
       stored before this says so when the form opens, and still saves. */
    function wireSpotlightPicture(formEl) {
        const box = formEl.querySelector('.admin-thumb-upload[data-pic="spotlightImage"]');
        const input = box && box.querySelector('input[name="spotlightImage"]');
        const status = box && box.querySelector(".admin-thumb-status");
        if (!input || !status) return;
        const say = () => {
            if (spotCustomPicOutside(input.value)) status.textContent = SPOT_CUSTOM_PIC_FAULT;
            else if (status.textContent === SPOT_CUSTOM_PIC_FAULT) status.textContent = "";
        };
        input.addEventListener("input", say);
        say();
    }

    // Entrance/Finish upload — the thumb itself is the upload/replace
    // target (click or drop a file directly onto it), auto-uploading the
    // instant a file lands rather than needing a separate explicit button —
    // same pattern as a gallery room's own thumb, see wireGalleryEditor's
    // per-row wiring, which this closely mirrors.
    function wireBookendUpload(formEl, kind, uploadPrefix) {
        const fileInput = formEl.querySelector(`.admin-${kind}-file`);
        const removeBtn = formEl.querySelector(`.admin-${kind}-remove`);
        const textInput = formEl.querySelector(`input[name="${kind}Image"]`);
        const status = formEl.querySelector(`.admin-${kind}-status`);
        const previewEl = formEl.querySelector(`.admin-${kind}-field .admin-gallery-thumb`);
        if (!fileInput) return;
        const thumbLabel = fileInput.closest(".admin-gallery-thumb");

        ["dragenter", "dragover"].forEach(evt => thumbLabel.addEventListener(evt, e => {
            e.preventDefault();
            thumbLabel.classList.add("dragover");
        }));
        ["dragleave", "drop"].forEach(evt => thumbLabel.addEventListener(evt, e => {
            e.preventDefault();
            thumbLabel.classList.remove("dragover");
        }));
        thumbLabel.addEventListener("drop", e => {
            const file = e.dataTransfer.files[0];
            if (!file) return;
            const dt = new DataTransfer();
            dt.items.add(file);
            fileInput.files = dt.files;
            fileInput.dispatchEvent(new Event("change", { bubbles: true }));
        });

        fileInput.addEventListener("change", async () => {
            const file = fileInput.files[0];
            if (!file) return;
            const newest = pickFor(fileInput);
            status.style.display = "block";
            status.textContent = "Uploading…";
            try {
                const { url } = await formUpload(formEl, uploadPrefix, file);
                if (!newest()) { dropOrphanUpload(url); return; }
                noteUpload(formEl, url);
                // Read now, after the upload: whatever is in the slot at
                // this moment is what is being replaced, furni and all.
                const was = textInput.value;
                queueImageDelete(formEl, was);
                textInput.value = url;
                moveFurniKey(formEl, was, url);
                if (previewEl) {
                    previewEl.style.backgroundImage = `url('${imgCdn(url, 100, 100, 55)}')`;
                    previewEl.classList.add("admin-gallery-thumb-filled");
                    previewEl.classList.remove("admin-gallery-thumb-empty");
                    const uploadText = previewEl.querySelector(".admin-gallery-thumb-upload-text");
                    if (uploadText) {
                        uploadText.className = "admin-gallery-thumb-replace-text";
                        uploadText.textContent = "Replace image";
                    }
                }
                if (removeBtn) removeBtn.disabled = false;
                status.style.display = "none";
                syncFurniRooms(formEl);
            } catch (err) {
                if (err.status === 401) { lockOut(); return; }
                if (newest()) status.textContent = err.message || "Upload failed.";
            } finally {
                /* Cleared (10 Oct 2026, the bug scan), as the gallery's batch
                   input is: a failed upload left the file chosen, and picking
                   the same file again to retry fired no "change" at all. */
                if (newest()) fileInput.value = "";
            }
        });

        if (removeBtn) {
            removeBtn.addEventListener("click", async () => {
                if (!await showConfirmDialog(`Remove the ${kind === "entrance" ? "Entrance" : "Finish"} image? It is deleted for good when you save.`)) return;
                queueImageDelete(formEl, textInput.value);
                textInput.value = "";
                if (previewEl) {
                    previewEl.style.backgroundImage = "";
                    previewEl.classList.add("admin-gallery-thumb-empty");
                    previewEl.classList.remove("admin-gallery-thumb-filled");
                    const replaceText = previewEl.querySelector(".admin-gallery-thumb-replace-text");
                    if (replaceText) {
                        replaceText.className = "admin-gallery-thumb-upload-text";
                        replaceText.textContent = "Drag or click to upload image";
                    }
                }
                removeBtn.disabled = true;

                // The image's own older-version history goes with it — an
                // empty slot with old versions attached doesn't mean anything.
                (formEl[`_${kind}OldVersions`] || []).forEach(v => queueImageDelete(formEl, v.image));
                formEl[`_${kind}OldVersions`] = [];
                formEl[`_${kind}OldVersionsExpanded`] = false;
                const refresh = formEl[`_render${kind}OldVersions`];
                if (refresh) refresh();
                syncFurniRooms(formEl);
            });
        }
    }

    // Promotes an image (either uploaded fresh or an existing gallery room,
    // see wireGalleryEditor's Entrance/End buttons) into the entrance or
    // finish bookend slot, updating that field's text input + label + live
    // preview thumbnail in place.
    function setBookendImage(formEl, kind, image, label) {
        const textInput = formEl.querySelector(`input[name="${kind}Image"]`);
        const labelInput = formEl.querySelector(`input[name="${kind}Label"]`);
        const previewEl = formEl.querySelector(`.admin-${kind}-field .admin-gallery-thumb`);
        const removeBtn = formEl.querySelector(`.admin-${kind}-remove`);
        if (textInput) textInput.value = image || "";
        if (labelInput) labelInput.value = label || (kind === "entrance" ? "Entrance" : "Finish");
        if (previewEl) {
            previewEl.style.backgroundImage = image ? `url('${imgCdn(image, 100, 100, 55)}')` : "";
            previewEl.classList.toggle("admin-gallery-thumb-filled", !!image);
            previewEl.classList.toggle("admin-gallery-thumb-empty", !image);
            const textEl = previewEl.querySelector(".admin-gallery-thumb-replace-text, .admin-gallery-thumb-upload-text");
            if (textEl) {
                textEl.className = image ? "admin-gallery-thumb-replace-text" : "admin-gallery-thumb-upload-text";
                textEl.textContent = image ? "Replace image" : "Drag or click to upload image";
            }
        }
        if (removeBtn) removeBtn.disabled = !image;
        syncFurniRooms(formEl);
    }

    // Older-version images for the Entrance/Finish bookend slots — same
    // idea as a gallery room's own Old Version toggle (see wireGalleryEditor)
    // but there's only ever one entrance and one finish, so the draft and
    // expanded-state live directly on formEl (`_entranceOldVersions` /
    // `_finishOldVersions`, `_entranceOldVersionsExpanded` / ...Expanded)
    // instead of a per-index Set. The render function is also stashed on
    // formEl (`_render${kind}OldVersions`) so promoteToBookend and the
    // bookend's own Remove button can refresh this panel after they change
    // formEl[`_${kind}OldVersions`] out from under it.
    /* Reordering a list of older versions. Two panels need this — the
       gallery rooms' and the entrance/finish bookends' — and they address
       their rows by different class prefixes so that one panel's buttons
       can't be picked up by the other's querySelectorAll while both are
       open on screen at once. Hence the prefix parameter rather than one
       fixed class.

       Up/Down only, no Top/Bottom: a room's older versions run to two or
       three, where the main gallery they sit inside runs to a hundred and
       earns the extra pair. */
    function oldVersionMoveButtonsHtml(prefix, index, total) {
        return `
            <button type="button" class="admin-pill-btn ${prefix}-subup" ${index === 0 ? "disabled" : ""} title="Move up">&#9650; Up</button>
            <button type="button" class="admin-pill-btn ${prefix}-subdown" ${index === total - 1 ? "disabled" : ""} title="Move down">&#9660; Down</button>
        `;
    }

    // The order here is the order the site steps through them behind the
    // "See older versions of this room" pill (see js/home.js), so this is
    // the whole feature — no other bookkeeping travels with a version.
    function moveOldVersion(list, from, to) {
        if (to < 0 || to >= list.length) return false;
        const [moved] = list.splice(from, 1);
        list.splice(to, 0, moved);
        return true;
    }

    function wireBookendOldVersions(formEl, kind, uploadPrefix) {
        const toggleBtn = formEl.querySelector(`.admin-${kind}-oldversions-toggle`);
        const container = formEl.querySelector(`.admin-${kind}-oldversions-container`);
        if (!toggleBtn || !container) return;

        function render() {
            const items = formEl[`_${kind}OldVersions`] || (formEl[`_${kind}OldVersions`] = []);
            const expanded = !!formEl[`_${kind}OldVersionsExpanded`];
            toggleBtn.classList.toggle("active", expanded);
            toggleBtn.textContent = items.length ? `Old versions (${items.length})` : "Old version";

            if (!expanded) {
                container.innerHTML = "";
                return;
            }

            const rows = items.map((v, vi) => `
                <div class="admin-gallery-row" data-sub-index="${vi}">
                    <div class="admin-gallery-row-top">
                        <div class="admin-gallery-thumb" style="${v.image ? `background-image:url('${imgCdn(v.image, 100, 100, 55)}');` : ""}"></div>
                        <input type="text" class="admin-gallery-label admin-${kind}-oldversions-sublabel" value="${escapeHtml(v.label || "")}" placeholder="Label (optional)">
                    </div>
                    <div class="admin-gallery-actions-secondary">
                        ${oldVersionMoveButtonsHtml(`admin-${kind}-oldversions`, vi, items.length)}
                        <button type="button" class="admin-pill-btn admin-pill-danger admin-${kind}-oldversions-subremove" title="Remove">Remove</button>
                    </div>
                </div>
            `).join("");

            container.innerHTML = `
                <div class="admin-oldversions-subpanel">
                    <p class="admin-hint">Older screenshots of this ${kind === "entrance" ? "entrance" : "finish"} image — shown behind a "See older version(s)" pill on the site.</p>
                    <div class="admin-gallery-list">${rows || `<p class="admin-empty">No older versions added yet.</p>`}</div>
                    <div class="admin-gallery-add">
                        <input type="text" class="admin-gallery-new-label admin-${kind}-oldversions-new-label" placeholder="Label (optional)">
                        <input type="file" class="admin-${kind}-oldversions-new-file" accept="image/png,image/jpeg,image/gif,image/webp">
                        <button type="button" class="admin-pill-btn admin-${kind}-oldversions-add-btn">+ Add Older Version</button>
                    </div>
                    <p class="admin-${kind}-oldversions-status" style="display:none;"></p>
                </div>
            `;

            container.querySelectorAll("[data-sub-index]").forEach(row => {
                const vi = Number(row.dataset.subIndex);
                row.querySelector(`.admin-${kind}-oldversions-sublabel`).addEventListener("input", e => {
                    items[vi].label = e.target.value;
                });
                row.querySelector(`.admin-${kind}-oldversions-subup`).addEventListener("click", () => {
                    if (moveOldVersion(items, vi, vi - 1)) render();
                });
                row.querySelector(`.admin-${kind}-oldversions-subdown`).addEventListener("click", () => {
                    if (moveOldVersion(items, vi, vi + 1)) render();
                });
                row.querySelector(`.admin-${kind}-oldversions-subremove`).addEventListener("click", async () => {
                    if (!await showConfirmDialog("Remove this older version image?")) return;
                    const [removed] = items.splice(vi, 1);
                    render();
                    queueImageDelete(formEl, removed.image);
                });
            });

            const subLabelInput = container.querySelector(`.admin-${kind}-oldversions-new-label`);
            const subFileInput = container.querySelector(`.admin-${kind}-oldversions-new-file`);
            const subAddBtn = container.querySelector(`.admin-${kind}-oldversions-add-btn`);
            const subStatus = container.querySelector(`.admin-${kind}-oldversions-status`);
            wireDropzone(subFileInput);
            subAddBtn.addEventListener("click", async () => {
                const file = subFileInput.files[0];
                if (!file) {
                    subStatus.textContent = "Choose an image first.";
                    subStatus.style.display = "block";
                    return;
                }
                const label = subLabelInput.value.trim();
                subAddBtn.disabled = true;
                subStatus.style.display = "block";
                subStatus.textContent = "Uploading…";
                try {
                    const { url } = await formUpload(formEl, uploadPrefix, file);
                    /* Re-read, not the `items` this render captured: while
                       the file was uploading, promoting a room to this slot
                       or removing the slot's picture REPLACES the list, and
                       a push onto the old one vanished — the picture was in
                       storage and in no record. With no picture in the slot
                       any more, an older version of it means nothing (see
                       the Remove button), so the upload goes too. */
                    const slotImage = formEl.querySelector(`input[name="${kind}Image"]`);
                    if (!slotImage || !slotImage.value.trim()) {
                        dropOrphanUpload(url);
                        subStatus.textContent = "The picture was removed while this uploaded, so the older version was not kept.";
                        return;
                    }
                    noteUpload(formEl, url);
                    const list = formEl[`_${kind}OldVersions`] || (formEl[`_${kind}OldVersions`] = []);
                    list.push({ image: url, label });
                    render();
                } catch (err) {
                    if (err.status === 401) { lockOut(); return; }
                    subStatus.textContent = err.message || "Upload failed.";
                } finally {
                    subAddBtn.disabled = false;
                }
            });
        }

        formEl[`_render${kind}OldVersions`] = render;
        toggleBtn.addEventListener("click", () => {
            formEl[`_${kind}OldVersionsExpanded`] = !formEl[`_${kind}OldVersionsExpanded`];
            render();
        });

        render();
    }

    /* ---------- the pop-ups, made safe for a keyboard ----------

       The three dialogs below block the page for a MOUSE — the overlay sits
       over everything — but did nothing about focus. It stayed on the
       button that opened the dialog, behind it, so a second Enter pressed
       that button again: two "Remove this room?" dialogs stacked, two Yeses,
       and two rooms gone, the second one never asked about.

       So while one is open: focus is inside it (on the safe answer, so a
       stray or repeated Enter declines rather than confirms), Tab cycles
       within it, Escape closes it the way × does, everything else on the
       page is inert — unfocusable and unclickable — and a second dialog
       asked for meanwhile is refused outright, answering as if declined.
       Focus goes back where it came from on close.

       Returns null when a dialog is already showing; otherwise a function
       that tears this one down. */
    let dialogShowing = false;
    /* How the dialog that is up right now is answered "No" from outside it
       (30 Sept 2026): lockOut calls this, so a session that runs out with
       an Are You Sure? open closes it as declined and the page is given
       back before the sign-in box goes up — it used to stay on top, with
       the sign-in box inert underneath it. */
    let cancelOpenDialog = null;
    let dialogIds = 0;

    function holdDialog(overlay, initialFocus, onEscape) {
        if (dialogShowing) return null;
        dialogShowing = true;
        cancelOpenDialog = onEscape;
        ungreyDialogButtons(overlay);
        const returnTo = document.activeElement;
        /* Said as a dialog to a screen reader (30 Sept 2026): every box
           built here is a .modal with its heading in the titlebar, so the
           roles are set once, here, rather than in each builder. */
        const box = overlay.querySelector(".modal");
        const heading = overlay.querySelector(".chrome-titlebar h2");
        if (box) {
            box.setAttribute("role", "dialog");
            box.setAttribute("aria-modal", "true");
            if (heading) {
                if (!heading.id) heading.id = "admin-dialog-title-" + (++dialogIds);
                box.setAttribute("aria-labelledby", heading.id);
            }
        }
        /* A double-click on a button that opens a dialog: the second click
           landed on the fresh overlay, which counts as No, and the dialog
           shut before it was seen (30 Sept 2026). Clicks on the overlay
           itself are ignored for its first 300ms. Registered before the
           builders' own listeners, so stopImmediatePropagation beats them. */
        const openedAt = Date.now();
        overlay.addEventListener("click", e => {
            if (e.target === overlay && Date.now() - openedAt < 300) e.stopImmediatePropagation();
        }, true);
        // Only what this made inert is given back — anything already inert
        // for its own reasons stays so.
        const madeInert = Array.from(document.body.children).filter(el => el !== overlay && !el.inert);
        madeInert.forEach(el => { el.inert = true; });

        const focusables = () => Array.from(overlay.querySelectorAll("button:not([disabled]), [href], input, select, textarea"));
        const onKey = e => {
            if (e.key === "Escape") {
                e.preventDefault();
                e.stopPropagation();
                onEscape();
                return;
            }
            if (e.key !== "Tab") return;
            const list = focusables();
            if (!list.length) return;
            const first = list[0];
            const last = list[list.length - 1];
            if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
            else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
            else if (!overlay.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
        };
        document.addEventListener("keydown", onKey, true);
        if (initialFocus) initialFocus.focus();

        return () => {
            document.removeEventListener("keydown", onKey, true);
            madeInert.forEach(el => { el.inert = false; });
            overlay.remove();
            dialogShowing = false;
            cancelOpenDialog = null;
            if (returnTo && typeof returnTo.focus === "function" && document.body.contains(returnTo)) {
                returnTo.focus({ preventScroll: true });
            }
        };
    }

    // Pop-up shown when promoting a room image over an entrance/finish slot
    // that's already occupied — asks whether the bumped image should be
    // deleted outright or moved back into the room-by-room list. Built as a
    // one-off modal-overlay (reusing the same classes as the room/login
    // modals) instead of a native confirm() so it can offer three real
    // choices, and it blocks the rest of the form while open so the row
    // index the caller is acting on can't go stale underneath it.
    /* The workshop's dress for the pop-ups below (26 Oct 2026; css/
       warren.css). They hang off <body>, outside #wr-app, so they opened in
       the site's brown pixel look over the dark workshop. Not over Recolour:
       that panel stays dressed as the site for its live preview, and its
       Save As New and Delete boxes are part of what it is previewing. */
    function dialogDress() {
        return shownPanel === "recolour" ? "" : " wr-ui wr-dialog";
    }

    function showBookendConflictDialog(kind, existingLabel) {
        return new Promise(resolve => {
            const kindLabel = kind === "entrance" ? "Entrance" : "Finish";
            const overlay = document.createElement("div");
            overlay.className = "modal-overlay open" + dialogDress();
            overlay.innerHTML = `
                <div class="modal">
                    <div class="chrome-titlebar">
                        <h2>Replace the ${kindLabel} image?</h2>
                        <button type="button" class="chrome-close" aria-label="Cancel">&times;</button>
                    </div>
                    <div class="modal-body">
                        <p class="room-desc-full">This maze already has a ${kindLabel.toLowerCase()} image ("${escapeHtml(existingLabel)}"). What should happen to it?</p>
                        <div class="admin-form-actions" style="flex-direction:column; align-items:stretch; gap:8px; margin-top:10px;">
                            <button type="button" class="admin-action-pill admin-pill-solid" data-choice="keep">Move it into the room list</button>
                            <button type="button" class="admin-action-pill admin-pill-danger" data-choice="discard">Delete it when I save</button>
                            <button type="button" class="admin-action-pill" data-choice="cancel">Cancel</button>
                        </div>
                    </div>
                </div>
            `;
            if (dialogShowing) { resolve("cancel"); return; }
            document.body.appendChild(overlay);

            // Opens on Cancel, the answer that changes nothing.
            const release = holdDialog(overlay, overlay.querySelector('[data-choice="cancel"]'), () => finish("cancel"));
            if (!release) { overlay.remove(); resolve("cancel"); return; }

            function finish(choice) {
                release();
                resolve(choice);
            }

            overlay.querySelectorAll("[data-choice]").forEach(btn => {
                btn.addEventListener("click", () => finish(btn.dataset.choice));
            });
            overlay.querySelector(".chrome-close").addEventListener("click", () => finish("cancel"));
            overlay.addEventListener("click", e => {
                if (e.target === overlay) finish("cancel");
            });
        });
    }

    // Generic Yes/No pop-up (same modal-overlay treatment as the dialogs
    // above) — resolves true only if "Yes" was actually clicked; closing
    // any other way (the × button, clicking outside, Escape) counts as "No".
    /* opts.danger (30 Sept 2026): the Yes of a delete wears the red
       admin-pill-danger, as the bookend dialog's "Delete it" does. Added
       when the last native confirm()s in the Warren were brought in here;
       the message is still markup, so callers escape what they put in it. */
    /* A dialog's own buttons are never greyed for a view-only account (10
       Oct 2026, the bug scan). They sit in an .admin-form-actions, which
       body.is-viewer greys out with pointer-events: none, and the keyboard
       guard then cancels them too — so for an Albus account (is-viewer, with
       the atlas lifted back by wizard.css only INSIDE its panel, while these
       boxes hang off <body>) the atlas's own Delete? box had a Yes that
       could not be pressed, and every account's "Something Went Wrong" an OK
       that could not. A box is only ever up because something already
       allowed asked it; the server still refuses what the role may not do. */
    function ungreyDialogButtons(overlay) {
        overlay.querySelectorAll(".modal-body .admin-form-actions button").forEach(btn => {
            btn.style.pointerEvents = "auto";
            btn.style.opacity = "1";
            btn.style.cursor = "var(--cursor-pointer)";
        });
    }

    function showConfirmDialog(message, opts) {
        const danger = !!(opts && opts.danger);
        return new Promise(resolve => {
            const overlay = document.createElement("div");
            overlay.className = "modal-overlay open" + dialogDress();
            overlay.innerHTML = `
                <div class="modal confirm-modal">
                    <div class="chrome-titlebar">
                        <h2>Are you sure?</h2>
                        <button type="button" class="chrome-close" aria-label="No">&times;</button>
                    </div>
                    <div class="modal-body">
                        <p class="room-desc-full confirm-message">${message}</p>
                        <div class="admin-form-actions confirm-actions">
                            <button type="button" class="admin-action-pill ${danger ? "admin-pill-danger" : "admin-pill-solid"}" data-choice="yes">Yes</button>
                            <button type="button" class="admin-action-pill" data-choice="no">No</button>
                        </div>
                    </div>
                </div>
            `;
            // Refused while another is showing — see holdDialog. Answered
            // as "No", which is what every caller treats as "do nothing".
            if (dialogShowing) { resolve(false); return; }
            document.body.appendChild(overlay);

            // Opens on No: Enter pressed again by accident declines.
            const release = holdDialog(overlay, overlay.querySelector('[data-choice="no"]'), () => finish("no"));
            if (!release) { overlay.remove(); resolve(false); return; }

            function finish(choice) {
                release();
                resolve(choice === "yes");
            }

            overlay.querySelectorAll("[data-choice]").forEach(btn => {
                btn.addEventListener("click", () => finish(btn.dataset.choice));
            });
            overlay.querySelector(".chrome-close").addEventListener("click", () => finish("no"));
            overlay.addEventListener("click", e => {
                if (e.target === overlay) finish("no");
            });
        });
    }

    // Plain acknowledgement pop-up — a single OK button, no other choice.
    /* `title` (30 Sept 2026) so the same box can stand in for alert():
       the landing page's callers leave it out and keep their old heading.
       The message is markup, like the confirm's. */
    function showInfoDialog(message, title) {
        return new Promise(resolve => {
            const overlay = document.createElement("div");
            overlay.className = "modal-overlay open" + dialogDress();
            overlay.innerHTML = `
                <div class="modal confirm-modal">
                    <div class="chrome-titlebar">
                        <h2>${escapeHtml(title || "Landing Page Updated")}</h2>
                        <button type="button" class="chrome-close" aria-label="Close">&times;</button>
                    </div>
                    <div class="modal-body">
                        <p class="room-desc-full confirm-message">${message}</p>
                        <div class="admin-form-actions confirm-actions">
                            <button type="button" class="btn btn-solid" data-choice="ok">OK</button>
                        </div>
                    </div>
                </div>
            `;
            if (dialogShowing) { resolve(); return; }
            document.body.appendChild(overlay);

            const release = holdDialog(overlay, overlay.querySelector('[data-choice="ok"]'), () => finish());
            if (!release) { overlay.remove(); resolve(); return; }

            function finish() {
                release();
                resolve();
            }

            overlay.querySelector("[data-choice]").addEventListener("click", finish);
            overlay.querySelector(".chrome-close").addEventListener("click", finish);
            overlay.addEventListener("click", e => {
                if (e.target === overlay) finish();
            });
        });
    }

    // alert(), the page's way: plain text, escaped here (30 Sept 2026).
    function sayProblem(text, title) {
        return showInfoDialog(escapeHtml(text), title || "Something Went Wrong");
    }

    /* The page's own prompt() (30 Sept 2026): the Are You Sure? with one
       text box in it. Resolves the text typed (maybe "") on Yes or Enter in
       the box, and null on No, ×, a click outside or Escape — prompt()'s
       own answers, so a caller's `if (x === null) return` reads the same.
       opts: { label, value, placeholder, maxlength, title, danger }. Opens
       with the box focused, since typing is what it is there for. */
    function showPromptDialog(message, opts) {
        const o = opts || {};
        return new Promise(resolve => {
            const overlay = document.createElement("div");
            overlay.className = "modal-overlay open" + dialogDress();
            overlay.innerHTML = `
                <div class="modal confirm-modal">
                    <div class="chrome-titlebar">
                        <h2>${escapeHtml(o.title || "Are you sure?")}</h2>
                        <button type="button" class="chrome-close" aria-label="No">&times;</button>
                    </div>
                    <div class="modal-body">
                        <p class="room-desc-full confirm-message">${message}</p>
                        <label class="confirm-prompt" style="display:flex; flex-direction:column; gap:4px; margin-top:10px;">
                            ${o.label ? `<span class="ctl-label">${escapeHtml(o.label)}</span>` : ""}
                            <input type="text" class="ctl-input" data-prompt-box autocomplete="off"${o.maxlength ? ` maxlength="${Number(o.maxlength) || 200}"` : ""} placeholder="${escapeHtml(o.placeholder || "")}" value="${escapeHtml(o.value || "")}">
                        </label>
                        <div class="admin-form-actions confirm-actions">
                            <button type="button" class="admin-action-pill ${o.danger ? "admin-pill-danger" : "admin-pill-solid"}" data-choice="yes">Yes</button>
                            <button type="button" class="admin-action-pill" data-choice="no">No</button>
                        </div>
                    </div>
                </div>
            `;
            if (dialogShowing) { resolve(null); return; }
            document.body.appendChild(overlay);

            const box = overlay.querySelector("[data-prompt-box]");
            const release = holdDialog(overlay, box, () => finish("no"));
            if (!release) { overlay.remove(); resolve(null); return; }
            box.select();

            let done = false;
            function finish(choice) {
                // Once: an Enter held down repeats, and must not tear down
                // a second time whatever dialog opens next.
                if (done) return;
                done = true;
                const text = box.value;
                release();
                resolve(choice === "yes" ? text : null);
            }

            box.addEventListener("keydown", e => {
                // Not the Enter that ends an IME composition — the same
                // guard as the forms' own Enter handling in this file.
                if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); finish("yes"); }
            });
            overlay.querySelectorAll("[data-choice]").forEach(btn => {
                btn.addEventListener("click", () => finish(btn.dataset.choice));
            });
            overlay.querySelector(".chrome-close").addEventListener("click", () => finish("no"));
            overlay.addEventListener("click", e => {
                if (e.target === overlay) finish("no");
            });
        });
    }

    // Shared by the gallery editor's Entrance/End buttons — pulls room[index]
    // out of the draft and into the given bookend slot, prompting first if
    // that slot is already occupied (see showBookendConflictDialog).
    async function promoteToBookend(formEl, draft, index, kind, renderGalleryList) {
        const textInput = formEl.querySelector(`input[name="${kind}Image"]`);
        const labelInput = formEl.querySelector(`input[name="${kind}Label"]`);
        const existingImage = textInput ? textInput.value.trim() : "";
        const existingLabel = (labelInput && labelInput.value.trim()) || (kind === "entrance" ? "Entrance" : "Finish");
        const existingOldVersions = formEl[`_${kind}OldVersions`] || [];

        let choice = "discard";
        if (existingImage) {
            choice = await showBookendConflictDialog(kind, existingLabel);
            if (choice === "cancel") return;
        }

        const [promoted] = draft.splice(index, 1);

        if (existingImage) {
            if (choice === "keep") {
                // The bumped bookend's own older versions travel with it
                // back into the room list, same as its image and label.
                draft.push({ image: existingImage, label: existingLabel, bonus: false, runThrough: false, oldVersions: existingOldVersions });
            } else {
                // "Delete it" — queued like every other removal, so a
                // Cancel afterwards leaves the saved maze's picture intact.
                queueImageDelete(formEl, existingImage);
                existingOldVersions.forEach(v => queueImageDelete(formEl, v.image));
            }
        }

        // The promoted room's own older versions become this slot's, not
        // discarded — same principle in reverse.
        formEl[`_${kind}OldVersions`] = promoted.oldVersions || [];
        formEl[`_${kind}OldVersionsExpanded`] = false;
        const refreshOldVersions = formEl[`_render${kind}OldVersions`];
        if (refreshOldVersions) refreshOldVersions();

        setBookendImage(formEl, kind, promoted.image, promoted.label);
        renderGalleryList();
    }

    function wireGalleryEditor(formEl, uploadPrefix, allowMissingImage) {
        const listEl = formEl.querySelector(".admin-gallery-list");
        const labelInput = formEl.querySelector(".admin-gallery-new-label");
        const fileInput = formEl.querySelector(".admin-gallery-new-file");
        const addBtn = formEl.querySelector(".admin-gallery-add-btn");
        const status = formEl.querySelector(".admin-gallery-status");
        wireDropzone(fileInput);

        /* Enter on the new room's label adds the room, and does not submit.

           The same trap as the furni search above it: this sits inside
           #rooms-form, so Enter here used to save the maze and shut the
           editor rather than add the row being typed. It goes to the Add
           button because that is what the key means next to a field with an
           Add button beside it — and that handler already copes with there
           being no file chosen, which for a room is a normal way to add
           one (label now, screenshot later). */
        labelInput.addEventListener("keydown", e => {
            if (e.key !== "Enter") return;
            e.preventDefault();
            addBtn.click();
        });

        // Which rows currently have their older-versions sub-panel open,
        // keyed by room index — persisted on the form element (not a local
        // var) so it survives across renderGalleryList() re-renders, which
        // happen on every state change including ones in unrelated rows.
        // Cleared on remove/reorder below since either shifts every index
        // after the affected row, which would otherwise leave the wrong
        // row's panel open.
        const expandedOldVersions = formEl._expandedOldVersions || (formEl._expandedOldVersions = new Set());

        function oldVersionsSubpanelHtml(g) {
            const rows = g.oldVersions.map((v, vi) => `
                <div class="admin-gallery-row" data-sub-index="${vi}">
                    <div class="admin-gallery-row-top">
                        <div class="admin-gallery-thumb" style="${v.image ? `background-image:url('${imgCdn(v.image, 100, 100, 55)}');` : ""}"></div>
                        <input type="text" class="admin-gallery-label admin-oldversions-sublabel" value="${escapeHtml(v.label || "")}" placeholder="Label (optional)">
                    </div>
                    <div class="admin-gallery-actions-secondary">
                        ${oldVersionMoveButtonsHtml("admin-oldversions", vi, g.oldVersions.length)}
                        <button type="button" class="admin-pill-btn admin-pill-danger admin-oldversions-subremove" title="Remove">Remove</button>
                    </div>
                </div>
            `).join("");
            return `
                <div class="admin-oldversions-subpanel">
                    <p class="admin-hint">Older screenshots of this room (e.g. before a rebuild) — shown behind a "See older version(s)" pill on the site, kept separate from the main image above.</p>
                    <div class="admin-gallery-list">${rows || `<p class="admin-empty">No older versions added yet.</p>`}</div>
                    <div class="admin-gallery-add">
                        <input type="text" class="admin-gallery-new-label admin-oldversions-new-label" placeholder="Label (optional)">
                        <input type="file" class="admin-oldversions-new-file" accept="image/png,image/jpeg,image/gif,image/webp">
                        <button type="button" class="admin-pill-btn admin-oldversions-add-btn">+ Add Older Version</button>
                    </div>
                    <p class="admin-oldversions-status" style="display:none;"></p>
                </div>
            `;
        }

        /* An older version's label and file, chosen but not added yet, live only
           in the panel's own boxes, and every redraw emptied them (26 Dec 2026,
           the second scan). Kept by room, put back whenever its panel is drawn. */
        const olderTyped = new WeakMap();
        const rowOf = entry => Array.from(listEl.querySelectorAll(":scope > .admin-gallery-row")).find(r => r._entry === entry);
        function olderPanel(row) {
            const file = row && row.querySelector(".admin-oldversions-new-file");
            return file ? { file, label: row.querySelector(".admin-oldversions-new-label"), add: row.querySelector(".admin-oldversions-add-btn"), status: row.querySelector(".admin-oldversions-status") } : null;
        }
        function keepOlderTyped() {
            listEl.querySelectorAll(":scope > .admin-gallery-row").forEach(row => {
                const p = olderPanel(row);
                if (p && row._entry) olderTyped.set(row._entry, { label: p.label.value, files: p.file.files, busy: p.add.disabled });
            });
        }
        function putBackOlderTyped(entry, p) {
            const held = olderTyped.get(entry);
            if (!held) return;
            p.label.value = held.label;
            if (held.files.length) {
                p.file.files = held.files;
                p.file.dispatchEvent(new Event("change"));      // the dropzone's file name
            }
            if (held.busy) {
                p.add.disabled = true;
                p.status.textContent = "Uploading…";
                p.status.style.display = "block";
            }
        }
        // The upload is over: the panel as it stands now, which may have been redrawn or closed since.
        function olderDone(entry, sent, error) {
            const p = olderPanel(rowOf(entry)), held = olderTyped.get(entry);
            if (held) held.busy = false;
            if (p) {
                p.add.disabled = false;
                p.status.textContent = error || "";
                p.status.style.display = error ? "block" : "none";
            }
            if (error) return;
            if (p && p.file.files[0] === sent.file) { p.file.value = ""; resetDropzoneText(p.file); }
            if (p && p.label.value.trim() === sent.label) p.label.value = "";
            if (held && held.files[0] === sent.file) olderTyped.delete(entry);
        }

        // Every row's buttons sit on two lines under the name field, rather
        // than crowding a 48px thumbnail with seven-plus buttons on one —
        // Old Version/Bonus/Run-Through/Entrance/End on the first, reorder
        // + Remove on the second. Shares .admin-pill-btn (the same rounded,
        // mostly-transparent pill look used for tags elsewhere), solid-
        // filled only while .active — Bonus/Run-Through carry a real on/off
        // data state; Old Version's .active just mirrors whether its
        // sub-panel is currently expanded.
        function renderGalleryList() {
            const draft = formEl._galleryDraft;
            const typing = holdTyping(listEl);
            keepOlderTyped();

            // Mirrors js/home.js's own roomIndex logic exactly (bonus and
            // run-through rooms are excluded from the count/number there
            // too) so the number shown here is the same one a visitor will
            // actually see on the public site, not just this row's raw
            // position in the list.
            let roomCounter = 0;
            const roomNumbers = draft.map(g => (g.bonus || g.runThrough) ? null : ++roomCounter);

            listEl.innerHTML = draft.map((g, i) => {
                const expanded = expandedOldVersions.has(i);
                const oldVersionsLabel = g.oldVersions.length ? `Old versions (${g.oldVersions.length})` : "Old version";
                const roomNumber = roomNumbers[i];
                return `
                    <div class="admin-gallery-row" data-index="${i}">
                        ${roomNumber ? `<span class="admin-gallery-room-number" title="Room number on the public site">${roomNumber}</span>` : ""}
                        <div class="admin-gallery-row-top">
                            <span class="admin-gallery-drag-handle" draggable="true" title="Drag to reorder">&#9776;</span>
                            ${g.image
                                ? `<label class="admin-gallery-thumb admin-gallery-thumb-filled" style="background-image:url('${imgCdn(g.image, 100, 100, 55)}');">
                                       <input type="file" class="admin-gallery-thumb-file" accept="image/png,image/jpeg,image/gif,image/webp">
                                       <span class="admin-gallery-thumb-replace-text">Replace image</span>
                                   </label>`
                                : `<label class="admin-gallery-thumb admin-gallery-thumb-empty">
                                       <input type="file" class="admin-gallery-thumb-file" accept="image/png,image/jpeg,image/gif,image/webp">
                                       <span class="admin-gallery-thumb-upload-text">Drag or click to upload image</span>
                                   </label>`}
                            <input type="text" class="admin-gallery-label" value="${escapeHtml(g.label || "")}" placeholder="Room label">
                        </div>
                        <div class="admin-gallery-actions">
                            <button type="button" class="admin-pill-btn admin-gallery-oldversions-toggle ${expanded ? "active" : ""}" title="Add or view older versions of this room">${oldVersionsLabel}</button>
                            <button type="button" class="admin-pill-btn admin-gallery-bonus ${g.bonus ? "active" : ""}" title="Mark as Bonus Room">Bonus</button>
                            <button type="button" class="admin-pill-btn admin-gallery-run-through ${g.runThrough ? "active" : ""}" title="Mark as a run-through room — excluded from the room count and number">Run-Through</button>
                            <button type="button" class="admin-pill-btn admin-gallery-make-entrance" ${g.image ? "" : "disabled"} title="${g.image ? "Make this the Entrance image" : "Add an image to this room first"}">Entrance</button>
                            <button type="button" class="admin-pill-btn admin-gallery-make-finish" ${g.image ? "" : "disabled"} title="${g.image ? "Make this the Finish image" : "Add an image to this room first"}">End</button>
                        </div>
                        <div class="admin-gallery-actions-secondary">
                            <button type="button" class="admin-pill-btn admin-gallery-top" ${i === 0 ? "disabled" : ""} title="Send to top (Room 1)">Top</button>
                            <button type="button" class="admin-pill-btn admin-gallery-up" ${i === 0 ? "disabled" : ""} title="Move up">&#9650; Up</button>
                            <button type="button" class="admin-pill-btn admin-gallery-down" ${i === draft.length - 1 ? "disabled" : ""} title="Move down">&#9660; Down</button>
                            <button type="button" class="admin-pill-btn admin-gallery-bottom" ${i === draft.length - 1 ? "disabled" : ""} title="Send to bottom (last room)">Bottom</button>
                            <button type="button" class="admin-pill-btn admin-pill-danger admin-gallery-remove" title="Remove">Remove</button>
                        </div>
                        ${expanded ? oldVersionsSubpanelHtml(g) : ""}
                    </div>
                `;
            }).join("");

            // :scope > so this only matches the top-level room rows — an
            // expanded row's old-versions subpanel nests its own
            // .admin-gallery-row elements (data-sub-index, not data-index)
            // several levels down, and a plain descendant query would catch
            // those too, then throw wiring a toggle button that isn't there.
            listEl.querySelectorAll(":scope > .admin-gallery-row").forEach(row => {
                const i = Number(row.dataset.index);
                row._entry = draft[i];
                row.querySelector(".admin-gallery-oldversions-toggle").addEventListener("click", () => {
                    if (expandedOldVersions.has(i)) expandedOldVersions.delete(i);
                    else expandedOldVersions.add(i);
                    renderGalleryList();
                });
                row.querySelector(".admin-gallery-bonus").addEventListener("click", () => {
                    draft[i].bonus = !draft[i].bonus;
                    renderGalleryList();
                });
                row.querySelector(".admin-gallery-run-through").addEventListener("click", () => {
                    draft[i].runThrough = !draft[i].runThrough;
                    renderGalleryList();
                });
                row.querySelector(".admin-gallery-make-entrance").addEventListener("click", () => {
                    promoteToBookend(formEl, draft, i, "entrance", renderGalleryList);
                });
                row.querySelector(".admin-gallery-make-finish").addEventListener("click", () => {
                    promoteToBookend(formEl, draft, i, "finish", renderGalleryList);
                });
                row.querySelector(".admin-gallery-label").addEventListener("input", e => {
                    draft[i].label = e.target.value;
                });

                // Every room's thumb is a live upload target now, not just
                // an image-less one (see addBtn below for how those start
                // out) — same drag/drop + click-to-browse pattern as
                // wireDropzone, just built directly onto the thumb itself
                // (already the right shape/size) rather than wrapping the
                // input in a whole separate dropzone element. Dropping or
                // picking a file here always just overwrites draft[i].image
                // below, whether that's setting it for the first time or
                // replacing whatever was already there.
                const thumbFileInput = row.querySelector(".admin-gallery-thumb-file");
                if (thumbFileInput) {
                    const thumbLabel = thumbFileInput.closest(".admin-gallery-thumb");
                    ["dragenter", "dragover"].forEach(evt => thumbLabel.addEventListener(evt, e => {
                        e.preventDefault();
                        thumbLabel.classList.add("dragover");
                    }));
                    ["dragleave", "drop"].forEach(evt => thumbLabel.addEventListener(evt, e => {
                        e.preventDefault();
                        thumbLabel.classList.remove("dragover");
                    }));
                    thumbLabel.addEventListener("drop", e => {
                        const file = e.dataTransfer.files[0];
                        if (!file) return;
                        const dt = new DataTransfer();
                        dt.items.add(file);
                        thumbFileInput.files = dt.files;
                        thumbFileInput.dispatchEvent(new Event("change", { bubbles: true }));
                    });
                    thumbFileInput.addEventListener("change", async () => {
                        const file = thumbFileInput.files[0];
                        if (!file) return;
                        /* The room itself, not its index. `i` is where the
                           row was when this render drew it; by the time the
                           upload lands the list can have been reordered, or
                           this room removed or promoted to entrance/finish —
                           and draft[i] was then a different room, which had
                           its picture silently swapped for this one. */
                        const entry = draft[i], newest = pickFor(entry);
                        status.style.display = "block";
                        status.textContent = "Uploading…";
                        try {
                            const { url } = await formUpload(formEl, uploadPrefix, file);
                            if (!(formEl._galleryDraft || []).includes(entry)) {
                                dropOrphanUpload(url);
                                status.textContent = "That room left the list while its picture uploaded, so the upload was not kept.";
                                return;
                            }
                            if (!newest()) { dropOrphanUpload(url); return; }
                            noteUpload(formEl, url);
                            // Replacing used to leave the old picture in
                            // storage for good; it goes on the after-save
                            // list now, like a removal.
                            const was = entry.image;
                            queueImageDelete(formEl, was);
                            entry.image = url;
                            moveFurniKey(formEl, was, url);
                            status.style.display = "none";
                            renderGalleryList();
                        } catch (err) {
                            if (err.status === 401) { lockOut(); return; }
                            if (newest()) status.textContent = err.message || "Upload failed.";
                        } finally {
                            // A retry with the same file (10 Oct 2026) — see wireBookendUpload.
                            if (newest()) thumbFileInput.value = "";
                        }
                    });
                }
                row.querySelector(".admin-gallery-top").addEventListener("click", () => {
                    if (i === 0) return;
                    expandedOldVersions.clear();
                    const [moved] = draft.splice(i, 1);
                    draft.unshift(moved);
                    renderGalleryList();
                });
                row.querySelector(".admin-gallery-up").addEventListener("click", () => {
                    if (i === 0) return;
                    expandedOldVersions.clear();
                    [draft[i - 1], draft[i]] = [draft[i], draft[i - 1]];
                    renderGalleryList();
                });
                row.querySelector(".admin-gallery-down").addEventListener("click", () => {
                    if (i === draft.length - 1) return;
                    expandedOldVersions.clear();
                    [draft[i + 1], draft[i]] = [draft[i], draft[i + 1]];
                    renderGalleryList();
                });
                row.querySelector(".admin-gallery-bottom").addEventListener("click", () => {
                    if (i === draft.length - 1) return;
                    expandedOldVersions.clear();
                    const [moved] = draft.splice(i, 1);
                    draft.push(moved);
                    renderGalleryList();
                });

                // Drag-to-reorder, alongside the Up/Down buttons above rather
                // than replacing them. Only the handle itself is draggable —
                // not the whole row — so dragging inside the label input
                // still just selects text instead of picking the row up.
                // Drop position is whichever half of the target row the
                // cursor is over (top half = insert before, bottom = after).
                const dragHandle = row.querySelector(".admin-gallery-drag-handle");
                dragHandle.addEventListener("dragstart", e => {
                    e.dataTransfer.effectAllowed = "move";
                    e.dataTransfer.setData("application/x-mazerats-gallery", String(i));
                    row.classList.add("dragging");
                });
                dragHandle.addEventListener("dragend", () => {
                    row.classList.remove("dragging");
                });
                // A file dragged from the OS into this row's own nested
                // Old Version dropzone (see oldVersionsSubpanelHtml) bubbles
                // its dragover/drop events up through the row too — without
                // this guard, that also triggered the reorder logic below:
                // e.dataTransfer.getData("text/plain") is "" for a file
                // drag (no setData call ever set it), and Number("") is 0,
                // not NaN, so the "not a real reorder" check silently failed
                // and spliced room 0 out to wherever the file landed,
                // scrambling the room order and re-rendering the list out
                // from under the upload that was actually in progress.
                row.addEventListener("dragover", e => {
                    if (!e.dataTransfer.types.includes("application/x-mazerats-gallery")) return;
                    e.preventDefault();
                    e.dataTransfer.dropEffect = "move";
                    const before = e.clientY < row.getBoundingClientRect().top + row.offsetHeight / 2;
                    row.classList.toggle("drag-over-top", before);
                    row.classList.toggle("drag-over-bottom", !before);
                });
                row.addEventListener("dragleave", () => {
                    row.classList.remove("drag-over-top", "drag-over-bottom");
                });
                row.addEventListener("drop", e => {
                    if (!e.dataTransfer.types.includes("application/x-mazerats-gallery")) return;
                    e.preventDefault();
                    row.classList.remove("drag-over-top", "drag-over-bottom");
                    const from = Number(e.dataTransfer.getData("application/x-mazerats-gallery"));
                    if (!Number.isInteger(from) || from < 0 || from >= draft.length || from === i) return;
                    const before = e.clientY < row.getBoundingClientRect().top + row.offsetHeight / 2;
                    let to = before ? i : i + 1;
                    if (from < to) to--;
                    expandedOldVersions.clear();
                    const [moved] = draft.splice(from, 1);
                    draft.splice(to, 0, moved);
                    renderGalleryList();
                });

                row.querySelector(".admin-gallery-remove").addEventListener("click", async () => {
                    if (!await showConfirmDialog(`Remove "${escapeHtml(draft[i].label || "this room")}"? Its pictures are deleted for good when you save.`)) return;
                    expandedOldVersions.clear();
                    const [removed] = draft.splice(i, 1);
                    renderGalleryList();
                    // Queued — see imageKeysOf. Deleting here broke the live
                    // maze whenever the edit was then cancelled.
                    queueImageDelete(formEl, removed.image);
                    removed.oldVersions.forEach(v => queueImageDelete(formEl, v.image));
                });

                if (!expandedOldVersions.has(i)) return;

                row.querySelectorAll("[data-sub-index]").forEach(subRow => {
                    const vi = Number(subRow.dataset.subIndex);
                    subRow._entry = draft[i].oldVersions[vi];
                    subRow.querySelector(".admin-oldversions-sublabel").addEventListener("input", e => {
                        draft[i].oldVersions[vi].label = e.target.value;
                    });
                    subRow.querySelector(".admin-oldversions-subup").addEventListener("click", () => {
                        if (moveOldVersion(draft[i].oldVersions, vi, vi - 1)) renderGalleryList();
                    });
                    subRow.querySelector(".admin-oldversions-subdown").addEventListener("click", () => {
                        if (moveOldVersion(draft[i].oldVersions, vi, vi + 1)) renderGalleryList();
                    });
                    subRow.querySelector(".admin-oldversions-subremove").addEventListener("click", async () => {
                        if (!await showConfirmDialog("Remove this older version image?")) return;
                        const [removed] = draft[i].oldVersions.splice(vi, 1);
                        renderGalleryList();
                        queueImageDelete(formEl, removed.image);
                    });
                });

                const subLabelInput = row.querySelector(".admin-oldversions-new-label");
                const subFileInput = row.querySelector(".admin-oldversions-new-file");
                const subAddBtn = row.querySelector(".admin-oldversions-add-btn");
                const subStatus = row.querySelector(".admin-oldversions-status");
                wireDropzone(subFileInput);
                putBackOlderTyped(draft[i], olderPanel(row));
                subAddBtn.addEventListener("click", async () => {
                    const file = subFileInput.files[0];
                    if (!file) {
                        subStatus.textContent = "Choose an image first.";
                        subStatus.style.display = "block";
                        return;
                    }
                    const label = subLabelInput.value.trim();
                    subAddBtn.disabled = true;
                    subStatus.style.display = "block";
                    subStatus.textContent = "Uploading…";
                    // The room, not its index — see the thumbnail upload
                    // above for what the index went wrong with.
                    const entry = draft[i];
                    try {
                        const { url } = await formUpload(formEl, uploadPrefix, file);
                        if (!(formEl._galleryDraft || []).includes(entry)) {
                            dropOrphanUpload(url);
                            subStatus.textContent = "That room left the list while this uploaded, so the older version was not kept.";
                            return;
                        }
                        noteUpload(formEl, url);
                        entry.oldVersions.push({ image: url, label });
                        olderDone(entry, { file, label });
                        renderGalleryList();
                    } catch (err) {
                        olderDone(entry, { file, label }, err.message || "Upload failed.");
                        if (err.status === 401) { lockOut(); return; }
                    }
                });
            });
            // The furni list's rooms follow the gallery — see _syncFurniRooms.
            syncFurniRooms(formEl);
            typing();
        }

        addBtn.addEventListener("click", async () => {
            // Sorted by file name (numeric-aware, so "Room 2" sorts before
            // "Room 10") rather than left in whatever order the OS's file
            // picker or drag-drop happened to hand them over in.
            const files = Array.from(fileInput.files).sort((a, b) =>
                a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" })
            );
            const draft = formEl._galleryDraft;
            // The typed label only makes sense for a single image — a batch
            // of several instead names each one after its own file (same
            // "Room 12.png" -> "Room 12" logic normalizeGalleryEntry already
            // falls back to for legacy string-only entries).
            const explicitLabel = files.length <= 1 ? labelInput.value.trim() : "";

            // No file chosen isn't an error for rooms any more — one can be
            // added with just a title, e.g. built but not screenshotted
            // yet. The public site shows an "Awaiting Room Image" pill in
            // its place (see showGalleryImage in home.js) until it's edited
            // in later with a real upload. Events' photo gallery has no
            // equivalent identity without the image itself, so that side
            // keeps the original requirement.
            if (!files.length && allowMissingImage) {
                draft.push({ image: "", label: explicitLabel || `Room ${draft.length + 1}`, bonus: false, runThrough: false, oldVersions: [] });
                labelInput.value = "";
                renderGalleryList();
                return;
            }
            if (!files.length) {
                status.textContent = "Choose an image first.";
                status.style.display = "block";
                return;
            }

            addBtn.disabled = true;
            status.style.display = "block";
            let added = 0;
            try {
                for (let n = 0; n < files.length; n++) {
                    const file = files[n];
                    status.textContent = files.length > 1 ? `Uploading ${n + 1} of ${files.length}…` : "Uploading…";
                    const { url } = await formUpload(formEl, uploadPrefix, file);
                    noteUpload(formEl, url);
                    const label = explicitLabel || deriveGalleryLabel(file.name);
                    draft.push({ image: url, label, bonus: false, runThrough: false, oldVersions: [] });
                    added++;
                    renderGalleryList();
                }
                labelInput.value = "";
                status.style.display = "none";
            } catch (err) {
                if (err.status === 401) { lockOut(); return; }
                // Which ones are in, so the rest can be picked again alone.
                status.textContent = (added ? `${added} of ${files.length} added — the rest didn't upload: ` : "") + (err.message || "Upload failed.");
            } finally {
                addBtn.disabled = false;
                /* Cleared whatever happened (5 Oct 2026, the bug scan), as
                   the Related Images batch is: the files that did upload are
                   already in the list, and pressing Add again with the whole
                   batch still chosen added them a second time. */
                fileInput.value = "";
                resetDropzoneText(fileInput);
            }
        });

        // A picture already in the archive's storage, by address — the
        // Missing Pieces panel's copied screenshots land here. See
        // archiveImageFromUrl for what is accepted.
        const urlInput = formEl.querySelector(".admin-gallery-url");
        const urlBtn = formEl.querySelector(".admin-gallery-url-btn");
        if (urlInput && urlBtn) {
            const addFromUrl = () => {
                const got = archiveImageFromUrl(urlInput.value);
                status.style.display = "block";
                if (got.error) { status.textContent = got.error; return; }
                const draft = formEl._galleryDraft;
                if (draft.some(g => g.image === got.url)) { status.textContent = "That picture is already in the list."; return; }
                const label = labelInput.value.trim() || deriveGalleryLabel(got.url.split("/").pop());
                draft.push({ image: got.url, label, bonus: false, runThrough: false, oldVersions: [] });
                urlInput.value = "";
                labelInput.value = "";
                status.style.display = "none";
                renderGalleryList();
            };
            urlBtn.addEventListener("click", addFromUrl);
            urlInput.addEventListener("keydown", e => {
                if (e.key !== "Enter") return;
                e.preventDefault();
                addFromUrl();
            });
        }

        renderGalleryList();
    }

    /* Every picture a deleted record owned. Built on imageKeysOf, which is
       the one list of where a record keeps pictures — the hand-written copy
       this replaced had forgotten relatedImages, so deleting a maze left its
       related pictures in storage for good. Called after the record is gone
       from the working list, so a picture another record still points at
       (a thumbnail aimed at somebody else's room by hand) is spared. */
    async function cleanupItemImages(item) {
        const keys = imageKeysOf(item);
        if (!keys.size) return;
        // Asked of the database, not the list loaded at sign-in — see
        // freshReferencedKeys. Nothing is deleted if that read fails.
        const referenced = await freshReferencedKeys();
        if (!referenced) return;
        Object.keys(COLLECTIONS).forEach(other => formImageKeys(COLLECTIONS[other].formEl).forEach(k => referenced.add(k)));
        keys.forEach(key => {
            if (!referenced.has(key)) deleteImageSafe(key);
        });
    }

    // ---------- list rendering ----------

    // Same index-pairing reasoning as visibleRoomEntries below — sorting
    // reorders what's shown, but openForm/deleteItem still need each
    // item's real index into workingEvents. No search box for events (only
    // sort was asked for), so there's no filtering step here.
    function visibleEventEntries() {
        const entries = workingEvents.map((item, index) => ({ item, index }));
        if (eventsSortBy === "name") {
            entries.sort((a, b) => compareNames(a.item.title, b.item.title));
        } else if (eventsSortBy === "date-asc") {
            entries.sort((a, b) => (a.item.date || "").localeCompare(b.item.date || ""));
        } else {
            entries.sort((a, b) => (b.item.date || "").localeCompare(a.item.date || ""));
        }
        return entries;
    }

    // Search/sort filters and reorders what's shown, but openForm/
    // deleteItem still need the item's real index into workingRooms — so
    // this pairs each item with that original index *before* filtering/
    // sorting, and the row's click handlers close over that paired index
    // rather than its position in the display list.
    function visibleRoomEntries() {
        const q = roomsQuery.trim().toLowerCase();
        let entries = workingRooms.map((item, index) => ({ item, index }));
        if (q) {
            entries = entries.filter(({ item }) => {
                const haystack = [item.name, item.creator, ...(item.tags || [])].join(" ").toLowerCase();
                return haystack.includes(q);
            });
        }
        if (roomsSortBy === "date") {
            entries.sort((a, b) => (b.item.added || "").localeCompare(a.item.added || ""));
        } else if (roomsSortBy === "difficulty-asc" || roomsSortBy === "difficulty-desc") {
            const dir = roomsSortBy === "difficulty-asc" ? 1 : -1;
            entries.sort((a, b) => {
                const ai = DIFFICULTY_ORDER.indexOf(a.item.difficulty);
                const bi = DIFFICULTY_ORDER.indexOf(b.item.difficulty);
                if (ai === -1 && bi === -1) return 0;
                if (ai === -1) return 1;
                if (bi === -1) return -1;
                return (ai - bi) * dir;
            });
        } else {
            entries.sort((a, b) => compareNames(a.item.name, b.item.name));
        }
        return entries;
    }

    /* A row's picture is asked for as it nears the section's scroller (2 Nov
       2026). loading="lazy" goes by the window, and on a slow connection the
       browser reads that as "anything within a few thousand pixels": about
       thirty pictures under the fold of a list nobody had scrolled yet,
       competing with the section's own reads. One watcher per list, let go
       of whenever the list is drawn again. */
    const thumbWatchers = {};
    function watchThumb(key, img) {
        if (typeof IntersectionObserver !== "function") { img.src = img.dataset.src; return; }
        if (!thumbWatchers[key]) {
            const stage = COLLECTIONS[key].listEl.closest(".admin-stage");
            const scrolls = stage && /(auto|scroll)/.test(getComputedStyle(stage).overflowY);
            thumbWatchers[key] = new IntersectionObserver(seen => seen.forEach(e => {
                if (!e.isIntersecting) return;
                thumbWatchers[key].unobserve(e.target);
                e.target.src = e.target.dataset.src;
            }), { root: scrolls ? stage : null, rootMargin: "300px 0px" });
        }
        thumbWatchers[key].observe(img);
    }

    /* HIDE AND SHOW (19 Dec 2026, theirs: "Clicking the hide button hides the
       event everywhere on the site"). Saved the moment it is pressed, on its
       own (HIDDEN OR SHOWN in events.js), so a form open on the event is not
       touched. Show puts it back as it was. */
    const hidingEvents = new Set();
    async function hideEvent(id, hide) {
        if (!canWrite() || hidingEvents.has(id)) return;
        const buttonOf = () => { const row = [...COLLECTIONS.events.listEl.children].find(r => r.dataset.eventId === id); return row && row.querySelector(".admin-hide-btn"); };
        const pressed = buttonOf(), held = pressed === document.activeElement;
        hidingEvents.add(id);
        if (pressed) { pressed.disabled = true; pressed.textContent = hide ? "Hiding…" : "Showing…"; }
        let failed = "";
        try {
            await Api.setEventHidden(adminToken, id, hide);
            // The copy there is now: the list may have been read again meanwhile.
            const ev = workingEvents.find(e => e.id === id);
            if (ev) { if (hide) ev.hidden = true; else delete ev.hidden; }
        } catch (err) {
            if (err.status === 401) { lockOut(); return; }
            failed = err.message || "Couldn't save that. Try again.";
            // No answer, so it may have saved: the list is read again, and says which (26 Dec 2026, the bug scan).
            if (answerless(err) && await rereadList("events")) {
                const ev = workingEvents.find(e => e.id === id);
                if (ev && (ev.hidden === true) === hide) failed = "";
            }
        } finally {
            hidingEvents.delete(id);
        }
        renderList("events");
        // Recently added and What's New draw from the same copy (js/admin-recent.js, js/admin-whats-new.js).
        if (!failed) document.dispatchEvent(new CustomEvent("admin:event-hidden"));
        const again = buttonOf();
        if (held && again && (!document.activeElement || document.activeElement === document.body)) again.focus({ preventScroll: true });
        if (failed) await sayProblem(failed);
    }

    function renderList(key) {
        const cfg = COLLECTIONS[key];
        // Controls' spotlight order is drawn from the same list (27 Oct 2026).
        if (key === "events") renderSpotlightOrder();
        const entries = key === "rooms" ? visibleRoomEntries()
            : key === "events" ? visibleEventEntries()
            : cfg.getAll().map((item, index) => ({ item, index }));
        if (thumbWatchers[key]) { thumbWatchers[key].disconnect(); thumbWatchers[key] = null; }
        cfg.listEl.innerHTML = "";

        if (!entries.length) {
            const empty = document.createElement("p");
            empty.className = "admin-empty";
            empty.textContent = cfg.getAll().length
                ? `No ${cfg.plural.toLowerCase()} match that search.`
                : `No ${cfg.plural.toLowerCase()} yet — add the first one below.`;
            cfg.listEl.appendChild(empty);
            return;
        }

        /* An EC event wears its season's name plate here too — the same
           plate the public list rows use, so an admin scanning this list
           sees what a visitor sees. Only the two seasons the form offers
           are recognised, because the value lands in a class name. */
        function ecTitleHtml(item, title) {
            const season = ["s1", "s2"].includes(item.ecSeason) ? item.ecSeason : "";
            if (key !== "events" || !season) return `<h3>${escapeHtml(title)}</h3>`;
            return `<h3 class="ec-title ec-title-${season}"><span class="ec-title-name">${escapeHtml(title)}</span></h3>`;
        }

        entries.forEach(({ item, index }) => {
            const title = item[cfg.fieldMap.title] || "(untitled)";
            const subtitle = item[cfg.fieldMap.subtitle] || "";
            // Same fallback chain as the public site: no thumbnail set falls
            // back to the entrance shot, then the first room-by-room
            // gallery image, rather than showing an empty square.
            const thumbSrc = item.thumb || (item.entrance && item.entrance.image) || (item.gallery && item.gallery[0] && item.gallery[0].image) || "";
            const row = document.createElement("div");
            // Hidden (19 Dec 2026, theirs): on the site nowhere, and dimmed here (netlify/functions/_hidden.js).
            const hidden = key === "events" && item.hidden === true;
            row.className = "chrome-list-row admin-row" + (hidden ? " is-hidden-event" : "");
            row.innerHTML = `
                <div class="row-thumb">
                    ${thumbSrc ? `<div class="row-thumb-crop"><img class="row-thumb-img" data-src="${imgCdn(thumbSrc, 160, 160, 65)}" alt=""></div>` : ""}
                </div>
                <div class="row-info">
                    ${ecTitleHtml(item, title)}
                    <p class="row-creator">${subtitle ? "by " + escapeHtml(subtitle) : ""}</p>
                    <p class="row-desc">${escapeHtml(window.GuideText && GuideText.plain ? GuideText.plain(item.description || "") : (item.description || ""))}</p>
                </div>
                <div class="row-side">
                    ${hidden ? '<span class="status-badge admin-hidden-badge">hidden</span>' : ""}${adminStatusBadges(key, item)}
                    ${key === "rooms" ? `<label class="admin-furni-complete"><input type="checkbox" class="admin-furni-complete-box"${item.furniComplete ? " checked" : ""}${canWrite() ? "" : " disabled"}> Furni complete</label>` : ""}
                    <div class="admin-row-actions">
                        <button type="button" class="btn admin-edit-btn">Edit</button>
                        ${key === "rooms" && canScanFurni() && isLocalSite() ? '<button type="button" class="btn admin-scan-btn">Scan</button>' : ""}
                        ${key === "events" ? `<button type="button" class="btn admin-hide-btn" title="${hidden ? "Put this event back on the site" : "Take this event off the site everywhere, until you show it again"}" aria-label="${hidden ? "Show" : "Hide"} ${escapeHtml(title)}">${hidden ? "Show" : "Hide"}</button>` : ""}
                        <button type="button" class="btn admin-convert-btn" title="${key === "rooms" ? "Make this maze an event: it moves, and its old link forwards" : "Make this event a maze: it moves, and its old link forwards"}">${key === "rooms" ? "Make event" : "Make maze"}</button>
                        <button type="button" class="btn admin-delete-btn">Delete</button>
                    </div>
                </div>
            `;
            // By id, not the array index captured here at render time — an
            // edit form left open while a different row gets deleted (or
            // the list otherwise re-orders) would otherwise keep pointing
            // at whatever now sits at that same index instead of the item
            // actually being edited.
            row.querySelector(".admin-edit-btn").addEventListener("click", e => requestOpenForm(key, item.id, e.currentTarget));
            row.querySelector(".admin-delete-btn").addEventListener("click", () => oneDeleteAtATime(key + ":" + item.id, () => deleteItem(key, item.id)));
            row.querySelector(".admin-convert-btn").addEventListener("click", () => oneDeleteAtATime(key + ":" + item.id, () => convertItem(key, item.id)));
            const hideBtn = row.querySelector(".admin-hide-btn");
            if (hideBtn) {
                row.dataset.eventId = item.id;
                hideBtn.disabled = hidingEvents.has(item.id);
                hideBtn.addEventListener("click", () => hideEvent(item.id, !hidden));
            }
            const scanBtn = row.querySelector(".admin-scan-btn");
            if (scanBtn) scanBtn.addEventListener("click", () => scanOneItem(key, item.id));
            /* "Furni complete" (2 Oct 2026, the owner's): saved the moment it
               is ticked, on its own (rooms.js ?action=furni-complete), so it
               is no edit of the maze and needs no Save. The homepage's Furni
               view lists the ticked mazes. */
            const completeBox = row.querySelector(".admin-furni-complete-box");
            if (completeBox) completeBox.addEventListener("change", async () => {
                const want = completeBox.checked;
                completeBox.disabled = true;
                try {
                    const out = await Api.setRoomFurniComplete(adminToken, item.id, want);
                    const done = !!(out && out.furniComplete);
                    item.furniComplete = done;
                    /* And on the loaded copy as it is NOW (2 Oct 2026,
                       launch-eve scan): a Save of this maze, or the re-read
                       after a 409, landing while the tick was out swaps a new
                       object in, which said the old value on the next draw. */
                    const current = cfg.getAll().find(i => i.id === item.id);
                    if (current) current.furniComplete = done;
                    completeBox.checked = done;
                } catch (err) {
                    completeBox.checked = !want;
                    if (err.status === 401) { lockOut(); return; }
                    await sayProblem(err.message || "Couldn't save that tick — try again.");
                } finally {
                    completeBox.disabled = !canWrite();
                }
            });
            const rowImg = row.querySelector(".row-thumb-img");
            if (rowImg) rowImg.addEventListener("load", () => rowImg.classList.add("is-loaded"), { once: true });
            cfg.listEl.appendChild(row);
            if (rowImg) watchThumb(key, rowImg);
        });
    }

    if (roomsSearchInput) {
        roomsSearchInput.addEventListener("input", e => {
            roomsQuery = e.target.value;
            renderList("rooms");
        });
    }
    if (roomsSortSelect) {
        roomsSortSelect.value = roomsSortBy;
        roomsSortSelect.addEventListener("change", e => {
            roomsSortBy = e.target.value;
            renderList("rooms");
        });
    }
    if (eventsSortSelect) {
        eventsSortSelect.value = eventsSortBy;
        eventsSortSelect.addEventListener("change", e => {
            eventsSortBy = e.target.value;
            renderList("events");
        });
    }

    // Type-to-jump now lives in js/letter-jump.js (loaded site-wide, see
    // admin.html) — it generalizes this same behaviour to every .chrome-list
    // on the page instead of just this one.

    // ---------- form ----------

    /* A list row's status: a maze's Collab, when it is one, and its
       status beside it (4 Oct 2026: Collab is its own box now). A maze
       still stored as status "collab" shows Collab alone until its status
       is chosen. */
    function adminStatusBadges(key, item) {
        const badge = s => `<span class="status-badge status-${escapeHtml(s)}">${escapeHtml(s)}</span>`;
        /* An event's is worked out from its dates, as on the site (24 Dec 2026):
           the stored one is only ever as new as its last save, so a live or
           finished event still said Upcoming. */
        if (key === "events") {
            const s = EventStatus.derive(item);
            return `<span class="status-badge status-${s}">${escapeHtml(EventStatus.LABELS[s] || s)}</span>`;
        }
        if (key !== "rooms") return badge(item.status || "");
        const legacy = item.status === "collab";
        const collab = item.collab === true || legacy;
        return (collab ? badge("collab") : "") + (legacy ? "" : badge(item.status || ""));
    }

    function fieldRow(labelText, inputHtml) {
        return `<label class="admin-field"><span>${labelText}</span>${inputHtml}</label>`;
    }

    /* ---------- formatting buttons on the descriptions (30 Sept 2026) ----------

       Bold, Italic, Link and the two lists over a maze's or an event's
       short description and full details. They write the guides' own text
       format (js/guide-text.js — **bold**, *italic*, [words](https://…),
       "- " and "1. " lists), which the room window and the front page's
       event window render and the cards show with the format taken off, so
       the site keeps one way of writing these and no HTML is ever stored.
       What each button does to the text is GuideText.format; this is only
       the wiring. Ctrl+B, Ctrl+I and Ctrl+K (Cmd on a Mac) do the same.

       A <div>, not fieldRow's <label>: a label's control is the first
       button or field inside it, so clicking the words "Full details" would
       have pressed Bold. The preview underneath uses the same renderer the
       site does, and shows only once the text holds some formatting — for
       plain words it would just say them twice. */
    /* The full set (30 Sept 2026, the owner's: "full formatting tools").
       Bold is weight alone now — the text keeps its own colour — and the
       Heading and Subheading buttons are what make a line stand out as a
       title: bold and a shade lighter (see .fmt-heading in css/style.css).
       "|" in a field's list is a gap between groups: how the text looks,
       what kind of block a line is, links and lists, then Clear. */
    const FORMAT_BUTTONS = {
        bold: ['<strong>B</strong>', "Bold (Ctrl+B)"],
        italic: ['<em>I</em>', "Italic (Ctrl+I)"],
        underline: ['<u>U</u>', "Underline (Ctrl+U)"],
        strike: ['<s>S</s>', "Strikethrough"],
        heading: ["Heading", "Heading: bold and lighter, on a line of its own"],
        subheading: ["Subheading", "Subheading: a smaller heading, on a line of its own"],
        quote: ["Tip", "Tip: sets the line apart in a box"],
        // Words, not symbols: the buttons are set in Volter, whose em dash
        // and bullet are Habbo picture glyphs (a music note and a flower).
        divider: ["Divider", "Divider: a line across, under the current line"],
        link: ["Link", "Link (Ctrl+K): https:// addresses, maze:, event: and guide: followed by an id, or console:entry for the Event Submission form"],
        bullets: ["Bullets", "Bulleted list"],
        numbers: ["Numbers", "Numbered list"],
        clear: ["Clear", "Clear formatting from the selection, or from the current line"]
    };
    const FULL_FORMATTING = ["bold", "italic", "underline", "strike", "|", "heading", "subheading", "quote", "divider",
        "|", "link", "bullets", "numbers", "|", "clear"];
    function formattedFieldRow(labelText, name, value, rows, kinds, hint) {
        return `<div class="admin-field admin-fmt-field">
                <span>${labelText}</span>
                <div class="admin-fmt-bar" role="toolbar" aria-label="Formatting for ${escapeHtml(labelText.replace(/&amp;/g, "&"))}">${kinds.map((k, i) => k === "|"
                    ? `<span class="admin-fmt-gap" aria-hidden="true"></span>`
                    : `<button type="button" class="admin-pill-btn admin-fmt-btn" data-fmt="${k}" tabindex="${i === kinds.findIndex(x => x !== "|") ? 0 : -1}" title="${FORMAT_BUTTONS[k][1]}" aria-label="${FORMAT_BUTTONS[k][1]}">${FORMAT_BUTTONS[k][0]}</button>`).join("")}</div>
                <textarea name="${name}" rows="${rows}" aria-label="${escapeHtml(labelText.replace(/&amp;/g, "&"))}">${escapeHtml(value || "")}</textarea>
                ${hint ? `<p class="admin-hint">${hint}</p>` : ""}
                <div class="admin-fmt-preview-wrap" hidden>
                    <span class="admin-fmt-preview-label">Preview</span>
                    <div class="admin-fmt-preview room-desc-full"></div>
                </div>
            </div>`;
    }

    function applyFormat(ta, kind) {
        if (!ta || ta.readOnly || ta.disabled || typeof GuideText === "undefined" || !GuideText.format) return;
        const before = ta.value;
        const r = GuideText.format(before, ta.selectionStart, ta.selectionEnd, kind);
        ta.focus();
        if (r.text !== before) {
            /* Only the stretch that changed is replaced, and through
               insertText where the browser still has it, so Ctrl+Z takes a
               button press back the way it takes back typing. Setting
               .value instead wipes the textarea's undo history. */
            let a = 0;
            while (a < before.length && a < r.text.length && before[a] === r.text[a]) a++;
            let b = 0;
            while (b < before.length - a && b < r.text.length - a
                && before[before.length - 1 - b] === r.text[r.text.length - 1 - b]) b++;
            ta.setSelectionRange(a, before.length - b);
            let done = false;
            try { done = document.execCommand("insertText", false, r.text.slice(a, r.text.length - b)); } catch (e) { /* fall through */ }
            if (!done || ta.value !== r.text) {
                ta.value = r.text;
                ta.dispatchEvent(new Event("input", { bubbles: true }));
            }
        }
        ta.setSelectionRange(r.start, r.end);
    }

    const IS_MAC = /Mac/i.test((navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || "");
    function wireFormatting(formEl) {
        formEl.querySelectorAll(".admin-fmt-field").forEach(field => {
            const ta = field.querySelector("textarea");
            const wrap = field.querySelector(".admin-fmt-preview-wrap");
            const preview = field.querySelector(".admin-fmt-preview");
            if (!ta) return;
            const refresh = () => {
                if (!wrap || !preview || typeof GuideText === "undefined") return;
                const text = ta.value.trim();
                const html = text ? GuideText.render(text) : "";
                /* Plain words come out as paragraphs of themselves. The old
                   test compared against one <p> of the text with its "\n"s
                   kept, but render() writes a line break as <br> and a blank
                   line as a new paragraph, so any plain text of two lines
                   or more was "formatted" and got said twice (30 Sept 2026).
                   Now: plain means render() wrote nothing but paragraphs,
                   line breaks and blank-line spacers, and the words inside
                   are the text's own, escaped, whitespace aside. A link that
                   does not take (say an http:// one) loses its brackets, so
                   it still shows the preview, which is the point. */
                const bare = html.replace(/<p class="fmt-blank" aria-hidden="true"><\/p>|<\/?p>|<br>/g, "");
                const plain = !bare.includes("<")
                    && bare.replace(/\s+/g, "") === GuideText.esc(text).replace(/\s+/g, "");
                wrap.hidden = !text || plain;
                preview.innerHTML = wrap.hidden ? "" : html;
            };
            // The preview's links are for looking at: a click on one would
            // leave the form, and whatever was typed into it, behind.
            if (preview) {
                preview.addEventListener("click", e => {
                    if (e.target.closest && e.target.closest("a")) e.preventDefault();
                });
            }
            /* One Tab stop for the whole toolbar (30 Sept 2026): fifteen
               buttons between one field and the next was fifteen presses of
               Tab. The roving-tabindex pattern — the arrows move along the
               bar and wrap round, Home and End go to its ends, and the
               button last focused is the one Tab comes back to. */
            const fmtBtns = Array.from(field.querySelectorAll(".admin-fmt-btn"));
            const rove = (btn) => fmtBtns.forEach(b => { b.tabIndex = b === btn ? 0 : -1; });
            fmtBtns.forEach((btn, i) => {
                // Pressing a button would take the focus, and the caret with it.
                btn.addEventListener("mousedown", e => e.preventDefault());
                btn.addEventListener("click", () => { rove(btn); applyFormat(ta, btn.dataset.fmt); });
                btn.addEventListener("focus", () => rove(btn));
                btn.addEventListener("keydown", e => {
                    let to = -1;
                    if (e.key === "ArrowRight") to = (i + 1) % fmtBtns.length;
                    else if (e.key === "ArrowLeft") to = (i - 1 + fmtBtns.length) % fmtBtns.length;
                    else if (e.key === "Home") to = 0;
                    else if (e.key === "End") to = fmtBtns.length - 1;
                    if (to < 0) return;
                    e.preventDefault();
                    rove(fmtBtns[to]);
                    fmtBtns[to].focus();
                });
            });
            ta.addEventListener("keydown", e => {
                /* Cmd on a Mac, Ctrl elsewhere; Alt is still refused, as
                   AltGr arrives as Ctrl+Alt and types letters on many
                   layouts. The letter is the key's own where it is a Latin
                   one, and otherwise the physical key's (e.code), so B, I,
                   U and K still work on a Cyrillic or Greek layout
                   (30 Sept 2026). */
                const mod = IS_MAC ? e.metaKey : e.ctrlKey;
                if (!mod || e.altKey || e.shiftKey) return;
                if (e.getModifierState && e.getModifierState("AltGraph")) return;
                const key = String(e.key).toLowerCase();
                const letter = /^[a-z]$/.test(key) ? key
                    : (/^Key[A-Z]$/.test(e.code || "") ? e.code.slice(3).toLowerCase() : "");
                const kind = { b: "bold", i: "italic", u: "underline", k: "link" }[letter];
                if (!kind || !field.querySelector(`.admin-fmt-btn[data-fmt="${kind}"]`)) return;
                e.preventDefault();
                applyFormat(ta, kind);
            });
            ta.addEventListener("input", refresh);
            refresh();
        });
    }

    /* For the Guides editor (12 Dec 2026, js/admin-guides.js): the same
       toolbar and wiring over each section's text. bar(kinds, label) is the
       toolbar's markup; wire(root) wires every .admin-fmt-field inside root
       (a field without a preview box just gets the buttons and keys). */
    window.AdminFormatting = {
        FULL: FULL_FORMATTING,
        bar: (kinds, label) => `<div class="admin-fmt-bar" role="toolbar" aria-label="Formatting for ${escapeHtml(label)}">${kinds.map((k, i) => k === "|"
            ? `<span class="admin-fmt-gap" aria-hidden="true"></span>`
            : `<button type="button" class="admin-pill-btn admin-fmt-btn" data-fmt="${k}" tabindex="${i === kinds.findIndex(x => x !== "|") ? 0 : -1}" title="${FORMAT_BUTTONS[k][1]}" aria-label="${FORMAT_BUTTONS[k][1]}">${FORMAT_BUTTONS[k][0]}</button>`).join("")}</div>`,
        wire: root => wireFormatting(root)
    };

    // Keeps the events form's read-only Status in step with whatever is
    // currently in its four date/time boxes, so it answers the question
    // while the event is still being written rather than only once it has
    // been saved and re-listed. Same derivation the public site uses, off
    // the same module, so what's shown here is what visitors will get.
    /* ---------- the article field ----------

       An event can carry a Habbo Origins article instead of its own full
       details: the link goes in, Add Article reads it once, and the copy is
       stored on the event and shown in the modal. See
       netlify/functions/article.js for the reading, and .modal-article in
       css/style.css for the showing.

       The two long-form fields are mutually exclusive. Whichever is in use
       disables the other outright, rather than letting both be filled and
       one of them silently win — which is how an admin loses an evening's
       writing to a field they had forgotten was set. */
    function wireArticle(formEl) {
        const urlInput = formEl.querySelector(".admin-article-url");
        const button = formEl.querySelector(".admin-article-btn");
        const statusEl = formEl.querySelector(".admin-article-status");
        const detailsEl = formEl.querySelector("textarea[name=details]");
        if (!urlInput || !button || !statusEl) return;

        const detailsField = detailsEl && detailsEl.closest(".admin-field");

        function say(kind, html) {
            statusEl.className = "admin-article-status admin-article-status--" + kind;
            statusEl.innerHTML = html;
            statusEl.hidden = false;
        }

        /* What the form shows about the article it is holding. Three states,
           and the difference between the last two matters: a link with no
           copy behind it saves nothing, so it has to look unfinished rather
           than done. */
        function refresh() {
            const url = urlInput.value.trim();
            const draft = formEl._articleDraft;
            const hasDetails = !!(detailsEl && detailsEl.value.trim());

            /* Full details wins only while the link is empty; the moment
               there is a link, the article is the event's write-up. And the
               other way about: filled-in Full details locks the link field,
               so the two can never both be set.

               readOnly rather than disabled, which matters more than it
               looks: a DISABLED field is left out of FormData entirely, so
               submitForm would read undefined for it and write that over
               whatever the event already had. Read-only fields are still
               submitted, so what is saved is always what is on screen. The
               greying is .is-disabled's job either way. */
            const lockDetails = !!url;
            const lockUrl = !url && hasDetails;
            if (detailsEl) {
                detailsEl.readOnly = lockDetails;
                if (detailsField) detailsField.classList.toggle("is-disabled", lockDetails);
            }
            urlInput.readOnly = lockUrl;
            button.disabled = lockUrl;
            if (urlInput.closest(".admin-field")) {
                urlInput.closest(".admin-field").classList.toggle("is-disabled", lockUrl);
            }

            if (!url) {
                statusEl.hidden = true;
                return;
            }
            if (draft && draft.url === url && draft.body) {
                say("ok",
                    '<p class="admin-article-title">' + escapeHtml(draft.title) + "</p>" +
                    '<p class="admin-article-meta">' +
                    escapeHtml([draft.date, draft.category].filter(Boolean).join("  —  ")) +
                    "</p>" +
                    '<p class="admin-article-meta">Stored, and shown on the event in place of its full details. Press Add article again to re-read it.</p>');
                return;
            }
            say("todo", "<p>Press <strong>Add article</strong> to read this one in. Nothing is stored until you do.</p>");
        }

        button.addEventListener("click", async () => {
            const url = urlInput.value.trim();
            if (!url) { say("bad", "<p>Paste the article's link first.</p>"); return; }
            // Read-only means Full details is in use; the button is disabled
            // then, but a stray click should still do nothing.
            if (urlInput.readOnly) return;
            button.disabled = true;
            const label = button.textContent;
            button.textContent = "Reading…";
            say("todo", "<p>Reading the article from Habbo…</p>");
            // Kept so a failed re-read can put it back. This used to be set
            // to null on failure while the link stayed in the field — and
            // Save then wrote article: null, deleting the stored copy
            // because Habbo's site happened to be slow for a moment.
            const previous = formEl._articleDraft;
            /* The opening this read belongs to (10 Oct 2026, the bug scan).
               The form element outlives it: closed and opened on another
               event while Habbo answered, the article — or, on a failure,
               this event's old copy — was written into THAT event's draft. */
            const session = formEl._openSession;
            let failed = "";
            let warned = [];
            try {
                const article = await Api.readArticle(adminToken, url);
                if (formEl._openSession !== session) return;
                /* What the import still saw as code once cleaned (26 Oct
                   2026; see leftovers in netlify/functions/article.js). Said
                   below, not stored: Save sends the draft, which events.js
                   cleans to its listed fields. */
                warned = Array.isArray(article.warnings) ? article.warnings.filter(w => typeof w === "string") : [];
                formEl._articleDraft = article;
                // Whatever was typed is replaced by the URL actually read,
                // so the field and the stored copy cannot disagree.
                urlInput.value = article.url;
            } catch (err) {
                if (err.status === 401) { lockOut(); return; }
                if (formEl._openSession !== session) return;
                formEl._articleDraft = previous;
                failed = err.message || "That article couldn't be read.";
            } finally {
                // The rest is this opening's own (detached) controls, and
                // refresh would read the new opening's draft into them.
                if (formEl._openSession !== session) return;
                button.textContent = label;
                button.disabled = false;
                refresh();
                // After refresh, which would otherwise paint "press Add
                // Article" straight over the reason it failed.
                if (failed) {
                    say("bad", "<p>" + escapeHtml(failed) + "</p>" +
                        (previous && previous.body ? "<p>The article already stored is kept unless you clear the link.</p>" : ""));
                } else if (warned.length) {
                    say("bad", "<p>The article came through, but some of it still looks like code (" + escapeHtml(warned.join(", ")) +
                        "). Habbo may have changed how its articles are written. Check it in the preview before you save.</p>");
                }
            }
        });

        /* Enter in the link reads it, as the button beside it does. It used
           to save the event and close the form, with the link unread — the
           field's own note says an unread link stores nothing, so the
           article the admin had just pasted was quietly not kept. */
        urlInput.addEventListener("keydown", e => {
            if (e.key !== "Enter" || e.isComposing) return;
            e.preventDefault();
            if (!button.disabled) button.click();
        });

        // Editing the link away from what was stored puts the field back to
        // "not read yet", so it cannot look saved when it is not.
        urlInput.addEventListener("input", refresh);
        if (detailsEl) detailsEl.addEventListener("input", refresh);
        refresh();
    }

    function wireDerivedStatus(formEl) {
        const wrap = formEl.querySelector(".admin-derived-status");
        if (!wrap) return;

        const badge = wrap.querySelector(".status-badge");
        const hidden = wrap.querySelector('input[name="status"]');
        const valueOf = name => {
            const field = formEl.querySelector(`[name="${name}"]`);
            return field ? field.value : "";
        };

        function update() {
            const startDate = valueOf("startDate");
            const startTime = valueOf("startTime");
            const endDate = valueOf("endDate");
            const endTime = valueOf("endTime");
            const startIso = startDate && startTime ? `${startDate}T${startTime}:00Z` : "";
            const endIso = endDate && endTime ? `${endDate}T${endTime}:00Z` : "";

            if (!startIso) {
                // A date is no longer required, and an event without one is
                // genuinely upcoming rather than in an unknown state — it has
                // been announced, it just isn't scheduled. This says exactly
                // what the site will say about it (see js/event-status.js).
                badge.textContent = EventStatus.LABELS.upcoming;
                badge.className = "status-badge status-upcoming";
                hidden.value = "upcoming";
                return;
            }

            const status = EventStatus.fromDates(startIso, endIso, "upcoming");
            badge.textContent = EventStatus.LABELS[status] || status;
            badge.className = `status-badge status-${status}`;
            hidden.value = status;
        }

        ["startDate", "startTime", "endDate", "endTime"].forEach(name => {
            const field = formEl.querySelector(`[name="${name}"]`);
            if (field) field.addEventListener("input", update);
        });

        update();
    }

    /* The way into openForm from a button. Edit, "Add maze"/"Add event" and
       the sidebar shortcuts all called openForm directly, which rebuilt the
       form over whatever was in it — so pressing Edit on the next maze
       while half-way through this one threw the unsaved work away without
       a word. Cancel already asked first (requestCloseForm); this asks the
       same question on the way in. */
    async function requestOpenForm(key, editId, editBtn) {
        if (refuseWhileSaving(key)) return;
        if (isFormDirty(key)) {
            const ok = await showConfirmDialog("Discard your unsaved changes to the entry you have open? Anything you have added or edited since opening it will be lost.", { danger: true });
            if (!ok) return;
            if (refuseWhileSaving(key)) return;
        }
        // A maze read without its furni is read whole first (see readFullRoom).
        if (key === "rooms" && editId != null && !(await readFullRoom(editId, editBtn))) return;
        if (refuseWhileSaving(key)) return;
        // Whatever the form being replaced uploaded and never saved.
        discardFormUploads(key);
        openForm(key, editId);
    }

    function openForm(key, editId) {
        // The sidebar quick-add buttons work from whichever tab is showing,
        // and Edit can be reached the same way — so bring the owning panel
        // up first, or the form would open inside a hidden panel and appear
        // to do nothing at all.
        showPanel(PANEL_FOR_COLLECTION[key] || key);
        const cfg = COLLECTIONS[key];
        const isEdit = editId !== undefined && editId !== null;
        const item = isEdit ? (cfg.getAll().find(i => i.id === editId) || {}) : {};
        const isEvents = key === "events";
        const isRooms = key === "rooms";

        /* Reset before anything else. wireFurniEditor only assigns a new
           draft when the form HAS a furni section — a maze with no room
           images yet has none — so without this, Edit on maze A and then
           Edit on imageless maze B carried A's furni draft into B, and
           Save wrote A's furni onto B. */
        cfg.formEl._furniDraft = null;
        cfg.formEl._renderFurni = null;
        cfg.formEl._syncFurniRooms = null;
        /* And the last record's gallery (10 Oct 2026, the bug scan): the
           furni editor is wired before this opening's gallery draft is
           assigned, and its room list reads _galleryDraft first — so Edit
           on maze B straight from maze A's open form listed A's rooms in
           B's furni editor, and furni added there went against A's
           pictures (and was dropped from B on Save as belonging to none). */
        cfg.formEl._galleryDraft = null;
        // Rooms moved to a new picture address in this opening — see
        // moveFurniKey. Another record's moves mean nothing here.
        cfg.formEl._furniMoves = new Map();

        /* The after-save bookkeeping — see imageKeysOf and
           discardFormUploads. What the stored record held when this form
           opened is what the form may delete after a save. */
        cfg.formEl._pendingDeletes = new Set();
        cfg.formEl._sessionUploads = new Set();
        // A refused save's pictures, if this record had one — see the 409
        // branch in submitForm.
        if (isEdit) takeParkedUploads(cfg.formEl, key, editId);
        cfg.formEl._storedKeys = imageKeysOf(item);
        cfg.formEl._saveAmbiguous = false;
        AdminOnce.forget(cfg.formEl);
        // This opening, as distinct from the last one on the same element:
        // an upload still in flight from before is recognised as stale by
        // it, and it counts this opening's uploads — see formUpload.
        cfg.formEl._openSession = { uploads: 0 };
        cfg.formEl._saving = false;

        /* When the record was last saved, as this form first saw it. Sent
           back with the save so the server can refuse it (409) if somebody
           else has saved the record since — see _baseUpdatedAt in
           netlify/functions/rooms.js. "" for a record that has never been
           edited since the field existed. */
        cfg.formEl._baseUpdatedAt = item.updatedAt || "";
        // And the address's own version, as this form first saw it (THE
        // ADDRESS'S OWN VERSION in rooms.js; scan 18 Nov evening).
        cfg.formEl._baseSlugAt = item.slugAt || "";
        // And the spotlight's (18 Dec 2026, the bug scan): see takeSwitchIntoForm.
        cfg.formEl._baseSpotlightAt = item.spotlightAt || "";
        // The stored furni as it was, to tell at save time whether the
        // furni editor changed anything — see submitForm.
        cfg.formEl._furniOriginal = JSON.stringify(item.furni || {});

        // _galleryDraft/_selectedTags/_entranceOldVersions/_finishOldVersions
        // all get freshly reassigned further down for whichever item is
        // being edited — these 3 "which old-versions panel is expanded"
        // flags don't, so without resetting them here too, opening Edit on
        // item A (expanding its panel), then Edit on item B without hitting
        // Cancel first, carried A's expanded state into B's freshly-loaded
        // form (closeForm already resets these on the way out, but not on
        // the way back in for a direct Edit-to-Edit switch).
        cfg.formEl._expandedOldVersions = null;
        cfg.formEl._entranceOldVersionsExpanded = null;
        cfg.formEl._finishOldVersionsExpanded = null;

        /* A stored status not in the list is carried as an extra selected
           option, exactly as the Hotel field below does it. Without it the
           <select> fell back to its first option and an untouched save
           rewrote the maze to "Open". (rooms.js refuses an unrecognised
           status, so such a save now says so instead of changing it.) */
        /* A maze stored before Collab became its own box (4 Oct 2026) has
           status "collab": it opens with the box ticked and its status on
           Unknown until somebody says whether it is open or closed. */
        const legacyCollab = !isEvents && item.status === "collab";
        const shownStatus = legacyCollab ? "unknown" : item.status;
        const statusKnown = !shownStatus || cfg.statusOptions.some(([value]) => value === shownStatus);
        const statusOptionsHtml = cfg.statusOptions.map(([value, label]) =>
            `<option value="${value}" ${shownStatus === value ? "selected" : ""}>${label}</option>`
        ).join("") + (statusKnown ? "" :
            `<option value="${escapeHtml(shownStatus)}" selected>${escapeHtml(shownStatus)} (unrecognised)</option>`);
        const isCollab = !isEvents && (item.collab === true || legacyCollab);

        // Mazes still pick their own status. Events don't get the dropdown:
        // the site works an event's status out from its start/end dates
        // (js/event-status.js), so a control here would only be a second,
        // disagreeing answer that quietly did nothing. It's shown read-only
        // instead — and further down the form, directly under the date
        // fields it's derived from, where it reads as a consequence of them
        // rather than something to fill in.
        const statusFieldHtml = isEvents
            ? ""
            : fieldRow("Status", `<select name="status">${statusOptionsHtml}</select>`) + `
                <label class="admin-check"><input type="checkbox" name="collab" value="1" ${isCollab ? "checked" : ""}> Collab maze (built together by several people). It is listed under Collab, with its Open or Closed status as well.</label>
                ${legacyCollab ? `<p class="admin-hint">This maze was marked Collab before that was its own box, so its status is not known yet: choose Open or Closed above.</p>` : ""}`;

        // The hidden input keeps `status` in the submitted form data (the
        // save handler reads data.status for both kinds), so the stored
        // field is written in step with what's derived rather than left to
        // drift. wireDerivedStatus keeps both it and the badge current as
        // the dates are edited.
        const derivedStatusFieldHtml = isEvents
            ? `
                <div class="admin-field admin-derived-status">
                    <span>Status</span>
                    <p class="admin-derived-status-value"><span class="status-badge"></span></p>
                    <input type="hidden" name="status" value="${escapeHtml(item.status || "upcoming")}">
                    <p class="admin-hint">Set automatically from the dates above: LIVE once the start passes, Past once the end does, Archived after ${EventStatus.ARCHIVE_YEARS} year${EventStatus.ARCHIVE_YEARS === 1 ? "" : "s"}.</p>
                </div>
              `
            : "";

        // Events only. Sits with Host rather than down by the dates,
        // because it says what the event IS rather than when it runs.
        const ecSeasonFieldHtml = isEvents
            ? fieldRow("Event type", `<select name="ecSeason">${EC_SEASON_OPTIONS.map(([value, label]) =>
                `<option value="${value}" ${(item.ecSeason || "") === value ? "selected" : ""}>${label}</option>`
              ).join("")}</select>`) +
              `<p class="admin-hint">An EC event carries its season badge and name plate wherever it is listed. Regular events look exactly as they always have.</p>`
            : "";

        /* Events only. An event's write-up usually already exists on Habbo's
           own site; pasting the link here and pressing Add Article reads it
           once and stores it on the event, so the site shows the piece
           itself rather than sending the reader away to it.

           It stands in for Full details rather than sitting beside it: two
           long-form fields, one of them silently winning, is a way to lose
           work. Whichever is filled disables the other (see wireArticle). */
        const article = item.article && item.article.body ? item.article : null;
        const articleFieldHtml = isEvents
            ? `
                <div class="admin-field admin-article-field">
                    <span>Article link</span>
                    <div class="admin-article-row">
                        <input type="text" name="articleUrl" class="admin-article-url" placeholder="https://origins.habbo.com/community/article/..." value="${escapeHtml((article && article.url) || "")}">
                        <button type="button" class="admin-action-pill admin-article-btn">Add article</button>
                    </div>
                    <p class="admin-hint">A Habbo Origins article link. Add article reads it and keeps a copy, which is what the event then shows in place of its full details.</p>
                    <div class="admin-article-status" hidden></div>
                </div>
              `
            : "";

        const difficultyOptionsHtml = DIFFICULTY_OPTIONS.map(([value, label]) =>
            `<option value="${value}" ${(item.difficulty || "") === value ? "selected" : ""}>${label}</option>`
        ).join("");
        const difficultyFieldHtml = isRooms
            ? fieldRow("Difficulty", `<select name="difficulty">${difficultyOptionsHtml}</select>`)
            : "";

        function splitIso(iso) {
            const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/.exec(iso || "");
            return m ? { date: m[1], time: m[2] } : { date: "", time: "" };
        }
        const start = isEvents ? splitIso(item.date) : { date: "", time: "" };
        const end = isEvents ? splitIso(item.endDate) : { date: "", time: "" };

        const openedDate = isRooms ? parseMazeDate(item[cfg.fieldMap.date]) : { day: "", month: "", year: "" };
        /* A stored opening date this form cannot show (not YYYY-MM or
           YYYY-MM-DD — "Summer 2004", say) used to read back as three blank
           boxes and save as "", erasing it. It is kept aside instead and
           written back as it was unless a date is picked. */
        const rawDate = isRooms ? String(item[cfg.fieldMap.date] || "") : "";
        cfg.formEl._rawDate = rawDate && !openedDate.year ? rawDate : "";
        const dayOptionsHtml = ["<option value=\"\">—</option>"].concat(
            Array.from({ length: 31 }, (_, i) => {
                const v = String(i + 1).padStart(2, "0");
                return `<option value="${v}" ${openedDate.day === v ? "selected" : ""}>${i + 1}</option>`;
            })
        ).join("");
        const monthOptionsHtml = ["<option value=\"\">Month</option>"].concat(
            MONTH_NAMES.map((name, i) => {
                const v = String(i + 1).padStart(2, "0");
                return `<option value="${v}" ${openedDate.month === v ? "selected" : ""}>${name}</option>`;
            })
        ).join("");

        const dateFieldHtml = isEvents
            ? `
                ${fieldRow("Event start date (UTC)", `<input type="date" name="startDate" value="${start.date}">`)}
                ${fieldRow("Event start time (UTC, 24-hour)", `<input type="time" name="startTime" value="${start.time}">`)}
                ${fieldRow("Event end date (UTC)", `<input type="date" name="endDate" value="${end.date}">`)}
                ${fieldRow("Event end time (UTC, 24-hour)", `<input type="time" name="endTime" value="${end.time}">`)}
                <p class="admin-hint">All four fields are UTC. The site shows this as-is — it does not convert to a visitor's local timezone.</p>
                <p class="admin-hint">Leave them blank for an event that has no date set yet. It counts as upcoming and shows on the site with its date reading "TBC", so it can be announced before it is scheduled.</p>
                ${spotlightFieldsHtml(item, splitIso)}
              `
            : `
                <div class="admin-field admin-date-field">
                    <span>${cfg.dateLabel}</span>
                    <div class="admin-date-parts">
                        <select name="dateDay" aria-label="Day">${dayOptionsHtml}</select>
                        <select name="dateMonth" aria-label="Month">${monthOptionsHtml}</select>
                        <input type="number" name="dateYear" aria-label="Year" placeholder="Year" min="2000" max="2100" value="${openedDate.year}">
                    </div>
                    <p class="admin-hint">Leave Day on "—" if the exact day it opened isn't known — the site will just show the month and year.</p>
                    ${cfg.formEl._rawDate ? `<p class="admin-hint">Stored as "${escapeHtml(cfg.formEl._rawDate)}", which isn't a date these boxes can show. It is kept exactly as it is unless you pick a month and year.</p>` : ""}
                </div>
              `;

        const tagsFieldHtml = isRooms
            ? `
                <div class="admin-field admin-tags-field">
                    <span>Tags</span>
                    <div class="tag-chip-list" id="tag-chip-list"><p class="admin-empty">Loading tags…</p></div>
                    <div class="admin-tag-add">
                        <input type="text" class="admin-tag-new-input" placeholder="Add a new tag…">
                        <button type="button" class="admin-action-pill admin-tag-add-btn">+ Add Tag</button>
                    </div>
                    <p class="admin-tag-status" style="display:none;"></p>
                </div>
              `
            : fieldRow("Tags (comma-separated)", `<input type="text" name="tags" value="${escapeHtml((item.tags || []).join(", "))}">`);

        // Entrance/Finish share this layout: a live preview + label input
        // (identical row markup to a gallery room). The thumb itself is the
        // whole upload/replace target — click or drop a file directly onto
        // it — same pattern as a gallery room's own thumb (see
        // wireGalleryEditor); no separate "choose file, then click Upload"
        // control needed. See wireBookendUpload.
        function bookendSectionHtml(kind, title, hint, entry) {
            const kindLabel = kind === "entrance" ? "Entrance" : "Finish";
            const thumbHtml = entry.image
                ? `<label class="admin-gallery-thumb admin-gallery-thumb-filled" style="background-image:url('${imgCdn(entry.image, 100, 100, 55)}');">
                       <input type="file" class="admin-gallery-thumb-file admin-${kind}-file" accept="image/png,image/jpeg,image/gif,image/webp">
                       <span class="admin-gallery-thumb-replace-text">Replace image</span>
                   </label>`
                : `<label class="admin-gallery-thumb admin-gallery-thumb-empty">
                       <input type="file" class="admin-gallery-thumb-file admin-${kind}-file" accept="image/png,image/jpeg,image/gif,image/webp">
                       <span class="admin-gallery-thumb-upload-text">Drag or click to upload image</span>
                   </label>`;
            return `
                <div class="admin-field admin-${kind}-field">
                    <span>${title}</span>
                    <p class="admin-hint">${hint}</p>
                    <div class="admin-gallery-row">
                        <div class="admin-gallery-row-top">
                            ${thumbHtml}
                            <input type="text" name="${kind}Label" class="admin-gallery-label" placeholder="Label (e.g. ${kindLabel})" value="${escapeHtml(entry.label || kindLabel)}">
                        </div>
                        <div class="admin-gallery-actions">
                            <button type="button" class="admin-pill-btn admin-${kind}-oldversions-toggle" title="Add or view older versions of this image">Old version</button>
                            <button type="button" class="admin-pill-btn admin-pill-danger admin-${kind}-remove" title="Remove" ${entry.image ? "" : "disabled"}>Remove</button>
                        </div>
                        <div class="admin-${kind}-oldversions-container"></div>
                    </div>
                    <input type="hidden" name="${kind}Image" value="${escapeHtml(entry.image || "")}">
                    <p class="admin-${kind}-status" style="display:none;"></p>
                </div>
            `;
        }

        // Rooms and events share the exact same gallery mechanism (entrance
        // bookend, ordered image list, finish bookend) and the exact same
        // public-facing viewer — only the wording below adapts per
        // collection so an event's form doesn't talk about "rooms".
        const hasGallery = isRooms || isEvents;
        const galleryItemNoun = isRooms ? "room" : "photo";

        const entrance = item.entrance || {};
        const entranceSectionHtml = hasGallery
            ? bookendSectionHtml("entrance", "<strong>ENTRANCE IMAGE</strong>", "Use for stand-alone entrance rooms; if an entrance is part of the total room-count, add it as room 1", entrance)
            : "";

        const gallerySectionHtml = hasGallery ? `
            <div class="admin-field admin-gallery-field">
                <span>${isRooms ? "<strong>ROOM-BY-ROOM GALLERY</strong>" : "Photo gallery (optional)"}</span>
                <p class="admin-hint">Upload a screenshot for each ${galleryItemNoun}, in order — drag the &#9776; handle or use the arrows to reorder them.${isRooms ? ' A room can be added with just a label and no image yet — the site shows an "Awaiting Room Image" placeholder until you edit one in.' : ""} Select several files at once to add them all in one go, sorted by file name — the label field below only applies when adding a single image.</p>
                <div class="admin-gallery-list"></div>
                <div class="admin-gallery-add">
                    <input type="text" class="admin-gallery-new-label" placeholder="${isRooms ? "Room label (e.g. Room 12)" : "Photo label"}">
                    <input type="file" class="admin-gallery-new-file" accept="image/png,image/jpeg,image/gif,image/webp" multiple>
                    <button type="button" class="admin-action-pill admin-gallery-add-btn">+ Add ${isRooms ? "Room" : "Photo"} Image</button>
                </div>
                <div class="admin-gallery-add admin-url-add">
                    <input type="text" class="admin-gallery-url" placeholder="…or paste an archive image address (/.netlify/functions/image?key=rooms/…)">
                    <button type="button" class="admin-pill-btn admin-gallery-url-btn">+ Add from URL</button>
                </div>
                <p class="admin-gallery-status" style="display:none;"></p>
            </div>
        ` : "";

        // Rendered for every maze, not just once a scan has recorded
        // something: furni can now be added by hand, and an unscanned maze
        // is precisely where you would want to. Rooms with nothing against
        // them show as empty tabs with an Add button.
        /* And for a maze with no room pictures yet (10 Oct 2026): it was
           left out until the maze was saved with some and opened again.
           The editor says "Add some room images first" while there are
           none, and _syncFurniRooms brings each room's tab in as its
           picture is added. */
        /* Mazes only. Furni is what an archive of MAZES is for — what was in
           the room, so it can be found again — and an event is a happening
           rather than a room: its images are posters and promos, and a scan
           of one records the furni in somebody's advert.

           No event has ever carried any, so nothing is being thrown away by
           this. Nor could it be: submitForm only writes payload.furni when
           _furniDraft exists, and that is set by the editor below — so an
           event saved from here leaves whatever is stored exactly as it is. */
        const furniSectionHtml = isRooms ? `
            <div class="admin-field admin-furni-field">
                <span>Furni in these rooms</span>
                <p class="admin-hint">What the scan detected in each room image, plus anything added by hand. Hide keeps a detection in the record but stops the site showing it &mdash; better than Remove for a false positive, since a rescan would find it again either way. Hand-added furni is kept through a rescan; detections are not.</p>
                <div class="admin-furni-list"></div>
            </div>
        ` : "";

        // Shown for both mazes and events. These don't join the gallery
        // sequence — each one gets a photo-wall icon on the corner of the
        // gallery viewport on the public site, opening a draggable photo
        // frame with the picture and the name given here.
        const relatedSectionHtml = `
            <div class="admin-field admin-related-field">
                <span>Related images (optional)</span>
                <p class="admin-hint">Extra pictures attached to this ${cfg.singular.toLowerCase()} — press cuttings, posters, before-and-afters. Each one appears as a small photo icon on the bottom-right of the image viewer, opening a draggable photo frame with its name underneath. Drop images here (several at once is fine) and they upload straight away; name each one in the row it adds. Drag the &#9776; handle or use the arrows to reorder them — that order is the order their icons appear in, left to right.</p>
                <div class="admin-related-list"></div>
                <input type="file" class="admin-related-new-file" accept="image/png,image/jpeg,image/gif,image/webp" multiple>
                <div class="admin-gallery-add admin-url-add">
                    <input type="text" class="admin-related-url" placeholder="…or paste an archive image address (/.netlify/functions/image?key=rooms/…)">
                    <button type="button" class="admin-pill-btn admin-related-url-btn">+ Add from URL</button>
                </div>
                <p class="admin-related-status" style="display:none;"></p>
            </div>
        `;

        const finish = item.finish || {};
        const finishSectionHtml = hasGallery
            ? bookendSectionHtml("finish", "Finish image (optional)", `Always shown last in the gallery, after every other image — use it for the ${cfg.singular.toLowerCase()}'s finish or closing screenshot.`, finish)
            : "";


        cfg.formEl.innerHTML = `
            <h3 class="admin-form-title">${isEdit ? "Edit " + cfg.singular : "Add a New " + cfg.singular}</h3>
            ${fieldRow(cfg.titleLabel, `<input type="text" name="title" required value="${escapeHtml(item[cfg.fieldMap.title] || "")}">`)}
            ${window.AddressField ? window.AddressField.html(isRooms ? "maze" : "event", isEdit ? item.slug || "" : "") : ""}
            ${fieldRow(cfg.subtitleLabel, `<input type="text" name="subtitle" value="${escapeHtml(item[cfg.fieldMap.subtitle] || "")}">`)}
            ${ecSeasonFieldHtml}
            ${statusFieldHtml}
            ${difficultyFieldHtml}
            ${fieldRow("Hotel", `<select name="hotel">${HOTEL_OPTIONS.map(([value, label]) =>
                // An existing maze whose stored hotel is not in the list
                // (older free-text entries) would otherwise silently show as
                // the first option and get rewritten to it on the next save,
                // so its own value is carried as an extra selected option.
                `<option value="${value}" ${(item.hotel || "") === value ? "selected" : ""}>${label}</option>`
            ).join("")}${HOTEL_OPTIONS.some(([value]) => value === (item.hotel || "")) ? "" :
                // Escaped in the attribute as well as the label: the value
                // attribute is what the form submits, and the parser decodes
                // &amp;/&quot; back to the stored characters, so escaping is
                // what makes open-then-save give back exactly what was stored
                // (unescaped, a `"` cut the value short and an "&amp;" typed
                // as text came back as a bare "&").
                `<option value="${escapeHtml(item.hotel)}" selected>${escapeHtml(item.hotel)} (unrecognised)</option>`}</select>`)}
            ${dateFieldHtml}
            ${derivedStatusFieldHtml}
            ${tagsFieldHtml}
            ${fieldRow("Thumbnail image", `
                <div class="admin-thumb-upload" data-pic="thumb">
                    <input type="text" name="thumb" value="${escapeHtml(item.thumb || "")}" placeholder="assets/... or https://...">
                    <input type="file" class="admin-thumb-file" accept="image/png,image/jpeg,image/gif,image/webp">
                    <span class="admin-thumb-status"></span>
                </div>
            `)}
            ${formattedFieldRow("Short description (shown on the card)", "description", item.description, 2, FULL_FORMATTING,
                "Cards show this as plain text. Its formatting shows in the popup when there are no full details.")}
            ${articleFieldHtml}
            ${formattedFieldRow("Full details (shown in the popup, optional)", "details", item.details, 6, FULL_FORMATTING,
                "A blank line starts a new paragraph. Links go to https:// addresses, or inside the site as maze:maze-id, event:event-id or guide:guide-id — and console:entry opens the Event Submission form.")}
            ${fieldRow("Links &amp; References (optional, shown directly beneath the description)", `<textarea name="linksReferences" rows="3">${escapeHtml(item.linksReferences || "")}</textarea>`)}
            ${entranceSectionHtml}
            ${gallerySectionHtml}
            ${finishSectionHtml}
            ${relatedSectionHtml}
            ${furniSectionHtml}
            <p class="admin-form-error" style="display:none;"></p>
            <div class="admin-form-actions">
                <button type="submit" class="admin-action-pill admin-pill-solid">Save</button>
                <button type="button" class="admin-action-pill admin-cancel-btn">Cancel</button>
            </div>
        `;

        cfg.formEl.dataset.editId = isEdit ? editId : "";
        /* The address (/maze/<slug>), which follows the name unless it is set
           by hand — see js/admin-address.js. A clash is looked for among the
           other records' addresses, ids and old addresses, the same three
           the server refuses. */
        cfg.formEl._address = window.AddressField ? window.AddressField.wire(cfg.formEl, {
            titleInput: cfg.formEl.querySelector('input[name="title"]'),
            current: isEdit ? item.slug || "" : "",
            manual: isEdit ? item.slugManual : undefined,
            prefix: isRooms ? "maze" : "event",
            taken: slug => {
                const other = cfg.getAll().find(r => r.id !== editId
                    && (r.slug === slug || r.id === slug || (Array.isArray(r.slugAliases) && r.slugAliases.includes(slug))));
                return other ? other[cfg.fieldMap.title] || other.id : "";
            },
            // …and a deleted one's (28 Sept 2026), which the server refuses
            // just the same — see readFullWithRetired. Read live, so a
            // record deleted while this form is open counts at once.
            retired: slug => window.AddressField.retiredCheck(retiredAddresses[key])(slug)
        }) : null;
        cfg.formEl.classList.add("is-open");
        cfg.addBtn.style.display = "none";
        cfg.formEl.querySelector(".admin-cancel-btn").addEventListener("click", () => requestCloseForm(key));

        // Every upload made while this form is open (thumbnail, room images)
        // is namespaced under this prefix — the real room id once saved, or
        // a throwaway draft id for a maze that doesn't exist yet. Either way
        // the resulting image URL is stored directly in the field, so it
        // doesn't matter that the prefix isn't the "final" id.
        const uploadPrefix = item.id || `draft-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

        wireThumbUpload(cfg.formEl, uploadPrefix);
        if (isEvents) wireThumbUpload(cfg.formEl, uploadPrefix, "spotlightImage");
        if (isEvents) wireSpotlightPicture(cfg.formEl);
        wireFormatting(cfg.formEl);
        if (isEvents) wireDerivedStatus(cfg.formEl);
        // The stored copy travels on the form, not in the field — the field
        // only holds the link it came from.
        cfg.formEl._articleDraft = article;
        if (isEvents) wireArticle(cfg.formEl);
        cfg.formEl._relatedDraft = (item.relatedImages || []).map(normalizeRelatedEntry);
        wireRelatedEditor(cfg.formEl, uploadPrefix);
        wireFurniEditor(cfg.formEl, item);
        if (hasGallery) {
            wireBookendUpload(cfg.formEl, "entrance", uploadPrefix);
            wireBookendUpload(cfg.formEl, "finish", uploadPrefix);
            cfg.formEl._entranceOldVersions = ((item.entrance && item.entrance.oldVersions) || []).map(normalizeOldVersionEntry);
            cfg.formEl._finishOldVersions = ((item.finish && item.finish.oldVersions) || []).map(normalizeOldVersionEntry);
            wireBookendOldVersions(cfg.formEl, "entrance", uploadPrefix);
            wireBookendOldVersions(cfg.formEl, "finish", uploadPrefix);
            cfg.formEl._galleryDraft = (item.gallery || []).map(normalizeGalleryEntry);
            wireGalleryEditor(cfg.formEl, uploadPrefix, isRooms);
        }
        if (isRooms) {
            cfg.formEl._selectedTags = new Set((item.tags || []).map(t => t.trim()).filter(Boolean));
            wireTagPicker(cfg.formEl);
        }

        if (isEvents) wireSpotlightColour(cfg.formEl);

        cfg.formEl.scrollIntoView({ behavior: "smooth", block: "nearest" });

        // Taken last, once every draft and field above has been assigned,
        // so it records the form exactly as the admin first sees it.
        cfg.formEl._openSnapshot = formSnapshot(cfg.formEl);
        // After the snapshot, on purpose: rescued furni is a change the
        // admin still has to save — see applyFurniRescue.
        if (isEdit) applyFurniRescue(cfg.formEl, key, editId);

        activeFormKey = key;
        syncFloatingBar();
        syncFloatingBusy();
    }

    /* The floating bar belongs to the form's own panel (1 Oct 2026). It sits
       in .admin-stage, outside every panel, so with a maze open it stayed
       pinned over Players, Bans and the rest, and its Save there submitted
       a form nobody could see — a refusal was written into that hidden
       form, so the press seemed to do nothing. Now it shows only while the
       panel holding the active form is the one on screen, and comes back
       with it. Its label says "Unsaved changes" only when there are some;
       it said so the moment a form opened. */
    let shownPanel = null;
    const floatingLabelEl = floatingActionsEl ? floatingActionsEl.querySelector(".admin-floating-actions-label") : null;
    function syncFloatingBar() {
        if (!floatingActionsEl) return;
        /* Mazes and Events each have a form of their own, and both can be
           open at once (1 Oct 2026, final scan). With a maze open, opening
           an event made Events the active form; back on Mazes the bar then
           stayed away from the maze form still open there, since it was
           not the active one. The form open on the panel being shown is
           the one the bar acts for. */
        const panelOf = key => PANEL_FOR_COLLECTION[key] || key;
        if (shownPanel && (!activeFormKey || panelOf(activeFormKey) !== shownPanel)) {
            const here = Object.keys(COLLECTIONS).find(k => panelOf(k) === shownPanel &&
                COLLECTIONS[k].formEl && COLLECTIONS[k].formEl.classList.contains("is-open"));
            if (here) { activeFormKey = here; syncFloatingBusy(); }
        }
        const on = !!activeFormKey && panelOf(activeFormKey) === shownPanel;
        floatingActionsEl.classList.toggle("open", on);
        if (on) syncFloatingLabel();
    }
    function syncFloatingLabel() {
        if (!floatingLabelEl || !activeFormKey) return;
        floatingLabelEl.textContent = isFormDirty(activeFormKey) ? "Unsaved changes" : "Editing";
    }
    // Typing, picking and the chip/gallery buttons all land here. Deferred,
    // so a click handler that changes a draft has run before it is measured.
    /* A dialog's buttons sit outside the form (1 Oct 2026, final fixes):
       answering a confirm the form asked ("Remove this room?") changes
       the draft once it resolves, so a press in an overlay re-measures
       too. Uploads re-measure from formUpload once they land. */
    ["input", "change", "click"].forEach(type => document.addEventListener(type, e => {
        if (!activeFormKey || !floatingActionsEl.classList.contains("open")) return;
        const formEl = COLLECTIONS[activeFormKey].formEl;
        const t = e.target;
        if (!formEl || !t) return;
        if (formEl.contains(t) || (t.closest && t.closest(".modal-overlay"))) setTimeout(syncFloatingLabel, 0);
    }, true));

    /* The floating Save/Cancel, greyed while the form they act on is
       saving. submitForm and refuseWhileSaving already refuse a second
       press; this is so the buttons look it, rather than appearing to do
       nothing. Follows whichever form is active — the other collection's
       form can be mid-save while this one is open. */
    function syncFloatingBusy() {
        const busy = !!(activeFormKey && COLLECTIONS[activeFormKey].formEl._saving);
        floatingSaveBtn.disabled = busy;
        floatingCancelBtn.disabled = busy;
    }

    /* ---------- losing work by accident ----------

       Every destructive SUB-action in here already asks first ("Remove this
       older version image?"), but abandoning the whole edit did not — Cancel
       threw the form away silently, and closing the tab took it with no
       word at all. Adding furni by hand is minutes of work that exists
       nowhere else until Save is pressed.

       Dirtiness is measured by comparing a snapshot taken when the form
       opened against one taken now, rather than by watching for changes.
       Most of what can change in here is not a form field at all — the
       furni, gallery, related-image and old-version drafts are plain
       objects mutated by their own editors, which fire no input event — so
       a listener-based approach would have to be wired into every one of
       those call sites and would silently miss any added later. */
    function formSnapshot(formEl) {
        const fields = {};
        try {
            new FormData(formEl).forEach((value, name) => {
                // File objects do not serialise; their filename is enough to
                // notice a change, and an upload writes its result into a
                // text field here anyway.
                const v = (value instanceof File) ? value.name : value;
                fields[name] = (fields[name] === undefined) ? v : [].concat(fields[name], v);
            });
        } catch (e) { /* a form mid-teardown has nothing worth comparing */ }
        return JSON.stringify({
            fields,
            gallery: formEl._galleryDraft || null,
            related: formEl._relatedDraft || null,
            furni: formEl._furniDraft || null,
            tags: formEl._selectedTags ? [...formEl._selectedTags].sort() : null,
            entranceOld: formEl._entranceOldVersions || null,
            finishOld: formEl._finishOldVersions || null,
            /* The Address field is deliberately unnamed (see html() in
               js/admin-address.js), so FormData above never sees it — and
               an edit that only changed the address read as clean: Cancel
               threw it away without asking, and so did logging out. What
               the save would send is compared instead of the input's text,
               so a field tidied on blur is not a change by itself. */
            address: formEl._address ? JSON.stringify(formEl._address.payload()) : null
        });
    }

    function isFormDirty(key) {
        const formEl = COLLECTIONS[key] && COLLECTIONS[key].formEl;
        if (!formEl || !formEl.classList.contains("is-open")) return false;
        if (formEl._openSnapshot === undefined || formEl._openSnapshot === null) return false;
        return formSnapshot(formEl) !== formEl._openSnapshot;
    }

    /* The form's own error line, scrolled into view — Save and Cancel are
       pressed from a floating bar, often far below where it sits. */
    function formNotice(formEl, message) {
        const errorEl = formEl && formEl.querySelector(".admin-form-error");
        if (!errorEl) return;
        errorEl.textContent = message;
        errorEl.style.display = "block";
        errorEl.scrollIntoView({ behavior: "smooth", block: "center" });
    }

    /* No closing (or swapping) a form while its save is in flight.

       Cancel pressed mid-save threw the form away — deleting everything it
       had uploaded, as a discard should — and then the save landed, and the
       record it had just written pointed at pictures that were gone. The
       save is left to finish; it closes the form itself when it lands, or
       leaves it open with the reason if it does not. */
    function refuseWhileSaving(key) {
        const formEl = COLLECTIONS[key] && COLLECTIONS[key].formEl;
        if (!formEl || !formEl._saving) return false;
        formNotice(formEl, "Still saving — wait for it to finish.");
        return true;
    }

    // Cancel, from the form's own button or the floating one. The prompt is
    // skipped entirely when nothing has been touched, so the ordinary
    // "opened it to look, closing it again" path is unchanged.
    async function requestCloseForm(key) {
        if (refuseWhileSaving(key)) return;
        if (isFormDirty(key)) {
            /* After a refused save the furni changes are held for the next
               opening (furniRescue), so this must not say everything goes
               (2 Oct 2026: it was believed, and nearly cost a day's furni). */
            const formEl = COLLECTIONS[key] && COLLECTIONS[key].formEl;
            const id = formEl && formEl.dataset.editId;
            const rescued = !!(id && furniRescue.has(rescueKeyOf(key, id)));
            const ok = await showConfirmDialog(rescued
                ? "Close this entry? Text you typed since opening it will be lost, but your furni changes are kept: reopen it and they're put back for you to check and save."
                : "Discard your unsaved changes to this entry? Anything you have added or edited since opening it will be lost.", { danger: true });
            if (!ok) return;
            // The dialog is awaited: a Save pressed behind it is possible.
            if (refuseWhileSaving(key)) return;
        }
        // Asked even when the form reads as clean: an image uploaded and
        // then removed again leaves the drafts as they were, but the upload
        // itself is still sitting in storage.
        discardFormUploads(key);
        closeForm(key);
    }

    function closeForm(key) {
        const cfg = COLLECTIONS[key];
        // Cleared before anything else: closeForm also runs on logout and on
        // panel switches, and a stale snapshot would make the next
        // beforeunload think there were changes in a form that is gone.
        cfg.formEl._openSnapshot = null;
        cfg.formEl.classList.remove("is-open");
        cfg.formEl.innerHTML = "";
        cfg.formEl._galleryDraft = null;
        cfg.formEl._relatedDraft = null;
        cfg.formEl._furniDraft = null;
        cfg.formEl._furniMoves = null;
        cfg.formEl._renderFurni = null;
        cfg.formEl._syncFurniRooms = null;
        cfg.formEl._selectedTags = null;
        cfg.formEl._expandedOldVersions = null;
        cfg.formEl._entranceOldVersions = null;
        cfg.formEl._finishOldVersions = null;
        cfg.formEl._entranceOldVersionsExpanded = null;
        cfg.formEl._finishOldVersionsExpanded = null;
        // Dropped, not acted on: a close after a successful save has
        // already flushed these (submitForm), and any other close is the
        // edit being abandoned — the stored record still uses every picture
        // that was queued for deletion.
        cfg.formEl._pendingDeletes = null;
        cfg.formEl._sessionUploads = null;
        cfg.formEl._storedKeys = null;
        cfg.formEl._openSession = null;
        cfg.formEl._rawDate = "";
        cfg.addBtn.style.display = "inline-block";

        if (activeFormKey === key) {
            activeFormKey = null;
            floatingActionsEl.classList.remove("open");
            syncFloatingBusy();
        }
    }

    // Renders the shared tag vocabulary (plus any tags already on this room
    // that aren't in it yet, so nothing gets silently dropped) as clickable
    // chips, and wires up adding a brand new tag to the shared list.
    async function wireTagPicker(formEl) {
        const listEl = formEl.querySelector("#tag-chip-list");
        const newInput = formEl.querySelector(".admin-tag-new-input");
        const addBtn = formEl.querySelector(".admin-tag-add-btn");
        const status = formEl.querySelector(".admin-tag-status");
        /* The opening this picker belongs to, and ITS set of ticked tags,
           held from here on rather than read off the form each time. The
           form element outlives any one maze: after an await below it can
           have been closed (and its set nulled) or reopened on another maze
           (and given a new set), and reading formEl._selectedTags then
           ticked a tag created for maze A on maze B. */
        const session = formEl._openSession;
        const selected = formEl._selectedTags;
        const stillOpen = () => formEl._openSession === session && formEl._selectedTags === selected;

        let tagPool = [];
        let tagPoolFailed = false;

        /* Add and Enter are wired BEFORE the tag list is fetched, not after.
           They used to be attached at the end of this function, behind the
           await — so for as long as the list took to arrive, a new tag typed
           and Added did nothing at all, and Enter in the box did nothing
           either, with no sign that anything had been ignored. Pressed
           early, the add now waits for the list and then happens by itself
           (it needs the list to know whether the tag is already in it). */
        let tagsLoaded = false;
        let addQueued = false;
        addBtn.addEventListener("click", addNewTag);
        newInput.addEventListener("keydown", e => {
            if (e.key === "Enter") { e.preventDefault(); addNewTag(); }
        });

        try {
            tagPool = await Api.getTags();
        } catch (e) {
            tagPool = [];
            tagPoolFailed = true;
        }
        // The form moved on while the list loaded; the new opening has its
        // own picker.
        if (!stillOpen()) return;
        tagsLoaded = true;

        /* Built as elements rather than a joined string of markup. A tag is
           free text anyone with write access can create (see addNewTag
           below), and it went into both the data-tag attribute and the
           button's label unescaped — a `"` ended the attribute early and a
           tag spelled as markup ran as markup in this session. textContent
           and dataset cannot be read as HTML at all, and the tag also comes
           back out of dataset exactly as it went in, which is what the
           selected set is keyed on. */
        function renderChips() {
            const allTags = Array.from(new Set([...tagPool, ...selected]));
            listEl.innerHTML = "";
            if (!allTags.length && tagPoolFailed) {
                // Said out loud rather than left as an empty box, which reads
                // as "there are no tags" rather than "the list didn't load".
                const note = document.createElement("p");
                note.className = "admin-empty";
                note.textContent = "Couldn't load the tag list. Reopen this form to try again.";
                listEl.appendChild(note);
                return;
            }
            allTags.forEach(tag => {
                const chip = document.createElement("button");
                chip.type = "button";
                chip.className = "tag-chip" + (selected.has(tag) ? " selected" : "");
                chip.dataset.tag = tag;
                chip.textContent = tag;
                chip.addEventListener("click", () => {
                    if (selected.has(tag)) selected.delete(tag);
                    else selected.add(tag);
                    renderChips();
                });
                listEl.appendChild(chip);
            });
        }

        async function addNewTag() {
            const label = newInput.value.trim();
            if (!label) return;
            if (!tagsLoaded) {
                // Held until the list is in — see the handlers above.
                addQueued = true;
                status.textContent = "Adding it once the tag list has loaded…";
                status.style.display = "block";
                return;
            }
            addBtn.disabled = true;
            status.style.display = "none";
            try {
                const result = await Api.createTag(adminToken, label);
                // The tag exists now either way (it is shared vocabulary),
                // but it is only ticked on the maze it was typed for.
                if (!stillOpen()) return;
                if (!tagPool.some(t => t.toLowerCase() === result.label.toLowerCase())) {
                    tagPool.push(result.label);
                }
                selected.add(result.label);
                newInput.value = "";
                renderChips();
            } catch (err) {
                if (err.status === 401) { lockOut(); return; }
                status.textContent = err.message || "Couldn't add that tag.";
                status.style.display = "block";
            } finally {
                addBtn.disabled = false;
            }
        }

        renderChips();
        if (addQueued) {
            addQueued = false;
            status.style.display = "none";
            addNewTag();
        }
    }

    /* What is wrong with an event's four date fields, or "" if nothing is.

       They come in two all-or-nothing pairs. Both blank is a real answer —
       an event can be announced before it is scheduled, and the site says
       "Date TBC" for one — but half a pair is not: it is somebody partway
       through typing, and the only honest thing to do with it is say so.

       The time is not optional and cannot be defaulted. Every place the site
       prints an event's date prints a time beside it, so a missing one would
       have to be invented — and "00:00 UTC" shown as though it were the real
       start is a worse answer than asking. */
    /* ---------- the landing page spotlight (30 Sept 2026, the owner's) ----------

       An event can be put in the landing page's spotlight: its thumbnail
       under the Enter button, captioned, opening the event when pressed.
       Off unless ticked. The start and end are optional and each is a date
       AND a time, in UTC like the event's own: no start means straight
       away, no end means until it is unticked. Several events live at once
       take turns. See showSpotlight in js/welcome.js for the page's side
       and SPOTLIGHT in netlify/functions/events.js for what is accepted. */
    // The caption's colour when none is stored: .welcome-promo-cta's own
    // in css/style.css. The form shows it, and saves "" while it is left.
    const SPOTLIGHT_DEFAULT_COLOUR = "#ebe8ff";
    /* The caption's limit (SPOTLIGHT_CAPTION_MAX in netlify/functions/
       events.js): 80 characters as read, the ^ marks not counted, and no
       more than 40 marks on top. Counted as the server counts it, spaces
       run together and the ends trimmed (30 Oct 2026, the bug scan). */
    const SPOTLIGHT_CAPTION_MAX = 80;
    function spotlightCaptionCount(v) {
        const c = String(v || "").replace(/\s+/g, " ").trim();
        return { whole: c.length, visible: c.replace(/\^/g, "").length };
    }
    /* `what` (2 Nov 2026): "article" for the Articles editor (js/admin-articles.js,
       through window.AdminSpotlight below), which has the same fields. */
    /* And "custom" (29 Nov 2026) for the Controls' own spotlights (CUSTOM
       SPOTLIGHTS below): the same fields, worded for a slide with a link
       of its own (on the homepage too since the same day). */
    function spotlightFieldsHtml(item, splitIso, what) {
        const custom = what === "custom";
        const thing = what === "article" ? "article" : what === "guide" ? "guide" : custom ? "spotlight" : "event";
        const from = splitIso(item.spotlightFrom), until = splitIso(item.spotlightUntil);
        const stored = spotlightHex(item.spotlightColour) || "";
        const colour = stored || SPOTLIGHT_DEFAULT_COLOUR;
        // The homepage's own position (28 Oct 2026); until one is saved it
        // follows the landing page's, as the homepage itself does.
        const homeAt = item.spotlightCaptionAtHome || item.spotlightCaptionAt;
        return `
            <div class="admin-spotlight">
                <h4 class="admin-subheading">${custom ? "On the landing page" : "Landing page spotlight"}</h4>
                <label class="admin-check"><input type="checkbox" name="spotlight" value="1" ${item.spotlight ? "checked" : ""}> ${custom ? "On: show this spotlight on the landing page and the homepage" : `Show this ${thing} in the spotlight on the landing page`}</label>
                <p class="admin-hint">${custom
                    ? "Its picture goes under the Enter button and in the homepage's Spotlight tab and opening view, with the caption across its foot, and its link is followed when pressed. It takes turns with the spotlighted events, in the order set below. A link to /hallway is left off the homepage for visitors while the Hallway's switch is Hidden."
                    : `Its ${thing === "guide" || thing === "event" ? "spotlight picture (or else its thumbnail)" : "thumbnail"} goes under the Enter button, with the caption below across its foot, and opens the ${thing} when pressed. Several spotlighted ${thing}s at once take turns, in the order set in Controls.`}</p>
                ${thing === "event" ? fieldRow("Spotlight picture (optional)", `
                    <div class="admin-thumb-upload" data-pic="spotlightImage">
                        <input type="text" name="spotlightImage" value="${escapeHtml(item.spotlightImage || "")}" placeholder="Blank uses the thumbnail">
                        <input type="file" class="admin-thumb-file" accept="image/png,image/jpeg,image/gif,image/webp">
                        <span class="admin-thumb-status"></span>
                    </div>`) + '<p class="admin-hint">A wider picture made for the spotlight, if you have one. The event\'s card and page keep the thumbnail.</p>' : ""}
                ${fieldRow("Spotlight from (UTC, optional)", `<input type="date" name="spotlightFromDate" value="${from.date}">`)}
                ${fieldRow("Spotlight from time (UTC, 24-hour)", `<input type="time" name="spotlightFromTime" value="${from.time}">`)}
                ${fieldRow("Spotlight until (UTC, optional)", `<input type="date" name="spotlightUntilDate" value="${until.date}">`)}
                ${fieldRow("Spotlight until time (UTC, 24-hour)", `<input type="time" name="spotlightUntilTime" value="${until.time}">`)}
                <p class="admin-hint">Leave both blank to spotlight it from now until you untick it. It comes off the landing page by itself the moment the end passes.</p>
                ${fieldRow("Spotlight caption (optional)", `<span class="admin-caption-pair"><input type="text" name="spotlightCaption" maxlength="120" placeholder="No caption" value="${escapeHtml(item.spotlightCaption || "")}"><button type="button" class="admin-pill-btn admin-raise-btn" title="Raise the selected text, like the st in 1st. With nothing selected, raises every st, nd, rd and th after a number, and UTC. Press again to lower." aria-label="Raise text, like the st in 1st">1<sup>st</sup></button></span>`)}
                <p class="admin-hint">Text between ^ marks is raised, like the st in 1<sup>st</sup>: the 1st button adds them. <span class="admin-caption-count" data-caption-count aria-live="polite"></span></p>
                ${fieldRow("Caption colour (hex, optional)", `<span class="admin-colour-pair"><input type="color" class="admin-colour-swatch" value="${colour}" aria-label="Pick the caption colour"><input type="text" name="spotlightColour" maxlength="7" spellcheck="false" autocomplete="off" placeholder="${SPOTLIGHT_DEFAULT_COLOUR}" value="${stored}"></span>`)}
                <p class="admin-hint">Blank caption shows no caption at all. Type a hex code such as #ebe8ff, or pick one from the swatch, to match the lettering in the ${custom ? "picture" : "event's thumbnail"}. Blank colour is ${SPOTLIGHT_DEFAULT_COLOUR}.</p>
                ${fieldRow("Caption position on the landing page", `<select name="spotlightCaptionAt">
                    <option value="bottom"${item.spotlightCaptionAt === "top" ? "" : " selected"}>Bottom of the picture</option>
                    <option value="top"${item.spotlightCaptionAt === "top" ? " selected" : ""}>Top of the picture</option>
                </select>`)}
                ${fieldRow("Caption position on the homepage", `<select name="spotlightCaptionAtHome">
                    <option value="bottom"${homeAt === "top" ? "" : " selected"}>Bottom of the picture</option>
                    <option value="top"${homeAt === "top" ? " selected" : ""}>Top of the picture</option>
                </select>`)}
            </div>`;
    }

    /* "#abc", "abc", "#AABBCC", "aabbcc" → "#aabbcc"; anything else → null,
       and "" for a blank box (the page's own default). */
    function spotlightHex(v) {
        const s = String(v || "").trim().replace(/^#/, "").toLowerCase();
        if (!s) return "";
        if (/^[0-9a-f]{3}$/.test(s)) return "#" + s.split("").map(c => c + c).join("");
        return /^[0-9a-f]{6}$/.test(s) ? "#" + s : null;
    }

    /* The hex box is what saves; the swatch is only a way to fill it (30 Sept
       2026 — a bare colour input takes no typed code in most browsers). Each
       follows the other, and the box is tidied to #rrggbb when it is left. */
    function wireSpotlightColour(formEl) {
        wireSpotlightRaise(formEl);
        const swatch = formEl.querySelector(".admin-colour-swatch");
        const box = formEl.querySelector('input[name="spotlightColour"]');
        if (!swatch || !box) return;
        swatch.addEventListener("input", () => {
            box.value = swatch.value.toLowerCase();
            box.classList.remove("is-invalid");
            box.dispatchEvent(new Event("input", { bubbles: true }));
        });
        box.addEventListener("input", () => {
            const hex = spotlightHex(box.value);
            box.classList.toggle("is-invalid", hex === null);
            if (hex !== null) swatch.value = hex || SPOTLIGHT_DEFAULT_COLOUR;
        });
        box.addEventListener("blur", () => {
            const hex = spotlightHex(box.value);
            if (hex !== null && hex !== box.value) box.value = hex;
        });
    }

    /* The caption's 1st button (28 Oct 2026, the owner's): ^…^ is raised on
       the page, like the "st" of 1st. A selection is wrapped in the marks,
       or unwrapped if it already is; with nothing selected every ordinal
       ending and UTC is raised, and if they all already are, lowered. */
    function wireSpotlightRaise(formEl) {
        const box = formEl.querySelector('input[name="spotlightCaption"]');
        const btn = formEl.querySelector(".admin-raise-btn");
        if (!box || !btn) return;
        /* How long it is, as read (30 Oct 2026, the bug scan): the box holds
           120 so the marks fit, and 81 to 120 plain letters were only refused
           by the server on Save. Said as you type; spotlightFault stops the
           save. */
        const count = formEl.querySelector("[data-caption-count]");
        const recount = () => {
            if (!count) return;
            const n = spotlightCaptionCount(box.value).visible;
            count.textContent = `${n} of ${SPOTLIGHT_CAPTION_MAX} characters.`;
            count.classList.toggle("is-over", n > SPOTLIGHT_CAPTION_MAX);
        };
        box.addEventListener("input", recount);
        recount();
        // Pressing the button would otherwise take the selection with the focus.
        btn.addEventListener("mousedown", (e) => e.preventDefault());
        btn.addEventListener("click", () => {
            const v = box.value;
            let s = box.selectionStart, e = box.selectionEnd, next;
            if (s !== e) {
                if (v[s] === "^" && v[e - 1] === "^" && e - s > 1) { s++; e--; }
                if (v[s - 1] === "^" && v[e] === "^") {
                    next = v.slice(0, s - 1) + v.slice(s, e) + v.slice(e + 1);
                    s--; e--;
                } else {
                    next = v.slice(0, s) + "^" + v.slice(s, e) + "^" + v.slice(e);
                    s++; e++;
                }
            } else {
                next = v.replace(/(\d)(st|nd|rd|th)\b(?!\^)/gi, "$1^$2^").replace(/(^|[^^])\bUTC\b(?!\^)/g, "$1^UTC^");
                if (next === v) next = v.replace(/(\d)\^(st|nd|rd|th)\^/gi, "$1$2").replace(/\^UTC\^/g, "UTC");
                s = e = null;
            }
            /* Typed in, not set (30 Oct 2026, the bug scan): setting .value
               wiped the box's undo, so Ctrl+Z could not take a raise back, or
               anything typed before it. insertText over the whole box is one
               undo step, and fires the box's own input event. */
            box.focus();
            box.setSelectionRange(0, v.length);
            let typed = false;
            try { typed = document.execCommand("insertText", false, next); } catch (err) { typed = false; }
            if (!typed || box.value !== next) {
                box.value = next;
                box.dispatchEvent(new Event("input", { bubbles: true }));
            }
            if (s !== null) box.setSelectionRange(s, e);
            else box.setSelectionRange(next.length, next.length);
        });
    }

    /* The spotlight fields for the Articles editor (2 Nov 2026, js/admin-articles.js):
       the same markup, wiring and checks the event form uses, so the two
       cannot drift apart. read() gives { fields } as events.js takes them, or
       { error } worded as the event form words it. */
    window.AdminSpotlight = {
        html(item, what) {
            const split = iso => {
                const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/.exec(iso || "");
                return m ? { date: m[1], time: m[2] } : { date: "", time: "" };
            };
            return spotlightFieldsHtml(item || {}, split, what);
        },
        wire(formEl) { wireSpotlightColour(formEl); },
        /* A guide or article saved or deleted in its own section (18 Dec
           2026, the bug scan): the Controls' copies are old, so they are read
           again the next time they show, or now if they are showing. */
        changed() {
            spotArticlesReadAt = 0;
            const controls = document.querySelector('.admin-panel[data-panel="homepage"]');
            if (adminToken && (spotReadOut || (controls && !controls.hidden))) readSpotArticles(true);
        },
        read(formEl) {
            const v = n => {
                const el = formEl.querySelector(`[name="${n}"]`);
                return !el ? "" : el.type === "checkbox" ? (el.checked ? "1" : "") : String(el.value || "");
            };
            const d = {};
            ["spotlight", "spotlightFromDate", "spotlightFromTime", "spotlightUntilDate", "spotlightUntilTime", "spotlightCaption",
                "spotlightColour", "spotlightCaptionAt", "spotlightCaptionAtHome"].forEach(n => { d[n] = v(n); });
            const error = spotlightFault(d) ||
                (spotlightHex(d.spotlightColour) === null ? "The caption colour needs to be a hex code like #ebe8ff, or left blank." : "");
            const pairIso = (date, time) => date.trim() && time.trim() ? `${date.trim()}T${time.trim()}:00Z` : "";
            return {
                error,
                fields: {
                    spotlight: d.spotlight === "1",
                    spotlightFrom: pairIso(d.spotlightFromDate, d.spotlightFromTime),
                    spotlightUntil: pairIso(d.spotlightUntilDate, d.spotlightUntilTime),
                    spotlightCaption: d.spotlightCaption.trim(),
                    spotlightColour: spotlightHex(d.spotlightColour) || "",
                    spotlightCaptionAt: d.spotlightCaptionAt === "top" ? "top" : "bottom",
                    spotlightCaptionAtHome: d.spotlightCaptionAtHome === "top" ? "top" : "bottom"
                }
            };
        }
    };

    /* ---------- the spotlight's order (27 Oct 2026, the owner's) ----------

       A card in Controls listing every event ticked for the spotlight, in
       the order they take turns (the pages' own sort: the saved place, then
       start, then title). Up and Down move one in a draft; Save sends the
       whole list (Api.setSpotlightOrder), and only then is it live. The
       draft survives the list being redrawn under it — an event saved, or
       ticked, meanwhile joins at the end. Stored as spotlightOrder; see THE
       SPOTLIGHT'S ORDER in netlify/functions/events.js. */
    let spotOrderDraft = null;
    let spotOrderSaving = false;
    const spotOrderPlace = ev => Number.isInteger(ev.spotlightOrder) ? ev.spotlightOrder : Infinity;
    const spotOrderTime = v => { const t = typeof v === "string" && v ? Date.parse(v) : NaN; return isNaN(t) ? null : t; };
    /* With the custom spotlights switched on (29 Nov 2026; CUSTOM SPOTLIGHTS
       below), each as "spot:<id>", which is how the order names them.
       And the published articles ticked for it (4 Dec 2026), each as
       "article:<id>"; until then an article always came after this list. */
    /* One whose end has passed is left out (4 Dec 2026, the owner's): it
       shows nowhere, so it has no place to keep. A save then drops its
       stored place, and if it is given new dates it joins at the end. */
    const spotOrderEnded = (ev, now) => { const until = spotOrderTime(ev.spotlightUntil); return until !== null && now >= until; };
    function spotOrderSaved() {
        const now = Date.now();
        const custom = customSpots.filter(s => s && s.spotlight === true && s.id)
            .map(s => Object.assign({}, s, { id: "spot:" + s.id, title: s.name || "", _custom: true }));
        const arts = spotArticles.filter(a => a && a.spotlight === true && a.status === "published" && a.id)
            .map(a => Object.assign({}, a, { id: "article:" + a.id, thumb: a.thumb || (Array.isArray(a.gallery) && a.gallery[0] && a.gallery[0].image) || "", _articleRow: true }));
        const guides = spotGuides.filter(g => g && g.spotlight === true && g.status === "published" && g.id)
            .map(g => Object.assign({}, g, { id: "guide:" + g.id, thumb: g.spotlightImage || g.thumb || "", _guideRow: true }));
        return workingEvents.filter(ev => ev && ev.spotlight === true && ev.id).concat(custom, arts, guides)
            .filter(ev => !spotOrderEnded(ev, now))
            .sort((a, b) => (spotOrderPlace(a) - spotOrderPlace(b))
                || (spotOrderTime(a.spotlightFrom) || 0) - (spotOrderTime(b.spotlightFrom) || 0)
                || String(a.title || "").localeCompare(String(b.title || "")));
    }
    function spotOrderWhen(ev, now) {
        const short = t => {
            const d = new Date(t);
            return `${d.getUTCDate()} ${d.toLocaleString("en-GB", { month: "short", timeZone: "UTC" })} ${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")} UTC`;
        };
        if (ev.hidden === true) return "Hidden, so not shown";
        if (![ev.spotlightImage, ev.thumb, ev.thumbnail, ev.image].some(v => typeof v === "string" && v)) return "No thumbnail, so not shown";
        const from = spotOrderTime(ev.spotlightFrom), until = spotOrderTime(ev.spotlightUntil);
        if (until !== null && now >= until) return "Ended " + short(until);
        // Both ends (24 Dec 2026): "From …" alone read as no end set.
        if (from !== null && now < from) return "From " + (until !== null ? short(from).replace(" UTC", "") + " to " + short(until) : short(from));
        return until !== null ? "On now, until " + short(until) : "On now";
    }
    function sayOrderStatus(text, bad) {
        if (!spotOrderStatus) return;
        spotOrderStatus.textContent = text;
        spotOrderStatus.classList.toggle("is-bad", !!bad);
        spotOrderStatus.style.display = text ? "block" : "none";
    }
    function renderSpotlightOrder() {
        if (!spotOrderList) return;
        const saved = spotOrderSaved();
        const byId = new Map(saved.map(ev => [ev.id, ev]));
        const ids = spotOrderDraft
            ? spotOrderDraft.filter(id => byId.has(id)).concat(saved.map(ev => ev.id).filter(id => !spotOrderDraft.includes(id)))
            : saved.map(ev => ev.id);
        if (spotOrderDraft) spotOrderDraft = ids;
        const now = Date.now();
        spotOrderList.innerHTML = "";
        if (!ids.length) {
            const li = document.createElement("li");
            li.className = "ctl-status";
            li.textContent = "Nothing is on the spotlight or waiting for it.";
            spotOrderList.appendChild(li);
        }
        ids.forEach((id, i) => {
            const ev = byId.get(id);
            const li = document.createElement("li");
            li.className = "spot-order-row";
            li.innerHTML = `<span class="spot-order-place">${i + 1}</span>
                ${ev._custom ? '<span class="spot-order-kind">Custom</span>' : ev._articleRow ? '<span class="spot-order-kind">Article</span>' : ev._guideRow ? '<span class="spot-order-kind">Guide</span>' : ""}
                <span class="spot-order-title">${escapeHtml(ev.title || id)}</span>
                <span class="spot-order-when">${escapeHtml(spotOrderWhen(ev, now))}</span>
                <button type="button" class="ctl-btn" data-move="-1" aria-label="Move ${escapeHtml(ev.title || id)} up" ${i === 0 ? "disabled" : ""}>&#9650; Up</button>
                <button type="button" class="ctl-btn" data-move="1" aria-label="Move ${escapeHtml(ev.title || id)} down" ${i === ids.length - 1 ? "disabled" : ""}>&#9660; Down</button>`;
            li.querySelectorAll("[data-move]").forEach(btn => btn.addEventListener("click", () => {
                const to = i + Number(btn.dataset.move);
                if (to < 0 || to >= ids.length) return;
                const next = ids.slice();
                [next[i], next[to]] = [next[to], next[i]];
                spotOrderDraft = next;
                sayOrderStatus("");
                renderSpotlightOrder();
                // Focus follows the event moved, so pressing again keeps moving it.
                const moved = spotOrderList.children[to] && spotOrderList.children[to].querySelector(`[data-move="${btn.dataset.move}"]:not(:disabled)`);
                (moved || spotOrderList.children[to].querySelector("[data-move]:not(:disabled)") || spotOrderSave).focus();
            }));
            spotOrderList.appendChild(li);
        });
        // Off while a save is going (30 Oct 2026, the bug scan): a redraw
        // meanwhile (the events list, the tab coming back) lit it again.
        /* And until the custom spotlights are read (29 Nov 2026): an order
           saved without them would take every one of their places away. */
        // And the articles (4 Dec 2026), for the same reason.
        if (spotOrderSave) spotOrderSave.disabled = spotOrderSaving || !spotOrderChanged() || !customSpotsLoaded || !spotArticlesLoaded;
        renderSpotSwitches();
    }

    /* ---------- ON AND OFF FOR EVERY SPOTLIGHT (17 Dec 2026, the owner's) ----------

       "I need to be able to turn on/off any spotlight, not just manual
       spotlights": he sets one up ahead (caption, picture, dates) and
       switches it on at the go-ahead. Listed: every event, article and guide
       that is on, or off but set up for it (any spotlight field filled), with
       On/Off; the rest are in the picker under it. Each press saves at once
       (Api.switchSpotlight; THE SPOTLIGHT ON OR OFF in events.js), and the
       order below follows. Drawn with the order, which every list read
       already redraws. */
    function saySwitchStatus(text, bad) {
        if (!spotSwitchStatus) return;
        spotSwitchStatus.textContent = text;
        spotSwitchStatus.classList.toggle("is-bad", !!bad);
        spotSwitchStatus.style.display = text ? "block" : "none";
    }
    // Every event, article and guide as one list, named as the order names them.
    function spotSwitchItems() {
        const evs = workingEvents.filter(ev => ev && ev.id).map(ev => ({ id: ev.id, kind: "Event", rec: ev, pic: ev.spotlightImage || ev.thumb || "", live: true }));
        const arts = spotArticles.filter(a => a && a.id).map(a => ({ id: "article:" + a.id, kind: "Article", rec: a,
            pic: a.thumb || (Array.isArray(a.gallery) && a.gallery[0] && a.gallery[0].image) || "", live: a.status === "published" }));
        const guides = spotGuides.filter(g => g && g.id).map(g => ({ id: "guide:" + g.id, kind: "Guide", rec: g, pic: g.spotlightImage || g.thumb || "", live: g.status === "published" }));
        return evs.concat(arts, guides);
    }
    const spotSetUp = r => [r.spotlightImage, r.spotlightCaption, r.spotlightFrom, r.spotlightUntil, r.spotlightColour].some(v => typeof v === "string" && v.trim());
    function renderSpotSwitches() {
        if (!spotSwitchList) return;
        const items = spotSwitchItems();
        const now = Date.now();
        const shown = items.filter(it => it.rec.spotlight === true || spotSetUp(it.rec))
            .sort((a, b) => (b.rec.spotlight === true) - (a.rec.spotlight === true) || String(a.rec.title || "").localeCompare(String(b.rec.title || "")));
        /* SPOTLIGHT HISTORY (17 Dec 2026, the owner's): one whose spotlight
           end has passed drops out of the list into the folded one under it,
           the latest ended first. Its dates in its own editor bring it back. */
        const endOf = it => spotOrderTime(it.rec.spotlightUntil);
        const ended = shown.filter(it => { const t = endOf(it); return t !== null && now >= t; }).sort((a, b) => endOf(b) - endOf(a));
        const current = shown.filter(it => !ended.includes(it));
        /* The keyboard's place (18 Dec 2026, the bug scan): the rows are drawn
           afresh, so focus goes back to the same row's button once it can
           take it (it is off while its switch saves), unless it has been
           moved elsewhere meanwhile. */
        const held = document.activeElement;
        const heldRow = held && held.closest ? held.closest("#spot-switch [data-switch]") : null;
        if (heldRow) spotSwitchFocus = heldRow.dataset.switch;
        else if (held && held !== document.body && !held.disabled) spotSwitchFocus = "";
        let focusBtn = null;
        spotSwitchList.innerHTML = "";
        if (!current.length) {
            const li = document.createElement("li");
            li.className = "ctl-status";
            li.textContent = spotArticlesLoaded ? "Nothing set up yet. Pick one below to switch it on." : "Reading the articles and guides…";
            spotSwitchList.appendChild(li);
        }
        if (spotSwitchHistoryList) spotSwitchHistoryList.innerHTML = "";
        const endedCustom = customSpots.filter(c => spotCustomEnded(c, now)).sort((a, b) => spotOrderTime(b.spotlightUntil) - spotOrderTime(a.spotlightUntil));
        const pastCount = ended.length + endedCustom.length;
        if (spotSwitchHistory) spotSwitchHistory.hidden = !pastCount;
        if (spotSwitchHistoryCount) spotSwitchHistoryCount.textContent = pastCount ? `(${pastCount})` : "";
        const pastRows = [];
        current.concat(ended).forEach(it => {
            const isPast = ended.includes(it);
            const on = it.rec.spotlight === true, name = it.rec.title || it.id;
            const words = !it.live ? "Not published yet, so not shown" : on || isPast ? spotOrderWhen({ ...it.rec, thumb: it.pic }, now) + (isPast && on ? ", still ticked" : "") : "Off: ready to switch on";
            const li = document.createElement("li");
            li.className = "spot-custom-row" + (on ? "" : " is-off");
            li.dataset.switch = it.id;
            li.innerHTML = `
                <span class="spot-custom-pic">${it.pic ? `<img src="${escapeHtml(imgCdn(it.pic, 160, 90, 65))}" alt="" loading="lazy" decoding="async">` : ""}</span>
                <span class="spot-custom-text">
                    <span class="spot-custom-name"><span class="spot-order-kind">${it.kind}</span> ${escapeHtml(name)}</span>
                    <span class="spot-custom-when">${escapeHtml(words)}</span>
                </span>
                <span class="spot-custom-actions">
                    <button type="button" class="ctl-btn spot-custom-toggle${on ? " active" : ""}" aria-pressed="${on}" aria-label="Show ${escapeHtml(name)} in the spotlight" ${spotSwitchBusy.has(it.id) ? "disabled" : ""}>${on ? "On" : "Off"}</button>
                </span>`;
            li.querySelector("button").addEventListener("click", () => switchSpot(it.id, !on));
            if (it.id === spotSwitchFocus) focusBtn = li.querySelector("button");
            if (isPast) pastRows.push([endOf(it), li]); else spotSwitchList.appendChild(li);
        });
        if (spotSwitchHistoryList) endedCustom.forEach(c => {
            const li = customSpotRow(c, now);
            const name = li.querySelector(".spot-custom-name");
            if (name) name.insertAdjacentHTML("afterbegin", '<span class="spot-order-kind">Custom</span> ');
            pastRows.push([spotOrderTime(c.spotlightUntil), li]);
        });
        // Latest ended first, every kind together.
        if (spotSwitchHistoryList) pastRows.sort((a, b) => b[0] - a[0]).forEach(([, li]) => spotSwitchHistoryList.appendChild(li));
        if (spotSwitchPick) {
            const keep = spotSwitchPick.value;
            const rest = items.filter(it => !shown.includes(it) && it.live);
            spotSwitchPick.innerHTML = `<option value="">Something else…</option>` + ["Event", "Article", "Guide"].map(k => {
                const of = rest.filter(it => it.kind === k).sort((a, b) => String(a.rec.title || "").localeCompare(String(b.rec.title || "")));
                return of.length ? `<optgroup label="${k}s">${of.map(it => `<option value="${escapeHtml(it.id)}">${escapeHtml(it.rec.title || it.id)}</option>`).join("")}</optgroup>` : "";
            }).join("");
            if (rest.some(it => it.id === keep)) spotSwitchPick.value = keep;
            if (spotSwitchOn) spotSwitchOn.disabled = !spotSwitchPick.value;
        }
        if (focusBtn && !focusBtn.disabled) {
            spotSwitchFocus = "";
            focusBtn.focus({ preventScroll: true });
        }
    }
    /* The event's form, open in this tab while it is switched here (18 Dec
       2026, the bug scan): it takes the new tick and stamp, so its Save
       neither undoes the switch nor is refused for it, and everything typed
       in it stays. Only when it opened at the version just before the switch
       (`before`, from events.js): anybody else's change in between is still
       refused as theirs. */
    function takeSwitchIntoForm(id, on, d) {
        const form = COLLECTIONS.events.formEl;
        if (!d || typeof d.before !== "string" || !d.spotlightAt || !form.classList.contains("is-open") ||
            form.dataset.editId !== id || (form._baseSpotlightAt || "") !== d.before) return;
        form._baseSpotlightAt = d.spotlightAt;
        const box = form.querySelector('input[name="spotlight"]');
        if (!box) return;
        const clean = !isFormDirty("events");
        box.checked = on;
        if (clean) form._openSnapshot = formSnapshot(form);
    }
    async function switchSpot(id, on) {
        if (spotSwitchBusy.has(id)) return;
        const it = spotSwitchItems().find(x => x.id === id);
        if (!it) return;
        spotSwitchBusy.add(id);
        saySwitchStatus("Saving…");
        renderSpotSwitches();
        try {
            const d = await Api.switchSpotlight(adminToken, id, on);
            // The copy there is now: the lists may have been read again meanwhile.
            const rec = (spotSwitchItems().find(x => x.id === id) || it).rec;
            rec.spotlight = on;
            if (d && d.spotlightAt) rec.spotlightAt = d.spotlightAt;
            if (d && Number.isInteger(d.rev)) rec.rev = d.rev;
            /* And the section that edits it (18 Dec 2026, the bug scan): its
               next save was refused as "Someone else saved this". */
            if (it.kind === "Event") takeSwitchIntoForm(id, on, d);
            else {
                const section = it.kind === "Article" ? window.AdminArticles : window.AdminGuides;
                if (section && section.spotlightSwitched && d) section.spotlightSwitched(rec.id, on, d.rev);
            }
            saySwitchStatus(`${rec.title || id} is ${on ? "on" : "off"}. Visitors see it within a minute.`);
            if (it.kind === "Event") renderList("events"); else renderSpotlightOrder();
        } catch (err) {
            if (err.status === 401) { spotSwitchFocus = ""; lockOut(); return; }
            saySwitchStatus(err.message || "Couldn't switch that spotlight.", true);
        } finally {
            if (it.kind !== "Event") spotWritten();
            spotSwitchBusy.delete(id);
            renderSpotSwitches();
        }
    }
    if (spotSwitchPick) spotSwitchPick.addEventListener("change", () => { if (spotSwitchOn) spotSwitchOn.disabled = !spotSwitchPick.value; });
    if (spotSwitchOn) spotSwitchOn.addEventListener("click", () => { const id = spotSwitchPick && spotSwitchPick.value; if (id) { spotSwitchPick.value = ""; spotSwitchFocus = id; spotSwitchOn.disabled = true; switchSpot(id, true); } });
    // A moved order not yet saved, for the log out and leave-page questions.
    function spotOrderChanged() {
        return !!spotOrderDraft && spotOrderDraft.join("\n") !== spotOrderSaved().map(ev => ev.id).join("\n");
    }
    if (spotOrderSave) spotOrderSave.addEventListener("click", async () => {
        if (!spotOrderDraft || spotOrderSaving || !customSpotsLoaded || !spotArticlesLoaded) return;
        const ids = spotOrderDraft.slice();
        spotOrderSaving = true;
        spotOrderSave.disabled = true;
        sayOrderStatus("Saving…");
        try {
            await Api.setSpotlightOrder(adminToken, ids);
            spotWritten();
            // As stored: each placed event its index, every other one none.
            workingEvents.forEach(ev => {
                const at = ids.indexOf(ev.id);
                if (at >= 0) ev.spotlightOrder = at;
                else delete ev.spotlightOrder;
            });
            // And the custom ones, the same (29 Nov 2026).
            customSpots.forEach(s => {
                const at = ids.indexOf("spot:" + s.id);
                if (at >= 0) s.spotlightOrder = at;
                else delete s.spotlightOrder;
            });
            spotArticles.forEach(a => {
                const at = ids.indexOf("article:" + a.id);
                if (at >= 0) a.spotlightOrder = at;
                else delete a.spotlightOrder;
            });
            spotGuides.forEach(g => {
                const at = ids.indexOf("guide:" + g.id);
                if (at >= 0) g.spotlightOrder = at;
                else delete g.spotlightOrder;
            });
            // Moved again while it saved: that newer order is still a draft.
            if (spotOrderDraft && spotOrderDraft.join("\n") === ids.join("\n")) spotOrderDraft = null;
            spotOrderSaving = false;
            renderSpotlightOrder();
            sayOrderStatus("Saved. Visitors see the new order on their next page load.");
        } catch (err) {
            spotOrderSaving = false;
            if (err.status === 401) { lockOut(); return; }
            sayOrderStatus(err.message || "Couldn't save the spotlight order.", true);
            renderSpotlightOrder();
        } finally {
            spotOrderSaving = false;
        }
    });

    /* ---------- CUSTOM SPOTLIGHTS (29 Nov 2026, the owner's) ----------

       "Do we need to add custom spotlights with custom links?" — slides of
       his own on the landing page, first to point at the Hallway. Listed
       in the same Controls card as the order, each with On/Off, Edit and
       Delete; Add a spotlight opens the form under the list: a name (for
       this list and screen readers), a link (a site path such as /hallway,
       or a full https:// address, which the page opens in a new tab), a
       picture uploaded the way an event's thumbnail is, and the event
       form's own spotlight fields (spotlightFieldsHtml, "custom"). Each
       change is saved at once through the settings function (Api.
       saveCustomSpotlight / deleteCustomSpotlight; netlify/functions/
       _custom-spotlights.js checks it all again), and the answer is the
       whole list as stored. Ones switched on join the order above as
       "spot:<id>". The list arrives with the settings read (loadLandingState). */
    let spotCustomEditing = null;      // null: no form; "": a new one; else the id being edited
    let spotCustomSession = 0;         // each opening of the form: an upload from an older one is dropped
    const spotCustomUploads = new Set(); // picture keys uploaded in this opening and not yet saved
    let spotCustomStamp = "";          // the copy it was opened from (its updatedAt), sent with a save
    let spotCustomBase = "";           // the form as it opened, for "unsaved changes"
    let spotCustomBusy = false;
    let spotCustomWrites = 0;          // a settings read that set off before a write is not taken
    const SPOT_CUSTOM_MAX = 20;
    const SPOT_CUSTOM_LINK_FAULT = "The link should be a page on the site starting with / (such as /hallway), or a full address starting with https://.";

    // As the server holds it (cleanLink in _custom-spotlights.js).
    function spotCustomLinkOk(value) {
        const v = String(value || "").trim();
        if (!v || v.length > 500 || /[\s<>"'`\\\u0000-\u001f\u007f]/.test(v)) return false;
        if (v[0] === "/") return v[1] !== "/";
        if (!/^https?:\/\//i.test(v)) return false;
        try {
            const u = new URL(v);
            return !!u.hostname && !u.username && !u.password;
        } catch (e) {
            return false;
        }
    }
    const spotCustomOutside = v => /^https?:\/\//i.test(String(v || "").trim());
    /* Pictures from another website (30 Nov 2026, the scan; approved): the landing page
       loads spotlight pictures through Netlify's resizer and the site's picture policy,
       neither of which lets another website's picture through, so such a slide saved
       and then silently never showed. Only an uploaded picture, or one already on the
       site, is taken; the server refuses the rest with the same words
       (_custom-spotlights.js cleanItem). */
    const spotCustomPicOutside = v => /^(?:[a-z][a-z0-9+.-]*:|\/\/|\/\\)/i.test(String(v || "").trim());
    const SPOT_CUSTOM_PIC_FAULT = "The picture has to be uploaded: a picture from another website can't be shown on the landing page. Save it to your computer, then drop it on the box below the address, or click the box to choose it.";

    function sayCustomStatus(text, bad) {
        if (!spotCustomStatus) return;
        spotCustomStatus.textContent = text;
        spotCustomStatus.classList.toggle("is-bad", !!bad);
        spotCustomStatus.style.display = text ? "block" : "none";
    }
    function sayCustomFormStatus(text, bad) {
        const el = spotCustomForm && spotCustomForm.querySelector(".spot-custom-form-status");
        if (!el) return;
        el.textContent = text;
        el.classList.toggle("is-bad", !!bad);
        el.style.display = text ? "block" : "none";
    }

    // The articles for the order (4 Dec 2026): the public list, published ones only.
    function readSpotArticles(force) {
        if (!force && spotArticlesLoaded && Date.now() - spotArticlesReadAt < 60 * 1000) return;
        spotArticlesReadAt = Date.now();
        const mine = ++spotRead;
        spotReadOut = true;
        /* The full list with the account (4 Dec 2026, the bug scan): the public
           one is held at the edge (s-maxage=60, stale-while-revalidate a day),
           so an article ticked or placed in the last minute, or longer on a
           quiet day, was missing or out of place here, and a save then took
           its place away. spotOrderSaved keeps only the published ones. */
        const tokenUsed = adminToken;
        // The guides with them (12 Dec 2026), the Warren's full list ({ records } since slugs).
        Promise.all([
            Api._write("/.netlify/functions/articles?full=1", "GET", tokenUsed),
            Api._write("/.netlify/functions/guides?full=1", "GET", tokenUsed)
        ])
            .then(([list, guideAnswer]) => {
                if (mine !== spotRead) return;      // a newer read is out (see spotWritten)
                spotReadOut = false;
                const guideList = Array.isArray(guideAnswer) ? guideAnswer : guideAnswer && Array.isArray(guideAnswer.records) ? guideAnswer.records : [];
                spotGuides = guideList.filter(g => g && typeof g.id === "string" && g.id).map(g => Object.assign({}, g));
                spotArticles = (Array.isArray(list) ? list : []).filter(a => a && typeof a.id === "string" && a.id).map(a => Object.assign({}, a));
                spotArticlesLoaded = true;
                if (spotOrderStatus && spotOrderStatus.textContent.startsWith("The articles and guides couldn't be read")) sayOrderStatus("");
                renderSpotlightOrder();
            })
            .catch(err => {
                if (mine === spotRead) {
                    spotReadOut = false;
                    spotArticlesReadAt = 0; /* the order waits; Save stays off until a read works */
                }
                if (err && err.status === 401) { lockOutFor(tokenUsed); return; }
                if (mine !== spotRead) return;
                // Said (4 Dec 2026, the bug scan): Save sat greyed with no reason given.
                if (!spotArticlesLoaded) sayOrderStatus("The articles and guides couldn't be read, so the order can't be saved yet. Open Homepage again to try once more.", true);
            });
    }
    // After a write here: a read that set off before it is dropped, and asked again.
    function spotWritten() {
        if (spotReadOut) readSpotArticles(true);
    }
    // The list as the server answered it; the order and the list redrawn.
    function takeCustomSpots(list) {
        if (!Array.isArray(list)) return;
        customSpots = list.filter(s => s && typeof s.id === "string" && s.id).map(s => Object.assign({}, s));
        customSpotsLoaded = true;
        renderCustomSpots();
        renderSpotlightOrder();
    }

    function renderCustomSpots() {
        if (!spotCustomList) return;
        spotCustomList.innerHTML = "";
        const note = text => {
            const li = document.createElement("li");
            li.className = "ctl-status";
            li.textContent = text;
            spotCustomList.appendChild(li);
        };
        if (!customSpotsLoaded) note("Reading the custom spotlights…");
        else if (!customSpots.length) note("None yet.");
        else if (customSpots.every(c => spotCustomEnded(c, Date.now()))) note("None on or coming up. Ended ones are in Spotlight History.");
        const now = Date.now();
        // An ended one goes to Spotlight History (17 Dec 2026): see renderSpotSwitches.
        customSpots.filter(s => !spotCustomEnded(s, now)).forEach(s => spotCustomList.appendChild(customSpotRow(s, now)));
        if (spotCustomAdd) {
            spotCustomAdd.disabled = !customSpotsLoaded || customSpots.length >= SPOT_CUSTOM_MAX;
            spotCustomAdd.title = customSpots.length >= SPOT_CUSTOM_MAX ? `At most ${SPOT_CUSTOM_MAX}: delete one first.` : "";
        }
    }
    function spotCustomEnded(s, now) {
        const t = typeof s.spotlightUntil === "string" && s.spotlightUntil ? Date.parse(s.spotlightUntil) : NaN;
        return !isNaN(t) && now >= t;
    }
    function customSpotRow(s, now) {
        /* One row of a custom spotlight, for its list or Spotlight History. */ {
            const on = s.spotlight === true;
            const name = s.name || "Untitled";
            const li = document.createElement("li");
            li.className = "spot-custom-row" + (on ? "" : " is-off");
            li.dataset.id = s.id;
            li.innerHTML = `
                <span class="spot-custom-pic">${s.thumb ? `<img src="${escapeHtml(imgCdn(s.thumb, 160, 90, 65))}" alt="" loading="lazy" decoding="async">` : ""}</span>
                <span class="spot-custom-text">
                    <span class="spot-custom-name">${escapeHtml(name)}</span>
                    <span class="spot-custom-link">${escapeHtml(s.link || "")}${spotCustomOutside(s.link) ? " (opens in a new tab)" : ""}</span>
                    <span class="spot-custom-when">${escapeHtml(on ? spotOrderWhen(s, now) : "Off: not shown")}</span>
                    ${spotCustomPicOutside(s.thumb) ? `<span class="spot-custom-warn">Its picture is from another website, so it isn't shown. Edit it and upload the picture.</span>` : ""}
                </span>
                <span class="spot-custom-actions">
                    <button type="button" class="ctl-btn spot-custom-toggle${on ? " active" : ""}" data-act="toggle" aria-pressed="${on}" aria-label="Show ${escapeHtml(name)} on the landing page">${on ? "On" : "Off"}</button>
                    <button type="button" class="ctl-btn" data-act="edit" aria-label="Edit ${escapeHtml(name)}">Edit</button>
                    <button type="button" class="ctl-btn" data-act="delete" aria-label="Delete ${escapeHtml(name)}">Delete</button>
                </span>`;
            li.querySelector('[data-act="toggle"]').addEventListener("click", () => toggleCustomSpot(s.id));
            li.querySelector('[data-act="edit"]').addEventListener("click", () => openCustomForm(s.id));
            li.querySelector('[data-act="delete"]').addEventListener("click", () => deleteCustomSpot(s.id));
            return li;
        }
    }
    function focusCustomRow(id, act) {
        const row = id && spotCustomList ? (spotCustomList.closest("#spotlight-order") || spotCustomList).querySelector(`li.spot-custom-row[data-id="${id}"]`) : null;
        const btn = row ? row.querySelector(`[data-act="${act}"]`) : null;
        (btn || spotCustomAdd || {}).focus && (btn || spotCustomAdd).focus({ preventScroll: true });
    }

    function customFormSnapshot() {
        if (!spotCustomForm) return "";
        return [...spotCustomForm.querySelectorAll("[name]")]
            .map(el => el.name + "=" + (el.type === "checkbox" ? el.checked : el.value)).join("\n");
    }
    // An open form with typing or an upload not saved, for the log out and leave-page questions.
    function customSpotDirty() {
        return spotCustomEditing !== null && !!spotCustomForm && !spotCustomForm.hidden &&
            (customFormSnapshot() !== spotCustomBase || spotCustomUploads.size > 0);
    }
    // Pictures uploaded in this opening and never saved go again (bar the one kept).
    function dropCustomUploads(keepUrl) {
        const keep = blobKeyFromUrl(keepUrl);
        spotCustomUploads.forEach(k => { if (k !== keep) deleteImageSafe(k); });
        spotCustomUploads.clear();
    }
    function closeCustomForm() {
        spotCustomEditing = null;
        spotCustomSession++;
        spotCustomBase = "";
        if (!spotCustomForm) return;
        spotCustomForm.hidden = true;
        spotCustomForm.innerHTML = "";
    }
    // Signed out or locked out: nothing of this account's is kept for the next one.
    function resetCustomSpots(forget) {
        closeCustomForm();
        spotCustomUploads.clear();
        sayCustomStatus("");
        if (forget) {
            customSpots = [];
            customSpotsLoaded = false;
            renderCustomSpots();
        }
    }

    async function openCustomForm(id) {
        if (!spotCustomForm || spotCustomBusy) return;
        if (customSpotDirty() && !(await showConfirmDialog("Discard your unsaved changes to the spotlight you have open?", { danger: true }))) return;
        const item = id ? customSpots.find(x => x.id === id) : null;
        if (id && !item) return;
        dropCustomUploads();
        spotCustomEditing = id || "";
        spotCustomSession++;
        spotCustomStamp = (item && item.updatedAt) || "";
        const it = item || { spotlight: true, spotlightCaptionAt: "bottom" };
        const split = iso => {
            const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/.exec(iso || "");
            return m ? { date: m[1], time: m[2] } : { date: "", time: "" };
        };
        spotCustomForm.innerHTML = `
            <h4 class="admin-subheading spot-custom-form-title">${item ? `Edit "${escapeHtml(item.name || "Untitled")}"` : "New spotlight"}</h4>
            <div class="spot-custom-fields">
                ${fieldRow("Name", `<input type="text" name="name" maxlength="60" autocomplete="off" placeholder="The Hallway" value="${escapeHtml(it.name || "")}">`)}
                ${fieldRow("Link", `<input type="text" name="link" maxlength="500" spellcheck="false" autocomplete="off" inputmode="url" placeholder="/hallway or https://…" value="${escapeHtml(it.link || "")}">`)}
            </div>
            <p class="admin-hint">The name is what this list shows, and what a screen reader says before the caption. A page on the site starts with one / (such as /hallway or /event/…); a full address starts with https:// and opens in a new tab.</p>
            <div class="admin-field spot-custom-picture">
                <span>Picture</span>
                <div class="spot-custom-pic-row">
                    <img class="spot-custom-preview" alt="The picture as it is now" hidden>
                    <div class="admin-thumb-upload">
                        <input type="text" name="thumb" spellcheck="false" autocomplete="off" aria-label="The picture's address" placeholder="Upload one" value="${escapeHtml(it.thumb || "")}">
                        <input type="file" class="spot-custom-file" accept="image/png,image/jpeg,image/gif,image/webp" aria-label="Upload the spotlight's picture">
                        <span class="admin-thumb-status spot-custom-upload-status" aria-live="polite"></span>
                    </div>
                </div>
            </div>
            ${spotlightFieldsHtml(it, split, "custom")}
            <div class="ctl-row spot-custom-form-actions">
                <button type="submit" class="ctl-btn btn-solid">Save spotlight</button>
                <button type="button" class="ctl-btn" data-act="cancel">Cancel</button>
            </div>
            <p class="ctl-status spot-custom-form-status" role="status" style="display:none;"></p>`;
        spotCustomForm.hidden = false;
        wireSpotlightColour(spotCustomForm);

        const session = spotCustomSession;
        const thumbInput = spotCustomForm.querySelector('input[name="thumb"]');
        const fileInput = spotCustomForm.querySelector(".spot-custom-file");
        const uploadStatus = spotCustomForm.querySelector(".spot-custom-upload-status");
        const preview = spotCustomForm.querySelector(".spot-custom-preview");
        const showPreview = () => {
            const v = thumbInput.value.trim();
            /* Another website's picture is said at once, not at Save (see SPOT_CUSTOM_PIC_FAULT). */
            const outside = spotCustomPicOutside(v);
            uploadStatus.classList.toggle("is-bad", outside);
            if (outside) uploadStatus.textContent = SPOT_CUSTOM_PIC_FAULT;
            else if (uploadStatus.textContent === SPOT_CUSTOM_PIC_FAULT) uploadStatus.textContent = "";
            if (v && !outside) {
                preview.hidden = false;
                preview.src = imgCdn(v, 480, null, 75);
            } else {
                preview.hidden = true;
                preview.removeAttribute("src");
            }
        };
        preview.addEventListener("error", () => {
            if (thumbInput.value.trim()) uploadStatus.textContent = "That picture couldn't be loaded.";
        });
        preview.addEventListener("load", () => {
            if (uploadStatus.textContent === "That picture couldn't be loaded.") uploadStatus.textContent = "";
        });
        thumbInput.addEventListener("change", showPreview);
        thumbInput.addEventListener("input", showPreview);
        showPreview();
        wireDropzone(fileInput);
        fileInput.addEventListener("change", async () => {
            const file = fileInput.files[0];
            if (!file) return;
            uploadStatus.textContent = "Uploading…";
            try {
                const nameNow = (spotCustomForm.querySelector('input[name="name"]') || {}).value || "";
                const result = await uploadImageFile("spotlight-" + (nameNow.trim() || "custom"), file);
                const key = blobKeyFromUrl(result && result.url);
                // The form was shut or opened on another one meanwhile: not kept.
                if (session !== spotCustomSession) {
                    if (key) deleteImageSafe(key);
                    return;
                }
                if (key) spotCustomUploads.add(key);
                // One uploaded earlier in this opening and now replaced goes at once.
                const before = blobKeyFromUrl(thumbInput.value);
                if (before && before !== key && spotCustomUploads.has(before)) {
                    spotCustomUploads.delete(before);
                    deleteImageSafe(before);
                }
                thumbInput.value = result.url;
                showPreview();
                // "A spotlight needs a picture" said before is answered now.
                sayCustomFormStatus("");
                uploadStatus.textContent = result.notice || "Uploaded. Save the spotlight to put it live.";
            } catch (err) {
                if (err.status === 401) { lockOut(); return; }
                if (session === spotCustomSession) uploadStatus.textContent = err.message || "Upload failed.";
            } finally {
                fileInput.value = "";
                resetDropzoneText(fileInput);
            }
        });
        spotCustomForm.querySelector('[data-act="cancel"]').addEventListener("click", async () => {
            if (customSpotDirty() && !(await showConfirmDialog("Discard your unsaved changes to this spotlight?", { danger: true }))) return;
            const was = spotCustomEditing;
            dropCustomUploads();
            closeCustomForm();
            focusCustomRow(was, "edit");
        });
        spotCustomBase = customFormSnapshot();
        sayCustomStatus("");
        const first = spotCustomForm.querySelector('input[name="name"]');
        if (first) first.focus({ preventScroll: true });
        spotCustomForm.scrollIntoView({ block: "nearest" });
    }

    if (spotCustomAdd) spotCustomAdd.addEventListener("click", () => openCustomForm(""));
    // A refusal said under the form goes once the form is changed, so it never outlives what it was about.
    if (spotCustomForm) spotCustomForm.addEventListener("input", () => {
        const el = spotCustomForm.querySelector(".spot-custom-form-status");
        if (el && el.classList.contains("is-bad")) sayCustomFormStatus("");
    });

    if (spotCustomForm) spotCustomForm.addEventListener("submit", async e => {
        e.preventDefault();
        if (spotCustomEditing === null || spotCustomBusy || !adminToken) return;
        const field = n => spotCustomForm.querySelector(`[name="${n}"]`);
        const val = n => String((field(n) || {}).value || "");
        const name = val("name").replace(/\s+/g, " ").trim();
        const link = val("link").trim();
        const thumb = val("thumb").trim();
        const spot = window.AdminSpotlight.read(spotCustomForm);
        let fault = "", at = "";
        if (!name) { fault = "Give the spotlight a name, such as The Hallway."; at = "name"; }
        else if (name.length > 60) { fault = "The name is at most 60 characters."; at = "name"; }
        else if (/[<>]/.test(name)) { fault = "The name can't have < or > in it."; at = "name"; }
        else if (!spotCustomLinkOk(link)) { fault = SPOT_CUSTOM_LINK_FAULT; at = "link"; }
        else if (!thumb) { fault = "A spotlight needs a picture. Upload one."; at = "thumb"; }
        else if (spotCustomPicOutside(thumb)) { fault = SPOT_CUSTOM_PIC_FAULT; at = "thumb"; }
        else if (spot.error) fault = spot.error;
        if (fault) {
            sayCustomFormStatus(fault, true);
            if (at && field(at)) field(at).focus();
            return;
        }
        const fields = Object.assign({ name, link, thumb }, spot.fields);
        const editing = spotCustomEditing;
        let before = editing ? customSpots.find(x => x.id === editing) : null;
        if (editing) {
            fields.id = editing;
            fields.base = spotCustomStamp;
        }
        const submitBtn = spotCustomForm.querySelector('button[type="submit"]');
        const sent = customFormSnapshot();
        spotCustomBusy = true;
        spotCustomWrites++;
        if (submitBtn) submitBtn.disabled = true;
        sayCustomFormStatus("Saving…");
        try {
            let reply;
            try { reply = await Api.saveCustomSpotlight(adminToken, fields); } catch (err) {
                // Saved by somebody else since this form was opened (22 Dec 2026): asked, not saved over.
                const theirs = err.status === 409 && err.data && err.data.current;
                if (!theirs) throw err;
                const session = spotCustomSession, token = adminToken;
                const over = await showConfirmDialog(`Someone else has changed "${escapeHtml(theirs.name || name)}" since you opened it. Save yours over theirs? Cancel keeps your changes here, unsaved.`, { danger: true });
                if (session !== spotCustomSession || token !== adminToken) return;
                if (!over) { sayCustomFormStatus("Not saved: someone else has changed this one since you opened it. Cancel and open it again to see theirs.", true); return; }
                before = theirs;
                fields.base = theirs.updatedAt || "";
                reply = await Api.saveCustomSpotlight(adminToken, fields);
            }
            // The picture saved is kept; any other uploaded in this opening, and the one it replaced, go.
            // (One put in since is kept too, for the next Save.)
            const typedSince = customFormSnapshot() !== sent, thumbNow = val("thumb").trim();
            dropCustomUploads(typedSince ? thumbNow : thumb);
            if (typedSince && blobKeyFromUrl(thumbNow) && thumbNow !== thumb) spotCustomUploads.add(blobKeyFromUrl(thumbNow));
            if (before && before.thumb && before.thumb !== thumb) {
                const old = blobKeyFromUrl(before.thumb);
                if (old) deleteImageSafe(old);
            }
            const saved = reply && reply.spotlight;
            // Typed on while it was out: kept open, still to save (24 Dec 2026, the bug scan).
            if (saved && saved.id && customFormSnapshot() !== sent) {
                spotCustomEditing = saved.id;
                spotCustomStamp = saved.updatedAt || "";
                spotCustomBase = sent;
                takeCustomSpots(reply.spotlights);
                sayCustomFormStatus("Saved, but not what you changed since. Press Save again for that.", true);
                return;
            }
            closeCustomForm();
            takeCustomSpots(reply && reply.spotlights);
            sayCustomStatus(`Saved "${name}". ${fields.spotlight ? "Visitors see it on their next page load." : "It is off, so it isn't shown."}`);
            focusCustomRow(saved && saved.id, "edit");
        } catch (err) {
            if (err.status === 401) { lockOut(); return; }
            sayCustomFormStatus(err.message || "Couldn't save the spotlight.", true);
        } finally {
            spotCustomBusy = false;
            if (submitBtn && submitBtn.isConnected) submitBtn.disabled = false;
        }
    });

    async function toggleCustomSpot(id) {
        const s = customSpots.find(x => x.id === id);
        if (!s || spotCustomBusy || !adminToken) return;
        const on = s.spotlight !== true;
        spotCustomBusy = true;
        spotCustomWrites++;
        sayCustomStatus("Saving…");
        try {
            const reply = await Api.saveCustomSpotlight(adminToken, { id, spotlight: on });
            takeCustomSpots(reply && reply.spotlights);
            // The open form for this one says the same.
            if (spotCustomEditing === id && spotCustomForm) {
                const box = spotCustomForm.querySelector('input[name="spotlight"]');
                if (box) box.checked = on;
                /* Only that box is saved (24 Dec 2026, the bug scan): everything
                   typed so far was counted as saved too, and Cancel dropped it
                   unasked. The new stamp only if nobody else has changed the
                   record since the form was opened on it. */
                spotCustomBase = spotCustomBase.replace(/^spotlight=(?:true|false)$/m, "spotlight=" + on);
                const now = reply && reply.spotlight;
                const rest = r => JSON.stringify(Object.keys(r).filter(k => k !== "spotlight" && k !== "updatedAt").sort().map(k => [k, r[k]]));
                if (now && now.updatedAt && (s.updatedAt || "") === spotCustomStamp && rest(now) === rest(s)) spotCustomStamp = now.updatedAt;
            }
            sayCustomStatus(on ? `"${s.name}" is on. Visitors see it on their next page load.` : `"${s.name}" is off, so it isn't shown.`);
            focusCustomRow(id, "toggle");
        } catch (err) {
            if (err.status === 401) { lockOut(); return; }
            sayCustomStatus(err.message || "Couldn't save that.", true);
        } finally {
            spotCustomBusy = false;
        }
    }

    async function deleteCustomSpot(id) {
        const s = customSpots.find(x => x.id === id);
        if (!s || spotCustomBusy || !adminToken) return;
        const name = s.name || "Untitled";
        if (!(await showConfirmDialog(`Delete the spotlight "${escapeHtml(name)}"? It comes off the landing page and its picture is deleted too. This can't be undone.`, { danger: true }))) return;
        spotCustomBusy = true;
        spotCustomWrites++;
        sayCustomStatus("Deleting…");
        try {
            const reply = await Api.deleteCustomSpotlight(adminToken, id);
            if (spotCustomEditing === id) { dropCustomUploads(); closeCustomForm(); }
            const key = blobKeyFromUrl(s.thumb);
            if (key) deleteImageSafe(key);
            takeCustomSpots(reply && reply.spotlights);
            sayCustomStatus(`Deleted "${name}".`);
            if (spotCustomAdd) spotCustomAdd.focus({ preventScroll: true });
        } catch (err) {
            if (err.status === 401) { lockOut(); return; }
            // Already gone (another tab): off the list here too.
            if (err.status === 404) {
                takeCustomSpots(customSpots.filter(x => x.id !== id));
                if (spotCustomEditing === id) { dropCustomUploads(); closeCustomForm(); }
            }
            sayCustomStatus(err.message || "Couldn't delete the spotlight.", true);
        } finally {
            spotCustomBusy = false;
        }
    }

    function spotlightFault(d) {
        const pairs = [["from", d.spotlightFromDate, d.spotlightFromTime], ["until", d.spotlightUntilDate, d.spotlightUntilTime]];
        for (const [which, date, time] of pairs) {
            if (date && !time) return `The spotlight ${which} date needs a time as well.`;
            if (time && !date) return `The spotlight ${which} time needs a date as well.`;
        }
        // Said before the save, as events.js would say it after (30 Oct 2026).
        const caption = spotlightCaptionCount(d.spotlightCaption);
        if (caption.visible > SPOTLIGHT_CAPTION_MAX) return `The spotlight caption is ${caption.visible} characters. Please keep it to ${SPOTLIGHT_CAPTION_MAX} or fewer (the ^ marks don't count).`;
        if (caption.whole > SPOTLIGHT_CAPTION_MAX + 40) return "The spotlight caption has too many ^ marks. Raise less of it.";
        return "";
    }

    function dateFault(startDate, startTime, endDate, endTime) {
        if (startDate && !startTime) return "The event's start date needs a start time as well — the site always shows both.";
        if (startTime && !startDate) return "The event's start time needs a start date as well.";
        if (endDate && !endTime) return "The event's end date needs an end time as well — the site always shows both.";
        if (endTime && !endDate) return "The event's end time needs an end date as well.";
        // An end on its own has nothing to be the end of: the site reads the
        // start to decide whether an event is upcoming, live or past.
        if (endDate && !startDate) return "An event with an end needs a start as well.";
        return "";
    }

    /* The same question for a maze's opening date: Day, Month and Year.

       A month and a year is a whole answer (the site says "March 2005"), and
       so is nothing at all. Anything else used to be treated as nothing: a
       year typed with the month left on "Month" saved as "", which ERASED
       the date the maze already had, silently. And a day the month does not
       have — 31 February — was stored as it was typed. Both are refused now,
       with the reason, as dateFault does for events. */
    function mazeDateFault(year, month, day) {
        if (!year && !month && !day) return "";
        if (!year || !month) {
            return "The opening date needs both a month and a year. Pick both, or clear all three boxes to leave it unset.";
        }
        if (!/^\d{4}$/.test(year) || Number(year) < 2000 || Number(year) > 2100) {
            return "The opening year should be four digits, between 2000 and 2100.";
        }
        if (day) {
            const d = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
            if (d.getUTCMonth() !== Number(month) - 1 || d.getUTCDate() !== Number(day)) {
                return `${MONTH_NAMES[Number(month) - 1]} ${year} has no day ${Number(day)}.`;
            }
        }
        return "";
    }

    async function submitForm(key, e) {
        e.preventDefault();
        const cfg = COLLECTIONS[key];
        const form = cfg.formEl;
        /* One save at a time. The form's own Save is disabled while one is
           in flight, but the floating Save calls requestSubmit(), which does
           not care that the submit button is disabled — so a second press
           sent a second POST, and a new maze was created twice ("foo" and
           "foo-2"). Everything from here to the flag being set below is
           synchronous, so nothing can slip in between. */
        if (form._saving) return;
        const data = Object.fromEntries(new FormData(form).entries());
        const items = cfg.getAll();
        const editId = form.dataset.editId || null;
        const existing = editId !== null ? (items.find(i => i.id === editId) || {}) : {};

        const payload = {
            ...existing,
            status: data.status,
            hotel: data.hotel,
            tags: key === "rooms"
                ? Array.from(form._selectedTags || [])
                : (data.tags || "").split(",").map(t => t.trim()).filter(Boolean),
            thumb: data.thumb,
            description: data.description,
            details: data.details,
        };
        // A maze's Collab box: its own field, never a status (4 Oct 2026).
        if (key === "rooms") payload.collab = data.collab === "1";
        payload[cfg.fieldMap.title] = data.title;
        payload[cfg.fieldMap.subtitle] = data.subtitle;
        // The address, and whether it follows the name (js/admin-address.js).
        // The old addresses are the server's to keep, never the form's.
        delete payload.slugAliases;
        if (form._address) Object.assign(payload, form._address.payload());

        /* The server's own bookkeeping, taken back out of the spread above.
           `...existing` sent the stored change list and both timestamps
           straight back — and rooms.js/events.js kept a client-sent
           `changes` whenever it could not describe the save itself, so the
           What's New line could be whatever the browser last read. They
           are the server's facts; it writes them. */
        delete payload.changes;
        delete payload.updatedAt;
        delete payload.createdAt;
        // Which version this edit started from — the server refuses the
        // save if the record has moved on since (see openForm).
        if (editId !== null) payload._baseUpdatedAt = form._baseUpdatedAt || "";
        // Not the list's copy from `...existing`, which a refresh may have moved on.
        if (editId !== null) payload.slugAt = form._baseSlugAt || "";
        /* The spotlight's the same (18 Dec 2026, the bug scan): a switch in
           Controls moved the list's copy on, so a form left open put its old
           tick back over the switch, and the server saw nothing wrong. */
        if (key === "events" && editId !== null) payload.spotlightAt = form._baseSpotlightAt || "";

        if (key === "events") {
            /* An event's start and end are each a date field and a time
               field, and each pair is all-or-nothing: both blank means no
               date yet, both filled makes a timestamp.

               Half of a pair used to make nothing at all. Typing a date and
               leaving the time on --:-- discarded the date silently — the
               save went through, the form closed, everything looked right,
               and the date was simply not there. It is caught below instead
               (see dateFault), because losing what someone typed without
               telling them is the worst of the three possible answers. */
            const startDate = (data.startDate || "").trim();
            const startTime = (data.startTime || "").trim();
            const endDate = (data.endDate || "").trim();
            const endTime = (data.endTime || "").trim();
            payload.date = startDate && startTime ? `${startDate}T${startTime}:00Z` : "";
            payload.endDate = endDate && endTime ? `${endDate}T${endTime}:00Z` : "";
            payload._dateFault = dateFault(startDate, startTime, endDate, endTime) || spotlightFault(data) ||
                (spotlightHex(data.spotlightColour) === null ? "The caption colour needs to be a hex code like #ebe8ff, or left blank." : "");
            // The spotlight — see spotlightFieldsHtml. Every field written,
            // so unticking or clearing one actually clears it.
            const pairIso = (d, t) => (d || "").trim() && (t || "").trim() ? `${d.trim()}T${t.trim()}:00Z` : "";
            payload.spotlight = data.spotlight === "1";
            // Its own picture for the spotlight (17 Dec 2026); blank uses the thumbnail.
            payload.spotlightImage = (data.spotlightImage || "").trim();
            payload.spotlightFrom = pairIso(data.spotlightFromDate, data.spotlightFromTime);
            payload.spotlightUntil = pairIso(data.spotlightUntilDate, data.spotlightUntilTime);
            /* Not cut short here (30 Oct 2026, the bug scan): the 1st button
               adds ^ marks past the box's maxlength, and slicing at 120 could
               drop the end and leave a mark unclosed. events.js checks the
               length, marks apart, and says so. */
            payload.spotlightCaption = (data.spotlightCaption || "").trim();
            /* The hex box, not the swatch, is what saves (wireSpotlightColour):
               left blank it stays "", the landing page's own default, so an
               old event never gains a colour nobody chose (30 Sept 2026). */
            payload.spotlightColour = spotlightHex(data.spotlightColour) || "";
            // Over the top or across the foot of the picture (4 Oct 2026).
            payload.spotlightCaptionAt = data.spotlightCaptionAt === "top" ? "top" : "bottom";
            payload.spotlightCaptionAtHome = data.spotlightCaptionAtHome === "top" ? "top" : "bottom";
            /* "live" is never sent. The status box works it out from the
               dates and can say LIVE (see wireDerivedStatus), but it is not
               a status the events endpoint stores — a live event is an
               upcoming one whose start has passed, and the site derives the
               rest from its dates. Sending it made every save of an event
               that was running at the time fail. */
            if (payload.status === "live") payload.status = "upcoming";
            // "" for Regular, which is also what an event that predates the
            // field reads as. Written either way so switching an event back
            // to Regular actually clears it.
            payload.ecSeason = data.ecSeason || "";
            /* The stored article, or nothing. Clearing the link field is how
               an article is removed, so an empty field has to write null
               rather than leave the old copy sitting on the record.

               With a link in the field, the article saved is the one that
               was READ FROM THAT LINK: the draft when its url matches, else
               the stored copy when that matches. If neither does — the link
               was edited and never re-read, or the re-read failed — the
               stored article is kept as it is rather than deleted. Losing a
               stored article to a slow response from Habbo was the bug;
               the cost of this way round is only that an unread new link is
               not saved until Add Article succeeds, which the field already
               says ("Nothing is stored until you do"). */
            const link = (data.articleUrl || "").trim();
            const draft = form._articleDraft;
            const stored = existing.article && existing.article.body ? existing.article : null;
            if (!link) payload.article = null;
            else if (draft && draft.body && draft.url === link) payload.article = draft;
            else payload.article = stored;
            // A saved article is what the event shows; details would be
            // dead text underneath it.
            if (payload.article) payload.details = "";
        } else {
            // Day is optional — a maze whose exact opening day isn't known
            // saves as "YYYY-MM" instead of guessing a day, and
            // js/home.js's formatMazeDate shows that as just "Month Year".
            const year = (data.dateYear || "").trim();
            const month = data.dateMonth || "";
            const day = data.dateDay || "";
            payload[cfg.fieldMap.date] = year && month ? `${year.padStart(4, "0")}-${month}${day ? `-${day}` : ""}`
                // An unrecognised stored value stays unless a date was
                // picked — see _rawDate in openForm.
                : (form._rawDate || "");
            // Half a date, or one that does not exist, is refused below
            // rather than saved as nothing — see mazeDateFault.
            payload._dateFault = mazeDateFault(year, month, day);
        }

        if (key === "rooms") {
            payload.difficulty = data.difficulty || "";
        }
        payload.linksReferences = data.linksReferences || "";

        // Rooms and events both get the gallery/entrance/finish fields —
        // same mechanism, same fields, just optional for events too.
        payload.gallery = form._galleryDraft || [];
        // Dropped if an upload left a row without an image — a related
        // image with nothing to show has no meaning on the public side.
        payload.relatedImages = (form._relatedDraft || []).filter(r => r.image);
        /* Furni goes as a PATCH, never as the whole object.

           A scan writes a maze's furni straight into the database without
           touching updatedAt (tools/furni-scan-local.js), so the conflict
           check below cannot see it. A form opened before the scan finished
           and saved after it used to send its own, pre-scan copy — both the
           draft and, through `...existing`, the stored furni as it was when
           the page loaded — and silently wiped out the scan's results. The
           step before this sent furni only when the editor had changed it,
           which still sent the WHOLE object then, and so still wiped every
           room the scan had just done whenever one room was edited.

           So `furni` is never sent now. furniPatch carries only the picture
           addresses this form changed: { "<image url>": { base, draft } }
           for a room edited here, null for one to delete. rooms.js applies
           it to the furni AS STORED, under its own furniRev compare-and-set,
           so a room nobody touched here keeps whatever the scan wrote into
           it — and a room edited here keeps the scan's new pieces too, since
           only what the admin changed between base and draft is applied
           (see buildFurniPatch).
           furniRev is the server's counter and goes back out of the spread
           along with furni itself. Built just below, after the entrance and
           finish are known, because the orphan pruning needs them. */
        delete payload.furni;
        delete payload.furniRev;
        delete payload.furniPatch;
        /* The entrance and finish keep any sub-fields the editor does not
           know about, as the gallery entries now do — but only while the
           slot still holds the same picture: details belonging to the old
           image should not ride along onto a new one. */
        const bookend = (kind, image, label, fallback) => {
            if (!image) return null;
            const was = existing[kind] && typeof existing[kind] === "object" && existing[kind].image === image ? existing[kind] : {};
            return { ...was, image, label: label || fallback, oldVersions: form[`_${kind}OldVersions`] || [] };
        };
        payload.entrance = bookend("entrance", (data.entranceImage || "").trim(), (data.entranceLabel || "").trim(), "Entrance");
        payload.finish = bookend("finish", (data.finishImage || "").trim(), (data.finishLabel || "").trim(), "Finish");

        /* Drop furni belonging to pictures this maze no longer has.

           room.furni is keyed by the image it was scanned from, and nothing
           was removing a key when its picture was taken out of the gallery —
           so the record simply stayed, for good. Found three in the live
           archive, one of them carrying 19 pieces against an Illusion Maze
           screenshot that is not in the maze any more. Invisible on the site,
           because the modal only ever looks furni up by a picture it is
           actually showing, but it rides along in every copy of the archive
           the homepage downloads — and furni is already 58% of that payload,
           so this is the part that must not be allowed to silently accrete.

           Built AFTER entrance and finish are decided just above, so it uses
           what is about to be saved rather than what was loaded. Old versions
           count as kept: a furni record against one is not something this
           screen created and not something it should quietly discard.

           Conservative on purpose — it only ever removes a key that matches
           no picture at all. An existing orphan is cleared the next time its
           maze is saved, so this cleans up behind itself without a migration
           and without touching the database directly.

           The pruning is part of the patch now: a dropped key is a null
           entry in furniPatch, not a key missing from a whole object. */
        if (form._furniDraft) {
            const keep = new Set();
            const note = img => { if (img) keep.add(img); };
            const withOld = entry => {
                if (!entry) return;
                note(entry.image);
                (entry.oldVersions || []).forEach(v => note(v && v.image));
            };
            withOld(payload.entrance);
            withOld(payload.finish);
            (payload.gallery || []).forEach(withOld);

            let original = {};
            try { original = JSON.parse(form._furniOriginal || "{}") || {}; } catch (e) { original = {}; }
            // Changed rooms as { base, draft }, so rooms.js merges piece by
            // piece; deleted and orphaned ones as null. See buildFurniPatch.
            const { patch, dropped } = buildFurniPatch(original, form._furniDraft, keep, form._furniMoves);
            if (dropped) console.info(`Dropping ${dropped} furni record${dropped === 1 ? "" : "s"} with no matching picture.`);
            if (Object.keys(patch).length) payload.furniPatch = patch;
        }

        const submitBtn = form.querySelector("button[type=submit]");
        const errorEl = form.querySelector(".admin-form-error");

        /* Says why, and makes sure it is seen. Save is a floating bar pinned
           to the bottom of the window, so it is pressed from wherever the
           form happens to be scrolled to — and this message lives near the
           form's own foot. Measured at 870px below the fold on the event
           that prompted all this, which from the reader's side is
           indistinguishable from the button doing nothing at all. */
        function refuse(message) {
            errorEl.textContent = message;
            errorEl.style.display = "block";
            errorEl.scrollIntoView({ behavior: "smooth", block: "center" });
        }

        const fault = payload._dateFault;
        delete payload._dateFault;
        if (fault) { refuse(fault); return; }

        const addressProblem = form._address && form._address.problem();
        if (addressProblem) { refuse(addressProblem); return; }

        if (key === "events" && payload.date && payload.endDate && payload.endDate <= payload.date) {
            refuse("The event's end must be after its start.");
            return;
        }
        if (key === "events" && payload.spotlightFrom && payload.spotlightUntil && payload.spotlightUntil <= payload.spotlightFrom) {
            refuse("The spotlight's end must be after its start.");
            return;
        }
        // Either picture will do (26 Dec 2026, the bug scan): its own spotlight picture was refused for want of a thumbnail it doesn't use.
        if (key === "events" && payload.spotlight && !payload.thumb && !payload.spotlightImage) {
            refuse("The spotlight needs a picture: add a thumbnail or a spotlight picture, or untick the spotlight.");
            return;
        }
        // A new outside address only: one already stored doesn't block an unrelated edit (see wireSpotlightPicture).
        if (key === "events" && spotCustomPicOutside(payload.spotlightImage) && payload.spotlightImage !== String(existing.spotlightImage || "").trim()) {
            refuse(SPOT_CUSTOM_PIC_FAULT);
            return;
        }

        // Not while a picture is still on its way up — see formUpload.
        if (uploadsPending(form)) {
            refuse("A picture is still uploading — wait for it to finish, then save.");
            return;
        }

        const saving = on => {
            form._saving = on;
            submitBtn.disabled = on;
            submitBtn.textContent = on ? "Saving…" : "Save";
            syncFloatingBusy();
        };
        saving(true);

        try {
            if (editId !== null) {
                const updated = await cfg.update(payload);
                // Looked up fresh rather than reusing an index captured
                // before this await — the list could have changed (another
                // item added/removed/reordered) while this save was in
                // flight. Falls back to pushing it on if the original item
                // is somehow gone by now, so the save is never silently lost.
                const idx = items.findIndex(i => i.id === updated.id);
                if (idx !== -1) items[idx] = updated;
                else items.push(updated);
            } else {
                const created = await AdminOnce.make(form, _once => cfg.create({ ...payload, _once }));
                // In the list already when a lost answer had it read again (rereadList).
                const at = items.findIndex(i => i.id === created.id);
                if (at !== -1) items[at] = created;
                else items.push(created);
            }
            // Captured before closeForm clears them, then acted on only now
            // that the save has landed — see imageKeysOf.
            const pendingDeletes = form._pendingDeletes || new Set();
            const sessionUploads = form._sessionUploads || new Set();
            const storedKeys = form._storedKeys || new Set();
            closeForm(key);
            renderList(key);
            flushPendingDeletes(pendingDeletes, sessionUploads, storedKeys);
        } catch (err) {
            // Save usable again BEFORE the login goes up: signing back in
            // returns to this same form, and a button still reading
            // "Saving…" and disabled left it with no way to save at all.
            if (err.status === 401) { saving(false); lockOut(); return; }
            /* Somebody else saved this record after this form opened. Said
               plainly and the form kept open, so nothing typed is lost —
               but not saved over their work either. */
            if (err.status === 409) {
                /* Two things the refused edit made are kept past the form
                   closing, because "copy anything you need" could not cover
                   them: they are not text.

                   The PICTURES it uploaded. Reopening the record discards
                   the form, and a discard deletes the edit's uploads — so
                   the picture the admin was told to copy was gone by the
                   time they went to use it. They are parked against the
                   record instead (parkRefusedUploads): the next opening of
                   it takes them on as its own, so Add from URL can put one
                   back, and that edit's Save or Cancel clears whatever it
                   does not use, exactly as for its own uploads.

                   The FURNI changes. A furni-only save that failed used to
                   leave the record moved on, and every retry was then a 409
                   (rooms.js now writes the two together, so it should not
                   recur — but a 409 from somebody else's save is the same
                   story). Reopening threw the draft away with the form, with
                   nothing to say so. The changed rooms are kept, and put
                   back on top of the stored version when the record is next
                   opened — see applyFurniRescue in openForm. */
                if (editId !== null) {
                    parkRefusedUploads(key, editId, form._sessionUploads);
                    form._sessionUploads = new Set();
                    // Each entry carries its own base, which is what the
                    // rescue merges against — see applyFurniRescue.
                    if (payload.furniPatch) furniRescue.set(rescueKeyOf(key, editId), { patch: payload.furniPatch });
                }
                /* Not every 409 is somebody else's save. rooms.js answers a
                   save from a page older than furniPatch — one that sends
                   the whole furni object — with "This page is out of date.
                   Reload /warren…", and the fixed wording below hid that,
                   sending the admin round Reopen for ever when the only fix
                   was a reload. The server's own words are shown whenever
                   they are not its usual "Someone else saved" line. */
                const serverSays = String(err.message || "");
                const outOfDate = /out of date/i.test(serverSays);
                if (outOfDate || (serverSays && !/^Someone else saved/i.test(serverSays))) {
                    refuse(serverSays + (outOfDate
                        ? " Copy anything you need from this form first: a reload closes it."
                        : " Your edits are still here: copy anything you need before reopening it."));
                } else {
                    refuse("Someone else saved this record since you opened it. Your edits are still here: copy any text you need before reopening it." +
                        (payload.furniPatch ? " Your furni changes are kept, and put back on top of their version when you reopen it, for you to check and save." : "") +
                        " Pictures you uploaded are kept as well: right-click one and copy its address, then add it again with Add from URL once reopened.");
                }
                await refreshAfterConflict(key, editId);
            } else if (err.status === 404 && editId !== null) {
                // Deleted by somebody else meanwhile (26 Dec 2026, the bug scan): in the Guides' words, and off the list.
                refuse(`This ${key === "rooms" ? "maze" : "event"} was deleted after you opened it, so it can't be saved. Your text is still here: copy what you need, then Cancel. Pictures you uploaded go when you Cancel: right-click one to save a copy first.`);
                await refreshAfterConflict(key, editId);
            } else {
                // A dropped connection or a server error can arrive AFTER
                // the write landed, so from here on nothing this form
                // uploaded is safe to delete on Cancel.
                if (!err.status || err.status >= 500) form._saveAmbiguous = true;
                refuse(err.message || "Something went wrong saving this.");
                if (err.reread) await rereadList(key);
            }
        } finally {
            saving(false);
        }
    }

    /* A NEW RECORD IS MADE ONCE (26 Dec 2026, the bug scan). A save whose
       answer was lost had often landed, and pressing Save again made a second
       maze, or sent a notification twice. Every form that makes something new
       (mazes, events, notifications, What's New, guides, articles, Origins
       drafts) sends it through here, with a random key that stays the same
       until that save is answered; the server makes one record a key and gives
       a repeat the first one's answer (netlify/functions/_once.js). `holder`
       is what is being made: the form, or the object being edited. On an error
       `reread` says the list is worth reading again, as it may be in there. */
    const onceKeys = new WeakMap();
    window.AdminOnce = {
        async make(holder, send) {
            if (!onceKeys.has(holder)) {
                onceKeys.set(holder, [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, "0")).join(""));
            }
            try {
                const made = await send(onceKeys.get(holder));
                onceKeys.delete(holder);
                return made;
            } catch (err) {
                const said = err && err.data && err.data.once;
                if (said === "done") onceKeys.delete(holder);   // that one is made: the next press is another
                err.reread = said === "done" || said === "unsure" || answerless(err);
                if (!err.status) err.message = "No answer came back, so it may have gone through. Press again to make sure: it won't be made twice.";
                else if (err.status >= 500) err.message += " If it did go through, pressing again won't make a second one.";
                throw err;
            }
        },
        forget(holder) { onceKeys.delete(holder); }
    };

    // A whole list read again and drawn, in place. Best effort, as refreshAfterConflict is.
    async function rereadList(key) {
        const cfg = COLLECTIONS[key];
        const gen = accountGen;
        let fresh;
        try {
            fresh = await cfg.getFull();
        } catch (err) {
            if (err.status === 401) lockOut();
            return false;
        }
        if (gen !== accountGen || !Array.isArray(fresh)) return false;
        const items = cfg.getAll();
        items.splice(0, items.length, ...fresh);
        renderList(key);
        return true;
    }

    /* After a 409, the loaded copy of the record is the stale one — and
       openForm reads the loaded copy. Reopening used to fetch nothing, so
       the form came back with the same old updatedAt and every retry was
       refused again, for good, until the whole page was reloaded. The
       archive is re-read here (the same full read the panel loads with)
       and the one record swapped in place, so the next opening starts from
       the version that is actually stored. Best effort: if the read fails
       the message already said what happened, and a page reload still
       works. */
    async function refreshAfterConflict(key, editId) {
        const cfg = COLLECTIONS[key];
        let fresh;
        try {
            fresh = await cfg.getFull();
        } catch (err) {
            if (err.status === 401) lockOut();
            return;
        }
        const record = (fresh || []).find(i => i.id === editId);
        const items = cfg.getAll();
        const idx = items.findIndex(i => i.id === editId);
        if (record && idx !== -1) items[idx] = record;
        else if (record) items.push(record);
        else if (idx !== -1) items.splice(idx, 1);
        renderList(key);
        const errorEl = cfg.formEl.querySelector(".admin-form-error");
        // Not after "out of date" (see submitForm): there are no "their
        // changes" to see, only a reload to do.
        if (record && errorEl && cfg.formEl.dataset.editId === editId && !/out of date/i.test(errorEl.textContent)) {
            errorEl.textContent += " Reopening it now will show their changes.";
        }
    }

    /* One delete of a row at a time: a second press while the first was still
       out asked again, and its Yes ended in "Something Went Wrong" (the row
       had gone) though the delete had worked. */
    const deletesOut = new Set();
    async function oneDeleteAtATime(what, run) {
        if (deletesOut.has(what)) return;
        deletesOut.add(what);
        try { await run(); } finally { deletesOut.delete(what); }
    }

    /* CONVERT (12 Dec 2026, the owner's): a maze made an event, or an event a
       maze. A move (netlify/functions/convert.js): its pictures, words and
       What's New day go with it, its old link forwards, and what refers to it
       follows. The box asks for what the other kind needs, filled in from
       the record (and from what it had before, if it was that kind once). An
       event with entries, albums or prize draws stays an event: the box says
       why before anything is filled in. */
    async function convertItem(key, id) {
        const cfg = COLLECTIONS[key];
        const item = cfg.getAll().find(i => i.id === id);
        if (!item || !canWrite()) return;
        const from = key === "rooms" ? "maze" : "event", to = key === "rooms" ? "event" : "maze";
        const title = item[cfg.fieldMap.title] || "this entry";
        // convert.js refuses it too, but only once the whole box is filled in (19 Dec 2026, the bug scan).
        if (from === "event" && item.hidden === true) {
            await sayProblem(`"${title}" is hidden, and a maze can't be. Show it first, then convert it.`, "Event Is Hidden");
            return;
        }
        if (cfg.formEl.classList.contains("is-open") && cfg.formEl.dataset.editId === id) {
            await sayProblem(`"${title}" is open for editing. Save or cancel that first, then convert it.`, "Still Open");
            return;
        }
        let info;
        try {
            info = await Api.getConvertInfo(adminToken, from, id);
        } catch (err) {
            if (err.status === 401) { lockOut(); return; }
            await sayProblem(err.message || "Couldn't read it. Try again.");
            return;
        }
        if (info.blockers && info.blockers.length) {
            await showInfoDialog(`"${escapeHtml(title)}" has ${escapeHtml(info.blockers.join(", "))}, so it stays an event. Those belong to an event: clear them in Event Entries first if it really should be a maze.`, "Can't Make It a Maze");
            return;
        }
        const fields = await showConvertDialog(from, to, info.record || item, info.kept || {});
        if (!fields) return;
        /* Both lists read again after the move (13 Dec 2026, the bug scan):
           a failed re-read used to land in the convert's own catch and say
           "Nothing was changed" over a conversion that had worked, leaving
           the old row on the page to be converted (or edited) a second time. */
        const rereadBoth = async () => {
            const [rooms, events] = await Promise.all([readFullWithRetired("rooms"), readFullWithRetired("events")]);
            workingRooms = rooms;
            workingEvents = events;
            renderList("rooms");
            renderList("events");
            document.dispatchEvent(new CustomEvent("mazerats:contributors-changed"));
            document.dispatchEvent(new CustomEvent("admin:converted", { detail: { from, id } }));
        };
        let res;
        try {
            res = await Api.convertRecord(adminToken, { from, id, base: String((info.record || item).updatedAt || ""), fields });
        } catch (err) {
            if (err.status === 401) { lockOut(); return; }
            // A refusal (400, 404, 409) changed nothing; a timeout or a 5xx may have half-moved it.
            if (err.status && err.status < 500) { await sayProblem(err.message || "Couldn't convert it. Nothing was changed; try again."); return; }
            try { await rereadBoth(); } catch (e) { /* the message below says to check */ }
            await sayProblem(`${err.message ? err.message + " " : ""}It may have converted before the answer was lost. Check Mazes and Events (reload if it isn't clear) before trying again.`);
            return;
        }
        try { await rereadBoth(); } catch (err) {
            if (err.status === 401) { lockOut(); return; }
            await sayProblem(`"${title}" was converted, but the lists couldn't be read again. Reload the Warren to see it in its new place, and don't convert or edit the old row.`, "Converted");
            return;
        }
        const now = res && res.record;
        const href = now ? `/${to}/${encodeURIComponent(now.slug || now.id)}` : "";
        await showInfoDialog(`"${escapeHtml(title)}" is now ${to === "event" ? "an event" : "a maze"}${now && now.slug ? ` at <a href="${href}" target="_blank" rel="noopener">${escapeHtml(href)}</a>` : ""}. Its old link forwards there, and What's New, Recently added, credits and Missing Pieces follow it.`, "Converted");
    }

    // The convert box: what the new kind needs. Resolves the fields, or null.
    function showConvertDialog(from, to, rec, kept) {
        const dayOf = iso => (typeof iso === "string" && /^\d{4}-\d{2}-\d{2}/.test(iso) ? iso.slice(0, 10) : "");
        const timeOf = iso => (typeof iso === "string" && /T\d{2}:\d{2}/.test(iso) ? iso.slice(11, 16) : "");
        const name = from === "maze" ? rec.name : rec.title;
        const who = from === "maze" ? rec.creator : rec.host;
        let monthOnly = "";
        let body;
        if (to === "event") {
            // Its opening date as the start, where the maze has a whole one.
            const start = kept.date || (/^\d{4}-\d{2}-\d{2}$/.test(rec.added || "") ? rec.added + "T20:00:00Z" : "");
            const end = kept.endDate || "";
            const past = !start || Date.parse(start) < Date.now();
            const status = kept.status && ["upcoming", "past", "archive"].includes(kept.status) ? kept.status : past ? "past" : "upcoming";
            body = `
                <label class="cv-row"><span class="ctl-label">Event title</span><input class="ctl-input" data-cv="title" maxlength="200" value="${escapeHtml(name || "")}"></label>
                <label class="cv-row"><span class="ctl-label">Host</span><input class="ctl-input" data-cv="who" maxlength="500" value="${escapeHtml(kept.host || who || "")}"></label>
                <div class="cv-row"><span class="ctl-label">Starts <span class="ctl-hint">(UTC)</span></span><span class="cv-pair"><input type="date" class="ctl-input" data-cv="startDay" value="${dayOf(start)}"><input type="time" class="ctl-input" data-cv="startTime" value="${timeOf(start)}"></span></div>
                <div class="cv-row"><span class="ctl-label">Ends <span class="ctl-hint">(UTC, optional)</span></span><span class="cv-pair"><input type="date" class="ctl-input" data-cv="endDay" value="${dayOf(end)}"><input type="time" class="ctl-input" data-cv="endTime" value="${timeOf(end)}"></span></div>
                <label class="cv-row"><span class="ctl-label">Status</span><select class="ctl-input" data-cv="status">${COLLECTIONS.events.statusOptions.map(([v, l]) => `<option value="${v}"${v === status ? " selected" : ""}>${l}</option>`).join("")}</select></label>
                <p class="admin-hint">Its difficulty, collab box, opening date and furni are put aside, and come back if it is made a maze again.</p>`;
        } else {
            const added = kept.added || dayOf(rec.date);
            // Known only to the month, which a date box can't hold (26 Dec 2026, the bug scan): it came back blank and was lost.
            const month = /^\d{4}-\d{2}$/.test(added) ? new Date(added + "-01T12:00:00Z").toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }) : "";
            monthOnly = month ? added : "";
            const status = kept.status && ["open", "closed", "unknown"].includes(kept.status) ? kept.status : "unknown";
            const diff = typeof kept.difficulty === "string" ? kept.difficulty : "";
            const DIFFS = [["", "Not rated"], ["easy", "Easy"], ["medium", "Medium"], ["hard", "Hard"], ["very-hard", "Very hard"], ["extreme", "Extreme"], ["impossible", "Impossible"]];
            body = `
                <label class="cv-row"><span class="ctl-label">Maze name</span><input class="ctl-input" data-cv="title" maxlength="200" value="${escapeHtml(name || "")}"></label>
                <label class="cv-row"><span class="ctl-label">Creator</span><input class="ctl-input" data-cv="who" maxlength="500" value="${escapeHtml(kept.creator || who || "")}"></label>
                <label class="cv-row"><span class="ctl-label">Date opened <span class="ctl-hint">${month ? `(blank keeps ${escapeHtml(month)})` : "(optional)"}</span></span><input type="date" class="ctl-input" data-cv="added" value="${/^\d{4}-\d{2}-\d{2}$/.test(added) ? added : ""}"></label>
                <label class="cv-row"><span class="ctl-label">Status</span><select class="ctl-input" data-cv="status">${COLLECTIONS.rooms.statusOptions.map(([v, l]) => `<option value="${v}"${v === status ? " selected" : ""}>${l}</option>`).join("")}</select></label>
                <label class="cv-row"><span class="ctl-label">Difficulty</span><select class="ctl-input" data-cv="difficulty">${DIFFS.map(([v, l]) => `<option value="${v}"${v === diff ? " selected" : ""}>${l}</option>`).join("")}</select></label>
                <label class="cv-row cv-check"><input type="checkbox" data-cv="collab"${kept.collab === true ? " checked" : ""}> Collab maze</label>
                <p class="admin-hint">Its dates, spotlight and attached article are put aside, and come back if it is made an event again.</p>`;
        }
        return new Promise(resolve => {
            const overlay = document.createElement("div");
            overlay.className = "modal-overlay open" + dialogDress();
            overlay.innerHTML = `
                <div class="modal confirm-modal cv-modal">
                    <div class="chrome-titlebar">
                        <h2>Make ${escapeHtml(name || "it")} ${to === "event" ? "an event" : "a maze"}</h2>
                        <button type="button" class="chrome-close" aria-label="Cancel">&times;</button>
                    </div>
                    <div class="modal-body">
                        <p class="room-desc-full confirm-message">It moves to ${to === "event" ? "Events" : "Mazes"} with its pictures, words, links and What's New day. Its old link forwards to the new one.</p>
                        <div class="cv-fields">${body}</div>
                        <p class="ctl-status is-error" data-cv-problem style="display:none;"></p>
                        <div class="admin-form-actions confirm-actions">
                            <button type="button" class="admin-action-pill admin-pill-solid" data-choice="yes">Make ${to === "event" ? "event" : "maze"}</button>
                            <button type="button" class="admin-action-pill" data-choice="no">Cancel</button>
                        </div>
                    </div>
                </div>`;
            if (dialogShowing) { resolve(null); return; }
            document.body.appendChild(overlay);
            const first = overlay.querySelector('[data-cv="title"]');
            const release = holdDialog(overlay, first, () => finish(false));
            if (!release) { overlay.remove(); resolve(null); return; }
            const val = k => { const e = overlay.querySelector(`[data-cv="${k}"]`); return e ? (e.type === "checkbox" ? e.checked : e.value.trim()) : ""; };
            const problemEl = overlay.querySelector("[data-cv-problem]");
            let done = false;
            function finish(yes) {
                if (done) return;
                let out = null;
                if (yes) {
                    out = { title: val("title"), who: val("who"), status: val("status") };
                    let problem = out.title ? "" : (to === "event" ? "The event needs a title." : "The maze needs a name.");
                    if (to === "event") {
                        problem = problem || dateFault(val("startDay"), val("startTime"), val("endDay"), val("endTime"));
                        out.date = val("startDay") ? `${val("startDay")}T${val("startTime")}:00Z` : "";
                        out.endDate = val("endDay") ? `${val("endDay")}T${val("endTime")}:00Z` : "";
                        if (!problem && out.date && out.endDate && Date.parse(out.endDate) <= Date.parse(out.date)) problem = "The end must be after the start.";
                    } else {
                        out.added = val("added") || monthOnly;
                        out.difficulty = val("difficulty");
                        out.collab = val("collab") === true;
                    }
                    if (problem) { problemEl.textContent = problem; problemEl.style.display = ""; return; }
                }
                done = true;
                release();
                resolve(out);
            }
            overlay.querySelector('[data-choice="yes"]').addEventListener("click", () => finish(true));
            overlay.querySelector('[data-choice="no"]').addEventListener("click", () => finish(false));
            overlay.querySelector(".chrome-close").addEventListener("click", () => finish(false));
            /* No close on a click outside the box (13 Dec 2026, the bug
               scan): what was typed in it was lost. Cancel, × and Escape
               (holdDialog) still close it. */
        });
    }

    async function deleteItem(key, id) {
        const cfg = COLLECTIONS[key];
        const items = cfg.getAll();
        const item = items.find(i => i.id === id);
        if (!item) return; // already gone (e.g. deleted from another click before this one's confirm dialog closed)
        const title = item[cfg.fieldMap.title] || "this entry";
        /* Refused while this record is open in the form, rather than
           closing the form for it. Deleting underneath an open edit left a
           form whose Save could only fail (the record is gone) holding
           uploads nobody would ever clean up — and if a save was in flight,
           it could land after the delete had already swept the record's
           pictures. Closing it first is one click, and it is the admin who
           decides whether what they had typed there is worth keeping. */
        if (cfg.formEl.classList.contains("is-open") && cfg.formEl.dataset.editId === id) {
            await sayProblem(`"${title}" is open for editing. Save or cancel that first, then delete it.`, "Still Open");
            return;
        }
        // The page's own box, not confirm() (30 Sept 2026). It blocks the
        // page as confirm() did, so nothing can open the form meanwhile.
        if (!await showConfirmDialog(`Delete "${escapeHtml(title)}"? This is permanent and affects the live site immediately.`, { danger: true })) return;
        try {
            await cfg.remove(item.id);
            // Re-found rather than reusing an index from before this await —
            // the list could have changed while the confirm dialog was open
            // or the request was in flight.
            const idx = items.findIndex(i => i.id === id);
            if (idx !== -1) items.splice(idx, 1);
            retireLocally(key, item);
            renderList(key);
            cleanupItemImages(item);
            /* The server has just taken this record off every contributor
               who was credited with it (uncreditRecord in rooms.js and
               events.js, 30 Sept 2026), stamping their updatedAt as it did.
               The Console panel's copy was the old one: its counts were
               wrong, and Edit then Save on any of those people was refused
               as "someone else changed this contributor". Re-read the way a
               credited lead has it re-read — skipped while that form is
               open (see the listener in "console: contributors"). */
            document.dispatchEvent(new CustomEvent("mazerats:contributors-changed"));
        } catch (err) {
            if (err.status === 401) { lockOut(); return; }
            await sayProblem(err.message || "Couldn't delete that — try again.");
        }
    }

    // ---------- admin accounts ----------

    async function loadAdmins() {
        const gen = accountGen;
        const used = adminToken;   // see lockOutFor
        try {
            const admins = await Api.getAdmins(used);
            if (!sameAccount(gen)) return;
            workingAdmins = admins;
            renderAdminsList();
        } catch (err) {
            if (!sameAccount(gen)) return;
            if (err.status === 401) { lockOutFor(used); return; }
            // Said, not swallowed — see showLoadFailure.
            showLoadFailure(adminsListEl, err.message || "Couldn't load the admin accounts.");
        }
    }

    /* What each stored role is called on screen. The two differ on purpose
       and already did — "viewer" has always shown as "View only" — so the
       stored value can stay the flat, scope-shaped word every server-side
       check is written against while the list says something a person would
       say. "wizard" is the scope that names the /wizard page, its endpoint
       and its corner of blob storage; "Albus" is who holds it. */
    const ROLE_LABELS = { owner: "Owner", admin: "Admin", viewer: "View only", wizard: "Albus" };

    /* The account the server will never delete (PERMANENT_OWNER in
       netlify/functions/_auth.js; auth.js answers 403 for it). Its row
       offered Delete anyway, which could only ever fail — so it is not
       offered. Kept in step with the server by hand. */
    const PERMANENT_OWNER = "ChrisYepYep";

    function renderAdminsList() {
        adminsListEl.innerHTML = "";
        if (!workingAdmins.length) {
            const empty = document.createElement("p");
            empty.className = "admin-empty";
            empty.textContent = "No admin accounts found.";
            adminsListEl.appendChild(empty);
            return;
        }
        const canDelete = currentUserRole === "owner";
        workingAdmins.forEach(admin => {
            const isSelf = admin.username === currentUsername;
            const role = admin.role || "admin";
            const row = document.createElement("div");
            row.className = "chrome-list-row admin-row admin-account-row";
            row.innerHTML = `
                <div class="row-info">
                    <h3>${escapeHtml(admin.username)}${isSelf ? ' <span class="admin-you-tag">(you)</span>' : ""}</h3>
                    <p class="row-creator">${ROLE_LABELS[role] || "Admin"}${admin.createdAt ? " · Added " + escapeHtml(String(admin.createdAt).slice(0, 10)) : ""}</p>
                </div>
                <div class="admin-row-actions">
                    ${(isSelf || canDelete) ? `<button type="button" class="btn ${isSelf ? "admin-self-reset-btn" : "admin-reset-btn"}">Reset password</button>` : ""}
                    ${canDelete && !isSelf && admin.username !== PERMANENT_OWNER ? `<button type="button" class="btn admin-delete-btn" ${workingAdmins.length <= 1 ? "disabled" : ""}>Delete</button>` : ""}
                </div>
            `;
            // Only an owner can reset someone else's password (also enforced
            // server-side, see netlify/functions/auth.js's PUT handler) — a
            // standard admin only ever sees this button on their own row.
            /* Your own row's button carries a class of its own. The
               view-only greying (body.is-viewer .admin-reset-btn in
               style.css) is right for resetting SOMEBODY ELSE, which only an
               owner may do — but changing your own password is the "self"
               scope, which every role has (WRITE_SCOPES in _auth.js, viewer
               included), and a greyed button said a viewer could not. */
            const resetBtn = row.querySelector(".admin-reset-btn, .admin-self-reset-btn");
            if (resetBtn) resetBtn.addEventListener("click", () => openResetForm(admin.username));
            /* No Delete on your own row (10 Oct 2026): a second owner could
               delete themselves, and were then told "Session expired". The
               server refuses it too (auth.js's DELETE). */
            const deleteBtn = row.querySelector(".admin-delete-btn");
            if (deleteBtn) deleteBtn.addEventListener("click", () => oneDeleteAtATime("admin:" + admin.username, () => deleteAdmin(admin.username)));
            adminsListEl.appendChild(row);
        });
    }

    function openCreateAdminForm() {
        // Owner is owner-only to grant (also enforced server-side); the rest
        // are open to anyone who can create an account at all, so the
        // selector is shown to every admin rather than to owners alone — a
        // standard admin having no way to make a read-only account would
        // defeat the point of having the role.
        const roleFieldHtml = fieldRow("Privileges", `
                <select name="role">
                    <option value="admin">Standard admin</option>
                    <option value="viewer">View Only (read-only)</option>
                    <option value="wizard">Albus (the atlas only)</option>
                    ${currentUserRole === "owner" ? '<option value="owner">Owner (can delete other admins)</option>' : ""}
                </select>
              `);

        adminsFormEl.innerHTML = `
            <h3 class="admin-form-title">Add a new admin</h3>
            ${fieldRow("Username", `<input type="text" name="username" required autocomplete="off">`)}
            ${fieldRow("Password (8+ characters)", `<input type="password" name="password" required minlength="8" autocomplete="new-password">`)}
            ${fieldRow("Confirm password", `<input type="password" name="confirm" required minlength="8" autocomplete="new-password">`)}
            ${roleFieldHtml}
            <p class="admin-form-error" style="display:none;"></p>
            <div class="admin-form-actions">
                <button type="submit" class="admin-action-pill admin-pill-solid">Save</button>
                <button type="button" class="admin-action-pill admin-cancel-btn">Cancel</button>
            </div>
        `;
        adminsFormEl.dataset.mode = "create";
        adminsFormEl.dataset.username = "";
        adminsFormEl.dataset.self = "";
        openAdminsForm();
    }

    function openResetForm(username) {
        /* Your own row asks for your current password too. The server treats
           a change to the caller's own password as the "self" case and
           refuses it without one (auth.js) — the same rule as the account
           tab's box, which this is just another way into.

           Somebody else's row, reset by an owner, asks for the OWNER'S own
           password (requesterPassword). A reset hands whoever does it a
           working login to that account, so a session token alone — one
           left open on a shared machine, or lifted from one — was enough to
           take over every other account on the site. auth.js now refuses
           such a reset (403) unless the password of the account asking for
           it comes with it. The field is an ordinary password input, so
           js/password-field.js enhances it like the others. */
        const isSelf = username === currentUsername;
        adminsFormEl.innerHTML = `
            <h3 class="admin-form-title">Reset password: ${escapeHtml(username)}</h3>
            ${isSelf ? fieldRow("Your current password", `<input type="password" name="currentPassword" required autocomplete="current-password">`) : ""}
            ${fieldRow("New password (8+ characters)", `<input type="password" name="password" required minlength="8" autocomplete="new-password">`)}
            ${fieldRow("Confirm new password", `<input type="password" name="confirm" required minlength="8" autocomplete="new-password">`)}
            ${isSelf ? "" : fieldRow("Your password (to confirm it's you)", `<input type="password" name="requesterPassword" required autocomplete="current-password">`)}
            <p class="admin-form-error" style="display:none;"></p>
            <div class="admin-form-actions">
                <button type="submit" class="admin-action-pill admin-pill-solid">Save</button>
                <button type="button" class="admin-action-pill admin-cancel-btn">Cancel</button>
            </div>
        `;
        adminsFormEl.dataset.mode = "reset";
        adminsFormEl.dataset.username = username;
        // Marks the one form in this panel a view-only account may submit,
        // so the stylesheet can lift its greying (#admins-form[data-self]).
        adminsFormEl.dataset.self = isSelf ? "true" : "";
        openAdminsForm();
    }

    function openAdminsForm() {
        adminsFormEl.classList.add("is-open");
        adminsAddBtn.style.display = "none";
        adminsFormEl.querySelector(".admin-cancel-btn").addEventListener("click", closeAdminsForm);
        adminsFormEl.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }

    function closeAdminsForm() {
        adminsFormEl.classList.remove("is-open");
        adminsFormEl.innerHTML = "";
        adminsAddBtn.style.display = "inline-block";
    }

    adminsFormEl.addEventListener("submit", async e => {
        e.preventDefault();
        const data = Object.fromEntries(new FormData(adminsFormEl).entries());
        const errorEl = adminsFormEl.querySelector(".admin-form-error");
        const submitBtn = adminsFormEl.querySelector("button[type=submit]");

        if (data.password !== data.confirm) {
            errorEl.textContent = "Passwords don't match.";
            errorEl.style.display = "block";
            return;
        }

        submitBtn.disabled = true;
        submitBtn.textContent = "Saving…";
        let passwordChangedFor = "";
        // Whose, read now: another row's Reset may be opened while this is out (24 Dec 2026, the bug scan).
        const resetFor = adminsFormEl.dataset.username || "";
        try {
            if (adminsFormEl.dataset.mode === "create") {
                await Api.createAdmin(adminToken, data.username.trim(), data.password, data.role);
            } else {
                /* The fourth argument is YOUR password in both cases — on
                   your own row the current one (currentPassword), on
                   somebody else's the one that proves it is you asking
                   (requesterPassword; see openResetForm). auth.js reads
                   either as the caller's own password, so it goes as
                   currentPassword whichever field it came from. */
                const changed = await Api.resetAdminPassword(adminToken, resetFor, data.password,
                    data.currentPassword || data.requesterPassword || undefined);
                // An owner resetting their own row from this list: keep them
                // signed in with the replacement token (see saveOwnPassword).
                if (changed && changed.token) {
                    adminToken = changed.token;
                    writeToken(adminToken);
                }
                passwordChangedFor = resetFor;
            }
            // Only this form: one opened since is somebody else's.
            if (submitBtn.isConnected) closeAdminsForm();
            await loadAdmins();
            // Said, as the Account menu's own password box says it: the form only closed before.
            if (passwordChangedFor) {
                await showInfoDialog(passwordChangedFor === currentUsername
                    ? "Your password has been changed."
                    : `The password for <strong>${escapeHtml(passwordChangedFor)}</strong> has been changed. They sign in with the new one from now on.`, "Password Changed");
            }
        } catch (err) {
            // Save usable again BEFORE the login goes up, as the maze form
            // does: signing back in returns to this same form, and it used
            // to be left disabled on "Saving…" with no way to try again.
            submitBtn.disabled = false;
            submitBtn.textContent = "Save";
            // lockOut empties this form's password fields itself.
            if (err.status === 401) { lockOut(); return; }
            /* 403 on a reset is the server's own words about the password
               it was given — yours, missing or wrong (auth.js). Said here,
               in the form, with the field emptied and focused for another
               go; it is not a signed-out session, so never a lockOut. */
            // The named input is the field itself (js/password-field.js no
            // longer keeps a hidden partner, 30 Sept 2026).
            const own = adminsFormEl.querySelector('[name="requesterPassword"], [name="currentPassword"]');
            // Emptied on any failure: your own password is not left in the form.
            if (own) clearPassword(own);
            if (err.status === 403 && adminsFormEl.dataset.mode === "reset" && own) own.focus();
            // Password attempts are rate-limited (auth.js): 429 is that,
            // said plainly rather than as the server's status line.
            errorEl.textContent = err.status === 429
                ? "Too many attempts. Try again later."
                : err.message || "Something went wrong saving this.";
            errorEl.style.display = "block";
        }
    });

    async function deleteAdmin(username) {
        if (!await showConfirmDialog(`Delete admin account "${escapeHtml(username)}"? They'll no longer be able to log in.`, { danger: true })) return;
        try {
            await Api.deleteAdmin(adminToken, username);
            await loadAdmins();
        } catch (err) {
            if (err.status === 401) { lockOut(); return; }
            await sayProblem(err.message || "Couldn't delete that account.");
        }
    }

    /* ---------- forget a player ----------
       Moved to the Players tab on 29 Sept 2026 — js/admin-players.js, which
       carries the look-up, the labels for player-forget.js's counts and
       the confirm, as an action on each player. */

    // ---------- console: contributors ----------

    // Same 5 options js/home.js's console modal renders on its People page —
    // kept in sync manually, same pattern as DIFFICULTY_ORDER elsewhere.
    const CONTRIBUTION_TYPES = ["Room Images", "Event Images", "Collab Images", "Historical Data", "Web Development"];

    /* Had no catch at all: a failed read was an unhandled rejection from
       enterAdmin (which does not await it) and an empty box where the list
       should be. The read is public, so there is no 401 to handle. */
    async function loadContributors() {
        try {
            workingContributors = await Api.getContributors();
            /* Api.getContributors never throws (30 Sept 2026): after its
               retries it answers [] and marks the read as degraded, so the
               catch below never ran and a failed read drew "No contributors
               added yet." Asked of the mark instead. */
            if (Api._degraded && Api._degraded.has("contributor data")) {
                throw new Error("Couldn't load the contributors. Reload the page to try again.");
            }
        } catch (err) {
            showLoadFailure(contributorsListEl, err.message || "Couldn't load the contributors.");
            return;
        }
        renderContributorsList();
    }

    function renderContributorsList() {
        contributorsListEl.innerHTML = "";
        if (!workingContributors.length) {
            const empty = document.createElement("p");
            empty.className = "admin-empty";
            empty.textContent = "No contributors added yet.";
            contributorsListEl.appendChild(empty);
            return;
        }
        workingContributors.forEach(contributor => {
            const row = document.createElement("div");
            row.className = "chrome-list-row admin-row";
            // What they are credited with, in the same terms the console
            // states it: the ticks first, anything untied to a record after.
            const mazeCount = (contributor.mazes || []).length;
            const eventCount = (contributor.events || []).length;
            const extra = contributor.extra != null
                ? contributor.extra
                : Math.max(0, (contributor.count || 0) - mazeCount - eventCount);
            const breakdown = [
                mazeCount ? `${mazeCount} maze${mazeCount === 1 ? "" : "s"}` : "",
                eventCount ? `${eventCount} event${eventCount === 1 ? "" : "s"}` : "",
                extra ? `${extra} other` : ""
            ].filter(Boolean).join(", ") || "nothing credited yet";
            row.innerHTML = `
                <div class="row-info">
                    <h3>${escapeHtml(contributor.username)} <span class="admin-contributor-count">${escapeHtml(contributor.count || 0)}</span></h3>
                    <p class="row-creator">${escapeHtml(breakdown)}</p>
                    <p class="row-desc">${escapeHtml((contributor.types || []).join(", "))}</p>
                </div>
                <div class="admin-row-actions">
                    <button type="button" class="btn admin-edit-btn">Edit</button>
                    <button type="button" class="btn admin-delete-btn">Delete</button>
                </div>
            `;
            // By id rather than list position: the list is re-read whenever
            // the panel is shown (see showPanel), and an index taken from
            // the old copy could point at somebody else in the new one.
            row.querySelector(".admin-edit-btn").addEventListener("click", () => requestOpenContributorForm(contributor.id));
            row.querySelector(".admin-delete-btn").addEventListener("click", () => oneDeleteAtATime("contributor:" + contributor.id, () => deleteContributor(contributor.id)));
            contributorsListEl.appendChild(row);
        });
    }

    /* Which mazes and events a contributor worked on.

       The count used to be a number typed in by hand, which meant it was
       bookkeeping rather than a fact: nothing tied it to the archive, and it
       drifted the moment anything was added. These two lists are the actual
       attribution — tick the mazes and the events someone contributed to and
       the count follows from them.

       Sorted the way the archive sorts, so finding a maze in the list works
       the same way finding it anywhere else does. */
    function recordPickerHtml(name, records, chosen, labelOf) {
        if (!records.length) {
            return `<p class="admin-picker-empty">Nothing to pick from yet.</p>`;
        }
        return `<div class="admin-checkbox-group admin-picker">` + records.map(rec => `
            <label class="admin-checkbox-option">
                <input type="checkbox" name="${name}" value="${escapeHtml(rec.id)}" ${chosen.includes(rec.id) ? "checked" : ""}>
                <span>${escapeHtml(labelOf(rec))}</span>
            </label>
        `).join("") + `</div>`;
    }

    function openContributorForm(editId) {
        const found = editId != null ? workingContributors.find(c => c.id === editId) : null;
        const isEdit = !!found;
        const contributor = found || {};
        const existingTypes = contributor.types || [];
        const chosenMazes = contributor.mazes || [];
        const chosenEvents = contributor.events || [];

        /* Credits the pickers below cannot show. When the archive failed to
           load, both pickers are empty, and saving sent mazes: [] and
           events: [] — wiping every attribution this person had. Whatever
           was chosen and is not on offer is carried through the save
           untouched instead (see contributorCounts).

           And when it DID load, too (30 Sept 2026). The pickers are the
           archive as it was read at sign-in, so a maze added since — by
           another admin, or by a Missing Pieces lead accepted with credit —
           is missing from them without having been deleted, and used to be
           dropped from this person's credits on the next save with no word
           said. An id is only let go now when it is KNOWN to be deleted:
           on the retired list, which carries every deleted record's id
           (retireAddresses on the server, retireLocally here). */
        const knownDeleted = (key, id) => (retiredAddresses[key] || []).includes(id);
        contributorsFormEl._keptMazes = chosenMazes.filter(id => !workingRooms.some(r => r.id === id) && !knownDeleted("rooms", id));
        contributorsFormEl._keptEvents = chosenEvents.filter(id => !workingEvents.some(e => e.id === id) && !knownDeleted("events", id));

        const typesHtml = CONTRIBUTION_TYPES.map(type => `
            <label class="admin-checkbox-option">
                <input type="checkbox" name="types" value="${type}" ${existingTypes.includes(type) ? "checked" : ""}>
                <span>${type}</span>
            </label>
        `).join("");

        const mazes = workingRooms.slice().sort((a, b) => compareNames(a.name, b.name));
        const events = workingEvents.slice()
            .sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));

        contributorsFormEl.innerHTML = `
            <h3 class="admin-form-title">${isEdit ? "Edit Contributor" : "Add a New Contributor"}</h3>
            ${fieldRow("Username (Habbo)", `<input type="text" name="username" value="${escapeHtml(contributor.username || "")}" required autocomplete="off">`)}
            <!-- Divs, not labels. A <label> wrapping a group of checkboxes
                 belongs to the FIRST one, so clicking the heading "Mazes
                 contributed to" would tick whichever maze happened to sort
                 first. Each checkbox already carries its own label. -->
            <div class="admin-field">
                <span>Mazes contributed to</span>
                ${recordPickerHtml("mazes", mazes, chosenMazes, r => r.name || r.id)}
            </div>
            <div class="admin-field">
                <span>Events contributed to</span>
                ${recordPickerHtml("events", events, chosenEvents, e => e.title || e.id)}
            </div>
            ${contributorsFormEl._keptMazes.length || contributorsFormEl._keptEvents.length
                ? `<p class="admin-field-note">${archiveLoadedOk ? "This page's copy of the archive is older than" : "The archive didn't load, so"} ${contributorsFormEl._keptMazes.length + contributorsFormEl._keptEvents.length} earlier credit(s)${archiveLoadedOk ? ", so they" : ""} can't be shown here. They are kept as they are when you save.</p>`
                : ""}
            ${fieldRow("Other contributions", `<input type="number" name="extra" min="0" step="1" value="${escapeHtml(contributor.extra != null ? contributor.extra : legacyExtra(contributor))}">`)}
            <p class="admin-field-note">Anything not tied to a maze or an event — site work, research, and so on. Added to the ticks above.</p>
            <p class="admin-field-note admin-contributor-total" id="contributor-total"></p>
            <div class="admin-field">
                <span>Contribution type(s)</span>
                <div class="admin-checkbox-group">${typesHtml}</div>
            </div>
            <p class="admin-form-error" style="display:none;"></p>
            <div class="admin-form-actions">
                <button type="submit" class="admin-action-pill admin-pill-solid">Save</button>
                <button type="button" class="admin-action-pill admin-cancel-btn">Cancel</button>
            </div>
        `;
        contributorsFormEl.dataset.id = isEdit ? contributor.id : "";
        /* The version this form started from, sent back with the save so
           the server can refuse it if the row has moved on since — as the
           maze form does (see openForm). Accepting a Missing Pieces lead
           with "credit" writes to these rows too, and used to be saved
           straight over by a form opened before it. */
        contributorsFormEl._baseUpdatedAt = contributor.updatedAt || "";

        paintContributorTotal();

        openContributorsForm();
        // What it opened with, for the unsaved-changes question — see
        // isContributorFormDirty.
        contributorsFormEl._openSnapshot = formSnapshot(contributorsFormEl);
    }

    /* Unsaved ticks in the contributor form (30 Sept 2026). Cancel, Edit on
       another row, logging out and closing the tab all threw them away
       without a word; the maze form has asked since it was written. The
       same snapshot is compared (formSnapshot), taken once the form is
       drawn. */
    function isContributorFormDirty() {
        if (!contributorsFormEl.classList.contains("is-open")) return false;
        if (contributorsFormEl._openSnapshot == null) return false;
        return formSnapshot(contributorsFormEl) !== contributorsFormEl._openSnapshot;
    }

    // Resolves true when the open form may go: nothing changed, or Yes.
    async function mayDropContributorForm() {
        if (!isContributorFormDirty()) return true;
        return showConfirmDialog("Discard your unsaved changes to this contributor? Anything you have added or edited since opening it will be lost.", { danger: true });
    }

    async function requestOpenContributorForm(editId) {
        if (!(await mayDropContributorForm())) return;
        openContributorForm(editId);
    }

    async function requestCloseContributorsForm() {
        if (!(await mayDropContributorForm())) return;
        closeContributorsForm();
    }

    /* The total, kept live as the boxes are ticked, so the number the
       console will show is visible while the picking is being done rather
       than only after saving.

       Wired ONCE, here, rather than inside openContributorForm: that added
       another pair of listeners to the same form element every time it was
       opened, so after a dozen edits each tick repainted the total a dozen
       times over. */
    function paintContributorTotal() {
        const totalEl = contributorsFormEl.querySelector("#contributor-total");
        if (!totalEl) return;
        const counts = contributorCounts(new FormData(contributorsFormEl));
        totalEl.textContent =
            `Counts as ${counts.count} contribution${counts.count === 1 ? "" : "s"}` +
            ` (${counts.mazes.length} maze${counts.mazes.length === 1 ? "" : "s"},` +
            ` ${counts.events.length} event${counts.events.length === 1 ? "" : "s"},` +
            ` ${counts.extra} other).`;
    }
    contributorsFormEl.addEventListener("change", paintContributorTotal);
    contributorsFormEl.addEventListener("input", paintContributorTotal);

    /* A contributor saved before the pickers existed has a hand-typed count
       and nothing to attribute it to. That number is real work someone did,
       so it becomes their "other" total rather than being thrown away — and
       once mazes are ticked for them, the admin can bring it down by hand. */
    function legacyExtra(contributor) {
        if (!contributor || contributor.count == null) return 0;
        return contributor.count;
    }

    // The three numbers the form produces, in one place so the live total
    // and the save can never disagree about the arithmetic.
    function contributorCounts(formData) {
        // Plus any credits the pickers could not show — see _keptMazes.
        const mazes = formData.getAll("mazes").concat(contributorsFormEl._keptMazes || []);
        const events = formData.getAll("events").concat(contributorsFormEl._keptEvents || []);
        const extra = Math.max(0, parseInt(formData.get("extra"), 10) || 0);
        return { mazes, events, extra, count: mazes.length + events.length + extra };
    }

    function openContributorsForm() {
        contributorsFormEl.classList.add("is-open");
        contributorsAddBtn.style.display = "none";
        contributorsFormEl.querySelector(".admin-cancel-btn").addEventListener("click", requestCloseContributorsForm);
        contributorsFormEl.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }

    function closeContributorsForm() {
        contributorsFormEl._openSnapshot = null;
        contributorsFormEl.classList.remove("is-open");
        contributorsFormEl.innerHTML = "";
        contributorsFormEl._keptMazes = [];
        contributorsFormEl._keptEvents = [];
        contributorsAddBtn.style.display = "inline-block";
    }

    contributorsFormEl.addEventListener("submit", async e => {
        e.preventDefault();
        const formData = new FormData(contributorsFormEl);
        const username = (formData.get("username") || "").trim();
        // count is derived, never typed — see contributorCounts.
        const { mazes, events, extra, count } = contributorCounts(formData);
        const types = formData.getAll("types");
        const errorEl = contributorsFormEl.querySelector(".admin-form-error");
        const submitBtn = contributorsFormEl.querySelector("button[type=submit]");

        if (!username) {
            errorEl.textContent = "A username is required.";
            errorEl.style.display = "block";
            return;
        }

        submitBtn.disabled = true;
        submitBtn.textContent = "Saving…";
        try {
            const id = contributorsFormEl.dataset.id;
            const record = { username, count, types, mazes, events, extra };
            const sent = formSnapshot(contributorsFormEl);
            let saved;
            if (id) {
                saved = await Api.updateContributor(adminToken, { id, ...record, _baseUpdatedAt: contributorsFormEl._baseUpdatedAt || "" });
            } else {
                saved = await Api.createContributor(adminToken, record);
            }
            /* Ticked or typed on while it was out: kept open, still to save (24
               Dec 2026, the bug scan). One opened since is left alone. */
            if (submitBtn.isConnected && saved && saved.id && formSnapshot(contributorsFormEl) !== sent) {
                contributorsFormEl.dataset.id = saved.id;
                contributorsFormEl._baseUpdatedAt = saved.updatedAt || "";
                contributorsFormEl._openSnapshot = sent;
                submitBtn.disabled = false;
                submitBtn.textContent = "Save";
                errorEl.textContent = "Saved, but not what you changed since. Press Save again for that.";
                errorEl.style.display = "block";
            } else if (submitBtn.isConnected) closeContributorsForm();
            await loadContributors();
        } catch (err) {
            submitBtn.disabled = false;
            submitBtn.textContent = "Save";
            if (err.status === 401) { lockOut(); return; }
            /* A name already taken (30 Sept 2026): contributors.js refuses
               a username that matches another contributor's, ignoring case
               and spaces at the ends, with its own 409. That is not the
               stale-row 409 below, so its own words are shown instead. */
            if (err.status === 409 && err.data && err.data.duplicate) {
                errorEl.textContent = err.message || "There is already a contributor called that.";
                errorEl.style.display = "block";
                return;
            }
            if (err.status === 409) {
                /* The list is re-read so the next Edit starts from the row
                   as it now is — otherwise it would open the same stale
                   copy and be refused again. The form stays open, so
                   nothing ticked here is lost before it has been seen. */
                errorEl.textContent = "Someone else changed this contributor since you opened it (a credited Missing Pieces lead does this too). Your ticks are still here: note anything you need, then Cancel and Edit again to see the current version.";
                errorEl.style.display = "block";
                await loadContributors();
                return;
            }
            errorEl.textContent = err.message || "Something went wrong saving this.";
            errorEl.style.display = "block";
        }
    });

    async function deleteContributor(id) {
        // Named, so the Yes is to someone in particular (30 Sept 2026).
        const who = workingContributors.find(c => c.id === id);
        const name = who && who.username ? `<strong>${escapeHtml(who.username)}</strong>` : "this contributor";
        if (!await showConfirmDialog(`Delete ${name} from the contributors?`, { danger: true })) return;
        try {
            await Api.deleteContributor(adminToken, id);
            await loadContributors();
        } catch (err) {
            if (err.status === 401) { lockOut(); return; }
            await sayProblem(err.message || "Couldn't delete that — try again.");
        }
    }

    contributorsAddBtn.addEventListener("click", () => requestOpenContributorForm());

    /* js/admin-dead-ends.js announces a lead review that credited somebody,
       so the list here is re-read at once rather than at the next visit to
       the Console panel. Not while the form is open — see showPanel. */
    document.addEventListener("mazerats:contributors-changed", () => {
        if (adminToken && !contributorsFormEl.classList.contains("is-open")) loadContributors();
    });

    // ---------- console: contact messages ----------

    /* Read each time the tab is opened, at most once a minute, and by its
       Refresh: read once per sign-in, a message sent to a Warren left open
       could be missed. No timer, so nothing is read while nobody is looking. */
    const contactMessagesUpdatedEl = document.getElementById("contact-messages-updated");
    const contactMessagesRefreshBtn = document.getElementById("contact-messages-refresh");
    const MESSAGES_RE_READ_MS = 60 * 1000;
    let contactMessagesReadAt = 0;
    async function loadContactMessages() {
        const gen = accountGen;
        const used = adminToken;   // see lockOutFor
        const had = contactMessagesReadAt > 0;
        try {
            const messages = await Api.getContactMessages(used);
            if (!sameAccount(gen)) return;
            workingContactMessages = messages;
            contactMessagesFailed = "";
            contactMessagesReadAt = Date.now();
            if (contactMessagesUpdatedEl) contactMessagesUpdatedEl.textContent = `Read ${new Date(contactMessagesReadAt).toLocaleTimeString("en-GB", { timeZone: "UTC", hour: "2-digit", minute: "2-digit", hour12: false })} UTC`;
        } catch (err) {
            if (!sameAccount(gen)) return;
            if (err.status === 401) { lockOutFor(used); return; }
            // A re-read that fails leaves the messages already here on screen.
            if (had) {
                if (contactMessagesUpdatedEl) contactMessagesUpdatedEl.textContent = "Couldn't read them just now. This is the last copy.";
                return;
            }
            contactMessagesFailed = err.message || "Couldn't load the messages.";
        }
        const top = contactMessagesListEl.scrollTop;
        renderContactMessagesList();
        contactMessagesListEl.scrollTop = top;
    }
    if (contactMessagesRefreshBtn) contactMessagesRefreshBtn.addEventListener("click", async () => {
        if (contactMessagesRefreshBtn.disabled) return;
        contactMessagesRefreshBtn.disabled = true;
        try { await loadContactMessages(); } finally { contactMessagesRefreshBtn.disabled = false; }
    });

    /* Kept as state rather than written once, because loadBans redraws this
       list too (for the Ban/Unban buttons) and would otherwise paint "No
       messages yet." straight over the failure a moment after it appeared. */
    let contactMessagesFailed = "";
    const CONTACT_SHOWN = 500;   // contact.js's limit

    function renderContactMessagesList() {
        if (contactMessagesFailed) {
            showLoadFailure(contactMessagesListEl, contactMessagesFailed);
            return;
        }
        contactMessagesListEl.innerHTML = "";
        if (!workingContactMessages.length) {
            const empty = document.createElement("p");
            empty.className = "admin-empty";
            empty.textContent = "No messages yet.";
            contactMessagesListEl.appendChild(empty);
            return;
        }
        workingContactMessages.forEach(msg => {
            const row = document.createElement("div");
            row.className = "chrome-list-row admin-row";

            const info = document.createElement("div");
            info.className = "row-info";

            const heading = document.createElement("h3");
            // Built with real DOM nodes rather than innerHTML — unlike
            // contributors (admin-entered), this text comes straight from
            // anonymous public visitors, so it can't be trusted not to
            // contain markup.
            heading.appendChild(document.createTextNode(msg.username || "Anonymous"));
            const when = document.createElement("span");
            when.className = "admin-contributor-count";
            /* UTC with the label, local time on hover, as Activity does
               (1 Oct 2026). It was the reader's own zone with no label. */
            when.textContent = ` - ${formatWhen(msg.createdAt)}`;
            when.title = formatWhenLocal(msg.createdAt);
            heading.appendChild(when);
            if (msg.discord) {
                const discordTag = document.createElement("span");
                discordTag.className = "admin-contributor-count";
                discordTag.textContent = ` · Discord: ${msg.discord}`;
                heading.appendChild(discordTag);
            }
            /* The account the message was SENT from, when the sender was
               signed in — the unique Discord handle, which the server
               checked. msg.discord above is only what they typed, and can
               be anybody's name. */
            if (msg.from && msg.from.username) {
                const fromTag = document.createElement("span");
                fromTag.className = "admin-contributor-count";
                fromTag.textContent = ` · signed in as @${msg.from.username}`;
                heading.appendChild(fromTag);
            }

            const body = document.createElement("p");
            body.className = "row-creator";
            body.textContent = msg.message;

            info.appendChild(heading);
            info.appendChild(body);

            const actions = document.createElement("div");
            actions.className = "admin-row-actions";
            actions.innerHTML = '<button type="button" class="btn admin-delete-btn">Delete</button>';
            actions.querySelector(".admin-delete-btn").addEventListener("click", () => oneDeleteAtATime("message:" + msg.id, () => deleteContactMessage(msg.id)));

            // Ban/unban the address this message came from. Messages
            // predating IP logging (and any submitted while Netlify did not
            // supply the header — see clientIp in contact.js) have no address
            // to act on, so they get no button rather than a dead one.
            if (msg.ip) {
                const banned = isBanned(msg.ip);
                const banBtn = document.createElement("button");
                banBtn.type = "button";
                banBtn.className = "btn admin-ban-btn";
                banBtn.textContent = banned ? "Unban IP" : "Ban IP";
                banBtn.title = msg.ip;
                banBtn.addEventListener("click", () => (banned ? unbanIp(msg.ip) : banIp(msg.ip)));
                actions.insertBefore(banBtn, actions.firstChild);
            }

            row.appendChild(info);
            row.appendChild(actions);
            contactMessagesListEl.appendChild(row);
        });
        /* The cap said (14 Nov 2026, the bug scan): contact.js sends the newest CONTACT_SHOWN only, so an older message couldn't be seen
           at all, with nothing to say there was one. */
        if (workingContactMessages.length >= CONTACT_SHOWN) {
            const capped = document.createElement("p");
            capped.className = "admin-empty";
            capped.textContent = `These are the newest ${CONTACT_SHOWN}. Older messages are kept but not shown; delete some of these to see them.`;
            contactMessagesListEl.appendChild(capped);
        }
    }

    async function deleteContactMessage(id) {
        if (!await showConfirmDialog("Delete this message?", { danger: true })) return;
        try {
            await Api.deleteContactMessage(adminToken, id);
            await loadContactMessages();
        } catch (err) {
            if (err.status === 401) { lockOut(); return; }
            await sayProblem(err.message || "Couldn't delete that — try again.");
        }
    }

    // ---------- landing page state ----------

    // Mirrors the Dev Mode pill in home.html's own pre-load gate (shown
    // there while a logged-in admin roams during Coming Soon/Maintenance)
    // — same pill here in the admin header, plus a link back to home.html
    // so getting to the gated public site is one click either
    // direction. Idempotent (clears any pill it previously added first) so
    // it can just be re-called on every state check/change instead of
    // needing to track whether it's already showing.
    /* In the workshop (25 Oct 2026) the pill sits beside "Live site" in the
       top bar, and the brand itself is the link home. */
    function renderDevModeLink(landingState) {
        const live = document.querySelector("#wr-app .wr-live");
        if (!live) return;
        document.querySelectorAll("#wr-app .wr-devmode").forEach(el => el.remove());
        if (landingState === "enter") return;

        const pill = document.createElement("span");
        pill.className = "wr-live wr-devmode";
        pill.textContent = "Dev Mode";
        pill.title = landingState === "maintenance"
            ? "The site is in Maintenance: visitors see the maintenance page, and signed-in admins see everything."
            : "The site is Coming Soon: visitors see the countdown, and signed-in admins see everything.";
        live.after(pill);
    }

    /* ---------- the launch countdown's date ----------

       <input type="datetime-local"> has no timezone. Its value is a bare
       wall-clock string, read and written in whatever the browser's local
       zone is, and the stored setting is an ISO instant in UTC (see
       cleanLaunchAt in netlify/functions/settings.js). These two do the
       conversion explicitly rather than letting Date() guess, because
       letting it guess is how a launch ends up an hour out in March.

       toUtcFields formats the UTC parts by hand for the same reason:
       toISOString().slice(0, 16) would be correct today and is the kind of
       line that gets "tidied up" into toLocaleString later. */
    function isoToLocalField(iso) {
        if (!iso) return "";
        const d = new Date(iso);
        if (isNaN(d.getTime())) return "";
        const pad = n => String(n).padStart(2, "0");
        return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}` +
               `T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
    }

    // The field holds UTC (the label says so), so the string is read back as
    // UTC rather than through the local-time parse a bare Date() would do.
    function localFieldToIso(value) {
        const raw = String(value || "").trim();
        if (!raw) return "";
        const d = new Date(raw + ":00Z");
        return isNaN(d.getTime()) ? null : d.toISOString();
    }

    function showLaunchAtStatus(text) {
        if (!launchAtStatus) return;
        launchAtStatus.textContent = text;
        launchAtStatus.style.display = text ? "block" : "none";
    }

    /* Whether the two launch fields hold what is actually stored.

       They are filled by loadLandingState. If that read failed, or came from
       the outage stand-in, they were left EMPTY — and an empty field saved
       is a clear. So pressing Save on a panel whose settings had not loaded
       switched the site's countdown off without anybody having asked for
       that. Until a real read has filled them, neither can be saved. */
    let launchFieldsLoaded = false;
    const LAUNCH_NOT_LOADED = "The current settings didn't load, so this can't be saved safely — reload the page first.";

    /* The saved moment in both zones. The field is UTC and says so, but the
       person reading the confirmation lives in one zone and thinks in it, and
       "08:00 UTC" read as local time is how a launch is announced for the
       wrong hour. */
    function bothZones(iso) {
        const d = new Date(iso);
        const utc = d.toUTCString().replace(" GMT", " UTC");
        const local = d.toLocaleString(undefined, {
            weekday: "short", day: "numeric", month: "short", year: "numeric",
            hour: "2-digit", minute: "2-digit", timeZoneName: "short"
        });
        return utc + " (" + local + " your time)";
    }

    /* clearing: the Clear button, which asks first. Save with the field
       empty is NOT a clear any more — it used to be, silently, which made
       an accidental Save on a blank field the same as deciding there was no
       launch date. */
    /* The launch date is where the boards start, not only the countdown's
       target (1 Oct 2026). daily-scores (launchCut), guess-scores,
       player-profile, players-admin and — with no ffLaunchAt — ff-scores
       all cut there. So once it has passed, Clear puts every pre-launch
       test and practice score back onto the boards, and a move shifts
       where they start; both now say so and ask. A date still ahead is
       moved without a question, as before: nothing counts from it yet.
       currentLaunchAt is what is STORED, kept by loadLandingState,
       relightSwitches and a save here — not what the field holds. */
    let currentLaunchAt = "";
    async function saveLaunchAt(value, clearing) {
        if (!launchFieldsLoaded) { showLaunchAtStatus(LAUNCH_NOT_LOADED); return; }
        if (!clearing && !String(value || "").trim()) {
            showLaunchAtStatus("Pick a date and time first. To remove the launch date, use Clear.");
            return;
        }
        const iso = clearing ? "" : localFieldToIso(value);
        if (iso === null) { showLaunchAtStatus("That is not a date I can read."); return; }
        const storedAt = currentLaunchAt ? Date.parse(currentLaunchAt) : NaN;
        const storedPassed = !isNaN(storedAt) && storedAt <= Date.now();
        /* Clear says what it does to the boards whether or not the date has
           passed (1 Oct 2026, final scan). With no launchAt there is no cut
           at all — launchCut returns null — so clearing a date still AHEAD
           puts the test runs already in the collections onto the boards
           just the same, from the moment the site opens, and ends launch-day
           practice (practiceOf in daily-scores.js). Only the gentle
           wording was shown for that case. */
        if (clearing) {
            const question = "Clear the launch date? The landing page goes back to just saying Coming Soon, and the boards stop cutting at launch, so every test and practice score from before it comes back onto them.";
            if (!await showConfirmDialog(question, { danger: true })) return;
        } else if (storedPassed && Date.parse(iso) !== storedAt) {
            if (!await showConfirmDialog("The launch date (" + escapeHtml(bothZones(currentLaunchAt)) +
                ") has already passed, and every leaderboard counts from it. Move it to " + escapeHtml(bothZones(iso)) +
                "? The boards count from the new moment, so scores between the two drop off them or come back onto them.", { danger: true })) return;
        } else if (!isNaN(storedAt) && !storedPassed && Date.parse(iso) <= Date.now()) {
            /* A date still ahead moved to a moment already gone (1 Oct 2026,
               final fixes) starts the boards counting straight away, from
               that past moment — so it asks, like the two above. */
            if (!await showConfirmDialog("The launch date (" + escapeHtml(bothZones(currentLaunchAt)) +
                ") is still ahead. " + escapeHtml(bothZones(iso)) +
                " has already passed, so the boards will count from it straight away: every score since then goes onto them. Save it?", { danger: true })) return;
        } else if (isNaN(storedAt) && Date.parse(iso) <= Date.now()) {
            /* A FIRST launch date already gone (5 Oct 2026, the bug scan):
               it starts the cut at once, so every score before that moment
               drops off the boards — the same effect the questions above ask
               about, set without one. */
            if (!await showConfirmDialog(escapeHtml(bothZones(iso)) +
                " has already passed. The boards will count from it straight away, and every score from before it drops off them. Save it?", { danger: true })) return;
        }
        const controls = [launchAtInput, launchAtSave, launchAtClear].filter(Boolean);
        controls.forEach(c => c.disabled = true);
        showLaunchAtStatus("");
        switchSaves++;   // see relightSwitches
        try {
            await Api.updateSiteSettings(adminToken, { launchAt: iso });
            switchSaves++;   // a read that began while this was out holds the date it replaced (26 Dec 2026, the bug scan; so in every switch below)
            launchAtInput.value = isoToLocalField(iso);
            currentLaunchAt = iso;
            /* A moment already gone has no countdown to it (1 Oct 2026):
               this said "Counting down to …" for a past date, when what the
               save actually did was move where the boards start. */
            showLaunchAtStatus(!iso
                ? "No launch date — the gate just says Coming Soon, and the boards don't cut at launch."
                : Date.parse(iso) <= Date.now()
                    ? "Saved: " + bothZones(iso) + ". That moment has passed, so there's no countdown. The boards count from it."
                    : "Counting down to " + bothZones(iso) + ". The boards will count from then.");
            sayLandingMismatch();
        } catch (err) {
            if (err.status === 401) { lockOut(); return; }
            showLaunchAtStatus(err.message || "Couldn't save the launch date.");
        } finally {
            controls.forEach(c => c.disabled = false);
        }
    }

    if (launchAtSave) launchAtSave.addEventListener("click", () => saveLaunchAt(launchAtInput.value, false));
    // The field is emptied by saveLaunchAt once the clear has saved, not
    // before: blanked up front, a refused clear (a viewer's 403, a dropped
    // connection) left the field reading "no launch date" while the stored
    // one was still counting down.
    if (launchAtClear) launchAtClear.addEventListener("click", () => saveLaunchAt("", true));

    /* ---------- Fallin' Furni's own launch date ----------

       The same field, the same UTC conversion and the same save-then-show
       order as the site countdown above, writing settings.ffLaunchAt. Kept
       as its own function rather than a flag on saveLaunchAt because the
       two say different things once saved: this one does not open anything,
       and the status line says so, since "Fallin' Furni launches at 08:00"
       is exactly the sentence that gets read as "it will open itself". */
    function showFfLaunchAtStatus(text) {
        if (!ffLaunchAtStatus) return;
        ffLaunchAtStatus.textContent = text;
        ffLaunchAtStatus.style.display = text ? "block" : "none";
    }

    // Same rules as saveLaunchAt: no saving fields that never loaded, an
    // empty Save is an error, and Clear asks.
    async function saveFfLaunchAt(value, clearing) {
        if (!launchFieldsLoaded) { showFfLaunchAtStatus(LAUNCH_NOT_LOADED); return; }
        if (!clearing && !String(value || "").trim()) {
            showFfLaunchAtStatus("Pick a date and time first. To remove the launch date, use Clear.");
            return;
        }
        const iso = clearing ? "" : localFieldToIso(value);
        if (iso === null) { showFfLaunchAtStatus("That is not a date I can read."); return; }
        if (clearing && !await showConfirmDialog("Clear Fallin' Furni's launch date? There is then no Launch Week, and its boards count from the site's launch.")) return;
        /* Once it has passed, a move asks (26 Dec 2026, the owner's), as the
           site's own launch date does: the boards already count from it. What
           moves is in ff-scores.js (sinceLaunch and launchWeek). */
        const storedAt = currentFfLaunchAt ? Date.parse(currentFfLaunchAt) : NaN, movedTo = Date.parse(iso);
        if (!clearing && storedAt <= Date.now() && movedTo !== storedAt) {
            if (!await showConfirmDialog("Fallin' Furni's launch date (" + escapeHtml(bothZones(currentFfLaunchAt)) +
                ") has already passed, and its boards count from it. Move it to " + escapeHtml(bothZones(iso)) + "? " +
                (movedTo > storedAt ? "Every score from before the new date drops off the boards." : "Scores from between the two dates come back onto the leaderboard.") +
                " Launch Week moves with it, and if it then starts on another day, its board starts empty.", { danger: true })) return;
        }
        const controls = [ffLaunchAtInput, ffLaunchAtSave, ffLaunchAtClear].filter(Boolean);
        controls.forEach(c => c.disabled = true);
        showFfLaunchAtStatus("");
        switchSaves++;   // see relightSwitches
        try {
            await Api.updateSiteSettings(adminToken, { ffLaunchAt: iso });
            switchSaves++;
            ffLaunchAtInput.value = isoToLocalField(iso);
            currentFfLaunchAt = iso;
            showFfLaunchAtStatus(iso
                ? "Boards count and Launch Week starts from " + bothZones(iso) +
                  ". The game still opens only when its switch is on Live."
                : "No date — no Launch Week, and the boards count from the site's launch.");
            sayFfMismatch();
        } catch (err) {
            if (err.status === 401) { lockOut(); return; }
            showFfLaunchAtStatus(err.message || "Couldn't save the Fallin' Furni launch date.");
        } finally {
            controls.forEach(c => c.disabled = false);
        }
    }

    if (ffLaunchAtSave) ffLaunchAtSave.addEventListener("click", () => saveFfLaunchAt(ffLaunchAtInput.value, false));
    // Emptied by saveFfLaunchAt once the clear has saved, not before — the
    // same reason as the site countdown's Clear above.
    if (ffLaunchAtClear) ffLaunchAtClear.addEventListener("click", () => saveFfLaunchAt("", true));

    /* The Fallin' Furni switch and its launch date, checked against each
       other.

       They are separate on purpose — the date does not open the game (see
       the note in warren.html) — which means they can disagree, and each
       disagreement is a mistake that looks fine from either control alone:
       Live with the launch still ahead lets people play before the boards
       count, so the first days' runs vanish from them; closed with the
       launch passed means Launch Week is running on a game nobody can
       reach. Said under the switch whenever either changes, and on load. */
    let currentFfState = "";
    let currentFfLaunchAt = "";

    /* The two launch boxes against what is stored (26 Dec 2026, the bug scan).
       A date changed by another admin is put in a box nobody has touched: it
       went on showing the old one, for the next Save to put back. One typed
       and not saved is asked about before leaving, as the other settings are. */
    function refillLaunch(input, was, now) {
        if (input && input !== document.activeElement && input.value === isoToLocalField(was)) input.value = isoToLocalField(now);
    }
    function launchDirty() {
        return launchFieldsLoaded && [[launchAtInput, currentLaunchAt], [ffLaunchAtInput, currentFfLaunchAt]]
            .some(([input, at]) => !!input && input.value !== isoToLocalField(at));
    }
    function resetLaunchFields() {
        if (!launchFieldsLoaded) return;
        if (launchAtInput) launchAtInput.value = isoToLocalField(currentLaunchAt);
        if (ffLaunchAtInput) ffLaunchAtInput.value = isoToLocalField(currentFfLaunchAt);
    }

    /* Written to #ff-state-warning, not to the switch's status line. The two
       shared #ff-state-status, so a failed save's error was blanked by the
       next recompute and the warning vanished whenever a save cleared the
       line for its own answer. */
    function sayFfMismatch() {
        if (!ffMismatchEl || !currentFfState) return;
        const at = currentFfLaunchAt ? new Date(currentFfLaunchAt).getTime() : NaN;
        let warning = "";
        if (!isNaN(at)) {
            if (currentFfState === "live" && at > Date.now()) {
                warning = "Heads up: Fallin' Furni is Live, but its launch date is still ahead (" +
                    bothZones(currentFfLaunchAt) + "). Players can play now, and their runs won't count on the boards until then.";
            } else if (currentFfState !== "live" && at <= Date.now()) {
                warning = "Heads up: Fallin' Furni's launch date has passed, but its switch isn't on Live — Launch Week is running on a game players can't open.";
            }
        }
        ffMismatchEl.textContent = warning;
        ffMismatchEl.style.display = warning ? "block" : "none";
    }

    /* The site's switch against its launch date (1 Oct 2026), the same idea
       as sayFfMismatch. The boards follow launchAt, not the switch, so:
       Live with the date still ahead lets everyone in while every game they
       play is practice and never reaches a board; Coming Soon with the date
       passed leaves the landing page on a plain Coming Soon — its countdown
       goes at zero now (countdownGone in js/welcome.js; this said "any
       moment", which it no longer does) — and nothing in this panel saying
       the switch is the thing still to do. Maintenance is not warned about: after launch it is the normal
       way to close for a while, and the gate shows no countdown in it (see
       showCountdownFor in js/welcome.js). Kept in step by loadLandingState,
       relightSwitches, both saves, and the tab and minute timer below. */
    let currentLandingState = "";
    function sayLandingMismatch() {
        if (!landingMismatchEl) return;
        const at = currentLaunchAt ? Date.parse(currentLaunchAt) : NaN;
        let warning = "";
        if (currentLandingState && !isNaN(at)) {
            if (currentLandingState === "enter" && at > Date.now()) {
                warning = "Heads up: the site is Live, but its launch date is still ahead (" +
                    bothZones(currentLaunchAt) + "). Games played before then are practice and won't reach the boards.";
            } else if (currentLandingState === "coming-soon" && at <= Date.now()) {
                warning = "Heads up: the launch date has passed, but the site is still closed. Visitors see Coming Soon, with no countdown, until you press Live.";
            }
        }
        landingMismatchEl.textContent = warning;
        landingMismatchEl.style.display = warning ? "block" : "none";
    }
    if (landingMismatchEl) {
        // The Controls section that holds it (25 Oct 2026: a section of its
        // own in the redesign, where it was a drop-down tab).
        const landingWarningTab = landingMismatchEl.closest(".admin-tab, .admin-panel");
        if (landingWarningTab) {
            ["mouseenter", "focusin", "click"].forEach(type =>
                landingWarningTab.addEventListener(type, sayLandingMismatch));
        }
        /* "On screen" is the Controls section showing (26 Oct 2026). The
           drop-down it replaced was only open under the pointer, so asking
           for :hover was the same question; a section stays open with the
           pointer anywhere, and a warning not yet up has no box of its own
           to measure — so the launch passing while the pointer sat on the
           rail went unsaid until the section was pointed at again. */
        setInterval(() => {
            if (landingMismatchEl.getClientRects().length || (landingWarningTab && (landingWarningTab.getClientRects().length || landingWarningTab.matches(".is-open, :hover, :focus-within")))) {
                sayLandingMismatch();
            }
        }, 60000);
    }

    /* The warning depends on the clock as well as on the two settings: a
       panel left open across the launch moment went on saying "still ahead"
       about a date that had passed, because it was only worked out on load
       and on a save. So it is worked out again whenever the tab holding it
       is shown (hover, focus or a tap — see the Nav and Control tabs near
       the top), and once a minute while it is on screen. A hidden panel is
       skipped; showing it recomputes anyway. */
    if (ffMismatchEl) {
        const ffWarningTab = ffMismatchEl.closest(".admin-tab, .admin-panel");
        if (ffWarningTab) {
            ["mouseenter", "focusin", "click"].forEach(type =>
                ffWarningTab.addEventListener(type, sayFfMismatch));
        }
        // The section showing counts as on screen — see the landing warning's timer above.
        setInterval(() => {
            if (ffMismatchEl.getClientRects().length || (ffWarningTab && (ffWarningTab.getClientRects().length || ffWarningTab.matches(".is-open, :hover, :focus-within")))) {
                sayFfMismatch();
            }
        }, 60000);
    }

    /* The switches are lit from a read PAST the edge (30 Sept 2026).
       Api.getSiteSettings goes through the plain /settings address, which
       the CDN holds for twenty seconds (GATE_CDN_CACHE in _cache.js), so a
       reload straight after throwing a switch could light the state it had
       just left. This asks the way js/welcome.js's poll does — a ?fresh=
       the function ignores and the CDN keys on, and cache: "no-store" for
       the browser's own copy — with the time to the millisecond rather
       than a ten-second bucket: there are only ever a few admins, and a
       ten-second-old answer is the very thing being avoided. A read that
       fails falls back to getSiteSettings, stand-in and all, as before. */
    /* Bounded (30 Sept 2026): a bare fetch has no time limit of its own,
       and one that hung (a cold function stuck behind a slow database)
       left the switches unlit and the launch fields unsavable with nothing
       said, where Api's own reads give up and fall back. Aborted, it falls
       back to getSiteSettings below like any other failure. */
    const FRESH_SETTINGS_TIMEOUT_MS = 8000;
    /* One read for every card that wants the settings (2 Nov 2026). This
       page asked three times on sign-in: here, and js/admin-skin.js and
       js/admin-menu.js with raw fetches of their own, all at once. Now a
       read still on its way is shared, and the two cards (window.
       AdminFreshSettings) also take one finished up to maxAgeMs ago: they
       read once, when the Controls are first opened, so half a minute old
       is still far fresher than the page-load read they used to keep.
       Resolves to the answer's text, parsed by each caller, so no caller
       can change another's copy; rejects on a failed or refused read. */
    /* A read still out is shared only if it set off in the last two
       seconds (plus maxAgeMs): one sent before a switch was thrown must not
       answer for after it. */
    let settingsRead = null;
    let settingsReadAt = 0;      // when it settled; 0 while it is out
    let settingsReadSent = 0;
    let settingsReadToken = "";  // the token it was asked with: another account's (or none) is not shared
    function sharedSettingsText(maxAgeMs) {
        const age = maxAgeMs || 0;
        if (settingsRead && settingsReadToken === (adminToken || "") && (settingsReadAt
            ? Date.now() - settingsReadAt <= age
            : Date.now() - settingsReadSent <= age + 2000)) return settingsRead;
        const controller = typeof AbortController === "function" ? new AbortController() : null;
        const timer = controller ? setTimeout(() => controller.abort(), FRESH_SETTINGS_TIMEOUT_MS) : null;
        settingsReadAt = 0;
        settingsReadSent = Date.now();
        /* With this account's token (30 Nov 2026, the bug scan): the public answer now
           carries only the custom spotlights showing now, and settings.js gives every
           one (off, not yet started, ended) only to a GET with a live account's
           x-admin-token, answered private and never kept by the edge. A token that is
           no good is simply the public answer, never a refusal. */
        const headers = adminToken ? { "x-admin-token": adminToken } : {};
        settingsReadToken = adminToken || "";
        const read = settingsRead = fetch(`/.netlify/functions/settings?fresh=${Date.now()}`,
            controller ? { cache: "no-store", headers, signal: controller.signal } : { cache: "no-store", headers })
            .then(res => {
                if (!res.ok) throw new Error("settings " + res.status);
                return res.text();
            })
            .finally(() => {
                if (timer) clearTimeout(timer);
                if (settingsRead === read) settingsReadAt = Date.now();
            });
        // A failure is not kept for anybody to share.
        read.catch(() => { if (settingsRead === read) settingsRead = null; });
        return read;
    }
    window.AdminFreshSettings = maxAgeMs => sharedSettingsText(maxAgeMs).then(text => JSON.parse(text));
    async function freshSiteSettings() {
        try {
            const body = JSON.parse(await sharedSettingsText(0));
            if (body && typeof body.landingState === "string" && body.landingState) {
                // What getSiteSettings would have done with a real answer.
                if (typeof Api.rememberLandingState === "function") Api.rememberLandingState(body.landingState);
                /* Only when it is a different theme (1 Oct 2026, final
                   scan). This read now also runs on opening Control
                   (relightSwitches), and applyTheme sets data-theme
                   even to the value it already has — which the Recolour
                   editor's observer (watchTheme) takes as a theme
                   change: a full stylesheet rescan and a redraw of the
                   editor under whoever was working in it, every time
                   the pointer crossed the Control tab. */
                const shown = document.documentElement.getAttribute("data-theme") || "classic";
                if (body.theme && body.theme !== shown && typeof Api.applyTheme === "function") Api.applyTheme(body.theme);
                return body;
            }
        } catch (e) { /* falls back below */ }
        /* The fallback is the page's public read, which carries only the spotlights
           showing now: never taken as the Warren's whole list (30 Nov 2026). */
        const s = await Api.getSiteSettings();
        return s && typeof s === "object" ? Object.assign({}, s, { spotlights: undefined }) : s;
    }

    const SETTINGS_UNREAD = "Couldn't read the current site settings — reload to see which mode is on.";
    let settingsTriedAt = 0;   // when loadLandingState last set off — see the Control tab
    async function loadLandingState() {
        /* switchSaves, as relightSwitches uses it (1 Oct 2026, final scan):
           this read can now also be set off by opening Control after a
           failed first read (see the Control tab below), and a switch
           pressed while it was out must not be relit by its older answer. */
        const saves = switchSaves;
        const customWrites = spotCustomWrites;
        settingsTriedAt = Date.now();
        try {
            // One read, every switch: they all live in the same settings document.
            const { landingState, fallinFurniState, fallinFurniBeta, puraPanicState, ratRaceState, hallwayState, hallwayXmas, oneMore, maintenanceNote, maintenanceMessage, theme, palette: livePalette, launchAt, ffLaunchAt, fromCache, spotlights } = await freshSiteSettings();
            /* The custom spotlights (29 Nov 2026; CUSTOM SPOTLIGHTS), from a
               real answer that set off after the last change made here. */
            if (!fromCache && customWrites === spotCustomWrites && !spotCustomBusy && Array.isArray(spotlights)) takeCustomSpots(spotlights);
            /* The stand-in getSiteSettings answers with during an outage
               (fromCache, see js/api.js) has a GUESSED landing state and no
               Fallin' Furni state or palette at all. Lighting buttons from it
               would show this admin a site state that may not be the real
               one — "Live" highlighted on a site that is actually closed —
               so nothing is lit and the reason is said instead. */
            if (fromCache) {
                launchFieldsLoaded = false;
                landingToggleStatus.textContent = SETTINGS_UNREAD;
                landingToggleStatus.style.display = "block";
                return;
            }
            const raced = saves !== switchSaves;
            // A launch-date save can only have raced this once the fields
            // were loaded (see saveLaunchAt), so unloaded ones are filled.
            if (!raced || !launchFieldsLoaded) {
                if (launchAtInput) launchAtInput.value = isoToLocalField(launchAt);
                if (ffLaunchAtInput) ffLaunchAtInput.value = isoToLocalField(ffLaunchAt);
                currentLaunchAt = launchAt || "";
                currentFfLaunchAt = ffLaunchAt || "";
            }
            // Only now do the two fields say what is stored — see
            // launchFieldsLoaded.
            launchFieldsLoaded = true;
            switchesReadAt = Date.now();
            // The failed first read's "Couldn't read…" line, now untrue.
            if (landingToggleStatus.textContent === SETTINGS_UNREAD) landingToggleStatus.style.display = "none";
            if (!raced) {
                landingToggleBtns.forEach(btn => btn.classList.toggle("active", btn.dataset.state === landingState));
                renderDevModeLink(landingState);
                currentLandingState = landingState || "";
                watchPresence();
                // Beta is said as coming-soon with a flag beside it (settings.js).
                const ff = fallinFurniBeta ? "beta" : fallinFurniState || "live";
                ffToggleBtns.forEach(btn => btn.classList.toggle("active", btn.dataset.ffState === ff));
                currentFfState = ff;
                lightPura(puraPanicState);
                lightRat(ratRaceState);
                lightHallway(hallwayState);
                lightHallwayXmas(hallwayXmas === true);
                fillOneMore(oneMore);
                lightMaintenanceNote(maintenanceNote);
                fillMaintenanceMessage(maintenanceMessage);
            }
            sayLandingMismatch();
            sayFfMismatch();
            // getSiteSettings has already applied the palette to this page —
            // this only lights the button that matches what is stored.
            // Whatever is stored, if a button offers it. This used to know
            // only purple, so with Pumpkin, Witching Hour or Crimson on the
            // site the panel lit Classic — the one palette that was not on.
            // Now one of two rows (28 Sept 2026): a live saved palette is
            // lit instead of its theme — see lightPaletteCard.
            siteTheme = offeredTheme(theme);
            sitePalette = livePalette || null;
            lightPaletteCard();
            // The saved palettes' row is read with the Controls (PANEL_LOADS, 2 Nov 2026).
        } catch (e) {
            // best-effort — the toggles just won't show anything highlighted.
            // The launch fields are empty, not loaded, so they stay unsavable.
            launchFieldsLoaded = false;
        }
    }

    /* After a switch save that failed WITHOUT an answer (30 Sept 2026) — a
       timeout, a dropped connection, a 5xx — the write may still have
       landed: a slow cold function answers after the page has given up. The
       buttons kept lighting the state it had left, so on launch morning a
       Live that had in fact gone through read as "still Soon" beside an
       error, and there was nothing to say which was true. The two switches
       are re-read and lit from what is stored. Only the switches: the
       launch-date fields may hold a date being typed, and are left alone.
       A read that fails, or gets the outage stand-in, lights nothing. */
    /* Also used when the Control tab is opened (1 Oct 2026): the switches
       were read once, at sign-in, so with two admins one could flip Live
       and the other's panel went on lighting Soon — and its Live confirm
       then offered to open a site that was already open. The stored dates
       are taken too, for the warnings and the launch date's questions, and
       written into a field only while it holds nothing unsaved (refillLaunch).

       switchSaves is bumped by every switch save, so a read that set off
       before one and lands after it cannot light the state it replaced. */
    let switchesReadAt = 0;
    let switchSaves = 0;
    async function relightSwitches() {
        const saves = switchSaves;
        const customWrites = spotCustomWrites;
        try {
            const s = await freshSiteSettings();
            if (!s || s.fromCache || typeof s.landingState !== "string") return;
            // The custom spotlights too (29 Nov 2026), as loadLandingState takes them.
            if (customWrites === spotCustomWrites && !spotCustomBusy && Array.isArray(s.spotlights)) takeCustomSpots(s.spotlights);
            if (saves !== switchSaves) return;
            switchesReadAt = Date.now();
            landingToggleBtns.forEach(btn => btn.classList.toggle("active", btn.dataset.state === s.landingState));
            renderDevModeLink(s.landingState);
            currentLandingState = s.landingState;
            watchPresence();
            if (launchFieldsLoaded) {
                refillLaunch(launchAtInput, currentLaunchAt, s.launchAt);
                currentLaunchAt = s.launchAt || "";
            }
            sayLandingMismatch();
            const ff = s.fallinFurniBeta ? "beta" : s.fallinFurniState || "live";
            ffToggleBtns.forEach(btn => btn.classList.toggle("active", btn.dataset.ffState === ff));
            currentFfState = ff;
            lightPura(s.puraPanicState);
            lightRat(s.ratRaceState);
            lightHallway(s.hallwayState);
            lightHallwayXmas(s.hallwayXmas === true);
            fillOneMore(s.oneMore);
            if (launchFieldsLoaded) {
                refillLaunch(ffLaunchAtInput, currentFfLaunchAt, s.ffLaunchAt);
                currentFfLaunchAt = s.ffLaunchAt || "";
            }
            sayFfMismatch();
            lightMaintenanceNote(s.maintenanceNote);
            fillMaintenanceMessage(s.maintenanceMessage);
        } catch (e) { /* the error already said is all there is to say */ }
    }
    const answerless = err => !err || !err.status || err.status >= 500;

    // The Controls: re-read on opening, at most every 30 seconds, and not
    // while a switch is mid-save (its buttons are disabled then). A section
    // of its own since the redesign (25 Oct 2026), where it was a drop-down
    // tab; showPanel calls this when it is shown, and pointing at or into it
    // still asks again, as hovering the tab did.
    const SWITCH_REREAD_MS = 30000;
    const switchPanelEls = document.querySelectorAll('.admin-panel:is([data-panel="control"], [data-panel="homepage"], [data-panel="seasonal"])');
    function rereadSwitches() {
        if (!adminToken) return;
        /* A sign-in whose settings read failed (1 Oct 2026, final scan):
           a cold function or the outage stand-in left the switches
           unlit, the launch fields unsavable and switchesReadAt at 0,
           which this check used to read as "never re-read" — so the one
           panel most in need of a fresh look never got one, short of a
           reload, on launch morning of all times. The whole first read
           is tried again instead, at most every 30 seconds. */
        if (!launchFieldsLoaded) {
            if (Date.now() - settingsTriedAt < SWITCH_REREAD_MS) return;
            loadLandingState();
            return;
        }
        if (!switchesReadAt || Date.now() - switchesReadAt < SWITCH_REREAD_MS) return;
        if (Array.from(landingToggleBtns).concat(Array.from(ffToggleBtns), Array.from(maintenanceNoteBtns)).some(b => b.disabled)) return;
        switchesReadAt = Date.now();   // one read per opening, not one per event
        relightSwitches();
    }
    switchPanelEls.forEach(el => ["mouseenter", "focusin", "click"].forEach(type => el.addEventListener(type, rereadSwitches)));

    // Returns whether the update actually went through, so callers that
    // show a follow-up success message (see the offline-confirmation flow
    // below) know not to show one after a failed save.
    /* ---- What Maintenance says (4 Oct 2026, the owner's)

       The landing page button's wording while the site is in Maint.:
       "Maintenance, Back in 5!", "…Back Soon" or "…Back Later" (see
       MAINTENANCE_LABELS in js/welcome.js). Saved the moment it is pressed,
       with no confirmation: it takes nothing offline and changes no state,
       only words, and only shows while the site is already shut. Kept
       whatever the switch is on, so the wording can be chosen first and the
       site then switched. Default "soon", as the button always said. */
    function lightMaintenanceNote(note) {
        const n = note || "soon";
        maintenanceNoteBtns.forEach(btn => btn.classList.toggle("active", btn.dataset.note === n));
    }
    async function setMaintenanceNote(note, clickedBtn) {
        maintenanceNoteBtns.forEach(b => b.disabled = true);
        maintenanceNoteStatus.style.display = "none";
        switchSaves++;
        try {
            await Api.updateSiteSettings(adminToken, { maintenanceNote: note });
            /* And again once it has landed (4 Oct 2026, the bug scan): a
               re-read that set off while this was in flight may carry the
               document from before it, and would light the old wording. */
            switchSaves++;
            maintenanceNoteBtns.forEach(b => b.classList.toggle("active", b === clickedBtn));
        } catch (err) {
            if (err.status === 401) { lockOut(); return; }
            maintenanceNoteStatus.textContent = err.message || "Couldn't save what Maintenance says.";
            maintenanceNoteStatus.style.display = "block";
            if (answerless(err)) relightSwitches();
        } finally {
            maintenanceNoteBtns.forEach(b => b.disabled = false);
        }
    }

    /* THE MAINTENANCE POPUP'S MESSAGE (30 Nov 2026, the owner's: "a custom
       message that pops up when the maintenance countdown triggers", in the
       middle of the page; js/maintenance-warn.js shows it). Plain text, up to
       400 characters, newlines kept; saved by its own button whatever the
       switch is on, so it can be written before switching. Empty: no popup.
       The box is only refilled from the settings while it holds nothing
       unsaved, so a re-read never wipes what is being typed. */
    let maintenanceMessageSaved = "";
    /* A message typed and not saved, for the log out and leave-page
       questions (4 Dec 2026, the bug scan): it went without a word. */
    function maintenanceMessageDirty() {
        return !!maintenanceMessageEl && !maintenanceMessageEl.readOnly
            && maintenanceMessageEl.value.trim() !== maintenanceMessageSaved.trim();
    }
    function countMaintenanceMessage() {
        if (maintenanceMessageCount && maintenanceMessageEl) maintenanceMessageCount.textContent = `${maintenanceMessageEl.value.length} / 400`;
    }
    function fillMaintenanceMessage(text) {
        if (!maintenanceMessageEl) return;
        const next = typeof text === "string" ? text : "";
        if (maintenanceMessageEl.value === maintenanceMessageSaved) maintenanceMessageEl.value = next;
        maintenanceMessageSaved = next;
        countMaintenanceMessage();
    }
    async function setMaintenanceMessage() {
        if (!maintenanceMessageEl || !maintenanceMessageSave) return;
        const sent = maintenanceMessageEl.value;
        const text = sent.trim().slice(0, 400);
        maintenanceMessageSave.disabled = true;
        maintenanceMessageStatus.style.display = "none";
        switchSaves++;
        try {
            const s = await Api.updateSiteSettings(adminToken, { maintenanceMessage: text });
            switchSaves++;
            maintenanceMessageSaved = (s && typeof s.maintenanceMessage === "string") ? s.maintenanceMessage : text;
            /* Only if nothing was typed while it saved (13 Dec 2026, the bug
               scan): the answer used to overwrite the box, and that typing
               was lost without a word; it now stays, and counts as unsaved. */
            if (maintenanceMessageEl.value === sent) maintenanceMessageEl.value = maintenanceMessageSaved;
            countMaintenanceMessage();
            maintenanceMessageStatus.textContent = maintenanceMessageSaved
                ? "Saved. It pops up on every open page when the Maintenance countdown starts."
                : "Cleared. The countdown shows only the bar.";
            maintenanceMessageStatus.style.display = "block";
        } catch (err) {
            if (err.status === 401) { lockOut(); return; }
            maintenanceMessageStatus.textContent = err.message || "Couldn't save the popup message.";
            maintenanceMessageStatus.style.display = "block";
        } finally {
            maintenanceMessageSave.disabled = false;
        }
    }
    if (maintenanceMessageEl) maintenanceMessageEl.addEventListener("input", countMaintenanceMessage);
    if (maintenanceMessageSave) maintenanceMessageSave.addEventListener("click", setMaintenanceMessage);

    /* ---- WHO IS STILL ON THE SITE (30 Oct 2026, the owner's: "this countdown
       should be visible in the warren too, displaying the amount of current
       users on the site, so i can see when everyone has been moved to the
       landing page"). While the switch is on Maint., the line under it counts
       down to the moment open pages are moved (js/maintenance-warn.js) and
       says how many are left, from presence.js every PRESENCE_MS. It stops
       asking a minute after the count is over with nobody left, or when the
       switch leaves Maint. Signed-in admins stay, and are not counted. */
    const PRESENCE_MS = 5000;
    const landingPresence = document.getElementById("landing-presence");
    const landingPresenceSaid = document.getElementById("landing-presence-said");
    let presence ={ kickAt: 0, count: null, done: false, timer: 0, ticker: 0 };
    /* The server's clock, not this computer's (31 Oct 2026, the bug scan): a
       computer a minute out showed the countdown a minute out. presence.js
       answers its own time, and the difference is kept here, from the middle
       of the request, as js/maintenance-warn.js keeps it for visitors. */
    let presenceSkew = 0;
    const presenceNow = () => Date.now() + presenceSkew;
    function watchPresence() {
        sayUsersShown();
        if (!landingPresence) return;
        if (currentLandingState !== "maintenance") {
            clearInterval(presence.timer); clearInterval(presence.ticker);
            presence = { kickAt: 0, count: null, done: false, timer: 0, ticker: 0 };
            landingPresence.style.display = "none";
            if (landingPresenceSaid) landingPresenceSaid.textContent = "";
            return;
        }
        if (presence.timer || presence.done) return;
        // Tabs, not people (31 Oct 2026): presence.js counts each open tab.
        landingPresence.title = "Each open browser tab counts once, so one visitor with two tabs counts as two. Tabs where an admin is signed in stay on the site and are not counted.";
        readPresence();
        presence.timer = setInterval(readPresence, PRESENCE_MS);
        presence.ticker = setInterval(sayPresence, 1000);
    }
    /* "Users: [number]" (14 Nov 2026, his): how many tabs are on the site right now (js/presence-live.js, presence.js), every 15 seconds
       while the Controls box is on screen and this tab is looked at, and at once when Controls is opened (showPanel; the bug scan: the
       Warren opens on Mazes, so it said "Users: …" for up to 15 seconds). A failed read says "–" rather than leave an old number up as if
       it were live, and a refused session signs out, as readPresence does. Past presence.js's ceiling it says "3000+".

       Hidden while the switch is on Maint. (the bug scan): it counts every public page, the landing page and other admins' tabs
       included, so once the countdown was over it went on saying "Users: 6" beside "no other tabs open on the site". The countdown
       line is the count that matters then. See sayUsersShown, called from watchPresence.

       The owner's own tabs aren't counted (1 Dec 2026, the owner's; _not-tracked.js): tabs signed in as his Discord-linked
       ChrisYepYep account. Other admins' tabs, and anybody else on his network, are. */
    async function readUsers() {
        if (!landingUsers || !adminToken || document.visibilityState === "hidden" || !landingUsers.offsetParent) return;
        const tokenUsed = adminToken;
        try {
            const r = await Api.getPresence(tokenUsed);
            if (!r || typeof r.users !== "number") throw new Error("no count");
            landingUsers.textContent = "Users: " + (r.usersCapped ? (r.usersCap || r.users) + "+" : r.users);
        } catch (err) {
            if (err && err.status === 401) { lockOutFor(tokenUsed); return; }
            landingUsers.textContent = "Users: –";
        }
    }
    function sayUsersShown() {
        if (!landingUsers) return;
        const hide = currentLandingState === "maintenance";
        const wasHidden = landingUsers.style.display === "none";
        landingUsers.style.display = hide ? "none" : "";
        // Out of Maint. again: the number from before it is old, so it is read now.
        if (wasHidden && !hide) { landingUsers.textContent = "Users: …"; readUsers(); }
    }
    if (landingUsers) { setInterval(readUsers, 15000); document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") readUsers(); }); setTimeout(readUsers, 1500); }
    async function readPresence() {
        if (!adminToken || document.visibilityState === "hidden") return;
        const tokenUsed = adminToken;   // see lockOutFor
        try {
            const sentAt = Date.now();
            const r = await Api.getPresence(tokenUsed);
            if (!r) return;
            const serverAt = Date.parse(r.now);
            if (Number.isFinite(serverAt)) presenceSkew = serverAt - (sentAt + Date.now()) / 2;
            /* Out of Maint. already (30 Oct 2026, the bug scan): another
               admin, or this one in another tab, switched it. This panel
               only re-reads the switches when Controls is opened, so the
               line went on saying "Countdown over, 2 people still on the
               site" under a lit Maint., asking every 5 seconds for good.
               The switches are read again instead, which lights the real
               state and, through watchPresence, stops this. Not while a
               switch save is out: it bumps switchSaves and settles it. */
            if (r.landingState !== "maintenance") {
                if (!Array.from(landingToggleBtns).some(b => b.disabled)) relightSwitches();
                return;
            }
            presence.kickAt = Date.parse(r.kickAt) || 0;
            presence.count = typeof r.count === "number" ? r.count : null;
            // No kickAt is a Maint. switched on before maintenanceAt was
            // stamped (30 Oct 2026, the bug scan): no countdown to wait out,
            // and asking every 5 seconds for as long as the Warren was open.
            if (presence.count === 0 && (!presence.kickAt || presenceNow() > presence.kickAt + 60000)) {
                presence.done = true;
                clearInterval(presence.timer); clearInterval(presence.ticker);
                presence.timer = presence.ticker = 0;
            }
            sayPresence();
        } catch (err) {
            // Only for the token it was sent with (18 Nov 2026, the scan), as readUsers does.
            if (err && err.status === 401) { lockOutFor(tokenUsed); return; }
            /* the next read tries again */
        }
    }
    function sayPresence() {
        if (!landingPresence || currentLandingState !== "maintenance" || presence.count === null) return;
        const n = presence.count;
        /* Tabs, not people (31 Oct 2026, the owner's approval list): each
           open tab pings on its own, so "3 people" could be one visitor. */
        const tabs = n === 0 ? "no other tabs open on the site" : n === 1 ? "1 tab still open on the site" : n + " tabs still open on the site";
        const left = presence.kickAt ? presence.kickAt - presenceNow() : 0;
        let text;
        if (left > 0) {
            const secs = Math.ceil(left / 1000);
            text = "Moving open tabs to the landing page in " + Math.floor(secs / 60) + ":" + String(secs % 60).padStart(2, "0") + ", " + tabs + ".";
        } else if (n === 0) {
            text = "Every open tab has been moved to the landing page.";
        } else {
            // A tab asleep in the background hears it within about a minute.
            text = "Countdown over, " + tabs + ". Tabs in the background can take a minute to move.";
        }
        landingPresence.textContent = text;
        landingPresence.style.display = "block";
        /* Read out only when something but the seconds has changed (2 Nov
           2026, the bug scan): the line above was a live region rewritten
           every second, so a screen reader read the countdown out without
           a break. The minutes are said in the first sentence. */
        const said = left > 0
            ? "Moving open tabs to the landing page in about " + Math.max(1, Math.ceil(left / 60000)) + (left > 60000 ? " minutes" : " minute") + ", " + tabs + "."
            : text;
        if (landingPresenceSaid && landingPresenceSaid.textContent !== said) landingPresenceSaid.textContent = said;
    }

    async function setLandingState(state, clickedBtn) {
        landingToggleBtns.forEach(b => b.disabled = true);
        landingToggleStatus.style.display = "none";
        switchSaves++;
        try {
            await Api.updateSiteSettings(adminToken, { landingState: state });
            switchSaves++;
            landingToggleBtns.forEach(b => b.classList.toggle("active", b === clickedBtn));
            renderDevModeLink(state);
            currentLandingState = state;
            sayLandingMismatch();
            watchPresence();
            return true;
        } catch (err) {
            if (err.status === 401) { lockOut(); return false; }
            landingToggleStatus.textContent = err.message || "Couldn't update the landing page.";
            landingToggleStatus.style.display = "block";
            if (answerless(err)) relightSwitches();
            return false;
        } finally {
            landingToggleBtns.forEach(b => b.disabled = false);
        }
    }

    // Coming Soon / Maintenance take the live site offline for every
    // visitor, so they get a two-step "are you sure" before actually
    // switching. Enter (Live) only needs one — it's the safe/undo
    // direction, but still worth a single check since it re-opens the site.
    // Each ends with a confirmation once the switch has actually happened.
    const LANDING_STATE_MESSAGES = {
        "coming-soon": {
            confirmSteps: ["You're about to take Maze Rats offline! Are you sure?", "Sure you're sure?"],
            success: "Coming soon mode activated. Website closed to visitors."
        },
        "maintenance": {
            confirmSteps: ["You're about to take Maze Rats offline! Are you sure?", "Sure you're sure?"],
            // The two-minute warning (30 Oct 2026): see js/maintenance-warn.js and watchPresence.
            success: "Maintenance mode activated. New visitors are kept out now, and anyone already on the site gets a two-minute warning before being moved to the landing page. The count is under the switch."
        },
        "enter": {
            confirmSteps: ["You're about to bring Maze Rats back online! Are you sure?"],
            /* "Within a minute" (1 Oct 2026), not "open": the public settings
               read is edge-cached, so for up to about a minute some visitors
               are still told Coming Soon. Nobody is stranded — the landing
               page's own poll lets them in — but "open" read as instant. */
            success: "Live mode activated. The site opens for every visitor within a minute; anyone on the landing page is let in by itself."
        }
    };
    /* "Back online" is for Maint. → Live. From Coming Soon — the first
       opening, launch morning — it has never been online to come back
       (1 Oct 2026). Unknown (the read failed) keeps the old wording. */
    const FIRST_OPENING_CONFIRM = "You're about to open Maze Rats to everyone! Are you sure?";
    function landingConfirmSteps(state, config) {
        if (state === "enter" && currentLandingState === "coming-soon") return [FIRST_OPENING_CONFIRM];
        return config.confirmSteps;
    }

    /* ---- Fallin' Furni: live or under maintenance

       Deliberately lighter than the landing switch above. That one takes the
       whole site off the internet and asks twice; this one closes one game
       page, is reversible in a click, and does not close the site — so it
       confirms once on the way down and not at all on the way back up. */
    async function setFallinFurniState(state, clickedBtn) {
        ffToggleBtns.forEach(b => b.disabled = true);
        ffToggleStatus.style.display = "none";
        switchSaves++;
        try {
            await Api.updateSiteSettings(adminToken, { fallinFurniState: state });
            switchSaves++;
            ffToggleBtns.forEach(b => b.classList.toggle("active", b === clickedBtn));
            currentFfState = state;
            sayFfMismatch();
            return true;
        } catch (err) {
            // The same expired-session handling as the landing switch above.
            // Without it an expired token showed as "Couldn't update" under
            // the buttons, with nothing to say that logging in again was the
            // whole of the fix.
            if (err.status === 401) { lockOut(); return false; }
            ffToggleStatus.textContent = err.message || "Couldn't update Fallin' Furni.";
            ffToggleStatus.style.display = "block";
            if (answerless(err)) relightSwitches();
            return false;
        } finally {
            ffToggleBtns.forEach(b => b.disabled = false);
        }
    }

    /* ---- The site's palette: classic brown or deep purple.

       Lighter again than the Fallin' Furni switch above, and deliberately so.
       That one closes a page; this one changes a colour. Nothing goes
       offline, nothing becomes unreachable, and the way back is the button
       next to it — so there is no confirmation at all.

       Applied to THIS page the moment it saves, rather than only on the next
       load, because the person pressing it is the one person who needs to see
       what they just chose. Everyone else picks it up on their next page
       load, which is when every page reads the palette in its <head>.

       ------------------------------------------------------------------
       AND THE SAVED PALETTES (28 Sept 2026)

       The card has a second row: every palette saved in the Recolour
       panel, one button each. Before this nothing on the Warren could set
       settings.palette at all, so a palette could be made, saved and
       previewed, and never go live.

       ONE THING IS LIT. The site wears a built-in theme and, optionally, a
       palette on top of it. With no palette the theme's button is lit; with
       one, the palette's button is — and its theme is not, because that is
       not a choice anybody made separately: it comes with the palette (see
       baseThemeOf). Pressing a theme takes any palette off; pressing a
       palette sets both. Either way it is ONE settings PUT carrying both
       fields, so a visitor can never load the page between the two halves.

       No confirmation, the same as the theme buttons: it changes a colour,
       and the way back is the button next to it. */
    let siteTheme = "classic";        // settings.theme, as a button offers it
    let sitePalette = null;           // settings.palette: a saved palette's id, or null
    let savedPalettes = [];           // the Recolour panel's list, as palettes.js answers it
    let savedPalettesRead = false;    // false until a read has succeeded
    let savedPalettesSeq = 0;
    const PALETTES_EMPTY_TEXT = paletteToggleEmpty ? paletteToggleEmpty.textContent : "";

    // Whatever is stored, if a button offers it; Classic otherwise.
    function offeredTheme(theme) {
        return Array.from(themeToggleBtns).some(btn => btn.dataset.themeState === theme) ? theme : "classic";
    }
    function themeLabel(theme) {
        const btn = Array.from(themeToggleBtns).find(b => b.dataset.themeState === theme);
        return btn ? btn.textContent.trim() : theme;
    }

    /* WHICH THEME A PALETTE IS WORN OVER.

       A palette stores only what differs from the stylesheet that was
       running while it was edited — and the Recolour editor previews on
       this very page, so that is style.css plus whichever built-in theme
       this page was wearing. The editor records that theme on the palette
       as baseTheme when it saves (see baseThemeNow in js/admin-recolour.js,
       and palettes.js), and wearing it over the same theme reproduces what
       the editor showed. Anything else would not: every colour the palette
       leaves alone would be a different theme's, and a colour it changed
       that only exists in that theme's sheet would find nothing to paint.

       NOT basedOn. That field says where the COLOURS came from — a copy of
       Pumpkin loaded into the editor is "theme-pumpkin" — but the loader
       builds that copy as overrides on CLASSIC (convertTheme reads the
       theme back into Classic's colours), so its right base is whatever
       the editor was wearing, usually Classic, not Pumpkin.

       Palettes saved before baseTheme existed come back as "classic" from
       palettes.js. That is what they were judged against: until today the
       editor told anybody working over a theme to switch to Classic first,
       because the theme painted over the preview. A name no button offers
       falls back to Classic too, so a stale one can never block going live
       (settings.js would refuse it). */
    function baseThemeOf(p) {
        return offeredTheme(p && p.baseTheme);
    }

    /* The swatch: the palette's own accent if it set one — the amber token
       first, as the colour the site's accents are drawn in, then the
       buttons' light anchor — and otherwise its base theme's dot, since an
       untouched accent IS that theme's. Checked as a colour before it goes
       anywhere near a style. */
    const SWATCH_COLOUR = /^(#[0-9a-f]{3,8}|rgba?\(\s*[\d.]+\s*,\s*[\d.]+\s*,\s*[\d.]+\s*(,\s*[\d.]+\s*)?\))$/i;
    function accentOf(p) {
        const pal = (p && p.palette) || {};
        const vars = pal.vars || {};
        const art = (pal.sprites && pal.sprites.buttons) || {};
        const own = [vars["--amber"], vars["--amber-bright"], art.light].find(c => c && SWATCH_COLOUR.test(String(c).trim()));
        if (own) return String(own).trim();
        const btn = Array.from(themeToggleBtns).find(b => b.dataset.themeState === baseThemeOf(p));
        const dot = btn && btn.querySelector(".theme-dot");
        return dot ? dot.style.background : "";
    }

    function paletteButtons() {
        return paletteToggleRow ? Array.from(paletteToggleRow.querySelectorAll(".palette-btn")) : [];
    }
    function paletteCardButtons() {
        return Array.from(themeToggleBtns).concat(paletteButtons());
    }

    /* A live palette that is not in the list (deleted since, by a delete
       that did not report clearing it) counts as none: the card shows the
       theme the site has fallen back to rather than lighting nothing. Until
       the list has been read at all there is no telling, and nothing in the
       palette row is lit. */
    function lightPaletteCard() {
        const known = savedPalettesRead ? savedPalettes.some(p => p.id === sitePalette) : !!sitePalette;
        const live = sitePalette && known ? sitePalette : null;
        themeToggleBtns.forEach(btn => btn.classList.toggle("active", !live && btn.dataset.themeState === siteTheme));
        paletteButtons().forEach(btn => btn.classList.toggle("active", btn.dataset.paletteId === live));
    }

    // Built with the DOM rather than a string: a palette's name is typed by
    // an admin and is not markup.
    function renderSavedPalettes() {
        if (!paletteToggleRow) return;
        paletteToggleRow.textContent = "";
        for (const p of savedPalettes) {
            if (!p || !p.id) continue;
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "btn-enter-mini palette-btn";
            btn.dataset.paletteId = p.id;
            btn.title = "Put “" + p.name + "” live, over the " + themeLabel(baseThemeOf(p)) +
                " theme it was made on. Reaches visitors on their next page load.";
            const dot = document.createElement("i");
            dot.className = "theme-dot";
            dot.style.background = accentOf(p);
            btn.append(dot, document.createTextNode(p.name || p.id));
            btn.addEventListener("click", () => setSkin(baseThemeOf(p), p));
            paletteToggleRow.appendChild(btn);
        }
        const any = paletteButtons().length > 0;
        paletteToggleRow.style.display = any ? "" : "none";
        if (paletteToggleEmpty) paletteToggleEmpty.style.display = any ? "none" : "";
        lightPaletteCard();
    }

    // The same list the Recolour panel reads, through Api.getPalettes.
    async function loadSavedPalettes() {
        const seq = ++savedPalettesSeq;
        try {
            const list = await Api.getPalettes(adminToken);
            if (seq !== savedPalettesSeq) return;
            savedPalettes = list;
            savedPalettesRead = true;
            if (paletteToggleEmpty) paletteToggleEmpty.textContent = PALETTES_EMPTY_TEXT;
        } catch (e) {
            if (seq !== savedPalettesSeq) return;
            savedPalettesRead = false;
            savedPalettes = [];
            if (paletteToggleEmpty) paletteToggleEmpty.textContent = "Couldn't read the saved palettes — reload to try again.";
        }
        renderSavedPalettes();
    }

    /* The one write behind every button on the card: a theme, and a palette
       or none. Returns whether it went through. */
    async function setSkin(theme, palette) {
        const buttons = paletteCardButtons();
        buttons.forEach(b => b.disabled = true);
        themeToggleStatus.style.display = "none";
        try {
            await Api.updateSiteSettings(adminToken, { theme, palette: palette ? palette.id : "" });
            siteTheme = theme;
            sitePalette = palette ? palette.id : null;
            lightPaletteCard();
            Api.applyTheme(theme);
            /* This page shows the THEME only. The Warren does not wear the
               live palette — it is where palettes are edited, and the
               Recolour panel's live preview paints this page with the one
               being worked on — so it says where to look instead. */
            if (palette) {
                themeToggleStatus.textContent = "“" + (palette.name || palette.id) + "” is live, over " +
                    themeLabel(theme) + ". This panel shows " + themeLabel(theme) +
                    " alone; open the site to see the palette.";
                themeToggleStatus.style.display = "block";
            }
            return true;
        } catch (err) {
            if (err.status === 401) { lockOut(); return false; }
            // Deleted in another tab since the list was read: re-read it,
            // so the button goes away along with the palette.
            if (err.status === 404 && palette) loadSavedPalettes();
            themeToggleStatus.textContent = err.message || "Couldn't change the palette.";
            themeToggleStatus.style.display = "block";
            return false;
        } finally {
            paletteCardButtons().forEach(b => b.disabled = false);
        }
    }

    themeToggleBtns.forEach(btn => {
        btn.addEventListener("click", () => setSkin(btn.dataset.themeState, null));
    });

    /* Saved, renamed or deleted in the Recolour panel: js/admin-recolour.js
       announces its fresh list, and the card redraws from it without a
       second read. A delete that took the live palette off says so
       (clearedLive, from palettes.js), and the card falls back to the theme
       the site is now wearing alone. */
    window.addEventListener("mazerats:palettes-changed", e => {
        const d = (e && e.detail) || {};
        if (d.clearedLive) {
            sitePalette = null;
            Api.forgetSiteSettings();
            themeToggleStatus.textContent = "The live palette was deleted, so the site is back on " + themeLabel(siteTheme) + " alone.";
            themeToggleStatus.style.display = "block";
        }
        if (Array.isArray(d.palettes)) {
            savedPalettesSeq++;          // a read still in flight is older than this
            savedPalettes = d.palettes;
            savedPalettesRead = true;
            if (paletteToggleEmpty) paletteToggleEmpty.textContent = PALETTES_EMPTY_TEXT;
            renderSavedPalettes();
        } else if (adminToken) {
            loadSavedPalettes();
        }
    });

    /* What each closed state says on the way in and once it is set. Keyed
       rather than branched, so adding a fourth wording is a row here instead
       of another arm of an if — which is what this was before "coming soon"
       turned the one closed state into two. "live" is absent on purpose: it
       opens the game, it is reversible in a click, and it asks nothing. */
    const FF_STATE_MESSAGES = {
        "coming-soon": {
            confirm: "Set Fallin' Furni to coming soon? Players will see a “Coming soon!” notice instead of the game.",
            done: "Fallin' Furni is marked coming soon. You can still play and edit it while signed in."
        },
        /* BETA (27 Oct 2026, the owner's): Coming Soon to everybody but
           the beta testers marked in Players, who type the code on the
           Coming Soon screen (see settings.js and ff-beta.js). */
        "beta": {
            confirm: "Put Fallin' Furni into beta? Everyone still sees “Coming soon”, except players you've marked as beta testers in Players: they can play by typing betafurni on the Coming Soon screen while signed in.",
            done: "Fallin' Furni is in beta. Beta testers get in with the code; their runs don't go on the boards. Mark testers in Players."
        },
        "maintenance": {
            confirm: "Put Fallin' Furni into maintenance? Players will see a notice instead of the game.",
            done: "Fallin' Furni is under maintenance. You can still play and edit it while signed in."
        }
    };

    /* ---- Pura Panic: hidden or live (6 Oct 2026)

       Maintenance is the default — the owner's: it goes out when he says
       so. Going live asks once, since it opens the game and its board to
       everyone; back to maintenance does not ask. */
    function lightPura(state) {
        const s = state === "live" ? "live" : "maintenance";
        puraBtns.forEach(b => b.classList.toggle("active", b.dataset.puraState === s));
        /* The Pura Panic page's heading says the state too (puraRender), and
           went on saying "In maintenance" after the switch here put the game
           Live, until that page was next re-read (10 Oct 2026, the bug
           scan). Kept in step whenever it has been drawn. */
        if (puraStateEl && puraLoaded) puraStateEl.textContent = s === "live" ? "· Live" : "· In maintenance";
    }

    puraBtns.forEach(btn => {
        btn.addEventListener("click", async () => {
            const state = btn.dataset.puraState;
            if (btn.classList.contains("active")) return;
            if (state === "live" && !(await showConfirmDialog("Open Pura Panic and its leaderboard to everyone?"))) return;
            puraBtns.forEach(b => b.disabled = true);
            if (puraStatus) puraStatus.style.display = "none";
            switchSaves++;
            try {
                await Api.updateSiteSettings(adminToken, { puraPanicState: state });
                switchSaves++;
                lightPura(state);
            } catch (err) {
                if (err.status === 401) { lockOut(); return; }
                if (puraStatus) {
                    puraStatus.textContent = err.message || "Couldn't update Pura Panic.";
                    puraStatus.style.display = "block";
                }
                if (answerless(err)) relightSwitches();
            } finally {
                puraBtns.forEach(b => b.disabled = false);
            }
        });
    });

    /* ---- Rat Race: maintenance or live (11 Oct 2026), as Pura Panic's
       switch above: maintenance by default, and going live asks once. */
    function lightRat(state) {
        const s = state === "live" || state === "hidden" ? state : "maintenance";
        ratBtns.forEach(b => b.classList.toggle("active", b.dataset.ratState === s));
    }

    /* ---- The Hallway: hidden, coming soon, maintenance or live (6 Nov 2026).
       Hidden until he says otherwise; going live asks once. */
    function lightHallway(state) {
        const s = ["coming-soon", "maintenance", "live"].includes(state) ? state : "hidden";
        hallwayBtns.forEach(b => b.classList.toggle("active", b.dataset.hallwayState === s));
    }
    hallwayBtns.forEach(btn => {
        btn.addEventListener("click", async () => {
            const state = btn.dataset.hallwayState;
            if (btn.classList.contains("active")) return;
            if (state === "live" && !(await showConfirmDialog("Open the Hallway to everyone?"))) return;
            hallwayBtns.forEach(b => b.disabled = true);
            if (hallwayStatus) hallwayStatus.style.display = "none";
            switchSaves++;
            try {
                await Api.updateSiteSettings(adminToken, { hallwayState: state });
                switchSaves++;
                lightHallway(state);
            } catch (err) {
                if (err.status === 401) { lockOut(); return; }
                if (hallwayStatus) {
                    hallwayStatus.textContent = err.message || "Couldn't update the Hallway.";
                    hallwayStatus.style.display = "block";
                }
                if (answerless(err)) relightSwitches();
            } finally {
                hallwayBtns.forEach(b => b.disabled = false);
            }
        });
    });

    /* ---- "One more thing..." (18 Dec 2026, theirs): the new EC hosts after the
       Christmas show. The switch and the names save on their own; the box is
       only refilled while it holds nothing unsaved, as the Maintenance popup's is. */
    let oneMoreSaved = "[]";
    let oneMoreAt = "";        // when the names shown were saved: sent back, so an older tab can't save over newer ones (20 Dec 2026)
    const oneMoreMost = 8;
    // What the rows say, as it is sent: a row with no name in it is nobody.
    const oneMoreRows = () => [...oneMoreBox.querySelectorAll(".om-row")].map(r => ({ name: r.querySelector(".om-name").value.trim(), colour: r.querySelector(".om-colour").value.toLowerCase() }));
    const oneMoreNow = () => JSON.stringify(oneMoreRows().filter(r => r.name));
    function oneMoreDirty() { return !!oneMoreBox && canWrite() && oneMoreNow() !== oneMoreSaved; }
    // Each name with its colour, as it looks against the night (19 Dec 2026, theirs: "let me pick colours the names appear in").
    function paintOneMore(rows) {
        const locked = !canWrite();
        const make = (tag, props, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
        const redo = (change, focus) => { const all = oneMoreRows(); change(all); paintOneMore(all); const to = oneMoreBox.querySelectorAll(focus[0])[focus[1]]; if (to) to.focus(); };
        oneMoreBox.replaceChildren(...rows.map((r, i) => {
            const who = r.name || "name " + (i + 1), shown = make("span", { className: "om-shown", textContent: r.name || "Name" });
            shown.setAttribute("aria-hidden", "true"); shown.style.color = r.colour;
            const colour = make("input", { type: "color", className: "om-colour", value: r.colour, disabled: locked, title: "The colour this name appears in" }); colour.setAttribute("aria-label", "Colour of " + who);
            const name = make("input", { type: "text", className: "ctl-input om-name", value: r.name, maxLength: 24, readOnly: locked, spellcheck: false, autocomplete: "off", placeholder: "Habbo name" }); name.setAttribute("aria-label", "New EC host " + (i + 1));
            colour.addEventListener("input", () => { shown.style.color = colour.value; });
            name.addEventListener("input", () => { shown.textContent = name.value.trim() || "Name"; });
            const button = (text, label, off, fn) => { const b = make("button", { type: "button", className: "ctl-btn om-btn", textContent: text, title: label, disabled: locked || off, onclick: fn }); b.setAttribute("aria-label", label + ": " + who); return b; };
            return make("div", { className: "om-row" }, colour, name, shown,
                button("\u2191", "Move up", i === 0, () => redo(a => a.splice(i - 1, 0, a.splice(i, 1)[0]), [".om-name", i - 1])),
                button("\u2193", "Move down", i === rows.length - 1, () => redo(a => a.splice(i + 1, 0, a.splice(i, 1)[0]), [".om-name", i + 1])),
                button("\u00d7", "Remove", false, () => redo(a => a.splice(i, 1), [".om-name", Math.max(0, i - 1)])));
        }));
        oneMoreAdd.disabled = locked || rows.length >= oneMoreMost;
    }
    function fillOneMore(o) {
        if (!oneMoreBox || !o) return;
        oneMoreBtns.forEach(b => b.classList.toggle("active", b.dataset.oneMore === (o.on ? "1" : "0")));
        const hosts = Array.isArray(o.hosts) ? o.hosts : [], rows = hosts.map((name, i) => ({ name, colour: Festive.hostColour(o.colours && o.colours[i], i) }));
        const keep = oneMoreDirty();
        oneMoreSaved = JSON.stringify(rows);
        if (!keep) { paintOneMore(rows); oneMoreAt = typeof o.at === "string" ? o.at : ""; }
    }
    if (oneMoreAdd) oneMoreAdd.addEventListener("click", () => {
        const all = oneMoreRows();
        all.push({ name: "", colour: Festive.hostColour(null, all.length) });
        paintOneMore(all);
        oneMoreBox.querySelector(".om-row:last-child .om-name").focus();
    });
    async function saveOneMore(change, said) {
        const sent = oneMoreNow(), all = [...oneMoreBtns, oneMoreSave];
        all.forEach(b => { b.disabled = true; });
        oneMoreStatus.style.display = "none";
        switchSaves++;
        try {
            const s = await Api.updateSiteSettings(adminToken, change);
            switchSaves++;
            // What was saved is the rows as they stood, unless something was typed since.
            if (change.oneMoreHosts && oneMoreNow() === sent) oneMoreSaved = sent;
            if (change.oneMoreHosts && s && s.oneMore && typeof s.oneMore.at === "string") oneMoreAt = s.oneMore.at;
            fillOneMore(s && s.oneMore);
            oneMoreStatus.textContent = said;
        } catch (err) {
            if (err.status === 401) { lockOut(); return; }
            if (err.status === 409 && err.data && err.data.oneMore) {
                // Someone else saved names first: theirs, or yours over them, as the Christmas cards ask.
                const theirs = err.data.oneMore;
                oneMoreAt = typeof theirs.at === "string" ? theirs.at : "";
                const take = window.AdminConfirm ? await window.AdminConfirm("Someone else (or you, in another tab) has saved these names since you opened this page, so yours were not saved.<br><br>Load theirs instead? Your changes here will be thrown away. Press No to keep yours; Save then puts them live over theirs.") : false;
                if (take) { paintOneMore([]); oneMoreSaved = "[]"; fillOneMore(theirs); oneMoreStatus.textContent = "Theirs are loaded. This is what visitors get."; }
                else oneMoreStatus.textContent = "Not saved: someone else changed the names first. Press Save again to put yours live.";
                oneMoreStatus.style.display = "block";
                return;
            }
            oneMoreStatus.textContent = err.message || "Couldn't save that.";
            if (answerless(err)) relightSwitches();
        } finally {
            all.forEach(b => { b.disabled = false; });
        }
        oneMoreStatus.style.display = "block";
    }
    oneMoreBtns.forEach(btn => btn.addEventListener("click", () => {
        if (btn.classList.contains("active")) return;
        const on = btn.dataset.oneMore === "1";
        if (on && oneMoreDirty()) { oneMoreStatus.textContent = "Save the names first, then switch it on."; oneMoreStatus.style.display = "block"; return; }
        saveOneMore({ oneMoreOn: on }, on ? "On. It plays at the end of the year in review." : "Off. The show ends with the year in review.");
    }));
    if (oneMoreSave) oneMoreSave.addEventListener("click", () => {
        const rows = oneMoreRows().filter(r => r.name);
        saveOneMore({ oneMoreHosts: rows.map(r => r.name), oneMoreColours: rows.map(r => r.colour), oneMoreBase: oneMoreAt }, "Names and colours saved.");
    });

    /* ---- The Christmas Hallway (29 Nov 2026, his): a switch of its own, off by default; the Hallway page passes it in (js/hallway.js) */
    function lightHallwayXmas(on) { hallwayXmasBtns.forEach(b => b.classList.toggle("active", b.dataset.hallwayXmas === (on ? "1" : "0"))); }
    hallwayXmasBtns.forEach(btn => {
        btn.addEventListener("click", async () => {
            if (btn.classList.contains("active")) return;
            const on = btn.dataset.hallwayXmas === "1";
            hallwayXmasBtns.forEach(b => b.disabled = true);
            if (hallwayStatus) hallwayStatus.style.display = "none";
            switchSaves++;
            try {
                await Api.updateSiteSettings(adminToken, { hallwayXmas: on });
                switchSaves++;
                lightHallwayXmas(on);
            } catch (err) {
                if (err.status === 401) { lockOut(); return; }
                if (hallwayStatus) { hallwayStatus.textContent = err.message || "Couldn't change the Christmas Hallway."; hallwayStatus.style.display = "block"; }
                if (answerless(err)) relightSwitches();
            } finally {
                hallwayXmasBtns.forEach(b => b.disabled = false);
            }
        });
    });

    ratBtns.forEach(btn => {
        btn.addEventListener("click", async () => {
            const state = btn.dataset.ratState;
            if (btn.classList.contains("active")) return;
            if (state === "live" && !(await showConfirmDialog("Open Scout's Trail to everyone?"))) return;
            ratBtns.forEach(b => b.disabled = true);
            if (ratStatus) ratStatus.style.display = "none";
            switchSaves++;
            try {
                await Api.updateSiteSettings(adminToken, { ratRaceState: state });
                switchSaves++;
                lightRat(state);
            } catch (err) {
                if (err.status === 401) { lockOut(); return; }
                if (ratStatus) {
                    ratStatus.textContent = err.message || "Couldn't update Scout's Trail.";
                    ratStatus.style.display = "block";
                }
                if (answerless(err)) relightSwitches();
            } finally {
                ratBtns.forEach(b => b.disabled = false);
            }
        });
    });

    ffToggleBtns.forEach(btn => {
        btn.addEventListener("click", async () => {
            const state = btn.dataset.ffState;
            const messages = FF_STATE_MESSAGES[state];
            if (messages) {
                const ok = await showConfirmDialog(messages.confirm);
                if (!ok) return;
            }
            const ok = await setFallinFurniState(state, btn);
            // Its own heading: showInfoDialog's default is the landing page's.
            if (ok && messages) await showInfoDialog(messages.done, "Fallin' Furni Updated");
        });
    });

    landingToggleBtns.forEach(btn => {
        btn.addEventListener("click", async () => {
            const state = btn.dataset.state;
            const config = LANDING_STATE_MESSAGES[state];
            if (!config) {
                setLandingState(state, btn);
                return;
            }
            for (const message of landingConfirmSteps(state, config)) {
                const ok = await showConfirmDialog(message);
                if (!ok) return;
            }
            const succeeded = await setLandingState(state, btn);
            if (succeeded) await showInfoDialog(config.success);
        });
    });

    maintenanceNoteBtns.forEach(btn => {
        btn.addEventListener("click", () => {
            if (btn.classList.contains("active")) return;
            setMaintenanceNote(btn.dataset.note, btn);
        });
    });

    // ---------- wire up ----------

    logoutBtn.addEventListener("click", doLogout);

    // The scan runs as a background job, so nothing comes back on the
    // request that starts it — progress is polled from furni-scan-status
    // and drawn into the bar until the run reports itself finished.
    let furniPollTimer = null;
    // Polls that came back with nothing at all, in a row. A background
    // function takes a few seconds to cold-start and write its first
    // progress record, during which the status endpoint honestly reports
    // nothing running — so give it a window before concluding there is no
    // job, rather than stopping on the first empty answer.
    let furniEmptyPolls = 0;
    const FURNI_EMPTY_POLL_LIMIT = 48; // ~2 minutes at 2.5s
    // Which run the bar is currently following. Progress lives in ONE record
    // that every run overwrites, so until the new background function has
    // cold-started and stamped its own id on it, that record still describes
    // the PREVIOUS run — finished, and possibly failed. Without this the
    // first poll after clicking Scan read the old record, saw a finished run
    // with an error on it, and announced "Scan failed" a second after a
    // perfectly healthy scan had been started. null means "adopt whatever is
    // genuinely running", used when the page is reloaded mid-scan.
    let furniRunId = null;

    function renderFurniProgress(p) {
        furniProgress.hidden = false;
        const pct = p.total ? Math.round((p.done / p.total) * 100) : 0;
        furniProgressFill.style.width = pct + "%";
        if (p.current && !p.total) {
            // Still setting up — the catalogue and sprite library load
            // before there is any denominator to show.
            furniProgressLabel.textContent = p.current;
        } else {
            const name = p.current ? String(p.current).split("/").pop() : "";
            furniProgressLabel.textContent = p.done + " of " + p.total + " room images (" + pct + "%)" +
                (name ? " — " + name : "") + (p.errors ? " · " + p.errors + " failed" : "");
        }
    }

    let furniPollFailures = 0;   // failed reads in a row (see the catch)
    async function pollFurniProgress() {
        // Signed out (or locked out) since the timer was set: nothing to
        // ask, and asking with no token is just a 401 — see lockOut.
        if (!adminToken) { stopFurniPolling(); return; }
        const askedWith = adminToken;
        try {
            const p = await Api.furniScanStatus(adminToken);
            furniPollFailures = 0;
            // The session ended while this was in flight; its answer is
            // for a page that is no longer signed in.
            if (adminToken !== askedWith) return;
            // Someone else's record — the run we started hasn't written yet.
            // Treated as nothing reported in, so the cold-start grace below
            // applies rather than the previous run's outcome being shown.
            const foreign = furniRunId && p && p.runId !== furniRunId;
            // On a page reload there is no run to match against, so only a
            // record that is actually still going is worth picking up; a
            // finished or failed one is last time's news and stays quiet.
            /* Nor is no record at all (2 Nov 2026): the cold-start grace
               below is for a run this page has just started. Looking for
               one already going, an empty answer polled on for two minutes,
               48 requests, and then said no scan had reported in. */
            if (!furniRunId && (!p || !p.running)) {
                stopFurniPolling();
                furniProgress.hidden = true;
                return;
            }
            if (!p || foreign || (!p.running && !p.total)) {
                if (++furniEmptyPolls >= FURNI_EMPTY_POLL_LIMIT) {
                    stopFurniPolling();
                    furniScanStatus.style.display = "block";
                    furniScanStatus.textContent = "No scan reported in after two minutes. " +
                        "The scan runs on your own machine — check the dev server window for an " +
                        "error, and that the sprite cache finished downloading.";
                    furniProgress.hidden = true;
                }
                return;
            }
            furniEmptyPolls = 0;
            renderFurniProgress(p);
            if (!p.running) {
                stopFurniPolling();
                furniScanStatus.style.display = "block";
                if (p.error) {
                    // The run recorded a failure rather than finishing — say
                    // so, instead of reporting a crash as a completed scan.
                    furniProgress.hidden = true;
                    furniScanStatus.textContent = "Scan failed: " + p.error;
                } else {
                    /* "0 new furni" is a real and useful answer for an
                       additive run — it means FurniIndex has nothing to add
                       yet — so the count is always stated rather than being
                       left to "reopen a maze and look". ("furni" is already
                       plural, hence not going through plural().) */
                    const parts = [plural(p.done, "room image")];
                    if (typeof p.found === "number") {
                        parts.push(p.found + (p.additive ? " new furni" : " furni"));
                    }
                    if (p.errors) parts.push(p.errors + " failed");
                    furniScanStatus.textContent = "Scan finished — " + parts.join(", ") +
                        ". Reopen a maze to see what it found.";
                }
            }
        } catch (err) {
            // Only the session this poll was asked under can be expired by
            // it — a 401 landing after a logout must not put "Session
            // expired" into a login box nobody's session ran out in.
            /* And a 401 for a token that has since been REPLACED is not the
               end of anything: changing your own password retires every
               session, this poll's included, and hands the page a new
               token. Stopping here froze the progress bar half-way through a
               healthy scan. That stale answer is skipped; the next tick asks
               with the new token. Only no token at all stops the polling. */
            if (err.status === 401) {
                if (adminToken === askedWith) lockOut();
                else if (!adminToken) stopFurniPolling();
                return;
            }
            // 503: the database could not be asked who this is (_auth.js's
            // AUTH_UNAVAILABLE). A blip, not an answer — keep polling.
            if (err.status === 503) return;
            /* Nor one failed read (5 Oct 2026, the bug scan): a 500 or a
               timeout stopped the polling for good, with the bar frozen
               part-way and nothing said, while the scan carried on. It keeps
               asking through a few, and says so if they go on. */
            furniPollFailures++;
            if (furniPollFailures < 8) return;
            stopFurniPolling();
            furniScanStatus.textContent = "Lost track of the scan's progress. It may still be running — press Scan again later to see where it got to.";
            return;
        }
    }

    function startFurniPolling(runId = null) {
        clearInterval(furniPollTimer);
        furniRunId = runId;
        furniEmptyPolls = 0;
        pollFurniProgress();
        furniPollTimer = setInterval(pollFurniProgress, 2500);
    }

    // Unique per click, so two admins scanning at once can each tell whether
    // the record belongs to their run.
    function newFurniRunId() {
        return Date.now() + "-" + Math.random().toString(36).slice(2, 8);
    }

    function stopFurniPolling() {
        clearInterval(furniPollTimer);
        furniPollTimer = null;
    }

    function roomsWithImages() {
        return workingRooms.filter(r => (r.gallery || []).length || (r.entrance && r.entrance.image));
    }

    function countImages(rooms, onlyUnscanned) {
        return rooms.reduce((n, r) => {
            const imgs = [
                ...(r.entrance && r.entrance.image ? [r.entrance.image] : []),
                ...(r.gallery || []).map(g => g.image).filter(Boolean)
            ];
            const already = r.furni || {};
            return n + (onlyUnscanned ? imgs.filter(i => !already[i]).length : imgs.length);
        }, 0);
    }

    /* Roughly how long a scan of N images takes on this machine, in whole
       minutes. Measured, not guessed: a full 562-image run took 15 minutes
       across 16 workers, which is about 1.6 seconds per image once the
       sprite library is already cached. The first run after the catalogue
       changes is slower, because it refills that library first. */
    function scanMinutes(images) {
        return Math.max(1, Math.round((images * 1.6) / 60));
    }

    function plural(n, word) {
        return n + " " + word + (n === 1 ? "" : "s");
    }

    /* One shape for every scan confirmation: the question, then how long it
       takes, then what happens to the furni already recorded. That last line
       is the one that matters — the three scans differ almost entirely in
       what they do to existing data, and a dialog that buried it left the
       destructive option looking the same as the safe one. */
    function scanConfirm(question, images, consequence) {
        const mins = scanMinutes(images);
        return `<strong>${question}</strong><br><br>` +
               `${plural(images, "room image")}, about ${plural(mins, "minute")} on this PC.<br>` +
               `${consequence}`;
    }

    /* The three sidebar scans. They run the same job over the same images and
       differ only in what they do with what is already there:

         full       replace every scanned entry with this run's findings
         additive   change nothing; add only furni not already listed
         unscanned  skip any image that already has a result at all

       "additive" exists because FurniIndex's catalogue is still being filled
       in: furni that was always in a room becomes findable months later, and
       there needs to be a way to pick it up without discarding results that
       have since been corrected by hand. */
    const SCAN_MODES = {
        full: {
            onlyUnscanned: false, additive: false,
            question: "Rescan every room image for furni?",
            consequence: "Everything currently listed is replaced by what this run finds. " +
                         "Furni you added by hand is kept.",
            empty: "No mazes have room images to scan yet."
        },
        additive: {
            onlyUnscanned: false, additive: true,
            question: "Look for furni that isn't listed yet?",
            consequence: "Nothing already listed is changed or removed — this only adds furni " +
                         "FurniIndex can match now but couldn't before.",
            empty: "No mazes have room images to scan yet."
        },
        unscanned: {
            onlyUnscanned: true, additive: false,
            question: "Scan the room images that have never been scanned?",
            consequence: "Images that already have a result are left alone.",
            empty: "Every room image has already been scanned."
        }
    };

    async function startFurniScan(modeName) {
        const mode = SCAN_MODES[modeName];
        const rooms = roomsWithImages();
        const images = countImages(rooms, mode.onlyUnscanned);
        if (!images) {
            furniScanStatus.style.display = "block";
            furniScanStatus.textContent = mode.empty;
            return;
        }
        const ok = await showConfirmDialog(scanConfirm(mode.question, images, mode.consequence));
        if (!ok) return;
        furniScanStatus.style.display = "none";
        furniProgress.hidden = false;
        furniProgressFill.style.width = "0%";
        furniProgressLabel.textContent = "Starting…";
        try {
            const runId = newFurniRunId();
            await Api.scanFurni(adminToken, {
                ids: rooms.map(r => r.id),
                onlyUnscanned: mode.onlyUnscanned,
                additive: mode.additive,
                runId
            });
            startFurniPolling(runId);
        } catch (err) {
            if (err.status === 401) { lockOut(); return; }
            furniProgress.hidden = true;
            furniScanStatus.style.display = "block";
            furniScanStatus.textContent = err.message || "Couldn't start the scan.";
        }
    }

    // Scans one maze/event on its own. Same background job and the same
    // progress bar as the full scan — it just hands it a single id, which is
    // how you try this on one maze without committing to every image on the
    // site.
    async function scanOneItem(key, id) {
        const collection = key === "events" ? "events" : "rooms";
        const item = COLLECTIONS[key].getAll().find(i => i.id === id);
        if (!item) return;
        const imgs = [
            ...(item.entrance && item.entrance.image ? [item.entrance.image] : []),
            ...(item.gallery || []).map(g => g.image).filter(Boolean),
            ...(item.finish && item.finish.image ? [item.finish.image] : [])
        ];
        const title = item[COLLECTIONS[key].fieldMap.title] || "this one";
        if (!imgs.length) {
            furniScanStatus.style.display = "block";
            furniScanStatus.textContent = "\u201c" + title + "\u201d has no room images to scan.";
            return;
        }
        const already = Object.keys(item.furni || {}).length;
        // escapeHtml because showConfirmDialog sets the message as innerHTML
        // and this one carries a maze title straight from the record.
        const ok = await showConfirmDialog(scanConfirm(
            "Rescan \u201c" + escapeHtml(title) + "\u201d for furni?",
            imgs.length,
            already
                ? "Everything currently listed against it is replaced by what this run finds. " +
                  "Furni you added by hand is kept."
                : "Nothing is recorded against it yet, so nothing can be lost."
        ));
        if (!ok) return;
        furniScanStatus.style.display = "none";
        furniProgress.hidden = false;
        furniProgressFill.style.width = "0%";
        furniProgressLabel.textContent = "Starting \u201c" + title + "\u201d\u2026";
        try {
            const runId = newFurniRunId();
            await Api.scanFurni(adminToken, { collection, ids: [id], runId });
            startFurniPolling(runId);
        } catch (err) {
            if (err.status === 401) { lockOut(); return; }
            furniProgress.hidden = true;
            furniScanStatus.style.display = "block";
            furniScanStatus.textContent = err.message || "Couldn't start the scan.";
        }
    }

    if (furniScanAllBtn) furniScanAllBtn.addEventListener("click", () => startFurniScan("full"));
    if (furniScanAddBtn) furniScanAddBtn.addEventListener("click", () => startFurniScan("additive"));
    if (furniScanNewBtn) furniScanNewBtn.addEventListener("click", () => startFurniScan("unscanned"));

    // Picking a scan back up after a page reload (so the bar doesn't
    // vanish mid-run and look stalled) is handled by applyRoleVisibility,
    // which runs once the session's role is known — starting the poll here
    // would fire it before that, for admins who can't scan at all.

    adminsAddBtn.addEventListener("click", openCreateAdminForm);

    /* Enter in a one-line field never saves the maze or event form.

       A form with a submit button submits when Enter is pressed in any of
       its single-line inputs, and these forms are long: the title, a room's
       label, an older version's label, the Habbo link, the year. Each one
       was a way to save half an edit and close the form mid-sentence.
       Several fields had grown their own guard (the furni search, the new
       room's label, the Add-from-URL boxes, the tag box); this is the one
       guard for all of them, including every field added later. Fields
       that give Enter a meaning of their own still do — they handle it on
       the field first, and this only stops the submission behind it.
       Save is the Save button (or the floating one); a textarea's Enter is
       a new line and is left alone. */
    function blockImplicitSubmit(formEl) {
        formEl.addEventListener("keydown", e => {
            if (e.key !== "Enter" || e.isComposing) return;
            const t = e.target;
            if (!t || t.tagName !== "INPUT") return;
            // Nor a file input, where Enter opens the picker.
            if (/^(submit|button|reset|image|file)$/i.test(t.type)) return;
            e.preventDefault();
        });
    }

    Object.keys(COLLECTIONS).forEach(key => {
        const cfg = COLLECTIONS[key];
        cfg.addBtn.addEventListener("click", () => requestOpenForm(key));
        cfg.formEl.addEventListener("submit", e => submitForm(key, e));
        blockImplicitSubmit(cfg.formEl);
    });
    /* The custom spotlight form too (4 Dec 2026, the owner's, from the bug
       scan): Enter in one of its one-line fields saved it, half an edit
       and all, where the maze and event forms wait for Save. */
    if (spotCustomForm) blockImplicitSubmit(spotCustomForm);

    // Sidebar shortcuts to the same two forms — openForm's own
    // scrollIntoView already brings the form into view within .admin-main's
    // internal scroll, so these just save hunting down the page for them.
    // (The + Maze and + Event in the workshop's top bar since 25 Oct 2026.)
    const sidebarAddRoomBtn = document.getElementById("sidebar-add-room-btn");
    const sidebarAddEventBtn = document.getElementById("sidebar-add-event-btn");
    if (sidebarAddRoomBtn) sidebarAddRoomBtn.addEventListener("click", () => requestOpenForm("rooms"));
    if (sidebarAddEventBtn) sidebarAddEventBtn.addEventListener("click", () => requestOpenForm("events"));

    // Floating Save/Cancel just proxy to whichever maze/event form is
    // currently open — requestSubmit() runs the same validation + submit
    // event as clicking that form's own (still-present) Save button.
    // requestSubmit() ignores that button being disabled mid-save, which
    // is why submitForm keeps its own _saving flag (and syncFloatingBusy
    // greys these two meanwhile).
    floatingSaveBtn.addEventListener("click", () => {
        if (!activeFormKey) return;
        COLLECTIONS[activeFormKey].formEl.requestSubmit();
    });
    floatingCancelBtn.addEventListener("click", () => {
        if (!activeFormKey) return;
        requestCloseForm(activeFormKey);
    });

    /* The browser's own "leave site?" prompt, for the exits this page does
       not control — closing the tab, hitting Back, following a link. Cancel
       is covered by requestCloseForm above; this covers everything else.

       Every open form is checked, not just the active one: two collections
       each have their own form element, and only one of them is ever the
       "active" one even when both hold changes.

       preventDefault is what modern browsers act on; returnValue is kept for
       the older ones that still require it. Neither lets us choose the
       wording — the browser shows its own. */
    window.addEventListener("beforeunload", e => {
        // The contributor form as well (30 Sept 2026).
        // And a What's New post being written (4 Oct 2026, the bug scan).
        const whatsNewDirty = !!(window.AdminWhatsNew && typeof AdminWhatsNew.isDirty === "function" && AdminWhatsNew.isDirty());
        // And a notification being written (26 Oct 2026).
        const noticeDirty = !!(window.AdminNotifications && typeof AdminNotifications.isDirty === "function" && AdminNotifications.isDirty());
        // And a moved spotlight order, and the skins' dates, unsaved (30 Oct 2026, the bug scan).
        const settingsDirty = spotOrderChanged() || customSpotDirty() || !!(window.AdminSkin && typeof AdminSkin.isDirty === "function" && AdminSkin.isDirty())
            || !!(window.AdminMenu && typeof AdminMenu.isDirty === "function" && AdminMenu.isDirty())
            || !!(window.AdminFestive && AdminFestive.isDirty())
            // And a half-typed ban, or a player's edit not saved.
            || bansDirty() || !!(window.AdminPlayers && typeof AdminPlayers.isDirty === "function" && AdminPlayers.isDirty())
            // And the Maintenance popup's message (4 Dec 2026, the bug scan).
            || maintenanceMessageDirty()
            // And the One more thing names (19 Dec 2026, the bug scan).
            || oneMoreDirty()
            // And a launch date typed and not saved (26 Dec 2026, the bug scan).
            || launchDirty()
            // And pictures still going up in Image Hosting (22 Dec 2026).
            || !!(window.AdminHosting && AdminHosting.isBusy())
            // And Event Entries' unsaved times or results (20 Dec 2026, the bug scan).
            || !!(window.AdminEntries && typeof AdminEntries.isDirty === "function" && AdminEntries.isDirty());
        if (!Object.keys(COLLECTIONS).some(isFormDirty) && !isContributorFormDirty() && !whatsNewDirty && !noticeDirty && !settingsDirty) return;
        e.preventDefault();
        e.returnValue = "";
    });

    // ---------- tab panels ----------

    // Which panel each editable collection lives in. Contributors have the
    // Console panel to themselves (the About text that used to share it is
    // gone); the rest map to a tab of their own name.
    const PANEL_FOR_COLLECTION = {
        rooms: "rooms",
        events: "events",
        admins: "admins",
        contributors: "console"
    };

    const adminNavEl = document.getElementById("admin-nav");
    const adminPanelEls = Array.from(document.querySelectorAll(".admin-panel"));

    /* Under 860px the open section's pages are a sideways strip (css/warren.css, NARROW): the one shown is
       brought into sight. */
    function revealRailButton(btn) {
        const strip = btn.closest(".wr-sec-pages");
        if (!strip || strip.scrollWidth <= strip.clientWidth) return;
        const b = btn.getBoundingClientRect(), s = strip.getBoundingClientRect();
        if (b.left < s.left || b.right > s.right) strip.scrollLeft += b.left - s.left - (s.width - b.width) / 2;
    }

    // The stage scrolls on a wide window, the page itself under 860px.
    function toPageTop() {
        const stage = document.querySelector("#wr-app .wr-stage");
        if (stage) stage.scrollTo({ top: 0, behavior: "instant" });
        window.scrollTo({ top: 0, behavior: "instant" });
    }

    function showPanel(name) {
        if (!adminNavEl) return;
        adminPanelEls.forEach(panel => {
            const show = panel.dataset.panel === name;
            /* Shown again even when it was already showing (5 Oct 2026, the
               bug scan). The panels in files of their own (Missing Pieces,
               Guides and the rest) load when they see `hidden` change, and
               signing back in onto the panel you were on changed nothing:
               they had been reset at the logout and stayed blank. Two
               changes in one go are one redraw and no flicker. */
            if (show && !panel.hidden) panel.hidden = true;
            panel.hidden = !show;
        });
        // A page that is newly opened starts at its top; the first one after a load keeps the browser's own place (26 Dec 2026).
        const moved = !!shownPanel && shownPanel !== name;
        shownPanel = name;
        if (moved) toPageTop();
        // The floating Save/Cancel follows its form's panel — see syncFloatingBar.
        syncFloatingBar();
        adminNavEl.querySelectorAll(".chrome-nav-btn").forEach(btn => {
            const on = btn.dataset.panel === name;
            btn.classList.toggle("active", on);
            /* aria-current, not aria-selected (26 Oct 2026): the rail is a
               nav of plain buttons now, not a tablist (see warren.html). */
            if (on) btn.setAttribute("aria-current", "true");
            else btn.removeAttribute("aria-current");
            // A frame on: js/warren-shell.js opens the button's section first.
            if (on) requestAnimationFrame(() => revealRailButton(btn));
        });
        /* Where you are is said by the workshop's top bar now (26 Oct 2026):
           js/warren-shell.js reads the .active button above into #wr-where.
           The "Nav · Mazes" label this wrote went with the Nav drop-down. */
        /* The map has to be measured to be drawn, and a hidden element
           measures zero — so the atlas panel's first view is only
           correct once it is actually on screen. Every other panel here is
           a list and does not care. */
        if (name === "wizard" && typeof AdminWizard !== "undefined" && wizardStarted) AdminWizard.onShown();
        // This section's own reads, the first time it is shown (see PANEL_LOADS).
        loadForPanel(name);
        // And Messages each time after, sparingly (see loadContactMessages).
        if (name === "messages" && adminToken && contactMessagesReadAt && Date.now() - contactMessagesReadAt >= MESSAGES_RE_READ_MS) loadContactMessages();
        /* The Controls, shown: what opening the old Control tab did — the
           switches re-read (rate-limited inside) and both launch-date
           warnings worked out again against the clock. */
        if (["control", "homepage", "seasonal"].includes(name)) rereadSwitches();
        if (name === "control") {
            // "Users: N" now, not at the next 15-second read (14 Nov 2026, the bug scan).
            readUsers();
            if (landingMismatchEl) sayLandingMismatch();
            if (ffMismatchEl) sayFfMismatch();
        }
        if (name === "homepage") {
            // "On now" / "From …" against the clock as it is now.
            renderSpotlightOrder();
            // The articles ticked for the spotlight, for its order (4 Dec 2026).
            readSpotArticles();
        }
        /* The run log is the heaviest read on this page and most visits to
           the admin never open it, so it is fetched when the panel is first
           shown rather than on sign-in. Refresh re-reads it after that. */
        if (name === "ffdata" && !ffLoaded) loadFallinFurni();
        if (name === "puradata" && !puraLoaded) loadPura();
        /* The ban list is re-read each time it is shown (29 Sept 2026):
           cool-downs end on their own, and the Players tab bans too. */
        if (name === "bans" && adminToken) loadBans();
        /* The contributor list is re-read every time its panel is shown,
           not only at sign-in. Accepting a lead in Missing Pieces can credit
           somebody server-side, and editing that person from a list loaded
           an hour earlier saved the old copy straight back over the credit.
           Skipped while the contributor form is open, so a re-read never
           shifts the list out from under an edit in progress. */
        if (name === PANEL_FOR_COLLECTION.contributors && adminToken &&
            !contributorsFormEl.classList.contains("is-open")) {
            loadContributors();
        }
        /* Mounted on first open, for the same reason as the run log and one
           more: the editor SCANS THE STYLESHEET, and doing that before the
           panel's own rules are in the document would build a catalogue
           missing the colours this very panel paints with. */
        /* Its scripts are fetched first, on this first opening (2 Nov 2026,
           see loadFiles). */
        if (name === "recolour" && !recolourMounted) {
            recolourMounted = true;
            const editorEl = document.getElementById("recolour-editor");
            if (editorEl && typeof AdminRecolour === "undefined") editorEl.innerHTML = '<p class="admin-empty">Loading the palette editor…</p>';
            loadFiles(RECOLOUR_FILES).then(() => AdminRecolour.mount(
                document.getElementById("recolour-editor"),
                // A function, not the value — the same handover the atlas
                // gets (see startWizardPanel). The editor is mounted once and
                // lives for the page, so a copy of the token taken here went
                // stale the moment the session was renewed, and every save
                // after signing back in failed.
                () => adminToken,
                // And the same way back to the sign-in box on a 401, rather
                // than a bare "Unauthorized" in the editor's status line.
                lockOut
            )).catch(e => {
                recolourMounted = false;
                document.getElementById("recolour-editor").innerHTML =
                    '<p class="admin-empty">The palette editor could not start: ' + escapeHtml(e.message) + '</p>';
            });
        }
        /* Remembered, so a reload comes back to what you were doing.
           Editing the map is a long job done over many sittings, and being
           put back on the maze list every time the page reloads — which it
           does on every save to a function, and every time the dev server
           restarts — means finding your way back to the atlas tab a
           hundred times an afternoon. */
        try { localStorage.setItem(PANEL_KEY, name); } catch (e) { /* private mode */ }
    }

    const PANEL_KEY = "mazerats_admin_panel";

    /* The panel to open on. What was last open, if that panel still exists
       and this account is allowed to see it — a stored "activity" would
       otherwise put a standard admin on a tab that is hidden for them, and
       they would arrive at a page with nothing on it. */
    function rememberedPanel() {
        let saved = null;
        try { saved = localStorage.getItem(PANEL_KEY); } catch (e) { /* private mode */ }
        if (!saved) return null;
        return navButtonShown(saved) ? saved : null;
    }
    function navButtonShown(name) {
        const btn = adminNavEl && adminNavEl.querySelector(`.chrome-nav-btn[data-panel="${name}"]`);
        return !!btn && !btn.hidden;
    }

    if (adminNavEl) {
        adminNavEl.addEventListener("click", e => {
            const btn = e.target.closest(".chrome-nav-btn");
            if (!btn) return;
            showPanel(btn.dataset.panel);
            toPageTop();      // the page you're on, pressed again (or found with Find), goes to its top too
            /* Focus stays on the rail button you pressed (26 Oct 2026). It
               used to be moved into the panel, for the Nav drop-down, which
               stayed open by :focus-within while its button held focus; the
               rail is always open, and moving focus away lost your place in
               it — the next Tab or arrow started from the panel instead. */
        });
    }

    /* ---------- the daily games ----------

       Three games, one puzzle each a day, and one thing an administrator
       actually needs to do with them: give somebody their day back when
       something has gone wrong with it.

       The panel is deliberately two columns and not a table. A table would
       be every player against every game, which is a report — and the
       decision being made here is never "how is everyone doing", it is
       "this person, this game". So: pick a player, see where they stand,
       act on one game.

       What a reset means differs by game and the panel says so rather than
       showing identical buttons that do different amounts. Guess the Maze
       keeps a scored row per player per day, so its row is deleted and the
       day can be submitted again. Odd One Out keeps its day in the player's
       own browser, which nothing here can reach — for it, and for the
       browser half of Guess the Maze, a ticket is left for the game to
       collect the next time that player opens it. See
       netlify/functions/daily-games.js. */

    const dailySearchEl = document.getElementById("daily-search");
    const dailyPlayersEl = document.getElementById("daily-players");
    const dailyDetailEl = document.getElementById("daily-detail");
    let dailyPlayers = [];
    let dailyPicked = null;
    let dailyDetail = null;
    let dailyToday = "";
    let dailyNote = "";
    /* Whose dailyNote it is (3 Oct 2026). It was never cleared, so the line
       saying what a reset had done for one player sat under the next player
       picked as though it were theirs. It is shown only under its own
       player now, and dropped by any load for somebody else. */
    let dailyNoteFor = "";
    /* Numbered (3 Oct 2026), as the Missing Pieces lead tabs are: two
       players picked in quick succession sent two reads, and whichever came
       back LAST was drawn — the first player's games under the second one's
       highlighted row. Only the newest read is drawn now. */
    let dailySeq = 0;

    /* The last account's pick, search, note and lists (10 Oct 2026, the bug
       scan). Nothing cleared them, so whoever signed in next on the tab
       opened Daily on the last person's search and highlighted player, with
       a read of theirs still able to land over it. Called by
       resetAccountPanels; enterAdmin's loadDaily then reads afresh. */
    function clearDaily() {
        dailySeq++;
        dailyPlayers = [];
        dailyPicked = null;
        dailyDetail = null;
        dailyNote = "";
        dailyNoteFor = "";
        dailyFailed = "";
        if (dailySearchEl) dailySearchEl.value = "";
        if (dailyPlayersEl) dailyPlayersEl.innerHTML = "";
        if (dailyDetailEl) dailyDetailEl.innerHTML = "";
    }

    async function loadDaily(playerId) {
        if (!dailyPlayersEl) return;
        const seq = ++dailySeq;
        if (String(playerId || "") !== dailyNoteFor) { dailyNote = ""; dailyNoteFor = ""; }
        const used = adminToken;   // see lockOutFor
        try {
            const data = await Api.getDailyPlayers(used, dailySearchEl ? dailySearchEl.value.trim() : "", playerId || "");
            if (seq !== dailySeq) return;
            dailyPlayers = data.players || [];
            dailyDetail = data.detail || null;
            dailyToday = data.today || "";
            dailyFailed = "";
        } catch (err) {
            /* Every error used to land here and draw "Nobody has played a
               daily game yet." — an expired session and a database outage
               both reported as an empty game. The first now gets the
               session-expired login like every other panel; the second says
               it failed, in the list, instead of saying nobody played. */
            if (err && err.status === 401) { lockOutFor(used); return; }
            if (seq !== dailySeq) return;
            dailyPlayers = [];
            dailyDetail = null;
            dailyFailed = (err && err.message) || "Couldn't load the daily games.";
        }
        renderDailyPlayers();
        renderDailyDetail();
    }

    let dailyFailed = "";

    function renderDailyPlayers() {
        if (!dailyPlayersEl) return;
        if (dailyFailed) {
            showLoadFailure(dailyPlayersEl, dailyFailed);
            return;
        }
        dailyPlayersEl.innerHTML = "";

        if (!dailyPlayers.length) {
            const empty = document.createElement("p");
            empty.className = "admin-empty";
            empty.textContent = dailySearchEl && dailySearchEl.value.trim()
                ? "Nobody by that name has played."
                : "Nobody has played a daily game yet.";
            dailyPlayersEl.appendChild(empty);
            return;
        }

        dailyPlayers.forEach(player => {
            const row = document.createElement("button");
            row.type = "button";
            row.className = "chrome-list-row admin-row admin-daily-player";
            if (dailyPicked === player.id) row.classList.add("is-on");

            /* A Discord display name is somebody else's text, so it goes in
               as a text node. Every name on this panel arrives the same way
               and is treated the same way. */
            const info = document.createElement("div");
            info.className = "row-info";

            const heading = document.createElement("h3");
            heading.textContent = player.name;
            info.appendChild(heading);

            const meta = document.createElement("p");
            meta.className = "row-creator";
            const bits = [];
            if (player.days) bits.push(player.days + (player.days === 1 ? " day" : " days") + " scored");
            if (player.lastDay) bits.push("last played " + player.lastDay);
            if (player.pending.length) bits.push(player.pending.length + " reset waiting");
            meta.textContent = bits.join(" · ") || "No scored days";
            info.appendChild(meta);

            row.appendChild(info);

            if (player.pending.length) {
                const flag = document.createElement("span");
                flag.className = "admin-daily-flag";
                flag.textContent = "RESET WAITING";
                row.appendChild(flag);
            }

            row.addEventListener("click", () => {
                dailyPicked = player.id;
                loadDaily(player.id);
            });
            dailyPlayersEl.appendChild(row);
        });
    }

    function renderDailyDetail() {
        if (!dailyDetailEl) return;
        dailyDetailEl.innerHTML = "";

        if (!dailyDetail) {
            const hint = document.createElement("p");
            hint.className = "admin-empty";
            hint.textContent = "Pick a player to see their games.";
            dailyDetailEl.appendChild(hint);
            return;
        }

        const player = dailyPlayers.find(p => p.id === dailyDetail.id);
        const head = document.createElement("div");
        head.className = "admin-daily-head";

        const name = document.createElement("h3");
        name.className = "admin-subheading";
        name.textContent = player ? player.name : "This player";
        head.appendChild(name);

        const when = document.createElement("p");
        when.className = "admin-hint";
        when.textContent = "Today is " + dailyToday + ", counted in UTC — the same day boundary the games use.";
        head.appendChild(when);

        /* What the last action actually did, said where the action was
           taken. A reset has two halves and only one of them has happened
           by the time this appears — a line that says so is the difference
           between a control you trust and one you press twice. */
        if (dailyNote && dailyNoteFor === String(dailyDetail.id)) {
            const note = document.createElement("p");
            note.className = "admin-daily-note";
            note.textContent = dailyNote;
            head.appendChild(note);
        }
        dailyDetailEl.appendChild(head);

        dailyDetail.games.forEach(game => {
            const card = document.createElement("div");
            card.className = "admin-daily-game";

            const title = document.createElement("h4");
            title.className = "admin-daily-game-name";
            title.textContent = game.name;
            card.appendChild(title);

            const state = document.createElement("p");
            state.className = "admin-hint";
            if (game.resetWaiting) {
                state.textContent = "A reset is waiting. It takes effect the next time they open this game.";
            } else if (!game.scored) {
                state.textContent = "Kept in the player's browser — this page cannot see whether they have played today.";
            } else if (game.playedToday) {
                state.textContent = "Played today, " + game.todayPoints + " points" +
                    (game.days ? " · " + game.days + " scored " + (game.days === 1 ? "day" : "days") + " in all" : "");
            } else {
                state.textContent = "Nothing scored today" +
                    (game.days ? " · " + game.days + " scored " + (game.days === 1 ? "day" : "days") + " in all" : "");
            }
            card.appendChild(state);

            const actions = document.createElement("div");
            actions.className = "admin-daily-actions";

            if (game.resetWaiting) {
                const cancel = document.createElement("button");
                cancel.type = "button";
                cancel.className = "admin-action-pill";
                cancel.textContent = "Call it off";
                cancel.addEventListener("click", async () => {
                    cancel.disabled = true;
                    // Held, as the reset below holds it: by the time the
                    // answer is back another player may be picked.
                    const playerId = dailyDetail.id;
                    try {
                        await Api.cancelDailyReset(adminToken, playerId, game.key);
                        dailyNote = "Reset called off — they keep today as it stands.";
                        dailyNoteFor = String(playerId);
                    } catch (err) {
                        if (err.status === 401) { lockOut(); return; }
                        await sayProblem(err.message || "Couldn't call that off — try again.");
                    }
                    // Whoever is picked now, not necessarily this player.
                    loadDaily(dailyPicked || playerId);
                });
                actions.appendChild(cancel);
            } else {
                const reset = document.createElement("button");
                reset.type = "button";
                reset.className = "admin-action-pill admin-pill-solid";
                reset.textContent = "Reset today";
                reset.addEventListener("click", async () => {
                    /* Asked plainly, and the question says which game and
                       whose. A reset is not destructive in the way deleting
                       a maze is, but it does take somebody's score off a
                       board, and that is worth one press of confirmation. */
                    const who = player ? player.name : "this player";
                    /* Written as two whole sentences rather than one glued
                       together from a conditional half: the version that
                       built it up out of clauses read "back? their saved day
                       is cleared" whenever the game had no scored row, which
                       is two of the three. */
                    const what = game.scored
                        ? "Their scored row for today is deleted, and their saved day is cleared the next time they open the game."
                        : "Their saved day is cleared the next time they open the game.";
                    /* The page's own box (30 Sept 2026). The player is
                       held here, not read from dailyDetail after the answer:
                       the box waits, and the reset is for the player it
                       named. */
                    const playerId = dailyDetail.id;
                    if (!await showConfirmDialog(escapeHtml("Give " + who + " today's " + game.name + " back?") + "<br><br>" + escapeHtml(what), { danger: true })) return;
                    reset.disabled = true;
                    try {
                        const out = await Api.resetDailyGame(adminToken, playerId, game.key);
                        dailyNote = out.scoreRowsDeleted
                            ? "Scored row for today deleted. Their saved day clears the next time they open the game."
                            : "Waiting: their saved day clears the next time they open the game.";
                        dailyNoteFor = String(playerId);
                    } catch (err) {
                        if (err.status === 401) { lockOut(); return; }
                        await sayProblem(err.message || "Couldn't reset that — try again.");
                    }
                    loadDaily(dailyPicked || playerId);
                });
                actions.appendChild(reset);
            }

            card.appendChild(actions);
            dailyDetailEl.appendChild(card);
        });

        if (dailyDetail.recent && dailyDetail.recent.length) {
            const head2 = document.createElement("h4");
            head2.className = "admin-daily-game-name";
            head2.textContent = "Recent scored days";
            dailyDetailEl.appendChild(head2);

            const list = document.createElement("ul");
            list.className = "admin-daily-recent";
            dailyDetail.recent.forEach(row => {
                const li = document.createElement("li");
                li.textContent = row.day + " — " + row.points + " points, " + row.solved + " of 5 found";
                list.appendChild(li);
            });
            dailyDetailEl.appendChild(list);
        }
        if (currentUserRole === "owner" && /^guestrat:[0-9]+$/.test(String(dailyDetail.id))) renderGuestRemoval(player);
    }

    /* A GUEST RAT'S SCORES, REMOVED (25 Nov 2026, the owner's; the privacy
       page offers it). Guests have no row on the Players page, where an
       account is forgotten, so it is here; the same player-forget.js does
       it, owner only there too. The count comes first, then the question. */
    function renderGuestRemoval(player) {
        const id = String(dailyDetail.id);
        const who = player ? player.name : "Guest Rat " + id.slice(id.indexOf(":") + 1);
        const card = document.createElement("div");
        card.className = "admin-daily-game";
        const title = document.createElement("h4");
        title.className = "admin-daily-game-name";
        title.textContent = "Remove this guest";
        const hint = document.createElement("p");
        hint.className = "admin-hint";
        hint.textContent = "Deletes every score and game record kept under this number, Pura Panic's included. Owner only.";
        const actions = document.createElement("div");
        actions.className = "admin-daily-actions";
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "admin-action-pill admin-pill-danger";
        btn.textContent = "Remove this guest";
        btn.addEventListener("click", async () => {
            const used = adminToken;   // see lockOutFor
            btn.disabled = true;
            try {
                const found = await Api.forgetPlayerPreview(used, id);
                const c = (found && found.counts) || {};
                const n = k => Number(c[k]) || 0;
                const said = [[n("guess_scores"), "Guess the Maze"], [n("daily_scores"), "Odd One Out"], [n("pura_scores"), "Pura Panic"]]
                    .filter(([k]) => k).map(([k, label]) => label + " scores (" + k + ")");
                if (!await showConfirmDialog(escapeHtml("Remove " + who + "?") + "<br><br>" +
                    escapeHtml((said.length ? said.join(", ") : "No scores") + " and their other game records are deleted. It can't be undone. They can still play again under the same number."), { danger: true })) { btn.disabled = false; return; }
                if (used !== adminToken) return;
                await Api.forgetPlayer(used, id);
                if (used !== adminToken) return;
                await sayProblem(who + " has been removed. The leaderboards catch up within a minute.", "Removed");
            } catch (err) {
                if (err && err.status === 401) { lockOutFor(used); return; }
                if (used !== adminToken) return;
                await sayProblem(err && err.status === 404 ? "Nothing is stored for them any more." : (err && err.message) || "Couldn't remove them. Try again.");
                if (!err || err.status !== 404) { btn.disabled = false; return; }
            }
            if (used !== adminToken) return;
            if (dailyPicked === id) dailyPicked = null;
            loadDaily(dailyPicked);
        });
        actions.appendChild(btn);
        card.append(title, hint, actions);
        dailyDetailEl.appendChild(card);
    }

    if (dailySearchEl) {
        let dailyTimer = null;
        dailySearchEl.addEventListener("input", () => {
            clearTimeout(dailyTimer);
            // A keystroke is not a query: waited out, the way the archive's
            // own search box does it.
            dailyTimer = setTimeout(() => loadDaily(dailyPicked), 220);
        });
    }

    // ---------- bans ----------
    /* The Bans tab (rebuilt 29 Sept 2026). It was a list of addresses
       blocked from the contact form. Bans are site-wide now, with two
       levels and an optional end (see window.AdminBanKit at the top of
       js/admin-players.js for the owner's words for each), and on three
       kinds of target: a Discord account ("player"), an address or IPv6
       /64 typed in or taken from a message ("ip" / "net"), and the network
       a signed-in player last came from, which the server keeps only as a
       hash ("nethash"). This tab lists every one of them, filters them,
       lifts and changes them, and adds a ban on anything; the Players tab
       bans from a player's own row. The two share AdminBanKit for their
       choices and wording, so the sentence an admin says Yes to reads the
       same from either.

       The old bans are still in the list the old way ({ ip, net, reason,
       createdAt, createdBy }, no kind or level); AdminBanKit.normalise
       reads both shapes. */

    const bansFiltersEl = document.getElementById("bans-filters");
    const bansAddEl = document.getElementById("bans-add");
    const bansAddBtn = document.getElementById("bans-add-btn");
    const bansRefreshBtn = document.getElementById("bans-refresh-btn");
    let bansShow = "active";            // active | ended | all
    let bansKind = "all";               // all | player | address | nethash
    const bansEdits = new Map();        // ban id -> the Change form's state
    const bansEditsOpened = new Map();  // ban id -> that state as opened, for "unsaved changes?"
    let bansAddOpened = "";             // the Add a ban form's state as opened, the same
    let bansMsg = null;                 // { text, bad } under the filters
    let bansBusy = false;
    let bansGen = 0;
    let bansAdd = null;                 // the Add a ban form's state, while open
    let bansAddFound = null;            // what the player search found, or a message
    let bansAddGen = 0;
    let bansAddMsg = null;

    const BAN_KINDS = [["all", "All kinds"], ["player", "Accounts"], ["address", "Addresses"], ["nethash", "Players' networks"]];
    const BAN_SHOWS = [["active", "Active"], ["ended", "Expired"], ["all", "All"]];

    const banKit = () => window.AdminBanKit || null;
    const banApiReady = () => typeof Api.createBan === "function" && typeof Api.updateBan === "function" && typeof Api.liftBan === "function";

    async function loadBans() {
        const gen = ++bansGen;
        const acct = accountGen;   // see sameAccount
        const used = adminToken;   // see lockOutFor
        if (bansRefreshBtn) bansRefreshBtn.disabled = true;
        try {
            const data = await Api.getBans(used);
            if (gen !== bansGen || !sameAccount(acct)) return;
            workingBans = Array.isArray(data) ? data : (data && Array.isArray(data.bans) ? data.bans : []);
            bansFailed = "";
            // A Change left open on a ban lifted elsewhere has no row to show it:
            // dropped, so Log out doesn't ask about it (24 Dec 2026, the bug scan).
            if (banKit()) {
                const here = new Set(normalisedBans().map(n => n.id));
                [...bansEdits.keys()].filter(id => !here.has(id)).forEach(id => {
                    if (JSON.stringify(bansEdits.get(id)) !== bansEditsOpened.get(id)) bansSay("The ban you were changing has been lifted by someone else.", true);
                    bansEdits.delete(id);
                });
            }
        } catch (err) {
            if (gen !== bansGen || !sameAccount(acct)) return;
            if (err.status === 401) { lockOutFor(used); return; }
            workingBans = [];
            // "No bans yet." after a failed read would tell an admin the
            // address they banned last week is free to post again.
            bansFailed = err.message || "Couldn't load the ban list.";
        } finally {
            if (gen === bansGen && bansRefreshBtn) bansRefreshBtn.disabled = false;
        }
        renderBansList();
        // Each message row shows Ban or Unban depending on whether its own
        // address is on this list, so those have to be redrawn too.
        renderContactMessagesList();
        // And a Missing Pieces lead's (js/admin-dead-ends.js).
        document.dispatchEvent(new CustomEvent("mazerats:bans-changed"));
    }
    // For the Players tab, after it bans or lifts (js/admin-players.js).
    window.AdminBansReload = () => (adminToken ? loadBans() : null);

    function normalisedBans() {
        const kit = banKit();
        if (!kit) return [];
        return workingBans.map(kit.normalise).filter(Boolean);
    }

    /* Whether a message's sender is caught: an active address ban on the
       address itself, or on the /64 it sits in — the same two things
       "Unban IP" (DELETE ?ip=) lifts. */
    function isBanned(ip) {
        const kit = banKit();
        if (!ip) return false;
        if (!kit) return workingBans.some(ban => ban.ip === ip);
        const now = Date.now();
        return normalisedBans().some(n => kit.catchesIp(n, ip, now));
    }

    let bansFailed = "";

    function bansSay(text, bad) {
        bansMsg = text ? { text, bad: !!bad } : null;
        const el = document.getElementById("bans-status");
        if (el) {
            el.textContent = text || "";
            el.classList.toggle("is-bad", !!bad);
        }
    }

    function renderBanFilters(list) {
        if (!bansFiltersEl) return;
        const kit = banKit();
        const now = Date.now();
        const kindOf = n => (n.kind === "ip" || n.kind === "net" ? "address" : n.kind);
        const inKind = list.filter(n => bansKind === "all" || kindOf(n) === bansKind);
        const counts = {
            active: inKind.filter(n => kit.isActive(n, now)).length,
            ended: inKind.filter(n => !kit.isActive(n, now)).length,
            all: inKind.length
        };
        const seg = (name, options, current, label, n) => `<div class="ctl-seg bn-filter-tabs" role="group" aria-label="${escapeHtml(label)}" data-bans-f="${name}">${options.map(([v, l]) =>
            `<button type="button" class="btn-enter-mini${v === current ? " active" : ""}" data-v="${v}" aria-pressed="${v === current}">${escapeHtml(l)}${n && n[v] ? ` (${n[v]})` : ""}</button>`).join("")}</div>`;
        bansFiltersEl.innerHTML =
            seg("show", BAN_SHOWS, bansShow, "Which bans", counts) +
            seg("kind", BAN_KINDS, bansKind, "What kind") +
            `<p class="ctl-status" id="bans-status" role="status">${bansMsg ? escapeHtml(bansMsg.text) : ""}</p>`;
        const status = document.getElementById("bans-status");
        if (status && bansMsg) status.classList.toggle("is-bad", bansMsg.bad);
    }

    if (bansFiltersEl) {
        bansFiltersEl.addEventListener("click", e => {
            const b = e.target.closest("[data-v]");
            const seg = b && b.closest("[data-bans-f]");
            if (!seg) return;
            if (seg.dataset.bansF === "show") bansShow = b.dataset.v;
            else bansKind = b.dataset.v;
            renderBansList();
        });
    }

    function banRowHtml(n, now) {
        const kit = banKit();
        const active = kit.isActive(n, now);
        const editing = bansEdits.has(n.id);
        const levelChip = n.level
            ? `<span class="de-chip bn-chip-level bn-level-${n.level}" title="${escapeHtml(kit.levelLong(n.level))}">${escapeHtml(kit.levelShort(n.level))}</span>`
            : `<span class="de-chip bn-chip-level" title="${escapeHtml(kit.levelLong(""))}">${escapeHtml(kit.levelShort(""))}</span>`;
        const timeChip = !active
            ? `<span class="de-chip bn-chip-ended">Expired</span>`
            : n.until != null
                ? `<span class="de-chip bn-chip-cooling" title="${escapeHtml(kit.fmtUtc(n.until))}">Cool-down · ${escapeHtml(kit.leftText(n.until - now))}</span>`
                : `<span class="de-chip bn-chip-perm">Permanent</span>`;
        let title = escapeHtml(kit.targetText(n));
        if (n.kind === "player" && n.value) title = `${escapeHtml(n.name || "A player")} <span class="se-mono bn-id" title="${escapeHtml("Discord ID " + n.value)}">${escapeHtml(kit.shortId(n.value))}</span>`;
        else if ((n.kind === "ip" || n.kind === "net") && n.value) title = `<span class="se-mono admin-ban-ip">${escapeHtml(n.value)}</span>`;
        /* The address a network ban was made from (a message's Ban IP
           stores both), or the network an old address ban also caught. */
        const netNote = n.kind === "net" && n.raw.ip && n.raw.ip !== n.value
            ? `<p class="se-when">From the address <span class="se-mono">${escapeHtml(n.raw.ip)}</span></p>`
            : n.kind === "ip" && n.net && n.net !== n.value ? `<p class="se-when" title="An address ban catches the whole network it sits in">Also catches <span class="se-mono">${escapeHtml(n.net)}</span></p>` : "";
        const actions = canWrite() && !editing ? `
                <button type="button" class="btn admin-edit-btn" data-ban-act="change" data-ban-id="${escapeHtml(n.id)}"${active ? "" : ' title="Set a new level or length — it comes back into force"'}>Change</button>
                <button type="button" class="btn admin-delete-btn" data-ban-act="lift" data-ban-id="${escapeHtml(n.id)}">${active ? "Lift" : "Remove"}</button>` : "";
        const form = editing ? `
                ${kit.formHtml(bansEdits.get(n.id), { change: true, ended: !kit.isActive(n, now), now, uid: "bans-edit-" + n.id })}
                <div class="ctl-actions bn-edit-actions">
                    <button type="button" class="ctl-btn bn-write" data-ban-act="change-save" data-ban-id="${escapeHtml(n.id)}"${bansBusy ? " disabled" : ""}>Save change</button>
                    <button type="button" class="ctl-btn" data-ban-act="change-cancel" data-ban-id="${escapeHtml(n.id)}">Cancel</button>
                </div>` : "";
        return `
            <div class="row-info">
                <div class="se-row-head">
                    <h3 class="bn-target">${title}</h3>
                    <span class="de-chip bn-chip-kind">${escapeHtml(kit.kindText(n.kind))}</span>
                    ${levelChip}
                    ${timeChip}
                </div>
                ${netNote}
                ${n.reason ? `<p class="row-creator bn-reason">${escapeHtml(n.reason)}</p>` : ""}
                <p class="se-when">${escapeHtml(kit.untilText(n, now))} <span class="se-sep">·</span> by ${escapeHtml(n.by || "—")}, ${escapeHtml(kit.fmtUtc(n.at))}</p>
                ${form}
            </div>
            ${actions ? `<div class="admin-row-actions">${actions}</div>` : ""}`;
    }

    function renderBansList() {
        renderBansAdd();
        if (bansFailed) {
            if (bansFiltersEl) bansFiltersEl.innerHTML = "";
            showLoadFailure(bansListEl, bansFailed);
            return;
        }
        const kit = banKit();
        if (!kit) {
            bansListEl.innerHTML = '<p class="admin-empty admin-form-error">This copy of the page is out of date. Reload it to see the bans.</p>';
            return;
        }
        const all = normalisedBans();
        renderBanFilters(all);
        const now = Date.now();
        const kindOf = n => (n.kind === "ip" || n.kind === "net" ? "address" : n.kind);
        const shown = all.filter(n =>
            (bansKind === "all" || kindOf(n) === bansKind) &&
            (bansShow === "all" || (bansShow === "active") === kit.isActive(n, now)));
        // What is being typed in a Change form survives the redraw.
        const active = document.activeElement;
        const typing = active && bansListEl.contains(active) && active.dataset.bn
            ? { id: (active.closest("[data-ban-row]") || { dataset: {} }).dataset.banRow, bn: active.dataset.bn } : null;
        bansListEl.innerHTML = "";
        if (!shown.length) {
            const empty = document.createElement("p");
            empty.className = "admin-empty";
            empty.textContent = !all.length ? "No bans yet."
                : bansShow === "active" ? "Nothing in force that matches." : "No bans match that.";
            bansListEl.appendChild(empty);
            return;
        }
        shown.forEach(n => {
            const row = document.createElement("div");
            row.className = "chrome-list-row admin-row bn-row" + (kit.isActive(n, now) ? "" : " is-ended");
            row.dataset.banRow = n.id;
            // Names and addresses: the click breadcrumb says only "button".
            row.setAttribute("data-crumb-private", "");
            row.innerHTML = banRowHtml(n, now);
            const form = row.querySelector("[data-bn-form]");
            if (form) kit.wire(form, bansEdits.get(n.id), null, Date.now);
            bansListEl.appendChild(row);
        });
        if (typing && typing.id) {
            const row = Array.from(bansListEl.querySelectorAll("[data-ban-row]")).find(r => r.dataset.banRow === typing.id);
            const box = row && row.querySelector(`[data-bn="${typing.bn}"]`);
            if (box) box.focus({ preventScroll: true });
        }
    }

    if (bansListEl) {
        bansListEl.addEventListener("click", e => {
            const b = e.target.closest("[data-ban-act]");
            if (!b || b.disabled) return;
            const n = normalisedBans().find(x => x.id === b.dataset.banId);
            if (!n) return;
            const act = b.dataset.banAct;
            if (act === "lift") liftBan(n);
            else if (act === "change") {
                bansEdits.set(n.id, banKit().fresh({ level: n.level || "soft", length: banKit().isActive(n, Date.now()) ? "keep" : "24h", reason: n.reason || "" }));
                bansEditsOpened.set(n.id, JSON.stringify(bansEdits.get(n.id)));
                renderBansList();
            }
            else if (act === "change-cancel") { bansEdits.delete(n.id); renderBansList(); }
            else if (act === "change-save") changeBan(n);
        });
    }

    // Everything the Players tab shows about bans is now out of date too.
    function bansWritten() {
        /* The write is done, so the list this draws has its buttons back (24 Dec
           2026, the bug scan): drawn while bansBusy still stood, an open Change's
           Save and Add a ban's Ban… stayed greyed until Refresh. */
        bansBusy = false;
        if (window.AdminPlayers && typeof window.AdminPlayers.bansChanged === "function") window.AdminPlayers.bansChanged();
        return loadBans();
    }

    async function liftBan(n) {
        const kit = banKit();
        if (bansBusy || !canWrite()) return;
        if (!banApiReady()) { bansSay("Not available yet — reload the page.", true); return; }
        if (!(await showConfirmDialog(kit.liftHtml(n, Date.now())))) return;
        bansBusy = true;
        try {
            await Api.liftBan(adminToken, n.id);
            bansEdits.delete(n.id);
            bansSay((kit.isActive(n, Date.now()) ? "Lifted: " : "Removed: ") + kit.targetText(n) + ".");
            await bansWritten();
        } catch (err) {
            if (err.status === 401) { lockOut(); return; }
            bansSay("Not lifted: " + (err.status === 404 ? "it was already gone." : (err.message || "try again.")), true);
            if (err.status === 404) bansWritten();
        } finally {
            bansBusy = false;
        }
    }

    async function changeBan(n) {
        const kit = banKit();
        const state = bansEdits.get(n.id);
        if (!state || bansBusy || !canWrite()) return;
        if (!banApiReady()) { bansSay("Not available yet — reload the page.", true); return; }
        const choice = kit.read(state, Date.now());
        if (choice.error) { bansSay(choice.error, true); return; }
        if (!(await showConfirmDialog(kit.changeHtml(kit.targetText(n), choice, n)))) return;
        if (bansEdits.get(n.id) !== state) return;
        bansBusy = true;
        try {
            await Api.updateBan(adminToken, kit.putBody(choice, n.id));
            bansEdits.delete(n.id);
            bansSay("Changed: " + kit.targetText(n) + ".");
            await bansWritten();
        } catch (err) {
            if (err.status === 401) { lockOut(); return; }
            // Lifted by someone else: the list is read again, as liftBan does (26 Dec 2026).
            if (err.status === 404) { bansEdits.delete(n.id); bansSay("Not saved: that ban has already been lifted.", true); bansWritten(); return; }
            bansSay("Not saved: " + (err.message || "try again."), true);
        } finally {
            bansBusy = false;
        }
    }

    // ---- Add a ban

    function renderBansAdd() {
        if (!bansAddEl) return;
        const kit = banKit();
        const open = !!(bansAdd && kit && canWrite());
        bansAddEl.hidden = !open;
        if (bansAddBtn) {
            bansAddBtn.hidden = !canWrite() || !kit;
            bansAddBtn.setAttribute("aria-expanded", String(open));
        }
        if (!open) { bansAddEl.innerHTML = ""; return; }
        const s = bansAdd;
        const now = Date.now();
        const typeSeg = `<div class="ctl-seg bn-seg" role="group" aria-label="What to ban" data-add-type>${[["address", "An address (IP or /64)"], ["player", "A player"]].map(([v, l]) =>
            `<button type="button" class="btn-enter-mini${v === s.type ? " active" : ""}" data-v="${v}" aria-pressed="${v === s.type}">${escapeHtml(l)}</button>`).join("")}</div>`;
        let targetPart;
        if (s.type === "address") {
            targetPart = `
                <div class="bn-field">
                    <label class="ctl-label" for="bans-add-ip">Address</label>
                    <input type="text" class="ctl-input" id="bans-add-ip" data-add="ip" maxlength="64" autocomplete="off" spellcheck="false" autocapitalize="off" placeholder="203.0.113.7, or 2001:db8:1:2::/64" value="${escapeHtml(s.ip || "")}">
                    <p class="admin-hint bn-note">An IPv6 address is widened to its /64 by the server, the way a message's ban is: the next address along is the same household.</p>
                </div>`;
        } else if (s.pick) {
            const p = s.pick;
            targetPart = `
                <div class="bn-field">
                    <span class="ctl-label">Player</span>
                    <p class="bn-picked"><strong>${escapeHtml(p.shown)}</strong> <span class="se-mono admin-hint">${escapeHtml(p.id)}</span>
                        <button type="button" class="ctl-btn" data-add-act="unpick">Choose someone else</button></p>
                </div>`;
        } else {
            const found = bansAddFound;
            let results = "";
            if (found && found.message) results = `<p class="admin-hint">${escapeHtml(found.message)}</p>`;
            else if (found && found.list) {
                results = found.list.length ? `<div class="bn-results">${found.list.map(p => `
                    <div class="bn-result">
                        <span><strong>${escapeHtml(p.shown)}</strong> <span class="admin-hint">${p.username ? "@" + escapeHtml(p.username) + " · " : ""}<span class="se-mono">${escapeHtml(p.id)}</span>${p.banned ? " · already banned" : ""}</span></span>
                        <button type="button" class="ctl-btn" data-add-act="pick" data-id="${escapeHtml(p.id)}">Choose</button>
                    </div>`).join("")}</div>` : `<p class="admin-hint">Nobody who has signed in matches that.</p>`;
            }
            targetPart = `
                <div class="bn-field">
                    <label class="ctl-label" for="bans-add-q">Player</label>
                    <div class="ctl-row bn-find-row">
                        <input type="search" class="ctl-input" id="bans-add-q" data-add="q" maxlength="64" autocomplete="off" spellcheck="false" autocapitalize="off" placeholder="A Discord ID, nickname, name or @username" value="${escapeHtml(s.q || "")}">
                        <button type="button" class="ctl-btn" data-add-act="find">Find</button>
                    </div>
                    ${results}
                </div>`;
        }
        const ready = s.type === "address" || !!s.pick;
        bansAddEl.innerHTML = `
            <h4 class="admin-subheading se-sub">Add a ban</h4>
            <div class="bn-field"><span class="ctl-label">Ban</span>${typeSeg}</div>
            ${targetPart}
            ${ready ? kit.formHtml(s.choice, { now, targets: s.type === "player" ? { net: !!(s.pick && s.pick.hasNetHash) } : null, uid: "bans-add" }) : ""}
            <div class="ctl-actions">
                ${ready ? `<button type="button" class="ctl-btn admin-delete-btn bn-write bn-go" data-add-act="go"${bansBusy ? " disabled" : ""}>Ban…</button>` : ""}
                <button type="button" class="ctl-btn" data-add-act="close">Cancel</button>
            </div>
            <p class="ctl-status${bansAddMsg && bansAddMsg.bad ? " is-bad" : ""}" data-add-status role="status">${bansAddMsg ? escapeHtml(bansAddMsg.text) : ""}</p>`;
        const form = bansAddEl.querySelector("[data-bn-form]");
        if (form) kit.wire(form, s.choice, null, Date.now);
    }

    function addSay(text, bad) {
        bansAddMsg = text ? { text, bad: !!bad } : null;
        const el = bansAddEl && bansAddEl.querySelector("[data-add-status]");
        if (el) {
            el.textContent = text || "";
            el.classList.toggle("is-bad", !!bad);
        }
    }

    function openBansAdd(prefill) {
        const kit = banKit();
        if (!kit || !canWrite()) return;
        bansAdd = Object.assign({ type: "address", ip: "", q: "", pick: null, choice: kit.fresh() }, prefill || {});
        bansAddOpened = JSON.stringify(bansAdd);
        bansAddFound = null;
        bansAddMsg = null;
        renderBansAdd();
        const first = bansAddEl.querySelector("[data-add]");
        if (first) first.focus({ preventScroll: true });
    }

    async function findPlayers() {
        const q = String(bansAdd && bansAdd.q || "").trim();
        if (!q) { bansAddFound = { message: "Type a Discord ID or a name first." }; renderBansAdd(); return; }
        if (typeof Api.getPlayers !== "function") { bansAddFound = { message: "This page is out of date. Reload it to use this." }; renderBansAdd(); return; }
        const gen = ++bansAddGen;
        bansAddFound = { message: "Looking…" };
        renderBansAdd();
        try {
            const data = await Api.getPlayers(adminToken, { q, limit: 8 });
            if (gen !== bansAddGen || !bansAdd) return;
            const list = (Array.isArray(data && data.players) ? data.players : []).filter(p => p && p.id).map(p => ({
                id: String(p.id),
                shown: String(p.displayName || p.nick || p.name || p.username || "Someone"),
                username: p.username ? String(p.username) : "",
                hasNetHash: !!p.hasNetHash,
                banned: !!(p.ban && banKit().chip(p.ban, Date.now()))
            }));
            bansAddFound = { list };
        } catch (err) {
            if (gen !== bansAddGen) return;
            if (err.status === 401) { lockOut(); return; }
            bansAddFound = { message: "Couldn't search: " + (err.message || "try again.") };
        }
        renderBansAdd();
    }

    async function addBanGo() {
        const kit = banKit();
        const s = bansAdd;
        if (!s || bansBusy || !canWrite()) return;
        if (!banApiReady()) { addSay("Not available yet — reload the page.", true); return; }
        const choice = kit.read(s.choice, Date.now());
        if (choice.error) { addSay(choice.error, true); return; }
        let bodies;
        let who;
        let extra = "";
        if (s.type === "address") {
            const value = String(s.ip || "").trim().toLowerCase();
            if (!kit.looksLikeAddress(value)) { addSay("That doesn't look like an IP address or an IPv6 /64.", true); return; }
            /* IPv6 as "net": the server bans that address's /64, as the
               hint above says and as the old message ban did. IPv4 is one
               address either way. */
            const kind = value.includes(":") ? "net" : "ip";
            bodies = [Object.assign({ kind, value }, kit.postBody(choice))];
            who = value;
            // IPv4 is one address; an IPv6 one is widened to its /64.
            if (value.includes(":")) extra = " Everyone on that /64 is caught, not only one address.";
        } else {
            const p = s.pick;
            if (!p) { addSay("Choose a player first.", true); return; }
            const t = s.choice.target;
            const wantNet = t === "net" || t === "both";
            if (wantNet && !p.hasNetHash) { addSay(kit.NO_NET, true); return; }
            const kinds = t === "both" ? ["player", "nethash"] : [wantNet ? "nethash" : "player"];
            bodies = kinds.map(kind => Object.assign({ kind, playerId: p.id }, kind === "player" ? { value: p.id } : {}, kit.postBody(choice)));
            who = t === "both" ? `${p.shown}'s account and their network` : wantNet ? `${p.shown}'s network` : `${p.shown}'s account`;
            if (t === "both") extra = " That's two bans, lifted separately.";
        }
        if (!(await showConfirmDialog(kit.summaryHtml(who, choice) + escapeHtml(extra)))) return;
        if (bansAdd !== s || bansBusy) return;
        bansBusy = true;
        addSay("Banning…");
        let done = 0;
        let already = 0;
        let failed = null;
        for (const body of bodies) {
            try {
                await Api.createBan(adminToken, body);
                done++;
            } catch (err) {
                /* Already banned, on an account-and-network ban, is a part
                   that is done, not a stop (5 Oct 2026, the bug scan): after
                   the network half failed once, pressing Ban again hit the
                   account ban it had made, stopped there, and never tried
                   the network. A 409 with no id is "no network on file". */
                if (bodies.length > 1 && err.status === 409 && err.data && err.data.id && !err.data.noNetHash) { already++; continue; }
                failed = { body, err };
                break;
            }
        }
        bansBusy = false;
        if (failed && failed.err.status === 401) {
            // The part that went through is kept, and said, once signed back in.
            if (done) bansSay(`Their account is banned, but not their network: you were signed out. Sign in and press Ban again for the network.`);
            lockOut();
            return;
        }
        if (!failed) {
            bansAdd = null;
            bansSay("Banned: " + who + "." + (already ? ` (${already === 1 ? "One part was" : "Both parts were"} already in place.)` : ""));
        } else {
            // 409 is either "no network on file" (noNetHash) or "already banned".
            const why = failed.err.status === 409 && failed.err.data && failed.err.data.noNetHash ? kit.NO_NET
                : failed.err.status === 409 ? (failed.err.message || "that's already banned.") : (failed.err.message || "try again.");
            addSay(done ? `Their account is banned, but not their network: ${why}` : `Not banned: ${why}`, true);
        }
        if (done) await bansWritten();
        else renderBansAdd();
    }

    if (bansAddBtn) {
        bansAddBtn.addEventListener("click", () => {
            if (bansAdd) { bansAdd = null; renderBansAdd(); }
            else openBansAdd();
        });
    }
    if (bansRefreshBtn) bansRefreshBtn.addEventListener("click", () => { if (adminToken) loadBans(); });
    if (bansAddEl) {
        bansAddEl.addEventListener("input", e => {
            const f = e.target.closest("[data-add]");
            if (f && bansAdd) bansAdd[f.dataset.add] = f.value;
        });
        bansAddEl.addEventListener("keydown", e => {
            if (e.key === "Enter" && e.target.closest('[data-add="q"]')) { e.preventDefault(); findPlayers(); }
        });
        bansAddEl.addEventListener("click", e => {
            if (!bansAdd) return;
            const type = e.target.closest("[data-add-type] [data-v]");
            if (type) {
                if (bansAdd.type !== type.dataset.v) {
                    bansAdd.type = type.dataset.v;
                    bansAdd.choice.target = "account";
                    bansAddMsg = null;
                    renderBansAdd();
                }
                return;
            }
            const b = e.target.closest("[data-add-act]");
            if (!b || b.disabled) return;
            const act = b.dataset.addAct;
            if (act === "find") findPlayers();
            else if (act === "pick") {
                const p = bansAddFound && bansAddFound.list && bansAddFound.list.find(x => x.id === b.dataset.id);
                if (p) { bansAdd.pick = p; bansAdd.choice.target = "account"; bansAddMsg = null; renderBansAdd(); }
            } else if (act === "unpick") { bansAdd.pick = null; renderBansAdd(); }
            else if (act === "close") { bansAdd = null; bansAddFound = null; renderBansAdd(); }
            else if (act === "go") addBanGo();
        });
    }

    /* "Ban IP" on a contact message (29 Sept 2026). It was a prompt() for
       a reason and a ban on the contact form. Now that a ban has a level
       and a length, the Are You Sure? carries the three choices itself, as
       plain selects — the dialog's markup is one paragraph, and selects and
       a text box are allowed in one — read back as they change, since the
       dialog is gone by the time it answers. Permanent and "everything but
       reading" are chosen to begin with: the nearest to what the button
       used to do. */
    let quickBan = null;
    document.addEventListener("input", e => {
        const f = e.target.closest && e.target.closest("[data-quick-ban]");
        if (f && quickBan) quickBan[f.dataset.quickBan] = f.value;
    });
    document.addEventListener("change", e => {
        const f = e.target.closest && e.target.closest("[data-quick-ban]");
        if (f && quickBan) quickBan[f.dataset.quickBan] = f.value;
    });

    /* Also a Missing Pieces lead's Ban IP (30 Sept 2026, through
       window.AdminBanIp). That one was a prompt() promising a ban on "the
       contact form and sending leads" while it posted the old { ip,
       reason }, which bans.js turns into a permanent everything-but-reading
       ban on the whole network — so it borrows this instead, and the admin
       sees and picks what really happens. opts.reason fills the reason box.
       Resolves true once the ban is saved, false otherwise.

       The question names the /64 only for IPv6: an IPv4 ban is on that one
       address (bans.js createNew), and "and its network" promised more. */
    async function banIp(ip, opts) {
        const kit = banKit();
        if (!kit || !banApiReady()) { await sayProblem("This copy of the page is out of date. Reload it to ban."); return false; }
        const mine = { level: "soft", length: "perm", reason: String((opts && opts.reason) || "").slice(0, kit.REASON_MAX) };
        quickBan = mine;
        const lengths = kit.LENGTHS.filter(([v]) => v !== "custom");
        const v6 = ip.includes(":");
        const ok = await showConfirmDialog(
            `Ban <strong>${escapeHtml(ip)}</strong>${v6 ? " (and the rest of its /64 network)" : ""}?` +
            `<span class="bn-quick">` +
            `<label><span class="ctl-label">Level</span><select data-quick-ban="level">${kit.LEVELS.map(([v, l]) => `<option value="${v}"${v === mine.level ? " selected" : ""}>${escapeHtml(l)}</option>`).join("")}</select></label>` +
            `<label><span class="ctl-label">Length</span><select data-quick-ban="length">${lengths.map(([v, l]) => `<option value="${v}"${v === mine.length ? " selected" : ""}>${escapeHtml(l)}</option>`).join("")}</select></label>` +
            `<label><span class="ctl-label">Reason (optional)</span><input type="text" data-quick-ban="reason" maxlength="${kit.REASON_MAX}" autocomplete="off" value="${escapeHtml(mine.reason)}"></label>` +
            `</span>` +
            `<span class="admin-hint bn-quick-note">Everything but reading: they can read the site but not sign in, play or send anything. Whole site: a banned screen on every page but the privacy policy. For a date and time, use Add a ban on the Bans tab.</span>`,
            { danger: true });
        quickBan = null;
        if (!ok) return false;
        const choice = kit.read({ level: mine.level, length: mine.length, reason: mine.reason }, Date.now());
        if (choice.error) { await sayProblem(choice.error); return false; }
        try {
            // "net" for IPv6: its /64, as this button always banned.
            await Api.createBan(adminToken, Object.assign({ kind: v6 ? "net" : "ip", value: ip }, kit.postBody(choice)));
        } catch (err) {
            if (err.status === 401) { lockOut(); return false; }
            await sayProblem(err.message || "Couldn't ban that address — try again.");
            return false;
        }
        // Saved; a list that fails to re-read is not a failed ban.
        try { await bansWritten(); } catch (e) { /* the Bans tab says its own */ }
        return true;
    }

    // A ban half-typed: asked about on log out and on leaving the page.
    function bansDirty() {
        if (bansAdd && JSON.stringify(bansAdd) !== bansAddOpened) return true;
        return [...bansEdits].some(([id, state]) => JSON.stringify(state) !== bansEditsOpened.get(id));
    }

    // A different account signing in on this tab does not inherit these.
    function resetBanForms() {
        bansAdd = null;
        bansAddFound = null;
        bansAddMsg = null;
        bansEdits.clear();
        bansMsg = null;
        renderBansAdd();
    }

    /* "Unban IP" on a message lifts EVERY ban on that address and its
       network — a whole-site ban or a cool-down made from the Bans tab
       included — so it names what it will lift and asks first (29 Sept
       2026). */
    /* Resolves true once the bans are lifted (30 Sept 2026, for a
       Missing Pieces lead's Unban IP — see window.AdminUnbanIp). */
    async function unbanIp(ip) {
        if (bansBusy) return false;
        const kit = banKit();
        const now = Date.now();
        const caught = kit ? normalisedBans().filter(n => kit.catchesIp(n, ip, now)) : [];
        const describe = n => {
            const level = n.level === "full" ? "Whole site" : n.level === "soft" ? "Everything but reading" : "Messages only";
            const end = n.until != null ? `until ${new Date(n.until).toUTCString().replace(/:\d\d GMT$/, " UTC")}` : "permanent";
            const target = n.kind === "net" ? "network" : "address";
            return `<br>· ${escapeHtml(level)}, ${escapeHtml(end)} (on the ${target}${n.reason ? ` — “${escapeHtml(n.reason)}”` : ""})`;
        };
        const message = caught.length
            ? `This lifts ${caught.length === 1 ? "this ban" : `all ${caught.length} of these bans`} on <b>${escapeHtml(ip)}</b> and its network:${caught.map(describe).join("")}`
            : `Lift every ban on <b>${escapeHtml(ip)}</b> and its network?`;
        if (!(await showConfirmDialog(message))) return false;
        bansBusy = true;
        let lifted = false;
        try {
            await Api.deleteBanByIp(adminToken, ip);
            lifted = true;
            await bansWritten();
        } catch (err) {
            if (err.status === 401) { lockOut(); return lifted; }
            await sayProblem(err.message || "Couldn't unban that address — try again.");
        } finally {
            bansBusy = false;
        }
        return lifted;
    }

    if (adminToken) {
        // Re-check the stored token is still valid (and not expired) before
        // trusting it, and recover the username it belongs to.
        Api.verifySession(adminToken).then(result => {
            if (!result) { lockOut(); return; }
            currentUsername = result.username;
            currentUserRole = result.role || "admin";
            // Who this tab belongs to, for the login handler's "is this
            // somebody else?" when the session later runs out.
            lastSignedInAs = result.username;
            // The same backstop as the login form's: said in the panel, not
            // left as an unhandled rejection behind a half-drawn page.
            enterAdmin().catch(err => showLoadBanner("Something went wrong opening the panel: " +
                ((err && err.message) || "unknown error") + ". Reload the page to try again."));
        }, () => {
            /* The check itself failed — the server was unreachable or
               erroring, which says nothing about the session. The token is
               KEPT (lockOut would wipe it) and the login box, which is
               already up, says to reload; signing in again works too. */
            loginError.textContent = "Couldn't reach the server to check your session. Reload the page to try again — you are still signed in.";
            loginError.style.display = "block";
        });
    }
});
