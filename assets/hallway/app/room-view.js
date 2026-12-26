/* The maze rooms: one small room floating in the dark, drawn live in the page from art/rooms/, walked as in the hallway, its
   ledger and albums opened by walking up to them. Used by the walk, by the Warren's editor and by the site's page. A room is
     { w, h, floor: "slate" | "wood", items: [...] }
   and a maze, what makes it this maze's: its name, its pictures and write-up. Nothing here is pre-drawn per maze, so an edit in
   the archive shows the next time you come in. */
(function () {
    "use strict";
    const ART = "art/rooms/", WALL_H = 112, SLAB = 12;
    const BOOK_ROTA = ["oxblood", "navy", "plum", "ochre", "teal", "green", "black"];
    let index = null, ready = null;
    const imgs = new Map();
    /* a picture arriving repaints whatever shows rooms: the Rooms editor (onArt) and a room being walked, which no longer repaints every frame */
    const artWatchers = new Set(), artArrived = () => { if (RoomView.onArt) RoomView.onArt(); for (const f of artWatchers) f(); };
    /* a picture, asked for again after 2, 4, 8, 16, 32 and 60 s if it fails (26 Dec 2026, the bug scan): it was missing till a reload */
    const picture = src => { const i = new Image(); let n = 0; i.onload = artArrived; i.addEventListener("error", () => { if (n < 6) setTimeout(() => { i.src = src; }, Math.min(60e3, 2000 * 2 ** n++)); }); i.src = src; return i; };
    /* stands in for one that has failed, till it comes: drawing a broken picture throws, and that stopped the whole room, your Habbo too */
    const NONE = new Image();
    /* where each hallway sprite sits: a failed read is asked again behind the room, which doesn't wait for it */
    const readRegs = n => fetch("art/regs.json").then(q => q.ok ? q.json() : Promise.reject(new Error("regs.json: " + q.status))).then(j => { RoomView.regs = j; if (n) artArrived(); }).catch(() => { setTimeout(() => readRegs(n + 1), Math.min(60e3, 2000 * 2 ** n)); });
    const img = n => { let i = imgs.get(n); if (!i) { i = picture(ART + n + ".png"); imgs.set(n, i); } return i.complete && !i.naturalWidth ? NONE : i; };
    const load = () => ready || (ready = fetch(ART + "index.json").then(r => r.json()).then(async j => {
        index = j;
        const names = [...Object.keys(j.sprites), "lamp", "lampglow", "rug-round", "slate", "window-l", "window-r"];
        for (const i of [1, 2, 3, 4, 5, 6, 19, 20, 21, 22, 23, 24, 25, 26, 27]) names.push("shelf" + i);
        await readRegs(0);
        await Promise.all(names.map(n => new Promise(res => { const i = img(n); if (i.complete) res(); else { i.addEventListener("load", res, { once: true }); i.addEventListener("error", res, { once: true }); } })));
        slate = (() => { const c = document.createElement("canvas"); c.width = 64; c.height = 32; const x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(img("slate"), 0, 0); return x.getImageData(0, 0, 64, 32).data; })();
    }).catch(e => { ready = null; throw e; }));      // a failed read is asked again next time (4 Dec 2026, the bug scan): kept, one blip left every room undrawn for the visit
    let slate = null;

    /* ---------- the shell: floor, slab and walls, pixel for pixel, kept for each size and floor ---------- */
    const mod = (a, n) => ((a % n) + n) % n;
    const hash = (a, b) => { let h = (a * 374761393 + b * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return (h ^ (h >>> 16)) >>> 0; };
    function stoneAt(u, up) {
        const row = Math.floor(up / 9), j = mod(up, 9), uu = u + (row % 2 ? 9 : 0), n = Math.floor(uu / 18), i = mod(uu, 18);
        const t = (hash(n, row) % 9) - 4;
        if (j === 8 || i === 0) return [86, 101, 94];
        if (j === 7 || i === 1) return [41, 50, 47];
        const d = j === 0 && hash(n + 3, row) % 3 === 0 ? 5 : 0;
        return [62 + t - d, 75 + t - d, 71 + t - d];
    }
    const PLANK = [[52, 28, 22], [46, 24, 19], [58, 31, 24], [49, 26, 20], [43, 22, 18]];
    function plankAt(u, v) {
        const row = Math.floor(v * 2), off = mod(row, 2) ? 1.5 : 0, along = (u + off) / 3, n = Math.floor(along), fv = v * 2 - row, fu = along - n;
        if (fv < .09 || fu < .018) return [24, 12, 9];
        const t = PLANK[mod(n * 7 + row * 3, 5)], g = mod(Math.floor(u * 16) * 13 + row * 5, 11) === 0 ? -4 : 0;
        return [t[0] + g, t[1] + g, t[2] + g];
    }
    function slateAt(u, v) {
        const a = mod(u, 2), b = mod(v, 2), x = mod(Math.floor((a - b) * 16) + 32, 64), y = mod(Math.floor((a + b) * 8) + 16, 32), p = (y * 64 + x) * 4;
        return slate ? [slate[p], slate[p + 1], slate[p + 2]] : [70, 72, 72];
    }
    const floorAt = kind => kind === "wood" ? plankAt : slateAt;
    /* Screen place of a point on the floor, in a room's own picture */
    const MARGIN = 8;
    const originOf = r => ({ ox: r.h * 16 + MARGIN, oy: WALL_H + MARGIN + 24 });
    const sizeOf = r => ({ w: (r.w + r.h) * 16 + MARGIN * 2, h: WALL_H + (r.w + r.h) * 8 + SLAB + MARGIN * 2 + 24 });
    const scr = (r, x, y, z) => { const o = originOf(r); return [o.ox + Math.round((x - y) * 16), o.oy + Math.round((x + y) * 8 - (z || 0))]; };
    const shells = new Map();
    /* the staff corridors' walls: skirting, a painted plate dado, a rail, Rooms stone above */
    function staffWall(u, z, k) { if (z < 4) return [24 * k, 22 * k, 21 * k]; if (z < 8) return [46 * k, 42 * k, 40 * k]; if (z < 9) return [24, 20, 18]; if (z < 40) { const pl = mod(u, 32), iz = Math.floor(z); if (pl < 1) return [26 * k, 30 * k, 30 * k]; if (pl < 2) return [84 * k, 96 * k, 94 * k]; if ((pl < 4 || pl > 29) && (iz === 13 || iz === 23 || iz === 33)) return [172 * k, 176 * k, 170 * k]; if ((pl < 4 || pl > 29) && (iz === 12 || iz === 22 || iz === 32)) return [28 * k, 30 * k, 30 * k]; return [64 * k, 76 * k, 74 * k]; } if (z < 42) return [34, 30, 28]; if (z < 43) return [104 * k, 100 * k, 94 * k]; if (z >= WALL_H - 2) return [120 * k, 116 * k, 108 * k]; const row = Math.floor(z / 8), off = row % 2 ? 12 : 0, a = mod(u + off, 24); if (mod(z, 8) < 1 || a < 1) return [38 * k, 36 * k, 34 * k]; const n = mod(Math.floor((u + off) / 24) * 7 + row * 3, 5), t = [78, 84, 74, 88, 70][n]; return [t * k, t * .97 * k, t * .92 * k]; }
    function shell(r) {
        const key = r.w + "x" + r.h + r.floor + (r.walls || ""); let c = shells.get(key); if (c) return c;
        const s = sizeOf(r), o = originOf(r); c = document.createElement("canvas"); c.width = s.w; c.height = s.h;
        const x = c.getContext("2d"), im = x.createImageData(s.w, s.h), d = im.data, floor = floorAt(r.floor);
        const set = (X, Y, col) => { if (X < 0 || Y < 0 || X >= s.w || Y >= s.h) return; const p = (Y * s.w + X) * 4; d[p] = col[0]; d[p + 1] = col[1]; d[p + 2] = col[2]; d[p + 3] = 255; };
        const has = (u, v) => u >= 0 && v >= 0 && u < r.w && v < r.h;
        for (let Y = 0; Y < s.h; Y++) for (let X = 0; X < s.w; X++) {
            const dx = (X + .5 - o.ox) / 16, dy = (Y + .5 - o.oy) / 8, u = (dx + dy) / 2, v = (dy - dx) / 2;
            if (has(u, v)) { set(X, Y, floor(u, v)); continue; }
            for (let k = 1; k <= SLAB; k++) {
                const d2 = (Y - k + .5 - o.oy) / 8, u2 = (dx + d2) / 2, v2 = (d2 - dx) / 2;
                if (has(u2, v2)) { const t = k === 1 ? 92 : k === 2 ? 66 : 40, right = dx > (r.w - r.h) / 2; set(X, Y, right ? [t * .62, t * .6, t * .6] : [t, t * .96, t * .94]); break; }
            }
        }
        const wallPx = (face, u, up, X, Y) => {
            if (r.walls === "staff") { set(X, Y, staffWall(u, up, face === "r" ? .74 : 1)); return; }
            let c0 = stoneAt(u, up); const k = face === "r" ? .74 : 1; c0 = [c0[0] * k, c0[1] * k, c0[2] * k];
            if (up < 2) c0 = [20, 16, 15]; else if (up < 7) c0 = [46, 42, 40]; else if (up < 8) c0 = [28, 24, 22];
            if (up >= WALL_H - 3) c0 = up >= WALL_H - 1 ? [120, 116, 108] : [86, 82, 76];
            set(X, Y, c0);
        };
        for (let i = 0; i < r.h * 16; i++) { const X = o.ox - 1 - i, b = o.oy + Math.floor((i + 1) / 2); for (let up = 0; up < WALL_H; up++) wallPx("l", r.h * 16 - i, up, X, b - up); }
        for (let i = 0; i < r.w * 16; i++) { const X = o.ox + i, b = o.oy + Math.floor((i + 1) / 2); for (let up = 0; up < WALL_H; up++) wallPx("r", i, up, X, b - up); }
        const eL = scr(r, 0, r.h), eR = scr(r, r.w, 0);
        for (let k = 0; k < 6; k++) { for (let up = 0; up < WALL_H; up++) { set(eL[0] - 1 - k, eL[1] + (k >> 1) - up, [30, 30, 30]); set(eR[0] + k, eR[1] - (k >> 1) + 1 - up, [24, 24, 24]); } set(eL[0] - 1 - k, eL[1] + (k >> 1) - WALL_H, [130, 126, 118]); set(eR[0] + k, eR[1] - (k >> 1) + 1 - WALL_H, [120, 116, 108]); }
        x.putImageData(im, 0, 0); if (slate || r.floor === "wood") shells.set(key, c); return c;      // a slate floor drawn before its pattern came in is flat grey: not kept
    }

    /* ---------- what's where ---------- */
    const STAFF = ["st_pipes", "st_boiler", "st_duct", "st_vent", "st_ventx", "st_fan", "st_cabinet", "st_light_bulkhead", "st_light_pendant", "st_light_batten", "st_light_caged", "st_light_work"], STAFF_FLAT = new Set(["st_grate", "st_hazard"]), STAFF_SOFT = new Set(["st_pipes", "st_duct", "st_vent", "st_ventx", "st_fan", "st_light_bulkhead", "st_light_pendant", "st_light_batten", "st_light_caged"]);
    const FURNI = { table: "table", globe: "globe", chair4: "chair4", chair6: "chair6", stool: "stool", crate: "crate", barrel: "barrel", cupboard: "cupboard", candelabra: "candelabra" }; for (const k of [...STAFF, ...STAFF_FLAT]) FURNI[k] = k;
    const isWall = it => it.k === "frame" || it.k === "window" || it.k === "painting" || it.k === "sconce";
    const isRug = it => it.k === "rug" || it.k === "rugRound" || STAFF_FLAT.has(it.k);
    const Parts = () => window.FurniParts;
    const hallPiece = it => ({ k: it.p, x: it.x, y: it.y, rot: it.rot, len: it.len });
    function footprint(it) {
        if (it.k === "hall") { const t = Parts().tiles(hallPiece(it)), xs = t.map(q => q[0]), ys = t.map(q => q[1]), x0 = Math.min(...xs), y0 = Math.min(...ys); return [x0, y0, Math.max(...xs) - x0 + 1, Math.max(...ys) - y0 + 1]; }
        if (it.k === "shelf") return it.axis === "y" ? [it.x, it.y, 1, it.n] : [it.x, it.y, it.n, 1];
        if (it.k === "album" || it.k === "ledger") return [it.x, it.y, 2, 2];
        if (it.k === "lamp") return [it.x, it.y, 1, 1];
        const s = index && index.sprites[FURNI[it.k]]; if (s) return it.flip ? [it.x, it.y, s.fy, s.fx] : [it.x, it.y, s.fx, s.fy];
        return null;
    }
    const inFoot = (f, x, y) => f && x >= f[0] && y >= f[1] && x < f[0] + f[2] && y < f[1] + f[3];
    /* You come in and go out over the middle two tiles of a near edge, whichever faces the hallway door you used */
    /* ... or wherever along it the layout puts it (exitAt: { y, x }, the first of the two tiles; 8 Nov 2026, his: the arrows "should be moveable by me") */
    const exitAt = (r, edge) => { const len = edge === "y" ? r.w : r.h, own = r.exitAt && Number.isInteger(r.exitAt[edge]) ? r.exitAt[edge] : null; return Math.max(0, Math.min(len - 2, own === null ? (len >> 1) - 1 : own)); };
    const exitTiles = (r, edge) => { if (edge === "y") { const a = exitAt(r, "y"); return [[a, r.h - 1], [a + 1, r.h - 1]]; } const a = exitAt(r, "x"); return [[r.w - 1, a], [r.w - 1, a + 1]]; };
    /* the arrow's 2x2: the two you leave by, and the two inside them. Nothing may stand on it */
    const arrowTiles = (r, edge) => { const e = exitTiles(r, edge); return edge === "y" ? [...e, [e[0][0], e[0][1] - 1], [e[1][0], e[1][1] - 1]] : [...e, [e[0][0] - 1, e[0][1]], [e[1][0] - 1, e[1][1]]]; };
    const solidSet = r => { const s = new Set(); for (const it of r.items) { if (isWall(it) || isRug(it) || STAFF_SOFT.has(it.k)) continue; const f = footprint(it); if (f) for (let x = f[0]; x < f[0] + f[2]; x++) for (let y = f[1]; y < f[1] + f[3]; y++) s.add(x + "," + y); } return s; };

    /* ---------- a maze's own things ---------- */
    const SITE = (window.HALLWAY_PLAY || window.HALLWAY_EDIT) ? "" : "https://mazerats.net";
    const picUrl = u => { if (!u) return null; if (/^https?:/.test(u)) return u; const p = u.startsWith("/") ? u : "/" + u.split("/").map(encodeURIComponent).join("/"); return SITE + p; };
    function mazeFacts(m) {
        const g = (m.gallery || []).filter(p => p && p.image && !p.oldVersion);
        const seen = new Set(), wall = [];
        const add = (p, label) => { if (p && p.image && !seen.has(p.image)) { seen.add(p.image); wall.push({ url: picUrl(p.image), label: p.label || label || "" }); } };
        add(m.entrance, "The entrance"); const ent = wall[0] || null; add(m.finish, "The finish"); const fin = m.finish && m.finish.image ? wall[wall.length - 1] : null;
        const all = [...g.map(p => ({ url: picUrl(p.image), label: p.label || "" })), ...(m.relatedImages || []).filter(p => p && p.image).map(p => ({ url: picUrl(p.image), label: p.label || "Related" }))];
        const rest = all.filter(p => !wall.some(w => w.url === p.url));
        /* wall slots: 0 the entrance, 1 the finish, then the gallery. Mazes without one fall back on the next picture */
        const slots = []; slots[0] = ent || rest[0] || null; slots[1] = fin || (ent ? rest[0] : rest[1]) || null; const used = new Set(slots.filter(Boolean).map(p => p.url)); let n = 2; for (const p of rest) if (!used.has(p.url)) slots[n++] = p;
        return { name: String(m.name || "").trim(), m, slots, pictures: [...wall.filter(w => !all.some(a => a.url === w.url)), ...all] };
    }
    /* Which picture each frame shows: its own slot's, unless a frame before it already shows that one, when it takes the first picture
       no frame wants. So a room never shows one picture twice while the maze has others (29 Nov visual scan 5: 16 x 8 layout 3 has two
       frames on slot 0, and the big left one repeated the entrance). A frame with nothing left over stays bare, as one past the pictures does */
    function framePic(r, facts, it) {
        if (!facts) return null;
        const frames = r.items.filter(q => q.k === "frame"), claimed = new Set(), got = new Map();
        for (const f of frames) { const p = facts.slots[f.slot]; if (p && !claimed.has(p.url)) { claimed.add(p.url); got.set(f, p); } }
        const spare = facts.slots.filter(p => p && !claimed.has(p.url));
        for (const f of frames) if (!got.has(f) && facts.slots[f.slot] && spare.length) got.set(f, spare.shift());
        return got.get(it) || null;
    }
    const wallPics = new Map();
    function wallPic(url) { let i = wallPics.get(url); if (!i) { i = picture(url); wallPics.set(url, i); } return i; }
    /* The albums a maze needs: a stretch of pictures to each table it has */
    function albumsOf(r, facts) {
        const tables = r.items.filter(it => it.k === "album"); if (!facts || !tables.length) return new Map();
        const pics = facts.pictures; if (!pics.length) return new Map();      // no album that opens blank (15 Nov scan, rooms 20)
        const wanted = Math.min(tables.length, Math.max(1, Math.ceil(pics.length / 25))), each = Math.ceil(pics.length / wanted) || 1, out = new Map();
        for (let i = 0; i < wanted; i++) out.set(tables[i], { n: i, of: wanted, from: i * each, pics: pics.slice(i * each, (i + 1) * each), colour: BOOK_ROTA[(hash(facts.name.length, i) + i) % BOOK_ROTA.length] });
        return out;
    }

    /* ---------- drawing ---------- */
    function mirrored(ctx, im, x, y, flip) { if (!flip) { ctx.drawImage(im, x, y); return; } ctx.save(); ctx.translate(x + im.naturalWidth, y); ctx.scale(-1, 1); ctx.drawImage(im, 0, 0); ctx.restore(); }
    /* a turned piece is the client's own mirrored about its tile, as the game does it */
    /* nothing until art/rooms/index.json is in, and nothing for a piece it doesn't list: a staff corridor opened from behind a peeled
       poster before any maze door threw here on every frame and stayed black (29 Nov scan, rooms) */
    function spriteAt(ctx, name, r, x, y, z, flip) { const s = index && index.sprites[name]; if (!s) return; const p = scr(r, x, y, z || 0), ax = flip ? s.w - s.ax - 32 : s.ax; mirrored(ctx, img(name), p[0] - 16 - ax, p[1] + 8 - s.ay, flip); }
    const hallImgs = new Map();
    const hallImg = n => { let i = hallImgs.get(n); if (!i) { i = picture(n); hallImgs.set(n, i); } return i; };
    const TALL_BY = 64;
    function drawHall(ctx, r, it) {
        if (it.p === "trophy") { const fp = window.FLOOR_PIECES && window.FLOOR_PIECES.trophy, i = hallImg("art/wall/i_trophy.png"), m = scr(r, it.x + .25, it.y + .25); if (fp && i.complete && i.naturalWidth) ctx.drawImage(i, m[0] - fp.ox, m[1] - fp.oy); return; }
        if (it.p === "lamp") { const m = scr(r, it.x + .5, it.y + .5), i = hallImg("art/lamp-" + (it.style || "hotel") + ".png"); if (i.complete && i.naturalWidth) ctx.drawImage(i, m[0] - 40, m[1] - 96); return; }
        const regs = RoomView.regs; if (!regs) return;
        const list = Parts().parts(hallPiece(it)).sort((a, b) => (a.x + a.y) - (b.x + b.y));
        for (const q of list) for (const n of q.names) {
            const reg = regs.hall[n], i = hallImg("art/hall/hh_room_hallway/" + n + ".png"); if (!reg || !i.complete || !i.naturalWidth) continue;
            const a = scr(r, q.x, q.y), lx = a[0] - 16, ly = a[1] + 8, x0 = q.flip ? lx + 32 + reg[0] - i.naturalWidth : lx - reg[0], y0 = ly - reg[1];
            if (it.p === "pillartall") { const m = i.naturalHeight >> 1; ctx.drawImage(i, 0, 0, i.naturalWidth, m, x0, y0 - TALL_BY, i.naturalWidth, m); ctx.drawImage(i, 0, m, i.naturalWidth, 1, x0, y0 - TALL_BY + m, i.naturalWidth, TALL_BY); ctx.drawImage(i, 0, m, i.naturalWidth, i.naturalHeight - m, x0, y0 + m, i.naturalWidth, i.naturalHeight - m); continue; }
            mirrored(ctx, i, x0, y0, q.flip);
        }
    }
    function drawItem(ctx, r, it, albums) {
        if (it.z) { ctx.save(); ctx.translate(0, -it.z); drawFloorThing(ctx, r, it, albums); ctx.restore(); return; }
        drawFloorThing(ctx, r, it, albums);
    }
    function drawFloorThing(ctx, r, it, albums) {
        if (it.k === "hall") return drawHall(ctx, r, it);
        if (it.k === "shelf") {
            for (let i = 0; i < it.n; i++) {
                if (it.axis === "x") { const k = i === 0 ? 1 : i === it.n - 1 ? 6 : 2 + ((i - 1) % 4), s = scr(r, it.x + i, it.y); ctx.drawImage(img("shelf" + k), s[0] - 16, s[1] + 16 - 74); }
                else { const k = i === 0 ? 27 : i === it.n - 1 ? 19 : 26 - ((i - 1) % 7), s = scr(r, it.x, it.y + i); ctx.drawImage(img("shelf" + k), s[0] - 16 + (k === 19 ? -2 : 0), s[1] + 16 - 74); }
            }
            return;
        }
        if (it.k === "album" || it.k === "ledger") {
            spriteAt(ctx, "table", r, it.x, it.y, 0, it.flip);
            const a = albums && albums.get(it), book = it.k === "ledger" ? "ledger" : a ? "book-" + a.colour : albums ? null : "book-oxblood";
            const sp = book && index && index.sprites[book];
            if (sp) { const c = scr(r, it.x + 1, it.y + 1); mirrored(ctx, img(book), c[0] - (sp.w >> 1), c[1] - 13 - (sp.h >> 1) - 2, it.flip); }
            return;
        }
        if (it.k === "lamp") { const s = scr(r, it.x + .5, it.y + .5); ctx.drawImage(img("lamp"), s[0] - 7, s[1] - 40); return; }
        if (FURNI[it.k]) spriteAt(ctx, FURNI[it.k], r, it.x, it.y, 0, it.flip);
    }
    function lampGlows(ctx, r) { for (const it of r.items) if (it.k === "lamp") { const s = scr(r, it.x + .5, it.y + .5, it.z || 0); ctx.globalCompositeOperation = "lighter"; ctx.drawImage(img("lampglow"), s[0] - 32, s[1] - 61); ctx.globalCompositeOperation = "source-over"; } }
    function drawRugs(ctx, r) {
        for (const it of r.items) {
            if (STAFF_FLAT.has(it.k)) { spriteAt(ctx, it.k, r, it.x, it.y, 0, it.flip); continue; }
            if (it.k === "rugRound") { const s = scr(r, it.x + .5, it.y + .5); ctx.drawImage(img("rug-round"), s[0] - 53, s[1] - 27); continue; }
            if (it.k !== "rug") continue;
            const W = it.w, H = it.h, band = (d, col) => { const a = scr(r, it.x + d, it.y + d), b = scr(r, it.x + W - d, it.y + d), c = scr(r, it.x + W - d, it.y + H - d), e = scr(r, it.x + d, it.y + H - d); ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(c[0], c[1]); ctx.lineTo(e[0], e[1]); ctx.closePath(); ctx.fill(); };
            band(0, "#400a0c"); band(.06, "#b08434"); band(.13, "#601012"); band(.28, "#b08434"); band(.34, "#7a1618");
        }
    }
    /* a picture on the wall stays a photograph: smooth, on the wall's own slant */
    const FRAME = 3;
    function drawFrame(ctx, r, it, facts, zoomNow) {
        const c = it.wall === "l" ? scr(r, 0, it.at) : scr(r, it.at, 0), W = it.w + FRAME * 2, Hh = it.h + FRAME * 2, sl = it.wall === "l" ? -.5 : .5;
        const entry = facts ? framePic(r, facts, it) : { none: true }; if (facts && !entry) return;
        ctx.save(); ctx.transform(1, sl, 0, 1, c[0] - W / 2, c[1] - it.up - Hh);
        ctx.fillStyle = "rgba(0,0,0,.35)"; ctx.fillRect(2, 2, W, Hh);
        ctx.fillStyle = "#1e1008"; ctx.fillRect(0, 0, W, Hh); ctx.fillStyle = "#3a2212"; ctx.fillRect(1, 1, W - 2, Hh - 2); ctx.fillStyle = "#bc9448"; ctx.fillRect(FRAME - 1, FRAME - 1, it.w + 2, it.h + 2); ctx.fillStyle = "#0b0a08"; ctx.fillRect(FRAME, FRAME, it.w, it.h);
        if (entry && entry.url) { const i = wallPic(entry.url); if (i.complete && i.naturalWidth) { const ar = it.w / it.h, sar = i.naturalWidth / i.naturalHeight, cw = sar > ar ? i.naturalHeight * ar : i.naturalWidth, ch = sar > ar ? i.naturalHeight : i.naturalWidth / ar; ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high"; ctx.drawImage(i, (i.naturalWidth - cw) / 2, (i.naturalHeight - ch) / 2, cw, ch, FRAME, FRAME, it.w, it.h); ctx.imageSmoothingEnabled = false; } }
        ctx.fillStyle = "#b08c46"; ctx.fillRect(W / 2 - 8, Hh + 2, 16, 3);
        ctx.restore();
    }
    function drawWallThing(ctx, r, it, facts, zoomNow) {
        if (it.k === "frame") return drawFrame(ctx, r, it, facts, zoomNow);
        const c = it.wall === "l" ? scr(r, 0, it.at) : scr(r, it.at, 0);
        if (it.k === "window") { const i = img("window-" + it.wall), w = index && index.window; if (w) ctx.drawImage(i, c[0] - (w.w >> 1), c[1] - 100); }
        if (it.k === "sconce") { const i = hallImg((it.style === "globe" ? "art/sconce-globe-" : "art/sconce-") + (it.wall === "r" ? "x" : "y") + ".png"); if (i.complete && i.naturalWidth) ctx.drawImage(i, c[0] - 20, c[1] - it.up - 25); }
        if (it.k === "painting") {
            const def = (window.WALL_ITEMS || []).find(q => q.id === it.id), box = def && (it.wall === "r" ? def.x : def.y); if (!box) return;
            for (const L of box.layers) { const i = hallImg("art/wall/" + L.f); if (i.complete && i.naturalWidth) mirrored(ctx, i, c[0] + L.x, c[1] - it.up + L.y, !!L.flip); }
        }
    }
    /* The dim of the room and its pools of light, one layer over everything but the lamps' own glow */
    const lightMaps = new Map();
    function lightMap(r) {
        const key = JSON.stringify([r.w, r.h, r.walls || "", r.items.filter(i => i.k === "lamp" || i.k === "window" || i.k === "sconce" || (i.k === "hall" && i.p === "lamp") || String(i.k).startsWith("st_light")).map(i => [i.k, i.x, i.y, i.wall, i.at, i.up])]); let c = lightMaps.get(key); if (c) return c;
        if (lightMaps.size > 24) lightMaps.clear();
        const s = sizeOf(r); c = document.createElement("canvas"); c.width = s.w; c.height = s.h; const x = c.getContext("2d");
        x.fillStyle = r.walls === "staff" ? "rgb(96,98,104)" : "rgb(168,168,162)"; x.fillRect(0, 0, s.w, s.h); x.globalCompositeOperation = "lighter";
        const glow = (X, Y, R, col) => { x.save(); x.translate(X, Y); x.scale(1, .6); const g = x.createRadialGradient(0, 0, 0, 0, 0, R); g.addColorStop(0, col); g.addColorStop(1, "rgba(0,0,0,0)"); x.fillStyle = g; x.fillRect(-R, -R, R * 2, R * 2); x.restore(); };
        const mid = scr(r, r.w / 2, r.h / 2); glow(mid[0], mid[1], Math.max(r.w, r.h) * 22, "rgba(58,50,36,1)");
        /* each staff light lights what's round it, the bare work lamp most of all */
        for (const it of r.items) if (String(it.k).startsWith("st_light")) { const p = scr(r, it.x + .5, it.y + .5, it.k === "st_light_work" ? 30 : 60); glow(p[0], p[1], it.k === "st_light_work" ? 96 : 80, it.k === "st_light_caged" ? "rgba(112,92,54,1)" : it.k === "st_light_batten" ? "rgba(96,104,108,1)" : "rgba(116,104,74,1)"); }
        for (const it of r.items) { if (it.k === "sconce") { const p = it.wall === "l" ? scr(r, .6, it.at) : scr(r, it.at, .6); glow(p[0], p[1], 60, "rgba(90,78,56,1)"); } if (it.k === "lamp" || (it.k === "hall" && it.p === "lamp")) { const p = scr(r, it.x + .5, it.y + .5); glow(p[0], p[1] - 6, 90, "rgba(96,84,60,1)"); } if (it.k === "window") { const p = it.wall === "l" ? scr(r, 1.6, it.at + 1) : scr(r, it.at + 1, 1.6); glow(p[0], p[1], 64, "rgba(30,62,56,1)"); } }
        lightMaps.set(key, c); return c;
    }
    const AVATAR = n => { const k = window.hallwayAvatarSrc ? window.hallwayAvatarSrc(n) : "art/av/" + n + ".png"; let i = imgs.get(k); if (!i) { i = picture(k); imgs.set(k, i); } return i; };
    /* behind-first: a thing is behind another when it ends before the other starts, on either axis */
    function ordered(list) {
        const n = list.length, after = list.map(() => []), need = new Array(n).fill(0);
        for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { if (i === j) continue; const a = list[i].f, b = list[j].f; const za = (list[i].it && list[i].it.z) || 0, zb = (list[j].it && list[j].it.z) || 0, overlap = a[0] < b[0] + b[2] && b[0] < a[0] + a[2] && a[1] < b[1] + b[3] && b[1] < a[1] + a[3]; if (overlap ? za < zb : (a[0] + a[2] <= b[0] || a[1] + a[3] <= b[1]) && !(b[0] + b[2] <= a[0] || b[1] + b[3] <= a[1])) { after[i].push(j); need[j]++; } }
        const out = [], done = new Array(n).fill(false);
        for (let k = 0; k < n; k++) {
            let best = -1, key = 1e9; for (let i = 0; i < n; i++) if (!done[i] && need[i] === 0 && list[i].f[0] + list[i].f[1] < key) { best = i; key = list[i].f[0] + list[i].f[1]; }
            if (best < 0) for (let i = 0; i < n; i++) if (!done[i] && list[i].f[0] + list[i].f[1] < key) { best = i; key = list[i].f[0] + list[i].f[1]; }
            done[best] = true; out.push(list[best]); for (const j of after[best]) need[j]--;
        }
        return out;
    }
    /* One big arrow across the 2x2 tiles of the way out, painted into the floor as the Infobus's is: a solid block, the floor's own
       colour darkened, with a darker line round it. Pixel by pixel, on the slant, so its edges stay crisp. */
    const arrowPics = new Map();
    function arrowPicture(r, edge) {
        const key = r.w + "x" + r.h + edge + exitAt(r, edge); let c = arrowPics.get(key); if (c) return c;
        const s0 = sizeOf(r), o = originOf(r), ts = arrowTiles(r, edge), x0 = Math.min(...ts.map(t => t[0])), y0 = Math.min(...ts.map(t => t[1]));
        /* across: 0 to 2 over the two tiles' width. out: 0 to 2 towards the edge */
        const inside = (X, Y) => {
            const dx = (X + .5 - o.ox) / 16, dy = (Y + .5 - o.oy) / 8, u = (dx + dy) / 2 - x0, v = (dy - dx) / 2 - y0, across = edge === "y" ? u : v, out = edge === "y" ? v : u;
            if (across < 0 || across > 2 || out < 0 || out > 2) return false;
            const side = Math.abs(across - 1);
            if (out < .95) return out > .12 && side < .42;      // the stem
            return out < 1.9 && side < .86 * (1.9 - out) / .95;  // the head
        };
        c = document.createElement("canvas"); c.width = s0.w; c.height = s0.h; const g = c.getContext("2d");
        for (let Y = 0; Y < s0.h; Y++) for (let X = 0; X < s0.w; X++) {
            if (!inside(X, Y)) continue;
            const line = !inside(X - 1, Y) || !inside(X + 1, Y) || !inside(X, Y - 1) || !inside(X, Y + 1);
            g.fillStyle = line ? "rgba(0,0,0,.72)" : "rgba(0,0,0,.44)"; g.fillRect(X, Y, 1, 1);
        }
        arrowPics.set(key, c); return c;
    }
    /* Everything, on a canvas sized to the room, at 1:1 */
    function paintRoom(ctx, r, o) {
        o = o || {}; const facts = o.facts || null, albums = facts ? albumsOf(r, facts) : null;
        ctx.imageSmoothingEnabled = false;
        ctx.fillStyle = "#000"; ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);   // the dark it floats in
        ctx.drawImage(shell(r), 0, 0);
        drawRugs(ctx, r);
        /* the editor's ghost goes in where the real piece would, under what stands in front of it and in the room's light (10 Nov scan, rooms 6 and 25) */
        const gh = o.ghost || null, ghostA = gh ? (gh.ok ? .72 : .3) : 1, withA = fn => { ctx.save(); ctx.globalAlpha = ghostA; fn(); ctx.restore(); };
        if (gh && isRug(gh.it)) withA(() => drawRugs(ctx, { ...r, items: [gh.it] }));
        for (const edge of (o.edges || [])) ctx.drawImage(arrowPicture(r, edge), 0, 0);
        if (o.hover) { const q = [scr(r, o.hover[0], o.hover[1]), scr(r, o.hover[0] + 1, o.hover[1]), scr(r, o.hover[0] + 1, o.hover[1] + 1), scr(r, o.hover[0], o.hover[1] + 1)]; ctx.strokeStyle = o.hoverBad ? "rgba(255,110,90,.9)" : "rgba(255,255,255,.85)"; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(q[0][0], q[0][1]); q.slice(1).forEach(a => ctx.lineTo(a[0], a[1])); ctx.closePath(); ctx.stroke(); }
        for (const it of r.items) if (isWall(it) && it.k === "window") drawWallThing(ctx, r, it, facts);
        for (const it of r.items) if (isWall(it) && it.k !== "window") drawWallThing(ctx, r, it, facts);
        if (gh && isWall(gh.it)) withA(() => drawWallThing(ctx, r, gh.it, null));
        const list = [];
        for (const it of r.items) { if (isWall(it) || isRug(it)) continue; const f = footprint(it); if (f) list.push({ f, it }); }
        if (gh && !isWall(gh.it) && !isRug(gh.it)) { const f = footprint(gh.it); if (f) list.push({ f, it: gh.it, ghost: true }); }
        const w = o.walker;
        if (w) list.push({ f: [Math.round(w.x), Math.round(w.y), 1, 1], walker: true });
        for (const e of ordered(list)) {
            if (e.walker) {
                const p = scr(r, w.x + .5, w.y + .5), n = w.walking ? `s-${w.dir}-wlk-${((Math.floor(w.frame) % 4) + 4) % 4}` : `s-${w.dir}-std-0`, i = AVATAR(n);
                ctx.fillStyle = "rgba(0,0,0,.28)"; ctx.fillRect(p[0] - 8, p[1] - 1, 16, 2); ctx.fillRect(p[0] - 5, p[1] - 2, 10, 4);
                if (i.complete && i.naturalWidth) ctx.drawImage(i, p[0] - 16, p[1] - 50);
            } else if (e.ghost) withA(() => drawItem(ctx, r, e.it, null));
            else drawItem(ctx, r, e.it, albums);
        }
        ctx.globalCompositeOperation = "multiply"; ctx.drawImage(lightMap(r), 0, 0); ctx.globalCompositeOperation = "source-over";
        lampGlows(ctx, r);
    }
    function ghost(ctx, r, it, ok) { ctx.save(); ctx.imageSmoothingEnabled = false; ctx.globalAlpha = ok ? .72 : .3; if (isWall(it)) drawWallThing(ctx, r, it, null); else if (it.k === "rug" || it.k === "rugRound") drawRugs(ctx, { ...r, items: [it] }); else drawItem(ctx, r, it, null); ctx.restore(); }
    /* Which tile a pixel is on */
    function tileAt(r, X, Y) { const o = originOf(r), dx = (X - o.ox) / 16, dy = (Y - o.oy) / 8, u = (dx + dy) / 2, v = (dy - dx) / 2; return [Math.floor(u), Math.floor(v)]; }
    /* Each piece's own picture, drawn alone and kept as a mask of where it is solid, so a click finds what was clicked by what's
       drawn there, as the hallway's editor does, not by a box (10 Nov scan, rooms 1 and 4: wall-hung staff pieces had no click at all) */
    const masks = new Map();
    function maskOf(r, it) {
        if (it.k === "rug") return null;
        const key = r.w + "x" + r.h + JSON.stringify(it); let m = masks.get(key); if (m) return m;
        const s = sizeOf(r), c = document.createElement("canvas"); c.width = s.w; c.height = s.h; const g = c.getContext("2d", { willReadFrequently: true }); g.imageSmoothingEnabled = false;
        if (isWall(it)) drawWallThing(g, r, it, null); else if (isRug(it)) drawRugs(g, { ...r, items: [it] }); else drawItem(g, r, it, null);
        const d = g.getImageData(0, 0, s.w, s.h).data, a = new Uint8Array(s.w * s.h); let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
        for (let i = 0; i < a.length; i++) if (d[i * 4 + 3] > 24) { a[i] = 1; const X = i % s.w, Y = (i / s.w) | 0; if (X < x0) x0 = X; if (X > x1) x1 = X; if (Y < y0) y0 = Y; if (Y > y1) y1 = Y; }
        if (x1 < 0) return null;      // its art isn't in yet: the box stands in, and nothing is kept
        if (masks.size > 400) masks.clear();
        m = { w: s.w, h: s.h, a, box: [x0, y0, x1 - x0 + 1, y1 - y0 + 1] }; masks.set(key, m); return m;
    }
    /* a pixel of it, or one beside it: thin pipes and lamp flexes stay clickable */
    const onMask = (m, X, Y) => { X = Math.floor(X); Y = Math.floor(Y); for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const x = X + dx, y = Y + dy; if (x >= 0 && y >= 0 && x < m.w && y < m.h && m.a[y * m.w + x]) return true; } return false; };
    /* the drawn box of a piece, in the room's own pixels (for the editor's selection) */
    const drawnBox = (r, it) => { const m = maskOf(r, it); return m ? m.box : null; };
    /* how much of a wall thing the furniture in front of it covers, 0 to 1, by what's drawn (29 Nov visual scan 11 and 12: frames behind
       bookcases and a lamp). 0 while the art isn't in */
    function hiddenShare(r, it) {
        const m = maskOf(r, it); if (!m) return 0;
        const over = r.items.filter(q => !isWall(q) && !isRug(q)).map(q => maskOf(r, q)).filter(Boolean); if (!over.length) return 0;
        let n = 0, hid = 0; const [x0, y0, w0, h0] = m.box;
        for (let y = y0; y < y0 + h0; y++) for (let x = x0; x < x0 + w0; x++) { const i = y * m.w + x; if (!m.a[i]) continue; n++; if (over.some(o => o.a[i])) hid++; }
        return n ? hid / n : 0;
    }
    /* is this pixel on the way-out arrow's own shape (not just its tiles)? */
    const onArrow = (r, edge, X, Y) => { const c = arrowPicture(r, edge), x = Math.floor(X), y = Math.floor(Y); if (x < 0 || y < 0 || x >= c.width || y >= c.height) return false; return c.getContext("2d").getImageData(x, y, 1, 1).data[3] > 0; };
    const HALL_UP = { statue: 90, fountain: 60, pillar: 110, pillartall: 174, plant: 46, shelf: 70, cabinet: 70, water: 50, sofa: 34, table: 24, chair: 36, smtable: 24, ballpost: 34, lamp: 70 };
    /* What a pixel is on, nearest first, furniture by its painted box. Used for walking up to things and by the editor */
    function itemAt(r, X, Y) {
        const hit = it => { const m = maskOf(r, it); return m ? onMask(m, X, Y) : boxHit(it); };
        const boxHit = it => {
            if (it.k === "frame") { const c = it.wall === "l" ? scr(r, 0, it.at) : scr(r, it.at, 0), W = it.w + FRAME * 2, Hh = it.h + FRAME * 2, sl = it.wall === "l" ? -.5 : .5, lx = X - (c[0] - W / 2), ly = Y - (c[1] - it.up - Hh) - sl * lx; return lx >= 0 && lx <= W && ly >= 0 && ly <= Hh; }      // the same slant drawFrame draws it on
            if (it.k === "window") { const c = it.wall === "l" ? scr(r, 0, it.at) : scr(r, it.at, 0), u = X - c[0], h = c[1] + (it.wall === "l" ? -u / 2 : u / 2) - Y; return Math.abs(u) < 12 && h > 16 && h < 100; }
            if (it.k === "painting" || it.k === "sconce") { const c = it.wall === "l" ? scr(r, 0, it.at) : scr(r, it.at, 0), u = X - c[0], h = c[1] + (it.wall === "l" ? -u / 2 : u / 2) - it.up - Y; return it.k === "sconce" ? Math.abs(u) < 12 && Math.abs(h) < 14 : Math.abs(u) < 28 && Math.abs(h) < 32; }
            if (it.k === "rugRound") { const s = scr(r, it.x + .5, it.y + .5), a = (X - s[0]) / 53, b = (Y - s[1]) / 27; return a * a + b * b <= 1; }
            if (it.k === "rug") { const t = tileAt(r, X, Y); return t[0] >= it.x && t[1] >= it.y && t[0] < it.x + it.w && t[1] < it.y + it.h; }
            const f = footprint(it); if (!f) return false;
            const up = it.k === "hall" ? (HALL_UP[it.p] || 30) : it.k === "shelf" ? 58 : it.k === "lamp" ? 40 : it.k === "album" || it.k === "ledger" || it.k === "table" ? 16 : 28, base = it.z || 0;
            for (let z = 0; z <= up; z += 2) { const t = tileAt(r, X, Y + base + z); if (inFoot(f, t[0], t[1])) return true; }
            return false;
        };
        const stand = r.items.filter(i => !isWall(i) && !isRug(i)).map(it => ({ f: footprint(it), it })).filter(e => e.f);
        for (const e of ordered(stand).reverse()) if (hit(e.it)) return e.it;
        for (const it of r.items) if (isWall(it) && hit(it)) return it;
        for (const it of r.items) if (isRug(it) && hit(it)) return it;
        return null;
    }
    /* A route: straight 10, diagonal 14; corners may be cut past one obstacle, not squeezed between two */
    const STEPS = [[1, -1], [1, 1], [-1, 1], [-1, -1], [0, -1], [1, 0], [0, 1], [-1, 0]];
    const DIRS = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]];
    function route(r, from, to) {
        const solid = solidSet(r), free = (x, y) => x >= 0 && y >= 0 && x < r.w && y < r.h && !solid.has(x + "," + y), key = (x, y) => x + "," + y;
        const dist = new Map([[key(from[0], from[1]), 0]]), prev = new Map(), open = [[from[0], from[1]]];
        while (open.length) {
            open.sort((a, b) => dist.get(key(a[0], a[1])) - dist.get(key(b[0], b[1])));
            const [x, y] = open.shift(); if (x === to[0] && y === to[1]) break;
            for (const [dx, dy] of STEPS) {
                const nx = x + dx, ny = y + dy; if (!free(nx, ny)) continue; if (dx && dy && !free(x + dx, y) && !free(x, y + dy)) continue;
                const d = dist.get(key(x, y)) + (dx && dy ? 14 : 10);
                if (d < (dist.has(key(nx, ny)) ? dist.get(key(nx, ny)) : 1e9)) { dist.set(key(nx, ny), d); prev.set(key(nx, ny), [x, y]); open.push([nx, ny]); }
            }
        }
        if (!dist.has(key(to[0], to[1]))) return null;
        const out = []; let c = to; while (c[0] !== from[0] || c[1] !== from[1]) { out.unshift(c); c = prev.get(key(c[0], c[1])); }
        return out;
    }
    /* The floor seen through a hallway door as it opens, for the hallway to lay in the doorway */
    function floorPixel(kind, u, v) { return floorAt(kind)(u, v); }

    /* ---------- which room a maze has ---------- */
    function layouts(map) { const own = map && map.rooms && map.rooms.layouts; if (!own) return window.RoomStarter.layouts; for (const k of Object.keys(window.RoomStarter.layouts)) if (!own[k]) own[k] = JSON.parse(JSON.stringify(window.RoomStarter.layouts[k])); return own; }
    /* a room that isn't a maze's: one of the layouts, behind any door you link to it */
    function special(map, size, n) { const list = layouts(map)[size]; if (!list) return null; const b = list[n] || list[0], [w, h] = size.split("x").map(Number); return { room: { w, h, floor: b.floor, walls: b.walls, items: b.items, exitAt: b.exitAt }, facts: { name: b.walls === "staff" ? "Staff only" : "", m: { creator: "" }, slots: [], pictures: [] } }; }
    function roomFor(map, maze) {
        const facts = mazeFacts(maze), slug = maze.slug || facts.name, a = map && map.rooms && map.rooms.assign && (map.rooms.assign[maze.id] || map.rooms.assign[slug])/* by its id, which a rename leaves alone; by its address, as they were kept before 24 Dec 2026 */, L = layouts(map);
        /* a chosen size or layout that isn't there (a hand-edited file) falls back, rather than throwing with the walker left busy in the doorway (29 Nov scan, rooms) */
        const size = a && a.size && L[a.size] ? a.size : window.RoomStarter.sizeFor(facts.pictures.length), list = L[size], own = a && Number.isInteger(a.layout) && list[a.layout] ? a.layout : null, n = own !== null ? own : hash(hashText(slug), 7) % list.length;
        const [w, h] = size.split("x").map(Number), base = list[n] || list[0];
        return { room: { w, h, floor: base.floor, walls: base.walls, items: base.items, exitAt: base.exitAt }, facts, size, layout: n };      // its walls too: Staff walls never showed (10 Nov scan b, rooms 2)
    }
    const hashText = s => { let h = 0; for (const ch of String(s)) h = Math.imul(h, 31) + ch.charCodeAt(0) | 0; return h >>> 0; };
    let archive = null;
    /* given up at 8 seconds, so a slow archive ends in the same "Couldn't reach" as a dead one (15 Nov scan, rooms 7) */
    /* The maze a door is for (22 Dec 2026). By its name; or, the maze renamed since, by its id, which is made from its first name and never
       changes, or its address. A door is only given a name, so this is what keeps it on its maze */
    const slugOf = s => window.FurniParts.mazeName(s).toLowerCase().replace(/'/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    /* id: the maze's own, where the door has one (24 Dec 2026, editor.js doorMaze). The name alone only found a maze renamed once */
    function mazeFor(list, name, id) {
        const clean = window.FurniParts.mazeName, n = clean(name), s = slugOf(name); if (!n) return null;
        return (id && list.find(m => m.id === id)) || list.find(m => clean(m.name) === n) || (s && (list.find(m => m.id === s) || list.find(m => m.slug === s))) || null;
    }
    /* and one made an event since (the Warren's Convert): its room is hung with the event's pictures. A hidden event isn't on this list.
       null: no such event. undefined: the list couldn't be read, so it isn't known (24 Dec 2026) */
    async function eventFor(name, id) {
        const ab = window.AbortController ? new AbortController() : null, t = ab ? setTimeout(() => ab.abort(), 8000) : 0;
        try {
            const r = await fetch("/.netlify/functions/events", ab ? { signal: ab.signal } : undefined), j = r.ok ? await r.json() : null, list = j && (j.rooms || j);
            return Array.isArray(list) ? mazeFor(list.map(e => ({ ...e, name: e.title, creator: e.host, added: e.date })), name, id) : undefined;
        } catch (e) { return undefined; } finally { clearTimeout(t); }
    }
    const mazes = () => archive || (archive = (() => {
        const ab = window.AbortController ? new AbortController() : null, t = ab ? setTimeout(() => ab.abort(), 8000) : 0;
        return fetch((window.HALLWAY_PLAY || window.HALLWAY_EDIT) ? "/.netlify/functions/rooms?rooms=1" : "/api/archive", ab ? { signal: ab.signal } : undefined)
            .then(r => { if (!r.ok) throw new Error("archive " + r.status); return r.json(); })
            .then(j => { clearTimeout(t); const list = j.rooms || j; if (!Array.isArray(list)) throw new Error("no list"); return list; })
            .catch(() => { clearTimeout(t); archive = null; const none = []; none.failed = true; return none; });
    })());      // marked, so a door can say the archive didn't answer (10 Nov scan b, rooms 10)

    /* ---------- the book: what opens when you walk up to the ledger or an album ---------- */
    const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
    function clean(t) { return String(t || "").replace(/\*\*/g, "").replace(/<[^>]*>/g, "").trim(); }
    const fontsReady = () => document.fonts ? Promise.all(["9px 'Volter Goldfish'", "9px 'Volter Goldfish Bold'", "13px 'Caveat'"].map(f => document.fonts.load(f))).catch(() => { }) : Promise.resolve();

    /* The ledger's facts, written as a person keeps a ledger: "Very Hard", not "very-hard"; "23 June 2024", not "2024-06-23" (29 Nov 2026, his:
       lower-case status and type "doesn't look good"). Names are kept as they were typed */
    const DIFFICULTY = { easy: "Easy", medium: "Medium", hard: "Hard", "very-hard": "Very Hard", extreme: "Extreme", impossible: "Impossible" };
    const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
    const capital = s => s.charAt(0).toUpperCase() + s.slice(1);
    const niceDate = s => { s = String(s || "").trim(); const m = /^(\d{4})-(\d{2})(?:-(\d{2}))?/.exec(s); if (!m || !MONTHS[+m[2] - 1]) return s; return (m[3] && +m[3] ? +m[3] + " " : "") + MONTHS[+m[2] - 1] + " " + m[1]; };
    /* a tag typed in capitals ("FURNI MAZE", "LONG-FORM") reads "Furni Maze", "Long-form"; one typed in mixed case is left alone */
    const tagName = t => { t = String(t || "").trim(); return t && t === t.toUpperCase() ? t.toLowerCase().replace(/(^|\s)(\p{L})/gu, (a, s, c) => s + c.toUpperCase()) : t; };
    const people = s => { const list = String(s || "").split(/\s*,\s*/).map(x => x.trim()).filter(Boolean); return list.length > 1 ? list.slice(0, -1).join(", ") + " and " + list[list.length - 1] : list[0] || ""; };
    function ledgerRows(m, facts) {
        const st = String(m.status || "").trim().toLowerCase(), d = String(m.difficulty || "").trim().toLowerCase().replace(/\s+/g, "-"), hotel = String(m.hotel || "").trim();
        const status = st ? capital(st) + (m.collab ? " · Collab" : "") : m.collab ? "Collab" : "";
        const tags = (Array.isArray(m.tags) ? m.tags : []).map(tagName).filter(Boolean);
        return [["Status", status], ["Difficulty", DIFFICULTY[d] || (d ? capital(d.replace(/-/g, " ")) : "")], [tags.length > 1 ? "Types" : "Type", tags.join(", ")],
            ["Opened", niceDate(m.added)], ["Hotel", hotel.toUpperCase()]      /* COM, ES or BR, as the website shows it (30 Nov 2026, his) */, ["Pictures", facts.pictures.length ? String(facts.pictures.length) : ""]]
            .filter(r => r[1] && !/^(undefined|null)$/i.test(r[1]));
    }

    /* ---------- the open book's art: his picture (art/rooms/book-open.png, 391 x 230, 29 Nov 2026), cut in nine ----------
       Its page middles are plain columns (x 32-161 and 229-358), and the rows from 31 to 188 repeat in pairs (the gutter's dither), so the
       book grows wider by repeating a column and taller two rows at a time, and every pixel of the frame, the corners and the gutter stays his */
    const BOOK_ART = { w: 391, h: 230, top: 31, bottom: 41 };
    let bookPng = null;
    const bookImage = () => bookPng || (bookPng = Object.assign(new Image(), { src: ART + "book-open.png" }));
    const bookArts = new Map();
    function bookArt(g) {
        const key = (g.single ? "s" : "d") + g.w + "x" + g.h; let c = bookArts.get(key); if (c) return c;
        const src = bookImage(); if (!src.complete || !src.naturalWidth) return null;
        const mid = g.single ? g.w - 64 : (g.w - 131) / 2;
        const a = document.createElement("canvas"); a.width = g.w; a.height = BOOK_ART.h; const x = a.getContext("2d"); x.imageSmoothingEnabled = false;
        /* across: [from, width, drawn width]: a spread is cover and left page, its middle, the gutter, the right page's middle, its edge and
           cover; a single page (a phone) is the left page's outer edge and the right page's */
        const cols = g.single ? [[0, 32], [32, 1, mid], [359, 32]] : [[0, 32], [32, 1, mid], [162, 67], [229, 1, mid], [359, 32]];
        let at = 0; for (const [sx, sw, dw] of cols) { const w = dw === undefined ? sw : dw; x.drawImage(src, sx, 0, sw, BOOK_ART.h, at, 0, w, BOOK_ART.h); at += w; }
        c = document.createElement("canvas"); c.width = g.w; c.height = g.h; const y = c.getContext("2d"); y.imageSmoothingEnabled = false;
        const T = BOOK_ART.top, B = BOOK_ART.bottom, midH = g.h - T - B;
        y.drawImage(a, 0, 0, g.w, T, 0, 0, g.w, T);
        for (let r = 0; r < midH; r += 2) y.drawImage(a, 0, T, g.w, 2, 0, T + r, g.w, 2);
        y.drawImage(a, 0, BOOK_ART.h - B, g.w, B, 0, g.h - B, g.w, B);
        if (bookArts.size > 8) bookArts.clear(); bookArts.set(key, c); return c;
    }
    /* How big the book opens: a spread at twice the art's pixels where it fits, else once; too narrow for a spread (a phone held upright),
       one page at a time, doubled where it can be. Widths keep the spread's middles whole and heights even (the gutter's pairs) */
    function bookGeometry(W, H) {
        if (W >= 455 * 2 + 32 && H >= 254 * 2 + 56) return { single: false, z: 2, w: 455, h: 254 };
        if (W >= 455 + 24 && H >= 254 + 48) return { single: false, z: 1, w: 455, h: 254 };
        const z = W >= 2 * 176 + 24 && H >= 2 * 230 + 56 ? 2 : 1;
        const w = Math.max(160, Math.min(z === 2 ? 260 : 380, Math.floor((W - 24) / z))), h = Math.max(200, Math.min(340, Math.floor((H - 56) / z)));
        return { single: true, z, w, h: h - (h % 2) };
    }
    /* each page's writing area, inside his frame lines and clear of their corner pieces, and its footer below the frame */
    function pageBoxes(g) {
        const dy = g.h - BOOK_ART.h;
        if (g.single) return [{ x: 28, y: 27, w: g.w - 57, h: 166 + dy, fx: 22, fw: g.w - 44, fy: 203 + dy }];
        const dx = (g.w - BOOK_ART.w) / 2;
        return [{ x: 28, y: 27, w: 137 + dx, h: 166 + dy, fx: 22, fw: 150 + dx, fy: 203 + dy }, { x: 225 + dx, y: 27, w: 137 + dx, h: 166 + dy, fx: 219 + dx, fw: 150 + dx, fy: 203 + dy }];
    }

    /* ---------- the pencil: a maze's entrance and finish drawn into the ledger as graphite on its page ----------
       Read through a same-origin path (the local editor's own /api/eventimg for the live site's pictures, which send no CORS header), so
       the canvas can be read back. A picture that can't be read stays a photograph, greyed by CSS. Kept per picture and size */
    function readableUrl(u) {
        try {
            const a = new URL(u, location.href); if (a.origin === location.origin) return a.href;
            if (a.origin === "https://mazerats.net" && !window.HALLWAY_PLAY && !window.HALLWAY_EDIT) return "/api/eventimg?u=" + encodeURIComponent(a.pathname + a.search);
        } catch (e) { /* not a url */ }
        return null;
    }
    function boxBlur(src, w, h, r) {
        const a = new Float32Array(src), b = new Float32Array(src.length), n = r * 2 + 1;
        for (let pass = 0; pass < 3; pass++) {
            for (let y = 0; y < h; y++) { const o = y * w; let s = 0; for (let i = -r; i <= r; i++) s += a[o + Math.min(w - 1, Math.max(0, i))]; for (let x = 0; x < w; x++) { b[o + x] = s / n; s += a[o + Math.min(w - 1, x + r + 1)] - a[o + Math.max(0, x - r)]; } }
            for (let x = 0; x < w; x++) { let s = 0; for (let i = -r; i <= r; i++) s += b[Math.min(h - 1, Math.max(0, i)) * w + x]; for (let y = 0; y < h; y++) { a[y * w + x] = s / n; s += b[Math.min(h - 1, y + r + 1) * w + x] - b[Math.max(0, y - r) * w + x]; } }
        }
        return a;
    }
    /* a photograph's pixels into graphite: its edges as pencil lines (the grey picture over its own blur, a colour dodge), its darker
       parts hatched one way and then crossed, a faint tone, the paper's grain through all of it, and its edges left unfinished. u is the
       size of one of the book's pixels, so the strokes keep one weight at every size */
    function pencilPixels(d, w, h, u) {
        const n = w * h, L = new Float32Array(n);
        for (let i = 0; i < n; i++) { const p = i * 4, a = d[p + 3] / 255; L[i] = (d[p] * .3 + d[p + 1] * .59 + d[p + 2] * .11) * a + 255 * (1 - a); }
        const near = boxBlur(L, w, h, Math.max(1, Math.round(u))), wide = boxBlur(L, w, h, Math.max(2, Math.round(3 * u)));
        const sp = Math.max(4, Math.round(3 * u)), fade = Math.max(4, Math.min(w, h) * .07);
        const rnd = (x, y, k) => { let t = Math.imul(x * 374761393 + y * 668265263 + k * 2246822519, 1274126177); t ^= t >>> 15; return (t >>> 0) / 4294967296; };
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
            const i = y * w + x, p = i * 4;
            const line = Math.min(1, Math.max(0, 1 - L[i] / Math.max(1, near[i])) * 2.6);
            const tone = 1 - wide[i] / 255;
            const s1 = (x + y) % sp === 0 && rnd(x >> 2, y >> 3, 1) > .12 ? 1 : 0, s2 = (x - y + 4096 * sp) % sp === 0 && rnd(x >> 3, y >> 2, 2) > .12 ? 1 : 0;
            const hatch = s1 * Math.min(1, Math.max(0, (tone - .35) * 2.2)) * .36 + s2 * Math.min(1, Math.max(0, (tone - .66) * 2.6)) * .24;
            let a = 1 - (1 - line * .92) * (1 - hatch) * (1 - tone * .08);
            a *= .7 + .3 * rnd(x, y, 3);
            const e = Math.min(x, y, w - 1 - x, h - 1 - y) / fade + (rnd(x >> 1, y >> 1, 4) - .5) * .5;
            if (e < 1) a *= Math.max(0, e) * Math.max(0, e) * (3 - 2 * Math.max(0, e));
            d[p] = 50; d[p + 1] = 52; d[p + 2] = 60; d[p + 3] = Math.round(Math.min(1, a) * 235);
        }
    }
    const sketches = new Map();
    function pencilSketch(url, W, H, u) {
        const key = url + "|" + W + "x" + H; if (sketches.has(key)) return sketches.get(key);
        const job = new Promise(res => {
            const src = readableUrl(url), i = new Image(); if (!src) { i.crossOrigin = "anonymous"; }
            i.onload = () => {
                try {
                    const s = Math.min(1, W / i.naturalWidth, H / i.naturalHeight), w = Math.max(1, Math.round(i.naturalWidth * s)), h = Math.max(1, Math.round(i.naturalHeight * s));
                    const c = document.createElement("canvas"); c.width = w; c.height = h; const x = c.getContext("2d", { willReadFrequently: true });
                    x.imageSmoothingEnabled = true; x.imageSmoothingQuality = "high"; x.drawImage(i, 0, 0, w, h);
                    const im = x.getImageData(0, 0, w, h); pencilPixels(im.data, w, h, u); x.putImageData(im, 0, 0);
                    res(c);
                } catch (e) { res(null); }      // a tainted canvas: the CSS look stands in
            };
            i.onerror = () => res(null); i.src = src || url;
        });
        if (sketches.size > 40) sketches.clear();
        sketches.set(key, job); job.then(c => { if (!c) sketches.delete(key); }); return job;
    }
    /* A picture, in one of the site's windows, at its own size (smaller only to fit the screen) with every pixel kept hard */
    function pictureWindow(host, p, title, onClose) {
        const back = el("div", "mr-overlay rb-picture"), win = el("div", "mr-window"), bar = el("div", "mr-titlebar"), x = el("button", "mr-close"), frame = el("div", "mr-frame"), i = el("img"), close = document.createElement("img");
        back.setAttribute("role", "dialog"); back.setAttribute("aria-modal", "true"); back.setAttribute("aria-label", p.label || title); back.hidden = true;
        bar.appendChild(el("h2", "", p.label || title)); x.type = "button"; x.setAttribute("aria-label", "Close"); close.src = "art/rooms/modal_topclose_x.png"; close.alt = ""; x.appendChild(close); bar.appendChild(x);
        i.alt = p.label || ""; frame.appendChild(i); win.append(bar, frame); back.appendChild(win); host.appendChild(back);
        const before = document.activeElement;
        /* the keyboard back where it was (26 Dec 2026, the bug scan: it never came into the picture, so Tab went round the book behind it) */
        const shut = () => { back.remove(); document.removeEventListener("keydown", key, true); removeEventListener("resize", fitPic); if (onClose) onClose(); if (before && before.isConnected && before.focus) try { before.focus({ preventScroll: true }); } catch (e) { /* gone */ } };
        /* half size, but never wider or taller than the screen: on a phone it opened 986 px wide with its X off the edge (15 Nov scan, rooms 3).
           The window round it takes 24 + 15 a side, and its title bar 16 more */
        /* at its own size (29 Nov 2026, his: half size read as "a scaled down version of the image"), only made smaller to fit the screen */
        const fitPic = () => { if (!i.naturalWidth) return; const w0 = Math.max(1, i.naturalWidth), h0 = Math.max(1, i.naturalHeight), k = Math.min(1, (innerWidth - 80) / w0, (innerHeight - 96) / h0); i.width = Math.max(1, Math.floor(w0 * Math.max(.05, k))); i.height = Math.max(1, Math.floor(h0 * Math.max(.05, k))); i.style.imageRendering = k < 1 ? "auto" : "pixelated"; };      // hard pixels at its own size, smooth when shrunk to fit
        addEventListener("resize", fitPic);
        /* no Escape on a phone: a tap on the picture shuts it */
        if (matchMedia("(pointer: coarse)").matches) i.addEventListener("click", shut);
        /* Esc works while the photo is still loading too, and a photo that never comes shuts after 10 seconds, so the room is never stuck (10 Nov scan b, rooms 11) */
        const key = e => { if (back.hidden) { if (e.key === "Escape") { e.stopImmediatePropagation(); shut(); } return; } e.stopImmediatePropagation(); if (e.key === "Escape") shut(); if (e.key === "Tab") { e.preventDefault(); x.focus(); } };      // Close is the only thing to Tab to
        const slow = setTimeout(() => { if (back.hidden && back.isConnected) shut(); }, 10000);
        document.addEventListener("keydown", key, true);
        x.addEventListener("click", shut); back.addEventListener("click", e => { if (e.target === back) shut(); });
        i.onload = () => { clearTimeout(slow); fitPic(); const first = back.hidden; back.hidden = false; if (first) x.focus({ preventScroll: true }); };
        i.onerror = shut; i.src = p.url;
        return shut;
    }
    /* The book: his open book (bookArt), laid out at the art's own pixels and the font's native size, and doubled whole where it fits, so
       its frame, its lettering and its lines all stay on the pixel. A spread where there's room, one page at a time on a phone held upright */
    function openBook(host, facts, what, onClose) {
        if (what.kind === "picture") return pictureWindow(host, what.pic, facts.name, onClose);
        const ledger = what.kind === "ledger", m = facts.m || {};
        const back = el("div", "rb-back"), book = el("div", "rb-book"), art = el("canvas", "rb-art");
        back.setAttribute("role", "dialog"); back.setAttribute("aria-modal", "true"); back.setAttribute("aria-label", (facts.name ? facts.name + ": " : "") + (ledger ? "the ledger" : "an album"));
        book.tabIndex = -1;
        /* Close sits on the book's own top corner, doubled with it, not in the screen's far corner 500 px away (29 Nov visual scan 15) */
        const close = el("button", "mr-btn rb-close", "Close"); close.type = "button";
        book.append(art, close); back.appendChild(book); host.appendChild(back);
        const before = document.activeElement;
        let g = null, laid = "", cells = [], pages = [], page = 0, shutPic = null, gen = 0;
        const shut = () => {
            if (shutPic) shutPic(); back.remove(); removeEventListener("resize", layout); document.removeEventListener("keydown", key, true); if (onClose) onClose();
            if (before && before.isConnected && before.focus) try { before.focus({ preventScroll: true }); } catch (e) { /* gone */ }
        };
        close.addEventListener("click", shut); back.addEventListener("click", e => { if (e.target === back) shut(); });
        const openPic = p => { if (shutPic) return; shutPic = pictureWindow(back, p, facts.name, () => { shutPic = null; if (back.isConnected) book.focus({ preventScroll: true }); }); };
        /* Tab stays in the book (it's modal); arrows turn its pages; Escape shuts it */
        const key = e => {
            if (shutPic) return;
            if (e.key === "Escape" || e.key === "ArrowRight" || e.key === "ArrowLeft") e.stopPropagation();
            if (e.key === "Escape") shut(); if (e.key === "ArrowRight") turn(1); if (e.key === "ArrowLeft") turn(-1);
            if (e.key === "Tab") {
                const f = [...back.querySelectorAll("button:not([hidden]), [tabindex='0']")].filter(q => q.offsetParent !== null); if (!f.length) return;
                const i = f.indexOf(document.activeElement), n = e.shiftKey ? (i <= 0 ? f.length - 1 : i - 1) : (i < 0 || i === f.length - 1 ? 0 : i + 1);
                e.preventDefault(); e.stopPropagation(); f[n].focus();
            }
        };
        document.addEventListener("keydown", key, true);
        const clickable = (f, p) => { f.tabIndex = 0; f.setAttribute("role", "button"); f.setAttribute("aria-label", (p.label || "A picture") + ", open the full picture"); f.addEventListener("click", () => openPic(p)); f.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openPic(p); } }); return f; };
        const runningHead = (b, n) => b.appendChild(el("p", "rb-runhead", n % 2 ? (ledger ? "The Ledger" : albumTitle) : facts.name));
        const albumTitle = !ledger && what.album.of > 1 ? "Album " + (what.album.n + 1) + " of " + what.album.of : "Album";

        /* the pages: each a function that fills one */
        /* his page-turn arrows (art/rooms/book-arrows.png, cut from his picture) in the bottom outer corners, and "Page n/N" under every
           page's frame (29 Nov 2026, his pictures). An arrow with nowhere to go is hidden, not dimmed: the first spread has no back arrow,
           the last no next, and a book of one spread neither */
        const arrow = (cls, label, dir) => { const t = el("button", "rb-turn " + cls); t.type = "button"; t.setAttribute("aria-label", label); t.title = label; t.addEventListener("click", () => turn(dir)); return t; };
        const prevBtn = arrow("is-prev", "Previous page", -1), nextBtn = arrow("is-next", "Next page", 1);
        book.insertBefore(prevBtn, close); book.insertBefore(nextBtn, close);
        const paint = () => {
            const step = cells.length;
            cells.forEach((c, i) => {
                const n = page + i; c.body.textContent = ""; c.body.scrollTop = 0;
                if (pages[n]) pages[n](c.body, n);
                c.foot.textContent = pages[n] ? "Page " + (n + 1) + "/" + pages.length : "";
            });
            const was = document.activeElement;
            prevBtn.hidden = page <= 0; nextBtn.hidden = page + step >= pages.length;
            if ((was === prevBtn && prevBtn.hidden) || (was === nextBtn && nextBtn.hidden)) book.focus({ preventScroll: true });      // focus never left on a hidden arrow
        };
        const turn = d => { const n = page + d * cells.length; if (n >= 0 && n < pages.length) { page = n; paint(); } };

        /* an album: its pictures tipped in, as many to a page as the page holds at a sensible size */
        const albumPages = box => {
            /* a row is the print (its picture and 2 px of border a side), a caption of up to two lines, and a gap; the prints grow to fill the page's height */
            const pics = what.album.pics, gap = 8, pw = Math.floor((box.w - gap) / 2), rows = Math.max(1, Math.floor((box.h - 16) / (Math.round(pw * .62) + 4 + 25 + 6))), ph = Math.max(24, Math.min(Math.round(pw * .75), Math.floor((box.h - 16) / rows) - 35)), per = rows * 2, out = [];
            for (let i = 0; i < pics.length; i += per) {
                const s = pics.slice(i, i + per), from = what.album.from + i;
                out.push((b, n) => {
                    runningHead(b, n);
                    const grid = el("div", "rb-grid"); grid.style.setProperty("--pw", pw + "px"); grid.style.setProperty("--ph", ph + "px");
                    s.forEach((p, k) => {
                        const f = clickable(el("figure", "rb-pic rb-photo"), p), frame = el("span", "rb-print"), im = el("img"); im.src = p.url; im.alt = p.label || ""; im.loading = "lazy"; im.decoding = "async";
                        frame.appendChild(im); f.appendChild(frame);
                        const cap = el("figcaption"); if (p.label) cap.textContent = p.label; else cap.append(el("span", "rb-no", "Picture " + (from + k + 1))); f.appendChild(cap); f.title = p.label || "";      /* captions as typed; one with none says which picture it is ( ) */
                        grid.appendChild(f);
                    });
                    b.appendChild(grid);
                });
            }
            return out;
        };

        /* The ledger: its facts, its write-up, and the entrance and finish opposite, drawn in pencil. Whatever doesn't fit carries on over the
           page, measured, so none of it is ever cut off */
        const rows = ledgerRows(m, facts), by = people(m.creator);
        const head = b => {
            b.appendChild(el("h2", "rb-title", facts.name || "An unnamed maze"));
            if (by) b.appendChild(el("p", "rb-by", "Built by " + by));
            if (rows.length) { const dl = el("dl"); for (const [k, v] of rows) { dl.appendChild(el("dt", "", k)); dl.appendChild(el("dd", "", v)); } b.appendChild(dl); }
        };
        const lead = clean(m.description), more = clean(m.details), text = more && lead && !more.startsWith(lead.slice(0, 30)) ? lead + "\n\n" + more : (more || lead);
        const pics = []; if (m.entrance && m.entrance.image) pics.push({ url: picUrl(m.entrance.image), label: "The Entrance" }); if (m.finish && m.finish.image) pics.push({ url: picUrl(m.finish.image), label: "The Finish" }); if (!pics.length && facts.pictures[0]) pics.push(facts.pictures[0]);
        const sketchPage = box => (b, n) => {
            runningHead(b, n);
            /* the drawings share what's left under the running head and above the hint, each as big as its picture's shape allows */
            const wrap = el("div", "rb-sketches"), u = g.z * (window.devicePixelRatio || 1), cap = 15, ph = Math.floor((box.h - 16 - 16 - cap * pics.length - 8 * (pics.length - 1)) / pics.length), h = Math.max(30, Math.min(ph, Math.round(box.w * .75)));
            for (const p of pics) {
                const f = clickable(el("figure", "rb-pic rb-sketch"), p), pic = el("div", "rb-sketch-pic"), im = el("img", "rb-sketch-photo"); pic.style.height = h + "px";
                im.alt = ""; im.src = p.url; im.hidden = true; pic.appendChild(im); f.appendChild(pic); f.appendChild(el("figcaption", "", p.label || "")); wrap.appendChild(f);
                pencilSketch(p.url, Math.round(box.w * u), Math.round(h * u), u).then(c => {
                    if (!f.isConnected) return;
                    if (!c) { im.hidden = false; return; }      // couldn't be read: the photograph, greyed by CSS
                    const cv = el("canvas", "rb-sketch-canvas"); cv.width = c.width; cv.height = c.height; cv.style.width = c.width / u + "px"; cv.style.height = c.height / u + "px"; cv.getContext("2d").drawImage(c, 0, 0);
                    pic.replaceChild(cv, im); pic.style.height = Math.ceil(c.height / u) + "px";      // the caption sits right under the drawing
                });
            }
            b.appendChild(wrap);
            b.appendChild(el("p", "rb-hint", matchMedia("(pointer: coarse)").matches ? "Tap a drawing to enlarge it." : "Click a drawing to enlarge it."));
        };
        const words = text.split(/(\s+)/);
        /* how many of these words fit on the first page box, by trying them there */
        const pageOf = (from, withHead) => {
            const c = cells[0]; c.body.textContent = ""; if (!withHead) runningHead(c.body, 0); else head(c.body);
            const p = el("p", "rb-text"); c.body.appendChild(p);
            const fits = n => { p.textContent = words.slice(from, n).join("").trim(); return c.body.scrollHeight <= c.body.clientHeight; };
            let lo = from, hi = words.length; if (fits(hi)) return hi;
            while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (fits(mid)) lo = mid; else hi = mid; }
            return lo;
        };
        const ledgerPages = box => {
            const chunks = []; let at = 0, first = true;
            do {
                const to = pageOf(at, first), t = words.slice(at, to).join("").trim(), f = first;
                chunks.push((b, n) => { if (f) head(b); else runningHead(b, n); if (t) b.appendChild(el("p", "rb-text", t)); });
                if (to <= at && !first) break; at = to; first = false;
            } while (at < words.length);
            const out = [chunks[0]];
            /* a spread keeps the drawings opposite the facts; a single page has the whole write-up first */
            if (g.single) { out.push(...chunks.slice(1)); if (pics.length) out.push(sketchPage(box)); }
            else { if (pics.length) out.push(sketchPage(box)); out.push(...chunks.slice(1)); }
            return out;
        };

        /* lay the book out for the room it has, and again when that changes (a phone turned, a window resized) */
        /* placed on whole pixels: centred by margin: auto, an odd gap left it half a pixel over and his art went soft */
        const place = () => {
            const free = (n, s) => Math.max(0, Math.floor((n - 24 - s * g.z) / 2)), top = Math.max(20 * g.z, free(back.clientHeight, g.h));      // room above for Close
            book.style.margin = (top / g.z) + "px 0 " + (12 / g.z) + "px " + (free(back.clientWidth, g.w) / g.z) + "px";
        };
        function layout() {
            const ng = bookGeometry(host.clientWidth, host.clientHeight), k = JSON.stringify(ng); if (k === laid) { place(); return; } laid = k; g = ng;
            book.style.zoom = g.z; book.style.width = g.w + "px"; book.style.height = g.h + "px"; book.classList.toggle("is-single", g.single); place();
            art.width = g.w; art.height = g.h; art.style.width = g.w + "px"; art.style.height = g.h + "px";
            const drawArt = () => { const a = bookArt(g); if (a) { const x = art.getContext("2d"); x.clearRect(0, 0, g.w, g.h); x.drawImage(a, 0, 0); } else bookImage().addEventListener("load", drawArt, { once: true }); }; drawArt();
            for (const c of cells) { c.page.remove(); c.foot.remove(); }
            const boxes = pageBoxes(g);
            cells = boxes.map((b, i) => {
                const pg = el("div", "rb-page " + (i ? "is-right" : "is-left")), body = el("div", "rb-body"), foot = el("div", "rb-foot");
                Object.assign(pg.style, { left: b.x + "px", top: b.y + "px", width: b.w + "px", height: b.h + "px" });
                Object.assign(foot.style, { left: b.fx + "px", top: b.fy + "px", width: b.fw + "px" });
                pg.appendChild(body); book.insertBefore(pg, prevBtn); book.insertBefore(foot, prevBtn); return { page: pg, body, foot };
            });
            /* the arrows where his picture has them: 12 px under the frame's bottom line, 18 px in from each side of the book */
            const ay = 210 + g.h - BOOK_ART.h;
            Object.assign(prevBtn.style, { left: 18 + "px", top: ay + "px" }); Object.assign(nextBtn.style, { left: g.w - 38 + "px", top: ay + "px" });
            const box = boxes[0], mine = ++gen, at = pages.length ? page : 0;
            const done = list => { if (mine !== gen || !back.isConnected) return; pages = list; page = Math.min(Math.max(0, pages.length - 1), at) ; page -= page % cells.length; paint(); };
            if (ledger) fontsReady().then(() => { if (mine === gen && back.isConnected) done(ledgerPages(box)); });
            else done(albumPages(box));
        }
        addEventListener("resize", layout); layout();
        book.focus({ preventScroll: true });
        return shut;
    }

    /* ---------- walking one room ---------- */
    const MS_PER_TILE = 500, FRAME_MS = 84;
    function enter(host, opts) {
        /* opts: { room, facts, edge, zoom(), onLeave, canLeave } */
        const r = opts.room, facts = opts.facts, edge = opts.edge, c = document.createElement("canvas"); c.className = "room-view"; host.appendChild(c);
        /* whose room this is, in the dark to its left */
        const label = el("div", "room-label"), nameLine = el("div", "", facts.name), ownerLine = el("div", "room-owner", String(facts.m.creator || "")); label.append(nameLine, ownerLine); host.appendChild(label);
        /* no room at its left: the top left corner, but under the controls' card where the card is there (a narrower window hid the name
           behind it), and only as wide as the dark beside the room, so it stays left of the room (15 Nov scan, rooms 4) */
        const cardBelow = () => { const b = document.getElementById("playBar"); if (!b || getComputedStyle(b).display === "none") return 0; const q = b.getBoundingClientRect(), h = host.getBoundingClientRect(); return q.width && q.top < innerHeight / 2 && q.left < 60 && q.bottom < innerHeight - 40 ? Math.round(q.bottom - h.top + 12) : 0; };
        const placeLabel = v => {
            const room = v.x, room2 = v.y + s0h(v) / 2, roomy = room >= 216; label.classList.toggle("is-tight", !roomy); label.style.left = roomy ? (room - 16) + "px" : ""; label.style.top = roomy ? room2 + "px" : "";
            const under = roomy ? 0 : cardBelow(); if (under) label.style.top = under + "px"; label.style.maxWidth = !roomy && under && room - 24 >= 96 ? (room - 24) + "px" : "";
        };
        const s0h = v => sizeOf(r).h * v.z;
        const ctx = c.getContext("2d"), s = sizeOf(r), buf = document.createElement("canvas"); buf.width = s.w; buf.height = s.h; const bx = buf.getContext("2d");
        /* you come in over the arrow and stop just past it, or on it if something stands there */
        const ex = exitTiles(r, edge), start = ex[0], solidNow = solidSet(r), past = d => edge === "y" ? [start[0], start[1] - d] : [start[0] - d, start[1]], inward = !solidNow.has(past(2) + "") ? past(2) : past(1);
        const w = { x: start[0], y: start[1], dir: edge === "y" ? 0 : 6, frame: 0, walking: false, pts: [], then: null, last: 0 };
        let hover = null, dead = false, bookOpen = null, raf = 0, moved = false;
        /* on a phone the play bar lies over the bottom of the stage: the room is fitted and centred above it (10 Nov scan b, rooms 13) */
        /* not offsetParent: the bar is position: fixed, whose offsetParent is always null, so this was always 0 (15 Nov scan, rooms 2) */
        const barH = () => { const b = document.getElementById("playBar"); if (!b) return 0; const cs = getComputedStyle(b); if (cs.display === "none" || cs.visibility === "hidden") return 0; const r = b.getBoundingClientRect(); return cs.position !== "static" && r.width > innerWidth * .6 && r.bottom >= innerHeight - 2 ? b.offsetHeight : 0; };
        const fitZoom = () => Math.max(1, Math.floor(Math.min(host.clientWidth / s.w, (host.clientHeight - barH()) / s.h)) || 1);
        const zoomNow = () => Math.max(1, Math.min(opts.zoom(), fitZoom()));      // no looking around in a room, so it's never bigger than the stage
        const place = () => { const z = zoomNow(), W = host.clientWidth, H = host.clientHeight; c.width = W; c.height = H; const room = H - barH(), v = { z, x: Math.round((W - s.w * z) / 2), y: s.h * z > room ? Math.round(room - (s.h - MARGIN) * z) : Math.round((room - s.h * z) / 2) }; placeLabel(v); return v; };      // too tall even at 1x (a phone on its side): the dark above the walls goes first, never the floor's near corner (15 Nov scan, rooms 2)
        let view = place();
        const paint = now => { if (dead) return; view = (c.width !== host.clientWidth || c.height !== host.clientHeight || view.z !== zoomNow()) ? place() : view; bx.clearRect(0, 0, s.w, s.h); paintRoom(bx, r, { facts, walker: w, hover, edges: [edge], now }); ctx.imageSmoothingEnabled = false; ctx.fillStyle = "#000"; ctx.fillRect(0, 0, c.width, c.height); ctx.drawImage(buf, view.x, view.y, s.w * view.z, s.h * view.z); };
        /* Frames only while you walk; otherwise one paint when something changes (the hover tile, the size, a picture arriving, the zoom).
           Nothing in a room moves by itself, so standing still costs nothing (14 Nov scan: it painted the whole room every frame) */
        const loop = now => { raf = 0; if (dead) return; if (w.walking) step(now); paint(now); if (w.walking) raf = requestAnimationFrame(loop); };
        const wake = () => { if (!dead && !raf) raf = requestAnimationFrame(loop); };
        artWatchers.add(wake); addEventListener("resize", wake);
        if (!index) load().then(wake, wake);      // a way in that didn't load the art first (a peeled poster's door): it comes, then the room is drawn whole
        const sized = window.ResizeObserver ? new ResizeObserver(wake) : null; if (sized) sized.observe(host);
        const step = now => {
            const dt = Math.min(200, now - w.last); w.last = now; let budget = dt / MS_PER_TILE;
            while (budget > 0 && w.pts.length) {
                const n = w.pts[0], dx = n[0] - w.x, dy = n[1] - w.y, d = Math.max(Math.abs(dx), Math.abs(dy));
                const face = DIRS.findIndex(q => q[0] === Math.sign(Math.round(dx * 100)) && q[1] === Math.sign(Math.round(dy * 100))); if (face >= 0) w.dir = face;
                if (d < 1e-6) { w.pts.shift(); continue; }
                const st = Math.min(budget, d); w.x += dx / d * st; w.y += dy / d * st; budget -= st;
                if (st >= d - 1e-6) { w.x = n[0]; w.y = n[1]; w.pts.shift(); moved = true; }
            }
            w.frame = (w.frame + dt / FRAME_MS) % 4;
            if (!w.pts.length) { w.walking = false; const t = w.then; w.then = null; if (t) t(); else arrived(); }
        };
        const arrived = () => { if (moved && ex.some(t => t[0] === w.x && t[1] === w.y) && opts.onLeave) { const f = opts.onLeave; opts.onLeave = null; f(); } };
        const go = (to, then) => { const from = [Math.round(w.x), Math.round(w.y)], p = route(r, from, to); if (!p) return false; if (!p.length) { w.pts = []; w.then = null; w.walking = false; w.x = from[0]; w.y = from[1]; if (then) then(); else arrived(); wake(); return true; } w.pts = p; w.then = then || null; if (!w.walking) { w.walking = true; w.last = performance.now(); } wake(); return true; };
        const toPx = e => { const b = c.getBoundingClientRect(); return [(e.clientX - b.left - view.x) / view.z, (e.clientY - b.top - view.y) / view.z]; };
        /* walk up to a thing: the nearest free tile touching it, then it opens */
        const spots = it => {
            const out = [], f = footprint(it);
            if (it.k === "frame" || (it.k === "painting" && it.id === "i_staffdoor")) { const t = Math.floor(it.at); for (const a of [t, t - 1, t + 1]) for (const d of [0, 1]) out.push(it.wall === "l" ? [d, a] : [a, d]); return out; }
            for (let x = f[0] - 1; x <= f[0] + f[2]; x++) for (let y = f[1] - 1; y <= f[1] + f[3]; y++) if (!inFoot(f, x, y)) out.push([x, y]);
            return out;
        };
        const useIt = it => {
            const from = [Math.round(w.x), Math.round(w.y)]; let best = null;
            for (const q of spots(it)) { const p = (q[0] === from[0] && q[1] === from[1]) ? [] : route(r, from, q); if (p && (!best || p.length < best.p.length)) best = { q, p }; }
            if (!best) { for (let x = 0; x < r.w; x++) for (let y = 0; y < r.h; y++) { const f = footprint(it), cx = f ? f[0] + f[2] / 2 : it.wall === "l" ? 0 : it.at, cy = f ? f[1] + f[3] / 2 : it.wall === "l" ? it.at : 0, d = Math.hypot(x + .5 - cx, y + .5 - cy); if (best && d >= best.d) continue; const p = (x === from[0] && y === from[1]) ? [] : route(r, from, [x, y]); if (p) best = { q: [x, y], p, d }; } }
            if (!best) return;
            go(best.q, () => {
                const f = footprint(it); if (f) { const face = DIRS.findIndex(q => q[0] === Math.sign(Math.max(f[0], Math.min(f[0] + f[2] - 1, w.x)) - w.x) && q[1] === Math.sign(Math.max(f[1], Math.min(f[1] + f[3] - 1, w.y)) - w.y)); if (face >= 0) w.dir = face; }
                if (isExitDoor(it)) { if (opts.onLeave) { const f = opts.onLeave; opts.onLeave = null; f(); } return; }
                let what = null;
                if (it.k === "ledger") what = { kind: "ledger" };
                if (it.k === "album") { const a = albumsOf(r, facts).get(it); if (a) what = { kind: "album", album: a }; }
                if (it.k === "frame") { const p = framePic(r, facts, it); if (p) what = { kind: "picture", pic: p }; }
                /* the room's name hides while a book or picture is open: under the dimmer it showed cut off at the book's edge, "Christm" (29 Nov visual scan 10) */
                if (what && !bookOpen) { label.hidden = true; bookOpen = openBook(host, facts, what, () => { bookOpen = null; label.hidden = false; }); }
            });
        };
        /* a staff door (a wall picture, i_staffdoor) is a way out, as the arrow is */
        const isExitDoor = it => !!it && it.k === "painting" && it.id === "i_staffdoor";
        const usable = it => it && (it.k === "ledger" || (it.k === "album" && albumsOf(r, facts).has(it)) || (it.k === "frame" && framePic(r, facts, it)) || isExitDoor(it));
        c.addEventListener("pointermove", e => { const p = toPx(e), t = tileAt(r, p[0], p[1]), it = itemAt(r, p[0], p[1]); c.style.cursor = usable(it) ? "pointer" : "default"; const was = hover; hover = !usable(it) && t[0] >= 0 && t[1] >= 0 && t[0] < r.w && t[1] < r.h && !solidSet(r).has(t[0] + "," + t[1]) ? t : null; if (String(was) !== String(hover)) wake(); });
        c.addEventListener("pointerleave", () => { if (hover) { hover = null; wake(); } });
        c.addEventListener("wheel", e => { e.preventDefault(); if (opts.wheel) opts.wheel(e.deltaY, fitZoom()); wake(); }, { passive: false });
        c.addEventListener("click", e => {
            if (bookOpen) return; const p = toPx(e), it = itemAt(r, p[0], p[1]);
            if (usable(it)) { useIt(it); return; }
            const t = tileAt(r, p[0], p[1]); if (t[0] < 0 || t[1] < 0 || t[0] >= r.w || t[1] >= r.h) return; go(t);
        });
        /* the keyboard's way out (14 Nov scan): Escape or Backspace walks you to the arrow, as clicking it does; a book, the picker or a drawer
           open over the room keeps its own Escape */
        const leaveByKey = () => {
            if (dead || bookOpen || !opts.onLeave) return;
            const at = [Math.round(w.x), Math.round(w.y)];
            if (!w.walking && ex.some(t => t[0] === at[0] && t[1] === at[1])) { const f = opts.onLeave; opts.onLeave = null; f(); return; }
            moved = true; for (const t of ex) if (go(t)) return;
        };
        const keys = e => { if ((e.key !== "Escape" && e.key !== "Backspace") || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return; const at = e.target; if (at && at.closest && at.closest("input, textarea, select, [contenteditable]")) return; if (bookOpen || document.querySelector("#playPicker, .rb-back")) return; e.preventDefault(); leaveByKey(); };
        addEventListener("keydown", keys);
        raf = requestAnimationFrame(loop);
        go(inward);
        return {
            canvas: c,
            close() { dead = true; cancelAnimationFrame(raf); artWatchers.delete(wake); removeEventListener("resize", wake); removeEventListener("keydown", keys); if (sized) sized.disconnect(); if (bookOpen) bookOpen(); c.remove(); label.remove(); },
            repaint: wake, leave: leaveByKey,
            state: () => ({ x: w.x, y: w.y, walking: w.walking, book: !!bookOpen, room: r, facts: { name: facts.name, pictures: facts.pictures.length }, view }),
            test: { go, useIt, toPx }
        };
    }
    const RoomView = window.RoomView = { special, route, load, layouts, roomFor, mazes, mazeFor, eventFor, slugOf, mazeFacts, enter, paintRoom, sizeOf, scr, tileAt, itemAt, footprint, exitTiles, arrowTiles, solidSet, isWall, isRug, floorPixel, FURNI, ghost, drawnBox, onArrow, hallImg, hiddenShare, framePic, indexOf: () => index, onArt: null, regs: null };
})();
