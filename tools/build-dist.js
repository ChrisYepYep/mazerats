/* Copies the public site into dist/, which is what Netlify publishes
   (27 Oct 2026).

   Until today the site published the whole checkout (publish = "."), and
   everything that was not meant to be public was 404'd by a list of
   redirects in netlify.toml: /netlify/*, /tools/*, /backups/*, README.md and
   the rest. That list was case-sensitive and Netlify's file lookup is not,
   so /Netlify/functions/_db.js, /Tools/dev-console.ps1, /Backups/ff-levels-
   2026-09-17.json (the unreleased Fallin' Furni levels), /readme.md and
   /Package.json were all served to anyone who changed one letter, and an
   encoded slash (/netlify%2Ffunctions%2Fshare.js) got past it as well.
   Nothing secret was in them, but every function's source, the tools with
   this machine's paths in them, and levels nobody has played yet were.

   A deny-list can always be got round by a spelling nobody thought of.
   This is an allow-list instead: only what a browser needs is copied, so the
   rest is not on the CDN at all and no spelling can reach it. The functions
   are untouched by this; Netlify bundles them from netlify/functions, not
   from the published folder, and their included_files are read from the
   checkout as before.

   Runs LAST in the build, after themes.js has written the palettes and
   build-minify has stripped the comments, so what lands in dist/ is exactly
   what used to be published from the root. Safe to run by hand: it only
   ever writes dist/, which is gitignored, and `netlify dev` keeps serving
   the checkout itself ([dev] publish = "." in netlify.toml).

   Adding a new top-level page or folder? Add it to PUBLIC below, or the live
   site will 404 it while local dev shows it fine. The check at the end
   fails the build when a page at the root is neither published nor listed
   as private, so that mistake cannot ship quietly. */
const fs = require("fs");
const path = require("path");

/* THE FUNCTIONS' NODE (26 Dec 2026). The database driver needs Node 20.19 or
   later, and the functions run on the build's version unless
   AWS_LAMBDA_JS_RUNTIME says another. On an older one every function would
   fail, so the deploy stops here and the site stays as it was. */
function checkNode(version, runtime) {
    const [major, minor] = version.split(".").map(Number);
    const set = /^nodejs(\d+)/.exec(runtime || "");
    if (major < 20 || (major === 20 && minor < 19)) throw new Error(`build-dist: Node ${version} is too old for the functions, which need 20.19 or later. Set NODE_VERSION to 22 on Netlify.`);
    if (set && Number(set[1]) < 20) throw new Error(`build-dist: AWS_LAMBDA_JS_RUNTIME is ${runtime}, too old for the functions. Set it to nodejs22.x on Netlify, or remove it.`);
}
checkNode(process.versions.node, process.env.AWS_LAMBDA_JS_RUNTIME);

const ROOT = path.resolve(__dirname, "..");
// BUILD_DIST_OUT: somewhere else to build into, to try the build without touching dist/ (15 Nov 2026)
const OUT = process.env.BUILD_DIST_OUT ? path.resolve(process.env.BUILD_DIST_OUT) : path.join(ROOT, "dist");

// Everything a visitor's browser may load.
const PUBLIC = [
    "index.html", "home.html", "404.html", "privacy.html", "fallinfurni.html",
    "habbopets.html", "album.html", "quiz.html", "warren.html", "wizard.html", "robots.txt",
    // An Origins News draft's private preview link (16 Dec 2026; js/admin-origins.js).
    "origins-preview.html",
    // The Warren's Flowcharts editor (16 Dec 2026), which /warren frames.
    "flowcharts.html",
    // /ecshop, the EC furni request list (17 Dec 2026), unlisted.
    "ecshop.html",
    // The offline archive's service worker (2 Nov 2026): at the root, so it
    // may look after the whole site; js/offline.js registers it.
    "sw.js",
    "assets", "css", "js"
];
// Root files that look like pages but are deliberately not published.
// dungeon.html is the unfinished dungeon bench (see netlify.toml).
const PRIVATE_PAGES = ["dungeon.html"];
// Never copied even though they sit inside a public folder: the level
// editor's source files (the game reads js/rat-race-levels.js), its epic
// soundtrack, the dungeon bench's script, and the untracked recordings
// and promo pictures kept beside the art (assets/img/promo, 30 Oct 2026:
// ~11MB nothing on the site loads, which a build run from this checkout
// would have published).
const SKIP = new Set([
    "assets/ariadne-levels", "assets/console-sounds.mp4", "assets/img/promo",
    // the Atlas's link-preview picture as a PNG (16 Dec 2026 scan): 681KB nothing loads; wizard.html names og-atlas.jpg
    "assets/img/wizard/og-atlas.png",
    // the Year in Review's link-preview picture as a PNG (26 Dec 2026 scan): 740KB nothing loads; share.js names og-review2026.jpg
    "assets/img/og-review2026.png",
    "js/rat-race-epic.js", "js/dungeon.js",
    // Quiz Night's cues as WAV (13 Dec 2026): js/quiz-audio.js plays the MP3s beside them; the WAVs stay in git as the masters
    // (re-encode with tools/quiz-audio-wrap.js then tools/quiz-audio-wav2mp3.ps1)
    "assets/quiz-audio/correct.wav", "assets/quiz-audio/intro.wav", "assets/quiz-audio/lifeline.wav", "assets/quiz-audio/lock.wav",
    "assets/quiz-audio/question-in.wav", "assets/quiz-audio/question.wav", "assets/quiz-audio/suspense.wav",
    "assets/quiz-audio/winner.wav", "assets/quiz-audio/winner-xmas.wav", "assets/quiz-audio/wrong.wav",
    // the Volter TTFs (13 Dec 2026 scan): only tools/dev-console.ps1 reads them, from the checkout;
    // every page and the Hallway's font table use the WOFF2s beside them
    "assets/fonts/VolterGoldfish.ttf", "assets/fonts/VolterGoldfishBold.ttf",
    // what a Hallway publish (tools/hallway-editor/publish.js) builds beside the live
    // app/ and lift/ and swaps in, should one have stopped part way (9 Nov 2026)
    "assets/hallway/app.new", "assets/hallway/app.old", "assets/hallway/lift.new", "assets/hallway/lift.old",
    // the page that measured the Hallway's pixel font (15 Nov 2026 scan): a working page with a script in it, published as a page.
    // The Warren editor's renderer reads the glyph table in it by that name (render/hw.js), so only that table ships, below.
    "assets/hallway/app/art/fontdump.html"
]);
const FONT_TABLE = "assets/hallway/app/art/fontdump.html";

const problems = [];
for (const name of fs.readdirSync(ROOT)) {
    if (/\.html?$/i.test(name) && !PUBLIC.includes(name) && !PRIVATE_PAGES.includes(name)) {
        problems.push(`${name} is a page at the root but is in neither PUBLIC nor PRIVATE_PAGES in tools/build-dist.js`);
    }
}
if (problems.length) {
    console.error("build-dist:\n  " + problems.join("\n  "));
    process.exit(1);
}

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT);
let files = 0;
for (const name of PUBLIC) {
    const from = path.join(ROOT, name);
    if (!fs.existsSync(from)) {
        console.error(`build-dist: ${name} is listed as public but does not exist`);
        process.exit(1);
    }
    fs.cpSync(from, path.join(OUT, name), {
        recursive: true,
        filter: (src) => {
            const rel = path.relative(ROOT, src).split(path.sep).join("/");
            if (SKIP.has(rel)) return false;
            if (fs.statSync(src).isFile()) files++;
            return true;
        }
    });
}
/* The font table on its own: just the <pre id="o"> that render/hw.js reads, with no page round it and no script, under the name the
   renderer asks for (netlify.toml serves it as plain text). */
if (fs.existsSync(path.join(ROOT, FONT_TABLE))) {
    const m = /<pre id="o">[\s\S]*?<\/pre>/.exec(fs.readFileSync(path.join(ROOT, FONT_TABLE), "latin1"));
    if (!m) problems.push(`${FONT_TABLE} has no <pre id="o"> font table`);
    else { fs.writeFileSync(path.join(OUT, FONT_TABLE), m[0] + "\n", "latin1"); files++; }
}
/* Every redirect in netlify.toml that rewrites to a static file must find it
   in dist/, or /home, /warren and the rest 404 on the live site while working
   under `netlify dev`, which still serves the checkout. */
const toml = fs.readFileSync(path.join(ROOT, "netlify.toml"), "utf8");
for (const [, to] of toml.matchAll(/^\s*to\s*=\s*"(\/[^"]*)"/gm)) {
    if (to.startsWith("/.netlify/") || !/\.[a-z0-9]+$/i.test(to)) continue;
    if (!fs.existsSync(path.join(OUT, to))) problems.push(`netlify.toml rewrites to ${to}, which is not in dist/`);
}
/* And every file a published page or stylesheet names must be in dist/ too
   (30 Oct 2026). The deploy builds from a clean clone, so a script or
   stylesheet that exists only in this checkout (written, linked from a page,
   never `git add`ed: js/maintenance-warn.js was in that state when this was
   written) is simply missing there, and the page that loads it ships broken
   with nothing to say so. Only what the markup and the CSS name literally:
   src="..." and href="..." in the pages, url(...) in the stylesheets. Paths
   a script builds at run time are not checked. */
// Not a file: another site, a data: picture, or a fragment (a filter inside
// an inline SVG names its own #id, written %23 in a data: URL).
const localRef = ref => ref && !/^(?:[a-z][a-z0-9+.-]*:|\/\/|#|%23)/i.test(ref) && !/[\s${}+]/.test(ref);
const refPath = ref => decodeURIComponent(ref.split(/[?#]/)[0]);
for (const page of fs.readdirSync(OUT).filter(n => /\.html$/i.test(n))) {
    const html = fs.readFileSync(path.join(OUT, page), "utf8");
    for (const [, ref] of html.matchAll(/\b(?:src|href)\s*=\s*["']([^"']*)["']/gi)) {
        // Every page sits at the root and the deep ones carry <base href="/">,
        // so a relative path and an absolute one both start from dist/.
        const rel = localRef(ref) && refPath(ref).replace(/^\//, "");
        if (!rel || !/\.[a-z0-9]+$/i.test(rel)) continue;   // a route, not a file
        if (!fs.existsSync(path.join(OUT, rel))) problems.push(`${page} loads ${ref}, which is not in dist/`);
    }
}
/* The Hallway's pictures and art (7 Nov 2026): a manifest naming tiles that were never `git add`ed
   ships holes in the map with nothing to say so. Its pictures are named by a script, not the markup.
   Checked here, in the dist/ just copied (9 Nov scan, build 1: it ran before the copy, against the last
   build's dist/, so on Netlify's clean clone it never ran at all). And the two pages in app/, which the
   check of the root pages above never reads: every script and stylesheet they load, relative to app/. */
{
    const HW = path.join(OUT, "assets", "hallway"), manifestFile = path.join(HW, "manifest.json");
    if (fs.existsSync(manifestFile)) {
        const man = JSON.parse(fs.readFileSync(manifestFile, "utf8"));
        for (const name of new Set(Object.values(man.tiles || {}))) if (!fs.existsSync(path.join(HW, "tiles", name))) problems.push(`assets/hallway/manifest.json names tiles/${name}, which is not in dist/`);
        const map = JSON.parse(fs.readFileSync(path.join(HW, "map.json"), "utf8"));
        /* the Events Gallery's floors too (14 Nov 2026, the bug scan): publish.js makes their lifts from the same file, and a floor of
           its own colour there is a lift picture no Hallway floor uses */
        const floors = [...(map.levels || []), ...((map.gallery && map.gallery.levels) || [])];
        for (const way of new Set(floors.map(l => (l.colour ? "hex:" + l.colour : l.way)))) for (let f = 0; f < 6; f++) { const file = encodeURIComponent(way).replace(/%/g, "_") + "-" + f + ".png"; if (!fs.existsSync(path.join(HW, "lift", file))) problems.push(`assets/hallway/lift/${file} is not in dist/`); }
        const workerFile = path.join(HW, "app", "renderer-worker.js");
        if (!fs.existsSync(workerFile)) problems.push("assets/hallway/app/renderer-worker.js is not in dist/");
        /* as written (const ART_FILES = [...];) or as build-minify leaves it (const ART_FILES=[...]; with more after it on the line, 13 Dec
           2026 scan): the names are plain quoted paths, in either quote */
        else { const art = /\bconst\s+ART_FILES\s*=\s*\[([^\]]*)\]/.exec(fs.readFileSync(workerFile, "utf8")), names = art && [...art[1].matchAll(/"([^"\\]*)"|'([^'\\]*)'/g)].map(m => m[1] !== undefined ? m[1] : m[2]); if (!art || !names.length) problems.push("assets/hallway/app/renderer-worker.js has no ART_FILES list"); else for (const f of names) if (!fs.existsSync(path.join(HW, "app", "art", f))) problems.push(`assets/hallway/app/art/${f} is not in dist/`); }
        for (const page of ["play.html", "edit.html"]) {
            const file = path.join(HW, "app", page);
            if (!fs.existsSync(file)) { problems.push(`assets/hallway/app/${page} is not in dist/`); continue; }
            for (const [, ref] of fs.readFileSync(file, "utf8").matchAll(/\b(?:src|href)\s*=\s*["']([^"']*)["']/gi)) {
                const rel = localRef(ref) && refPath(ref);
                if (!rel || !/\.[a-z0-9]+$/i.test(rel)) continue;   // a route, not a file
                const target = rel.startsWith("/") ? path.join(OUT, rel) : path.join(HW, "app", rel);
                if (!fs.existsSync(target)) problems.push(`assets/hallway/app/${page} loads ${ref}, which is not in dist/`);
            }
        }
    }
}
for (const sheet of fs.readdirSync(path.join(OUT, "css")).filter(n => /\.css$/i.test(n))) {
    const css = fs.readFileSync(path.join(OUT, "css", sheet), "utf8");
    for (const [, , ref] of css.matchAll(/url\(\s*(["']?)([^"')]*)\1\s*\)/g)) {
        if (!localRef(ref)) continue;
        const rel = refPath(ref);
        const file = rel.startsWith("/") ? path.join(OUT, rel) : path.join(OUT, "css", rel);
        if (!fs.existsSync(file)) problems.push(`css/${sheet} uses ${ref}, which is not in dist/`);
    }
}
if (problems.length) {
    console.error("build-dist:\n  " + problems.join("\n  "));
    process.exit(1);
}
/* The Content-Security-Policy (4 Nov 2026; see netlify/functions/_csp.js), which
   names every inline script in the pages as they will ship, so it can only be
   written now. What a hash cannot cover fails the build instead of shipping a
   button that does nothing: a handler in the markup, or a javascript: address,
   in a page or in markup a script builds. */
const pageNames = fs.readdirSync(OUT).filter(n => /\.html$/i.test(n));
const pages = pageNames.map(n => fs.readFileSync(path.join(OUT, n), "utf8"));
const JS_URL = /\b(?:href|src|action|formaction)\s*=\s*\\?["']?\s*javascript:/i;
pages.forEach((html, i) => {
    // Without the raw elements and comments, whose text is not markup.
    const markup = html.replace(/<!--[\s\S]*?-->|<(script|style|textarea|title)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, "");
    if (/<[a-z][^<>]*?\son[a-z]{3,}\s*=/i.test(markup) || JS_URL.test(markup)) problems.push(`${pageNames[i]} has a handler in its markup (on...=) or a javascript: address, which the Content-Security-Policy would block`);
});
/* ...and the Hallway's own scripts and its two pages (18 Nov 2026, the bug scan): they sit under the same site-wide policy, so a
   handler built in their markup is blocked just as one in js/ is, and only js/ was read. */
const jsFiles = fs.readdirSync(path.join(OUT, "js")).filter(n => /\.js$/i.test(n)).map(n => "js/" + n);
const HW_APP = path.join(OUT, "assets", "hallway", "app");
if (fs.existsSync(HW_APP)) {
    for (const rel of fs.readdirSync(HW_APP, { recursive: true }).map(n => String(n).split(path.sep).join("/"))) {
        if (rel.startsWith("art/")) continue;
        if (/\.js$/i.test(rel)) jsFiles.push("assets/hallway/app/" + rel);
        else if (/\.html$/i.test(rel)) {
            const markup = fs.readFileSync(path.join(HW_APP, rel), "utf8").replace(/<!--[\s\S]*?-->|<(script|style|textarea|title)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, "");
            if (/<[a-z][^<>]*?\son[a-z]{3,}\s*=/i.test(markup) || JS_URL.test(markup)) problems.push(`assets/hallway/app/${rel} has a handler in its markup (on...=) or a javascript: address, which the Content-Security-Policy would block`);
        }
    }
}
for (const name of jsFiles) {
    const js = fs.readFileSync(path.join(OUT, name), "utf8");
    if (/<[a-z][^<>\n]*?\son[a-z]{3,}=["'\\$]/i.test(js) || JS_URL.test(js)) problems.push(`${name} builds a handler in markup (on...=) or a javascript: address, which the Content-Security-Policy would block`);
}
if (problems.length) {
    console.error("build-dist:\n  " + problems.join("\n  "));
    process.exit(1);
}
const { policyFor } = require(path.join(ROOT, "netlify", "functions", "_csp.js"));
fs.writeFileSync(path.join(OUT, "_headers"), "/*\n  Content-Security-Policy: " + policyFor(pages) + "\n");
console.log(`build-dist: ${files} files copied to dist/`);

/* ------------------------------------------------- the PNGs, smaller and identical (16 Dec 2026 scan)

   Every PNG copied into dist/ is packed again, losslessly, and the copy in dist/ is replaced only when the result is
   smaller AND decodes to exactly the same pixels. The source art under assets/ is never written: only the files in
   OUT are, and only after the check. The owner's rule is that a picture may get smaller but never softer.

   What is tried: the file's own filtered rows deflated again at zlib's highest setting, the rows unfiltered (best for
   palette and pixel art), and, for 8-bit truecolour/grey, each row given the filter that suits it best (the usual
   least-sum heuristic). The smallest wins. Every other chunk (palette, transparency, colour profile, gamma, text) is
   kept byte for byte, in place; only the IDAT run is replaced, by one IDAT. Interlaced and animated PNGs, and anything
   that does not parse cleanly, are left exactly as they were.

   The check, before a file is replaced: the new IDAT is inflated and unfiltered and must give the same samples byte
   for byte, and where tools/png-decode.js reads the format (a second, independent unfilter), both files must decode
   to the same RGBA. Anything else keeps the original bytes.

   Measured 16 Dec 2026: 19,414 PNGs, ~6MB saved (about 7%), ~3 minutes from cold. Results are kept by the source's
   SHA-256 in node_modules/.cache/png-dist (gitignored with node_modules, and kept between Netlify builds with it), so a
   later build only packs pictures that changed. BUILD_DIST_PNG=0 skips the step, for a quick trial build. */
if (process.env.BUILD_DIST_PNG !== "0") {
    const zlib = require("zlib");
    const crypto = require("crypto");
    const { decodePng } = require(path.join(ROOT, "tools", "png-decode.js"));
    const PNG_VERSION = "1";   // bump to throw away every cached result
    const CACHE = path.join(ROOT, "node_modules", ".cache", "png-dist");
    const SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const CHANNELS = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };
    const CRC = new Int32Array(256);
    for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; CRC[n] = c; }
    const crc32 = buf => { let c = 0xffffffff; for (let i = 0; i < buf.length; i++) c = CRC[(c ^ buf[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
    const chunkBytes = (type, data) => {
        const b = Buffer.alloc(12 + data.length);
        b.writeUInt32BE(data.length, 0); b.write(type, 4, "latin1"); data.copy(b, 8);
        b.writeUInt32BE(crc32(b.subarray(4, 8 + data.length)), 8 + data.length);
        return b;
    };
    const readChunks = buf => {
        if (buf.length < 8 || !buf.subarray(0, 8).equals(SIG)) return null;
        const out = [];
        for (let p = 8; p + 12 <= buf.length;) {
            const len = buf.readUInt32BE(p), type = buf.toString("latin1", p + 4, p + 8);
            if (p + 12 + len > buf.length) return null;
            out.push({ type, start: p, end: p + 12 + len, body: buf.subarray(p + 8, p + 8 + len) });
            p += 12 + len;
            if (type === "IEND") return out;
        }
        return null;   // no IEND: leave it alone
    };
    const paeth = (a, b, c) => { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); return pa <= pb && pa <= pc ? a : pb <= pc ? b : c; };
    const unfilter = (raw, h, stride, bpp) => {
        if (raw.length !== h * (stride + 1)) return null;
        const px = Buffer.alloc(h * stride);
        for (let y = 0; y < h; y++) {
            const f = raw[y * (stride + 1)], src = y * (stride + 1) + 1, o = y * stride, up = o - stride;
            if (f > 4) return null;
            for (let i = 0; i < stride; i++) {
                const a = i >= bpp ? px[o + i - bpp] : 0, b = y ? px[up + i] : 0, c = y && i >= bpp ? px[up + i - bpp] : 0;
                const v = raw[src + i];
                px[o + i] = (f === 0 ? v : f === 1 ? v + a : f === 2 ? v + b : f === 3 ? v + ((a + b) >> 1) : v + paeth(a, b, c)) & 255;
            }
        }
        return px;
    };
    const filterRow = (px, y, stride, bpp, f, out, o) => {
        out[o] = f;
        const r = y * stride, up = r - stride;
        for (let i = 0; i < stride; i++) {
            const x = px[r + i], a = i >= bpp ? px[r + i - bpp] : 0, b = y ? px[up + i] : 0, c = y && i >= bpp ? px[up + i - bpp] : 0;
            out[o + 1 + i] = (f === 0 ? x : f === 1 ? x - a : f === 2 ? x - b : f === 3 ? x - ((a + b) >> 1) : x - paeth(a, b, c)) & 255;
        }
    };
    const refilter = (px, h, stride, bpp, adaptive) => {
        const out = Buffer.alloc(h * (stride + 1));
        for (let y = 0; y < h; y++) {
            const o = y * (stride + 1);
            if (!adaptive) { filterRow(px, y, stride, bpp, 0, out, o); continue; }
            let best = 0, bestSum = Infinity;
            for (let f = 0; f < 5; f++) {
                filterRow(px, y, stride, bpp, f, out, o);
                let s = 0; for (let i = 1; i <= stride; i++) { const v = out[o + i]; s += v < 128 ? v : 256 - v; }
                if (s < bestSum) { bestSum = s; best = f; }
            }
            filterRow(px, y, stride, bpp, best, out, o);
        }
        return out;
    };
    /* The smaller file, checked, or null to keep the original. */
    const repack = buf => {
        const cs = readChunks(buf);
        if (!cs || cs[0].type !== "IHDR" || cs[0].body.length !== 13) return null;
        if (cs.some(c => c.type === "acTL" || c.type === "fdAT" || c.type === "CgBI")) return null;   // animated, or Apple's variant
        const ih = cs[0].body, w = ih.readUInt32BE(0), h = ih.readUInt32BE(4), depth = ih[8], colour = ih[9];
        if (ih[10] !== 0 || ih[11] !== 0 || ih[12] !== 0 || !CHANNELS[colour] || !w || !h) return null;   // interlaced or odd
        const idats = cs.filter(c => c.type === "IDAT");
        if (!idats.length) return null;
        const first = cs.indexOf(idats[0]);
        if (cs.slice(first, first + idats.length).some(c => c.type !== "IDAT")) return null;   // IDATs not in one run
        let raw;
        try { raw = zlib.inflateSync(Buffer.concat(idats.map(c => c.body))); } catch { return null; }
        const bits = CHANNELS[colour] * depth, stride = Math.ceil(w * bits / 8), bpp = Math.max(1, bits >> 3);
        const px = unfilter(raw, h, stride, bpp);
        if (!px) return null;
        const candidates = [raw, refilter(px, h, stride, bpp, false)];
        if (colour !== 3 && depth >= 8) candidates.push(refilter(px, h, stride, bpp, true));
        let best = null;
        for (const c of candidates) {
            const z = zlib.deflateSync(c, { level: 9, memLevel: 9 });
            if (!best || z.length < best.length) best = z;
        }
        const oldBytes = idats.reduce((n, c) => n + c.end - c.start, 0);
        if (12 + best.length >= oldBytes) return null;
        const out = Buffer.concat([buf.subarray(0, idats[0].start), chunkBytes("IDAT", best), buf.subarray(idats[idats.length - 1].end)]);
        return samePixels(buf, out) ? out : null;
    };
    /* The check: the same samples, by this unfilter and by png-decode's. Everything outside the IDATs is the same bytes
       by construction, which is checked too. */
    const samePixels = (a, b) => {
        const ca = readChunks(a), cb = readChunks(b);
        if (!ca || !cb) return false;
        const rest = cs => Buffer.concat(cs.filter(c => c.type !== "IDAT").map(c => c.body.length ? Buffer.concat([Buffer.from(c.type, "latin1"), c.body]) : Buffer.from(c.type, "latin1")));
        if (!rest(ca).equals(rest(cb))) return false;
        const ih = ca[0].body, w = ih.readUInt32BE(0), h = ih.readUInt32BE(4), bits = CHANNELS[ih[9]] * ih[8];
        const stride = Math.ceil(w * bits / 8), bpp = Math.max(1, bits >> 3);
        let pa, pb;
        try {
            pa = unfilter(zlib.inflateSync(Buffer.concat(ca.filter(c => c.type === "IDAT").map(c => c.body))), h, stride, bpp);
            pb = unfilter(zlib.inflateSync(Buffer.concat(cb.filter(c => c.type === "IDAT").map(c => c.body))), h, stride, bpp);
        } catch { return false; }
        if (!pa || !pb || !pa.equals(pb)) return false;
        let da = null;
        try { da = decodePng(a); } catch { return true; }   // a format png-decode doesn't read (16-bit): the sample check stands
        let db = null;
        try { db = decodePng(b); } catch { return false; }
        return da.w === db.w && da.h === db.h && da.rgba.equals(db.rgba);
    };

    const started = Date.now();
    fs.mkdirSync(CACHE, { recursive: true });
    const indexFile = path.join(CACHE, "index.json");
    let index = {};
    try { index = JSON.parse(fs.readFileSync(indexFile, "utf8")); } catch { /* none yet */ }
    if (index.version !== PNG_VERSION) index = { version: PNG_VERSION, files: {} };
    const seen = {};
    let before = 0, after = 0, packed = 0, fromCache = 0;
    const outRoot = path.resolve(OUT) + path.sep;
    if (path.resolve(OUT) === ROOT) { console.error("build-dist: refusing to repack PNGs in the checkout itself"); process.exit(1); }
    for (const rel of fs.readdirSync(OUT, { recursive: true }).map(String).filter(n => /\.png$/i.test(n))) {
        const file = path.resolve(OUT, rel);
        if (!file.startsWith(outRoot)) continue;
        const buf = fs.readFileSync(file);
        before += buf.length;
        const hash = crypto.createHash("sha256").update(buf).digest("hex");
        seen[hash] = true;
        let out = null;
        const known = index.files[hash];
        if (known === "keep") fromCache++;
        else if (known === "png") {
            try { out = fs.readFileSync(path.join(CACHE, hash + ".png")); } catch { out = null; }
            // A cached result is checked again before it is used: a damaged cache costs a repack, never a picture.
            if (out && out.length < buf.length && samePixels(buf, out)) fromCache++;
            else { out = repack(buf); index.files[hash] = out ? "png" : "keep"; if (out) fs.writeFileSync(path.join(CACHE, hash + ".png"), out); }
        } else {
            out = repack(buf);
            index.files[hash] = out ? "png" : "keep";
            if (out) fs.writeFileSync(path.join(CACHE, hash + ".png"), out);
        }
        if (out) { fs.writeFileSync(file, out); packed++; after += out.length; } else after += buf.length;
    }
    // Forget pictures no longer in the site, so the cache doesn't grow forever.
    for (const hash of Object.keys(index.files)) {
        if (seen[hash]) continue;
        if (index.files[hash] === "png") fs.rmSync(path.join(CACHE, hash + ".png"), { force: true });
        delete index.files[hash];
    }
    fs.writeFileSync(indexFile, JSON.stringify(index));
    console.log(`build-dist: ${packed} PNGs repacked losslessly, ${((before - after) / 1048576).toFixed(2)}MB saved of ${(before / 1048576).toFixed(1)}MB (${fromCache} from the cache, ${((Date.now() - started) / 1000).toFixed(1)}s)`);
}
