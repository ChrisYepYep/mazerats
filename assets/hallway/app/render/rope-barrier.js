/* The rope barrier: two poles, a hanging rope with a clasp at each end, and a wooden card in the middle (or not: p.noCard).
   A placed piece is { k: "rope", x, y, len, rot, noCard? }. It stands on a row of tiles and avatars can't cross them, like any furniture.
   Shared by the drawing (render/hw3.js) and the editor (placing ghost, cutting the Habbo), so the two can't disagree.
   Colours are the globe lamp's own (art/lamps/globe-lamp.png), its foot rounded; h is a step between its l and W, for the clasp. */
(function () {
"use strict";
const rgb = h => [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
const paint = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, rgb(v)]));
const G = paint({ K: "000000", W: "eed09c", h: "c49660", l: "ab7a44", d: "6e4524", s: "54321a", L: "8c5c30", M: "ab7a44", N: "eed09c", O: "6e4524", P: "3a2110" });
/* The rope's colours (27 Nov 2026, his: "Colour options for rope too"): a set list, each one's four shades picked by hand rather than
   worked out, as the red's were. lit: the top's light; lit2: its twist; mid: the body; line: the dark side of a hanging end. */
const ROPES = {
    red: { name: "Red", c: paint({ lit: "a8322e", lit2: "8a1f22", mid: "641015", line: "220406" }) },
    navy: { name: "Navy", c: paint({ lit: "4a64a8", lit2: "34498a", mid: "1f2e5e", line: "0a0f22" }) },
    green: { name: "Bottle green", c: paint({ lit: "3e8a5e", lit2: "2c6b47", mid: "1a4a30", line: "081a10" }) },
    plum: { name: "Plum", c: paint({ lit: "8a3e82", lit2: "6b2c66", mid: "4a1c46", line: "1a0818" }) },
    gold: { name: "Gold", c: paint({ lit: "f0c878", lit2: "d4a24e", mid: "a8742c", line: "3a2410" }) },
    black: { name: "Black", c: paint({ lit: "5a5a62", lit2: "3e3e46", mid: "222228", line: "08080a" }) },
    cream: { name: "Cream", c: paint({ lit: "fff4dc", lit2: "e8d8b4", mid: "c8b48c", line: "4a3a22" }) }
};
const RED = ROPES.red.c;
const ropeOf = p => (ROPES[p.colour] || ROPES.red).c;
/* outline and strings black (16 Nov 2026, his drawing) */
const CARD = paint({ K: "000000", top: "b08248", face: "8e6030", ink: "2e1a0c", str: "000000" });
const SHAFT = ".....KsLsK.....", GLINT = ".....KsMsK.....", HOT = ".....KsNsK.....";
const POLE = [
    "......KKK......",
    ".....KNMLK.....",
    "....KNNMLOK....",
    "....KMMLLOK....",
    "....KLLLOPK....",
    ".....KLOPK.....",
    "....KNMLOPK....",
    ".....KKKKK.....",
    HOT, GLINT, GLINT, SHAFT, SHAFT, SHAFT, SHAFT, SHAFT, SHAFT, SHAFT, SHAFT, SHAFT, SHAFT, GLINT, HOT, GLINT, SHAFT, SHAFT,
    "...KKMsLsMKK...",
    /* the foot's highlights as he redrew them (16 Nov 2026) */
    ".KKNMMsLsMMLKK.",
    "KNNMMNsLsMMMLLK",
    "KNMMMMNMMMMMMLK",
    "KONNMMMMMMMMLPK",
    ".KOONNNMMMLPPK.",
    "..KKOOOOPPPKK..",
    "....KKKKKKK...."
];
const FOOT = POLE.length - 5;      // the stamp's row that stands on the floor: the middle of the disc's top
const ATTACH = FOOT - 6;           // rows up from the floor where the rope clips on: the ring under the ball
const IN = .36;                    // how far in from the run's ends the poles stand, in tiles
const END = 7;                     // columns from a pole's centre that its clasp takes
const CARD_W = 17, CARD_H = 10, CARD_DROP = 3;
const MIN_FOR_CARD = 3;
/* His clasps (16 Nov 2026, rope-barrier-card-along-x.png made over): the pixels his drawing has that the clasp() below doesn't, as
   [columns from the pole, rows from its foot, colour or null to rub out], the far pole's and the near one's, worked out on a 4-tile
   barrier along x and laid over the drawn clasp, so they follow it on other lengths. Along y they're mirrored, as the whole barrier is. */
const CLASP_FIX = { far: [[2,-25,"3a2110"],[1,-24,"3a2110"],[3,-24,"000000"],[1,-23,"6e4524"],[2,-23,"3a2110"],[3,-23,"c49660"],[4,-23,"c49660"],[2,-22,"c49660"],[3,-22,"6e4524"],[4,-22,"eed09c"],[6,-22,"000000"],[3,-21,"c49660"],[6,-21,"eed09c"],[7,-21,"000000"],[5,-20,"ab7a44"],[6,-20,"ab7a44"],[7,-20,"eed09c"],[8,-20,"000000"],[5,-19,"6e4524"],[5,-18,"6e4524"],[6,-18,"6e4524"],[7,-18,"000000"],[5,-17,"000000"],[6,-17,"000000"],[7,-17,"641015"],[8,-17,"a8322e"],[5,-16,null],[6,-16,"000000"],[7,-16,"641015"],[8,-16,"641015"],[5,-15,null],[6,-15,null]], near: [[-4,-26,"000000"],[-5,-26,"000000"],[-4,-25,"c49660"],[-5,-25,"eed09c"],[-3,-24,"000000"],[-4,-24,"ab7a44"],[-5,-24,"ab7a44"],[-6,-24,"000000"],[-7,-24,"8a1f22"],[-5,-23,"000000"],[-6,-23,"641015"],[-7,-23,"641015"],[-3,-22,"6e4524"],[-4,-22,"6e4524"],[-6,-22,"000000"],[-5,-21,null],[-6,-21,null],[-7,-21,null]] };            // on 2 tiles the clasps and the card leave no rope to see

/* Where the poles stand along the run, in tiles from its start. A barrier: two, IN from each end. A railing (k "roperail", 27 Nov 2026,
   his: "drawing it draws repeated rope barriers naturally connected with 1 pole between each piece of rope"): the same two end poles, and
   one shared pole between each length of rope, the lengths as near 2 tiles as the run allows (his pick). */
const RAIL_SPAN = 2, RAIL_END = 6;
function polesAlong(n, rail) {
    if (!rail) return [IN, n - IN];
    const run = n - 2 * IN, spans = Math.max(1, Math.round(run / RAIL_SPAN)), out = [];
    for (let i = 0; i <= spans; i++) out.push(IN + run * i / spans);
    return out;
}
/* How it stands (27 Nov 2026, his: "an option to have it open permanently", both ways): p.open "hanging", unhooked and hanging from its
   near pole, or "poles", the rope taken away. Either way avatars walk between the poles. */
const OPEN = { hanging: "Open: unhooked, hanging", poles: "Open: poles only" };

/* at(fx, fy) gives the screen spot on the floor there. Returns { list: [X, Y, colour, tile of the run], feet: [[X, Y, tile]] }, far pole first, in painting order.
   p.part draws only some of it: "poles", "rope" (the strung rope, clasps and card), "hanging" (the unhooked rope alone). */
function pixels(p, at) {
    const n = Math.max(2, p.len || 3), along = !!p.rot, spot = d => along ? at(p.x + .5, p.y + d) : at(p.x + d, p.y + .5), rail = p.k === "roperail" || !!p.rail;
    const ROPE = ropeOf(p), recol = { [RED.lit.join()]: ROPE.lit, [RED.lit2.join()]: ROPE.lit2, [RED.mid.join()]: ROPE.mid };
    const ds = polesAlong(n, rail), F = ds.map(spot), T = ds.map(d => Math.max(0, Math.min(n - 1, Math.floor(d)))), last = F.length - 1;
    const list = [], put = (x, y, c, t) => list.push([x, y, c, t]);
    const part = p.part || (p.open === "poles" ? "poles" : p.open === "hanging" && !rail ? "open" : null);
    const poles = part !== "rope" && part !== "hanging", cords = !part || part === "rope", hang = part === "hanging" || part === "open";
    const pole = (f, t) => { if (poles) POLE.forEach((row, r) => { for (let i = 0; i < 15; i++) if (row[i] !== ".") put(f[0] + i - 7, f[1] + r - FOOT, G[row[i]], t); }); };
    const fix = new Map();
    /* the railing (27 Nov 2026, his: stray pixels and oddities at its rope and clasps): his clasp touch-ups (CLASP_FIX) were worked out on a
       barrier's long, shallow swag, and on the railing's short, steeper lengths they landed beside the rope; it draws the clasps alone, and
       a little shorter, so each length keeps more rope than metal */
    const endW = rail ? RAIL_END : END;
    pole(F[0], T[0]);
    for (let s = 0; s < last; s++) {
        const a = F[s], b = F[s + 1], tA = T[s], tB = T[s + 1], dA = ds[s], span = (n - 2 * IN) / last;
        const dir = b[0] > a[0] ? 1 : -1, wide = Math.abs(b[0] - a[0]), sag = Math.min(11, 3 + (span + 2 * IN) * 1.3);
        const yAt = X => { const t = Math.abs(X - a[0]) / wide; return a[1] + (b[1] - a[1]) * t - ATTACH + sag * 4 * t * (1 - t); };
        /* unclipped: it hangs from the near pole */
        if (hang && s === last - 1) for (let k = 0; k < 16; k++) { put(b[0] + 3, b[1] - ATTACH + k, k < 2 ? G.l : k % 4 < 2 ? ROPE.lit : ROPE.mid, tB); put(b[0] + 4, b[1] - ATTACH + k, ROPE.line, tB); }
        let prev = null;
        if (cords) for (let k = endW; k <= wide - endW; k++) {
            const X = a[0] + dir * k, y = Math.round(yAt(X)), from = prev === null ? y : Math.min(y, prev), to = prev === null ? y : Math.max(y, prev);
            const t = Math.max(0, Math.min(n - 1, Math.floor(dA + (k / wide) * span)));
            /* outlined in black above and below (16 Nov 2026, his drawing) */
            put(X, from - 2, G.K, t);
            put(X, from - 1, ((k + Math.floor(k / 2)) % 4) < 2 ? ROPE.lit : ROPE.lit2, t);
            for (let q = from; q <= to; q++) put(X, q, ROPE.mid, t);
            put(X, to + 1, G.K, t);
            prev = y;
        }
        /* A clasp: a ring on the pole, a thin hook, and a short sleeve the rope goes into. The far pole's is painted over its shaft; the near pole is painted after its own, so that hook goes round the back. */
        const clasp = (from, sign, t) => {
            const R = [from[0] + sign * 3, from[1] - ATTACH], Qx = from[0] + sign * endW, Q = [Qx, Math.round(yAt(Qx))];
            const L = Math.hypot(Q[0] - R[0], Q[1] - R[1]) || 1, ux = (Q[0] - R[0]) / L, uy = (Q[1] - R[1]) / L;
            /* flat: cut square at the rope end instead of rounded, so the sleeve stops where the rope starts */
            const seg = (s0, s1, r, shade, flat) => {
                const x0 = Math.floor(R[0] + ux * s0), x1 = Math.floor(R[0] + ux * s1), y0 = Math.floor(R[1] + uy * s0), y1 = Math.floor(R[1] + uy * s1);
                for (let y = Math.min(y0, y1) - 4; y <= Math.max(y0, y1) + 4; y++) for (let x = Math.min(x0, x1) - 4; x <= Math.max(x0, x1) + 4; x++) {
                    const dx = x - R[0], dy = y - R[1], raw = dx * ux + dy * uy, s = Math.max(s0, Math.min(s1, raw)), nx = dx - ux * s, ny = dy - uy * s, d = Math.hypot(nx, ny);
                    if (flat && raw > s1 + .5) continue;
                    if (d <= r + .5) put(x, y, flat && raw > s1 - .4 ? G.K : shade(d, ny, r), t);
                }
            };
            /* the sleeve: 3px of metal round the rope's end (his: 4.5 then 3 read too long), rounded at the hook, cut square where the rope goes in */
            const sleeveAt = Math.max(0, L - 3);
            seg(0, sleeveAt, 1.2, (d, ny) => d > .85 ? G.K : ny < 0 ? G.h : G.l);
            seg(sleeveAt, L, 2, (d, ny, r) => d > r - .5 ? G.K : ny < -.4 ? G.W : ny < .4 ? G.l : G.d, true);
            for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) { const d = Math.hypot(x, y); if (d <= 2.4) put(R[0] + x, R[1] + y, d > 1.4 ? G.K : y < 0 ? G.W : G.l, t); }
            for (let s = 0; s <= L - 2; s += .4) put(Math.round(R[0] + ux * s), Math.round(R[1] + uy * s), s > 1 && s < L - 3 ? G.h : G.l, t);
        };
        if (cords) { clasp(a, dir, tA); clasp(b, -dir, tB); }
        if (cords && !rail && !p.noCard && n >= MIN_FOR_CARD) {
            /* it hangs flat in the rope's plane, so it slants with it. Two plain ruled lines: two rows apart they'd lock into a checker on the slant. */
            const t = Math.floor(n / 2), slope = (b[1] - a[1]) / (b[0] - a[0]), midX = Math.round((a[0] + b[0]) / 2), left = midX - Math.floor(CARD_W / 2), cy = Math.round(yAt(midX)) + 1;
            const yOf = u => cy + Math.round((u - Math.floor(CARD_W / 2)) * slope);
            for (const u of [3, CARD_W - 4]) { const from = Math.round(yAt(left + u)) + 2, to = yOf(u) + CARD_DROP; for (let y = from; y < to; y++) put(left + u, y, CARD.str, t); }
            for (let u = 0; u < CARD_W; u++) for (let r = 0; r < CARD_H; r++) {
                const sideEdge = u === 0 || u === CARD_W - 1, endEdge = r === 0 || r === CARD_H - 1;
                if (sideEdge && endEdge) continue;
                put(left + u, yOf(u) + CARD_DROP + r, sideEdge || endEdge ? CARD.K : r === 1 ? CARD.top : CARD.face, t);
            }
            for (const r of [3, 6]) for (let u = 2; u <= 14; u++) put(left + u, yOf(u) + CARD_DROP + r, CARD.ink, t);
        }
        pole(b, tB);
        /* his clasp touch-ups, at both ends of every length of rope; the rope's own pixels in them in the chosen colour */
        if (cords && !rail) for (const [Fp, set, t] of [[a, CLASP_FIX.far, tA], [b, CLASP_FIX.near, tB]]) for (const [dx, dy, c] of set) {
            const col = c === null ? null : rgb(c);
            fix.set((Fp[0] + (along ? -dx : dx)) + "," + (Fp[1] + dy), col === null ? null : [recol[col.join()] || col, t]);
        }
    }
    if (fix.size) {
        for (let i = list.length - 1; i >= 0; i--) if (fix.has(list[i][0] + "," + list[i][1])) list.splice(i, 1);
        for (const [k, v] of fix) if (v) { const [x, y] = k.split(",").map(Number); list.push([x, y, v[0], v[1]]); }
    }
    return { list, feet: F.map((f, i) => [f[0], f[1], T[i]]) };
}
/* which tiles of the run a pole stands on: an open barrier stops nobody between them */
function poleTiles(p) { const n = Math.max(2, p.len || 3); return [...new Set(polesAlong(n, p.k === "roperail" || !!p.rail).map(d => Math.max(0, Math.min(n - 1, Math.floor(d)))))]; }
const ROPE_COLOURS = Object.fromEntries(Object.entries(ROPES).map(([k, v]) => [k, v.name]));
const api = { pixels, MIN_FOR_CARD, poleTiles, OPEN, ROPE_COLOURS };
if (typeof module !== "undefined" && module.exports) module.exports = api;
if (typeof window !== "undefined") window.RopeBarrier = api;
})();
