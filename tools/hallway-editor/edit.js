/* The hallway editor in the Warren: the editor's own page and code (publish.js makes edit.html from them), with the
   renderer running in this browser (renderer-worker.js) and the site's function standing in for the local server.
   Saving keeps a draft for admins only. Publish draws every square of the map here, sends the new ones to the site,
   and then the live page shows them, straight away, with no deploy. */
(function () {
    "use strict";
    window.HALLWAY_EDIT = true;
    const realFetch = window.fetch.bind(window), FN = "/.netlify/functions/hallway";
    const token = () => { try { return localStorage.getItem("mazerats_admin_token") || ""; } catch (e) { return ""; } };
    const admin = (o = {}) => ({ ...o, headers: { ...(o.headers || {}), "x-admin-token": token(), "Content-Type": "application/json" } });
    const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { "Content-Type": "application/json" } });
    if (!token()) { location.replace("/warren"); return; }

    /* ---------- a sign-in that has run out (8 Nov: Save just failed when the Warren session expired) ----------
       Any write the site refuses as signed out brings up a note on this page: sign in again in a new tab, and when the
       Warren's sign-in lands (it shares this page's storage) the note goes and whatever was refused is tried again.
       Nothing is lost meanwhile: the editor keeps its unsaved changes. */
    let signNote = null, retry = null;
    const signedOut = again => {
        retry = again || retry;
        if (signNote) return;
        signNote = document.createElement("div"); signNote.className = "signin-note"; signNote.setAttribute("role", "alertdialog"); signNote.setAttribute("aria-label", "Signed out");
        signNote.innerHTML = '<b>Your Warren sign-in has run out.</b><span>Your changes are still here. Sign in again and this tries again by itself.</span>';
        const go = document.createElement("button"); go.type = "button"; go.textContent = "Sign in again"; go.addEventListener("click", () => window.open("/warren", "_blank"));
        signNote.appendChild(go); document.body.appendChild(signNote);
    };
    const signedIn = () => { if (!signNote) return; signNote.remove(); signNote = null; const again = retry; retry = null; if (again) again(); };
    let lastToken = token();
    const tokenChanged = () => { const t = token(); if (t && t !== lastToken) { lastToken = t; signedIn(); } };
    window.addEventListener("storage", e => { if (e.key === "mazerats_admin_token") tokenChanged(); });
    window.addEventListener("focus", tokenChanged);
    /* (28 Nov scan) a write that never comes back is given up after a minute: Save said "Saving..." for good, and every later Save joined it,
       so nothing could be saved until a reload. It may have landed meanwhile, so the words say so; the next Save's own check sorts it out. */
    const WRITE_MS = 60000;
    const write = async (o, again) => {
        let r;
        try { r = await realFetch(FN, { ...admin(o), signal: AbortSignal.timeout(WRITE_MS) }); }
        catch (e) { if (e && e.name === "TimeoutError") return json({ error: "the site didn't answer for a minute, so it may or may not have gone through (Save again to make sure)" }, 504); throw e; }
        if (r.status === 401) signedOut(again);
        return r;
    };

    /* ---------- the renderers ---------- */
    /* up to 12 threads, two left for the page (28 Nov 2026, his: a 20-thread PC drew 6 squares at a time; each thread can take about 650MB while drawing) */
    const POOL = Math.max(1, Math.min(12, (navigator.hardwareConcurrency || 4) - 2)), workers = [], waiting = new Map();
    /* Each time of day draws in about 650MB, so a small machine does them fewer at a time */
    const AT_ONCE = Math.max(1, Math.min(POOL, Math.floor((navigator.deviceMemory || 8) / 2)));
    let nextId = 1, names = [], font = {}, difficulty = {}, byId = {}, started = null, namesFailed = false;
    const ask = (w, job) => new Promise((res, rej) => {
        const id = nextId++; waiting.set(id, { res, rej, w }); w.busy++; w.postMessage({ ...job, id });
    });
    /* one drawing thread: it reports its jobs back, and if it dies, its jobs fail rather than wait for ever */
    let startBase = null, art = null;      // art: the first thread's art, fetched and unpacked once and handed to every other (9 Nov scan, build 3)
    function makeWorker() {
        const w = new Worker("renderer-worker.js"); w.busy = 0; w.maps = new Set();
        w.onmessage = e => { const m = e.data, q = waiting.get(m.id); if (!q) return; waiting.delete(m.id); w.busy--; if (m.error) q.rej(new Error(m.error)); else q.res(m); };
        w.onerror = e => { console.error("renderer", e.message); w.dead = true; for (const [id, q] of waiting) if (q.w === w) { waiting.delete(id); q.rej(new Error("A drawing thread stopped: " + (e.message || "no reason given"))); } };
        return w;
    }
    /* a fresh one in place of one that's died, already told where its art is */
    function freshWorker() { const w = makeWorker(); workers.push(w); if (startBase) ask(w, { type: "start", base: startBase, names, art }).catch(() => { w.dead = true; }); return w; }
    const retire = w => { try { w.terminate(); } catch (e) { /* gone */ } w.dead = true; const i = workers.indexOf(w); if (i >= 0) workers.splice(i, 1); };
    function startWorkers() {
        if (started) return started;
        started = (async () => {
            try {
                const r = await realFetch("/.netlify/functions/rooms"), j = await r.json(), rooms = j.rooms || (Array.isArray(j) ? j : []);
                const clean = window.FurniParts.mazeName; names = rooms.filter(q => q && q.name).map(q => clean(q.name)).sort((a, c) => a.replace(/[^A-Za-z0-9]/g, "").toLowerCase().localeCompare(c.replace(/[^A-Za-z0-9]/g, "").toLowerCase()));
                for (const q of rooms) if (q && q.name && q.id) byId[q.id] = clean(q.name);      // its name now, for a door given it under an older one
                for (const q of rooms) if (q && q.name && q.difficulty) difficulty[clean(q.name)] = String(q.difficulty).toLowerCase().replace(/\s+/g, "-");
            } catch (e) { names = []; namesFailed = true; }
            const base = new URL(".", location.href).href;
            /* the first thread fetches the art; the rest are handed its copy, with no fetching of their own */
            const first = makeWorker(); workers.push(first);
            const a = await ask(first, { type: "start", base, names, wantArt: true });
            art = a.art; font = a.font || {}; startBase = base;
            for (let i = 1; i < POOL; i++) workers.push(makeWorker());
            await Promise.all(workers.slice(1).map(w => ask(w, { type: "start", base, names, art })));
        })();
        started.catch(() => { for (const w of workers.splice(0)) { try { w.terminate(); } catch (e) { /* gone */ } } started = null; });      // the next try starts clean
        return started;
    }
    const idle = () => { for (const w of workers.filter(q => q.dead)) retire(w); while (workers.length < POOL && startBase) freshWorker(); const alive = workers.filter(w => !w.dead); if (!alive.length) throw new Error("No drawing threads left. Reload to try again."); return alive.reduce((a, w) => (w.busy < a.busy ? w : a), alive[0]); };
    const pngOf = (w, h, d) => { const c = new OffscreenCanvas(w, h); c.getContext("2d").putImageData(new ImageData(new Uint8ClampedArray(d.buffer, d.byteOffset, d.length), w, h), 0, 0); return c.convertToBlob({ type: "image/png" }); };

    /* ---------- what the editor asks its server ---------- */
    const versions = new Map();
    async function sha(text) { const b = await crypto.subtle.digest("SHA-1", typeof text === "string" ? new TextEncoder().encode(text) : text); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join("").slice(0, 20); }
    let publishing = { running: false, at: 0, of: 0, error: null }, savedText = null, baseText = null;
    window.fetch = async function (url, opts) {
        const u = typeof url === "string" ? url : url.url;
        if (!u.startsWith("/api/")) return realFetch(url, opts);
        const q = new URL(u, location.href), p = q.pathname, method = (opts && opts.method) || "GET";
        if (p === "/api/map" && method === "GET") {
            /* Which copy to open. Only a real "there's nothing saved" moves on to the next: on a failed read the editor stops, or the next Save would overwrite a draft it never saw */
            let text = null, from = null;
            for (const what of ["draft", "map"]) {
                const r = await realFetch(`${FN}?what=${what}`, admin());
                if (r.status === 401) { location.replace("/warren"); return new Response("", { status: 401 }); }
                if (r.ok) { const t = await r.text(); if (t && t !== "null") { text = t; from = what; break; } }
                else if (r.status !== 404) throw new Error(`The saved map couldn't be read (${r.status}), so nothing was opened and nothing has changed.`);
            }
            /* A copy published from the local editor since then: yours to bring in, once, and never without asking */
            const staticMap = async () => { const r = await realFetch("../map.json", { cache: "no-cache" }); return r.text(); };
            if (text === null) { savedText = await staticMap(); return new Response(savedText, { status: 200 }); }
            try {
                const [here, there] = await Promise.all([realFetch("../manifest.json", { cache: "no-cache" }).then(r => r.json()), realFetch(`${FN}?what=live`).then(r => r.ok ? r.json() : null)]);
                const seen = localStorage.getItem("hallway-local-seen");
                if (here && here.publishedAt && here.version !== seen && (!there || here.publishedAt > there.publishedAt)) {
                    const t = await staticMap();
                    localStorage.setItem("hallway-local-seen", here.version);
                    if (JSON.stringify(JSON.parse(t)) !== JSON.stringify(JSON.parse(text)) && window.confirm("A newer map was published from the local editor. OK opens that one in place of the Warren's saved map (nothing changes for visitors until you Publish). Cancel keeps the Warren's.")) { baseText = text; savedText = t; return new Response(t, { status: 200 }); }
                }
            } catch (e) { /* the Warren's copy stands */ }
            savedText = text; return new Response(text, { status: 200 });
        }
        if (p === "/api/map") {
            const r = await write({ method: "POST", body: JSON.stringify({ action: "draft", map: JSON.parse(opts.body), base: await sha(baseText !== null ? baseText : savedText || ""), force: q.searchParams.get("force") === "1" || undefined }) }, () => { const b = document.getElementById("save"); if (b && !b.disabled) b.click(); });
            if (r.ok) { savedText = opts.body; baseText = null; }
            return r;
        }
        if (p === "/api/names") { await startWorkers(); return json({ names, from: namesFailed ? "archive, which isn't answering" : "live list", font, difficulty, byId }); }
        if (p === "/api/art") return json({ at: 0 });
        if (p === "/api/version") {
            await startWorkers();
            const o = JSON.parse(opts.body), text = JSON.stringify(o.map), v = await sha(text + (o.liftOpen ? "1" : "0") + JSON.stringify(o.cut || 0));
            if (!versions.has(v)) { versions.set(v, { text, liftOpen: !!o.liftOpen, cut: o.cut || null }); while (versions.size > 14) versions.delete(versions.keys().next().value); }
            const ver = versions.get(v); if (!ver.report) ver.report = (await ask(idle(), { type: "report", text, names })).report;
            return json({ v, report: ver.report, tile: 512 });
        }
        if (p === "/api/tile") {
            await startWorkers();
            const v = q.searchParams.get("v"), ver = versions.get(v); if (!ver) return new Response("", { status: 404 });
            const m = q.searchParams.get("m") || undefined, tx = Number(q.searchParams.get("tx")), ty = Number(q.searchParams.get("ty")), w = idle();
            if (opts && opts.signal && opts.signal.aborted) throw new DOMException("Aborted", "AbortError");
            if (!w.maps.has(v)) { w.maps.add(v); await ask(w, { type: "map", v, text: ver.text }); }
            /* with the same margin as Publish (9 Nov scan, renderer 4: without it tile 4,1 lost a stair-rail stub that's drawn from the square beside it) */
            const a = await ask(w, { type: "tile", v, x: tx * 512, y: ty * 512, w: 512, h: 512, light: m, liftOpen: ver.liftOpen, cut: ver.cut, names, pad: 96 });
            /* the thread has forgotten this map (it keeps 4): tell it again and ask once more, as Publish does (10 Nov scan b, server 3) */
            if (a.needMap) { await ask(w, { type: "map", v, text: ver.text }); const b = await ask(w, { type: "tile", v, x: tx * 512, y: ty * 512, w: 512, h: 512, light: m, liftOpen: ver.liftOpen, cut: ver.cut, names, pad: 96 }); if (b.needMap) { w.maps.delete(v); return new Response("", { status: 503 }); } return new Response(await pngOf(b.w, b.h, b.d), { status: 200, headers: { "Content-Type": "image/png" } }); }
            return new Response(await pngOf(a.w, a.h, a.d), { status: 200, headers: { "Content-Type": "image/png" } });
        }
        if (p === "/api/lift") { await startWorkers(); const a = await ask(idle(), { type: "lift", way: q.searchParams.get("way") || "oxblood", slide: Number(q.searchParams.get("slide")) || 0 }); return new Response(await pngOf(a.w, a.h, a.d)); }
        if (p === "/api/sign") {
            /* capped as the local server caps them (15 Nov scan, editor 6): a huge size would hang the drawing thread */
            const sq = Object.fromEntries(q.searchParams); for (const [k, hi] of [["w", 400], ["h", 200]]) if (sq[k] !== undefined) sq[k] = String(Math.max(0, Math.min(hi, Math.round(Number(sq[k]) || 0)))); if (sq.name) sq.name = sq.name.slice(0, 120);
            await startWorkers(); const a = await ask(idle(), { type: "sign", q: sq });return new Response(await pngOf(a.w, a.h, a.d), { headers: { "X-Anchor": a.cx + "," + a.cy } }); }
        if (p === "/api/publish") {
            if (method === "GET") return json(publishing);
            if (publishing.running) return json({ error: "Already publishing." }, 409);
            publish();
            return json(publishing);
        }
        return new Response("", { status: 404 });
    };
    /* Pictures the editor gives an address to: asked for the same way */
    window.hallwayApiImage = (img, url) => { window.fetch(url).then(r => r.blob()).then(b => { const was = img.src; img.src = URL.createObjectURL(b); if (was.startsWith("blob:")) URL.revokeObjectURL(was); }).catch(() => {}); };

    /* ---------- Publish: draw it all here, send what's new, then say so ---------- */
    const MOODS = ["day", "dusk", "night", "dawn"];
    async function publish() {
        publishing = { running: true, at: 0, of: 0, error: null };
        try {
            await startWorkers();
            if (!savedText) throw new Error("Save it first");
            const text = savedText, map = JSON.parse(text);      // one map all the way through, whatever's saved meanwhile
            let base = await sha(baseText !== null ? baseText : text);
            /* the local editor's copy, opened in place of the Warren's draft and published untouched, is made the draft first (28 Nov scan: the
               draft stayed the older map, so the next open showed that one, not what was live, and its next Save and Publish undid the local changes) */
            if (baseText !== null) {
                const r = await write({ method: "POST", body: JSON.stringify({ action: "draft", map, base }) });
                if (r.status === 409) throw new Error("This map has been saved from somewhere else since you opened it, so nothing was published. Reload to see that copy.");
                if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || "The local editor's copy couldn't be kept as the Warren's draft (" + r.status + "), so nothing was published.");
                if (savedText === text) baseText = null;
                base = await sha(text);
            }
            const ways = [...new Set([...map.levels, ...((map.gallery && map.gallery.levels) || [])].map(l => l.colour ? "hex:" + l.colour : l.way))];
            const known = new Set(((await (await realFetch(`${FN}?what=known`, admin())).json()).known) || []);
            /* The file holds two maps (12 Nov 2026): the Hallways, and the Events Gallery in its "gallery", each drawn on its own and the
               gallery's squares named "g:". Christmas from the data, as publish.js has it (9 Nov scan: garlands, the giant tree and i_swag
               didn't count), and the Basement's blackout with Christmas where the two meet, so its garlands and window snow go dark rather than vanish */
            const hallOnly = JSON.parse(text); delete hallOnly.gallery;
            const parts = [{ which: "hallway", m: hallOnly, pre: "" }, ...(map.gallery && (map.gallery.levels || []).length ? [{ which: "gallery", m: map.gallery, pre: "g:" }] : [])];
            for (const p of parts) {
                p.text = JSON.stringify(p.m);
                const hasXmas = window.FurniParts.hasXmas(p.m), xmasTiles = hasXmas ? window.FurniParts.xmasTiles(p.m) : new Set();
                p.onlyBasement = p.which === "gallery" ? new Set() : window.FurniParts.basementTiles(p.m);      /* the blackout is the Hallways' only (live-basement.js): no failing squares for the gallery (29 Nov scan, gallery 2) */
                p.failingX = [...p.onlyBasement].filter(k => xmasTiles.has(k)); p.xmasTiles = xmasTiles;
                p.DRAW = [...MOODS, ...(p.which === "gallery" ? [] : ["failing"]), ...(hasXmas ? MOODS.map(m => m + "+x") : []), ...(p.failingX.length ? ["failing+x"] : [])];
            }
            while (workers.length < POOL) freshWorker();
            const tiles = {}, lift = {}, sent = new Map();      // each picture by its name, to send again if another publish tidied it away meanwhile
            const send = async (blob) => {
                const buf = await blob.arrayBuffer(), hash = await sha(buf); sent.set(hash, blob);
                if (!known.has(hash)) {
                    let s = ""; const b = new Uint8Array(buf); for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode.apply(null, b.subarray(i, i + 8192));
                    const r = await write({ method: "POST", body: JSON.stringify({ action: "tile", hash, png: btoa(s) }) });
                    if (!r.ok) throw new Error("A picture wouldn't send: " + r.status);
                    known.add(hash);
                }
                return hash;
            };
            /* Square by square, every thread at once: each square is drawn with a margin round it, so what stands just outside it still shades it, and the result is the same picture as drawing the whole map at once (checked for day and night, 9 Nov). Small, so memory stays low */
            const PAD = 96, v = "publish-" + Date.now(), jobs = [];
            for (const p of parts) {
                const rect = p.m.rect || map.rect, squares = []; p.v = v + "-" + p.which;
                for (let ty = Math.floor(rect.y / 512) - 1; ty <= Math.floor((rect.y + rect.h) / 512) + 1; ty++) for (let tx = Math.floor(rect.x / 512) - 1; tx <= Math.floor((rect.x + rect.w) / 512) + 1; tx++) squares.push(tx + "," + ty);
                for (const light of p.DRAW) { const want = light === "failing" ? [...p.onlyBasement] : light === "failing+x" ? p.failingX : light.includes("+x") ? [...p.xmasTiles] : squares; for (const key of want) jobs.push([light, key, p]); }
            }
            publishing.of = jobs.length + ways.length * 7;      // each colourway counts its six lift frames and one more (14 Nov scan: it read "21 of 19")
            const blank = d => { for (let k = 0; k < d.length; k += 4) if ((d[k] || d[k + 1] || d[k + 2]) && !(d[k] === 7 && d[k + 1] === 6 && d[k + 2] === 10)) return false; return true; };
            const solid = d => { const o = new Uint8Array(d.length); o.set(d); for (let k = 0; k < o.length; k += 4) { if (o[k] === 7 && o[k + 1] === 6 && o[k + 2] === 10) o[k] = o[k + 1] = o[k + 2] = 0; o[k + 3] = 255; } return o; };
            const crew = []; for (let n = 0; n < POOL; n++) crew.push(freshWorker());
            let next = 0;
            try {
                await Promise.all(crew.map(async w => {
                    for (const p of parts) await ask(w, { type: "map", v: p.v, text: p.text });
                    while (next < jobs.length) {
                        const [light, key, p] = jobs[next++], [tx, ty] = key.split(",").map(Number);
                        let a = await ask(w, { type: "tile", v: p.v, x: tx * 512, y: ty * 512, w: 512, h: 512, light, names, pad: PAD });
                        if (a.needMap) { await ask(w, { type: "map", v: p.v, text: p.text }); a = await ask(w, { type: "tile", v: p.v, x: tx * 512, y: ty * 512, w: 512, h: 512, light, names, pad: PAD }); }
                        publishing.at++;
                        if (blank(a.d)) continue;
                        tiles[p.pre + light + "|" + key] = await send(await pngOf(512, 512, solid(a.d)));
                    }
                }));
            } finally { for (const w of crew) retire(w); }
            /* the failing lights and Christmas only where there's something under them (failing+x goes by the failing square) */
            /* the plain failing squares first, then the +x ones, so a failing+x square never outlives the failing one it goes by (14 Nov scan) */
            for (const xmasPass of [false, true]) for (const k of Object.keys(tiles)) { const m = /^(g:)?(failing|[a-z]+\+x)\|(.*)$/.exec(k); if (!m || m[2].endsWith("+x") !== xmasPass) continue; const plain = (m[1] || "") + (m[2] === "failing" ? "night" : m[2].replace("+x", "")) + "|" + m[3]; if (!tiles[plain]) delete tiles[k]; }
            for (const k of Object.keys(tiles)) { if (k.includes("+x|") && tiles[k] === tiles[k.replace("+x", "")]) delete tiles[k]; }
            for (const way of ways) {
                for (let f = 0; f < 6; f++) { publishing.at++; const a = await ask(idle(), { type: "lift", way, slide: f / 5 }); lift[encodeURIComponent(way).replace(/%/g, "_") + "-" + f + ".png"] = await send(await pngOf(a.w, a.h, a.d)); }
                publishing.at++;
            }
            /* in one order whatever thread finished first, as publish.js does (28 Nov scan): the site names a publish by its map and this list, so
               the same map published twice went live as a new version each time */
            const inOrder = o => Object.fromEntries(Object.keys(o).sort().map(k => [k, o[k]]));
            const manifest = { tile: 512, moods: MOODS, tiles: inOrder(tiles), lift: inOrder(lift) };
            const publishNow = () => write({ method: "POST", body: JSON.stringify({ action: "publish", map, base, manifest }) });
            let r = await publishNow();
            /* (10 Nov scan, server finding 9) a picture this publish counted as already there was tidied away by another publish meanwhile: sent again, once */
            if (r.status === 400) { const why = String((await r.clone().json().catch(() => ({}))).error || ""), m = /A picture is missing: ([a-f0-9]{20})/.exec(why); if (m && sent.has(m[1])) { for (const [h, b] of sent) { known.delete(h); await send(b); } r = await publishNow(); } }
            if (r.status === 409) throw new Error("This map has been saved from somewhere else since you opened it, so nothing was published. Reload to see that copy.");
            if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || "The site wouldn't take it: " + r.status);
            publishing = { running: false, at: 0, of: 0, error: null };
        } catch (e) {
            console.error(e);
            /* the browser's own words for a dropped connection are "Failed to fetch" (28 Nov scan): said plainly, as Save says it */
            const dropped = e && e.name === "TypeError" && /fetch|network|load failed/i.test(e.message || "");
            publishing = { running: false, at: 0, of: 0, error: dropped ? "the site isn't answering (is the connection down?), so it may not have gone live" : e.message || "It stopped." };
        }
    }
})();
