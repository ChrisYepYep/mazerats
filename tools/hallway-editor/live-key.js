/* The Caretaker's key, found on the floor (29 Nov 2026, his: "Keys for the lift shouldn't be locked in to hunts").
   It turns the lift's B slot (live-basement.js) and opens the Finders' Lounge (live-hunts.js), and once you have it it's yours for good.
   - Where it can be: map.keySpots [{ level, x, y }], picked in the editor's Map tab (Lift key spots), on the Hallways and on the Events
     Gallery each. One spot at a time, the same for everybody: keySlot cuts the time into stretches of 60 to 120 minutes, as live-lost.js's
     hustleSlot does for his seats, with its own seed, never the same spot twice running. Pure arithmetic on the time, so the page and the
     server (netlify/functions/hallway-progress.js, which requires this file) agree without asking each other.
   - Somebody who has the key never sees it. Click it and your Habbo walks to it, or beside it under furniture, and picks it up: a bubble,
     a flash, and the key saved in your progress (progress.js). The server takes the key only with the spot it was picked up from, and only
     if that's where the clock has it now, or had it up to GRACE_MS ago (picked up just as it moved).
   - Finishing a hunt no longer gives it. A key already held is never taken away. */
(function () {
    "use strict";
    /* ---------- the clock: pure, for the page and the server ---------- */
    const KEY_EPOCH = Date.UTC(2026, 10, 1), GRACE_MS = 120e3;
    const hash32 = n => { let h = (n ^ 0x7f4a7c15) >>> 0; h = Math.imul(h ^ (h >>> 16), 0x45d9f3b) >>> 0; h = Math.imul(h ^ (h >>> 13), 0x2c1b3c6d) >>> 0; return (h ^ (h >>> 16)) >>> 0; };
    let memo = null;
    /* the stretch `t` falls in, and the spot (0 to n-1) for it: { seat, from, to, i } */
    function keySlot(t, n) {
        n = Math.max(1, n | 0); if (!(t >= KEY_EPOCH)) return { seat: 0, from: -Infinity, to: KEY_EPOCH, i: -1 };
        let m = memo && memo.n === n && memo.from <= t ? memo : { n, i: 0, from: KEY_EPOCH, seat: hash32(7e6) % n };
        for (;;) { const to = m.from + (60 + hash32(m.i + 8e6) % 61) * 60e3; if (t < to) { memo = m; return { seat: m.seat, from: m.from, to, i: m.i }; } const i = m.i + 1; m = { n, i, from: to, seat: n > 1 ? (m.seat + 1 + hash32(i + 9e6) % (n - 1)) % n : 0 }; }
    }
    /* every spot on the file, the Hallways' first, then the Events Gallery's; only well-formed ones on a floor that's there and not the
       Basement. The same list on the page (the whole file) and on the server (its map, the gallery's floors already added to levels) */
    const KEY_UP_MAX = 90;
    const okSpot = s => !!s && typeof s.level === "string" && Number.isInteger(s.x) && Number.isInteger(s.y);
    function keySpotsOf(root) {
        if (!root || typeof root !== "object") return []; const g = root.gallery && typeof root.gallery === "object" ? root.gallery : null;
        const floors = new Set([...(Array.isArray(root.levels) ? root.levels : []), ...(g && Array.isArray(g.levels) ? g.levels : [])].filter(l => l && typeof l.id === "string" && !((l.k | 0) < 0)).map(l => l.id));
        return [...(Array.isArray(root.keySpots) ? root.keySpots : []), ...(g && Array.isArray(g.keySpots) ? g.keySpots : [])].filter(s => okSpot(s) && floors.has(s.level)).map(s => ({ level: s.level, x: s.x, y: s.y, ...(s.up > 0 ? { up: Math.min(KEY_UP_MAX, Math.round(s.up)) } : {}) }));      // up: raised in the editor with Ctrl, onto a table or a shelf (29 Nov 2026)
    }
    /* where the key is at time t: { level, x, y, from, to, n } or null with no spots */
    function keySpotAt(root, t) { const list = keySpotsOf(root); if (!list.length) return null; const s = keySlot(t, list.length); return { ...list[s.seat], from: s.from, to: s.to, n: list.length }; }
    /* the spot `at` is where the key is now, or was up to GRACE_MS ago */
    const same = (a, b) => !!a && !!b && a.level === b.level && a.x === b.x && a.y === b.y;
    const keyThereAt = (root, at, now) => okSpot(at) && (same(keySpotAt(root, now), at) || same(keySpotAt(root, now - GRACE_MS), at));
    const pure = { keySlot, keySpotsOf, keySpotAt, keyThereAt, KEY_EPOCH, GRACE_MS };
    if (typeof module !== "undefined" && module.exports) module.exports = pure;
    if (typeof window === "undefined") return;
    window.HallwayKey = { ...pure };
    const LIVE = window.HallwayLive; if (!LIVE) return;
    const PLAY = !!window.HALLWAY_PLAY;

    /* ---------- the key on the floor ---------- */
    const prog = () => window.HallwayProgress, LOST = () => window.HallwayLost;
    const rootNow = () => LIVE.root || LIVE.map;
    const allLevels = () => { const r = rootNow(); return r ? [...(r.levels || []), ...((r.gallery && r.gallery.levels) || [])] : []; };
    /* on the site, nothing is shown till this visitor's progress is in: a signed-in holder saw it for a moment */
    let ready = !PLAY; if (PLAY && prog()) prog().load().then(() => { ready = true; LIVE.wake(); }, () => { ready = true; });
    const held = () => { const p = prog(); return !!(p && p.get() && p.get().key); };
    const tabOpen = () => { const p = document.getElementById("tab-map"); return !PLAY && !!p && !p.hidden; };
    /* the time by the server's clock where it's known (progress.js, 29 Nov 2026 launch scan), so the key lies where the server has it */
    const clock = () => Date.now() + ((prog() && prog().clockOffset) || 0);
    /* a spot the server has just said no to: not shown again till the key moves on */
    let refused = null;
    /* the key's spot now, with its floor: null when nobody should see it */
    function now() {
        const s = keySpotAt(rootNow(), clock()); if (!s) return null; const l = allLevels().find(q => q.id === s.level); if (!l) return null;
        return { ...s, l };
    }
    function showing() {
        if (!ready || held() || document.body.classList.contains("hw-screensaver")) return null;
        if (!LIVE.walker && !tabOpen()) return null;      // in the editor: while walking, or with the Map tab open to see where it is
        const s = now(); if (s && refused && refused.from === s.from && same(refused, s)) return null; return s && LIVE.map && LIVE.map.levels.includes(s.l) ? s : null;
    }
    const img = new Image(); img.onload = () => LIVE.wake(); LIVE.loadPic(img, "art/wall/i_key.png");
    const cv = document.createElement("canvas"); cv.width = 33; cv.height = 56; const g = cv.getContext("2d", { willReadFrequently: true });
    const underFurni = s => LOST() && LOST().underFurni ? LOST().underFurni(s) : !LIVE.tileFree(s.l)(s.x, s.y);
    const where = s => { const z = (LIVE.nodeZ(s.l, s.x, s.y) || 0) + (s.up || 0), p = LIVE.mapPoint(s.x + .5, s.y + .5, z); return { z, X: Math.round(p[0]), Y: Math.round(p[1]) }; };
    /* what's in front: on your floor whatever's nearer the camera, across floors the floor above (live-lost.js inFront) */
    function inFront(l, x, y) { const w = LIVE.walker; if (!w) return false; const wl = LIVE.floor || w.l; if (l === wl) return x + y > w.x + w.y; return (l.k || 0) > (wl.k || 0); }
    let cutKey = "";
    function draw(c, ox, oy, nearer) {
        const s = showing(); if (!s || !img.complete || !img.naturalWidth) return; if (inFront(s.l, s.x, s.y) !== nearer) return;
        const q = where(s), x0 = q.X - 16, y0 = q.Y - 50, m = LIVE.mood(), key = [x0, y0, s.l.id, LIVE.tileGen, m ? m.a + m.b + (Math.round((+m.f || 0) * 40) / 40) : "-", nearer].join("|");
        /* small, flat on its tile, cut by whatever stands in front and tinted by the time of day, once per spot and light, as the lost things are. No glow */
        if (key !== cutKey) { cutKey = key; g.clearRect(0, 0, 33, 56); g.imageSmoothingEnabled = false; g.drawImage(img, 16 - (img.naturalWidth >> 1), 50 - (img.naturalHeight >> 1));
            LIVE.as({ x: s.x, y: s.y, z: q.z, l: s.l, dir: 2, frame: 0, st: null, under: !(s.up > 0) && underFurni(s) }, () => { LIVE.cutInFront(g, x0, y0); LIVE.tint(g); }); }
        c.save(); c.translate(ox, oy); c.scale(LIVE.zoom, LIVE.zoom); c.imageSmoothingEnabled = false; c.drawImage(cv, x0, y0); c.restore();
    }
    let layerErrors = 0; const safe = fn => (c, ox, oy) => { try { fn(c, ox, oy); } catch (e) { if (++layerErrors <= 3) console.error("Lift key:", e); } };
    LIVE.add({ still: true, under: safe((c, ox, oy) => draw(c, ox, oy, false)), over: safe((c, ox, oy) => draw(c, ox, oy, true)) });
    /* it moves on the clock: the still picture is drawn again when it does, or when it's picked up elsewhere (another tab) */
    let lastSig = ""; setInterval(() => { if (document.hidden) return; const s = showing(), sig = s ? s.level + "," + s.x + "," + s.y : "-"; if (sig !== lastSig) { lastSig = sig; LIVE.wake(); } }, 5000);

    /* ---------- picking it up ---------- */
    let going = null, taking = false;      // the spot being walked to; a pick-up waiting on the server
    async function pickUp(s) {
        going = null; const p = prog(); if (!p || held() || taking) return;
        const at = { level: s.level, x: s.x, y: s.y }, L = LOST(), says = (t, ms) => { if (L && L.say) L.say("You", t, false, ms || 3000); };
        /* it moved on while you walked over (and the grace is up): it's somewhere else now */
        if (!keyThereAt(rootNow(), at, clock())) { says("Huh? It's gone."); LIVE.wake(); return; }
        /* signed in, it's only yours once the server says so (it checks keyAt against its clock, hallway-progress.js); a guest's is kept in the
           browser at once. Nothing is said or opened till then (29 Nov 2026 launch scan, his) */
        let r; taking = true; try { r = p.takeKey ? await p.takeKey(at) : (p.save({ key: true, keyAt: at }), { ok: true }); } catch (e) { r = { error: true }; } finally { taking = false; }
        if (r.refused) { refused = { ...at, from: s.from }; says("Huh? It seems to have moved on. It'll turn up somewhere else.", 4500); LIVE.wake(); return; }
        if (!r.ok) { says("Hmm, I can't pick it up just now."); LIVE.wake(); return; }
        if (window.hwTrack) window.hwTrack("hallway_key_found");      // the Warren's Activity page (29 Nov 2026, his)
        if (L && L.say) L.say("You", "Found a key!", false, 3000);
        if (L && L.flash) L.flash("Found a key!", "It turns in the lift's B slot, down to the Basement.");
        LIVE.wake();
    }
    const reachFrom = s => LOST() && LOST().reachFrom ? LOST().reachFrom(s) : [[s.x, s.y]];
    LIVE.onClick((px, py) => {
        const s = showing(), w = LIVE.walker; if (!s || !w) return false; const q = where(s);
        if (Math.abs(px - q.X) > 13 || py > q.Y + 9 || py < q.Y - 11) return false;
        const near = (a, b) => Math.hypot(a[0] - w.x, a[1] - w.y) - Math.hypot(b[0] - w.x, b[1] - w.y), from = reachFrom(s).sort(near);
        if (!w.walking && w.l === s.l && from.some(([x, y]) => Math.round(w.x) === x && Math.round(w.y) === y)) { pickUp(s); return true; }
        for (const [x, y] of from) if (LIVE.walkTo(s.l, x, y, () => pickUp(s))) { going = s; return true; }
        /* boxed in by furniture: from a seat beside it, sitting down, as Lost Property does */
        const api = LIVE.editorApi && LIVE.editorApi(), seats = api && api.lostSeatsBeside ? api.lostSeatsBeside(s.l, s.x, s.y) : [];
        if (w.seat && !w.walking && seats.some(([x, y]) => w.seat.l === s.l && w.seat.x === x && w.seat.y === y)) { pickUp(s); return true; }
        for (const [x, y] of seats.sort(near)) if (LIVE.sitOn && LIVE.sitOn(s.l, x, y, () => pickUp(s))) { going = s; return true; }
        return true;      // it's the key, even if there's no way to it just now: the click isn't a walk to the floor under it
    });

    window.HallwayKey = { ...pure, now, showing, pickUp, get going() { return going; } };
    if (PLAY) return;

    /* ---------- the editor's Map tab: Lift key spots (map.keySpots [{ level, x, y }]) ----------
       "Pick spots", then click floor tiles to add or take them off; Done or Esc stops. Each spot is listed, with x to remove it and a click
       to go to it. While the Map tab is open every spot on the floor shown has a marker, the one the clock has now in gold, and the key
       itself lies there as players see it. Undo, redo and Save are the editor's own (snapshot/changed). The Problems tab says when there
       are none, and when one can't be reached (editor.js). */
    const api = () => LIVE.editorApi(), flash = t => api().flash(t);
    const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
    const btn = (t, fn, cls) => { const b = el("button", "btn small " + (cls || ""), t); b.type = "button"; b.addEventListener("click", fn); return b; };
    const spots = () => (LIVE.map && Array.isArray(LIVE.map.keySpots) ? LIVE.map.keySpots : []);
    const edit = fn => { const a = api(); a.snapshot(); fn(LIVE.map); a.changed(); };
    const levelOf = s => LIVE.map.levels.find(q => q.id === s.level);
    const reachable = (l, x, y) => !api().lostSpotReachable || api().lostSpotReachable(l, x, y);
    const STUCK = "Nobody can reach that tile, or a free tile next to it, so the key couldn't be picked up there.";
    const hhmm = t => new Date(t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    let box = null, picking = false; const ui = {};
    function build() {
        box.textContent = "";
        ui.hint = el("p", "hint"); ui.picking = el("div", "lp-picking"); ui.picking.hidden = true; ui.picking.append(el("span", "", "Click to put the key down where it shows. Hold Ctrl and move the mouse up or down to raise it. Click a spot again to take it off."), btn("Done", () => setPicking(false), "primary"));
        const row = el("div", "btn-row"); ui.pick = btn("Pick spots", () => setPicking(!picking)); ui.show = btn("Show where it is now", () => { const s = now(); if (s) go(s.l, s.x, s.y); }, "ghost"); row.append(ui.pick, ui.show);
        ui.list = el("ol", "lp-list"); ui.now = el("p", "hint dim");
        box.append(ui.picking, ui.hint, row, ui.list, ui.now); rows();
    }
    const place = s => { const l = levelOf(s); return (l ? l.name : "?") + " " + s.x + ", " + s.y; };
    function rows() {
        if (!ui.list) return; const all = spots(), n = now(), both = keySpotsOf(rootNow()).length, here = n && LIVE.map.levels.includes(n.l);
        ui.hint.textContent = all.length ? "The key lies on one of these at a time, the same for everyone, and moves to another every hour or two. Whoever has it never sees it again." : both ? "None on this map. The key moves between the spots on the other map." : "None yet, so nobody can get the key or reach the Basement. Pick a few spots players can walk to.";
        ui.pick.textContent = picking ? "Picking spots" : "Pick spots"; ui.pick.classList.toggle("primary", picking); ui.picking.hidden = !picking;
        ui.show.hidden = !n; ui.now.textContent = n ? "Now: " + (here ? place(n) : (n.l.name || "?") + " " + n.x + ", " + n.y + " on the other map") + ", until " + hhmm(n.to) + "." : "";
        ui.list.textContent = ""; ui.list.hidden = !all.length;
        all.forEach((s, i) => { const l = levelOf(s), stuck = !l || !reachable(l, s.x, s.y), li = el("li", "lp-row" + (here && n.level === s.level && n.x === s.x && n.y === s.y ? " on" : "") + (stuck ? " bad" : "")), b = el("button", "lp-name", place(s)); b.type = "button"; b.title = "Show it";
            b.addEventListener("click", () => { if (l) go(l, s.x, s.y); });
            li.append(el("span", "lp-num", String(i + 1)), b, el("span", "lp-meta", stuck ? "can't be reached" : here && same(n, s) ? "the key is here now" : ""), btn("×", () => remove(i), "ghost lp-x")); li.lastChild.setAttribute("aria-label", "Remove this spot"); ui.list.appendChild(li); });
    }
    function go(l, x, y) { if (api().level !== l) api().setFloor(l); const p = LIVE.mapPoint(x + .5, y + .5, LIVE.nodeZ(l, x, y) || 0); LIVE.camera(p[0], p[1] - 20); LIVE.wake(); }
    function remove(i) { edit(m => { if (m.keySpots) { m.keySpots.splice(i, 1); if (!m.keySpots.length) delete m.keySpots; } }); rows(); LIVE.wake(); }
    function setPicking(on) { picking = on; if (!on) { ghost = null; ctrlY = null; } if (on) arm(); else api().pickOnce(null); rows(); LIVE.wake(); }
    /* armed again before the click is dealt with, so what the click says isn't covered by pickOnce's own "Click the spot on the map" */
    function arm() { if (!picking) return; api().pickOnce(hit => { if (!picking) return; arm(); click(hit); }); }
    function click(hit) {
        /* where the key under the mouse is shown, raised as Ctrl left it: what you see is what goes down (29 Nov 2026, his: "rather than just clicking blind") */
        if (ghost) hit = { level: ghost.level, x: ghost.x, y: ghost.y }; const up = ghost ? ghost.up | 0 : 0;
        const l = hit && LIVE.map.levels.find(q => q.id === hit.level);
        if (!hit || hit.x === undefined || !l) { flash("That's not a floor tile."); return; }
        const i = spots().findIndex(s => s.level === hit.level && s.x === hit.x && s.y === hit.y);
        if (i >= 0) { remove(i); flash("Key spot taken off."); return; }
        if (l.k < 0) { flash("Not in the Basement: the key is what gets you there."); return; }
        if (!reachable(l, hit.x, hit.y)) { flash(STUCK); return; }
        edit(m => { (m.keySpots = m.keySpots || []).push({ level: hit.level, x: hit.x, y: hit.y, ...(up > 0 ? { up } : {}) }); }); rows(); LIVE.wake(); flash("Key spot added on " + l.name + " at " + hit.x + ", " + hit.y + (up ? ", raised " + up : "") + ".");
    }
    document.addEventListener("keydown", e => { if (picking && e.key === "Escape") setPicking(false); }, true);
    document.addEventListener("hw-pick-cancel", () => { if (picking) { picking = false; rows(); } });
    /* ---------- picking, as you'll see it (29 Nov 2026, his): the key itself lies on the tile under the mouse, cut by what's in front as players
       see it. Hold Ctrl and move the mouse up or down to raise it (onto a table, a shelf), as lamps are raised; the tile stays put meanwhile.
       It can share a tile with furniture: players pick it up from a tile beside it. ---------- */
    let ghost = null, ctrlY = null;
    const sameTile = (a, b) => !!a && !!b && a.level === b.level && a.x === b.x && a.y === b.y;
    const view = document.getElementById("view");
    if (view) view.addEventListener("pointermove", e => {
        if (!picking) { if (ghost) { ghost = null; LIVE.wake(); } return; }
        if (e.ctrlKey || e.metaKey) { if (!ghost) return; if (ctrlY === null) { ctrlY = e.clientY; return; } const d = Math.trunc((ctrlY - e.clientY) / 2); if (!d) return; ctrlY -= d * 2; const up = Math.max(0, Math.min(KEY_UP_MAX, (ghost.up | 0) + d)); if (up !== ghost.up) { ghost = { ...ghost, up }; LIVE.wake(); } return; }
        ctrlY = null; const t = api().tileAt(e.clientX, e.clientY), l = t && LIVE.map.levels.find(q => q.id === t.level), next = l && t.x !== undefined ? { level: t.level, x: t.x, y: t.y, up: 0 } : null;
        if (next && sameTile(next, ghost)) return; ghost = next; LIVE.wake();
    });
    if (view) view.addEventListener("pointerleave", () => { if (ghost && ctrlY === null) { ghost = null; LIVE.wake(); } });
    document.addEventListener("keyup", e => { if (e.key === "Control" || e.key === "Meta") ctrlY = null; });
    const gcv = document.createElement("canvas"); gcv.width = 33; gcv.height = 56; const gg = gcv.getContext("2d", { willReadFrequently: true }); let gKey = "";
    function drawKeyAt(c, ox, oy, s) {
        if (!img.complete || !img.naturalWidth) return; const q = where(s), x0 = q.X - 16, y0 = q.Y - 50, k = [x0, y0, s.l.id, s.x, s.y, s.up | 0, LIVE.tileGen].join("|");
        if (k !== gKey) { gKey = k; gg.clearRect(0, 0, 33, 56); gg.imageSmoothingEnabled = false; gg.drawImage(img, 16 - (img.naturalWidth >> 1), 50 - (img.naturalHeight >> 1));
            LIVE.as({ x: s.x, y: s.y, z: q.z, l: s.l, dir: 2, frame: 0, st: null, under: !(s.up > 0) && underFurni(s) }, () => LIVE.cutInFront(gg, x0, y0)); }
        c.save(); c.translate(ox, oy); c.scale(LIVE.zoom, LIVE.zoom); c.imageSmoothingEnabled = false; c.drawImage(gcv, x0, y0); c.restore();
    }
    /* the spots: Lost Property's markers (lost-editor.js), a diamond on the tile and a pin over it; gold for the one the key's on now, red for one
       nobody can reach, its number beside the pin. A raised one has its pin start at the key's height */
    LIVE.add({ still: true, over: (c, ox, oy) => {
        if (!tabOpen() || !LIVE.map) return; const z = LIVE.zoom, lv = api().level, n = now();
        const diamond = (X, Y, YK, stroke, fill, w, dash) => { c.save(); c.beginPath(); c.moveTo(X, Y - 8 * z); c.lineTo(X + 16 * z, Y); c.lineTo(X, Y + 8 * z); c.lineTo(X - 16 * z, Y); c.closePath(); c.lineWidth = Math.max(2, w); if (dash) c.setLineDash([4 * z, 3 * z]); c.strokeStyle = stroke; c.fillStyle = fill; c.fill(); c.stroke(); const r = Math.max(4, 3 * z), h = Math.max(14, 12 * z); c.setLineDash([]); c.lineWidth = Math.max(1.5, z); c.strokeStyle = "rgba(0,0,0,.75)"; c.beginPath(); c.moveTo(X, Y); c.lineTo(X, YK - h); c.stroke(); c.beginPath(); c.arc(X, YK - h - r, r, 0, Math.PI * 2); c.fillStyle = stroke; c.fill(); c.stroke(); c.restore(); return YK - h - r; };
        spots().forEach((s, i) => { const l = levelOf(s); if (!l || l !== lv) return; const f = LIVE.mapPoint(s.x + .5, s.y + .5, LIVE.nodeZ(l, s.x, s.y) || 0), X = ox + f[0] * z, Y = oy + f[1] * z, YK = Y - (s.up | 0) * z, on = same(n, s), stuck = !reachable(l, s.x, s.y), col = stuck ? "#ff6a5c" : on ? "#ffe066" : "#ff5fd2";
            const top = diamond(X, Y, YK, col, stuck ? "rgba(255,106,92,.25)" : on ? "rgba(255,224,102,.3)" : "rgba(255,95,210,.22)", Math.max(1, z) * (on ? 2 : 1), false);
            if (!(n && on && showing())) drawKeyAt(c, ox, oy, { ...s, l });      // the key as it lies there (the one the clock has now is drawn already)
            c.save(); c.font = "bold " + Math.round(Math.max(10, 5 * z)) + "px sans-serif"; c.textAlign = "left"; c.textBaseline = "middle"; c.lineWidth = 3; c.strokeStyle = "rgba(0,0,0,.85)"; c.strokeText(String(i + 1), X + Math.max(6, 4 * z), top); c.fillStyle = col; c.fillText(String(i + 1), X + Math.max(6, 4 * z), top); c.restore(); });
        if (ghost && picking) { const l = LIVE.map.levels.find(q => q.id === ghost.level); if (l && l === lv) { const f = LIVE.mapPoint(ghost.x + .5, ghost.y + .5, LIVE.nodeZ(l, ghost.x, ghost.y) || 0), X = ox + f[0] * z, Y = oy + f[1] * z, taken = spots().some(q => sameTile(q, ghost)), ok = l.k >= 0 && reachable(l, ghost.x, ghost.y);
            diamond(X, Y, Y - (ghost.up | 0) * z, taken ? "#ff6a5c" : ok ? "#9fe08a" : "#ff6a5c", taken || !ok ? "rgba(255,106,92,.2)" : "rgba(159,224,138,.25)", Math.max(1, z) * 2, true);
            if (!taken) drawKeyAt(c, ox, oy, { ...ghost, l });
            if (ghost.up) { c.save(); c.font = "bold " + Math.round(Math.max(10, 5 * z)) + "px sans-serif"; c.textAlign = "center"; c.lineWidth = 3; c.strokeStyle = "rgba(0,0,0,.85)"; c.strokeText("raised " + ghost.up, X, Y + 14 * z); c.fillStyle = "#9fe08a"; c.fillText("raised " + ghost.up, X, Y + 14 * z); c.restore(); } } }
    } });
    /* the list follows undo, redo, a map switch, the floor shown and the clock */
    let sig = "";
    setInterval(() => { if (!box) { const b = document.getElementById("keyBox"); if (b && LIVE.map) { box = b; build(); } return; }      /* not kept till the map is in: found first, it was never filled (29 Nov 2026) */ const o = tabOpen(); if (!o && picking) setPicking(false); if (!o) return;
        const n = now(), s = JSON.stringify(spots()) + "|" + (LIVE.map && LIVE.map.levels.length) + "|" + (api().level && api().level.id) + "|" + (n ? n.level + n.x + "," + n.y + n.to : "") + picking + keySpotsOf(rootNow()).length;
        if (s !== sig) { sig = s; rows(); LIVE.wake(); } }, 400);
    window.HallwayKey = { ...window.HallwayKey, setPicking, click, get picking() { return picking; } };
})();
