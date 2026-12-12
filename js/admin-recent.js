/* ===========================================================
   Maze Rats — Recently added, by hand  (warren.html, Controls ›
   Recently added, #recent-added-card; 12 Dec 2026, the owner's)

   The homepage's opening view fills Recently added with the newest four
   on What's New by itself (recentAddedItems in js/home.js). Here the owner
   can:

     PIN    keep something there, ahead of the newest, until unpinned:
            from its row, from the Add search (anything in the archive, old
            or new), or from What's New's log (js/admin-whats-new.js);
     ORDER  the pinned ones, by dragging or the arrows; dragging a newest
            one into the pinned places pins it there;
     HIDE   keep something off Recently added (What's New still lists it).

   Each press saves at once (settings.recentAdded, netlify/functions/
   settings.js), over the copy it read: someone else's save in between is
   refused there, and their copy loaded here.

   The four drawn here are worked out as the homepage works them out, near
   enough, from What's New's own records (window.AdminWhatsNew.pool): the
   homepage also files by the reader's own day, and skips anything On now
   when there is no spotlight.
   =========================================================== */
(function () {
    "use strict";

    const SLOTS = 4;
    const NEXT = 2;            // the next in line, drawn dim below the four
    const BACKFILL = "2026-08-21";

    const $ = id => document.getElementById(id);
    const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    const get = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
    const token = () => (typeof window.AdminToken === "function" ? window.AdminToken() : "") || get("mazerats_admin_token");
    function canWrite() {
        let r = "";
        try { r = typeof window.AdminRole === "function" ? String(window.AdminRole() || "") : ""; } catch (e) { r = ""; }
        if (r) return r === "owner" || r === "admin";
        return !document.body.classList.contains("is-viewer");
    }

    let state = { pins: [], hidden: [] };
    let savedAt = "";
    let loaded = false;
    let saving = false;
    let query = "";
    let dragKey = "";

    const dayOf = v => String(v || "").slice(0, 10);
    function shortDay(day) {
        const d = new Date(dayOf(day) + "T12:00:00Z");
        if (isNaN(d)) return "";
        const thisYear = d.getUTCFullYear() === new Date().getUTCFullYear();
        return d.toLocaleDateString("en-GB", Object.assign({ day: "numeric", month: "short", timeZone: "UTC" }, thisYear ? {} : { year: "numeric" }));
    }
    function ago(iso) {
        const t = Date.parse(iso);
        if (isNaN(t)) return "";
        const days = Math.floor((Date.now() - t) / 86400000);
        return days <= 0 ? "today" : days === 1 ? "yesterday" : `${days} days ago`;
    }
    // A small copy through the image CDN, as the homepage's cards ask (imgCdn in js/site.js): the originals are megabytes.
    const small = path => {
        if (!path || /^(data:|https?:)/.test(path)) return path || "";
        const url = path[0] === "/" ? path : "/" + path;
        return "/.netlify/images?" + new URLSearchParams({ url, w: "128", h: "80", fit: "cover", q: "70" }).toString();
    };
    const picOf = r => {
        if (!r) return "";
        if (typeof r.thumb === "string" && r.thumb) return small(r.thumb);
        const g = Array.isArray(r.gallery) ? r.gallery[0] : null;
        return small((g && (typeof g === "string" ? g : g.image)) || "");
    };

    /* Every record Recently added could show, keyed as js/home.js keys
       them, with the day it reached What's New ("added"). */
    function records() {
        const pool = window.AdminWhatsNew && window.AdminWhatsNew.pool();
        if (!pool) return null;
        const out = [];
        const now = Date.now();
        const ov = k => pool.overrides.get(k) || null;
        const addedDay = (k, auto) => {
            const o = ov(k);
            return o && o.day && (!o.activity || o.activity === "added") ? o.day : auto;
        };
        const inWindow = r => {
            const from = Date.parse(r.spotlightFrom || ""), until = Date.parse(r.spotlightUntil || "");
            return (isNaN(from) || from <= now) && (isNaN(until) || until > now);
        };
        pool.rooms.forEach(r => {
            if (!r || !r.id) return;
            if ((Array.isArray(r.tags) ? r.tags : []).some(t => String(t).trim().toLowerCase() === "hallway")) return;
            const key = "maze:" + r.id;
            out.push({ key, kind: "Maze", name: r.name || r.id, by: r.creator || "", pic: picOf(r),
                day: addedDay(key, dayOf(r.createdAt || BACKFILL)), stamp: String(r.createdAt || ""),
                wnHidden: !!(ov(key) && ov(key).hidden), spot: false });
        });
        pool.events.forEach(e => {
            if (!e || !e.id) return;
            const key = "event:" + e.id;
            out.push({ key, kind: "Event", name: e.title || e.id, by: e.host || "", pic: picOf(e),
                day: addedDay(key, dayOf(e.createdAt || BACKFILL)), stamp: String(e.createdAt || ""),
                wnHidden: !!(ov(key) && ov(key).hidden), spot: e.spotlight === true && !!picOf(e) && inWindow(e) });
        });
        pool.guides.forEach(g => {
            if (!g || !g.id || g.status !== "published" || !g.publishedAt) return;
            const key = "guide:" + g.id;
            out.push({ key, kind: "Guide", name: g.title || g.id, by: "", pic: picOf(g),
                day: dayOf(g.publishedAt), stamp: String(g.publishedAt),
                wnHidden: !!(ov(key) && ov(key).hidden), spot: false });
        });
        pool.articles.forEach(a => {
            if (!a || !a.id || a.status !== "published" || !a.publishedAt) return;
            const wn = a.wn && typeof a.wn === "object" ? a.wn : {};
            out.push({ key: "article:" + a.id, kind: "Article", name: a.title || a.id, by: a.author || "", pic: picOf(a),
                day: /^\d{4}-\d{2}-\d{2}$/.test(wn.day || "") ? wn.day : dayOf(a.publishedAt), stamp: String(a.publishedAt),
                wnHidden: wn.hidden === true, spot: a.spotlight === true && inWindow(a) });
        });
        return out.sort((a, b) => b.day.localeCompare(a.day) || b.stamp.localeCompare(a.stamp));
    }

    // The four (and the next in line) as the homepage will draw them.
    function lineUp(all) {
        const byKey = new Map(all.map(r => [r.key, r]));
        const pinKeys = state.pins.map(p => p.key);
        const pinned = state.pins.map(p => ({ ...(byKey.get(p.key) || { key: p.key, kind: "", name: "(gone from the archive)", gone: true }), pinnedAt: p.at, pinned: true }));
        const live = pinned.filter(p => !p.gone);
        const hidden = new Set(state.hidden);
        /* Newest first, as the homepage walks them. One the spotlight shows is
           skipped there, but drawn here in its place, marked (12 Dec 2026,
           the owner's: it had only a line under the list), so it can be
           pinned in. */
        const auto = all.filter(r => !r.wnHidden && !hidden.has(r.key) && !pinKeys.includes(r.key));
        const room = Math.max(0, SLOTS - live.length);
        const shown = live.slice(), next = [];
        let filled = 0;
        for (const r of auto) {
            if (filled < room) {
                shown.push(r.spot ? { ...r, skip: true } : r);
                if (!r.spot) filled++;
            } else if (!r.spot) {
                next.push(r);
                if (next.length >= NEXT) break;
            }
        }
        return { pinned, shown, next };
    }

    // ------------------------------------------------------------ saving

    function say(text, bad) {
        const el = $("ra-status");
        if (!el) return;
        el.textContent = text || "";
        el.style.display = text ? "" : "none";
        el.classList.toggle("is-error", !!bad);
    }
    async function save(next, done) {
        const t = token();
        if (!t) { say("Sign in first.", true); return false; }
        if (!canWrite()) { say("View-only accounts can't change this.", true); return false; }
        saving = true;
        paint();
        try {
            const s = await Api.updateSiteSettings(t, { recentAdded: next, recentAddedBase: savedAt });
            state = s && s.recentAdded ? s.recentAdded : next;
            if (s && typeof s.recentAddedAt === "string") savedAt = s.recentAddedAt;
            saving = false;
            say(done || "Saved. The homepage shows it on its next load.");
        } catch (e) {
            saving = false;
            if (e && e.status === 409 && e.data && e.data.recentAdded) {
                state = e.data.recentAdded;
                savedAt = typeof e.data.recentAddedAt === "string" ? e.data.recentAddedAt : "";
                say("Not saved: someone else changed Recently added first. Theirs is loaded below; press again to change it.", true);
            } else if (e && e.status === 401) {
                say("Not saved: your session had expired. Sign in, then try again.", true);
                if (typeof window.AdminLockOut === "function") window.AdminLockOut();
            } else {
                say((e && e.message) || "Couldn't save. Try again.", true);
            }
        }
        paint();
        document.dispatchEvent(new CustomEvent("admin:recent-changed"));
        return true;
    }
    const nameOf = key => { const all = records() || []; const r = all.find(x => x.key === key); return r ? r.name : "That"; };
    function pin(key, at) {
        if (state.pins.some(p => p.key === key)) return;
        if (state.pins.length >= SLOTS) { say(`All ${SLOTS} places are pinned. Unpin one first.`, true); return; }
        const pins = state.pins.slice();
        pins.splice(at === undefined ? pins.length : Math.min(at, pins.length), 0, { key, at: new Date().toISOString() });
        save({ pins, hidden: state.hidden.filter(k => k !== key) }, `${nameOf(key)} is pinned.`);
    }
    function unpin(key) {
        save({ pins: state.pins.filter(p => p.key !== key), hidden: state.hidden }, `${nameOf(key)} is unpinned.`);
    }
    function hide(key) {
        save({ pins: state.pins.filter(p => p.key !== key), hidden: state.hidden.concat(key) }, `${nameOf(key)} is off Recently added.`);
    }
    function show(key) {
        save({ pins: state.pins, hidden: state.hidden.filter(k => k !== key) }, `${nameOf(key)} can show on Recently added again.`);
    }
    function move(key, to) {
        const pins = state.pins.slice();
        const from = pins.findIndex(p => p.key === key);
        if (from < 0 || to < 0 || to >= pins.length || to === from) return;
        const [p] = pins.splice(from, 1);
        pins.splice(to, 0, p);
        save({ pins, hidden: state.hidden }, "Order saved.");
    }

    // ------------------------------------------------------------ drawing

    function rowHtml(r, i, opts) {
        const write = loaded && canWrite() && !saving;
        const dis = write ? "" : " disabled";
        const when = r.gone ? "" : r.pinned ? `pinned ${ago(r.pinnedAt)}` : `${r.kind === "Article" ? "published" : "added"} ${shortDay(r.day)}`;
        const tag = opts.next ? `<span class="ra-tag is-next">Next</span>`
            : r.skip ? `<span class="ra-tag is-spot" title="The homepage skips it while the spotlight shows it, and takes the next one. Pin it to show it anyway.">In spotlight · skipped</span>`
            : r.pinned ? `<span class="ra-tag is-pin">Pinned</span>` : `<span class="ra-tag">Newest</span>`;
        const pinCount = state.pins.length;
        return `
            <li class="ra-row${opts.next ? " is-next" : ""}${r.skip ? " is-skip" : ""}${r.gone ? " is-gone" : ""}" data-key="${esc(r.key)}" data-place="${i}">
                <span class="ra-grip"${write && !opts.next ? ` draggable="true" title="Drag to set the order"` : ""} aria-hidden="true">&#9776;</span>
                <span class="ra-pic"${r.pic ? ` style="background-image:url('${esc(r.pic)}')"` : ""}></span>
                <span class="ra-what">${tag}<span class="ra-name">${esc(r.name)}</span>
                    <span class="ra-meta">${esc([r.kind, r.by ? "by " + r.by : "", when].filter(Boolean).join(" · "))}</span></span>
                <span class="ra-acts">
                    ${r.pinned ? `
                    <button type="button" class="ctl-btn" data-ra="up" aria-label="Move ${esc(r.name)} up"${dis || i === 0 ? " disabled" : ""}>&#9650;</button>
                    <button type="button" class="ctl-btn" data-ra="down" aria-label="Move ${esc(r.name)} down"${dis || i >= pinCount - 1 ? " disabled" : ""}>&#9660;</button>
                    <button type="button" class="ctl-btn is-on" data-ra="unpin" aria-pressed="true"${dis}>Pinned</button>`
                    : `<button type="button" class="ctl-btn" data-ra="pin" aria-pressed="false"${dis}>Pin</button>`}
                    ${r.gone ? "" : `<button type="button" class="ctl-btn" data-ra="hide"${dis}>Hide</button>`}
                </span>
            </li>`;
    }

    function paint() {
        const card = $("recent-added-card");
        if (!card) return;
        const list = $("ra-slots"), hiddenEl = $("ra-hidden"), addList = $("ra-add-results");
        const all = records();
        if (!loaded || !all) {
            list.innerHTML = `<li class="admin-hint">Reading the archive…</li>`;
            return;
        }
        const { pinned, shown, next } = lineUp(all);
        const gone = pinned.filter(p => p.gone);
        list.innerHTML = shown.concat(gone).map((r, i) => rowHtml(r, i, {})).join("")
            + next.map((r, i) => rowHtml(r, i, { next: true })).join("");

        const byKey = new Map(all.map(r => [r.key, r]));
        const write = loaded && canWrite() && !saving;
        hiddenEl.innerHTML = state.hidden.length
            ? `<span class="ctl-sublabel">Hidden from Recently added</span>` + state.hidden.map(k => {
                const r = byKey.get(k);
                return `<span class="ra-chip" data-key="${esc(k)}">${esc(r ? `${r.name} (${r.kind.toLowerCase()})` : k)}<button type="button" class="ra-chip-x" data-ra="show" aria-label="Show ${esc(r ? r.name : k)} again"${write ? "" : " disabled"}>Show</button></span>`;
            }).join("")
            : "";

        const q = query.trim().toLowerCase();
        if (!q) { addList.innerHTML = ""; addList.hidden = true; }
        else {
            const pinKeys = new Set(state.pins.map(p => p.key));
            const hits = all.filter(r => `${r.name} ${r.by} ${r.kind}`.toLowerCase().includes(q)).slice(0, 8);
            addList.hidden = false;
            addList.innerHTML = hits.length ? hits.map(r => `
                <li><button type="button" class="ra-hit" data-ra="add" data-key="${esc(r.key)}"${write && !pinKeys.has(r.key) ? "" : " disabled"}>
                    <span class="ra-pic"${r.pic ? ` style="background-image:url('${esc(r.pic)}')"` : ""}></span>
                    <span class="ra-what"><span class="ra-name">${esc(r.name)}</span><span class="ra-meta">${esc([r.kind, r.by ? "by " + r.by : "", shortDay(r.day)].filter(Boolean).join(" · "))}${pinKeys.has(r.key) ? " · pinned" : ""}</span></span>
                    <span class="ra-add-go">${pinKeys.has(r.key) ? "Pinned" : "Pin"}</span></button></li>`).join("")
                : `<li class="admin-hint">Nothing in the archive matches that.</li>`;
        }
        const sum = $("ra-summary");
        if (sum) sum.textContent = `${state.pins.length ? `${state.pins.length} pinned` : "Nothing pinned"}, the rest the newest${state.hidden.length ? ` · ${state.hidden.length} hidden` : ""}.`;
    }

    // ------------------------------------------------------------ reading

    async function load() {
        try {
            let s;
            if (typeof window.AdminFreshSettings === "function") s = await window.AdminFreshSettings(30000);
            else {
                const res = await fetch("/.netlify/functions/settings?fresh=" + Date.now(), { cache: "no-store" });
                if (!res.ok) throw new Error("settings " + res.status);
                s = await res.json();
            }
            if (s && s.recentAdded && Array.isArray(s.recentAdded.pins)) state = s.recentAdded;
            savedAt = s && typeof s.recentAddedAt === "string" ? s.recentAddedAt : "";
            loaded = true;
        } catch (e) {
            say("Couldn't read the settings. Reload to try again.", true);
        }
        paint();
        // What's New's records, whose files come with its section (PANEL_FILES in js/admin.js).
        try { if (typeof window.AdminLoadPanelFiles === "function") await window.AdminLoadPanelFiles("whatsnew"); } catch (e) { say(e.message, true); }
        if (window.AdminArticles && window.AdminArticles.prime) {
            window.AdminArticles.prime();
            if (window.AdminArticles.onChange) window.AdminArticles.onChange(paint);
        }
        if (window.AdminWhatsNew) window.AdminWhatsNew.prime();
        paint();
        document.dispatchEvent(new CustomEvent("admin:recent-changed"));
    }

    window.AdminRecent = {
        loaded: () => loaded,
        busy: () => saving,
        canWrite,
        isPinned: key => state.pins.some(p => p.key === key),
        isHidden: key => state.hidden.includes(key),
        // The What's New log's buttons (js/admin-whats-new.js).
        toggle(key, what) {
            if (!loaded || saving) return;
            if (what === "pin") (state.pins.some(p => p.key === key) ? unpin : pin)(key);
            else if (what === "hide") (state.hidden.includes(key) ? show : hide)(key);
        }
    };

    document.addEventListener("DOMContentLoaded", () => {
        const card = $("recent-added-card");
        if (!card) return;
        const list = $("ra-slots");
        card.addEventListener("click", e => {
            const b = e.target.closest("[data-ra]");
            if (!b || b.disabled || saving) return;
            const key = b.dataset.key || (b.closest("[data-key]") || {}).dataset.key;
            if (!key) return;
            const place = state.pins.findIndex(p => p.key === key);
            ({
                pin: () => pin(key),
                unpin: () => unpin(key),
                hide: () => hide(key),
                show: () => show(key),
                up: () => move(key, place - 1),
                down: () => move(key, place + 1),
                add: () => { pin(key); query = ""; $("ra-add").value = ""; }
            }[b.dataset.ra] || (() => {}))();
        });
        $("ra-add").addEventListener("input", e => { query = e.target.value; paint(); });

        // Dragging: onto a place among the pinned (or just after them) pins it there.
        list.addEventListener("dragstart", e => {
            const row = e.target.closest(".ra-row");
            if (!row || !e.target.classList.contains("ra-grip")) return;
            dragKey = row.dataset.key;
            try { e.dataTransfer.setData("text/plain", dragKey); e.dataTransfer.effectAllowed = "move"; } catch (err) { /* old browser */ }
            requestAnimationFrame(() => row.classList.add("is-dragging"));
        });
        const mark = row => list.querySelectorAll(".ra-row").forEach(r => r.classList.toggle("is-drop", r === row));
        list.addEventListener("dragover", e => {
            if (!dragKey) return;
            const row = e.target.closest(".ra-row:not(.is-next)");
            if (!row) return;
            e.preventDefault();
            mark(row);
        });
        list.addEventListener("dragleave", e => { if (!list.contains(e.relatedTarget)) mark(null); });
        list.addEventListener("drop", e => {
            const row = e.target.closest(".ra-row:not(.is-next)");
            const key = dragKey;
            dragKey = "";
            mark(null);
            if (!row || !key) return;
            e.preventDefault();
            const to = Math.min(Number(row.dataset.place) || 0, state.pins.length);
            if (state.pins.some(p => p.key === key)) move(key, Math.min(to, state.pins.length - 1));
            else pin(key, to);
        });
        list.addEventListener("dragend", () => { dragKey = ""; mark(null); paint(); });

        document.addEventListener("admin:wn-render", paint);
        let viewer = document.body.classList.contains("is-viewer");
        new MutationObserver(() => {
            const now = document.body.classList.contains("is-viewer");
            if (now !== viewer) { viewer = now; paint(); }
        }).observe(document.body, { attributes: true, attributeFilter: ["class"] });

        /* Read when the Controls are first shown, as the menu card is
           (js/admin-menu.js), or What's New, whose log has the Pin and Hide
           buttons too. Once. */
        let started = false;
        const panels = [card.closest(".admin-panel"), document.querySelector('.admin-panel[data-panel="whatsnew"]')].filter(Boolean);
        const start = () => {
            if (started || !panels.some(p => !p.hidden)) return;
            started = true;
            watch.disconnect();
            load();
        };
        const watch = new MutationObserver(start);
        panels.forEach(p => watch.observe(p, { attributes: true, attributeFilter: ["hidden"] }));
        start();
    });
})();
