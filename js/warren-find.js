/* The Warren's Find anything (25 Dec 2026, the owner's: "absolutely intuitive"): the button in the top bar, Ctrl+K,
   or / . Every page, tab and setting by the names people use for it, old ones too; choosing one goes there and
   lights it up.

   Each entry: [name, page, tab, the element to light, other words for it]. The page is a .chrome-nav-btn's
   data-panel; one whose button is hidden for this account isn't offered. Add a line here with any new setting. */
(function () {
    "use strict";
    const LIST = [
        ["Event Entries", "entries", "", "", "submissions entrants approve review inbox"],
        ["Prize wheel", "entries", "", "#entries-wheel-btn", "draw winner spin raffle"],
        ["Event results and winners", "entries", "", "[data-tab=results]", "places podium"],
        ["What an event takes, and when", "entries", "", "[data-tab=settings]", "open close entry kind settings"],
        ["Messages", "messages", "", "", "contact us inbox"],
        ["Leads from visitors", "deadends", "leads", "", "missing pieces maze info dead ends"],
        ["Mark what a maze is missing", "deadends", "records", "", "missing pieces records suggestions dead ends"],
        ["Mazes", "rooms", "", "", "rooms archive edit maze"],
        ["Events", "events", "", "", "archive edit event hide"],
        ["Guides", "guides", "", "", "how to"],
        ["Contributors", "console", "", "", "console source credits"],
        ["Furni scan", "furni", "", "#furni-sidebar", "rescan pictures unscanned controls tools"],
        ["Furni Index catalogue", "furni", "", "#furni-catalogue-card", "refresh furniindex controls tools"],
        ["What's New log", "whatsnew", "log", "", "news post note discord amend"],
        ["Articles", "whatsnew", "articles", "", "write article news winner"],
        ["Origins News drafts", "origins", "", "", "habbo article"],
        ["Notifications", "notifications", "", "", "send console alert message everyone"],
        ["Landing page: Soon, Maintenance, Live", "control", "", "#landing-toggle", "site on off switch coming soon controls enter"],
        ["Maintenance message and popup", "control", "", "#landing-toggle", "back in 5 countdown controls"],
        ["Users on the site now", "control", "", "#landing-users", "online visitors count"],
        ["Fallin' Furni on or off", "control", "", "#ff-state-card", "switch beta live level editor controls"],
        ["Fallin' Furni launch date", "control", "", "#ff-launch-at", "leaderboards launch week"],
        ["Pura Panic on or off", "control", "", "#pura-state-card", "switch live maintenance controls"],
        ["Scout's Trail on or off", "control", "", "#rat-state-card", "rat race switch hidden live controls"],
        ["Hallway on or off", "control", "", "#hallway-state-card", "switch editor christmas controls"],
        ["Spotlight", "homepage", "spotlight", "", "landing page slides custom order controls"],
        ["Recently added", "homepage", "recent", "", "pin hide homepage controls"],
        ["Homepage menu", "homepage", "menu", "", "side menu rows order hide controls"],
        ["Seasonal skins and dates", "seasonal", "skins", "", "christmas halloween vice gta preview schedule controls"],
        ["Palette", "seasonal", "skins", "#theme-toggle", "theme colour classic purple frost crimson saved controls"],
        ["Christmas messages", "seasonal", "christmas", "", "popup pop-up festive controls"],
        ["Year in Review", "seasonal", "review", "#review-card", "2026 show controls"],
        ["One more thing", "seasonal", "review", "#one-more-card", "ec hosts review controls"],
        ["Recolour", "recolour", "", "", "colours palette editor make theme"],
        ["Daily games: give a day back", "daily", "", "[data-daily-tab=players]", "reset guess the maze odd one out player"],
        ["Daily games: Discord posts", "daily", "", "[data-daily-tab=posts]", "post webhook leaderboard guess odd"],
        ["Fallin' Furni stats", "ffdata", "overview", "", "runs charts"],
        ["Fallin' Furni levels", "ffdata", "levels", "", "clear rate"],
        ["Fallin' Furni players", "ffdata", "players", "", ""],
        ["Fallin' Furni addresses", "ffdata", "addresses", "", "ip shared accounts"],
        ["Fallin' Furni runs", "ffdata", "runs", "", "rounds"],
        ["Pura Panic scores to look at", "puradata", "overview", "#pura-flags", "flags cheating"],
        ["Pura Panic leaderboard", "puradata", "board", "", "top ten scores"],
        ["Pura Panic players", "puradata", "players", "", ""],
        ["Pura Panic games", "puradata", "games", "", "runs"],
        ["Hallway stats", "hallwaydata", "", "", "lost property searches hiding spots ducks coins"],
        ["Atlas map editor", "wizard", "", "#wiz-admin-editor", "wizard sorcerer albus"],
        ["Atlas rooms", "wizard", "rooms", "", "wizard"],
        ["Atlas secret passages", "wizard", "secrets", "", "wizard words"],
        ["Atlas map settings", "wizard", "map", "", "wizard parchment footprint zoom"],
        ["Atlas GIF maker", "wizard", "gif", "", "wizard animation"],
        ["Players", "players", "", "", "nickname accounts beta tester csv discord"],
        ["Bans and cool-downs", "bans", "", "", "block ip"],
        ["Activity", "activity", "", "", "visitors stats sessions admin log analytics"],
        ["Admins", "admins", "", "", "accounts roles password"],
        ["Errors", "errors", "errors", "", "bugs broken site health"],
        ["Speed on a phone", "errors", "speed", "", "pagespeed google measure slow controls tools"],
        ["Image Hosting", "hosting", "", "", "upload picture link folder"],
        ["EC Shop", "ecshop", "", "", "product codes password"],
        ["Flowcharts", "flowcharts", "", "", "route map hunt teleports"]
    ];
    const $ = id => document.getElementById(id);
    const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
    const plain = s => s.toLowerCase().replace(/[’']/g, "");
    let box = null, back = null, hits = [], at = 0;

    const navBtn = page => document.querySelector(`#admin-nav .chrome-nav-btn[data-panel="${page}"]`);
    // Hidden by the attribute (owner-only) or the stylesheet (a role's), but not by its section being shut.
    const offered = page => { const b = navBtn(page); return !!b && !b.hidden && getComputedStyle(b).display !== "none"; };
    // Nor a page's own tab that this role isn't shown.
    const tabOffered = e => { const t = e[2] && document.querySelector(`[data-wr-tabs="${e[1]}"] [data-wr-tab="${e[2]}"]`); return !t || getComputedStyle(t).display !== "none"; };
    function where(e) {
        const b = navBtn(e[1]), sec = b.closest(".wr-sec").querySelector(".wr-sec-label").textContent;
        const tab = e[2] && document.querySelector(`[data-wr-tabs="${e[1]}"] [data-wr-tab="${e[2]}"]`);
        return [sec, b.querySelector(".chrome-nav-btn-label").textContent, tab && tab.textContent].filter(Boolean).join(" › ");
    }

    // Every word typed has to be in it; a name that starts with what was typed comes first, then names, then other words.
    function search(q) {
        const words = plain(q).split(/\s+/).filter(Boolean);
        return LIST.filter(e => offered(e[1]) && tabOffered(e)).map((e, i) => {
            const name = plain(e[0]), all = `${name} ${plain(where(e))} ${e[4]}`;
            if (!words.every(w => all.includes(w))) return null;
            const typed = words.join(" ");
            return { e, i, rank: name.startsWith(typed) ? 0 : words.every(w => name.includes(w)) ? 1 : 2 };
        }).filter(Boolean).sort((a, b) => a.rank - b.rank || a.i - b.i).map(h => h.e);
    }

    function paint() {
        const list = $("wr-find-list");
        list.innerHTML = hits.length
            ? hits.map((e, i) => `<li role="option" id="wr-find-${i}" aria-selected="${i === at}" data-i="${i}"><b>${esc(e[0])}</b><span>${esc(where(e))}</span></li>`).join("")
            : '<li class="wr-find-none">Nothing by that name. Try another word for it.</li>';
        $("wr-find-input").setAttribute("aria-activedescendant", hits.length ? `wr-find-${at}` : "");
        const on = list.querySelector('[aria-selected="true"]');
        if (on) on.scrollIntoView({ block: "nearest" });
    }

    function shut() {
        if (!box || box.hidden) return;
        box.hidden = true;
        if (back && back.isConnected) back.focus();
        back = null;
    }

    // Not from under a box the page has put up, nor off a hidden page.
    function land(el) {
        if (!el || !el.offsetParent || document.querySelector(".modal-overlay.open")) return;
        if (!el.matches("button, a[href], input, select, textarea, [tabindex]")) el.tabIndex = -1;
        el.focus({ preventScroll: true });
    }

    async function go(e) {
        back = null;
        shut();
        navBtn(e[1]).click();
        if (e[2] && window.WarrenTabs) window.WarrenTabs.show(e[1], e[2]);
        /* Focus goes where it went (26 Dec 2026, the bug scan: it fell to the
           top of the page): the page's tab, or its heading. */
        land(e[2] && document.querySelector(`[data-wr-tabs="${e[1]}"] [data-wr-tab="${e[2]}"]`) || document.querySelector(`.admin-panel[data-panel="${e[1]}"] .admin-panel-title`));
        let el = e[3] && document.querySelector(`.admin-panel[data-panel="${e[1]}"] ${e[3]}`);
        if (!el) return;
        // One of a page's own tabs: pressed, not lit.
        if (el.getAttribute("role") === "tab") { el.click(); land(el); return; }
        const pane = el.closest('[role="tabpanel"][hidden]');
        if (pane) { const t = document.querySelector(`[aria-controls="${pane.id}"]`); if (t) t.click(); }
        await new Promise(r => setTimeout(r, 120));
        if (!el.offsetParent) return;
        el.scrollIntoView({ block: "center" });
        land(el);
        el.classList.remove("wr-lit");
        void el.offsetWidth;
        el.classList.add("wr-lit");
        setTimeout(() => el.classList.remove("wr-lit"), 2200);
    }

    function build() {
        box = document.createElement("div");
        box.className = "wr-find wr-ui";
        box.hidden = true;
        box.innerHTML = `<div class="wr-find-box" role="dialog" aria-modal="true" aria-label="Find anything">
            <input type="search" id="wr-find-input" placeholder="Find a page or setting…" autocomplete="off" spellcheck="false" role="combobox" aria-expanded="true" aria-controls="wr-find-list" aria-label="Find a page or setting">
            <ul id="wr-find-list" role="listbox" aria-label="Pages and settings"></ul></div>`;
        $("wr-app").appendChild(box);
        const input = $("wr-find-input");
        input.addEventListener("input", () => { hits = search(input.value); at = 0; paint(); });
        box.addEventListener("keydown", ev => {
            if (ev.key === "Escape") { ev.preventDefault(); ev.stopPropagation(); shut(); }
            else if (ev.key === "Tab") ev.preventDefault();      // the list is worked with the arrows
            else if ((ev.key === "ArrowDown" || ev.key === "ArrowUp") && hits.length) { ev.preventDefault(); at = (at + (ev.key === "ArrowDown" ? 1 : -1) + hits.length) % hits.length; paint(); }
            else if (ev.key === "Enter" && hits[at]) { ev.preventDefault(); go(hits[at]); }
        });
        box.addEventListener("click", ev => {
            if (ev.target === box) { shut(); return; }
            const li = ev.target.closest("li[data-i]");
            if (li) go(hits[Number(li.dataset.i)]);
        });
    }

    const signedIn = () => { const c = $("admin-content"); return !!c && c.style.display !== "none"; };
    function open() {
        if (!signedIn()) return;
        if (!box) build();
        if (!box.hidden) return;
        back = document.activeElement;
        box.hidden = false;
        const input = $("wr-find-input");
        input.value = "";
        hits = search("");
        at = 0;
        paint();
        input.focus();
    }

    document.addEventListener("DOMContentLoaded", () => {
        const btn = $("wr-find-btn"), content = $("admin-content");
        if (!btn || !content) return;
        btn.addEventListener("click", open);
        const draw = () => { btn.hidden = !signedIn(); if (!signedIn()) shut(); };
        new MutationObserver(draw).observe(content, { attributes: true, attributeFilter: ["style"] });
        draw();
        document.addEventListener("keydown", ev => {
            const typing = ev.target.closest && ev.target.closest("input, textarea, select, [contenteditable='true']");
            const k = (ev.ctrlKey || ev.metaKey) && !ev.altKey && !ev.shiftKey && ev.key.toLowerCase() === "k";
            const slash = ev.key === "/" && !typing && !ev.ctrlKey && !ev.metaKey && !ev.altKey;
            /* Not over a box that is already open (a confirm, the sign-in), nor behind
               a picture full size, the Prize Wheel or the Atlas expanded, nor for a key
               a text box has used (Ctrl+K is its link; 26 Dec 2026). */
            if (ev.defaultPrevented || (!k && !slash) || !signedIn() || document.body.classList.contains("admin-wiz-expanded") || document.querySelector(".modal-overlay.open, .lightbox-overlay.open") || (window.PrizeWheel && window.PrizeWheel.isOpen())) return;
            ev.preventDefault();
            open();
        });
    });
})();
