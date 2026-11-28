/* What each piece of hallway furniture is made of, shared by the drawing (render/hw3.js) and the
   editor (ghosts, selecting, walking), so the two can't disagree.

   A placed piece is { k, x, y, len?, rot? }.
   len: how many tiles long a sofa, table or planter is. The client cuts these into an end, repeatable
        middles and another end, so they can be any length.
   rot: quarter turns. The client only draws each piece from one or two sides and mirrors it for the
        others, as the game does, so most pieces have two ways round and chairs have four. */
"use strict";
(function (root) {
    const ROWS = {
        sofa: {
            def: 2, min: 2, flip: true,
            part: (i, n) => i === 0 ? ["hw_sofa1_a_0_2_0"] : i === n - 1 ? ["hw_sofa3_a_0_2_0", "hw_sofa3_b_0_2_0"] : ["hw_sofa2_a_0_2_0"]
        },
        table: {
            def: 3, min: 2, flip: false,
            part: (i, n) => i === 0 ? ["hw_table1_a_0_0_0"] : i === n - 1 ? ["hw_table3_a_0_0_0"] : ["hw_table2_a_0_0_0"]
        },
        ero: {
            def: 2, min: 2, flip: false,
            part: (i, n) => i === 0 ? ["hw_ero1_a_0_0_0"] : i === n - 1 ? ["hw_ero5_a_0_0_0"] : ["hw_ero" + (2 + (i - 1) % 3) + "_a_0_0_0"]
        }
    };
    /* the same planter in other materials: see make-planters.js */
    for (const v of ["stone", "walnut", "evergreen", "flower"]) ROWS["ero_" + v] = { def: 2, min: 2, flip: false, part: (i, n) => ["hwv_" + v + (i === 0 ? 1 : i === n - 1 ? 5 : 2 + (i - 1) % 3) + "_a_0_0_0"] };
    /* Planter corners (28 Nov 2026, his): where a run along x meets one along y. The front corner (nearest you) and the back corner (furthest)
       are a tile of their own, k + "_cf" / k + "_cb", made by make-planter-corners.js; the runs either side end there with no cap (a prop's
       ends: 1 its first tile, 2 its last, drawn as a middle piece). editor.js joinPlanters lays them out */
    const PLANTER_KINDS = { ero: "ero", ero_stone: "stone", ero_walnut: "walnut", ero_evergreen: "evergreen", ero_flower: "flower" };
    const CORNERS = {}; for (const [k, m] of Object.entries(PLANTER_KINDS)) { CORNERS[k + "_cf"] = { of: k, side: "front", names: ["hwc_" + m + "_front"] }; CORNERS[k + "_cb"] = { of: k, side: "back", names: ["hwc_" + m + "_back"] }; }
    /* drawn by render/rope-barrier.js, not from the client's sprites */
    ROWS.rope = { def: 3, min: 2, flip: false, part: () => [] };
    /* the rope railing (27 Nov 2026): the barrier repeated, one shared pole between each length of rope, drawn by the same file */
    ROWS.roperail = { def: 6, min: 2, flip: false, part: () => [] };
    /* the freestanding archway: drawn by render/hw3.js archwayArt, any length from 3 tiles */
    ROWS.archway = { def: 6, min: 3, flip: false, part: () => [] };
    /* one piece of art lying across three tiles: it doesn't stretch */
    ROWS.trophy = { def: 3, min: 3, max: 3, flip: false, part: () => [] };
    /* The Leet Show's poster stand: four tiles, its own picture each way round (render/hw3.js) */
    ROWS.leetstand = { def: 4, min: 4, max: 4, flip: false, part: () => [] };
    ROWS.leetstand2 = { def: 2, min: 2, max: 2, flip: false, part: () => [] };
    /* the two-tile Christmas tree (9 Nov 2026): stands across both, either way round */
    ROWS.xmasfir2 = { def: 2, min: 2, max: 2, flip: false, part: () => [] };
    /* the Events Gallery's lobby furniture (12 Nov 2026): the Game Hall's sofa as a run (an end, middles, the other end) and its oval table,
       one piece on two tiles (the half sprite on the far tile), recoloured by make-gallery-art.js */
    ROWS.ghsofa = { def: 3, min: 2, flip: false, part: (i, n) => [i === 0 ? "gh_sofaa_a_0_4_0" : i === n - 1 ? "gh_sofac_a_0_4_0" : "gh_sofab_a_0_4_0"] };
    ROWS.ghoval = { def: 2, min: 2, max: 2, flip: true, part: i => [i === 0 ? "gh_tablea_a_0_6_0" : "gh_table_a_0_6_0"] };
    const SINGLES = {
        ghchair: ["gh_chair_a_0_4_0"], ghlowtable: ["gh_sofatable_a_0_4_0"], gh_plinth_marble: [], gh_plinth_black: [], gh_plinth_column: [], gh_placard: [],
        plant_yukka: [], plant_fruittree: [], plant_bigcactus: [], plant_minibonsai: [], plant_pineapple: [], mark_year: [], mark_year_steel: [],
        plant: ["hw_plant_a_0_0_0"], statue: ["hw_statue_a_0_0_0"], fountain: ["hw_fountain_a_0_0_0"],
        plant_palm: [], plant_orange: [], plant_bonsai: [], plant_roses: [], plant_cactus: [], plant_bay: [], plant_sunflower: [], barstool: [], rarecase: [], arcade_ff: [], arcade_pura: [], arcade_guess: [], arcade_odd: [], arcade_scout: [], arcade_quiz: [], tablelamp: [], xmastree: [], xmaslantern: [], xmassmalltree: [], xmasdrinks: [], xmasduck: [], snowman: [], gift1: [], xmasfir: [], gift5: [], gift6: [], gift7: [], gift8: [], gift9: [], gift10: [], gift11: [], gift2: [], gift3: [], gift4: [], mark_scuff: [], mark_tile: [], mark_arrow: [], shelf: ["hw_shelf_a_0_4_0"], cabinet: ["hw_closet1_a_0_2_0"], water: ["hw_watermatic_a_0_4_0"],
        pillar: ["pillar1_a_0_0_0"], pillartall: ["pillar1_a_0_0_0"], smtable: ["hw_smtble_a_0_0_0"], ballpost: ["pillar0_a_0_0_0"]
    };
    const FLIPPED = { cabinet: true };
    const CHAIR = [[2, false], [2, true], [0, true], [0, false]];          // clockwise: the client's side, and its mirror

    /* the pieces drawn from one picture that the renderer never mirrors look the same every way round: one turn, so R and Shift say so rather than
       writing a turn that changes nothing (10 Nov scan, editor 14). The two-tile tree does turn: it lies along x or y */
    const SAME_ROUND = k => k.startsWith("plant_") || !!CORNERS[k] || k.startsWith("gh_plinth_") || /^gift\d+$/.test(k) || (k.startsWith("xmas") && k !== "xmasfir2") || k === "snowman";
    const turns = k => k === "chair" || k === "mark_arrow" || k === "barstool" ? 4 : (k === "mark_scuff" || k === "mark_tile" || k === "lamp" || k === "tablelamp" || k === "pillar" || k === "pillartall" || k === "smtable" || k === "ballpost" || SAME_ROUND(k)) ? 1 : 2;
    const rotOf = p => { const t = turns(p.k); return (((p.rot || 0) % t) + t) % t; };
    const lengthOf = p => { const r = ROWS[p.k]; return r ? (r.max ? r.max : Math.max(r.min, p.len || r.def)) : 1; };

    /* Hallway II (28 Nov 2026, his): the same sprites in the client's second Hallway palette, kept beside them as "h2_" + name (made by
       make-hallway2-art.js, placed with the original's registration point). A pillar, tall pillar or ball post has it as its own choice
       (colours: "hallway2"); the gallery's lobby sofas and armchairs take it with the gallery's Hallway II look (look: the map's style). */
    const H2_OWN = new Set(["pillar", "pillartall", "ballpost"]), H2_LOOK = new Set(["ghsofa", "ghchair"]);
    const h2Colours = (p, look) => (H2_OWN.has(p.k) && p.colours === "hallway2") || (H2_LOOK.has(p.k) && look === "hallway2");
    const h2Name = n => "h2_" + n, baseName = n => String(n).startsWith("h2_") ? String(n).slice(3) : n;
    /* the sprites, tile by tile, in drawing order. Mirroring a row about its first tile turns a run
       along x into a run along y, so the pieces still meet. look: the map's style, for the pieces that follow it */
    function parts(p, look) {
        const out = parts0(p);
        if (h2Colours(p, look)) for (const q of out) q.names = q.names.map(h2Name);
        return out;
    }
    function parts0(p) {
        const r = ROWS[p.k], rot = rotOf(p);
        if (r) {
            const n = lengthOf(p), out = [];
            /* an end that runs on into a planter corner has no cap: the middle piece there */
            const open = i => ((p.ends & 1) && i === 0) || ((p.ends & 2) && i === n - 1);
            for (let i = 0; i < n; i++) out.push({ names: open(i) ? r.part(1, 3) : r.part(i, n), x: rot ? p.x : p.x + i, y: rot ? p.y + i : p.y, flip: rot ? !r.flip : r.flip });
            return out;
        }
        if (p.k === "chair") {
            const [d, flip] = CHAIR[rot];
            return [{ names: ["hw_chair_a_0_" + d + "_0", "hw_chair_b_0_" + d + "_0"], x: p.x, y: p.y, flip }];
        }
        if (CORNERS[p.k]) return [{ names: CORNERS[p.k].names, x: p.x, y: p.y, flip: false }];
        const s = SINGLES[p.k]; if (!s) return [];
        return [{ names: s, x: p.x, y: p.y, flip: rot ? !FLIPPED[p.k] : !!FLIPPED[p.k] }];
    }
    /* the tiles it stands on */
    function tiles(p) {
        if (ROWS[p.k]) return parts(p).map(q => [q.x, q.y]);
        /* an arrow tile is one of the floor's big squares, which start on even tiles */
        if (p.k === "mark_arrow") { const x = p.x - (p.x & 1), y = p.y - (p.y & 1); return [[x, y], [x + 1, y], [x, y + 1], [x + 1, y + 1]]; }
        if (p.k === "mark_year") { const out = []; for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) out.push([p.x + i, p.y + j]); return out; }
        if (p.k === "fountain" || p.k === "statue" || p.k === "xmasfir4") return [[p.x, p.y], [p.x + 1, p.y], [p.x, p.y + 1], [p.x + 1, p.y + 1]];
        return [[p.x, p.y]];
    }
    /* A maze's name for its door: the archive's with its glyphs and decoration off ("*ÕMaze EmpireÕ*" is Maze Empire's door), as render/hw.js's clean() has it */
    const mazeName = n => String(n || "").replace(/[^\x20-\x7e]/g, "").replace(/\*/g, "").replace(/\[|\]/g, "").trim().replace(/\s+/g, " ");
    const api = { ROWS, PLANTER_KINDS, CORNERS, parts, tiles, turns, rotOf, lengthOf, mazeName, h2Colours, h2Name, baseName, H2_OWN, H2_LOOK };
    /* What changes at Christmas, read from the same data the renderer goes by (9 Nov scan, build 2): render/hw3.js's XMAS_K props
       are only drawn under a "+x" light, every wall item whose wall-items.js entry has xmas likewise (i_swag was missing from the
       old hand list), a window shows snow, a statue becomes the giant tree, and the level's garlands are baked in */
    const XMAS_K = new Set(["xmastree", "xmaslantern", "xmassmalltree", "xmasdrinks", "xmasduck", "snowman", "gift1", "gift2", "gift3", "gift4", "gift5", "gift6", "gift7", "gift8", "gift9", "gift10", "gift11", "xmasfir", "xmasfir2", "xmasfir4"]);
    let wallDefs = null;      // looked up the first time it's asked: on the page wall-items.js loads after this file
    const wallDef = k => { if (!wallDefs) { const L = typeof module !== "undefined" && module.exports ? require("./wall-items.js") : root.WALL_ITEMS; if (!L) return null; wallDefs = new Map(L.map(i => [i.id, i])); } return wallDefs.get(k) || null; };
    const xmasWallItem = k => k === "i_window" || !!(wallDef(k) || {}).xmas;
    api.XMAS_K = XMAS_K; api.xmasWallItem = xmasWallItem;
    /* whether a "+x" set is worth drawing at all: the same things xmasTiles gives squares to */
    api.hasXmas = map => (map.stairs || []).some(st => st.garland) || (map.levels || []).some(l => (l.garlands || []).length || (l.props || []).some(p => p.k === "statue" || XMAS_K.has(p.k)) || (l.wallItems || []).some(q => xmasWallItem(q.k)));
    /* the squares of the picture Christmas changes, so the Warren's publish draws "+x" only there */
    api.xmasTiles = (map, size = 512) => { const out = new Set(), add = (x, y, l, r, u, d) => { for (let ty = Math.floor((y - u) / size); ty <= Math.floor((y + d) / size); ty++) for (let tx = Math.floor((x - l) / size); tx <= Math.floor((x + r) / size); tx++) out.add(tx + "," + ty); }, S = (x, y, z) => [(x - y) * 16, (x + y) * 8 - z];
        for (const l of map.levels) { const z = l.k * 163; for (const p of l.props || []) if (p.k === "statue") { const q = S(p.x + 1, p.y + 1, z); add(q[0], q[1], 250, 250, 400, 130); }      /* the giant tree in its place, and its glow */
            for (const p of l.props || []) if (XMAS_K.has(p.k)) { const q = S(p.x + .5, p.y + .5, z); add(q[0], q[1], 110, 110, 160, 70); } for (const q of l.wallItems || []) if (xmasWallItem(q.k)) { const a = q.axis === "y" ? S(q.line, q.at, z) : S(q.at, q.line, z); add(a[0], a[1], 120, 120, 200, 60); }
            for (const g of l.garlands || []) for (let t = g.a; t < g.b; t++) { const a = g.axis === "y" ? S(g.line, t + .5, z) : S(t + .5, g.line, z); add(a[0], a[1], 40, 40, 260, 40); } }
        /* the garland wound round a staircase's banisters (9 Nov 2026): the flight and its landing, from its foot to the rail's top */
        for (const st of map.stairs || []) { if (!st.garland) continue; const low = map.levels.find(l => l.id === st.low); if (!low) continue; const z = low.k * 163;
            const r = st.kind === "straight" ? [st.a, st.y - 10, st.b, st.y] : st.kind === "turn" ? [st.a - 4, st.y - 10, st.b, st.y] : st.kind === "side" ? [st.x - 10, st.a, st.x, st.b] : [st.x - 10, st.a - 4, st.x, st.b];
            for (const [x, y] of [[r[0], r[1]], [r[2], r[1]], [r[0], r[3]], [r[2], r[3]]]) { const q = S(x, y, z); add(q[0], q[1], 60, 60, 260, 60); } }
        return out; };
    /* the squares of the picture a floor below ground can be seen in, so the failing lights only draw those */
    api.basementTiles = (map, size = 512) => { const out = new Set(); for (const l of map.levels) { if (l.k >= 0) continue; const z = l.k * 163; for (const c of l.cells || []) { const [cx, cy] = c.split(",").map(Number), x = (cx - cy) * 32, y = (cx + cy) * 16 - z; for (let ty = Math.floor((y - 200) / size); ty <= Math.floor((y + 40) / size); ty++) for (let tx = Math.floor((x - 40) / size); tx <= Math.floor((x + 40) / size); tx++) out.add(tx + "," + ty); } } return out; };
    if (typeof module !== "undefined" && module.exports) module.exports = api; else root.FurniParts = api;
})(typeof window !== "undefined" ? window : globalThis);
