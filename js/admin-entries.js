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
    const REFRESH_MS = 60 * 1000;

    const listEl = panel.querySelector("#entries-list");
    const filtersEl = panel.querySelector("#entries-filters");
    const resultsEl = panel.querySelector("#entries-results");
    const RESULTS_FN = "/.netlify/functions/event-entries";
    const openEl = panel.querySelector("#entries-open");
    const kindEl = panel.querySelector("#entries-kind");
    const findEl = panel.querySelector("#entries-find");
    const pagerEl = panel.querySelector("#entries-pager");
    const updatedEl = panel.querySelector("#entries-updated");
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
    /* The viewed event's results (16 Dec 2026): { places, wheelWinners,
       wheelLabel, placed: [{ place, name, entryId }], wheelSaved }, read with
       the list while one event is picked; resultsFor is which. */
    let results = null;
    let resultsFor = "";
    let resultsDirty = false;       // the results form has unsaved typing: the minute's refresh waits
    let kindPick = "";              // the event that line is showing, once one is picked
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
    let panelTimer = null;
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

    function ask(html, opts) {
        return typeof window.AdminConfirm === "function" ? window.AdminConfirm(html, opts) : Promise.resolve(false);
    }
    function askText(html, opts) {
        return typeof window.AdminPrompt === "function" ? window.AdminPrompt(html, opts) : Promise.resolve(null);
    }

    function flash(message, bad) {
        let el = panel.querySelector(".ee-flash");
        if (!el) {
            el = document.createElement("p");
            el.className = "ctl-status ee-flash";
            el.setAttribute("role", "status");
            listEl.parentNode.insertBefore(el, listEl);
        }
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
            events = list.filter(e => e && e.id).map(e => ({ id: e.id, title: e.title || e.id, date: e.date || "" }))
                .sort((a, b) => String(b.date).localeCompare(String(a.date)));
        } catch (err) {
            if (sessionGone(err)) throw err;
            // The filters fall back to the events the entries name.
        }
    }

    /* How many reads are out, so a change to the "Each entry for" menu
       knows whether the read it drops needs doing again (see kindEl). */
    let loadsOut = 0;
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
        if (!(opts && opts.auto)) {
            if (!entries.length) listEl.innerHTML = '<p class="admin-empty">Loading…</p>';
        }
        try {
            if (!events.length) await loadEvents();
            const want = eventFilter;
            const [data, res] = await Promise.all([
                Api.getEventEntries(token(), { status, event: eventFilter, page, find }),
                want ? Api._write(`${RESULTS_FN}?action=results&event=${encodeURIComponent(want)}`, "GET", token()).catch(err => { if (err && err.status === 401) throw err; return null; }) : null
            ]);
            if (gen !== loadGen || mine !== sessionNo) return;
            /* A failed read keeps what this event showed last (16 Dec 2026,
               the bug scan), and says so, rather than the places vanishing. */
            if (want && res) { results = res; resultsFor = want; }
            else if (want && resultsFor === want && results) flash("The results couldn't be read just now, so these may be out of date. Press Refresh.", true);
            else { results = null; resultsFor = ""; if (want) flash("The results couldn't be read just now. Press Refresh.", true); }
            if (!(opts && opts.auto) || !want) resultsDirty = false;
            entries = Array.isArray(data && data.entries) ? data.entries : [];
            total = Number(data && data.total) || 0;
            pageSize = Number(data && data.pageSize) || pageSize;
            counts = (data && data.counts) || {};
            config = (data && data.config) || config;
            open = (data && data.open) || null;
            albumEvents = (data && data.albumEvents) || [];
            entryTimes = (data && data.entryTimes) || {};
            loadedAt = Date.now();
            /* A page emptied by deletes steps back rather than showing nothing.
               Once (26 Oct 2026, the bug scan): a total that disagreed with
               the pages (an entry deleted between the count and the read)
               stepped to the same empty page and asked again, for good. */
            if (!entries.length && page > 0 && total > 0 && !(opts && opts.stepped)) {
                const last = Math.max(0, Math.ceil(total / pageSize) - 1);
                page = last < page ? last : 0;
                return load(Object.assign({}, opts, { stepped: true }));
            }
            // Every event's new entries, whatever the list is showing.
            setBadge(Number(data && data.newTotal) || 0);
            render();
        } catch (err) {
            if (gen !== loadGen || mine !== sessionNo) return;
            if (sessionGone(err)) {
                listEl.innerHTML = '<p class="admin-empty">Your session expired before this loaded. Sign in again, then press Refresh.</p>';
                return;
            }
            listEl.innerHTML = "";
            const p = document.createElement("p");
            p.className = "admin-empty";
            p.textContent = `Couldn't load the entries: ${(err && err.message) || "something went wrong"}`;
            listEl.appendChild(p);
        }
    }

    // ------------------------------------------------------------ render

    function render() {
        renderOpen();
        renderKind();
        renderFilters();
        renderResults();
        renderList();
        renderPager();
        if (updatedEl) updatedEl.textContent = loadedAt ? `Updated ${when(new Date(loadedAt).toISOString())}` : "";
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

    openEl.addEventListener("change", async e => {
        if (e.target.id !== "entries-open-select" || !canWrite()) return;
        const v = e.target.value;
        const body = v.startsWith("event:") ? { mode: "event", eventId: v.slice(6) } : { mode: v };
        e.target.disabled = true;
        try {
            const out = await Api.setEventEntryOpen(token(), body);
            config = (out && out.config) || config;
            open = (out && out.open) || null;
            /* Picking an event that hasn't started, or has ended, takes no
               entries yet (2 Oct 2026, launch-eve scan): the flash said "now
               go to" it while the line under the box said they don't. */
            flash(config.mode === "closed" ? "Entries are closed now."
                : open && open.title && open.shut === "before" ? `Entries will go to ${open.title} once it starts.`
                : open && open.title && open.shut === "after" ? `${open.title} has ended, so no entries are taken.`
                : open && open.title ? `New entries now go to ${open.title}.` : "New entries are not filed under any event now.");
        } catch (err) {
            if (!sessionGone(err)) flash(`Not changed: ${(err && err.message) || "something went wrong"}`, true);
        }
        renderOpen();
        renderKind();
    });

    /* What one event takes. The event taking entries now until another is
       picked here, or the latest when none is. */
    function renderKind() {
        const id = kindPick || (open && open.id) || (events[0] && events[0].id) || "none";
        const album = albumEvents.includes(id);
        const titled = albumEvents.map(x => (x === "none" ? "entries under no event" : eventTitle(x))).join(", ");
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
                    <option value="album"${album ? " selected" : ""}>A submission of up to 40 pictures</option>
                </select>
            </div>
            <span class="admin-hint ee-open-now">${escapeHtml(titled ? `Taking up to 40 pictures: ${titled}.` : "Every event is taking one picture.")}</span>
            ${id === "none" ? "" : timesRow(id)}`;
    }

    /* An event's own opening and closing times for entries (16 Dec 2026, the
       owner's), typed in UTC. Blank uses the event's dates in the archive.
       They count on Automatic, and when the event is picked above. */
    const toBox = iso => { const t = iso ? Date.parse(iso) : NaN; return Number.isFinite(t) ? new Date(t).toISOString().slice(0, 16) : ""; };
    const fromBox = v => (v ? new Date(v + ":00Z").toISOString() : "");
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
    kindEl.addEventListener("click", async e => {
        const btn = e.target.closest("[data-times-save], [data-times-clear]");
        if (!btn || !canWrite()) return;
        const row = btn.closest("[data-times]");
        const id = row.getAttribute("data-times");
        const clear = btn.hasAttribute("data-times-clear");
        const opensAt = clear ? "" : fromBox(row.querySelector("#entries-opens").value);
        const closesAt = clear ? "" : fromBox(row.querySelector("#entries-closes").value);
        if (opensAt && closesAt && Date.parse(closesAt) <= Date.parse(opensAt)) { flash("Entries have to close after they open.", true); return; }
        const mine = sessionNo;
        loadGen++;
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
        }
        if (mine !== sessionNo) return;
        renderOpen();
        renderKind();
    });
    kindEl.addEventListener("change", async e => {
        if (e.target.id === "entries-kind-event") { kindPick = e.target.value; renderKind(); kindEl.querySelector("#entries-kind-event").focus(); return; }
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
            flash(`${id === "none" ? "Entries under no event" : `Entries for ${eventTitle(id)}`} are now ${album ? "submissions of up to 40 pictures" : "one picture each"}.`);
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
        if (want && !find) status = "all";
        find = want;
        page = 0;
        load();
    }
    if (findEl) {
        findEl.addEventListener("input", () => { clearTimeout(findTimer); findTimer = setTimeout(findNow, 350); });
        findEl.addEventListener("keydown", e => { if (e.key === "Enter") findNow(); });
    }

    function renderFilters() {
        const seen = entries.filter(x => x.eventId).map(x => ({ id: x.eventId, title: x.eventTitle || x.eventId }));
        const sum = STATUS_TABS.slice(0, 4).reduce((n, [k]) => n + (Number(counts[k]) || 0), 0);
        filtersEl.innerHTML = `
            <div class="ctl-seg" role="group" aria-label="Which entries">
                ${STATUS_TABS.map(([k, label]) => {
                    const n = k === "all" ? sum : Number(counts[k]) || 0;
                    return `<button type="button" class="btn-enter-mini${k === status ? " active" : ""}" data-status="${k}" aria-pressed="${k === status}">${escapeHtml(label)}${n ? ` (${n})` : ""}</button>`;
                }).join("")}
            </div>
            <div class="sort-box">
                <select data-f="event" aria-label="Which event">
                    <option value=""${eventFilter === "" ? " selected" : ""}>Every event</option>
                    <option value="none"${eventFilter === "none" ? " selected" : ""}>No event</option>
                    ${eventOptions(eventFilter, seen)}
                </select>
            </div>
            ${eventFilter && window.PrizeWheel ? `<button type="button" class="ctl-btn ee-wheel-here" data-wheel title="Draw a winner from this event's approved entrants">Prize wheel for this event</button>` : ""}`;
    }

    filtersEl.addEventListener("click", e => {
        // Straight to the wheel from an event's entries (2 Nov 2026).
        if (e.target.closest("[data-wheel]")) { openWheel(eventFilter); return; }
        const b = e.target.closest("[data-status]");
        if (!b || b.dataset.status === status) return;
        status = b.dataset.status;
        page = 0;
        load();
    });
    filtersEl.addEventListener("change", e => {
        if (e.target.dataset.f !== "event") return;
        eventFilter = e.target.value;
        page = 0;
        load();
    });

    function renderList() {
        listEl.innerHTML = "";
        if (!entries.length) {
            const p = document.createElement("p");
            p.className = "admin-empty";
            p.textContent = find ? `No entries from a name with "${find}" in it.` : status === "new" && !eventFilter ? "No new entries." : "Nothing here.";
            listEl.appendChild(p);
            return;
        }
        entries.forEach(entry => listEl.appendChild(row(entry)));
    }

    /* An entry's picture full size, over the Warren rather than in a new tab
       (30 Sept 2026). The homepage's own lightbox look (.lightbox-* in
       css/style.css), built once on first use. Closed by the ×, a click
       anywhere on it, or Escape; focus goes back to the thumbnail. */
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
                /* The list re-renders every minute while it is showing (1
                   Oct 2026), so the thumbnail that opened this may have been
                   replaced meanwhile; its stand-in has the same object URL. */
                let back = viewer.from;
                if (back && !document.contains(back)) {
                    const href = back.getAttribute("href");
                    back = href ? Array.from(listEl.querySelectorAll("a.ee-shot")).find(a => a.getAttribute("href") === href) || null : null;
                }
                if (back) back.focus();
            };
            const onKey = e => {
                if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); hide(); }
                else if (e.key === "Tab") { e.preventDefault(); close.focus(); }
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

    /* Built from nodes, not markup: every word here came from a visitor. */
    function row(entry) {
        const r = document.createElement("div");
        r.className = "chrome-list-row admin-row ee-row";
        r.dataset.status = entry.status || "new";

        // The picture, opened full size in the lightbox (openViewer); the
        // href stays for a middle-click or "open in new tab".
        const key = entry.image && entry.image.key;
        // An album's opens the album itself, in a tab of its own.
        const album = entry.album && entry.album.token ? entry.album : null;
        const albumUrl = album && !album.gone ? `${location.origin}/submission/${album.token}` : "";
        const shot = document.createElement("a");
        shot.className = "de-shot ee-shot";
        shot.rel = "noopener";
        shot.title = albumUrl ? "Open the submission" : "Open the full picture";
        if (albumUrl) { shot.href = albumUrl; shot.target = "_blank"; }
        shot.addEventListener("click", e => {
            if (albumUrl) return;
            if (!shot.href || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
            e.preventDefault();
            openViewer(shot.href, `Entry from ${entry.habboName || "someone"}`, shot);
        });
        if (key) {
            const im = document.createElement("img");
            im.alt = `Entry from ${entry.habboName || "someone"}`;
            im.loading = "lazy";
            shot.appendChild(im);
            imageUrl(key)
                .then(url => { im.src = url; if (!albumUrl) shot.href = url; })
                .catch(err => {
                    if (sessionGone(err)) return;
                    shot.classList.add("is-missing");
                    shot.textContent = "gone";
                });
        } else {
            shot.classList.add("is-missing");
            shot.textContent = album ? "deleted" : "no picture";
        }
        r.appendChild(shot);

        const info = document.createElement("div");
        info.className = "row-info";
        const h = document.createElement("h3");
        h.appendChild(document.createTextNode(entry.habboName || "(no name)"));
        const meta = document.createElement("span");
        meta.className = "admin-contributor-count";
        const evName = entry.eventId ? eventTitle(entry.eventId, entry.eventTitle) : "No event";
        meta.appendChild(document.createTextNode(` - ${evName} · `));
        const t = document.createElement("time");
        t.dateTime = entry.createdAt || "";
        t.title = whenTitle(entry.createdAt);
        t.textContent = whenExact(entry.createdAt);
        meta.appendChild(t);
        /* A submission of many pictures is in when the last arrives; when
           they pressed Send is said too (16 Dec 2026). */
        if (entry.startedAt && Date.parse(entry.startedAt) && Math.abs(Date.parse(entry.createdAt) - Date.parse(entry.startedAt)) >= 1000) {
            meta.appendChild(document.createTextNode(` (started sending ${whenExact(entry.startedAt).replace(/^\S+ \S+ \S+ /, "")})`));
        }
        h.appendChild(meta);
        info.appendChild(h);

        const chips = document.createElement("div");
        chips.className = "de-chips";
        const chip = document.createElement("span");
        chip.className = `de-chip ee-status-${entry.status || "new"}`;
        chip.textContent = STATUS_WORD[entry.status] || "New";
        chips.appendChild(chip);
        /* An entrant's second entry for an event is their correction (2 Oct
           2026: two an event, the second only to fix the first). */
        if (Number.isInteger(entry.place) && entry.place > 0 && (entry.status === "reviewed" || entry.status === "winner")) {
            const pl = document.createElement("span");
            pl.className = "de-chip ee-place";
            pl.textContent = `${ordinal(entry.place)} place`;
            chips.appendChild(pl);
        }
        if (entry.correction === true) {
            const fix = document.createElement("span");
            fix.className = "de-chip";
            fix.textContent = "Correction";
            fix.title = "This entrant's second entry for this event, sent to correct their first";
            chips.appendChild(fix);
        }
        if (album) {
            const many = document.createElement("span");
            many.className = "de-chip";
            many.textContent = `${album.count} picture${album.count === 1 ? "" : "s"}`;
            chips.appendChild(many);
        }
        info.appendChild(chips);

        if (album) {
            const line = document.createElement("div");
            line.className = "ee-album";
            const words = document.createElement("span");
            words.className = "de-lead-who";
            words.textContent = albumUrl ? `Pictures will be deleted on ${when(album.deletesAt)}` : "Its pictures have been deleted: they are kept for 60 days after the event.";
            if (albumUrl) {
                const copy = button("Copy link", async () => {
                    try { await navigator.clipboard.writeText(albumUrl); flash(`${entry.habboName || "That"}'s submission link is copied.`); }
                    catch (e) { window.prompt("Copy the submission's link:", albumUrl); }
                });
                line.append(copy);
            }
            line.append(words);
            info.appendChild(line);
        }

        const who = document.createElement("p");
        who.className = "de-lead-who";
        if (entry.from) {
            const handle = entry.from.username && entry.from.name ? ` @${entry.from.username}` : "";
            // The nickname last: a view-only account is sent nothing else (event-entries.js).
            who.textContent = `Discord: ${entry.from.name || entry.from.username || entry.from.nick || "an account"}${handle} (signed in)`;
        } else {
            who.textContent = "Not signed in";
        }
        info.appendChild(who);

        if (entry.reviewedBy || entry.note) {
            const rv = document.createElement("p");
            rv.className = "de-lead-who";
            const by = entry.reviewedBy ? `${STATUS_WORD[entry.status] || "Changed"} by ${entry.reviewedBy}` : "";
            // The note's own author (3 Oct 2026) — see noteBy in
            // netlify/functions/event-entries.js. Older notes have none.
            const note = entry.note ? (entry.noteBy ? `Note by ${entry.noteBy}: ${entry.note}` : `Note: ${entry.note}`) : "";
            rv.textContent = [by, note].filter(Boolean).join(" · ");
            info.appendChild(rv);
        }
        // The rejection's comment, as their link shows it (16 Dec 2026).
        if ((entry.status || "new") === "rejected" && entry.reason) {
            const rc = document.createElement("p");
            rc.className = "de-lead-who";
            rc.textContent = `Comment on their link: ${entry.reason}`;
            info.appendChild(rc);
        }
        r.appendChild(info);

        if (canWrite()) {
            const actions = document.createElement("div");
            actions.className = "admin-row-actions";
            const st = entry.status || "new";
            if (st !== "reviewed") actions.appendChild(button("Approve", () => setStatus(entry, "reviewed")));
            if (st !== "winner") actions.appendChild(button("Winner", () => setStatus(entry, "winner")));
            if (st !== "rejected") actions.appendChild(button("Reject", () => reject(entry)));
            else actions.appendChild(button("Comment…", () => reject(entry, true)));
            if (st !== "new") actions.appendChild(button("Back to new", () => setStatus(entry, "new")));
            /* A place, for an approved entry of the event being viewed. */
            const evKey = entry.eventId ? entry.eventId : "none";
            if ((st === "reviewed" || st === "winner") && results && resultsFor === evKey) {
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
                actions.appendChild(sel);
            }
            actions.appendChild(button("Note…", () => editNote(entry)));
            actions.appendChild(button("Delete", () => remove(entry), "admin-delete-btn"));
            r.appendChild(actions);
        }
        return r;
    }

    function renderPager() {
        if (!entries.length) { pagerEl.innerHTML = ""; return; }
        const from = page * pageSize + 1;
        const to = page * pageSize + entries.length;
        pagerEl.innerHTML = `
            <span class="admin-hint">Showing ${from}–${to} of ${total}</span>
            <button type="button" class="ctl-btn" data-page="prev"${page > 0 ? "" : " disabled"}>Previous</button>
            <button type="button" class="ctl-btn" data-page="next"${to < total ? "" : " disabled"}>Next</button>`;
    }
    pagerEl.addEventListener("click", e => {
        const b = e.target.closest("[data-page]");
        if (!b || b.disabled) return;
        page = b.dataset.page === "next" ? page + 1 : Math.max(0, page - 1);
        load().then(() => panel.scrollIntoView({ block: "start", behavior: "smooth" }));
    });

    // ------------------------------------------------------------ writes

    /* Each write's answer is dropped if the account changed while it was
       out (26 Oct 2026, the bug scan), as the reads' are: its flash and its
       re-read landed under whoever had signed in by then. */
    async function setStatus(entry, next) {
        if (busy || !canWrite()) return;
        const mine = sessionNo;
        busy = true;
        try {
            await Api.updateEventEntry(token(), entry.id, { status: next });
            if (mine !== sessionNo) return;
            flash(next === "winner" ? `${entry.habboName || "That entry"} is marked as a winner.` : `Marked ${STATUS_WORD[next].toLowerCase()}.`);
        } catch (err) {
            if (mine !== sessionNo) return;
            busy = false;
            if (!sessionGone(err)) flash(`Not saved: ${(err && err.message) || "something went wrong"}`, true);
            return;
        }
        busy = false;
        await load();
    }

    /* Gives an entry a place, or takes it off (0). A place someone else has
       moves, said first. */
    async function setPlace(entry, place, sel) {
        const cur = Number.isInteger(entry.place) ? entry.place : 0;
        if (busy || !canWrite() || place === cur) { sel.value = String(cur); return; }
        const holder = place && results ? (results.placed || []).find(p => p.place === place && p.entryId !== entry.id) : null;
        if (holder) {
            const ok = await ask(`${escapeHtml(holder.name)} is in ${ordinal(place)} place. Give it to ${escapeHtml(entry.habboName || "this entry")} instead? ${escapeHtml(holder.name)} will have no place.`);
            if (!ok) { sel.value = String(cur); return; }
        }
        const mine = sessionNo;
        busy = true;
        sel.disabled = true;
        try {
            // Who this page shows holding it: the server refuses if that has changed.
            await Api.updateEventEntry(token(), entry.id, { place, expect: holder ? holder.entryId : null });
            if (mine !== sessionNo) return;
            flash(place ? `${entry.habboName || "That entry"} is in ${ordinal(place)} place.` : `${entry.habboName || "That entry"} has no place now.`);
        } catch (err) {
            if (mine !== sessionNo) return;
            busy = false;
            sel.disabled = false;
            sel.value = String(cur);
            if (!sessionGone(err)) flash(`Not saved: ${(err && err.message) || "something went wrong"}`, true);
            return;
        }
        busy = false;
        await load();
    }

    /* The results bar, for the event being viewed. */
    function renderResults() {
        if (!resultsEl) return;
        if (!results || !resultsFor || resultsFor !== eventFilter) { resultsEl.hidden = true; resultsEl.innerHTML = ""; return; }
        const r = results;
        const write = canWrite();
        const off = write ? "" : " disabled";
        const lines = [];
        for (let i = 1; i <= r.places; i++) {
            const p = (r.placed || []).find(x => x.place === i);
            lines.push(`<li><strong>${ordinal(i)}</strong> ${p ? escapeHtml(p.name) : '<span class="admin-hint">not given</span>'}</li>`);
        }
        const wheel = r.wheelWinners
            ? `Wheel winners saved: <strong>${r.wheelSaved} of ${r.wheelWinners}</strong>${r.wheelSaved >= r.wheelWinners ? ". All picked: the wheel draws no more." : "."}`
            : `Wheel winners saved: <strong>${r.wheelSaved}</strong>. No limit set.`;
        resultsEl.hidden = false;
        resultsEl.innerHTML = `
            <div class="ee-results-head">
                <strong>Results for ${escapeHtml(eventFilter === "none" ? "No event" : eventTitle(eventFilter))}</strong>
                <span class="admin-hint">Give approved entries a place with the box on their row. Placed entrants are left off the prize wheel.</span>
            </div>
            <ol class="ee-podium">${lines.join("")}</ol>
            <p class="ee-results-wheel">${wheel}</p>
            <form class="ee-results-form" data-results-form>
                <label><span class="ctl-label">Top places</span><input type="number" class="ctl-input" name="places" min="1" max="50" step="1" value="${r.places}"${off}></label>
                <label><span class="ctl-label">Wheel winners</span><input type="number" class="ctl-input" name="wheelWinners" min="0" max="1000" step="1" value="${r.wheelWinners}" title="0 for no limit"${off}></label>
                <label class="ee-results-label"><span class="ctl-label">Wheel winner's link says</span><input type="text" class="ctl-input" name="wheelLabel" maxlength="30" value="${escapeHtml(r.wheelLabel)}" placeholder="WINNER"${off}></label>
                ${write ? '<button type="submit" class="ctl-btn">Save</button>' : ""}
            </form>`;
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
            if (!sessionGone(err)) flash(`Not saved: ${(err && err.message) || "something went wrong"}`, true);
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
        const reason = await askText(`${onlyComment ? "The comment on" : "Reject"} ${escapeHtml(entry.habboName || "this entry")}'s entry. ${linked ? "Their submission link shows REJECTED, with this comment under it." : "One picture has no link page, so only admins see this comment."} Leave it blank for none.`,
            { title: onlyComment ? "Rejection comment" : "Reject entry", label: "Comment (optional)", maxlength: 200, value: entry.reason || "" });
        if (reason === null) return;
        const mine = sessionNo;
        busy = true;
        try {
            await Api.updateEventEntry(token(), entry.id, onlyComment ? { reason: reason.trim() } : { status: "rejected", reason: reason.trim() });
            if (mine !== sessionNo) return;
            flash(onlyComment ? "Comment saved." : "Marked rejected.");
        } catch (err) {
            if (mine !== sessionNo) return;
            busy = false;
            if (!sessionGone(err)) flash(`Not saved: ${(err && err.message) || "something went wrong"}`, true);
            return;
        }
        busy = false;
        await load();
    }

    async function editNote(entry) {
        if (busy || !canWrite()) return;
        const note = await askText(`A note on ${escapeHtml(entry.habboName || "this entry")}'s entry, for the admins only.`,
            { title: "Entry note", label: "Note", maxlength: 500, value: entry.note || "" });
        if (note === null) return;
        const mine = sessionNo;
        busy = true;
        try {
            await Api.updateEventEntry(token(), entry.id, { note: note.trim() });
            if (mine !== sessionNo) return;
            flash("Note saved.");
        } catch (err) {
            if (mine !== sessionNo) return;
            busy = false;
            if (!sessionGone(err)) flash(`Not saved: ${(err && err.message) || "something went wrong"}`, true);
            return;
        }
        busy = false;
        await load();
    }

    async function remove(entry) {
        if (busy || !canWrite()) return;
        const what = !entry.album ? "its picture" : entry.album.gone ? "its record" : `its ${entry.album.count} picture${entry.album.count === 1 ? "" : "s"}? Its link will stop working`;
        const ok = await ask(`Delete ${escapeHtml(entry.habboName || "this")}'s entry and ${what}${what.includes("?") ? "." : "?"} This cannot be undone.`, { danger: true });
        if (!ok) return;
        const mine = sessionNo;
        busy = true;
        try {
            await Api.deleteEventEntry(token(), entry.id);
            if (mine !== sessionNo) return;
            if (entry.image && entry.image.key) dropImage(entry.image.key);
            flash("Entry deleted.");
        } catch (err) {
            if (mine !== sessionNo) return;
            busy = false;
            if (!sessionGone(err)) flash(`Not deleted: ${(err && err.message) || "something went wrong"}`, true);
            return;
        }
        busy = false;
        await load();
    }

    if (refreshBtn) refreshBtn.addEventListener("click", () => { events = []; load(); });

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
            prize: data && typeof data.prize === "string" ? data.prize : ""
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
        return (Array.isArray(data && data.draws) ? data.draws : []).filter(d => d && d.status === "saved");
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
                    eventId: d.eventId, slices, leftOutWinners: d.leftOutWinners, prize: d.prize || "", from: rot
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

    // Re-read every minute while the panel and the browser tab are showing.
    function onShownChange() {
        if (panel.hidden) { clearInterval(panelTimer); panelTimer = null; return; }
        if (!token()) return;
        if (!panelTimer) {
            panelTimer = setInterval(() => {
                if (panel.hidden || document.hidden || !token() || busy || kindSaving) return;
                /* Not under the Prize Wheel (1 Nov 2026, the bug scan): the
                   list is out of sight, and a session that ran out mid-draw
                   answered this read 401, whose lock-out closed the wheel on
                   camera with the winner unsaved. Mark as Winner re-reads. */
                if (window.PrizeWheel && window.PrizeWheel.isOpen()) return;
                /* Not with a box or a list in hand: the redraw replaces them,
                   which shut a dropdown you had open. Refresh still reads. */
                const hand = document.activeElement;
                if (hand && panel.contains(hand) && hand.matches("select, input, textarea")) return;
                if (resultsDirty) return;
                load({ auto: true });
            }, REFRESH_MS);
        }
        if (!loadedAt || Date.now() - loadedAt > REFRESH_MS) load();
        else render();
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
            const data = await Api.getEventEntries(token(), { status: "new" });
            if (mine !== sessionNo) return;
            setBadge(Number(data && data.newTotal) || 0);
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
            if (on && !railShown) badge();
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
        clearInterval(panelTimer);
        panelTimer = null;
        status = "new";
        eventFilter = "";
        clearTimeout(findTimer);
        find = "";
        if (findEl) findEl.value = "";
        albumEvents = [];
        kindPick = "";
        kindEl.innerHTML = "";
        page = 0;
        entries = [];
        total = 0;
        counts = {};
        results = null;
        resultsFor = "";
        resultsDirty = false;
        if (resultsEl) { resultsEl.hidden = true; resultsEl.innerHTML = ""; }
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
