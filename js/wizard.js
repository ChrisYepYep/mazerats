/* The public Sorcerer's Atlas at /wizard.

   A drawing of a castle nobody can walk any more, made walkable again: the
   whole map at a glance, and everything on it — a name, a trail of
   footprints between two rooms, a picture of the room itself — drawn from
   records rather than baked into the picture.

   The map itself is js/wizard-map.js, shared with the editor in the admin
   page so the two cannot drift apart. What is left here is what only a
   reader needs: the hover card, the room sheet, the search box, and links
   that point at one room. See netlify/functions/wizard.js for the records
   all of it is drawn from. */
document.addEventListener("DOMContentLoaded", () => {

    const stage = document.getElementById("wiz-stage");
    if (!stage) return;

    /* ?lite=paper,blend,... switches parts of the drawing off, to find what a
       phone cannot draw (30 Nov 2026; the rules are in css/wizard.css). */
    try {
        const lite = new URLSearchParams(location.search).get("lite");
        if (lite) document.documentElement.setAttribute("data-wiz-lite", lite.toLowerCase().replace(/[^a-z,]/g, "").replace(/,/g, " "));
        // nomap: the page without the map at all, to tell the map from the page round it.
        if (lite && /(^|,)nomap(,|$)/i.test(lite)) return;
    } catch (e) { /* no URLSearchParams: nothing switched off */ }

    const tooltipEl = document.getElementById("wiz-tooltip");
    const statusEl = document.getElementById("wiz-status");
    const zoomLabel = document.getElementById("wiz-zoom-label");
    const searchInput = document.getElementById("wiz-search");
    const resultsEl = document.getElementById("wiz-results");

    const modal = document.getElementById("wiz-modal");
    const modalTitle = document.getElementById("wiz-modal-title");
    const modalImg = document.getElementById("wiz-modal-img");
    const modalNoImg = document.getElementById("wiz-modal-noimg");
    const modalMeta = document.getElementById("wiz-modal-meta");
    const modalDesc = document.getElementById("wiz-modal-desc");
    const modalExits = document.getElementById("wiz-modal-exits");
    const modalClose = document.getElementById("wiz-modal-close");
    const modalLink = document.getElementById("wiz-modal-link");

    function escapeHtml(str) {
        return String(str == null ? "" : str)
            .replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    }

    /* Declared here, before the map that asks for them (30 Nov 2026, the
       /wizard scan). They were `let`s 1800 lines further down, and a typeof
       guard does not protect a `let` that has not been reached yet: any
       future call from the map during its own construction would have thrown
       and stopped the page loading. */
    let buffer = "";
    let revealUntil = 0;

    const view = WizardMap({
        stage,
        // A code part-typed over the map: its hyphen is not a zoom-out (see
        // the whisper below).
        typing: () => buffer.length > 0,
        /* How long the reveal on screen has left to walk, so the engine's
           one late re-render (when the handwriting font arrives) waits for
           it rather than cutting it short (26 Oct 2026). `revealUntil` is
           declared further down; this is first asked once the map has
           loaded, long after it exists. */
        busyFor: () => Math.max(0, revealUntil - Date.now()),
        canvas: document.getElementById("wiz-canvas"),
        // The zoom's scale written where it is read: see applyTransform.
        scaleVarOn: "rooms",
        /* The sheet's "(1)", "(2)", "(3)" stay in the editor and never reach
           a reader — see roomName in js/wizard-map.js for why the number is
           bookkeeping rather than part of the room. Everything on this page
           that shows a name goes through view.roomName or view.fullName, so
           there is one place the rule lives rather than six. */
        showRoomNumbers: false,
        /* The zoom readout, and the two buttons that drive it. Both are
           disabled at the ends of the range rather than left accepting
           clicks that do nothing — the console's own scrollbar ships
           -disabled sprites for exactly this, so a dead control that still
           looks live is out of step with the rest of the site. */
        onView: z => {
            /* Only when the number on it would actually differ. This fires on
               every frame of a reveal's twenty-second walk, and writing the
               same string into the DOM two thousand times is two thousand
               style invalidations for no change on screen. */
            const shown = `${Math.round(z * 100)}%`;
            if (zoomLabel && zoomLabel.textContent !== shown) zoomLabel.textContent = shown;
            // The reveal card is dismissed by the reader leaving the passage
            // rather than by a timer, and this is where the map says it has
            // moved. See checkRevealAway.
            checkRevealAway();
            const map = view.getMap ? view.getMap() : {};
            const lo = map.minZoom || 1, hi = map.maxZoom || 6;
            // A hair of tolerance: zoom is a float and lands on the limit by
            // multiplication, not by assignment.
            /* A button about to be switched off while it has focus hands
               focus to the other one first (30 Nov 2026): a disabled
               button drops focus to <body>, and the next Tab started again
               from the site bar. */
            const inOff = z >= hi - 0.001, outOff = z <= lo + 0.001;
            if (zoomInBtn && inOff && document.activeElement === zoomInBtn && zoomOutBtn) zoomOutBtn.focus({ preventScroll: true });
            if (zoomOutBtn && outOff && document.activeElement === zoomOutBtn && zoomInBtn) zoomInBtn.focus({ preventScroll: true });
            if (zoomInBtn) zoomInBtn.disabled = inOff;
            if (zoomOutBtn) zoomOutBtn.disabled = outOff;
        },
        onRoomClick: (id, el) => openRoom(id, { opener: el }),
        onRoomHover: (id, el) => {
            if (!id) return hideTooltip();
            const room = view.getRooms().find(r => r.id === id);
            if (room) showTooltip(room, el);
        }
    });

    const roomById = id => view.getRooms().find(r => r.id === id);

    /* A zoom the room can be seen at (30 Nov 2026, the /wizard scan). Search,
       "Leads to" and a room link flew to fixed zooms of 2.5, 2.2 and 2.6, and
       34 rooms only appear from zoom 3: the map landed on blank parchment
       with the room faded out, and focus fell off it. The same rule as
       revealZoomFloor: inside the room's own band, with a margin. */
    function zoomToShow(room, atLeast) {
        const map = view.getMap() || {};
        let z = Math.max(atLeast, room.fromZoom != null && Number.isFinite(Number(room.fromZoom)) ? Number(room.fromZoom) * 1.15 : 0);
        if (room.toZoom != null && Number.isFinite(Number(room.toZoom))) z = Math.min(z, Number(room.toZoom) * 0.9);
        return Math.min(map.maxZoom || 6, z);
    }

    /* The page's own query (?lite=, for testing on a phone) kept on every
       address this page writes (30 Nov 2026): it was dropped on the first
       room opened, so a refresh lost the switch. */
    const keepQuery = () => location.search || "";

    // A guess at the map from a press on the backdrop - see the sheet's close.
    let pressOnBackdrop = false;
    /* ---------- readable addresses ----------

       A room's own id is its number on the connection spreadsheet — r001,
       r039 — which is exactly right for tracing a record back to its row and
       exactly wrong for a link someone pastes into Discord. The sheet offers
       its address in a copy box, so it is meant to travel, and "/wizard/r039"
       tells the person receiving it nothing at all.

       Names are not unique on this map (seven 1st Floor Corridors, three
       Grand Staircases), so a slug that collides takes the room's id on the
       end rather than silently pointing at whichever one was built first.
       Both forms resolve, and the id form always will: links made before
       this existed keep working, and so does anything an admin copied out of
       the editor.

       EXCEPT THAT THE ID IS NO LONGER r039 (30 Sept 2026). The public map
       is sent opaque ids now (publicRecordId in netlify/functions/wizard.js)
       so gaps in the numbering stop pointing at hidden rooms, and the id on
       the end of a shared name is that opaque one. A bare /wizard/r039 link
       names no room any more and gets the "no room by that name" line; a
       long-form "grand-staircase-r001" still lands, on the name alone, when
       the name has since become unique — see roomIdFromPath. */
    let slugToId = new Map();
    let idToSlug = new Map();

    function slugify(name) {
        // Accents folded first (30 Nov 2026), so "Café" is "cafe", not "caf".
        // No room has one yet, so no address already shared changes.
        return String(name || "")
            .toLowerCase()
            .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
            .replace(/['’]/g, "")
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-+|-+$/g, "");
    }

    /* A room on the map as it LOADED keeps the address it had then (30 Sept
       2026). Collisions used to be counted over every room on the page, so
       opening a secret whose room shares a name with a public one — a third
       Grand Staircase — renamed the public one to "grand-staircase-r001" as
       well. A link copied after that opened nothing for anybody who had not
       opened the same secret, and its suffix said there was a second room of
       that name somewhere. So the public rooms' addresses are counted among
       the public rooms alone and never move; a revealed room takes its id
       on the end if its name is taken by anything. `publicIds` is filled by
       the first build, which load() runs before any unlock can land. */
    let publicIds = null;

    function buildSlugs() {
        slugToId = new Map();
        idToSlug = new Map();
        const rooms = view.getRooms();
        if (!publicIds) publicIds = new Set(rooms.map(r => r.id));
        const publicCounts = new Map();
        const allCounts = new Map();
        for (const r of rooms) {
            const base = slugify(r.name) || r.id;
            allCounts.set(base, (allCounts.get(base) || 0) + 1);
            if (publicIds.has(r.id)) publicCounts.set(base, (publicCounts.get(base) || 0) + 1);
        }
        for (const r of rooms) {
            const base = slugify(r.name) || r.id;
            const shared = publicIds.has(r.id)
                ? publicCounts.get(base) > 1
                : publicCounts.has(base) || allCounts.get(base) > 1;
            const slug = shared ? `${base}-${r.id}` : base;
            idToSlug.set(r.id, slug);
            slugToId.set(slug, r.id);
        }
    }

    const addressFor = id => idToSlug.get(id) || id;

    // ---------- hovering ----------

    function showTooltip(room, el) {
        /* A room's full picture, when it has no thumb, as a copy 720 wide
           (30 Nov 2026, the /wizard scan): the card is 230 across, and
           hovering a room fetched and decoded its whole 1,450-wide photograph
           for it. 720 covers the card on a 3x screen. */
        const sized = src => (typeof src === "string" && src.charAt(0) === "/" && src.charAt(1) !== "/" && !src.startsWith("/.netlify/images"))
            ? `/.netlify/images?${new URLSearchParams({ url: src, w: "720", fm: "png" })}` : src;
        const thumb = room.thumb || sized(room.image);
        tooltipEl.innerHTML = `
            ${thumb ? `<img class="wiz-tip-thumb" src="${escapeHtml(thumb)}" alt="">` : ""}
            <p class="wiz-tip-name">${escapeHtml(view.roomName(room))}</p>
            ${room.note ? `<p class="wiz-tip-note">${escapeHtml(room.note)}</p>` : ""}
            ${room.floor ? `<p class="wiz-tip-floor">${escapeHtml(room.floor)}</p>` : ""}
            ${room.description ? `<p class="wiz-tip-desc">${escapeHtml(firstLine(room.description))}</p>` : ""}
            <p class="wiz-tip-more">${room.image || room.description ? "Click to open" : "Nothing recorded yet"}</p>
        `;
        tooltipEl.hidden = false;
        positionTooltip(el);
    }

    // The first sentence, for the hover. The whole description belongs in the
    // sheet; a tooltip that runs to a paragraph covers the map it is meant to
    // be explaining.
    function firstLine(text) {
        const trimmed = String(text).trim();
        const stop = trimmed.search(/[.!?](\s|$)/);
        const line = stop === -1 ? trimmed : trimmed.slice(0, stop + 1);
        return line.length > 140 ? line.slice(0, 137) + "…" : line;
    }

    /* Above the label, or below it when there is no room above. Measured
       against the stage rather than the window: the map moves inside its own
       frame, and a tooltip placed against the viewport walks off the top of
       that frame long before it reaches the top of the page. */
    function positionTooltip(el) {
        const stageBox = stage.getBoundingClientRect();
        const box = el.getBoundingClientRect();
        const tip = tooltipEl.getBoundingClientRect();
        const gap = 12;
        let left = box.left - stageBox.left + box.width / 2 - tip.width / 2;
        left = Math.max(8, Math.min(stageBox.width - tip.width - 8, left));
        let top = box.top - stageBox.top - tip.height - gap;
        const below = top < 8;
        if (below) top = box.bottom - stageBox.top + gap;
        tooltipEl.classList.toggle("is-below", below);
        tooltipEl.style.left = left + "px";
        tooltipEl.style.top = top + "px";
    }

    function hideTooltip() {
        tooltipEl.hidden = true;
    }

    // ---------- the room sheet ----------

    /* The Status line shows a word, not the stored value (28 Sept 2026). The
       record keeps the lowercase keys the admin inspector's STATUS_OPTIONS
       writes (js/admin-wizard.js) — "secret", "unnamed", "entrance" — and the
       sheet was printing them raw, which read as a database leaking through.
       The server does not police the field, so anything not listed here is
       still shown, just with its first letter raised. */
    const STATUS_LABELS = {
        entrance: "Entrance",
        unwalked: "Not walked yet",
        gone: "Gone",
        secret: "Secret",
        unnamed: "Unnamed"
    };
    function statusLabel(status) {
        const key = String(status).trim().toLowerCase();
        if (STATUS_LABELS[key]) return STATUS_LABELS[key];
        const s = String(status).trim();
        return s.charAt(0).toUpperCase() + s.slice(1);
    }

    // Who opened the sheet, and what it shows — see returnFocusFromSheet.
    let sheetOpener = null, sheetFromMap = false, sheetRoomId = null;

    function openRoom(id, { push = true, opener = null } = {}) {
        const room = roomById(id);
        // Hidden is hidden, whoever asks - see roomIdFromPath.
        if (!room || room.hidden) return;
        hideTooltip();
        // Read before the sheet is marked open below: whether it was ALREADY
        // open decides whether this room is a new place in the history or a
        // move within one. See the pushState at the end of this function.
        const alreadyOpen = modal.classList.contains("open");
        /* Where focus goes back to when the sheet shuts (2 Oct 2026). It
           used to go nowhere: closing left focus on <body>, so the next Tab
           started again from the site bar instead of from the room that had
           been opened. Remembered on the first open only — walking on
           through "Leads to" is still the same visit. See closeRoom. */
        if (!alreadyOpen) {
            // The room clicked, when the click said which: Safari does not
            // focus a clicked button, so activeElement was <body> there and
            // focus went back to the map, not the room (30 Nov 2026).
            const active = opener || document.activeElement;
            sheetOpener = active && active !== document.body ? active : null;
            sheetFromMap = !!(sheetOpener && sheetOpener.closest && sheetOpener.closest(".wiz-room"));
        }
        sheetRoomId = room.id;

        modalTitle.textContent = view.fullName(room);
        const picture = room.image || room.thumb;

        /* A room with neither a picture nor a description gets one honest
           line instead of two empty panels stacked on each other — most of
           the castle is in that state while the map is being drawn, and a
           dashed 160px box above "nothing has been written" said the same
           nothing twice. The placeholder still earns its place on a room
           that HAS something written and is only waiting on a photograph. */
        const bare = !picture && !room.description;

        modalImg.hidden = !picture;
        modalNoImg.hidden = !!picture || bare;
        if (picture) {
            /* Cleared first (30 Nov 2026): walking on through "Leads to" left
               the last room's picture under the new room's name until the new
               one decoded, which on a phone is seconds. A picture that fails
               is put away for the "no picture" line (onerror, below). */
            if (modalImg.getAttribute("src") !== picture) modalImg.removeAttribute("src");
            modalImg.src = picture;
            modalImg.alt = `${view.roomName(room)}, the room as it was`;
        } else {
            // Both, not just the src: an <img> with no src but a leftover
            // alt is drawn as a broken-image box carrying the PREVIOUS
            // room's caption, which is what the ninety-two picture-less
            // rooms were showing.
            modalImg.removeAttribute("src");
            modalImg.alt = "";
        }

        const meta = [];
        if (room.floor) meta.push(["Floor", room.floor]);
        if (room.status) meta.push(["Status", statusLabel(room.status)]);
        modalMeta.innerHTML = meta
            .map(([k, v]) => `<div class="wiz-meta-item"><span>${escapeHtml(k)}</span><strong>${escapeHtml(v)}</strong></div>`)
            .join("");
        modalMeta.hidden = !meta.length;

        modalDesc.textContent = room.description
            || (bare ? "Nothing recorded for this room yet: no picture, no notes."
                     : "Nothing has been written about this room yet.");
        modalDesc.classList.toggle("is-empty", !room.description);

        /* Where you can get to from here, as buttons rather than as prose.
           Both directions of every trail: a corridor that leads to the
           library is a corridor the library leads back to, and a map that
           only says so from one end is a map you cannot walk backwards.

           A trail with an unnamed end is a real trail — the drawing has
           several — so those are counted and mentioned rather than listed,
           since there is nothing to click. */
        const exits = [];
        let unnamed = 0;
        for (const path of view.getPaths()) {
            if (path.hidden) continue;
            const other = path.from === room.id ? path.to : path.to === room.id ? path.from : null;
            if (other === null) continue;
            /* A trail drawn as an arrow runs one way only, and this room may
               not be the end it runs from. Standing at the room the arrow
               points AT, the trail is not a way out — offering it as one
               would be a door that does not open. */
            const oneWayFrom = view.walkableFrom(path);
            if (oneWayFrom && oneWayFrom !== room.id) continue;
            if (!other) { unnamed++; continue; }
            const target = roomById(other);
            // A hidden room is off the map, so it is not somewhere this room
            // leads to either — naming it here would be a door to a place
            // that cannot be opened, and would give away the very thing
            // hiding it was meant to keep back.
            if (!target || target.hidden) continue;
            if (!exits.some(e => e.id === target.id)) exits.push({ ...target, via: path.exit, secret: path.secret });
        }
        for (const exit of room.exits || []) {
            const target = roomById(exit.to || exit);
            if (target && !target.hidden && !exits.some(e => e.id === target.id)) exits.push(target);
        }
        modalExits.innerHTML = exits.length || unnamed
            ? `<h3>Leads to</h3><div class="wiz-exit-row">${exits
                .map(e => `<button type="button" class="wiz-exit${e.secret ? " is-secret" : ""}" data-go="${escapeHtml(e.id)}"${e.via ? ` title="${escapeHtml(e.via)}"` : ""}>${escapeHtml(view.roomName(e))}${e.via ? `<span class="wiz-exit-via">${escapeHtml(e.via)}</span>` : ""}</button>`)
                .join("")}${unnamed ? `<span class="wiz-exit-unknown">${unnamed} trail${unnamed > 1 ? "s" : ""} nobody has followed yet</span>` : ""}</div>`
            : "";
        modalExits.hidden = !exits.length && !unnamed;

        modalLink.value = `${location.origin}/wizard/${addressFor(room.id)}`;

        modal.classList.add("open");
        modal.querySelector(".modal").focus();
        /* A room is a place you can link to, so opening one is a place in the
           history: Back closes the sheet rather than leaving the site.

           Walking on through "Leads to" REPLACES that entry instead of adding
           another. It used to add one per room, which made the close button
           unusable: closing calls history.back(), back landed on the room
           before, popstate saw a room in the path and dutifully reopened the
           sheet on it. Four rooms deep, closing took four presses and looked
           like the window refusing to shut.

           So the sheet is one entry however far you walk, and Back and the
           close button now mean the same thing — which is the thing people
           try. The address still changes with every room, so a link, a
           refresh and a share all still land on the room you are looking
           at. What is given up is stepping BACK through the rooms you walked,
           and that is the right trade: nobody was getting that far, because
           the way out was broken.

           Every entry also says whether THIS page pushed it (28 Sept 2026).
           A pasted /wizard/<room> link opens its sheet without pushing, so
           the landing entry is the browser's own and Back from it leaves the
           Atlas. Walking on from there used to stamp {room} onto that entry,
           and closing then took the room in the state as licence to call
           history.back() — which left the Atlas altogether in the same tab,
           or did nothing at all in a fresh one and left the sheet's address
           behind. A replace keeps whatever the entry already was: pushed if
           the page pushed it, not if it was the landing. */
        if (push) {
            const url = `/wizard/${addressFor(room.id)}${keepQuery()}`;
            const pushed = alreadyOpen ? !!(history.state && history.state.pushed) : true;
            const entry = { room: room.id, pushed };
            if (alreadyOpen) history.replaceState(entry, "", url);
            else history.pushState(entry, "", url);
        }
    }

    /* Closing steps back only over an entry this page pushed — that entry
       sits on top of the plain /wizard it came from, so Back lands on the
       map and popstate finds the sheet already shut. Anything else (the
       entry a pasted room link landed on) is rewritten to /wizard in place,
       since stepping back from it would leave the page. (28 Sept 2026) */
    /* Back to the room on the map: the one the sheet was showing last, when
       it was opened from the map, since walking through "Leads to" flew the
       map there and that is the room now in the middle of the frame. Looked
       up by id rather than kept as an element, because an unlock redraws
       every room while a sheet can be open. Otherwise whatever opened it,
       if it is still on the page, and failing both the map itself — never
       <body>. Without scrolling: the rooms sit inside a transformed canvas
       in an overflow:hidden stage, and a plain focus() scrolls that stage
       out from under the transform. */
    function returnFocusFromSheet() {
        // Not a room faded out at this zoom (aria-hidden, out of the Tab
        // order — see wizard-map.js): focus would sit on something unseen.
        const usable = el => el && el.isConnected && !el.disabled && el.getAttribute("aria-hidden") !== "true" ? el : null;
        const back = usable(sheetFromMap && sheetRoomId ? view.elementFor("room", sheetRoomId) : null)
            || usable(sheetOpener)
            || stage;
        sheetOpener = null;
        try { back.focus({ preventScroll: true }); } catch (e) { /* nothing to hand it to */ }
    }

    function closeRoom({ pop = true } = {}) {
        if (!modal.classList.contains("open")) return;
        modal.classList.remove("open");
        returnFocusFromSheet();
        if (!pop) return;
        if (history.state && history.state.pushed) history.back();
        else history.replaceState({}, "", "/wizard" + keepQuery());
    }

    modalClose.addEventListener("click", () => closeRoom());
    /* Only a press that STARTED on the backdrop closes it (30 Nov 2026):
       selecting text in the sheet and letting go past its edge is a click on
       the backdrop too, and shut the sheet on the reader. */
    modal.addEventListener("pointerdown", e => { pressOnBackdrop = e.target === modal; });
    modal.addEventListener("click", e => { if (e.target === modal && pressOnBackdrop) closeRoom(); pressOnBackdrop = false; });
    modalImg.addEventListener("error", () => {
        if (!modalImg.getAttribute("src")) return;
        modalImg.hidden = true;
        modalImg.removeAttribute("src");
        if (modalNoImg) modalNoImg.hidden = false;
    });
    modalExits.addEventListener("click", e => {
        const btn = e.target.closest("[data-go]");
        if (!btn) return;
        const target = roomById(btn.dataset.go);
        if (!target) return;
        // The reader is steering now: a passage's camera walk stops (it set
        // the view every frame and undid this on the next one).
        stopFollowing();
        // Move the map underneath before swapping the sheet, so closing it
        // leaves you looking at the room you just walked to.
        view.flyTo(target.x, target.y, zoomToShow(target, Math.max(view.getZoom(), 2.2)));
        openRoom(target.id);
    });

    modalLink.addEventListener("focus", () => modalLink.select());
    // Tab is kept inside the sheet by FocusTrap in js/site.js, which traps
    // every aria-modal window on the site (checked 31 Oct 2026 in Edge: Tab
    // and Shift+Tab cycle close, exits and link, and never leave it).

    window.addEventListener("popstate", () => {
        const id = roomIdFromPath();
        if (id) {
            // Flown to, as a link lands (30 Nov 2026): Forward onto a room
            // opened its sheet over wherever the map happened to be.
            const r = roomById(id);
            stopFollowing();
            if (r && Number.isFinite(r.x) && Number.isFinite(r.y)) view.flyTo(r.x, r.y, zoomToShow(r, Math.max(view.getZoom(), 2.2)));
            openRoom(id, { push: false });
        } else closeRoom({ pop: false });
    });

    document.addEventListener("keydown", e => {
        if (e.key !== "Escape") return;
        if (modal.classList.contains("open")) closeRoom();
        else if (resultsEl && !resultsEl.hidden) hideResults();
        // And the touch screens' secret sheet (5 Oct 2026, the bug scan):
        // a tablet with a keyboard could not put it away with Escape.
        else if (secretSheet && !secretSheet.hidden) setSheet(false);
    });

    function roomIdFromPath() {
        const m = /^\/wizard\/(.+?)\/?$/.exec(location.pathname);
        if (!m) return null;
        // A malformed escape (/wizard/%E0) throws a URIError, which used to
        // escape from here and leave the map never drawn. An address that
        // does not decode names no room.
        let raw;
        try { raw = decodeURIComponent(m[1]); } catch (e) { return null; }
        // Slug first, then the raw id — so /wizard/library and /wizard/r039
        // both open the Library, and neither form can be broken by renaming
        // the other.
        const lower = raw.toLowerCase();
        // Typed with spaces or capitals ("/wizard/Grand Staircase"), read as
        // the slug it spells (30 Nov 2026).
        const spelled = slugify(raw);
        /* Last, the long form — name and id — for a room whose own address
           is now the short one: a link copied while its name was shared
           (see buildSlugs) still opens it. Matched whole, never as a bare
           suffix, so it cannot land on the wrong room. */
        /* And an old long form — a name with a spreadsheet id on the end,
           "grand-staircase-r001" — from before the ids went opaque: the
           suffix names nothing now, so it is dropped and the name tried on
           its own. slugToId only holds a bare name that is unique, so this
           can only land on the one room of that name. */
        const legacy = /^(.+)-r\d{3,}$/.exec(lower);
        const id = slugToId.get(lower) || (roomById(raw) ? raw : null)
            || ((view.getRooms().find(r => `${slugify(r.name) || r.id}-${r.id}` === lower) || {}).id || null)
            || (legacy && slugToId.get(legacy[1])) || (spelled && slugToId.get(spelled)) || null;
        /* NOT A HIDDEN ONE. Rooms a secret is holding back never reach this
           page at all (see heldBack in netlify/functions/wizard.js), but a
           room an admin simply marked hidden does - with `hidden: true` on it
           - and slugs are built for every room, so /wizard/<its-name> used to
           open its sheet straight past the map that was keeping it back: the
           search box, the "Leads to" buttons and the drawing all refuse it,
           and the address bar did not. A room a code has opened arrives with
           `hidden` cleared, so a found room still links like any other.

           Nobody else needs to see one from here: the admin's editor is its
           own page with its own revealHidden, and never routes through this. */
        const room = id && roomById(id);
        return room && !room.hidden ? id : null;
    }

    // ---------- searching ----------

    function hideResults() {
        if (!resultsEl) return;
        resultsEl.hidden = true;
        resultsEl.innerHTML = "";
        if (searchInput) searchInput.setAttribute("aria-expanded", "false");
    }

    // The search's spoken count, through the zoom's own polite status line.
    let resultsSayTimer = 0;
    function sayResults(text) {
        const out = document.getElementById("wiz-zoom-said");
        if (!out) return;
        clearTimeout(resultsSayTimer);
        resultsSayTimer = setTimeout(() => { out.textContent = text; }, 600);
    }

    if (searchInput) {
        searchInput.addEventListener("input", () => {
            const query = searchInput.value.trim().toLowerCase();
            if (query.length < 2) return hideResults();
            /* Matched on the name as shown (30 Nov 2026): the raw name has
               the sheet's "(2)" on it, and a room with none matched the word
               "undefined". */
            const hits = view.getRooms()
                .filter(r => !r.hidden)
                .filter(r => `${view.roomName(r)} ${r.note || ""} ${r.floor || ""}`.toLowerCase().includes(query))
                .slice(0, 8);
            resultsEl.innerHTML = hits.length
                ? hits.map(r => `<button type="button" class="wiz-result" data-go="${escapeHtml(r.id)}">
                        <span class="wiz-result-name">${escapeHtml(view.roomName(r))}</span>
                        ${r.note || r.floor ? `<span class="wiz-result-note">${escapeHtml(r.note || r.floor)}</span>` : ""}
                    </button>`).join("")
                : `<p class="wiz-result-empty">Nothing on the map by that name.</p>`;
            resultsEl.hidden = false;
            searchInput.setAttribute("aria-expanded", "true");
            // Said once it settles, for a screen reader (30 Nov 2026).
            sayResults(hits.length ? `${hits.length} room${hits.length === 1 ? "" : "s"} found` : "Nothing on the map by that name");
        });
        /* Enter opens the first result, the down arrow walks into the list
           and up and down move through it (30 Nov 2026, the /wizard scan). */
        searchInput.setAttribute("aria-controls", "wiz-results");
        searchInput.setAttribute("aria-expanded", "false");
        searchInput.addEventListener("keydown", e => {
            if (resultsEl.hidden) return;
            const first = resultsEl.querySelector(".wiz-result");
            if (e.key === "Enter" && first) { e.preventDefault(); first.click(); }
            else if (e.key === "ArrowDown" && first) { e.preventDefault(); first.focus(); }
        });
        resultsEl.addEventListener("keydown", e => {
            const items = [...resultsEl.querySelectorAll(".wiz-result")];
            const at = items.indexOf(document.activeElement);
            if (at < 0) return;
            if (e.key === "ArrowDown" && at < items.length - 1) { e.preventDefault(); items[at + 1].focus(); }
            else if (e.key === "ArrowUp") { e.preventDefault(); (at > 0 ? items[at - 1] : searchInput).focus(); }
        });
        resultsEl.addEventListener("click", e => {
            const btn = e.target.closest("[data-go]");
            if (!btn) return;
            const room = roomById(btn.dataset.go);
            if (!room) return;
            hideResults();
            searchInput.value = "";
            stopFollowing();
            view.flyTo(room.x, room.y, zoomToShow(room, Math.max(view.getZoom(), 2.5)));
            const el = view.elementFor("room", room.id);
            if (el) {
                el.classList.add("is-found");
                setTimeout(() => el.classList.remove("is-found"), 1600);
                /* Focus goes to the room that was found (2 Oct 2026). The
                   result button that had it has just been removed, which
                   dropped focus on <body> and left a keyboard user to Tab
                   through every room on the map to reach this one. Without
                   scrolling, for the reason in returnFocusFromSheet. */
                el.focus({ preventScroll: true });
            }
        });
        document.addEventListener("click", e => {
            if (!e.target.closest(".wiz-search")) hideResults();
        });
    }

    /* ---------- how tall the frame is, on a screen this size ----------

       Only on a phone, and only because the alternative was a guess that was
       wrong by the height of the zoom buttons.

       The narrow rule in css/wizard.css used to size the stage at
       `100dvh - 190px`, where 190px stood for everything above it — the site
       bar, the crest, the title, the search box, the secrets tally. On a
       320px screen that stack is 262px tall, so the frame was given 72px
       more than there was, and its bottom edge — where the zoom controls
       live — sat below the fold. On this page that is worse than it sounds:
       the stage carries `touch-action: none` so that a swipe pans the map,
       which means the map is not a surface you can scroll the page from, and
       the buttons hanging off the bottom of it could not be reached at all.

       There is no honest CSS for "whatever is left", so this measures it:
       where the stage starts, against the viewport that is actually there.
       Setting the height cannot move the top — everything above the stage is
       laid out before it — so there is no loop here, just one read.

       The floor is what a map is still worth looking at in, and it is low:
       a landscape phone has barely 200px to give and a short frame beats a
       frame with its controls off the screen. The desktop rule never reads
       this property, so nothing above 720px is touched by it.

       Run on resize and on orientationchange without debouncing, because the
       map's own resize handler (js/wizard-map.js) re-centres on a timer and
       must find the new height already in place when it does.

       And run whenever the header above CHANGES height, which it does several
       times on the way to being settled and not in an order worth relying on:
       the webfonts land and the title block grows, the map record arrives and
       replaces the intro line and may add a credit under it, the secrets
       tally is revealed once the map says it has any, and any of those can
       take the search row from one line to two. Calling this after each of
       them in turn is a list that the next addition will be left off — a
       ResizeObserver on the header simply notices. It watches the two blocks
       above the stage and nothing below it, so setting the height it
       computes cannot feed back into what it is watching. */
    // 160 (30 Nov 2026): at 220 a landscape phone's frame still ran past a
    // 320-343px screen, taking the zoom buttons with it.
    const STAGE_FLOOR = 160;

    function fitStageToScreen() {
        const top = stage.getBoundingClientRect().top + window.scrollY;
        /* The stage's own bottom margin, read rather than assumed: it is 8px
           on a phone and 16px everywhere else, and a number written here
           would be wrong on one of them the first time either changes. */
        const gap = parseFloat(getComputedStyle(stage).marginBottom) || 0;
        const room = Math.round(window.innerHeight - top - gap);
        stage.style.setProperty("--wiz-stage-h", Math.max(STAGE_FLOOR, room) + "px");
    }

    fitStageToScreen();
    // resize alone (30 Nov 2026): on iOS orientationchange fires before the
    // height has changed, so it measured the old one and resize redid it.
    window.addEventListener("resize", fitStageToScreen);
    if (window.ResizeObserver) {
        const watch = new ResizeObserver(fitStageToScreen);
        document.querySelectorAll(".wiz-head, .site-header").forEach(el => watch.observe(el));
    }

    /* ---------- where the map opens, on a frame this size ----------

       Zoom on this map is a multiple of "fitted to the frame", not a size.
       That is the right way round for panning and for the +/- buttons, and
       it is exactly wrong for an opening view: the same 190% that an admin
       set while looking at a 1238px-wide frame is, in a 359px one, the same
       fraction of a frame three and a half times smaller — so every room
       name comes out three and a half times smaller with it. Measured on a
       375px phone, sixty-eight of the seventy legible labels were under
       twelve pixels tall and the smallest was three. The map was not broken;
       it had simply been opened at a size nobody could read.

       So the stored zoom is treated as what it is — a decision about how big
       the drawing should LOOK, taken at a particular frame size — and
       re-expressed for the frame actually in front of the reader. Both
       scales are worked out the same way the engine works out its own fit,
       which is why FIT_MARGIN does not appear: it is a constant factor in
       both halves and cancels.

       A phone therefore opens further in, seeing less of the castle at a
       size worth seeing, which is the trade a small screen always makes.
       Capped at the map's own maxZoom, and never applied to a frame already
       as big as the reference — a desktop is unaffected, to the pixel. */
    const REFERENCE_STAGE_W = 1240;
    const REFERENCE_STAGE_H = 700;

    function openingZoom(map) {
        const want = map.startZoom;
        if (!want) return want;
        const box = stage.getBoundingClientRect();
        if (!box.width || !box.height) return want;
        const w = map.width || 2000;
        const h = map.height || 1125;
        const refScale = Math.min(REFERENCE_STAGE_W / w, REFERENCE_STAGE_H / h);
        const nowScale = Math.min(box.width / w, box.height / h);
        if (!nowScale || nowScale >= refScale) return want;
        return Math.min(map.maxZoom || 6, want * (refScale / nowScale));
    }

    // ---------- controls ----------

    const zoomInBtn = document.getElementById("wiz-zoom-in");
    const zoomOutBtn = document.getElementById("wiz-zoom-out");
    /* What the three buttons say once the view has settled (2 Oct 2026).
       The readout itself stopped being a live region, since it changes on
       every frame of every movement; this speaks once, after the last press
       of a run, with the number the view landed on. */
    const zoomSaid = document.getElementById("wiz-zoom-said");
    let zoomSayTimer = 0;
    function sayZoomSoon() {
        if (!zoomSaid) return;
        clearTimeout(zoomSayTimer);
        zoomSayTimer = setTimeout(() => {
            const z = view.getTargetZoom ? view.getTargetZoom() : view.getZoom();
            zoomSaid.textContent = `Zoom ${Math.round(z * 100)}%`;
        }, 450);
    }
    // Each stops a passage's camera walk first, which would undo them.
    zoomInBtn.addEventListener("click", () => { stopFollowing(); view.zoomBy(1.5); sayZoomSoon(); });
    zoomOutBtn.addEventListener("click", () => { stopFollowing(); view.zoomBy(1 / 1.5); sayZoomSoon(); });

    /* Back to where the map opens, not out to its full extent.

       This button used to drop straight to 100%, which fits all ninety-three
       rooms in the frame and renders every one of their names too small to
       read — a diagram of a castle rather than a map of one. The rooms are
       spread across 93% of the map's width, so there is no clever framing
       that makes the whole thing legible at once; the whole thing simply
       does not fit at a readable size.

       So it returns to the considered view instead: the point and zoom an
       admin set as where the map should open, which is a real decision
       somebody made rather than an arithmetic result. fitContent is the
       fallback for a map with no start view configured. */
    document.getElementById("wiz-zoom-reset").addEventListener("click", () => {
        stopFollowing();
        const map = view.getMap();
        if (map && map.startZoom) {
            // The same re-expressed zoom the map opened at, so "back to the
            // opening view" returns to the view that was actually opened
            // rather than to a smaller one the reader has never seen.
            view.flyTo(map.startX == null ? 50 : map.startX,
                map.startY == null ? 50 : map.startY, openingZoom(map));
        } else {
            view.fitContent();
        }
        sayZoomSoon();
    });

    /* ---------- secret passages ----------

       Some of this map is not in the map. A "reveal" is a set of rooms and
       trails that the API leaves out of the public payload entirely, plus
       the word that fetches them — see netlify/functions/wizard.js, where
       the subtraction happens. Nothing here can therefore leak a passage by
       being read carelessly: the records genuinely are not on the page until
       the endpoint has been given the code.

       Two ways in, because they suit different people. There is a control in
       the header with a box in it, which is the one somebody finds by
       looking; and you can simply start typing at the map, which is the one
       that feels like the thing it is pretending to be. Both end up in
       tryCodes below. */
    const secretsEl = document.getElementById("wiz-secrets");
    const secretTally = document.getElementById("wiz-secret-tally");
    const secretCount = document.getElementById("wiz-secret-count");
    const revealEl = document.getElementById("wiz-reveal");
    const revealName = document.getElementById("wiz-reveal-name");
    const revealMsg = document.getElementById("wiz-reveal-msg");
    const whisperEl = document.getElementById("wiz-whisper");

    /* What the map admits exists: one entry per enabled secret, carrying its
       id and whatever hint was written for it. Never a name and never a
       code. */
    let secrets = [];
    const foundIds = new Set();

    /* ---------- remembering what has been found ----------

       OFF. A passage opens for as long as the page is open and is shut again
       by a reload — every visit starts with the code untyped.

       The machinery is left here rather than deleted because this is a
       decision that may well be taken the other way later, and it is one
       word either way. Turn REMEMBER_SECRETS on and found passages survive a
       reload again; nothing else has to change.

       What it does when it is on: keeps the codes, not the answers. On the
       next load they are replayed against the endpoint, which hands back the
       rooms exactly as it would for somebody typing them — so a secret that
       has since been switched off, or had its code changed, simply stops
       opening. Nothing about the passage is cached where it could go stale
       or be read out of storage by someone who never solved it.

       localStorage rather than a cookie or an account: there is no sign-in on
       this page and there should not need to be one to look at a map. The
       consequence is that discoveries are per-browser, which is the right
       trade — this is a puzzle, not a save file, and somebody who clears
       their history has lost nothing they cannot type again.

       Wrapped in try/catch throughout: localStorage throws outright in some
       privacy modes. */
    const REMEMBER_SECRETS = false;
    const KEEP_KEY = "mazerats_wizard_secrets";

    function keptCodes() {
        if (!REMEMBER_SECRETS) return [];
        try {
            const raw = JSON.parse(localStorage.getItem(KEEP_KEY) || "[]");
            return Array.isArray(raw) ? raw.filter(c => typeof c === "string").slice(0, 40) : [];
        } catch (e) { return []; }
    }

    function keepCode(code) {
        if (!REMEMBER_SECRETS || !code) return;
        try {
            const all = new Set(keptCodes());
            all.add(code);
            localStorage.setItem(KEEP_KEY, JSON.stringify([...all].slice(0, 40)));
        } catch (e) { /* nothing worth breaking the page over */ }
    }

    /* Anything an earlier visit left behind, thrown away.

       While this was on, a reader's codes were written to their browser and
       are still sitting there. Not reading them would be enough to make
       reloads forget — but leaving them is a promise this page is no longer
       keeping, and turning the feature back on months from now would silently
       reopen passages somebody solved in a different week. Cleared on the
       first load after the switch went off, and a no-op every load after
       that. */
    if (!REMEMBER_SECRETS) {
        try { localStorage.removeItem(KEEP_KEY); } catch (e) { /* private mode */ }
    }

    function drawSecretCount() {
        if (!secretsEl || !secrets.length) return;
        secretsEl.hidden = false;
        /* A count of what has been found, not a score out of the total.
           "2 of 7" reads as a task with five jobs left on it; "2 secret
           passages found" reads as something you have done. */
        const n = foundIds.size;
        secretCount.textContent = n === 0
            ? "No secret passages found"
            : `${n} secret passage${n === 1 ? "" : "s"} found`;
        secretsEl.classList.toggle("is-complete", n === secrets.length);

        /* The clues, and the one line saying what to do with them, both in
           the tooltip rather than on the page.

           There is nowhere else for them now that there is no drawer, and on
           reflection that is where they belong anyway. A clue printed under
           the map is an instruction everybody reads whether they wanted the
           puzzle or not; a clue you find by wondering what the tally means
           and hovering over it is a clue somebody went looking for. Solved
           ones are marked rather than dropped, so it stays a record of the
           whole puzzle instead of a shrinking to-do list.

           title rather than a rendered panel also means it costs no layout
           and cannot be styled into looking like a button. */
        const lines = secrets
            .filter(s => s.hint)
            // A dot for one still to find, not a dash (31 Oct 2026: no em dashes where visitors read).
            .map(s => (foundIds.has(s.id) ? "✓ " : "• ") + s.hint);
        if (secretTally) {
            secretTally.title = lines.length
                ? lines.join("\n") + "\n\nSome words are best simply spoken aloud."
                : "Some words are best simply spoken aloud.";
            /* On a touch screen the tally IS a button — it opens the sheet
               below (wireTouchSecrets) — so it says so to VoiceOver and
               TalkBack, which announced it as plain text (2 Oct 2026). Only
               there: to a mouse it opens nothing, and must not claim to. */
            if (coarse()) {
                secretTally.setAttribute("role", "button");
                secretTally.tabIndex = 0;
                secretTally.setAttribute("aria-controls", "wiz-secret-sheet");
                secretTally.setAttribute("aria-expanded", secretSheet && !secretSheet.hidden ? "true" : "false");
            } else {
                secretTally.removeAttribute("role");
                secretTally.removeAttribute("tabindex");
                secretTally.removeAttribute("aria-controls");
                secretTally.removeAttribute("aria-expanded");
            }
        }

        /* The same clues again, for the touch sheet (wireTouchSecrets) - a
           title attribute is invisible to a finger. Written as text nodes:
           a hint is typed by an admin, and this is the page's public face. */
        if (secretClues) {
            secretClues.textContent = "";
            for (const s of secrets) {
                if (!s.hint) continue;
                const li = document.createElement("li");
                const done = foundIds.has(s.id);
                li.className = done ? "is-found" : "";
                li.textContent = (done ? "✓ " : "• ") + s.hint;
                secretClues.appendChild(li);
            }
        }
    }

    /* ---------- speaking a word without a keyboard ----------

       The design above is "type at the map", and a phone has nothing to type
       with: the on-screen keyboard only comes up for a text field, and there
       is deliberately no text field. Nor can a finger hover for the title the
       clues live in. So on a touch screen the puzzle was not hard - it was
       not there.

       On a COARSE pointer only, then, tapping the tally opens a small sheet
       under it: the clues, and one line to speak into, which goes to the same
       tryCodes as the keyboard does - same endpoint, same reveal, same
       one-request-at-a-time. A mouse never gets it, so the desktop page keeps
       its "no box" design exactly. Asked at tap time rather than once at
       load, so a tablet with a keyboard attached answers for whatever is
       doing the pressing. */
    const secretSheet = document.getElementById("wiz-secret-sheet");
    const secretClues = document.getElementById("wiz-secret-clues");
    const secretForm = document.getElementById("wiz-secret-form");
    const secretInput = document.getElementById("wiz-secret-input");

    const coarse = () => !!(window.matchMedia && window.matchMedia("(pointer: coarse)").matches);
    /* The tally's role is set when it is drawn, so a device that changes
       pointer (a tablet's keyboard cover attached) redraws it (30 Nov 2026).
       addListener for Safari before 14. */
    try {
        const mq = window.matchMedia("(pointer: coarse)");
        const redo = () => drawSecretCount();
        if (mq.addEventListener) mq.addEventListener("change", redo); else if (mq.addListener) mq.addListener(redo);
    } catch (e) { /* no matchMedia: the role stays as drawn */ }

    function setSheet(open) {
        if (!secretSheet || !secretsEl) return;
        secretSheet.hidden = !open;
        secretsEl.classList.toggle("is-open", open);
        if (secretTally && secretTally.hasAttribute("aria-expanded")) {
            secretTally.setAttribute("aria-expanded", open ? "true" : "false");
        }
        /* The field is NOT focused on open: on a phone that throws the
           keyboard up over the map before the reader has read a clue. They
           tap the line when they have a word for it. */
    }

    function wireTouchSecrets() {
        if (!secretTally || !secretSheet || !secretForm || !secretInput) return;
        secretTally.addEventListener("click", () => {
            if (!coarse() || !secrets.length) return;
            setSheet(secretSheet.hidden);
        });
        // A role="button" answers Enter and Space as well as a tap — a
        // tablet with a keyboard attached is still a coarse pointer.
        secretTally.addEventListener("keydown", e => {
            if (secretTally.getAttribute("role") !== "button") return;
            if (e.key !== "Enter" && e.key !== " ") return;
            e.preventDefault();
            secretTally.click();
        });
        secretForm.addEventListener("submit", async e => {
            e.preventDefault();
            const guess = secretInput.value.trim();
            if (guess.length < 3) return;
            const answer = await tryCodes(guess);
            if (answer.fresh && answer.fresh.length) {
                secretInput.value = "";
                secretInput.blur();       // the keyboard down, so the reveal is seen
                setSheet(false);
            } else if (sayTrouble(answer)) {
                // Rate-limited or unreachable: said in words, not shaken,
                // because the word may well have been right. See sayTrouble.
            } else if (!answer.superseded) {
                /* A miss says nothing - that is the design - but the field
                   is left holding the word so a typo can be mended rather
                   than retyped. The small shake is the only reply. */
                secretForm.classList.remove("is-miss");
                void secretForm.offsetWidth;
                secretForm.classList.add("is-miss");
            }
        });
        // Tapping anywhere else puts it away, like the search results.
        document.addEventListener("click", e => {
            if (!secretSheet.hidden && !e.target.closest(".wiz-secrets")) setSheet(false);
        });
    }

    wireTouchSecrets();

    /* ---------- the flight ----------

       Where a reveal ends up. The travelling itself is followReveal's job —
       the camera walks the passage's own footprints — and this is only the
       destination, used when there is no walk to follow and as the framing
       the follow has to be able to show.

       (It was once a single move: pull back, hold, then ease onto the
       passage. That reads well for a place you are being shown and badly for
       a route you are meant to travel, which is what the footprints made it
       into. The rate survives for the no-walk case.)

       Skipped entirely for a reader who has asked for reduced motion: they
       get the destination, set rather than travelled to. */
    const REVEAL_RATE = 0.022;   // against GLIDE_RATE's 0.24 — about a tenth

    function calmly() {
        return window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    }

    /* Where to fly. The admin may pin a point and a zoom to the secret; when
       they have not — which is the common case, and the one the editor
       defaults to — the revealed rooms are framed instead, which is very
       nearly always what pinning it by hand would have produced anyway. */
    /* Close enough to actually SEE what was just revealed.

       Anything on this map can carry a zoom band — "do not draw this until
       the map is at 1.6" — and a passage whose rooms carry one is a passage
       that opens into thin air if the view is not that far in. It happened:
       the Room of Requirement passage had a band of 1.6 on its room and both
       its trails, the secret pinned the flight at 1.65, and what arrived was
       a room name at a third of its opacity while the reader sat at the
       opening view watching nothing appear.

       So the flight has a floor: whatever the revealed records need in order
       to be drawn at full strength. FADE in js/wizard-map.js gives full
       opacity at from × 1.1; a little over that, so it lands clear of the
       fade rather than at the end of it.

       This overrides a pinned zoom as well as an automatic one, which is a
       liberty worth taking — a pinned view that cannot show the thing it is
       pinned to is not a decision anybody meant to make. */
    function revealZoomFloor(found) {
        let floor = 0;
        for (const record of (found.rooms || []).concat(found.paths || [])) {
            if (record && record.fromZoom != null) {
                floor = Math.max(floor, Number(record.fromZoom) * 1.15);
            }
        }
        return floor;
    }

    function revealTarget(found) {
        const { secret, rooms } = found;
        const map = view.getMap() || {};
        const floor = revealZoomFloor(found);
        const withFloor = z => Math.min(map.maxZoom || 6, Math.max(z, floor));
        if (secret.focusX != null && secret.focusY != null) {
            return { x: secret.focusX, y: secret.focusY, zoom: withFloor(secret.focusZoom || 3) };
        }
        const placed = (rooms || []).filter(r => r.x != null && r.y != null);
        if (!placed.length) return null;
        const xs = placed.map(r => r.x), ys = placed.map(r => r.y);
        const x0 = Math.min(...xs), x1 = Math.max(...xs);
        const y0 = Math.min(...ys), y1 = Math.max(...ys);
        /* A zoom that fits the spread of them with room around it. A single
           room has no spread at all, hence the floor — without it the
           arithmetic asks for infinite magnification of one point. */
        const spread = Math.max(x1 - x0, y1 - y0, 3);
        const want = 62 / spread;
        return {
            x: (x0 + x1) / 2,
            y: (y0 + y1) / 2,
            zoom: withFloor(Math.max(map.minZoom || 1, Math.min(map.maxZoom || 6, want)))
        };
    }

    /* ---------- walking the camera along the passage ----------

       The map no longer flies to the passage and waits for it; it walks it.
       As each handful of footprints lands the view is retargeted to where
       they landed, so the reader travels the route at the pace it is being
       laid, arriving at the room it leads to rather than being shown it.

       It is close in — FOLLOW_ZOOM — because that is the whole point of
       following: from far enough out to see the whole passage there is
       nothing to follow, and the footprints are too small to read as
       footprints.

       WHERE IT STOPS is the landing room. Everything the secret reveals
       after that still draws, and the map stays where it is and lets it
       arrive — a camera that chased the last footprint would leave the room
       the passage is FOR somewhere off the edge of the frame, which is
       precisely backwards.

       Each step is a flyTo rather than a path animation, and that works
       because glideTo retargets a glide already in flight rather than
       restarting it: the view is always easing towards the newest footprint,
       so a string of small retargets two hundred milliseconds apart reads as
       one continuous movement. */
    const FOLLOW_ZOOM = 4.5;
    /* How hard the camera is pulled towards where it should be, per 60Hz
       frame. This is a SMOOTHING factor, not a speed: the thing it chases is
       already moving at the right pace, and this only decides how loosely it
       hangs behind. Low enough to round off every corner the trail turns,
       high enough that it is never left trailing the walk. */
    const FOLLOW_EASE = 0.045;
    const FOLLOW_ZOOM_EASE = 0.03;

    // The secret's own following distance, or the default. Held inside the
    // map's own limit, and never further out than what the revealed records
    // need in order to be drawn at all — see revealZoomFloor.
    const followZoomOf = (found, target) => {
        const map = view.getMap() || {};
        const asked = found && found.secret && found.secret.followZoom;
        const want = asked > 0 ? asked : FOLLOW_ZOOM;
        return Math.min(map.maxZoom || 6,
            Math.max(want, target ? target.zoom : 0, revealZoomFloor(found)));
    };

    let followFrame = 0;

    function stopFollowing() {
        if (followFrame) cancelAnimationFrame(followFrame);
        followFrame = 0;
    }

    /* Where along the route the walk has got to at time t.

       The route is a list of places with the time each is reached, and this
       reads BETWEEN them. That is the whole fix for the camera nudging itself
       along: pointing it at each footprint in turn gave it a target that
       stood still for 280ms and then teleported, so it eased in, arrived,
       stopped, and eased off again — a lurch per footfall. Interpolating
       gives it a target that is always moving, and something following a
       thing that moves smoothly moves smoothly. */
    function routePlace(route, t) {
        if (t <= route[0].at) return route[0];
        const last = route[route.length - 1];
        if (t >= last.at) return last;
        for (let i = 1; i < route.length; i++) {
            if (t > route[i].at) continue;
            const a = route[i - 1], b = route[i];
            const span = (b.at - a.at) || 1;
            const f = (t - a.at) / span;
            return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
        }
        return last;
    }

    /* The reader's hand always wins.

       A following camera that carried on through somebody trying to drag the
       map would be unusable — every pull would be yanked back two hundred
       milliseconds later, and there would be no way to tell it to stop short
       of waiting the whole passage out. So the first touch of the map ends
       the follow for good, and whatever is left of the passage draws itself
       wherever the reader has chosen to be looking.

       Passive, and on the stage rather than the document: this only wants to
       know that a gesture started, never to interfere with one. */
    if (stage) {
        for (const kind of ["pointerdown", "wheel"]) {
            stage.addEventListener(kind, stopFollowing, { passive: true });
        }
        /* And the keys that move the map (30 Sept 2026) — the arrows and
           +/-, handled by js/wizard-map.js. The follow sets the view every
           frame, so a key press was undone on the next one and the keyboard
           could not get out of a reveal at all. Letters are left alone: a
           second word typed during a reveal is not the reader steering. */
        stage.addEventListener("keydown", e => {
            if (/^Arrow/.test(e.key) || (typeof e.key === "string" && e.key.length === 1 && "+=-_".includes(e.key))) stopFollowing();
        });
    }

    function followReveal(found, walk, target) {
        stopFollowing();
        if (!target) return;
        if (calmly() || !walk.length) {
            // No journey, just the destination.
            if (calmly()) view.flyTo(target.x, target.y, target.zoom, { smooth: false });
            else view.flyTo(target.x, target.y, target.zoom, { rate: REVEAL_RATE });
            return;
        }

        const zoom = followZoomOf(found, target);

        /* Where the following stops. The landing room if one is set and it is
           actually on the route; otherwise the last room the passage draws,
           which is the sensible reading of an unset one. */
        const landingId = (found.secret && found.secret.landing) || null;
        let stop = -1;
        if (landingId) stop = walk.findIndex(step => step.roomId === landingId);
        if (stop === -1) {
            for (let i = walk.length - 1; i >= 0; i--) {
                if (walk[i].roomId) { stop = i; break; }
            }
        }
        if (stop === -1) stop = walk.length - 1;

        /* Driven frame by frame rather than by a timer per footprint.

           The camera keeps its own position and eases towards where the walk
           has reached, every frame, and the view is SET rather than glided —
           the easing is here, so handing it to the engine's glide as well
           would be two smoothings fighting over the same movement.

           The zoom eases on its own track and more slowly still, so the
           approach is one unbroken movement in and along rather than a zoom
           followed by a pan. */
        const route = walk.slice(0, stop + 1);
        const endAt = route[route.length - 1].at;
        const start = performance.now();
        /* The camera starts where the reader is ALREADY looking, not at the
           head of the trail. Starting it at the trail meant the first frame
           set the view there outright — a 950px cut before the walk had laid
           a single print. Beginning from here, the same easing that follows
           the passage also carries the reader to the start of it, and the
           whole reveal is one movement from wherever they were. */
        const box = stage.getBoundingClientRect();
        const here = view.screenToPct
            ? view.screenToPct(box.left + box.width / 2, box.top + box.height / 2)
            : { x: route[0].x, y: route[0].y };
        let cam = { x: here.x, y: here.y };
        let camZoom = view.getZoom ? view.getZoom() : zoom;
        let lastFrame = start;

        const step = now => {
            const dt = Math.min(64, now - lastFrame) || 16.7;
            lastFrame = now;
            const want = routePlace(route, now - start);
            // Framerate-independent easing, the same shape the engine's own
            // glide uses: the fraction closed depends on time elapsed, not on
            // how many frames the machine managed.
            const k = 1 - Math.pow(1 - FOLLOW_EASE, dt / 16.7);
            const kz = 1 - Math.pow(1 - FOLLOW_ZOOM_EASE, dt / 16.7);
            cam.x += (want.x - cam.x) * k;
            cam.y += (want.y - cam.y) * k;
            camZoom += (zoom - camZoom) * kz;
            view.flyTo(cam.x, cam.y, camZoom, { smooth: false });

            /* Runs past the last footprint, because the camera is deliberately
               behind the walk and still has the last of the distance to close.
               It stops when it has arrived rather than when the walk did. */
            const arrived = Math.hypot(want.x - cam.x, want.y - cam.y) < 0.05
                && Math.abs(zoom - camZoom) < zoom * 0.002;
            if (now - start > endAt && arrived) {
                followFrame = 0;
                return;
            }
            followFrame = requestAnimationFrame(step);
        };
        followFrame = requestAnimationFrame(step);
    }

    /* ---------- the announcement ----------

       It stays up until the reader leaves the passage it is describing,
       rather than for a fixed few seconds.

       A timer was the wrong instrument. The card names a passage that has
       just been revealed and says what opened it — which is worth reading
       twice, and is being read while the eye is also taking in three new
       rooms and the trails between them. Four seconds is either too long for
       somebody who has already moved on or far too short for somebody still
       looking, and there is no number that is right for both. So it is
       dismissed by the one thing that actually says the reader is done with
       it: they have gone somewhere else.

       "Gone somewhere else" means none of the revealed rooms is on screen any
       more. Panning away does it, and so does zooming in past them. Staying
       put does not, however long you stay.

       `seen` is the guard that makes this safe. The card is only ever taken
       away once the passage has actually been in frame — without it, a reveal
       whose rooms happened to be off screen at the moment the card appeared
       would dismiss itself on the very next frame, which is the one failure
       mode of driving a dismissal from position rather than from time. */
    let revealTimer = 0;
    let watching = null;

    function announce(secret, rooms) {
        if (!revealEl) return;
        clearTimeout(revealTimer);
        revealEl.classList.remove("is-going");
        revealName.textContent = secret.name || "A passage opens";
        revealMsg.textContent = secret.message || "";
        revealEl.hidden = false;

        const ids = (rooms || []).map(r => r.id).filter(id => view.elementFor("room", id));
        if (ids.length) {
            watching = { ids, seen: false, best: null, bestZoom: 0 };
            /* A backstop for the case the `seen` guard creates: if the
               passage is never once in frame, "they have left it" can never
               become true and the card would sit there for good. Cancelled
               the moment it IS in frame, so a reader who is looking at what
               it describes is never interrupted by it. */
            revealTimer = setTimeout(() => {
                if (watching && !watching.seen) dismissReveal();
            }, 15000);
            return;
        }
        /* Nothing on the map to watch — a secret that reveals only trails,
           or whose rooms have no position yet. Back to a timer, because a
           card with no dismissal at all would simply sit there. */
        watching = null;
        revealTimer = setTimeout(dismissReveal, 6000);
    }

    function dismissReveal() {
        if (!revealEl || revealEl.hidden) return;
        watching = null;
        clearTimeout(revealTimer);
        revealEl.classList.add("is-going");
        // Matches the transition in .wiz-reveal.is-going — long enough for the
        // fade to finish, short enough that it is out of the way by the time
        // the reader has finished the drag that dismissed it.
        revealTimer = setTimeout(() => {
            revealEl.hidden = true;
            revealEl.classList.remove("is-going");
        }, 280);
    }

    /* Whether any of the watched rooms is still in the frame. Measured off
       the elements themselves rather than recomputed from zoom and pan: the
       engine has already done that arithmetic to place them, and asking the
       browser where they ended up cannot disagree with where they were
       drawn.

       The margin means a name half off the edge does not count as being
       there — by the time it is clipped to a few pixels the reader has
       plainly moved on. */
    /* Worked out from the view, not measured (30 Nov 2026, the /wizard scan):
       this runs on every frame the card is up, straight after the map has
       written its transform, and each getBoundingClientRect here forced a
       layout, three or more a frame. Each room is taken at its own point,
       less the margin, which is what "its name is in the frame" amounts to. */
    function revealPoints() {
        const out = [];
        for (const id of watching.ids) {
            const room = roomById(id);
            if (!room || !Number.isFinite(room.x) || !Number.isFinite(room.y)) continue;
            out.push(view.pctToStage(room.x, room.y));
        }
        return out;
    }

    function revealInView() {
        const { w, h } = view.stageSize();
        const margin = 28;
        return revealPoints().some(p => p.x > margin && p.x < w - margin && p.y > margin && p.y < h - margin);
    }

    /* How far off centre the passage is sitting, as a fraction of the frame.

       This one number is what the dismissal is built on, and it is chosen
       because of a property nothing else here has: THE REVEAL'S OWN FLIGHT
       CAN ONLY MAKE IT SMALLER. The flight is travelling towards the
       passage, so every frame of it brings the rooms nearer the middle. A
       reader panning or zooming away can only make it bigger.

       That is what lets the map's own movement be told from the reader's
       without asking the map which is which — and the distinction is the
       whole problem here, because the flight is deliberately slow and is
       usually still easing when the card appears. Anchoring to a position
       instead meant the flight's next frame read as "they have moved away"
       and the card dismissed itself instantly, every time. */
    function revealOffCentre() {
        const { w, h } = view.stageSize();
        const pts = revealPoints();
        if (!pts.length) return null;
        const dx = pts.reduce((t, p) => t + p.x, 0) / pts.length - w / 2;
        const dy = pts.reduce((t, p) => t + p.y, 0) / pts.length - h / 2;
        return Math.hypot(dx, dy) / Math.max(1, Math.min(w, h));
    }

    /* How far the view has to move before the card is dismissed.

       Waiting for the passage to leave the frame entirely was too patient by
       half: the card would sit there through a long slow drag right up until
       the last room clipped the edge, which on a zoomed-in map is a good deal
       of dragging. The reader has said they are done with it as soon as they
       start moving — so that is when it goes.

       MOVE is a fraction of the shorter side of the frame, not a pixel count,
       so it means the same thing on a phone and on a desk. ZOOM is a log
       ratio, which makes it symmetrical: in and out by the same proportion
       trigger at the same point.

       Both are set well above the wobble of a single trackpad notch, so
       nudging the map does not dismiss it, and well below anything anyone
       would call travelling. */
    const AWAY_MOVE = 0.12;
    const AWAY_ZOOM = 0.18;

    // Called on every view change — see onView, where the map reports that it
    // has moved.
    /* Fixes "here" — but only once the map has stopped moving by itself.

       This has to wait, and the reason is worth setting down. The card goes
       up with the last name, and the reveal's own flight is often STILL
       EASING at that moment: it is deliberately slow, and exponential easing
       has a long tail. Anchoring the instant the card appeared meant the very
       next frame of that flight had already moved the map "away" from a point
       it was still travelling towards, so the card dismissed itself
       immediately, every time.

       The map cannot tell me whether a movement is its own or the reader's,
       and it should not have to. So the anchor is simply taken a beat after
       the LAST movement of any kind: while anything is still moving the timer
       keeps being pushed back, and the moment things are still, wherever the
       map has come to rest becomes "here". Any movement after that is
       somebody's hand. */
    function checkRevealAway() {
        if (!watching || !revealEl || revealEl.hidden) return;

        if (!watching.seen) {
            if (!revealInView()) return;
            watching.seen = true;
            // It has been looked at, so the backstop is not needed and must
            // not fire under somebody who is still reading.
            clearTimeout(revealTimer);
        }

        // Gone from the frame entirely: no argument about it.
        if (!revealInView()) return dismissReveal();

        const off = revealOffCentre();
        const zoom = view.getZoom();
        if (off == null) return;

        /* The closest the passage has come to the middle, and the zoom it was
           at when it got there. The flight keeps improving on both, so both
           keep being rewritten while it is still arriving; once it settles
           they stop moving, and from then on they are the mark the reader is
           measured against.

           No timers and no guessing about when the flight is done — the
           reading is simply monotonic in one direction for the map and the
           other for the reader. */
        if (watching.best == null || off < watching.best) {
            watching.best = off;
            watching.bestZoom = zoom;
            return;
        }

        const drifted = off - watching.best;
        const zoomed = Math.abs(Math.log(zoom / watching.bestZoom));
        if (drifted > AWAY_MOVE || zoomed > AWAY_ZOOM) dismissReveal();
    }

    /* ---------- walking the passage in ----------

       What has just been revealed does not simply appear. The footprints
       land one at a time, in the order they were walked, and the room's name
       arrives only once the last of them is down.

       That order is the whole point. A trail that fades in whole is a fact
       about the map; a trail that is laid one print at a time is somebody
       walking, and you do not find out where they were going until they
       arrive. It costs nothing but the waiting, and the waiting is the
       thing being bought.

       The DOM already holds the prints in walking order — layTrail appends
       them along the curve — so this is a delay per element and no
       rearranging.

       The spacing is worked out from how many there are rather than fixed,
       so the walk lasts about the same time whatever it is crossing. A fixed
       gap would make a two-room passage over in a blink and a long one run
       for half a minute; this keeps the pace deliberate at both ends, within
       limits so it can never become either a stutter or a slideshow. */
    /* ---------- the pace of the walk ----------

       WALK_STEP is the whole thing: one footprint lands, then that long, then
       the next. It is a real per-step interval and not a total divided by
       however many prints there are, which is what it used to be — and that
       is why this needed changing. A fixed budget spread over a long trail
       collapses the gap to nothing: the witch passage has 59 footprints, so a
       four-second budget put them down 71ms apart, and sixty things arriving
       fourteen to the second is not a walk, it is a wipe. The pace now stays
       the same whether a passage is two prints long or two hundred; what
       changes is how long it takes, which is the honest way round.

       WALK_STEP is only the default now — a secret can carry its own pace,
       set in the editor. Nothing else has to move with either: the arcs and
       the names are counted in footfalls' worth of time, so they slow down in
       proportion. */
    const WALK_LEAD = 1200;      // before the first print, while the map is still flying
    const WALK_STEP = 340;       // one footfall every this long — the default pace
    const WALK_SETTLE = 600;     // the beat between the last name and the announcement
    const NAME_BEATS = 5;        // a name is worth this many footfalls of time

    /* The pace a given passage walks at. The secret's own if it has one —
       see the editor's Camera settings — and the default otherwise.

       There is no longer a ceiling on the total. There was one, to stop a
       very long passage running for a minute, and it worked by dividing a
       budget over however many beats there were — which meant that the
       moment the pace became something an admin could SET, the ceiling would
       quietly override anything slow they set it to. The number of beats is
       already capped (WALK_MAX_BEATS), so the length is bounded by that
       instead, and the pace now means exactly what it says. */
    const stepOf = found => {
        const asked = found && found.secret && found.secret.stepMs;
        return asked > 0 ? Math.max(60, Math.min(1500, asked)) : WALK_STEP;
    };

    /* The order a passage is drawn in.

       `sequence` is what somebody arranged in the editor — "path:c065",
       "room:r063" and so on, top to bottom. Everything below is about the
       two things that are not in it.

       FIRST, the linking trails. A trail is returned by the unlock when it
       merely TOUCHES a revealed room — that is what stops a passage arriving
       with no way into it (see the endpoint) — so it was never added by hand
       and has no place in the list. Rather than tack these on the end, each
       one is played immediately before the first room in the order that it
       leads to, which is the only position that reads correctly: footprints
       walk in, and then the name of the place they arrive at appears.

       SECOND, a reveal with no sequence at all, which is every one made
       before this existed. Those play the way they always did — every trail,
       then every name — and that is what falling back to concatenating the
       two arrays gives. */
    function revealOrder(found) {
        const paths = found.paths || [];
        const rooms = found.rooms || [];
        const pathById = new Map(paths.map(p => [p.id, p]));
        const stored = (found.secret && found.secret.sequence) || null;

        const listed = stored && stored.length
            ? stored.map(entry => {
                const [kind, id] = entry.split(/:(.+)/);
                return { kind, id };
            }).filter(e => e.kind === "room"
                ? rooms.some(r => r.id === e.id)
                : pathById.has(e.id))
            : paths.map(p => ({ kind: "path", id: p.id }))
                .concat(rooms.map(r => ({ kind: "room", id: r.id })));

        // Anything the unlock returned that the order does not mention.
        const spoken = new Set(listed.map(e => `${e.kind}:${e.id}`));
        const extraPaths = paths.filter(p => !spoken.has(`path:${p.id}`));
        const extraRooms = rooms.filter(r => !spoken.has(`room:${r.id}`));

        const out = [];
        for (const entry of listed) {
            if (entry.kind === "room") {
                /* Any unlisted trail that arrives at this room goes in
                   first — the approach, then the arrival. Spliced here
                   rather than appended so it is walked on the way in. */
                for (let i = extraPaths.length - 1; i >= 0; i--) {
                    const path = extraPaths[i];
                    if (path.from !== entry.id && path.to !== entry.id) continue;
                    out.push({ kind: "path", id: path.id });
                    extraPaths.splice(i, 1);
                }
            }
            out.push(entry);
        }
        // Whatever is left over: trails that reach none of the listed rooms,
        // and rooms added to the secret since the order was last arranged.
        for (const path of extraPaths) out.push({ kind: "path", id: path.id });
        for (const room of extraRooms) out.push({ kind: "room", id: room.id });
        return out;
    }

    /* Returns { nameAt, walk }: when the name lands, in ms from now, and the
       route the camera can follow — one entry per beat that has a place on
       the sheet. See followReveal.

       Returns nameAt 0 and an empty walk for a reader who has asked for
       reduced motion, who gets all of it at once and no camera movement.

       (What follows is the original note on when the name lands.)

       Returns when the name lands, in ms from now — the caller uses it to
       hold the announcement back to the same moment. Zero for a reader who
       has asked for reduced motion, who gets all of it at once. */
    /* A revealed room is not there for the keyboard until it is there for
       the eye (30 Sept 2026). Its name waits out its --step-delay at opacity
       0, but it was already a button: Tab landed on it and a screen reader
       read the room out seconds before the walk reached it, giving the
       ending away. Out of the Tab order and the accessibility tree until its
       delay is up. `arriving` tells applyBands (js/wizard-map.js) to leave it
       alone meanwhile; and if a band has faded it out by the time it lands,
       the band keeps it hidden, as it would any other room. */
    function keepBackUntilLanded(els, ms) {
        for (const el of els) {
            el.dataset.arriving = "1";
            el.tabIndex = -1;
            el.setAttribute("aria-hidden", "true");
        }
        setTimeout(() => {
            for (const el of els) {
                delete el.dataset.arriving;
                if (el.classList.contains("is-gone")) continue;
                el.removeAttribute("tabindex");
                el.removeAttribute("aria-hidden");
            }
        }, Math.max(0, Math.round(ms)));
    }

    /* THE WALK IS STEPPED FROM HERE, NOT ANIMATED BY THE STYLESHEET (30 Nov
       2026, the /wizard scan: the one crash path the morning's iPhone fix did
       not cover). The footprints, pen strokes and names came in by a CSS
       opacity animation each, with a delay, and every one of them counted as
       animating from the moment its class went on: an animating element
       inside the scaled 5400x4600 canvas is handed to the graphics chip and
       takes the canvas with it, at its full size, while the camera rescales
       it every frame for twenty seconds. That is the same near-gigabyte the
       fades were, on every device.

       So each piece is held at opacity 0 and brought up by this one loop,
       written inline in a few steps: a plain style change is painted, never
       handed over. A footprint simply lands (its 240ms fade was barely
       visible between two strides); a pen stroke and a name come up in
       steps over their own time. Everything it touched is given back
       exactly as it was when it is done. */
    function stepIn(steps) {
        if (!steps.length) return;
        for (const s of steps) for (const el of s.els) el.style.opacity = "0";
        const start = performance.now();
        const LEVELS = 6;
        const shown = new Map();      // element -> the level last written
        const tick = now => {
            const t = now - start;
            let pending = false;
            for (const s of steps) {
                if (s.done) continue;
                if (t < s.at) { pending = true; continue; }
                const k = s.dur <= 260 ? 1 : Math.min(1, (t - s.at) / s.dur);
                const level = Math.ceil(k * LEVELS) / LEVELS;
                for (const el of s.els) {
                    if (shown.get(el) === level) continue;
                    shown.set(el, level);
                    if (level >= 1) el.style.removeProperty("opacity");
                    else el.style.opacity = String(level);
                }
                if (k >= 1) s.done = true;
                else pending = true;
            }
            if (pending) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
        /* A tab put in the background stops the frames; whatever has not
           landed by the end lands then, so nothing is left at 0 for good. */
        const end = steps.reduce((m, s) => Math.max(m, s.at + s.dur), 0) + 1500;
        setTimeout(() => {
            for (const s of steps) if (!s.done) { s.done = true; for (const el of s.els) el.style.removeProperty("opacity"); }
        }, end);
    }

    function markFound(found) {
        if (calmly()) return { nameAt: 0, walk: [] };

        /* The revealed trails, in the order they are to be travelled, broken
           into the pieces that arrive one at a time.

           Not every trail is walked. A trail between two junctions is laid in
           footprints and each one is its own beat; a trail into a dead end —
           which is most secret passages, including this map's — is RULED,
           drawn as a single tapering pen stroke. There are no steps in a pen
           stroke to bring in one by one, so it is inked in over a slot of its
           own instead, worth several footprints' worth of time so it does not
           flash past between two of them.

           (It cannot be drawn progressively along its length, which would be
           the nicer answer: .wiz-arc path is a FILLED shape rather than a
           stroked one — that is what gives it the tapering weight of a pen —
           and a fill has no stroke to run a dash offset along.) */
        const ARC_BEATS = 10;
        const order = revealOrder(found);

        /* How many footprints land together on each beat.

           One each is what you want and what short passages get. But a
           passage's print count is a function of how long its trails are and
           how many bends they have, not of how important it is — the
           One-Eyed Witch has 49, and the Room of Requirement passage has 161.
           At one print per beat that second one walks for over half a minute,
           and the name of the room it leads to does not appear until sixteen
           seconds in, by which time anybody sensible has concluded the code
           did not work. Which is exactly what was reported.

           Slowing the pace was never the answer to that and neither is
           speeding it up: at 161 prints a duration budget drives the gap down
           to a wipe again. So the CADENCE is held at WALK_STEP and the prints
           are dealt out in handfuls instead — two or three landing together
           reads as a stride rather than a stutter, because a stride is what
           it is. */
        const WALK_MAX_BEATS = 90;
        /* Never more than two to a beat. Three was enough to be seen as a
           group rather than a pace — while the camera is following you only
           have a few prints in frame and it passes, but the moment the camera
           stops and a whole trail is visible, prints arriving three at a time
           read as the rest of it being dumped out rather than walked. Two is
           a stride, which is what a pair of footprints is anyway. */
        const WALK_MAX_PER_BEAT = 2;

        let printCount = 0;
        for (const entry of order) {
            if (entry.kind !== "path") continue;
            const group = view.elementFor("path", entry.id);
            if (group) printCount += group.querySelectorAll(".wiz-print").length;
        }
        const perBeat = Math.max(1,
            Math.min(WALK_MAX_PER_BEAT, Math.ceil(printCount / WALK_MAX_BEATS)));

        /* Each entry in the running order, turned into the things that
           actually arrive. A trail becomes a run of beats, one per handful of
           footprints — or a single longer beat if it is ruled; a room becomes
           one beat holding its name. */
        const beats = [];
        for (const entry of order) {
            if (entry.kind === "room") {
                const el = view.elementFor("room", entry.id);
                if (el) beats.push({ els: [el], span: NAME_BEATS, name: true, roomId: entry.id });
                continue;
            }
            const group = view.elementFor("path", entry.id);
            if (!group) continue;
            const prints = [...group.querySelectorAll(".wiz-print")];
            if (prints.length) {
                for (let i = 0; i < prints.length; i += perBeat) {
                    beats.push({ els: prints.slice(i, i + perBeat), span: 1 });
                }
                continue;
            }
            const arc = group.querySelector(".wiz-arc");
            if (arc) beats.push({ els: [arc], span: ARC_BEATS });
        }

        // The pace. Exactly the pace — the length follows from it.
        const gap = stepOf(found);

        /* Where each beat sits on the sheet, so the camera can walk the
           passage rather than being flown to the end of it.

           Read off the elements themselves — a footprint carries its own
           left/top in per cent, which is the same figure the record was
           stored with — so there is no second way of working out where
           something is that could disagree with where it was drawn. */
        const placeOfEl = el => {
            if (!el) return null;
            const x = parseFloat(el.style.left);
            const y = parseFloat(el.style.top);
            return Number.isFinite(x) && Number.isFinite(y) ? { x, y } : null;
        };
        const placeOfRoom = id => {
            const room = (found.rooms || []).find(r => r.id === id);
            return room && room.x != null ? { x: room.x, y: room.y } : null;
        };

        const steps = [];             // { els, at, dur }: what the stepper below brings in, and when
        const walk = [];              // { at, x, y, landing } per beat that has a place
        let at = WALK_LEAD;
        let lastNameAt = WALK_LEAD;
        for (const beat of beats) {
            /* A room's NAME is faded, not the room: the room's own opacity is
               its zoom band's (applyBands), and a second writer on the same
               property would leave whichever wrote last. Its children carry
               the step instead, which multiplies with the band. */
            const els = beat.name ? beat.els.flatMap(el => [...el.children]) : beat.els;
            steps.push({ els, at, dur: beat.name ? 900 : beat.span > 1 ? beat.span * gap : 240 });
            /* The camera's route is built from EVERY footprint, not one point
               per beat — the two prints of a stride get their own moments
               within the beat, spread across it.

               That is what took the last of the jerk out. A route with one
               point per beat is a set of straight hops between them, and the
               camera turns a corner at each one however smoothly it is eased;
               a route with a point per print follows the curve the trail was
               actually laid along. It costs nothing, since these positions
               have already been read off the elements. */
            if (beat.roomId) {
                const place = placeOfRoom(beat.roomId);
                if (place) walk.push({ at, x: place.x, y: place.y, roomId: beat.roomId });
            } else {
                beat.els.forEach((el, i) => {
                    const place = placeOfEl(el);
                    if (!place) return;
                    const within = beat.els.length > 1 ? (i / beat.els.length) * beat.span * gap : 0;
                    walk.push({ at: at + within, x: place.x, y: place.y, roomId: null });
                });
            }
            if (beat.name) {
                lastNameAt = at;
                keepBackUntilLanded(beat.els, at);
            }
            at += beat.span * gap;
        }

        /* When the announcement goes up: with the LAST name to arrive, so it
           never gives away a room the reader has not been shown yet. */
        const nameAt = Math.max(lastNameAt, WALK_LEAD) + WALK_SETTLE;

        stepIn(steps);

        return { nameAt, walk };
    }

    /* ---------- trying a code ----------

       `quiet` is the stored-code replay on load: the same request, but it
       must not announce anything or fly anywhere. Somebody opening the map
       has not just found these passages, they found them last week, and a
       page that opens by performing four reveals at once and landing on
       whichever was last is a page that has forgotten what the reader asked
       for. They are simply drawn, already there. */
    /* ONE REQUEST AT A TIME - BUT THE LAST WORD IS NEVER LOST.

       `asking` stops two guesses racing each other to the endpoint and its
       rate limiter. It used to do that by DROPPING whatever arrived while a
       request was out, which is exactly the wrong one to drop: somebody who
       pauses half-way through a word ("sesa…") sends the half, carries on
       typing, and the whole word lands while the half is still in flight - so
       the one guess that was right was the one thrown away, and nothing
       happened until they typed another letter.

       So the latest guess to arrive while asking is kept (a newer one simply
       replaces it - only the most recent buffer can be the one the reader
       means) and asked the moment the current request settles. Its caller is
       handed a promise for THAT answer, so the keyboard path still sees the
       passage open and clears its buffer as before. A replaced guess resolves
       as a quiet miss. */
    let asking = false;
    let waiting = null;          // { codes, options, resolve } asked next

    /* ONE REVEAL AT A TIME, TOO (30 Sept 2026). Applying an answer re-renders
       the map, and a render rebuilds every trail and name — so a second
       code typed while the first passage was still walking wiped the first
       one's staggered delays and the rest of it popped in all at once. An
       answer with anything in it now waits for the reveal on screen to
       finish (revealUntil, set where markFound hands back its timing) and
       then plays in full. Queued rather than cut short: the first passage
       is the thing the reader has just earned, and finishing it instantly
       would be the same pop-in by another route. `asking` stays set through
       the wait, so a guess typed meanwhile queues behind it as usual. */
    const revealSettled = () => {
        const left = revealUntil - Date.now();
        return left > 0 ? new Promise(resolve => setTimeout(resolve, left)) : null;
    };

    /* EVERY CODE THAT HAS OPENED SOMETHING, SENT AGAIN WITH EACH GUESS (30
       Sept 2026). The unlock holds a linking trail back while the room at
       its far end belongs to a secret still shut — and it only knows which
       are open from the codes in the request. So a trail between two
       secrets' rooms came back when both codes were sent together and never
       when they were found one after the other: opening the first dropped
       it (the second was shut), opening the second dropped it too (the
       first, as far as that request knew, was shut). Codes that open are
       not charged by the limiter, so re-sending them costs a guess nothing.
       Held in memory only, like everything else here while REMEMBER_SECRETS
       is off. */
    const openedCodes = new Set();

    // Whether an answer has anything the map does not already hold: a secret
    // not yet found, or a record not yet drawn. The re-sent codes above come
    // back on every answer, and one that only repeats them is not a reveal.
    function bringsAnything(found) {
        if (!foundIds.has(found.secret.id)) return true;
        const rooms = new Set(view.getRooms().map(r => r.id));
        const paths = new Set(view.getPaths().map(p => p.id));
        return (found.rooms || []).some(r => r && !rooms.has(r.id))
            || (found.paths || []).some(p => p && !paths.has(p.id));
    }

    function tryCodes(codes, options = {}) {
        if (asking) {
            if (waiting) waiting.resolve({ ok: false, found: [], superseded: true });
            return new Promise(resolve => { waiting = { codes, options, resolve }; });
        }
        return askNow(codes, options);
    }

    function askWaiting() {
        if (!waiting) return;
        const w = waiting;
        waiting = null;
        askNow(w.codes, w.options).then(w.resolve,
            () => w.resolve({ ok: false, found: [], failed: true }));
    }

    async function askNow(codes, { quiet = false } = {}) {
        asking = true;
        let answer;
        // The guess first, so the endpoint's cap of forty never drops it.
        const asked = openedCodes.size
            ? [...new Set((Array.isArray(codes) ? codes : [codes]).concat([...openedCodes]))]
            : codes;
        try {
            answer = await Api.unlockWizardSecret(asked);
        } catch (err) {
            asking = false;
            askWaiting();
            return { ok: false, found: [], failed: true };
        }
        answer = answer || {};
        // An entry with no secret on it is nothing the page can use, and
        // bringsAnything below would throw on it outside the try (30 Nov 2026).
        if (Array.isArray(answer.found)) answer.found = answer.found.filter(f => f && f.secret && f.secret.id);
        // Behind a reveal still playing — see revealUntil. Only for an answer
        // that will change the map: every answer now repeats what is open.
        const settling = (answer.found || []).some(bringsAnything) && revealSettled();
        if (settling) await settling;
        asking = false;

        /* In a finally (30 Sept 2026): a throw anywhere in applying the
           answer — addRecords, render, markFound — skipped the askWaiting
           at the bottom, and a guess queued behind this one never settled,
           so the keyboard path waited on it for as long as the page was
           open. */
        const fresh = [];
        let grew = false;
        try {
            for (const found of answer.found || []) {
                const added = view.addRecords(found);
                if (found.secret.code) {
                    keepCode(found.secret.code);
                    openedCodes.add(found.secret.code);
                }
                const isNew = !foundIds.has(found.secret.id);
                foundIds.add(found.secret.id);
                /* Only a secret found just now is performed and reported as
                   found. One already open that brought a trail back with it
                   (see openedCodes) is drawn, not replayed. */
                if (isNew) fresh.push(found);
                else if (added > 0) grew = true;
            }

            if (fresh.length || grew) {
                /* Rebuilt in the same order load() does it, and for the same
                   reason: a revealed room is a room somebody can now search for
                   and link to, and its address is derived from its name. */
                buildSlugs();
                view.render({ layers: false });
                if (!quiet && fresh.length) {
                    const first = fresh[0];
                    /* The order matters. markFound hides the new prints and
                       names behind their own delays before the browser has
                       painted once — it runs in the same tick as the render
                       above, so nothing flashes into view and then starts
                       walking. */
                    const { nameAt, walk } = markFound(first);
                    // The same moment markFound clears its own classes: the
                    // passage is fully drawn and a render can no longer
                    // cut it short.
                    revealUntil = nameAt > 0 ? Date.now() + nameAt + 1400 : 0;
                    followReveal(first, walk, revealTarget(first));
                    // The banner arrives with the name, not before it. Saying
                    // what has opened while the footprints are still crossing
                    // the parchment gives away the ending. It is handed the
                    // revealed rooms because it stays up until the reader leaves
                    // them — see announce.
                    if (nameAt > 0) setTimeout(() => announce(first.secret, first.rooms), nameAt);
                    else announce(first.secret, first.rooms);
                }
            }
            drawSecretCount();
        } finally {
            // After this answer is fully applied, so the next one is judged
            // against the passages this one has just opened.
            askWaiting();
        }
        return { ...answer, fresh };
    }

    /* ---------- typing at the map ----------

       No box, no prompt: letters typed while the map has focus accumulate,
       and every time the buffer ends with something that is a code, it
       opens. Which means there is nothing to submit and no wrong answer to
       be told about — a miss simply never becomes a hit, which is a great
       deal more in keeping with a secret than a form that says "incorrect".

       The buffer is only tried when it has stopped growing for a moment,
       rather than on every letter: a seven-letter code typed at speed would
       otherwise be seven requests, six of them certain to fail, and the
       rate limiter would stop the seventh.

       "ENDS WITH" IS THE SERVER'S JOB, and for a long while it was not done
       anywhere: the whole buffer went up and was compared for equality, so
       one stray key before the word — "wdissendium" — and the passage never
       opened however many times the code was typed after it. The unlock
       route now matches when the buffer ends with a code (see opens() in
       netlify/functions/wizard.js), so a wrong letter or a false start costs
       nothing.

       And the buffer is forgotten after a real pause (BUFFER_FORGET_MS), not
       after a miss. Clearing on a miss would break the slow typist: "dis",
       a moment's thought, a miss, cleared, and "sendium" on its own never
       opens anything. A few seconds of silence is the reader having stopped,
       and what they type next is a fresh attempt — which also keeps the
       whisper from dragging last minute's letters along in front of it. */
    const BUFFER_FORGET_MS = 4000;

    /* The alphabet a code is matched in: letters and digits, nothing else
       (30 Sept 2026). The same rule as codeKey in
       netlify/functions/wizard.js, which is what actually decides — this
       copy is only so the page judges "long enough to ask" by the letters
       that count. A code the admin saved with a hyphen in it opens to the
       words typed with a space, or with nothing, between them. */
    // Accents folded as the server folds them, so "máxima" counts as six.
    const codeKey = value => String(value == null ? "" : value).toLowerCase()
        .normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "");
    let bufferTimer = 0;
    let forgetTimer = 0;
    let whisperTimer = 0;

    function whisper(text, holdMs = 2000) {
        if (!whisperEl) return;
        clearTimeout(whisperTimer);
        if (text.length < 2) { whisperEl.hidden = true; return; }
        whisperEl.textContent = text;
        whisperEl.hidden = false;
        whisperTimer = setTimeout(() => { whisperEl.hidden = true; }, holdMs);
    }

    /* A reply, rather than an echo (30 Sept 2026): shown in the whisper as
       before, and also put in #wiz-whisper-said, the polite live region
       beside it, since the whisper itself is aria-hidden. Emptied first and
       filled a moment later so the same reply twice running is read twice,
       and emptied again once the whisper goes, so a screen reader browsing
       the page does not come across a stale one. */
    const saidEl = document.getElementById("wiz-whisper-said");
    let saidTimer = 0;
    function sayAloud(text, holdMs = 4500) {
        whisper(text, holdMs);
        if (!saidEl) return;
        clearTimeout(saidTimer);
        saidEl.textContent = "";
        saidTimer = setTimeout(() => {
            saidEl.textContent = text;
            saidTimer = setTimeout(() => { saidEl.textContent = ""; }, holdMs + 1000);
        }, 50);
    }

    /* The two answers that are NOT a miss (28 Sept 2026). A miss says
       nothing — that is the puzzle — but a 429 from the rate limiter
       (Api.unlockWizardSecret turns it into { tooMany: true }) and a request
       that never reached the endpoint ({ failed: true }) were being treated
       as one: the phone's line shook as if the word were wrong, and the
       keyboard path said nothing at all, so the reader was told the right
       word was wrong and went off to try others. These are said out loud
       through the whisper instead, held long enough to read. Returns
       whether it spoke, so a caller knows not to shake as well. */
    function sayTrouble(answer) {
        if (!answer) return false;
        if (answer.tooMany) {
            sayAloud("Too many tries just now. Wait a minute and try again.");
            return true;
        }
        if (answer.failed) {
            sayAloud("Couldn't check that. Try again.");
            return true;
        }
        return false;
    }

    document.addEventListener("keydown", e => {
        if (!secrets.length) return;
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        // Not while they are typing into something that wants the letters.
        const tag = (e.target.tagName || "").toLowerCase();
        if (tag === "input" || tag === "textarea" || e.target.isContentEditable) return;
        // Nor over the room sheet, where the keys mean something else.
        if (modal.classList.contains("open")) return;

        if (e.key === "Backspace") {
            buffer = buffer.slice(0, -1);
            whisper(buffer);
            return;
        }
        // Hyphens too, so a reader who types the one in a code sees it in
        // the whisper; the server ignores it either way.
        // A keydown with no `key` (Chrome's autofill sends them) is not typing.
        if (typeof e.key !== "string" || e.key.length !== 1 || !/[a-z0-9 '\-]/i.test(e.key)) return;
        /* A space in the middle of a code is part of the code, not a page
           scroll (30 Sept 2026): typing a two-word code jumped the page down
           a screen at the gap. Only once something has been typed — a space
           on its own, with nothing in the buffer, still scrolls as it
           always did. */
        /* Except on a button (30 Sept 2026): Space on a focused room is how
           the keyboard opens it, and swallowing it here left the room
           unopenable for four seconds after any letter had been typed. */
        const onButton = e.target.closest && e.target.closest("button, [role='button']");
        if (e.key === " " && buffer.trim() && !onButton) e.preventDefault();
        buffer = (buffer + e.key).slice(-60);
        whisper(buffer);

        clearTimeout(forgetTimer);
        forgetTimer = setTimeout(() => { buffer = ""; }, BUFFER_FORGET_MS);
        clearTimeout(bufferTimer);
        bufferTimer = setTimeout(async () => {
            const guess = buffer.trim();
            if (codeKey(guess).length < 3) return;
            const answer = await tryCodes(guess);
            if (answer.fresh && answer.fresh.length) {
                buffer = "";
                if (whisperEl) whisperEl.hidden = true;
            } else {
                sayTrouble(answer);
            }
        }, 650);
    });

    // ---------- loading ----------

    /* The frame stays see-through until a load succeeds (.is-ready), and
       the message lives inside it, so a failure that did not also show the
       frame said nothing at all (5 Oct 2026, the bug scan). */
    function failedToLoad() {
        stage.classList.add("is-ready");
        statusEl.hidden = false;
        statusEl.textContent = "The map couldn't be loaded. Try again in a moment.";
    }

    async function load() {
        let data;
        try {
            data = await Api.getWizardMap();
        } catch (err) {
            failedToLoad();
            return;
        }

        view.setData(data);
        // Before render, and before anything reads the path: the addresses
        // are derived from the room names, so they cannot exist until the
        // rooms do.
        buildSlugs();
        view.render();

        const map = data.map || {};
        // " | Maze Rats", as the page's own <title> (31 Oct 2026).
        document.title = `${map.title || "The Sorcerer's Atlas"} | Maze Rats`;
        const heading = document.getElementById("wiz-title");
        if (heading) heading.textContent = map.title || "The Sorcerer's Atlas";
        /* The line under the title. It carries a sensible default written
           into wizard.html, so this REPLACES rather than reveals — and an
           empty Intro field in the admin leaves the default standing instead
           of leaving a gap where a sentence should be. */
        const intro = document.getElementById("wiz-intro");
        if (intro && map.intro) intro.textContent = map.intro;
        const credit = document.getElementById("wiz-credit");
        if (credit && map.credit) { credit.textContent = map.credit; credit.hidden = false; }

        if (!(data.rooms || []).length) {
            statusEl.hidden = false;
            statusEl.textContent = "This map has nothing on it yet.";
        }

        /* The secrets this map has, and — only while REMEMBER_SECRETS is on —
           whichever of them this browser has already been given the word for.
           It is off, so keptCodes is empty and nothing is replayed: every
           visit begins with every passage shut.

           The replay is deliberately silent — see the `quiet` note on
           tryCodes — and deliberately not awaited: it is a second round trip,
           and the castle should be on screen and usable while it happens
           rather than held back for passages the reader found last week. When
           it lands, the extra rooms are added and the map re-renders. */
        secrets = data.secrets || [];
        drawSecretCount();
        const kept = keptCodes();
        if (secrets.length && kept.length) {
            tryCodes(kept, { quiet: true });
        }

        /* Everything that sits above the map has now been filled in — the
           title, the intro line, the credit if there is one, and the secrets
           tally just above — so this is the first moment the header is the
           height it will keep, and the last moment before the opening view
           below asks how tall the frame is in order to decide what zoom that
           frame is worth. The ResizeObserver on .wiz-head catches all of
           these too, but only on the next frame, which is after this
           function has finished; here the answer is needed now. */
        fitStageToScreen();

        /* Where the map opens.

           Not fitted whole. A sheet with ninety-three rooms on it shown
           entire is a diagram of a castle; shown from the front door at a
           readable size it is somewhere you have just arrived, with the rest
           running off the edges waiting to be followed. The point and the
           zoom are stored on the map and set from the editor, so this is a
           decision somebody can change without touching the code.

           A pasted /wizard/<id> link overrides it, and lands on the room it
           names instead — that link was about a particular room. */
        /* The opening view is set, not travelled to. Every other flyTo on
           this page glides, which is what makes following a link inside the
           map feel like moving rather than cutting — but the first view has
           nowhere to glide FROM, and easing into it from the fitted whole
           map is a lurch before the reader has looked at anything. */
        const wanted = roomIdFromPath();
        const room = wanted && roomById(wanted);
        /* An address that names no room (30 Sept 2026) — a typo, a room
           since renamed or hidden, an old /wizard/r039 from before the ids
           went opaque — used to open the ordinary view with the bad path
           still in the bar, so a refresh or a copied link carried it on and
           nothing said why the room never opened. It is put back to plain
           /wizard, and the whisper says so, held long enough to read. */
        const strayPath = !room && /^\/wizard\/.+/.test(location.pathname);
        if (strayPath) {
            history.replaceState({}, "", "/wizard" + keepQuery());
            sayAloud("There's no room by that name on the map.");
        }
        /* At a zoom the room is drawn at, and never smaller than the opening
           view's own phone-sized one (30 Nov 2026). A room with no position
           falls through to the opening view rather than leaving the map at 1x. */
        const placed = room && Number.isFinite(room.x) && Number.isFinite(room.y);
        if (placed) view.flyTo(room.x, room.y, Math.max(map.startZoom ? openingZoom(map) : 0, zoomToShow(room, 2.6)), { smooth: false });
        if (room) openRoom(room.id, { push: false });
        if (!placed && map.startZoom) {
            view.flyTo(map.startX == null ? 50 : map.startX,
                map.startY == null ? 50 : map.startY, openingZoom(map), { smooth: false });
        }

        stage.classList.add("is-ready");
    }

    // Bad data that throws while drawing is a failed load too.
    load().catch(err => { console.error(err); failedToLoad(); });
});
