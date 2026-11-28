/* The scribble (28 Nov 2026, his): words written on the wall in chalk, pen or pencil. The map draws each one from its own words
   (render/hw3.js scrawlPixels); this only makes the editor's stand-in, "Frank woz ere" in chalk, both ways round, through the same
   drawing code, and its entry in wall-items.js (the "scrawl" group). make-ideas-art.js and make-wall-items.js keep what this writes.
   Run again if the stand-in should change: node tools/hallway-editor/make-scrawl-art.js */
"use strict";
const fs = require("fs"), path = require("path");
const { encodePng } = require("../png-encode.js");
const { scrawlPixels } = require("./render/hw3.js");
const OUT = path.join(__dirname, "art", "wall"), LIST = path.join(__dirname, "wall-items.js");

const box = {};
for (const axis of ["x", "y"]) {
    const s = scrawlPixels({ text: "Frank woz ere", pen: "chalk", axis });
    const x0 = Math.min(...s.pts.map(p => p[0])) - 1, y0 = Math.min(...s.pts.map(p => p[1])) - 1, x1 = Math.max(...s.pts.map(p => p[0])) + 1, y1 = Math.max(...s.pts.map(p => p[1])) + 1;
    const w = x1 - x0 + 1, h = y1 - y0 + 1, d = Buffer.alloc(w * h * 4);
    /* solid pixels: the editor's stand-in only (a part-clear pixel in a wall piece's art would be read as a tint by the renderer) */
    for (const [dx, dy] of s.pts) { const q = ((dy - y0) * w + dx - x0) * 4; d[q] = s.c[0]; d[q + 1] = s.c[1]; d[q + 2] = s.c[2]; d[q + 3] = 255; }
    const f = "i_scrawl_" + axis + ".png"; fs.writeFileSync(path.join(OUT, f), encodePng(w, h, d));
    box[axis] = { w, h, layers: [{ f, x: x0, y: y0, flip: 0 }] };
}
const item = { id: "i_scrawl", name: "Scribble (your words)", kind: "scrawl", tell: true, h: 64, x: box.x, y: box.y };

delete require.cache[require.resolve(LIST)];
const src = fs.readFileSync(LIST, "utf8"), was = require(LIST), list = [...was.filter(i => i.id !== item.id), item];
const head = (src.match(/^\/\*[^\n]*\*\//) || ["/* made by make-wall-items.js, make-ideas-art.js and make-gallery-art.js */"])[0];
fs.writeFileSync(LIST, `${head}\n(function () { const L = ${JSON.stringify(list)}, F = ${JSON.stringify(was.floor || {})}; if (typeof module !== "undefined") { module.exports = L; L.floor = F; } else { window.WALL_ITEMS = L; window.FLOOR_PIECES = F; } })();\n`);
console.log("scribble stand-in", box.x.w + "x" + box.x.h, "and", box.y.w + "x" + box.y.h);
