/* The freestanding archway (27 Nov 2026, rebuilt from the mock-up he signed off: "Archway looks really good! It shouldn't have the exit
   sign/text on it though"). The first one was the entrance's arch cut out of its wall and stretched: its posts' feet were cut flat, a long
   beam was one column of wood repeated, and an end dropped its post wherever the floor stopped, so the beam could float.

   It's built as a real object in the room's 2:1 space, in the entrance arch's own woods: a square post at each end on a plinth, the dark
   dado with a light rail, panelled wood above, the lintel's inner corners rounded into the posts (the entrance's spandrels), a row of
   recessed panels along the lintel, and a cornice a step proud all round. Where a run's start meets a wall that's really drawn there,
   that end is a pilaster set against the wall instead of a post. Only the start can: walls are only ever on a floor's back edges.

   ARCHWAYS JOIN (27 Nov 2026, his: drawn with a pillar beside another archway's, "they naturally join together forming a larger 2 tile
   pillar"; on the same tile, "a seamless archway (the pillar stays, but becomes part of a bigger longer archway)"; at corners too; from
   either end; and each stays its own piece). So the archways that touch are built together, as one object in one depth-sorted picture:
   a pillar two of them share is one post, two side by side are one wide pillar, and nothing draws an outline through a join.

   AND IT SORTS BY TILE (27 Nov 2026, his: "the archway overlaps furniture in front of it"). It was one sprite at one depth, so anything
   standing in front of its first tiles was painted over. Every pixel now knows the floor tile it stands over, and each tile's pixels are a
   sprite of their own, sorted with that tile, as the rope barrier's are.

   group(members) -> picture: members [{ x, y, n, alongY, wall }] in tiles (wall: a wall is really drawn beyond its start). Returns
   { w, h, rgba, tile (per pixel: index into tiles, -1 for none), tiles: [[tx, ty, member]], ox, oy }, (ox, oy) being where tile (0, 0)'s
   top corner on the floor falls in the picture. joins(members) says which ends meet which, for the editor too. */
(function () {
"use strict";
const hex = h => [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
const C = {
    // the light panelled wood (the entrance arch's surround), dark to light
    w1: hex("61361f"), w2: hex("754a2c"), w3: hex("895e39"), w4: hex("9d7146"), w5: hex("b1804a"), w6: hex("c79556"),
    // the dark dado
    d0: hex("450e00"), d1: hex("5a1a06"), d2: hex("712f16"), d3: hex("925030"), d4: hex("af6947"), d5: hex("7d4122")
};
const shade = (c, k) => [Math.max(0, Math.min(255, Math.round(c[0] * k))), Math.max(0, Math.min(255, Math.round(c[1] * k))), Math.max(0, Math.min(255, Math.round(c[2] * k)))];

/* sizes in room px (a tile is 16): posts 8 square in the middle of their tile, as the Pillar furniture is (27 Nov 2026, his pick of the
   mock-ups: they were 11); the opening 82 high; the lintel 20 deep, as deep as the posts; the cornice 4; the base as the Pillar's */
/* (27 Nov 2026, his: "still too big") 7.5 wide with the plinth one step proud draws 18px across the shaft and 22 across the base, the
   Pillar furniture's own; 8 and a step and a half were 19 and 25 */
const S = { p0: 4.25, p1: 11.75, open: 82, beam: 20, cornice: 4, plinth: 6, foot: 1, dado: 34, collar: 3, R: 9, pil: 5 };
const HEIGHT = S.open + S.beam + S.cornice;

/* ---- which ends meet: the same tile (they share the post) or the tile beside it, any way round (one wide pillar) ---- */
const endTiles = m => [[m.x, m.y], m.alongY ? [m.x, m.y + m.n - 1] : [m.x + m.n - 1, m.y]];
function joins(ms) {
    const out = ms.map(() => [null, null]);
    ms.forEach((m, i) => endTiles(m).forEach((t, e) => {
        ms.forEach((o, j) => { if (j === i) return; endTiles(o).forEach((u, f) => {
            const d = Math.abs(t[0] - u[0]) + Math.abs(t[1] - u[1]);
            if (d > 1) return;
            const kind = d === 0 ? "shared" : "merged", was = out[i][e];
            if (!was || (was.kind === "merged" && kind === "shared")) out[i][e] = { kind, with: j, end: f, tile: u };
        }); });
    }));
    return out;
}
/* ---- where two cross in the middle, a + (28 Nov 2026 fixes, item 8, his pick "shared post at the crossing"): their lintels ran straight
   through each other with nothing under them. One post now stands on the crossing tile, the same pillar as a join's, and each lintel
   meets it as it meets its end posts. Only a tile in the middle of both runs: where an end is, its own post or join already stands.
   crossings(ms) -> per archway, [{ k (tiles along its run), tile, with }] ---- */
function crossings(ms) {
    const out = ms.map(() => []);
    ms.forEach((a, i) => ms.forEach((b, j) => {
        if (j <= i || !!a.alongY === !!b.alongY) return;
        const t = a.alongY ? [a.x, b.y] : [b.x, a.y], ka = a.alongY ? t[1] - a.y : t[0] - a.x, kb = b.alongY ? t[1] - b.y : t[0] - b.x;
        if (ka <= 0 || ka >= a.n - 1 || kb <= 0 || kb >= b.n - 1) return;
        out[i].push({ k: ka, tile: t, with: j }); out[j].push({ k: kb, tile: t, with: i });
    }));
    return out;
}
/* the archways that touch, as groups (indices into ms) */
function groups(ms) {
    const J = joins(ms), X = crossings(ms), seen = new Set(), out = [];
    ms.forEach((m, i) => { if (seen.has(i)) return; const g = [], stack = [i]; seen.add(i);
        while (stack.length) { const k = stack.pop(); g.push(k); for (const e of [...J[k], ...X[k]]) if (e && !seen.has(e.with)) { seen.add(e.with); stack.push(e.with); } }
        out.push(g.sort((a, b) => a - b)); });
    return out;
}

const memo = new Map();
function group(ms) {
    const key = JSON.stringify(ms.map(m => [m.x, m.y, m.n, m.alongY ? 1 : 0, m.wall ? 1 : 0])); if (memo.has(key)) return memo.get(key);
    const J = joins(ms);
    let gx = Infinity, gy = Infinity, gx1 = -Infinity, gy1 = -Infinity;
    for (const m of ms) for (const t of endTiles(m)) { gx = Math.min(gx, t[0]); gy = Math.min(gy, t[1]); gx1 = Math.max(gx1, t[0]); gy1 = Math.max(gy1, t[1]); }
    /* world: room px from tile (gx, gy)'s top corner; X along x, Y along y, Z up */
    const WX = (gx1 - gx + 1) * 16, WY = (gy1 - gy + 1) * 16, H = HEIGHT, M = 6;
    const W = WX + WY + 2 * M, Hh = H + (WX + WY) / 2 + 2 * M;
    const ox = M + WY, oy = M + H;
    const rgba = new Uint8ClampedArray(W * Hh * 4), zb = new Float32Array(W * Hh).fill(-1e9), face = new Int8Array(W * Hh).fill(-1), own = new Int32Array(W * Hh).fill(-1);
    /* the tiles pixels can belong to: every tile of every run, the first archway to stand on one owning it */
    const tiles = [], tileIx = new Map();
    ms.forEach((m, i) => { for (let k = 0; k < m.n; k++) { const t = m.alongY ? [m.x, m.y + k] : [m.x + k, m.y], q = t[0] + "," + t[1]; if (!tileIx.has(q)) { tileIx.set(q, tiles.length); tiles.push([t[0], t[1], i]); } } });
    /* a point's tile: the one under it, or, for a step proud over a run's end, the nearest of the run that drew it */
    const tileOf = (mi, X, Y) => {
        const tx = gx + Math.floor(X / 16), ty = gy + Math.floor(Y / 16), q = tileIx.get(tx + "," + ty); if (q !== undefined) return q;
        const m = ms[mi], k = Math.max(0, Math.min(m.n - 1, m.alongY ? ty - m.y : tx - m.x)); return tileIx.get(m.alongY ? m.x + "," + (m.y + k) : (m.x + k) + "," + m.y);
    };
    /* where two faces meet, both claim the edge's pixels at one depth: a fixed order settles it, so an edge is a clean line */
    const TIE = [.005, .003, .004];          // faces: 0 +Y (lit), 1 +X (in shade), 2 top
    const LIGHT = [1, .78, 1.18];
    let owner = 0;
    const put = (X, Y, Z, c, f) => {
        const sx = Math.floor(ox + X - Y), sy = Math.floor(oy + (X + Y) / 2 - Z), d = X + Y + Z * .001 + TIE[f];
        if (sx < 0 || sy < 0 || sx >= W || sy >= Hh) return; const i = sy * W + sx; if (d < zb[i]) return; zb[i] = d; face[i] = f; own[i] = tileOf(owner, X, Y);
        rgba[i * 4] = c[0]; rgba[i * 4 + 1] = c[1]; rgba[i * 4 + 2] = c[2]; rgba[i * 4 + 3] = 255;
    };
    /* A box in world px. Only the faces the camera can see: +Y, +X and the top. tex(f, a, b, B, box) gives the colour: a runs along the
       face (world X on +Y faces, world Y on +X faces, so grooves line up across boxes and joins), b up it, B its height. carve(along, Z)
       hollows the rounded corners; along is X or Y, whichever the run goes. */
    const box = (X0, X1, Y0, Y1, Z0, Z1, tex, carve, alongY) => {
        const st = .5, inside = carve ? (X, Y, Z) => carve(alongY ? Y : X, Z) : () => true, bx = { X0, X1, Y0, Y1, Z0, Z1 };
        for (let X = X0; X <= X1; X += st) for (let Z = Z0; Z <= Z1; Z += st) if (inside(X, Y1, Z)) put(X, Y1, Z, tex(0, X, Z - Z0, Z1 - Z0, bx), 0);
        for (let Y = Y0; Y <= Y1; Y += st) for (let Z = Z0; Z <= Z1; Z += st) if (inside(X1, Y, Z)) put(X1, Y, Z, tex(1, Y, Z - Z0, Z1 - Z0, bx), 1);
        for (let X = X0; X <= X1; X += st) for (let Y = Y0; Y <= Y1; Y += st) if (inside(X, Y, Z1)) put(X, Y, Z1, tex(2, alongY ? Y : X, 0, 0, bx), 2);
        /* a carved box's curved underside, seen through the opening; numbered as the run's front face, or the outline pass draws a checker down the curve */
        if (carve) { const fr = alongY ? 1 : 0;
            for (let a = alongY ? Y0 : X0; a <= (alongY ? Y1 : X1); a += st) { let Z = Z0; while (Z <= Z1 && !carve(a, Z)) Z += st; if (Z > Z0 && Z <= Z1) for (let c = alongY ? X0 : Y0; c < (alongY ? X1 : Y1); c += st) put(alongY ? c : a, alongY ? a : c, Z, shade(C.w2, .8), fr); } }
    };
    // panelled light wood: grooves every 4px, a frame at the box's own edges
    const panel = (f, a, b, B, bx) => { const k = LIGHT[f]; if (f === 2) return shade((Math.floor(a) % 6 < 3) ? C.w5 : C.w4, 1.05);
        const lo = f === 0 ? bx.X0 : bx.Y0, hi = f === 0 ? bx.X1 : bx.Y1;
        if (a - lo < 1.5 || hi - a < 1.5) return shade(C.w2, k); if (b > B - 1.5) return shade(C.w5, k); if (b < 1) return shade(C.w1, k);
        const g = ((Math.floor(a) % 4) + 4) % 4; return shade(g === 0 ? C.w2 : g === 1 ? C.w5 : C.w4, k); };
    /* THE BASE AS THE PILLAR FURNITURE'S (27 Nov 2026, his: "give the archway's pillars the same bottom design as the furniture pillar"):
       a plinth of plain very dark wood a step and a half wider all round; the lower shaft dark red-brown, the lit face with a groove every
       4px, the shaded face darker with lighter grooves; and a collar where the light wood starts, a step and a half proud, light along
       its top edge and dark below, as the Pillar's moulded ring */
    const dado = (f, a, b, B, bx) => { if (f === 2) return C.d2; const lo = f === 0 ? bx.X0 : bx.Y0, gr = ((Math.floor(a - lo) % 4) + 4) % 4 === 3;
        return f === 0 ? (gr ? C.d1 : C.d2) : (gr ? C.d2 : C.d1); };
    const plinth = () => C.d0;
    const cornice = (f, a, b, B) => { if (f === 2) return C.w6; const k = LIGHT[f]; return shade(b > B - 1.5 ? C.w6 : b < 1 ? C.w1 : C.w3, k); };
    const collar = (f, a, b, B) => { if (f === 2) return C.w6; const c = b > B - 1 ? C.d5 : C.d0; return f === 1 ? shade(c, .85) : c; };

    /* ---- the pillars: every end's post square, merged where two stand side by side; a pilaster where an unjoined start meets a wall ---- */
    const T = (tx, ty) => [(tx - gx) * 16, (ty - gy) * 16];
    const pillars = [];                  // { X0, X1, Y0, Y1, member, wall }
    const endInfo = ms.map(() => [null, null]);
    ms.forEach((m, i) => endTiles(m).forEach((t, e) => {
        const j = J[i][e], o = T(t[0], t[1]);
        if (e === 0 && !j && m.wall) {        // a pilaster against the wall behind the start
            const p = m.alongY ? { X0: o[0] + S.p0, X1: o[0] + S.p1, Y0: o[1], Y1: o[1] + S.pil } : { X0: o[0], X1: o[0] + S.pil, Y0: o[1] + S.p0, Y1: o[1] + S.p1 };
            p.member = i; p.wall = true; pillars.push(p); endInfo[i][e] = p; return;
        }
        const sq = { X0: o[0] + S.p0, X1: o[0] + S.p1, Y0: o[1] + S.p0, Y1: o[1] + S.p1, member: i };
        const same = pillars.find(p => !p.wall && p.X0 <= sq.X0 && p.X1 >= sq.X1 && p.Y0 <= sq.Y0 && p.Y1 >= sq.Y1);
        if (same) { endInfo[i][e] = same; return; }
        /* beside another's post: one pillar across both tiles */
        const GAP = 16 - (S.p1 - S.p0), near = j && j.kind === "merged" && pillars.find(p => !p.wall && ((p.Y0 === sq.Y0 && p.Y1 === sq.Y1 && (Math.abs(p.X1 - sq.X0) === GAP || Math.abs(sq.X1 - p.X0) === GAP)) || (p.X0 === sq.X0 && p.X1 === sq.X1 && (Math.abs(p.Y1 - sq.Y0) === GAP || Math.abs(sq.Y1 - p.Y0) === GAP))));
        if (near) { near.X0 = Math.min(near.X0, sq.X0); near.X1 = Math.max(near.X1, sq.X1); near.Y0 = Math.min(near.Y0, sq.Y0); near.Y1 = Math.max(near.Y1, sq.Y1); endInfo[i][e] = near; return; }
        pillars.push(sq); endInfo[i][e] = sq;
    }));
    /* a post where two cross, shared by both */
    const XS = crossings(ms), crossAt = new Map();
    XS.forEach((list, i) => list.forEach(c => { const q = c.tile[0] + "," + c.tile[1]; if (crossAt.has(q)) return;
        const o = T(c.tile[0], c.tile[1]), sq = { X0: o[0] + S.p0, X1: o[0] + S.p1, Y0: o[1] + S.p0, Y1: o[1] + S.p1, member: i };
        crossAt.set(q, pillars.find(p => !p.wall && p.X0 <= sq.X0 && p.X1 >= sq.X1 && p.Y0 <= sq.Y0 && p.Y1 >= sq.Y1) || (pillars.push(sq), sq)); }));
    for (const p of pillars) {
        owner = p.member; const e = p.wall ? 0 : 1, wx = p.wall && !ms[p.member].alongY, wy = p.wall && ms[p.member].alongY;
        const k = S.foot;
        box(p.X0 - (wx ? 0 : k * e), p.X1 + k, p.Y0 - (wy ? 0 : k * e), p.Y1 + k, 0, S.plinth, plinth);          // its plinth, a step proud
        box(p.X0, p.X1, p.Y0, p.Y1, S.plinth, S.dado, dado);                                                    // the dark lower shaft
        box(p.X0 - (wx ? 0 : e), p.X1 + 1, p.Y0 - (wy ? 0 : e), p.Y1 + 1, S.dado, S.dado + S.collar, collar);   // the collar, a step proud
        box(p.X0, p.X1, p.Y0, p.Y1, S.dado + S.collar, S.open, panel);                                         // panelled wood up to the lintel
    }
    /* ---- each archway's lintel, its rounded inner corners and its cornice ---- */
    ms.forEach((m, i) => {
        owner = i;
        const A = endInfo[i][0], B = endInfo[i][1], ay = m.alongY, t0 = T(m.x, m.y);
        let c0 = ay ? t0[0] + S.p0 : t0[1] + S.p0, c1 = ay ? t0[0] + S.p1 : t0[1] + S.p1;
        /* two side by side the same way, both ends joined: their pillars are one deep pillar, so their lintels meet across the gap too, one deep lintel */
        const pj = J[i][0] && J[i][1] && J[i][0].with === J[i][1].with && J[i][0].kind === "merged" && J[i][1].kind === "merged" ? ms[J[i][0].with] : null;
        if (pj && pj.alongY === ay && (ay ? pj.y === m.y && Math.abs(pj.x - m.x) === 1 : pj.x === m.x && Math.abs(pj.y - m.y) === 1)) {
            const across = ay ? pj.x - m.x : pj.y - m.y, edge = ay ? t0[0] : t0[1];
            if (across > 0) c1 = edge + 16; else c0 = edge;
        }
        const lo = p => ay ? p.Y0 : p.X0, hi = p => ay ? p.Y1 : p.X1;
        /* its span: over both pillars; where the next archway carries straight on from a pillar beside this one, on to the tile's edge so the lintels meet */
        let s0 = lo(A), s1 = hi(B);
        const straight = (e) => { const j = J[i][e]; return j && j.kind === "merged" && ms[j.with].alongY === ay; };
        if (straight(0)) s0 = Math.min(s0, ay ? t0[1] : t0[0]);
        if (straight(1)) { const tb = endTiles(m)[1], ob = T(tb[0], tb[1]); s1 = Math.max(s1, (ay ? ob[1] : ob[0]) + 16); }
        const bx = (a0, a1, z0, z1, tex, carve, e) => ay ? box(c0 - (e || 0), c1 + (e || 0), a0, a1, z0, z1, tex, carve, true) : box(a0, a1, c0 - (e || 0), c1 + (e || 0), z0, z1, tex, carve, false);
        /* its openings: between its end posts, split by any post where another crosses it (item 8), each with its own rounded corners and panels */
        const mids = XS[i].map(c => crossAt.get(c.tile[0] + "," + c.tile[1])).sort((p, q) => lo(p) - lo(q)), ups = [A, ...mids, B];
        const opens = []; for (let k = 0; k + 1 < ups.length; k++) { const in0 = hi(ups[k]), in1 = lo(ups[k + 1]), span = Math.max(1, in1 - in0), bays = Math.max(1, Math.round((span - 4) / 24));
            opens.push({ in0, in1, R: Math.min(S.R, Math.max(2, (in1 - in0) / 2 - 1)), span, bayW: (span - 4) / bays }); }
        for (const { in0, in1, R } of opens) if (in1 - in0 > 2) {
            const corner = (u, Z) => { const l = u - in0, r = in1 - u; if (l < R) return Math.hypot(R - l, S.open - R - Z) >= R || Z >= S.open - .01; if (r < R) return Math.hypot(R - r, S.open - R - Z) >= R || Z >= S.open - .01; return false; };
            const cTex = (f, a, b, B2, b2) => panel(f, a, b + 40, 99, { X0: -1e9, X1: 1e9, Y0: -1e9, Y1: 1e9 });
            bx(in0, in0 + R, S.open - R, S.open, cTex, corner); bx(in1 - R, in1, S.open - R, S.open, cTex, corner);
        }
        /* the lintel: a frame, and a row of recessed panels evenly along its opening (no sign: his) */
        const top = S.open + S.beam;
        const lintel = (f, a, b, B2, b2) => {
            const front = ay ? f === 1 : f === 0;
            if (!front) return panel(f, a, b, B2, b2);
            const k = LIGHT[f];
            if (b > B2 - 2) return shade(C.w5, k);                                        // the top moulding
            if (b < 1.5) return shade(C.w2, k);                                          // its underside edge
            const o = opens.length === 1 ? opens[0] : opens.find(p => a >= p.in0 && a <= p.in1) || { in0: 0, span: -1e9, bayW: 1 }, { in0, span, bayW } = o;
            const u = a - in0 - 2, q = u - Math.floor(u / bayW) * bayW, inBay = u > 0 && u < span - 4 && b > 4 && b < B2 - 4;
            if (inBay && q > 2 && q < bayW - 2) return q < 3.5 || b > B2 - 5 ? shade(C.w2, k) : b < 5 ? shade(C.w5, k) : shade(C.w3, k);
            const g = ((Math.floor(a) % 4) + 4) % 4; return shade(g === 0 ? C.w3 : C.w4, k);
        };
        bx(s0, s1, S.open, top, lintel);
        const wallStart = A.wall ? 0 : 1, joinedEnd = e => !!J[i][e];
        bx(s0 - (joinedEnd(0) ? 0 : wallStart), s1 + (joinedEnd(1) ? 0 : 1), top, H, cornice, null, 1);     // the cornice, a step proud
    });
    /* ---- the outline: black round the shape, a darker line only where two faces truly meet (a different side, or a step in depth) ---- */
    const out = new Uint8ClampedArray(rgba), tile = new Int32Array(own), solid = (x, y) => x >= 0 && y >= 0 && x < W && y < Hh && rgba[(y * W + x) * 4 + 3];
    for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++) {
        const i = y * W + x;
        if (!rgba[i * 4 + 3]) {
            /* an outline pixel goes with the tile of what it outlines: the nearest of the pixels beside it */
            const n = [[1, 0], [-1, 0], [0, 1], [0, -1]].find(([dx, dy]) => solid(x + dx, y + dy));
            if (n) { out[i * 4 + 3] = 255; tile[i] = own[(y + n[1]) * W + x + n[0]]; }
            continue;
        }
        let edge = false;
        for (const j of [x + 1 < W ? i + 1 : -1, y + 1 < Hh ? i + W : -1]) { if (j < 0 || !rgba[j * 4 + 3]) continue;
            if (face[j] !== face[i] || Math.abs(zb[j] - zb[i]) > 1.6) edge = true; }
        if (edge) for (let k = 0; k < 3; k++) out[i * 4 + k] = Math.round(rgba[i * 4 + k] * .55);
    }
    /* cropped to what's drawn */
    let x0 = W, y0 = Hh, x1 = -1, y1 = -1;
    for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++) if (out[(y * W + x) * 4 + 3]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    const w = x1 - x0 + 1, h = y1 - y0 + 1, crop = new Uint8ClampedArray(w * h * 4), ct = new Int32Array(w * h);
    for (let y = 0; y < h; y++) { crop.set(out.subarray(((y + y0) * W + x0) * 4, ((y + y0) * W + x0 + w) * 4), y * w * 4); ct.set(tile.subarray((y + y0) * W + x0, (y + y0) * W + x0 + w), y * w); }
    /* where tile (0, 0)'s top corner falls: the group's origin is tile (gx, gy) */
    const res = { w, h, rgba: crop, tile: ct, tiles, ox: ox - x0 - (gx - gy) * 16, oy: oy - y0 - (gx + gy) * 8, byTile: tiles.map(() => []) };
    /* each tile's pixels, [x, y, r, g, b], for drawing it as its own sprite */
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const q = y * w + x; if (crop[q * 4 + 3] && ct[q] >= 0) res.byTile[ct[q]].push([x, y, crop[q * 4], crop[q * 4 + 1], crop[q * 4 + 2]]); }
    memo.set(key, res); if (memo.size > 300) memo.delete(memo.keys().next().value);
    return res;
}
/* ---- WHAT AN ARCHWAY STANDS ON: one rule for the editor's ghost and the map picture (28 Nov 2026 fixes, items 6 and 7) ----
   The editor's ghost and render/hw3.js each had their own test for "a wall behind the start", and they differed (the editor knew No wall
   edges but not stairwells; the picture knew stairwells but drew a pilaster against a No wall edge), so the ghost could show a pilaster
   where the picture drew a post. Each now tells these what it knows of the floor, from its own data (the editor's cells, the picture's
   patches), as q:
     floor(x, y)   this storey's floor is there (not a stairwell's hole in it)
     slot(x, y)    a stairwell's slot cut back into this storey (the stairs up from it)
     hole(x, y)    a stairwell's hole in this storey's floor (the stairs from below come up through it)
     stands(axis, x, y)  a wall can stand on the open edge behind tile (x, y): it doesn't look out over the floor below, or a door or his
                   Show wall holds it up
     none(axis, line, t)  his No wall on that edge, or a portal's opening (the entrance, a theatre, a tunnel)
   standing(m, q): how many of its tiles, from the start, stand on floor. A run that went off the floor drew its far post and lintel out
   in the air (28 Nov scan, renderer 1), so it's drawn only that far, its far post on the last floor tile; its stored length stays. */
function standing(m, q) {
    let k = 0; while (k < m.n && q.floor(m.alongY ? m.x : m.x + k, m.alongY ? m.y + k : m.y)) k++;
    return Math.max(1, k);
}
function wallBehind(m, q) {
    const ay = !!m.alongY, bx = ay ? m.x : m.x - 1, by = ay ? m.y - 1 : m.y, axis = ay ? "x" : "y", line = ay ? m.y : m.x, t = ay ? m.x : m.y;
    const onSlot = !!q.slot(m.x, m.y);
    if (!onSlot && !q.floor(m.x, m.y)) return false;                       // not on this storey's floor at all
    if (q.floor(bx, by) || q.slot(bx, by) || q.hole(bx, by)) return false; // the floor, or a stairwell, carries on behind it
    if (q.none(axis, line, t)) return false;
    return onSlot || !!q.stands(axis, m.x, m.y);                          // a stairwell's slot is walled all round
}
/* a portal's opening (the entrance, a theatre, a tunnel: 8 tiles of wall each), as render/hw3.js fromMap takes them */
function portalAt(map, id, axis, line, t) {
    const ok = q => !!q && (q.axis === "x" || q.axis === "y") && Number.isFinite(q.line) && Number.isFinite(q.at);
    const list = [map && map.entrance, ...(map && Array.isArray(map.theatres) ? map.theatres.filter(ok) : []), ...(map && Array.isArray(map.tunnels) ? map.tunnels.filter(ok) : [])];
    return list.some(q => !!q && q.level === id && q.axis === axis && q.line === line && t >= q.at && t < q.at + 8);
}
/* where along its run, in tiles, each of an archway's uprights stands (avoiding them is the editor's walking): a joined end's pillar
   may run to the tile's edge */
function posts(n, wallA, joinedA, joinedB) {
    return { a: wallA ? [0, S.pil / 16] : joinedA ? [0, 1] : [S.p0 / 16, S.p1 / 16], b: joinedB ? [n - 1, n] : [n - 1 + S.p0 / 16, n - 1 + S.p1 / 16] };
}
const api = { group, groups, joins, crossings, posts, standing, wallBehind, portalAt, HEIGHT, S };
if (typeof module !== "undefined" && module.exports) module.exports = api;
if (typeof window !== "undefined") window.Archway = api;
})();
