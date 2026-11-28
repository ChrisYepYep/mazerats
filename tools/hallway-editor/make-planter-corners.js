/* The planters' corners (28 Nov 2026, his: "I need corner sprites for planters, and the ability to draw that easily too").
   The client never drew a planter turning a corner, so where a run along x meets a run along y the corner tile is made from its own middle
   piece (hw_ero2, or the variant's from make-planters.js) and that piece mirrored, mitred like a picture frame down the tile's middle column:
   that's where the two front faces meet, and at the same height, so the planks' bands carry on round it, and the plants on top run on too.
     front: the corner nearest you (one run comes from the left, one from the right): the piece on the left, the mirror on the right;
     back:  the corner furthest away (the runs go off down-left and down-right): the mirror on the left, the piece on the right.
   The left and right corners need no new art: the run behind stops a tile short with no end cap (a prop's "ends"), and the run in front
   makes the corner with its own end. editor.js joinPlanters lays them out; furni-parts.js has the pieces.
   Written beside the client's pieces as hwc_<material>_front / _back, with their registration points in art/regs.json.
   Run again if the planters change (after make-planters.js): node tools/hallway-editor/make-planter-corners.js */
"use strict";
const fs = require("fs"), path = require("path");
const { readPng } = require("../png-decode.js"), { encodePng } = require("../png-encode.js");
const DIR = path.join(__dirname, "art/hall/hh_room_hallway"), REGS = path.join(__dirname, "art/regs.json");
const regs = JSON.parse(fs.readFileSync(REGS, "utf8"));
/* each material's middle piece (the one a run of three has in its middle) */
const MATERIALS = { ero: "hw_ero2_a_0_0_0", stone: "hwv_stone2_a_0_0_0", walnut: "hwv_walnut2_a_0_0_0", evergreen: "hwv_evergreen2_a_0_0_0", flower: "hwv_flower2_a_0_0_0" };
for (const [mat, src] of Object.entries(MATERIALS)) {
    const im = readPng(path.join(DIR, src + ".png")), reg = regs.hall[src];
    /* hw.js furni: a piece's left edge is the tile's left corner less reg[0], or mirrored, its right edge is 32 + reg[0] past it; the tile's middle is 16 in */
    const plainX = -reg[0], mirrorX = 32 + reg[0] - im.w, top = -reg[1], MID = 16;
    const at = (i, j) => { const q = (j * im.w + i) * 4; return im.rgba[q + 3] >= 128 ? [im.rgba[q], im.rgba[q + 1], im.rgba[q + 2]] : null; };
    for (const side of ["front", "back"]) {
        const x0 = Math.min(plainX, mirrorX), x1 = Math.max(plainX, mirrorX) + im.w, W = x1 - x0, H = im.h, d = Buffer.alloc(W * H * 4);
        for (let j = 0; j < H; j++) for (let X = x0; X < x1; X++) {
            const left = X < MID, plain = side === "front" ? left : !left;
            const c = plain ? (X - plainX >= 0 && X - plainX < im.w ? at(X - plainX, j) : null) : (X - mirrorX >= 0 && X - mirrorX < im.w ? at(im.w - 1 - (X - mirrorX), j) : null);
            if (!c) continue;
            /* the front corner is drawn after the runs behind it, but its plants hang where theirs lie over it: leave them the pixels the run
               along x (a tile up-left: -16, -8) and the run along y (a tile up-right: +16, -8) draw, as when the corner was their own end */
            if (side === "front") { const xs = X + 16 - plainX, ys = X - 16 - mirrorX, jj = j + 8; if ((xs >= 0 && xs < im.w && jj < H && at(xs, jj)) || (ys >= 0 && ys < im.w && jj < H && at(im.w - 1 - ys, jj))) continue; }
            const q = (j * W + X - x0) * 4; d[q] = c[0]; d[q + 1] = c[1]; d[q + 2] = c[2]; d[q + 3] = 255;
        }
        const name = `hwc_${mat}_${side}`;
        fs.writeFileSync(path.join(DIR, name + ".png"), encodePng(W, H, d));
        regs.hall[name] = [-x0, -top];
    }
}
fs.writeFileSync(REGS, JSON.stringify(regs));
console.log("corners:", Object.keys(MATERIALS).join(", "));
