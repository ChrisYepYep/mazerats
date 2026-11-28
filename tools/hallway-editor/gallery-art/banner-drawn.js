/* THE EVENTS BANNER, AS HE DREW IT (27 Nov 2026). His redraw of the plum
   banner on an x wall (banner-x.png, beside this file: a new pole with
   two black-outlined ball finials, loops round it, a longer cloth) is the
   one master; every other colour, and every banner on a y wall, is made
   from it here, so they are exact like for like with his.

   - Colour: the cloth's ramp (velOf's) and the lettering swap to the
     banner's own; his pole, finials, gold trim and outline stay as drawn.
     Light cloths (cream, gold) get dark lettering, as before. His one new
     shade (54,23,52, the loops' shadow) is 49% of the way from the cloth
     to near-black, as velOf makes its shades.
   - The y wall: the same cloth slanted up to the right instead of down,
     a step every two columns as X.wall does it (his pixels pair (even,
     odd) columns), so the lettering still reads. The two finials are
     balls, so they are moved whole, not slanted: on a y wall the LEFT end
     is the near one, so it gets his near (right) ball with its full
     outline, and the right end his far (left) ball, its open side, where
     the pole leaves it, turned to face the pole's new way. */
"use strict";
const X = require("./px.js");

const key = (c) => c[0] + "," + c[1] + "," + c[2];
// His plum palette, by role.
const PLUM = { vel0: [129, 87, 120], vel1: [107, 58, 101], vel2: [94, 42, 90], vel3: [77, 35, 74], vel5: [42, 20, 39], loopShade: [54, 23, 52] };
const GOLD0 = [255, 246, 216], GOLD1 = [251, 227, 162];
const BLACK = [0, 0, 0];

/* The banner's palette for a cloth colour: vel as velOf makes it (the same values the old banners stored), and its lettering. */
function paletteFor(vel) {
    const v = vel.map((c) => c.map((x) => Math.trunc(x)));
    const light = (v[2][0] * 0.3 + v[2][1] * 0.59 + v[2][2] * 0.11) > 120;
    const shade = v[2].map((x, i) => Math.round(x + ([10, 6, 8][i] - x) * 0.49));
    const map = new Map([
        [key(PLUM.vel0), v[0]], [key(PLUM.vel1), v[1]], [key(PLUM.vel2), v[2]], [key(PLUM.vel3), v[3]],
        [key(PLUM.loopShade), shade],
        // the lettering: [INK fill, INK shadow, INK highlight] as banner() had it
        [key(GOLD1), light ? [58, 36, 16] : GOLD1],
        [key(PLUM.vel5), light ? [255, 244, 220] : v[5]],
        [key(GOLD0), light ? [90, 58, 28] : GOLD0]
    ]);
    return map;
}
function recolour(master, vel, isPlum) {
    const out = X.img(master.w, master.h), map = isPlum ? new Map() : paletteFor(vel);
    for (let i = 0; i < master.w * master.h; i++) {
        const p = i * 4; if (!master.d[p + 3]) continue;
        const c = [master.d[p], master.d[p + 1], master.d[p + 2]], to = map.get(key(c)) || c;
        out.d[p] = to[0]; out.d[p + 1] = to[1]; out.d[p + 2] = to[2]; out.d[p + 3] = 255;
    }
    return out;
}

/* ---- the finials: his two balls, found by their black outlines ---- */
const R2 = 3.6 * 3.6;
const inDisc = (dx, dy) => dx * dx + dy * dy <= R2;
function finials(im) {
    const black = (x, y) => { const c = X.get(im, x, y); return c && !c[0] && !c[1] && !c[2]; };
    const seen = new Set(), balls = [];
    for (let y = 0; y < im.h; y++) for (let x = 0; x < im.w; x++) {
        if (!black(x, y) || seen.has(y * im.w + x)) continue;
        const stack = [[x, y]], pts = []; seen.add(y * im.w + x);
        while (stack.length) {
            const [px, py] = stack.pop(); pts.push([px, py]);
            for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
                const nx = px + i, ny = py + j, k = ny * im.w + nx;
                if (black(nx, ny) && !seen.has(k)) { seen.add(k); stack.push([nx, ny]); }
            }
        }
        const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
        balls.push({ cx: (Math.min(...xs) + Math.max(...xs)) / 2, cy: (Math.min(...ys) + Math.max(...ys)) / 2 });
    }
    if (balls.length !== 2) throw new Error("expected two black-outlined finials, found " + balls.length);
    balls.sort((a, b) => a.cx - b.cx);
    return balls;
}
// A ball's pixels, as offsets from its centre.
function ballArt(im, b) {
    const px = [];
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
        if (!inDisc(dx, dy)) continue;
        px.push({ dx, dy, c: X.get(im, b.cx + dx, b.cy + dy), ring: !inDisc(dx + 1, dy) || !inDisc(dx - 1, dy) || !inDisc(dx, dy + 1) || !inDisc(dx, dy - 1) });
    }
    return px;
}

/* ---- the y wall ---- */
function toY(xim, opts = {}) {
    const [far, near] = finials(xim);      // on an x wall the left ball is the far one
    const nearArt = ballArt(xim, near), farArt = ballArt(xim, far);
    const isBall = (x, y) => inDisc(x - far.cx, y - far.cy) || inDisc(x - near.cx, y - near.cy);
    /* His pixels step in two phases: the cloth, its hem, the pole and the loops on (odd, even) column pairs, the lettering on (even,
       odd). Each keeps its own, so every stroke stays a clean two-column step; the lettering goes on last, and a pixel of cloth it
       leaves uncovered takes its own column's cloth from just above or below (the cloth's shades run in vertical stripes). */
    const K = 2 * Math.floor(xim.w / 2) + 2;
    const sCloth = (c) => K - 2 * Math.floor((c + 1) / 2), sInk = (c) => K - 2 * Math.floor(c / 2);
    const INK = new Set([key(GOLD0), key(GOLD1), key(PLUM.vel5)]);
    /* THE NOTCH. Unslanted, his swallowtail's edges climb in two-column steps, and two-column steps slanted the other way make a
       sawtooth. So from just above the fringe down, each column moves on its own (a clean one-column staircase), and the one-pixel
       gap that opens in every other column, up in the plain cloth, takes the cloth just above it. */
    const BODY = new Set([PLUM.vel0, PLUM.vel1, PLUM.vel2, PLUM.vel3].map(key));
    let F0 = Infinity;
    for (let x = 0; x < xim.w; x++) {
        const mid = X.get(xim, x, Math.round(xim.h * 0.55)); if (!mid || !BODY.has(key(mid))) continue;
        let y = Math.round(xim.h * 0.55); while (y < xim.h) { const c = X.get(xim, x, y); if (!c || !(BODY.has(key(c)) || INK.has(key(c)))) break; y++; }
        F0 = Math.min(F0, y - Math.floor((x + 1) / 2));
    }
    F0 -= 2;
    const inNotch = (x, y) => y - Math.floor((x + 1) / 2) >= F0, sNotch = (c) => K - c;
    const o = X.img(xim.w, xim.h + K + 8), ink = [];
    for (let y = 0; y < xim.h; y++) for (let x = 0; x < xim.w; x++) {
        if (isBall(x, y)) continue;
        const c = X.get(xim, x, y); if (!c) continue;
        if (INK.has(key(c))) ink.push([x, y + sInk(x), c]);
        else X.set(o, x, y + (inNotch(x, y) ? sNotch(x) : sCloth(x)), c);
    }
    for (let x = 0; x < xim.w; x++) {
        if (sNotch(x) === sCloth(x)) continue;
        const yTop = F0 + Math.floor((x + 1) / 2) + sNotch(x) - 1;      // the gap: the row above the column's first notch pixel
        if (!X.get(o, x, yTop) && X.get(o, x, yTop - 1) && X.get(o, x, yTop + 1)) X.set(o, x, yTop, X.get(o, x, yTop - 1));
    }
    for (const [x, y, c] of ink) X.set(o, x, y, c);
    /* The hem along the top: his dark-gold shading sits under the RIGHT column of each two-column step, filling the step's corner as
       the line runs down to the right. Running up to the right, the corner is under the left column, so it moves one left there. */
    const firstInk = Math.min(...ink.map(([, y]) => y)), G2 = key([240, 200, 120]), G3 = key([220, 166, 84]), G4 = key([184, 130, 52]);
    for (let y = 1; y < firstInk; y++) for (let x = 1; x < o.w; x++) {
        const c = X.get(o, x, y), up = X.get(o, x, y - 1), left = X.get(o, x - 1, y), below = X.get(o, x, y + 1);
        if (!c || key(c) !== G4 || !up || (key(up) !== G2 && key(up) !== G3) || !left || !BODY.has(key(left)) || !below) continue;
        X.set(o, x - 1, y, c); X.set(o, x, y, below);
    }
    // The cloth pixels the lettering came from, now uncovered in its odd columns: holes with cloth either side of them.
    const ix = ink.map(([x]) => x), iy = ink.map(([, y]) => y), y0 = Math.min(...iy) - 3, y1 = Math.max(...iy) + 3;
    const beside = (x, y, d) => { for (let k = 1; k <= 3; k++) if (X.get(o, x + d * k, y)) return true; return false; };
    for (let x = Math.min(...ix) - 1; x <= Math.max(...ix) + 1; x++) for (let y = y0; y <= y1; y++) {
        if (X.get(o, x, y) || !beside(x, y, -1) || !beside(x, y, 1)) continue;
        let fill = null;
        for (let d = 1; d < 6 && !fill; d++) for (const yy of [y - d, y + d]) { const q = X.get(o, x, yy); if (q && !INK.has(key(q))) { fill = q; break; } }
        if (fill) X.set(o, x, y, fill);
    }
    /* the balls move whole, by the slant at their middle column (a half-pixel either way: opts.nudge) */
    const at = (b, n) => ({ x: b.cx, y: b.cy + K - b.cx + (n || 0) });
    // right end: his far ball, its open (pole) side turned from lower right to lower left; drawn behind the pole
    const R = at(near, opts.nudgeR);
    const farByPos = new Map(farArt.map((p) => [p.dx + "," + p.dy, p]));
    for (const p of farArt) {
        let c = p.c;
        if (p.ring) { const m = farByPos.get(-p.dx + "," + p.dy); c = m && m.c && (m.c[0] || m.c[1] || m.c[2]) ? m.c : BLACK; }
        if (c && !X.get(o, R.x + p.dx, R.y + p.dy)) X.set(o, R.x + p.dx, R.y + p.dy, c);
    }
    // left end: his near ball, whole, in front of everything
    const L = at(far, opts.nudgeL);
    for (const p of nearArt) if (p.c) X.set(o, L.x + p.dx, L.y + p.dy, p.c);
    /* Where the pole meets each ball, the pixels his near ball covered on the x wall are not in the drawing: the gaps take his own
       pixels from round the same ball on the x wall, turned the pole's new way (left for right). Only true gaps, with drawing on two sides. */
    for (const [b, P] of [[far, R], [near, L]]) for (let pass = 0; pass < 2; pass++) for (let dy = -5; dy <= 5; dy++) for (let dx = -5; dx <= 5; dx++) {
        if (inDisc(dx, dy)) continue;
        const x = P.x + dx, y = P.y + dy; if (X.get(o, x, y)) continue;
        const sides = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([i, j]) => X.get(o, x + i, y + j)).length;
        const c = X.get(xim, b.cx - dx, b.cy + dy);
        if (sides >= 2 && c) X.set(o, x, y, c);
    }
    const bb = X.bounds(o);
    return X.crop(o, bb.x0, bb.y0, bb.w, bb.h);
}

/* Where the pole's middle is in a picture: halfway between the two balls' middles (pixel-edge coordinates). */
function poleMid(im) { const [a, b] = finials(im); return { x: (a.cx + b.cx) / 2 + 0.5, y: (a.cy + b.cy) / 2 + 0.5 }; }

module.exports = { recolour, toY, finials, poleMid, paletteFor };
