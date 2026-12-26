/* The atlas panel in the admin page — where the map at /wizard is made.

   Its own file rather than another thousand lines on the end of js/admin.js,
   and not a self-contained page either: js/admin.js owns the session, the
   token, the role and the shared furniture (dropzones, confirm dialogs, the
   lock-out on an expired session), and hands them over in init(). Anything
   this needs from the admin page comes through that one door, so there is
   exactly one place to look when the two have to agree about something.

   The map itself is js/wizard-map.js, the same engine the public page draws
   with. That is the point of it being an engine: an editor that drew the map
   even slightly differently would be an editor you cannot trust — you would
   arrange a name until it looked right and find it somewhere else on the
   site.

   THREE MODES over the top of that.

     MOVE    drag anything — a name, a whole trail, a picture — to where it
             belongs. Drag the parchment to pan. Nothing is saved until Save
             Positions, so a pass over the map is one action rather than
             forty.
     TRAIL   join two rooms, then bend the line between them. A trail is a
             handful of points; drag one to shape the curve, double-click to
             remove it, click the line to add one.
     ZOOM    give whatever is selected a band of zoom levels it appears
             between — a painting of the grounds that thins out as you come
             down into it, and the names underneath that were not there
             before.

   And an INSPECTOR under the map that changes with what is selected: a
   room, a trail or a picture, each with the handful of things worth
   changing while looking at the map rather than in a form somewhere else.

   Everything positioned is stored as a percentage of the map, never in
   pixels: the sheet has been re-exported at a different size three times
   already and a pixel would silently mean somewhere else afterwards. */
window.AdminWizard = (function () {

    // Handed over by js/admin.js in init(). Nothing here reaches for a
    // token or a dialog of its own.
    let ctx = null;

    let view = null;
    let data = { map: {}, rooms: [], paths: [], layers: [] };
    let mode = "move";
    let selected = null;          // { kind, id } — the one the inspector shows

    /* Everything currently picked, `selected` included and always last.

       A second list rather than making `selected` an array, because the two
       answer different questions and almost every use wants the first one:
       the inspector, the room list and the zoom-band controls all act on ONE
       record and would each have had to decide what to do with five. What
       reads this list is dragging, nudging and deleting — the operations
       where "and the same again to the others" is the whole point. */
    let picked = [];

    const isPicked = (kind, id) => picked.some(p => p.kind === kind && p.id === id);

    /* Locked: the map may be looked at and panned, but nothing on it moves.

       The editor's own gestures are the problem it solves. Dragging the
       parchment is how you pan, and the parchment is mostly covered in
       rooms — so reaching for an empty patch to pull the map across, and
       landing a pixel inside a name, silently drags the name instead. You
       do not notice until the unsaved-changes count goes up. Locked, every
       press falls through to the pan, and the count cannot move on its own.

       Selecting still works, and so does the inspector: locking is about
       what a DRAG does, not about making the map read-only. */
    let locked = false;
    const LOCK_KEY = "mazerats_wiz_locked";

    let trailFrom = null;         // first room picked in TRAIL mode
    let marquee = null;           // the rubber band, while one is being drawn
    // What has been moved but not yet saved, keyed "kind:id" so a record
    // dragged five times is still one pending write.
    const pending = new Map();

    let els = {};

    function $(id) { return document.getElementById(id); }
    function esc(str) { return ctx.escapeHtml(String(str == null ? "" : str)); }
    /* A stored picture address about to be drawn as an <img>. esc() keeps it
       inside its attribute but not off a "javascript:" or "data:" scheme, so
       only http(s) and paths on this site are drawn — the same rule as
       safeUrl in js/admin.js. Anything else draws nothing. */
    function safeSrc(url) {
        const s = String(url || "").trim();
        if (!s || s.startsWith("//")) return "";
        if (/^https?:\/\//i.test(s)) return s;
        const colon = s.indexOf(":"), slash = s.indexOf("/");
        return colon !== -1 && (slash === -1 || colon < slash) ? "" : s;
    }
    const round = v => Math.round(v * 1000) / 1000;
    const clamp = v => Math.max(0, Math.min(100, v));

    // ---------- loading and saving ----------

    /* Kept in step with MOVABLE in netlify/functions/wizard.js, which
       refuses anything not on its own list. A field marked as changed here
       but missing from either list is the worst kind of bug: the unsaved
       badge clears, and the change is gone. Module-level because load()
       needs the same list to carry unsaved moves across a reload. */
    const CARRIED = ["x", "y", "w", "h", "size", "rotation", "align", "points", "z",
        "opacity", "spacing", "gap", "blend", "flipX", "flipY",
        "grayscale", "sepia", "brightness", "contrast", "saturate", "blur", "ink",
        "fromZoom", "toZoom"];

    /* ZOOM BANDS THAT CAN BE SEEN (30 Nov 2026, the /wizard scan). A band
       is held to the map's own zoom range, and one that ends before it
       starts - "appears from 4, hidden past 3" - is refused: bandOpacity in
       js/wizard-map.js gives such a record 0 at every zoom, so it vanished
       from /wizard and lived on only as a ghost in here. */
    function bandValue(n) {
        const map = view ? view.getMap() || {} : {};
        const lo = Number(map.minZoom) || 1, hi = Number(map.maxZoom) || 6;
        return Math.round(Math.max(lo, Math.min(hi, n)) * 100) / 100;
    }
    const bandInverted = b => b.fromZoom != null && b.toZoom != null && Number(b.fromZoom) >= Number(b.toZoom);
    const BAND_INVERTED = "That band would end before it starts: “Hidden past” has to be a closer zoom than “Appears from”.";

    // The fields one pending record would send, as they stand right now.
    function carriedOf(record) {
        const out = {};
        for (const key of CARRIED) {
            if (record[key] !== undefined) out[key] = record[key];
        }
        return out;
    }

    /* TWO PEOPLE AT ONCE (24 Dec 2026, the bug scan). Every save here sends
       the whole record, so one from an older copy quietly undid whatever
       somebody else had saved since: a room added to a secret went back on
       the public map. `known` is each record as the server last gave it, and
       its stamp goes with a save. If the server says the record has moved on,
       their changes are taken in underneath and the save goes again, so both
       people's work stands. Only the same thing changed by both is refused.
       It also means this page's own saves can never trip over each other: a
       stamp that is merely behind mends itself the same way. */
    const known = new Map();
    const copyOf = v => JSON.parse(JSON.stringify(v));
    const keyFor = (kind, record) => kind === "map" ? "map" : `${kind}:${record.id}`;
    function remember(kind, record) {
        if (record && (kind === "map" || record.id)) known.set(keyFor(kind, record), copyOf(record));
    }
    const alike = (a, b) => {
        const plain = v => JSON.stringify(v == null || v === "" ? null : v);
        return plain(a) === plain(b);
    };
    const NOT_FIELDS = ["id", "kind", "createdAt", "updatedAt"];
    const FIELD_WORDS = { code: "the word", hint: "the clue", hidden: "whether it's hidden", locked: "the lock", rooms: "what it holds",
        paths: "what it holds", sequence: "what it holds", from: "its ends", to: "its ends", points: "its ends", enabled: "whether it's on",
        floor: "the floor", image: "the picture", thumb: "the thumbnail", landing: "where it lands", name: "the name", description: "the description" };

    /* A save whose answer never came may be the very thing now stored (26 Dec
       2026, the second scan): a value this page sent is nobody else's change. */
    const unsure = new Map();           // key -> the records sent and not answered
    const sentBefore = (kind, record, theirs) => k =>
        (unsure.get(keyFor(kind, record)) || []).some(r => k in r && alike(r[k], theirs[k]));

    // Their changes into `record`, or the names of what both of them changed.
    function takeTheirs(kind, record, theirs) {
        const base = known.get(keyFor(kind, record)) || {};
        const ours = sentBefore(kind, record, theirs);
        const mine = k => k in record && !alike(record[k], base[k]);
        const moved = Object.keys(theirs).filter(k => !NOT_FIELDS.includes(k) && !alike(theirs[k], base[k]));
        // Where a thing sits goes to whoever saved last, as Save positions does,
        // unless a trail's own ends moved, when its shape goes with them.
        const ends = kind === "path" && (moved.includes("from") || moved.includes("to"));
        const both = moved.filter(k => mine(k) && !alike(record[k], theirs[k]) && !ours(k) && (!CARRIED.includes(k) || (ends && k === "points")));
        if (both.length) return both;
        for (const k of moved) if (!mine(k)) {
            record[k] = copyOf(theirs[k]);
            keepInUndo(kind, record.id, { [k]: theirs[k] });
        }
        remember(kind, theirs);
        return [];
    }

    // One record saved. The answer is the record as stored.
    async function putRecord(kind, record) {
        for (let tries = 0; ; tries++) {
            const base = known.get(keyFor(kind, record));
            try {
                const saved = await ctx.api.updateWizardItem(ctx.token(), kind,
                    base ? { ...record, _baseUpdatedAt: base.updatedAt || "" } : record);
                if (saved && saved.updatedAt) remember(kind, saved);
                unsure.delete(keyFor(kind, record));
                if (tries) loadSoon();
                return saved;
            } catch (err) {
                if (!refusedOutright(err)) {
                    const key = keyFor(kind, record);
                    unsure.set(key, [...(unsure.get(key) || []), copyOf(record)].slice(-5));
                }
                const theirs = err.status === 409 && err.data && err.data.current;
                if (!theirs || tries > 4) throw err;
                const both = takeTheirs(kind, record, theirs);
                if (!both.length) continue;
                const what = [...new Set(both.map(k => FIELD_WORDS[k] || k))].join(" and ");
                const clash = new Error(`someone else changed ${what} since you opened this.`);
                clash.status = 409;
                clash.clash = both;
                loadSoon();
                throw clash;
            }
        }
    }

    // The map read again once whatever is running has finished with its record.
    let loadWaiting = null;
    function loadSoon() {
        if (loadWaiting) return;
        loadWaiting = setTimeout(() => { loadWaiting = null; if (ctx.token()) load(); }, 0);
    }

    /* MADE ONCE (26 Dec 2026, the second scan). A new room, trail, picture or
       secret whose answer was lost had often been made, and pressing again
       made a second. It goes through AdminOnce (js/admin.js) with a key, and
       what was sent is kept until it is answered: the same thing asked for
       again (`what`) sends exactly that again and is given the first one's
       answer. The map is read again meanwhile, and load() says if it is there. */
    const unanswered = new Map();       // kind -> { what, fields, had }
    const listOf = (map, kind) => map[{ room: "rooms", path: "paths", layer: "layers", reveal: "reveals" }[kind]] || [];
    async function createItem(kind, what, fields) {
        let sending = unanswered.get(kind);
        if (!sending || sending.what !== what) {
            sending = { what, fields, had: new Set(listOf(data, kind).map(r => r.id)) };
            unanswered.set(kind, sending);
        }
        const over = () => { if (unanswered.get(kind) === sending) unanswered.delete(kind); };
        try {
            const created = await window.AdminOnce.make(sending, _once => ctx.api.createWizardItem(ctx.token(), kind, { ...sending.fields, _once }));
            over();
            remember(kind, created);
            return created;
        } catch (err) {
            if (refusedOutright(err)) over();
            if (err.reread) loadSoon();
            throw err;
        }
    }
    // Refused, so certainly not made; not an answer about the press before (netlify/functions/_once.js).
    const refusedOutright = err => err.status >= 400 && err.status < 500 && err.status !== 401 && !(err.data && err.data.once);
    // Into its list, unless a reload already brought it.
    function putIn(kind, created) {
        const list = listOf(data, kind), at = list.findIndex(r => r.id === created.id);
        if (at < 0) list.push(created);
        else list[at] = created;
    }

    /* THE SAME PICTURE ISN'T UPLOADED TWICE (26 Dec 2026, the second scan).
       A save with a new picture whose answer was lost keeps the upload, as it
       may be stored; pressing Save again used to upload it again, and the
       first was left behind. `slot` is the one place it is for. Once a save
       of that slot is answered, any other upload kept for it goes. */
    const keptUploads = new Map();      // slot -> [{ what, url }]
    const fileWhat = file => [file.name, file.size, file.lastModified].join("|");
    async function uploadFor(slot, prefix, file) {
        const what = fileWhat(file), kept = (keptUploads.get(slot) || []).find(k => k.what === what);
        return kept ? { url: kept.url } : { ...await ctx.uploadImage(prefix, file), what };
    }
    // Kept if the save may have landed; dropped if it certainly didn't, unless an earlier one may have.
    function uploadOver(slot, uploaded, landed) {
        const list = keptUploads.get(slot) || [];
        if (!uploaded || list.some(k => k.url === uploaded.url)) return;
        if (landed) keptUploads.set(slot, [...list, { what: uploaded.what, url: uploaded.url }]);
        else dropUpload(uploaded.url);
    }
    // After the map has been read again: dropUpload spares what is still drawn.
    function uploadsSettled(slot, url) {
        const list = keptUploads.get(slot) || [];
        keptUploads.delete(slot);
        list.filter(k => k.url !== url).forEach(k => dropUpload(k.url));
    }

    async function load() {
        // This is the read loadSoon was waiting to do: a second would redraw a form's message away.
        clearTimeout(loadWaiting);
        loadWaiting = null;
        // Held while something is being dragged; see runDeferredLoad.
        if (drag || marquee) {
            return new Promise(resolve => { (deferredLoad || (deferredLoad = [])).push(resolve); });
        }
        let fresh;
        try {
            fresh = await ctx.api.getWizardMapFresh(ctx.token());
        } catch (err) {
            if (err.status === 401) return ctx.lockOut();
            say("Couldn't load the map — " + (err.message || "try again."), "bad");
            return;
        }
        for (const [kind, list] of [["room", fresh.rooms], ["path", fresh.paths], ["layer", fresh.layers]]) {
            for (const r of list || []) {
                const was = known.get(keyFor(kind, r)), mine = find(kind, r.id);
                if (!was || !mine) continue;
                const theirs = {};
                for (const key of CARRIED) if (!alike(r[key], was[key]) && !alike(r[key], mine[key])) theirs[key] = copyOf(r[key] === undefined ? null : r[key]);
                keepInUndo(kind, r.id, theirs);
            }
        }
        for (const [kind, sent] of [...unanswered]) {
            const landed = listOf(fresh, kind).some(r => !sent.had.has(r.id) && Object.keys(sent.fields).every(k => alike(r[k], sent.fields[k])));
            if (!landed) continue;
            unanswered.delete(kind);       // so the next press is another
            say(`It did go through: the new ${kind === "path" ? "trail" : kind === "layer" ? "picture" : kind === "reveal" ? "secret" : "room"} is here now.`, "good");
        }
        data = fresh;
        known.clear();
        remember("map", data.map);
        for (const [kind, list] of [["room", data.rooms], ["path", data.paths], ["layer", data.layers], ["reveal", data.reveals]]) {
            (list || []).forEach(r => remember(kind, r));
        }
        /* Unsaved moves survive a reload.

           Saving a room's details, the map settings, adding a secret or
           deleting one all reload the map — and this used to clear the
           unsaved pile as it did, so the rooms went back to where the server
           still had them and half an hour of arranging vanished with the
           badge quietly returning to nought. The moves are re-applied on top
           of the fresh records instead, and the pile now points at those.
           A record that no longer exists simply drops out. */
        for (const [key, entry] of [...pending]) {
            const record = find(entry.kind, entry.id);
            if (!record) { pending.delete(key); continue; }
            Object.assign(record, JSON.parse(JSON.stringify(carriedOf(entry.record))));
            pending.set(key, { kind: entry.kind, id: entry.id, record });
        }
        trailFrom = null;
        view.setData(data);
        /* An opening view picked with "Open here" and not yet saved is
           unsaved typing too, and the map settings carry theirs across this
           reload (26 Oct 2026): put it back on the fresh map, as
           onMapFormClick did, so the "Opens at" line still tells the truth. */
        if (pendingStart) Object.assign(view.getMap(), pendingStart);
        view.render();
        if (selected && !find(selected.kind, selected.id)) selected = null;
        restoreSelection();
        drawHandles();
        renderRoomList();
        renderSecretList();
        renderInspector();
        renderMapSettings();
        updateDirty();
        return true;
    }

    function find(kind, id) {
        const list = kind === "room" ? data.rooms : kind === "path" ? data.paths : data.layers;
        return (list || []).find(r => r.id === id) || null;
    }

    /* ---------- one thing's own lock ----------

       Whether this room, trail or picture may be dragged. Separate from the
       whole-map lock in the toolbar, which is a master switch over the top
       of these.

       ABSENT MEANS LOCKED, and only an explicit false unlocks. That is the
       right way round for two reasons. The map already exists — ninety-three
       names laid out over weeks — and a new field that defaulted to
       "unlocked" would silently make every one of them draggable again the
       moment this shipped. And the common act in an editor this far along is
       looking, not moving: the thing you nudge is the exception, so the
       exception is what you say out loud.

       Which is also why the visual cue is on the unlocked ones. Marking the
       locked ones would put a badge on all ninety-three and tell you
       nothing; marking the loose ones tells you exactly what you have opened
       up and not yet put back. */
    const isLocked = record => !record || record.locked !== false;
    // What the trail tools say when a lock stops them (30 Nov 2026, the
    // /wizard scan), in the words the double-clicked bend already used.
    const sayTrailLocked = () => say(locked
        ? "The map is locked. Unlock it to change trails."
        : "That trail is locked. Double-click it on the map to unlock it.", "");
    // The zoom the inspector was last drawn at, and its pending redraw (onView).
    let inspectorZoom = NaN;
    let inspectorFrame = 0;

    /* Unlocking is a save of its own rather than a pending change. The point
       of a lock is that it is reliable — one that lived only in the browser
       until somebody remembered to press Save would be a lock that came back
       on after a refresh and a lock nobody trusted. */
    async function setRecordLocked(kind, record, next) {
        if (!record) return;
        /* Put back if the save fails, as toggleHidden does. It was drawn
           first and saved second and never undone, so a refused save left a
           padlock showing open on something the server still had locked (or
           the other way round) until the next reload quietly flipped it. */
        const was = record.locked;
        record.locked = !!next;
        drawHandles();
        renderInspector();
        renderRoomList();
        const ok = await saveOne(kind, record);
        if (!ok) {
            if (was === undefined) delete record.locked;
            else record.locked = was;
            drawHandles();
            renderInspector();
            renderRoomList();
            return;
        }
        say(next ? "Locked." : "Unlocked.", next ? "" : "good");
    }

    function markMoved(kind, id) {
        const record = find(kind, id);
        if (!record) return;
        pending.set(`${kind}:${id}`, { kind, id, record });
        updateDirty();
    }

    function updateDirty() {
        const n = pending.size;
        els.dirty.hidden = n === 0;
        els.dirty.textContent = n === 1 ? "1 unsaved change" : `${n} unsaved changes`;
        // Not while a bulk save is out (30 Nov 2026, the /wizard scan): a
        // move made during one re-enabled the button, and a second bulk save
        // went out alongside the first.
        els.savePositions.disabled = n === 0 || positionsInFlight;
        if (els.undoBtn) els.undoBtn.disabled = !undoStack.length;
        if (els.discardBtn) els.discardBtn.disabled = n === 0 || positionsInFlight;
    }

    /* ---------- undo (30 Nov 2026, the /wizard scan) ----------

       There was none, and the in-page reloads carry the unsaved pile across
       on purpose (see load), so the only way to throw away a bad drag of
       twenty rooms was F5 and the leave-page prompt.

       Small on purpose. Each gesture - one drag, one arrow press (a burst of
       them counts once), a band button, a line-up, a bend added or taken
       out - notes the CARRIED fields of everything it may touch before it
       touches them, including the trails hanging off a room, which follow
       it. Undo puts those fields back. Only the fields that wait for Save
       positions: what saves on the spot (names, hidden, locks, the ends of
       a trail) is already on the server and is not this stack's to take
       back. */
    const undoStack = [];
    const UNDO_LIMIT = 60;
    // Bumped by every successful save: a step taken back after its record
    // was saved has to go back on the unsaved pile, not off it.
    let saveCount = 0;
    let positionsInFlight = false;

    function snapOf(kind, id) {
        const record = find(kind, id);
        if (!record) return null;
        return { kind, id, before: JSON.stringify(carriedOf(record)), wasPending: pending.has(`${kind}:${id}`) };
    }

    // `what` is a list of { kind, id }. `tag` lets a burst of arrow presses
    // count as one step.
    function noteUndo(what, tag) {
        const now = performance.now();
        const top = undoStack[undoStack.length - 1];
        const ids = (what || []).map(p => `${p.kind}:${p.id}`).sort().join(",");
        if (tag && top && top.tag === tag && top.ids === ids && now - top.at < 1200) {
            top.at = now;
            return;
        }
        const seen = new Set();
        const snaps = [];
        const add = (kind, id) => {
            const key = `${kind}:${id}`;
            if (seen.has(key)) return;
            seen.add(key);
            const snap = snapOf(kind, id);
            if (snap) snaps.push(snap);
        };
        for (const p of what || []) {
            add(p.kind, p.id);
            if (p.kind === "room") {
                for (const path of data.paths || []) {
                    if (path.from === p.id || path.to === p.id) add("path", path.id);
                }
            }
        }
        if (!snaps.length) return;
        undoStack.push({ snaps, tag: tag || null, ids, at: now, saves: saveCount });
        if (undoStack.length > UNDO_LIMIT) undoStack.shift();
        updateDirty();
    }

    // Typing in one of the inspector's boxes, or moving its slider: one step a
    // burst (26 Dec 2026, the bug scan). Unnoted, it went with whatever step
    // was undone next.
    function noteTyped(field) {
        noteUndo([{ kind: selected.kind, id: selected.id }], `typed:${field}`);
    }

    /* Values saved on the spot, or changed by someone else, go into the noted
       steps too, so taking back an earlier move does not take them back with
       it (26 Dec 2026, the bug scan). */
    function keepInUndo(kind, id, fields) {
        const keys = CARRIED.filter(key => key in fields);
        if (!keys.length) return;
        for (const step of undoStack) {
            for (const s of step.snaps) {
                if (s.kind !== kind || s.id !== id) continue;
                const before = JSON.parse(s.before);
                for (const key of keys) before[key] = fields[key];
                s.before = JSON.stringify(carriedOf(before));
            }
        }
    }

    // A noted step that turned out to change nothing (a press that never
    // passed the drag slop) is taken off again.
    function dropLastUndoIfUnchanged() {
        const top = undoStack[undoStack.length - 1];
        if (!top) return;
        const same = top.snaps.every(s => {
            const record = find(s.kind, s.id);
            return !record || JSON.stringify(carriedOf(record)) === s.before;
        });
        if (same) { undoStack.pop(); updateDirty(); }
    }

    /* Forgets one record's earlier steps. For a change saved on the spot
       that the noted shapes no longer fit - a trail reversed, or given a new
       end - where putting old points back would draw it the wrong way round
       or off its room. */
    function forgetUndo(kind, id) {
        for (let i = undoStack.length - 1; i >= 0; i--) {
            undoStack[i].snaps = undoStack[i].snaps.filter(s => !(s.kind === kind && s.id === id));
            if (!undoStack[i].snaps.length) undoStack.splice(i, 1);
        }
        updateDirty();
    }

    function undo() {
        if (drag || marquee) return;
        /* Not while positions are saving (1 Dec 2026, the bug scan): the save had not counted yet, so undo took the thing off the
           pile, the save then wrote the moved position anyway, and the screen and the server disagreed with nothing marked unsaved. */
        if (positionsInFlight) return say("Saving positions. Try undo again in a moment.", "");
        const step = undoStack.pop();
        if (!step) return say("Nothing to undo.", "");
        for (const s of step.snaps) {
            const record = find(s.kind, s.id);
            if (!record) continue;
            for (const key of CARRIED) delete record[key];
            Object.assign(record, JSON.parse(s.before));
            const key = `${s.kind}:${s.id}`;
            // Back to exactly what the server has: off the pile. Otherwise
            // (it was unsaved before, or saved since) it is a change to send.
            if (!s.wasPending && step.saves === saveCount) pending.delete(key);
            else pending.set(key, { kind: s.kind, id: s.id, record });
        }
        view.setData(data);
        view.render();
        restoreSelection();
        drawHandles();
        renderInspector();
        updateDirty();
        say("Undone.", "");
    }

    /* Everything unsaved, thrown away: the pile emptied and the map fetched
       again as the server has it. Asked first, since it cannot itself be
       undone. */
    async function discardUnsaved() {
        if (!pending.size || positionsInFlight || drag || marquee) return;
        const n = pending.size;
        if (!await askFirst(`Put ${n === 1 ? "the one unsaved change" : `all ${n} unsaved changes`} back as they were last saved? This cannot be undone.`, { danger: true })) return;
        pending.clear();
        undoStack.length = 0;
        updateDirty();
        if (await load()) say("Unsaved changes thrown away.", "");
    }

    /* Everything the last pass moved, in one request. Dragging a dozen names
       into place and shaping the trails between them is one thought, and
       there is no reason for it to be twenty-five round trips. The endpoint
       accepts positions only in a bulk write, so this cannot quietly carry
       anything else along with it — see netlify/functions/wizard.js. */
    async function savePositions() {
        if (!pending.size || positionsInFlight) return;
        /* In turn with these records' own saves (24 Dec 2026): a move and a
           Hide pressed together could land in the wrong order, and the older
           place was the one kept. Those already out finish first, and any
           made while this is out wait for it. */
        positionsInFlight = true;
        els.savePositions.disabled = true;
        for (let out; (out = [...pending.keys()].map(k => saving.get(k)).filter(Boolean)).length;) await Promise.all(out);
        if (!pending.size) { positionsInFlight = false; updateDirty(); return; }
        /* A snapshot of exactly what is being sent, per record. The request
           takes a moment, and anything dragged while it is in flight is a
           NEW change: clearing the whole pile afterwards used to throw that
           away with the badge showing nought. Only a record whose fields
           still match what was sent comes off the pile. */
        const sent = new Map();
        const items = [...pending].map(([key, { kind, record }]) => {
            const fields = carriedOf(record);
            sent.set(key, JSON.stringify(fields));
            const base = known.get(key);
            return { kind, id: record.id, ...copyOf(fields), ...(base ? { _baseUpdatedAt: base.updatedAt || "" } : {}) };
        });
        let finished;
        const answered = new Promise(resolve => { finished = resolve; });
        for (const key of sent.keys()) inTurn(key, () => answered);
        try {
            const answer = await ctx.api.saveWizardPositions(ctx.token(), items);
            positionsInFlight = false;
            saveCount++;
            // The new stamp, for every one nobody else had touched (see known).
            if (answer && answer.at) {
                const behind = new Set([...(answer.stale || []), ...(answer.missing || [])].map(i => `${i.kind}:${i.id}`));
                for (const item of items) {
                    const key = `${item.kind}:${item.id}`, now = known.get(key);
                    if (!now || behind.has(key) || (now.updatedAt || "") !== item._baseUpdatedAt) continue;
                    Object.assign(now, copyOf(carriedOf(item)), { updatedAt: answer.at });
                }
            }
            for (const [key, snapshot] of sent) {
                const entry = pending.get(key);
                if (entry && JSON.stringify(carriedOf(entry.record)) === snapshot) pending.delete(key);
            }
            updateDirty();
            /* Ones deleted meanwhile (another tab) are not "saved" (30 Nov
               2026): the server names them now, and they are said apart. */
            const gone = (answer && Array.isArray(answer.missing)) ? answer.missing.length : 0;
            const saved = items.length - gone;
            if (gone) say(`Saved ${saved === 1 ? "one change" : saved + " changes"}; ${gone === 1 ? "one thing was" : gone + " things were"} deleted elsewhere meanwhile and couldn't be saved.`, "bad");
            else say(`Saved ${items.length === 1 ? "one change" : items.length + " changes"}.`, "good");
        } catch (err) {
            positionsInFlight = false;
            updateDirty();
            if (err.status === 401) return ctx.lockOut();
            say("Couldn't save — " + (err.message || "try again."), "bad");
        } finally { finished(); }
    }

    async function saveOne(kind, record) {
        return (await saveOneAnswer(kind, record)).ok;
    }

    /* saveOne, with the failure kept: { ok: true }, or { ok: false, err }.
       For the one caller that has to know HOW it failed — replacing a
       picture, which deletes an upload on a failure and must only do that
       when the server certainly did not keep it. See the imageFile branch
       of onInspectorInput. */
    /* ONE SAVE AT A TIME PER RECORD (30 Nov 2026, the /wizard scan). Each
       save sends the whole record, and two quick changes - two selects, a
       reorder then an add - were two PUTs in flight at once: if the first
       landed last, the server kept the older state while the screen showed
       the newer. Chained per "kind:id", each goes out only when the one
       before has answered, and reads the record as it is THEN - so the last
       edit is always the last write. Secrets chain the same way (saveSecret). */
    const saving = new Map();

    function inTurn(key, task) {
        const before = saving.get(key) || Promise.resolve();
        const run = before.then(task, task);
        const tail = run.catch(() => {});
        saving.set(key, tail);
        tail.then(() => { if (saving.get(key) === tail) saving.delete(key); });
        return run;
    }

    function saveOneAnswer(kind, record) {
        return inTurn(`${kind}:${record.id}`, () => saveOneNow(kind, record));
    }

    async function saveOneNow(kind, record) {
        /* Where it was when the save went out (5 Oct 2026, the bug scan): a
           move made while this was in flight is not in it, so it stays on
           the unsaved pile, as savePositions already does with its own. */
        /* Every carried field, not only the position (26 Oct 2026): a zoom
           band, a size or a turn changed while this was in flight is just as
           unsent, and came off the pile with the position check passing. The
           same comparison savePositions makes. */
        const where = r => JSON.stringify(carriedOf(r));
        const sent = where(record);
        try {
            await putRecord(kind, record);
            saveCount++;
            if (where(record) === sent) pending.delete(`${kind}:${record.id}`);
            updateDirty();
            return { ok: true };
        } catch (err) {
            if (err.status === 401) { ctx.lockOut(); return { ok: false, err }; }
            say("Couldn't save — " + (err.message || "try again."), "bad");
            return { ok: false, err };
        }
    }

    /* A picture this panel uploaded and no longer wants, out of storage.

       The atlas's own copy of deleteImageSafe in js/admin.js — fire and
       forget, but a 401 still locks out rather than failing silently — plus
       one check that one does not need: whether anything else on the map
       still draws it. A layer can be duplicated, and the duplicate points at
       the same file; deleting "the old picture" of one would blank the other.
       The key is read out of the URL the same way admin.js's blobKeyFromUrl
       does, and anything that is not one of ours (an outside URL pasted into
       a field) is left alone. */
    function dropUpload(url) {
        const m = /\/\.netlify\/functions\/image\?key=([^&]+)/.exec(url || "");
        if (!m) return;
        const key = decodeURIComponent(m[1]);
        if (JSON.stringify(data || {}).includes(JSON.stringify(url).slice(1, -1))) return;
        if (!ctx.token()) return;
        /* Never a lockOut (30 Sept 2026), as deleteImageSafe in js/admin.js
           decided for itself: this is background clean-up nobody is waiting
           on, and a 401 from one sent after a sign-out, or with a token a
           password change had just retired, threw the sign-in box up over a
           good session. A 409 is upload.js keeping a picture something else
           still uses, and a 503 it keeping one it could not check — both are
           the right outcome. The next real request finds a dead session. */
        ctx.api.deleteImage(ctx.token(), key).catch(() => { /* kept: see above */ });
    }

    /* Every picture a map record points at, for clearing up after it: a
       room's picture and hover thumbnail (and the label image the public
       page can draw), a layer's image, the map's three sheets. The same
       fields upload.js's in-use check reads for the atlas. */
    const PICTURE_KEYS = ["image", "thumb", "labelImage", "background", "backgroundDetail", "footprint"];
    function picturesOf(record) {
        return PICTURE_KEYS.map(k => record && record[k]).filter(v => typeof v === "string" && v);
    }

    let sayTimer = null;
    function say(message, kind) {
        els.status.textContent = message;
        els.status.dataset.kind = kind || "";
        els.status.hidden = false;
        clearTimeout(sayTimer);
        sayTimer = setTimeout(() => { els.status.hidden = true; }, 4500);
    }

    // ---------- modes ----------

    /* One line each. These sit above the map and are read at a glance or not
       at all — a paragraph there is a paragraph nobody finishes, and the
       things worth knowing get lost inside it. Shortcuts that are not needed
       to get started are left out rather than listed. */
    const MODE_HELP = {
        move: "Double-click to unlock something, then drag it. Shift-drag the parchment to box-select. Arrows nudge.",
        trail: "Click two rooms to join them. Click a trail to select, again to add a bend, double-click a dot to remove it.",
        zoom: "Zoom to where something should appear, select it, set its band. Ghosts are outside their band."
    };

    const LOCKED_HELP = "The whole map is locked. Drag to pan, scroll to zoom.";

    function setMode(next) {
        mode = next;
        els.modes.querySelectorAll("[data-mode]").forEach(btn => {
            const on = btn.dataset.mode === next;
            btn.classList.toggle("active", on);
            btn.setAttribute("aria-pressed", on ? "true" : "false");
        });
        els.help.textContent = locked ? LOCKED_HELP : MODE_HELP[next];
        els.stage.dataset.mode = next;
        trailFrom = null;
        drawHandles();
        renderInspector();
    }

    function setLocked(next) {
        locked = !!next;
        try { localStorage.setItem(LOCK_KEY, locked ? "1" : "0"); } catch (err) { /* private mode */ }
        if (els.lockBtn) {
            els.lockBtn.setAttribute("aria-pressed", locked ? "true" : "false");
            els.lockBtn.classList.toggle("is-on", locked);
            els.lockBtn.textContent = locked ? "🔒 Locked" : "🔓 Unlocked";
            els.lockBtn.title = locked
                ? "Nothing on the map can be dragged. Click to unlock."
                : "Everything can be dragged. Click to lock the map so only panning moves.";
        }
        // The stage carries it too, so the cursor and the handles can say so
        // without every rule having to ask the script.
        if (els.stage) els.stage.dataset.locked = locked ? "true" : "false";
        if (els.help) els.help.textContent = locked ? LOCKED_HELP : MODE_HELP[mode];
        drawHandles();
        renderInspector();
    }

    // ---------- selection ----------

    /* Picking one thing, or adding one to what is already picked.

       `add` is shift or ctrl being held. Adding something already picked
       takes it out again, which is what every other editor does and what
       makes a mis-click recoverable without starting the selection over. */
    function select(kind, id, add) {
        if (!kind) {
            picked = [];
            selected = null;
        } else if (!add) {
            picked = [{ kind, id }];
            selected = { kind, id };
        } else if (isPicked(kind, id)) {
            picked = picked.filter(p => !(p.kind === kind && p.id === id));
            selected = picked.length ? picked[picked.length - 1] : null;
        } else {
            picked = picked.concat([{ kind, id }]);
            selected = { kind, id };
        }
        afterSelectionChange();
    }

    // Replaces the whole selection at once — what the rubber band hands back.
    function selectMany(list) {
        picked = list.slice();
        selected = picked.length ? picked[picked.length - 1] : null;
        afterSelectionChange();
    }

    function afterSelectionChange() {
        restoreSelection();
        drawHandles();
        renderInspector();
        markRoomRows();
    }

    /* The selected room's row lit in the list, without rebuilding the list
       (30 Nov 2026, the /wizard scan): every click on the map rebuilt all
       eighty-odd rows and their listeners just to move one highlight. */
    function markRoomRows() {
        if (!els.roomList) return;
        els.roomList.querySelectorAll(".admin-wiz-row[data-room]").forEach(row => {
            row.classList.toggle("is-selected", !!selected && selected.kind === "room" && selected.id === row.dataset.room);
        });
    }

    /* Re-applies the selection ring after a render has thrown away the
       elements it was on.

       Two classes, not one: everything picked gets .is-picked, and the one
       the inspector is showing also gets .is-selected. With five names
       picked, which one the fields below belong to is otherwise a guess. */
    function restoreSelection() {
        els.canvas.querySelectorAll(".is-selected, .is-picked")
            .forEach(el => el.classList.remove("is-selected", "is-picked"));
        for (const p of picked) {
            const el = view.elementFor(p.kind, p.id);
            if (el) el.classList.add("is-picked");
        }
        markUnlocked();
        if (!selected) return;
        const el = view.elementFor(selected.kind, selected.id);
        if (el) el.classList.add("is-selected");
    }

    /* Marks the things that are NOT locked.

       This way round on purpose. Everything starts locked and most of it
       stays that way, so badging the locked ones would put a mark on all
       ninety-three names and say nothing; badging the loose ones shows you
       at a glance exactly what you have opened up — and, at the end of a
       session, what you have left open.

       Called from restoreSelection because that already runs after every
       render, which is when the elements these classes belong on are new. */
    function markUnlocked() {
        els.canvas.querySelectorAll(".is-unlocked")
            .forEach(el => el.classList.remove("is-unlocked"));
        for (const [kind, list] of [["room", data.rooms], ["path", data.paths], ["layer", data.layers]]) {
            for (const record of list || []) {
                if (isLocked(record)) continue;
                const el = view.elementFor(kind, record.id);
                if (el) el.classList.add("is-unlocked");
            }
        }
    }

    // ---------- dragging ----------

    /* One handler for every kind of drag the editor does — a name, a
       picture, a whole trail, a trail's control point, a picture's corner —
       because they are the same gesture over different records, and five
       copies of "work out how far the pointer moved in map per cent" is five
       chances to get it subtly different.

       Returning false from the engine's onPointerDown is what stops the map
       panning underneath the thing being dragged. A press that lands on the
       parchment returns nothing, and the map pans as usual. */
    let drag = null;

    /* Whether the drag in progress has actually moved anything, and the
       point it started from so that can be judged. A few pixels of slop, so
       a press with an unsteady hand is still a press — the same allowance
       the map itself makes for a pan (see dragMoved in js/wizard-map.js). */
    let dragMoved = false;
    let dragStart = null;
    const DRAG_SLOP = 3;

    /* Set when a drag that MOVED something finishes, and consumed by the
       click that follows it.

       A flag cleared on the next animation frame was the first attempt,
       copying how the map suppresses the click after a pan. It does not
       hold here: measured, the click after dragging a control point arrives
       AFTER that frame has run, so the flag was already false and the click
       went through and cleared the selection — the dot moved, the curve
       followed, and every handle vanished as you let go.

       A flag consumed by the click itself cannot be beaten by timing.
       Cleared again on the next press so that a drag which happens to end
       without a click — dragging a whole trail does — cannot leave it set
       and swallow somebody's next real click. */
    let swallowNextClick = false;

    /* The pointer is captured by the element BEING DRAGGED, not by the map
       frame around it.

       Capture at all, because a drag that runs off the edge of the frame —
       and a name being pulled toward the corner of the map always does —
       otherwise stops dead the moment the pointer leaves.

       And the element rather than the frame, because capture also decides
       where the click that ends the gesture is delivered. Captured by the
       frame, that click arrives with the frame as its target and the thing
       just dragged is not selected afterwards; captured by the element, it
       arrives on the element, and letting go leaves it selected with its
       details open — which is almost always the next thing wanted. */
    function beginDrag(el, e, state) {
        drag = state;
        dragMoved = false;
        dragStart = { x: e.clientX, y: e.clientY };
        el.setPointerCapture(e.pointerId);
        e.preventDefault();
        return false;
    }

    function onPointerDown(e) {
        // A fresh press: whatever the last gesture left behind is finished
        // with. See swallowNextClick for why this cannot be left to lapse.
        swallowNextClick = false;
        if (!ctx.canWrite()) return;

        /* Locked: nothing here claims the press, so it reaches the map and
           pans. Checked before every branch below, including the handles and
           grips — a lock that still let a trail's control point be dragged
           would be a lock nobody trusted.

           That is the whole-map lock. Each thing on the map also has its own,
           and the per-thing checks are in the branches below, at the point
           where the record is known. They work the same way: the branch
           declines the press instead of claiming it, and the press falls
           through to the map. Nothing has to say "this is locked" — the map
           simply pans, which is what the person was trying to do. */
        if (locked) return;

        /* The rubber band. Shift on empty parchment, because shift on
           something is "add that to the selection" and the two gestures have
           to be told apart by what is under the pointer at the start. */
        if (e.shiftKey && mode === "move" && !e.target.closest(".wiz-room, .wiz-layer, .wiz-trail, .wiz-handle, .wiz-grip")) {
            const at = view.screenToPct(e.clientX, e.clientY);
            marquee = { x0: at.x, y0: at.y, x1: at.x, y1: at.y, add: e.ctrlKey || e.metaKey, base: picked.slice() };
            els.stage.setPointerCapture(e.pointerId);
            e.preventDefault();
            drawMarquee();
            return false;
        }

        // A trail's control point, in TRAIL mode.
        const handle = e.target.closest(".wiz-handle");
        if (handle) {
            const path = find("path", handle.dataset.pathId);
            if (!path || isLocked(path)) return;
            const index = Number(handle.dataset.index);
            return beginDrag(handle, e, {
                kind: "handle", path, index,
                from: view.screenToPct(e.clientX, e.clientY),
                origin: path.points[index].slice()
            });
        }

        // A picture's corner grip, for resizing.
        const grip = e.target.closest(".wiz-grip");
        if (grip) {
            const layer = find("layer", grip.dataset.layerId);
            if (!layer || isLocked(layer)) return;
            return beginDrag(grip, e, {
                kind: "resize", record: layer,
                from: view.screenToPct(e.clientX, e.clientY),
                origin: { w: layer.w || 20, h: layer.h || 0 }
            });
        }

        if (mode !== "move") return;

        const target = e.target.closest(".wiz-room, .wiz-layer");
        if (target) {
            const kind = target.dataset.kind;
            const record = find(kind, target.dataset.id);
            /* Locked: let go of the press entirely, so the map pans under
               it as though the name were not there.

               Note what this does NOT stop. Selecting is done by onMapClick,
               which runs on the click at the end of a gesture and ignores
               any gesture that moved — so a locked room can still be
               CLICKED to select it and read it in the inspector, and only
               DRAGGING it does something different. That is the distinction
               worth keeping: locking a thing should stop it being moved by
               accident, not put it out of reach. */
            if (!record || isLocked(record)) return;

            /* Pressing something already picked drags the WHOLE selection.

               Pressing something outside it picks that one instead, first,
               so a stray press does not haul five rooms across the map —
               the same rule a file manager uses, and the one people already
               expect from having dragged icons about. Shift is left alone
               here: that press is adding to the selection, not starting a
               drag. */
            if (!e.shiftKey && !isPicked(kind, record.id)) select(kind, record.id);

            if (picked.length > 1 && isPicked(kind, record.id)) {
                return beginDrag(target, e, {
                    kind: "group",
                    from: view.screenToPct(e.clientX, e.clientY),
                    members: groupOrigins()
                });
            }
            return beginDrag(target, e, {
                kind, record,
                from: view.screenToPct(e.clientX, e.clientY),
                origin: { x: record.x, y: record.y }
            });
        }

        /* A whole trail, grabbed anywhere along it.

           Its points are stored as absolute positions on the sheet, so
           moving the trail means moving all of them by the same amount —
           which is what makes this different from dragging one control
           point, and what you want when a trail is in roughly the right
           shape but the wrong place. */
        const trail = e.target.closest(".wiz-trail");
        if (trail) {
            const path = find("path", trail.dataset.id);
            if (!path || isLocked(path) || !Array.isArray(path.points)) return;
            return beginDrag(trail, e, {
                kind: "trail", record: path,
                from: view.screenToPct(e.clientX, e.clientY),
                origin: path.points.map(p => p.slice())
            });
        }
    }

    /* Where everything picked started, so a group drag can be worked out
       from the original positions on every move rather than accumulating
       small steps — which drifts, and drifts differently for each member. */
    // What a drag may change, as { kind, id }s, for its undo step.
    function dragSubjects(d) {
        if (!d) return [];
        if (d.kind === "handle") return [{ kind: "path", id: d.path.id }];
        if (d.kind === "group") return d.members.map(m => ({ kind: m.kind, id: m.record.id }));
        const kind = d.kind === "resize" ? "layer" : d.kind === "trail" ? "path" : d.kind;
        return d.record ? [{ kind, id: d.record.id }] : [];
    }

    function groupOrigins() {
        return picked.map(p => {
            const record = find(p.kind, p.id);
            // A locked member is left where it is rather than carried along.
            // The rubber band picks up whatever it crosses, locked or not, so
            // without this a box drawn over a corner of the map would drag
            // the locked things in it too.
            if (!record || isLocked(record)) return null;
            return p.kind === "path"
                ? { kind: p.kind, record, points: (record.points || []).map(q => q.slice()) }
                : { kind: p.kind, record, x: record.x, y: record.y };
        }).filter(Boolean);
    }

    function drawMarquee() {
        let box = els.canvas.querySelector(".admin-wiz-marquee");
        if (!marquee) { if (box) box.remove(); return; }
        if (!box) {
            box = document.createElement("div");
            box.className = "admin-wiz-marquee";
            els.canvas.appendChild(box);
        }
        box.style.left = Math.min(marquee.x0, marquee.x1) + "%";
        box.style.top = Math.min(marquee.y0, marquee.y1) + "%";
        box.style.width = Math.abs(marquee.x1 - marquee.x0) + "%";
        box.style.height = Math.abs(marquee.y1 - marquee.y0) + "%";
    }

    // Everything whose position falls inside the band. A trail counts if any
    // of its points do, which is what "lassoing that corner of the map"
    // means when the thing being lassoed is a line rather than a point.
    function insideMarquee() {
        const x0 = Math.min(marquee.x0, marquee.x1), x1 = Math.max(marquee.x0, marquee.x1);
        const y0 = Math.min(marquee.y0, marquee.y1), y1 = Math.max(marquee.y0, marquee.y1);
        const within = (x, y) => x >= x0 && x <= x1 && y >= y0 && y <= y1;
        const hits = [];
        for (const room of data.rooms) if (within(room.x, room.y)) hits.push({ kind: "room", id: room.id });
        for (const layer of data.layers) if (within(layer.x, layer.y)) hits.push({ kind: "layer", id: layer.id });
        for (const path of data.paths) {
            if ((path.points || []).some(p => within(p[0], p[1]))) hits.push({ kind: "path", id: path.id });
        }
        return hits;
    }

    function onPointerMove(e) {
        if (marquee) {
            const at = view.screenToPct(e.clientX, e.clientY);
            marquee.x1 = at.x; marquee.y1 = at.y;
            drawMarquee();
            return;
        }
        if (!drag) return;
        if (!dragMoved && dragStart
            && (Math.abs(e.clientX - dragStart.x) > DRAG_SLOP || Math.abs(e.clientY - dragStart.y) > DRAG_SLOP)) {
            dragMoved = true;
            // The step Undo takes back: noted once, as the drag really starts.
            noteUndo(dragSubjects(drag));
        }
        /* Nothing moves until the pointer is past the slop (30 Nov 2026, the
           /wizard scan). The slop only decided whether the click after it
           was swallowed; every move inside it still shifted the thing a
           hair and put it on the unsaved pile, so a shaky click to select
           an unlocked room moved it. */
        if (!dragMoved) return;
        const at = view.screenToPct(e.clientX, e.clientY);
        const dx = at.x - drag.from.x;
        const dy = at.y - drag.from.y;

        if (drag.kind === "handle") {
            drag.path.points[drag.index] = [
                round(clamp(drag.origin[0] + dx)),
                round(clamp(drag.origin[1] + dy))
            ];
            redrawTrail(drag.path);
            markMoved("path", drag.path.id);
            return;
        }

        if (drag.kind === "resize") {
            const layer = drag.record;
            layer.w = Math.max(1, round(drag.origin.w + dx * 2));
            if (drag.origin.h) layer.h = Math.max(1, round(drag.origin.h + dy * 2));
            applyLayerBox(layer);
            markMoved("layer", layer.id);
            return;
        }

        if (drag.kind === "trail") {
            drag.record.points = drag.origin.map(([px, py]) =>
                [round(clamp(px + dx)), round(clamp(py + dy))]);
            redrawTrail(drag.record);
            markMoved("path", drag.record.id);
            return;
        }

        /* Everything picked, by the same amount.

           Trails move whole — every point — because a trail caught up in a
           group drag is being carried along with its rooms, and a trail that
           kept its bends where they were while its ends moved would come out
           a different shape. A trail pinned to a room that is ALSO in the
           selection would otherwise be moved twice, once here and once by
           followRoom below, so followRoom is not called during a group. */
        if (drag.kind === "group") {
            for (const m of drag.members) {
                if (m.kind === "path") {
                    m.record.points = m.points.map(([px, py]) =>
                        [round(clamp(px + dx)), round(clamp(py + dy))]);
                    redrawTrail(m.record);
                    markMoved("path", m.record.id);
                    continue;
                }
                m.record.x = round(clamp(m.x + dx));
                m.record.y = round(clamp(m.y + dy));
                const el = view.elementFor(m.kind, m.record.id);
                if (el) { el.style.left = m.record.x + "%"; el.style.top = m.record.y + "%"; }
                markMoved(m.kind, m.record.id);
            }
            // Trails hanging off a moved room. Ones already carried by the
            // group are skipped, or their ends would be moved a second time
            // and the trail would stretch away from its own room.
            const carried = new Set(drag.members.filter(m => m.kind === "path").map(m => m.record.id));
            for (const m of drag.members) {
                if (m.kind === "room") followRoom(m.record, carried);
            }
            return;
        }

        drag.record.x = round(clamp(drag.origin.x + dx));
        drag.record.y = round(clamp(drag.origin.y + dy));
        const el = view.elementFor(drag.kind, drag.record.id);
        if (el) {
            el.style.left = drag.record.x + "%";
            el.style.top = drag.record.y + "%";
        }
        /* A trail whose end is pinned to this room follows it. Otherwise
           moving a name leaves its footprints behind, walking to where it
           used to be — and the only way back is to drag every point by hand.
           Only the END point moves; the bends in the middle are somebody's
           deliberate shaping of the curve and are not this drag's to undo. */
        if (drag.kind === "room") followRoom(drag.record);
        markMoved(drag.kind, drag.record.id);
    }

    /* A trail follows the room that moved, bends and all.

       It used to move only the END point and leave every bend exactly where
       it was. Drag a room a third of the way across the sheet and its trail
       stayed nailed to a bend in the old place, so what had been a gentle
       curve became a hairpin going out and back — the further the room went,
       the worse the kink, and the only cure was to drag every point by hand
       afterwards.

       So the move is shared along the trail instead: the end that is
       attached takes all of it, the far end takes none, and everything
       between takes a share by how far along it sits. That is the same
       thing a piece of string does when you pick up one end of it — the
       shape near your hand comes with you, the shape at the other end
       stays put — and it keeps the curve the shape somebody drew.

       The far end is left alone on purpose: it belongs to a room that has
       not moved, and dragging it would detach the trail from that one.

       A LOCKED TRAIL FOLLOWS TOO, on purpose (noted 30 Nov 2026, the
       /wizard scan). Its lock is against the trail being dragged or
       reshaped by itself; a trail left behind by a room somebody chose to
       move would no longer touch that room, which no lock is meant to
       protect. */
    function followRoom(room, skip) {
        for (const path of data.paths) {
            if (!Array.isArray(path.points) || path.points.length < 2) continue;
            if (skip && skip.has(path.id)) continue;

            const pts = path.points;
            const last = pts.length - 1;
            let moved = false;

            // `weight` runs 1 at the attached end to 0 at the other.
            const drag = (endIndex) => {
                const dx = room.x - pts[endIndex][0];
                const dy = room.y - pts[endIndex][1];
                if (!dx && !dy) return;
                for (let i = 0; i <= last; i++) {
                    const along = endIndex === 0 ? i / last : (last - i) / last;
                    const weight = 1 - along;
                    if (!weight) continue;
                    pts[i] = [
                        round(clamp(pts[i][0] + dx * weight)),
                        round(clamp(pts[i][1] + dy * weight))
                    ];
                }
                // Pinned exactly, rather than left to the arithmetic above —
                // a rounding error here is a trail that does not quite touch
                // its own room.
                pts[endIndex] = [room.x, room.y];
                moved = true;
            };

            if (path.from === room.id) drag(0);
            if (path.to === room.id) drag(last);

            if (moved) {
                redrawTrail(path);
                markMoved("path", path.id);
            }
        }
    }

    function onPointerUp() {
        if (marquee) {
            const band = marquee;
            const hits = insideMarquee();
            marquee = null;
            drawMarquee();
            /* A band that caught nothing clears the selection, unless it was
               being added to — dragging a box over empty paper is how you
               deselect everything without hunting for a bare patch to click. */
            if (band.add) {
                const merged = band.base.slice();
                for (const h of hits) if (!merged.some(p => p.kind === h.kind && p.id === h.id)) merged.push(h);
                selectMany(merged);
            } else {
                selectMany(hits);
            }
            if (hits.length) say(`${hits.length} picked. Drag any one of them to move them together.`, "");
            runDeferredLoad();
            return;
        }
        if (!drag) return;
        drag = null;
        dragStart = null;
        // Handed to the click that is about to arrive; see swallowNextClick.
        if (dragMoved) swallowNextClick = true;
        dragMoved = false;
        // The marks on every other element, once, now the drag is over (see
        // redrawTrail).
        restoreSelection();
        drawHandles();
        renderInspector();
        runDeferredLoad();
    }

    /* A RELOAD THAT LANDS MID-DRAG WAITS FOR THE DRAG (30 Nov 2026, the
       /wizard scan). load() swaps every record for a fresh object, and a
       room save, a secret added or a sign-in finishing while something was
       being dragged left the drag moving the old objects - it looked right,
       and what got saved was the fresh record that had not moved. So a
       load() asked for during a drag or a rubber band is held until the
       pointer comes up, and whoever asked for it is answered then. */
    let deferredLoad = null;

    function runDeferredLoad() {
        if (!deferredLoad || drag || marquee) return;
        const waiting = deferredLoad;
        deferredLoad = null;
        load().then(r => waiting.forEach(done => done(r)), () => waiting.forEach(done => done(undefined)));
    }

    /* Redraws one trail in place rather than re-rendering the whole map —
       every pointermove during a drag calls this.

       The laying itself belongs to the engine (see redrawTrail in
       js/wizard-map.js): how a trail is drawn is exactly the thing the
       editor must not have its own opinion about, or a trail shaped here
       would come out differently on the page. All this adds is moving the
       handles to match.

       During a drag only THIS trail's marks are put back (30 Nov 2026, the
       /wizard scan): restoreSelection walks the whole canvas and all ~180
       records, and a group drag ran it for every attached trail on every
       pointermove. onPointerUp runs the full one once at the end. */
    function redrawTrail(path) {
        view.redrawTrail(path);
        syncHandles(path);
        if (drag) markOne("path", path.id);
        else restoreSelection();
    }

    // The editor's marks on one element, as restoreSelection would set them.
    function markOne(kind, id) {
        const el = view.elementFor(kind, id);
        if (!el) return;
        el.classList.toggle("is-unlocked", !isLocked(find(kind, id)));
        el.classList.toggle("is-picked", isPicked(kind, id));
        el.classList.toggle("is-selected", !!selected && selected.kind === kind && selected.id === id);
    }

    // Position, size and every look setting, straight through the engine so
    // the editor and the page can never disagree about what a picture looks
    // like. See redrawLayer in js/wizard-map.js.
    function applyLayerBox(layer) {
        view.redrawLayer(layer);
        positionGrip(layer);
    }

    // ---------- trail handles and layer grips ----------

    /* The dots you drag to bend a trail, plus a thin line through them so
       the shape is legible while the footprints catch up. Only ever drawn
       for the SELECTED trail: ninety trails' worth of handles at once is a
       screen of confetti, none of which is the one being worked on. */
    function drawHandles() {
        els.handles.innerHTML = "";
        /* A locked thing draws nothing to grab. Dots and grips that cannot
           be dragged are worse than none: they say the thing is ready to be
           shaped, and the only way to discover otherwise is to try. */
        if (selected && isLocked(find(selected.kind, selected.id))) return;
        if (selected && selected.kind === "layer") return drawGrip(find("layer", selected.id));
        /* Shown whenever a trail is selected, in any mode — not only in
           Trails mode as before. Selecting a trail and finding no way to
           shape it until you notice there is a mode switch is a bad
           surprise, and the handles cost nothing when nothing is selected.
           Their own pointerdown branch runs ahead of the mode check, so
           dragging one shapes the curve even in Move mode, where dragging
           the trail itself moves the whole thing. */
        if (!selected || selected.kind !== "path") return;
        const path = find("path", selected.id);
        if (!path || !Array.isArray(path.points)) return;

        const map = view.getMap();
        const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
        svg.setAttribute("class", "wiz-handle-line");
        svg.setAttribute("viewBox", `0 0 ${map.width} ${map.height}`);
        svg.setAttribute("preserveAspectRatio", "none");
        const line = document.createElementNS("http://www.w3.org/2000/svg", "polyline");
        line.setAttribute("points", path.points
            .map(([x, y]) => `${(x / 100) * map.width},${(y / 100) * map.height}`).join(" "));
        svg.appendChild(line);
        els.handles.appendChild(svg);

        path.points.forEach(([x, y], index) => {
            const dot = document.createElement("button");
            dot.type = "button";
            dot.className = "wiz-handle";
            dot.dataset.pathId = path.id;
            dot.dataset.index = index;
            dot.style.left = x + "%";
            dot.style.top = y + "%";
            // The two ends are what a trail RUNS BETWEEN, and moving one by
            // hand is usually a mistake — they follow their rooms. Marked so
            // they read differently rather than made undraggable: a trail
            // with an unnamed end has no room to follow, and that end is the
            // only way to place it.
            if (index === 0 || index === path.points.length - 1) dot.classList.add("is-end");
            dot.title = index === 0 ? "Start" : index === path.points.length - 1 ? "End" : "Bend — double-click to remove";
            // Named for a screen reader, not only by its tooltip (30 Nov 2026,
            // the /wizard scan).
            dot.setAttribute("aria-label", index === 0 ? "Start of the trail"
                : index === path.points.length - 1 ? "End of the trail"
                : `Bend ${index} of ${path.points.length - 2}`);
            els.handles.appendChild(dot);
        });
    }

    // The corner you drag to resize a picture. One, at the bottom right,
    // resizing about the centre — which is where the picture is anchored,
    // so a grip that resized about a corner would move it as well.
    function drawGrip(layer) {
        if (!layer) return;
        const grip = document.createElement("button");
        grip.type = "button";
        grip.className = "wiz-grip";
        grip.dataset.layerId = layer.id;
        grip.title = "Drag to resize";
        els.handles.appendChild(grip);
        positionGrip(layer);
    }

    function positionGrip(layer) {
        const grip = els.handles.querySelector(".wiz-grip");
        if (!grip || !layer) return;
        const el = view.elementFor("layer", layer.id);
        const map = view.getMap();
        const halfW = el ? (el.offsetWidth / 2 / map.width * 100) : (layer.w || 20) / 2;
        const halfH = el ? (el.offsetHeight / 2 / map.height * 100) : 6;
        grip.style.left = (layer.x + halfW) + "%";
        grip.style.top = (layer.y + halfH) + "%";
    }

    /* Moves the handles to match the points, WITHOUT rebuilding them.

       The distinction is load-bearing rather than an optimisation. A handle
       drag captures the pointer on the handle itself (see beginDrag), and
       every frame of that drag redraws the trail — so a redraw that threw
       the dots away and made new ones would destroy the element holding the
       capture, and the drag would stop after a single pixel.

       A full rebuild is only right when the NUMBER of points has changed — a
       bend added or removed — which is exactly when nothing is being
       dragged. */
    function syncHandles(path) {
        if (!selected || selected.kind !== "path" || selected.id !== path.id) return;
        const dots = els.handles.querySelectorAll(".wiz-handle");
        if (dots.length !== path.points.length) return drawHandles();
        path.points.forEach(([x, y], i) => {
            dots[i].style.left = x + "%";
            dots[i].style.top = y + "%";
        });
        const line = els.handles.querySelector(".wiz-handle-line polyline");
        if (line) {
            const map = view.getMap();
            line.setAttribute("points", path.points
                .map(([x, y]) => `${(x / 100) * map.width},${(y / 100) * map.height}`).join(" "));
        }
    }

    // ---------- clicks on the map ----------

    function onMapClick(e) {
        /* The padlock is a control sitting on the map, not part of it. Its
           own handler does the work; everything below would only take the
           selection away from the thing it belongs to. */
        if (e.target.closest(".admin-wiz-lockpop")) return;
        // Any other click puts it away — including the one that starts a
        // double-click, which showLockPop then puts back.
        hideLockPop();

        if (view.wasDrag()) return;

        /* A gesture that MOVED something is not a click on it.

           Every drag here ends with a click event, and this handler was
           acting on all of them. Two things went wrong because of it, and
           the first is why dragging a control point looked broken: a handle
           lives in the handles layer, not inside .wiz-trail, so the click
           ending its drag matched nothing here and fell through to "clicked
           bare parchment" — which deselects. You dragged a dot, the curve
           followed, and then every dot vanished as you let go.

           The second arrived with add-a-bend: dragging a selected trail to
           reposition it ended with a click ON that trail, which is now the
           gesture for adding a bend — so moving a trail dropped a new point
           into it every time.

           view.wasDrag() does not cover either, and cannot: the map's own
           drag tracking never starts for these, because onPointerDown
           returns false to stop the map panning underneath them. So the
           editor keeps its own flag for its own drags. */
        if (swallowNextClick) { swallowNextClick = false; return; }
        if (dragMoved) return;

        // A press on a control point or a picture's grip is the start of a
        // drag, never a selection — even when it turns out to be a still one.
        if (e.target.closest(".wiz-handle, .wiz-grip")) return;
        const room = e.target.closest(".wiz-room");
        const trail = e.target.closest(".wiz-trail");
        const layer = e.target.closest(".wiz-layer");

        // Shift or ctrl adds to the selection instead of replacing it.
        const addToSelection = e.shiftKey || e.ctrlKey || e.metaKey;

        /* Clicking a trail that is ALREADY selected drops a new bend at that
           spot, and does it in every mode.

           Adding a bend used to mean being in Trails mode and hitting the
           thin guide line drawn between the dots — which is a thing you
           have to be told about and then aim at. Now the rule is the one
           anybody would guess: select the trail, then click along it
           wherever you want it to turn. Click it again somewhere else for
           another bend, as many as you like.

           Only the SELECTED trail, so clicking a different one still
           selects that one rather than quietly reshaping this one; and
           never while locked, or the lock would have a hole in it. */
        // Not the second click of a double-click (5 Oct 2026, the bug scan):
        // double-clicking a trail to lock it also dropped a bend on it.
        const onSelectedTrail = selected && selected.kind === "path" && !locked && !addToSelection && e.detail < 2
            && !isLocked(find("path", selected.id))
            && (e.target.closest(".wiz-handle-line") || (trail && trail.dataset.id === selected.id));

        if (mode === "trail") {
            if (room) return pickForTrail(room.dataset.id);
            if (onSelectedTrail) return addBendAt(e.clientX, e.clientY);
            if (trail) return select("path", trail.dataset.id, addToSelection);
            return select(null);
        }

        /* Locked things are inert to a plain click: no selection, no
           inspector, nothing. The press already fell through to the map and
           panned it; this is the click at the end of that same gesture, and
           it should do as little.

           Returning rather than falling through to the deselect at the
           bottom, on purpose. Treating a locked room as though it were bare
           parchment would CLEAR the selection, so clicking one while working
           on something else would quietly throw that work's selection away —
           a locked thing should be incapable of doing anything, including
           that.

           Double-click is the way back in: it selects the thing and offers
           its padlock. Shift-dragging a box across bare parchment also still
           picks up whatever it crosses, locked or not, which is what keeps
           choosing a dozen rooms for a secret from meaning a dozen
           double-clicks.

           Only in this mode. Trails mode clicks rooms to say which two a new
           trail runs between, which moves nothing and is not what a lock is
           protecting against — locking every room would otherwise mean no
           new trail could be laid at all without unlocking both of its
           ends. */
        const hit = room || trail || layer;
        if (hit) {
            const hitKind = hit === trail ? "path" : hit.dataset.kind;
            if (isLocked(find(hitKind, hit.dataset.id))) return;
        }

        if (onSelectedTrail) return addBendAt(e.clientX, e.clientY);

        if (room) return select("room", room.dataset.id, addToSelection);
        if (layer) return select("layer", layer.dataset.id, addToSelection);
        if (trail) return select("path", trail.dataset.id, addToSelection);
        // A plain click on bare parchment clears; a shift-click does not, or
        // every near miss while building a selection would undo it.
        if (!addToSelection) select(null);
    }

    async function pickForTrail(roomId) {
        if (!ctx.canWrite()) return;
        if (!trailFrom) {
            trailFrom = roomId;
            const el = view.elementFor("room", roomId);
            if (el) el.classList.add("is-trail-from");
            say("Now click the room this one leads to.", "");
            return;
        }
        if (trailFrom === roomId) {
            const el = view.elementFor("room", roomId);
            if (el) el.classList.remove("is-trail-from");
            trailFrom = null;
            return;
        }
        const from = find("room", trailFrom);
        const to = find("room", roomId);
        const startEl = view.elementFor("room", trailFrom);
        if (startEl) startEl.classList.remove("is-trail-from");
        trailFrom = null;
        if (!from || !to) return;
        // One trail between any two rooms, either way round (30 Nov 2026,
        // the /wizard scan): a second click-pair drew a second trail over
        // the first.
        if (data.paths.some(p => (p.from === from.id && p.to === to.id) || (p.from === to.id && p.to === from.id))) {
            return say("Those two are already joined.", "");
        }

        /* A new trail is a line between the two rooms with one bend in the
           middle. The bend is not decoration: a two-point trail is straight
           and there is nothing to take hold of to make it anything else, so
           every trail starts with somewhere to pull. */
        const mid = [round((from.x + to.x) / 2), round((from.y + to.y) / 2)];
        try {
            const created = await createItem("path", from.id + ">" + to.id, {
                from: from.id, to: to.id,
                points: [[from.x, from.y], mid, [to.x, to.y]]
            });
            putIn("path", created);
            view.setData(data);
            view.render();
            select("path", created.id);
            say(`Trail laid from ${from.name} to ${to.name}.`, "good");
        } catch (err) {
            if (err.status === 401) return ctx.lockOut();
            say("Couldn't lay that trail — " + (err.message || "try again."), "bad");
        }
    }

    // Inserts a bend into the selected trail where it was clicked, between
    // whichever two existing points that spot falls between.
    /* The bend the last click dropped, kept for a moment in case that click
       was the first half of a double-click (26 Oct 2026). See
       undoClickBend. */
    let lastBend = null;

    function addBendAt(clientX, clientY) {
        /* Not for a view-only account (30 Nov 2026, the /wizard scan): it
           got bends, and "unsaved changes" the server would refuse. */
        if (!ctx.canWrite() || !selected) return;
        const path = find("path", selected.id);
        if (!path || !Array.isArray(path.points) || path.points.length < 2) return;
        lastBend = {
            pathId: path.id,
            points: path.points.map(p => p.slice()),
            wasPending: pending.has(`path:${path.id}`),
            x: clientX, y: clientY, at: performance.now()
        };
        const at = view.screenToPct(clientX, clientY);
        let bestAt = 1;
        let best = Infinity;
        for (let i = 1; i < path.points.length; i++) {
            const d = pointToSegment(at, path.points[i - 1], path.points[i]);
            if (d < best) { best = d; bestAt = i; }
        }
        noteUndo([{ kind: "path", id: path.id }]);
        path.points.splice(bestAt, 0, [round(at.x), round(at.y)]);
        redrawTrail(path);
        markMoved("path", path.id);
        // The panel states how many points the trail has, and it had just
        // become wrong — it still read 3 with four dots on the map.
        renderInspector();
    }

    function pointToSegment(p, a, b) {
        const vx = b[0] - a[0], vy = b[1] - a[1];
        const len = vx * vx + vy * vy;
        const t = len ? Math.max(0, Math.min(1, ((p.x - a[0]) * vx + (p.y - a[1]) * vy) / len)) : 0;
        return Math.hypot(p.x - (a[0] + vx * t), p.y - (a[1] + vy * t));
    }

    /* ---------- the padlock ----------

       Double-clicking anything on the map puts a single button beside it
       that locks or unlocks that one thing.

       Beside it, on the map, rather than in the inspector below: the whole
       reason a thing is locked is that you are looking at the map and do not
       want it to move, so the moment you want it to move is a moment you are
       looking at the map. A lock control in a panel underneath would mean
       finding the panel, finding the record in it, and looking back up to
       see whether the right thing had come loose.

       It is positioned in the STAGE rather than the canvas, so it is a
       constant size at every zoom — a padlock that shrinks with the map is a
       padlock you cannot press when zoomed out. */
    let lockPop = null;
    let lockPopFor = null;

    function hideLockPop() {
        lockPopFor = null;
        if (lockPop) lockPop.hidden = true;
    }

    function showLockPop(kind, record, clientX, clientY) {
        if (!lockPop || !els.stage) return;
        lockPopFor = { kind, id: record.id };
        const shut = isLocked(record);
        const btn = lockPop.querySelector("button");
        btn.textContent = shut ? "🔒 Locked — unlock it" : "🔓 Unlocked — lock it";
        btn.className = shut ? "admin-action-pill" : "admin-action-pill admin-pill-solid";
        lockPop.hidden = false;

        /* Placed where the pointer is, then pulled back inside the stage if
           that would hang it off an edge. Measured after it is visible,
           because a hidden element has no width to work from. */
        const box = els.stage.getBoundingClientRect();
        const size = lockPop.getBoundingClientRect();
        const x = Math.max(6, Math.min(box.width - size.width - 6, clientX - box.left - size.width / 2));
        const y = Math.max(6, Math.min(box.height - size.height - 6, clientY - box.top + 14));
        lockPop.style.left = `${x}px`;
        lockPop.style.top = `${y}px`;
    }

    /* Double-clicking a trail that is already selected (26 Oct 2026). The
       second click of a double-click is kept from adding a bend (e.detail in
       onMapClick), but the FIRST had already added one — a click on the
       selected trail is how a bend is made — and its new dot then sat under
       the pointer, so the double-click landed on that dot and took it out
       again: the shape came back, the trail stayed on the unsaved pile with
       nothing changed, and the padlock never appeared. The bend is put back
       exactly as it was, pile included, and the trail's padlock offered as
       for anything else. Only for a double-click at the spot the bend went
       in, a moment after it. */
    function undoClickBend(e) {
        const bend = lastBend;
        lastBend = null;
        if (!bend || performance.now() - bend.at > 800) return null;
        if (Math.hypot(e.clientX - bend.x, e.clientY - bend.y) > 6) return null;
        const path = find("path", bend.pathId);
        if (!path) return null;
        path.points = bend.points;
        redrawTrail(path);
        if (!bend.wasPending) {
            pending.delete(`path:${path.id}`);
            updateDirty();
        }
        // And its undo step with it: there is nothing left to take back.
        dropLastUndoIfUnchanged();
        return path;
    }

    function onMapDoubleClick(e) {
        if (!ctx.canWrite()) return;
        // A double-click on the padlock itself is two presses of it, which
        // its own click handler has dealt with; it is not a double-click on
        // the map behind it (30 Nov 2026, the /wizard scan).
        if (e.target.closest(".admin-wiz-lockpop")) return;

        const unbent = undoClickBend(e);
        if (unbent) {
            select("path", unbent.id);
            showLockPop("path", unbent, e.clientX, e.clientY);
            e.preventDefault();
            return;
        }

        /* A trail's control point: double-clicking one removes it, which is
           the older meaning of this gesture and stays as it was. Only
           reachable on an unlocked trail in the first place, since a locked
           one draws no handles. */
        const handle = e.target.closest(".wiz-handle");
        if (handle) {
            const path = find("path", handle.dataset.pathId);
            const index = Number(handle.dataset.index);
            if (!path) return;
            // The locks cover bends too (5 Oct 2026, the bug scan).
            if (locked || isLocked(path)) return say(locked ? "The map is locked. Unlock it to change trails." : "That trail is locked.", "");
            if (path.points.length <= 2) return say("A trail needs at least two points.", "bad");
            if (index === 0 || index === path.points.length - 1) {
                return say("That is an end of the trail — it follows its room. Repoint it below instead.", "");
            }
            noteUndo([{ kind: "path", id: path.id }]);
            path.points.splice(index, 1);
            redrawTrail(path);
            markMoved("path", path.id);
            return;
        }

        /* Anything else on the map: the padlock for that one thing.

           This is also the only way to take hold of something locked — a
           locked room lets a single click straight through to the map, so
           double-click has to both select it and offer the lock, or there
           would be no route back to a thing once it was shut. */
        const target = e.target.closest(".wiz-room, .wiz-layer, .wiz-trail");
        if (!target) return hideLockPop();
        const kind = target.classList.contains("wiz-trail") ? "path" : target.dataset.kind;
        const record = find(kind, target.dataset.id);
        if (!record) return hideLockPop();

        select(kind, record.id);
        showLockPop(kind, record, e.clientX, e.clientY);
        e.preventDefault();
    }

    // ---------- the inspector ----------

    const STATUS_OPTIONS = [
        ["", "— none —"],
        ["entrance", "The way in"],
        ["unwalked", "Not walked yet (??)"],
        ["gone", "Gone"],
        ["secret", "Secret"],
        ["unnamed", "Not named yet"]
    ];

    function field(label, html, narrow) {
        return `<label class="admin-field${narrow ? " admin-wiz-narrow" : ""}"><span>${label}</span>${html}</label>`;
    }

    function num(name, value, step, extra) {
        // value escaped: it is a stored field, and the endpoint keeps what it
        // is sent rather than coercing it to a number (see the room form).
        return `<input type="number" step="${step}" data-set="${name}" value="${esc(value == null ? "" : value)}" ${extra || ""}>`;
    }

    /* What is selected, and everything worth changing while looking at the
       map rather than in a form somewhere else. Everything else about a room
       — its picture, what it was, what is written about it — is the room
       form, because none of that is a question you answer by looking at
       where it sits. */
    /* What the inspector says when more than one thing is picked.

       Deliberately NOT the ordinary fields with the values blanked out. Five
       rooms have five positions and no shared one, so a position field there
       either lies or does nothing; what a selection of five actually has is
       a count, and the handful of operations that mean something applied to
       all of them at once. Those, and a way out. */
    function renderMultiInspector() {
        const counts = { room: 0, path: 0, layer: 0 };
        for (const p of picked) counts[p.kind]++;
        const parts = [];
        if (counts.room) parts.push(counts.room === 1 ? "1 room" : `${counts.room} rooms`);
        if (counts.path) parts.push(counts.path === 1 ? "1 trail" : `${counts.path} trails`);
        if (counts.layer) parts.push(counts.layer === 1 ? "1 picture" : `${counts.layer} pictures`);

        els.inspector.hidden = false;
        els.inspector.innerHTML = `
            <div class="admin-wiz-inspector-head">
                <div>
                    <p class="admin-wiz-inspector-kind">${picked.length} picked</p>
                    <h4>${esc(parts.join(", "))}</h4>
                </div>
                <div class="admin-wiz-inspector-actions">
                    <button type="button" class="admin-action-pill" data-act="multi-hide">Hide them</button>
                    <button type="button" class="admin-action-pill" data-act="multi-show">Show them</button>
                    <button type="button" class="admin-action-pill" data-act="multi-none">Pick none</button>
                </div>
            </div>
            <p class="admin-hint">Drag any one of them to move the whole group. Arrow keys nudge them
                together, shift+arrows further. Shift-click to add or remove one; shift-drag on bare
                parchment to draw a box round several.</p>
            ${counts.room > 1 ? `
            <div class="admin-wiz-band-row">
                <span class="admin-hint">Line them up:</span>
                <button type="button" class="admin-action-pill" data-act="align-x">Same column</button>
                <button type="button" class="admin-action-pill" data-act="align-y">Same row</button>
                <button type="button" class="admin-action-pill" data-act="spread-x">Space out across</button>
                <button type="button" class="admin-action-pill" data-act="spread-y">Space out down</button>
            </div>` : ""}
        `;
    }

    function renderInspector() {
        if (picked.length > 1) return renderMultiInspector();
        if (!selected) {
            els.inspector.hidden = true;
            els.inspector.innerHTML = "";
            return;
        }
        const record = find(selected.kind, selected.id);
        if (!record) { els.inspector.hidden = true; return; }

        // Where a glide is going, which is what the band buttons now store
        // (30 Nov 2026, the /wizard scan).
        const zoom = view.getTargetZoom ? view.getTargetZoom() : view.getZoom();
        const kindName = selected.kind === "path" ? "Trail" : selected.kind === "layer" ? "Picture" : "Room";
        const title = selected.kind === "room" ? view.fullName(record)
            : selected.kind === "layer" ? (record.name || "Untitled picture")
                : trailTitle(record);

        els.inspector.hidden = false;
        els.inspector.innerHTML = `
            <div class="admin-wiz-inspector-head">
                <div>
                    <p class="admin-wiz-inspector-kind">${esc(kindName)}</p>
                    <h4>${esc(title)}</h4>
                </div>
                <div class="admin-wiz-inspector-actions">
                    <!-- Hiding is the everyday action here and deleting the
                         rare one, so hiding gets a plain button beside the
                         name. Hiding a room takes its trails with it — see
                         trailHidden in js/wizard-map.js. -->
                    <button type="button" class="admin-action-pill${record.hidden ? " is-on" : ""}" data-act="hide">${record.hidden ? "Hidden — show it" : "Hide"}</button>
                    ${selected.kind === "room" ? `<button type="button" class="admin-action-pill admin-edit-btn" data-act="edit">Edit details</button>` : ""}
                    <button type="button" class="admin-action-pill" data-act="centre">Centre on it</button>
                    <button type="button" class="admin-action-pill admin-delete-btn" data-act="delete">Delete</button>
                </div>
            </div>

            <div class="admin-wiz-inspector-grid">
                ${selected.kind === "path" ? "" : positionFields(record)}
                ${selected.kind === "room" ? roomFields(record) : ""}
                ${selected.kind === "path" ? trailFields(record) : ""}
                ${selected.kind === "layer" ? layerFields(record) : ""}
                ${field("Appears from", num("fromZoom", record.fromZoom, "0.1", 'min="1" placeholder="always"'), true)}
                ${field("Hidden past", num("toZoom", record.toZoom, "0.1", 'min="1" placeholder="never"'), true)}
            </div>

            <div class="admin-wiz-band-row">
                <span class="admin-hint">You are at <strong>${(zoom * 100).toFixed(0)}%</strong>.</span>
                <button type="button" class="admin-action-pill" data-band="from">Appears from here</button>
                <button type="button" class="admin-action-pill" data-band="to">Hidden past here</button>
                <button type="button" class="admin-action-pill" data-band="clear">Always visible</button>
            </div>

            ${selected.kind === "path" ? trailEndsHtml(record) : ""}
        `;
    }

    function positionFields(record) {
        return field("Across (%)", num("x", record.x, "0.1", 'min="0" max="100"'), true)
            + field("Down (%)", num("y", record.y, "0.1", 'min="0" max="100"'), true);
    }

    function roomFields(record) {
        return field("Size", num("size", record.size == null ? 1 : record.size, "0.05", 'min="0.2" max="6"'), true)
            + field("Rotation", num("rotation", record.rotation || 0, "1", 'min="-180" max="180"'), true)
            + field("Floor / area", `<input type="text" data-set="floor" value="${esc(record.floor || "")}">`, true)
            + field("Status", `<select data-set="status">${STATUS_OPTIONS
                .map(([v, l]) => `<option value="${v}"${(record.status || "") === v ? " selected" : ""}>${l}</option>`).join("")}</select>`, true);
    }

    /* A trail's own settings, and the one that matters most is the first:
       whether this connection is walked or ruled. The builder decides it
       from the two rooms — a route between junctions is walked, a door into
       a dead end is a stroke — and this is where that can be overruled for
       any single one of them. */
    /* How far a trail bows out from the straight line between its two ends,
       as a percentage of the sheet, positive one way and negative the other.

       There is already a way to shape a trail — drag its control points —
       and it is the right tool for a curve that has to go round something.
       It is a poor tool for "that one is a bit flat": you have to find the
       middle dot, work out which way perpendicular is, and drag. A single
       number does that in one move, and reading it off the existing points
       rather than storing it means it stays true for a trail shaped by hand
       and for one that has never been touched. */
    // What a trail falls back to when it has no gap of its own. Matches
    // DEFAULT_LABEL_GAP in js/wizard-map.js, which is the one that actually
    // draws — this only fills in the placeholder text.
    function mapGapDefault() {
        const g = Number(data.map && data.map.labelGap);
        return Number.isFinite(g) && g >= 0 ? g : 0.34;
    }

    function bendOf(path) {
        const pts = path.points || [];
        if (pts.length < 3) return 0;
        const a = pts[0], b = pts[pts.length - 1];
        const mid = pts[Math.floor(pts.length / 2)];
        const dx = b[0] - a[0], dy = b[1] - a[1];
        const len = Math.hypot(dx, dy) || 1;
        // Signed distance of the middle point from the chord: positive to
        // one side, negative to the other, which is what makes a single
        // slider able to bow it either way.
        return round(((mid[0] - (a[0] + b[0]) / 2) * -dy + (mid[1] - (a[1] + b[1]) / 2) * dx) / len);
    }

    /* Rebuilds the trail as its two ends and one bend of the given depth.

       This throws away any extra points somebody has placed by hand, and
       says so on the control — a bend is a whole-shape decision, and there
       is no sensible way to apply one to a curve with five bends in it
       already without inventing a different curve anyway. */
    function setBend(path, amount) {
        const pts = path.points || [];
        if (pts.length < 2) return;
        const a = pts[0], b = pts[pts.length - 1];
        const dx = b[0] - a[0], dy = b[1] - a[1];
        const len = Math.hypot(dx, dy) || 1;
        path.points = [
            a,
            [round((a[0] + b[0]) / 2 - (dy / len) * amount),
             round((a[1] + b[1]) / 2 + (dx / len) * amount)],
            b
        ];
    }

    function trailFields(record) {
        const style = record.style || "walk";
        const from = record.from ? find("room", record.from) : null;
        const to = record.to ? find("room", record.to) : null;
        // Named by where they actually go, not "forwards" and "backwards" —
        // which end is which is not something anybody can tell by looking.
        const there = to ? `to ${to.name}` : "to the far end";
        const back = from ? `to ${from.name}` : "to the near end";
        const opt = (v, label) => `<option value="${v}"${style === v ? " selected" : ""}>${esc(label)}</option>`;
        return field("Drawn as", `<select data-set="style">
                ${opt("walk", "Footprints — a walked route")}
                ${opt("walk-there", `Footprints, all one way — walking ${there}`)}
                ${opt("walk-back", `Footprints, all one way — walking ${back}`)}
                ${opt("line", "Pen stroke — a short link")}
                ${opt("arrow-there", `Arrow — one way only, ${there}`)}
                ${opt("arrow-back", `Arrow — one way only, ${back}`)}
            </select>`)
            + (style === "arrow-there" || style === "arrow-back" || style === "arrow"
                ? `<p class="admin-hint">One way only. ${esc(style === "arrow-back" ? (to ? to.name : "The far room") : (from ? from.name : "The near room"))}
                   leads along it; the room it points at does not lead back, and will not list it as a way out.</p>`
                : "")
            + field(`Bend${(record.points || []).length > 3 ? " — replaces the bends you have placed" : ""}`,
                `<input type="range" data-set="bend" id="wiz-admin-bend" aria-describedby="wiz-admin-bend-out" min="-18" max="18" step="0.5" value="${bendOf(record)}">
                 <output class="admin-wiz-range-out" id="wiz-admin-bend-out" for="wiz-admin-bend">${bendOf(record)}</output>`)
            /* How near this trail may come to a room's name, in per cent of
               the sheet's width. Blank means "whatever the map says" — the
               setting under Map settings — so the ordinary case is one
               number for the whole map and this is the exception for the one
               trail that wants to run closer or further off. */
            + field("Gap from names", num("gap", record.gap == null ? "" : record.gap, "0.05",
                `min="0" max="6" placeholder="map default (${mapGapDefault()})"`), true)
            + field("Footprint gap", num("spacing", record.spacing || "", "0.1", 'min="0.3" placeholder="auto"'), true)
            + field("Footprint size", num("size", record.size || "", "0.05", 'min="0.2" placeholder="auto"'), true)
            + field("Opacity", num("opacity", record.opacity == null ? "" : record.opacity, "0.05", 'min="0.05" max="1" placeholder="1"'), true)
            + field("Secret way", `<select data-set="secret">
                <option value=""${record.secret ? "" : " selected"}>No — an ordinary route</option>
                <option value="1"${record.secret ? " selected" : ""}>Yes — drawn faintly</option>
            </select>`, true)
            + field("Exit description", `<input type="text" data-set="exit" value="${esc(record.exit || "")}" placeholder="Library entrance">`);
    }

    /* How a picture blends into the parchment.

       The names are CSS blend modes, worded as what they do rather than as
       what they are called — nobody outside a graphics program knows what
       "luminosity" means, but everybody knows "keep only the shading". The
       first is the honest default: a picture pasted flat on top.

       "Multiply" is the one that matters and the reason this control
       exists. An illustration dropped on the sheet looks like a rectangle
       of somebody else's paper; multiplied into it, the map's own grain and
       stains come through and it reads as drawn on rather than glued on. */
    const BLEND_MODES = [
        ["", "Normal — sits on top"],
        ["multiply", "Multiply — ink soaks into the paper"],
        ["darken", "Darken — keeps only what is darker"],
        ["overlay", "Overlay — deepens the darks, lifts the lights"],
        ["soft-light", "Soft light — a gentler overlay"],
        ["hard-light", "Hard light — a harsher overlay"],
        ["screen", "Screen — lightens, like a wash"],
        ["lighten", "Lighten — keeps only what is lighter"],
        ["color-burn", "Colour burn — deep, heavy stain"],
        ["luminosity", "Luminosity — keeps the shading, takes the paper's colour"],
        ["color", "Colour — keeps the colour, takes the paper's shading"]
    ];

    function layerFields(record) {
        const opt = (v, label, sel) => `<option value="${v}"${sel === v || (!sel && !v) ? " selected" : ""}>${label}</option>`;
        return field("Name", `<input type="text" data-set="name" value="${esc(record.name || "")}">`)
            + field("Blends", `<select data-set="blend">${BLEND_MODES
                .map(([v, l]) => opt(v, l, record.blend || "")).join("")}</select>`)
            + field("Width (%)", num("w", record.w || "", "0.5", 'min="1" max="300"'), true)
            + field("Height (%)", num("h", record.h || "", "0.5", 'min="1" max="300" placeholder="auto"'), true)
            + field("Opacity", num("opacity", record.opacity == null ? "" : record.opacity, "0.05", 'min="0.05" max="1" placeholder="1"'), true)
            + field("Layer order", num("z", record.z == null ? "" : record.z, "1", 'placeholder="0"'), true)
            + field("Rotation", num("rotation", record.rotation || 0, "1", 'min="-180" max="180"'), true)
            + field("Fade to grey", num("grayscale", record.grayscale == null ? "" : record.grayscale, "0.05", 'min="0" max="1" placeholder="0"'), true)
            + field("Age it (sepia)", num("sepia", record.sepia == null ? "" : record.sepia, "0.05", 'min="0" max="1" placeholder="0"'), true)
            + field("Brightness", num("brightness", record.brightness == null ? "" : record.brightness, "0.05", 'min="0" max="3" placeholder="1"'), true)
            + field("Contrast", num("contrast", record.contrast == null ? "" : record.contrast, "0.05", 'min="0" max="3" placeholder="1"'), true)
            + field("Colour strength", num("saturate", record.saturate == null ? "" : record.saturate, "0.05", 'min="0" max="3" placeholder="1"'), true)
            + field("Blur (px)", num("blur", record.blur == null ? "" : record.blur, "0.5", 'min="0" max="40" placeholder="0"'), true)
            /* For a picture that has to stand off the paper rather than sink
               into it — a crest, a seal, anything whose own colours are as
               pale as the parchment. 0 is no edge at all, which is what
               every drawing on the map wants. */
            + field("Ink edge", num("ink", record.ink == null ? "" : record.ink, "0.1", 'min="0" max="1" placeholder="0"'), true)
            + field("Flip", `<select data-set="flip">
                ${opt("", "Not flipped", record.flipX ? (record.flipY ? "both" : "x") : (record.flipY ? "y" : ""))}
                ${opt("x", "Left to right", record.flipX ? (record.flipY ? "both" : "x") : (record.flipY ? "y" : ""))}
                ${opt("y", "Top to bottom", record.flipX ? (record.flipY ? "both" : "x") : (record.flipY ? "y" : ""))}
                ${opt("both", "Both", record.flipX ? (record.flipY ? "both" : "x") : (record.flipY ? "y" : ""))}
            </select>`, true)
            + field("Replace the picture", `<input type="file" data-set="imageFile" accept="image/*">`);
    }

    function trailTitle(path) {
        const from = path.from ? find("room", path.from) : null;
        const to = path.to ? find("room", path.to) : null;
        if (!from && !to) return "Unattached trail";
        return `${from ? from.name : "?"} → ${to ? to.name : "?"}`;
    }

    /* Which rooms a trail runs between. Both rooms list it under "Leads to"
       on the map, in both directions, so this is the one field that changes
       what a visitor can find rather than only how it looks. */
    function trailEndsHtml(path) {
        const options = sel => data.rooms
            .slice().sort((a, b) => a.name.localeCompare(b.name))
            .map(r => `<option value="${esc(r.id)}"${sel === r.id ? " selected" : ""}>${esc(view.fullName(r))}</option>`)
            .join("");
        return `
            <div class="admin-wiz-inspector-grid">
                ${field("Runs from", `<select data-set="from"><option value="">— not set —</option>${options(path.from)}</select>`)}
                ${field("Runs to", `<select data-set="to"><option value="">— not set —</option>${options(path.to)}</select>`)}
            </div>
            <div class="admin-wiz-band-row">
                <button type="button" class="admin-action-pill" data-act="add-bend">+ Add a bend</button>
                <button type="button" class="admin-action-pill" data-act="reverse">Reverse direction</button>
                <button type="button" class="admin-action-pill" data-act="straighten">Straighten</button>
                <button type="button" class="admin-action-pill" data-act="reattach">Snap ends to rooms</button>
            </div>
            <p class="admin-hint">This trail has <strong>${(path.points || []).length}</strong> points.
                Click anywhere along it on the map to add a bend there, drag a dot to shape it, and
                double-click a dot to take it out again.</p>
        `;
    }

    async function onInspectorInput(e) {
        const field = e.target.dataset.set;
        if (!field || !selected) return;
        // A view-only account sees the inspector greyed out, but the fields
        // still take typing — which changed the map on screen and piled up
        // "unsaved changes" the server would only refuse.
        if (!ctx.canWrite()) return;
        const record = find(selected.kind, selected.id);
        if (!record) return;

        // Fields that change what the record IS rather than where it sits.
        // Saved on the spot; positions wait for Save Positions.
        const immediate = ["from", "to", "style", "secret", "exit", "name", "floor", "status", "blend"];

        /* Which of the two events this listener hears is the one to act on.

           It is wired to both "input" and "change", and a <select> fires
           BOTH for a single pick — so every select saved twice. And the text
           fields among the immediate ones (a picture's name, a room's floor,
           a trail's exit) saved on every keystroke, re-rendering the
           inspector each time and taking the caret out of the box after the
           first letter. So: selects, files and text fields act on "change"
           alone (a text field's change is when you leave it or press
           Enter); numbers and the bend slider stay live on "input", which
           is what lets a curve or a position be judged under the hand. */
        const tag = e.target.tagName;
        const type = (e.target.type || "").toLowerCase();
        const onChangeOnly = tag === "SELECT" || type === "file" || type === "checkbox" ||
            (tag === "INPUT" && (type === "text" || type === "")) || tag === "TEXTAREA";
        /* The position and zoom band boxes show what was kept once they are
           left (26 Dec 2026, the bug scan). Never while typing: putting the
           value back on every key took the point out of 52.5 and refilled a
           box that had just been cleared. */
        if (e.type === "change" && ["x", "y", "fromZoom", "toZoom"].includes(field)) {
            e.target.value = record[field] == null ? "" : record[field];
            return;
        }
        if (onChangeOnly ? e.type !== "change" : e.type !== "input") return;

        /* Swapping the picture out. Uploaded first and only then written to
           the record, so a failed upload leaves the old picture in place
           rather than leaving the layer pointing at nothing. */
        if (field === "imageFile") {
            const file = e.target.files && e.target.files[0];
            if (!file) return;
            e.target.value = "";
            /* The save's answer is checked now, and the old picture put back
               when it says no. saveOne reports a failure by returning false
               rather than throwing, and this ignored it: the record kept the
               new URL, the map drew the new picture, "Picture replaced." was
               said over the top of saveOne's own error — and the server still
               had the old one, which is what came back on the next reload. */
            const previous = record.image;
            try {
                say("Uploading…", "");
                const slot = `layer:${record.id}|image`, uploaded = await uploadFor(slot, record.name || "layer", file);
                record.image = uploaded.url;
                const saved = await saveOneAnswer("layer", record);
                if (!saved.ok) {
                    /* WHAT THE FAILURE WAS decides what happens to the
                       upload. It used to be deleted on any failure — and a
                       save that timed out, or whose answer was lost on the
                       way back, may well have been written: the layer then
                       pointed at a file this had just thrown away, and the
                       map drew a hole where the picture was.

                         401            the session ran out. Treated as
                                        unknown (28 Sept 2026): rolled back
                                        on screen, the file KEPT, and the
                                        admin told to choose it again.
                                        This used to keep the new URL on
                                        the record on the grounds that
                                        lockOut keeps open edits — but
                                        nothing ever re-sent it: it is not
                                        in `pending`, savePositions sends
                                        positions only, and a map reload
                                        carries only positions. So the
                                        replacement was silently lost and
                                        its upload orphaned. saveOneAnswer
                                        has already called lockOut.
                         other 4xx      the server said no, so it certainly
                                        did not keep it: roll back, and the
                                        upload nothing points at goes.
                         anything else  a network error, a timeout, a 5xx:
                                        unknown. Rolled back on screen, but
                                        the file is KEPT — a stray upload
                                        costs a little storage; deleting one
                                        the server kept breaks the map. */
                    const status = saved.err && saved.err.status;
                    record.image = previous;
                    uploadOver(slot, uploaded, status === 401 || !(status >= 400 && status < 500));
                    if (status === 401) say("Not replaced: sign in and choose the picture again.", "bad");
                    return;
                }
                uploadsSettled(slot, record.image);
                /* And the picture it replaced, out of storage — the same
                   clean-up the maze and event forms do with deleteImageSafe
                   in js/admin.js. Only once the record has let go of it, and
                   only if nothing else on the map still draws it. */
                if (previous && previous !== record.image) dropUpload(previous);
                view.setData(data);
                view.render();
                restoreSelection();
                drawHandles();
                say("Picture replaced.", "good");
            } catch (err) {
                if (err.status === 401) return ctx.lockOut();
                say("Couldn't replace it — " + (err.message || "try again."), "bad");
            }
            return;
        }

        /* The bend slider. Live, so the trail curves under the hand rather
           than after it — which is the only way to judge a curve. The
           number beside it updates in place instead of re-rendering the
           inspector, because re-rendering would replace the slider being
           dragged and the drag would stop dead. */
        if (field === "bend") {
            /* The locks cover the slider too (30 Nov 2026, the /wizard
               scan), as they already did a double-clicked bend: it reshaped
               a locked trail on a locked map. Put back by redrawing the
               inspector, which reads the trail as it still is. */
            if (locked || isLocked(record)) { renderInspector(); return sayTrailLocked(); }
            noteTyped(field);
            setBend(record, Number(e.target.value));
            redrawTrail(record);
            const out = e.target.parentElement.querySelector(".admin-wiz-range-out");
            if (out) out.textContent = e.target.value;
            markMoved("path", record.id);
            return;
        }

        /* Flipping is one control over two fields. Two tick boxes would be
           the literal mapping and a worse one: "left to right, top to
           bottom, or both" is the question somebody actually has. */
        if (field === "flip") {
            noteUndo([{ kind: "layer", id: record.id }]);
            record.flipX = e.target.value === "x" || e.target.value === "both";
            record.flipY = e.target.value === "y" || e.target.value === "both";
            view.redrawLayer(record);
            markMoved("layer", record.id);
            return;
        }

        if (field === "from" || field === "to") {
            /* (30 Nov 2026, the /wizard scan.) Locked trails keep their
               ends, as they keep their bends; a trail cannot run from a room
               to itself (pickForTrail already refused that, the selects did
               not, and both ends then sat on one point); and a refused save
               puts the end and its point back, as toggleHidden does - the
               change used to stay on screen and vanish on the next reload. */
            if (locked || isLocked(record)) { renderInspector(); return sayTrailLocked(); }
            const other = field === "from" ? record.to : record.from;
            if (e.target.value && e.target.value === other) {
                renderInspector();
                return say("A trail can't run from a room to itself.", "bad");
            }
            const wasEnd = record[field];
            const wasPoints = Array.isArray(record.points) ? record.points.map(p => p.slice()) : record.points;
            record[field] = e.target.value;
            const room = find("room", e.target.value);
            if (room && Array.isArray(record.points) && record.points.length >= 2) {
                record.points[field === "from" ? 0 : record.points.length - 1] = [room.x, room.y];
                redrawTrail(record);
            }
            if (!(await saveOne("path", record))) {
                record[field] = wasEnd;
                record.points = wasPoints;
                if (Array.isArray(record.points)) redrawTrail(record);
            } else {
                forgetUndo("path", record.id);
            }
            renderInspector();
            return;
        }

        if (immediate.includes(field)) {
            const kind = selected.kind;
            // Put back if the save fails (30 Nov 2026, the /wizard scan): see
            // the note on from/to just above.
            const had = Object.prototype.hasOwnProperty.call(record, field);
            const was = record[field];
            record[field] = field === "secret" ? e.target.value === "1" : e.target.value;
            if (field === "style" || field === "secret") redrawTrail(record);
            if (field === "blend") view.redrawLayer(record);
            const typedIn = e.target.tagName === "INPUT" ? e.target.value : "";
            const saved = await saveOneAnswer(kind, record);
            if (!saved.ok) {
                // The map is about to be read again, so the words go in the message.
                if (saved.err && saved.err.clash && typedIn) say(`Not saved: ${saved.err.message} You typed: ${typedIn}`, "bad");
                if (had) record[field] = was; else delete record[field];
                if (field === "style" || field === "secret") redrawTrail(record);
                if (field === "blend") view.redrawLayer(record);
                // A text box is put back where it stands (focus may have moved
                // on to the next one, which a redraw would throw away); a
                // select is redrawn with the rest of the inspector.
                if (e.target.tagName === "INPUT") e.target.value = was == null ? "" : was;
                else if (selected && selected.id === record.id) renderInspector();
                return;
            }
            if (field === "blend") keepInUndo(kind, record.id, { blend: record.blend });
            if (field === "name" || field === "status") { view.render(); restoreSelection(); renderRoomList(); }
            /* A text field is left alone rather than re-rendered: its change
               event fires as focus moves on — to the next field, say — and
               rebuilding the inspector then would throw that field away
               from under the cursor. Only the heading can have changed. */
            if (e.target.tagName === "INPUT") {
                const heading = els.inspector.querySelector(".admin-wiz-inspector-head h4");
                if (heading && field === "name" && kind === "layer") heading.textContent = record.name || "Untitled picture";
                return;
            }
            renderInspector();
            return;
        }

        const raw = e.target.value;
        /* A position typed in follows the same rules as one dragged (5 Oct
           2026, the bug scan): nothing moves on a locked map or a locked
           thing, an empty or non-number box changes nothing (the old value
           is back when the box is left), and it stays on the map. */
        if (field === "x" || field === "y") {
            const n = Number(raw);
            if (locked || isLocked(record)) { e.target.value = record[field]; return say(locked ? "The map is locked. Unlock it to move things." : "That is locked. Double-click it on the map to unlock it.", ""); }
            if (raw === "" || !Number.isFinite(n)) return;
            noteTyped(field);
            record[field] = Math.max(0, Math.min(100, n));
        } else if (field === "fromZoom" || field === "toZoom") {
            /* A zoom band typed in is held to the map's own zoom range, and
               one that would end before it starts is refused (30 Nov 2026,
               the /wizard scan): "appears from 4, hidden past 3" is a record
               that is never on the public map at all, and min="1" only
               limits the arrows - typing -2 kept -2. */
            /* Judged on every keystroke, since number boxes act on "input",
               so an inverted band is simply not taken (the box is left as
               typed - "1" is on the way to "10") rather than put back. */
            if (raw === "") { noteTyped(field); record[field] = null; }
            else {
                const n = Number(raw);
                if (!Number.isFinite(n)) return;
                const fixed = bandValue(n);
                if (bandInverted({ fromZoom: record.fromZoom, toZoom: record.toZoom, [field]: fixed })) {
                    return say(BAND_INVERTED, "bad");
                }
                noteTyped(field);
                record[field] = fixed;
            }
        } else {
            noteTyped(field);
            record[field] = raw === "" ? null : Number(raw);
        }

        if (field === "x" || field === "y") {
            const el = view.elementFor(selected.kind, selected.id);
            if (el) { el.style.left = record.x + "%"; el.style.top = record.y + "%"; }
            if (selected.kind === "room") followRoom(record);
            if (selected.kind === "layer") applyLayerBox(record);
        } else if (selected.kind === "layer") {
            applyLayerBox(record);
        } else if (selected.kind === "path") {
            redrawTrail(record);
        } else {
            const el = view.elementFor(selected.kind, selected.id);
            if (el) {
                el.style.setProperty("--room-scale", record.size == null ? 1 : record.size);
                el.style.setProperty("--room-turn", (record.rotation || 0) + "deg");
            }
        }
        view.applyBands();
        markMoved(selected.kind, selected.id);
    }

    /* Everything the group panel offers. Handled before the single-record
       branches below, because those all begin by looking up ONE record and
       there is no one record here. */
    function onMultiAction(name) {
        const records = picked.map(p => ({ p, record: find(p.kind, p.id) })).filter(x => x.record);
        if (!records.length) return true;

        if (name === "multi-none") { select(null); return true; }

        /* Hiding saves each record outright rather than going on the unsaved
           pile. `hidden` is deliberately NOT one of the fields a bulk save
           may touch — see MOVABLE in netlify/functions/wizard.js, which
           holds the line at "where a thing sits, never what it is" — so
           marking these as moved would clear the badge and lose the change,
           which is exactly the bug the note on CARRIED warns about. */
        if (name === "multi-hide" || name === "multi-show") {
            const hidden = name === "multi-hide";
            (async () => {
                let done = 0, failed = false;
                for (const { p, record } of records) {
                    if (!!record.hidden === hidden) continue;
                    record.hidden = hidden;
                    if (await saveOne(p.kind, record)) done++;
                    else { record.hidden = !hidden; failed = true; break; }
                }
                view.setData(data);
                view.render();
                restoreSelection();
                drawHandles();
                renderRoomList();
                // saveOne has said what went wrong; nothing is said over it
                if (!failed) say(done ? `${done} ${hidden ? "hidden" : "shown"}.` : "Nothing to change.", done ? "good" : "");
            })();
            return true;
        }

        // Lining up applies to rooms only: a trail has no single position to
        // line up, and a picture lined up by its middle rarely looks it.
        const rooms = records.filter(x => x.p.kind === "room");
        if (rooms.length < 2) return true;
        /* The same locks the group drag and the arrow keys keep (5 Oct
           2026, the bug scan): lining up moved locked rooms, on a locked
           map too. */
        if (/^(align|spread)-/.test(name)) {
            if (locked) { say("The map is locked. Unlock it to move things.", ""); return true; }
            if (rooms.some(x => isLocked(x.record))) { say("Something picked is locked. Unlock it first, or leave it out of the group.", ""); return true; }
        }

        if (/^(align|spread)-[xy]$/.test(name)) noteUndo(rooms.map(x => x.p));

        if (name === "align-x" || name === "align-y") {
            const axis = name === "align-x" ? "x" : "y";
            // To the average, not to the first picked: aligning to whichever
            // one happened to be clicked first moves the other four a long
            // way for no reason anybody watching could predict.
            const mean = rooms.reduce((s, x) => s + x.record[axis], 0) / rooms.length;
            for (const { p, record } of rooms) { record[axis] = round(mean); markMoved(p.kind, p.id); }
        } else if (name === "spread-x" || name === "spread-y") {
            const axis = name === "spread-x" ? "x" : "y";
            const sorted = rooms.slice().sort((a, b) => a.record[axis] - b.record[axis]);
            const first = sorted[0].record[axis];
            const last = sorted[sorted.length - 1].record[axis];
            const step = (last - first) / (sorted.length - 1);
            // The two at the ends stay put and everything between is spaced
            // evenly, so the group keeps the extent it already had.
            sorted.forEach((x, i) => { x.record[axis] = round(first + step * i); markMoved(x.p.kind, x.p.id); });
        } else {
            return false;
        }

        for (const { record } of rooms) {
            const el = view.elementFor("room", record.id);
            if (el) { el.style.left = record.x + "%"; el.style.top = record.y + "%"; }
            followRoom(record);
        }
        return true;
    }

    function onInspectorClick(e) {
        const band = e.target.closest("[data-band]");
        const act = e.target.closest("[data-act]");
        /* A view-only account can look - "centre" flies the map there - but
           nothing else here (30 Nov 2026, the /wizard scan): its buttons
           added bends and band changes the server would only refuse, and
           piled them up as unsaved changes. The same rule onInspectorInput
           keeps for the fields. */
        if (!ctx.canWrite() && !(act && /^(centre|edit|multi-none)$/.test(act.dataset.act))) return;

        if (act && act.dataset.act.startsWith("multi-")) { onMultiAction(act.dataset.act); return; }
        if (act && picked.length > 1 && /^(align|spread)-/.test(act.dataset.act)) {
            onMultiAction(act.dataset.act);
            return;
        }

        if (!selected) return;
        const record = find(selected.kind, selected.id);
        if (!record) return;

        if (band) {
            /* The zoom being landed on, not the one a glide is passing
               through (30 Nov 2026, the /wizard scan): pressed just after a
               wheel turn or +, getZoom() is somewhere in between. Held to the
               map's range, and a band that would end before it starts is
               refused - see bandValue. */
            const target = view.getTargetZoom ? view.getTargetZoom() : view.getZoom();
            const zoom = bandValue(Math.round(target * 10) / 10);
            const next = { fromZoom: record.fromZoom, toZoom: record.toZoom };
            if (band.dataset.band === "from") next.fromZoom = zoom;
            else if (band.dataset.band === "to") next.toZoom = zoom;
            else { next.fromZoom = null; next.toZoom = null; }
            if (bandInverted(next)) return say(BAND_INVERTED, "bad");
            noteUndo([{ kind: selected.kind, id: selected.id }]);
            record.fromZoom = next.fromZoom;
            record.toZoom = next.toZoom;
            view.applyBands();
            markMoved(selected.kind, selected.id);
            renderInspector();
            return;
        }
        if (!act) return;

        /* Adds a bend in the middle of the trail's longest straight, which
           is where there is most room for one and so where it is most
           likely to be wanted. The map's own click does the same job with
           aim; this is for when the trail runs behind a room name and there
           is nowhere on it to click. */
        /* The trail tools keep the locks (30 Nov 2026, the /wizard scan):
           double-click bend removal and typed positions already did, and
           these four reshaped a locked trail on a locked map. And each needs
           a trail of at least two points, or they threw (points[-1]). */
        if (/^(add-bend|reverse|straighten|reattach)$/.test(act.dataset.act)) {
            if (locked || isLocked(record)) return sayTrailLocked();
            if (!Array.isArray(record.points) || record.points.length < 2) return say("That trail has no shape to change.", "");
            // Reverse saves on the spot, so it is not Undo's to take back.
            if (act.dataset.act !== "reverse") noteUndo([{ kind: "path", id: record.id }]);
        }

        if (act.dataset.act === "add-bend") {
            const pts = record.points || [];
            if (pts.length < 2) return;
            let at = 1, longest = -1;
            for (let i = 1; i < pts.length; i++) {
                const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
                if (d > longest) { longest = d; at = i; }
            }
            pts.splice(at, 0, [
                round((pts[at - 1][0] + pts[at][0]) / 2),
                round((pts[at - 1][1] + pts[at][1]) / 2)
            ]);
            redrawTrail(record);
            markMoved("path", record.id);
            renderInspector();
            return say(`Bend added — ${record.points.length} points now. Drag it to shape the curve.`, "good");
        }

        if (act.dataset.act === "edit") return openRoomForm(record.id);
        if (act.dataset.act === "delete") return deleteSelected();
        if (act.dataset.act === "hide") return toggleHidden(record);
        if (act.dataset.act === "centre") {
            /* A trail has no x/y of its own (5 Oct 2026, the bug scan): it
               flew to undefined, every pan after it was NaN, and a room
               dragged then was saved with no position. It centres on the
               middle of its points instead; anything without a place to go
               does nothing. */
            let x = record.x, y = record.y;
            if (Array.isArray(record.points) && record.points.length) {
                const pts = record.points.filter(p => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]));
                if (pts.length) {
                    x = pts.reduce((s, p) => s + p[0], 0) / pts.length;
                    y = pts.reduce((s, p) => s + p[1], 0) / pts.length;
                }
            }
            if (!Number.isFinite(x) || !Number.isFinite(y)) return say("That has no place on the map to centre on.");
            return view.flyTo(x, y, Math.max(view.getZoom(), 2.2));
        }
        if (act.dataset.act === "reverse") {
            const from = record.from;
            record.from = record.to;
            record.to = from;
            record.points = record.points.slice().reverse();
            redrawTrail(record);
            // Turned back round if the save fails (30 Nov 2026, the /wizard
            // scan), rather than left reversed on screen only.
            saveOne("path", record).then(ok => {
                if (ok) forgetUndo("path", record.id);
                if (!ok) {
                    record.to = record.from;
                    record.from = from;
                    record.points = record.points.slice().reverse();
                    redrawTrail(record);
                }
                renderInspector();
            });
            return;
        }
        if (act.dataset.act === "straighten") {
            // Back to two ends and a single bend in the middle — the shape
            // a new trail starts with, and the quickest way out of a curve
            // that has been dragged into a knot.
            const a = record.points[0];
            const b = record.points[record.points.length - 1];
            record.points = [a, [round((a[0] + b[0]) / 2), round((a[1] + b[1]) / 2)], b];
            redrawTrail(record);
            markMoved("path", record.id);
            return;
        }
        if (act.dataset.act === "reattach") {
            // Puts both ends back on the rooms they claim to join. Useful
            // after moving a room with the trail deselected, or after a
            // rebuild has moved everything.
            const from = find("room", record.from);
            const to = find("room", record.to);
            if (from) record.points[0] = [from.x, from.y];
            if (to) record.points[record.points.length - 1] = [to.x, to.y];
            redrawTrail(record);
            markMoved("path", record.id);
            say("Ends snapped back to their rooms.", "good");
        }
    }

    /* Off the public map, or back onto it.

       Saved on the spot rather than gathered with the unsaved moves: this is
       not a position, it is a decision about what visitors can see, and
       leaving it in a pile of pending drags is how somebody hides a room,
       closes the tab, and does not find out for a week that they didn't. */
    async function toggleHidden(record) {
        record.hidden = !record.hidden;
        if (!(await saveOne(selected.kind, record))) {
            record.hidden = !record.hidden;
            return;
        }
        view.setData(data);
        view.render();
        restoreSelection();
        drawHandles();
        renderRoomList();
        say(record.hidden
            ? "Hidden. It and its trails are off the public map; you can still see them here."
            : "Back on the public map.", "good");
    }

    /* The shared "Are you sure?" (showConfirmDialog in js/admin.js), made to
       behave like a dialog while the map is underneath it.

       On its own it takes no keys at all: focus stays wherever it was, so
       the arrow keys went on nudging the very room the dialog was asking
       about, Delete opened a second dialog over the first, and Escape — which
       admin.js's own handler leaves alone because "a dialog is open" —
       did nothing. So, for as long as it is up: the map's key handler stands
       down (see dialogOpen in the keydown in init), focus goes to No, which
       is the answer that loses nothing if Enter is pressed by reflex, and
       Escape presses No. Caught on the capture phase so it is answered here
       and does not also collapse the expanded editor behind it. */
    /* THE FOCUS AND ESCAPE ARE admin.js's NOW. showConfirmDialog holds its
       own dialog (holdDialog there): focus on No, Tab kept inside, Escape
       answering No on the capture phase, and focus handed back on close.
       This used to do the same things itself, alongside — so one Escape was
       answered twice, finish() tearing the dialog down a second time over
       the first, and No was focused twice. What is left here is the part
       only this panel can do: standing the map's own keys down while it is
       up (dialogOpen), and putting the focus back on the map if the control
       holdDialog would have returned it to has gone — the Delete button in
       an inspector the deletion has just re-rendered, say. */
    let dialogOpen = false;

    // opts reaches showConfirmDialog: { danger } reddens the Yes of a delete.
    async function askFirst(message, opts) {
        dialogOpen = true;
        try {
            return await ctx.confirm(message, opts);
        } finally {
            dialogOpen = false;
            // Back to the map, so the arrow keys carry on where they were —
            // only when holdDialog had nowhere left to put the focus.
            const lost = !document.activeElement || document.activeElement === document.body;
            if (lost && els.stage && els.stage.focus) els.stage.focus({ preventScroll: true });
        }
    }

    async function deleteSelected() {
        if (!selected) return;
        /* Read before the question, not after it (30 Nov 2026, the /wizard
           scan): a reload landing while the dialog was up could clear
           `selected`, and reading it afterwards threw. */
        const kind = selected.kind, id = selected.id;
        const record = find(kind, id);
        if (!record) return;
        const what = kind === "room" ? `the room "${view.fullName(record)}"`
            : kind === "path" ? `the trail ${trailTitle(record)}`
                : `the picture "${record.name || "untitled"}"`;
        const extra = kind === "room" ? " Every trail that runs to it goes too." : "";
        if (!await askFirst(`Delete ${esc(what)}?${extra} This cannot be undone.`, { danger: true })) return;
        try {
            await ctx.api.deleteWizardItem(ctx.token(), kind, id);
        } catch (err) {
            if (err.status === 401) return ctx.lockOut();
            return say("Couldn't delete — " + (err.message || "try again."), "bad");
        }

        /* Taken out of what is already loaded, rather than reloading the map.

           This used to call load(), which fetches the map afresh AND clears
           the unsaved pile — so deleting one trail threw away every move
           made since the last save and put the rooms back where the server
           still thought they were. Half an hour of arranging, gone on a
           delete, with the only clue a badge quietly going back to nought.

           The server has done the delete; the same delete is applied here.
           Everything else on the sheet keeps the position it has, unsaved or
           not, and the badge keeps its count. */
        const drop = (list, gone) => {
            const at = list.findIndex(r => r.id === gone);
            if (at >= 0) list.splice(at, 1);
            pending.delete(`${kind === "room" ? "room" : kind === "path" ? "path" : "layer"}:${gone}`);
        };

        if (kind === "room") {
            drop(data.rooms, id);
            // The server takes a room's trails with it (see the DELETE
            // branch in netlify/functions/wizard.js), so they go here too —
            // otherwise they stay on screen until the next reload, drawing
            // footprints to a room that no longer exists.
            for (const path of data.paths.filter(p => p.from === id || p.to === id)) {
                const at = data.paths.indexOf(path);
                if (at >= 0) data.paths.splice(at, 1);
                pending.delete(`path:${path.id}`);
            }
        } else if (kind === "path") {
            drop(data.paths, id);
        } else {
            drop(data.layers, id);
        }

        /* Its pictures out of storage (30 Sept 2026). A deleted room or
           picture left every file it had uploaded behind for good. Now that
           the record is out of `data`, dropUpload spares any the map still
           draws elsewhere — a duplicated layer shares its file — and the
           server refuses any another record still uses. */
        picturesOf(record).forEach(dropUpload);

        selected = null;
        picked = [];
        view.setData(data);
        view.render();
        restoreSelection();
        drawHandles();
        renderRoomList();
        renderInspector();
        updateDirty();
        say("Deleted.", "good");
    }

    // ---------- nudging ----------

    /* Arrow keys move the selected thing by a hair, shift by rather more.

       In map per cent, not pixels, so a nudge is the same nudge whatever
       zoom you are at — which is what you want when you are lining two
       names up with each other, and not what you get from a pixel step. */
    /* WHERE THE KEYS ARE MEANT FOR THE MAP (30 Nov 2026, the /wizard scan).
       This listened to every arrow pressed anywhere on the Warren page while
       something was selected, so an arrow pressed on a room list button, a
       GIF control or any link nudged the selected room - and its
       preventDefault stopped the page scrolling, which is how people get
       down to the room list. Now only with the focus on the map itself, or
       on nothing at all (the body). */
    function keysAreForMap() {
        const active = document.activeElement;
        return !active || active === document.body || active === document.documentElement
            || (els.stage && els.stage.contains(active));
    }

    function onKeyDown(e) {
        if (!selected || !ctx.canWrite()) return;
        if (e.target.closest && e.target.closest("input, textarea, select")) return;
        if (!keysAreForMap()) return;
        const step = e.shiftKey ? 1 : 0.15;
        const moves = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
        if (moves[e.key]) {
            e.preventDefault();
            /* The map's own arrow keys pan it, on the stage, and this runs on
               the capture phase ahead of them (see init). Each branch below
               that actually moves something stops the key going on, so one
               press is a nudge OR a pan, never both; a nudge refused by a
               lock lets it through, and the map pans as it would anyway.
               (30 Nov 2026, the /wizard scan.) */
            const claim = () => e.stopPropagation();
            // Locked means locked for the keyboard too, or the safety catch
            // has a hole in it exactly the width of an arrow key.
            if (locked) return say("The map is locked. Unlock it to move things.", "");

            /* And each thing's own lock, for the same reason. Said once here
               rather than silently skipping: a nudge that moves four of five
               picked names is worse than one that moves none, because the
               one that stayed put is not obviously the one that is locked. */
            if (picked.some(p => isLocked(find(p.kind, p.id)))) {
                return say("Something picked is locked.", "");
            }

            // Everything picked, together, by the same step.
            if (picked.length > 1) {
                claim();
                noteUndo(picked, "nudge");
                for (const p of picked) {
                    const rec = find(p.kind, p.id);
                    if (!rec) continue;
                    if (p.kind === "path") {
                        if (!Array.isArray(rec.points)) continue;
                        rec.points = rec.points.map(([x, y]) =>
                            [round(clamp(x + moves[e.key][0])), round(clamp(y + moves[e.key][1]))]);
                        redrawTrail(rec);
                    } else {
                        rec.x = round(clamp(rec.x + moves[e.key][0]));
                        rec.y = round(clamp(rec.y + moves[e.key][1]));
                        const el = view.elementFor(p.kind, rec.id);
                        if (el) { el.style.left = rec.x + "%"; el.style.top = rec.y + "%"; }
                    }
                    markMoved(p.kind, p.id);
                }
                // Same reasoning as the group drag: a trail already carried
                // must not have its ends moved a second time.
                const carried = new Set(picked.filter(p => p.kind === "path").map(p => p.id));
                for (const p of picked) {
                    if (p.kind !== "room") continue;
                    const rec = find(p.kind, p.id);
                    if (rec) followRoom(rec, carried);
                }
                return;
            }

            const record = find(selected.kind, selected.id);
            if (!record) return;
            if (selected.kind === "path" && !Array.isArray(record.points)) return;
            claim();
            noteUndo([selected], "nudge");
            if (selected.kind === "path") {
                record.points = record.points.map(([x, y]) =>
                    [round(clamp(x + moves[e.key][0])), round(clamp(y + moves[e.key][1]))]);
                redrawTrail(record);
            } else {
                record.x = round(clamp(record.x + moves[e.key][0]));
                record.y = round(clamp(record.y + moves[e.key][1]));
                const el = view.elementFor(selected.kind, selected.id);
                if (el) { el.style.left = record.x + "%"; el.style.top = record.y + "%"; }
                if (selected.kind === "room") followRoom(record);
                if (selected.kind === "layer") positionGrip(record);
            }
            markMoved(selected.kind, selected.id);
            renderInspector();
        } else if (e.key === "Escape") {
            select(null);
        }
    }

    // ---------- pictures ----------

    /* A picture placed on the map — the castle, a painting of the grounds,
       a crest over Hogsmeade. It is a record like any other, so it has a
       position, a size and a zoom band, which is the whole point: an
       illustration that fades out as you come down into the detail, with
       the room names underneath appearing as it goes. */
    async function addLayer(file) {
        if (!file) return;
        let uploaded = null;
        try {
            say("Uploading…", "");
            // The same file again after an answer was lost: the picture is up already.
            const what = [file.name, file.size, file.lastModified].join("|"), before = unanswered.get("layer");
            uploaded = before && before.what === what ? { url: before.fields.image } : await ctx.uploadImage("layer", file);
            // Dropped in the middle of whatever is on screen, at a size that
            // is visible without covering everything, and behind the names.
            const box = els.stage.getBoundingClientRect();
            const middle = view.screenToPct(box.left + box.width / 2, box.top + box.height / 2);
            const created = await createItem("layer", what, {
                name: file.name.replace(/\.[a-z0-9]+$/i, ""),
                image: uploaded.url,
                x: round(middle.x), y: round(middle.y),
                w: 22, opacity: 1, z: 0
            });
            putIn("layer", created);
            view.setData(data);
            view.render();
            select("layer", created.id);
            // An oversized picture is scaled down to fit the upload limit
            // rather than refused — say so, or it is a silent change to
            // somebody's artwork. See uploadImageFile in js/admin.js.
            say(uploaded.notice
                ? uploaded.notice + " Drag it about, drag its corner to resize."
                : "Picture added. Drag it about, drag its corner to resize, and set a zoom band below.",
                "good");
        } catch (err) {
            /* The picture landed but the layer was refused outright: nothing
               will ever draw it, so it goes (30 Sept 2026). A create that may
               have landed after all (a timeout, a 5xx) keeps it, as
               submitRoomForm does. */
            if (uploaded && refusedOutright(err)) dropUpload(uploaded.url);
            if (err.status === 401) return ctx.lockOut();
            say("Couldn't add that picture — " + (err.message || "try again."), "bad");
        }
    }

    /* ---------- typing that survives a reload (26 Oct 2026) ----------

       load() builds the open room form, the open secret form and the map
       settings afresh from the server's copy, and it runs after plenty that
       has nothing to do with them: saving another room's details, adding or
       deleting a secret, saving the map settings, signing back in after the
       session ran out. Each time, whatever had been typed and not yet saved
       went with the old form. So the fields that differ from what their form
       was built with are read off the old one before it goes and written
       into the new one: what was typed stays, and everything left alone
       comes from the fresh record. A picture chosen or removed moves across
       whole, dropzone and all, because a file input can't be filled in by
       script. The secret form's pickers save the moment they change, so
       they are never unsaved and are left out. */
    function typedChanges(form) {
        const out = { fields: [], pictures: [], focus: null };
        if (!form) return out;
        for (const el of form.querySelectorAll("input, select, textarea")) {
            if (!el.name || el.matches(".admin-wiz-hold-add")) continue;
            const picture = el.closest("[data-image-field]");
            if (picture) {
                const chosen = el.type === "file" && el.files && el.files.length;
                if ((chosen || picture.dataset.changed) && !out.pictures.includes(picture)) out.pictures.push(picture);
                continue;
            }
            if (el.type === "file" || el.type === "hidden") continue;
            const changed = el.type === "checkbox" || el.type === "radio" ? el.checked !== el.defaultChecked
                : el.tagName === "SELECT" ? [...el.options].some(o => o.selected !== o.defaultSelected)
                : el.value !== el.defaultValue;
            if (changed) out.fields.push({ name: el.name, value: el.value, checked: el.checked });
        }
        const active = document.activeElement;
        if (active && active.name && form.contains(active)) {
            let start = null, end = null;
            try { start = active.selectionStart; end = active.selectionEnd; } catch (err) { /* number inputs */ }
            out.focus = { name: active.name, start, end };
        }
        return out;
    }

    /* WHAT A SAVE SENT, SO WHAT CAME AFTER IS KEPT (24 Dec 2026, the bug scan).
       The boxes stay live while a save is out, and its answer closed the form
       or wrote over it. formState is taken as the save sets off; settle, once
       it lands, marks exactly that as saved, so typedChanges finds only what
       was typed since. */
    function formState(form) {
        const fields = new Map();
        for (const el of form.querySelectorAll("input, select, textarea")) {
            if (!el.name || el.matches(".admin-wiz-hold-add")) continue;
            fields.set(el.name, el.type === "checkbox" ? el.checked : el.type === "file" ? (el.files && el.files[0]) || null : el.value);
        }
        return fields;
    }
    function settle(form, sent) {
        for (const el of form.querySelectorAll("input, select, textarea")) {
            if (!sent.has(el.name) || el.closest("[data-image-field]")) continue;
            const v = sent.get(el.name);
            if (el.type === "checkbox") { const on = el.checked; el.defaultChecked = v; el.checked = on; }
            else if (el.tagName === "SELECT") { const now = el.value; [...el.options].forEach(o => { o.defaultSelected = o.value === v; }); el.value = now; }
            else { const now = el.value; el.defaultValue = v; el.value = now; }
        }
        for (const wrap of form.querySelectorAll("[data-image-field]")) {
            const name = wrap.dataset.imageField, file = wrap.querySelector("input[type=file]"), kept = wrap.querySelector("input[type=hidden]");
            const chosen = (file && file.files && file.files[0]) || null;
            if (chosen !== (sent.get(name + "File") || null) || (kept && kept.value !== sent.get(name))) continue;
            if (file) file.value = "";
            delete wrap.dataset.changed;
        }
    }
    const CLASH_KEPT = " What you typed is still here. Press Save again to put it over theirs.";
    const SAVED_NOT_SINCE = "Saved, but not what you changed since. Press Save again for that.";

    // The open form of a list; and whether it may be closed or swapped for another.
    const openFormOf = list => list && list.querySelector(".admin-wiz-row.is-open .admin-wiz-row-form > form");
    const formSaving = form => !!form && !!form.querySelector("button[type=submit]:disabled");
    async function mayLeave(form, what) {
        if (!form) return true;
        if (formSaving(form)) { say("Wait for the save to finish first.", "bad"); return false; }
        if (!hasTyped(typedChanges(form))) return true;
        return askFirst(`Discard your unsaved changes to this ${what}?`, { danger: true });
    }

    const hasTyped = typed => !!typed && (typed.fields.length > 0 || typed.pictures.length > 0);

    function carryTyped(form, typed) {
        if (!form || !typed) return;
        const named = name => form.querySelector(`[name="${name}"]`);
        for (const f of typed.fields) {
            const el = named(f.name);
            if (!el) continue;
            if (el.type === "checkbox" || el.type === "radio") el.checked = f.checked;
            else el.value = f.value;
            // So anything that reads the field as it is typed (the code's
            // "opens to" line) reads it again.
            el.dispatchEvent(new Event("input", { bubbles: true }));
        }
        for (const picture of typed.pictures) {
            const fresh = form.querySelector(`[data-image-field="${picture.dataset.imageField}"]`);
            if (fresh) fresh.replaceWith(picture);
        }
        const focus = typed.focus && named(typed.focus.name);
        if (focus) {
            focus.focus({ preventScroll: true });
            try { if (typed.focus.start != null) focus.setSelectionRange(typed.focus.start, typed.focus.end); } catch (err) { /* number inputs */ }
        }
    }

    // ---------- the room list ----------

    let roomQuery = "";
    let openRoomId = null;

    function renderRoomList() {
        // A room deleted since its form was opened has no form to show.
        if (openRoomId && !data.rooms.some(r => r.id === openRoomId)) openRoomId = null;
        const query = roomQuery.trim().toLowerCase();
        /* The room whose form is open stays in the list whatever is typed in
           the search (26 Oct 2026). Filtering its row out took the form and
           everything in it along with it. */
        const rooms = data.rooms
            .filter(r => r.id === openRoomId || !query || `${r.name} ${r.note || ""} ${r.floor || ""}`.toLowerCase().includes(query))
            .slice()
            .sort((a, b) => (a.floor || "").localeCompare(b.floor || "") || a.name.localeCompare(b.name));

        /* The open room form is carried over rather than rebuilt (5 Oct
           2026, the bug scan): the list redraws on every selection, padlock,
           Hide and search keystroke, and a fresh form threw away whatever
           was being typed into it. Kept whole while it is the same record.
           After a reload from the server the record is a new object with
           the same id (26 Oct 2026: it used to be matched by object, so a
           reload threw the typing away): the form is built anew from the
           new record and what was typed is carried into it — or kept whole
           while its own Save is still going out. */
        const oldForm = els.roomList.querySelector(".admin-wiz-row.is-open .admin-wiz-row-form > form");
        const keptForm = oldForm && oldForm.dataset.id === openRoomId ? oldForm : null;
        const saving = !!(keptForm && keptForm.querySelector("button[type=submit]:disabled"));
        const typed = keptForm ? typedChanges(keptForm) : null;
        let rebuilt = null;
        els.roomList.innerHTML = "";
        if (!rooms.length) {
            els.roomList.innerHTML = `<p class="admin-empty">${data.rooms.length ? "No room by that name." : "No rooms on this map yet."}</p>`;
            return;
        }
        for (const room of rooms) {
            const row = document.createElement("div");
            row.className = "chrome-list-row admin-row admin-wiz-row";
            row.dataset.room = room.id;
            if (selected && selected.kind === "room" && selected.id === room.id) row.classList.add("is-selected");
            const done = [room.image ? "picture" : "", room.description ? "description" : ""].filter(Boolean);
            row.innerHTML = `
                <div class="admin-wiz-row-head">
                    <div class="row-info">
                        <h3>${esc(room.name)}${room.note ? ` <span class="admin-you-tag">${esc(room.note)}</span>` : ""}${room.hidden ? ` <span class="admin-wiz-hidden-tag">hidden</span>` : ""}</h3>
                        <p class="row-creator">${esc(room.floor || "No area set")}${done.length ? " · " + esc(done.join(" and ")) : " · nothing recorded"}</p>
                    </div>
                    <div class="admin-row-actions">
                        <button type="button" class="btn admin-wiz-find-btn" aria-label="Find ${esc(room.name)} on the map">Find</button>
                        <button type="button" class="btn admin-edit-btn" aria-label="${openRoomId === room.id ? "Close" : "Edit"} ${esc(room.name)}">${openRoomId === room.id ? "Close" : "Edit"}</button>
                    </div>
                </div>
                <div class="admin-wiz-row-form"></div>
            `;
            row.querySelector(".admin-wiz-find-btn").addEventListener("click", () => {
                view.flyTo(room.x, room.y, Math.max(view.getZoom(), 2.4));
                select("room", room.id);
                els.stage.scrollIntoView({ behavior: "smooth", block: "center" });
            });
            row.querySelector(".admin-edit-btn").addEventListener("click", async () => {
                const next = openRoomId === room.id ? null : room.id;
                // Asked, not dropped (24 Dec 2026, the bug scan).
                if (!await mayLeave(openFormOf(els.roomList), "room")) return;
                openRoomId = next;
                renderRoomList();
            });
            /* The form opens INSIDE the row it belongs to.

               It used to be one form below the whole list, which meant
               pressing Edit on the ninetieth room scrolled you away from the
               list to a form with no visible connection to what you had
               pressed. Expanding in place keeps the room you are editing and
               its name in the same piece of screen. */
            if (openRoomId === room.id) {
                row.classList.add("is-open");
                const holder = row.querySelector(".admin-wiz-row-form");
                if (keptForm && (keptForm._room === room || saving)) {
                    keptForm._room = room;
                    holder.appendChild(keptForm);
                } else {
                    const form = buildRoomForm(room);
                    form._room = room;
                    holder.appendChild(form);
                    rebuilt = form;
                }
            }
            els.roomList.appendChild(row);
        }
        // Once it is on the page, so a field that had the cursor gets it back.
        if (rebuilt) carryTyped(rebuilt, typed);
    }

    /* ---------- secret passages ----------

       A secret is a word and a list of things that word brings onto the map.
       The rooms and trails it names are subtracted from the public payload
       by netlify/functions/wizard.js, so this panel is the only place they
       can be seen without the code.

       Which is why the list says how many rooms and trails each one holds,
       and names them: a secret that holds nothing is a code that does
       nothing, and a secret holding the wrong room is a room that has
       silently vanished from the public map. Both are invisible from the
       outside, and this list is where they have to be caught. */
    let openSecretId = null;

    /* The heading of one row in the list. Its own function because the open
       form repaints it as things are added and removed, rather than the whole
       list being rebuilt underneath the form being used. */
    function secretSummaryHtml(secret) {
        const rooms = (secret.rooms || []).length;
        const paths = (secret.paths || []).length;
        const holds = [
            rooms ? `${rooms} room${rooms === 1 ? "" : "s"}` : "",
            paths ? `${paths} trail${paths === 1 ? "" : "s"}` : ""
        ].filter(Boolean).join(" and ") || "nothing yet";
        return `
            <h3>${esc(secret.name || "Untitled secret")}${
                secret.enabled === false ? ` <span class="admin-wiz-hidden-tag">off</span>` : ""
            }</h3>
            <p class="row-creator">Opens to <strong>${esc(secret.code || "— no code —")}</strong> · holds ${esc(holds)}</p>
        `;
    }

    function renderSecretList() {
        if (!els.secretList) return;
        const secrets = (data.reveals || []).slice()
            .sort((a, b) => (a.order || 0) - (b.order || 0) || (a.name || "").localeCompare(b.name || ""));

        /* What was typed into the open secret and not yet saved, carried
           into the form built from the fresh record (26 Oct 2026, see
           typedChanges). Matched by id: after a reload the record is a new
           object. */
        if (openSecretId && !secrets.some(s => s.id === openSecretId)) openSecretId = null;
        const oldForm = els.secretList.querySelector(".admin-wiz-row.is-open .admin-wiz-row-form > form");
        const typed = oldForm && oldForm.dataset.id === openSecretId ? typedChanges(oldForm) : null;
        let rebuilt = null;

        els.secretList.innerHTML = "";
        if (!secrets.length) {
            els.secretList.innerHTML = `<p class="admin-empty">No secret passages yet. Everything on this map is on it.</p>`;
            return;
        }

        for (const secret of secrets) {
            const row = document.createElement("div");
            row.className = "chrome-list-row admin-row admin-wiz-row";
            row.innerHTML = `
                <div class="admin-wiz-row-head">
                    <div class="row-info" data-secret="${esc(secret.id)}">${secretSummaryHtml(secret)}</div>
                    <div class="admin-row-actions">
                        <button type="button" class="btn admin-edit-btn">${openSecretId === secret.id ? "Close" : "Edit"}</button>
                    </div>
                </div>
                <div class="admin-wiz-row-form"></div>
            `;
            row.querySelector(".admin-edit-btn").addEventListener("click", async () => {
                const next = openSecretId === secret.id ? null : secret.id;
                if (!await mayLeave(openFormOf(els.secretList), "secret")) return;
                openSecretId = next;
                renderSecretList();
            });
            if (openSecretId === secret.id) {
                row.classList.add("is-open");
                rebuilt = buildSecretForm(secret);
                row.querySelector(".admin-wiz-row-form").appendChild(rebuilt);
            }
            els.secretList.appendChild(row);
        }
        if (rebuilt) carryTyped(rebuilt, typed);
    }

    // Whether the open secret has typing in it that a Save hasn't kept.
    const secretTyping = () => hasTyped(typedChanges(
        els.secretList && els.secretList.querySelector(".admin-wiz-row.is-open .admin-wiz-row-form > form")));

    /* What a secret holds, as one removable row each.

       A read-only sentence listing the names was enough to check the thing
       and useless for changing it: the only way to drop one room was to
       reselect every other room on the map and press Take selection again.
       Rows with a cross on them are the ordinary answer, and the ordinary
       answer is right here.

       A row whose record has since been deleted still gets a row, marked
       gone. Skipping it would hide the one fault this panel exists to
       surface — and leave no way to clear the dead id out. */
    /* The running order of one secret, as a list of "kind:id".

       `sequence` is the stored answer. Everything else here is keeping it
       honest against the two membership arrays, which are what actually
       decide what the secret holds: an id added since the order was last
       arranged has to appear, and an id removed has to go. Reconciled on
       every read rather than trusted, so no path through the editor can
       leave the order disagreeing with the contents.

       The fallback for a secret with no sequence is trails first and rooms
       after — which is the order they were drawn in before any of this
       existed, so an old secret keeps playing the way it always has until
       somebody drags something. */
    function secretSequence(secret) {
        const held = new Set([
            ...(secret.paths || []).map(id => `path:${id}`),
            ...(secret.rooms || []).map(id => `room:${id}`)
        ]);
        const kept = (secret.sequence || []).filter(entry => held.has(entry));
        for (const entry of kept) held.delete(entry);
        // Whatever the stored order did not mention, in the old order.
        const rest = [
            ...(secret.paths || []).map(id => `path:${id}`),
            ...(secret.rooms || []).map(id => `room:${id}`)
        ].filter(entry => held.has(entry));
        return kept.concat(rest);
    }

    /* Writes an order back, and keeps the two membership arrays pointing the
       same way so the list and the animation cannot disagree. */
    function setSecretSequence(secret, sequence) {
        secret.sequence = sequence.slice();
        secret.rooms = sequence.filter(e => e.startsWith("room:")).map(e => e.slice(5));
        secret.paths = sequence.filter(e => e.startsWith("path:")).map(e => e.slice(5));
    }

    function heldRowsHtml(secret) {
        const rows = secretSequence(secret).map(entry => {
            const [kind, id] = entry.split(/:(.+)/);
            const record = find(kind, id);
            return {
                kind, id, entry,
                label: record ? (kind === "room" ? record.name : trailTitle(record)) : `${id} — gone`,
                gone: !record
            };
        });
        if (!rows.length) {
            return `<p class="admin-wiz-hold-empty">Nothing yet — add a room below.</p>`;
        }
        return rows.map((r, i) => `
            <div class="admin-wiz-hold-row${r.gone ? " is-gone" : ""}" draggable="true"
                 data-entry="${esc(r.entry)}" data-at="${i}">
                <span class="admin-wiz-hold-grip" aria-hidden="true">⠿</span>
                <span class="admin-wiz-hold-step">${i + 1}</span>
                <span class="admin-wiz-hold-tag">${r.kind === "room" ? "Room" : "Trail"}</span>
                <span class="admin-wiz-hold-name">${esc(r.label)}</span>
                <button type="button" class="admin-wiz-hold-drop" data-drop="${r.kind}:${esc(r.id)}"
                        title="Take it out of this secret (Alt+Up / Alt+Down moves it)" aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown"
                        aria-label="Remove ${esc(r.label)}, step ${i + 1} of ${rows.length}. Alt with the up or down arrow moves it">&times;</button>
            </div>
        `).join("");
    }

    /* The picker for adding one. Rooms first and trails after, because a
       trail almost never needs adding by hand any more — the endpoint rule in
       netlify/functions/wizard.js brings back every trail touching a revealed
       room on its own. It stays available for the case that rule cannot
       reach: a trail you want revealed whose rooms are both already public. */
    function holdPickerHtml(secret) {
        const heldRooms = new Set(secret.rooms || []);
        const heldPaths = new Set(secret.paths || []);
        const rooms = (data.rooms || [])
            .filter(r => !heldRooms.has(r.id))
            .slice()
            .sort((a, b) => (a.name || "").localeCompare(b.name || ""));
        const paths = (data.paths || [])
            .filter(p => !heldPaths.has(p.id))
            .slice()
            .sort((a, b) => trailTitle(a).localeCompare(trailTitle(b)));
        return `
            <select class="admin-wiz-hold-add">
                <option value="">Add a room…</option>
                <optgroup label="Rooms">
                    ${rooms.map(r => `<option value="room:${esc(r.id)}">${esc(r.name)}${r.note ? ` (${esc(r.note)})` : ""}</option>`).join("")}
                </optgroup>
                <optgroup label="Trails — usually automatic">
                    ${paths.map(p => `<option value="path:${esc(p.id)}">${esc(trailTitle(p))}</option>`).join("")}
                </optgroup>
            </select>
        `;
    }

    function buildSecretForm(secret) {
        const form = document.createElement("form");
        form.className = "admin-form is-open admin-wiz-secret-form";
        form.dataset.id = secret.id;
        form.innerHTML = `
            ${field("Name", `<input type="text" name="name" value="${esc(secret.name || "")}" placeholder="The One-Eyed Witch Passage">`)}
            ${field("Code", `<input type="text" name="code" value="${esc(secret.code || "")}" placeholder="dissendium" autocomplete="off" spellcheck="false">`)}
            <p class="admin-hint admin-wiz-code-hint" hidden></p>
            ${field("Clue — public", `<input type="text" name="hint" value="${esc(secret.hint || "")}" placeholder="A statue on the third floor is not as solid as she looks.">`)}
            ${field("Says on opening", `<input type="text" name="message" value="${esc(secret.message || "")}" placeholder="The statue's hump slides aside.">`)}

            <div class="admin-field admin-wiz-holds" data-block="holds">
                <span>Reveals</span>
                <div class="admin-wiz-hold-list"></div>
                <div class="admin-row-actions admin-wiz-hold-tools"></div>
            </div>

            <div class="admin-field admin-wiz-holds" data-block="landing">
                <span>Comes to rest on</span>
                <div class="admin-wiz-landing-pick"></div>
                <p class="admin-hint">The map walks the footprints as they appear and stops here. Anything revealed after it still draws, with the map staying put.</p>

                <div class="admin-wiz-camera">
                    <label>Follows at
                        <input type="number" name="followZoom" min="1" max="8" step="0.5"
                               value="${secret.followZoom != null ? esc(secret.followZoom) : ""}" placeholder="4.5">
                        <span>×</span>
                    </label>
                    <label>A step every
                        <input type="number" name="stepMs" min="60" max="1500" step="20"
                               value="${secret.stepMs != null ? esc(secret.stepMs) : ""}" placeholder="340">
                        <span>ms</span>
                    </label>
                </div>
                <p class="admin-hint">Higher zoom is closer in; higher ms is slower. Leave either empty for the defaults in the placeholders.</p>
            </div>

            <div class="admin-field admin-wiz-holds" data-block="focus">
                <span>Where the map flies</span>
                <p class="admin-wiz-holds-list" data-focus-text></p>
                <div class="admin-row-actions">
                    <button type="button" class="btn" data-act="here">Pin the map above</button>
                    <button type="button" class="btn" data-act="auto">Automatic</button>
                </div>
                <p class="admin-hint">When the code is typed, the map travels to the passage. <strong>Automatic</strong> frames whatever was revealed — usually right. <strong>Pin</strong> sends it to the map above exactly as it sits.</p>
            </div>

            ${field("Live", `<input type="checkbox" name="enabled" ${secret.enabled === false ? "" : "checked"}>`, true)}
            <p class="admin-hint">Off puts its rooms back on the public map.</p>

            <div class="admin-form-actions">
                <button type="submit" class="admin-action-pill admin-pill-solid">Save the secret</button>
                <button type="button" class="admin-action-pill admin-wiz-cancel">Close</button>
                <button type="button" class="admin-action-pill admin-pill-danger" data-act="delete">Delete it</button>
            </div>
        `;

        /* Repaints just the two blocks that change without the form being
           retyped, so editing a row does not rebuild the form under the
           person editing it. */
        function paintHolds() {
            form.querySelector(".admin-wiz-hold-list").innerHTML = heldRowsHtml(secret);
            form.querySelector(".admin-wiz-hold-tools").innerHTML = `
                ${holdPickerHtml(secret)}
                <button type="button" class="btn" data-act="take">Add map selection</button>
                ${(secret.rooms || []).length + (secret.paths || []).length
                    ? `<button type="button" class="btn admin-delete-btn" data-act="clear">Clear all</button>` : ""}
            `;
            /* The landing picker offers this secret's own rooms, so it has to
               be redrawn whenever they change — and a landing room that has
               just been taken out of the secret has to stop being selected,
               or the reveal would be told to rest on something it no longer
               reveals. */
            if (secret.landing && !(secret.rooms || []).includes(secret.landing)) {
                secret.landing = null;
            }
            paintLanding();
            refreshSecretRowSummary(secret);
        }

        /* The landing room, chosen from the rooms this secret actually
           reveals — offering every room on the map would let somebody land
           the camera on a place the passage never goes, which is a setting
           whose only use is to break the reveal. "The last one" is the
           default and is named, rather than being a blank that says nothing
           about what will happen. */
        function paintLanding() {
            const holder = form.querySelector(".admin-wiz-landing-pick");
            if (!holder) return;
            const rooms = secretSequence(secret)
                .filter(e => e.startsWith("room:"))
                .map(e => e.slice(5))
                .map(id => ({ id, room: find("room", id) }))
                .filter(r => r.room);
            if (!rooms.length) {
                holder.innerHTML = `<p class="admin-wiz-hold-empty">No rooms in this secret yet.</p>`;
                return;
            }
            const last = rooms[rooms.length - 1];
            holder.innerHTML = `
                <select class="admin-wiz-hold-add" name="landing">
                    <option value="">The last one — ${esc(last.room.name)}</option>
                    ${rooms.map(r => `<option value="${esc(r.id)}"${
                        secret.landing === r.id ? " selected" : ""
                    }>${esc(r.room.name)}</option>`).join("")}
                </select>
            `;
        }

        function paintFocus() {
            form.querySelector("[data-focus-text]").textContent =
                secret.focusX == null || secret.focusY == null
                    ? "Automatic — it frames whatever it reveals"
                    : `Pinned to ${Number(secret.focusX).toFixed(1)}%, ${Number(secret.focusY).toFixed(1)}% at ${Number(secret.focusZoom || 3).toFixed(1)}× zoom`;
        }

        paintHolds();
        paintLanding();
        paintFocus();

        /* A SAVE THAT FAILS PUTS THE SECRET BACK (30 Nov 2026, the /wizard
           scan). Every change below wrote the secret first and saved second,
           and a refused save left the change on screen and in `data` - where
           the next load() quietly replaced it with the server's copy. Each
           change now takes a copy first (`before`) and saves through
           saveOrPutBack, which restores the copy and repaints on a failure,
           as toggleHidden does for a room. */
        const copyOfSecret = () => JSON.parse(JSON.stringify(secret));
        async function saveOrPutBack(before) {
            if (await saveSecret(secret)) return true;
            for (const key of Object.keys(secret)) {
                if (!Object.prototype.hasOwnProperty.call(before, key)) delete secret[key];
            }
            Object.assign(secret, before);
            paintHolds();
            paintFocus();
            return false;
        }

        /* ---------- dragging the order about ----------

           The list IS the running order — top to bottom is the order things
           are drawn when the passage opens — so rearranging it by hand is the
           obvious way to say what happens when.

           Plain HTML5 drag and drop rather than a pointer-move
           implementation. The rows are a short list in a scrolling box, the
           browser already handles the drag image, the autoscroll and the
           escape-to-cancel, and every one of those is a thing that would have
           to be written and got wrong otherwise.

           The drop lands BEFORE the row it was let go over, or at the end
           when it is dropped past the last one. Worked out from the pointer's
           position within the row rather than from the row's index, so
           dragging something downward past its own position does what the
           hand meant rather than landing one short. */
        let dragEntry = null;

        const holdList = () => form.querySelector(".admin-wiz-hold-list");

        form.addEventListener("dragstart", e => {
            const row = e.target.closest(".admin-wiz-hold-row");
            if (!row) return;
            dragEntry = row.dataset.entry;
            row.classList.add("is-dragging");
            e.dataTransfer.effectAllowed = "move";
            // Firefox refuses to start a drag at all without something set.
            try { e.dataTransfer.setData("text/plain", dragEntry); } catch (err) { /* older browsers */ }
        });

        form.addEventListener("dragend", () => {
            dragEntry = null;
            const list = holdList();
            if (!list) return;
            list.querySelectorAll(".is-dragging, .is-over, .is-over-after")
                .forEach(el => el.classList.remove("is-dragging", "is-over", "is-over-after"));
        });

        form.addEventListener("dragover", e => {
            if (!dragEntry) return;
            const list = holdList();
            if (!list || !list.contains(e.target)) return;
            e.preventDefault();               // without this, no drop event
            e.dataTransfer.dropEffect = "move";
            const row = e.target.closest(".admin-wiz-hold-row");
            list.querySelectorAll(".is-over, .is-over-after")
                .forEach(el => el.classList.remove("is-over", "is-over-after"));
            if (!row || row.dataset.entry === dragEntry) return;
            // The line goes where it will actually land — above the row or
            // below it — decided by the same midpoint test the drop uses.
            const box = row.getBoundingClientRect();
            row.classList.add(e.clientY > box.top + box.height / 2 ? "is-over-after" : "is-over");
        });

        form.addEventListener("drop", async e => {
            if (!dragEntry) return;
            const list = holdList();
            if (!list || !list.contains(e.target)) return;
            e.preventDefault();

            const before = copyOfSecret();
            const order = secretSequence(secret).filter(entry => entry !== dragEntry);
            const row = e.target.closest(".admin-wiz-hold-row");
            if (!row) {
                order.push(dragEntry);            // dropped below the last row
            } else {
                const box = row.getBoundingClientRect();
                const below = e.clientY > box.top + box.height / 2;
                const at = order.indexOf(row.dataset.entry);
                if (at === -1) order.push(dragEntry);
                else order.splice(below ? at + 1 : at, 0, dragEntry);
            }

            setSecretSequence(secret, order);
            dragEntry = null;
            paintHolds();
            if (await saveOrPutBack(before)) say("Reordered.", "good");
        });

        /* The running order by keyboard (30 Nov 2026, the /wizard scan): it
           could only be changed by dragging with a mouse. Alt with the up or
           down arrow, on a row's remove button - the one thing in a row that
           takes focus - moves that step one place, and the focus goes with
           it. */
        form.addEventListener("keydown", async e => {
            if (!e.altKey || (e.key !== "ArrowUp" && e.key !== "ArrowDown")) return;
            const btn = e.target.closest && e.target.closest(".admin-wiz-hold-drop");
            const row = btn && btn.closest(".admin-wiz-hold-row");
            if (!row) return;
            e.preventDefault();
            const order = secretSequence(secret);
            const at = order.indexOf(row.dataset.entry);
            const to = at + (e.key === "ArrowUp" ? -1 : 1);
            if (at < 0 || to < 0 || to >= order.length) return;
            const before = copyOfSecret();
            const [moving] = order.splice(at, 1);
            order.splice(to, 0, moving);
            setSecretSequence(secret, order);
            paintHolds();
            const again = [...form.querySelectorAll(".admin-wiz-hold-row")].find(r => r.dataset.entry === moving);
            const focusIt = () => {
                const b = again && again.querySelector(".admin-wiz-hold-drop");
                if (b && b.isConnected) b.focus();
            };
            focusIt();
            if (await saveOrPutBack(before)) say(`Moved to step ${to + 1}.`, "good");
        });

        form.addEventListener("change", async e => {
            // The landing room. Its empty value means "the last one", which
            // is a real choice rather than an unset field, so unlike the add
            // picker below it saves on an empty value too.
            const landing = e.target.closest('[name="landing"]');
            if (landing) {
                const before = copyOfSecret();
                secret.landing = landing.value || null;
                if (await saveOrPutBack(before)) {
                    say(secret.landing ? "It will come to rest there." : "It will rest on the last room.", "good");
                }
                return;
            }

            /* How close the camera follows, and how long it holds each
               footfall. Empty means "use the default", which is why these
               store null rather than a number read off the placeholder — a
               default written into the record is a default that stops
               following the code when the code changes its mind. */
            const camera = e.target.closest('[name="followZoom"], [name="stepMs"]');
            if (camera) {
                const raw = camera.value.trim();
                const before = copyOfSecret();
                secret[camera.name] = raw === "" ? null : Number(raw);
                if (await saveOrPutBack(before)) {
                    // Saved, so no longer typing a reload has to carry.
                    camera.defaultValue = camera.value;
                    say("Saved.", "good");
                }
                return;
            }

            // Adding one, from the picker.
            const pick = e.target.closest(".admin-wiz-hold-add");
            if (!pick || !pick.value) return;
            // Onto the end of the running order, which is where a new step
            // belongs until somebody says otherwise.
            const before = copyOfSecret();
            setSecretSequence(secret, secretSequence(secret).concat([pick.value]));
            paintHolds();
            if (await saveOrPutBack(before)) say("Added.", "good");
        });

        form.addEventListener("click", async e => {
            /* Taking one out. Before the data-act handler below, because a
               row's cross is a button too and would otherwise fall through
               to it and match nothing. */
            const drop = e.target.closest("[data-drop]");
            if (drop) {
                const before = copyOfSecret();
                setSecretSequence(secret,
                    secretSequence(secret).filter(entry => entry !== drop.dataset.drop));
                paintHolds();
                if (await saveOrPutBack(before)) say("Removed.", "");
                return;
            }

            const btn = e.target.closest("button[data-act]");
            if (!btn) return;
            const act = btn.dataset.act;

            /* ADDS the map selection rather than replacing what is held.
                 It used to replace, which was the only behaviour available
                 when the list could not be edited a row at a time — and it
                 meant building up a secret from two corners of the map was
                 impossible. Now that a row can be removed on its own, adding
                 is the more useful half and the destructive one has a button
                 of its own that says what it does. */
            if (act === "take") {
                if (!picked.length) return say("Nothing selected.", "bad");
                const rooms = picked.filter(p => p.kind === "room").map(p => p.id);
                const paths = picked.filter(p => p.kind === "path").map(p => p.id);
                if (!rooms.length && !paths.length) {
                    return say("Pictures can't be held back — pick rooms or trails.", "bad");
                }
                const copy = copyOfSecret();
                const order = secretSequence(secret);
                const before = order.length;
                const wanted = paths.map(id => `path:${id}`).concat(rooms.map(id => `room:${id}`));
                setSecretSequence(secret, [...new Set(order.concat(wanted))]);
                const added = secretSequence(secret).length - before;
                paintHolds();
                if (await saveOrPutBack(copy)) {
                    say(added ? `Added ${added}.` : "Already held.", added ? "good" : "");
                }
                return;
            }
            if (act === "clear") {
                // The page's own box, not confirm() (30 Sept 2026).
                if (!await askFirst("Take everything out of this secret?", { danger: true })) return;
                const before = copyOfSecret();
                setSecretSequence(secret, []);
                paintHolds();
                if (await saveOrPutBack(before)) say("Cleared.", "");
                return;
            }
            if (act === "here") {
                const map = view.getMap();
                /* The middle of the frame as it sits, which is what "use the
                   view above" has to mean — the same thing the map settings
                   panel's Set start does. */
                const at = view.screenToPct(
                    els.stage.getBoundingClientRect().left + els.stage.clientWidth / 2,
                    els.stage.getBoundingClientRect().top + els.stage.clientHeight / 2
                );
                const before = copyOfSecret();
                secret.focusX = Math.round(at.x * 10) / 10;
                secret.focusY = Math.round(at.y * 10) / 10;
                secret.focusZoom = Math.round(view.getZoom() * 100) / 100;
                paintFocus();
                if (await saveOrPutBack(before)) say("Saved.", "good");
                return;
            }
            if (act === "auto") {
                const before = copyOfSecret();
                secret.focusX = null;
                secret.focusY = null;
                secret.focusZoom = null;
                paintFocus();
                if (await saveOrPutBack(before)) say("Automatic.", "");
                return;
            }
            if (act === "delete") {
                if (!await askFirst(`Delete "${esc(secret.name || secret.id)}"? Its rooms go back on the public map.`, { danger: true })) return;
                try {
                    await ctx.api.deleteWizardItem(ctx.token(), "reveal", secret.id);
                } catch (err) {
                    if (err.status === 401) return ctx.lockOut();
                    return say("Couldn't delete — " + (err.message || "try again."), "bad");
                }
                openSecretId = null;
                say("Deleted.", "good");
                await load();
            }
        });

        form.querySelector(".admin-wiz-cancel").addEventListener("click", async () => {
            if (!await mayLeave(form, "secret")) return;
            openSecretId = null;
            renderSecretList();
        });

        /* What the map will actually match (30 Sept 2026). Codes are
           compared by their letters and digits only — codeKey in
           netlify/functions/wizard.js — because the map's keyboard takes
           nothing else worth matching. So say so under the field whenever
           the code has anything else in it: "wingardium-leviosa" opens to
           "wingardiumleviosa" or "wingardium leviosa", and "–––" opens to
           nothing at all. */
        /* Accents folded first, exactly as the server's codeKey does, so
           "Lumos Máxima" is shown opening to "lumosmaxima" rather than
           "lumosmxima". And letters from outside a–z — Cyrillic, Greek and
           the like — have no key on the map at all and are dropped, so a
           code written only in them can never be opened: said as such,
           rather than as "no letters" when it plainly has some. */
        const codeKey = value => String(value || "").toLowerCase()
            .normalize("NFD").replace(/[̀-ͯ]/g, "")
            .replace(/[^a-z0-9]+/g, "");
        const codeInput = form.querySelector('[name="code"]');
        const codeHint = form.querySelector(".admin-wiz-code-hint");
        const showCodeHint = () => {
            const raw = codeInput.value.trim().toLowerCase().replace(/\s+/g, " ");
            const key = codeKey(raw);
            let text = "";
            if (raw && !key && /[\p{L}\p{N}]/u.test(raw)) text = "The map's keyboard only has the letters a–z and the digits 0–9, and this has none of them, so nothing typed can open it.";
            else if (raw && !key) text = "This has no letters or digits in it, so nothing typed can open it.";
            else if (key && key.length < 3) text = `Typed on the map it is "${key}" — the map ignores guesses shorter than three letters.`;
            else if (key && key !== raw.replace(/ /g, "")) text = `Only the letters a–z and the digits count: this opens to "${key}" typed with or without spaces.`;
            codeHint.textContent = text;
            codeHint.hidden = !text;
        };
        codeInput.addEventListener("input", showCodeHint);
        showCodeHint();

        form.addEventListener("submit", async e => {
            e.preventDefault();
            const read = name => form.querySelector(`[name="${name}"]`);
            /* Checked BEFORE any of it touches `secret` (30 Sept 2026). The
               fields used to be written into the record first and checked
               after, so a refused Save left the bad code (or a blank one) in
               it — and the next auto-save from this form (a reorder, the
               landing room, Use this view) sent it to the server without
               anyone pressing Save. Now the values are read into a copy,
               and only a copy that passes is put into the record. */
            const next = {
                name: read("name").value.trim(),
                code: read("code").value.trim(),
                hint: read("hint").value.trim(),
                message: read("message").value.trim(),
                enabled: read("enabled").checked
            };
            if (next.code && !codeKey(next.code)) return say("The code needs at least one letter a–z or digit.", "bad");
            if (!next.code) return say("It needs a code.", "bad");
            // The server's own rule since 30 Nov 2026: said here first, with
            // the same words, rather than after a round trip.
            if (codeKey(next.code).length < 3) return say("A code needs at least three plain letters or numbers.", "bad");
            const before = copyOfSecret();
            const sent = formState(form);
            const btn = form.querySelector("button[type=submit]");
            Object.assign(secret, next);
            if (btn) btn.disabled = true;
            const ok = await saveOrPutBack(before);
            if (btn) btn.disabled = false;
            if (ok) {
                // The heading, not the whole list: rebuilding it here would
                // throw away the form that was just submitted from, along
                // with wherever the page was scrolled to.
                refreshSecretRowSummary(secret);
                /* The fields now say what is saved, so they stop counting as
                   typing for the next reload to carry (26 Oct 2026). */
                /* The value too, trimmed as saved (27 Oct 2026): a stray
                   space left in a field kept it "typed" for isDirty, and
                   Log out asked about a secret that was saved. */
                /* Only a box still holding what was sent (24 Dec 2026, the bug
                   scan): one typed in while the save was out was written over. */
                for (const name of ["name", "code", "hint", "message"]) {
                    const box = read(name), now = box.value;
                    box.defaultValue = next[name];
                    box.value = now === sent.get(name) ? next[name] : now;
                }
                const on = read("enabled").checked;
                read("enabled").defaultChecked = next.enabled;
                read("enabled").checked = on;
                if (hasTyped(typedChanges(form))) say(SAVED_NOT_SINCE, "bad");
                else say("Saved.", "good");
            }
        });

        return form;
    }

    /* Saves, and leaves the screen alone.

       It used to re-render the whole list, which rebuilt the open form — and
       that is unusable once the form contains a list you edit a row at a
       time: every removal threw away the form you were working in, along
       with anything typed into it and where you had scrolled to. The caller
       now repaints the part that changed. */
    // In turn with any other save of the same secret (see inTurn): two quick
    // changes were two PUTs in flight at once (30 Nov 2026, the /wizard scan).
    function saveSecret(secret) {
        return inTurn(`reveal:${secret.id}`, async () => {
            const typing = secretTyping();
            try {
                await putRecord("reveal", secret);
            } catch (err) {
                if (err.status === 401) { ctx.lockOut(); return false; }
                say("Couldn't save — " + (err.message || "try again.") + (err.clash && typing ? CLASH_KEPT : ""), "bad");
                return false;
            }
            return true;
        });
    }

    /* The row summary at the top of a secret — "holds 3 rooms and 2 trails".
       Kept in step by hand because saveSecret no longer redraws the list, and
       a count that disagrees with the rows underneath it is worse than no
       count. */
    function refreshSecretRowSummary(secret) {
        const row = els.secretList && els.secretList.querySelector(`[data-secret="${secret.id}"]`);
        if (row) row.innerHTML = secretSummaryHtml(secret);
    }

    let adding = false;   // a second press while one was being made made two (24 Dec 2026)
    async function addSecret() {
        if (!ctx.canWrite() || adding) return;
        let created;
        adding = true;
        try {
            const holds = kind => picked.filter(p => p.kind === kind).map(p => p.id);
            created = await createItem("reveal", JSON.stringify([holds("room"), holds("path")]), {
                name: "A new secret",
                // Unique on the face of it, and useless on purpose: a blank
                // code would match the empty guesses the endpoint already
                // throws away, and a memorable default would be a code that
                // shipped by accident.
                code: `change-me-${Date.now().toString(36)}`,
                hint: "",
                message: "",
                rooms: holds("room"),
                paths: holds("path"),
                enabled: false
            });
        } catch (err) {
            if (err.status === 401) return ctx.lockOut();
            return say("Couldn't add it — " + (err.message || "try again."), "bad");
        } finally {
            adding = false;
        }
        /* The new one opens in place of the one that was open — unless that
           one has typing in it that hasn't been saved (26 Oct 2026). Opening
           the new one closed it and threw the typing away; now it stays
           open, and the new secret waits in the list. */
        const typing = secretTyping();
        await load();
        if (typing && openSecretId) return say("Added, not live yet. The open secret has unsaved changes, so it stays open.", "good");
        openSecretId = created.id;
        renderSecretList();
        say("Added, not live yet.", "good");
    }

    function imageFieldHtml(name, label, current) {
        return `
            <div class="admin-wiz-image-field" data-image-field="${name}">
                <span class="admin-field-label">${label}</span>
                <div class="admin-wiz-preview">${safeSrc(current) ? `<img src="${esc(safeSrc(current))}" alt="">` : ""}</div>
                <input type="hidden" name="${name}" value="${esc(current || "")}">
                <input type="file" name="${name}File" accept="image/*">
                ${current ? `<button type="button" class="admin-action-pill admin-pill-danger" data-clear>Remove</button>` : ""}
            </div>
        `;
    }

    function buildRoomForm(room) {
        const form = document.createElement("form");
        form.className = "admin-form is-open admin-wiz-inline-form";
        form.dataset.id = room.id;
        form.innerHTML = `
            ${field("Name", `<input type="text" name="name" required value="${esc(room.name)}">`)}
            ${field("Note — only needed when two rooms share a name", `<input type="text" name="note" value="${esc(room.note || "")}" placeholder="north, middle, by the lake…">`)}
            ${field("Full name from the sheet", `<input type="text" name="fullName" value="${esc(room.fullName || "")}" placeholder="Castle - Library">`)}
            ${field("Floor / area", `<input type="text" name="floor" value="${esc(room.floor || "")}" placeholder="Third Floor, Grounds, Hogsmeade…">`)}
            ${field("Status", `<select name="status">${STATUS_OPTIONS
                .map(([v, l]) => `<option value="${v}"${(room.status || "") === v ? " selected" : ""}>${l}</option>`).join("")}</select>`)}
            ${field("Description", `<textarea name="description" rows="5">${esc(room.description || "")}</textarea>`)}

            <div class="admin-wiz-images">
                ${imageFieldHtml("image", "Room picture", room.image)}
                ${imageFieldHtml("thumb", "Hover thumbnail — optional, the picture above is used when this is empty", room.thumb)}
            </div>

            <div class="admin-wiz-inspector-grid">
                ${/* Escaped although they are numbers in every row written
                     through this editor: netlify/functions/wizard.js stores
                     size and rotation as sent, without coercing them, so the
                     only thing making them numbers is the client that sent
                     them. The same goes for the map fields further down. */ ""}
                ${field("Size", `<input type="number" name="size" step="0.05" min="0.2" max="6" value="${esc(room.size == null ? 1 : room.size)}">`, true)}
                ${field("Rotation", `<input type="number" name="rotation" step="1" min="-180" max="180" value="${esc(room.rotation || 0)}">`, true)}
                ${field("Appears from", `<input type="number" name="fromZoom" step="0.1" min="1" value="${esc(room.fromZoom == null ? "" : room.fromZoom)}" placeholder="always">`, true)}
                ${field("Hidden past", `<input type="number" name="toZoom" step="0.1" min="1" value="${esc(room.toZoom == null ? "" : room.toZoom)}" placeholder="never">`, true)}
            </div>

            <label class="admin-field admin-wiz-check">
                <input type="checkbox" name="hidden"${room.hidden ? " checked" : ""}>
                <span>Hidden from the public map — its trails go with it</span>
            </label>

            <p class="admin-form-error" style="display:none;"></p>
            <div class="admin-form-actions">
                <button type="submit" class="admin-action-pill admin-pill-solid">Save</button>
                <button type="button" class="admin-action-pill admin-wiz-cancel">Cancel</button>
            </div>
        `;
        form.querySelectorAll("input[type=file]").forEach(ctx.wireDropzone);
        form.querySelector(".admin-wiz-cancel").addEventListener("click", () => {
            openRoomId = null;
            renderRoomList();
        });
        form.querySelectorAll("[data-clear]").forEach(btn => {
            btn.addEventListener("click", () => {
                const wrap = btn.closest("[data-image-field]");
                wrap.querySelector("input[type=hidden]").value = "";
                wrap.querySelector(".admin-wiz-preview").innerHTML = "";
                // Unsaved, so a reload carries it across (typedChanges).
                wrap.dataset.changed = "1";
            });
        });
        form.addEventListener("submit", e => submitRoomForm(e, form));
        return form;
    }

    // Opening a room's form from the map: expand it in the list and scroll
    // the list to it, so the two halves of the panel stay in step.
    async function openRoomForm(id) {
        if (openRoomId !== id && !await mayLeave(openFormOf(els.roomList), "room")) return;
        openRoomId = id;
        renderRoomList();
        if (window.WarrenTabs) window.WarrenTabs.show("wizard", "rooms");
        const row = els.roomList.querySelector(".admin-wiz-row.is-open");
        if (row) row.scrollIntoView({ behavior: "smooth", block: "center" });
    }

    async function submitRoomForm(e, form) {
        e.preventDefault();
        const errorEl = form.querySelector(".admin-form-error");
        const submitBtn = form.querySelector("button[type=submit]");
        const fd = new FormData(form);
        const name = (fd.get("name") || "").toString().trim();
        if (!name) {
            errorEl.textContent = "A room needs a name.";
            errorEl.style.display = "block";
            return;
        }
        submitBtn.disabled = true;
        submitBtn.textContent = "Saving…";
        errorEl.style.display = "none";

        /* This save's uploads, and whether the write was sent (30 Sept
           2026) — see the catch. */
        const fresh = new Map();
        let sent = false;
        const id = form.dataset.id;
        // The form as it was when Save was pressed (24 Dec 2026).
        const asSent = formState(form), asTyped = typedChanges(form);
        // Only the two picture fields this form writes.
        const room = find("room", id) || {};
        const before = [room.image, room.thumb].filter(v => typeof v === "string" && v);
        try {
            // Uploads first: a record saved with a picture that failed to
            // upload is a record that quietly lost its picture.
            const images = {};
            for (const key of ["image", "thumb"]) {
                const file = fd.get(key + "File");
                if (file && file.size) {
                    const slot = `room:${id}|${key}`, uploaded = await uploadFor(slot, name, file);
                    images[key] = uploaded.url;
                    fresh.set(slot, uploaded);
                } else {
                    images[key] = (fd.get(key) || "").toString();
                }
            }
            const numOrNull = v => (v === "" || v == null ? null : Number(v));
            const existing = find("room", id) || {};
            const everything = {
                note: (fd.get("note") || "").toString().trim(),
                fullName: (fd.get("fullName") || "").toString().trim(),
                floor: (fd.get("floor") || "").toString().trim(),
                status: (fd.get("status") || "").toString(),
                description: (fd.get("description") || "").toString(),
                size: Number(fd.get("size")) || 1,
                rotation: Number(fd.get("rotation")) || 0,
                fromZoom: numOrNull(fd.get("fromZoom")),
                toZoom: numOrNull(fd.get("toZoom")),
                hidden: fd.get("hidden") === "on"
            };
            /* ONLY WHAT WAS CHANGED IN THIS FORM, plus the name (30 Nov 2026,
               the /wizard scan). The form is built once and kept open, and
               every field in it was sent - so a room hidden with the
               inspector's Hide while its form was open went back on the
               public map when the form was saved, and the inspector's
               status, floor, size, turn and zoom band were put back the same
               way. A field still holding what the form was built with says
               nothing about what the room should be now; the record as it
               stands (`existing`) speaks for it instead. */
            const typed = new Set(asTyped.fields.map(f => f.name));
            const changes = { name };
            for (const key of Object.keys(everything)) {
                if (typed.has(key)) changes[key] = everything[key];
            }
            for (const key of ["image", "thumb"]) {
                const file = fd.get(key + "File");
                if ((file && file.size) || asTyped.pictures.some(p => p.dataset.imageField === key)) changes[key] = images[key];
            }
            /* A zoom band that ends before it starts is refused here too, and
               a typed one is held to the map's range (see bandValue). */
            for (const key of ["fromZoom", "toZoom"]) {
                if (key in changes && changes[key] != null) {
                    if (!Number.isFinite(changes[key])) delete changes[key];
                    else changes[key] = bandValue(changes[key]);
                }
            }
            const band = {
                fromZoom: "fromZoom" in changes ? changes.fromZoom : existing.fromZoom,
                toZoom: "toZoom" in changes ? changes.toZoom : existing.toZoom
            };
            if (bandInverted(band)) {
                fresh.forEach((up, slot) => uploadOver(slot, up, false));
                submitBtn.disabled = false;
                submitBtn.textContent = "Save";
                errorEl.textContent = BAND_INVERTED;
                errorEl.style.display = "block";
                return;
            }
            const outgoing = { ...existing, id, ...changes };
            const sentCarried = JSON.stringify(carriedOf(outgoing));
            sent = true;
            await inTurn(`room:${id}`, () => putRecord("room", outgoing));
            saveCount++;
            /* Written onto the loaded record as well. load() below carries
               unsaved moves across the reload from the record the pile
               points at — and size, rotation and the zoom band are among
               them — so without this a room that was both dragged and
               edited here had its new size put straight back to the old. */
            if (find("room", id)) Object.assign(existing, changes);
            keepInUndo("room", id, changes);
            /* And off the unsaved pile if what it holds went out with this
               save (30 Nov 2026, the /wizard scan): the whole record is sent,
               pending moves included, but the room stayed on the pile and
               the badge counted a change already saved. Only when nothing
               has moved it since the request left. */
            const live = find("room", id);
            if (live && JSON.stringify(carriedOf(live)) === sentCarried) {
                pending.delete(`room:${id}`);
                updateDirty();
            }
            /* Closed only if it still says what was saved, and only if it is
               still the one open (24 Dec 2026, the bug scan): typing done
               while the save was out went with the form, or another room's
               form was the one that shut. */
            settle(form, asSent);
            submitBtn.disabled = false;
            submitBtn.textContent = "Save";
            const typedSince = hasTyped(typedChanges(form));
            if (openRoomId === id && !typedSince) openRoomId = null;
            await load();
            /* The pictures this save replaced or removed, out of storage
               (30 Sept 2026) — they used to stay for good. After the reload,
               so dropUpload judges "still drawn" by the map as saved. */
            // Only a picture this form actually changed (30 Nov 2026): one
            // left alone is not in `changes` at all.
            before.filter(url => ("image" in changes || "thumb" in changes)
                && url !== outgoing.image && url !== outgoing.thumb).forEach(dropUpload);
            for (const key of ["image", "thumb"]) uploadsSettled(`room:${id}|${key}`, outgoing[key]);
            if (typedSince) say(SAVED_NOT_SINCE, "bad");
            else say("Saved.", "good");
        } catch (err) {
            /* A picture uploaded for a save that certainly did not happen
               belongs to nothing: an upload that failed part-way through, or
               a write the server refused outright. A write that was sent and
               then timed out, failed at the server or lost its answer may
               well have landed, so its pictures are kept — as the picture
               replace in onInspectorInput decides. A 401 keeps them too. */
            const refused = !sent || (err.status >= 400 && err.status < 500 && err.status !== 401);
            fresh.forEach((up, slot) => uploadOver(slot, up, !refused));
            /* The Save is over either way, so its button comes back first
               (27 Oct 2026, the bug scan). Left saying "Saving…" through the
               sign-in box, it told renderRoomList this form's Save was still
               going out, so the reload after signing back in kept the form
               whole with the button greyed for good: the typing it kept
               could never be saved. */
            submitBtn.disabled = false;
            submitBtn.textContent = "Save";
            if (err.status === 401) return ctx.lockOut();
            let where = errorEl, text = err.message || "Couldn't save that room.";
            if (err.clash) {
                // Theirs goes in underneath; what was typed is carried over it (see load).
                await load();
                const now = openFormOf(els.roomList);
                if (now && now.dataset.id === id) where = now.querySelector(".admin-form-error");
                text = "Not saved: " + err.message + CLASH_KEPT;
            }
            where.textContent = text;
            where.style.display = "block";
        }
    }

    async function addRoom() {
        // The same guard addSecret has. The button is greyed for a
        // view-only account, but a click that reached here anyway sent a
        // create the server refuses, and said so as a failure.
        if (!ctx.canWrite() || adding) return;
        adding = true;
        const box = els.stage.getBoundingClientRect();
        const middle = view.screenToPct(box.left + box.width / 2, box.top + box.height / 2);
        try {
            const created = await createItem("room", "", {
                name: "New room",
                x: round(middle.x), y: round(middle.y), size: 1
            });
            putIn("room", created);
            view.setData(data);
            view.render();
            select("room", created.id);
            // A form with typing in it, or still saving, stays open (24 Dec 2026), as addSecret does.
            const open = openFormOf(els.roomList);
            if (formSaving(open) || hasTyped(typedChanges(open))) {
                renderRoomList();
                return say("Room added in the middle of the view. The room you have open has unsaved changes, so it stays open.", "good");
            }
            openRoomForm(created.id);
            say("Room added in the middle of the view. Name it below, then drag it into place.", "good");
        } catch (err) {
            if (err.status === 401) return ctx.lockOut();
            say("Couldn't add a room — " + (err.message || "try again."), "bad");
        } finally {
            adding = false;
        }
    }

    // ---------- map settings ----------

    /* Built afresh on every load(), with whatever was typed and not yet
       saved carried into it (26 Oct 2026, see typedChanges) — it used to be
       replaced outright by the server's copy. Left alone entirely while its
       own Save is going out. */
    function renderMapSettings() {
        if (els.mapForm.querySelector("button[type=submit]:disabled")) return;
        const typed = typedChanges(els.mapForm);
        const map = view.getMap();
        els.mapForm.innerHTML = `
            ${field("Map title", `<input type="text" name="title" value="${esc(map.title || "")}">`)}
            ${field("Intro line — shown under the title", `<input type="text" name="intro" value="${esc(map.intro || "")}" placeholder="An interactive map of Origins Hogwarts">`)}
            <p class="admin-hint">Leave it empty and the page shows the line in the placeholder above, which is its default.</p>
            ${field("Credit", `<input type="text" name="credit" value="${esc(map.credit || "")}" placeholder="Map created by…">`)}

            <div class="admin-wiz-images">
                ${imageFieldHtml("background", "Parchment background — optional, the drawn texture shows through where there is none", map.background)}
                ${imageFieldHtml("backgroundDetail", "The same parchment, scanned larger — optional, fetched only when someone zooms in past the level below", map.backgroundDetail)}
                ${imageFieldHtml("footprint", "Fallback footprint sprite", map.footprint)}
            </div>
            <p class="admin-hint">The second sheet is what keeps the paper's grain from going soft
                up close. Nobody downloads it until they zoom past
                <strong>${esc(map.backgroundDetailZoom || 2.5)}&times;</strong>, so the map still opens on the
                small one. Leave it empty and the small sheet is simply scaled up, as it always was.</p>

            <div class="admin-wiz-inspector-grid">
                ${field("Sheet width (px)", `<input type="number" name="width" min="200" value="${esc(map.width)}">`, true)}
                ${field("Sheet height (px)", `<input type="number" name="height" min="200" value="${esc(map.height)}">`, true)}
                ${field("Closest zoom", `<input type="number" name="maxZoom" step="0.5" min="1" value="${esc(map.maxZoom)}">`, true)}
                ${field("Footprint gap", `<input type="number" name="footprintSpacing" step="0.1" min="0" value="${esc(map.footprintSpacing || 0)}">`, true)}
                ${/* Steps of 0.01 (26 Oct 2026). It was 0.05, and the
                     default it shows, 0.34, is not a step of 0.05 — so on a
                     map that had never set its own gap the browser refused
                     the whole form ("enter a valid value") and Save map
                     settings did nothing. */ ""}
                ${field("Gap from room names", `<input type="number" name="labelGap" step="0.01" min="0" max="6" value="${esc(map.labelGap == null ? 0.34 : map.labelGap)}">`, true)}
                ${field("Big sheet loads at", `<input type="number" name="backgroundDetailZoom" step="0.5" min="1" value="${esc(map.backgroundDetailZoom == null ? 2.5 : map.backgroundDetailZoom)}">`, true)}
            </div>
            <p class="admin-hint">How near a trail may come to a name, as a percentage of the sheet's
                width, for every trail that has not been given its own. 0 lets them touch the writing;
                around 0.3 is a hair's breadth; 1 is a clear margin. A single trail can differ — select
                it and set <strong>Gap from names</strong>.</p>

            <div class="admin-wiz-band-row">
                <span class="admin-hint" data-map-start-text>${openingViewHtml(map)}</span>
                <button type="button" class="admin-action-pill" data-map="start">Open here</button>
                <button type="button" class="admin-action-pill" data-map="start-clear">Open on the whole map</button>
            </div>
            <p class="admin-hint">Everything on the map is stored as a percentage, so re-exporting the parchment at a different size moves nothing.</p>

            <div class="admin-form-actions">
                <button type="submit" class="admin-action-pill admin-pill-solid">Save map settings</button>
            </div>
        `;
        els.mapForm.querySelectorAll("input[type=file]").forEach(ctx.wireDropzone);
        els.mapForm.querySelectorAll("[data-clear]").forEach(btn => {
            btn.addEventListener("click", () => {
                const wrap = btn.closest("[data-image-field]");
                wrap.querySelector("input[type=hidden]").value = "";
                wrap.querySelector(".admin-wiz-preview").innerHTML = "";
                wrap.dataset.changed = "1";
            });
        });
        carryTyped(els.mapForm, typed);
    }

    // The "Opens at …" line, on its own so the buttons below can repaint
    // just this rather than the whole form.
    function openingViewHtml(map) {
        return `Opens at
            <strong>${map.startZoom ? Math.round(map.startZoom * 100) + "%" : "the whole map"}</strong>${map.startZoom ? `, centred on ${(Number(map.startX) || 50).toFixed(0)}% / ${(Number(map.startY) || 50).toFixed(0)}%` : ""}.`;
    }

    /* The opening view, taken from wherever you happen to be looking.

       Typing four numbers into boxes to describe a view is a poor way to
       choose one. Pan and zoom until the map looks the way you want a
       visitor to find it, press the button, and that is the view. */
    let pendingStart = null;

    async function onMapFormClick(e) {
        const act = e.target.closest("[data-map]");
        if (!act) return;
        const map = view.getMap();
        if (act.dataset.map === "start") {
            const box = els.stage.getBoundingClientRect();
            const middle = view.screenToPct(box.left + box.width / 2, box.top + box.height / 2);
            pendingStart = { startX: round(middle.x), startY: round(middle.y), startZoom: Math.round(view.getZoom() * 100) / 100 };
        } else {
            pendingStart = { startX: null, startY: null, startZoom: null };
        }
        Object.assign(map, pendingStart);
        /* Only the line that describes the opening view is repainted. This
           used to call renderMapSettings(), which rebuilt the whole form
           from the stored map — so a title typed or a picture chosen just
           before pressing "Open here" was silently wiped. */
        const line = els.mapForm.querySelector("[data-map-start-text]");
        if (line) line.innerHTML = openingViewHtml(map);
        say("Opening view set. Press Save map settings to keep it.", "");
    }

    async function submitMapForm(e) {
        e.preventDefault();
        const fd = new FormData(els.mapForm);
        const submitBtn = els.mapForm.querySelector("button[type=submit]");
        submitBtn.disabled = true;
        submitBtn.textContent = "Saving…";
        const asSent = formState(els.mapForm), startSent = pendingStart;
        // The same upload bookkeeping as submitRoomForm (30 Sept 2026).
        const SHEETS = ["background", "backgroundDetail", "footprint"];
        const was = view.getMap() || {};
        const before = SHEETS.map(k => was[k]).filter(v => typeof v === "string" && v);
        const fresh = new Map();
        let sent = false;
        try {
            const images = {};
            for (const key of SHEETS) {
                const file = fd.get(key + "File");
                if (file && file.size) {
                    const slot = "map|" + key, uploaded = await uploadFor(slot, "map", file);
                    images[key] = uploaded.url;
                    fresh.set(slot, uploaded);
                } else {
                    images[key] = (fd.get(key) || "").toString();
                }
            }
            sent = true;
            await putRecord("map", {
                title: (fd.get("title") || "").toString(),
                intro: (fd.get("intro") || "").toString(),
                credit: (fd.get("credit") || "").toString(),
                width: Number(fd.get("width")),
                height: Number(fd.get("height")),
                maxZoom: Number(fd.get("maxZoom")),
                footprintSpacing: Number(fd.get("footprintSpacing")),
                backgroundDetailZoom: Number(fd.get("backgroundDetailZoom")) || 2.5,
                /* Not `|| 0.34`: 0 is a real answer here — it means "let the
                   trails touch the writing" — and || would quietly turn it
                   back into the default every time it was chosen. */
                labelGap: fd.get("labelGap") === "" || fd.get("labelGap") === null
                    ? 0.34 : Number(fd.get("labelGap")),
                ...(startSent || {}),
                ...images
            });
            /* What was typed, or "Open here" pressed, while it was out is kept
               (24 Dec 2026, the bug scan). The button comes back first: load
               leaves this form alone while its Save is out. */
            if (pendingStart === startSent) pendingStart = null;
            settle(els.mapForm, asSent);
            submitBtn.disabled = false;
            submitBtn.textContent = "Save map settings";
            const typedSince = !!pendingStart || hasTyped(typedChanges(els.mapForm));
            await load();
            // Sheets replaced or removed by this save — see submitRoomForm.
            before.filter(url => !Object.values(images).includes(url)).forEach(dropUpload);
            for (const key of SHEETS) uploadsSettled("map|" + key, images[key]);
            if (typedSince) say(SAVED_NOT_SINCE, "bad");
            else say("Map settings saved.", "good");
        } catch (err) {
            const refused = !sent || (err.status >= 400 && err.status < 500 && err.status !== 401);
            fresh.forEach((up, slot) => uploadOver(slot, up, !refused));
            if (err.status === 401) return ctx.lockOut();
            say("Couldn't save the map — " + (err.message || "try again.") + (err.clash ? CLASH_KEPT : ""), "bad");
        } finally {
            submitBtn.disabled = false;
            submitBtn.textContent = "Save map settings";
        }
    }

    // ---------- filling the window ----------

    /* The map, at the size of the whole page.

       Arranging ninety-three names in a frame a third of the window high is
       working through a letterbox. Expanded, the editor is the page: the
       toolbar, the map and the inspector, and nothing else. Escape closes
       it, because a full-screen thing with no way out is a trap. */
    function toggleExpanded(force) {
        const on = force == null ? !els.editor.classList.contains("is-expanded") : force;
        els.editor.classList.toggle("is-expanded", on);
        document.body.classList.toggle("admin-wiz-expanded", on);
        els.expandBtn.textContent = on ? "Shrink" : "Expand";
        els.expandBtn.setAttribute("aria-pressed", on ? "true" : "false");
        // The frame has changed size, so the fit has to be worked out again
        // or the map keeps the scale it had in the small one.
        requestAnimationFrame(() => view.refit());
    }

    // ---------- setting up ----------

    function init(context) {
        ctx = context;
        /* Once only. js/admin.js calls this on every sign-in, including
           signing back in after the session ran out, and a second run built
           a second map engine over the same stage with a second copy of
           every listener — each drag, click and arrow key then acted twice.
           A repeat call now just takes the new context (session, role) and
           reloads; the unsaved pile survives, because load() carries it
           across (see load). */
        if (view) {
            load();
            return;
        }
        els = {
            editor: $("wiz-admin-editor"),
            stage: $("wiz-admin-stage"),
            canvas: $("wiz-admin-canvas"),
            handles: $("wiz-admin-handles"),
            modes: $("wiz-admin-modes"),
            help: $("wiz-admin-help"),
            status: $("wiz-admin-status"),
            dirty: $("wiz-admin-dirty"),
            savePositions: $("wiz-admin-save-positions"),
            undoBtn: $("wiz-admin-undo"),
            discardBtn: $("wiz-admin-discard"),
            zoomLabel: $("wiz-admin-zoom"),
            inspector: $("wiz-admin-inspector"),
            expandBtn: $("wiz-admin-expand"),
            lockBtn: $("wiz-admin-lock"),
            roomList: $("wiz-rooms-list"),
            roomSearch: $("wiz-rooms-search"),
            secretList: $("wiz-secrets-list"),
            addSecretBtn: $("wiz-add-secret-btn"),
            /* Two of them, and both mean the same thing: the pill in the
               panel header and the one in the editor's own Add group. They
               are collected as a list rather than looked up singly because
               they used to share one id, which meant only the header pill
               was ever found and the editor's button did nothing. */
            addRoomBtns: [$("wiz-add-room-btn"), $("wiz-add-room-toolbar")].filter(Boolean),
            addLayerInput: $("wiz-add-layer-file"),
            mapForm: $("wiz-map-form")
        };
        if (!els.stage) return;

        /* The one-thing padlock. Kept in its own variable rather than on els
           because showLockPop and hideLockPop are called from a dozen places
           and `lockPop` reads better than `els.lockPop` at every one of
           them. */
        if (els.addSecretBtn) els.addSecretBtn.addEventListener("click", addSecret);

        lockPop = $("wiz-admin-lockpop");
        const lockOneBtn = $("wiz-admin-lock-one");
        if (lockOneBtn) {
            lockOneBtn.addEventListener("click", async () => {
                if (!lockPopFor) return;
                const { kind, id } = lockPopFor;
                const record = find(kind, id);
                hideLockPop();
                await setRecordLocked(kind, record, !isLocked(record));
            });
        }

        view = WizardMap({
            stage: els.stage,
            canvas: els.canvas,
            // Nothing on the editor's map is a button: a room is something
            // you drag, and a <button> that moves under the pointer fights
            // the drag with its own click and focus behaviour.
            roomsAreButtons: false,
            // A record hidden by its own zoom band is still a record that
            // has to be findable in order to be changed. See applyBands.
            revealHidden: true,
            // The invisible band along each trail that makes it clickable at
            // any zoom — see drawHitLine in js/wizard-map.js.
            trailHitLines: true,
            /* The map's double-click zoom stands down wherever the editor's
               own double-click acts (30 Nov 2026, the /wizard scan): on a
               trail or a picture it offers the padlock, on a dot it takes a
               bend out, and the 1.8x zoom that came with it also fired
               onView, which put the padlock away again at once. Rooms, the
               dots and the map's controls are left alone by the engine
               itself. A view-only account's double-click does nothing in the
               editor, so the map zooms for it as usual. */
            onDoubleClick: e => {
                if (!ctx || !ctx.canWrite()) return true;
                return !(e.target.closest && e.target.closest(
                    ".wiz-trail, .wiz-layer, .wiz-handle, .wiz-handle-line, .wiz-grip, .admin-wiz-lockpop"));
            },
            onView: z => {
                els.zoomLabel.textContent = `${Math.round(z * 100)}%`;
                // The padlock is placed in stage pixels beside one thing, so
                // panning or zooming leaves it pointing at empty parchment.
                hideLockPop();
                // The band buttons read "from here", so they have to know
                // where "here" is. And a layer's grip is positioned in
                // per cent of a box that has just changed scale.
                /* Redrawn only when the zoom has moved, at most once a frame,
                   and never under somebody typing in it (5 Oct 2026, the bug
                   scan): it was rebuilt on every frame of a pan, which threw
                   away a half-typed Floor or Name whose change had not fired
                   yet. A pan alone changes nothing the inspector shows. */
                if (selected) {
                    if (selected.kind === "layer") positionGrip(find("layer", selected.id));
                    if (Math.abs(z - inspectorZoom) > 0.0005 && !inspectorFrame) {
                        inspectorFrame = requestAnimationFrame(() => {
                            inspectorFrame = 0;
                            const typing = els.inspector.contains(document.activeElement) && /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName);
                            if (typing) return;
                            inspectorZoom = view.getZoom();
                            renderInspector();
                        });
                    }
                }
            },
            onPointerDown
        });

        /* The GIF maker draws the map as a visitor would see it, which means
           knowing which records are hidden and what each one's "appear at"
           does at a zoom the editor is not sitting at. It asks the view,
           rather than keeping its own copy of either. */
        if (window.WizardGif) window.WizardGif.attach(view);

        els.stage.addEventListener("pointermove", onPointerMove);
        window.addEventListener("pointerup", onPointerUp);
        /* A drag the browser calls off (a touch turned into a scroll, a pen
           lifted out of range; 18 Nov 2026, the scan) ends as a release does:
           with no pointerup it stayed on, and the next hover moved the room. */
        window.addEventListener("pointercancel", onPointerUp);
        els.stage.addEventListener("click", onMapClick);
        els.stage.addEventListener("dblclick", onMapDoubleClick);
        /* On the CAPTURE phase (30 Nov 2026, the /wizard scan), so a nudge
           can stop the same arrow key reaching the map's own handler on the
           stage, which pans - see onKeyDown. */
        document.addEventListener("keydown", e => {
            // Nothing reaches the map while it is being asked about.
            if (dialogOpen) return;
            if (els.editor.hidden || $("wiz-admin-stage") == null) return;
            const panel = document.querySelector('.admin-panel[data-panel="wizard"]');
            if (!panel || panel.hidden) return;
            const inField = !!(e.target.closest && e.target.closest("input, textarea, select"));
            if (e.key === "Escape") {
                // The padlock first: Escape puts it away, as a click does.
                if (lockPopFor) { hideLockPop(); return; }
                /* Not while typing in a field or with a list open (30 Nov
                   2026, the /wizard scan): Escape there belongs to the field,
                   and it collapsed the expanded editor under it. */
                if (!inField && els.editor.classList.contains("is-expanded")) {
                    return toggleExpanded(false);
                }
            }
            /* Ctrl+Z (Cmd+Z) takes back the last move - outside a field,
               where it is the field's own undo, and only with the focus on
               the map or nowhere (see keysAreForMap). */
            if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && (e.key === "z" || e.key === "Z")) {
                if (inField || !keysAreForMap() || !ctx.canWrite()) return;
                e.preventDefault();
                e.stopPropagation();
                undo();
                return;
            }
            onKeyDown(e);
        }, true);
        if (els.undoBtn) els.undoBtn.addEventListener("click", () => { if (ctx.canWrite()) undo(); });
        if (els.discardBtn) els.discardBtn.addEventListener("click", () => { if (ctx.canWrite()) discardUnsaved(); });

        els.modes.addEventListener("click", e => {
            const btn = e.target.closest("[data-mode]");
            if (btn) setMode(btn.dataset.mode);
        });
        els.savePositions.addEventListener("click", savePositions);
        els.expandBtn.addEventListener("click", () => toggleExpanded());
        if (els.lockBtn) els.lockBtn.addEventListener("click", () => setLocked(!locked));
        // Remembered, because it is a way of working rather than a setting
        // for one sitting: somebody arranging pictures wants it on all
        // afternoon, and having to find it again after every reload is how a
        // safety catch stops being used.
        try { setLocked(localStorage.getItem(LOCK_KEY) === "1"); } catch (err) { setLocked(false); }
        els.inspector.addEventListener("input", onInspectorInput);
        els.inspector.addEventListener("change", onInspectorInput);
        els.inspector.addEventListener("click", onInspectorClick);
        els.mapForm.addEventListener("submit", submitMapForm);
        els.mapForm.addEventListener("click", onMapFormClick);
        els.addRoomBtns.forEach(btn => btn.addEventListener("click", addRoom));
        els.addLayerInput.addEventListener("change", () => {
            const file = els.addLayerInput.files[0];
            els.addLayerInput.value = "";
            addLayer(file);
        });
        els.roomSearch.addEventListener("input", () => {
            roomQuery = els.roomSearch.value;
            renderRoomList();
        });
        $("wiz-admin-zoom-in").addEventListener("click", () => view.zoomBy(1.5));
        $("wiz-admin-zoom-out").addEventListener("click", () => view.zoomBy(1 / 1.5));
        $("wiz-admin-zoom-reset").addEventListener("click", () => view.setZoom(1));

        /* Leaving with unsaved moves loses real work — a pass over the map
           is deliberately not saved as it goes — and so, since 27 Oct 2026,
           does leaving with unsaved typing (isDirty). */
        window.addEventListener("beforeunload", e => {
            if (!isDirty()) return;
            e.preventDefault();
            e.returnValue = "";
        });

        setMode("move");
        load();
    }

    /* The panel is only drawn when it is first opened. Rendering a map into
       a hidden element gives every measurement a width of zero, so the fit
       is computed against nothing and the first view is wrong. */
    function onShown() {
        if (view) view.refit();
    }

    /* Whether leaving would lose anything (27 Oct 2026, the bug scan):
       unsaved moves, an opening view picked and not saved, or typing in the
       open room, the open secret or the map settings — which load() carries
       across a reload, so it is real work. js/admin.js asks before Log out
       throws it away, and the beforeunload in init before the tab closes;
       both used to see the moves alone. */
    function isDirty() {
        if (!view) return false;
        const openForm = list => list && list.querySelector(".admin-wiz-row.is-open .admin-wiz-row-form > form");
        return pending.size > 0 || !!pendingStart || secretTyping() ||
            hasTyped(typedChanges(openForm(els.roomList))) || hasTyped(typedChanges(els.mapForm));
    }

    /* Everything the next account must not inherit (27 Oct 2026, the bug
       scan): called by resetAccountPanels in js/admin.js on a log out or
       when somebody else signs in over a lock-out. The forms are emptied
       rather than redrawn, because renderRoomList, renderSecretList and
       renderMapSettings carry whatever they find typed in the old ones into
       the new (typedChanges) — which is how the last admin's typing reached
       whoever signed in next. The next init's load() draws them afresh. */
    function reset() {
        if (!view) return;
        pending.clear();
        unanswered.clear();
        pendingStart = null;
        openRoomId = null;
        openSecretId = null;
        roomQuery = "";
        if (els.roomSearch) els.roomSearch.value = "";
        els.roomList.innerHTML = "";
        if (els.secretList) els.secretList.innerHTML = "";
        els.mapForm.innerHTML = "";
        // Nor the last account's undo steps, nor its expanded editor, which
        // kept the page's scrolling switched off behind the sign-in (30 Nov
        // 2026, the /wizard scan).
        undoStack.length = 0;
        if (els.editor && els.editor.classList.contains("is-expanded")) toggleExpanded(false);
        updateDirty();
    }

    return { init, onShown, reload: load, isDirty, reset };
})();
