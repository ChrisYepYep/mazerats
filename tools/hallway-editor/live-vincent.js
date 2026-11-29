/* Vincent (29 Nov 2026, the owner's: "Add a NPC based on habbo origins user Vincent and save his current look and lock it, the same way we
   have with hustle"). A passer-by, not staff: hustle is the Lost Property man, Vincent has only heard what's gone missing.

   - His look is saved in art/npc/vincent (std, sit and the four walking frames, all eight ways), so it never changes.
   - Every hour or two, on one clock for everybody (vincentSlot, worked out from the time as hustleSlot is), he comes out of the door to
     Mirage Manor on Floor 1, walks the real way to the Theatredrome and goes into its tunnel, out of sight. Arrive mid-walk and he's where
     the clock says. The door opens for him if it's in view.
   - During your own Lost Property search he walks out of the Theatredrome's tunnel to one of his seats (map.vincentSeats [{ level, x, y }],
     picked in the editor's Lost Property tab) and sits. Walk up to him and he offers clues for what's missing: the same ask as hustle's
     (HallwayLost.clueFacts, the server's "hint"), so they count the same, to the same limit of three, for the same points.
   - When the search ends (found, handed in or out of time) he gets up and walks back into the tunnel. The search wins over the routine walk.
   - Drawn as hustle is: cut by what stands in front, tinted by the time of day, an ordinary layer so the screensaver's dimming covers him. */
(function () {
    "use strict";
    /* ---------- the routine walk's clock: stretches of 60 to 120 whole minutes from V_EPOCH, each length from its number by a fixed hash; the
       walk starts LEAD_MS after a stretch begins (the door opening first). Pure arithmetic, checked in node by tools/test-hallway-lost.js ---------- */
    const V_EPOCH = Date.UTC(2026, 10, 1, 0, 23), LEAD_MS = 1200, MS_PER_TILE = 500, WALK_FRAME_MS = 84;      // the walk's, as editor.js stepWalk
    const hash32 = n => { let h = (n ^ 0x3c6ef372) >>> 0; h = Math.imul(h ^ (h >>> 16), 0x85ebca6b) >>> 0; h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0; return (h ^ (h >>> 16)) >>> 0; };
    let slotMemo = null;
    /* the stretch `t` falls in: { i, from, to }; his walk that stretch starts at from + LEAD_MS */
    function vincentSlot(t) {
        if (!(t >= V_EPOCH)) return { i: -1, from: -Infinity, to: V_EPOCH };
        let m = slotMemo && slotMemo.from <= t ? slotMemo : { i: 0, from: V_EPOCH };
        for (;;) { const to = m.from + (60 + hash32(m.i + 3e6) % 61) * 60e3; if (t < to) { slotMemo = m; return { i: m.i, from: m.from, to }; } m = { i: m.i + 1, from: to }; }
    }
    /* where a walk has got to: pts [{ l, x, y, z, seat? }] walked from t0 at a tile per half second, as the Habbo walks */
    const DIRS = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]];
    const dirOf = (dx, dy) => { const sx = Math.sign(Math.round(dx * 100)), sy = Math.sign(Math.round(dy * 100)); return DIRS.findIndex(d => d[0] === sx && d[1] === sy); };
    const lengthOf = pts => { let n = 0; for (let i = 1; i < pts.length; i++) n += Math.max(Math.abs(pts[i].x - pts[i - 1].x), Math.abs(pts[i].y - pts[i - 1].y)); return n; };
    function along(pts, t0, t) {
        let d = Math.max(0, (t - t0) / MS_PER_TILE), dir = 4;
        for (let i = 0; i < pts.length - 1; i++) {
            const a = pts[i], b = pts[i + 1], len = Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y)); if (!len) continue;
            const f = dirOf(b.x - a.x, b.y - a.y); if (f >= 0) dir = f;
            if (d < len) { const k = d / len; return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k, l: a.l, st: (b.l && b.l.stair) || null, dir, walking: true, i, next: b, frame: Math.floor((t - t0) / WALK_FRAME_MS) % 4 }; }
            d -= len;
        }
        const e = pts[pts.length - 1]; return { x: e.x, y: e.y, z: e.z, l: e.l, st: null, dir: e.seat ? e.seat.dir : dir, walking: false, done: true, seat: e.seat || null, i: pts.length - 1, frame: 0 };
    }
    if (typeof module !== "undefined" && module.exports) module.exports = { vincentSlot, V_EPOCH, LEAD_MS, along, lengthOf, MS_PER_TILE };
    const LIVE = typeof window !== "undefined" && window.HallwayLive; if (!LIVE) return;
    const PLAY = !!window.HALLWAY_PLAY, LOST = () => window.HallwayLost, H = () => window.__hallway, V = "Vincent";
    const tilesOf = p => window.FurniParts && FurniParts.tiles ? FurniParts.tiles(p) : [[p.x, p.y]];
    const SEAT_KS = { chair: 3, sofa: 3, ghsofa: 3, ghchair: 3, barstool: 11 };      // how high the seat lifts you (editor.js SEAT_LIFT)
    const seatAt = (l, x, y) => (l.props || []).find(p => SEAT_KS[p.k] !== undefined && tilesOf(p).some(t => t[0] === x && t[1] === y)) || null;
    const facing = p => { const r = window.FurniParts ? FurniParts.rotOf(p) : (p.rot || 0); return p.k === "sofa" || p.k === "ghsofa" || p.k === "ghchair" ? (r ? 2 : 4) : [2, 4, 6, 0][r & 3]; };
    const onHallway = () => LIVE.place === "hallway" && !!LIVE.map;

    /* ---------- the places he walks between, worked out once per map and edit ---------- */
    let plan = null;
    function places() {
        const map = LIVE.map; if (!onHallway()) return null;
        const key = LIVE.changedAt + "|" + map.levels.length + "|" + !!(H() && H().doorFront);      // worked out again once the engine's door code is there
        if (plan && plan.map === map && plan.key === key) return plan;
        plan = { map, key, seatRoutes: new Map(), routine: null, door: null, deep: null };
        const rooms = LIVE.graphLevels || [], api = H();
        /* the theatre's tunnel: its third row, out of sight, as the entrance's (editor.js stairLevels "the Theatredrome's tunnel") */
        const q = (map.theatres || [])[0], TH = q && rooms.find(r => r.stair && r.stair.theatre === q), ql = TH && TH.stair.low;
        if (TH) { const m = q.at + 4, x = q.axis === "x" ? m : q.line - 3, y = q.axis === "x" ? q.line - 3 : m; if (TH.tiles.has(x + "," + y)) plan.deep = { l: TH, x, y, z: TH.tiles.get(x + "," + y) }; }
        /* the way in: from the tile in front, or, with something standing there (his rope across it on 29 Nov), straight in past it from the
           first free tile out in front. plan.gate is where the way in starts; plan.inPts the tiles from it to the back row */
        if (plan.deep) { const m = q.at + 4, at = (k, l) => { const x = q.axis === "x" ? m : q.line + k, y = q.axis === "x" ? q.line + k : m; return { l, x, y, z: l.tiles ? l.tiles.get(x + "," + y) : LIVE.nodeZ(l, x, y) || 0 }; }, free = LIVE.tileFree(ql);
            const direct = free(at(0, ql).x, at(0, ql).y) && LIVE.route(ql, at(0, ql).x, at(0, ql).y, TH, plan.deep.x, plan.deep.y);
            if (direct) { plan.gate = direct[0]; plan.inPts = direct; }
            else for (let k = 1; k <= 4 && !plan.gate; k++) { const g0 = at(k, ql); if (!free(g0.x, g0.y)) continue; plan.gate = g0; plan.inPts = []; for (let j = k; j >= 0; j--) plan.inPts.push(at(j, ql)); for (let j = -1; j >= -3; j--) plan.inPts.push(at(j, TH)); }
            if (!plan.gate) plan.deep = null; }
        /* the door to Mirage Manor, by its name, or where it was on 29 Nov (Floor 1, side wall line 36, at 18) */
        let door = null, dl = null; for (const l of map.levels) for (const d of (l.doors || [])) if (!door && d.name === "Mirage Manor") { door = d; dl = l; }
        if (!door) { dl = map.levels.find(l => l.name === "Floor 1"); door = dl && (dl.doors || []).find(d => d.axis === "y" && d.line === 36 && d.at === 18); }
        const DR = door && rooms.find(r => r.stair && r.stair.door === door);
        if (DR && plan.deep && api && api.doorFront) {
            const fr = api.doorFront(door)[0], inside = [];
            for (let k = 3; k >= 1; k--) { const x = door.axis === "x" ? fr[0] : door.line - k, y = door.axis === "x" ? door.line - k : fr[1]; if (DR.tiles.has(x + "," + y)) inside.push({ l: DR, x, y, z: DR.tiles.get(x + "," + y), inDoor: true }); }
            const way = pathBetween({ l: dl, x: fr[0], y: fr[1] }, plan.deep);
            if (way && inside.length) { plan.routine = [...inside, ...way]; plan.door = { d: door, l: dl }; }
        }
        return plan;
    }
    /* a walk between two tiles, by the real walkable way, and for the tunnel's tiles by the way in (plan.inPts) */
    const same = (p, q) => p.l.id === q.l.id && p.x === q.x && p.y === q.y;
    function pathBetween(a, b) {
        const pl = plan, ins = (pl && pl.inPts) || [], ia = ins.findIndex(p => same(p, a)), ib = ins.findIndex(p => same(p, b));
        if (ia >= 0 && ib >= 0) return ia <= ib ? ins.slice(ia, ib + 1) : ins.slice(ib, ia + 1).reverse();
        const g = pl && pl.gate;
        if (ia >= 0) { const w = LIVE.route(g.l, g.x, g.y, b.l, b.x, b.y); return w ? [...ins.slice(0, ia + 1).reverse(), ...w.slice(1)] : null; }
        if (ib >= 0) { const w = LIVE.route(a.l, a.x, a.y, g.l, g.x, g.y); return w ? [...w, ...ins.slice(1, ib + 1)] : null; }
        return LIVE.route(a.l, a.x, a.y, b.l, b.x, b.y);
    }
    /* a seat and the tile he gets on it from: in front of it, else beside it */
    function seatRoute(s, from) {
        const pl = places(); if (!pl || !from) return null; const ck = s.level + "|" + s.x + "|" + s.y + "|" + from.l.id + "|" + from.x + "|" + from.y;
        if (pl.seatRoutes.has(ck)) return pl.seatRoutes.get(ck); const r = seatRouteNew(s, from); pl.seatRoutes.set(ck, r); return r;
    }
    function seatRouteNew(s, from) {
        const l = LIVE.map.levels.find(q => q.id === s.level), p = l && l.k >= 0 && seatAt(l, s.x, s.y); if (!p) return null;
        const dir = facing(p), free = LIVE.tileFree(l), d = DIRS[dir], tries = [[s.x + d[0], s.y + d[1]], ...DIRS.map(e => [s.x + e[0], s.y + e[1]])].filter(([x, y], i, all) => free(x, y) && all.findIndex(q => q[0] === x && q[1] === y) === i);
        for (const [ex, ey] of tries) { const way = pathBetween(from, { l, x: ex, y: ey }); if (!way) continue;
            const z = (LIVE.tileZ(l, s.x, s.y) || 0) + SEAT_KS[p.k], seat = { x: s.x, y: s.y, l, dir, p };
            return { pts: [...way, { l, x: s.x, y: s.y, z, seat }], entry: way[way.length - 1], seat }; }
        return null;
    }
    const seatList = () => { const map = LIVE.map; return map && Array.isArray(map.vincentSeats) ? map.vincentSeats : []; };
    const seatOk = s => { const l = LIVE.map && LIVE.map.levels.find(q => q.id === s.level); return !!(l && l.k >= 0 && seatAt(l, s.x, s.y)); };

    /* ---------- what he's doing ---------- */
    /* mode: "routine" (the clock's walk, or out of sight), "search" (out to a seat, or sat on it), "back" (walking back in) */
    let mode = "routine", walk = null, backEnd = 0, roundWas = null, forced = null, opened = -1, tried = { r: null, at: -1 };      // tried: a search no seat could be reached for isn't tried again till an edit
    const roundNow = () => { const L = LOST(); return L && L.round ? L.round : null; };
    function routineAt(now) {
        const pl = places(); if (!pl || !pl.routine) return null; const sl = vincentSlot(now), t0 = sl.from + LEAD_MS; if (sl.from < backEnd) return null;
        if (now < t0) return { before: true, slot: sl };
        const a = along(pl.routine, t0, now); if (a.done) return null; a.slot = sl; return a;
    }
    /* where he is now, whatever he's doing: null when he's out of sight */
    function where(now) {
        if (forced) return forced;
        if (walk) { const a = along(walk.pts, walk.t0, now); if (a.done && walk.gone) return null; return a; }
        const r = routineAt(now); return r && !r.before ? r : null;
    }
    /* a new walk from wherever he is to `to` (a seat's route, or the tunnel's back row) */
    function walkFrom(now, goal) {
        const at = where(now), pl = places(); if (!pl || !pl.deep) return null;
        if (!at) return goal === "deep" ? null : seatRoute(goal, pl.deep);      // out of sight: from the tunnel's back row
        /* sat: up off the seat to the tile he got on from. Mid-step: on to the tile he's stepping to (back to that tile if it was the seat), then on from there */
        const here = { l: at.l, x: at.x, y: at.y, z: at.z }, entry = walk && walk.entry;
        const start = at.seat ? entry || here : at.walking ? (at.next.seat ? entry : at.next) : here, head = at.seat || at.walking ? [here] : [];
        if (!start) return null;
        const r = goal === "deep" ? (() => { const w = pathBetween({ ...start, l: fresh(start.l) }, pl.deep); return w ? { pts: w } : null; })() : seatRoute(goal, { ...start, l: fresh(start.l) });
        if (!r) return null; return { ...r, pts: [...head, ...r.pts] };
    }
    function pickSeat() {
        /* not a seat hustle is on, or moves to before the search can be over (29 Nov 2026 launch scan, his) */
        const L = LOST(), hss = L && L.hustleSeatsSoon ? L.hustleSeatsSoon((L.LIMIT_MS || 900e3) + (L.GRACE_MS || 20e3) + 5 * 60e3) : [L && L.hustleSeat && L.hustleSeat()].filter(Boolean), w = LIVE.walker, ok = seatList().filter(seatOk).filter(s => !hss.some(hs => hs && hs.l.id === s.level && hs.x === s.x && hs.y === s.y) &&!(w && w.seat && w.seat.l.id === s.level && w.seat.x === s.x && w.seat.y === s.y));
        for (const s of ok.sort(() => Math.random() - .5)) if (seatRoute(s, places() && places().deep)) return s;
        return null;
    }
    function step(now) {
        if (!onHallway() || forced) return;
        const r = roundNow();
        if (r && mode !== "search" && (r !== tried.r || LIVE.changedAt !== tried.at)) { tried = { r, at: LIVE.changedAt }; const s = pickSeat(); if (s) { const w = walkFrom(now, s); if (w) { walk = { ...w, t0: now, round: r }; mode = "search"; roundWas = r; LIVE.wake(); } } }
        else if (!r && mode === "search") { const found = LOST() && LOST().carrying; leaveChat(walk && along(walk.pts, walk.t0, now).done ? (found ? "You found it? Nice one! I'm off to catch the show." : "Out of time? Never mind. I'd better go and catch the show.") : null);
            const w = walkFrom(now, "deep"); walk = w ? { ...w, t0: now, gone: true } : null; mode = walk ? "back" : "routine"; if (!walk) backEnd = now; roundWas = null; LIVE.wake(); }
        else if (mode === "search" && walk) { const a = along(walk.pts, walk.t0, now);
            /* his chair taken away (an edit) while he's out: back in he goes */
            if (a.done && a.seat && !seatAt(fresh(a.seat.l), a.seat.x, a.seat.y)) { leaveChat(null); const w = walkFrom(now, "deep"); walk = w ? { ...w, t0: now, gone: true } : null; mode = walk ? "back" : "routine"; if (!walk) backEnd = now; } }
        if (mode === "back" && walk && along(walk.pts, walk.t0, now).done) { walk = null; mode = "routine"; backEnd = now; LIVE.wake(); }
        /* the routine walk: the door opens for him, if it's on show */
        if (mode === "routine") { const a = routineAt(now), pl = places(); if (a && pl && pl.door && opened !== a.slot.i && (a.before || a.i < 3)) { const api = H(), d = pl.door.d; opened = a.slot.i;
            if (api && api.setDoor && !api.doorIsOpen(d) && doorInView(pl.door)) api.setDoor(d, true, 3800); } }
    }
    function doorInView(dr) {
        const here = LIVE.floor || (LIVE.editorApi && LIVE.editorApi().level); if (here && here !== dr.l) return false;
        const d = dr.d, z = LIVE.tileZ(dr.l, d.axis === "x" ? d.at : d.line, d.axis === "x" ? d.line : d.at) || 0, p = d.axis === "x" ? LIVE.mapPoint(d.at + 1, d.line, z + 30) : LIVE.mapPoint(d.line, d.at - 1, z + 30), v = LIVE.view();
        return p[0] > v.x0 - 40 && p[0] < v.x1 + 40 && p[1] > v.y0 - 80 && p[1] < v.y1 + 80;
    }

    /* ---------- drawing him: as hustle is, from his saved frames, cut and tinted once per spot and light ---------- */
    const imgs = new Map(); const img = (dir, act, f) => { const k = "art/npc/vincent/s-" + dir + "-" + act + "-" + f + ".png"; let i = imgs.get(k); if (!i) { i = new Image(); i.onload = () => LIVE.wake(); i.src = k; imgs.set(k, i); } return i; };
    for (let d = 0; d < 8; d++) { img(d, "std", 0); img(d, "sit", 0); for (let f = 0; f < 4; f++) img(d, "wlk", f); }
    const cv = document.createElement("canvas"); cv.width = 33; cv.height = 56; const g = cv.getContext("2d", { willReadFrequently: true });
    /* a level from an older copy of the map (an undo makes new ones) found again by its id */
    const fresh = l => { if (!l) return l; const map = LIVE.map; if (map.levels.includes(l)) return l; return map.levels.find(q => q.id === l.id) || (LIVE.graphLevels || []).find(q => q.id === l.id) || l; };
    const baseOf = l => l && l.stair ? l.stair.low : l;
    function inFront(a) { const w = LIVE.walker; if (!w) return false; const wl = LIVE.floor || baseOf(w.l), l = baseOf(fresh(a.l)); if (l === wl) return a.x + a.y > w.x + w.y; return (l.k || 0) > (wl.k || 0); }
    let drawKey = "", hit = null, head = null, shownAt = null;
    function draw(c, ox, oy, nearer) {
        if (!onHallway()) { hit = null; head = null; return; }
        const now = Date.now(), a = where(now); shownAt = a;
        if (!a) { hit = null; head = null; return; }
        const l = fresh(a.l); if (!l) return;
        /* still behind the door: only seen once it's open */
        if (l.stair && l.stair.door) { const api = H(); if (!api || !api.doorIsOpen(l.stair.door)) { hit = null; head = null; return; } }
        if (inFront(a) !== nearer) return;
        const act = a.seat ? "sit" : a.walking ? "wlk" : "std", im0 = img(a.dir, act, a.walking ? a.frame : 0), im = im0.complete && im0.naturalWidth ? im0 : img(a.dir, "std", 0); if (!im.complete || !im.naturalWidth) return;
        const p = LIVE.mapPoint(a.x + .5, a.y + .5, a.z), X = Math.round(p[0]), Y = Math.round(p[1]), x0 = X - 16, y0 = Y - 50, m = LIVE.mood();
        const key = [x0, y0, l.id, im.src, LIVE.tileGen, m ? m.a + m.b + (Math.round((+m.f || 0) * 40) / 40) : "-", nearer, a.st ? 1 : 0].join("|");
        if (key !== drawKey) { drawKey = key; g.clearRect(0, 0, 33, 56); g.drawImage(im, 0, 0);
            const st = a.st || null, who = { x: a.x, y: a.y, z: a.z, l, dir: a.dir, frame: 0, st, seat: a.seat ? { x: a.seat.x, y: a.seat.y, l: fresh(a.seat.l), dir: a.seat.dir, p: a.seat.p } : null };
            LIVE.as(who, () => { LIVE.cutInFront(g, x0, y0); LIVE.tint(g); });
            hit = { x0, y0, a: g.getImageData(0, 0, 33, 56).data }; }
        c.save(); c.translate(ox, oy); c.scale(LIVE.zoom, LIVE.zoom); c.imageSmoothingEnabled = false; c.drawImage(cv, x0, y0); c.restore();
        head = [X, y0 + 14];
    }
    const onHim = (px, py) => { const h = hit; if (!h) return false; const x = Math.floor(px - h.x0), y = Math.floor(py - h.y0); if (x < 0 || y < 0 || x >= 33 || y >= 56) return false; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const X = x + i, Y = y + j; if (X >= 0 && Y >= 0 && X < 33 && Y < 56 && h.a[(Y * 33 + X) * 4 + 3] > 100) return true; } return false; };
    /* walking and on screen, the map is drawn every frame; otherwise only when something asks */
    const onScreen = a => { if (!a) return false; const p = LIVE.mapPoint(a.x + .5, a.y + .5, a.z), v = LIVE.view(); return p[0] > v.x0 - 30 && p[0] < v.x1 + 30 && p[1] > v.y0 - 10 && p[1] < v.y1 + 70; };
    let moving = false;
    let layerErrors = 0; const safe = fn => (c, ox, oy) => { try { fn(c, ox, oy); } catch (e) { if (++layerErrors <= 3) console.error("Vincent:", e); } };
    LIVE.add({ get still() { return !moving; }, under: safe((c, ox, oy) => draw(c, ox, oy, false)), over: safe((c, ox, oy) => { draw(c, ox, oy, true); placeBubbles(); }) });

    /* ---------- talking: speech bubbles over his head, as hustle's are, and reply buttons under them ---------- */
    let box = null, repliesBox = null, busy = false, talked = false, goingToHim = false, saidHurry = 0; const bubbles = [];
    function say(who, text, chat) { const stage = document.getElementById("stage") || document.body; if (!box) { box = document.createElement("div"); box.className = "hw-bubbles hw-bubbles-vincent"; box.setAttribute("aria-live", "polite"); stage.appendChild(box); } const b = document.createElement("div"); b.className = "hw-bubble"; const n = document.createElement("b"); n.textContent = who + ": "; b.append(n, document.createTextNode(text)); box.appendChild(b); bubbles.push({ el: b, at: performance.now(), who: who === V ? "npc" : "you", chat: chat !== false }); while (bubbles.length > 3) bubbles.shift().el.remove(); placeBubbles(); LIVE.wake(); }
    function dropChat() { for (let i = bubbles.length - 1; i >= 0; i--) if (bubbles[i].chat) { bubbles[i].el.remove(); bubbles.splice(i, 1); } if (box && !bubbles.length) box.hidden = true; }
    const youHead = () => { const w = LIVE.walker; if (!w || !w.l) return null; const p = LIVE.mapPoint(w.x + .5, w.y + .5, w.z); return [Math.round(p[0]), Math.round(p[1]) - 44 + (w.seat ? 8 : 0)]; };
    function placeBubbles() {
        if (!box) return; const now = performance.now(); while (!repliesBox && bubbles.length && now - bubbles[0].at > 30000) bubbles.shift().el.remove();
        const heads = { npc: head, you: youHead() }, last = bubbles[bubbles.length - 1], anchor = last ? heads[last.who] || heads.npc || heads.you : heads.npc;
        if ((!bubbles.length && !repliesBox) || !anchor || !onHallway()) { box.hidden = true; if (repliesBox) repliesBox.hidden = !anchor; return; } box.hidden = false; if (repliesBox) repliesBox.hidden = false;
        const v = LIVE.view(), cvs = document.getElementById("view"), r = cvs.getBoundingClientRect(), hostR = box.parentNode.getBoundingClientRect(), sx = r.width / v.w * LIVE.zoom, sy = r.height / v.h * LIVE.zoom, sc = LIVE.zoom >= 2 && v.w >= 760 ? 2 : 1;
        const toX = h => r.left - hostR.left + (h[0] - v.x0) * sx, toY = h => r.top - hostR.top + (h[1] - v.y0) * sy, lo = r.left - hostR.left + 4, hi = r.left - hostR.left + r.width - 4;
        box.style.transform = "translate(-50%, -100%) scale(" + sc + ")";
        const ax = Math.max(lo + 150 * sc, Math.min(hi - 150 * sc, toX(anchor))); box.style.left = Math.round(ax) + "px";
        for (const q of bubbles) { const h = heads[q.who] || anchor, half = q.el.offsetWidth * sc / 2, x = Math.max(lo + half, Math.min(hi - half, toX(h))); q.el.style.transform = "translateX(" + Math.round((x - ax) / sc) + "px)"; }
        const bar = document.getElementById("playBar"), br = bar && bar.getBoundingClientRect(), floorY = br && br.height && br.top > hostR.top + hostR.height / 2 ? Math.min(hostR.height, br.top - hostR.top) : hostR.height;
        const rh = repliesBox ? repliesBox.offsetHeight + 6 : 0, bh = box.offsetHeight * sc, bottom = Math.min(Math.max(toY(anchor) - rh, r.top - hostR.top + bh + 6), floorY - rh - 8); box.style.top = Math.round(bottom) + "px";
        if (repliesBox) { const half = repliesBox.offsetWidth / 2, x = Math.max(lo + half, Math.min(hi - half, toX(anchor))); repliesBox.style.left = Math.round(x) + "px"; repliesBox.style.top = Math.round(bottom + 4) + "px"; }
    }
    function replies(list) { closeReplies(); repliesBox = document.createElement("div"); repliesBox.className = "hw-replies hw-replies-under"; repliesBox.setAttribute("role", "group"); repliesBox.setAttribute("aria-label", "Reply to Vincent"); repliesBox.addEventListener("pointerdown", e => e.stopPropagation());
        for (const [text, fn] of list) { const b = document.createElement("button"); b.type = "button"; b.className = "mr-btn btn small"; b.textContent = text; b.addEventListener("click", () => { if (busy) return; busy = true; closeReplies(); say("You", text); setTimeout(() => { busy = false; fn(); }, 500); }); repliesBox.appendChild(b); }
        (document.getElementById("stage") || document.body).appendChild(repliesBox); placeBubbles(); const first = repliesBox.querySelector("button"); if (first && !matchMedia("(pointer: coarse)").matches && !document.querySelector(".hw-sheet")) first.focus({ preventScroll: true }); }
    function closeReplies() { if (repliesBox) { repliesBox.remove(); repliesBox = null; } }
    /* the search over or his seat gone mid-chat: the buttons go, and he says a word as he gets up */
    function leaveChat(words) { closeReplies(); dropChat(); talked = false; if (words && seatedNear()) say(V, words, false); }
    const theThing = r => { const L = LOST(); return L && L.nameOf ? L.nameOf(r.thing) : "it"; };
    /* what he saw, in his own words: the floor, what it was near, the door nearby */
    const SAW = { sofa: "It was down by one of the sofas, I think.", chair: "I spotted it near a chair.", table: "It was by a table, I'm nearly sure.", planter: "There were plants right next to it.", steps: "It was near some small steps." };
    function menu() { const r = roundNow(); if (!r) return; const list = []; if ((r.hints | 0) < 3) list.push([(r.hints | 0) ? "Anything else?" : "Where did you see it?", giveClue]); list.push(["What was it again?", () => { const q = roundNow(); if (q) { say(V, "hustle's after " + theThing(q) + ". He'll want it handed in at the Lost Property desk."); menu(); } }]); list.push(["Thanks!", () => say(V, "Good luck finding it!")]); replies(list); }
    async function giveClue() {
        const r = roundNow(); if (!r) return; if ((r.hints | 0) >= 3) { say(V, "That's everything I saw, honest. It's out there somewhere!"); menu(); return; }
        const L = LOST(); if (!L || !L.clueFacts) return; busy = true; let f; try { f = await L.clueFacts(r); } finally { busy = false; }
        if (roundNow() !== r || mode !== "search") return;      // the search ended, or changed, while he thought
        if (f.error) { say(V, f.error === "ended" ? "Hmm, I don't think that search is still on." : "Sorry, it's gone right out of my head. Ask me again in a moment."); menu(); return; }
        say(V, f.n === 1 ? "I'm sure I saw it somewhere on " + f.floor + "." : f.n === 2 ? SAW[f.kind] || "It was just out on the open floor, not by anything much." : f.n === 3 ? (f.door ? "Oh, and it wasn't far from the door to " + f.door + "." : "There weren't any doors near it, if that helps.") : "That's everything I saw, honest. It's out there somewhere!");
        menu();
    }
    function talk() {
        const r = roundNow(), a = seated(); if (!r || !a || busy) return; talked = true;
        { const w = LIVE.walker; if (w && !w.seat) { const D = dirOf(a.x - Math.round(w.x), a.y - Math.round(w.y)); if (D >= 0) { w.dir = D; LIVE.wake(); } } }
        if ((r.hints | 0) >= 3) { say(V, "Still looking? I've told you all I saw, sorry. You'll find it!"); replies([["Thanks!", () => say(V, "Good luck!")]]); return; }
        say(V, "Hi! You're looking for " + theThing(r) + "? I heard hustle say it's gone missing. I think I saw it on my way in."); menu();
    }
    /* sat down, out for a search: where he is, else null */
    const seated = () => { if (mode !== "search" || !walk) return null; const a = along(walk.pts, walk.t0, Date.now()); return a.done && a.seat ? a : null; };
    const seatedNear = () => { const a = seated(), w = LIVE.walker; if (!a || !w) return false; const wl = w.seat ? w.seat.l : w.l; return baseOf(wl) === fresh(a.seat.l) && Math.max(Math.abs(Math.round(w.x) - a.x), Math.abs(Math.round(w.y) - a.y)) <= 1; };
    const byHim = () => !!LIVE.walker && !LIVE.walker.walking && seatedNear();
    LIVE.onClick((px, py) => {
        if (!onHallway() || !onHim(px, py)) return false;
        const a = seated();
        if (!a) { if (shownAt && shownAt.walking && performance.now() - saidHurry > 15000) { saidHurry = performance.now(); say(V, mode === "routine" || mode === "back" ? "Can't stop, I'm off to the Theatredrome!" : "Hang on, let me sit down first.", false); } return true; }
        if (repliesBox || busy) return true; talked = false; if (byHim()) { talk(); return true; }
        const l = fresh(a.seat.l), free = LIVE.tileFree(l), w = LIVE.walker; if (!w) return true;
        const near = DIRS.map(d => [a.x + d[0], a.y + d[1]]).filter(([x, y]) => free(x, y)).sort((p, q) => Math.hypot(p[0] - w.x, p[1] - w.y) - Math.hypot(q[0] - w.x, q[1] - w.y));
        for (const [x, y] of near) if (LIVE.walkTo(l, x, y, () => { goingToHim = false; if (byHim()) talk(); })) { goingToHim = true; return true; }
        return true;
    });
    /* the clock: what he's doing, the walk up to him starting the chat, walking off ending it */
    setInterval(() => {
        if (document.hidden) return; const now = Date.now(); try { step(now); } catch (e) { if (++layerErrors <= 3) console.error("Vincent:", e); }
        const a = onHallway() ? where(now) : null, mv = !!(a && a.walking && onScreen(a));
        if (mv !== moving) { moving = mv; LIVE.wake(); } else if (a && a.walking && !mv) { /* off screen: a look now and then so he's drawn as he comes into view */ }
        if (!a && shownAt) LIVE.wake();
        const w = LIVE.walker; if (!w) return; const near = byHim();
        if (near && !talked && !busy && !repliesBox) talk();
        if (!near && w.walking && !goingToHim && (repliesBox || bubbles.some(q => q.chat))) { closeReplies(); dropChat(); }
        if (!seatedNear() && !w.walking) talked = false;
        if (!w.walking) goingToHim = false;
    }, 300);

    /* ---------- for the editor's Lost Property tab and the tests ---------- */
    window.HallwayVincent = {
        vincentSlot, LEAD_MS, get mode() { return mode; }, where: () => where(Date.now()), get plan() { return places(); }, seated, step: () => step(Date.now()),
        /* the editor's "sit him here to look": i an index into map.vincentSeats, null back to his clock */
        forceSeat(i) { const s = i === null || i === undefined ? null : seatList()[i], l = s && LIVE.map.levels.find(q => q.id === s.level), p = l && seatAt(l, s.x, s.y); forced = p ? { l, x: s.x, y: s.y, z: (LIVE.tileZ(l, s.x, s.y) || 0) + SEAT_KS[p.k], dir: facing(p), seat: { x: s.x, y: s.y, l, dir: facing(p), p }, walking: false, done: true, frame: 0, st: null } : null; drawKey = ""; LIVE.wake(); },
        get forced() { return forced; }
    };
})();
