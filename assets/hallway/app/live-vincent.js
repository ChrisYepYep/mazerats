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
    /* ---------- his clues (30 Nov 2026, his design: "every one clearly helpful, with a human touch and fun") ----------
       spotFacts(root, spot) works out, from the map alone, three true things about where something lies:
         area      which part of the map: the floor, and the big landmark it's nearest (the Theatredrome, a lift, a staircase, the Lost
                   Property desk, the Gallery tunnel, the entrance, the bar, the arcade machines, the statue, a sign...)
         near      what it's right by: the piece itself, whether it's under, behind, in front of or beside it, and something that tells that
                   piece apart from others like it nearby; with nothing standing by it, the rug, the wall and what hangs on it, a wall lamp, or
                   the nearest thing on the floor. Never "nothing much"
         landmark  the nearest named door on the floor, whatever the distance, and how far ("a few steps", "about ten paces"...); only on a
                   floor with no named door at all, the nearest lift, staircase or sign
       clueWords(f, n, pick) words clue n (1 to 3) in his voice, and the summary (n 4 and on), pick choosing one of a few wordings. Pure: the
       page calls it with its map (HallwayLost.clueFacts), and node can write every hiding spot's clues out to be read
       (.claude/vincent-clues-2026-11-30.md). */
    const NODE_PARTS = typeof window === "undefined" ? (() => { try { return require("./furni-parts.js"); } catch (e) { return null; } })() : null;
    const partTiles = p => { const P = NODE_PARTS || (typeof window !== "undefined" && window.FurniParts); try { return P && P.tiles ? P.tiles(p) : [[p.x, p.y]]; } catch (e) { return [[p.x, p.y]]; } };
    const XMAS_K = k => /^(xmas|gift\d|snowman)/.test(k);
    /* what each piece is called, as he'd say it: [singular, plural] */
    const NOUN = { table: ["table", "tables"], smtable: ["little round table", "little round tables"], ghlowtable: ["low table", "low tables"], ghoval: ["oval table", "oval tables"], sofa: ["sofa", "sofas"], ghsofa: ["lobby sofa", "lobby sofas"], chair: ["chair", "chairs"], ghchair: ["armchair", "armchairs"], shelf: ["bookcase", "bookcases"], lamp: ["floor lamp", "floor lamps"], plant: ["pot plant", "pot plants"], plant_yukka: ["yukka palm", "yukka palms"], plant_fruittree: ["little fruit tree", "fruit trees"], water: ["water cooler", "water coolers"], pillar: ["pillar", "pillars"], pillartall: ["tall pillar", "tall pillars"], ballpost: ["brass post", "brass posts"], statue: ["big statue", "statues"], rarecase: ["glass display case", "glass display cases"], archway: ["archway", "archways"], gh_placard: ["placard", "placards"], leetstand2: ["Leet Show poster stand", "poster stands"], ero: ["green leafy planter", "planters"], ero_evergreen: ["evergreen planter", "planters"], ero_flower: ["flower planter", "planters"], ero_walnut: ["walnut planter", "planters"], ero_stone: ["stone planter", "planters"], arcade: ["arcade machine", "arcade machines"], xmasfir: ["Christmas tree", "Christmas trees"] };
    const ARCADE = { arcade_ff: "Fallin' Furni", arcade_pura: "Pura Panic", arcade_guess: "Guess the Maze", arcade_odd: "Odd One Out", arcade_scout: "green", arcade_quiz: "purple" };
    const famOf = k => /^ero/.test(k) ? k.replace(/_c[bf]$/, "") : /^arcade_/.test(k) ? "arcade" : /^xmasfir/.test(k) ? "xmasfir" : k;
    const LOW = new Set(["table", "smtable", "ghlowtable", "ghoval", "chair", "ghchair", "sofa", "ghsofa"]);      // things it can be under
    const RANK = ["statue", "arcade", "rarecase", "water", "shelf", "smtable", "table", "ghlowtable", "ghoval", "sofa", "ghsofa", "ero_flower", "ero_evergreen", "ero_walnut", "ero_stone", "ero", "plant_yukka", "plant_fruittree", "plant", "lamp", "xmasfir", "pillartall", "pillar", "archway", "ghchair", "chair", "ballpost", "leetstand2", "gh_placard"];
    const nounOf = p => { const f = famOf(p.k); if (f === "lamp") return p.style === "tiffany" ? "stained-glass lamp" : p.style === "globe" ? "globe lamp" : "floor lamp"; if (f === "arcade") return ARCADE[p.k] && !/green|purple/.test(ARCADE[p.k]) ? "the " + ARCADE[p.k] + " machine" : "the " + (ARCADE[p.k] || "") + " arcade machine"; return (NOUN[f] || NOUN[p.k] || [String(p.k).replace(/_/g, " ")])[0]; };
    const a_ = w => (/^the /.test(w) ? w : (/^[aeiou]/i.test(w) ? "an " : "a ") + w);
    /* a colour in words, for the rugs (the floor's own carpet colour: render/hw3.js way) */
    const WAY_WORD = { oxblood: "deep red", slate: "blue-grey", sage: "sage green", mauve: "mauve", ochre: "mustard", teal: "teal", clay: "terracotta", ash: "grey" };
    function colourWord(hex) {
        const m = /^#?([0-9a-f]{6})$/i.exec(hex || ""); if (!m) return null; const n = parseInt(m[1], 16), r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
        const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, s = mx === mn ? 0 : (mx - mn) / (1 - Math.abs(2 * l - 1)); let h = 0;
        if (mx !== mn) h = mx === r ? ((g - b) / (mx - mn) + 6) % 6 * 60 : mx === g ? ((b - r) / (mx - mn) + 2) * 60 : ((r - g) / (mx - mn) + 4) * 60;
        if (s < .15) return l < .3 ? "dark grey" : "grey"; const dark = l < .25 ? "dark " : "";
        if (h >= 10 && h < 22) return "rusty red"; if (h < 10 || h >= 345) return l < .35 ? "deep red" : "red"; if (h < 45) return l < .4 ? "golden-brown" : "orange";      /* as the rugs come out drawn: F1 #72481c golden-brown, F2 #652209 rusty red (30 Nov 2026, looked at) */ if (h < 70) return l < .4 ? "olive" : "mustard";
        if (h < 170) return dark + "green"; if (h < 200) return dark + "teal"; if (h < 255) return dark + "blue"; if (h < 330) return dark + "purple"; return dark + "pink";
    }
    const rugColour = l => (l.colour && colourWord(l.colour)) || WAY_WORD[l.way] || "red";
    const PICTURE = { p_old_mountains: "the painting of the old mountains", p_still_life: "the still life painting", p_moonlit_maze: "the painting of the moonlit maze", p_calm_seas: "the painting of the calm sea", p_gentleman_rat: "the portrait of the gentleman rat", p_gilt_trio: "the three little gilt pictures", h_painting1: "a painting", i_photo: "the old photos", i_photo_es: "the old photos", i_photo_br: "the old photos", i_window: "a window", i_board: "the notice board", i_bar: "the bar", i_leet_poster: "the Leet Show poster", i_lpsign: "the Lost Property sign", i_desk: "the Lost Property desk", g_frame_modern_S: "one of the framed pictures", g_frame_walnut_M: "one of the framed pictures", g_frame_gilt_M: "one of the gilt-framed pictures", g_banner_plum: "the plum banner", g_banner_cream: "a cream banner" };
    const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    const cheb = (a, b) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]));
    /* a wall item's or door's tile on the floor, in front of the wall it's on */
    const onWall = q => q.axis === "x" ? [Math.floor(q.at) + 1, q.line] : [q.line, Math.floor(q.at) + 1];
    const doorTile = d => d.axis === "x" ? [d.at + .5, d.line] : [d.line, d.at - 1.5];
    function floorName(l, gallery, start) { const s = gallery ? (l.k === 0 ? "the Events Gallery" : "the Events Gallery's " + l.name) : l.k === 0 ? "the Ground floor" : l.name; return start ? s.charAt(0).toUpperCase() + s.slice(1) : s; }
    function floorsOf(root) { const g = root && root.gallery; return [...((root && root.levels) || []).map(l => ({ l, gallery: false })), ...((g && g.levels) || []).map(l => ({ l, gallery: true }))]; }
    /* the big things a part of a floor is known by: [{ name, short?, type, at: [x, y] }] */
    function landmarksOf(root, l, gallery, xmas) {
        const out = [], byId = id => floorsOf(root).find(f => f.l.id === id), nm = (id, start) => { const f = byId(id); return f ? floorName(f.l, f.gallery, start) : "another floor"; };
        const src = gallery ? root.gallery : root;
        for (const q of (src.theatres || [])) if (q.level === l.id) out.push({ name: "the Theatredrome", short: "Theatredrome", type: "theatre", at: q.axis === "x" ? [q.at + 4, q.line] : [q.line, q.at + 4] });
        for (const q of (src.lifts || [])) if (q.level === l.id) out.push({ name: "the lift", short: "lift", type: "lift", at: [q.x, q.y] });
        for (const st of (src.stairs || [])) { if (!st || (st.low !== l.id && st.up !== l.id)) continue; const side = st.kind === "side" || st.kind === "sideturn", c = side ? [st.x - 5, (st.a + st.b) / 2] : [(st.a + st.b) / 2, st.y - 5];
            out.push({ name: st.low === l.id ? "the stairs up to " + nm(st.up) : "the stairs down to " + nm(st.low), type: "stairs", flavour: st.low === l.id ? "stairsUp" : "stairsDown", at: c }); }
        for (const q of (src.tunnels || [])) if (q.level === l.id) out.push({ name: gallery ? "the tunnel back to the Hallway" : "the tunnel to the Events Gallery", type: "tunnel", at: q.axis === "x" ? [q.at + 2, q.line] : [q.line, q.at + 2] });
        if (!gallery && root.entrance && root.entrance.level === l.id) { const e = root.entrance; out.push({ name: "the way in", short: "entrance", type: "entrance", at: e.axis === "x" ? [e.at + 1, e.line] : [e.line, e.at + 1] }); }
        for (const q of (l.wallItems || [])) {
            if (q.k === "i_desk") out.push({ name: "the Lost Property desk", type: "desk", at: onWall(q) });
            else if (q.k === "i_bar") out.push({ name: "the bar", short: "bar", type: "bar", at: onWall(q) });
            else if (q.k === "i_leet_poster") out.push({ name: "the Leet Show poster", type: "sign", at: onWall(q) });
            else if (q.k === "i_board") out.push({ name: "the notice board", type: "sign", flavour: "board", at: onWall(q) });      // not "Handy, that sign" (30 Nov 2026)
            else if (q.k === "i_custsign" && q.text) out.push({ name: "the " + q.text + " sign", type: "sign", at: onWall(q) });
        }
        /* a group of pieces is a landmark where the group stands, one per group (30 Nov 2026, his: F1 71,-10 was "near the glass display
           cases", the middle of two cases 80 tiles apart, near neither). How far is to the nearest piece of the group */
        const groups = list => { const left = [...list], out2 = []; while (left.length) { const g = [left.shift()]; for (let i = 0; i < g.length; i++) for (let j = left.length - 1; j >= 0; j--) if (cheb([g[i].x, g[i].y], [left[j].x, left[j].y]) <= 6) g.push(left.splice(j, 1)[0]); out2.push(g); } return out2; };
        const centreOf = g => [g.reduce((s, p) => s + p.x, 0) / g.length + .5, g.reduce((s, p) => s + p.y, 0) / g.length + .5], ptsOf = g => g.map(p => [p.x + .5, p.y + .5]);
        for (const g of groups((l.props || []).filter(p => /^arcade_/.test(p.k)))) out.push({ name: g.length > 1 ? "the arcade machines" : nounOf(g[0]), short: "arcade", type: "arcade", at: centreOf(g), pts: ptsOf(g) });
        /* the named door nearest each staircase: used only when two to the same floor are both near the spot (spotFacts) */
        const named = (l.doors || []).filter(d => d && d.name && !d.spare);
        for (const m of out) if (m.type === "stairs" && named.length) m.by = named.map(q => ({ q, g: dist(doorTile(q), m.at) })).sort((a, b) => a.g - b.g)[0].q.name;
        for (const p of (l.props || [])) if (p.k === "statue") out.push({ name: xmas ? "the big Christmas tree" : "the big statue", type: "statue", at: [p.x + 1, p.y + 1] });
        for (const g of groups((l.props || []).filter(p => p.k === "rarecase"))) out.push({ name: g.length > 1 ? "the glass display cases" : "the glass display case", type: "cases", at: centreOf(g), pts: ptsOf(g) });
        return out;
    }
    const hasFloorAt = (l, x, y) => (l.cells || []).includes(Math.floor(x / 2) + "," + Math.floor(y / 2));
    function spotFacts(root, spot, opts) {
        const xmas = !!(opts && opts.xmas), f = floorsOf(root).find(q => q.l.id === spot.level); if (!f) return null; const l = f.l, gallery = f.gallery, S = [spot.x, spot.y];
        const floor = floorName(l, gallery), Floor = floorName(l, gallery, true);
        /* 1. the area */
        const marks = landmarksOf(root, l, gallery, xmas).map(m => ({ ...m, d: m.pts ? Math.min(...m.pts.map(p => dist(S, p))) : dist(S, m.at) })).sort((a, b) => a.d - b.d);
        /* and which part of the floor as you look at it (the screen runs x - y across, x + y into it), for a spot with no big landmark near */
        let a0 = Infinity, a1 = -Infinity, d0 = Infinity, d1 = -Infinity; for (const c of (l.cells || [])) { const [cx, cy] = c.split(",").map(Number); for (const [x, y] of [[cx * 2, cy * 2], [cx * 2 + 1, cy * 2 + 1], [cx * 2 + 1, cy * 2], [cx * 2, cy * 2 + 1]]) { a0 = Math.min(a0, x - y); a1 = Math.max(a1, x - y); d0 = Math.min(d0, x + y); d1 = Math.max(d1, x + y); } }
        const ta = (S[0] - S[1] - a0) / Math.max(1, a1 - a0), td = (S[0] + S[1] - d0) / Math.max(1, d1 - d0);
        const part = ta < .25 ? "the left-hand end" : ta > .75 ? "the right-hand end" : td < .3 ? "the back" : td > .7 ? "the front" : "the middle";
        /* a staircase only when nothing else is about as near (30 Nov polish: "the stairs down to..." was in two clues in three), and
           plainly named, unless another to the same floor is near too: then by its door, short ("the stairs by A Short Maze") */
        let mark = marks[0] || null;
        if (mark && mark.type === "stairs") { const alt = marks.find(m => m.type !== "stairs" && m.d <= mark.d * 1.3 + 3); if (alt) mark = alt; }
        if (mark && mark.type === "stairs" && mark.by && marks.some(m => m !== mark && m.type === "stairs" && m.name === mark.name && m.d <= Math.max(25, mark.d * 1.6))) mark = { ...mark, name: "the stairs by " + mark.by };
        /* one of a kind on the whole map (the desk, the bar, the Theatredrome...), it says the floor by itself; a lift or a staircase doesn't */
        if (mark) { const name = mark.name; mark = { ...mark, unique: floorsOf(root).reduce((n, q) => n + landmarksOf(root, q.l, q.gallery, xmas).filter(m => m.name === name).length, 0) <= 1 }; }
        const partOf = part === "the back" ? "the far side of " + floor : part === "the front" ? "the near side of " + floor : part + " of " + floor;
        const area = { floor, Floor, mark, part, partOf, partAt: (part === "the middle" ? "in " : part === "the back" || part === "the front" ? "on " : "at ") + partOf };
        /* 2. what it's right by */
        const props = (l.props || []).filter(p => p && typeof p.k === "string" && !/^mark_|^rope|^tablelamp$/.test(p.k) && (xmas || !XMAS_K(p.k)) && (NOUN[famOf(p.k)] || famOf(p.k) === "arcade"));
        const tiles = new Map(props.map(p => [p, partTiles(p)])), gap = p => Math.min(...tiles.get(p).map(t => cheb(S, t))), centre = p => { const t = tiles.get(p); return [t.reduce((s, q) => s + q[0], 0) / t.length + .5, t.reduce((s, q) => s + q[1], 0) / t.length + .5]; };
        const lamps = (l.props || []).filter(p => p.k === "tablelamp"), lampOn = p => lamps.some(q => tiles.get(p).some(t => t[0] === q.x && t[1] === q.y));
        const rank = p => { const i = RANK.indexOf(famOf(p.k)); return i < 0 ? 99 : i; };
        const by = props.map(p => ({ p, g: gap(p) })).filter(q => q.g <= 1).sort((a, b) => a.g - b.g || rank(a.p) - rank(b.p));
        let near;
        if (by.length) {
            const p = by[0].p, c = centre(p), noun = nounOf(p), fam = famOf(p.k);
            const rel = by[0].g === 0 ? (LOW.has(fam) ? "under" : /^ero|plant|xmasfir/.test(fam) ? "in among" : "right up against") : c[0] + c[1] > S[0] + S[1] + 1 ? "behind" : c[0] + c[1] < S[0] + S[1] - 1 ? "just in front of" : "beside";
            near = { kind: "piece", what: noun, rel, piece: p, tell: tellApart(p, fam, props, tiles, centre, lampOn, l) };
        } else {
            const rug = (l.rugs || []).find(r => S[0] >= r.x0 && S[0] < r.x1 && S[1] >= r.y0 && S[1] < r.y1);
            const wallBack = !hasFloorAt(l, S[0] - 1, S[1]) || !hasFloorAt(l, S[0], S[1] - 1);
            const hung = (l.wallItems || []).filter(q => PICTURE[q.k] && cheb(S, onWall(q)) <= 1).sort((a, b) => dist(S, onWall(a)) - dist(S, onWall(b)))[0];
            const sconce = (l.lamps || []).find(q => cheb(S, onWall(q)) <= 1);
            const closest = props.map(p => ({ p, g: gap(p) })).sort((a, b) => a.g - b.g)[0];
            if (rug) near = { kind: "rug", what: rug.style === "small" ? "the little chequered tiles" : "the " + rugColour(l) + " rug", rel: "on", hung: hung ? PICTURE[hung.k] : null, closest: closest && closest.g <= 3 ? { what: nounOf(closest.p), g: closest.g } : null };
            else if (hung) near = { kind: "wall", what: PICTURE[hung.k], rel: "under" };
            else if (sconce) near = { kind: "wall", what: "one of the wall lamps", rel: "under" };
            else if (wallBack) near = { kind: "wall", what: "the wall", rel: "right up against", closest: closest && closest.g <= 4 ? { what: nounOf(closest.p), g: closest.g } : null };
            else near = { kind: "open", what: closest ? nounOf(closest.p) : "the stairs", g: closest ? closest.g : 0, rel: "out on the open floor near" };
        }
        /* 3. a named door and how far: whatever the distance (his: "there are doors all over really"); only with none on the floor, the
           nearest lift, staircase or sign */
        const doors = (l.doors || []).filter(d => d && d.name && !d.spare).map(d => ({ name: "the door to " + d.name, type: "door", d: dist(S, doorTile(d)) })).sort((a, b) => a.d - b.d);
        const landmark = doors[0] || marks.filter(m => m.type === "lift" || m.type === "stairs" || m.type === "sign" || m.type === "tunnel" || m.type === "desk")[0] || marks[0] || null;
        return { floor, Floor, area, near, landmark, k: l.k, level: l.id };
    }
    /* what tells this piece apart from others like it near by: a sentence, or "" */
    function tellApart(p, fam, props, tiles, centre, lampOn, l) {
        const c = centre(p), same = props.filter(q => q !== p && famOf(q.k) === fam && dist(centre(q), c) <= 10);
        const plural = (NOUN[fam] || ["", "ones"])[1] || "ones";
        if (!same.length) return ["It's the only " + nounOf(p) + " round there, you can't miss it.", "There's just the one " + nounOf(p) + " there.", "Only one " + nounOf(p) + " in that bit, so you can't go wrong.", "You won't find another " + nounOf(p) + " near it."];      // a choice: clueText picks one
        if (/table|ghoval/.test(fam)) { const mine = lampOn(p), others = same.map(lampOn); if (mine && others.some(x => !x)) return "The one with the lamp on it, not the empty one."; if (!mine && others.some(x => x)) return "The empty one, not the one with the lamp on it."; }
        if (/^(sofa|ghsofa|table)$/.test(fam)) { const len = q => q.len | 0 || 1, mine = len(p); if (same.every(q => len(q) < mine)) return "The long one."; if (same.every(q => len(q) > mine)) return "The short one, not the long one."; }
        /* a seat at a table: which side of it, as you look at it, and the table told apart if it needs to be */
        const touching = (a, b) => Math.min(...tiles.get(a).map(t => Math.min(...tiles.get(b).map(u => cheb(t, u))))) <= 1;
        if (/^(chair|ghchair|sofa|ghsofa)$/.test(fam)) { const tb = props.find(q => /table|ghoval/.test(famOf(q.k)) && touching(p, q));
            if (tb) { const side = q => { const a = centre(q), b = centre(tb), dx = a[0] - b[0], dy = a[1] - b[1], deep = dx + dy, across = dx - dy; return Math.abs(deep) >= Math.abs(across) ? (deep < 0 ? "on the far side of" : "on the near side of") : (across < 0 ? "at the left-hand end of" : "at the right-hand end of"); };
                const mine = side(p), alike = props.filter(q => q !== p && famOf(q.k) === fam && touching(q, tb) && side(q) === mine).length, tables = props.filter(q => q !== tb && famOf(q.k) === famOf(tb.k) && dist(centre(q), centre(tb)) <= 10);
                const which = nounOf(tb) + (tables.length && lampOn(tb) && tables.some(q => !lampOn(q)) ? " with the lamp on it" : tables.length && !lampOn(tb) && tables.some(lampOn) ? " without a lamp" : "");
                return (alike ? "One of the " + plural + " " : "The one ") + mine + " the " + which + "."; } }
        /* what stands by it that doesn't stand by the others */
        const nb = q => props.filter(o => o !== q && famOf(o.k) !== fam && Math.min(...tiles.get(o).map(t => Math.min(...tiles.get(q).map(u => cheb(t, u))))) <= 1);
        const mineNb = nb(p).sort((a, b) => (RANK.indexOf(famOf(a.k)) + 100) % 200 - (RANK.indexOf(famOf(b.k)) + 100) % 200);
        for (const o of mineNb) { const of = famOf(o.k); if (same.some(q => nb(q).some(x => famOf(x.k) === of))) continue; const w = nounOf(o) + (/table/.test(of) && lampOn(o) ? " with the lamp on it" : ""); return "The one next to the " + w + "."; }
        const door = (l.doors || []).filter(d => d && d.name && !d.spare).map(d => ({ d, g: dist(doorTile(d), c) })).sort((a, b) => a.g - b.g)[0];
        if (door && door.g <= 3 && !same.some(q => dist(doorTile(door.d), centre(q)) <= 3)) return "The one by the door to " + door.d.name + ".";
        /* where it stands in a row of them, as you look at them (the screen runs x - y across, x + y into it) */
        const row = same.filter(q => dist(centre(q), c) <= 4);
        if (row.length >= 2) { const ac = q => { const z = centre(q); return z[0] - z[1]; }, dp = q => { const z = centre(q); return z[0] + z[1]; }, A = ac(p), D = dp(p);
            if (row.every(q => ac(q) > A + .5)) return "The one at the left-hand end of the row."; if (row.every(q => ac(q) < A - .5)) return "The one at the right-hand end of the row.";
            if (row.every(q => dp(q) > D + .5)) return "The one at the back."; if (row.every(q => dp(q) < D - .5)) return "The one at the front.";
            return "One of the middle ones of that lot."; }
        /* the left- or right-hand one of the two, or the one further back or nearer */
        const o = same.sort((a, b) => dist(centre(a), c) - dist(centre(b), c))[0], oc = centre(o), across = (c[0] - c[1]) - (oc[0] - oc[1]), deep = (c[0] + c[1]) - (oc[0] + oc[1]);
        if (Math.abs(across) >= Math.abs(deep) && Math.abs(across) >= 1) return across < 0 ? "The left-hand one of the " + plural + " there." : "The right-hand one of the " + plural + " there.";
        if (Math.abs(deep) >= 1) return deep < 0 ? "The one further back." : "The one nearer the front.";
        return "";
    }
    /* how far, honestly, in paces (a tile a pace) */
    const howFar = d => d <= 3.5 ? "two or three steps from" : d <= 6.5 ? "a few steps from" : d <= 15 ? "about ten paces from" : d <= 30 ? "a short walk from" : "a fair way down from";
    const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
    const FLAVOUR = { theatre: [" Where all the posh lot hang about.", " You can hear the show from there."], lift: [" I was waiting ages for one, so I had a good look round.", " Those lifts take their time, I can tell you."], desk: [" Right under hustle's nose!", " You'd think he'd have spotted it himself."], bar: [" I may have stopped for a quick one.", " Not that I was propping it up, mind."], arcade: [" I was only watching, honest.", " Lost a fair bit of time there, I did."], entrance: [" I'd only just come in.", " First thing I saw, near enough."], statue: [" You can't miss that thing.", " Big lump of a thing, you'll see it."], tunnel: [" On my way through from the Gallery."], stairsDown: [" I'd just come up them, puffing a bit.", " I'd only just come up.", " Took the stairs, couldn't be bothered waiting for the lift.", ""], stairsUp: [" I was getting my breath back before the climb.", " Just before you head up.", ""], sign: ["", " Handy, that sign."], board: ["", " Someone's always pinning something up there."], cases: [" I was having a nose at the rares.", " Lovely rares in there.", ""] };
    /* the "you'd walk past it" lines, spread out, and never one that repeats a word the clue has just used ("near a brass post. Bold as brass") */
    const SEEN = [" Bold as brass.", " Easy to walk straight past, mind.", " Plain as day, once you spot it.", " Funny nobody else had noticed.", " Right there for anyone to see."];
    const unsaid = (said, list) => { const words = new Set((said.toLowerCase().match(/[a-z]{4,}/g) || [])); const ok = list.filter(s => !(s.toLowerCase().match(/[a-z]{4,}/g) || []).some(w => words.has(w))); return ok.length ? ok : [""]; };
    function whereWords(near) {
        if (near.kind === "piece") return near.rel + " " + a_(near.what);
        if (near.kind === "rug") return "on " + near.what;
        if (near.kind === "wall") return near.rel + " " + near.what;
        return "out in the open near " + a_(near.what);
    }
    /* clue n in his words: pick(list) chooses one. A maze's own name can end in its own "?" or "!" ("Das Awesome Maze, No?"): no "." after it */
    const clueWords = (f, n, pick) => clueText(f, n, pick).replace(/([?!])\./g, "$1");
    function clueText(f, n, pick) {
        pick = pick || (list => list[0]);
        /* 1. only roughly where (30 Nov 2026, his: clue one gave too much away): where he was when he spotted it, by a landmark you'd
           know, or with none near, just the floor. The part of the floor and what it's right by wait for clue 2 */
        if (n === 1) { const m = roughMark(f);
            if (!m) return pick(["It was on " + f.floor + ", that much I'm sure of.", "Somewhere on " + f.floor + ". I had a good wander round there.", cap(f.floor) + ", I'm certain of that. Where exactly, though..."]);
            const N = m.name, on = m.unique ? "" : " on " + f.floor, saw = pick(["when I spotted it", "when I saw it", "when it caught my eye"]);
            const the = w => /^(Basement)$/.test(w) ? "the " + w : w, down = /^the stairs down to (.+)$/.exec(N), up = /^the stairs up to (.+)$/.exec(N); if (down) down[1] = the(down[1]);
            const AT = { desk: ["I was chatting to hustle at " + N + " " + saw + ".", "I'd just been over to " + N + " " + saw + "."],
                lift: ["I was waiting for " + N + on + " " + saw + ". Took ages, as usual.", "I'd just stepped out of " + N + on + " " + saw + "."],
                theatre: ["I was hanging about outside " + N + " " + saw + ".", "I'd just come out of a show at " + N + " " + saw + "."],
                bar: ["I'd stopped at " + N + " for a quick one " + saw + ".", "I was propping up " + N + " " + saw + ". Only for a minute, mind."],
                arcade: ["I was watching someone on " + N + " " + saw + ".", "I'd wandered over to " + N + " " + saw + "."],
                entrance: ["I'd only just walked in " + saw + ".", "It was nearly the first thing I saw when I came in."],
                statue: ["I'd stopped to admire " + N + " " + saw + ".", "I was having a look at " + N + " " + saw + "."],
                tunnel: /Hallway/.test(N) ? ["I'd just come through the tunnel from the Hallway " + saw + "."] : ["I'd just come back through the tunnel from the Events Gallery " + saw + "."],
                cases: ["I was having a nose at " + N + " " + saw + ".", "I'd stopped to look at the rares in " + N.replace(/^the /, "the ") + " " + saw + "."],
                sign: ["I'd stopped to read " + N + on + " " + saw + "."],
                stairs: down ? ["I'd just come up the stairs from " + down[1] + on.replace(" on ", " to ") + " " + saw + ".", "I was getting my breath back after the stairs up from " + down[1] + " " + saw + "."]
                    : up ? ["I was about to take " + N + on.replace(" on ", " from ") + " " + saw + ".", "I was at the bottom of " + N + on.replace(" on ", " from ") + " " + saw + "."]
                    : ["I was by " + N + on + " " + saw + "."] };
            const base = pick(AT[m.type] || ["I was near " + N + on + " " + saw + "."]);
            return m.d > 12 ? base + pick([" It was a little way off from there, mind.", " Not right next to it, mind. A little way off."]) : base;
        }
        if (n === 2) return (roughMark(f) ? "" : cap(f.area.partAt) + ". ") + nearText(f, pick);
        if (n === 3) return doorText(f, pick);
        return summaryText(f, pick);
    }
    /* the landmark clue 1 goes by: none when the nearest is a long way off (then it's the floor, and clue 2 says which part) */
    const roughMark = f => { const m = f.area.mark; return m && m.d <= 22 ? m : null; };
    function nearText(f, pick) {
        { const q = f.near, tl = Array.isArray(q.tell) ? pick(q.tell) : q.tell, t = tl ? " " + tl : "";
            if (q.kind === "piece") { const w = q.rel + " " + a_(q.what);
                if (q.rel === "under") return pick(["Tucked right under " + a_(q.what) + "." + t, "Under " + a_(q.what) + ", I'm sure of it." + t, "Have a look under " + a_(q.what) + "." + t]);
                if (q.rel === "behind") return pick(["Behind " + a_(q.what) + ". You'll have to peer round the back." + t, "It was tucked behind " + a_(q.what) + "." + t]);
                if (q.rel === "in among") return pick(["In among the leaves of " + a_(q.what) + "." + t, "Hiding in " + a_(q.what) + ", would you believe." + t]);
                return pick([cap(w) + "." + pick(unsaid(w + t, SEEN)) + t, "It was " + w + ", I'm nearly sure." + t, cap(w) + ", if I remember right." + t]); }
            if (q.kind === "rug") { const extra = q.hung ? " Right under " + q.hung + "." : q.closest ? " A step or two from " + a_(q.closest.what) + "." : "";
                const base = pick(["Just sat on " + q.what + ".", "Out on " + q.what + ".", "Lying on " + q.what + "."]); return base + pick(unsaid(base + extra, SEEN)) + extra; }
            if (q.kind === "wall") { const extra = q.closest ? " Not far from " + a_(q.closest.what) + "." : "";
                return pick([cap(q.rel) + " " + q.what + "." + extra, "It was " + q.rel + " " + q.what + ", I'm nearly sure." + extra]); }
            const base = pick(["Out on the open floor, " + (q.g <= 2 ? "a step or two" : "a few steps") + " from " + a_(q.what) + ".", "Just lying out in the open, near " + a_(q.what) + "."]);
            return base + pick(unsaid(base, SEEN));
        }
    }
    function doorText(f, pick) {
        { const m = f.landmark; if (!m) return pick(["I'd have to walk you there, honestly. It's on " + f.floor + "."]);
            const far = howFar(m.d);
            return pick([cap(far) + " " + m.name + ". I nearly tripped over it, to be honest.", "It was " + far + " " + m.name + ", give or take.", cap(far) + " " + m.name + ", if my memory serves."].map(s => m.d > 6.5 ? s.replace(" I nearly tripped over it, to be honest.", m.d > 15 ? " I'm good with distances, me." : " I counted, more or less.") : s)); }
    }
    function summaryText(f, pick) {
        const m = f.landmark, place = whereWords(f.near) + (m ? ", " + howFar(m.d) + " " + m.name : "");
        /* kept to a bubble's worth (about 140 letters): a long maze name gets the short one */
        const all = ["That's all I've got, I swear. " + f.Floor + ", " + place + ". Go get it!", "All I know, in one go: " + f.floor + ", " + place + ". Off you go!", "So: " + f.floor + ", " + place + ". Go get it!"], fit = all.filter(s => s.length <= 140);
        return fit.length ? pick(fit) : all.sort((a, b) => a.length - b.length)[0];
    }
    if (typeof module !== "undefined" && module.exports) module.exports = { vincentSlot, V_EPOCH, LEAD_MS, along, lengthOf, MS_PER_TILE, spotFacts, clueWords };
    if (typeof window !== "undefined") window.HallwayClues = { spotFacts, clueWords };      // for HallwayLost.clueFacts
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
    const imgs = new Map(); const img = (dir, act, f) => { const k = "art/npc/vincent/s-" + dir + "-" + act + "-" + f + ".png"; let i = imgs.get(k); if (!i) { i = new Image(); i.onload = () => LIVE.wake(); LIVE.loadPic(i, k); imgs.set(k, i); } return i; };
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
    function menu() { const r = roundNow(); if (!r) return; const list = []; list.push([(r.hints | 0) >= 3 ? "Remind me?" : (r.hints | 0) ? "Anything else?" : "Where did you see it?", giveClue]);      /* a 4th ask: everything in one go (30 Nov 2026) */ list.push(["What was it again?", () => { const q = roundNow(); if (q) { say(V, "hustle's after " + theThing(q) + ". He'll want it handed in at the Lost Property desk."); menu(); } }]); list.push(["Thanks!", () => say(V, "Good luck finding it!")]); replies(list); }
    async function giveClue() {
        const r = roundNow(); if (!r) return; if ((r.hints | 0) >= 3) { summary(); return; }
        const L = LOST(); if (!L || !L.clueFacts) return; busy = true; let f; try { f = await L.clueFacts(r); } finally { busy = false; }
        if (roundNow() !== r || mode !== "search") return;      // the search ended, or changed, while he thought
        if (f.error) { say(V, f.error === "ended" ? "Hmm, I don't think that search is still on." : "Sorry, it's gone right out of my head. Ask me again in a moment."); menu(); return; }
        /* (30 Nov 2026, his design) each clue narrows it its own way: where on the map, what it's right by, a named door and how far */
        say(V, f.area ? words(f, Math.min(f.n, 4)) : f.n === 1 ? "I'm sure I saw it somewhere on " + f.floor + "." : f.n === 2 ? SAW[f.kind] || "It was down on the floor, near enough the middle." : "That's everything I saw, honest. It's out there somewhere!");
        menu();
    }
    /* his wording for clue n, a different one from last time where there's a choice */
    const lastWording = new Map();
    function words(f, n) { const C = window.HallwayClues; return C.clueWords(f, n, list => { let i = Math.floor(Math.random() * list.length); if (list.length > 1 && i === lastWording.get(n)) i = (i + 1 + Math.floor(Math.random() * (list.length - 1))) % list.length; lastWording.set(n, i); return list[i]; }); }
    /* once all three are used: the lot in one go, not asked of the server, so not counted */
    function summary() { const r = roundNow(), L = LOST(); const f = r && L && L.spotFacts ? L.spotFacts(r) : null; say(V, f && f.area ? words(f, 4) : "That's everything I saw, honest. It's out there somewhere!"); menu(); }
    function talk() {
        const r = roundNow(), a = seated(); if (!r || !a || busy) return; talked = true;
        { const w = LIVE.walker; if (w && !w.seat) { const D = dirOf(a.x - Math.round(w.x), a.y - Math.round(w.y)); if (D >= 0) { w.dir = D; LIVE.wake(); } } }
        if ((r.hints | 0) >= 3) { say(V, "Still looking? I've told you all I saw. Want it again, all in one go?"); menu(); return; }
        say(V, "Hi! You're looking for " + theThing(r) + "? I heard hustle say it's gone missing. I think I saw it on my way in."); menu();
    }
    /* sat down, out for a search: where he is, else null */
    const seated = () => { if (mode !== "search" || !walk) return null; const a = along(walk.pts, walk.t0, Date.now()); return a.done && a.seat ? a : null; };
    const seatedNear = () => { const a = seated(), w = LIVE.walker; if (!a || !w) return false; const wl = w.seat ? w.seat.l : w.l; return baseOf(wl) === fresh(a.seat.l) && Math.max(Math.abs(Math.round(w.x) - a.x), Math.abs(Math.round(w.y) - a.y)) <= 1; };
    const byHim = () => !!LIVE.walker && !LIVE.walker.walking && seatedNear();
    /* his seat while he sits in it (1 Dec 2026, the owner's: walking by keyboard): an arrow towards him turns you to him (editor.js stepByKey) */
    if (LIVE.onTaken) LIVE.onTaken((l, x, y) => { const a = onHallway() ? seated() : null; return !!a && a.x === x && a.y === y && baseOf(l) === fresh(a.seat.l); });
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
