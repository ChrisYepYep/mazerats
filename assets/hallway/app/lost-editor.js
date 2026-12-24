/* The editor's Lost Property tab. First built 8 Nov 2026 (the owner's: "lost property tool where i can pick spots, make sure it's easy to use
   and simple UI, and not laggy. I should be able to easily and smoothly test all possible lost items"); laid out again 29 Nov 2026 (his: it
   "feels clunky, messy and hard to use"; hustle now moves between seats, and only ducks and Habloon coins go missing).

   Top to bottom, the common jobs first:
   - hustle's seats (map.hustleSeats [{ level, x, y }]): "Pick seats", then click chairs and sofas to add or take them off. He moves to
     another every 60 to 120 minutes, the same for everybody (live-lost.js hustleSlot). Click a seat in the list to sit him there and look.
     With none picked he sits where he used to (map.hustle), or else by the desk.
   - Vincent's seats (map.vincentSeats [{ level, x, y }], 29 Nov 2026): picked the same way. During a search he comes out of the
     Theatredrome to one and gives clues (live-vincent.js). Click one in the list to sit him there and look.
   - hiding spots (map.lostSpots [{ level, x, y, skip }]): "Add or remove spots", then click floor tiles. The list is this floor's (or every
     floor's with "All floors"); click a spot, or its marker on the map, to pick it; drag a marker to move it.
   - the picked spot: "Any duck" or "Small ducks only" (the big ones go in its skip list), and every thing to look at there in a strip, each
     with how much of it shows; untick one to leave it out of that spot. A new spot leaves out what shows less than a fifth or more than
     85%, as before.
   - the desk (only its book opens the Lost Property window), and what can go missing, for reference.
   The server deals only from saved and published spots, so Publish in the Warren is what makes changes live.

   The tab is built once and only its parts change (8 Nov, his: "the menu for spots moves everytime i click something"): rebuilding the
   whole of it on every click threw the panel back to the top. */
(function () {
    "use strict";
    const LIVE = window.HallwayLive; if (!LIVE || window.HALLWAY_PLAY) return;
    const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
    const btn = (t, fn, cls) => { const b = el("button", "btn small " + (cls || ""), t); b.type = "button"; b.addEventListener("click", fn); return b; };
    const api = () => LIVE.editorApi(), LOST = () => window.HallwayLost, flash = t => api().flash(t);
    const LO = .2, HI = .85;
    let mode = null, selKey = null, at = 0, fits = new Map(), fitsFor = null;      // mode: "spots" or "seats" while clicking the map adds them
    const tabOpen = () => { const p = document.getElementById("tab-lost"); return !!p && !p.hidden; };
    const edit = fn => { const a = api(); a.snapshot(); fn(LIVE.map); a.changed(); };
    const keyOf = s => s.level + "|" + s.x + "|" + s.y;
    /* the map's spots in the new shape; the first ones are converted the first time anything changes */
    /* the old fixed spots were the Hallways' only: the Events Gallery starts from none (15 Nov scan, editor 10: its own "Floor 1" picked up four) */
    const onGallery = () => { const H = window.__hallway; return !!(H && H.root && H.root.gallery && H.root.gallery === LIVE.map); };
    const oldSpots = () => onGallery() ? [] : LOST().OLD_SPOTS.map(([name, x, y]) => { const l = LIVE.map.levels.find(q => q.name === name); return l ? { level: l.id, x, y, skip: [] } : null; }).filter(Boolean);
    function list() { const map = LIVE.map; if (!map.lostSpots) map.lostSpots = oldSpots(); return map.lostSpots; }
    const shown = () => LIVE.map.lostSpots || oldSpots();
    const sel = () => selKey ? shown().find(s => keyOf(s) === selKey) || null : null;       // found again each time, so undo can't leave it pointing at nothing
    const levelOf = s => LIVE.map.levels.find(q => q.id === s.level);
    const spotOf = s => ({ l: levelOf(s), x: s.x, y: s.y, skip: s.skip || [] });
    const things = () => (LOST() && LOST().things) || [];
    const bigKs = () => things().filter(t => t.big).map(t => t.k);
    const place = s => { const l = levelOf(s); return (l ? l.name : "?") + " " + s.x + ", " + s.y; };
    const suits = f => f !== undefined && f >= LO && f <= HI;
    /* a spot has to be one a Habbo can pick up: reached on foot or by lift, or, under furniture, from a free tile next to it (9 Nov scan, content
       finding 1: G 96,-8 sat under a table boxed in by chairs, so the round could only end in a miss). The Problems tab lists any left over. */
    const reachable = (l, x, y) => !api().lostSpotReachable || api().lostSpotReachable(l, x, y);
    const STUCK = "Nobody can pick a thing up there: no free tile next to it can be reached.";
    const smallOnly = s => { const b = bigKs(), sk = new Set(s.skip || []); return b.length > 0 && b.every(k => sk.has(k)); };

    /* how much of each thing shows at a spot: worked out once a spot is picked. Without Christmas, unless a tree or a garland hides it then */
    async function measure(s) {
        const sp = spotOf(s); if (!sp.l) return new Map(); const out = new Map(), th = things();
        for (const t of th) LOST().thingImg(t.f);
        /* asked once and thrown away, then a wait till no more pictures arrive: a tree not fetched yet hides nothing, so its place read as clear */
        for (let n = -1, i = 0, got = null; th.length && i < 20 && (got === null || n !== LIVE.pieceLoads || i < 3); i++) { n = LIVE.pieceLoads; got = LOST().showsAt(sp, th[0], true); LOST().showsAt(sp, th[0], false); await new Promise(r => setTimeout(r, 200)); }
        for (let tries = 0; tries < 20; tries++) { let missing = 0; for (const t of th) { const f = LOST().showsAt(sp, t, false), x = LOST().showsAt(sp, t, true); if (f === null || x === null) missing++; else out.set(t.k, x < LO ? Math.min(f, x) : f); } if (!missing) break; await new Promise(r => setTimeout(r, 150)); }
        return out;
    }
    /* the ticks for a place, worked out BEFORE the edit that uses them, so the spot and its ticks are one undo step and land in the map that's
       showing then (14 Nov scan: written after an await, outside any snapshot, an undo meanwhile left the redo copy with no ticks for good) */
    async function skipsAt(s) { const f = await measure(s); return { f, skip: things().filter(t => f.has(t.k) && !suits(f.get(t.k))).map(t => t.k) }; }
    const showFits = (key, f) => { if (key === selKey) { fits = f; fitsFor = selKey; detail(); } rows(); };

    /* ---------- hustle's seats ---------- */
    const SEAT_KS = new Set(["chair", "sofa", "barstool", "ghsofa", "ghchair"]);
    const seatProp = (l, x, y) => l && (l.props || []).find(p => SEAT_KS.has(p.k) && window.FurniParts.tiles(p).some(t => t[0] === x && t[1] === y));
    const seats = () => LIVE.map.hustleSeats || [];
    const seatOk = s => !!seatProp(levelOf(s), s.x, s.y);
    const seatKind = s => { const p = seatProp(levelOf(s), s.x, s.y); return p ? (p.k === "sofa" || p.k === "ghsofa" ? "sofa" : p.k === "barstool" ? "stool" : "chair") : "no seat now"; };
    /* the seat he's on by the clock, as an index into seats(), and when he moves */
    function seatNow() { const L = LOST(), n = L && L.seatNow && L.seatNow(); if (!n) return null; const ok = seats().map((s, i) => [s, i]).filter(([s]) => seatOk(s)); const q = ok[n.seat]; return q ? { i: q[1], to: n.to } : null; }
    let forcedI = null;      // a seat picked in the list: he sits there while the tab's open
    function forceSeat(i) { forcedI = i; const L = LOST(); if (!L) return; if (i === null) { L.forceSeat(null); return; } const ok = seats().map((s, j) => [s, j]).filter(([s]) => seatOk(s)); L.forceSeat(ok.findIndex(q => q[1] === i)); }
    const hhmm = t => new Date(t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    /* ---------- Vincent's seats (29 Nov 2026, live-vincent.js): map.vincentSeats [{ level, x, y }]. During a search he comes out of the
       Theatredrome and sits on one of these; click one in the list to sit him there and look ---------- */
    const vseats = () => LIVE.map.vincentSeats || [], VIN = () => window.HallwayVincent;
    let vForced = null;
    function forceV(i) { vForced = i; if (VIN()) VIN().forceSeat(i); }

    /* ---------- the parts of the tab, made once ---------- */
    let box = null; const ui = {};
    function section(title, cls) { const s = el("section", "lp-sec " + (cls || "")), h = el("h4", "lp-head"), t = el("span", "", title), n = el("span", "lp-n"); h.append(t, n); s.append(h); return { s, n }; }
    function build() {
        box.textContent = "";
        ui.picking = el("div", "lp-picking"); ui.picking.hidden = true; const stop = btn("Done", () => setMode(null), "primary"); ui.pickWords = el("span", ""); ui.picking.append(ui.pickWords, stop);

        /* hustle's seats */
        const se = section("hustle's seats", "lp-seats"); ui.seatN = se.n;
        ui.seatHint = el("p", "hint");
        const sr = el("div", "btn-row"); ui.pickSeats = btn("Pick seats", () => setMode(mode === "seats" ? null : "seats")); ui.clock = btn("Back to his clock", () => { forceSeat(null); seatRows(); }, "ghost"); sr.append(ui.pickSeats, ui.clock);
        ui.seatList = el("ol", "lp-list lp-seat-list");
        se.s.append(ui.seatHint, sr, ui.seatList);

        /* Vincent's seats */
        const ve = section("Vincent's seats", "lp-seats lp-vseats"); ui.vSeatN = ve.n;
        ui.vSeatHint = el("p", "hint");
        const vr = el("div", "btn-row"); ui.pickV = btn("Pick seats", () => setMode(mode === "vseats" ? null : "vseats")); ui.vBack = btn("Stop showing him", () => { forceV(null); vSeatRows(); }, "ghost"); vr.append(ui.pickV, ui.vBack);
        ui.vSeatList = el("ol", "lp-list lp-seat-list");
        ve.s.append(ui.vSeatHint, vr, ui.vSeatList);

        /* hiding spots */
        const sp = section("Hiding spots", "lp-spots-sec"); ui.spotN = sp.n;
        const ar = el("div", "btn-row"); ui.add = btn("Add or remove spots", () => setMode(mode === "spots" ? null : "spots"));
        ui.all = btn("All floors", () => { showAll = !showAll; ui.all.setAttribute("aria-pressed", String(showAll)); ui.all.classList.toggle("on", showAll); rowsSig = ""; rows(); LIVE.wake(); }); ui.all.setAttribute("aria-pressed", "false");
        ar.append(ui.add, ui.all);
        ui.spotHint = el("p", "hint");
        ui.list = el("div", "lp-list lp-spots");
        /* (30 Nov 2026, his: "all ducks and coins can be hidden in every spot ... ticked by default") in place of working every spot out again,
           which unticked the ones it measured as showing badly */
        ui.recheck = btn("Tick every duck and coin at every spot", tickAll, "ghost lp-quiet");
        sp.s.append(ar, ui.spotHint, ui.list, ui.recheck);

        /* the picked spot */
        const dt = el("section", "lp-sec lp-detail"); ui.detail = dt;
        const top = el("div", "lp-detail-top"); ui.title = el("h4", "lp-head"); const tb = el("div", "btn-row"); tb.append(btn("Show me", () => { const s = sel(); if (s && levelOf(s)) go(levelOf(s), s.x, s.y); }, "ghost"), ui.remove = btn("Remove", () => { const s = sel(); if (s) removeSpot(s); }, "ghost danger")); top.append(ui.title, tb);
        ui.size = el("div", "lp-seg"); ui.size.setAttribute("role", "group"); ui.size.setAttribute("aria-label", "Which ducks can hide here");
        ui.anySize = btn("Any duck", () => setSmall(false)); ui.small = btn("Small ducks only", () => setSmall(true)); ui.size.append(ui.anySize, ui.small);
        ui.fitN = el("p", "hint");
        ui.now = el("div", "lp-now"); ui.nowImg = el("img"); ui.nowImg.alt = ""; const nw = el("div", "lp-now-words"); ui.nowName = el("b", ""); ui.nowPct = el("span", ""); const can = el("label", "lp-can"); ui.can = el("input"); ui.can.type = "checkbox"; ui.can.addEventListener("change", () => { const t = things()[at]; if (t) toggle(t); }); can.append(ui.can, document.createTextNode(" Can hide here")); nw.append(ui.nowName, ui.nowPct, can); ui.now.append(ui.nowImg, nw);
        const nav = el("div", "btn-row lp-nav"); ui.pos = el("span", "hint"); nav.append(btn("‹", () => step(-1), "ghost"), ui.pos, btn("›", () => step(1), "ghost"), btn("Work this spot out again", remeasure, "ghost lp-quiet"));
        ui.strip = el("div", "lp-strip"); ui.thumbs = [];
        dt.append(top, ui.size, ui.fitN, ui.now, nav, ui.strip, el("p", "hint lp-keys", "Click one to see it on the map. Arrow keys flick through them, Space ticks or unticks."));

        /* the desk */
        const dk = section("The desk", "lp-desk"); ui.deskLine = el("p", "hint"); const dr = el("div", "btn-row"); ui.showDesk = btn("Show me", () => { const d = (LOST().desks() || [])[0]; if (d) go(d.l, d.front[0], d.front[1]); }, "ghost"); dr.append(ui.showDesk);
        dk.s.append(ui.deskLine, dr);

        /* what can go missing */
        const th = el("details", "lp-sec lp-things"), sum = el("summary", ""), grid = el("div", "lp-thing-grid"); ui.thingsSum = sum;
        th.append(sum, el("p", "hint", "Every duck in Habbo Origins goes missing first, one each, then only Habloon coins: copper often, silver less, gold rarely. Made by make-ideas-art.js from the client's own pictures."), grid); ui.thingGrid = grid;

        box.append(ui.picking, se.s, ve.s, sp.s, dt, dk.s, th);
        seatRows(); vSeatRows(); modeLine(); rows(); detail(); deskLine(); thingGrid();
    }
    function modeLine() {
        ui.add.classList.toggle("primary", mode === "spots"); ui.add.textContent = mode === "spots" ? "Adding spots" : "Add or remove spots";
        ui.pickSeats.classList.toggle("primary", mode === "seats"); ui.pickSeats.textContent = mode === "seats" ? "Picking seats" : "Pick seats";
        ui.pickV.classList.toggle("primary", mode === "vseats"); ui.pickV.textContent = mode === "vseats" ? "Picking seats" : "Pick seats";
        ui.picking.hidden = !mode; ui.pickWords.textContent = mode === "spots" ? "Click floor tiles to add spots, beside furniture or under it. Click a spot again to take it away." : mode === "seats" ? "Click chairs and sofas to give hustle a seat. Click one again to take it off." : mode === "vseats" ? "Click chairs and sofas to give Vincent a seat. Click one again to take it off." : "";
        ui.spotHint.textContent = "Click a spot to look at it, or its marker on the map. Drag a marker to move its spot.";
    }
    function seatRows() {
        const all = seats(), now = seatNow(), placed = LIVE.map.hustle, hs = LOST().hustleSeat && LOST().hustleSeat();
        ui.seatN.textContent = all.length ? String(all.length) : "";
        ui.seatHint.textContent = all.length > 1 ? "He moves to another of these every hour or two, the same for everyone." + (now ? " Now on " + (now.i + 1) + " until " + hhmm(now.to) + "." : "")
            : all.length === 1 ? "With one seat he stays put. Pick another and he takes turns."
            : placed && hs ? "None picked yet: he sits where he always has, " + hs.l.name + " " + hs.x + ", " + hs.y + "." : hs ? "None picked yet: he sits by the desk, " + hs.l.name + " " + hs.x + ", " + hs.y + "." : "None picked yet, and there's no seat by the desk.";
        ui.clock.hidden = forcedI === null;
        ui.seatList.textContent = ""; ui.seatList.hidden = !all.length;
        all.forEach((s, i) => { const li = el("li", "lp-row" + (i === forcedI ? " on" : "") + (seatOk(s) ? "" : " bad")), b = el("button", "lp-name", place(s)); b.type = "button"; b.title = "Sit him here and look";
            b.addEventListener("click", () => { forceSeat(i); const l = levelOf(s); if (l) go(l, s.x, s.y); seatRows(); });
            const meta = el("span", "lp-meta", seatKind(s) + (now && now.i === i && forcedI === null ? " · now" : ""));
            li.append(el("span", "lp-num", String(i + 1)), b, meta, btn("×", () => removeSeat(i), "ghost lp-x")); ui.seatList.appendChild(li); });
    }
    function vSeatRows() {
        const all = vseats(), theatre = (LIVE.map.theatres || []).length > 0;
        ui.vSeatN.textContent = all.length ? String(all.length) : "";
        ui.vSeatHint.textContent = !theatre ? "There's no Theatredrome on this map: he comes out of its tunnel." : all.length ? "During a Lost Property search he comes out of the Theatredrome and sits on one of these, and offers clues. Every hour or two he also walks from Mirage Manor's door into the Theatredrome." : "None picked yet: he only does his walk from Mirage Manor to the Theatredrome. Pick a few seats and he comes out to one during a search.";
        ui.vBack.hidden = vForced === null;
        ui.vSeatList.textContent = ""; ui.vSeatList.hidden = !all.length;
        all.forEach((s, i) => { const li = el("li", "lp-row" + (i === vForced ? " on" : "") + (seatOk(s) ? "" : " bad")), b = el("button", "lp-name", place(s)); b.type = "button"; b.title = "Sit him here and look";
            b.addEventListener("click", () => { forceV(i); const l = levelOf(s); if (l) go(l, s.x, s.y); vSeatRows(); });
            li.append(el("span", "lp-num", String(i + 1)), b, el("span", "lp-meta", seatKind(s)), btn("×", () => removeVSeat(i), "ghost lp-x")); ui.vSeatList.appendChild(li); });
    }
    /* the list: this floor's spots, or every floor's; rebuilt only when that changes, its scroll kept; the picked one just lit */
    let rowsSig = "", showAll = false;
    const listed = () => { const lv = api().level; return shown().filter(s => showAll || (lv && s.level === lv.id)); };
    function rows() {
        const all = shown(), here = listed(), cur = new Set(things().map(t => t.k)), lv = api().level, sig = (showAll ? "*" : lv ? lv.id : "") + ":" + here.map(keyOf).join(",");
        ui.spotN.textContent = all.length + (showAll || here.length === all.length ? "" : ", " + here.length + " on " + (lv ? lv.name : "this floor"));
        if (sig !== rowsSig) { rowsSig = sig; const top = ui.list.scrollTop; ui.list.textContent = ""; ui.rowEls = new Map();
            if (!here.length) ui.list.appendChild(el("p", "hint lp-empty", showAll ? "No spots yet." : "None on " + (lv ? lv.name : "this floor") + (all.length ? " (" + all.length + " on other floors)." : ".")));
            let lastL = null;
            for (const s of here) { if (showAll && s.level !== lastL) { lastL = s.level; const l = levelOf(s); ui.list.appendChild(el("div", "lp-group", l ? l.name : "?")); }
                const row = el("div", "lp-row"), b = el("button", "lp-name", s.x + ", " + s.y); b.type = "button"; b.addEventListener("click", () => pick(keyOf(s)));
                const meta = el("span", "lp-meta"); row.append(b, meta, btn("×", () => removeSpot(s), "ghost lp-x")); ui.list.appendChild(row); ui.rowEls.set(keyOf(s), { row, meta }); }
            ui.list.scrollTop = top; }
        for (const s of here) { const r = ui.rowEls.get(keyOf(s)); if (!r) continue; const l = levelOf(s); r.row.classList.toggle("on", keyOf(s) === selKey); const stuck = l && !reachable(l, s.x, s.y); r.row.classList.toggle("bad", !!stuck); r.row.title = stuck ? STUCK : "";
            const out = (s.skip || []).filter(k => cur.has(k)).length, small = smallOnly(s), extra = out - (small ? bigKs().length : 0);      // only what's still in the list: the old things' names stay in old skip lists, doing nothing
            r.meta.textContent = [stuck ? "can't be reached" : l ? LOST().kindOf({ l, x: s.x, y: s.y }) || "open floor" : "?", small ? "small ducks" : null, extra > 0 ? extra + " left out" : null].filter(Boolean).join(" · "); }
    }
    /* the picked spot: its strip made once per spot, then only lit and ticked */
    let stripFor = null;
    function detail() {
        const s = sel(); ui.detail.hidden = !s;
        if (!s) { stripFor = null; return; }
        const l = levelOf(s), th = things(); ui.title.textContent = place(s) + (l ? " · " + (LOST().kindOf({ l, x: s.x, y: s.y }) || "open floor") : "");
        const small = smallOnly(s); ui.anySize.classList.toggle("on", !small); ui.small.classList.toggle("on", small); ui.anySize.setAttribute("aria-pressed", String(!small)); ui.small.setAttribute("aria-pressed", String(small));
        if (stripFor !== selKey) { stripFor = selKey; ui.strip.textContent = ""; ui.thumbs = th.map((q, i) => { const b = el("button", "lp-thumb" + (q.kind === "coin" ? " coin" : "")); b.type = "button"; const im = el("img"); im.src = "art/ideas/lost/" + q.f; im.alt = q.name; const sm = el("small", "", "…"); b.append(im, sm); b.addEventListener("click", () => { at = i; show(); detail(); }); ui.strip.appendChild(b); return { b, sm }; }); }
        const skip = new Set(s.skip || []), ready = fitsFor === selKey;
        ui.fitN.textContent = (th.length - th.filter(q => skip.has(q.k)).length) + " of " + th.length + " can hide here" + (small ? " (the " + bigKs().length + " big ducks are left out)" : "") + ".";
        th.forEach((q, i) => { const u = ui.thumbs[i]; if (!u) return; const f = ready ? fits.get(q.k) : undefined; u.b.classList.toggle("on", i === at); u.b.classList.toggle("skip", skip.has(q.k)); u.sm.className = f === undefined ? "" : suits(f) ? "good" : "bad"; u.sm.textContent = f === undefined ? "…" : Math.round(f * 100) + "%"; u.b.title = q.name + (q.big ? " (big)" : "") + (f === undefined ? "" : ": " + Math.round(f * 100) + "% shows") + (skip.has(q.k) ? ", left out here" : ""); });
        const t = th[at]; if (!t) return; const f = ready ? fits.get(t.k) : undefined;
        if (!ui.nowImg.src.endsWith(t.f)) ui.nowImg.src = "art/ideas/lost/" + t.f; ui.nowName.textContent = t.name + (t.big ? " (big)" : "");
        ui.nowPct.textContent = f === undefined ? "Measuring..." : Math.round(f * 100) + "% of it shows" + (suits(f) ? "" : f < LO ? ": too hidden" : ": too easy");
        ui.can.checked = !skip.has(t.k); ui.pos.textContent = (at + 1) + " of " + th.length;
    }
    function deskLine() { const d = (LOST().desks() || [])[0]; ui.deskLine.textContent = d ? "On " + d.l.name + " by " + d.front[0] + ", " + d.front[1] + ". Only the book on it opens the Lost Property window; the rest of it is the floor behind." : "There's no Lost Property desk on this map: put one on a wall (Hotel, \"Lost Property desk\")."; ui.showDesk.hidden = !d; }
    function thingGrid() { const th = things(), d = th.filter(t => t.kind === "duck").length; ui.thingsSum.textContent = "What can go missing: " + d + " ducks, then " + (th.length - d) + " coins"; ui.thingGrid.textContent = ""; for (const t of th) { const c = el("span", "lp-thing" + (t.big ? " big" : "")), im = el("img"); im.src = "art/ideas/lost/" + t.f; im.alt = ""; c.title = t.name + (t.big ? " (big)" : "") + (t.kind === "coin" ? " (" + t.coin + ")" : ""); c.append(im); ui.thingGrid.appendChild(c); } }

    /* ---------- doing things ---------- */
    function go(l, x, y) { if (api().level !== l) api().setFloor(l); const p = LIVE.mapPoint(x + .5, y + .5, LIVE.nodeZ(l, x, y) || 0); LIVE.camera(p[0], p[1] - 20); LIVE.wake(); }
    function pick(key, here) {
        selKey = key; const s = sel(); if (!s) { rows(); detail(); return; } const l = levelOf(s); if (l && !here) go(l, s.x, s.y); else if (l && api().level !== l) api().setFloor(l);
        if (fitsFor !== key) { fits = new Map(); fitsFor = null; measure(s).then(f => { if (selKey === key) { fits = f; fitsFor = key; detail(); } }); }
        show(); rows(); detail();
    }
    function show() { const L = LOST(); if (!L) return; const s = sel(), t = things()[at]; L.setPreview(s && t && tabOpen() ? { spot: spotOf(s), thing: t, hints: 0 } : null); }
    function step(d) { const n = things().length; if (!n || !sel()) return; at = (at + d + n) % n; show(); detail(); const u = ui.thumbs[at]; if (u) u.b.scrollIntoView({ block: "nearest", inline: "nearest" }); }
    /* a spot's skip list keeps only what's still in the list once it's changed (29 Nov 2026: the old sushi and candles drop out as he goes) */
    const prune = sk => { const cur = new Set(things().map(t => t.k)); return sk.filter(k => cur.has(k)); };
    function toggle(t) { if (!sel()) return; edit(() => { const s = list().find(q => keyOf(q) === selKey); if (!s) return; const sk = s.skip = prune(s.skip || []), i = sk.indexOf(t.k); if (i >= 0) sk.splice(i, 1); else sk.push(t.k); }); rows(); detail(); }
    /* the size switch: the big ducks in or out of the spot's skip list, whatever else it leaves out */
    function setSmall(on) { if (!sel() || smallOnly(sel()) === on) return; const big = bigKs(); edit(() => { const s = list().find(q => keyOf(q) === selKey); if (!s) return; const sk = new Set(prune(s.skip || [])); for (const k of big) { if (on) sk.add(k); else sk.delete(k); } s.skip = [...sk]; }); rows(); detail(); }
    function removeSpot(s) { const key = keyOf(s); edit(() => { const all = list(), i = all.findIndex(q => keyOf(q) === key); if (i >= 0) all.splice(i, 1); }); if (selKey === key) { selKey = null; show(); } rows(); detail(); LIVE.wake(); }
    async function remeasure() { const s = sel(); if (!s) return; const key = keyOf(s), g = await skipsAt(s); const big = smallOnly(s) ? bigKs() : []; edit(() => { const q = list().find(p => keyOf(p) === key); if (q) q.skip = [...new Set([...g.skip, ...big])]; }); showFits(key, g.f); flash("Worked out again from how much of each shows there."); }
    function tickAll() { const n = shown().filter(s => (s.skip || []).length).length; if (!n) { flash("Every spot already takes every duck and coin."); return; }
        edit(() => { for (const s of list()) s.skip = []; }); rowsSig = ""; stripFor = null; rows(); detail(); flash("Done: every duck and coin ticked at all " + shown().length + " spots (" + n + " had some left out). Publish to make it live."); }
    function removeSeat(i) { edit(m => { if (m.hustleSeats) { m.hustleSeats.splice(i, 1); if (!m.hustleSeats.length) delete m.hustleSeats; } }); if (forcedI !== null) forceSeat(null); seatRows(); LIVE.wake(); }
    function removeVSeat(i) { edit(m => { if (m.vincentSeats) { m.vincentSeats.splice(i, 1); if (!m.vincentSeats.length) delete m.vincentSeats; } }); if (vForced !== null) forceV(null); vSeatRows(); LIVE.wake(); }
    function setMode(m) { mode = m; if (m) arm(); else api().pickOnce(null); modeLine(); }
    /* adding: one click after another, until Done */
    function arm() { if (!mode) return; const was = mode; api().pickOnce(hit => { if (mode !== was) return; if (mode === "seats" || mode === "vseats") seatClick(hit, mode === "vseats"); else spotClick(hit); arm(); }); }
    function seatClick(hit, vin) {
        const l = hit && LIVE.map.levels.find(q => q.id === hit.level), list = vin ? vseats() : seats(), field = vin ? "vincentSeats" : "hustleSeats";
        if (!hit || hit.x === undefined || !l) { flash("Click a chair or a sofa."); return; }
        const i = list.findIndex(s => s.level === hit.level && s.x === hit.x && s.y === hit.y);
        if (i >= 0) { if (vin) removeVSeat(i); else removeSeat(i); flash("Seat taken off."); return; }
        if (!seatProp(l, hit.x, hit.y)) { flash("That's not a chair or a sofa."); return; }
        if (l.k < 0) { flash("Not in the Basement."); return; }
        if (vin && !(api().lostSpotReachable ? api().lostSpotReachable(l, hit.x, hit.y) : true)) { flash("Nobody can walk up to that seat."); return; }
        edit(m => { (m[field] = m[field] || []).push({ level: hit.level, x: hit.x, y: hit.y }); }); if (vin) vSeatRows(); else seatRows(); LIVE.wake();
    }
    function spotClick(hit) {
        const l = hit && LIVE.map.levels.find(q => q.id === hit.level);
        if (!hit || hit.x === undefined) flash("That's not a floor tile.");
        else if (!l || l.k < 0) flash("Not in the Basement.");
        else { const key = keyOf(hit), had = shown().find(s => keyOf(s) === key);
            if (had) { removeSpot(had); flash("Spot taken away."); }
            else if (!reachable(l, hit.x, hit.y)) flash(STUCK);
            else { const s0 = { level: hit.level, x: hit.x, y: hit.y, skip: [] };
                skipsAt(s0).then(({ f, skip }) => { if (shown().some(q => keyOf(q) === key)) return;      // put there meanwhile (a second click)
                    /* every duck and coin ticked to start with (30 Nov 2026, his): the measure only shows how each fits, it leaves nothing out */
                    edit(() => list().push({ ...s0, skip: [] })); selKey = key; fitsFor = null; fits = new Map(); show(); showFits(key, f); }); } }
    }
    document.addEventListener("keydown", e => {
        if (mode && e.key === "Escape") { setMode(null); return; }
        if (!tabOpen() || !sel() || /INPUT|TEXTAREA|SELECT/.test((e.target && e.target.tagName) || "") || e.ctrlKey || e.metaKey || e.altKey) return;
        if (e.key === "ArrowRight" || e.key === "ArrowDown") { e.preventDefault(); e.stopImmediatePropagation(); step(1); }
        else if (e.key === "ArrowLeft" || e.key === "ArrowUp") { e.preventDefault(); e.stopImmediatePropagation(); step(-1); }
        else if (e.key === " " && things()[at] && !(e.target && e.target.closest && e.target.closest("button, [role=button], summary, a[href]"))) { e.preventDefault(); e.stopImmediatePropagation(); toggle(things()[at]); }      // a focused button keeps Space, to press it (scan 18 Nov evening)
    }, true);
    /* ---------- the markers: this floor's, or every floor's with All floors. Click one to pick its spot; drag it to move the spot ---------- */
    let drag = null;
    const where = s => { const l = levelOf(s); if (!l) return null; const p = LIVE.mapPoint(s.x + .5, s.y + .5, LIVE.nodeZ(l, s.x, s.y) || 0); return { l, X: p[0], Y: p[1] }; };
    const markersShown = () => { const lv = api().level; return shown().filter(s => showAll || (lv && s.level === lv.id)); };
    /* the marker under a point of the map: inside its diamond, the nearest to the camera if two overlap */
    function markerAt(px, py) { let best = null, bz = -1e9; for (const s of markersShown()) { const w = where(s); if (!w) continue; if (Math.abs(px - w.X) / 17 + Math.abs(py - w.Y) / 9 > 1 && !(Math.abs(px - w.X) <= 6 && py <= w.Y && py >= w.Y - 26)) continue; const z = w.l.k * 1000 + s.x + s.y; if (z > bz) { bz = z; best = s; } } return best; }
    /* where a dragged spot would go: a free floor tile, not the Basement, not another spot */
    function dropAt(cx, cy, key) { const h = api().tileAt(cx, cy); if (!h) return null; const l = LIVE.map.levels.find(q => q.id === h.level); if (!l || l.k < 0) return { ...h, ok: false, why: "Not in the Basement." }; if (shown().some(s => keyOf(s) === keyOf(h) && keyOf(s) !== key)) return { ...h, ok: false, why: "There's a spot there already." }; if (!reachable(l, h.x, h.y)) return { ...h, ok: false, why: STUCK }; return { ...h, ok: true }; }
    const view = document.getElementById("view");
    if (view) {
        view.addEventListener("pointerdown", e => { if (!tabOpen() || mode || e.button !== 0 || !LIVE.map) return; const [px, py] = api().toPx(e.clientX, e.clientY), s = markerAt(px, py); if (!s) return;
            e.stopImmediatePropagation(); e.preventDefault(); pick(keyOf(s), true); drag = { key: keyOf(s), x0: e.clientX, y0: e.clientY, moved: false, to: null }; try { view.setPointerCapture(e.pointerId); } catch (err) { /* fine */ } }, true);
        view.addEventListener("pointermove", e => { if (!drag) return; e.stopImmediatePropagation(); if (!drag.moved && Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < 5) return; drag.moved = true; view.style.cursor = "grabbing"; drag.to = dropAt(e.clientX, e.clientY, drag.key); LIVE.wake(); }, true);
        const end = e => { if (!drag) return; e.stopImmediatePropagation(); const d = drag; drag = null; view.style.cursor = ""; LIVE.wake(); if (!d.moved || !d.to) return; if (!d.to.ok) { flash(d.to.why); return; } if (keyOf(d.to) === d.key) return;
            const to = d.to; skipsAt({ level: to.level, x: to.x, y: to.y }).then(({ f, skip }) => {
                let moved = null; if (shown().some(q => keyOf(q) === keyOf(to))) return;      // taken meanwhile
                /* its ticks go with it (30 Nov 2026, his: everything can hide everywhere unless he unticks it) */
                edit(() => { const s = list().find(q => keyOf(q) === d.key); if (s) { s.level = to.level; s.x = to.x; s.y = to.y; moved = s; } }); if (!moved) return;
                selKey = keyOf(moved); fitsFor = null; fits = new Map(); rowsSig = ""; stripFor = null; show(); showFits(selKey, f); flash("Moved to " + place(moved) + "."); }); };
        view.addEventListener("pointerup", end, true); view.addEventListener("pointercancel", end, true);
    }
    LIVE.add({ still: true, over: (c, ox, oy) => {
        if (!tabOpen() || !LIVE.map) return; const z = LIVE.zoom, lv = api().level;
        /* a diamond on the tile and a pin standing over it, bold enough to find at any zoom */
        const diamond = (X, Y, stroke, fill, w, dash) => { c.save(); c.beginPath(); c.moveTo(X, Y - 8 * z); c.lineTo(X + 16 * z, Y); c.lineTo(X, Y + 8 * z); c.lineTo(X - 16 * z, Y); c.closePath(); c.lineWidth = Math.max(2, w); if (dash) c.setLineDash([4 * z, 3 * z]); c.strokeStyle = stroke; c.fillStyle = fill; c.fill(); c.stroke(); const r = Math.max(4, 3 * z), h = Math.max(14, 12 * z); c.setLineDash([]); c.lineWidth = Math.max(1.5, z); c.strokeStyle = "rgba(0,0,0,.75)"; c.beginPath(); c.moveTo(X, Y); c.lineTo(X, Y - h); c.stroke(); c.beginPath(); c.arc(X, Y - h - r, r, 0, Math.PI * 2); c.fillStyle = stroke; c.fill(); c.stroke(); c.restore(); };
        for (const s of markersShown()) { const w = where(s); if (!w) continue; const on = keyOf(s) === selKey, other = lv && w.l !== lv, dragging = drag && drag.moved && keyOf(s) === drag.key, X = ox + w.X * z, Y = oy + w.Y * z;
            diamond(X, Y, on ? "#ffe066" : other ? "rgba(140,200,255,.9)" : "#ff5fd2", on ? "rgba(255,224,102,.3)" : other ? "rgba(140,200,255,.25)" : "rgba(255,95,210,.22)", Math.max(1, z) * (on ? 2 : 1), dragging);
            if (showAll && other) { c.save(); c.font = (10 * Math.max(1, z / 2)) + "px sans-serif"; c.textAlign = "center"; c.fillStyle = "rgba(140,200,255,.95)"; c.fillText(w.l.name, X, Y + 20 * z); c.restore(); } }
        /* where it's going */
        if (drag && drag.moved && drag.to) { const t = drag.to, l = LIVE.map.levels.find(q => q.id === t.level); if (l) { const p = LIVE.mapPoint(t.x + .5, t.y + .5, LIVE.nodeZ(l, t.x, t.y) || 0); diamond(ox + p[0] * z, oy + p[1] * z, t.ok ? "#9fe08a" : "#ff6a5c", t.ok ? "rgba(159,224,138,.25)" : "rgba(255,106,92,.25)", Math.max(1, z) * 2); } }
        /* hustle's seats: a numbered disc over each, gold for the one he's on */
        const now = seatNow(), onI = forcedI !== null ? forcedI : now ? now.i : -1;
        seats().forEach((s, i) => { const l = levelOf(s); if (!l || (!showAll && lv && l !== lv)) return; const p = LIVE.mapPoint(s.x + .5, s.y + .5, LIVE.nodeZ(l, s.x, s.y) || 0), X = ox + p[0] * z, Y = oy + (p[1] - 60) * z, r = Math.max(8, 5 * z), here = i === onI, ok = seatOk(s);
            c.save(); c.beginPath(); c.arc(X, Y, r, 0, Math.PI * 2); c.fillStyle = !ok ? "#ff6a5c" : here ? "#f2cc4e" : "#4fd1ff"; c.fill(); c.lineWidth = Math.max(1.5, z * .75); c.strokeStyle = "rgba(0,0,0,.8)"; c.stroke();
            c.fillStyle = "#111"; c.font = "bold " + Math.round(r * 1.2) + "px sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(String(i + 1), X, Y + .5); c.restore(); });
        /* Vincent's: a green square with his letter and number, so the two men's seats can't be mixed up */
        vseats().forEach((s, i) => { const l = levelOf(s); if (!l || (!showAll && lv && l !== lv)) return; const p = LIVE.mapPoint(s.x + .5, s.y + .5, LIVE.nodeZ(l, s.x, s.y) || 0), X = ox + p[0] * z, Y = oy + (p[1] - 60) * z - (seats().some(q => q.level === s.level && q.x === s.x && q.y === s.y) ? Math.max(18, 12 * z) : 0), r = Math.max(9, 6 * z), ok = seatOk(s);
            c.save(); c.fillStyle = !ok ? "#ff6a5c" : i === vForced ? "#f2cc4e" : "#7ee081"; c.fillRect(X - r, Y - r * .8, r * 2, r * 1.6); c.lineWidth = Math.max(1.5, z * .75); c.strokeStyle = "rgba(0,0,0,.8)"; c.strokeRect(X - r, Y - r * .8, r * 2, r * 1.6);
            c.fillStyle = "#111"; c.font = "bold " + Math.round(r * .95) + "px sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("V" + (i + 1), X, Y + .5); c.restore(); });
    } });
    /* the preview and "sit him here" go when the tab does; an undo or a reload of the map brings the lists up to date, and the seat line keeps
       its "until" time right */
    let wasOpen = false, mapWas = null, seatSig = "", floorWas = null, vSig = "";
    setInterval(() => { if (!box || !ui.list) return; const o = tabOpen();
        if (o !== wasOpen) { wasOpen = o; if (!o) { setMode(null); if (LOST()) LOST().setPreview(null); forceSeat(null); forceV(null); } else { seatRows(); vSeatRows(); rows(); detail(); show(); deskLine(); } LIVE.wake(); }
        if (o && LIVE.map !== mapWas) { mapWas = LIVE.map; rowsSig = ""; if (vForced !== null) forceV(null); seatRows(); vSeatRows(); rows(); detail(); show(); deskLine(); }
        if (o) { const vs = JSON.stringify(vseats()) + vForced; if (vs !== vSig) { vSig = vs; if (vForced !== null && !vseats()[vForced]) forceV(null); vSeatRows(); } }
        if (o) { const n = seatNow(), sig = JSON.stringify(seats()) + (n ? n.i + "/" + n.to : "") + forcedI; if (sig !== seatSig) { seatSig = sig; seatRows(); } const lv = api().level; if (lv !== floorWas) { floorWas = lv; rows(); } } }, 300);      // the list is the floor on show
    window.HallwayLostEditor = { pick, step, get selected() { return sel(); }, setSmall, forceSeat, setMode, forceV, seatClick, get mode() { return mode; } };
    const wait = setInterval(() => { box = document.getElementById("lostBox"); if (box && LIVE.map && LOST() && LOST().things && LOST().things.length) { clearInterval(wait); build(); } }, 400);
})();
