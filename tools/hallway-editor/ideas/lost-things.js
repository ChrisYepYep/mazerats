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

const NOT_DUCKS = new Set(["ff_tile_duck"]), ALSO = ["ff_c25_durector"], STATE = { genieduck: "1", qt_val11_holoduck: "2" };
const NAMES = { laduck: "Bunny Duck" };
const COINS = [["CF_1_coin_bronze", "copper"], ["CF_5_coin_silver", "silver"], ["CF_10_coin_gold", "gold"]];

function library() { const was = global.window; global.window = global.window || {}; try { delete require.cache[require.resolve(R + "js/furni-library.js")]; require(R + "js/furni-library.js"); return global.window.FurniLibrary; } finally { if (was === undefined) delete global.window; } }

/* the small sprite of a class, its parts put together: { w, h, rgba, src } (src: the one file it is, when it's a single part as it stands) */
function compose(LIB, cls) {
    const e = LIB["s_" + cls]; if (!e) throw new Error("no s_" + cls + " in furni-library.js");
    const state = STATE[cls] || "0", st = e.s[state], dir = ["4", "2", "0", "6"].find(d => st[d]), b = st[dir], parts = [];
    for (const p of b.p) { const f = R + "assets/furni/s_" + cls + "_" + (p.f || (state + "_" + dir)) + "_" + p.k + ".png"; if (!fs.existsSync(f)) throw new Error("missing " + f); parts.push({ p, f, im: L.loadPng(f), bl: e.bl && e.bl[p.k] }); }
    const w = b.w, h = b.h, rgba = new Uint8ClampedArray(w * h * 4);
    for (const q of parts) for (let y = 0; y < q.im.h; y++) for (let x = 0; x < q.im.w; x++) {
        const X = q.p.ox + x, Y = q.p.oy + y; if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
        const s = (y * q.im.w + x) * 4, o = (Y * w + X) * 4; let a = q.im.rgba[s + 3] / 255; if (!a) continue; if (q.bl) a *= q.bl / 100;
        const da = rgba[o + 3] / 255, oa = a + da * (1 - a);
        for (let k = 0; k < 3; k++) rgba[o + k] = Math.round((q.im.rgba[s + k] * a + rgba[o + k] * da * (1 - a)) / oa);
        rgba[o + 3] = Math.round(oa * 255);
    }
    const one = parts.length === 1 && !parts[0].bl && parts[0].p.ox === 0 && parts[0].p.oy === 0 && parts[0].im.w === w && parts[0].im.h === h;
    return { w, h, rgba, src: one ? path.basename(parts[0].f) : null };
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
    }).sort((a, b) => a.name.localeCompare(b.name));
    const coins = COINS.map(([k, coin]) => { const art = compose(LIB, k); return { k, name: nameOf(k), kind: "coin", coin, w: art.w, h: art.h, f: art.src || "s_" + k + "_lost.png", art }; });
    return [...ducks, ...coins];
}

/* writes the three files; a picture already in art/ideas/lost is never written over (his art may be in there) */
function write(dirLost, lostJson, thingsJson) {
    const all = list(); fs.mkdirSync(dirLost, { recursive: true }); let made = 0;
    for (const t of all) { const to = path.join(dirLost, t.f); if (fs.existsSync(to)) continue; if (t.art.src) fs.copyFileSync(R + "assets/furni/" + t.art.src, to); else fs.writeFileSync(to, L.encodePng(t.art.w, t.art.h, Buffer.from(t.art.rgba))); made++; }
    const strip = t => { const o = { k: t.k, name: t.name, kind: t.kind, f: t.f, w: t.w, h: t.h }; if (t.big) o.big = true; if (t.coin) o.coin = t.coin; return o; };
    fs.writeFileSync(lostJson, JSON.stringify(all.map(strip)));
    fs.writeFileSync(thingsJson, JSON.stringify(all.map(t => { const o = { k: t.k, name: t.name, kind: t.kind }; if (t.coin) o.coin = t.coin; if (t.big) o.big = true; return o; })));
    return { all, made };
}
module.exports = { list, write, compose, nameOf, COINS };
