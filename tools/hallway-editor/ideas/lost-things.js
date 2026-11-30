/* What can go missing in Lost Property (29 Nov 2026, his: "Only Habloon coins and ducks are hidden"): every duck in the Origins client's
   casts, as js/furni-library.js lists them and assets/furni has them (client art only), and the three Habloon coins. Used by
   make-ideas-art.js section 17, which writes art/ideas/lost.json, the pictures in art/ideas/lost/ and netlify/functions/_hallway-lost-things.json.

   - A duck is a class with "duck" in its name, and the Duck Director (ff_c25_durector), a duck in a director's chair. Not ff_tile_duck:
     that's a floor tile with a duck drawn on it.
   - Each is the client's small "s_" sprite, state 0, facing 4 (else 2, 0, 6), its parts put together as the client draws them, blends
     and all. A one-part sprite is the client's own file, copied; the others are put together into s_<class>_lost.png.
   - Two are shown in another state, as their state 0 isn't a duck: the Genie Duck comes out of his lamp (1), and the Holo-Duck's
     projector shows its duck (2).
   - Names: furnidata (_furnidata.json), else the Habbo names list (_habbo-names.json), else the old catalogue (_furni-legacy.json).
     laduck has no name in any of them, so it's given one here (NAMES).
   - big: 19 px or more across, or 20 or more tall. The editor's per-spot "small ducks only" leaves these out. */
"use strict";
const fs = require("fs"), path = require("path");
const R = path.resolve(__dirname, "../../..").replace(/\\/g, "/") + "/";
const L = require("./lib.js");

/* left out by his call (29 Nov 2026): "Rubber Duck Globe, Quackzar the Genie, Holo-Duck and Duck Director". The plain laduck is left out too:
   it's only ever sold in its colours (LADUCK) */
const NOT_DUCKS = new Set(["ff_tile_duck", "duck_globe", "genieduck", "qt_val11_holoduck", "laduck"]), ALSO = [], STATE = {};
const NAMES = {};
/* the laduck in every colour furnidata has (laduck*1 .. *37, his: "all the 'laduck' items, it comes in a variety of colours"): the client
   multiplies each part by its partcolor, so each is the small sprite with its parts tinted. Keyed laduck_c<n>, since a key can't hold a "*" */
/* only the colours that have been released (29 Nov 2026, his: "i can't find a lime pop duck on furni index"): the client's furnidata has 37,
   but 26 were never sold. These are the ones with a Furni Index page (api.furniindex.com/furnidata/laduck*N has a furniIndexUrl) */
const LADUCK_RELEASED = new Set([5, 7, 13, 15, 20, 21, 23, 27, 33, 34, 37]);
const LADUCK = () => { const fd = require(R + "netlify/functions/_furnidata.json").items; return Object.keys(fd).filter(k => /^laduck\*\d+$/.test(k) && LADUCK_RELEASED.has(+k.split("*")[1])).map(k => ({ n: +k.split("*")[1], pc: fd[k].pc || [] })).sort((a, b) => a.n - b.n); };
const COINS = [["CF_1_coin_bronze", "copper"], ["CF_5_coin_silver", "silver"], ["CF_10_coin_gold", "gold"]];

function library() { const was = global.window; global.window = global.window || {}; try { delete require.cache[require.resolve(R + "js/furni-library.js")]; require(R + "js/furni-library.js"); return global.window.FurniLibrary; } finally { if (was === undefined) delete global.window; } }

/* the small sprite of a class, its parts put together: { w, h, rgba, src } (src: the one file it is, when it's a single part as it stands).
   large: the client's full-size sprite instead, for the Lost Property timer (30 Nov 2026, his: "use the larger real image of the duck"),
   facing the way the small one does where it has that way */
function compose(LIB, cls, pc, large, like) {
    const pre = large ? "" : "s_", e = LIB[pre + cls]; if (!e) throw new Error("no " + pre + cls + " in furni-library.js");
    const state = STATE[cls] || "0", st = e.s[state], dir = (like && st[like]) ? like : ["4", "2", "0", "6"].find(d => st[d]), b = st[dir], parts = [];
    for (const p of b.p) { const f = R + "assets/furni/" + pre + cls + "_" + (p.f || (state + "_" + dir)) + "_" + p.k + ".png"; if (!fs.existsSync(f)) throw new Error("missing " + f); parts.push({ p, f, im: L.loadPng(f), bl: e.bl && e.bl[p.k] }); }
    const w = b.w, h = b.h, rgba = new Uint8ClampedArray(w * h * 4);
    for (const q of parts) for (let y = 0; y < q.im.h; y++) for (let x = 0; x < q.im.w; x++) {
        const X = q.p.ox + x, Y = q.p.oy + y; if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
        const s = (y * q.im.w + x) * 4, o = (Y * w + X) * 4; let a = q.im.rgba[s + 3] / 255; if (!a) continue; if (q.bl) a *= q.bl / 100;
        const da = rgba[o + 3] / 255, oa = a + da * (1 - a);
        const tint = pc && pc["abcdefgh".indexOf(q.p.k)], t = tint ? [1, 3, 5].map(i => parseInt(tint.slice(i, i + 2), 16) / 255) : [1, 1, 1];
        for (let k = 0; k < 3; k++) rgba[o + k] = Math.round((q.im.rgba[s + k] * t[k] * a + rgba[o + k] * da * (1 - a)) / oa);
        rgba[o + 3] = Math.round(oa * 255);
    }
    const one = !pc && parts.length === 1 && !parts[0].bl && parts[0].p.ox === 0 && parts[0].p.oy === 0 && parts[0].im.w === w && parts[0].im.h === h;
    /* a few of the client's large sprites (the Lucky Duck) are on solid white, which the client draws see-through (its matte ink): the white
       that reaches the edges goes, as there */
    let matte = false;
    if (large) { const white = i => rgba[i * 4 + 3] === 255 && rgba[i * 4] === 255 && rgba[i * 4 + 1] === 255 && rgba[i * 4 + 2] === 255, seen = new Uint8Array(w * h), todo = [];
        for (let x = 0; x < w; x++) todo.push(x, (h - 1) * w + x); for (let y = 0; y < h; y++) todo.push(y * w, y * w + w - 1);
        while (todo.length) { const i = todo.pop(); if (seen[i] || !white(i)) continue; seen[i] = 1; rgba[i * 4 + 3] = 0; matte = true; const x = i % w, y = (i - x) / w; if (x) todo.push(i - 1); if (x < w - 1) todo.push(i + 1); if (y) todo.push(i - w); if (y < h - 1) todo.push(i + w); } }
    return { w, h, rgba, dir, src: one && !matte ? path.basename(parts[0].f) : null };
}

function nameOf(k) {
    if (NAMES[k]) return NAMES[k];
    const fd = require(R + "netlify/functions/_furnidata.json").items[k]; if (fd && fd.n && fd.n.trim()) return fd.n.trim();
    const hn = require(R + "netlify/functions/_habbo-names.json")[k]; if (hn && hn[0] && String(hn[0]).trim()) return String(hn[0]).trim();
    const lg = require(R + "netlify/functions/_furni-legacy.json"), items = Array.isArray(lg.items) ? lg.items : [], row = items.find(q => q && q.c === k);
    if (row && row.n && String(row.n).trim()) return String(row.n).trim();
    throw new Error("no name for " + k);
}

/* the list: [{ k, name, kind: "duck" | "coin", coin?: "copper" | "silver" | "gold", big?, w, h, f, art: { w, h, rgba, src } }] */
function list() {
    const LIB = library();
    const ducks = Object.keys(LIB).filter(k => !k.startsWith("s_") && (/duck/i.test(k) || ALSO.includes(k)) && !NOT_DUCKS.has(k)).map(k => {
        const art = compose(LIB, k), big = art.w >= 19 || art.h >= 20;
        return { k, name: nameOf(k), kind: "duck", ...(big ? { big: true } : {}), w: art.w, h: art.h, f: art.src || "s_" + k + "_lost.png", art };
    });
    for (const v of LADUCK()) { const art = compose(LIB, "laduck", v.pc), big = art.w >= 19 || art.h >= 20, k = "laduck_c" + v.n;
        ducks.push({ k, name: nameOf("laduck*" + v.n), kind: "duck", ...(big ? { big: true } : {}), w: art.w, h: art.h, f: "s_" + k + "_lost.png", art }); }
    ducks.sort((a, b) => a.name.localeCompare(b.name));
    const coins = COINS.map(([k, coin]) => { const art = compose(LIB, k); return { k, name: nameOf(k), kind: "coin", coin, w: art.w, h: art.h, f: art.src || "s_" + k + "_lost.png", art }; });
    const all = [...ducks, ...coins];
    for (const t of all) { const cls = t.k.startsWith("laduck_c") ? "laduck" : t.k, pc = cls === "laduck" ? (LADUCK().find(v => "laduck_c" + v.n === t.k) || {}).pc : null;
        const big = compose(LIB, cls, pc, true, t.art.dir); t.bigArt = big; t.F = big.src || t.k + "_lost.png"; t.FW = big.w; t.FH = big.h; }
    return all;
}

/* writes the three files; a picture already in art/ideas/lost is never written over (his art may be in there) */
function write(dirLost, lostJson, thingsJson) {
    const all = list(); fs.mkdirSync(dirLost, { recursive: true }); let made = 0;
    for (const t of all) for (const [f, art] of [[t.f, t.art], [t.F, t.bigArt]]) { const to = path.join(dirLost, f); if (fs.existsSync(to)) continue; if (art.src) fs.copyFileSync(R + "assets/furni/" + art.src, to); else fs.writeFileSync(to, L.encodePng(art.w, art.h, Buffer.from(art.rgba))); made++; }
    const strip = t => { const o = { k: t.k, name: t.name, kind: t.kind, f: t.f, w: t.w, h: t.h, F: t.F, FW: t.FW, FH: t.FH }; if (t.big) o.big = true; if (t.coin) o.coin = t.coin; return o; };
    fs.writeFileSync(lostJson, JSON.stringify(all.map(strip)));
    fs.writeFileSync(thingsJson, JSON.stringify(all.map(t => { const o = { k: t.k, name: t.name, kind: t.kind }; if (t.coin) o.coin = t.coin; if (t.big) o.big = true; return o; })));
    return { all, made };
}
module.exports = { list, write, compose, nameOf, COINS };
