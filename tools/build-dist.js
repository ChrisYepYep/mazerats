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
