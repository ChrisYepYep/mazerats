/* The Warren's workshop shell (25 Oct 2026; css/warren.css): the section's
   name in the top bar, and the status line along the foot.

   It only WATCHES the page. js/admin.js still decides which section is
   showing (the .active button in #admin-nav), who is signed in (the text of
   #admin-session-user) and when the session ends (the token it keeps in
   localStorage) — this reads those and says them in two more places, so
   none of admin.js's own logic has to know the shell exists. (The token
   itself it now asks admin.js for, through window.AdminToken: see expiry.) */
(function () {
    "use strict";

    const TOKEN_KEY = "mazerats_admin_token";
    const $ = (id) => document.getElementById(id);

    function start() {
        const nav = $("admin-nav");
        const where = $("wr-where");
        const user = $("admin-session-user");
        const who = $("wr-status-who");
        const left = $("wr-status-session");
        const net = $("wr-status-net");
        const content = $("admin-content");

        // The section showing, by its button's own label.
        /* Only while the workshop is showing (26 Oct 2026): the first button
           is marked active before anyone signs in, and the last section's
           stays marked after Log out, so the sign-in screen said "Mazes" (or
           wherever you were) in the top bar and the tab's title. */
        function sayWhere() {
            if (!nav || !where) return;
            const btn = nav.querySelector(".chrome-nav-btn.active"), on = btn && btn.querySelector(".chrome-nav-btn-label");
            const showing = content && content.style.display !== "none";
            const name = on && showing ? on.textContent.trim() : "";
            const sec = btn && btn.closest(".wr-sec");
            where.textContent = "";
            if (name && sec) {
                const s = document.createElement("span");
                s.className = "wr-where-sec";
                s.textContent = sec.querySelector(".wr-sec-label").textContent;
                where.append(s, " ");
            }
            where.append(name);
            document.title = (name ? name + " · " : "") + "The Warren | Maze Rats";
        }
        if (nav) new MutationObserver(sayWhere).observe(nav, { subtree: true, attributes: true, attributeFilter: ["class"] });
        sayWhere();

        /* THE SEVEN SECTIONS (25 Dec 2026): the one holding the page on show is open, its pages under it. Pressing another opens
           the page last used in it, or its first. A shut section adds up its pages' counts, so nothing waiting is out of sight. */
        const LAST = "warren_section_pages";
        const secs = nav ? [...nav.querySelectorAll(".wr-sec")] : [];
        const readLast = () => { try { return JSON.parse(localStorage.getItem(LAST) || "{}") || {}; } catch (e) { return {}; } };
        // Hidden by the attribute (owner-only) or by a role's own rule (css/warren.css), whichever section is open.
        const usable = b => !b.hidden && getComputedStyle(b).display !== "none";
        let openSec = null;
        function drawSecs() {
            const active = nav.querySelector(".chrome-nav-btn.active");
            const mine = active && active.closest(".wr-sec");
            if (mine && mine !== openSec) openSec = mine;
            secs.forEach(sec => {
                const on = sec === openSec;
                sec.classList.toggle("is-open", on);
                sec.querySelector(".wr-sec-btn").setAttribute("aria-expanded", String(on));
                sec.hidden = ![...sec.querySelectorAll(".chrome-nav-btn")].some(usable);
                const n = [...sec.querySelectorAll(".admin-nav-count:not(.admin-nav-count-quiet)")]
                    .reduce((t, c) => t + (c.hidden || c.closest(".chrome-nav-btn").hidden ? 0 : parseInt(c.textContent, 10) || 0), 0);
                const badge = sec.querySelector(".wr-sec-count"), words = n ? String(n) : "";
                if (badge.textContent !== words) badge.textContent = words;
                if (badge.hidden !== !n) badge.hidden = !n;
            });
            if (active && mine) {
                const last = readLast();
                if (last[mine.dataset.sec] !== active.dataset.panel) {
                    last[mine.dataset.sec] = active.dataset.panel;
                    try { localStorage.setItem(LAST, JSON.stringify(last)); } catch (e) { /* this visit only */ }
                }
            }
        }
        if (nav) {
            nav.addEventListener("click", e => {
                const b = e.target.closest(".wr-sec-btn");
                if (!b) return;
                const sec = b.closest(".wr-sec"), pages = [...sec.querySelectorAll(".chrome-nav-btn")].filter(usable);
                if (sec === openSec || !pages.length) return;
                const last = readLast()[sec.dataset.sec];
                (pages.find(p => p.dataset.panel === last) || pages[0]).click();
            });
            new MutationObserver(list => { if (list.some(m => !(m.target.closest ? m.target : m.target.parentElement || nav).closest(".wr-sec-btn"))) drawSecs(); })
                .observe(nav, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ["class", "hidden"] });
            // A role's own rules come with the body's class.
            new MutationObserver(drawSecs).observe(document.body, { attributes: true, attributeFilter: ["class"] });
            drawSecs();
        }

        /* THE TABS inside a page: a [data-wr-tabs="page"] row of [data-wr-tab] buttons over [data-wr-pane="page:tab"] panes, the one
           last used kept in this browser. WarrenTabs.show(page, tab) is how other scripts bring one forward. */
        const TABS = "warren_tabs";
        const readTabs = () => { try { return JSON.parse(localStorage.getItem(TABS) || "{}") || {}; } catch (e) { return {}; } };
        function showTab(group, key) {
            const row = document.querySelector(`[data-wr-tabs="${group}"]`);
            const to = row && row.querySelector(`[data-wr-tab="${key}"]`);
            if (!to) return;
            row.querySelectorAll("[data-wr-tab]").forEach(b => {
                const on = b === to;
                b.classList.toggle("active", on);
                b.setAttribute("aria-selected", String(on));
                b.tabIndex = on ? 0 : -1;
                document.querySelector(`[data-wr-pane="${group}:${b.dataset.wrTab}"]`).hidden = !on;
            });
            const kept = readTabs();
            kept[group] = key;
            try { localStorage.setItem(TABS, JSON.stringify(kept)); } catch (e) { /* this visit only */ }
            // What is sized to its box (the scrollbars, the charts) only listens for this.
            window.dispatchEvent(new Event("resize"));
        }
        window.WarrenTabs = { show: showTab };
        document.querySelectorAll("[data-wr-tabs]").forEach(row => {
            const group = row.dataset.wrTabs, all = [...row.querySelectorAll("[data-wr-tab]")];
            all.forEach((b, i) => {
                const pane = document.querySelector(`[data-wr-pane="${group}:${b.dataset.wrTab}"]`);
                pane.id = pane.id || `wr-pane-${group}-${b.dataset.wrTab}`;
                b.id = b.id || `wr-tab-${group}-${b.dataset.wrTab}`;
                b.setAttribute("aria-controls", pane.id);
                pane.setAttribute("aria-labelledby", b.id);
                b.tabIndex = i ? -1 : 0;
            });
            row.addEventListener("click", e => { const b = e.target.closest("[data-wr-tab]"); if (b) showTab(group, b.dataset.wrTab); });
            row.addEventListener("keydown", e => {
                const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0, i = all.indexOf(e.target);
                if (!step || i < 0) return;
                e.preventDefault();
                const b = all[(i + step + all.length) % all.length];
                showTab(group, b.dataset.wrTab);
                b.focus();
            });
            const kept = readTabs()[group];
            if (kept && all.some(b => b.dataset.wrTab === kept)) showTab(group, kept);
            // A form opened from elsewhere (an article from the log or the prize wheel) brings its own tab with it.
            all.forEach(b => {
                const pane = document.getElementById(b.getAttribute("aria-controls"));
                pane.querySelectorAll("form.admin-form:not(.is-open)").forEach(form => new MutationObserver(() => {
                    if (!form.classList.contains("is-open") || !pane.hidden) return;
                    showTab(group, b.dataset.wrTab);
                    // Its own scroll and focus did nothing while the tab was hidden (26 Dec 2026).
                    form.scrollIntoView({ block: "start" });
                    const first = form.querySelector("input:not([type=hidden]), textarea, select");
                    if (first) first.focus({ preventScroll: true });
                }).observe(form, { attributes: true, attributeFilter: ["class"] }));
            });
        });

        // Who, and as what: the account button's text and its title (the role).
        function sayWho() {
            if (!who || !user) return;
            const name = (user.textContent || "").trim();
            const signedIn = Boolean(name) && content && content.style.display !== "none";
            who.innerHTML = "";
            const dot = document.createElement("span");
            dot.className = "wr-dot" + (signedIn ? "" : " is-out");
            who.appendChild(dot);
            if (!signedIn) { who.appendChild(document.createTextNode("Signed out")); return; }
            who.appendChild(document.createTextNode("Signed in as "));
            const b = document.createElement("b");
            b.textContent = name;
            who.appendChild(b);
            if (user.title) who.appendChild(document.createTextNode(" · " + user.title));
        }
        if (user) new MutationObserver(sayWho).observe(user, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ["title"] });
        if (content) new MutationObserver(() => { sayWhere(); sayWho(); sayLeft(); }).observe(content, { attributes: true, attributeFilter: ["style"] });
        sayWho();

        /* How long the session has left. The token is a JWT and carries its
           own expiry; nothing here checks it is genuine — the server does
           that on every request — it only reads the time on it. */
        /* This tab's own token first (26 Oct 2026): js/admin.js hands it out
           as window.AdminToken. Storage holds whichever tab signed in last —
           another account's token, after a sign-in elsewhere that this tab
           rightly did not adopt — and nothing at all where storage is
           blocked, so read from there the line timed the wrong session or
           none. Storage is only the fallback, for before admin.js is up. */
        function expiry() {
            let token = null;
            if (typeof window.AdminToken === "function") token = window.AdminToken() || null;
            else try { token = localStorage.getItem(TOKEN_KEY); } catch (e) { return null; }
            if (!token || token.split(".").length !== 3) return null;
            try {
                const body = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
                const exp = JSON.parse(atob(body)).exp;
                return typeof exp === "number" ? exp * 1000 : null;
            } catch (e) { return null; }
        }
        function sayLeft() {
            if (!left) return;
            const end = expiry();
            const signedIn = content && content.style.display !== "none";
            if (!end || !signedIn) { left.textContent = ""; left.className = ""; return; }
            const ms = end - Date.now();
            if (ms <= 0) { left.textContent = "Session ended — sign in again"; left.className = "wr-warn"; return; }
            const h = Math.floor(ms / 3600000), m = Math.floor((ms % 3600000) / 60000);
            left.textContent = "Session ends in " + (h ? h + "h " : "") + m + "m";
            // The last half hour, said in amber: a save after it fails.
            left.className = ms < 30 * 60000 ? "wr-warn" : "";
        }
        sayLeft();
        setInterval(sayLeft, 30000);

        function sayNet() {
            if (!net) return;
            net.textContent = navigator.onLine ? "" : "Offline — changes will not save";
            net.className = navigator.onLine ? "" : "wr-warn";
        }
        window.addEventListener("online", sayNet);
        window.addEventListener("offline", sayNet);
        sayNet();

        /* Hiding the rail of sections (18 Dec 2026, the owner's), kept in this
           browser. The button shows only while signed in, as the rail does. */
        const app = $("wr-app"), toggle = $("wr-rail-toggle"), RAIL = "warren_rail_hidden";
        if (app && toggle) {
            let off = false;
            try { off = localStorage.getItem(RAIL) === "1"; } catch (e) { /* storage blocked: shown */ }
            const drawRail = () => {
                app.classList.toggle("wr-rail-off", off);
                toggle.setAttribute("aria-expanded", String(!off));
                toggle.title = off ? "Show the sections panel" : "Hide the sections panel";
                toggle.setAttribute("aria-label", "Sections panel");
                toggle.hidden = !content || content.style.display === "none";
            };
            toggle.addEventListener("click", () => {
                off = !off;
                try { if (off) localStorage.setItem(RAIL, "1"); else localStorage.removeItem(RAIL); } catch (e) { /* this visit only */ }
                drawRail();
                // What is sized to the page (the Hallway log's map, the Origins News preview) only listens for this (18 Dec 2026, the bug scan).
                window.dispatchEvent(new Event("resize"));
            });
            if (content) new MutationObserver(drawRail).observe(content, { attributes: true, attributeFilter: ["style"] });
            drawRail();
        }
    }

    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
    else start();
})();
