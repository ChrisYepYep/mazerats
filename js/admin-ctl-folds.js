/* The Warren's Controls: its large cards folded shut, opened by their title
   (30 Oct 2026, the owner's: "make it so the larger parts are collapsed and
   open up when clicked, like the homepage menu controls, spotlight order,
   and seasonal controls").

   Every wide card in the Controls panel (.ctl-card-wide) gets a title bar
   of its own, a button, that opens and shuts the rest of the card; shut is
   how they start. The card's own top label becomes that title, so it is not
   said twice. Which are open is remembered in this browser only — a
   convenience, nothing the site keeps. The small switch cards (the landing
   page, each game's state) stay as they are: they are one press each.

   THE SWITCHBOARD (12 Dec 2026, the owner's pick): shut, the bar is a row of
   the board like the switches above it: its name, a line saying what is set
   (SUMMARY, kept up to date as the card's own script redraws it), and Edit;
   open, Close. "Folded bars hide things" was the complaint. */
(function () {
    "use strict";
    const KEY = "mazerats_ctl_open";
    // A card with no label of its own of the right kind gets its title here.
    const TITLES = { "skin-preview-card": "Seasonal skin and palette" };
    const text = id => { const e = document.getElementById(id); return e ? e.textContent.replace(/\s+/g, " ").trim() : ""; };
    const shown = e => !!e && !e.hidden && e.style.display !== "none";
    /* What each card has set, in a line, read from what its own script draws
       (nothing here fetches). Empty: the line says nothing. */
    const SUMMARY = {
        "spotlight-order": () => {
            const names = [...document.querySelectorAll("#spotlight-order-list .spot-order-title")].map(e => e.textContent.trim()).filter(Boolean);
            const custom = document.querySelectorAll("#spot-custom-list > li").length;
            if (!names.length) return custom ? `${custom} custom slide${custom === 1 ? "" : "s"}` : "Nothing in the spotlight";
            return `${names.length} slide${names.length === 1 ? "" : "s"} · ${names.join(", ")}`;
        },
        "recent-added-card": () => text("ra-summary"),
        "festive-card": () => text("festive-now"),
        "review-card": () => text("review-now"),
        "menu-layout-card": () => {
            const t = text("menu-layout-now");
            return /as it was built/.test(t) ? "As built" : /as saved/.test(t) ? "Your own layout" : t;
        },
        "skin-preview-card": () => text("skin-site-now"),
        "furni-sidebar": () => {
            const s = document.getElementById("furni-scan-status");
            if (shown(s) && s.textContent.trim()) return text("furni-scan-status");
            return shown(document.getElementById("furni-scan-remote")) ? "Runs on your PC, at localhost:8888" : "Full rescan, find new, unscanned";
        },
        "furni-catalogue-card": () => text("furni-catalogue-status") || "Refreshes itself once a day",
        // Its own headline is put in the bar by js/admin-speed.js (.spd-fold-sum).
        "speed-card": () => {
            const own = document.querySelector("#speed-card .spd-fold-sum");
            if (own && own.textContent.trim()) return "";
            const body = document.getElementById("speed-body");
            return body && body.childElementCount ? "No good check yet" : "";
        }
    };
    const readOpen = () => { try { const v = JSON.parse(localStorage.getItem(KEY) || "[]"); return Array.isArray(v) ? v : []; } catch (e) { return []; } };
    const writeOpen = (list) => { try { localStorage.setItem(KEY, JSON.stringify(list)); } catch (e) { /* private mode */ } };

    function foldable(card) {
        if (!card.id || card.querySelector(":scope > .ctl-fold-head")) return;
        const label = card.querySelector(":scope > .ctl-label");
        const title = TITLES[card.id] || (label ? label.textContent.trim() : "");
        if (!title) return;
        if (label) label.classList.add("ctl-fold-label");
        const head = document.createElement("button");
        head.type = "button";
        head.className = "ctl-fold-head";
        head.innerHTML = '<span class="ctl-fold-title"></span><span class="ctl-fold-sum"></span><span class="ctl-fold-go" aria-hidden="true"></span>';
        head.querySelector(".ctl-fold-title").textContent = title;
        card.insertBefore(head, card.firstChild);
        const sumEl = head.querySelector(".ctl-fold-sum");
        const goEl = head.querySelector(".ctl-fold-go");
        const sum = SUMMARY[card.id];
        let queued = false;
        const resum = () => {
            if (queued || !sum) return;
            queued = true;
            requestAnimationFrame(() => {
                queued = false;
                let s = "";
                try { s = sum() || ""; } catch (e) { s = ""; }
                if (sumEl.textContent !== s) sumEl.textContent = s;
            });
        };
        // The card's own script redraws its parts; the line follows (the bar itself is left out, or it would chase itself).
        if (sum) {
            new MutationObserver(list => { if (list.some(m => !head.contains(m.target))) resum(); })
                .observe(card, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ["style", "hidden"] });
            resum();
        }
        const set = (open, keep) => {
            card.classList.toggle("is-folded", !open);
            head.setAttribute("aria-expanded", String(open));
            goEl.textContent = open ? "Close" : "Edit";
            if (!keep) return;
            const list = readOpen().filter(id => id !== card.id);
            if (open) list.push(card.id);
            writeOpen(list);
        };
        set(readOpen().includes(card.id), false);
        head.addEventListener("click", () => set(card.classList.contains("is-folded"), true));
    }

    document.addEventListener("DOMContentLoaded", () => {
        const panel = document.querySelector('section[data-panel="control"]');
        if (!panel) return;
        panel.querySelectorAll(".ctl-card-wide").forEach(foldable);
    });
})();
