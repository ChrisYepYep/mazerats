/* The guard against the iPhone crash of 30 Nov 2026, so it cannot come back.

   What crashed: /wizard draws the whole atlas inside one 5400x4600 element
   (.wiz-canvas) that is panned and scaled with a transform. If ANYTHING
   inside it is handed to the graphics chip — which a browser does to an
   element whose opacity is being animated, by a CSS transition or a CSS
   animation, among other things — the canvas goes with it, composited at its
   full unscaled size: 5400 x 4600 x 3 x 3 x 4 bytes, near a gigabyte on an
   iPhone, and iOS ends the tab. First the zoom bands' fades did it, then the
   secret passage's step-in animations did, and an iPad with a trackpad got
   past the touch-only fix.

   TWO CHECKS, both of which must pass before an atlas change ships:

   1. STATIC (no browser, instant). css/wizard.css may not give anything that
      can sit inside the canvas a transition, an animation, will-change or a
      3D transform; and js/wizard*.js may not animate it from script
      (.animate(), style.transition, style.animation, style.willChange).
      An allow-list below names the few rules that are fine and why.

   2. LIVE (headless Edge, about a minute). The real page, with this
      checkout's wizard.html, css/wizard.css, js/wizard.js and
      js/wizard-map.js swapped in over the live site, as an iPhone (touch,
      3x), an iPad with a trackpad (pointer fine, 2x) and a computer (1x).
      Each is opened, zoomed in mid-glide, zoomed out across the bands, and
      made to reveal a secret passage (the unlock is answered here, with a
      made-up passage; NOTHING is sent to the server but GETs). Throughout,
      Chrome's own layer tree is read, and the run fails if any composited
      layer is larger than LAYER_MAX css pixels — the page and the frame are a
      few hundred thousand, the canvas is twenty-five million. Chrome is a
      stand-in for Safari, not a copy, but the two promote for the same
      reasons, and this is the check that would have caught both crashes.

     node tools/test-wizard-layers.js            both
     node tools/test-wizard-layers.js --static   the instant half only
     node tools/test-wizard-layers.js --prove    plant the crash; the live half MUST fail
     node tools/test-wizard-layers.js --ref=HEAD the files as committed, not this checkout

   Edge is started with its own throwaway profile and the whole process tree
   is killed afterwards, whatever happens. */
const fs = require("fs");
const path = require("path");
const os = require("os");
const { spawn, execFileSync } = require("child_process");

const ROOT = path.join(__dirname, "..");
/* --ref=<commit> reads the atlas's files as they were at that commit (git
   show, read only), to check this would have caught an older version. */
const REF = (process.argv.find(a => a.startsWith("--ref=")) || "").slice(6);
const read = f => REF
    ? require("child_process").execFileSync("git", ["show", REF + ":" + f], { cwd: ROOT, encoding: "utf8", maxBuffer: 64e6 })
    : fs.readFileSync(path.join(ROOT, f), "utf8");
let failures = 0;
const fail = msg => { failures++; console.log(" FAIL  " + msg); };
const ok = msg => console.log("  ok   " + msg);

/* ---------- 1. static ---------- */

// Classes that are, or can be, inside .wiz-canvas.
const INSIDE = /\.wiz-(canvas|room|trail|print|arc|arrow|layer|layers|trails|rooms|bg|paper|room-ink|room-name|handle)\b/;
/* Rules inside the canvas that may carry one of the forbidden properties,
   and why. Matched against the selector text. */
const ALLOWED = [
    // The editor's own drag handles and grips: the Warren, on a computer,
    // and they are small.
    { sel: /admin-wiz/, why: "the editor (the Warren), not the public page" },
    // Every value of `none` / `0s` is the fix itself.
];
const FORBIDDEN = /(^|;|\{)\s*(transition(-[a-z]+)?|animation(-[a-z]+)?|will-change)\s*:\s*([^;}]*)/g;

function staticCheck() {
    console.log("\n--- static: nothing inside the canvas is animated by the stylesheet ---");
    const css = read("css/wizard.css").replace(/\/\*[\s\S]*?\*\//g, "");
    let found = 0;
    // Flatten @media/@supports: only the innermost selector { body } pairs matter.
    const rule = /([^{}@]+)\{([^{}]*)\}/g;
    let m;
    while ((m = rule.exec(css))) {
        const selectors = m[1].trim().split(",").map(s => s.trim()).filter(Boolean);
        const body = m[2];
        const inside = selectors.filter(s => INSIDE.test(s) && !/\.wiz-stage\s*$|\.wiz-reveal|\.wiz-whisper|\.wiz-tooltip|\.wiz-controls|\.wiz-status/.test(s));
        if (!inside.length) continue;
        FORBIDDEN.lastIndex = 0;
        let p;
        while ((p = FORBIDDEN.exec(body))) {
            const value = p[5].trim();
            if (/^(none|0s?|auto)(\s*!important)?$/i.test(value)) continue;
            if (/^(transition|animation)-(timing-function|delay|fill-mode|iteration-count|direction)$/.test(p[2])) continue;
            const left = inside.filter(s => !ALLOWED.some(a => a.sel.test(s)));
            if (!left.length) continue;
            found++;
            fail(`css/wizard.css: ${left.join(", ")} { ${p[2]}: ${value} }`);
        }
        if (/transform\s*:[^;]*(translate3d|translateZ|perspective|rotate[XY]\()/.test(body)) {
            const left = inside.filter(s => !ALLOWED.some(a => a.sel.test(s)));
            if (left.length) { found++; fail(`css/wizard.css: a 3D transform on ${left.join(", ")}`); }
        }
    }
    if (!found) ok("no transition, animation, will-change or 3D transform on anything inside the canvas");

    let js = 0;
    for (const f of ["js/wizard.js", "js/wizard-map.js"]) {
        const src = read(f).replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
        for (const [re, what] of [[/\.animate\(/, ".animate()"], [/style\.(transition|animation|willChange)\b/, "style.transition/animation/willChange"],
            [/setProperty\(\s*["'](transition|animation|will-change)/, "setProperty(transition/animation/will-change)"]]) {
            if (re.test(src)) { js++; fail(`${f}: uses ${what}`); }
        }
    }
    if (!js) ok("js/wizard.js and js/wizard-map.js animate nothing through the style engine");

    // The two crash fixes that are not "nothing animates" are still in place.
    const raw = read("css/wizard.css");
    if (/@supports \(-webkit-touch-callout: none\)[\s\S]{0,300}stain-fine\.png/.test(raw) && /@media \(any-pointer: coarse\)[\s\S]{0,300}stain-fine\.png/.test(raw)) {
        ok("the stains are pictures on every touch screen and every iPad");
    } else fail("css/wizard.css: the stain PNGs are no longer swapped in for (any-pointer: coarse) and for iOS (-webkit-touch-callout)");
}

/* ---------- 2. live ---------- */

const LAYER_MAX = 4e6;      // css px; the frame is ~1M, the canvas ~25M
const EDGE = ["C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Microsoft/Edge/Application/msedge.exe"].find(p => fs.existsSync(p));
const PORT = 9300 + Math.floor(Math.random() * 400);
const SITE = "https://mazerats.net";
const SWAP = {
    "/css/wizard.css": ["css/wizard.css", "text/css"],
    "/js/wizard.js": ["js/wizard.js", "text/javascript"],
    "/js/wizard-map.js": ["js/wizard-map.js", "text/javascript"]
};
// A .js or .css path this checkout (or --ref) has: [file, type], else null.
function localAsset(pathname) {
    const file = decodeURIComponent(pathname).replace(/^\/+/, "");
    if (!/^[\w./-]+\.(js|css)$/.test(file) || file.includes("..")) return null;
    let there = false;
    if (REF) { try { require("child_process").execFileSync("git", ["cat-file", "-e", REF + ":" + file], { cwd: ROOT, stdio: "ignore" }); there = true; } catch (e) { there = false; } }
    else there = fs.existsSync(path.join(ROOT, file));
    return there ? [file, file.endsWith(".css") ? "text/css" : "text/javascript"] : null;
}
const PROVE = process.argv.includes("--prove");
const sleep = ms => new Promise(r => setTimeout(r, ms));

function cdp(wsUrl) {
    const ws = new WebSocket(wsUrl);
    let id = 0;
    const waiting = new Map();
    const listeners = [];
    ws.onmessage = ev => {
        const msg = JSON.parse(ev.data);
        if (msg.id && waiting.has(msg.id)) {
            const { resolve, reject } = waiting.get(msg.id);
            waiting.delete(msg.id);
            if (msg.error) reject(new Error(msg.error.message)); else resolve(msg.result);
        } else if (msg.method) listeners.forEach(l => l(msg));
    };
    const opened = new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
    return {
        opened,
        send: (method, params = {}, sessionId) => new Promise((resolve, reject) => {
            const n = ++id;
            waiting.set(n, { resolve, reject });
            ws.send(JSON.stringify({ id: n, method, params, ...(sessionId ? { sessionId } : {}) }));
        }),
        on: fn => listeners.push(fn),
        close: () => ws.close()
    };
}

// A made-up passage for the unlock to answer with: copies of real rooms and
// one real trail, given new ids and nudged, so the reveal has prints to step.
function fakeUnlock(publicMap) {
    const path0 = publicMap.paths.find(p => Array.isArray(p.points) && p.points.length >= 2 && p.from && p.to);
    const from = publicMap.rooms.find(r => r.id === path0.from) || publicMap.rooms[0];
    const to = publicMap.rooms.find(r => r.id === path0.to) || publicMap.rooms[1];
    const nudge = r => ({ ...r, id: r.id + "-guard", name: (r.name || "Room") + " (guard)", x: r.x + 0.6, y: r.y + 0.6, fromZoom: null, toZoom: null });
    const a = nudge(from), b = nudge(to);
    const trail = { ...path0, id: path0.id + "-guard", from: a.id, to: b.id, points: path0.points.map(([x, y]) => [x + 0.6, y + 0.6]), style: "walk", fromZoom: null, toZoom: null };
    return {
        ok: true,
        found: [{
            secret: { id: "guard-secret", code: "guardpass", name: "The guard's passage", message: "A test.", focusX: null, focusY: null, focusZoom: null, sequence: null, landing: null, followZoom: null, stepMs: null },
            rooms: [a, b],
            paths: [trail]
        }]
    };
}

async function liveCheck() {
    console.log("\n--- live: no map-sized composited layer, as a phone, a trackpad iPad and a computer ---");
    if (!EDGE) { fail("Microsoft Edge wasn't found; the live half needs it"); return; }
    if (typeof WebSocket !== "function") { fail("this Node has no WebSocket (needs Node 22+)"); return; }
    const publicMap = await (await fetch(SITE + "/.netlify/functions/wizard")).json();
    const unlockBody = JSON.stringify(fakeUnlock(publicMap));

    const profile = fs.mkdtempSync(path.join(os.tmpdir(), "wiz-layers-"));
    const edge = spawn(EDGE, ["--headless=new", `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`,
        "--no-first-run", "--no-default-browser-check", "about:blank"], { stdio: "ignore" });
    /* By the profile, not only by the pid (4 Dec 2026, the bug scan): the pid
       spawn hands back is a launcher that starts the real browser and exits,
       so taskkill /T found no tree under it and every run left nine Edge
       processes and its profile behind. Every msedge.exe whose command line
       names this run's profile, and no other, as tools/sweep.js does it;
       $PID is the PowerShell doing the closing, whose own line names it too. */
    const killEdge = () => {
        try { execFileSync("taskkill", ["/PID", String(edge.pid), "/T", "/F"], { stdio: "ignore" }); } catch (e) { /* already gone */ }
        const ps = `Get-CimInstance Win32_Process -Filter "Name='msedge.exe'" | Where-Object { $_.CommandLine -and $_.CommandLine.Contains('${path.basename(profile)}') -and $_.ProcessId -ne $PID -and $_.ProcessId -ne ${process.pid} } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }`;
        try { execFileSync("powershell", ["-NoProfile", "-NonInteractive", "-Command", ps], { stdio: "ignore", timeout: 30000 }); } catch (e) { /* nothing left */ }
    };
    try {
        let version = null;
        for (let i = 0; i < 50 && !version; i++) {
            try { version = await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); } catch (e) { await sleep(200); }
        }
        if (!version) { fail("Edge did not start"); return; }
        const browser = cdp(version.webSocketDebuggerUrl);
        await browser.opened;

        /* A throwaway tab first: the first page a fresh Edge opens reports no
           layer tree at all, and the check would pass by measuring nothing. */
        {
            const { targetId } = await browser.send("Target.createTarget", { url: "about:blank" });
            await sleep(300);
            await browser.send("Target.closeTarget", { targetId });
        }
        const profiles = [
            { tag: "iPad + trackpad (fine, 2x)", w: 1024, h: 768, dpr: 2, mobile: false, touch: false },
            { tag: "computer (1x)", w: 1280, h: 800, dpr: 1, mobile: false, touch: false },
            { tag: "iPhone (touch, 3x)", w: 393, h: 659, dpr: 3, mobile: true, touch: true },
        ];
        for (const prof of profiles) {
            const { targetId } = await browser.send("Target.createTarget", { url: "about:blank" });
            const { sessionId } = await browser.send("Target.attachToTarget", { targetId, flatten: true });
            const send = (m, p) => browser.send(m, p, sessionId);
            let biggest = { area: 0, at: "" };
            let heard = 0;
            let phase = "opening";
            const errors = [];
            browser.on(async msg => {
                if (msg.sessionId !== sessionId) return;
                if (msg.method === "LayerTree.layerTreeDidChange") {
                    heard++;
                    if (process.env.WIZ_DEBUG) console.log("      layers", (msg.params.layers || []).length, JSON.stringify((msg.params.layers || []).slice(0, 3)));
                    for (const l of msg.params.layers || []) {
                        if (!l.drawsContent) continue;
                        const area = l.width * l.height;
                        if (area > biggest.area) biggest = { area, at: `${phase} (${Math.round(l.width)}x${Math.round(l.height)})` };
                    }
                } else if (msg.method === "Runtime.exceptionThrown") {
                    errors.push(msg.params.exceptionDetails.exception ? msg.params.exceptionDetails.exception.description : msg.params.exceptionDetails.text);
                } else if (msg.method === "Fetch.requestPaused") {
                    const { requestId, request } = msg.params;
                    const u = new URL(request.url);
                    try {
                        if (request.method !== "GET" && request.method !== "HEAD") {
                            // Nothing but GETs reach the server. The unlock gets the made-up passage.
                            const body = /\/\.netlify\/functions\/wizard$/.test(u.pathname) ? unlockBody : "{}";
                            await send("Fetch.fulfillRequest", { requestId, responseCode: 200, responseHeaders: [{ name: "Content-Type", value: "application/json" }], body: Buffer.from(body).toString("base64") });
                        } else if (u.origin === SITE && (u.pathname === "/wizard" || u.pathname.startsWith("/wizard/")) && msg.params.resourceType === "Document") {
                            await send("Fetch.fulfillRequest", { requestId, responseCode: 200, responseHeaders: [{ name: "Content-Type", value: "text/html" }], body: Buffer.from(read("wizard.html")).toString("base64") });
                        } else if (u.origin === SITE && (SWAP[u.pathname] || localAsset(u.pathname))) {
                            /* Every same-site script and stylesheet this checkout has, not only the atlas's three (1 Dec 2026, the bug
                               scan): style.css, site.js, the skins and the countdown came from the deployed site, which can lag. */
                            const [file, type] = SWAP[u.pathname] || localAsset(u.pathname);
                            /* --prove plants the crash on purpose (a CSS fade on every
                               footprint, as the reveal had), to show this check fails on it. */
                            const text = read(file) + (PROVE && file === "css/wizard.css"
                                ? "@keyframes guard-prove { from { opacity: .2 } to { opacity: 1 } } .wiz-print { animation: guard-prove 1s infinite alternate !important; }"
                                : "");
                            await send("Fetch.fulfillRequest", { requestId, responseCode: 200, responseHeaders: [{ name: "Content-Type", value: type }], body: Buffer.from(text).toString("base64") });
                        } else await send("Fetch.continueRequest", { requestId });
                    } catch (e) { /* the page went away */ }
                }
            });
            await send("Fetch.enable", { patterns: [{ urlPattern: "*" }] });
            await send("Runtime.enable");
            await send("LayerTree.enable");
            await send("Emulation.setDeviceMetricsOverride", { width: prof.w, height: prof.h, deviceScaleFactor: prof.dpr, mobile: prof.mobile });
            await send("Emulation.setTouchEmulationEnabled", prof.touch ? { enabled: true, maxTouchPoints: 5 } : { enabled: false });
            if (prof.touch) {
                await send("Emulation.setEmitTouchEventsForMouse", { enabled: true, configuration: "mobile" });
                await send("Emulation.setEmulatedMedia", { features: [{ name: "pointer", value: "coarse" }, { name: "any-pointer", value: "coarse" }, { name: "hover", value: "none" }] });
            }
            const run = expr => send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true });

            await send("Page.enable");
            // In front, or a headless tab paints nothing and reports no layers.
            await send("Page.bringToFront");
            await send("Emulation.setFocusEmulationEnabled", { enabled: true });
            await send("Page.navigate", { url: SITE + "/wizard" });
            /* A fresh copy of the layer tree, now: Edge only sends one when the
               tree changes shape, and an animation that keeps the same layers
               sends nothing after its first frame. Turning the feed off and on
               sends the whole current tree. */
            const sample = async () => { await send("LayerTree.disable"); await send("LayerTree.enable"); await sleep(250); };
            await sleep(4500);
            await sample();
            const ready = (await run(`document.querySelectorAll(".wiz-room").length`)).result.value;
            if (!(ready > 0)) { fail(`${prof.tag}: the map did not draw (${ready} rooms)`); }

            phase = "zooming in";
            await run(`for (let i = 0; i < 3; i++) document.getElementById("wiz-zoom-in").click()`);
            for (let i = 0; i < 4; i++) { await sleep(120); await sample(); }
            phase = "zooming out across the bands";
            await run(`for (let i = 0; i < 5; i++) document.getElementById("wiz-zoom-out").click()`);
            for (let i = 0; i < 4; i++) { await sleep(120); await sample(); }

            phase = "a secret passage revealed";
            await run(`document.getElementById("wiz-stage").focus()`);
            for (const ch of "guardpass") {
                await send("Input.dispatchKeyEvent", { type: "keyDown", key: ch, text: ch, code: "Key" + ch.toUpperCase() });
                await send("Input.dispatchKeyEvent", { type: "keyUp", key: ch, code: "Key" + ch.toUpperCase() });
            }
            for (let i = 0; i < 16; i++) { await sleep(150); await sample(); }
            const revealed = (await run(`document.querySelectorAll(".wiz-room").length`)).result.value;
            if (process.env.WIZ_DEBUG) console.log("      animations", (await run(`document.getAnimations().length + " / prints " + document.querySelectorAll(".wiz-print").length`)).result.value);
            if (!(revealed > ready)) fail(`${prof.tag}: the made-up passage was not drawn (${ready} -> ${revealed} rooms), so the reveal was not tested`);

            if (!heard) fail(`${prof.tag}: Edge reported no layers, so nothing was measured`);
            const mb = Math.round(biggest.area * prof.dpr * prof.dpr * 4 / 1e6);
            if (biggest.area > LAYER_MAX) fail(`${prof.tag}: a composited layer of ${Math.round(biggest.area / 1e6 * 10) / 10}M css px while ${biggest.at}: about ${mb}MB on this screen`);
            else ok(`${prof.tag}: biggest composited layer ${Math.round(biggest.area / 1e3)}k css px (${biggest.at}), rooms ${ready} -> ${revealed}`);
            if (errors.length) fail(`${prof.tag}: page errors: ${errors.join(" | ").slice(0, 400)}`);
            await browser.send("Target.closeTarget", { targetId });
        }
        browser.close();
    } finally {
        killEdge();
        for (let i = 0; i < 5; i++) {
            await sleep(500);
            try { fs.rmSync(profile, { recursive: true, force: true }); break; } catch (e) { /* Edge may still hold a file; the OS temp folder clears it */ }
        }
    }
}

(async () => {
    staticCheck();
    if (!process.argv.includes("--static")) await liveCheck();
    console.log(failures ? `\n${failures} FAILED\n` : "\nall passed\n");
    process.exit(failures ? 1 : 0);
})().catch(e => { console.log("FAILED", e.stack); process.exit(1); });
