/* ===========================================================
   Maze Rats — the Event Entries panel in /warren (30 Sept 2026)

   What visitors send through the console's Event Submission (home.html,
   js/console.js): the Habbo Origins username they entered under and one
   picture, with their Discord account if they were signed in. The store is
   netlify/functions/event-entries.js; the pictures sit under entries/ in the
   image store, which image.js serves only with an admin token — so, like
   Missing Pieces' screenshots, each is fetched here and shown from an
   object URL.

     ENTRIES GO TO  Which event a NEW entry is filed under: Automatic (the
                    event running now; of several, the shortest, then the
                    latest started; none while none is live), No event, Closed (none
                    taken at all, and the form says so), or one picked.
     AN EVENT TAKES One picture an entry, or an album of up to forty, set
                    an event at a time (11 Dec 2026; _albums.js). An album's
                    row has its link to copy, for an entrant who lost it.
     THE FILTERS    By status (New, Approved, Winner, Rejected, All) and by
                    event. "Usernames (.txt)" saves every name the filters
                    show, across all pages, one to a line (namesFile).
     THE LIST       Newest first, a page at a time: the picture, the name,
                    the event, when, the status, and Approve / Winner /
                    Reject / Note / Delete for owners and admins. A view-only
                    account reads everything and is shown none of those.

   A file of its own, like js/admin-errors.js and js/admin-players.js,
   sharing the session token (the same localStorage key admin.js writes),
   Api's authenticated calls, and what admin.js lends on window:
   AdminLockOut, AdminRole, AdminConfirm, AdminPrompt and AdminAlert.
   Everything shown came from a stranger and is set as text, never markup.
   =========================================================== */
(function () {
    "use strict";

    const panel = document.querySelector('.admin-panel[data-panel="entries"]');
    if (!panel || typeof Api === "undefined") return;

    const TOKEN_KEY = "mazerats_admin_token";
    /* LIVE (26 Dec 2026, the owner's): the open panel asks every BEAT_MS
       whether anything has come or changed, and reads the list when it has;
       see "live" below. */
    const BEAT_MS = 8 * 1000;
    const BEAT_SLOWEST_MS = 60 * 1000;      // the longest wait while the server isn't answering
    const FULL_MS = 5 * 60 * 1000;          // the list regardless: what the ask doesn't cover
    const WORKING_MS = 15 * 1000;           // since the last key or pointer here: somebody is judging
    const ENDS_SOON_MS = 60 * 60 * 1000;    // a session this near its end says when

    const listEl = panel.querySelector("#entries-list");
    const filtersEl = panel.querySelector("#entries-filters");
    const resultsEl = panel.querySelector("#entries-results");
    const RESULTS_FN = "/.netlify/functions/event-entries";
    const openEl = panel.querySelector("#entries-open");
    const kindEl = panel.querySelector("#entries-kind");
    const findEl = panel.querySelector("#entries-find");
    const pagerEl = panel.querySelector("#entries-pager");
    const updatedEl = panel.querySelector("#entries-updated");
    const freshEl = panel.querySelector("#entries-fresh");
    const liveSaidEl = panel.querySelector("#entries-live-said");
    const refreshBtn = panel.querySelector("#entries-refresh-btn");
    const navCount = document.getElementById("entries-nav-count");

    // "reviewed" is the stored word; the Warren has called it Approved since
    // 30 Sept 2026. Only the labels changed, so no entry needed rewriting.
    const STATUS_TABS = [["new", "New"], ["reviewed", "Approved"], ["winner", "Winner"], ["rejected", "Rejected"], ["all", "All"]];
    const STATUS_WORD = { new: "New", reviewed: "Approved", winner: "Winner", rejected: "Rejected" };

    // ------------------------------------------------------------- state

    let status = "new";
    let eventFilter = "";           // "" all, "none", or an event id
    let find = "";
    let albumEvents = [];           // the events set to take albums; "none" for no event
    // The most pictures each of those takes, and what may be set (_albums.js; 22 Dec 2026).
    let albumMax = {};
    const MAX_USUAL = 40, MAX_LEAST = 2, MAX_CEILING = 100;
    const maxOf = id => albumMax[id] || MAX_USUAL;
    /* The viewed event's results (16 Dec 2026): { places, wheelWinners,
       wheelLabel, placed: [{ place, name, entryId }], wheelSaved }, read with
       the list while one event is picked; resultsFor is which. */
    let results = null;
    let resultsFor = "";
    let resultsDirty = false;       // the results form has unsaved typing: a redraw leaves the form alone
    let resultsDrawn = "";          // the event that form is drawn for
    let kindPick = "";              // the event that line is showing, once one is picked
    /* Layout B (16 Dec 2026, the owner's pick of the mock-ups): a list on the
       left, the picked entry on the right, and three tabs. */
    let tab = "review";             // review, results or settings
    let selectedId = "";            // the entry the preview shows
    let selIndex = 0;               // where it was, for picking the next when it leaves
    let selEdge = "";               // "first" or "last": what to pick once a page turned by J/K loads
    let picN = 1;                   // which of its pictures the preview shows
    let drawnId = "";               // the entry the preview last drew
    let pickedGone = "";            // what became of the picked entry, when a refresh found it judged or deleted
    let sort = "new";               // "new" newest first, "old" oldest first
    let statusBeforeFind = "";      // the tab to go back to when a search is cleared
    let settleTimer = null;
    const pending = new Map();      // entry id -> its new status being saved, as a promise
    /* What this page last saved on each entry, and when (26 Dec 2026): a read
       that set out before it comes back with the old words, and those are not
       another helper's change. `clock` numbers the reads and the saves. */
    const saved = new Map();        // entry id -> { field: { at, value } }
    let clock = 0;
    let heldId = "";                // an entry another helper changed under us: kept in the list while it's picked
    const drafts = new Map();       // "id:note" or "id:reason" -> typed, and not saved
    let lapsed = [];                // what a session that ran out left unsaved, said after signing in
    let shownFor = "";              // the filters the list on show was read for
    let page = 0;
    let entries = [];
    let total = 0;
    let pageSize = 30;
    let counts = {};
    let config = { mode: "auto", eventId: null };
    let open = null;                // the event a new entry goes to now
    let entryTimes = {};            // event id -> { opensAt, closesAt } set here (16 Dec 2026)
    let events = [];                // [{ id, title }] from the archive
    let loadedAt = 0;
    let loadGen = 0;
    let sessionNo = 0;
    let busy = false;
    let flashTimer = null;
    const imageUrls = new Map();    // key -> promise of an object URL

    // ----------------------------------------------------------- helpers

    function token() {
        // This tab's own session from js/admin.js (3 Oct 2026), not whatever
        // another tab last stored — see window.AdminToken there.
        if (typeof window.AdminToken === "function") return window.AdminToken() || "";
        try { return localStorage.getItem(TOKEN_KEY) || ""; } catch (e) { return ""; }
    }

    function escapeHtml(str) {
        return String(str == null ? "" : str).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    }

    function role() {
        try { return typeof window.AdminRole === "function" ? String(window.AdminRole() || "") : ""; } catch (e) { return ""; }
    }
    // The server refuses anybody else regardless; this only hides the buttons.
    function canWrite() {
        const r = role();
        if (r) return r === "owner" || r === "admin";
        return !document.body.classList.contains("is-viewer");
    }

    function sessionGone(err) {
        if (!err || err.status !== 401) return false;
        if (typeof window.AdminLockOut === "function") window.AdminLockOut();
        return true;
    }

    /* A save that failed: said now, or after signing in again when the session
       has ended (26 Dec 2026, the bug scan: nothing said it was lost). */
    function notSaved(err, line, later) {
        const over = sessionGone(err);
        if (over && !token()) { lapsed.push(later); return; }
        flash(over ? `${line}: your session has ended.` : `${line}: ${(err && err.message) || "something went wrong"}`, true);
    }
    function sayLapsed() {
        if (!lapsed.length || panel.hidden || !token()) return;
        const said = lapsed.length > 2 ? `Your session had ended, so your last ${lapsed.length} changes weren't saved. Look through the list again.` : `Your session had ended. ${lapsed.join(" ")}`;
        lapsed = [];
        flash(said, true);
    }

    function ask(html, opts) {
        return typeof window.AdminConfirm === "function" ? window.AdminConfirm(html, opts) : Promise.resolve(false);
    }
    function askText(html, opts) {
        return typeof window.AdminPrompt === "function" ? window.AdminPrompt(html, opts) : Promise.resolve(null);
    }
    /* A comment or note, with what was typed last time when that wasn't
       saved. A session that ends shuts the box: what was in it is kept. */
    async function askKept(entry, field, html, opts) {
        const key = `${entry.id}:${field}`;
        let typed = null;
        const onInput = e => { if (e.target && e.target.matches && e.target.matches("[data-prompt-box]")) typed = e.target.value; };
        document.addEventListener("input", onInput, true);
        const out = await askText(html, Object.assign({}, opts, { value: drafts.has(key) ? drafts.get(key) : opts.value }));
        document.removeEventListener("input", onInput, true);
        if (out !== null) { drafts.set(key, out); return out; }
        if (typed !== null && !token()) {
            drafts.set(key, typed);
            lapsed.push(`The ${field === "note" ? "note" : "comment"} on ${entry.habboName || "an entry"} wasn't saved. Open it again and what you typed is there.`);
        } else if (token()) drafts.delete(key);
        return null;
    }

    function flash(message, bad) {
        const el = panel.querySelector(".ee-flash");
        if (!el) return;
        el.textContent = message;
        el.classList.toggle("is-bad", Boolean(bad));
        clearTimeout(flashTimer);
        flashTimer = setTimeout(() => { el.textContent = ""; }, 6000);
    }

    // Times in UTC, as everywhere else in the Warren; the tooltip adds yours.
    function when(iso) {
        const t = Date.parse(iso);
        if (!Number.isFinite(t)) return "";
        return new Date(t).toLocaleString("en-GB", {
            timeZone: "UTC", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false
        }).replace(",", "") + " UTC";
    }
    /* An entry's own time to the second, in UTC (16 Dec 2026, the owner's):
       "16 Dec 2026 14:03:27 UTC". */
    function whenExact(iso) {
        const t = Date.parse(iso);
        if (!Number.isFinite(t)) return "";
        const d = new Date(t);
        const two = n => String(n).padStart(2, "0");
        const month = d.toLocaleString("en-GB", { timeZone: "UTC", month: "short" });
        return `${d.getUTCDate()} ${month} ${d.getUTCFullYear()} ${two(d.getUTCHours())}:${two(d.getUTCMinutes())}:${two(d.getUTCSeconds())} UTC`;
    }
    // 1st, 2nd, 3rd, 4th ... 11th, 12th, 13th, 21st.
    function ordinal(n) {
        const t = n % 100;
        return n + (t >= 11 && t <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" }[n % 10] || "th"));
    }
    function whenTitle(iso) {
        const t = Date.parse(iso);
        if (!Number.isFinite(t)) return "";
        return new Date(t).toLocaleString("en-GB", {
            day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false, timeZoneName: "short"
        }) + " (your time)";
    }

    function eventTitle(id, fallback) {
        const ev = events.find(e => e.id === id);
        return (ev && ev.title) || fallback || id;
    }

    /* The pictures need the admin token, which an <img> cannot send. The
       promise is cached, not the URL, so two quick renders fetch once (see
       imageUrl in js/admin-dead-ends.js); a failure leaves the cache so a
       later render can try again. */
    function imageUrl(key) {
        if (!imageUrls.has(key)) {
            const pending = fetch(`/.netlify/functions/image?key=${encodeURIComponent(key)}`, {
                headers: { "x-admin-token": token() }
            }).then(async res => {
                if (!res.ok) {
                    const err = new Error(String(res.status));
                    err.status = res.status;
                    throw err;
                }
                return URL.createObjectURL(await res.blob());
            });
            pending.catch(() => { if (imageUrls.get(key) === pending) imageUrls.delete(key); });
            imageUrls.set(key, pending);
        }
        return imageUrls.get(key);
    }
    function dropImage(key) {
        const p = imageUrls.get(key);
        imageUrls.delete(key);
        if (p) p.then(u => URL.revokeObjectURL(u)).catch(() => {});
    }

    function button(label, onClick, extra) {
        const b = document.createElement("button");
        b.type = "button";
        b.className = `ctl-btn${extra ? " " + extra : ""}`;
        b.textContent = label;
        b.addEventListener("click", onClick);
        return b;
    }

    function setBadge(n) {
        if (!navCount) return;
        navCount.textContent = n ? String(n) : "";
        navCount.hidden = !n;
    }

    // ----------------------------------------------------------- loading

    async function loadEvents() {
        try {
            const data = await Api.getEventsFull(token());
            const list = Array.isArray(data) ? data : (data && (data.rooms || data.items)) || [];
            events = list.filter(e => e && e.id).map(e => ({ id: e.id, title: e.title || e.id, date: e.date || "", endDate: e.endDate || "" }))
                .sort((a, b) => String(b.date).localeCompare(String(a.date)));
        } catch (err) {
            if (sessionGone(err)) throw err;
            // The filters fall back to the events the entries name.
        }
    }

    /* How many reads are out, so a change to the "Each entry for" menu
       knows whether the read it drops needs doing again (see kindEl). */
    let loadsOut = 0;
    let synced = null;              // the server's tallies when the list was last read (event-entries.js)
    let kindSaving = 0;             // "Each entry for" changes still saving; the timer waits
    async function load(opts) {
        if (!token()) return;
        loadsOut++;
        try { return await loadOnce(opts); } finally { loadsOut--; }
    }
    async function loadOnce(opts) {
        if (!token()) return;
        const gen = ++loadGen;
        const mine = sessionNo;
        const began = ++clock;
        const view = JSON.stringify([status, eventFilter, page, find, sort]);
        const live = !!(opts && opts.live), auto = !!(opts && opts.auto);
        if (!(opts && opts.auto)) {
            if (!entries.length) listEl.innerHTML = '<p class="admin-empty">Loading…</p>';
        }
        try {
            if (!events.length) await loadEvents();
            const want = eventFilter;
            // Only entries have come: the results still stand.
            const asResults = !!want && !(opts && opts.results === false && results && resultsFor === want);
            const asked = auto ? selectedId : "";
            const data = await Api.getEventEntries(token(), {
                status, event: eventFilter, page, find, sort: sort === "old" ? "old" : "", results: asResults ? "1" : "", keep: asked
            });
            const res = (data && data.results) || null;
            if (live) await letGo();
            if (gen !== loadGen || mine !== sessionNo) return;
            /* A failed read keeps what this event showed last (16 Dec 2026,
               the bug scan), and says so, rather than the places vanishing. */
            if (want && !asResults) { /* as they were */ }
            else if (want && res) { results = res; resultsFor = want; }
            else if (want && resultsFor === want && results) flash("The results couldn't be read just now, so these may be out of date. Press Refresh.", true);
            else { results = null; resultsFor = ""; if (want) flash("The results couldn't be read just now. Press Refresh.", true); }
            // Refresh asks for what is stored; any other read keeps unsaved typing (18 Dec 2026).
            if (opts && opts.fresh) resultsDirty = false;
            let list = Array.isArray(data && data.entries) ? data.entries : [];
            if (opts && opts.auto) {
                list = keepPicked(list, asked, data && data.kept);
            } else pickedGone = "";
            list.forEach(e => Object.assign(e, savedSince(e.id, began)));
            entries = list;
            shownFor = view;
            total = Number(data && data.total) || 0;
            pageSize = Number(data && data.pageSize) || pageSize;
            counts = (data && data.counts) || {};
            config = (data && data.config) || config;
            open = (data && data.open) || null;
            albumEvents = (data && data.albumEvents) || [];
            albumMax = (data && data.albumMax) || {};
            entryTimes = (data && data.entryTimes) || {};
            loadedAt = Date.now();
            const before = synced;
            synced = (data && data.pulse) || synced;
            answered();
            noteArrivals(before, auto);
            pruneImages();
            /* A page emptied by deletes steps back rather than showing nothing.
               Once (26 Oct 2026, the bug scan): a total that disagreed with
               the pages (an entry deleted between the count and the read)
               stepped to the same empty page and asked again, for good. */
            if (!entries.length && page > 0 && total > 0 && !(opts && opts.stepped)) {
                const last = Math.max(0, Math.ceil(total / pageSize) - 1);
                page = last < page ? last : 0;
                return await loadOnce(Object.assign({}, opts, { stepped: true }));
            }
            // Every event's new entries, whatever the list is showing.
            setBadge(Number(data && data.newTotal) || 0);
            if (live) renderLive(); else render(auto);
            return true;
        } catch (err) {
            if (gen !== loadGen || mine !== sessionNo) return;
            if (live && !(err && err.status === 401)) return false;     // the line at the top says so
            if (sessionGone(err)) {
                if (live) return;           // the sign-in box is up, over the list as it was

                listEl.innerHTML = '<p class="admin-empty">Your session expired before this loaded. Sign in again, then press Refresh.</p>';
                return;
            }
            const why = (err && err.message) || "something went wrong";
            /* The list on show stays when it's the one asked for (26 Dec 2026,
               the bug scan: one failed refresh hid it, and the keys still
               judged the entry nobody could see). Another list's goes, and
               the picked entry with it. */
            if (entries.length && shownFor === view) {
                if (!(opts && opts.quiet)) flash(`The list couldn't be refreshed, so it may be out of date: ${why}`, true);
                return;
            }
            entries = [];
            total = 0;
            selectedId = "";
            pickedGone = "";
            renderFilters();
            renderPager();
            renderPreview();
            listEl.innerHTML = "";
            const p = document.createElement("p");
            p.className = "admin-empty";
            p.textContent = `Couldn't load the entries: ${why}`;
            listEl.appendChild(p);
        }
    }

    /* THE PICKED ENTRY, OVER A REFRESH NOBODY ASKED FOR (18 Dec 2026, the bug
       scan). While entries pour in, the one being looked at can be pushed off
       the page, and the refresh put another in its place: a key pressed then
       judged somebody else. It is asked for with the list and kept in it;
       one judged or deleted elsewhere leaves nothing picked, and the preview
       says so. `list` is the new page, `asked` the entry asked for and `kept`
       the answer (null: deleted); answers the list, with the entry kept. */
    function keepPicked(list, asked, kept) {
        const was = entries.find(e => e.id === selectedId);
        if (!was || list.some(e => e.id === was.id)) return list;
        // Another was picked while that was asked: that one stays, as it was.
        if (was.id !== asked || kept === undefined) return place(list, was);
        const now = kept;
        const st = now ? now.status || "new" : "";
        if (now && (status === "all" || st === status || now.id === heldId)) return place(list, now);
        selectedId = "";
        pickedGone = now ? `${was.habboName || "That entry"} is ${(STATUS_WORD[st] || "New").toLowerCase()} now, so it has left this list.` : `${was.habboName || "That entry"} has been deleted.`;
        return list;
    }
    /* WHEN AN ENTRY WAS SENT: when Send was pressed, by the server's clock (24
       Dec 2026, the owner's), else when it arrived: a single picture's, or an
       old one's. sentAt in event-entries.js is the same rule, and orders the
       list. When the last picture arrived is said beside it. */
    const sentAt = e => (e && e.startedAt && Date.parse(e.startedAt) ? e.startedAt : e && e.createdAt);
    /* The last picture's own arrival (album.lastAt), where it was recorded:
       createdAt can be later, an entry having waited for its connection's
       ten minutes (26 Dec 2026). */
    const picturesAt = e => (e.album && Date.parse(e.album.lastAt) ? e.album.lastAt : e.createdAt);
    const arrivedLater = e => Date.parse(picturesAt(e)) - Date.parse(sentAt(e)) >= 1000;
    /* PICTURES LONG AFTER SEND (26 Dec 2026, the owner's): Send can be pressed
       at the opening and the pictures added for hours after, and the order is
       still by Send. Said on the entry, and when it is given a place; whoever
       judges decides. */
    const LATE_PICTURES_MS = 15 * 60 * 1000;
    function lateText(e) {
        const ms = Date.parse(picturesAt(e)) - Date.parse(sentAt(e));
        if (!(ms >= LATE_PICTURES_MS)) return "";
        const min = Math.floor(ms / 60000), h = Math.floor(min / 60);
        return `Pictures finished ${[h ? `${h} h` : "", min % 60 ? `${min % 60} min` : ""].filter(Boolean).join(" ")} after Send`;
    }
    function lateTag(e) {
        const t = document.createElement("span");
        t.className = "ee-tag ee-tag-late";
        t.textContent = lateText(e);
        return t;
    }
    /* PERHAPS THE SAME PERSON (26 Dec 2026, the owner's): another entry for the
       event with this name, or from this connection, that the site didn't take
       for theirs (event-entries.js, addTwins). A hint: nothing goes by it. */
    function twinTags(e) {
        const t = e.twins || {}, others = n => (n === 1 ? "another entry" : `${n} others`);
        return [["name", "names"], ["net", "nets"]].filter(([k]) => t[k]).map(([k, who]) => {
            const el = document.createElement("span");
            el.className = "ee-tag ee-tag-late";
            el.textContent = `Same ${k === "name" ? "name" : "connection"} as ${others(t[k])}`;
            el.title = twinNames(t[k], t[who]);
            return el;
        });
    }
    const twinNames = (n, list) => (list || []).join(", ") + (n > (list || []).length ? " and more" : "");
    // The time alone when it was the same day.
    function arrivedText(e) {
        const at = whenExact(picturesAt(e));
        const sameDay = new Date(picturesAt(e)).toISOString().slice(0, 10) === new Date(sentAt(e)).toISOString().slice(0, 10);
        return sameDay ? at.replace(/^\S+ \S+ \S+ /, "") : at;
    }

    // Where it belongs: ahead of this page, or after it.
    function place(list, entry) {
        const at = e => Date.parse(sentAt(e)) || 0;
        const before = list.length && (sort === "old" ? at(entry) < at(list[0]) : at(entry) > at(list[0]));
        return before ? [entry].concat(list) : list.concat(entry);
    }

    // ------------------------------------------------------------ render

    /* A redraw replaces the button that had focus, and focus fell to the top of
       the page (26 Dec 2026, the bug scan): it goes to the same one again, or
       to the picked entry. Nothing scrolls for it. */
    function keepingFocus(draw) {
        const had = document.activeElement;
        const box = had && had !== document.body && [listEl, previewEl, filtersEl, pagerEl, resultsEl, openEl, kindEl].find(b => b && b.contains(had));
        const name = el => [el.tagName, el.id, el.name, el.dataset.n, el.dataset.status, el.dataset.page].join("|") +
            (el.dataset.status ? "" : `|${el.title}|${el.getAttribute("aria-label") || el.textContent}`);
        const was = box ? name(had) : "";
        draw();
        if (!box || had.isConnected || (document.activeElement && document.activeElement !== document.body)) return;
        const same = box === listEl ? null : Array.from(box.querySelectorAll("button, a, select, input")).find(el => !el.disabled && name(el) === was);
        if (same) same.focus({ preventScroll: true }); else focusPicked();
    }
    // Brings something into sight inside its own box, never moving the page.
    function nudge(box, el) {
        const b = box.getBoundingClientRect(), r = el.getBoundingClientRect();
        if (r.top < b.top) box.scrollTop -= b.top - r.top; else if (r.bottom > b.bottom) box.scrollTop += Math.min(r.bottom - b.bottom, r.top - b.top);
        if (r.left < b.left) box.scrollLeft -= b.left - r.left; else if (r.right > b.right) box.scrollLeft += Math.min(r.right - b.right, r.left - b.left);
    }

    function render(auto) { keepingFocus(() => renderAll(auto)); }
    function renderAll(auto) {
        renderBar();
        renderOpen();
        renderKind();
        renderFilters();
        renderResults();
        renderList(auto && "still");
        renderPager();
        sayLive();
    }
    /* What came by itself, drawn round whoever is using the page (26 Dec 2026):
       a box being typed or chosen in stays as it is, and so does the preview
       unless its entry has changed. */
    const inUse = box => !!box && box.contains(document.activeElement) && document.activeElement.matches("select, input, textarea");
    function renderLive() {
        keepingFocus(() => {
            renderBar();
            if (!inUse(openEl)) renderOpen();
            if (!inUse(kindEl)) renderKind();
            renderFilters();
            if (!inUse(resultsEl)) renderResults();
            renderList("live");
            renderPager();
            sayLive();
        });
    }

    function eventOptions(selected, extra) {
        const known = events.slice();
        // An event only the entries name (deleted since, or not loaded).
        (extra || []).forEach(x => { if (x.id && !known.some(e => e.id === x.id)) known.push(x); });
        return known.map(e => `<option value="${escapeHtml(e.id)}"${e.id === selected ? " selected" : ""}>${escapeHtml(e.title)}</option>`).join("");
    }

    function renderOpen() {
        const value = config.mode === "event" && config.eventId ? "event:" + config.eventId : config.mode;
        /* A picked event takes entries only while it runs (2 Oct 2026; see
           currentEvent in event-entries.js), so the line says when. */
        const at = iso => when(iso || "");
        const now = config.mode === "closed" ? "Entries are closed: the console's form says so, and nothing is taken."
            : open && open.title && open.shut === "before" ? `Entries for ${open.title} open by themselves at ${at(open.opensAt)}${open.closesAt ? ` and close at ${at(open.closesAt)}` : ""}. ${open.quiet ? "Until then the form says they aren't open yet, without the time." : "Until then the form says when."}`
            : open && open.shut === "hidden" ? `${open.title} is hidden from the site, so entries are closed until you show it again.`
            : open && open.title && open.shut === "after" ? `${open.title} has ended, so entries are closed.`
            : open && open.title && open.closesAt ? `New entries go to ${open.title}, until it ends at ${at(open.closesAt)}.`
            : open && open.title ? `New entries go to ${open.title}.` : "New entries are not filed under any event right now.";
        /* The picked event is always an option (30 Sept 2026). With the
           archive unread (loadEvents failed) or the event since deleted, it
           had none, and the box showed Automatic while entries went to it. */
        const choices = events.slice();
        if (config.mode === "event" && config.eventId && !choices.some(e => e.id === config.eventId)) {
            choices.push({ id: config.eventId, title: (open && open.id === config.eventId && open.title) || config.eventId });
        }
        openEl.innerHTML = `
            <label class="ctl-label" for="entries-open-select">Entries go to</label>
            <div class="sort-box">
                <select id="entries-open-select"${canWrite() ? "" : " disabled"}>
                    <option value="auto"${value === "auto" ? " selected" : ""}>Automatic (the event open now)</option>
                    <option value="none"${value === "none" ? " selected" : ""}>No event</option>
                    <option value="closed"${value === "closed" ? " selected" : ""}>Closed (no entries taken)</option>
                    ${choices.map(e => `<option value="event:${escapeHtml(e.id)}"${value === "event:" + e.id ? " selected" : ""}>${escapeHtml(e.title)}</option>`).join("")}
                </select>
            </div>
            <span class="admin-hint ee-open-now">${escapeHtml(now)}</span>`;
    }

    /* ASKED BEFORE ENTRIES STOP (26 Dec 2026, the owner's): one arrow key on
       this menu closed a running event's entries. The event a new entry goes
       to by the clock now, not as the page last read it: { ev, now } while it
       takes them, or once it is picked and will by itself; null when nothing
       would stop. */
    function takingNow() {
        if (!open || !open.id || open.shut === "hidden" || open.shut === "after") return null;
        const t = Date.now(), from = Date.parse(open.opensAt || ""), to = Date.parse(open.closesAt || "");
        if (Number.isFinite(to) && t >= to) return null;
        return { ev: open, now: !(open.shut === "before" && Number.isFinite(from) && t < from) };
    }
    const takingLine = on => `${escapeHtml(on.ev.title)} ${on.now ? "is taking entries now" : `takes entries from ${escapeHtml(when(on.ev.opensAt))}`}.`;
    function stopLine(v) {
        const on = takingNow();
        if (!on || v === "event:" + on.ev.id) return "";
        return `${takingLine(on)} ` + (v === "closed" ? "Close entries? Nobody can send one until you open them again."
            : v === "none" ? "File new entries under no event instead?"
            : v === "auto" ? "Change to Automatic? It picks the event by the dates, which may be a different one."
            : `Send new entries to ${escapeHtml(eventTitle(v.slice(6)))} instead?`);
    }

    openEl.addEventListener("change", async e => {
        if (e.target.id !== "entries-open-select" || !canWrite()) return;
        const v = e.target.value;
        const body = v.startsWith("event:") ? { mode: "event", eventId: v.slice(6) } : { mode: v };
        const stops = stopLine(v);
        if (stops) {
            const mine = sessionNo;
            const ok = await ask(stops, { danger: true });
            if (mine !== sessionNo) return;
            if (!ok) {
                renderOpen();
                const back = openEl.querySelector("#entries-open-select");
                if (back && !panel.hidden) back.focus({ preventScroll: true });
                return;
            }
        }
        const menu = openEl.querySelector("#entries-open-select");
        if (menu) { menu.value = v; menu.disabled = true; }
        try {
            const out = await Api.setEventEntryOpen(token(), body);
            config = (out && out.config) || config;
            open = (out && out.open) || null;
            /* Picking an event that hasn't started, or has ended, takes no
               entries yet (2 Oct 2026, launch-eve scan): the flash said "now
               go to" it while the line under the box said they don't. */
            flash(config.mode === "closed" ? "Entries are closed now."
                : open && open.shut === "hidden" ? `${open.title} is hidden from the site, so entries are closed until you show it again.`
                : open && open.title && open.shut === "before" ? `Entries will go to ${open.title} once it starts.`
                : open && open.title && open.shut === "after" ? `${open.title} has ended, so no entries are taken.`
                : open && open.title ? `New entries now go to ${open.title}.` : "New entries are not filed under any event now.");
        } catch (err) {
            if (!sessionGone(err)) flash(`Not changed: ${(err && err.message) || "something went wrong"}`, true);
        }
        renderOpen();
        renderKind();
        renderBar();                // the pill beside the event
    });

    /* What one event takes. The event taking entries now until another is
       picked here, or the latest when none is. */
    function renderKind() {
        // The event picked at the top, once one is (16 Dec 2026, layout B).
        const id = kindPick || eventFilter || (open && open.id) || (events[0] && events[0].id) || "none";
        const album = albumEvents.includes(id);
        const titled = albumEvents.map(x => `${x === "none" ? "entries under no event" : eventTitle(x)} (up to ${maxOf(x)})`).join(", ");
        /* Times typed and not saved yet stay through a redraw (an approve, the
           minute's refresh) for the same event (20 Dec 2026, the bug scan). */
        const was = kindEl.querySelector("[data-times]");
        const typed = was && was.hasAttribute("data-dirty") && was.getAttribute("data-times") === id
            ? [was.querySelector("#entries-opens").value, was.querySelector("#entries-closes").value] : null;
        // A number typed and not saved, the same.
        const wasMax = kindEl.querySelector("[data-max]");
        const typedMax = wasMax && wasMax.hasAttribute("data-dirty") && wasMax.getAttribute("data-max") === id ? wasMax.querySelector("input").value : null;
        const off = canWrite() ? "" : " disabled";
        kindEl.innerHTML = `
            <label class="ctl-label" for="entries-kind-event">Each entry for</label>
            <div class="sort-box">
                <select id="entries-kind-event">
                    <option value="none"${id === "none" ? " selected" : ""}>No event</option>
                    ${eventOptions(id, id === "none" ? [] : [{ id, title: (open && open.id === id && open.title) || id }])}
                </select>
            </div>
            <label class="ctl-label" for="entries-kind-what">is</label>
            <div class="sort-box">
                <select id="entries-kind-what"${canWrite() ? "" : " disabled"}>
                    <option value="one"${album ? "" : " selected"}>One picture</option>
                    <option value="album"${album ? " selected" : ""}>A submission of several pictures</option>
                </select>
            </div>
            ${album ? `<div class="ee-times ee-max" data-max="${escapeHtml(id)}">
                <label class="ctl-label" for="entries-max">Most pictures</label>
                <input type="number" class="ctl-input" id="entries-max" min="${MAX_LEAST}" max="${MAX_CEILING}" step="1" inputmode="numeric" value="${maxOf(id)}"${off}>
                <button type="button" class="admin-action-pill" data-max-save${off}>Save limit</button>
                <span class="admin-hint ee-open-now">${MAX_LEAST} to ${MAX_CEILING}. Submissions already sent stay as they are.</span>
            </div>` : ""}
            <span class="admin-hint ee-open-now">${escapeHtml(titled ? `Taking several pictures: ${titled}.` : "Every event is taking one picture.")}</span>
            ${id === "none" ? "" : timesRow(id)}`;
        const maxNow = typedMax !== null && kindEl.querySelector("[data-max]");
        if (maxNow) { maxNow.setAttribute("data-dirty", ""); maxNow.querySelector("input").value = typedMax; }
        const now = typed && kindEl.querySelector("[data-times]");
        if (now) {
            now.setAttribute("data-dirty", "");
            now.querySelector("#entries-opens").value = typed[0];
            now.querySelector("#entries-closes").value = typed[1];
        }
    }
    kindEl.addEventListener("input", e => {
        const row = e.target.closest && e.target.closest("[data-times], [data-max]");
        if (row) row.setAttribute("data-dirty", "");
    });

    /* An event's own opening and closing times for entries (16 Dec 2026, the
       owner's), typed in UTC. Blank uses the event's dates in the archive.
       They count on Automatic, and when the event is picked above. */
    const toBox = iso => { const t = iso ? Date.parse(iso) : NaN; return Number.isFinite(t) ? new Date(t).toISOString().slice(0, 16) : ""; };
    /* With seconds too (16 Dec 2026, the bug scan): a box given "…T19:00:30"
       made "…:30:00Z", and toISOString threw before Save could say anything.
       null for a time that can't be read. */
    const fromBox = v => {
        if (!v) return "";
        const t = Date.parse(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v) ? v + ":00Z" : v + "Z");
        return Number.isFinite(t) ? new Date(t).toISOString() : null;
    };
    function timesRow(id) {
        const own = entryTimes[id] || {};
        const ev = events.find(e => e.id === id);
        const fallback = ev && ev.date ? `blank uses the archive's ${when(ev.date)}` : "the archive has no date for it";
        const off = canWrite() ? "" : " disabled";
        return `
            <div class="ee-times" data-times="${escapeHtml(id)}">
                <label class="ctl-label" for="entries-opens">Opens (UTC)</label>
                <input type="datetime-local" class="ctl-input ee-time" id="entries-opens" step="60" value="${escapeHtml(toBox(own.opensAt))}"${off}>
                <label class="ctl-label" for="entries-closes">Closes (UTC)</label>
                <input type="datetime-local" class="ctl-input ee-time" id="entries-closes" step="60" value="${escapeHtml(toBox(own.closesAt))}"${off}>
                <button type="button" class="admin-action-pill" data-times-save${off}>Save times</button>
                ${own.opensAt || own.closesAt ? `<button type="button" class="admin-action-pill" data-times-clear${off}>Clear</button>` : ""}
                <span class="admin-hint ee-open-now">${escapeHtml(own.opensAt || own.closesAt ? "Set here, and not shown to entrants." : `None set: ${fallback}.`)}</span>
            </div>`;
    }
    /* Whether an event still takes entries now with these times ("" for the
       archive's date), as far as this page can tell. On Automatic one with no
       opening time of its own may lose its turn to another. */
    function staysOpen(id, opensAt, closesAt) {
        const ev = events.find(x => x.id === id) || {};
        const from = Date.parse(opensAt || ev.date || ""), to = Date.parse(closesAt || ev.endDate || "");
        return (config.mode === "event" || !!opensAt) && from <= Date.now() && Date.now() < to;
    }
    /* The most pictures a submission may have, for the event shown (22 Dec 2026, the owner's). */
    async function saveMax() {
        const row = kindEl.querySelector("[data-max]");
        if (!row || !canWrite() || row.querySelector("button").disabled) return;
        const id = row.getAttribute("data-max"), box = row.querySelector("input");
        const max = /^\d+$/.test(box.value.trim()) ? Number(box.value) : NaN;
        if (!(max >= MAX_LEAST && max <= MAX_CEILING)) { flash(`Pick a whole number from ${MAX_LEAST} to ${MAX_CEILING}.`, true); box.focus(); return; }
        const mine = sessionNo;
        const dropped = loadsOut > 0;       // as the choice above it does
        loadGen++;
        kindSaving++;
        kindPick = id;
        row.removeAttribute("data-dirty");
        row.querySelectorAll("button, input").forEach(x => { x.disabled = true; });
        try {
            const out = await Api.setEventEntryAlbum(token(), id, true, max);
            if (mine !== sessionNo) return;
            albumEvents = (out && out.albumEvents) || albumEvents;
            albumMax = (out && out.albumMax) || albumMax;
            flash(`${id === "none" ? "Entries under no event" : `Entries for ${eventTitle(id)}`} can now have up to ${maxOf(id)} pictures.`);
        } catch (err) {
            if (mine !== sessionNo) return;
            if (!sessionGone(err)) flash(`Not saved: ${(err && err.message) || "something went wrong"}`, true);
            row.setAttribute("data-dirty", "");
        } finally {
            kindSaving--;
        }
        if (mine !== sessionNo) return;
        renderKind();
        if (dropped && token()) load({ auto: true });
    }
    kindEl.addEventListener("keydown", e => { if (e.key === "Enter" && e.target.id === "entries-max") { e.preventDefault(); saveMax(); } });
    kindEl.addEventListener("click", async e => {
        if (e.target.closest("[data-max-save]")) { saveMax(); return; }
        const btn = e.target.closest("[data-times-save], [data-times-clear]");
        if (!btn || !canWrite()) return;
        let row = btn.closest("[data-times]");
        const id = row.getAttribute("data-times");
        const clear = btn.hasAttribute("data-times-clear");
        const opensAt = clear ? "" : fromBox(row.querySelector("#entries-opens").value);
        const closesAt = clear ? "" : fromBox(row.querySelector("#entries-closes").value);
        if (opensAt === null || closesAt === null) { flash("That isn't a time that can be read. Pick the date and time again.", true); return; }
        if (opensAt && closesAt && Date.parse(closesAt) <= Date.parse(opensAt)) { flash("Entries have to close after they open.", true); return; }
        const mine = sessionNo;
        // These times would stop the event taking entries: asked first, as the menu above does.
        const on = takingNow();
        if (on && on.now && on.ev.id === id && !staysOpen(id, opensAt, closesAt)) {
            const ok = await ask(`${takingLine(on)} ${clear || (!opensAt && !closesAt) ? "Clear its times? It goes by its dates in the archive then, and may stop taking them." : "These times would stop that. Save them?"}`, { danger: true });
            if (!ok || mine !== sessionNo) return;
            // Redrawn while that was up, perhaps.
            const again = kindEl.querySelector("[data-times]");
            if (again && again.getAttribute("data-times") === id) row = again;
        }
        loadGen++;
        row.removeAttribute("data-dirty");      // saved (or cleared): the redraw shows what is stored
        row.querySelectorAll("button, input").forEach(x => { x.disabled = true; });
        try {
            const out = await Api._write(`${ENTRIES_FN}?action=times&event=${encodeURIComponent(id)}`, "PUT", token(), { opensAt, closesAt });
            if (mine !== sessionNo) return;
            entryTimes = (out && out.entryTimes) || entryTimes;
            config = (out && out.config) || config;
            open = (out && out.open) || null;
            const name = eventTitle(id);
            flash(clear || (!opensAt && !closesAt) ? `${name} uses its archive dates again.`
                : `Entries for ${name}${opensAt ? ` open at ${whenExact(opensAt)}` : ""}${opensAt && closesAt ? " and" : ""}${closesAt ? ` close at ${whenExact(closesAt)}` : ""}.`
                  + (config.mode === "auto" || (config.mode === "event" && config.eventId === id) ? "" : ` Set "Entries go to" to Automatic or to ${name} for this to count.`));
        } catch (err) {
            if (mine !== sessionNo) return;
            if (!sessionGone(err)) flash(`Not saved: ${(err && err.message) || "something went wrong"}`, true);
            if (!clear) row.setAttribute("data-dirty", "");     // not saved: keep what was typed
        }
        if (mine !== sessionNo) return;
        renderOpen();
        renderKind();
    });
    kindEl.addEventListener("change", async e => {
        if (e.target.id === "entries-kind-event") {
            const next = e.target.value;
            if (!kindTyped() || await dropTyping()) {
                kindEl.querySelectorAll("[data-dirty]").forEach(x => x.removeAttribute("data-dirty"));
                kindPick = next;
            }
            renderKind();
            const again = kindEl.querySelector("#entries-kind-event");
            if (again) again.focus();
            return;
        }
        if (e.target.id !== "entries-kind-what" || !canWrite()) return;
        const id = kindPick = kindEl.querySelector("#entries-kind-event").value;
        const album = e.target.value === "album";
        const mine = sessionNo;
        /* A read already out (the once-a-minute one, say) carries the old
           choice and could land after this save, showing it again (13 Dec
           2026, the bug scan). It is dropped, and read again once this is
           answered. */
        const dropped = loadsOut > 0;
        loadGen++;
        kindSaving++;
        e.target.disabled = true;
        try {
            const out = await Api.setEventEntryAlbum(token(), id, album);
            if (mine !== sessionNo) return;
            albumEvents = (out && out.albumEvents) || albumEvents;
            albumMax = (out && out.albumMax) || albumMax;
            flash(`${id === "none" ? "Entries under no event" : `Entries for ${eventTitle(id)}`} are now ${album ? `submissions of up to ${maxOf(id)} pictures` : "one picture each"}.`);
        } catch (err) {
            if (mine !== sessionNo) return;
            if (!sessionGone(err)) flash(`Not changed: ${(err && err.message) || "something went wrong"}`, true);
        } finally {
            kindSaving--;
        }
        if (mine !== sessionNo) return;
        renderKind();
        if (dropped && mine === sessionNo && token()) load({ auto: true });
    });

    /* A name looked for is looked for under every status: whoever lost their
       link may have been judged already. */
    let findTimer = null;
    function findNow() {
        clearTimeout(findTimer);
        const want = findEl.value.trim();
        if (want === find) return;
        /* Under every status while it looks, and back to the tab it was on
           once the box is cleared (16 Dec 2026, the bug scan: it stayed on All). */
        if (want && !find) { statusBeforeFind = status; status = "all"; }
        else if (!want && find) { status = statusBeforeFind || status; statusBeforeFind = ""; }
        find = want;
        page = 0;
        load();
    }
    if (findEl) {
        findEl.addEventListener("input", () => { clearTimeout(findTimer); findTimer = setTimeout(findNow, 350); });
        findEl.addEventListener("keydown", e => { if (e.key === "Enter") findNow(); });
    }

    // ------------------------------------------------- the bar and the tabs

    /* Layout B (16 Dec 2026, the owner's pick of the mock-ups): the event
       being looked at, whether entries are being taken, and three tabs:
       Review (the list and the picked entry), Results (places and the
       wheel) and Settings (where entries go, and what an event takes). */
    const eventSel = panel.querySelector("#entries-event");
    const liveEl = panel.querySelector("#entries-live");
    const tabsEl = panel.querySelector("#entries-tabs");
    const previewEl = panel.querySelector("#entries-preview");
    const saidEl = panel.querySelector("#entries-said");
    const sortEl = panel.querySelector("#entries-sort");
    const ALBUM_FN = "/.netlify/functions/event-albums";

    function renderBar() {
        if (eventSel && document.activeElement !== eventSel) {
            const seen = entries.filter(x => x.eventId).map(x => ({ id: x.eventId, title: x.eventTitle || x.eventId }));
            if (eventFilter && eventFilter !== "none") seen.push({ id: eventFilter, title: eventTitle(eventFilter) });
            eventSel.innerHTML = `
                <option value=""${eventFilter === "" ? " selected" : ""}>Every event</option>
                <option value="none"${eventFilter === "none" ? " selected" : ""}>No event</option>
                ${eventOptions(eventFilter, seen)}`;
        }
        if (liveEl) {
            const w = liveWord();
            liveEl.textContent = w.text;
            liveEl.title = w.title || "";
            liveEl.className = `ee-live ee-live-${w.kind}`;
            liveEl.hidden = !w.text;
        }
    }

    /* Is the event being looked at taking entries? Said from the same
       answer as the line in Settings (renderOpen). */
    function liveWord() {
        if (!loadedAt) return { kind: "shut", text: "" };
        if (config.mode === "closed") return { kind: "shut", text: "Entries closed", title: "Settings: no entries are taken at all." };
        const goes = open && open.id ? open.id : "none";
        const name = open && open.title ? open.title : "no event";
        if (open && open.title && open.shut === "before") {
            const mine = !eventFilter || eventFilter === goes;
            return mine ? { kind: "soon", text: `Opens ${when(open.opensAt)}`, title: `Entries for ${open.title} open by themselves then.` }
                : { kind: "shut", text: "Not taking entries", title: `New entries will go to ${open.title}.` };
        }
        if (open && open.shut === "hidden") return { kind: "shut", text: "Entries closed", title: `${open.title} is hidden from the site. Show it to take entries.` };
        if (open && open.title && open.shut === "after") return { kind: "shut", text: "Entries closed", title: `${open.title} has ended.` };
        if (!eventFilter) return { kind: "live", text: `Taking entries${goes === "none" ? " (no event)" : `: ${name}`}`, title: open && open.closesAt ? `Until ${when(open.closesAt)}.` : "" };
        if (eventFilter === goes) return { kind: "live", text: "Taking entries", title: open && open.closesAt ? `Until ${when(open.closesAt)}.` : "" };
        return { kind: "shut", text: "Not taking entries", title: goes === "none" ? "New entries go under no event." : `New entries go to ${name}.` };
    }

    // Opens, Closes or the picture limit, typed and not saved.
    const kindTyped = () => !!kindEl.querySelector("[data-times][data-dirty], [data-max][data-dirty]");
    const dropTyping = () => ask("Discard your unsaved changes? What you typed under Results or Settings hasn't been saved.", { danger: true });

    if (eventSel) eventSel.addEventListener("change", async () => {
        const next = eventSel.value;
        /* Asked first (26 Dec 2026, the bug scan): typing under Results, or
           under Settings for another event, went without a word. */
        const kindNow = kindEl.querySelector("#entries-kind-event");
        const kindGoes = !!next && kindTyped() && !(kindNow && kindNow.value === next);
        if (resultsDirty || kindGoes) {
            const ok = await dropTyping();
            if (!ok) { eventSel.value = eventFilter; return; }
            resultsDirty = false;
            if (kindGoes) kindEl.querySelectorAll("[data-dirty]").forEach(x => x.removeAttribute("data-dirty"));
        }
        eventFilter = eventSel.value = next;
        // Settings follow the event picked here.
        if (eventFilter) kindPick = eventFilter;
        page = 0;
        selectedId = "";
        selIndex = 0;
        load();
    });

    function showTab(next) {
        tab = next;
        tabsEl.querySelectorAll("[data-tab]").forEach(b => {
            const on = b.dataset.tab === next;
            b.classList.toggle("active", on);
            b.setAttribute("aria-selected", String(on));
            b.tabIndex = on ? 0 : -1;
        });
        panel.querySelectorAll("[data-pane]").forEach(p => { p.hidden = p.dataset.pane !== next; });
    }
    if (tabsEl) {
        tabsEl.addEventListener("click", e => {
            const b = e.target.closest("[data-tab]");
            if (b) showTab(b.dataset.tab);
        });
        // Arrow keys between the tabs, as a tab list does.
        tabsEl.addEventListener("keydown", e => {
            if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
            const all = Array.from(tabsEl.querySelectorAll("[data-tab]"));
            const i = all.findIndex(b => b.dataset.tab === tab);
            const n = all[(i + (e.key === "ArrowRight" ? 1 : all.length - 1)) % all.length];
            e.preventDefault();
            e.stopPropagation();
            showTab(n.dataset.tab);
            n.focus();
        });
        showTab("review");
    }

    if (sortEl) sortEl.addEventListener("change", () => {
        sort = sortEl.value === "old" ? "old" : "new";
        page = 0;
        selectedId = "";
        selIndex = 0;
        load();
    });

    function renderFilters() {
        const sum = STATUS_TABS.slice(0, 4).reduce((n, [k]) => n + (Number(counts[k]) || 0), 0);
        // Changed in place once drawn: a press isn't lost to a redraw under it.
        if (!filtersEl.querySelector("[data-status]")) {
            filtersEl.innerHTML = `
            <div class="ctl-seg" role="group" aria-label="Which entries">
                ${STATUS_TABS.map(([k, label]) => `<button type="button" class="btn-enter-mini" data-status="${k}">${escapeHtml(label)} <span class="ee-count" hidden></span></button>`).join("")}
            </div>`;
        }
        filtersEl.querySelectorAll("[data-status]").forEach(b => {
            const k = b.dataset.status, n = k === "all" ? sum : Number(counts[k]) || 0, c = b.querySelector(".ee-count");
            b.classList.toggle("active", k === status);
            b.setAttribute("aria-pressed", String(k === status));
            c.hidden = !n;
            c.textContent = n || "";
        });
    }

    filtersEl.addEventListener("click", e => {
        const b = e.target.closest("[data-status]");
        if (!b || b.dataset.status === status) return;
        status = b.dataset.status;
        // A search still typed keeps its tab once cleared: this one.
        if (find) statusBeforeFind = status;
        page = 0;
        selectedId = "";
        selIndex = 0;
        load();
    });

    // ------------------------------------------------------------- the list

    const STATUS_DOT = { new: "New", reviewed: "Approved", winner: "Winner", rejected: "Rejected" };

    // "16 Dec 21:45:50": the list's own short time, in UTC.
    function whenShort(iso) {
        const t = Date.parse(iso);
        if (!Number.isFinite(t)) return "";
        const d = new Date(t);
        const two = n => String(n).padStart(2, "0");
        return `${d.getUTCDate()} ${d.toLocaleString("en-GB", { timeZone: "UTC", month: "short" })} ${two(d.getUTCHours())}:${two(d.getUTCMinutes())}:${two(d.getUTCSeconds())}`;
    }

    function liveAlbum(entry) {
        return entry.album && entry.album.token && !entry.album.gone ? entry.album : null;
    }
    function pictureCount(entry) {
        const album = liveAlbum(entry);
        if (album) return Math.max(1, Number(album.count) || 1);
        return entry.image && entry.image.key ? 1 : 0;
    }
    // A submission's picture is public by its link; a single one needs the admin token.
    function albumPicture(entry, n, small) {
        return `${ALBUM_FN}?a=${encodeURIComponent(entry.album.token)}&n=${n}${small ? "&small=1" : ""}`;
    }

    /* Single pictures are fetched only as they scroll into sight (16 Dec
       2026, the stress test: thirty 4MB pictures were fetched at once,
       whatever loading="lazy" said, because fetch() ran as the row was
       built). */
    const seer = "IntersectionObserver" in window ? new IntersectionObserver(seen => {
        seen.forEach(s => {
            if (!s.isIntersecting) return;
            seer.unobserve(s.target);
            if (s.target._fill) s.target._fill();
        });
    }, { rootMargin: "200px" }) : null;

    function fillShot(box, entry, label) {
        box.textContent = "";
        box.classList.remove("is-missing");
        const album = liveAlbum(entry);
        /* A single entry's small copy when it has one (16 Dec 2026): the list
           needs no 4MB picture. The preview still loads the full one. */
        const key = entry.image && (entry.image.smallKey || entry.image.key);
        const im = document.createElement("img");
        im.alt = label;
        im.decoding = "async";
        if (album) {
            im.loading = "lazy";
            im.src = albumPicture(entry, 1, true);
            im.addEventListener("error", () => { box.classList.add("is-missing"); box.textContent = "gone"; }, { once: true });
            box.appendChild(im);
            return;
        }
        if (!key) {
            box.classList.add("is-missing");
            box.textContent = entry.album ? "deleted" : "no picture";
            return;
        }
        box.appendChild(im);
        const full = entry.image.key;
        box._fill = () => {
            // A small copy that can't be read falls back to the full picture.
            imageUrl(key).catch(err => (key !== full && full && !(err && err.status === 401) ? imageUrl(full) : Promise.reject(err))).then(url => { im.src = url; }).catch(err => {
                if (sessionGone(err)) return;
                box.classList.add("is-missing");
                box.textContent = "gone";
            });
        };
        if (seer) seer.observe(box); else box._fill();
    }

    /* The pictures fetched with the token for entries no longer on the page
       are let go (16 Dec 2026, the stress test: paging through 500 kept them
       all, a gigabyte or two). */
    function pruneImages() {
        const keep = new Set(entries.flatMap(e => (e.image ? [e.image.key, e.image.smallKey] : [])).filter(Boolean));
        Array.from(imageUrls.keys()).forEach(k => { if (!keep.has(k)) dropImage(k); });
    }

    function item(entry) {
        const st = entry.status || "new";
        const b = document.createElement("div");
        b.className = "ee-item";
        b.id = `ee-item-${entry.id}`;
        b.dataset.id = entry.id;
        b.dataset.status = st;
        b.setAttribute("role", "option");
        const on = entry.id === selectedId;
        b.setAttribute("aria-selected", String(on));
        b.tabIndex = on ? 0 : -1;
        if (pending.has(entry.id)) b.classList.add("is-saving");

        const shot = document.createElement("span");
        shot.className = "ee-item-shot";
        fillShot(shot, entry, "");
        b.appendChild(shot);

        const info = document.createElement("span");
        info.className = "ee-item-info";
        const name = document.createElement("span");
        name.className = "ee-item-name";
        name.textContent = entry.habboName || "(no name)";
        info.appendChild(name);
        if (entry.correction === true) {
            const c = document.createElement("span");
            c.className = "ee-tag ee-tag-fix";
            c.textContent = "Correction";
            c.title = "This entrant's second entry for this event, sent to correct their first";
            info.appendChild(c);
        }
        if (Number.isInteger(entry.place) && entry.place > 0 && (st === "reviewed" || st === "winner")) {
            const p = document.createElement("span");
            p.className = "ee-tag ee-tag-place";
            p.textContent = ordinal(entry.place);
            info.appendChild(p);
        }
        if (lateText(entry)) info.appendChild(lateTag(entry));
        info.append(...twinTags(entry));
        const sub = document.createElement("span");
        sub.className = "ee-item-sub";
        const n = pictureCount(entry);
        // The time first when the event's name is there too: it was cut off the end (26 Dec 2026, the owner's).
        const bits = eventFilter ? [] : [whenShort(sentAt(entry))];
        if (!eventFilter) bits.push(entry.eventId ? eventTitle(entry.eventId, entry.eventTitle) : "No event");
        if (liveAlbum(entry)) bits.push(`${n} picture${n === 1 ? "" : "s"}`);
        if (eventFilter) bits.push(whenShort(sentAt(entry)));
        sub.textContent = bits.join(" · ");
        sub.title = whenTitle(sentAt(entry)) + (arrivedLater(entry) ? `. All in ${arrivedText(entry)}` : "");
        info.appendChild(sub);
        b.appendChild(info);

        const dot = document.createElement("span");
        dot.className = `ee-dot ee-dot-${st}`;
        dot.title = STATUS_DOT[st] || "New";
        const said = document.createElement("span");
        said.className = "visually-hidden";
        said.textContent = STATUS_DOT[st] || "New";
        dot.appendChild(said);
        b.appendChild(dot);

        b.addEventListener("click", () => {
            select(entry.id, { focus: true });
            toPreview();
        });
        return b;
    }

    // On a narrow screen the preview is under the list.
    function toPreview() {
        if (previewEl && !previewEl.closest("[hidden]") && window.matchMedia("(max-width: 980px)").matches) previewEl.scrollIntoView({ block: "start", behavior: "smooth" });
    }

    // `how`: "live" for what came by itself, "still" for the read after a change.
    function renderList(how) {
        const hold = holdScroll(how);
        if (!entries.length) {
            listEl.innerHTML = "";
            selectedId = "";
            const p = document.createElement("p");
            p.className = "admin-empty";
            p.textContent = total > 0 ? "Loading…"
                : find ? `No entries from a name with "${find}" in it.`
                : status === "new" ? "No new entries. All caught up." : "Nothing here.";
            listEl.appendChild(p);
            renderPreview();
            return;
        }
        /* The one picked stays picked; one that has left the list (approved
           out of New, say) hands over to the entry now in its place. */
        if (selEdge) { selectedId = (selEdge === "last" ? entries[entries.length - 1] : entries[0]).id; selEdge = ""; }
        // Nothing picked, after a refresh found the last one gone (keepPicked).
        const none = !!pickedGone && !selectedId;
        if (!none) {
            pickedGone = "";
            if (!entries.some(e => e.id === selectedId)) selectedId = entries[Math.min(selIndex, entries.length - 1)].id;
            selIndex = entries.findIndex(e => e.id === selectedId);
            listEl.setAttribute("aria-activedescendant", `ee-item-${selectedId}`);
        } else listEl.removeAttribute("aria-activedescendant");
        /* A row that says the same is left where it is (26 Dec 2026): a click,
           the focus and its picture carry on through an entry coming in. */
        const old = new Map(Array.from(listEl.children).filter(el => el._said).map(el => [el.dataset.id, el]));
        const rows = entries.map(entry => {
            const said = JSON.stringify([entry, pending.has(entry.id), eventFilter, eventTitle(entry.eventId, entry.eventTitle)]);
            const had = old.get(entry.id);
            const el = had && had._said === said && !had.querySelector(".ee-item-shot.is-missing") ? had : item(entry);
            el._said = said;
            const on = entry.id === selectedId;
            el.setAttribute("aria-selected", String(on));
            el.tabIndex = on ? 0 : -1;
            el.classList.toggle("is-fresh", glowing.has(entry.id));
            return el;
        });
        const keep = new Set(rows);
        Array.from(listEl.childNodes).forEach(el => { if (!keep.has(el)) el.remove(); });
        rows.forEach((el, i) => { if (listEl.children[i] !== el) listEl.insertBefore(el, listEl.children[i] || null); });
        // Tab still reaches the list.
        if (none) listEl.firstElementChild.tabIndex = 0;
        hold();
        if (how !== "live" || drawnId !== selectedId || (drawnAs !== previewWords() && !inUse(previewEl))) renderPreview();
        seeArrivals();
    }
    // What the preview shows, as words: drawn again by itself only when they change.
    let drawnAs = "";
    function previewWords() {
        return JSON.stringify([entries.find(e => e.id === selectedId) || pickedGone, eventFilter, results && results.places, results && results.placed, role(), events.length]);
    }

    // ------------------------------------------------------------------ live

    /* NEW ENTRIES COME IN BY THEMSELVES (26 Dec 2026, the owner's). While the
       panel and the tab are showing, a beat asks for the server's tallies
       (one read), and only a change in them reads the list again. The rows go
       in where they belong. Watched from the top, they are seen to; while
       somebody works here (WORKING_MS), or is further down, what they look at
       keeps its place, and a button says how many have come and goes there. */
    let beatTimer = null, beating = false;
    let fails = 0;                  // asks in a row with no answer
    let okAt = 0;                   // the last answer
    let usedAt = 0;                 // the last key or pointer in the panel
    let pushed = -1;                // where the list was put to keep its place, having been at the top
    let base = null;                // event -> how many entries, when all that had come had been seen
    const fresh = new Map();        // the arrivals listed since -> their event
    const seen = new Set();         // those of them that have been in sight
    const known = new Set();        // every entry this page has listed
    const glowing = new Set();      // the arrivals still lit
    let toSay = 0, saidAt = 0, sayTimer = null, saidDown = false;

    const keyOf = id => (id === null || id === undefined ? "none" : id);
    const totalsOf = p => { const m = new Map(); ((p && p.groups) || []).forEach(g => m.set(keyOf(g.event), (m.get(keyOf(g.event)) || 0) + g.n)); return m; };
    const newIn = p => ((p && p.groups) || []).reduce((n, g) => n + (g.status === "new" ? g.n : 0), 0);
    const inView = event => !eventFilter || eventFilter === event;
    const entriesWord = n => `${n} new entr${n === 1 ? "y" : "ies"}`;
    const rowOf = id => Array.from(listEl.children).find(el => el.dataset.id === id);

    ["pointermove", "pointerdown", "wheel", "keydown", "touchmove"].forEach(k => panel.addEventListener(k, () => { usedAt = Date.now(); }, { passive: true, capture: true }));
    // Nothing is redrawn between a press and its release.
    let pressing = false;
    document.addEventListener("pointerdown", () => { pressing = true; }, true);
    ["pointerup", "pointercancel", "dragend"].forEach(k => document.addEventListener(k, () => { pressing = false; }, true));
    async function letGo() {
        for (let i = 0; pressing && i < 40; i++) await new Promise(r => setTimeout(r, 80));
        await new Promise(r => setTimeout(r, 0));       // the click itself first
    }

    /* Where the list is, over a redraw: call it before, and what it answers
       after. By itself it stays at the top for somebody watching; otherwise
       the picked row, or else the first in sight, stays at the same height. */
    function holdScroll(how) {
        const top = listEl.scrollTop, box = listEl.getBoundingClientRect();
        const atTop = top <= 4 || top === pushed;
        if (!how || !box.height) return () => { listEl.scrollTop = top; };
        if (atTop && sort === "new" && Date.now() - usedAt > WORKING_MS) return () => { listEl.scrollTop = 0; pushed = -1; };
        const rows = Array.from(listEl.children).filter(el => { const r = el.getBoundingClientRect(); return r.bottom > box.top + 4 && r.top < box.bottom - 4; })
            .map(el => ({ id: el.dataset.id, y: el.getBoundingClientRect().top - box.top, picked: el.getAttribute("aria-selected") === "true" }))
            .sort((a, b) => Number(b.picked) - Number(a.picked));
        return () => {
            const still = rows.find(r => rowOf(r.id));
            if (still) listEl.scrollTop += rowOf(still.id).getBoundingClientRect().top - listEl.getBoundingClientRect().top - still.y;
            pushed = atTop && listEl.scrollTop > 4 ? listEl.scrollTop : -1;
        };
    }

    // The list has been read: which of it has come since the last.
    function noteArrivals(before, auto) {
        if (!base) base = totalsOf(synced);
        const from = before && before.last ? Date.parse(before.last) - 2 * 60 * 1000 : Infinity;
        entries.forEach(e => {
            if (known.has(e.id)) return;
            known.add(e.id);
            if (!(Date.parse(e.createdAt) >= from)) return;
            fresh.set(e.id, keyOf(e.eventId));
            if (!auto) return;
            glowing.add(e.id);
            setTimeout(() => {
                glowing.delete(e.id);
                const el = rowOf(e.id);
                if (el) el.classList.remove("is-fresh");
            }, 5000);
        });
    }

    // The page being shown is the one entries come in on, at its top or, oldest first, its foot.
    const comesHere = () => !find && (status === "all" || status === "new") && (sort === "old" ? (page + 1) * pageSize >= total : page === 0);
    const atEnd = () => (sort === "old" ? listEl.scrollTop + listEl.clientHeight >= listEl.scrollHeight - 8 : listEl.scrollTop <= 8);

    /* Which arrivals have been in sight, and the button for the rest. At the
       end they come in at, the run of them there counts as seen. */
    function seeArrivals() {
        if (!freshEl || !base) return;
        const box = listEl.getBoundingClientRect();
        const showing = !document.hidden && !panel.hidden && tab === "review" && box.height > 0 && box.bottom > 60 && box.top < window.innerHeight - 40;
        if (showing) {
            Array.from(listEl.children).forEach(el => {
                if (!fresh.has(el.dataset.id)) return;
                const r = el.getBoundingClientRect(), mid = (r.top + r.bottom) / 2;
                if (mid > Math.max(box.top, 0) && mid < Math.min(box.bottom, window.innerHeight)) seen.add(el.dataset.id);
            });
            if (comesHere() && atEnd()) {
                const rows = sort === "old" ? entries.slice().reverse() : entries;
                const stop = rows.findIndex(e => !fresh.has(e.id));
                rows.slice(0, stop < 0 ? rows.length : stop).forEach(e => seen.add(e.id));
                // The page is all arrivals, or all there is: none is waiting elsewhere.
                if ((stop < 0 || total <= pageSize) && !entries.some(e => fresh.has(e.id) && !seen.has(e.id))) allSeen(inView);
            }
        }
        paintFresh();
    }
    function allSeen(which) {
        const now = totalsOf(synced);
        new Set([...now.keys(), ...base.keys()]).forEach(id => {
            if (!which(id)) return;
            base.set(id, now.get(id) || 0);
            fresh.forEach((ev, k) => { if (ev === id) { fresh.delete(k); seen.delete(k); } });
        });
    }
    // How many have come and not been seen: here, and under events the list isn't showing.
    function waiting() {
        const out = { here: 0, there: 0, events: [] };
        if (!base) return out;
        const looked = new Map();
        seen.forEach(k => looked.set(fresh.get(k), (looked.get(fresh.get(k)) || 0) + 1));
        totalsOf(synced).forEach((n, id) => {
            const left = Math.max(0, n - (base.get(id) || 0) - (looked.get(id) || 0));
            if (!left) return;
            if (inView(id)) out.here += left; else { out.there += left; out.events.push(id); }
        });
        return out;
    }
    function paintFresh() {
        if (!freshEl) return;
        const w = waiting(), n = w.here || w.there;
        const where = w.events.length === 1 ? (w.events[0] === "none" ? "no event" : eventTitle(w.events[0])) : "other events";
        const words = !n ? "" : w.here ? entriesWord(n) : `${entriesWord(n)} for ${where}`;
        if (freshEl.textContent !== words) freshEl.textContent = words;
        freshEl.hidden = !n;
    }
    if (freshEl) freshEl.addEventListener("click", async () => {
        const w = waiting(), here = w.here > 0;
        if (!here && !w.there) return paintFresh();
        if (!here || !comesHere()) {
            if (!here) {
                if ((resultsDirty || kindTyped()) && !(await dropTyping())) return;
                resultsDirty = false;
                kindEl.querySelectorAll("[data-dirty]").forEach(x => x.removeAttribute("data-dirty"));
                eventFilter = w.events.length === 1 ? w.events[0] : "";
                if (eventFilter) kindPick = eventFilter;
            }
            if (status !== "all") status = "new";
            clearTimeout(findTimer);
            if (findEl) findEl.value = "";
            find = statusBeforeFind = "";
            selectedId = "";
            selIndex = 0;
            page = 0;
            await load();
            if (sort === "old" && total > pageSize) { page = Math.ceil(total / pageSize) - 1; await load(); }
            focusPicked();
        }
        listEl.scrollTop = sort === "old" ? listEl.scrollHeight : 0;
        pushed = -1;
        // One whose Send was pressed a while before its pictures were in is further down.
        seeArrivals();
        const row = Array.from(listEl.children).find(el => fresh.has(el.dataset.id) && !seen.has(el.dataset.id));
        if (row) nudge(listEl, row);
        allSeen(here ? inView : id => w.events.includes(id));
        paintFresh();
        if (window.matchMedia("(max-width: 980px)").matches) listEl.scrollIntoView({ block: "nearest" });
    });
    document.addEventListener("scroll", () => { if (!panel.hidden) seeArrivals(); }, { passive: true, capture: true });

    // Entries open or close by themselves at a set time: the word at the top follows.
    let turnedAt = 0;
    function openTurned() {
        const at = Date.parse(open && open.shut === "before" ? open.opensAt : open && !open.shut ? open.closesAt : "");
        if (!(at <= Date.now()) || at === turnedAt) return false;
        turnedAt = at;
        return true;
    }

    function nextBeat(ms) {
        clearTimeout(beatTimer);
        beatTimer = setTimeout(beat, ms);
    }
    async function beat() {
        clearTimeout(beatTimer);
        // Each of these starts it again: onShownChange, visibilitychange, and signing in.
        if (panel.hidden || document.hidden || !token() || beating) return;
        /* Not under the Prize Wheel (1 Nov 2026, the bug scan): the
           list is out of sight, and a session that ran out mid-draw
           answered this read 401, whose lock-out closed the wheel on
           camera with the winner unsaved. Mark as Winner re-reads. */
        if (window.PrizeWheel && window.PrizeWheel.isOpen()) return nextBeat(2000);
        const taken = () => busy || kindSaving || pending.size || loadsOut;
        if (taken()) return nextBeat(700);
        beating = true;
        const mine = sessionNo;
        let wait = BEAT_MS;
        try {
            const p = await Api._write(`${RESULTS_FN}?action=pulse`, "GET", token());
            if (mine !== sessionNo) return;
            const due = !synced || Date.now() - loadedAt > FULL_MS || openTurned();
            if (!due && p.sig === synced.sig) answered();
            else if (taken()) wait = 700;       // something pressed meanwhile reads it itself
            else {
                const did = await load({ auto: true, live: true, results: due || p.judged !== synced.judged });
                if (mine !== sessionNo) return;
                if (did === false) throw new Error("the list wasn't read");
                if (did !== true) wait = 700;
            }
        } catch (err) {
            if (mine !== sessionNo || sessionGone(err)) return;
            fails++;
            wait = Math.min(BEAT_SLOWEST_MS, BEAT_MS * Math.pow(2, fails - 1));
        } finally {
            beating = false;
            if (mine === sessionNo) {
                sayLive();
                // Put off while its box was in use.
                if (drawnId && drawnAs !== previewWords() && !inUse(previewEl) && !pending.size) keepingFocus(renderPreview);
            }
        }
        nextBeat(wait);
    }
    function answered() {
        okAt = Date.now();
        fails = 0;
        const n = [...totalsOf(synced)].reduce((x, [, y]) => x + y, 0);
        if (hadThen !== null && n > hadThen) sayArrivals(n - hadThen);
        hadThen = n;
    }
    let hadThen = null;             // how many entries there were at the last answer

    // When this tab's session ends, from the token itself; 0 if it can't be read.
    function sessionEnds() {
        try { return JSON.parse(atob(token().split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).exp * 1000 || 0; } catch (e) { return 0; }
    }
    const clockTime = (t, short) => `${new Date(t).toISOString().slice(11, short ? 16 : 19)} UTC`;
    function sayLive() {
        if (!updatedEl) return;
        const down = fails > 1;         // one missed look isn't worth a word
        const ends = sessionEnds();
        updatedEl.textContent = !okAt ? "" : down ? `Not updating since ${clockTime(okAt)}. Trying again…`
            : `Live · checked ${clockTime(okAt)}${ends && ends - Date.now() < ENDS_SOON_MS ? ` · your session ends at ${clockTime(ends, true)}` : ""}`;
        updatedEl.classList.toggle("is-down", down);
        if (down !== saidDown && liveSaidEl) liveSaidEl.textContent = down ? "The entries aren't updating just now. Still trying." : "The entries are updating again.";
        saidDown = down;
    }
    // One sentence for all that came in half a minute, not one each.
    function sayArrivals(n) {
        toSay += n;
        if (!liveSaidEl || sayTimer) return;
        sayTimer = setTimeout(() => {
            sayTimer = null;
            saidAt = Date.now();
            liveSaidEl.textContent = `${entriesWord(toSay)}. ${newIn(synced)} to judge.`;
            toSay = 0;
        }, Math.max(1500, saidAt + 30 * 1000 - Date.now()));
    }
    const backAgain = () => { if (!document.hidden && !panel.hidden) { if (fails) fails = 1; nextBeat(0); } };
    document.addEventListener("visibilitychange", backAgain);
    window.addEventListener("online", backAgain);
    window.addEventListener("pageshow", backAgain);


    function select(id, opts) {
        if (!entries.some(e => e.id === id)) return;
        const changed = id !== selectedId;
        pickedGone = "";
        if (id !== heldId) heldId = "";
        selectedId = id;
        selIndex = entries.findIndex(e => e.id === id);
        listEl.setAttribute("aria-activedescendant", `ee-item-${id}`);
        let el = null;
        listEl.querySelectorAll(".ee-item").forEach(x => {
            const on = x.dataset.id === id;
            x.setAttribute("aria-selected", String(on));
            x.tabIndex = on ? 0 : -1;
            if (on) el = x;
        });
        if (el) {
            nudge(listEl, el);
            if (opts && opts.focus) el.focus({ preventScroll: true });
        }
        if (changed) renderPreview();
    }

    /* The next or the one before, turning the page at either end. */
    let turning = false;            // a page J or K turned to is loading: until then the list is still the old page
    function step(by) {
        if (!entries.length || turning) return;
        const i = entries.findIndex(e => e.id === selectedId);
        const on = id => { select(id, { focus: true }); toPreview(); };
        const turn = edge => {
            page += by;
            selEdge = edge;
            turning = true;
            load().finally(() => { turning = false; }).then(() => { focusPicked(); toPreview(); });
        };
        if (i < 0) { on(entries[Math.min(selIndex, entries.length - 1)].id); return; }
        const to = i + by;
        if (to >= 0 && to < entries.length) { on(entries[to].id); return; }
        if (to >= entries.length && (page + 1) * pageSize < total) { turn("first"); return; }
        if (to < 0 && page > 0) turn("last");
    }
    function focusPicked() {
        const el = listEl.querySelector(".ee-item[aria-selected='true']");
        if (el) { nudge(listEl, el); el.focus({ preventScroll: true }); }
    }

    // ---------------------------------------------------------- the preview

    function renderPreview() {
        if (!previewEl) return;
        /* Another entry opens at its first picture, however it came to be the
           one picked (18 Dec 2026, the bug scan): approving at picture 7
           opened the next entrant at theirs, their first six missed. */
        const same = selectedId === drawnId;
        const oldStrip = previewEl.querySelector(".ee-pv-strip");
        const scrolled = same ? [previewEl.scrollTop, oldStrip ? oldStrip.scrollLeft : 0] : [0, 0];
        if (!same) { picN = 1; drawnId = selectedId; }
        drawnAs = previewWords();
        previewEl.innerHTML = "";
        const entry = entries.find(e => e.id === selectedId);
        /* Said to a screen reader once, when the entry changes (26 Dec 2026,
           the bug scan: the whole preview was read out at every refresh), and
           not when focus is on its row, which says it already. */
        if (saidEl && (!same || !entry)) {
            const words = entry ? `${entry.habboName || "No name"}, ${STATUS_WORD[entry.status || "new"] || "New"}` : pickedGone;
            setTimeout(() => { if (saidEl.textContent !== words && !(entry && listEl.contains(document.activeElement))) saidEl.textContent = words; }, 60);
        }
        if (!entry) {
            const p = document.createElement("p");
            p.className = "admin-empty ee-preview-empty";
            p.textContent = (pickedGone ? pickedGone + " " : "") + (entries.length ? "Pick an entry on the left." : "Nothing to look at here.");
            previewEl.appendChild(p);
            return;
        }
        const st = entry.status || "new";
        const album = liveAlbum(entry);
        const albumUrl = album ? `${location.origin}/submission/${album.token}` : "";
        const count = pictureCount(entry);
        if (picN > count || picN < 1) picN = 1;
        const who = entry.habboName || "someone";

        // The name, its status, and when.
        const head = document.createElement("div");
        head.className = "ee-pv-head";
        const titles = document.createElement("div");
        titles.className = "ee-pv-titles";
        const h = document.createElement("h3");
        h.className = "ee-pv-name";
        h.textContent = entry.habboName || "(no name)";
        const chip = document.createElement("span");
        chip.className = `de-chip ee-status-${st}`;
        chip.textContent = STATUS_WORD[st] || "New";
        h.appendChild(chip);
        if (Number.isInteger(entry.place) && entry.place > 0 && (st === "reviewed" || st === "winner")) {
            const pl = document.createElement("span");
            pl.className = "de-chip ee-place";
            pl.textContent = `${ordinal(entry.place)} place`;
            h.appendChild(pl);
        }
        if (entry.correction === true) {
            const fix = document.createElement("span");
            fix.className = "de-chip";
            fix.textContent = "Correction";
            fix.title = "This entrant's second entry for this event, sent to correct their first";
            h.appendChild(fix);
        }
        titles.appendChild(h);
        const sent = document.createElement("p");
        sent.className = "ee-pv-when";
        const t = document.createElement("time");
        t.dateTime = sentAt(entry) || "";
        t.title = whenTitle(sentAt(entry));
        t.textContent = whenExact(sentAt(entry));
        sent.append("Sent ", t);
        if (arrivedLater(entry)) sent.append(` · all in ${arrivedText(entry)}`);
        sent.append(` · ${entry.eventId ? eventTitle(entry.eventId, entry.eventTitle) : "No event"}`);
        const flags = (lateText(entry) ? [lateTag(entry)] : []).concat(twinTags(entry));
        if (flags.length) sent.append(document.createElement("br"), ...flags.flatMap(el => [el, " "]));
        titles.appendChild(sent);
        head.appendChild(titles);
        if (albumUrl) {
            const tools = document.createElement("div");
            tools.className = "ee-pv-tools";
            tools.appendChild(button("Copy link", async () => {
                try { await navigator.clipboard.writeText(albumUrl); flash(`${who}'s submission link is copied.`); }
                catch (e) { window.prompt("Copy the submission's link:", albumUrl); }
            }));
            const go = document.createElement("a");
            go.className = "ctl-btn";
            go.href = albumUrl;
            go.target = "_blank";
            go.rel = "noopener";
            go.textContent = "Open submission ↗";
            tools.appendChild(go);
            head.appendChild(tools);
        }
        previewEl.appendChild(head);

        // The picture, big, with the others under it.
        const stage = document.createElement("div");
        stage.className = "ee-pv-stage";
        const big = document.createElement("button");
        big.type = "button";
        big.className = "ee-pv-big";
        big.title = "See it full size (Enter)";
        const img = document.createElement("img");
        img.alt = `Entry from ${who}${count > 1 ? `, picture ${picN} of ${count}` : ""}`;
        big.appendChild(img);
        stage.appendChild(big);
        // A picture that didn't load (26 Dec 2026, the bug scan: an empty black box, easily taken for a bad entry).
        const missing = document.createElement("div");
        missing.className = "ee-pv-missing";
        missing.setAttribute("role", "status");
        missing.hidden = true;
        const missingSays = document.createElement("p");
        missing.append(missingSays, button("Try again", () => { showPic(picN, true); big.focus({ preventScroll: true }); }));
        stage.appendChild(missing);
        const lost = () => {
            big.classList.add("is-missing");
            big._url = "";
            missingSays.textContent = "This picture didn't load.";
            missing.hidden = false;
        };
        const counter = document.createElement("span");
        counter.className = "ee-pv-count";
        let prevBtn = null;
        let nextBtn = null;
        if (count > 1) {
            prevBtn = document.createElement("button");
            prevBtn.type = "button";
            prevBtn.className = "ee-pv-nav ee-pv-prev";
            prevBtn.setAttribute("aria-label", "Picture before (left arrow)");
            prevBtn.textContent = "‹";
            prevBtn.addEventListener("click", () => stepPic(-1));
            nextBtn = document.createElement("button");
            nextBtn.type = "button";
            nextBtn.className = "ee-pv-nav ee-pv-next";
            nextBtn.setAttribute("aria-label", "Next picture (right arrow)");
            nextBtn.textContent = "›";
            nextBtn.addEventListener("click", () => stepPic(1));
            stage.append(prevBtn, nextBtn, counter);
        }
        previewEl.appendChild(stage);

        let strip = null;
        if (album && count > 1) {
            strip = document.createElement("div");
            strip.className = "ee-pv-strip";
            strip.setAttribute("role", "group");
            strip.setAttribute("aria-label", "Its pictures");
            for (let n = 1; n <= count; n++) {
                const th = document.createElement("button");
                th.type = "button";
                th.className = "ee-pv-thumb";
                th.dataset.n = String(n);
                th.setAttribute("aria-label", `Picture ${n}`);
                const ti = document.createElement("img");
                ti.alt = "";
                ti.loading = "lazy";
                ti.decoding = "async";
                ti.src = albumPicture(entry, n, true);
                th.appendChild(ti);
                th.addEventListener("click", () => showPic(n));
                strip.appendChild(th);
            }
            previewEl.appendChild(strip);
        }

        function showPic(n, again) {
            picN = n;
            img.alt = `Entry from ${who}${count > 1 ? `, picture ${n} of ${count}` : ""}`;
            counter.textContent = `${n} / ${count}`;
            if (prevBtn) prevBtn.disabled = n <= 1;
            if (nextBtn) nextBtn.disabled = n >= count;
            if (strip) strip.querySelectorAll(".ee-pv-thumb").forEach(th => {
                const on = Number(th.dataset.n) === n;
                th.classList.toggle("is-on", on);
                th.setAttribute("aria-current", on ? "true" : "false");
                if (on) nudge(strip, th);
            });
            big.classList.remove("is-missing");
            missing.hidden = true;
            if (album) {
                img.src = albumPicture(entry, n, false) + (again ? `&again=${Date.now()}` : "");
                big._url = img.src;
            } else if (entry.image && entry.image.key) {
                imageUrl(entry.image.key).then(url => {
                    if (selectedId !== entry.id) return;
                    img.src = url;
                    big._url = url;
                }).catch(err => {
                    if (sessionGone(err)) return;
                    img.removeAttribute("src");
                    lost();
                });
            } else {
                big.classList.add("is-missing");
                big._url = "";
            }
        }
        img.addEventListener("error", lost);
        img.addEventListener("load", () => { big.classList.remove("is-missing"); missing.hidden = true; });
        big.addEventListener("click", () => { if (big._url) openViewer(big._url, img.alt, big); });
        previewEl._showPic = showPic;
        previewEl._count = count;
        if (strip) strip.scrollLeft = scrolled[1];
        if (count) showPic(picN); else { big.classList.add("is-missing"); big.textContent = entry.album ? "Its pictures have been deleted." : "No picture."; }

        // Who sent it, and what has been said about it.
        const facts = document.createElement("dl");
        facts.className = "ee-pv-facts";
        const fact = (k, v) => {
            if (!v) return;
            const dt = document.createElement("dt");
            dt.textContent = k;
            const dd = document.createElement("dd");
            dd.textContent = v;
            facts.append(dt, dd);
        };
        if (entry.from) {
            const handle = entry.from.username && entry.from.name ? ` @${entry.from.username}` : "";
            // The nickname last: a view-only account is sent nothing else (event-entries.js).
            fact("Discord", `${entry.from.name || entry.from.username || entry.from.nick || "an account"}${handle} (signed in)`);
        } else fact("Discord", "Not signed in");
        // Whose entries the tags above are about.
        if (entry.twins && entry.twins.name) fact("Same name", twinNames(entry.twins.name, entry.twins.names));
        if (entry.twins && entry.twins.net) fact("Same connection", twinNames(entry.twins.net, entry.twins.nets));
        if (album) fact("Pictures", `${count}, deleted on ${when(album.deletesAt)}`);
        else if (entry.album) fact("Pictures", "Deleted: they are kept for 60 days after the event.");
        if (entry.reviewedBy) fact(STATUS_WORD[st] ? `${STATUS_WORD[st]} by` : "Changed by", entry.reviewedBy);
        if (entry.note) fact(entry.noteBy ? `Note (${entry.noteBy})` : "Note", entry.note);
        // The rejection's comment, as their link shows it (16 Dec 2026).
        if (st === "rejected" && entry.reason) fact("Comment on their link", entry.reason);
        previewEl.appendChild(facts);

        const keys = document.createElement("p");
        keys.className = "admin-hint ee-keys";
        keys.textContent = canWrite()
            ? "Keys: J / K next and previous · A approve · R reject · W winner · U back to new · N note · 1–9 place · ← → pictures · Enter full size"
            : "Keys: J / K next and previous · ← → pictures · Enter full size";
        previewEl.appendChild(keys);
        // Last, and always in sight there (26 Dec 2026, the owner's).
        if (canWrite()) previewEl.appendChild(actionsFor(entry));
        previewEl.scrollTop = scrolled[0];
    }

    function stepPic(by) {
        const n = picN + by;
        if (!previewEl || typeof previewEl._showPic !== "function" || n < 1 || n > (previewEl._count || 0)) return;
        previewEl._showPic(n);
    }

    function keyed(label, key, onClick, extra) {
        const b = button(label, onClick, extra);
        if (key) {
            const k = document.createElement("kbd");
            k.className = "ee-kbd";
            k.textContent = key;
            b.appendChild(k);
            b.setAttribute("aria-keyshortcuts", key);
        }
        return b;
    }

    /* Approve, Reject and Winner first; Note and Delete apart, Delete last
       and away from the rest (16 Dec 2026, the bug scan: it sat beside Note
       and was easy to hit). */
    function canPlace(entry) {
        const st = entry.status || "new";
        const evKey = entry.eventId ? entry.eventId : "none";
        return (st === "reviewed" || st === "winner") && results && resultsFor === evKey;
    }
    function actionsFor(entry) {
        const st = entry.status || "new";
        const wrap = document.createElement("div");
        wrap.className = "ee-pv-actions";
        const main = document.createElement("div");
        main.className = "ee-pv-main";
        if (st !== "reviewed") main.appendChild(keyed("Approve", "A", () => setStatus(entry, "reviewed"), "ee-go"));
        if (st !== "rejected") main.appendChild(keyed("Reject…", "R", () => reject(entry), "ee-stop"));
        else main.appendChild(keyed("Comment…", "R", () => reject(entry, true)));
        if (st !== "winner") main.appendChild(keyed("Winner", "W", () => setStatus(entry, "winner")));
        if (st !== "new") main.appendChild(keyed("Back to new", "U", () => setStatus(entry, "new")));
        wrap.appendChild(main);

        const more = document.createElement("div");
        more.className = "ee-pv-more";
        if (canPlace(entry)) {
            const sel = document.createElement("select");
            sel.className = "ee-place-pick";
            sel.setAttribute("aria-label", `Place for ${entry.habboName || "this entry"}`);
            const cur = Number.isInteger(entry.place) ? entry.place : 0;
            const n = Math.max(results.places || 0, cur);
            sel.appendChild(new Option("No place", "0", false, cur === 0));
            for (let i = 1; i <= n; i++) {
                const holder = (results.placed || []).find(p => p.place === i && p.entryId !== entry.id);
                sel.appendChild(new Option(`${ordinal(i)} place${holder ? ` (now ${holder.name})` : ""}`, String(i), false, cur === i));
            }
            sel.addEventListener("change", () => setPlace(entry, Number(sel.value), sel));
            const box = document.createElement("div");
            box.className = "sort-box";
            box.appendChild(sel);
            more.appendChild(box);
            if (lateText(entry)) more.appendChild(lateTag(entry));
        } else if (st === "reviewed" || st === "winner") {
            /* The place box needs the event's results, read once it is
               picked at the top (16 Dec 2026, the bug scan: nothing said so). */
            const hint = document.createElement("span");
            hint.className = "admin-hint";
            hint.textContent = "Pick this event at the top to give it a place.";
            more.appendChild(hint);
        }
        more.appendChild(keyed("Note…", "N", () => editNote(entry)));
        const gap = document.createElement("span");
        gap.className = "ee-gap";
        more.appendChild(gap);
        more.appendChild(button("Delete", () => remove(entry), "admin-delete-btn"));
        wrap.appendChild(more);
        return wrap;
    }

    /* A SECOND PRESS IN THE SAME PLACE (26 Dec 2026, the bug scan): the next
       entry's buttons are drawn where the last one's were, so a double-click
       or double tap on Approve approved somebody nobody had looked at, and one
       on Reject shut its own box. The second is dropped wherever it lands;
       another button, or the same one a moment later, answers as ever. */
    const DOUBLE_MS = 400;
    let pressed = null;             // the last press of an entry's button or its box's: { t, x, y }
    document.addEventListener("click", e => {
        if (panel.hidden) return;
        if (pressed && e.timeStamp - pressed.t < DOUBLE_MS && Math.hypot(e.clientX - pressed.x, e.clientY - pressed.y) < 30) {
            e.preventDefault();
            e.stopImmediatePropagation();
            return;
        }
        const on = e.target.closest && e.target.closest(".ee-pv-actions button, .confirm-actions button");
        pressed = on ? { t: e.timeStamp, x: e.clientX, y: e.clientY } : null;
    }, true);

    /* The keys, while Review is showing and nothing is being typed or open
       over it. Delete has none on purpose. */
    document.addEventListener("keydown", e => {
        if (panel.hidden || tab !== "review" || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
        const t = e.target;
        if (t && t !== document.body && !panel.contains(t)) return;
        if (t && t.closest && t.closest("input, textarea, select, [contenteditable=''], [contenteditable='true']")) return;
        if (document.querySelector(".modal-overlay.open")) return;
        if (viewer && viewer.overlay.classList.contains("open")) return;
        if (window.PrizeWheel && window.PrizeWheel.isOpen()) return;
        const entry = entries.find(x => x.id === selectedId);
        const st = entry ? entry.status || "new" : "";
        const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
        // On a button, Enter is the button's.
        if (k === "Enter" && t && t.closest && t.closest("button, a") && !t.closest(".ee-item")) return;
        let did = true;
        if (k === "j" || k === "ArrowDown") step(1);
        else if (k === "k" || k === "ArrowUp") step(-1);
        else if (k === "ArrowRight") stepPic(1);
        else if (k === "ArrowLeft") stepPic(-1);
        /* The rest once a press (26 Dec 2026, the bug scan): A held for a
           second approved twenty entries, one after another. */
        else if (e.repeat) did = /^([arwun0-9]|Enter)$/.test(k);
        else if (k === "Enter" && entry) { const big = previewEl && previewEl.querySelector(".ee-pv-big"); if (big) big.click(); }
        else if (!entry || !canWrite()) did = false;
        else if (k === "a") { if (st !== "reviewed") setStatus(entry, "reviewed"); }
        else if (k === "r") reject(entry, st === "rejected");
        else if (k === "w") { if (st !== "winner") setStatus(entry, "winner"); }
        else if (k === "u") { if (st !== "new") setStatus(entry, "new"); }
        else if (k === "n") editNote(entry);
        else if (/^[0-9]$/.test(k)) {
            const n = Number(k);
            if (!canPlace(entry)) flash(st === "reviewed" || st === "winner" ? "Pick this event at the top to give places." : "Approve it first, then give it a place.", true);
            else if (n > Math.max(results.places || 0, entry.place || 0)) flash(`This event has ${results.places} place${results.places === 1 ? "" : "s"}. More can be set under Results.`, true);
            else setPlace(entry, n, previewEl.querySelector(".ee-place-pick"));
        }
        else did = false;
        if (did) e.preventDefault();
    });

    /* An entry's picture full size, over the Warren rather than in a new tab
       (30 Sept 2026). The homepage's own lightbox look (.lightbox-* in
       css/style.css), built once on first use. Closed by the ×, a click
       anywhere on it, or Escape; focus goes back to what opened it, or the
       entry's preview if that has been redrawn meanwhile. */
    let viewer = null;
    function openViewer(url, label, from) {
        if (!viewer) {
            const overlay = document.createElement("div");
            // In the workshop's colours (26 Oct 2026; css/warren.css).
            overlay.className = "lightbox-overlay wr-dialog";
            overlay.setAttribute("role", "dialog");
            overlay.setAttribute("aria-modal", "true");
            overlay.tabIndex = -1;
            const close = document.createElement("button");
            close.type = "button";
            close.className = "lightbox-close";
            close.setAttribute("aria-label", "Close");
            close.textContent = "×";
            const img = document.createElement("img");
            img.className = "lightbox-img";
            const caption = document.createElement("span");
            caption.className = "gallery-counter lightbox-counter";
            overlay.append(close, img, caption);
            document.body.appendChild(overlay);
            const hide = () => {
                overlay.classList.remove("open");
                img.removeAttribute("src");
                document.removeEventListener("keydown", onKey, true);
                let back = viewer.from;
                if (back && !document.contains(back)) back = previewEl ? previewEl.querySelector(".ee-pv-big") : null;
                if (back) back.focus();
            };
            /* ← → step through a submission's pictures here too, the
               preview following (16 Dec 2026). */
            const onKey = e => {
                if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); hide(); }
                else if (e.key === "Tab") { e.preventDefault(); close.focus(); }
                else if ((e.key === "ArrowRight" || e.key === "ArrowLeft") && previewEl && previewEl._count > 1) {
                    e.preventDefault();
                    e.stopPropagation();
                    stepPic(e.key === "ArrowRight" ? 1 : -1);
                    const big = previewEl.querySelector(".ee-pv-big");
                    const pic = big && big.querySelector("img");
                    if (big && big._url) { img.src = big._url; img.alt = pic ? pic.alt : img.alt; caption.textContent = img.alt; }
                }
            };
            overlay.addEventListener("click", hide);
            viewer = { overlay, img, caption, close, hide, onKey, from: null };
        }
        viewer.from = from || null;
        viewer.img.src = url;
        viewer.img.alt = label;
        viewer.caption.textContent = label;
        viewer.overlay.setAttribute("aria-label", label);
        viewer.overlay.classList.add("open");
        document.addEventListener("keydown", viewer.onKey, true);
        viewer.close.focus();
    }

    function renderPager() {
        if (!entries.length || total <= pageSize) {
            pagerEl.innerHTML = entries.length ? `<span class="admin-hint">${total} entr${total === 1 ? "y" : "ies"}</span>` : "";
            return;
        }
        const from = page * pageSize + 1;
        // An entry kept on show by a refresh (keepPicked) isn't counted.
        const to = page * pageSize + Math.min(entries.length, pageSize);
        pagerEl.innerHTML = `
            <span class="admin-hint">${from}–${to} of ${total}</span>
            <button type="button" class="ctl-btn" data-page="prev" aria-label="Previous page"${page > 0 ? "" : " disabled"}>‹ Prev</button>
            <button type="button" class="ctl-btn" data-page="next" aria-label="Next page"${to < total ? "" : " disabled"}>Next ›</button>`;
    }
    pagerEl.addEventListener("click", e => {
        const b = e.target.closest("[data-page]");
        if (!b || b.disabled) return;
        page = b.dataset.page === "next" ? page + 1 : Math.max(0, page - 1);
        selEdge = "first";
        load().then(() => { listEl.scrollTop = 0; });
    });

    // ------------------------------------------------------------ writes

    /* Each write's answer is dropped if the account changed while it was
       out (26 Oct 2026, the bug scan), as the reads' are: its flash and its
       re-read landed under whoever had signed in by then. */
    /* Shown straight away (16 Dec 2026, layout B): the entry moves on, the
       next one is picked, and the list is read again once every change in
       hand has been saved. A refusal reads it again at once. */
    async function setStatus(entry, next) {
        const was = entry.status || "new";
        if (busy || !canWrite() || pending.has(entry.id) || was === next) return;
        const mine = sessionNo;
        const seen = seenOn(entry, ["status", "reason"]);
        let done;
        pending.set(entry.id, new Promise(r => { done = r; }));
        loadGen++;                  // a read already out carries the old status
        clearTimeout(settleTimer);
        const after = moveOn(entry, next);
        const who = entry.habboName || "That entry";
        let failed = false;
        try {
            const out = await Api.updateEventEntry(token(), entry.id, { status: next, expect: seen });
            if (mine !== sessionNo) return;
            keepSaved(entry, out, { status: next });
            // Their other entry was a winner too, and isn't now.
            const both = out && Array.isArray(out.lostWin) && out.lostWin.length ? " Their other entry isn't a winner now either." : "";
            flash((next === "winner" ? `${who} is marked as a winner.` : next === "new" ? `${who} is back in New.` : `${who} is ${STATUS_WORD[next].toLowerCase()}.`) + both);
        } catch (err) {
            if (mine !== sessionNo) return;
            failed = true;
            entry.status = was;
            const now = conflictWith(err, entry);
            /* It says so already: the other helper's, or this one's own whose
               answer was lost. Nothing left to decide. */
            if (now && now.status === next) { keepSaved(entry, now, {}); flash(err.message); }
            else if (now) overtaken(err, now, after);
            else {
                notSaved(err, `${who} not saved`, `${who} wasn't saved.`);
                if (mine === sessionNo && token()) backInList(entry, next, was);
            }
        } finally {
            pending.delete(entry.id);
            done();
        }
        if (mine === sessionNo) settle(failed ? 0 : 900, failed);
    }
    /* One that wasn't saved goes back where it was (26 Dec 2026, the bug
       scan): with the connection down the list can't be read again, and it
       had gone from it. Whichever is picked now stays picked. */
    function backInList(entry, next, was) {
        if (counts[next]) counts[next]--;
        counts[was] = (Number(counts[was]) || 0) + 1;
        if ((status === "all" || status === was) && !entries.some(e => e.id === entry.id)) { entries = put(entries, entry); total++; }
        keepingFocus(() => { renderFilters(); renderList(); renderPager(); });
    }

    /* The entry changes on the page and, when it leaves this list, the next is
       picked; no `next` is one deleted. Answers which is picked after. */
    function moveOn(entry, next) {
        const was = entry.status || "new";
        const picked = selectedId === entry.id;
        if (counts[was]) counts[was]--;
        if (next) { entry.status = next; counts[next] = (Number(counts[next]) || 0) + 1; }
        if (!next || (status !== "all" && status !== next)) {
            // By its id: a refresh meanwhile leaves another copy of it here.
            const i = entries.findIndex(e => e.id === entry.id);
            if (i >= 0) { entries.splice(i, 1); total = Math.max(0, total - 1); }
            if (picked) { selectedId = ""; selIndex = Math.max(0, i); }
        }
        renderFilters();
        renderList();
        renderPager();
        if (selectedId) focusPicked();
        if (picked && selectedId !== entry.id) toPreview();
        return selectedId;
    }

    /* TWO PEOPLE REVIEWING (26 Dec 2026, the bug scan): each change says what
       the page showed, and the server refuses it when the entry has moved on
       since (event-entries.js, conflictOf). What this page has saved itself
       counts as shown, so one person's quick second change isn't refused:
       `since` is the clock when a box about the entry opened. */
    function seenOn(entry, keys, since) {
        const from = since === undefined ? entry : Object.assign({}, entry, savedSince(entry.id, since));
        const out = {};
        keys.forEach(k => { out[k] = String(from[k] || (k === "status" ? "new" : "")); });
        return out;
    }
    function savedSince(id, since) {
        const all = saved.get(id) || {}, out = {};
        Object.keys(all).forEach(k => { if (all[k].at > since) out[k] = all[k].value; });
        return out;
    }
    function keepSaved(entry, out, sent) {
        const fields = Object.assign({}, sent, out && typeof out === "object" ? out : {});
        const all = saved.get(entry.id) || {};
        clock++;
        Object.keys(fields).forEach(k => { all[k] = { at: clock, value: fields[k] }; });
        saved.set(entry.id, all);
        [entry, entries.find(e => e.id === entry.id)].forEach(e => { if (e) Object.assign(e, fields); });
    }
    // The entry as somebody else left it, when that is why a save was refused.
    function conflictWith(err, entry) {
        const now = err && err.data && err.data.conflict === true && err.data.entry;
        return now && now.id === entry.id ? now : null;
    }
    /* Their version goes in the list, picked again unless another has been
       since. `after` is which was picked when this one was changed. */
    function overtaken(err, now, after, more) {
        saved.delete(now.id);
        const mineStill = selectedId === after || selectedId === now.id;
        const i = entries.findIndex(e => e.id === now.id);
        if (i >= 0) entries[i] = now;
        else if (mineStill) entries = put(entries, now);
        if (mineStill) { heldId = selectedId = now.id; pickedGone = ""; }
        keepingFocus(() => { renderList(); renderPager(); });
        if (mineStill) { focusPicked(); toPreview(); }
        flash(`${err.message}${more ? " " + more : ""}`, true);
    }
    // Among the others, by when it was sent.
    function put(list, entry) {
        const at = e => Date.parse(sentAt(e)) || 0;
        const i = list.findIndex(e => (sort === "old" ? at(e) > at(entry) : at(e) < at(entry)));
        return i < 0 ? list.concat(entry) : list.slice(0, i).concat(entry, list.slice(i));
    }
    // After a box shuts, or the button pressed has been redrawn: the keys carry on from the picked entry.
    function refocus() {
        if (!panel.hidden && tab === "review" && (!document.activeElement || document.activeElement === document.body)) focusPicked();
    }
    // `quiet`: after a change that wasn't saved, whose words a failed read doesn't cover.
    function settle(wait, quiet) {
        clearTimeout(settleTimer);
        settleTimer = setTimeout(() => {
            if (pending.size) return;           // the last one to finish reads again
            if (token()) load({ auto: true, quiet });
        }, wait);
    }

    /* Gives an entry a place, or takes it off (0). A place someone else has
       moves, said first. */
    async function setPlace(entry, place, sel) {
        const cur = Number.isInteger(entry.place) ? entry.place : 0;
        if (busy || !canWrite() || place === cur) { if (sel) sel.value = String(cur); return; }
        const holder = place && results ? (results.placed || []).find(p => p.place === place && p.entryId !== entry.id) : null;
        if (holder) {
            const ok = await ask(`${escapeHtml(holder.name)} is in ${ordinal(place)} place. Give it to ${escapeHtml(entry.habboName || "this entry")} instead? ${escapeHtml(holder.name)} will have no place.`);
            if (!ok) { if (sel) sel.value = String(cur); return; }
        }
        const mine = sessionNo;
        busy = true;
        if (sel) sel.disabled = true;
        try {
            // Who this page shows holding it: the server refuses if that has changed.
            await Api.updateEventEntry(token(), entry.id, { place, expect: holder ? holder.entryId : null });
            if (mine !== sessionNo) return;
            flash(place ? `${entry.habboName || "That entry"} is in ${ordinal(place)} place.${lateText(entry) ? ` ${lateText(entry)}.` : ""}` :`${entry.habboName || "That entry"} has no place now.`);
        } catch (err) {
            if (mine !== sessionNo) return;
            busy = false;
            if (sel) { sel.disabled = false; sel.value = String(cur); }
            notSaved(err, "Not saved", `${entry.habboName || "An entry"}'s place wasn't saved.`);
            // Someone else's change: the holders are read again, or every further try is refused too.
            if (err && err.status === 409) { await load({ auto: true, quiet: true }); refocus(); }
            return;
        }
        busy = false;
        await load({ auto: true });
        refocus();
    }

    /* The results bar, for the event being viewed. */
    function renderResults() {
        if (!resultsEl) return;
        resultsEl.hidden = false;
        if (!results || !resultsFor || resultsFor !== eventFilter) {
            resultsDirty = false;
            resultsDrawn = "";
            resultsEl.innerHTML = `<p class="admin-empty">${eventFilter && loadedAt ? "This event's results couldn't be read. Press Refresh." : "Pick an event at the top to see its places and its prize wheel."}</p>`;
            return;
        }
        const r = results;
        const write = canWrite();
        const off = write ? "" : " disabled";
        const lines = [];
        for (let i = 1; i <= r.places; i++) {
            const p = (r.placed || []).find(x => x.place === i);
            lines.push(`<li class="ee-pod${p ? "" : " is-empty"}${i <= 3 ? ` ee-pod-${i}` : ""}"><span class="ee-pod-place">${ordinal(i)}</span><span class="ee-pod-name">${p ? escapeHtml(p.name) : "not given"}</span></li>`);
        }
        /* How far the wheel has got, as a bar (16 Dec 2026, layout B). */
        const share = r.wheelWinners ? Math.min(100, Math.round((r.wheelSaved / r.wheelWinners) * 100)) : 0;
        const wheel = r.wheelWinners
            ? `<strong>${r.wheelSaved} of ${r.wheelWinners}</strong> wheel winners saved${r.wheelSaved >= r.wheelWinners ? ". All picked: the wheel draws no more." : "."}`
            : `<strong>${r.wheelSaved}</strong> wheel winner${r.wheelSaved === 1 ? "" : "s"} saved. No limit set.`;
        const html = `
            <div class="ee-results-head">
                <h4 class="ee-card-title">Places for ${escapeHtml(eventFilter === "none" ? "No event" : eventTitle(eventFilter))}</h4>
                <span class="admin-hint">Give an approved entry its place in Review: the box beside Note, or keys 1–9. Placed entrants are left off the prize wheel.</span>
            </div>
            <ol class="ee-podium">${lines.join("")}</ol>
            <div class="ee-results-wheel">
                <p>${wheel}</p>
                ${r.wheelWinners ? `<div class="ee-wheel-bar" role="progressbar" aria-label="Wheel winners saved" aria-valuemin="0" aria-valuemax="${r.wheelWinners}" aria-valuenow="${Math.min(r.wheelSaved, r.wheelWinners)}" data-share="${share}"><i></i></div>` : ""}
            </div>
            <form class="ee-results-form" data-results-form>
                <label><span class="ctl-label">Top places</span><input type="number" class="ctl-input" name="places" min="1" max="50" step="1" value="${r.places}"${off}></label>
                <label><span class="ctl-label">Wheel winners</span><input type="number" class="ctl-input" name="wheelWinners" min="0" max="1000" step="1" value="${r.wheelWinners}" title="0 for no limit"${off}></label>
                <label class="ee-results-label"><span class="ctl-label">Wheel winner's link says</span><input type="text" class="ctl-input" name="wheelLabel" maxlength="30" value="${escapeHtml(r.wheelLabel)}" placeholder="WINNER"${off}></label>
                ${write ? '<button type="submit" class="ctl-btn">Save</button>' : ""}
            </form>`;
        /* Unsaved typing stays, in the very boxes it is in (18 Dec 2026, the
           bug scan): approving an entry put the stored numbers back over it.
           The places and the wheel's count above it are still redrawn. */
        const typed = resultsDirty && resultsDrawn === eventFilter ? resultsEl.querySelector("[data-results-form]") : null;
        if (typed) {
            const next = document.createElement("div");
            next.innerHTML = html;
            Array.from(resultsEl.children).forEach(el => { if (el !== typed) el.remove(); });
            Array.from(next.children).forEach(el => { if (!el.matches("[data-results-form]")) resultsEl.insertBefore(el, typed); });
        } else {
            resultsEl.innerHTML = html;
            resultsDirty = false;
            resultsDrawn = eventFilter;
        }
        // Set here, not in the markup: the CSP has no inline styles.
        const bar = resultsEl.querySelector(".ee-wheel-bar");
        if (bar) bar.firstElementChild.style.width = `${bar.dataset.share}%`;
    }
    if (resultsEl) resultsEl.addEventListener("input", () => { resultsDirty = true; });
    if (resultsEl) resultsEl.addEventListener("submit", async e => {
        e.preventDefault();
        if (busy || !canWrite() || !resultsFor) return;
        const f = e.target;
        const num = name => Number(f.elements[name].value);
        const body = { places: num("places"), wheelWinners: num("wheelWinners"), wheelLabel: f.elements.wheelLabel.value.trim() };
        if (!Number.isInteger(body.places) || body.places < 1 || body.places > 50) { flash("Top places: a whole number from 1 to 50.", true); return; }
        if (!Number.isInteger(body.wheelWinners) || body.wheelWinners < 0 || body.wheelWinners > 1000) { flash("Wheel winners: a whole number from 0 to 1000 (0 for no limit).", true); return; }
        const ev = resultsFor;
        const mine = sessionNo;
        busy = true;
        const btn = f.querySelector("button[type=submit]");
        if (btn) btn.disabled = true;
        try {
            await Api._write(`${RESULTS_FN}?action=results&event=${encodeURIComponent(ev)}`, "PUT", token(), body);
            if (mine !== sessionNo) return;
            resultsDirty = false;
            flash("Results settings saved.");
        } catch (err) {
            if (mine !== sessionNo) return;
            notSaved(err, "Not saved", "The results settings weren't saved.");
        } finally {
            if (mine === sessionNo) busy = false;
            if (btn) btn.disabled = false;
        }
        if (mine === sessionNo) await load();
    });

    /* Rejecting asks for a comment (16 Dec 2026, the owner's): it shows under
       the REJECTED pill on their submission link. Optional; Comment… on a
       rejected row changes it. */
    async function reject(entry, onlyComment) {
        if (busy || !canWrite()) return;
        const linked = !!(entry.album && entry.album.token && !entry.album.gone);
        const began = clock;
        const reason = await askKept(entry, "reason", `${onlyComment ? "The comment on" : "Reject"} ${escapeHtml(entry.habboName || "this entry")}'s entry. ${linked ? "Their submission link shows REJECTED, with this comment under it." : "One picture has no link page, so only admins see this comment."} Leave it blank for none.${(entry.status || "new") === "winner" ? " Rejecting it takes away their win, on any other entry of theirs too, and they won't be drawn again." : ""}`,
            { title: onlyComment ? "Rejection comment" : "Reject entry", label: "Comment (optional)", maxlength: 200, value: entry.reason || "" });
        if (reason === null) return;
        const mine = sessionNo;
        busy = true;
        loadGen++;                  // as setStatus does
        clearTimeout(settleTimer);
        // Its Approve, say, may still be saving: after that one.
        if (pending.has(entry.id)) await pending.get(entry.id);
        if (mine !== sessionNo) return;
        const body = onlyComment ? { reason: reason.trim() } : { status: "rejected", reason: reason.trim() };
        try {
            const out = await Api.updateEventEntry(token(), entry.id, Object.assign({ expect: seenOn(entry, ["status", "reason"], began) }, body));
            if (mine !== sessionNo) return;
            drafts.delete(`${entry.id}:reason`);
            const row = entries.find(e => e.id === entry.id) || entry;
            const was = row.status;
            keepSaved(entry, out, body);
            /* It leaves the list at once, as an approved one does (26 Dec 2026,
               the bug scan): it stayed picked until the list was read again,
               and A for the next entry approved this one. */
            row.status = was;
            busy = false;
            moveOn(row, "rejected");
            flash(onlyComment ? "Comment saved." : "Marked rejected.");
        } catch (err) {
            if (mine !== sessionNo) return;
            busy = false;
            const kept = reason.trim() ? "What you typed is kept." : "";
            const now = conflictWith(err, entry);
            if (now) overtaken(err, now, entry.id, kept);
            else notSaved(err, "Not saved", `${entry.habboName || "An entry"} ${onlyComment ? "didn't get its comment" : "wasn't rejected"}.${kept ? " " + kept : ""}`);
            refocus();
        }
        settle(0);
    }

    async function editNote(entry) {
        if (busy || !canWrite()) return;
        const began = clock;
        const note = await askKept(entry, "note", `A note on ${escapeHtml(entry.habboName || "this entry")}'s entry, for the admins only.`,
            { title: "Entry note", label: "Note", maxlength: 500, value: entry.note || "" });
        if (note === null) return;
        const mine = sessionNo;
        busy = true;
        try {
            const out = await Api.updateEventEntry(token(), entry.id, { note: note.trim(), expect: seenOn(entry, ["note"], began) });
            if (mine !== sessionNo) return;
            drafts.delete(`${entry.id}:note`);
            keepSaved(entry, out, { note: note.trim() });
            busy = false;
            flash("Note saved.");
            keepingFocus(renderPreview);
        } catch (err) {
            if (mine !== sessionNo) return;
            busy = false;
            const now = conflictWith(err, entry);
            if (now) overtaken(err, now, entry.id, "What you typed is kept.");
            else notSaved(err, "Not saved", `The note on ${entry.habboName || "an entry"} wasn't saved. What you typed is kept.`);
        }
        refocus();
        settle(0);
    }

    async function remove(entry) {
        if (busy || !canWrite()) return;
        const what = !entry.album ? "its picture" : entry.album.gone ? "its record" : `its ${entry.album.count} picture${entry.album.count === 1 ? "" : "s"}? Its link will stop working`;
        const ok = await ask(`Delete ${escapeHtml(entry.habboName || "this")}'s entry and ${what}${what.includes("?") ? "." : "?"}${entry.status === "winner" ? " It takes away their win, on any other entry of theirs too." : ""} This cannot be undone.`, { danger: true });
        if (!ok) return;
        const mine = sessionNo;
        busy = true;
        try {
            await Api.deleteEventEntry(token(), entry.id);
            if (mine !== sessionNo) return;
            if (entry.image && entry.image.key) dropImage(entry.image.key);
            if (entry.image && entry.image.smallKey) dropImage(entry.image.smallKey);
            busy = false;
            loadGen++;
            moveOn(entries.find(e => e.id === entry.id) || entry, "");
            flash("Entry deleted.");
        } catch (err) {
            if (mine !== sessionNo) return;
            busy = false;
            notSaved(err, "Not deleted", `${entry.habboName || "An entry"} wasn't deleted.`);
            return;
        }
        settle(0);
    }

    if (refreshBtn) refreshBtn.addEventListener("click", () => { events = []; load({ fresh: true }); });

    /* Every username the filters show — all pages, not just this one — as a
       plain .txt, one to a line, and on the clipboard too: made for pasting
       into a wheel spinner (30 Sept 2026). Oldest first, and each name once
       (compared ignoring case), so a double entry is not a double chance. */
    const namesBtn = panel.querySelector("#entries-names-btn");
    async function namesFile() {
        if (!token() || namesBtn.disabled) return;
        namesBtn.disabled = true;
        const label = namesBtn.textContent;
        namesBtn.textContent = "Gathering…";
        /* The filters as they were when pressed (1 Oct 2026). The loop read
           them live, so changing a filter while a long list was still being
           gathered mixed pages of two filters into one file under the new
           filter's name. And a different account signing in meanwhile
           (reset) drops the gathering rather than saving the last one's. */
        const want = { status, event: eventFilter, find };
        const mine = sessionNo;
        try {
            const all = [];
            for (let p = 0; p < 200; p++) {
                const data = await Api.getEventEntries(token(), { status: want.status, event: want.event, find: want.find, page: p });
                if (mine !== sessionNo) return;
                const got = Array.isArray(data && data.entries) ? data.entries : [];
                all.push(...got);
                const size = Number(data && data.pageSize) || pageSize;
                if (got.length < size || all.length >= (Number(data && data.total) || 0)) break;
            }
            const seen = new Set();
            const names = [];
            /* Not those with a top place (16 Dec 2026, the bug scan): this
               list is for an outside spinner, and they're off the wheel. */
            const placedOut = all.filter(x => Number.isInteger(x.place) && x.place > 0);
            const placedKeys = new Set(placedOut.map(x => String(x.habboName || "").trim().toLowerCase()));
            all.slice().reverse().forEach(x => {
                const n = String(x.habboName || "").trim();
                if (placedKeys.has(n.toLowerCase())) return;
                if (n && !seen.has(n.toLowerCase())) { seen.add(n.toLowerCase()); names.push(n); }
            });
            if (!names.length) { flash("No usernames to save for these filters."); return; }
            const txt = names.join("\r\n") + "\r\n";
            const evName = want.event === "none" ? "no-event" : want.event ? eventTitle(want.event, want.event) : "every-event";
            const slug = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "entries";
            const a = document.createElement("a");
            a.href = URL.createObjectURL(new Blob([txt], { type: "text/plain;charset=utf-8" }));
            a.download = `${slug(evName)}-${want.status === "reviewed" ? "approved" : want.status}-usernames.txt`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(a.href), 10000);
            let copied = false;
            try { await navigator.clipboard.writeText(txt); copied = true; } catch (e) { /* the file is enough */ }
            const dupes = all.filter(x => { const n = String(x.habboName || "").trim(); return n && !placedKeys.has(n.toLowerCase()); }).length - names.length;
            const left = [dupes ? `${dupes} repeat${dupes === 1 ? "" : "s"}` : "", placedKeys.size ? `${placedKeys.size} with a top place` : ""].filter(Boolean).join(" and ");
            flash(`${names.length} username${names.length === 1 ? "" : "s"} saved${copied ? " and copied" : ""}` + (left ? ` (${left} left out).` : "."));
        } catch (err) {
            if (!sessionGone(err)) flash(`Couldn't gather the usernames: ${(err && err.message) || "something went wrong"}`, true);
        } finally {
            namesBtn.disabled = false;
            namesBtn.textContent = label;
        }
    }
    if (namesBtn) namesBtn.addEventListener("click", namesFile);

    /* The Prize Wheel (1 Nov 2026; js/prize-wheel.js): an event's approved
       entrants, one slice each, for drawing its winners on camera. It opens
       on the event the filter shows, or else the one taking entries now, or
       else the latest; its drawer can switch to any other. Names are taken
       once each, compared ignoring case, as namesFile does, so a correction
       is not a second chance.

       2 Nov 2026: the entrants come in ONE read (?names=1, grouped by the
       function, past winners flagged `won`), not thirty a page; Mark as
       Winner marks every approved entry the entrant has for the event, not
       only the newest, which had left the other one on the next wheel; and
       every draw goes in the event's draw log (event_entry_draws), saved,
       voided or neither. */
    const wheelBtn = panel.querySelector("#entries-wheel-btn");
    const ENTRIES_FN = "/.netlify/functions/event-entries";
    const wheelQs = o => Object.keys(o).map(k => `${k}=${encodeURIComponent(o[k])}`).join("&");
    let wheelLapsed = false;        // a wheel call came back 401 while it was open
    /* The wheel's calls. A 401 is NOT a lock-out while the wheel is up (it
       would close it on camera with the draw unsaved): the wheel says the
       session has ended and keeps the draw, and the lock-out comes when it
       is closed (onClose below). */
    async function wheelCall(method, query, body) {
        try {
            return await Api._write(`${ENTRIES_FN}?${wheelQs(query)}`, method, token(), body);
        } catch (err) {
            if (err && err.status === 401) wheelLapsed = true;
            throw err;
        }
    }
    // The event's entrants, and its prize line (2 Nov 2026), in one read.
    async function approvedFor(eventId) {
        const mine = sessionNo;
        const data = await wheelCall("GET", { names: 1, event: eventId });
        if (mine !== sessionNo) throw new Error("signed out");
        return {
            entrants: Array.isArray(data && data.entrants) ? data.entrants : [],
            prize: data && typeof data.prize === "string" ? data.prize : "",
            // Names with a top place, which the wheel can't have, typed in by hand or not.
            placed: Array.isArray(data && data.placed) ? data.placed : []
        };
    }
    function wheelTitle(id) {
        return id === "none" ? "No event" : eventTitle(id, id);
    }

    /* ---- a draw in an article (2 Nov 2026, the owner's) ----
       What an article keeps of a draw is WheelDraw.snapshot's (js/wheel-
       draw.js): the draw read whole (the log's list leaves its replay out),
       and for a draw from before the wheel kept one, rebuilt around the
       event's entrants today. Shared with the article editor's Wheel draw
       button (js/article-wheel.js) through window.AdminEntries. */
    const ARTICLES_FN = "/.netlify/functions/articles";
    async function drawSnapshot(eventId, drawId, title) {
        const ev = eventId || "none";
        const data = await Api._write(`${ENTRIES_FN}?${wheelQs({ action: "draw", id: drawId })}`, "GET", token());
        const row = data && data.draw;
        if (!row || row.status !== "saved") throw new Error("that draw isn't saved as the winner");
        const now = row.replay ? [] : (await approvedFor(ev)).entrants.map(x => x.name);
        if (!events.length) await loadEvents().catch(() => {});
        const snap = window.WheelDraw.snapshot(row, title || wheelTitle(ev), now);
        if (!snap) throw new Error("that draw can't be replayed");
        return snap;
    }
    // The saved winners in an event's draw log, newest first.
    async function savedDraws(eventId) {
        const data = await Api._write(`${ENTRIES_FN}?${wheelQs({ action: "draws", event: eventId || "none" })}`, "GET", token());
        return (Array.isArray(data && data.draws) ? data.draws : []).filter(d => d && d.status === "saved" && !d.disqualified);
    }
    // The article line for a draw: the block's own name, from the draw's id.
    const drawRef = id => "wheel-" + String(id).toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 12);
    // An article holding this draw already: { id, title } or null.
    function articleHolding(list, drawId) {
        const line = new RegExp(`^\\s*\\{\\{wheel\\b[^\\n]*[ \\t]draw=${String(drawId).replace(/[^A-Za-z0-9_-]/g, "")}(?=[ \\t}])`, "m");
        return (Array.isArray(list) ? list : []).find(a => a && typeof a.body === "string" && line.test(a.body)) || null;
    }
    const drawArticles = {
        async find(row) {
            const data = await Api._write(`${ARTICLES_FN}?full=1`, "GET", token());
            const list = Array.isArray(data) ? data : (data && data.records) || [];
            return articleHolding(list, row.id);
        },
        /* A DRAFT: titled for the event, linked to it (when it is in the
           archive), the replay block in a starter text that never names
           the winner (the author may), and the snapshot as its data. */
        async make(row, title) {
            const ev = row.eventId === null || row.eventId === undefined ? "none" : row.eventId;
            const name = title || wheelTitle(ev);
            const snap = await drawSnapshot(ev, row.id, name);
            const ref = drawRef(row.id);
            const what = ev === "none" ? "the prize draw" : name;
            const prize = snap.prize ? ` The prize: ${snap.prize}.` : "";
            const body = [
                `The wheel has been spun and ${what} has a winner! Press **Watch the draw** to see the wheel spin again and find out who won.${prize}`,
                "",
                `{{wheel ref=${ref} draw=${row.id}}}`,
                "",
                "Congratulations to the winner, and thank you to everyone who took part."
            ].join("\n");
            const known = ev !== "none" && events.some(e => e.id === ev);
            const made = await Api._write(ARTICLES_FN, "POST", token(), {
                title: `${ev === "none" ? "Prize draw" : name}: the winner is…`.slice(0, 120),
                summary: `Watch the draw for ${what} and see who won.`.slice(0, 300),
                status: "draft",
                eventId: known ? ev : "",
                body,
                embedData: { [ref]: snap },
                gallery: [],
                wn: {},
                slug: "",
                _slugAuto: true
            });
            if (!made || !made.id) throw new Error("the server didn't say what it made");
            return made;
        },
        // The draft in What's New's article editor (js/admin-articles.js).
        async open(article) {
            const nav = document.querySelector('#admin-nav .chrome-nav-btn[data-panel="whatsnew"]');
            if (nav) nav.click();
            // Its scripts load on the panel's first opening (admin.js's PANEL_FILES).
            for (let i = 0; i < 100 && !(window.AdminArticles && window.AdminArticles.open); i++) await new Promise(r => setTimeout(r, 100));
            const ok = window.AdminArticles && window.AdminArticles.open ? await window.AdminArticles.open(article.id) : false;
            if (!ok && typeof window.AdminAlert === "function") {
                window.AdminAlert("The article is saved as a draft, but its editor couldn't be opened here. Find it under What's New, Articles.", "Article Saved");
            }
        }
    };
    async function openWheel(pick) {
        if (!token() || !window.PrizeWheel || wheelBtn.disabled) return;
        // Where focus goes back to when the wheel shuts (4 Dec 2026, the bug scan): taken before Disabled drops it.
        const from = document.activeElement;
        wheelBtn.disabled = true;
        const label = wheelBtn.textContent;
        wheelBtn.textContent = "Gathering…";
        const mine = sessionNo;
        try {
            if (!events.length) await loadEvents();
            const id = (typeof pick === "string" && pick) || eventFilter || (open && open.id) || (events[0] && events[0].id) || "none";
            wheelLapsed = false;
            const first = await approvedFor(id);
            if (mine !== sessionNo) return;
            const writer = canWrite();
            window.PrizeWheel.open({
                returnFocus: from,
                title: wheelTitle(id),
                eventId: id,
                entrants: first.entrants,
                prize: first.prize,
                events: [{ id: "none", title: "No event", date: "" }].concat(events.map(e => ({ id: e.id, title: e.title, date: e.date }))),
                loadEvent: async ev => Object.assign({ title: wheelTitle(ev) }, await approvedFor(ev)),
                // The prize line under the event's name; view-only accounts read it.
                savePrize: writer ? async (ev, text) => (await wheelCall("PUT", { action: "prize", event: ev }, { text })).prize : null,
                loadDraws: async ev => {
                    const data = await wheelCall("GET", { action: "draws", event: ev });
                    return Array.isArray(data && data.draws) ? data.draws : [];
                },
                /* The server makes the draw (3 Nov 2026, the bug scan): it is sent
                   the wheel and answers with the logged draw and the spin to show.
                   A view-only account draws for practice: nothing is logged or saved. */
                spinDraw: writer ? async (d, slices, rot) => await wheelCall("PUT", { action: "spin", id: d.id }, {
                    eventId: d.eventId, slices, leftOutWinners: d.leftOutWinners, prize: d.prize || "", from: rot,
                    // Refuses a slice that has won since, on another device (26 Dec 2026).
                    leaveOutWinners: d.leaveOutWinners === true,
                    // And one marked "Not in the room" since, unless ticked back on here.
                    putBack: d.putBack || []
                }) : null,
                // Put in an article, on a saved winner's row (2 Nov 2026).
                article: writer && window.WheelDraw ? drawArticles : null,
                voidDraw: writer ? async (d, reason) => (await wheelCall("PUT", { action: "void-draw", id: d.id }, { reason })).draw : null,
                markWinner: writer ? async d => {
                    const at = sessionNo;
                    const out = await wheelCall("PUT", { action: "winner", draw: d.id }, { eventId: d.eventId });
                    if (at === sessionNo) load({ auto: true });
                    return out && out.draw;
                } : null,
                onClose: () => {
                    // The session that ran out mid-draw signs out now the wheel is down.
                    if (wheelLapsed && mine === sessionNo) { wheelLapsed = false; sessionGone({ status: 401 }); }
                }
            });
        } catch (err) {
            // A log out meanwhile (approvedFor's "signed out") is not news
            // for whoever signs in next.
            if (mine !== sessionNo) return;
            if (!sessionGone(err)) flash(`Couldn't open the wheel: ${(err && err.message) || "something went wrong"}`, true);
        } finally {
            wheelBtn.disabled = false;
            wheelBtn.textContent = label;
        }
    }
    if (wheelBtn) wheelBtn.addEventListener("click", () => openWheel());

    // ------------------------------------------------------------ timers

    // Live while the panel and the browser tab are showing (beat).
    function onShownChange() {
        if (panel.hidden) { clearTimeout(beatTimer); return; }
        if (!token()) return;
        if (!loadedAt || Date.now() - loadedAt > 60 * 1000) load().then(sayLapsed);
        else render();
        nextBeat(BEAT_MS);
    }
    new MutationObserver(onShownChange).observe(panel, { attributes: true, attributeFilter: ["hidden"] });

    /* A maze made an event, or an event a maze (js/admin.js convertItem):
       the event menus here were read once, so the new event wasn't listed
       until the next sign-in (13 Dec 2026, the bug scan). The list of events
       is read again: now if the panel is showing, else when it is next
       shown (load fetches events whenever the list is empty). */
    document.addEventListener("admin:converted", () => {
        events = [];
        if (!token()) return;
        if (!panel.hidden && !busy) load({ auto: true });
        else loadedAt = 0;
    });

    /* The badge: entries nobody has looked at, read on its own once Warren
       has signed in, as Missing Pieces' is. One small count. */
    async function badge() {
        if (!token() || !navCount) return;
        const mine = sessionNo;
        try {
            const data = await Api._write(`${RESULTS_FN}?action=pulse`, "GET", token());
            if (mine !== sessionNo) return;
            setBadge(newIn(data));
        } catch (e) { /* the panel says so when opened */ }
    }
    const rail = document.getElementById("admin-rail");
    if (rail) {
        /* admin.js reveals the rail once the session is verified — and again
           on every sign-in after (26 Oct 2026, the bug scan): a log out
           empties the badge (reset) with no token left to read it again, and
           signing back in on the same tab never ran reset, so the count of
           new entries stayed blank until this tab was opened. */
        let railShown = false;
        const railSeen = () => {
            const on = rail.style.display !== "none";
            if (on && !railShown) {
                badge();
                /* Signed in again as the same person: what the page showed as
                   saved may not have been (26 Dec 2026, the bug scan). */
                if (loadedAt && lapsed.length) {
                    if (panel.hidden) loadedAt = 0; else load({ auto: true }).then(sayLapsed);
                }
                backAgain();
            }
            railShown = on;
        };
        new MutationObserver(railSeen).observe(rail, { attributes: true, attributeFilter: ["style"] });
        railSeen();
    }

    /* Forget everything the last account read — admin.js calls this on log
       out and when somebody else signs in over an expired session. The
       pictures were fetched with the last token, and go with it. */
    function reset() {
        loadGen++;
        sessionNo++;
        clearTimeout(beatTimer);
        clearTimeout(sayTimer);
        synced = base = sayTimer = hadThen = null;
        okAt = fails = toSay = 0;
        saidDown = false;
        pushed = -1;
        [fresh, seen, known, glowing].forEach(x => x.clear());
        paintFresh();
        if (liveSaidEl) liveSaidEl.textContent = "";
        status = "new";
        eventFilter = "";
        clearTimeout(findTimer);
        find = "";
        if (findEl) findEl.value = "";
        albumEvents = [];
        albumMax = {};
        kindPick = "";
        kindEl.innerHTML = "";
        selectedId = "";
        selIndex = 0;
        selEdge = "";
        picN = 1;
        drawnId = "";
        pickedGone = "";
        sort = "new";
        if (sortEl) sortEl.value = "new";
        statusBeforeFind = "";
        clearTimeout(settleTimer);
        pending.clear();
        saved.clear();
        drafts.clear();
        lapsed = [];
        heldId = "";
        shownFor = "";
        if (saidEl) saidEl.textContent = "";
        if (previewEl) previewEl.innerHTML = "";
        if (eventSel) eventSel.innerHTML = "";
        if (liveEl) liveEl.hidden = true;
        page = 0;
        entries = [];
        total = 0;
        counts = {};
        results = null;
        resultsFor = "";
        resultsDirty = false;
        resultsDrawn = "";
        if (resultsEl) resultsEl.innerHTML = "";
        config = { mode: "auto", eventId: null };
        open = null;
        events = [];
        loadedAt = 0;
        busy = false;
        /* A picture left open full size goes too (30 Sept 2026): the
           lightbox sits over the whole page, sign-in box included, and its
           picture is one the next account may not have been sent. */
        closeViewer();
        const urls = Array.from(imageUrls.values());
        imageUrls.clear();
        urls.forEach(p => p.then(u => URL.revokeObjectURL(u)).catch(() => {}));
        listEl.innerHTML = "";
        filtersEl.innerHTML = "";
        openEl.innerHTML = "";
        pagerEl.innerHTML = "";
        if (updatedEl) updatedEl.textContent = "";
        setBadge(0);
        if (!token()) return;
        onShownChange();
        badge();
    }
    /* closeViewer for admin.js's lockOut (30 Sept 2026): the lightbox sits
       at z-index 250, over the sign-in box's 100, and its Tab trap kept
       focus on its own ×, so a session that ran out while a picture was
       open put the sign-in box up where nobody could see or reach it. */
    function closeViewer() {
        if (viewer && viewer.overlay.classList.contains("open")) { viewer.from = null; viewer.hide(); }
        // The Prize Wheel too (1 Nov 2026): it covers the whole page.
        if (window.PrizeWheel) window.PrizeWheel.close();
    }
    /* And for the article editor's Wheel draw button (2 Nov 2026,
       js/article-wheel.js): the events, an event's saved winners, a draw's
       snapshot, and whether an article holds a draw already. */
    window.AdminEntries = {
        reset, closeViewer,
        // Unsaved Opens/Closes times, or results typing (20 Dec 2026, the bug scan).
        isDirty: () => resultsDirty || !!kindEl.querySelector("[data-times][data-dirty], [data-max][data-dirty]"),
        draws: {
            async events() {
                if (!events.length) await loadEvents();
                return [{ id: "none", title: "No event", date: "" }].concat(events.map(e => ({ id: e.id, title: e.title, date: e.date })));
            },
            saved: savedDraws,
            snapshot: drawSnapshot,
            ref: drawRef,
            holding: articleHolding,
            title: id => wheelTitle(id || "none")
        }
    };

    onShownChange();
})();
