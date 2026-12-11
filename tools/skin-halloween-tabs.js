/* The Halloween skin's console tabs, in costume (css/skin-halloween.css).

   The site's own yellow tabs (assets/img/console) with the icon redrawn:
   Profile a gravestone in slime, Contact a green-skinned witch, Source a
   zombie pair, and an eye looking back through Privacy's glass. Drawn in the
   icons' own idiom: the same dark outline, flat fills, and a one-pixel
   shadow in the tab's own darker tone. Yellow under every palette since
   11 Dec 2026 (the owner's: the console is never recoloured); until then
   this was Witching Hour's art, muted, with its frame to match.

   usage: node tools/skin-halloween-tabs.js
     writes assets/img/skin-halloween/console/classic/: the eight tabs */
const fs = require("fs");
const path = require("path");
const { decodePng, encodePng } = require("./theme-png.js");

const ROOT = path.resolve(__dirname, "..");
const SRC = "assets/img/console";
const OUT = path.join(ROOT, "assets/img/skin-halloween/console/classic");
const X0 = 12, Y0 = 8;                  // the icon area, 26x20, in every tab

const PAL = {
    b: [51, 0, 0],
    g: [150, 214, 84], G: [92, 160, 48], l: [200, 246, 140],
    p: [96, 52, 140], P: [62, 30, 96], q: [140, 92, 190],
    o: [244, 140, 28],
    w: [214, 210, 222], W: [150, 144, 166],
    e: [252, 252, 252], r: [90, 200, 40], x: [20, 0, 0], R: [222, 52, 52],
    z: [168, 196, 140], Z: [112, 146, 96]
};
// '.' leaves the tab's own pixel; 'a' is the tab's fill; 's' its shadow tone.
const ICONS = {
    profile: [
        "..........................",
        "..........................",
        "aaaaaaabbbbbbaaaaaaaaaaaaa",
        "aaaaabbwwwwwwbbaaaaaaaaaaa",
        "aaaabwwwwbbwwwWbaaaaaaaaaa",
        "aaaabwwwbbbbwwWbsaaaaaaaaa",
        "aaaabwwwwbbwwwWbsaaaaaaaaa",
        "aaaabwwwwbbwwwWbsaaaaaaaaa",
        "aaaabwwwwbbwwwWbsaaaaaaaaa",
        "aaaabwwwwbbwwwWbsaaaaaaaaa",
        "aaaabwwwwwwwwWWbsaaaaaaaaa",
        "aaablgggGgggggGgbsaaaaaaaa",
        "aaabbbbbbbbbbbbbbsaaaaaaaa",
        "aaaassssssssssssssaaaaaaaa"],
    contact: [
        "aaaaaaaaaaaaaaabbaaaaaaaaa",
        "aaaaaaaaaaaaabbqbaaaaaaaaa",
        "aaaaaaaaaaabbqpPbaaaaaaaaa",
        "aaaaaaaaabbqppPbsaaaaaaaaa",
        "aaaaaaaabqpppPPbsaaaaaaaaa",
        "aaaaaaabooooooobsaaaaaaaaa",
        "aaabbbbbqpppppPbbbbbaaaaaa",
        "aabqqqqpppppppppppPPbaaaaa",
        "aaabbbbbbggggggbbbbbbsaaaa",
        "aaaaabbglgggggGGbbsaaaaaaa",
        "aaaaabbggbgggbgGbbsaaaaaaa",
        "aaaaaabgggggGggGbsaaaaaaaa",
        "aaaaaabggggggGggbsaaaaaaaa",
        "aaaaaaabgbbbggGbsaaaaaaaaa",
        "aaaaaaaabgggggbsaaaaaaaaaa",
        "aaaaaaaaabbbbbsaaaaaaaaaaa"],
    privacy: [
        "..........................",
        "..........................",
        "..........................",
        "..........................",
        "..........eeee............",
        "..........errre...........",
        "..........erxre...........",
        "..........errre...........",
        "..........eeee............"]
};

const read = (name, state) => decodePng(fs.readFileSync(path.join(ROOT, SRC, `cnsl-tab-site-${name}-${state}.png`)));
const pix = (p, x, y) => { const k = (y * p.width + x) * 4; return [p.data[k], p.data[k + 1], p.data[k + 2]]; };
const setPix = (p, x, y, rgb) => { const k = (y * p.width + x) * 4; p.data[k] = rgb[0]; p.data[k + 1] = rgb[1]; p.data[k + 2] = rgb[2]; p.data[k + 3] = 255; };

// Where the source pair's skin is, read off the classic art once: the source pair's faces.
const classicPeople = read("people", "inactive");
const SKIN = [], SKIN_SHADE = [];
for (let y = 0; y < classicPeople.height; y++) for (let x = 0; x < classicPeople.width; x++) {
    const c = pix(classicPeople, x, y).join(",");
    if (c === "255,198,123") SKIN.push([x, y]); else if (c === "214,156,74") SKIN_SHADE.push([x, y]);
}

fs.mkdirSync(OUT, { recursive: true });
// The tabs' own shadow tone: the contact tab's, under the face.
const shadow = pix(read("contact", "inactive"), X0 + 18, Y0 + 9);
let n = 0;
for (const name of ["profile", "contact", "people", "privacy"]) {
    for (const state of ["inactive", "active"]) {
        const p = read(name, state);
        const fill = pix(p, X0 + 25, Y0 + 19);
        const grid = ICONS[name];
        if (grid) grid.forEach((row, y) => [...row].forEach((c, x) => {
            if (c === ".") return;
            setPix(p, X0 + x, Y0 + y, c === "a" ? fill : c === "s" ? shadow : PAL[c]);
        }));
        if (name === "people") {
            SKIN.forEach(([x, y]) => setPix(p, x, y, PAL.z));
            SKIN_SHADE.forEach(([x, y]) => setPix(p, x, y, PAL.Z));
            setPix(p, X0 + 11, Y0 + 7, PAL.R);      // one red eye
        }
        fs.writeFileSync(path.join(OUT, `cnsl-tab-site-${name}-${state}.png`), encodePng(p.width, p.height, Buffer.from(p.data)));
        n++;
    }
}
console.log("wrote", n, "files");
