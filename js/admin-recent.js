/* ===========================================================
   Maze Rats — Recently added, by hand  (warren.html, Controls ›
   Recently added, #recent-added-card; 12 Dec 2026, the owner's)

   The homepage's opening view fills Recently added with the newest four
   on What's New by itself (recentAddedItems in js/home.js). Here the owner
   can:

     PIN    keep something there, ahead of the newest, until unpinned:
            from its row, from the search (anything in the archive, old or
            new), or from What's New's log (js/admin-whats-new.js);
     ORDER  the pinned ones, by dragging or the arrows; dragging a newest
            one into the pinned places pins it there;
     HIDE   keep something off Recently added (What's New still lists it);
     SHOW ANYWAY  one the spotlight shows too, which is skipped by default,
            in its own place; or turn the skipping off for all of them;
     FILL WITH  which kinds fill the places left by themselves;
     UNDO   the last changes, one at a time; BACK TO AUTOMATIC clears it all.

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
    const NEXT = 3;            // the next in line, drawn dim below the four
    const BACKFILL = "2026-08-21";
    const KINDS = [["maze", "Mazes"], ["event", "Events"], ["guide", "Guides"], ["article", "Articles"]];
    const ALL_KINDS = KINDS.map(k => k[0]);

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

    const blank = () => ({ pins: [], hidden: [], shown: [], skipAbove: true, kinds: ALL_KINDS.slice() });
    const whole = s => {
        const b = blank();
        if (!s || !Array.isArray(s.pins)) return b;
        return { pins: s.pins.slice(), hidden: Array.isArray(s.hidden) ? s.hidden.slice() : [], shown: Array.isArray(s.shown) ? s.shown.slice() : [],
            skipAbove: s.skipAbove !== false, kinds: Array.isArray(s.kinds) ? s.kinds.slice() : b.kinds };
    };
    let state = blank();
    let savedAt = "";
    let loaded = false;
    let saving = false;
    let query = "";
    let dragKey = "";
    const undo = [];           // [{ state, said }], the newest last; this visit only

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

    const hiddenEvents = new Set();      // keys of the events hidden from the site
    /* Every record Recently added could show, keyed as js/home.js keys
       them, with the day it reached What's New ("added"). */
    function records() {
        const pool = window.AdminWhatsNew && window.AdminWhatsNew.pool();
        if (!pool) return null;
        const out = [];
        hiddenEvents.clear();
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
            out.push({ key, type: "maze", kind: "Maze", name: r.name || r.id, by: r.creator || "", pic: picOf(r),
                day: addedDay(key, dayOf(r.createdAt || BACKFILL)), stamp: String(r.createdAt || ""),
                wnHidden: !!(ov(key) && ov(key).hidden), spot: false });
        });
        pool.events.forEach(e => {
            if (!e || !e.id) return;
            const key = "event:" + e.id;
            // Hidden (js/admin.js hideEvent): the homepage has no such event.
            if (e.hidden === true) { hiddenEvents.add(key); return; }
            out.push({ key, type: "event", kind: "Event", name: e.title || e.id, by: e.host || "", pic: picOf(e),
                day: addedDay(key, dayOf(e.createdAt || BACKFILL)), stamp: String(e.createdAt || ""),
                wnHidden: !!(ov(key) && ov(key).hidden), spot: e.spotlight === true && !!picOf(e) && inWindow(e) });
        });
        pool.guides.forEach(g => {
            if (!g || !g.id || g.status !== "published" || !g.publishedAt) return;
            const key = "guide:" + g.id;
            // Its spotlight picture first (12 Dec 2026), as the homepage's card shows it.
            out.push({ key, type: "guide", kind: "Guide", name: g.title || g.id, by: "", pic: g.spotlightImage ? small(g.spotlightImage) : picOf(g),
                day: dayOf(g.publishedAt), stamp: String(g.publishedAt),
                wnHidden: !!(ov(key) && ov(key).hidden), spot: g.spotlight === true && inWindow(g) });
        });
        pool.articles.forEach(a => {
            if (!a || !a.id || a.status !== "published" || !a.publishedAt) return;
            const wn = a.wn && typeof a.wn === "object" ? a.wn : {};
            out.push({ key: "article:" + a.id, type: "article", kind: "Article", name: a.title || a.id, by: a.author || "", pic: picOf(a),
                day: /^\d{4}-\d{2}-\d{2}$/.test(wn.day || "") ? wn.day : dayOf(a.publishedAt), stamp: String(a.publishedAt),
                wnHidden: wn.hidden === true, spot: a.spotlight === true && inWindow(a) });
        });
        return out.sort((a, b) => b.day.localeCompare(a.day) || b.stamp.localeCompare(a.stamp));
    }

    /* The four (and the next in line) as the homepage will draw them,
       newest first as it walks them. One the spotlight shows, while that is
       skipped, is drawn here in its place, marked, so it can be shown. */
    function lineUp(all) {
        const byKey = new Map(all.map(r => [r.key, r]));
        const pinKeys = state.pins.map(p => p.key);
        const pinned = state.pins.map(p => ({ ...(byKey.get(p.key) || { key: p.key, kind: "", name: hiddenEvents.has(p.key) ? "(hidden event)" : "(gone from the archive)", gone: true }), pinnedAt: p.at, pinned: true }));
        const live = pinned.filter(p => !p.gone);
        const hidden = new Set(state.hidden), shownToo = new Set(state.shown), kinds = new Set(state.kinds);
        const auto = all.filter(r => !r.wnHidden && !hidden.has(r.key) && !pinKeys.includes(r.key) && kinds.has(r.type));
        const room = Math.max(0, SLOTS - live.length);
        const shown = live.slice(), next = [];
        let filled = 0;
        for (const r0 of auto) {
            const skip = state.skipAbove && r0.spot && !shownToo.has(r0.key);
            const r = { ...r0, skip, anyway: r0.spot && !skip };
            if (filled < room) {
                shown.push(r);
                if (!skip) filled++;
            } else if (!skip) {
                next.push(r);
                if (next.length >= NEXT) break;
            }
        }
        return { pinned, shown, next, newest: filled };
    }

    // ------------------------------------------------------------ saving

    function say(text, bad) {
        const el = $("ra-status");
        if (!el) return;
        el.textContent = text || "";
        el.style.display = text ? "" : "none";
        el.classList.toggle("is-error", !!bad);
    }
    // patch: the fields that change. keepUndo false: this is an undo, not another step.
    async function save(patch, done, keepUndo = true) {
        const t = token();
        if (!t) { say("Sign in first.", true); return false; }
        if (!canWrite()) { say("View-only accounts can't change this.", true); return false; }
        const before = whole(state);
        const next = Object.assign(whole(state), patch);
        saving = true;
        paint();
        try {
            const s = await Api.updateSiteSettings(t, { recentAdded: next, recentAddedBase: savedAt });
            state = whole(s && s.recentAdded ? s.recentAdded : next);
            if (s && typeof s.recentAddedAt === "string") savedAt = s.recentAddedAt;
            if (keepUndo) { undo.push({ state: before, said: done }); if (undo.length > 30) undo.shift(); }
            saving = false;
            say((done || "Saved") + " The homepage shows it on its next load.");
        } catch (e) {
            saving = false;
            if (e && e.status === 409 && e.data && e.data.recentAdded) {
                state = whole(e.data.recentAdded);
                savedAt = typeof e.data.recentAddedAt === "string" ? e.data.recentAddedAt : "";
                undo.length = 0;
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
    const unpin = key => save({ pins: state.pins.filter(p => p.key !== key) }, `${nameOf(key)} is unpinned.`);
    const hide = key => save({ pins: state.pins.filter(p => p.key !== key), hidden: state.hidden.concat(key), shown: state.shown.filter(k => k !== key) }, `${nameOf(key)} is off Recently added.`);
    const show = key => save({ hidden: state.hidden.filter(k => k !== key) }, `${nameOf(key)} can show on Recently added again.`);
    const showAll = () => save({ hidden: [] }, `All ${state.hidden.length} hidden can show again.`);
    const anyway = key => save({ shown: state.shown.concat(key), hidden: state.hidden.filter(k => k !== key) }, `${nameOf(key)} shows in its place, spotlight or not.`);
    const skipAgain = key => save({ shown: state.shown.filter(k => k !== key) }, `${nameOf(key)} is skipped while the spotlight shows it.`);
    function move(key, to) {
        const pins = state.pins.slice();
        const from = pins.findIndex(p => p.key === key);
        if (from < 0 || to < 0 || to >= pins.length || to === from) return;
        const [p] = pins.splice(from, 1);
        pins.splice(to, 0, p);
        save({ pins }, "Order saved.");
    }
    function setKind(kind) {
        const on = state.kinds.includes(kind);
        const kinds = ALL_KINDS.filter(k => k === kind ? !on : state.kinds.includes(k));
        const label = KINDS.find(k => k[0] === kind)[1];
        save({ kinds }, on ? `${label} no longer fill places by themselves.` : `${label} fill places by themselves again.`);
    }
    function backToAuto() {
        const b = blank();
        if (JSON.stringify(whole(state)) === JSON.stringify(b)) { say("It is automatic already."); return; }
        save(b, "Back to automatic: nothing pinned, hidden or shown anyway.");
    }
    function undoLast() {
        const last = undo.pop();
        if (!last) return;
        save(last.state, `Undone: ${String(last.said || "the last change").replace(/\.$/, "")}.`, false);
    }

    // ------------------------------------------------------------ drawing

    function rowHtml(r, i, opts) {
        const write = loaded && canWrite() && !saving;
        const dis = write ? "" : " disabled";
        const when = r.gone ? "" : r.pinned ? `pinned ${ago(r.pinnedAt)}` : `${r.kind === "Article" ? "published" : "added"} ${shortDay(r.day)}`;
        const tag = opts.next ? `<span class="ra-tag is-next">Next</span>`
            : r.skip ? `<span class="ra-tag is-spot" title="The homepage skips it while the spotlight shows it, and takes the next one.">In spotlight · skipped</span>`
            : r.pinned ? `<span class="ra-tag is-pin">Pinned</span>`
            : r.anyway ? `<span class="ra-tag is-anyway" title="In the spotlight too, and shown here as well.">Newest · in spotlight too</span>`
            : `<span class="ra-tag">Newest</span>`;
        const pinCount = state.pins.length;
        const own = state.shown.includes(r.key);
        let acts;
        if (r.pinned) acts = `
                    <button type="button" class="ctl-btn" data-ra="up" aria-label="Move ${esc(r.name)} up"${dis || i === 0 ? " disabled" : ""}>&#9650;</button>
                    <button type="button" class="ctl-btn" data-ra="down" aria-label="Move ${esc(r.name)} down"${dis || i >= pinCount - 1 ? " disabled" : ""}>&#9660;</button>
                    <button type="button" class="ctl-btn is-on" data-ra="unpin" aria-pressed="true"${dis}>Pinned</button>`;
        else if (r.skip) acts = `
                    <button type="button" class="ctl-btn is-go" data-ra="anyway"${dis}>Show anyway</button>
                    <button type="button" class="ctl-btn" data-ra="pin" aria-pressed="false"${dis}>Pin</button>`;
        else acts = `${r.anyway && own && state.skipAbove ? `
                    <button type="button" class="ctl-btn" data-ra="skip" title="Skip it again while the spotlight shows it"${dis}>Skip again</button>` : ""}
                    <button type="button" class="ctl-btn" data-ra="pin" aria-pressed="false"${dis}>Pin</button>`;
        return `
            <li class="ra-row${opts.next ? " is-next" : ""}${r.skip ? " is-skip" : ""}${r.gone ? " is-gone" : ""}" data-key="${esc(r.key)}" data-place="${i}">
                <span class="ra-grip"${write && !opts.next ? ` draggable="true" title="Drag to set the order"` : ""} aria-hidden="true">&#9776;</span>
                <span class="ra-pic"${r.pic ? ` style="background-image:url('${esc(r.pic)}')"` : ""}></span>
                <span class="ra-what">${tag}<span class="ra-name">${esc(r.name)}</span>
                    <span class="ra-meta">${esc([r.kind, r.by ? "by " + r.by : "", when].filter(Boolean).join(" · "))}</span></span>
                <span class="ra-acts">${acts}
                    ${r.gone ? `<button type="button" class="ctl-btn" data-ra="unpin"${dis}>Remove</button>` : `<button type="button" class="ctl-btn" data-ra="hide"${dis}>Hide</button>`}
                </span>
            </li>`;
    }

    function optionsHtml(write) {
        const dis = write ? "" : " disabled";
        const kindBtns = KINDS.map(([k, label]) => {
            const on = state.kinds.includes(k);
            return `<button type="button" class="btn-enter-mini${on ? " active" : ""}" data-ra="kind" data-kind="${k}" aria-pressed="${on}"${dis}>${label}</button>`;
        }).join("");
        const last = undo[undo.length - 1];
        return `
            <div class="ra-opt">
                <span class="ra-opt-name" title="Which kinds take the places left once the pinned are in. Pins can be anything.">Fill with</span>
                <div class="ctl-seg ra-kinds" role="group" aria-label="Kinds that fill Recently added by themselves">${kindBtns}</div>
            </div>
            <div class="ra-opt">
                <span class="ra-opt-name" title="An event or article the spotlight is showing right now.">In the spotlight</span>
                <div class="ctl-seg" role="group" aria-label="What the spotlight shows">
                    <button type="button" class="btn-enter-mini${state.skipAbove ? " active" : ""}" data-ra="above" data-v="skip" aria-pressed="${state.skipAbove}"${dis}>Skip here</button>
                    <button type="button" class="btn-enter-mini${state.skipAbove ? "" : " active"}" data-ra="above" data-v="show" aria-pressed="${!state.skipAbove}"${dis}>Show here too</button>
                </div>
                <span class="ra-opt-tools">
                    <button type="button" class="ctl-btn" data-ra="undo"${write && last ? "" : " disabled"} title="${esc(last ? "Undo: " + (last.said || "the last change") : "Nothing to undo")}">Undo</button>
                    <button type="button" class="ctl-btn" data-ra="auto"${dis} title="Unpin, unhide and un-show everything, and fill with every kind">Back to automatic</button>
                    <a class="ctl-btn" href="/home" target="_blank" rel="noopener">Open the homepage</a>
                </span>
            </div>`;
    }

    function paint() {
        const card = $("recent-added-card");
        if (!card) return;
        const list = $("ra-slots"), hiddenEl = $("ra-hidden"), addList = $("ra-add-results"), opts = $("ra-options");
        const all = records();
        const write = loaded && canWrite() && !saving;
        if (opts) opts.innerHTML = loaded ? optionsHtml(write) : "";
        if (!loaded || !all) {
            list.innerHTML = `<li class="admin-hint">Reading the archive…</li>`;
            return;
        }
        const { pinned, shown, next, newest } = lineUp(all);
        const gone = pinned.filter(p => p.gone);
        list.innerHTML = shown.concat(gone).map((r, i) => rowHtml(r, i, {})).join("")
            + (next.length ? `<li class="ra-next-head">Next in line, if one above goes</li>` : "")
            + next.map((r, i) => rowHtml(r, i, { next: true })).join("");

        const byKey = new Map(all.map(r => [r.key, r]));
        hiddenEl.innerHTML = state.hidden.length
            ? `<span class="ctl-sublabel">Hidden from Recently added (${state.hidden.length})</span>`
                + `<button type="button" class="ctl-btn ra-show-all" data-ra="showall"${write ? "" : " disabled"}>Show all</button>`
                + state.hidden.map(k => {
                    const r = byKey.get(k);
                    return `<span class="ra-chip" data-key="${esc(k)}">${esc(r ? `${r.name} (${r.kind.toLowerCase()})` : k)}<button type="button" class="ra-chip-x" data-ra="show" aria-label="Show ${esc(r ? r.name : k)} again"${write ? "" : " disabled"}>Show</button></span>`;
                }).join("")
            : "";

        const q = query.trim().toLowerCase();
        if (!q) { addList.innerHTML = ""; addList.hidden = true; }
        else {
            const pinKeys = new Set(state.pins.map(p => p.key)), hid = new Set(state.hidden);
            const words = q.split(/\s+/);
            const hits = all.filter(r => { const s = `${r.name} ${r.by} ${r.kind}`.toLowerCase(); return words.every(w => s.includes(w)); }).slice(0, 10);
            const dis = write ? "" : " disabled";
            addList.hidden = false;
            addList.innerHTML = hits.length ? hits.map(r => `
                <li class="ra-hit" data-key="${esc(r.key)}">
                    <span class="ra-pic"${r.pic ? ` style="background-image:url('${esc(r.pic)}')"` : ""}></span>
                    <span class="ra-what"><span class="ra-name">${esc(r.name)}</span><span class="ra-meta">${esc([r.kind, r.by ? "by " + r.by : "", shortDay(r.day), pinKeys.has(r.key) ? "pinned" : hid.has(r.key) ? "hidden" : ""].filter(Boolean).join(" · "))}</span></span>
                    <span class="ra-acts">
                        ${pinKeys.has(r.key) ? `<button type="button" class="ctl-btn is-on" data-ra="unpin"${dis}>Pinned</button>` : `<button type="button" class="ctl-btn" data-ra="add"${dis}>Pin</button>`}
                        ${hid.has(r.key) ? `<button type="button" class="ctl-btn is-on" data-ra="show"${dis}>Hidden</button>` : `<button type="button" class="ctl-btn" data-ra="hide"${dis}>Hide</button>`}
                    </span></li>`).join("")
                : `<li class="admin-hint">Nothing in the archive matches that.</li>`;
        }
        const sum = $("ra-summary");
        if (sum) {
            const skipped = shown.filter(r => r.skip).length;
            const kindsSaid = state.kinds.length === ALL_KINDS.length ? "" : state.kinds.length ? ` (${KINDS.filter(k => state.kinds.includes(k[0])).map(k => k[1].toLowerCase()).join(", ")} only)` : "";
            sum.textContent = [
                state.pins.length ? `${state.pins.length} pinned` : "Nothing pinned",
                state.kinds.length ? `${newest} newest${kindsSaid}` : "no newest",
                skipped ? `${skipped} skipped for the spotlight` : "",
                state.hidden.length ? `${state.hidden.length} hidden` : ""
            ].filter(Boolean).join(" · ");
        }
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
            state = whole(s && s.recentAdded);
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
            const whole_ = {
                kind: () => setKind(b.dataset.kind),
                above: () => { const skip = b.dataset.v === "skip"; if (skip !== state.skipAbove) save({ skipAbove: skip }, skip ? "What the spotlight shows is skipped here." : "What the spotlight shows is shown here too."); },
                undo: undoLast,
                auto: backToAuto,
                showall: showAll
            }[b.dataset.ra];
            if (whole_) { whole_(); return; }
            const key = b.dataset.key || (b.closest("[data-key]") || {}).dataset.key;
            if (!key) return;
            const place = state.pins.findIndex(p => p.key === key);
            ({
                pin: () => pin(key),
                unpin: () => unpin(key),
                hide: () => hide(key),
                show: () => show(key),
                anyway: () => anyway(key),
                skip: () => skipAgain(key),
                up: () => move(key, place - 1),
                down: () => move(key, place + 1),
                add: () => pin(key)
            }[b.dataset.ra] || (() => {}))();
        });
        $("ra-add").addEventListener("input", e => { query = e.target.value; paint(); });
        $("ra-add").addEventListener("keydown", e => { if (e.key === "Escape") { e.target.value = ""; query = ""; paint(); } });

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
        document.addEventListener("admin:event-hidden", paint);
        /* A maze made an event, or the other way (js/admin.js convertItem):
           convert.js rewrote its key in the saved pins and hidden and moved
           recentAddedAt on, so the copy here is stale and the next press was
           refused as "someone else changed it" (13 Dec 2026, the bug scan). */
        document.addEventListener("admin:converted", async () => {
            if (!loaded || saving || typeof window.AdminFreshSettings !== "function") return;
            try {
                const s = await window.AdminFreshSettings(0);
                if (saving) return;
                state = whole(s && s.recentAdded);
                savedAt = s && typeof s.recentAddedAt === "string" ? s.recentAddedAt : "";
                undo.length = 0;
                paint();
            } catch (e) { /* the next press's 409 loads theirs, as before */ }
        });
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
