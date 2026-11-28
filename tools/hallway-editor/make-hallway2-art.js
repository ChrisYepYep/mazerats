/* Hallway II's sprites (28 Nov 2026, his): the pillar, the ball post and the Events Gallery's lobby sofa and armchair in the colours of the
   client's second Hallway, as new files beside the originals in art/hall/hh_room_hallway, named "h2_" + the original's name. Each is the
   original pixel for pixel with only its colours changed, so it keeps the original's registration point (render/hw.js and the editor look
   it up by the original's name).
   - The pillar and the ball post are the Hallway's own pieces, so they go through render/hw3.js's H2_TABLES exactly: the colours the
     client draws them in, read off his screenshots of Hallway II.
   - The lobby sofa and armchair are the gallery's own (the Game Hall's, recoloured by make-gallery-art.js): each of their tones takes the
     palette-2 colour of the Hallway sofa's part with the same job, cushion for cushion and frame for frame.
   It never overwrites a file that's there already (pass --force to remake its own h2_ files).
   Run: node tools/hallway-editor/make-hallway2-art.js */
"use strict";
const fs = require("fs"), path = require("path");
const { readPng } = require("../png-decode.js"), { encodePng } = require("../png-encode.js");
const { H2_TABLES } = require("./render/hw3.js");
const DIR = path.join(__dirname, "art", "hall", "hh_room_hallway"), FORCE = process.argv.includes("--force");
const hexOf = (d, i) => ((d[i] << 16) | (d[i + 1] << 8) | d[i + 2]).toString(16).padStart(6, "0");
const T = H2_TABLES;
/* the lobby pieces' tones, each to the part of the Hallway's sofa (palette 1) that does the same job, then to that part's palette-2 colour */
const GH_ROLE = {
    "000000": "000000",
    "efe3c6": "d34013",      // the cushions' lit top
    "d6c39c": "9d2400",      // the cushions
    "a68f68": "730000",      // the cushions in shade
    "7a5232": "c36233",      // the frame's lit wood
    "5a3a22": "a0491e",      // the frame
    "40261a": "7e250a"       // the frame in shade, its end panels
};
const GH_TABLE = {}; for (const k in GH_ROLE) GH_TABLE[k] = T.seat[GH_ROLE[k]];
const JOBS = [
    ["pillar1_a_0_0_0", { ...T.wall, ...T.wood }],
    ["pillar0_a_0_0_0", { ...T.wall, ...T.wood }],
    ["gh_sofaa_a_0_4_0", GH_TABLE], ["gh_sofab_a_0_4_0", GH_TABLE], ["gh_sofac_a_0_4_0", GH_TABLE], ["gh_chair_a_0_4_0", GH_TABLE]
];
for (const [name, table] of JOBS) {
    const im = readPng(path.join(DIR, name + ".png")), out = Buffer.from(im.rgba), missing = new Set();
    for (let i = 0; i < out.length; i += 4) {
        if (out[i + 3] < 128) continue;
        const to = table[hexOf(out, i)]; if (!to) { missing.add(hexOf(out, i)); continue; }
        out[i] = parseInt(to.slice(0, 2), 16); out[i + 1] = parseInt(to.slice(2, 4), 16); out[i + 2] = parseInt(to.slice(4, 6), 16);
    }
    if (missing.size) throw new Error(name + ": no Hallway II colour for " + [...missing].join(", "));
    const file = path.join(DIR, "h2_" + name + ".png");
    if (fs.existsSync(file) && !FORCE) { console.log("kept   " + path.basename(file) + " (there already)"); continue; }
    fs.writeFileSync(file, encodePng(im.w, im.h, out)); console.log("made   " + path.basename(file));
}
