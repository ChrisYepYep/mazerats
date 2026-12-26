/* Fallin' Furni — the page: what is on screen, and what the mouse does to it.

   The room, the walk and the drawing live here. The rules of a round live in
   js/room-game.js, what falls in js/room-drop.js, and the builder's tools in
   js/room-editor.js — which does not run at all unless the page was opened
   with ?edit=1.

   ----------------------------------------------------------------------
   Why the frame rate is capped

   The Shockwave client ran on a Director stage with a fixed tempo, and a good
   part of what makes Origins look like Origins is that it does NOT move
   smoothly. Two rules together: the loop paints at FPS (24), and every drawn
   position is rounded to a whole pixel. Either alone is not enough — capping
   the rate while drawing at fractional offsets gives juddery smoothness, and
   snapping to pixels at 60fps gives a jitter as positions round up and down.

   ----------------------------------------------------------------------
   About the avatar

   The figure comes from Habbo's imaging service, with one part drawn here
   ourselves: eye accessories, which that service renders at head directions
   0, 1, 3, 5 and 6 and silently drops at 2 and 4. See the note above
   `drawEyeAccessory`. */
(function () {
    "use strict";

    const Iso = window.RoomIso;
    const Path = window.RoomPath;
    const Furni = window.RoomFurni;
    const Levels = window.RoomLevels;
    const Game = window.RoomGame;
    const Lobby = window.RoomLobby;

    /* The editor loads only for ?edit=1. It pulls the whole 1,283-item
       catalogue and 15,000 furnidata records — exactly what a level builder
       needs and exactly what a player must not download. */
    const EDITING = new URLSearchParams(location.search).has("edit");

    /* Not decided by the URL. ?edit=1 only says what the visitor is ASKING
       for; `Editor` stays null until the server has confirmed, in
       `admitEditor` below, that they are an owner. Everything on this page
       tests `Editor` to decide whether it is a builder's page or a player's,
       so leaving it null is what actually keeps the editor shut. */
    let Editor = null;

    /* FILES FETCHED WHEN THEY ARE WANTED (16 Dec 2026, the bug scan; open
       since 13 Dec). The page used to load every script up front, the 1.5MB
       furni library and the level editor among them, so its loading screen
       waited behind the library and every player downloaded the editor.

       loadScript adds one of the site's own files and answers true once it
       has run, false if it didn't arrive (asked again next time).
       furniLibrary is the library: started by init for a player, awaited by
       loadLevelFurni (so by Play, Retry and the Beta switch alike) and by the
       hotel view's falling furni; for ?edit, awaited before the editor
       opens. Same file and the same window.FurniLibrary as the old tag. */
    const scripts = new Map();
    function loadScript(src) {
        if (scripts.has(src)) return scripts.get(src);
        const ask = new Promise((resolve) => {
            const s = document.createElement("script");
            s.src = src;
            s.async = false;
            s.onload = () => resolve(true);
            s.onerror = () => { scripts.delete(src); s.remove(); resolve(false); };
            document.body.appendChild(s);
        });
        scripts.set(src, ask);
        return ask;
    }
    function furniLibrary() {
        if (window.FurniLibrary) return Promise.resolve(true);
        return loadScript("js/furni-library.js?v=2").then((ok) => {
            // Arrived but didn't run (a cut-off file): asked again next time.
            if (ok && !window.FurniLibrary) scripts.delete("js/furni-library.js?v=2");
            return Boolean(window.FurniLibrary);
        });
    }

    // Director tempo, near enough. A look, not a performance ceiling.
    const FPS = 24;
    const FRAME_MS = 1000 / FPS;

    /* Milliseconds to cross one tile, and the four-frame cycle walked across
       it — one stride per tile, so the limbs speed up and slow down with the
       feet rather than drifting out of step with them.

       I have had this wrong in both directions. 430 was the first guess; I
       raised it to 500 reasoning that Habbo walks at half a second a tile, and
       that was worse. The client cannot settle it — it holds no walk constant,
       because the SERVER sends each step and the pace is its tick rate (see
       tools/lingo-names.js: sendMoveGoal, and no walk timing anywhere).

       So it was MEASURED off the running client instead. Two walks were
       captured at 50ms and the avatar's travel tracked by frame difference:

           4 grid-diagonal steps, 240px across   ->  513 ms/tile
           6 grid-diagonal steps, 375px across   ->  502 ms/tile

       (A grid-diagonal step moves exactly 64px across and none down, which is
       what makes it a clean ruler; both runs came out flat in y, confirming
       the geometry.) Half a second a tile, near enough.

       Which means the game felt slow for a different reason. It was walking
       further than it needed to — octile costing and a strict corner rule
       between them made 17% of routes longer than the minimum — and an extra
       step reads as sluggishness even when each step is the right length. The
       fix for "too slow" was in js/room-path.js, not here.

       Still live-tunable under ?debug=1 via FallinFurni.setWalkMs(n). */
    let WALK_MS = 500;

    /* A BEAT BEFORE THE SEAT IS ACCEPTED, so the sit reads before the reward.

       `stepFrom` clearing used to do everything on one frame: the figure
       reached the tile, the pose changed to seated, and the seat scored.
       Three events on the same frame read as one, and the one they read as is
       landing on a tile rather than taking the chair.

       So the SCORE waits a moment — and only the score. The figure sits the
       instant it arrives. Holding the pose back instead put it standing on
       the chair for the length of this wait first, which is a worse thing to
       be looking at than the problem it was solving.

       COMMITTED ON ARRIVAL, shown after the wait. Cancelling an unaccepted
       seat when the player clicks away would punish exactly the speed this
       game is asking for — a quick player would lose seats for being quick.
       Arriving is what earns it; this only decides when you see it.

       Live-tunable under ?debug=1 with FallinFurni.setAcceptMs(n): the right
       number here is the one that feels right, and that is found by trying
       them. It has been 200; 150 still reads as a beat rather than the same
       frame, and takes a sixth of a second off every seat in the round —
       which on a fifteen-seat level is two and a half seconds of the clock
       handed back to the player. */
    let ACCEPT_MS = 150;
    const WALK_FRAMES = 4;          // the walk cycle, as animation.xml defines it
    /* 84ms a frame, measured off the running client: the stride opens every
       168ms and a four-frame cycle opens twice. Nothing to do with WALK_MS —
       see the note in avatarAt. */
    const WALK_FRAME_MS = 84;

    /* The imaging service returns size=l at 128x220, DOUBLE the 64x110 the
       64x32 grid is drawn against — measured, not assumed. */
    const SPRITE_SCALE = 0.5;
    const FOOT_PAD = 11;            // feet above the sprite's own bottom edge

    /* THE FIGURE COMES AT THE ROOM'S SCALE, and it is ASKED for small rather
       than shrunk.

       The imaging service renders three sizes, measured rather than assumed:
       l is 128x220, m is 64x110 and s is 33x56. A 64x32 room wants the figure
       at 64x110, which is l halved — that is where SPRITE_SCALE comes from. A
       32x16 room wants half of that again, and the honest way to get it is to
       ask for `s`, which is drawn small. Halving `m` in the browser is a
       DOWNSCALE of pixel art: every hard edge becomes two soft ones, which is
       the one thing this game is careful never to do.

       FOOT_PAD halves with it. Eleven pixels above the sprite's own bottom
       edge at full size is five and a half at half, and six is the rounding
       that keeps the feet on the tile rather than a pixel under it. */
    function avatarSizing() {
        return (Iso.TILE_W && Iso.TILE_W < 64)
            ? { size: "s", scale: 1, footPad: 6 }
            : { size: "l", scale: SPRITE_SCALE, footPad: FOOT_PAD };
    }

    const DEFAULT_FIGURE = "hd-180-1.ch-210-66.lg-270-82.sh-290-80.hr-100-61";
    const STORE_KEY = "mazerats_ff_room_v2";

    /* THE STAND-INS (4 Nov 2026, the owner's: three male, three female). Habbo
       Origins goes offline for maintenance breaks, and a player whose look
       can't be found picks one of these. They are ordinary figures, so with
       Habbo's imaging service up (it is a different host from Origins) they
       are drawn as any other. Our own copies of the same pictures, made by
       tools/ff-standins-build.js with the same six in the same order, cover
       the service being down as well. */
    const STAND_INS = [
        { id: "m1", label: "Blue jumper", figure: "hd-180-1.hr-100-61.ch-210-82.lg-270-64.sh-290-80" },
        { id: "m2", label: "Grey hoodie", figure: "hd-180-2.hr-115-64.ch-255-64.lg-275-62.sh-300-62" },
        { id: "m3", label: "Red T-shirt", figure: "hd-180-3.hr-145-42.ch-215-73.lg-280-82.sh-290-62" },
        { id: "f1", label: "Pink hoodie", figure: "hd-600-2.hr-890-34.ch-660-71.lg-700-92.sh-730-71" },
        { id: "f2", label: "Red top", figure: "hd-600-1.hr-515-45.ch-665-73.lg-710-82.sh-725-92" },
        { id: "f3", label: "Green top", figure: "hd-600-3.hr-515-61.ch-630-85.lg-715-64.sh-725-62" }
    ];
    const STAND_IN_CELL = { s: { w: 33, h: 56 }, l: { w: 128, h: 220 } };
    const standInUrl = (id, size) => `/assets/img/standins/${id}-${size}.png`;
    const isStandIn = (figure) => STAND_INS.some(s => s.figure === figure);
    const standInSheets = new Map();

    /* One picture from a stand-in's sheet, in the shape a real sprite has. A
       row per action (std, sit, four walking frames), a column per direction.
       Null until the sheet has arrived, as a real sprite is not ready yet. */
    function standInSprite(dir, action, frame) {
        // Whoever is being worn, or the first of them for a look we can't draw.
        const who = STAND_INS.find(s => s.figure === state.figure) || STAND_INS[0];
        const size = avatarSizing().size;
        const key = who.id + "-" + size;
        let sheet = standInSheets.get(key);
        if (!sheet) {
            sheet = { img: new Image(), ready: false, cells: new Map() };
            sheet.img.onload = () => { sheet.ready = true; dirty = true; };
            sheet.img.src = standInUrl(who.id, size);
            standInSheets.set(key, sheet);
        }
        if (!sheet.ready) return null;
        const row = action === "sit" ? 1 : action === "wlk" ? 2 + (frame | 0) % WALK_FRAMES : 0;
        const col = ((dir | 0) % 8 + 8) % 8;
        const cellKey = row + ":" + col;
        let cell = sheet.cells.get(cellKey);
        if (!cell) {
            const { w, h } = STAND_IN_CELL[size];
            const cv = document.createElement("canvas");
            cv.width = w;
            cv.height = h;
            cv.getContext("2d").drawImage(sheet.img, col * w, row * h, w, h, 0, 0, w, h);
            // The draw reads the size as it does from an image.
            cv.naturalWidth = w;
            cv.naturalHeight = h;
            cell = { img: cv, ready: true, standIn: true };
            sheet.cells.set(cellKey, cell);
        }
        return cell;
    }

    /* WHAT IS DRAWN FOR THE PLAYER. `real` is the sprite Habbo's imaging
       service gave for the figure being worn, ready or not. A picture that
       failed, or a service that has stopped answering, leaves a stand-in in
       the room rather than nobody; FIGURE_ART_LINE says so. */
    function fallbackFigure(real, dir, action, frame) {
        if (real && real.ready) return real;
        if (!real || real.failed || figureArtDown) return standInSprite(dir, action, frame);
        return null;
    }

    /* The three Origins hotels, as room-figure.js's ORIGINS_HOSTS knows them.
       Anything else - an old stored entry, a hand-edited one - is COM. */
    const HOTELS = ["COM", "ES", "BR"];
    function hotelCode(v) {
        const s = String(v || "").toUpperCase();
        return HOTELS.includes(s) ? s : "COM";
    }

    const state = {
        model: "a",
        floorPattern: "plain", floorColour: null,
        wallPattern: "plain", wallColour: null,
        figure: DEFAULT_FIGURE,
        name: "",
        /* WHICH ORIGINS HOTEL (30 Sept 2026): COM, ES or BR, from the picker
           beside the name box, remembered with the name. `nameHotel` is the
           hotel the habbo being worn was actually found on - the picker can
           be changed and its lookup fail, and the name still worn is then
           from the hotel it came from, not the one now picked. */
        hotel: "COM",
        nameHotel: "COM",
        pos: { x: 3, y: 6 },
        dir: 2,
        path: [],
        /* WHERE THE WALK IS GOING, and what it was when you asked for it.

           Kept because furni lands mid-walk and the route has to be
           reconsidered against a room that has changed — and reconsidering it
           needs to know what you meant, not just where you were pointed.
           `seat` is whether the tile you clicked already had a seat on it:
           you were going there to sit. A seat that lands on a tile you picked
           because it was EMPTY is not one you chose, and walking into it is
           not something to be scored for. */
        goal: null,
        stepFrom: null,
        stepAt: 0,
        /* When the figure landed on a seat and the round has yet to be told,
           or null. See ACCEPT_MS — the wait between sitting and scoring. */
        acceptAt: null,
        // True while that seat is still falling; see advanceWalk.
        acceptHeld: false,
        furni: [],                  // what is standing in the room
        hover: null
    };

    let canvas, ctx, statusEl;
    let dirty = true;               // only repaint when something moved
    let game = null;
    let run = null;                  // the published levels, played in order
    let roundEndedAt = 0;            // when the current round finished
    const sprites = new Map();

    // ---- avatar

    const FIGURE_W = 64, FIGURE_H = 110;
    const MISSING_DIRECTIONS = { 2: false, 4: true };   // value = draw mirrored

    function eyeAccessory(figure) {
        const m = /(?:^|\.)ea-(\d+)(?:-(\d+))?/.exec(figure || "");
        return m ? { set: m[1], colour: m[2] } : null;
    }

    const partSprites = new Map();

    function partSprite(meta, colourHex) {
        const key = meta.file + "|" + colourHex;
        let entry = partSprites.get(key);
        if (entry) return entry.ready ? entry.canvas : null;

        entry = { ready: false, canvas: null, img: new Image() };
        partSprites.set(key, entry);
        entry.img.onload = () => {
            const { naturalWidth: w, naturalHeight: h } = entry.img;
            const src = document.createElement("canvas");
            src.width = w; src.height = h;
            const sctx = src.getContext("2d", { willReadFrequently: true });
            sctx.imageSmoothingEnabled = false;
            sctx.drawImage(entry.img, 0, 0);
            const data = sctx.getImageData(0, 0, w, h);
            const px = data.data;
            const inks = meta.inks || [];
            const n = Math.max(1, inks.length - 1);
            const base = parseInt((colourHex || "#1f1f1f").slice(1), 16);
            const br = (base >> 16) & 255, bg = (base >> 8) & 255, bb = base & 255;
            for (let i = 0; i < px.length; i += 4) {
                if (px[i + 3] < 128) continue;
                const rank = Math.max(0, inks.indexOf(px[i]));
                const f = 0.55 + (rank / n) * 0.45;
                px[i] = Math.round(br * f);
                px[i + 1] = Math.round(bg * f);
                px[i + 2] = Math.round(bb * f);
            }
            sctx.putImageData(data, 0, 0);
            entry.canvas = src;
            entry.ready = true;
            dirty = true;
        };
        entry.img.onerror = () => { entry.ready = false; };
        entry.img.src = "assets/avatar/" + meta.file + ".png";
        return null;
    }

    /* The imaging service renders an Origins eye accessory at head directions
       0, 1, 3, 5 and 6 and drops it at 2 and 4. (7 is the back of the head —
       no face, correctly none.) Those two are composited from the client's own
       part bitmaps so the head can face wherever the body is going.

       Placement is measured: in the 64x110 figure, topLeft = (-regX,
       100 - regY), which reproduces the service's own boxes exactly for all
       five directions it renders. Direction 4 is direction 2 mirrored, at
       x' = 64 - x - width. */
    function drawEyeAccessory(ctx2, figure, dir, sx, sy, scale) {
        const AP = window.AvatarParts;
        if (!AP || !(dir in MISSING_DIRECTIONS)) return;
        const acc = eyeAccessory(figure);
        if (!acc) return;
        const partId = AP.sets[acc.set];
        const meta = partId !== undefined && AP.parts[partId] && AP.parts[partId][2];
        if (!meta) return;

        const colour = (AP.colours && AP.colours[acc.colour]) || "#1f1f1f";
        const sprite = partSprite(meta, colour);
        if (!sprite) return;

        const mirrored = MISSING_DIRECTIONS[dir];
        const x = mirrored ? FIGURE_W - (-meta.regX) - meta.w : -meta.regX;
        const y = 100 - meta.regY;

        ctx2.save();
        ctx2.imageSmoothingEnabled = false;
        if (mirrored) {
            ctx2.translate(Math.round(sx + (x + meta.w) * scale), Math.round(sy + y * scale));
            ctx2.scale(-1, 1);
            ctx2.drawImage(sprite, 0, 0, Math.round(meta.w * scale), Math.round(meta.h * scale));
        } else {
            ctx2.drawImage(sprite,
                Math.round(sx + x * scale), Math.round(sy + y * scale),
                Math.round(meta.w * scale), Math.round(meta.h * scale));
        }
        ctx2.restore();
    }

    /* The walk is FOUR frames, and the service renders each — `&frame=0..3`
       against action=wlk returns four genuinely different images. Asking for
       action=wlk alone returns frame 0 every time, which is why the avatar
       used to slide across the floor with its limbs still. */
    // `carry` is a Habbo carry item (see POWERUPS.carry in js/room-levels.js).
    function avatarSprite(figure, dir, action, frame, carry) {
        const walking = action === "wlk";
        const base = walking ? "wlk" : (action === "sit" ? "sit" : "std");
        const url = "https://www.habbo.com/habbo-imaging/avatarimage?" +
            new URLSearchParams({
                figure, size: avatarSizing().size,
                direction: String(dir),
                head_direction: String(dir),
                action: carry ? `${base},crr=${carry}` : base,
                frame: String(walking ? (frame | 0) % WALK_FRAMES : 0),
                gesture: "sml"
            }).toString();

        let entry = sprites.get(url);
        if (!entry) {
            entry = { img: new Image(), ready: false };
            entry.img.crossOrigin = "anonymous";
            entry.img.onload = () => { entry.ready = true; dirty = true; figureArtHeard(); };
            entry.img.onerror = () => { entry.failed = true; figureArtHeard(); };
            entry.img.src = url;
            sprites.set(url, entry);
        }
        return entry;
    }

    /* HABBO'S IMAGING SERVICE DOWN (4 Nov 2026): the room was empty of the
       player and nothing said why. Up when a handful of the figure's pictures
       have failed and not one has come; gone with the first that does. Said
       on the title now (see status), and over the room as each round starts,
       by when a service that only hangs counts too (figureArtCheck). */
    const FIGURE_ART_LINE = "Habbo's avatar pictures aren't loading just now, so you're wearing a stand-in.";
    const FIGURE_ART_FAILS = 8;
    let figureArtDown = false;

    function figureArtHeard() {
        let ready = 0, failed = 0;
        for (const e of sprites.values()) { if (e.ready) ready++; else if (e.failed) failed++; }
        // Gone only with the first picture that comes, not with a retry's first failure.
        const down = !ready && (figureArtDown || failed >= FIGURE_ART_FAILS);
        if (down === figureArtDown) return;
        figureArtDown = down;
        status(down ? FIGURE_ART_LINE : "", down ? "error" : "");
    }

    function figureArtCheck() {
        for (const e of sprites.values()) if (e.ready) return;
        figureArtDown = true;
        if (!Editor) tell(FIGURE_ART_LINE, "bad");
    }

    // A new room asks again for what failed: the service may be back.
    function figureArtRetry() {
        let any = false;
        for (const [url, e] of sprites) if (e.failed) { sprites.delete(url); any = true; }
        if (any) preload(state.figure);
    }

    function preload(figure) {
        for (let d = 0; d < 8; d++) {
            avatarSprite(figure, d, "std", 0);
            avatarSprite(figure, d, "sit", 0);
            for (let f = 0; f < WALK_FRAMES; f++) avatarSprite(figure, d, "wlk", f);
        }
    }

    // ---- movement

    /* WHAT THE ROOM IS CALLED, to anything reading the page rather than
       looking at it. The canvas's label was written into the markup as "An
       eight by thirteen Habbo guest room" — true of Classic, and said just the
       same over the Library, the six-by-six Square, and every other shape a
       level can be built in. Set here, where the shape changes, and again by
       beginLevel with the level's own name in front. */
    function labelRoom(layout, levelName) {
        const el = canvas || document.getElementById("ff-canvas");
        if (!el || !layout) return;
        const room = layout.painted
            ? `The ${layout.name || "public room"}, a Habbo public room`
            : `A ${layout.cols} by ${layout.rows} Habbo guest room`;
        el.setAttribute("aria-label", levelName ? `${levelName}: ${room}` : room);
    }

    /* PUT A ROOM SHAPE UP. Everything that measures the room reads it from
       RoomIso, so this is the one call that changes it — and it has to happen
       BEFORE anything is placed, clamped or routed against the new room.

       The avatar comes with it: a layout can be smaller than the last one, or
       have a hole where the figure was standing, and a player left off the
       floor can neither walk nor be walked to. Landing them on the level's own
       start tile is what every other caller already means by changing room. */
    function applyLayout(id) {
        const L = window.RoomLayouts;
        if (!L || !Iso.setLayout) return null;
        const next = L.get(id);
        Iso.setLayout(next);
        state.model = next.id;
        labelRoom(next);
        // A different scale means a different set of figure sprites — see
        // avatarSizing. Cheap, and cached per URL, so a room revisited pays
        // nothing.
        preload(state.figure);
        if (!Iso.has(state.pos.x, state.pos.y)) {
            const t = L.firstTile(next);
            state.pos = { x: t.x, y: t.y };
            state.path = []; state.goal = null; state.stepFrom = null; state.acceptAt = null;
        }
        return next;
    }

    /* One Image per overlay, kept for the life of the page. A painted room has
       sixty-odd of them and they never change. */
    const overlayImgs = new Map();

    function roomOverlay(layout, ov) {
        const src = `assets/rooms/${layout.id}/${ov.member}.png`;
        let img = overlayImgs.get(src);
        if (!img) {
            img = new Image();
            img.onload = () => { dirty = true; };
            img.src = src;
            overlayImgs.set(src, img);
        }
        return img;
    }

    let blockedTiles = new Set();
    function refreshBlocked() {
        blockedTiles = game && game.state === Game.RUNNING
            ? game.blocked()
            : Furni.blockedTiles(state.furni);
    }
    function blocked(x, y) { return blockedTiles.has(Iso.key(x, y)); }

    /* ---- BOBBA DOORMATS (13 Nov 2026, the owner's rework of the poi). A
       doormat is floor: the figure walks over it, and arriving on it - the
       end of a walk or a step on the way through - sticks them for
       RoomGame.STUCK_MS ("Oh Bobba! Stuck for 3 seconds!"). A click plans
       the plain shortest route, mats and all, so walking over one that is
       already down is the player's mistake. One that FALLS onto a route
       already being walked is not, and the route goes round it, as it does
       round a chair (repathIfBlocked). The drop rules never let a mat land on
       the only way to a seat (wallsOf in js/room-drop.js). */
    function matKeys() {
        const out = new Set();
        for (const f of state.furni) {
            if (f.role !== "poi") continue;
            for (const t of Furni.tilesOf(f)) out.add(Iso.key(t.x, t.y));
        }
        return out;
    }
    // The mats there were when the walk was planned; any others are new.
    let knownMats = new Set();
    const stuckNow = (now) => Boolean(game && game.isStuck && game.isStuck(now));
    // Round every mat if there is a way round, over them if not.
    function routeAvoidingMats(goal, seat) {
        const mats = matKeys();
        if (mats.size) {
            const r = Path.findPath(state.pos, goal, (x, y) => blocked(x, y) || mats.has(Iso.key(x, y)), seat);
            if (r && r.length) return r;
        }
        return Path.findPath(state.pos, goal, blocked, seat);
    }

    /* "Oh Bobba!" over the room for as long as the figure is stuck, on the
       game clock, so a pause holds it too. */
    function bobbaPop(now) {
        Sound.sfx("poi");
        renderHud(now);
        syncBobbaPop(now);
        dirty = true;
    }
    /* Not over the pause menu, and not through a Restart (14 Nov 2026, the
       scan's M1): the tick that keeps this in step returns early while the
       game is paused or a room is loading, so setPaused and beginLevel ask
       it too, and paused or loading it is down. */
    let bobbaShown = false;
    function syncBobbaPop(now) {
        const on = !paused && !loading && stuckNow(now);
        if (on === bobbaShown) return;
        bobbaShown = on;
        const el = document.getElementById("ff-bobbapop");
        if (!el) return;
        el.hidden = !on;
        if (on) {
            const n = el.firstElementChild;
            if (n) { n.style.animation = "none"; void n.offsetWidth; n.style.animation = ""; }
        }
    }

    /* Which way a seat faces, in the same eight-direction compass the figure
       uses. A furni's rotation resolves to a client DIRECTION (see
       RoomFurni.variantAt) and Habbo numbers furni directions and avatar
       directions the same way round, so it carries straight across. */
    function seatFacing(seat) {
        const v = Furni.variantAt(seat.className, seat.state || 0, seat.rotation || 0);
        return v ? v.facing : null;
    }

    /* The seat the figure is sitting on: one that has LANDED. A seat still
       falling onto the tile is not there yet, and sitting in mid-air under it
       is what the figure did before advanceWalk learned to wait for it. */
    function seatUnderfoot() {
        const seat = Furni.seatAt(state.furni, state.pos.x, state.pos.y);
        return seat && !(game && game.inAir(seat)) ? seat : null;
    }

    function avatarAt(now) {
        if (!state.stepFrom) {
            const c = Iso.tileCenter(state.pos.x, state.pos.y);
            const seat = game && seatUnderfoot();
            /* Sitting DOWN turns you to face the way the chair faces — you do
               not perch on a sofa still looking wherever you walked in from.
               Falls back to the walking direction for furni the library has no
               entry for.

               The figure sits the instant it lands, with no beat in between.
               ACCEPT_MS delays the SCORE, not the sitting: holding the pose
               back made the figure stand on the chair for the length of that
               wait first, which is a worse thing to be looking at than the
               problem it was solving. */
            const facing = seat ? seatFacing(seat) : null;
            // Raised or lowered to the seat's own height (SEAT_FIT).
            const lift = seat ? seatFit(seat).lift * (Iso.TILE_H / 32) : 0;
            return {
                sx: c.sx, sy: c.sy - lift,
                seat,
                action: seat ? "sit" : "std",
                frame: 0,
                dir: facing === null ? state.dir : facing
            };
        }
        const t = Math.min(1, (now - state.stepAt) / (state.stepMs || WALK_MS));
        const a = Iso.tileCenter(state.stepFrom.x, state.stepFrom.y);
        const b = Iso.tileCenter(state.pos.x, state.pos.y);
        /* THE LEGS RUN ON THEIR OWN CLOCK, not on the tile's.

           This used to fit exactly one four-frame cycle into each tile, on the
           reasoning that one stride per tile keeps the feet honest. It reads as
           trudging, and measurement says why: in the real client the stride
           opens every 168ms — twice per cycle, so a frame every 84ms, near
           enough 12fps, about 5.9 frames across a 493ms tile. One cycle per
           tile is 4 frames at 8fps, two thirds the rate. The avatar was
           covering the ground at the right speed while moving its limbs too
           slowly, which is exactly what "sluggish but the speed matches" looks
           like.

           So the cycle free-runs on the clock and the tile no longer divides
           it. The phase carries across steps by construction, which is also
           more correct than restarting at frame 0 every tile. */
        const frame = Math.floor(now / (boosted(now) ? POWER_FRAME_MS : WALK_FRAME_MS)) % WALK_FRAMES;
        return {
            sx: a.sx + (b.sx - a.sx) * t,
            sy: a.sy + (b.sy - a.sy) * t,
            action: "wlk",
            frame,
            dir: state.dir
        };
    }

    /* Tell the round what the figure landed on. Also the flush — anything that would let a later arrival be
       processed before this one calls it first, so the order the game sees is
       always the order the player walked, whatever the timings do.

       In practice a seat is at least one step away and a step is more than
       twice the wait, so the two cannot overlap; the flush is there so that
       staying true does not depend on those two numbers keeping their present
       relationship. */
    function acceptSeat(now) {
        state.acceptAt = null;
        state.acceptHeld = false;
        if (!game || game.state !== Game.RUNNING) return;
        const what = game.arrivedAt(state.pos, now);
        if (what) { renderHud(now); dirty = true; }
        if (what === "sat" || what === "won") Sound.sfx("seat", game.streak);
        else if (what === "wrong" || what === "decoy") Sound.sfx(what);
        else if (what === "poi") bobbaPop(now);       // a poi that is a seat
        else if (what === "power") sitOnPower(now);
    }

    function beginStep(now) {
        // The flush, stamped with the arrival it is settling, as every
        // acceptance is — see advanceWalk.
        if (state.acceptAt !== null) acceptSeat(state.acceptAt);
        const next = state.path.shift();
        state.stepFrom = { x: state.pos.x, y: state.pos.y };
        state.pos = { x: next.x, y: next.y };
        state.dir = next.dir;
        state.stepAt = now;
        // A step keeps the length it started with: the coffee wearing off
        // mid-tile does not jerk the figure back.
        state.stepMs = boosted(now) ? POWER_WALK_MS : WALK_MS;
        dirty = true;
    }

    /* Clicking a tile. A SEAT is the one occupied tile you may walk into —
       that is the whole game — and everything else with furni on it is an
       obstacle, so clicking a bar desk leaves the figure where it is rather
       than walking it into the furniture.

       Nothing happens on such a click, rather than the figure sidling up to
       the nearest free tile beside it. A guess about where you meant to go is
       worse than no movement when the clock is running: it costs the same
       seconds and puts you somewhere you did not ask for. */
    function walkTo(x, y) {
        const seat = Furni.seatAt(state.furni, x, y);
        const route = Path.findPath(state.pos, { x, y }, blocked, !!seat);
        if (!route || !route.length) return;
        state.goal = { x, y, seat: !!seat };
        state.path = route;
        knownMats = matKeys();
        // Stuck on a doormat, the walk waits for it to let go (advanceWalk).
        if (!state.stepFrom && !stuckNow(gameNow())) beginStep(gameNow());
    }

    /* THE ROOM CHANGED WHILE YOU WERE WALKING.

       A route is worked out once, at the click, and furni goes on falling
       after that. Nothing re-checked it, so a piece that landed on a tile
       further down the route was simply walked through — and if that piece
       was a seat, walking through it counted as sitting on the wrong one:
       minus seventy-five and the streak gone, for a collision the player
       neither caused nor could have seen coming. That is the bug testers kept
       hitting.

       So every landing re-asks the question the click asked, from where the
       figure is standing now. Three outcomes:

         still clear      nothing to do; the walk carries on uninterrupted
         blocked en route a way round exists, and the figure takes it
         no way round     the walk stops where it is

       The goal keeps the intent it was given. If you were walking to a seat
       you can still walk into it; if you picked an empty tile and something
       has since landed on it, you stop short rather than sitting on a chair
       you never chose. */
    function repathIfBlocked() {
        // Doormats that have come down (or begun to) since the walk was planned.
        const mats = matKeys();
        const fresh = new Set([...mats].filter(k => !knownMats.has(k)));
        knownMats = mats;
        if (!state.goal) return;

        // One falling on where you were going stops you short, as a chair does.
        if (fresh.has(Iso.key(state.goal.x, state.goal.y)) && !state.goal.seat) {
            state.path = [];
            state.goal = null;
            dirty = true;
            return;
        }

        /* THE GOAL FIRST, and before the "is there anything left to walk"
           check, because on the LAST step there is not. beginStep shifts the
           final tile off the path and animates into it, so for most of a
           second the figure is still travelling with an empty path — and a
           seat landing on the destination in that window is the narrowest
           and nastiest version of this bug. Dropping the goal here is what
           stops it being scored. */
        if (blocked(state.goal.x, state.goal.y) && !state.goal.seat) {
            state.path = [];
            state.goal = null;
            dirty = true;
            return;
        }

        if (!state.path.length) return;
        const onMat = state.path.some(s => fresh.has(Iso.key(s.x, s.y)));
        if (!onMat && !state.path.some(s => blocked(s.x, s.y))) return;

        /* `state.pos` is already the tile being walked INTO — beginStep moves
           it there and animates across afterwards — so it is where the figure
           will be standing whether or not a step is in flight, and that is
           where any new route starts. A step already under way is committed
           either way; it cannot be redirected mid-tile. */
        const route = routeAvoidingMats({ x: state.goal.x, y: state.goal.y }, state.goal.seat);

        if (route && route.length) {
            state.path = route;
        } else {
            state.path = [];
            state.goal = null;
        }
        dirty = true;
    }

    /* ---- THE POWER-UPS (25 Oct 2026): coffee, brain freeze, love potion.

       The owner's design, every part of it, first for the coffee and then
       for each one after it:

         the furni     each drops onto a tile the builder sets, facing the way
                       they set, at a moment they set — once so many seats
                       have landed ("after the first chair"). The level's
                       `powerups`, edited on the Rules tab; js/room-drop.js
                       does the drop and keeps the tile in front clear.
         getting it    DOUBLE-CLICK it, as in the hotel: the figure walks to
                       the tile IN FRONT of it, turns to it, and is handed the
                       thing. One of each a round.
         holding it    the hand item, in the hand, while it lasts — Habbo's own
                       carry items from the Origins sprites (POWERUPS.carry in
                       js/room-levels.js), drawn by the imaging service.
         what it does  coffee: POWER_WALK_MS steps for 8 seconds. Brain freeze:
                       the round's clock stops for 5 (RoomGame.freeze), the
                       furni keeps falling. Love potion: a life.

       What each is — its furni, item, length and tip — is in one table,
       RoomLevels.POWERUPS, which the editor, the drop and the server read
       too. */
    const POWER_WALK_MS = 330;          // a step while the coffee lasts (WALK_MS is 500)
    const POWER_FRAME_MS = 56;          // the legs to match (WALK_FRAME_MS 84)
    const DOUBLE_TAP_MS = 500;          // two taps on it inside this (Windows' own double-click time)
    const POWERS = () => (window.RoomLevels && RoomLevels.POWERUPS) || {};
    const power = {
        round: null,
        until: {},                      // kind -> when its effect ends
        had: new Set(),                 // kinds used this round
        seen: new Set(),                // kinds whose furni has landed
        carry: null,                    // { item, until }: what is in the hand
        want: null,                     // the one being walked to
        tap: 0, tapOn: null             // the first click of a double-click
    };

    const boosted = (now) => (power.until.coffee || 0) > now;
    // The hand item showing, or 0.
    const carrying = (now) => (power.carry && power.carry.until > now ? power.carry.item : 0);

    // The power-ups standing in the room, each { p, f }.
    function powerMachines() {
        const list = (game && game.round && game.round.powerups) || [];
        return list.filter(p => p.furni && !game.inAir(p.furni)).map(p => ({ p, f: p.furni }));
    }

    const covers = (f, x, y) => Furni.tilesOf(f).some(t => t.x === x && t.y === y);

    /* IS THE POINTER ON ITS ARTWORK — not the floor tile under the pointer,
       which is what a click is otherwise turned into. A machine stands four
       tiles' worth of pixels tall, so a click on its body maps to a floor tile
       BEHIND it, and the first version, which only asked about its own tile,
       ignored every double-click a player actually made (the owner's: "double
       clicking the mochamaster doesn't do anything"). Read pixel by pixel, so
       the empty corners of a sprite still let a click through to the floor;
       the shadow does not count. */
    const alphaOf = new Map();          // a sprite's alpha, read once
    function onArtwork(f, px, py) {
        for (const p of Furni.partsOf(f, performance.now()) || []) {
            if (!p.url || /_sd\d*\.png$/.test(p.url)) continue;
            const e = Furni.sprite(p.url);
            if (!e.ready || e.failed) continue;
            const w = e.img.naturalWidth, h = e.img.naturalHeight;
            let lx = Math.floor(px - p.x);
            const ly = Math.floor(py - p.y);
            if (lx < 0 || ly < 0 || lx >= w || ly >= h) continue;
            if (p.flip) lx = w - 1 - lx;
            let a = alphaOf.get(p.url);
            if (a === undefined) {
                try {
                    const c = document.createElement("canvas");
                    c.width = w; c.height = h;
                    const g = c.getContext("2d");
                    g.drawImage(e.img, 0, 0);
                    a = g.getImageData(0, 0, w, h).data;
                } catch (err) { a = null; }   // unreadable: the box will do
                alphaOf.set(p.url, a);
            }
            if (!a || a[(ly * w + lx) * 4 + 3] > 24) return true;
        }
        return false;
    }

    /* A click on the room, before it is walked to. Two on the same power-up
       in quick succession are the double-click; one alone does nothing, as a
       click on any other furni does. Taps are counted here rather than with
       a dblclick listener so a phone's double TAP works the same. `px, py`
       is the click on the canvas, for the artwork test above. The one nearest
       the viewer wins where two overlap. */
    function powerClick(t, px, py) {
        // The ones you sit in (the love potion's Pod) are walked into like
        // any seat, with a single click; this is for the ones you use.
        const hits = powerMachines().filter(({ p, f }) => !(POWERS()[p.kind] || {}).sit &&
            ((t && covers(f, t.x, t.y)) || (px !== undefined && onArtwork(f, px, py))));
        if (!hits.length) { power.tap = 0; power.tapOn = null; return false; }
        hits.sort((a, b) => Furni.tileDepth(b.f.x, b.f.y) - Furni.tileDepth(a.f.x, a.f.y));
        const hit = hits[0];
        const now = performance.now();
        if (power.tap && power.tapOn === hit.p && now - power.tap < DOUBLE_TAP_MS) {
            power.tap = 0; power.tapOn = null;
            fetchPower(hit.p, hit.f);
        } else {
            power.tap = now; power.tapOn = hit.p;
        }
        return true;
    }

    /* Walk up to it — to THE TILE IN FRONT OF IT, always, as the owner asked;
       the round keeps that tile clear of falling furni (RoomDrop's
       `reserved`). Only if it cannot be stood on or reached (the builder put
       it against a wall, or decor stands there) does this fall back to
       whichever side is nearest. */
    function fetchPower(p, m) {
        const def = POWERS()[p.kind] || {};
        if (power.had.has(p.kind)) {
            game.message = `One ${(def.name || "power-up").toLowerCase()} a round.`;
            renderHud(gameNow());
            return;
        }
        const front = window.RoomDrop && RoomDrop.powerupFront ? RoomDrop.powerupFront(p) : null;
        if (front && Iso.has(front.x, front.y) && !blocked(front.x, front.y) && !covers(m, front.x, front.y)) {
            const here = state.pos.x === front.x && state.pos.y === front.y;
            const route = here ? [] : Path.findPath(state.pos, { x: front.x, y: front.y }, blocked, false);
            if (here || (route && route.length)) {
                power.want = { x: front.x, y: front.y, p, machine: m, front: true };
                if (!here) walkTo(front.x, front.y);
                return;
            }
        }
        // Already beside it: no walk, it is handed over (powerTick).
        if (!covers(m, state.pos.x, state.pos.y) && Furni.tilesOf(m).some(t =>
            Math.max(Math.abs(t.x - state.pos.x), Math.abs(t.y - state.pos.y)) === 1)) {
            power.want = { x: state.pos.x, y: state.pos.y, p, machine: m };
            return;
        }
        let best = null;
        for (const t of Furni.tilesOf(m)) {
            for (const d of Path.DIRS) {
                const x = t.x + d.dx, y = t.y + d.dy;
                if (!Iso.has(x, y) || blocked(x, y) || covers(m, x, y)) continue;
                const route = Path.findPath(state.pos, { x, y }, blocked, false);
                if (route && route.length && (!best || route.length < best.len)) best = { x, y, len: route.length };
            }
        }
        if (!best) {
            game.message = `You can't get to the ${def.furniName || "power-up"} from here.`;
            renderHud(gameNow());
            return;
        }
        power.want = { x: best.x, y: best.y, p, machine: m };
        walkTo(best.x, best.y);
    }

    // A new round: nothing had, nothing running, nothing being walked to.
    function powerArm() {
        power.round = game;
        power.until = {};
        power.freezeSpan = null;
        power.had = new Set();
        power.seen = new Set();
        power.carry = null;
        power.want = null;
        power.tap = 0; power.tapOn = null;
    }

    /* HANDED OVER: what each one does. The hand item goes up for as long as
       the effect lasts — the potion's, which is a life rather than a spell,
       for a moment. */
    function grantPower(p, now) {
        const def = POWERS()[p.kind] || {};
        power.had.add(p.kind);
        /* Used: the drop rules stop keeping a way to it open (spotsFor's
           owesPower in js/room-drop.js). */
        if (p.furni) p.furni.used = true;
        power.carry = { item: def.carry, until: now + (def.ms || 3000) };
        if (p.kind === "coffee") {
            power.until.coffee = now + def.ms;
            game.message = "Coffee! Quicker on your feet for 8 seconds.";
            Sound.sfx("coffee");
        } else if (p.kind === "freeze") {
            power.until.freeze = now + def.ms;
            // Kept past the end, for the room's ice and snow to fade out on.
            power.freezeSpan = { from: now, to: now + def.ms };
            if (game.freeze) game.freeze(now, def.ms);
            game.message = "Brain Freeze! Clock frozen for 5 seconds.";
            Sound.sfx("freeze");
        } else if (p.kind === "potion") {
            if (run) {
                run.lives += 1;
                run.potions = (run.potions || 0) + 1;
            }
            game.message = run ? "Love potion! One extra life." : "Love potion! (An extra life, in a run.)";
            Sound.sfx("life");
            lifePop();
        }
        renderHud(now);
        dirty = true;
    }

    /* SAT IN THE RAINBOW POD (the owner's: "the player must sit in it, and
       it fades away when they sit in it, extra life graphic on screen"). The
       life is given the moment the seat counts (acceptSeat); the Pod fades
       out over POD_FADE_MS with the figure still sitting in it, and is then
       taken out of the room, which leaves the figure standing on its tile. */
    const POD_FADE_MS = 700;
    function sitOnPower(now) {
        const list = (game && game.round && game.round.powerups) || [];
        const p = list.find(q => q.furni && covers(q.furni, state.pos.x, state.pos.y));
        if (!p || power.had.has(p.kind)) return;
        grantPower(p, now);
        p.furni.fadeAt = now;
    }

    // Faded out: gone from the room, and the tile is floor again.
    function clearFaded(now) {
        const r = game && game.round;
        if (!r) return;
        const gone = r.placed.filter(f => f.fadeAt && now - f.fadeAt >= POD_FADE_MS);
        if (!gone.length) return;
        r.placed = r.placed.filter(f => !gone.includes(f));
        r.landed = r.landed.filter(f => !gone.includes(f));
        state.furni = game.renderList();
        refreshBlocked();
        dirty = true;
    }

    /* THE EXTRA LIFE, said over the room: the count-in's own heart and "+1"
       (lifeBeat), popped up in the middle for a moment while play carries
       on. Takes no clicks. */
    let lifePopTimer = 0;
    function lifePop() {
        const el = document.getElementById("ff-lifepop");
        if (!el) return;
        const n = el.querySelector(".ff-countin-n");
        el.hidden = false;
        n.style.animation = "none";
        void n.offsetWidth;
        n.style.animation = "";
        clearTimeout(lifePopTimer);
        lifePopTimer = setTimeout(() => { el.hidden = true; }, 1500);
    }

    // Every frame of a running round, after the walk and the drops.
    function powerTick(now) {
        if (power.round !== game) powerArm();
        clearFaded(now);

        // One has just landed: a twinkle, and the hand item's images on their
        // way so the figure has them by the time it is handed one.
        for (const { p } of powerMachines()) {
            if (power.seen.has(p.kind)) continue;
            power.seen.add(p.kind);
            preloadCarry((POWERS()[p.kind] || {}).carry);
            Sound.sfx("coffeeAppear");
        }

        const w = power.want;
        if (w) {
            /* Aimed at the front: there, and only there. Otherwise any tile
               beside it. A piece landing on the way stops the figure a step
               short (repathIfBlocked); stopped short, the walk is planned
               again, a few times. Only a click of the player's own (see the
               canvas's click) calls it off. */
            const still = !state.stepFrom && !state.path.length;
            const arrived = w.front
                ? still && state.pos.x === w.x && state.pos.y === w.y
                : still && !covers(w.machine, state.pos.x, state.pos.y) &&
                  Furni.tilesOf(w.machine).some(t => Math.max(Math.abs(t.x - state.pos.x), Math.abs(t.y - state.pos.y)) === 1);
            if (arrived) {
                power.want = null;
                // Facing it, as the hotel turns you to it.
                const t = Furni.tilesOf(w.machine)[0];
                const dx = Math.sign(t.x - state.pos.x), dy = Math.sign(t.y - state.pos.y);
                const dir = Path.DIRS.findIndex(d => d.dx === dx && d.dy === dy);
                if (dir >= 0) state.dir = dir;
                grantPower(w.p, now);
            } else if (still && !state.goal) {
                power.want = null;
                if ((w.tries || 0) < 3) {
                    fetchPower(w.p, w.machine);
                    if (power.want) power.want.tries = (w.tries || 0) + 1;
                }
            }
        }

        for (const kind of Object.keys(power.until)) {
            if (power.until[kind] && now >= power.until[kind]) {
                power.until[kind] = 0;
                Sound.sfx("coffeeEnd");
                dirty = true;
            }
        }
        if (power.carry && now >= power.carry.until) { power.carry = null; dirty = true; }
    }

    /* ---- THE ROOM FROZEN, while a brain freeze holds the clock (25 Oct
       2026, the owner's: "have snow falling over the game", and "turning
       the floor to ice … give it a go but be prepared to revert").

       How much of it is showing, 0 to 1: in over FREEZE_FADE_MS as the
       freeze starts, out over the same once it ends. */
    const FREEZE_FADE_MS = 400;
    // The ice floor, on trial: false takes it out and leaves the snow.
    const ICE_FLOOR = true;
    function freezeFade(now) {
        const s = power.freezeSpan;
        if (!s || !game || power.round !== game) return 0;
        if (now < s.from || now > s.to + FREEZE_FADE_MS) return 0;
        return Math.min(1, (now - s.from) / FREEZE_FADE_MS, (s.to + FREEZE_FADE_MS - now) / FREEZE_FADE_MS);
    }

    // A steady scramble of a pair of numbers, 0 to 1 — the same every frame.
    const scramble = (a, b) => {
        let h = (a * 374761393 + b * 668265263) | 0;
        h = (h ^ (h >>> 13)) * 1274126177 | 0;
        return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
    };

    /* THE ICE FLOOR: the floor's own pattern kept, turned to ice — its colour
       swapped for a pale ice blue ("color" keeps the light and dark of the
       tiles, so the pattern still shows through), lightened, then polished:
       short bright streaks along the grain of the tiles and a few glints
       that twinkle. Clipped to the floor, under everything standing on it. */
    function drawIceFloor(ctx2, k, now) {
        const W = ctx2.canvas.width, H = ctx2.canvas.height;
        const u = Iso.HALF_W / 32;          // a half-scale room's pixels
        drawIceEdges(ctx2, k, u);
        ctx2.save();
        Iso.floorPath(ctx2);
        ctx2.clip();
        ctx2.globalCompositeOperation = "color";
        ctx2.globalAlpha = 0.9 * k;
        ctx2.fillStyle = "#8fd3f6";
        ctx2.fillRect(0, 0, W, H);
        ctx2.globalCompositeOperation = "screen";
        ctx2.globalAlpha = 0.58 * k;
        ctx2.fillStyle = "#9cc9e4";
        ctx2.fillRect(0, 0, W, H);
        ctx2.globalCompositeOperation = "source-over";
        /* Sheen: broad, faint bands of reflected light across the whole
           sheet, running down the room the way light lies on a frozen pond. */
        // Each band is two nested strips, the inner brighter: a soft edge in
        // two fills rather than a gradient per pixel.
        ctx2.fillStyle = "#ffffff";
        const band = (x0, w, a) => {
            ctx2.globalAlpha = k * a;
            ctx2.beginPath();
            ctx2.moveTo(x0, 0);
            ctx2.lineTo(x0 + w, 0);
            ctx2.lineTo(x0 + w - 2 * H, H);
            ctx2.lineTo(x0 - 2 * H, H);
            ctx2.closePath();
            ctx2.fill();
        };
        for (let b = 0; b < W + 2 * H; b += Math.round(170 * u)) {
            band(b, Math.round(30 * u), 0.07);
            band(b + Math.round(9 * u), Math.round(12 * u), 0.08);
        }
        // Frost where the ice meets the walls: the back edges, and any edge
        // against a hole in the room.
        for (let y = 0; y < Iso.ROWS; y++) {
            for (let x = 0; x < Iso.COLS; x++) {
                if (!Iso.has(x, y)) continue;
                const t = Iso.tileTop(x, y);
                ctx2.fillStyle = "#ffffff";
                if (!Iso.has(x, y - 1)) {           // the north-east edge
                    for (let i = 0; i < Iso.HALF_W; i += 2) {
                        const fx = t.sx + i, fy = t.sy + Math.floor(i / 2);
                        const r = scramble(x * 64 + i, y + 3);
                        ctx2.globalAlpha = k * (0.35 + 0.35 * r);
                        ctx2.fillRect(fx, fy + 1, 2, 1 + Math.round(r * 2 * u));
                    }
                }
                if (!Iso.has(x - 1, y)) {           // the north-west edge
                    for (let i = 0; i < Iso.HALF_W; i += 2) {
                        const fx = t.sx - i - 2, fy = t.sy + Math.floor(i / 2);
                        const r = scramble(x + 5, y * 64 + i);
                        ctx2.globalAlpha = k * (0.35 + 0.35 * r);
                        ctx2.fillRect(fx, fy + 1, 2, 1 + Math.round(r * 2 * u));
                    }
                }
            }
        }
        for (let y = 0; y < Iso.ROWS; y++) {
            for (let x = 0; x < Iso.COLS; x++) {
                if (!Iso.has(x, y)) continue;
                const r = scramble(x + 11, y + 7);
                const t = Iso.tileTop(x, y);
                // Polish: two short parallel streaks along the tile's grain.
                if (r < 0.5) {
                    const len = Math.round((7 + r * 16) * u);
                    const ox = Math.round((-10 + r * 18) * u), oy = Math.round((8 + r * 10) * u);
                    ctx2.fillStyle = "#ffffff";
                    ctx2.globalAlpha = 0.62 * k;
                    for (let i = 0; i < len; i++) ctx2.fillRect(t.sx + ox + 2 * i, t.sy + oy + i, 2, 1);
                    ctx2.globalAlpha = 0.3 * k;
                    for (let i = 0; i < len - 3; i++) ctx2.fillRect(t.sx + ox - 4 + 2 * i, t.sy + oy + 3 + i, 2, 1);
                }
                // A hairline crack, here and there: a short zig-zag.
                if (r > 0.6 && r < 0.68) {
                    let cx = Math.round(t.sx + (-12 + r * 20) * u), cy = Math.round(t.sy + (10 + r * 6) * u);
                    ctx2.fillStyle = "#5aa2cf";
                    ctx2.globalAlpha = 0.55 * k;
                    for (let i = 0; i < Math.round(9 * u); i++) {
                        ctx2.fillRect(cx, cy, 1, 1);
                        const s = scramble(x * 31 + i, y * 17);
                        cx += s < 0.5 ? 1 : 2;
                        cy += s < 0.3 ? -1 : 1;
                    }
                }
                // A glint, twinkling on its own beat.
                if (r > 0.82) {
                    const tw = 0.45 + 0.55 * Math.max(0, Math.sin(now / 260 + r * 40));
                    const gx = Math.round(t.sx + (-8 + r * 16) * u), gy = Math.round(t.sy + (10 + r * 8) * u);
                    ctx2.globalAlpha = 0.85 * k * tw;
                    ctx2.fillStyle = "#ffffff";
                    ctx2.fillRect(gx - 1, gy, 3, 1);
                    ctx2.fillRect(gx, gy - 1, 1, 3);
                }
            }
        }
        ctx2.restore();
    }

    /* THE FLOOR'S FRONT EDGES TO ICE AS WELL (the owner's: "make sure the
       bottom edges turn to ice as well"). The room draws its floor as a slab
       whose thickness shows along every open front edge (FLOOR_EDGE in
       js/room-iso.js, five pixels); each of those faces is found the same way
       — a tile with no floor beyond it to the front right or front left — and
       given the floor's ice, a frosted lip along its top and a row of
       icicles hanging off its bottom. A painted room has no slab to freeze. */
    const SLAB = 5;                     // RoomIso's FLOOR_EDGE
    function drawIceEdges(ctx2, k, u) {
        if (Iso.layout && Iso.layout.painted) return;
        const W = ctx2.canvas.width, H = ctx2.canvas.height;
        const depth = SLAB;                 // not scaled: nor is the room's
        const faces = [];
        for (let y = 0; y < Iso.ROWS; y++) {
            for (let x = 0; x < Iso.COLS; x++) {
                if (!Iso.has(x, y)) continue;
                const t = Iso.tileTop(x, y);
                const east = { x: t.sx + Iso.HALF_W, y: t.sy + Iso.HALF_H };
                const south = { x: t.sx, y: t.sy + Iso.TILE_H };
                const west = { x: t.sx - Iso.HALF_W, y: t.sy + Iso.HALF_H };
                if (!Iso.has(x + 1, y)) faces.push({ a: east, b: south, seed: x * 97 + y, right: true });
                if (!Iso.has(x, y + 1)) faces.push({ a: south, b: west, seed: x * 89 + y * 7 + 3, right: false });
            }
        }
        if (!faces.length) return;
        ctx2.save();
        ctx2.beginPath();
        for (const f of faces) {
            ctx2.moveTo(f.a.x, f.a.y);
            ctx2.lineTo(f.b.x, f.b.y);
            ctx2.lineTo(f.b.x, f.b.y + depth);
            ctx2.lineTo(f.a.x, f.a.y + depth);
            ctx2.closePath();
        }
        ctx2.clip();
        ctx2.globalCompositeOperation = "color";
        ctx2.globalAlpha = 0.9 * k;
        ctx2.fillStyle = "#8fd3f6";
        ctx2.fillRect(0, 0, W, H);
        ctx2.globalCompositeOperation = "screen";
        ctx2.globalAlpha = 0.5 * k;
        ctx2.fillStyle = "#9cc9e4";
        ctx2.fillRect(0, 0, W, H);
        ctx2.restore();

        /* The frosted lip and the icicles, along each face — stepped two
           across and one down, as the room's own edges are drawn. */
        ctx2.save();
        for (const f of faces) {
            const n = Math.round(Math.abs(f.b.x - f.a.x) / 2);
            const dir = f.b.x > f.a.x ? 1 : -1;
            const slope = (f.b.y - f.a.y) / (n || 1);
            for (let i = 0; i < n; i++) {
                const px = Math.round(f.a.x + dir * 2 * i) - (dir < 0 ? 2 : 0);
                const py = Math.round(f.a.y + slope * i);
                // The lip: bright just under the floor's edge.
                ctx2.globalAlpha = 0.7 * k;
                ctx2.fillStyle = "#ffffff";
                ctx2.fillRect(px, py + 1, 2, 1);
                // An icicle, every so often, of its own length.
                const r = scramble(f.seed, i);
                if (r < 0.32) {
                    const len = 1 + Math.round(r * 9 * u);
                    ctx2.globalAlpha = 0.85 * k;
                    ctx2.fillStyle = "#eaf8ff";
                    ctx2.fillRect(px, py + depth, 2, len);
                    ctx2.fillStyle = "#96d4f5";
                    ctx2.fillRect(px + 1, py + depth, 1, len);
                    ctx2.fillRect(px, py + depth + len, 1, 1);
                }
            }
        }
        ctx2.restore();
    }

    /* SNOW, falling over the whole room: pixel flakes of three sizes, each
       at its own speed, swaying on a light wind — worked out from the time,
       so nothing is stored and every frame agrees. */
    const SNOWFLAKES = 90;
    function drawSnowfall(ctx2, k, now) {
        const W = ctx2.canvas.width, H = ctx2.canvas.height;
        const t = now / 1000;
        ctx2.save();
        for (let i = 0; i < SNOWFLAKES; i++) {
            const a = scramble(i, 1), b = scramble(i, 2), c = scramble(i, 3), d = scramble(i, 4);
            const speed = 16 + b * 34;
            const y = Math.round(((a * (H + 20)) + t * speed) % (H + 20)) - 10;
            const sway = Math.sin(t * (0.6 + c) + d * 6.28) * (3 + c * 5);
            const x = Math.round((((d * W) + t * 6 + sway) % W + W) % W);
            const size = c < 0.18 ? 3 : c < 0.6 ? 2 : 1;
            ctx2.globalAlpha = k * (0.6 + 0.4 * b);
            /* A cold blue edge under each flake, so it shows against the
               room's cream walls as well as the dark around it. */
            ctx2.fillStyle = "#7fb3d8";
            if (size === 3) { ctx2.fillRect(x - 1, y + 1, 3, 1); ctx2.fillRect(x + 1, y, 1, 3); }
            else ctx2.fillRect(x + 1, y + 1, size, size);
            ctx2.fillStyle = "#ffffff";
            if (size === 3) { ctx2.fillRect(x - 1, y, 3, 1); ctx2.fillRect(x, y - 1, 1, 3); }
            else ctx2.fillRect(x, y, size, size);
        }
        ctx2.restore();
    }

    // The figure with a hand item, every pose, fetched ahead of being needed.
    function preloadCarry(item) {
        if (!item) return;
        for (let d = 0; d < 8; d++) {
            avatarSprite(state.figure, d, "std", 0, item);
            avatarSprite(state.figure, d, "sit", 0, item);
            for (let f = 0; f < WALK_FRAMES; f++) avatarSprite(state.figure, d, "wlk", f, item);
        }
    }

    // ---- painting

    /* The avatar takes part in the SAME depth sort as the furni rather than
       being painted over the top of it. Standing behind a sofa should put the
       sofa in front, and it cannot if the figure is always drawn last. The
       avatar's key uses its own tile; ties go to the avatar, so standing ON a
       seat draws the figure over the seat rather than inside it. */
    /* ALIGNMENT GUIDES — a builder's diagnostic, off by default.

       Every alignment argument in this game has come down to "the furni looks
       wrong" against "the numbers say it is right", and neither side can see
       what the other means. This draws the numbers ON the room so one
       screenshot settles it:

         green   the tiles a piece actually occupies — its footprint
         pink    the anchor: the exact point the sprite is hung from, which
                 should sit on the west corner of the piece's own tile
         blue    the tile under the pointer

       If a piece's artwork does not sit over its green outline, the anchor is
       wrong. If the green outline is not where the piece was placed, the
       footprint is wrong. Those are different bugs and this tells them apart. */
    let guides = false;

    function drawGuides(ctx2) {
        for (const f of state.furni) {
            Furni.outline(ctx2, f, "#00ff88");
            const a = Furni.anchor && Furni.anchor(f);
            const home = Iso.tileCenter(f.x, f.y);
            const ax = home.sx - Iso.HALF_W, ay = home.sy;
            ctx2.fillStyle = "#ff40c0";
            ctx2.fillRect(ax - 2, ay - 2, 5, 5);          // where it is hung from
            if (a) {
                ctx2.fillStyle = "rgba(255,64,192,0.9)";
                ctx2.fillRect(ax, ay - 12, 1, 24);        // a plumb line through it
            }
        }
    }

    /* THE ROOM IS ONE SORTED LIST OF PARTS, not of furni.

       Habbo gives every part of a furni its own depth — see the note on
       zshift in js/room-furni.js — and the avatar is simply another entry in
       that list. Sitting on a sofa then works out on its own: the sofa's back
       has a shift below the avatar's and its near arm one above, so the sort
       puts the figure between them without anything here knowing what a sofa
       is.

       Drawing whole furni and then slotting the avatar somewhere among them
       cannot express that, which is why it used to render the figure on top of
       the arm it should be tucked behind. */
    // A seated figure's place in the sort, above its tile — see the note in
    // paintScene. A seat's resting height of one, times 1000, plus the 2.
    const SIT_DEPTH = 1002;
    /* ON A ONE-TILE SEAT, JUST IN FRONT OF ITS TILE (13 Nov 2026, the
       owner's: "the arm rest nearer the camera doesn't layer on top of the
       avatar ... the case for a lot of seats"). A single chair's near arm is
       the part the client shifts FORWARD of its tile - gothic_chair's arms
       by 303, an armchair's by 30 to 700 - and SIT_DEPTH, a whole tile
       forward, put the figure over every one of them. Two in front of the
       tile keeps the figure over the seat and the back (shifted 0 or less)
       and under the arms. SIT_DEPTH stays the rule for seats more than a tile
       long, where the second seat's own cushions are shifted a tile forward
       too (sofa_polyfon's 1199 and 1236) and the figure has to be over them;
       the long seats whose near end-arm is shifted further still (the gothic
       sofas' 1303) take SIT_NEAR through SEAT_FIT. All of it checked on a
       contact sheet of every seat the levels use, in every rotation and on
       every tile, before and after, at 2-4x. */
    const SIT_NEAR = 2;
    /* SEATS THAT ARE NOT CHAIR HEIGHT. The figure's sitting picture is drawn
       for an ordinary chair; these are measured off the same contact sheet
       against chair_polyfon, in room pixels at 64x32 (halved in the Library).
         lift   raises the sitter (a throne's seat is high, a floor cushion
                low)
         over   the sitter is drawn over the whole seat whichever way it
                faces - a backless stool whose round top otherwise drew
                across the sitter's lap
         depth  where the sitter sorts, facing the viewer, in place of the
                rule above: a piece whose seat itself is shifted forward
                (the Norja armchair's button, the divan's bolster)
         away   for a seat facing AWAY (0 or 6), which otherwise keeps the
                standing key so a backrest covers the sitter: the sitter sorts
                at least this far in front of the seat's FAR tile. A backless
                seat has nothing to do the covering, and the divan's cushion
                (its far tile + 500) hid the lower half of a sitter on that
                tile (14 Nov 2026, the scan's M3). +501 puts them on the
                cushion there, and on the near tile the standing key, which
                is already over the cushion and still under the bolster (+50,
                +60 off that tile), wins as it did before.
       Keyed by the class without its colour (*N). */
    const SEAT_FIT = {
        gothic_chair: { lift: 8 },
        asian_gothic_chair: { lift: 8 },
        barchair_silo2: { lift: 5, over: true, depth: SIT_DEPTH },
        soft_sofachair_norja2: { depth: SIT_DEPTH },
        romantique_divan: { depth: 1100, away: 501 },
        gothic_sofa: { depth: SIT_NEAR }, asian_gothic_sofa: { depth: SIT_NEAR },
        sheji_cnsofa: { depth: SIT_NEAR },
        pillow: { lift: -8 }, dmg_pillow: { lift: -8 },
        picnic_pillow: { lift: -8 }, picnic_pillow_blu: { lift: -8 }, picnic_pillow_yel: { lift: -8 },
        hc_arab_pllw: { lift: -8 }, hc_arab_pllw2: { lift: -8 }, arabian_pllw: { lift: -8 }
    };
    const NO_FIT = { lift: 0, over: false, depth: 0, away: 0 };
    function seatFit(seat) {
        const base = String((seat && seat.className) || "").replace(/\*\d+$/, "");
        const long = Boolean(seat && (seat.w > 1 || seat.h > 1));
        return Object.assign({}, NO_FIT, { depth: long ? SIT_DEPTH : SIT_NEAR }, SEAT_FIT[base] || {});
    }

    /* A LONG PIECE WITH NO DEPTH DATA, IN STRIPS (25 Oct 2026; see `sliced`
       in js/room-furni.js). The part is cut into vertical strips, one per
       column of tiles it stands on — split halfway between the columns'
       centres on screen — and each strip sorts at the nearest tile in its
       column. A divider's back half then sits behind the roller in front of
       it, and its front half still hides whoever stands behind it. The part's
       height off the floor (`lift`) keeps the share of its depth it had. */
    function stripsOf(f, p) {
        const tiles = Furni.tilesOf(f);
        const far = tiles.reduce((m, t) => Math.max(m, Furni.tileDepth(t.x, t.y)), -Infinity);
        const lifted = p.depth - far;
        const cols = new Map();
        for (const t of tiles) {
            const sx = Math.round(Iso.tileCenter(t.x, t.y).sx);
            cols.set(sx, Math.max(cols.has(sx) ? cols.get(sx) : -Infinity, Furni.tileDepth(t.x, t.y)));
        }
        const xs = [...cols.keys()].sort((a, b) => a - b);
        return xs.map((sx, i) => ({
            from: i === 0 ? -Infinity : (xs[i - 1] + sx) / 2,
            to: i === xs.length - 1 ? Infinity : (sx + xs[i + 1]) / 2,
            depth: cols.get(sx) + lifted
        }));
    }

    function drawStrip(ctx2, p, s) {
        ctx2.save();
        ctx2.beginPath();
        const from = s.from === -Infinity ? -1e5 : Math.round(s.from);
        const to = s.to === Infinity ? 1e5 : Math.round(s.to);
        ctx2.rect(from, -1e5, to - from, 2e5);
        ctx2.clip();
        Furni.drawPart(ctx2, p);
        ctx2.restore();
    }

    function paintScene(ctx2, now) {
        const at = avatarAt(now);
        const pieces = [];
        let order = 0;

        /* THE TILE CURSOR IS PART OF THE SCENE, not something laid over it.

           It used to be drawn after everything, so the yellow diamond sat on
           top of whatever furni it was pointing at — pointing THROUGH a sofa
           rather than at the floor beside it. It belongs in the depth sort for
           the same reason the avatar does: a piece standing in front of that
           tile should cover it, and a piece behind it should not.

           Pushed FIRST and at the very start of its tile's band, so anything
           else standing on the same tile draws over it — the sort is stable,
           so an equal key keeps this underneath. */
        const builderOverlay = Editor && !(game && game.state === Game.RUNNING);
        if (state.hover && !builderOverlay) {
            const h = state.hover;
            pieces.push({
                key: Furni.tileDepth(h.x, h.y) * 1000,
                draw: () => Iso.highlight(ctx2, h.x, h.y, "#ffff00")
            });
        }

        for (const f of state.furni) {
            const parts = Furni.partsOf(f, now);
            if (parts) {
                // Fading out (the Rainbow Pod, sat in): every part at once.
                const fade = f.fadeAt ? Math.max(0, 1 - (now - f.fadeAt) / POD_FADE_MS) : 1;
                const faded = (fn) => fade >= 1 ? fn : () => {
                    ctx2.save();
                    ctx2.globalAlpha *= fade;
                    fn();
                    ctx2.restore();
                };
                for (const p of parts) {
                    if (p.noZ) {
                        for (const s of stripsOf(f, p)) pieces.push({ key: s.depth * 1000 + (order++), draw: faded(() => drawStrip(ctx2, p, s)) });
                        continue;
                    }
                    pieces.push({ key: p.depth * 1000 + (order++), draw: faded(() => Furni.drawPart(ctx2, p)) });
                }
            } else {
                // Not in the library: one flat sprite at its far corner.
                const f2 = f;
                pieces.push({
                    key: Furni.depthOfPart(f2) * 1000 + (order++),
                    draw: () => Furni.draw(ctx2, f2)
                });
            }
        }

        /* A PAINTED ROOM'S SCENERY SORTS WITH EVERYTHING ELSE.

           The Library is one background bitmap plus sixty-six overlays —
           bookcases, a statue, a chandelier, lamps — and the masks among them
           exist for exactly one purpose: to be drawn OVER an avatar so the
           figure reads as standing behind the furniture. Painted after the
           scene they would hide everyone; painted before it they would do
           nothing. They belong in the sort.

           And they can be, because Director's own depth numbers are in the
           same units ours are. `locZ` on these elements runs 23000, 24000,
           25000 — a thousand per step of x+y — which is exactly
           RoomFurni.DEPTH_PER_TILE. So an overlay's z IS a tile depth and
           needs no conversion, only the same outer multiply every other piece
           here gets. The handful at 880000 and above are the artists' way of
           saying "always in front": the chandelier, the top of the room, the
           near bookshelves. They sort there naturally. */
        const painted = Iso.layout && Iso.layout.painted ? Iso.layout : null;
        if (painted && painted.overlays) {
            for (const ov of painted.overlays) {
                const img = roomOverlay(painted, ov);
                pieces.push({
                    key: ov.z * 1000 + (order++),
                    draw: () => {
                        if (!img.complete || !img.naturalWidth) return;
                        const a = (ov.blend !== null && ov.blend < 100) ? ov.blend / 100 : 1;
                        /* ink 33 is Director's addPin — light, not paint. It
                           goes through the same masked draw the furni use, so
                           a chandelier near the edge of a painted room cannot
                           hang its black field out past the artwork. */
                        if (ov.ink === 33) {
                            Furni.drawAdded(ctx2, img,
                                Iso.paintX + ov.x, Iso.paintY + ov.y, a, false);
                            return;
                        }
                        ctx2.save();
                        ctx2.globalAlpha = a;
                        ctx2.drawImage(img, Iso.paintX + ov.x, Iso.paintY + ov.y);
                        ctx2.restore();
                    }
                });
            }
        }

        /* SITTING LIFTS THE FIGURE A TILE FORWARD IN THE SORT (25 Oct 2026).

           A sofa's parts are shifted from the sofa's OWN tile, and the
           pieces that belong to its second seat sit about a tile forward —
           sofa_polyfon's are 1199 and 1236, gothic_sofa's 1303, a three-seat
           bench's run to 2600. Sorted at its own tile plus a half, a figure
           on the second seat came out BEHIND those and sank into the
           cushions. The client's human script (hh_human.cct, the sprite's
           locZ in a private room) sorts a resting figure at
               screen z + (floor height + resting height) * 1000 + 2
           — a seat lifts it a whole tile forward — and that is what is done
           here: in front of everything of the seat it is on, behind what
           belongs to the seats nearer the viewer. Standing is unchanged.

           BUT ONLY ON A SEAT THAT FACES THE VIEWER (2 or 4) — the owner's
           play test, the same day: "not seeing any improvement". A sofa
           facing AWAY (0 or 6) has its back on the near side, between the
           figure and the screen, and the back has to hide the sitter's lower
           half; lifted a tile, the figure was drawn over it, sitting on top
           of the backrest. Facing away, the figure keeps the standing key,
           which put every one of those backs in front of it as it should. */
        const tile = state.pos;
        const fit = at.seat ? seatFit(at.seat) : NO_FIT;
        const forward = at.action === "sit" && (fit.over || at.dir === 2 || at.dir === 4);
        // Facing away on a seat with nothing behind the sitter (SEAT_FIT away).
        const stand = Furni.tileDepth(tile.x, tile.y) * 1000 + 500;
        const away = at.action === "sit" && !forward && fit.away
            ? Math.max(stand, (Math.min(...Furni.tilesOf(at.seat).map(t => Furni.tileDepth(t.x, t.y))) + fit.away) * 1000)
            : 0;
        pieces.push({
            key: forward ? Furni.tileDepth(tile.x, tile.y) * 1000 + (fit.depth || SIT_NEAR) * 1000 : away || stand,
            draw: () => {
                /* With the mug in hand while the coffee lasts — and the plain
                   figure until the mug's images have arrived, rather than
                   nobody at all. */
                let sprite = avatarSprite(state.figure, at.dir, at.action, at.frame,
                    game ? carrying(now) : 0);
                if (!sprite.ready) sprite = avatarSprite(state.figure, at.dir, at.action, at.frame);
                sprite = fallbackFigure(sprite, at.dir, at.action, at.frame);
                if (!sprite) return;
                const img = sprite.img;
                const sz = avatarSizing();
                const w = Math.round(img.naturalWidth * sz.scale);
                const h = Math.round(img.naturalHeight * sz.scale);
                const dx = Math.round(at.sx - w / 2), dy = Math.round(at.sy - h + sz.footPad);
                ctx2.drawImage(img, dx, dy, w, h);
                // A stand-in drawn for somebody else's look doesn't wear their glasses.
                if (!sprite.standIn) drawEyeAccessory(ctx2, state.figure, at.dir, dx, dy, w / FIGURE_W);
            }
        });

        pieces.sort((a, b) => a.key - b.key);
        for (const p of pieces) p.draw();
    }

    function draw(now) {
        /* THE TITLE SCREEN IS NOT A ROOM. Before a run starts — and only for a
           player, never for the builder, who needs to see what they are
           editing — the stage shows the hotel view with furni drifting past
           it. See js/room-lobby.js. */
        if (Lobby && !Editor && !game) {
            Lobby.draw(ctx, now);
            return;
        }

        Iso.drawRoom(ctx, state);

        // A brain freeze: the floor to ice under everything, snow over it.
        const frost = freezeFade(now);
        if (frost > 0 && ICE_FLOOR) drawIceFloor(ctx, frost, now);

        paintScene(ctx, now);

        if (frost > 0) drawSnowfall(ctx, frost, now);

        /* THE NEXT SEAT IS NOT MARKED, and that is the game.

           There used to be a green outline on whichever seat you had to sit on
           next. It made the round readable and it made it pointless: the whole
           thing is remembering the order the furni landed in, and an arrow
           pointing at the answer removes the only thing the player is being
           asked to do. Watching where they land IS the game — the readout
           already says so. */

        /* The editor's overlays — drop areas, selection, the placement ghost —
           are builder's furniture and have no business in a running round.
           They stay off while the game is playing even in the builder's view,
           or the room fills with rectangles at exactly the moment the player
           needs to read where things landed. */
        /* The builder's overlay stays ON TOP — zone rectangles and the piece
           in your hand are tools for reading the room, not things standing in
           it. The player's tile cursor is drawn in the scene instead; see
           paintScene. */
        const playing = game && game.state === Game.RUNNING;
        if (Editor && !playing) Editor.drawOverlay(ctx, state.hover);
        if (Editor && !playing) drawPowerGhosts(ctx);

        if (Editor && guides) drawGuides(ctx);

        // The area being dragged out for a new drop, while dragging it.
        if (Editor && !playing && dragArea) {
            for (let y = dragArea.y; y < dragArea.y + dragArea.h; y++) {
                for (let x = dragArea.x; x < dragArea.x + dragArea.w; x++) {
                    Iso.highlight(ctx, x, y, "#40c0ff");
                }
            }
        }
    }

    let lastPaint = 0;
    /* THE GAME CLOCK, which is not the wall clock.

       A backgrounded tab stops getting animation frames, so nothing falls —
       but the round's timer was reading wall time, so a player who switched
       tabs came back to a round that had run out while frozen. Time spent
       hidden is counted here and subtracted, and no frame is processed while
       hidden at all, so the round resumes exactly where it stopped.

       Every timestamp handed to the game comes from this, and they only have
       to agree with each other — a walk that began before a pause finishes
       correctly after it because both ends are measured on the same clock. */
    let pausedFor = 0, hiddenAt = 0;
    const gameNow = () => performance.now() - pausedFor;

    /* TIME IS ONLY EVER PAUSED ONCE, however many reasons there are to pause
       it. The loader freeze and the hidden-tab freeze overlap — hide the tab
       while the room is loading or the count-in is running and both wanted to
       add the same interval — which pushed `pausedFor` past the wall clock and
       ran `gameNow` BACKWARDS. The round then opened with more than its
       allotted seconds, and its breakdown reported a time of 0.0s.

       So a pause is a span, and a span already inside an open one is not a
       second pause. `loading` is the other holder; while it is up the
       visibility handler has nothing to add, because `loadRoom` is already
       counting that whole stretch. */
    function pauseSpanEnd(from) {
        pausedFor += Math.max(0, performance.now() - from);
    }

    /* A PHONE HELD UPRIGHT COUNTS AS A HIDDEN TAB.

       The rotate gate covers the screen, so the room behind it is exactly as
       unwatched as it is on a tab in the background — and a clock that kept
       running behind it would spend a player's round while they were being
       told they could not play yet.

       It goes through the same single-span mechanism rather than a second
       one, because the two overlap constantly on a phone: turning the device
       upright and switching apps are the same gesture half the time, and two
       independent spans both adding the same interval is the bug the comment
       above `pauseSpanEnd` is about. One reason or four, the freeze is one
       span, opened by whichever arrives first and closed by the last to go. */
    /* AND THE THIRD REASON IS THE PLAYER ASKING. The pause button is not a
       separate mechanism — it is one more thing that can hold the span open,
       which is why it costs eight lines rather than a rewrite of the clock.
       See setPaused, and the cover it raises over the room. */
    let gateShut = false, paused = false;
    const frozen = () => document.hidden || gateShut || paused;

    function freezeChanged() {
        if (frozen()) {
            // `hiddenAt` guards re-entry: a span already open is not reopened
            // by a second reason arriving, which would lose the first's start.
            if (!loading && !hiddenAt) hiddenAt = performance.now();
            return;
        }
        if (hiddenAt && !loading) pauseSpanEnd(hiddenAt);
        hiddenAt = 0;
        lastPaint = 0;      // paint the first frame back immediately
        dirty = true;
    }

    /* ---- THE SOUND (25 Oct 2026), js/ff-audio.js, through one door so the
       game plays on in silence if that file never arrived.

           the title          the dreamy lobby version
           a round            its level's tune: a new one every five levels,
                              the last level the theme made epic
           between rounds     the level's tune from the next room, after a
                              sting (cleared, or a life lost)
           the run over       the game-over sting, then the lament
           the game finished  the winning version

       and the effects: furni falling and landing, every seat sat on (higher
       up the scale with the streak), the wrong one, a decoy, the auto-kick
       chair, the three-two-one, the last five seconds. The builder's page
       has the effects and the level's tune while a level is played in it,
       and nothing else. */
    const Sound = {
        on: () => Boolean(window.FFAudio) && !Editor && !EDITING,
        music(track, muffled) { if (Sound.on()) FFAudio.start({ track, muffled: Boolean(muffled) }); },
        // And in the builder while a level is played (28 Oct 2026, the owner's), with its soundtrack.
        sfx(name, arg) { if (Sound.on() || (window.FFAudio && Editor && game)) FFAudio.play(name, arg); },
        sting(name, then) { if (Sound.on()) FFAudio.sting(name, then); },
        muffle(on) { if (Sound.on()) FFAudio.setMuffled(on); },
        /* The tune the run's current level plays: the one the builder gave
           it (the editor's Soundtrack, the level's `music`), or else the one
           for its place in the run. */
        levelTrack() {
            if (!window.FFAudio || !run) return "theme";
            const lv = run.level();
            if (lv && FFAudio.hasTrack && FFAudio.hasTrack(lv.music)) return lv.music;
            return FFAudio.trackForLevel(run.index + 1, run.levels.length);
        }
    };

    function watchVisibility() {
        document.addEventListener("visibilitychange", freezeChanged);
        // No sound from a tab nobody is looking at; back when it is.
        /* The builder too (30 Oct 2026): Sound.on() is false there, but a
           test play's soundtrack and Listen both drive FFAudio directly, and
           played on in a hidden tab. pause/resume do nothing with no audio. */
        document.addEventListener("visibilitychange", () => {
            if (!window.FFAudio) return;
            if (document.hidden) FFAudio.pause(); else FFAudio.resume();
        });
    }

    /* ---- ONE GAME IN FRONT (26 Oct 2026). In the homepage's window this
       game can be open beside Pura Panic and Scout's Trail, and only the
       front one plays. The window (js/ff-window.js) keeps the homepage's
       `data-game-front` and calls FFGameFront when it changes; behind
       another game the round pauses as the Pause button pauses it, every
       sound stops (FFAudio.hold, the lobby's drift too) and keys are
       ignored. Brought forward, the sound comes back and the round stays
       paused until the player resumes it. A press anywhere on the game
       brings it forward (FFWindow.front) — inside the frame the homepage
       never sees it. */
    const EMBED = document.documentElement.classList.contains("ff-embed");
    let behindGame = false;
    const hostWindow = () => { try { return EMBED && window.parent.FFWindow ? window.parent.FFWindow : null; } catch (e) { return null; } };
    function frontChanged() {
        let g = null;
        try { g = window.parent.document.documentElement.dataset.gameFront || null; } catch (e) { /* on its own page */ }
        const was = behindGame;
        behindGame = EMBED && Boolean(g) && g !== "ff";
        // Refused unless a round is running; the tick pauses one that
        // starts behind (the room loading, the three-two-one).
        if (behindGame) setPaused(true);
        if (window.FFAudio && behindGame !== was) FFAudio.hold(behindGame);
    }
    /* UNDER ONE OF THE SITE'S WINDOWS (30 Oct 2026, the bug scan). Guess the
       Maze, the leaderboards, the nickname prompt — every .modal-overlay,
       and a picture's lightbox — open over the homepage's window (100 and
       up to its 92) without taking the focus out of the frame, and the
       round ran on unseen behind them. The tick pauses it, as Pura Panic's
       covered() does, and it stays paused until the player resumes, as
       after another game came in front. Not the phone's window, which sits
       over all of them (300): a window opened under it is not over the game.
       On the game's own page, its own windows count. */
    function covered() {
        try {
            const W = hostWindow();
            if (W && W.isPhone) return false;
            const doc = EMBED ? window.parent.document : document;
            return Boolean(doc.querySelector(".modal-overlay.open:not(.closing), .lightbox-overlay.open"));
        } catch (e) { return false; }
    }
    function watchFront() {
        if (!EMBED) return;
        window.FFGameFront = frontChanged;
        window.addEventListener("pointerdown", () => {
            const W = hostWindow();
            if (W && W.front) W.front();
        }, true);
        frontChanged();
    }

    /* ---- PAUSE, and the cover that makes it one.

       Stopping the clock is the easy half and `frozen` already does it. The
       half that matters is that the room goes away: this game is a memory
       test, and a pause that leaves the seats on screen is a button for
       turning the test off. So the cover is opaque, and it is raised here
       rather than left to the frame loop — nothing paints while frozen, which
       is exactly when this has to change.

       `syncPause` is also what hides the button between rounds, so the one
       function owns everything the pause state puts on screen. */
    const pauseEls = {};
    function syncPause() {
        if (!pauseEls.btn) {
            pauseEls.btn = document.getElementById("ff-pause");
            pauseEls.cover = document.getElementById("ff-paused");
            if (!pauseEls.btn) return;
        }
        /* Not while the room is loading and not while the three-two-one is
           running — `loading` covers both — and not behind the result of a
           round that has already finished. There is nothing to pause in any
           of those, and a button offering to is a button that lies. */
        const canPause = !!game && game.state === Game.RUNNING && !loading && !Editor;
        /* Called on every frame of a running round, like the readout beside
           it, so it writes nothing unless something actually changed — the
           same reason hudLast exists a few hundred lines down. */
        if (canPause === pauseEls.canPause && paused === pauseEls.paused) return;
        const resumed = pauseEls.paused === true && !paused;
        pauseEls.canPause = canPause;
        pauseEls.paused = paused;

        pauseEls.btn.hidden = !canPause;
        if (pauseEls.cover) pauseEls.cover.hidden = !paused;
        pauseEls.btn.setAttribute("aria-pressed", paused ? "true" : "false");
        const say = paused ? "Resume the round" : "Pause the round";
        pauseEls.btn.title = say;
        const label = pauseEls.btn.querySelector(".visually-hidden");
        if (label) label.textContent = say;
        /* The cover takes the focus with it, so a keyboard player is not left
           tabbing around a room they cannot see.

           preventScroll, because the room is 500px tall and the button sits
           in the middle of it: focusing it normally scrolls the page to centre
           it, so pressing pause JUMPED the whole document and took the pause
           button itself off the top of the screen. */
        if (paused) {
            pauseMenu();
            const r = document.getElementById("ff-resume");
            /* Not when paused from behind another game (26 Oct 2026): the
               focus would come into this frame, and bring it forward again.
               Nor from under a site window (30 Oct 2026; see covered), whose
               own focus it would take. */
            if (r && !behindGame && !covered()) r.focus({ preventScroll: true });
        } else if (resumed && pauseEls.cover && (pauseEls.cover.contains(document.activeElement)
            || document.activeElement === document.body)) {
            /* AND BRINGS IT BACK when it lifts. The Resume button the focus
               was on has just been hidden, and a hidden element's focus falls
               to <body> — the keyboard player's next Tab started from the top
               of the page. It goes to the pause button if it is showing, so
               the same key pauses again, and otherwise to the room itself. */
            const back = !pauseEls.btn.hidden ? pauseEls.btn : canvas;
            if (back) back.focus({ preventScroll: true });
        }
    }

    function setPaused(on) {
        const want = !!on;
        // Only from a round that is actually running: nothing else can be
        // paused, and pausing something that is not running would open a span
        // that the resume path has no reason to close.
        if (want && (!game || game.state !== Game.RUNNING || loading)) return;
        if (want === paused) return;
        paused = want;
        freezeChanged();
        syncPause();
        syncBobbaPop(gameNow());
        /* The Pod's "+1" goes too (18 Nov 2026): it sits a layer above the
           cover (z-index 4 to its 3), so pausing within its second and a half
           left the heart over the pause menu, as "Oh Bobba!" once was. */
        if (paused) {
            clearTimeout(lifePopTimer);
            const pop = document.getElementById("ff-lifepop");
            if (pop) pop.hidden = true;
            /* And the player's line (4 Dec 2026, the bug scan): .ff-say is
               z-index 4 too, so "A life gone: 2 left" from a retry stayed on
               top of the pause menu for up to 4.5s. Its words are on the
               status line already. */
            hideSay();
        }
        // The tune from the next room while the room is covered.
        Sound.muffle(paused);
        /* Coming back, the round has to be REDRAWN before the next frame:
           the cover has just come off a canvas holding whatever was on it
           when the player stopped, and `lastPaint` was reset by
           freezeChanged so the first frame back lands immediately. */
        if (!paused) dirty = true;
        /* AND THE KEYS BACK TO THE ROOM (10 Oct 2026). Resume hides itself
           as it is clicked, the focus fell to <body>, and the arrows - which
           the canvas listens for - did nothing until the room was clicked.
           As at beginLevel: never in the builder. */
        if (!paused && !Editor && canvas) canvas.focus({ preventScroll: true });
    }

    /* ---- THE REST OF THE PAUSE MENU (25 Oct 2026, the owner's: "restart
       level (costs a life), quit game, and quit game and submit score").

       What the menu says depends on the run: how many lives a restart leaves,
       and no Submit & Quit for a level-select run, which never scores. */
    function pauseMenu() {
        const note = document.getElementById("ff-paused-note");
        const submit = document.getElementById("ff-submit-quit");
        const restart = document.getElementById("ff-restart");
        if (submit) submit.hidden = !run || practiceFrom !== null;
        if (restart) restart.hidden = !run;
        quitAsk(false);
        if (!note) return;
        if (!run) { note.textContent = ""; return; }
        note.textContent = run.lives <= 1
            ? "Restarting on your last life ends the run."
            : `Restart costs a life: ${run.lives - 1} left after it.`;
    }

    /* QUIT ASKS FIRST ON A RUN WITH POINTS (scan 18 Nov evening): it sat
       right beside Submit & Quit, 16px tall on a phone, and one press threw
       the run away. The menu's row gives way to "Yes, quit" and "Back", in
       the menu's own buttons; the note says what is lost. A run with
       nothing on it still quits on the one press. */
    let quitAsking = false;
    function quitAsk(on) {
        const more = document.querySelector("#ff-paused .ff-paused-more");
        if (!more) return;
        let sure = document.getElementById("ff-quit-sure");
        if (!sure && on) {
            sure = document.createElement("div");
            sure.className = "ff-paused-more ff-paused-sure";
            sure.id = "ff-quit-sure";
            sure.hidden = true;
            const yes = document.createElement("button");
            yes.type = "button";
            yes.id = "ff-quit-yes";
            yes.textContent = "Yes, quit";
            yes.addEventListener("click", () => { quitAsk(false); quitRun(false); });
            const back = document.createElement("button");
            back.type = "button";
            back.id = "ff-quit-back";
            back.textContent = "Back";
            back.addEventListener("click", () => {
                quitAsk(false);
                pauseMenu();
                const q = document.getElementById("ff-quit");
                if (q) q.focus({ preventScroll: true });
            });
            sure.append(yes, back);
            more.after(sure);
        }
        quitAsking = Boolean(on);
        more.hidden = quitAsking;
        if (sure) sure.hidden = !quitAsking;
        if (quitAsking) {
            const note = document.getElementById("ff-paused-note");
            const pts = run ? run.score() : 0;
            if (note) note.textContent = `Quit and lose this run's ${pts.toLocaleString("en-GB")} point${pts === 1 ? "" : "s"}? Nothing goes on the board.`;
            document.getElementById("ff-quit-back").focus({ preventScroll: true });
        }
    }
    function askQuit() {
        if (!run) return;
        if (!quitAsking && run.score() > 0) { quitAsk(true); return; }
        quitAsk(false);
        quitRun(false);
    }

    // Lose this round for a life and play the same level again.
    function restartLevel() {
        if (!run || !game || game.state !== Game.RUNNING) return;
        setPaused(false);
        const now = gameNow();
        game.forfeit(now);
        roundEndedAt = now;
        // The run may be over (that was the last life): settled and sent as
        // any lost run is, and nextRound then shows how it went.
        settleRun();
        nextRound();
    }

    /* Leave the run. `submit`: what it has banked goes on the board and its
       breakdown is shown, as at any run's end; without, it is logged (the
       level stats count it) and nothing is sent to the board. */
    function quitRun(submit) {
        if (!run) return;
        setPaused(false);
        const now = gameNow();
        const theRun = run;
        if (!submit) runSubmitted = true;
        // The round in hand is worth what the board was just sent, so the
        // panel's table has it too: read before stop() ends it.
        const levels = runLevels(theRun, "abandoned");
        reportRun(theRun, "abandoned", { endedAt: now });
        if (submit) {
            if (game) game.stop();
            hideSay();
            showRunEnd(theRun, false, true, levels);
            game = null; run = null;
            renderHud(now);
            dirty = true;
        } else {
            stopRound();
            // Nothing from the round left said under the name box.
            status("", "");
            /* (4 Dec 2026, the owner's, from the bug scan): focus was left on
               the room's canvas under the title, so a keyboard player had to
               Tab back to the form. It goes to Play, or the name box while
               Play can't be pressed. Not in the editor, whose own panel
               keeps it. */
            focusTitle();
        }
    }
    function focusTitle() {
        if (Editor) return;
        const play = document.getElementById("ff-title-play");
        const to = play && !play.disabled ? play : document.getElementById("ff-name");
        if (to) to.focus({ preventScroll: true });
    }

    /* ESCAPE OVER A ROUND'S RESULT IN A RUN DOES NOTHING (30 Oct 2026, the
       bug scan, the owner's approval). Between rounds Escape closed the
       homepage's window, and with it the run: one press too many after
       "Game over" with lives left threw the run away. Over the result
       panel while a run is under way it is now ignored; with no run, it
       closes the window as before. */
    /* AND NOT ONCE THE RUN IS OVER (31 Oct 2026, the bug scan): `run` is
       kept till the panel's button, so over the last round's "run over"
       panel Escape did nothing either. A settled run has nothing left to
       throw away (it was sent when it settled), so Escape closes. */
    /* AND AT NO OTHER MOMENT OF A LIVE RUN (4 Nov 2026). "Loading room" and the
       three-two-one had nothing to pause, so Escape fell through to the window
       and shut it: a run at level 40 gone to one key, under a tip saying Escape
       pauses. A key held down did the same, a beat later, from a running round.
       While a run can still go on, Escape never leaves it. */
    function holdsEscape() {
        return Boolean(run && !run.settled() && !Editor);
    }

    function wirePause() {
        const btn = document.getElementById("ff-pause");
        const resume = document.getElementById("ff-resume");
        if (btn) btn.addEventListener("click", () => setPaused(!paused));
        if (resume) resume.addEventListener("click", () => setPaused(false));
        const restart = document.getElementById("ff-restart");
        const submitQuit = document.getElementById("ff-submit-quit");
        const quit = document.getElementById("ff-quit");
        if (restart) restart.addEventListener("click", restartLevel);
        /* THE OPTIONS — enlarge, music, sound (25 Oct 2026) — on the title
           and on the pause menu, every button marked `data-opt` and all kept
           saying the same thing. The music and the effects are remembered by
           js/ff-audio.js; enlarge belongs to the homepage's window
           (js/ff-window.js), which is what it makes bigger, so outside that
           window its buttons are hidden. M flips the music and F enlarges
           from anywhere but a text box. */
        const host = () => { try { return window.parent !== window && window.parent.FFWindow ? window.parent.FFWindow : null; } catch (e) { return null; } };
        const audioLabels = () => {
            const W = host();
            for (const b of document.querySelectorAll("[data-opt]")) {
                const opt = b.dataset.opt;
                let on;
                if (opt === "enlarge") {
                    // Not on a phone, whose window already fills the screen (28 Oct 2026).
                    b.hidden = !W || Boolean(W.isPhone);
                    on = Boolean(W && W.isEnlarged);
                    b.textContent = on ? "Normal size" : "Enlarge";
                } else if (window.FFAudio) {
                    on = opt === "music" ? FFAudio.music : FFAudio.sound;
                    b.textContent = `${opt === "music" ? "Music" : "Sound"}: ${on ? "On" : "Off"}`;
                }
                b.setAttribute("aria-pressed", String(Boolean(on)));
            }
            // The two volume sliders say the same as each other (26 Oct 2026).
            if (window.FFAudio) for (const r of document.querySelectorAll("input[data-vol]")) showVolume(r, FFAudio.volume);
        };
        function showVolume(r, v) {
            if (document.activeElement !== r) r.value = String(v);
            r.setAttribute("aria-valuetext", v + "%");
            const n = r.parentElement && r.parentElement.querySelector(".ff-vol-n");
            if (n) n.textContent = v + "%";
        }
        // The window calls this when its own button changes the size.
        window.FFOptionsSync = audioLabels;
        audioLabels();
        for (const b of document.querySelectorAll("[data-opt]")) {
            b.addEventListener("click", () => {
                const opt = b.dataset.opt;
                if (opt === "enlarge") { const W = host(); if (W) W.toggleEnlarge(); }
                else if (window.FFAudio) {
                    if (opt === "music") FFAudio.setMusic(!FFAudio.music);
                    else FFAudio.setSound(!FFAudio.sound);
                }
                audioLabels();
            });
        }
        /* THE VOLUME (26 Oct 2026, the owner's): one slider for the music and
           the effects together, on the title and the pause menu, heard as it
           moves and remembered by js/ff-audio.js (80 until it is moved). */
        for (const r of document.querySelectorAll("input[data-vol]")) {
            // A press or drag shows no ring; a key does (30 Oct 2026; css/fallinfurni.css .ff-vol).
            r.addEventListener("pointerdown", () => { r.dataset.byPointer = "1"; });
            r.addEventListener("keydown", () => { delete r.dataset.byPointer; });
            r.addEventListener("blur", () => { delete r.dataset.byPointer; });
            r.addEventListener("input", () => {
                if (!window.FFAudio) return;
                FFAudio.setVolume(r.value);
                for (const other of document.querySelectorAll("input[data-vol]")) {
                    if (other !== r) other.value = String(FFAudio.volume);
                    showVolume(other, FFAudio.volume);
                }
            });
        }
        /* One press, one toggle (26 Oct 2026): a key held down repeats, and
           F held flicked the window between its sizes and M the music on
           and off for as long as it was down. */
        document.addEventListener("keydown", (ev) => {
            if ((ev.key !== "f" && ev.key !== "F") || ev.ctrlKey || ev.metaKey || ev.altKey || ev.repeat || behindGame) return;
            const el = document.activeElement;
            if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable)) return;
            const W = host();
            if (W) { W.toggleEnlarge(); audioLabels(); }
        });
        document.addEventListener("keydown", (ev) => {
            if ((ev.key !== "m" && ev.key !== "M") || ev.ctrlKey || ev.metaKey || ev.altKey || ev.repeat || behindGame) return;
            const el = document.activeElement;
            if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable)) return;
            if (!Sound.on()) return;
            FFAudio.setMusic(!FFAudio.music);
            audioLabels();
        });
        if (submitQuit) submitQuit.addEventListener("click", () => quitRun(true));
        if (quit) quit.addEventListener("click", askQuit);
        /* Escape pauses a running round and resumes a paused one (28 Oct
           2026, the owner's: the tips said "Press Escape to pause" while it
           closed the window). It used only to resume; in the homepage's
           window that left Escape mid-round to the rule below, which shut
           the game. Between rounds it still closes, as before. */
        document.addEventListener("keydown", (ev) => {
            if (ev.key !== "Escape" || ev.repeat || ev.defaultPrevented || behindGame) return;
            if (paused) { ev.preventDefault(); setPaused(false); return; }
            if (game && game.state === Game.RUNNING && !loading && !Editor) { ev.preventDefault(); setPaused(true); }
        });
        /* AND IN THE HOMEPAGE'S WINDOW, an Escape nothing in here used —
           not the pause, not one of this page's own windows (its
           EscapeLayers acts first, and says so) — goes to the homepage's,
           which closes its front window as Escape on the homepage does
           (26 Oct 2026). On window, so it comes after everything above. */
        window.addEventListener("keydown", (ev) => {
            if (ev.key !== "Escape" || ev.defaultPrevented || behindGame) return;
            // Not in a run that can still go on (see holdsEscape): nothing at all.
            if (holdsEscape()) { ev.preventDefault(); return; }
            const W = hostWindow();
            if (W && W.escape) { ev.preventDefault(); W.escape(); }
        });
        // Asked by the homepage's window before its own Escape closes it (js/ff-window.js).
        window.FFHoldsEscape = holdsEscape;
        syncPause();
    }

    /* ---- ROTATE TO PLAY.

       The room is 720x498 of fixed-size pixel art, and the file that draws it
       says plainly that scaling it is what made it blurry. That is a fine
       rule on a desktop and an impossible one on a phone held upright: 375px
       of screen cannot show 750px of window, and what it did instead was drag
       the whole document 400px sideways with the Play button off the edge of
       it.

       So a handheld gets one of two things and never the ordinary page:
       upright, a gate asking for the other orientation; sideways, the room
       scaled to fill the display with everything else taken away.

       WHY THE SCALE IS ALLOWED HERE and nowhere else: it is a transform on
       the finished canvas rather than a smaller drawing surface, so the
       renderer still works at exactly 720x498 and `image-rendering: pixelated`
       carries through the composite. The room gets bigger or smaller in whole
       pixels; it does not go soft. */

    /* A finger AND a screen too small to hold the room. Both halves matter:
       `pointer: coarse` alone catches a 1280px touchscreen laptop that has
       no trouble showing the game, and a size test alone catches a desktop
       window somebody has narrowed, which should get the ordinary scrolling
       layout rather than be told to rotate a monitor.

       Measured off `screen` rather than the viewport because the viewport is
       the thing that changes when the device turns — asking the window how
       wide it is would make "is this a phone" flip every time the phone
       moved.

       NEVER IN THE HOMEPAGE'S WINDOW (26 Oct 2026). There the window
       (js/ff-window.js) decides the size: it scales the whole frame to fit
       the browser, and the homepage sends a phone (short edge under 600) to
       the full page instead. A tablet whose short edge is 600-819 did get
       the window, and inside it the game took this for a phone: the
       immersive layout in a 720px frame, an offer of fullscreen, and upright
       below the room's width the rotate gate, which froze the round behind
       a notice the frame was too small to show. */
    function isHandheld() {
        if (document.documentElement.classList.contains("ff-embed")) return false;
        if (!window.matchMedia) return false;
        if (!window.matchMedia("(pointer: coarse)").matches) return false;
        const shortEdge = Math.min(screen.width || 0, screen.height || 0);
        return shortEdge > 0 && shortEdge < 820;
    }

    /* Whether the room actually fits across the narrow edge of this screen.

       isHandheld() above answers a different question from the one the gate
       needs, and for a while it was being asked both. "Is this a touch
       device small enough to need the immersive treatment" is true of a
       tablet; "is this screen too narrow in portrait to show the room" is
       not. A 768x1024 iPad matched the first, so upright it was shown a
       screen saying "turn your phone sideways" — about a room 722px wide,
       on 768px of screen, which would have fitted with room to spare.

       So the gate asks this instead, and a tablet that can hold the room
       upright simply gets the immersive layout in portrait: scaled by
       fitImmersive to whatever the display allows, chrome out of the way,
       playable either way up. A phone still cannot fit it and still gets
       the gate, which is what the gate is for.

       Measured off #ff-window for the same reason fitImmersive measures it
       — the window's real width is the CSS's business and a constant here
       would drift from it. The fallback is only for the moment before
       layout; applyOrientation runs again on the next resize either way.

       `screen` rather than the viewport, matching isHandheld: the answer
       must not change when the device turns. */
    const FF_WINDOW_FALLBACK = 722;

    function roomFitsUpright() {
        const win = document.getElementById("ff-window");
        const need = (win && win.offsetWidth) || FF_WINDOW_FALLBACK;
        const shortEdge = Math.min(screen.width || 0, screen.height || 0);
        return shortEdge > 0 && shortEdge >= need;
    }

    const isPortrait = () => window.matchMedia
        ? window.matchMedia("(orientation: portrait)").matches
        : window.innerHeight > window.innerWidth;

    /* How much of the display the room can take without leaving it. Capped at
       1 so a tablet in landscape does not blow a 720px room up to 1600px and
       show every seam in the art; there is no lower cap, because whatever the
       screen is, the whole room has to be on it.

       MEASURED, not calculated from constants. It was written as 720+24 for
       the canvas and its titlebar, and the window is actually 550 tall — the
       frame's border-image and the stage's own border are worth another 28px
       that nothing in this file knew about. The result was a scale ~5% too
       generous, which hung the room ten pixels off the top and bottom of the
       screen: close enough to look deliberate and wrong enough to clip the
       clock. Asking the element is the only version that cannot drift from
       the CSS.

       offsetWidth/offsetHeight are the pre-transform layout size, so this
       reads the same numbers whether or not a scale is already applied and
       can be re-run on every resize without compounding. */
    function fitImmersive() {
        const win = document.getElementById("ff-window");
        if (!win) return;
        const w = win.offsetWidth, h = win.offsetHeight;
        if (!w || !h) return;
        const scale = Math.min(window.innerWidth / w, window.innerHeight / h, 1);
        document.documentElement.style.setProperty("--ff-fit", String(scale));
    }

    /* Fullscreen is asked for, never relied on.

       It needs a user gesture in every browser that has it, so this is bound
       to the first tap after the phone turns rather than to the turn itself —
       an orientationchange is not a gesture and the request would be refused.
       And iOS Safari has no Element.requestFullscreen at all, so on an iPhone
       this does nothing and the immersive layout above is the whole of the
       effect. That is why the layout does the filling and fullscreen only
       removes the browser's own chrome on top of it: the game is playable
       either way, and better where it is allowed.

       Orientation lock is best-effort in the same way — it only resolves
       inside fullscreen, and only on Android in practice. */
    /* ONCE PER TURN OF THE DEVICE, and never again once the player has said
       no by leaving it.

       This used to be asked on EVERY tap while sideways. Somebody who left
       fullscreen on purpose — to reach a notification, to get the address
       bar back — was put straight back into it by their next tap on the
       room, with no way to stay out short of turning the phone upright. So
       one ask per rotation into landscape (`fullscreenAsked`, cleared by
       applyOrientation when the gate goes up), and leaving fullscreen
       ourselves-entered is remembered for the life of the page
       (`fullscreenRefused`, set by the fullscreenchange listener). */
    let fullscreenAsked = false;
    let fullscreenRefused = false;
    let fullscreenOurs = false;
    /* When a tap was spent on asking, so the same tap's click does not also
       walk the figure: the layout jumps as fullscreen comes in, and the tile
       under the finger at the click is not the one the player aimed at —
       they were not aiming at one at all. See the canvas click handler. */
    let fullscreenTapAt = 0;
    /* THE TAP THAT ASKED, until its own click has come through — and the
       swallow above is only armed from it once fullscreen has actually come
       in (the fullscreenchange listener). It used to be armed the moment the
       request was MADE, so a request the browser turned down — no
       fullscreen on this device, or not a gesture it would honour — still
       ate the tap, and the player's first touch on the room did nothing
       for no reason they could see. If the click lands before fullscreen
       does, the layout has not jumped yet and the tile under the finger is
       the one they aimed at, so it walks. */
    let fullscreenAskAt = 0;
    // A request in flight, so a second tap does not make a second one.
    let fullscreenPending = false;

    /* Returns whether it actually asked.

       `fullscreenAsked` is set when the request SUCCEEDS, not when it is
       made, and put back on a refusal. Set up front, a request the browser
       rejected (Chrome refuses one from a tap it does not count as a user
       gesture) used up the rotation's only ask, and the next tap - which
       would have been allowed - was never offered it. */
    function goFullscreen() {
        const el = document.documentElement;
        const req = el.requestFullscreen || el.webkitRequestFullscreen;
        if (!req || document.fullscreenElement || document.webkitFullscreenElement) return false;
        if (fullscreenAsked || fullscreenRefused || fullscreenPending) return false;
        fullscreenPending = true;
        let asking;
        try { asking = Promise.resolve(req.call(el)); }
        catch (e) { asking = Promise.reject(e); }       // old WebKit throws rather than rejects
        asking.then(() => {
            fullscreenPending = false;
            fullscreenAsked = true;
            fullscreenOurs = true;
            const lock = screen.orientation && screen.orientation.lock;
            if (lock) Promise.resolve(lock.call(screen.orientation, "landscape")).catch(() => {});
        }).catch(() => {
            fullscreenPending = false;
            fullscreenAsked = false;
            fullscreenAskAt = 0;
        });
        return true;
    }

    /* THE PAGE BEHIND THE GATE IS OUT OF REACH, not just out of sight.

       The gate covers the screen, but everything under it was still in the
       tab order and the accessibility tree: a keyboard or a screen reader
       went straight past "Turn your screen sideways" into a header, a game
       and a console nobody could see. `inert` on every other child of the
       body takes all of it out, and the gate's own way out stays reachable.

       Only what this set is cleared again (data-ff-inert), so an element
       some other script made inert for its own reasons is left as it was. */
    function shutBehindGate(gate, shut) {
        for (const el of document.body.children) {
            if (el === gate || el.tagName === "SCRIPT") continue;
            if (shut) {
                if (!el.inert) { el.inert = true; el.setAttribute("data-ff-inert", ""); }
            } else if (el.hasAttribute("data-ff-inert")) {
                el.inert = false;
                el.removeAttribute("data-ff-inert");
            }
        }
        // The focus was somewhere now inert; give it the one control left.
        if (shut && !gate.contains(document.activeElement)) {
            const back = gate.querySelector("a[href]");
            if (back) back.focus({ preventScroll: true });
        }
    }

    function applyOrientation() {
        /* In the homepage's window the window decides (28 Oct 2026): this
           frame is 720 x 498 whichever way up a phone is held, so the
           window puts up its own rotate screen and says so (FFRotateGate,
           in watchOrientation). Run here, this would lift it again. */
        if (EMBED) return;
        const body = document.body;
        const handheld = isHandheld();
        // Upright AND too narrow to hold the room. A tablet that can hold it
        // upright falls through to the immersive branch below rather than
        // being asked to turn — see roomFitsUpright.
        /* NOT WHILE THE GAME IS CLOSED (27 Oct 2026, the owner's decision):
           there is no round to turn the phone for, and "Turn your screen
           sideways" covered the splash and its COMING SOON. Upright, the
           immersive layout shows them scaled to the screen. The head script
           sets data-ff-closed after its settings answer, so watchOrientation
           runs this again when it changes. */
        const closed = document.body.hasAttribute("data-ff-closed");
        const shut = handheld && isPortrait() && !roomFitsUpright() && !closed;

        body.classList.toggle("ff-handheld", handheld);
        body.classList.toggle("ff-rotate-shut", shut);
        body.classList.toggle("ff-immersive", handheld && !shut);

        // ff-rotate-GATE. The editor's rotate button is #ff-rotate.
        const gate = document.getElementById("ff-rotate-gate");
        if (gate) gate.setAttribute("aria-hidden", shut ? "false" : "true");
        if (gate) shutBehindGate(gate, shut);

        /* A new rotation into landscape is a new chance to offer fullscreen;
           see goFullscreen. Upright is where a rotation ends. */
        if (shut || !handheld) fullscreenAsked = false;

        if (handheld && !shut) fitImmersive();

        /* Last, and only on a real change: freezeChanged closes a pause span
           and the round starts moving again the moment it returns, so the
           layout it is about to be drawn into should already be right. */
        if (shut !== gateShut) {
            gateShut = shut;
            freezeChanged();
        }
    }

    function watchOrientation() {
        applyOrientation();

        /* THE HOMEPAGE'S WINDOW ON A PHONE (28 Oct 2026, js/ff-window.js):
           its rotate screen up or down, the round standing still behind it
           as it does behind this page's own; and a tap on the game passed
           up, for the window to ask for fullscreen with. */
        if (EMBED) {
            window.FFRotateGate = (shut) => {
                if (Boolean(shut) === gateShut) return;
                gateShut = Boolean(shut);
                freezeChanged();
            };
            document.addEventListener("pointerup", () => {
                const W = hostWindow();
                if (W && W.tapped) W.tapped();
            }, { passive: true });
            return;
        }

        /* `resize` covers the orientation change on every browser — including
           the ones where `orientationchange` fires before the viewport has
           actually changed size, which would measure the old one. The
           matchMedia listener is what catches a device turning while the tab
           is in the background, where no resize is dispatched until it comes
           back. */
        window.addEventListener("resize", applyOrientation);
        if (window.matchMedia) {
            const mq = window.matchMedia("(orientation: portrait)");
            // Safari before 14 has only the deprecated form.
            if (mq.addEventListener) mq.addEventListener("change", applyOrientation);
            else if (mq.addListener) mq.addListener(applyOrientation);
        }
        // The game closed or opened by the head script's answer (see applyOrientation).
        if (window.MutationObserver) new MutationObserver(applyOrientation).observe(document.body, { attributes: true, attributeFilter: ["data-ff-closed"] });

        /* The gesture that buys fullscreen — at most once per rotation, and
           not at all once the player has left it; see goFullscreen.

           ON THE WAY UP, NOT DOWN. A pointerdown is not the end of a tap —
           it is also the start of a scroll, a pinch or a long press — and
           asking from it put the page into fullscreen under a finger that
           was still moving, which then landed as a drag across a room that
           had just changed size. Released, it is a tap; and a touch
           pointerup is itself a gesture the browsers accept for this. */
        document.addEventListener("pointerup", () => {
            // (27 Oct 2026) not for a closed game, which has nothing to play in it
            if (document.body.classList.contains("ff-immersive") && !document.body.hasAttribute("data-ff-closed") && goFullscreen()) {
                fullscreenAskAt = performance.now();
            }
        }, { passive: true });

        /* Leaving a fullscreen WE entered is the player's answer, and it is
           kept. A fullscreen they entered themselves is not ours to track. */
        const leftFullscreen = () => {
            if (document.fullscreenElement || document.webkitFullscreenElement) {
                /* ENTERED, and it was our ask: NOW the layout jumps, so the
                   asking tap's click - if it has not come through yet - is
                   aimed at a room that has moved. Arm the swallow for it;
                   see fullscreenAskAt. Bounded by the same second the click
                   handler allows, so a fullscreen that took its time cannot
                   eat a later, deliberate tap. */
                if ((fullscreenPending || fullscreenOurs) && fullscreenAskAt
                    && performance.now() - fullscreenAskAt < 1000) {
                    fullscreenTapAt = fullscreenAskAt;
                }
                fullscreenAskAt = 0;
                return;
            }
            if (fullscreenOurs) fullscreenRefused = true;
            fullscreenOurs = false;
        };
        document.addEventListener("fullscreenchange", leftFullscreen);
        document.addEventListener("webkitfullscreenchange", leftFullscreen);
    }

    /* How late a step may finish and still be carried forward to the instant
       it was due. Past this — a stall, a debugger — the next step starts from
       now instead, so the figure does not sprint several tiles in one frame
       to catch up. See advanceWalk. */
    const STEP_CATCHUP_MS = 250;

    /* THE WALK, and the seat at the end of it. Run on EVERY frame, before the
       round is ticked — see tick for why both halves of that matter.

       A step finishes at `stepAt + WALK_MS`, not at whichever frame noticed.
       It used to be stamped `now` and the next step restarted from there, so
       every tile lost the frame's overshoot: at 20fps that is up to 50ms a
       tile, a tenth of a step, and at 15fps up to 66ms. A ten-tile walk was
       most of a tile slower on a 30Hz screen than on a 60Hz one, against a
       clock that was the same for both. Carried forward, a walk takes its
       length in WALK_MS whatever the display does. */
    function advanceWalk(now) {
        const running = game && game.state === Game.RUNNING;

        const stepMs = state.stepMs || WALK_MS;
        if (state.stepFrom && now - state.stepAt >= stepMs) {
            const due = state.stepAt + stepMs;
            const arrived = now - due > STEP_CATCHUP_MS ? now : due;
            state.stepFrom = null;

            // On a Bobba Doormat, at the end of the walk or on the way through.
            if (running && game.trapAt && game.trapAt(state.pos) && game.stick(arrived)) bobbaPop(arrived);

            /* ARRIVING AT THE TILE YOU ASKED FOR is what the game reacts to —
               not every tile crossed on the way to it.

               Seats block, so a route can only ever END on one; it can never
               legitimately pass over one. Anything underfoot mid-route is
               therefore something that arrived after you set off, and being
               scored for it is being scored for someone else's timing. The
               same goes for a step already in flight when a seat lands on the
               tile it was heading into: repathIfBlocked drops the goal in that
               case, and with no goal there is nothing to score. */
            const atGoal = state.goal &&
                state.pos.x === state.goal.x && state.pos.y === state.goal.y;
            if (running && !state.path.length && atGoal) {
                state.goal = null;
                if (Furni.seatAt(state.furni, state.pos.x, state.pos.y)) {
                    /* Sat down already; the round hears about it in a moment.
                       STAMPED WITH THE ARRIVAL, not with when it is heard —
                       see the acceptance below. */
                    state.acceptAt = arrived;
                    state.acceptHeld = false;
                    dirty = true;
                } else {
                    acceptSeat(arrived);      // nothing here; settles immediately
                }
            }
            if (state.path.length && !(running && stuckNow(arrived))) beginStep(arrived);
            dirty = true;
        }

        /* UNSTUCK: the walk that was waiting carries on, from the moment the
           doormat let go (or now, after a stall). */
        if (!state.stepFrom && state.path.length && !stuckNow(now)) {
            const free = running && Number.isFinite(game.stuckUntil) ? game.stuckUntil : 0;
            beginStep(free && free <= now && now - free <= STEP_CATCHUP_MS ? free : now);
        }

        if (state.acceptAt === null) return;

        /* A SEAT STILL IN THE AIR IS NOT SAT ON YET.

           A piece blocks, and is drawn, from the moment it starts to fall, and
           a seat that is falling is a seat you can click — so a quick player
           could walk into one before it touched down. The figure sat, the
           beat below ran out, and the round was told about a tile it had
           nothing landed on: no score, no penalty, and a seat in the sequence
           the player was now sitting on and could not get credit for without
           walking off and back.

           Held instead, which is what Habbo itself does with a chair put down
           under somebody: they sit in it when it arrives. The beat restarts
           each frame it is still falling, so it runs from the LANDING, and
           the chair reads as landing and then being taken. Walking away first
           lets it go (beginStep flushes, and the round finds nothing placed).
           The figure stands meanwhile — see seatUnderfoot. */
        const pending = Furni.seatAt(state.furni, state.pos.x, state.pos.y);
        if (running && game.inAir(pending)) {
            state.acceptAt = now;
            state.acceptHeld = true;
            return;
        }
        /* Landed. The beat is restarted from THE LANDING — the moment the
           piece touched down, which the round knows (Game.landedAt) — and
           not from the last frame that saw it falling, which was before it
           touched down: stamped with that, the seat would count as sat on a
           few milliseconds before it existed, and the round's time would be
           shorter than its own drops allow.

           Nor from THIS frame, the first that has seen it on the floor, as
           it was: the walk runs before the round's tick, so the landing is
           only seen the frame after it happened, and at 15fps that frame is
           66ms late - charged to the player's clock for every held seat, on
           a slow screen and not a fast one. `now` stays the fallback for a
           piece the round has no landing for. */
        if (state.acceptHeld) {
            state.acceptHeld = false;
            const landed = game && game.landedAt ? game.landedAt(pending) : null;
            state.acceptAt = landed === null ? now : Math.min(now, landed);
        }

        /* THE BEAT IS NOT PLAY TIME. A seat reached with less than ACCEPT_MS
           on the clock used to lose the round: the clock ran out during the
           wait, and the tick called time before the seat was ever counted.
           Arriving is what earns it (see ACCEPT_MS), so when the clock is out
           the seat is counted at once — stamped with the arrival, and only if
           the arrival itself was in time. */
        const out = running && game.secondsLeft(now) <= 0;
        if (now - state.acceptAt >= ACCEPT_MS || out) {
            if (out && game.secondsLeft(state.acceptAt) <= 0) state.acceptAt = null;
            else acceptSeat(state.acceptAt);
        }
    }

    function tick() {
        requestAnimationFrame(tick);
        /* Hidden means frozen. Returning before anything is read keeps a
           stray frame — some browsers still fire one occasionally — from
           advancing a round nobody is watching. */
        if (frozen() || loading) return;
        // A round that began behind another game pauses as it starts (26 Oct 2026).
        if (behindGame && game && game.state === Game.RUNNING) { setPaused(true); return; }
        // And under one of the site's own windows (see covered).
        if (!paused && !Editor && game && game.state === Game.RUNNING && covered()) { setPaused(true); return; }
        // Behind another game the title's furni stops falling: nobody can see it,
        // and it was the one thing here still drawing at full rate (4 Nov 2026).
        if (behindGame && !game && !Editor) return;

        const now = gameNow();
        // The board's crawl wants every frame, and it has nothing to draw on
        // the canvas.
        stepBoard(performance.now());

        /* THE GAME RUNS ON EVERY FRAME, AND ONLY THE DRAWING IS CAPPED.

           The whole of this used to sit behind the 24fps paint gate, and that
           gate is not 24fps: `lastPaint = now` lands on whole display frames,
           so it paints every third frame at 60Hz (20fps) and every second at
           30Hz (15fps). The walk, the drops and the clock were all advanced at
           that rate and each restarted from the frame that noticed it, so the
           same level played measurably slower on a slower screen — against a
           clock that ran at the same speed for everyone, on a leaderboard
           that compares them.

           So the logic runs on every animation frame, with every schedule
           carried forward from when it was due (advanceWalk here, `nextAt` in
           js/room-drop.js), and the gate below decides only when the canvas
           is repainted. The Director look — see FPS — is a look, and it is
           kept; it just no longer sets the pace.

           THE WALK FIRST, then the round. A seat reached in the frame the
           clock runs out is counted before the tick can call time on it. */
        advanceWalk(now);

        if (game && game.state === Game.RUNNING) {
            // What fell and what landed this tick, for the effects.
            const rd = game.round;
            const startedBefore = rd ? rd.falling.length + rd.landed.length : 0;
            const landedBefore = rd ? rd.landed.length : 0;
            const changedNow = game.tick(now, state.pos);
            if (rd) {
                if (rd.falling.length + rd.landed.length > startedBefore) Sound.sfx("fall");
                if (rd.landed.length > landedBefore) {
                    const last = rd.landed[rd.landed.length - 1];
                    Sound.sfx("land", Boolean(last && last.w * last.h > 1));
                }
            }
            if (changedNow) {
                state.furni = game.renderList();
                refreshBlocked();
                // Something landed. The route was worked out against a room
                // that no longer exists.
                repathIfBlocked();
                dirty = true;
            }
            if (game.state === Game.RUNNING) powerTick(now);
            renderHud(now);
        } else if (game && game.state !== Game.IDLE && !roundEndedAt) {
            /* The round ended. It used to advance itself after a pause, which
               swapped the next room in under the player before they had read
               the result — and did it while `game` still pointed at the
               FINISHED round, so level two drew level one's furni and then
               advanced again. The player says when to go on now, and
               `showRoundEnd` is the one place that moves between levels. */
            /* When the round ENDED, which the round stamped itself — the
               landing or the seat that finished it, see `tick` in
               room-game.js — rather than this frame, which noticed it up to
               a frame later. This is the moment the run's time is read at. */
            roundEndedAt = (game.endedAt !== null && game.endedAt !== undefined)
                ? Math.min(now, game.endedAt) || now : now;
            showRoundEnd(now);
            playTestMusic(false);
            // If that was the run's last round, the board is told now rather
            // than when the button is pressed - see settleRun.
            settleRun();
            renderHud(now);
            dirty = true;
        }

        syncBobbaPop(now);
        if (state.stepFrom) dirty = true;
        /* A switched-on furni is moving too. The paint gate only knows about
           things the GAME moves — a step, a drop — so a lamp's flame held
           still until the player walked. See RoomFurni.animates, which is
           false for anything switched off so a still room stays still. */
        if (state.furni.some(f => Furni.animates(f) || f.fadeAt)) dirty = true;
        // The snow falls, and the ice twinkles, every frame of a freeze.
        if (freezeFade(now) > 0) dirty = true;
        // The title screen is always moving — furni is falling past the hotel.
        if (Lobby && !Editor && !game) dirty = true;

        // The paint gate, and nothing else behind it.
        if (now - lastPaint < FRAME_MS) return;
        lastPaint = now;
        if (!dirty) return;
        dirty = false;
        draw(now);
    }

    /* ---- editor modes

       Four, and the room's overlay follows whichever is showing: zone
       rectangles while working on zones, a placement ghost while decorating,
       nothing while choosing a floor. Showing all of it at once turned the
       room into a diagram nobody could read. */
    function setMode(mode) {
        if (!Editor) return;
        Editor.state.mode = mode;
        /* The picked furni SURVIVES a mode change. It used to be cleared here,
           which quietly broke the one instruction the zones panel gives: pick a
           furni on Decorate, come back, press Add — and Add did nothing,
           because switching tabs had thrown the pick away. The placement ghost
           is already limited to decor mode by the overlay, so nothing else
           needed the reset. */
        for (const el of document.querySelectorAll(".ff-mode")) {
            el.hidden = el.dataset.mode !== mode;
        }
        for (const b of document.querySelectorAll("#ff-modes button")) {
            b.classList.toggle("is-on", b.dataset.mode === mode);
        }
        shellTool(mode);
        setHint(mode);
        renderEditorPanel();
        dirty = true;
    }

    // What the room expects of you right now, said under the room.
    /* The line under the room. `mode` is a MODE KEY, not a sentence — passing
       text here silently blanked the hint, because an unknown key falls
       through to "". Anything that wants its own words passes `override`. */
    function setHint(mode, override) {
        const el = document.getElementById("ff-hint");
        if (!el) return;
        if (override) { el.textContent = override; return; }
        if (!Editor) { el.textContent = "Click a tile to walk there."; return; }
        el.textContent = {
            room: "Pick a floor and wallpaper for this level.",
            decor: "Click a furni, then a tile to place it. Alt-click moves, shift-click turns, ctrl-click removes.",
            zones: "Drag across the room to draw a drop zone.",
            rules: "Set the clock and how hard this round should be.",
            splash: "Pick what falls past the title screen, and its tips. Saves as you change it."
        }[mode] || "";
    }

    // ---- HUD

    /* The readout, rewritten only where it actually changed.

       The first version rebuilt the whole pip row from innerHTML on every
       frame, which at 24fps is 130 DOM mutations a second and visibly
       FLICKERS — the browser is tearing down and re-laying-out the row
       between paints. The clock only changes once a second and the pips only
       when a seat is sat on, so both are compared before being written.

       The elements are looked up once, not per frame, for the same reason. */
    const hudEls = {};
    let hudLast = { clock: "", total: -1, done: -1, msg: "", round: null, hidden: null,
                    score: -1, stamp: "", deltaTimer: 0 };

    /* WHAT THE STATE BUTTON SHOULD SAY.

       Two states is a switch and reads as one — "Switch on" when it is off,
       "Switch off" when it is on. More than two is not a switch: a fireplace
       has eleven frames and gothiccandelabra seven, and pretending those are
       an on/off would be a lie about what the button does. Those say which
       frame you are on and that pressing steps to the next.

       Null means one state, and the button is hidden rather than disabled —
       a dead control on nine furni out of ten is just clutter. */
    /* THE BUTTON SWITCHES IT ON, it does not step through pictures.

       It used to read "State 4/11" on a hearth, because the states it was
       counting were the eleven frames of the fire. RoomFurni.statesOf answers
       with the states the CLIENT declares now — two, for everything that has a
       `.data` — so the same button becomes the on/off switch it was always
       meant to be, and the animation runs itself. Anything genuinely
       multi-state still says which one it is on. */
    function stateLabel(className, at) {
        if (!Editor || !className) return null;
        const list = Editor.stateList(className);
        if (!list || list.length < 2) return null;
        const i = Math.max(0, list.indexOf(Number(at) || 0));
        if (list.length === 2) {
            const next = Furni.stateName(className, i === 0 ? 1 : 0);
            return `Switch ${next}`;
        }
        return `State ${i + 1}/${list.length}`;
    }

    function describeState(f) {
        const list = Editor.stateList(f.className);
        const i = Math.max(0, list.indexOf(Number(f.state) || 0));
        if (list.length === 2) return Furni.stateName(f.className, i);
        return `state ${i + 1} of ${list.length}`;
    }

    /* THE PANEL FULL OF COFFEE (see .ff-hud-coffee): poured full over
       COFFEE_POUR_MS once the coffee is drunk, then draining with the time
       left, so the level IS the time left; the last COFFEE_THIN_MS thin the
       crema and the steam, the last COFFEE_ENDING_MS leave a lace of foam
       and no steam. Set in whole pixels, and only when the pixel changes. A
       brain freeze hides it in the CSS while it runs on. */
    const COFFEE_POUR_MS = 600;
    const COFFEE_THIN_MS = 3500;
    const COFFEE_ENDING_MS = 1800;
    function coffeeHud(now) {
        if (!hudEls.coffee) hudEls.coffee = document.getElementById("ff-coffee-liquid");
        if (!hudEls.coffee) return;
        const until = power.until.coffee || 0;
        const on = game.state === Game.RUNNING && until > now;
        if (on !== hudLast.coffeeOn) {
            hudLast.coffeeOn = on;
            hudEls.root.classList.toggle("is-coffee", on);
            // The cup's depth, read once a coffee rather than every frame.
            if (on) hudLast.cupH = hudEls.coffee.parentNode.clientHeight;
        }
        if (!on) {
            hudEls.root.classList.remove("is-coffee-thin", "is-coffee-ending");
            return;     // left at its level, to fade out there
        }
        const total = (POWERS().coffee || {}).ms || 8000;
        const left = until - now;
        const poured = Math.min(1, Math.max(0, (now - (until - total)) / COFFEE_POUR_MS));
        const level = Math.min(1 - Math.pow(1 - poured, 3), left / total);
        // Three pixels short of the brim, so the crema's foam stays in the cup.
        const px = Math.max(0, Math.round((hudLast.cupH - 3) * level));
        if (px !== hudLast.coffeePx) { hudLast.coffeePx = px; hudEls.coffee.style.height = `${px}px`; }
        hudEls.root.classList.toggle("is-coffee-thin", left < COFFEE_THIN_MS && left >= COFFEE_ENDING_MS);
        hudEls.root.classList.toggle("is-coffee-ending", left < COFFEE_ENDING_MS);
    }

    function renderHud(now) {
        if (!hudEls.root) {
            hudEls.root = document.getElementById("ff-hud");
            hudEls.clock = document.getElementById("ff-clock");
            hudEls.seq = document.getElementById("ff-seq");
            hudEls.msg = document.getElementById("ff-msg");
            hudEls.round = document.getElementById("ff-round-of");
            hudEls.score = document.getElementById("ff-score");
            hudEls.lives = document.getElementById("ff-lives");
            hudEls.delta = document.getElementById("ff-score-delta");
            hudEls.pips = [];
        }

        const hide = !game || game.state === Game.IDLE;
        if (hide !== hudLast.hidden) { hudEls.root.hidden = hide; hudLast.hidden = hide; }
        // The pause button lives and dies with the round, the same as this
        // does — one call rather than a second place that tracks the state.
        syncPause();
        if (hide) return;

        const left = game.secondsLeft(now);
        /* A tock for each of the last five seconds, higher for the last
           three — once a second, read off the clock the player is reading. */
        const whole = Math.ceil(left);
        if (whole > 5 || game.state !== Game.RUNNING) hudLast.tock = null;
        else if (!loading && !paused && left > 0 && whole !== hudLast.tock) {
            hudLast.tock = whole;
            Sound.sfx("tick", whole <= 3);
        }
        const m = Math.floor(left / 60), s = Math.floor(left % 60);
        const clock = `${m}:${String(s).padStart(2, "0")}`;
        if (clock !== hudLast.clock) { hudEls.clock.textContent = clock; hudLast.clock = clock; }

        /* THE POWER-UPS RUNNING, at the end of the score row: each one's icon
           and seconds left (the coffee's mug, a brain freeze's snowflake —
           POWERUPS[kind].badge); and while the clock is
           frozen, the clock itself goes ice blue. */
        const live = game.state === Game.RUNNING
            ? ["coffee", "freeze"].filter(k => (power.until[k] || 0) > now)
                .map(k => `${k}:${Math.ceil((power.until[k] - now) / 1000)}`).join(" ")
            : "";
        if (live !== hudLast.boost) {
            hudLast.boost = live;
            const el = document.getElementById("ff-boost");
            if (el) {
                el.hidden = !live;
                el.innerHTML = "";
                for (const part of live ? live.split(" ") : []) {
                    const [kind, secs] = part.split(":");
                    const img = document.createElement("img");
                    img.src = (POWERS()[kind] || {}).badge || `assets/avatar/handitem-${kind}.png`;
                    img.alt = "";
                    const s = document.createElement("span");
                    s.textContent = `${secs}s`;
                    el.append(img, s);
                }
            }
            hudEls.clock.parentNode.classList.toggle("is-frozen", live.includes("freeze:"));
            // And the whole panel turns to ice (see .ff-hud.is-frozen).
            hudEls.root.classList.toggle("is-frozen", live.includes("freeze:"));
        }
        coffeeHud(now);

        /* THE WHOLE ROW AT ONCE, EMPTY, and then it fills in.

           It used to grow a box per seat as the seats landed, which widened
           the HUD while the player was reading the clock inside it. The round
           knows how many it will ask for before any of them fall
           (RoomDrop.plannedSeats), so the row is drawn at full length from the
           first frame and nothing about this box moves for the rest of it. */
        const p = game.progress();
        const want = Math.max(p.planned || 0, p.total);
        while (hudEls.pips.length < want) {
            const d = document.createElement("i");
            d.className = "ff-pip";
            hudEls.seq.appendChild(d);
            hudEls.pips.push(d);
        }
        if (p.done !== hudLast.done || want !== hudLast.total) {
            hudEls.pips.forEach((d, i) => {
                const on = i < p.done;
                if (d.classList.contains("is-on") !== on) d.classList.toggle("is-on", on);
                d.hidden = i >= want;
            });
            hudLast.done = p.done; hudLast.total = want;
        }

        /* Which round of the run, beside the clock. Only a RUN has rounds —
           the builder testing one level has none — so it says nothing rather
           than "Round 1 of 1" there. */
        const round = run ? run.progressLabel() : "";
        if (hudEls.round && round !== hudLast.round) { hudEls.round.textContent = round; hudLast.round = round; }

        /* LIVES, and only for a run — the builder testing one level has none
           to spend. Hearts up to five and then a count, because a good run
           reaches double figures and a row of twelve hearts is a wall. */
        const lives = run ? run.lives : -1;
        if (hudEls.lives && lives !== hudLast.lives) {
            hudEls.lives.hidden = lives < 0;
            /* Each heart its own .ff-heart, drawn a little wider (15 Nov
               2026, the owner's: the glyph read thin). */
            // U+FE0E: iOS would otherwise draw the red emoji heart.
            const heart = '<span class="ff-heart">♥︎</span>';
            hudEls.lives.innerHTML = lives < 0 ? ""
                : lives <= 5 ? heart.repeat(lives)
                    : heart + "×" + Math.floor(lives);
            hudEls.lives.classList.toggle("is-last", lives === 1);
            hudLast.lives = lives;
        }

        /* THE SCORE. A run's score is what earlier rounds banked plus the one
           in play, so the number never resets between levels — a builder
           testing a single level sees that round's own total, which is the
           same number with nothing banked.

           The delta is written only when it CHANGES, and what makes it change
           is a new seat rather than a new value: sit on two wrong chairs in a
           row and both are worth -75, so comparing the figure alone would show
           the first one and swallow the second. `sat.length` moves on a right
           seat and `penalty` on a wrong one, which between them move on every
           event that scores. */
        const score = run ? run.score() : game.score;
        if (score !== hudLast.score) {
            hudEls.score.textContent = score.toLocaleString("en-GB");
            hudEls.score.parentNode.classList.toggle("is-under", score < 0);
            hudLast.score = score;
        }
        const stamp = `${game.sat.length}:${game.penalty}:${game.state}`;
        if (stamp !== hudLast.stamp) {
            hudLast.stamp = stamp;
            const d = game.lastScore;
            hudEls.delta.textContent = d ? (d > 0 ? `+${d}` : String(d)) : "";
            hudEls.delta.classList.toggle("is-down", d < 0);
            clearTimeout(hudLast.deltaTimer);
            hudLast.deltaTimer = setTimeout(() => { hudEls.delta.textContent = ""; }, 1600);
        }

        const msg = game.state === Game.WON ? "Every seat, in order. Round complete." : game.message;
        if (msg !== hudLast.msg) { hudEls.msg.textContent = msg; hudLast.msg = msg; }
    }

    // A new round starts from a blank readout rather than the last one's.
    function resetHud() {
        if (hudEls.seq) hudEls.seq.innerHTML = "";
        hudEls.pips = [];
        /* The pending delta timer is CANCELLED, not just forgotten. Rebuilding
           `hudLast` without it left the old timeout running, so a score change
           from the last round could blank the new one's delta a second and a
           half in. Every field the declaration has is restored too — dropping
           `score` and `stamp` left them undefined, which happened to work only
           because the first comparison against undefined is always unequal. */
        clearTimeout(hudLast.deltaTimer);
        if (hudEls.delta) hudEls.delta.textContent = "";
        hudLast = { clock: "", total: -1, done: -1, msg: "", round: null, hidden: null,
                    score: -1, stamp: "", deltaTimer: 0 };
    }

    // ---- editor glue

    /* What a click on the room means depends on the mode, which is the point of
       having modes: in Decorate it places or selects furni, in Drop zones it
       picks the zone you clicked inside, and elsewhere it does nothing. */
    /* ---- WHERE THE PLAYER STARTS.

       The level has always carried a `start` tile and nothing has ever been
       able to set it, so every level began on whatever the schema's default
       was. It is ARMED rather than a mode of its own: press the button, click
       a tile, done — one setting does not need a tab.

       Refused on a tile there is no floor on, which in a shaped or painted
       room is most of the grid. A level that begins off the floor cannot be
       walked out of. */
    let pickingStart = false;
    // The same, for a power-up's tile (the Rules tab): the kind being placed.
    let pickingPower = null;

    /* Put the figure where the level says, looking the way it says. Used when
       the start changes and whenever a level is shown, so the builder is
       always looking at what a player will actually see. */
    function showStart(level) {
        state.pos = { x: level.start.x, y: level.start.y };
        state.dir = ((Number(level.startDir) || 0) % 8 + 8) % 8;
        state.path = []; state.goal = null; state.stepFrom = null; state.acceptAt = null;
    }

    function setStartTile(t) {
        if (!Editor || !Editor.state.level) return;
        if (!Iso.has(t.x, t.y)) { status("There is no floor there.", "bad"); return; }
        Editor.state.level.start = { x: t.x, y: t.y };
        Editor.save();
        pickingStart = false;
        showStart(Editor.state.level);
        /* syncPickers, NOT renderEditorPanel — the start tile's readout and
           the button's label are written there, and calling the wrong one left
           the panel saying "click a tile in the room" after you already had,
           with the button still offering to cancel. Which is what made a
           working picker feel broken. */
        syncPickers();
        status(`The player starts at ${t.x}, ${t.y}. Press Save to keep it.`, "good");
        dirty = true;
    }

    /* A POWER-UP'S TILE, MOMENT, FACING AND FURNI (the Rules tab). `after`
       is how many seats have to have landed first; "" in its picker is none
       at all. One given no tile yet gets the nearest free floor to the start
       — never the start itself, where it could not land on the player, and
       never on another power-up's tile or the tile in front of one. */
    const powerOf = (L, kind) => (L && L.powerups || []).find(p => p.kind === kind) || null;
    const frontOf = (p) => window.RoomDrop ? RoomDrop.powerupFront(p) : { x: p.x + 1, y: p.y };

    function changePower(kind, fn, said) {
        if (!Editor || !Editor.state.level) return;
        const L = Editor.state.level;
        L.powerups = Array.isArray(L.powerups) ? L.powerups : [];
        delete L.coffee;
        fn(L);
        Editor.save();
        syncPickers();
        status(`${said}. Press Save to keep it.`, "good");
        dirty = true;
    }

    function freeTileNearStart(L, facing) {
        const s = L.start || { x: 0, y: 0 };
        const taken = Furni.blockedTiles(state.furni);
        for (const p of L.powerups || []) {
            taken.add(Iso.key(p.x, p.y));
            const f = frontOf(p);
            taken.add(Iso.key(f.x, f.y));
        }
        for (let r = 1; r < 12; r++) {
            for (let dy = -r; dy <= r; dy++) {
                for (let dx = -r; dx <= r; dx++) {
                    if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
                    const x = s.x + dx, y = s.y + dy;
                    const f = frontOf({ x, y, facing });
                    if (Iso.has(x, y) && !taken.has(Iso.key(x, y)) &&
                        Iso.has(f.x, f.y) && !taken.has(Iso.key(f.x, f.y))) return { x, y };
                }
            }
        }
        return { x: s.x, y: s.y };
    }

    function setPowerAfter(kind, v) {
        const def = POWERS()[kind] || {};
        changePower(kind, (L) => {
            if (v === "") { L.powerups = L.powerups.filter(p => p.kind !== kind); return; }
            let p = powerOf(L, kind);
            if (!p) {
                p = { kind, cls: (def.classes || [""])[0], facing: 2, after: 0 };
                Object.assign(p, freeTileNearStart(L, 2));
                L.powerups.push(p);
            }
            p.after = Number(v) || 0;
        }, v === "" ? `No ${(def.name || "power-up").toLowerCase()} on this level` : `${def.name} set`);
    }

    function setPowerTile(kind, t) {
        if (!Iso.has(t.x, t.y)) { status("There is no floor there.", "bad"); return; }
        pickingPower = null;
        changePower(kind, (L) => {
            const p = powerOf(L, kind);
            if (p) { p.x = t.x; p.y = t.y; }
        }, `The ${(POWERS()[kind] || {}).furniName || "power-up"} drops on ${t.x}, ${t.y}`);
    }

    function setPowerFacing(kind, facing) {
        changePower(kind, (L) => {
            const p = powerOf(L, kind);
            if (p) p.facing = Number(facing) === 4 ? 4 : 2;
        }, "Facing set");
    }

    function setPowerClass(kind, cls) {
        changePower(kind, (L) => {
            const p = powerOf(L, kind);
            if (p) p.cls = cls;
        }, "Machine set");
    }

    function setLevelMusic(v) {
        if (!Editor || !Editor.state.level) return;
        Editor.state.level.music = v || "";
        Editor.save();
        status("Soundtrack set. Press Save to keep it.", "good");
        // Listening already: switch to the new choice.
        if (musicPreview) previewMusic(true);
    }

    /* LISTEN, in the builder. The page's own Sound is off here (Sound.on), so
       this drives FFAudio directly, and stops when the button is pressed
       again or the level is played. */
    let musicPreview = false;
    // The tune the level being built plays: its Soundtrack, or else its place in the run.
    function editorTrack() {
        const A = window.FFAudio;
        const L = Editor && Editor.state.level;
        return (L && A.hasTrack(L.music)) ? L.music : (autoTrackFor(L) || "theme");
    }
    function previewMusic(on) {
        const A = window.FFAudio;
        const btn = document.getElementById("ff-music-play");
        musicPreview = Boolean(on && A);
        if (A) {
            if (musicPreview) A.start({ track: editorTrack(), muffled: false });
            else A.stop();
        }
        if (btn) btn.textContent = musicPreview ? "Stop" : "Listen";
    }
    /* AND WHILE A LEVEL IS PLAYED IN THE BUILDER (28 Oct 2026, the owner's:
       "have it play that level's soundtrack"): from Play until Stop, or the
       round ending. The effects play too - see Sound.sfx. */
    function playTestMusic(on) {
        const A = window.FFAudio;
        if (!Editor || !A) return;
        if (on) A.start({ track: editorTrack(), muffled: false });
        else if (!musicPreview) A.stop();
    }

    // Each power-up where it will drop, see-through, while building — its
    // tile outlined, and the tile in front (where players stand) in green.
    const powerGhosts = new Map();
    function drawPowerGhosts(ctx2) {
        const L = Editor && Editor.state.level;
        for (const p of (L && L.powerups) || []) {
            const rot = window.RoomDrop ? RoomDrop.rotationFacing(p.cls, p.facing) : 0;
            const sig = `${p.cls}:${p.x}:${p.y}:${rot}`;
            let g = powerGhosts.get(p.kind);
            if (!g || g.sig !== sig) {
                g = { sig, f: Furni.make(p.cls, p.x, p.y, { meta: metaFor(p.cls), rotation: rot, state: 0, ...urlFor(p.cls, 0, rot) }) };
                powerGhosts.set(p.kind, g);
            }
            Iso.highlight(ctx2, p.x, p.y, "#c8813a");
            const f = frontOf(p);
            if (Iso.has(f.x, f.y)) Iso.highlight(ctx2, f.x, f.y, "#7ee081");
            ctx2.save();
            ctx2.globalAlpha = 0.55;
            Furni.draw(ctx2, g.f);
            ctx2.restore();
        }
    }

    function setStartDir(dir) {
        if (!Editor || !Editor.state.level) return;
        Editor.state.level.startDir = ((Number(dir) || 0) % 8 + 8) % 8;
        Editor.save();
        showStart(Editor.state.level);
        syncPickers();
        status("Facing set. Press Save to keep it.", "good");
        dirty = true;
    }

    /* ---- THE WALKABLE GRID, painted by hand.

       Held here rather than in the level, because it belongs to the ROOM: two
       levels in the Library share one pathing grid. `walkPaint` is what a
       click does — on or off — so dragging across a row does one thing rather
       than alternating. */
    let walkPaint = true;
    let walkDragging = false;

    function paintWalkable(t, on) {
        const layout = Iso.layout;
        if (!layout || !layout.painted) return;
        if (t.x < 0 || t.y < 0 || t.x >= layout.cols || t.y >= layout.rows) return;
        const row = layout.mask[t.y];
        const want = on ? "0" : "x";
        if (row[t.x] === want) return;
        layout.mask[t.y] = row.slice(0, t.x) + want + row.slice(t.x + 1);
        layout.tiles = layout.mask.join("").split("").filter(c => c !== "x").length;
        renderWalkPanel();
        dirty = true;
    }

    function editorClick(t, ev) {
        const mode = Editor.state.mode;

        if (pickingStart) { setStartTile(t); return; }
        if (pickingPower) { setPowerTile(pickingPower, t); return; }

        if (mode === "walk") { paintWalkable(t, walkPaint); return; }

        if (mode === "zones") {
            const hit = (Editor.state.level.zones || []).find(z =>
                t.x >= z.area.x && t.x < z.area.x + z.area.w &&
                t.y >= z.area.y && t.y < z.area.y + z.area.h);
            if (hit) Editor.selectZone(hit.id);
            return;
        }

        if (mode !== "decor") return;

        /* ---- MODIFIER CLICKS

           Alt picks up, Shift turns, Ctrl removes — each meaning the same
           thing whether the furni is on the floor or already in your hand, so
           the key says WHAT to do and the context decides what it acts on.
           That is the hand-before-floor order R and F already use on the
           keyboard.

           Checked before the armed Move below, and using one cancels it:
           having pressed Move and then ctrl-clicked something, you meant to
           delete that piece, not to move the armed one onto it.

           Shift used to move the selected piece — an undocumented leftover
           from before the Move button existed. It is replaced rather than
           kept alongside the new meaning, because one key cannot both turn
           and move.

           metaKey as well as ctrlKey, because ctrl-click IS right-click on a
           Mac: cmd-click is what a Mac user would actually reach for, and the
           contextmenu handler on the canvas keeps the menu out of the way for
           anyone who uses ctrl anyway. */
        if (ev.altKey || ev.shiftKey || ev.ctrlKey || ev.metaKey) {
            if (moving) { moving = false; setHint(Editor.state.mode); }

            // SHIFT — turn what is in your hand, else what is on that tile.
            if (ev.shiftKey) {
                if (Editor.state.brush) {
                    Editor.rotateBrush();
                    renderEditorPanel();
                    dirty = true;
                    return;
                }
                if (!Editor.selectAt(t.x, t.y)) { status("Nothing there to turn.", "bad"); return; }
                if (!Editor.rotateSelected()) status("It will not turn there.", "bad");
                else status("", "");
                renderEditorPanel();
                return;
            }

            // ALT — lift the piece off the floor and carry it.
            if (ev.altKey) {
                /* Already carrying one? Then alt is how you put it back down.
                   A pick-up you did not mean costs one more click rather than
                   a hunt for the key that cancels it. */
                if (Editor.state.brush) {
                    if (!putDown(t)) status("That does not fit there.", "bad");
                    renderEditorPanel();
                    return;
                }
                if (!Editor.pickUpAt(t.x, t.y)) { status("Nothing there to move.", "bad"); return; }
                status("Carrying it. Click to put it down.", "good");
                setHint(Editor.state.mode, "Click a tile to put it down. Shift-click turns it, Esc drops it.");
                renderEditorPanel();
                dirty = true;
                return;
            }

            /* CTRL / CMD — remove it. A piece in the hand is already off the
               floor, so there is nothing there to delete: throw it away. */
            if (Editor.state.brush) {
                Editor.setBrush(null);
                status("Dropped it.", "good");
                setHint(Editor.state.mode);
                renderEditorPanel();
                dirty = true;
                return;
            }
            if (!Editor.selectAt(t.x, t.y)) { status("Nothing there to remove.", "bad"); return; }
            Editor.deleteSelected();
            status("Removed.", "good");
            renderEditorPanel();
            return;
        }

        /* Move is ARMED, not held: press the button, then click the
           destination. Alt-click above is the quicker way at the same thing. */
        if (moving && Editor.state.selected) {
            if (Editor.moveSelected(t.x, t.y)) {
                moving = false;
                status("Moved.", "good");
                setHint(Editor.state.mode);
            } else {
                status("That does not fit there. Try another tile.", "bad");
            }
            renderEditorPanel();
            return;
        }
        if (Editor.state.brush) {
            if (!putDown(t)) status("That does not fit there.", "bad");
            return;
        }
        Editor.selectAt(t.x, t.y);
    }

    /* Place what is in your hand, and tidy up after a MOVE if that is what it
       was. The editor empties the hand itself when the piece was lifted off
       the floor (see `carrying` in room-editor.js) — this is the part that
       has to be said out loud: the hint goes back to the normal one and the
       status says the move finished rather than leaving "Carrying it" up
       against a room where nothing is being carried. */
    function putDown(t) {
        const wasCarrying = Editor.isCarrying();
        if (!Editor.place(t.x, t.y)) return false;
        if (wasCarrying) {
            status("Moved.", "good");
            setHint(Editor.state.mode);
            renderEditorPanel();
            dirty = true;
        }
        return true;
    }

    /* ---- PRECISE MOVE, wired to Habbo's Advanced tool field for field.

       The client's own rules, read out of hh_room.cct:

         - three fields, Floor X, Floor Y and Height
         - X and Y step by 1, Height by 0.1 — that 0.1 is a literal in
           eventProcAdvancedFurniEditor, not a guess
         - Height is normalised to three decimals, so 2 shows as 2.000
         - the room previews as you type, and Cancel puts the piece back
         - a value that will not do leaves "Invalid values." in the status line
           and moves nothing

       The one thing added is saying WHICH way it is invalid, because a
       builder who typed 9 into a room eight tiles wide deserves better than
       being told the values are invalid. */
    const precise = { open: false };

    const preciseEls = () => ({
        panel: document.getElementById("ff-precise-panel"),
        x: document.getElementById("ff-precise-x"),
        y: document.getElementById("ff-precise-y"),
        z: document.getElementById("ff-precise-z"),
        status: document.getElementById("ff-precise-status"),
        button: document.getElementById("ff-precise")
    });

    const fmtHeight = (n) => Number(n || 0).toFixed(3);

    function openPrecise() {
        const at = Editor.beginPrecise();
        if (!at) return;
        const el = preciseEls();
        precise.open = true;
        el.x.value = String(at.x);
        el.y.value = String(at.y);
        el.z.value = fmtHeight(at.z);
        el.status.textContent = "";
        el.panel.hidden = false;
        el.button.classList.add("is-armed");
        el.z.focus();
        el.z.select();
    }

    function closePrecise() {
        if (!precise.open) return;
        precise.open = false;
        Editor.cancelPrecise();
        const el = preciseEls();
        el.panel.hidden = true;
        el.button.classList.remove("is-armed");
        dirty = true;
    }

    /* What the three fields say, and whether they say anything usable.
       Integers for the floor, a plain decimal for the height — the client
       checks the text the same way, character by character, before it will
       let a value through. */
    function preciseValues() {
        const el = preciseEls();
        const xs = el.x.value.trim(), ys = el.y.value.trim(), zs = el.z.value.trim();
        const intish = /^-?\d+$/;
        const floatish = /^\d*(\.\d*)?$/;
        if (!intish.test(xs) || !intish.test(ys) || !floatish.test(zs) || zs === "" || zs === ".") return null;
        return { x: Number(xs), y: Number(ys), z: Number(zs) };
    }

    function preciseWhyNot(v) {
        if (!v) return "Invalid values.";
        const f = Editor.state.selected;
        if (!f) return "Nothing selected.";
        if (v.x < 0 || v.y < 0 || v.x + f.w > Iso.COLS || v.y + f.h > Iso.ROWS) {
            return `Outside the room: X 0 to ${Iso.COLS - f.w}, Y 0 to ${Iso.ROWS - f.h}.`;
        }
        if (v.z < 0 || v.z > Levels.MAX_HEIGHT) return `Height is 0 to ${Levels.MAX_HEIGHT}.`;
        return "Something is already there at that height.";
    }

    function previewPrecise() {
        if (!precise.open) return;
        const el = preciseEls();
        const v = preciseValues();
        if (!v) { el.status.textContent = "Invalid values."; return; }
        const ok = Editor.previewPrecise(v.x, v.y, v.z);
        el.status.textContent = ok ? "" : preciseWhyNot(v);
        dirty = true;
    }

    function stepPrecise(field, step) {
        if (!precise.open) return;
        const el = preciseEls();
        const input = el[field];
        const now = Number(input.value.trim());
        const next = (Number.isFinite(now) ? now : 0) + step;
        input.value = field === "z"
            ? fmtHeight(Math.max(0, Math.min(Levels.MAX_HEIGHT, next)))
            : String(Math.round(next));
        previewPrecise();
    }

    function savePrecise() {
        if (!precise.open) return;
        const el = preciseEls();
        const v = preciseValues();
        if (!v || !Editor.savePrecise(v.x, v.y, v.z)) {
            el.status.textContent = preciseWhyNot(v);
            // The piece is back where it was; the dialog stays open to fix.
            if (v) { Editor.beginPrecise(); previewPrecise(); }
            return;
        }
        precise.open = false;
        el.panel.hidden = true;
        el.button.classList.remove("is-armed");
        status("Moved.", "good");
        dirty = true;
    }

    function syncEditor() {
        state.furni = Editor.state.placed;
        // The shape first: what counts as blocked depends on which room it is.
        Object.assign(state, Levels.toRoomOpts(Editor.state.level));
        applyLayout(state.model);
        refreshBlocked();
        syncPickers();
        dirty = true;
        renderEditorPanel();
    }

    /* What the DROP ZONE tab has picked, kept apart from Editor.state.brush.

       They are two different jobs and sharing one selection made the zone tab
       depend on the Decorate tab: to add a sofa to a zone you first had to go
       and select a sofa on another tab, which is a placement tool. Nothing on
       the zone tab places anything — you name a furni and a number, and the
       game rolls the tile. */
    let dropBrush = null;

    // Waiting for the click that says where the selected piece should go.
    let moving = false;

    /* The Rules panel, as [input id, stored key, stored units per shown unit].
       A level stores milliseconds; a builder thinks in seconds. */
    const RULE_FIELDS = [
        ["ff-rule-seconds", "seconds", 1],
        ["ff-rule-delay", "dropDelayMs", 1000],
        ["ff-rule-speed", "dropSpeedMs", 1000],
        ["ff-rule-reach", "minDropDistance", 1]
    ];

    /* What those numbers actually add up to, in a sentence.

       A level was saved with a two-MILLISECOND gap — the field used to be in
       milliseconds and 2 is a perfectly sensible number of seconds — and every
       seat in it landed in the same frame. The units are fixed above; this is
       so a value that cannot work is visible before the round is played rather
       than after. */
    function renderRuleSummary(L) {
        const el = document.getElementById("ff-rule-summary");
        if (!el) return;
        const drops = Levels.totalDrops(L);
        if (!drops) { el.textContent = "Nothing falls yet."; el.classList.remove("is-warn"); return; }

        const gap = L.rules.dropDelayMs / 1000;
        const last = (drops - 1) * gap + L.rules.dropSpeedMs / 1000;
        const tooFast = gap < 0.15 && drops > 1;
        el.textContent = tooFast
            ? `${drops} pieces, one every ${gap.toFixed(2)}s. They will all land at once.`
            : `${drops} pieces, one every ${gap.toFixed(2)}s. The last lands after ${last.toFixed(1)}s of ${L.rules.seconds}s.`;
        el.classList.toggle("is-warn", tooFast || last > L.rules.seconds);
        if (!tooFast && last > L.rules.seconds) {
            el.textContent += " The clock runs out before it lands.";
        }
    }

    /* One furni picker, drawn twice. `current` is whatever that copy has
       selected and `onPick` is what it does about a click; everything else —
       the search box it reads, the icon, the seat badge — is the same. */
    /* REBUILT ONLY WHEN ITS OWN ANSWER CHANGED.

       renderEditorPanel runs on every editor change - every placed piece,
       every rotation, every keystroke in any of the three search boxes - and
       it used to rebuild all three pickers each time: an empty query lists
       every furni there is, so that was ~7,700 buttons torn down and made
       again to move one chair, and typing in one box re-listed the other two.

       So each picker remembers the query it was built for and the list it was
       built from (`Editor.state.placeable`, which is replaced wholesale when
       the catalogue finishes loading - so the identity check doubles as "has
       the catalogue arrived"). Same query, same source: the buttons stand, and
       a change of selection only moves the `is-on` class from one to another.

       The click is delegated for the same reason. A listener per button
       closed over the `onPick` of the render that made it, and the whole
       point is that the buttons now outlive the render - so the list holds
       one listener that calls whichever `onPick` is current. */
    const pickerCache = new Map();

    function renderPicker(listId, queryId, current, onPick) {
        const list = document.getElementById(listId);
        const query = document.getElementById(queryId);
        if (!list || !query) return;

        let c = pickerCache.get(listId);
        if (!c) {
            c = { query: null, source: null, current: null, onPick, byClass: new Map() };
            pickerCache.set(listId, c);
            list.addEventListener("click", (ev) => {
                const b = ev.target.closest && ev.target.closest("button.ff-furni");
                if (b && list.contains(b)) c.onPick(b.dataset.cls);
            });
        }
        c.onPick = onPick;

        const source = Editor.state.placeable;
        if (c.query === query.value && c.source === source) {
            if (c.current !== current) {
                const was = c.current && c.byClass.get(c.current);
                if (was) was.classList.remove("is-on");
                const now = current && c.byClass.get(current);
                if (now) now.classList.add("is-on");
                c.current = current;
            }
            return;
        }
        c.query = query.value;
        c.source = source;
        c.current = current;
        c.byClass = new Map();

        list.innerHTML = "";
        const frag = document.createDocumentFragment();
        /* Everything that matches, not a first handful — see the note on
           RoomEditor.search. The list scrolls, and `loading="lazy"` keeps an
           answer of a thousand rows from asking FurniIndex for a thousand
           icons: only the ones scrolled into view are ever fetched. */
        for (const r of Editor.search(query.value)) {
            const b = document.createElement("button");
            b.type = "button";
            b.dataset.cls = r.className;
            c.byClass.set(r.className, b);
            b.className = "ff-furni" + (current === r.className ? " is-on" : "");
            b.title = `${r.name}\n${r.className}\n${r.w}x${r.h}${r.sit ? ", seat" : ""}, ${r.rotations} rotation${r.rotations === 1 ? "" : "s"}`;
            /* Four furni out of 2,607 have no thumbnail anywhere — a grid
               test and three unreleased pieces. An <img> with no src draws a
               broken-image glyph, so those get the gap instead and are still
               perfectly placeable by name. */
            b.innerHTML = (r.icon ? `<img src="${escapeText(r.icon)}" alt="" loading="lazy" decoding="async">` : '<i class="ff-noicon"></i>') +
                `<span>${escapeText(r.name)}</span>` +
                /* Six different furni are called "Bookcase". Where the name
                   does not identify the row, the class does. */
                (r.ambiguous ? `<em class="ff-cls">${escapeText(r.className)}</em>` : "") +
                (r.sit ? '<em class="ff-seat">seat</em>' : "");
            frag.appendChild(b);
        }
        list.appendChild(frag);
    }

    /* ---- THE SPLASH TAB: what falls past the title screen.

       Site-wide rather than per level, so it is read from and written to the
       site's own settings rather than to a level document — see
       settings.lobbyFurni, which caps the list at ten and checks every name.
       Saved on every change: there is no Save button because there is nothing
       to lose by writing a one-line list immediately, and a tab that looks
       saved but is not is worse than a few extra requests.

       WHAT CAN BE PICKED is what the title screen can actually draw: every
       class in the furni library, plus the handful that exist only as flat
       pictures (the Club sofa, which this client ships no full artwork for).
       Anything else would be chosen, saved, and then silently not appear. */
    let splashFurni = [];
    let splashPick = null;

    /* A builder's sentence for a write that failed (18 Nov 2026). fetch's own
       network failure is a TypeError saying "Failed to fetch", which is
       browser talk and has no full stop to end the sentence it lands in;
       that one is said as `offline`. Anything else is the server's own
       words, closed with a full stop if it has none. */
    function offlineSay(e, offline) {
        if (!e || e instanceof TypeError || !e.message) return offline;
        return /[.!?]$/.test(e.message) ? e.message : e.message + ".";
    }

    const splashDrawable = (className) =>
        !!(window.FurniLibrary && window.FurniLibrary[className]) ||
        !!(Lobby && Lobby.IMAGE_ONLY && Lobby.IMAGE_ONLY[className]);

    function splashNameOf(className) {
        /* The exact class, not the first hit (4 Dec 2026, the bug scan):
           search("throne", 1) found another piece first, so the Title screen
           tab showed "throne" and "club_sofa" as raw class names. */
        const row = (Editor.search(className) || []).find(r => r.className === className);
        return row ? row.name : className;
    }

    async function loadSplash() {
        try {
            // The page's one settings request (see _settingsPromise in
            // js/api.js), not a fourth call to the same endpoint.
            const data = (typeof Api !== "undefined" ? await Api.getSiteSettings() : {}) || {};
            splashFurni = Array.isArray(data.lobbyFurni) && data.lobbyFurni.length
                ? data.lobbyFurni.slice()
                : (Lobby ? Lobby.DEFAULT_FURNI.slice() : []);
        } catch {
            splashFurni = Lobby ? Lobby.DEFAULT_FURNI.slice() : [];
        }
        renderSplash();
    }

    async function saveSplash() {
        try {
            const res = await fetch("/.netlify/functions/settings", {
                method: "PUT",
                credentials: "same-origin",
                headers: {
                    "Content-Type": "application/json",
                    "x-admin-token": Editor.authToken() || ""
                },
                body: JSON.stringify({ lobbyFurni: splashFurni })
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) { status(data.error || "Couldn't save the splash furni.", "bad"); return; }
            // The page is holding one shared copy of the settings and this
            // just changed them, so drop it — otherwise the next read on
            // this page hands back the splash list as it was before the
            // save. A raw PUT rather than Api.updateSiteSettings (which
            // does this itself) because this one carries the editor's own
            // token, so it has to say so here.
            if (typeof Api !== "undefined") Api.forgetSiteSettings();
            status("Splash furni saved.", "good");
        } catch (e) {
            status(`Couldn't save the splash furni. ${offlineSay(e, "The server didn't answer.")}`, "bad");
        }
        renderSplash();
    }

    function renderSplash() {
        const listEl = document.getElementById("ff-splash-list");
        const countEl = document.getElementById("ff-splash-count");
        const addBtn = document.getElementById("ff-splash-add");
        if (!listEl || !countEl) return;

        const max = (Lobby && Lobby.MAX_FURNI) || 10;
        countEl.textContent = `${splashFurni.length} of ${max}` + (splashFurni.length ? "" : ": the game's own default is falling.");

        listEl.innerHTML = "";
        for (const className of splashFurni) {
            const row = document.createElement("div");
            row.className = "ff-item";
            const ok = splashDrawable(className);
            row.innerHTML = `<span>${escapeText(splashNameOf(className))}</span>` +
                (ok ? "" : '<em class="ff-sel is-warn">no artwork</em>');
            const rm = document.createElement("button");
            rm.type = "button";
            rm.textContent = "Remove";
            rm.addEventListener("click", () => {
                splashFurni = splashFurni.filter(c => c !== className);
                saveSplash();
            });
            row.appendChild(rm);
            listEl.appendChild(row);
        }

        renderPicker("ff-splash-picker", "ff-splash-q", splashPick, (cls) => {
            splashPick = splashPick === cls ? null : cls;
            renderSplash();
        });

        if (addBtn) addBtn.disabled = !splashPick || splashFurni.length >= max;
    }

    /* ---- THE SPLASH TAB'S TIPS (3 Nov 2026, the owner's: "build in the
       functionality for me to edit, remove, or add new splash screen tips").

       The list the title's ticker plays (startTips, further down), saved to
       the site's settings as ffTips like the furni above: every change saves
       at once. Until the first save the game plays its own list
       (DEFAULT_TIPS), shown here as the starting point; Back to default
       saves null, which hands it back. The power-up tips are in the list as
       ordinary tips, so editing one here changes the title screen only, not
       the tip shown in the first level a power-up turns up in. */
    let tipsList = null;            // [{ text, who }], null until read
    let tipsCustom = false;         // a saved list, rather than the game's own
    let tipEditing = -1;            // the row in the form, or -1 for a new tip
    let tipsBusy = false;

    async function loadTips() {
        let data = null;
        try { data = (typeof Api !== "undefined" ? await Api.getSiteSettings() : null) || null; } catch { /* the game's own list */ }
        tipsCustom = !!(data && Array.isArray(data.ffTips));
        tipsList = tipsCustom ? data.ffTips.map(t => ({ text: t.text, who: t.who })) : DEFAULT_TIPS();
        renderTips();
    }

    async function saveTips(list, done) {
        if (tipsBusy) return;
        tipsBusy = true;
        renderTips();
        try {
            const res = await fetch("/.netlify/functions/settings", {
                method: "PUT",
                credentials: "same-origin",
                headers: {
                    "Content-Type": "application/json",
                    "x-admin-token": Editor.authToken() || ""
                },
                body: JSON.stringify({ ffTips: list })
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) { status(data.error || "Couldn't save the tips.", "bad"); return; }
            // As saveSplash: the page's shared copy of the settings is stale now.
            if (typeof Api !== "undefined") Api.forgetSiteSettings();
            tipsCustom = Array.isArray(data.ffTips);
            tipsList = tipsCustom ? data.ffTips.map(t => ({ text: t.text, who: t.who })) : DEFAULT_TIPS();
            if (done) done();
            status(list === null ? "Tips back to the game's own." : "Tips saved.", "good");
        } catch (e) {
            status(`Couldn't save the tips. ${offlineSay(e, "The server didn't answer.")}`, "bad");
        } finally {
            tipsBusy = false;
            renderTips();
        }
    }

    function tipForm(index) {
        tipEditing = index;
        const t = index >= 0 && tipsList ? tipsList[index] : null;
        document.getElementById("ff-tip-text").value = t ? t.text : "";
        document.getElementById("ff-tip-who").value = t ? t.who : "all";
        renderTips();
        if (t) document.getElementById("ff-tip-text").focus();
    }

    function renderTips() {
        const listEl = document.getElementById("ff-tips-list");
        const countEl = document.getElementById("ff-tips-count");
        if (!listEl || !countEl) return;
        const whoEl = document.getElementById("ff-tip-who");
        if (whoEl && !whoEl.options.length) {
            for (const [key, label] of Object.entries(TIP_WHO)) whoEl.add(new Option(label, key));
        }
        if (!tipsList) { countEl.textContent = "Reading the tips…"; return; }

        countEl.textContent = `${tipsList.length} of ${TIP_MAX}` + (tipsCustom ? "" : ": the game's own list, until you change it.");
        listEl.innerHTML = "";
        tipsList.forEach((t, n) => {
            const row = document.createElement("div");
            row.className = "ff-item ff-tip" + (n === tipEditing ? " is-editing" : "");
            row.innerHTML = `<span class="ff-tip-words">${escapeText(t.text)}` +
                (t.who !== "all" ? `<small>${escapeText(TIP_WHO[t.who] || t.who)}</small>` : "") + "</span>";
            const edit = document.createElement("button");
            edit.type = "button";
            edit.className = "ff-tip-edit";
            edit.textContent = "Edit";
            edit.disabled = tipsBusy;
            edit.addEventListener("click", () => tipForm(n));
            const rm = document.createElement("button");
            rm.type = "button";
            rm.textContent = "Remove";
            rm.disabled = tipsBusy;
            rm.setAttribute("aria-label", `Remove the tip: ${t.text}`);
            rm.addEventListener("click", () => {
                const next = tipsList.filter((_, k) => k !== n);
                saveTips(next, () => { if (tipEditing === n) tipEditing = -1; else if (tipEditing > n) tipEditing--; });
            });
            row.append(edit, rm);
            listEl.appendChild(row);
        });

        const textEl = document.getElementById("ff-tip-text");
        const left = TIP_MAX_LEN - textEl.value.length;
        document.getElementById("ff-tip-left").textContent = `${left} character${left === 1 ? "" : "s"} left`;
        document.getElementById("ff-tip-form-title").textContent = tipEditing >= 0 ? "Edit the tip" : "Add a tip";
        const saveBtn = document.getElementById("ff-tip-save");
        saveBtn.textContent = tipEditing >= 0 ? "Save tip" : "Add tip";
        saveBtn.disabled = tipsBusy || !textEl.value.trim() || (tipEditing < 0 && tipsList.length >= TIP_MAX);
        document.getElementById("ff-tip-cancel").hidden = tipEditing < 0;
        document.getElementById("ff-tips-reset").disabled = tipsBusy || !tipsCustom;
    }

    function renderEditorPanel() {
        if (!Editor || !Editor.state.level) return;
        const sel = Editor.state.selected;
        const rots = sel ? Editor.rotationCount(sel.className) : 0;

        renderPicker("ff-furni-list", "ff-furni-q", Editor.state.brush, (cls) => {
            Editor.setBrush(Editor.state.brush === cls ? null : cls);
            closePrecise();
            renderEditorPanel();
            dirty = true;
        });
        renderPicker("ff-drop-list", "ff-drop-q", dropBrush, (cls) => {
            dropBrush = dropBrush === cls ? null : cls;
            renderEditorPanel();
        });

        /* What is in your hand, said above what is on the floor — they are two
           different things and the panel used to show only the second. */
        const held = Editor.state.brush;
        const heldRots = held ? Editor.rotationCount(held) : 0;
        const heldEl = document.getElementById("ff-held");
        const heldRow = document.getElementById("ff-held-row");
        heldEl.hidden = !held;
        heldRow.hidden = !held;
        if (held) {
            const row = (Editor.search(held, 1) || [])[0];
            heldEl.textContent = `Holding ${row ? row.name : held}` +
                (heldRots > 1 ? `, facing ${Editor.brush.rotation + 1}/${heldRots}` : ", does not turn") +
                ". Click a tile to put it down.";
            document.getElementById("ff-brush-rotate").disabled = heldRots < 2;
            const heldState = stateLabel(held, Editor.brush.state);
            const heldStateBtn = document.getElementById("ff-brush-state");
            heldStateBtn.hidden = !heldState;
            if (heldState) heldStateBtn.textContent = heldState;
        }

        document.getElementById("ff-sel").textContent = sel
            ? `${sel.name}: ${sel.w}x${sel.h} at ${sel.x},${sel.y}` +
            (sel.lift ? `, height ${fmtHeight(sel.lift)}` : "") +
            (rots > 1 ? `, rotation ${sel.rotation + 1}/${rots}` : ", does not turn") +
            (stateLabel(sel.className, sel.state) ? `, ${describeState(sel)}` : "")
            : "Nothing selected.";
        if (!sel) { moving = false; closePrecise(); }   // nothing to move
        const moveBtn = document.getElementById("ff-move");
        moveBtn.disabled = !sel;
        moveBtn.classList.toggle("is-armed", moving);
        moveBtn.textContent = moving ? "Click a tile…" : "Move";
        document.getElementById("ff-rotate").disabled = !sel || rots < 2;
        const selState = sel ? stateLabel(sel.className, sel.state) : null;
        const selStateBtn = document.getElementById("ff-state");
        selStateBtn.hidden = !selState;
        selStateBtn.disabled = !selState;
        if (selState) selStateBtn.textContent = selState;
        document.getElementById("ff-delete").disabled = !sel;
        document.getElementById("ff-precise").disabled = !sel;

        renderZones();
        renderSplash();
        const L = Editor.state.level;
        for (const [id, key, scale] of RULE_FIELDS) {
            const el = document.getElementById(id);
            if (el && document.activeElement !== el) {
                const shown = L.rules[key] / scale;
                el.value = scale === 1 ? shown : Number(shown.toFixed(2));
            }
        }
        renderRuleSummary(L);
        /* Delete only means anything for a level that exists on the site;
           for anything else Discard is the button. Say so on the button rather
           than only in the error you get after pressing it. */
        const del = document.getElementById("ff-level-delete");
        if (del) {
            del.disabled = !L.id;
            del.title = L.id ? "Remove this level from the site" : "This level has never been saved";
        }
        const disc = document.getElementById("ff-level-discard");
        if (disc) {
            // The words only: in the workshop the button also has an icon.
            const words = L.id ? "Discard changes" : "Scrap level";
            const span = disc.querySelector("span");
            if (span) span.textContent = words; else disc.textContent = words;
            disc.title = words;
        }
        syncPublishButtons();

        const nameEl = document.getElementById("ff-level-name");
        if (document.activeElement !== nameEl) nameEl.value = L.name || "";
        document.getElementById("ff-level-order").value = L.order || 0;
    }

    /* Unpublish only exists for a level that is live. Hidden rather than
       disabled otherwise: for a draft there is nothing to take out, and a dead
       button beside Publish reads as though Publish might be broken too. */
    function syncPublishButtons() {
        if (!Editor || !Editor.state.level) return;
        const L = Editor.state.level;
        const unpub = document.getElementById("ff-unpublish");
        if (unpub) unpub.hidden = !(L.id && L.published);
    }

    /* The levels already on the server, for the load dropdown. Needs an admin
       session — a signed-out builder gets an empty list and a note, not an
       error page. */
    /* Every level on the server, as the dropdown last listed them — kept for
       working out a level's place in the run (autoTrackFor). */
    let editorLevels = [];

    /* THE TUNE "AUTOMATIC" MEANS FOR THIS LEVEL, so the Soundtrack picker can
       name it (the owner's: "display the actual track being used on a level
       rather than 'automatic'"). The run is the published levels in order
       (ff-levels sorts by `order`), and FFAudio.trackForLevel goes by place
       in it — so a draft is placed where its order would put it. */
    function autoTrackFor(L) {
        const A = window.FFAudio;
        if (!A || !L) return null;
        const pub = editorLevels.filter(l => l.published)
            .sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0));
        let i = pub.findIndex(l => l.id === L.id);
        let total = pub.length;
        if (i < 0) {
            i = pub.filter(l => (Number(l.order) || 0) <= (Number(L.order) || 0)).length;
            total = pub.length + 1;
        }
        return A.trackForLevel(i + 1, total || 50);
    }

    /* ---- REORDER BY DRAGGING (28 Oct 2026, the owner's).

       A list of every level opens under the Reorder button; drag a row by
       any part of it (or Alt+Up/Down on a focused row) and the new order is
       saved as it drops. The levels keep the numbers they already had, in
       their new places, so only the ones that moved are renumbered (and the
       act curve's 1-50 stays 1-50); numbers that were never a clean run
       (two levels sharing one) are made 1, 2, 3 instead. */
    let reorderBox = null, reorderBusy = false;
    function closeReorder() {
        if (!reorderBox) return;
        reorderBox.remove();
        reorderBox = null;
        document.removeEventListener("pointerdown", reorderOutside, true);
        document.removeEventListener("keydown", reorderEscape, true);
        const b = document.getElementById("ff-level-reorder");
        if (b) b.setAttribute("aria-expanded", "false");
    }
    // Escape closes it wherever the focus is: a save rebuilds the rows under it.
    function reorderEscape(ev) {
        if (ev.key !== "Escape" || !reorderBox) return;
        ev.preventDefault();
        ev.stopPropagation();
        closeReorder();
        const b = document.getElementById("ff-level-reorder");
        if (b) b.focus();
    }
    function reorderOutside(ev) {
        const b = document.getElementById("ff-level-reorder");
        if (reorderBox && !reorderBox.contains(ev.target) && !(b && b.contains(ev.target))) closeReorder();
    }
    function renderReorder() {
        const list = reorderBox.querySelector("ol");
        list.innerHTML = "";
        const cur = Editor.state.level && Editor.state.level.id;
        editorLevels.forEach((l, i) => {
            const li = document.createElement("li");
            li.dataset.id = l.id;
            li.tabIndex = 0;
            li.className = (l.id === cur ? "is-current " : "") + (l.published ? "" : "is-draft");
            li.innerHTML = `<span class="fe-grip" aria-hidden="true">⋮⋮</span><b>${i + 1}</b><span class="fe-ro-name"></span>${l.published ? "" : '<small>draft</small>'}`;
            li.querySelector(".fe-ro-name").textContent = l.name || l.id;
            list.appendChild(li);
        });
    }
    function renumberReorder() {
        [...reorderBox.querySelectorAll("li")].forEach((li, i) => { li.querySelector("b").textContent = i + 1; });
    }
    async function saveReorder() {
        const ids = [...reorderBox.querySelectorAll("li")].map(li => li.dataset.id);
        const held = document.activeElement && document.activeElement.closest && document.activeElement.closest(".fe-reorder li");
        const heldId = held ? held.dataset.id : null;
        const old = editorLevels.map(l => Number(l.order) || 0);
        if (ids.join() === editorLevels.map(l => l.id).join()) return;
        // The same numbers in the new places, if they were a clean rising run.
        const nums = old.every((n, i) => i === 0 || n > old[i - 1]) ? old : ids.map((_, i) => i + 1);
        const byId = new Map(editorLevels.map(l => [l.id, l]));
        const list = ids.map((id, i) => ({ id, order: nums[i] }));
        reorderBusy = true;
        reorderBox.classList.add("is-busy");
        status("Saving the new order…", "busy");
        /* The open level's draft follows its own level on the server: its
           new order, and the version the next Save has to name — but only
           when the draft was opened from the version just replaced, so a
           draft that was already behind is still refused as it was. */
        const follow = (changed) => {
            const L = Editor.state.level;
            const mine = L && L.id && changed.find(c => c.id === L.id);
            if (!mine) return;
            const before = byId.get(L.id);
            L.order = mine.order;
            if (before && (Number(L.rev) || 0) === (Number(before.rev) || 0)) L.rev = mine.rev;
            Editor.save();
            const o = document.getElementById("ff-level-order");
            if (o) o.value = mine.order;
        };
        try {
            const changed = await Editor.reorderServer(list);
            follow(changed);
            await refreshLevelList();
            status(changed.length ? `New order saved: ${changed.length} level${changed.length === 1 ? "" : "s"} renumbered.` : "Order unchanged.", "good");
        } catch (e) {
            /* PARTLY SAVED (30 Oct 2026): ff-levels.js answers 503 with
               `partial` when only some of the writes landed. The old copy is
               then not what the server holds, so the list is read again and
               the open level follows what did land. */
            if (e.partial) {
                follow(e.changed || []);
                await refreshLevelList().catch(() => {});
                status(e.message || "The new order was only partly saved.", "bad");
            } else {
                status(`${offlineSay(e, "Couldn't save the new order.")} The list is back as it was.`, "bad");
            }
        }
        reorderBusy = false;
        if (reorderBox) {
            reorderBox.classList.remove("is-busy");
            renderReorder();
            // The row that was moved keeps the focus, for the next Alt+arrow.
            const again = heldId && [...reorderBox.querySelectorAll("li")].find(li => li.dataset.id === heldId);
            if (again) again.focus({ preventScroll: true });
        }
    }
    function wireReorderList() {
        const list = reorderBox.querySelector("ol");
        let drag = null;
        list.addEventListener("pointerdown", (ev) => {
            const li = ev.target.closest("li");
            if (!li || reorderBusy || ev.button !== 0) return;
            ev.preventDefault();
            li.focus({ preventScroll: true });
            list.setPointerCapture(ev.pointerId);
            drag = { li, y: ev.clientY, moved: false };
        });
        list.addEventListener("pointermove", (ev) => {
            if (!drag) return;
            if (!drag.moved && Math.abs(ev.clientY - drag.y) < 4) return;
            if (!drag.moved) { drag.moved = true; drag.li.classList.add("is-dragging"); list.classList.add("is-dragging"); }
            // Before the first row whose middle is below the pointer.
            const rows = [...list.children].filter(r => r !== drag.li);
            const next = rows.find(r => { const b = r.getBoundingClientRect(); return ev.clientY < b.top + b.height / 2; }) || null;
            if (drag.li.nextElementSibling !== next) { list.insertBefore(drag.li, next); renumberReorder(); }
            // The list scrolls when dragged against its top or bottom.
            const box = list.getBoundingClientRect();
            if (ev.clientY < box.top + 24) list.scrollTop -= 12;
            else if (ev.clientY > box.bottom - 24) list.scrollTop += 12;
        });
        const end = () => {
            if (!drag) return;
            const moved = drag.moved;
            drag.li.classList.remove("is-dragging");
            list.classList.remove("is-dragging");
            drag = null;
            if (moved) saveReorder();
        };
        list.addEventListener("pointerup", end);
        list.addEventListener("pointercancel", end);
        list.addEventListener("keydown", (ev) => {
            const li = ev.target.closest("li");
            if (!li || reorderBusy || !ev.altKey || (ev.key !== "ArrowUp" && ev.key !== "ArrowDown")) return;
            ev.preventDefault();
            const to = ev.key === "ArrowUp" ? li.previousElementSibling : li.nextElementSibling && li.nextElementSibling.nextElementSibling;
            if (ev.key === "ArrowUp" && !to) return;
            if (ev.key === "ArrowDown" && !li.nextElementSibling) return;
            list.insertBefore(li, to);
            renumberReorder();
            li.focus();
            saveReorder();
        });
    }
    async function openReorder() {
        if (reorderBox) { closeReorder(); return; }
        const btn = document.getElementById("ff-level-reorder");
        reorderBox = document.createElement("div");
        reorderBox.className = "fe-reorder";
        reorderBox.setAttribute("role", "dialog");
        reorderBox.setAttribute("aria-label", "Reorder levels");
        reorderBox.innerHTML = '<p>Drag a level to move it. Each move is saved as you drop it.</p><ol></ol>';
        (btn.closest(".fe-app") || document.body).appendChild(reorderBox);
        const r = btn.getBoundingClientRect();
        reorderBox.style.left = `${Math.round(r.left)}px`;
        reorderBox.style.top = `${Math.round(r.bottom + 6)}px`;
        btn.setAttribute("aria-expanded", "true");
        document.addEventListener("pointerdown", reorderOutside, true);
        document.addEventListener("keydown", reorderEscape, true);
        // The list as the server has it now, not as it was when the page opened.
        try { await refreshLevelList(); } catch (e) { /* the copy already held */ }
        if (!reorderBox) return;
        renderReorder();
        wireReorderList();
        const cur = reorderBox.querySelector("li.is-current");
        if (cur) cur.scrollIntoView({ block: "center" });
    }

    async function refreshLevelList() {
        const sel = document.getElementById("ff-level-list");
        if (!sel) return;
        const signin = document.getElementById("ff-signin");
        try {
            const all = await Editor.listServer(true);
            editorLevels = all;
            if (signin) signin.hidden = true;
            sel.innerHTML = "";
            for (const l of all) {
                const o = document.createElement("option");
                o.value = l.id;
                o.textContent = `${l.order}. ${l.name}${l.published ? "" : " (draft)"}`;
                sel.appendChild(o);
            }
            if (!all.length) sel.innerHTML = '<option value="">No levels saved yet</option>';
            /* THE LEVEL ON SCREEN, not the first in the list (25 Oct 2026,
               the owner's: after a reload the dropdown "shows level 1, but
               reloads to the previously viewed level"). The editor keeps its
               working draft over a reload (Editor.restore), and the list
               used to be rebuilt without saying which one that is. A draft
               never saved yet gets a line of its own at the top. */
            const cur = Editor.state.level;
            if (cur && cur.id && [...sel.options].some(o => o.value === cur.id)) {
                sel.value = cur.id;
            } else if (cur && all.length) {
                const o = document.createElement("option");
                o.value = "";
                o.textContent = `${cur.name || "New level"} (not saved yet)`;
                sel.insertBefore(o, sel.firstChild);
                sel.value = "";
            }
            // The Soundtrack picker can now say what "automatic" plays.
            syncPickers();
        } catch {
            /* A token in storage that the server refuses means the session has
               lapsed, not that nobody ever signed in — and signing in again is
               the fix for one and not the other, so they are worth telling
               apart rather than both reading "not signed in". */
            const stale = Boolean(Editor.authToken());
            sel.innerHTML = `<option value="">${stale
                ? "Session expired: no levels listed"
                : "Not signed in: no levels listed"}</option>`;
            if (signin) {
                signin.hidden = false;
                signin.querySelector(".ff-signin-why").textContent = stale
                    ? "Your admin session has expired."
                    : "You are not signed in as an admin.";
            }
        }
    }

    /* The zones, and — for whichever is selected — what falls into it. Two
       lists, because they are two things: the rectangle and its contents. */
    function renderZones() {
        const list = document.getElementById("ff-zone-list");
        if (!list) return;
        const L = Editor.state.level;
        const current = Editor.zone();

        list.innerHTML = "";
        for (const z of L.zones || []) {
            const row = document.createElement("div");
            row.className = "ff-zone" + (current && z.id === current.id ? " is-on" : "");
            const drops = (z.items || []).reduce((n, i) => n + i.count, 0);
            // Escaped: a zone name is typed into the builder and stored, so
            // it is the one string in this list that a person chose.
            row.innerHTML = `<span>${escapeText(z.name || "Zone")}</span>` +
                `<small>${z.area.w}×${z.area.h}, ${drops} drop${drops === 1 ? "" : "s"}</small>`;
            row.addEventListener("click", () => Editor.selectZone(z.id));
            const x = document.createElement("button");
            x.type = "button"; x.textContent = "×"; x.title = "Delete zone";
            x.addEventListener("click", (ev) => { ev.stopPropagation(); Editor.removeZone(z.id); });
            row.appendChild(x);
            list.appendChild(row);
        }
        if (!(L.zones || []).length) {
            list.innerHTML = '<p class="ff-hint">No zones yet. Drag across the room to draw one.</p>';
        }

        const detail = document.getElementById("ff-zone-detail");
        detail.hidden = !current;
        if (!current) return;

        document.getElementById("ff-zone-area").textContent =
            `${current.area.w}×${current.area.h} tiles at ${current.area.x},${current.area.y}` +
            ". Drag on the room to redraw";
        const nameEl = document.getElementById("ff-zone-name");
        if (document.activeElement !== nameEl) nameEl.value = current.name || "";

        const items = document.getElementById("ff-zone-items");
        items.innerHTML = "";
        (current.items || []).forEach((it, i) => {
            const row = document.createElement("div");
            row.className = "ff-item";
            const meta = Editor.metaFor(it.className) || {};
            const label = meta.n || it.className;
            /* A seat role on a furni that cannot be sat on. It will land and
               block like any obstacle and never join the sequence, so say so
               here rather than leaving it to be discovered in play. */
            const miscast = Levels.needsSeat(it.role) && !meta.sit;
            if (miscast) row.classList.add("is-miscast");
            row.innerHTML = `<span>${it.count}× ${escapeText(label)}</span>` +
                `<em>${Levels.ROLE_LABELS[it.role] || it.role}</em>` +
                (miscast ? '<strong class="ff-item-warn" title="Habbo\'s furnidata says this furni cannot be sat on, so it can never be part of the sequence. It will behave as an obstacle.">not a seat</strong>' : "");
            const x = document.createElement("button");
            x.type = "button"; x.textContent = "×"; x.title = "Remove";
            x.addEventListener("click", () => Editor.removeItem(i));
            row.appendChild(x);
            items.appendChild(row);
        });
        if (!(current.items || []).length) {
            items.innerHTML = '<p class="ff-hint">Nothing falls here yet.</p>';
        }

        // Name what Add will add, rather than leaving it to be guessed.
        const pickEl = document.getElementById("ff-item-pick");
        if (pickEl) {
            pickEl.textContent = dropBrush
                ? `Adding: ${(Editor.metaFor(dropBrush) || {}).n || dropBrush}`
                : "Choose a furni above.";
        }
        document.getElementById("ff-item-add").disabled = !dropBrush;
    }

    /* THE EDITOR GATE.

       Asked and answered before a single byte of level-building content is
       fetched: no furni catalogue, no furnidata, no level list, and the editor
       markup stays hidden because `is-editing` is never added. A visitor who
       types ?edit=1 without an owner account gets a sentence and nothing else.

       The server is the actual boundary — every route on ff-levels.js that is
       not the public read now requires an owner, so this could be skipped
       entirely and no level could still be changed. What this adds is honesty:
       the page says why up front instead of opening a tool whose every save
       will be refused.

       Owner, specifically, not merely signed in: an "admin" on this site can
       write elsewhere and cannot touch levels. */
    async function admitEditor() {
        /* Read here as well as through the editor (16 Dec 2026): room-editor.js
           only loads with ?edit now, and ?debug asks this without it. */
        let token = window.RoomEditor ? window.RoomEditor.authToken() : "";
        if (!token) { try { token = localStorage.getItem("mazerats_admin_token") || ""; } catch { token = ""; } }
        if (!token) return { ok: false, why: "signin" };
        try {
            const res = await fetch("/.netlify/functions/auth", {
                method: "POST",
                headers: { "Content-Type": "application/json", "x-admin-token": token },
                body: JSON.stringify({ action: "verify" })
            });
            if (res.status === 401) return { ok: false, why: "expired" };
            if (!res.ok) return { ok: false, why: "error" };
            const who = await res.json();
            if (who.role !== "owner") return { ok: false, why: "role", role: who.role, username: who.username };
            return { ok: true, username: who.username };
        } catch {
            return { ok: false, why: "error" };
        }
    }

    // What a refused visitor sees instead of the editor. The game itself is
    // one link away, because being told "no" and left on a blank page is worse
    // than being told "no" and shown the way to the thing you can use.
    function refuseEditor(verdict) {
        const main = document.querySelector(".ff-page");
        if (!main) return;
        const reason = {
            signin: "You are not signed in.",
            expired: "Your admin session has expired.",
            /* ESCAPED: both come back from the server, but the username is
               whatever the account was created with, and this string goes into
               innerHTML below. A name with a tag in it would otherwise be
               markup on the one screen strangers are shown. */
            role: `Signed in as ${escapeText(verdict.username || "an admin")}${verdict.role ? ` (${escapeText(verdict.role)})` : ""}, which cannot edit levels.`,
            error: "The server couldn't confirm who you are.",
            files: "The editor's files didn't load. Check your connection and reload the page."
        }[verdict.why] || "You cannot open the level editor.";

        main.innerHTML = "";
        const box = document.createElement("section");
        box.className = "ff-refused";
        box.innerHTML =
            "<h1>Level editor</h1>" +
            `<p>${reason} The Fallin' Furni level editor is limited to owner accounts.</p>` +
            /* NO LINK TO THE ADMIN PANEL HERE, deliberately.

               This screen is what ANYONE gets by putting ?edit on the end of
               the game's address — it is the one place a signed-out stranger
               is shown something about signing in, and it used to hand them
               the panel's URL to click. That made the address public to
               exactly the people it is now renamed to be quiet from (see the
               note in netlify.toml).

               An owner does not need the link: they know where the panel is
               and they are one bookmark away from it. Anybody else has no
               use for it. So the way out offered here is back to the game. */
            '<p><a href="/fallinfurni">Play Fallin\' Furni</a></p>';
        main.appendChild(box);
    }

    /* ---- THE EDITOR'S WORKSHOP (25 Oct 2026, the owner's: "completely
       redesign the level editor so it's clean, intuitive, and modern, similar
       to our editor for scout's trail" — tools/ariadne-editor).

       The page becomes an application filling the window, Scout's layout:

           top      the level, its name and order, and the buttons that keep
                    it — Save, Publish, Play — always in reach
           rail     the tools down the left: Room, Decorate, Drop zones,
                    Rules, Walkable, Title screen
           stage    the room, on the dark, as big as fits in whole pixels
           panel    the chosen tool's controls on the right, with what it is
                    for at the top
           status   what just happened, what the room is waiting for, and
                    the tile under the pointer

       Built by MOVING the controls that were already on the page, not by
       drawing new ones: each keeps its id and every listener already on it,
       so nothing the editor does had to be rewired — only where it sits and
       how it looks (css/ff-editor.css). */
    const TOOL_INFO = {
        room: ["Room", "The layout, where the player starts, the floor and the walls."],
        decor: ["Decorate", "Furni that stands in the room from the start. Pick one, then click the room."],
        zones: ["Drop zones", "Where furni falls, and what. Drag on the room to draw a zone."],
        rules: ["Rules", "How long the round lasts and how fast things fall."],
        walk: ["Walkable", "Paint which tiles of a public room can be walked on."],
        splash: ["Title screen", "The furni that falls past the hotel view on the title, and the tips above its buttons."]
    };
    const TOOL_ICONS = {
        room: '<path d="M3 10l9-6 9 6v10H3z"/><path d="M9 20v-6h6v6"/>',
        decor: '<path d="M5 11V7a2 2 0 012-2h10a2 2 0 012 2v4"/><path d="M3 11h18v5H3zM5 16v3M19 16v3"/>',
        zones: '<rect x="4" y="4" width="16" height="16" rx="1" stroke-dasharray="3 2"/><path d="M12 8v8M9 13l3 3 3-3"/>',
        rules: '<circle cx="12" cy="13" r="7"/><path d="M12 9v4l3 2M9 3h6"/>',
        walk: '<path d="M4 20l4-16M20 20l-4-16M6 12h12M5 16h14M7 8h10"/>',
        splash: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M8 9v3M12 7v4M16 10v3"/>'
    };
    const svgIcon = (body, size) => `<svg width="${size || 18}" height="${size || 18}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

    let shell = null;
    function buildEditorShell() {
        if (shell) return;
        const $ = (id) => document.getElementById(id);
        const css = document.createElement("link");
        css.rel = "stylesheet";
        css.href = "css/ff-editor.css?v=3";
        document.head.appendChild(css);

        shell = document.createElement("div");
        shell.className = "fe-app";
        shell.innerHTML = `
            <header class="fe-top">
                <a class="fe-brand" href="/home" title="Back to the site"><b>FF</b><span>Fallin' Furni</span><small>Level editor</small></a>
                <div class="fe-divider"></div>
                <div class="fe-slot" data-slot="level"></div>
                <div class="fe-slot fe-meta" data-slot="meta"></div>
                <span class="fe-spacer"></span>
                <div class="fe-slot" data-slot="view"></div>
                <div class="fe-divider"></div>
                <div class="fe-slot fe-danger" data-slot="danger"></div>
                <div class="fe-slot" data-slot="keep"></div>
                <div class="fe-slot fe-play" data-slot="play"></div>
            </header>
            <nav class="fe-rail" data-slot="rail" aria-label="Tools"></nav>
            <main class="fe-stage"><div class="fe-stage-fit" data-slot="stage"></div></main>
            <aside class="fe-panel">
                <div class="fe-panel-head"><h2 id="fe-tool-name">Room</h2><p id="fe-tool-about"></p></div>
                <div class="fe-panel-body" data-slot="panel"></div>
            </aside>
            <footer class="fe-status">
                <div class="fe-slot" data-slot="status"></div>
                <span class="fe-spacer"></span>
                <span id="fe-tile" class="fe-dim"></span>
                <span id="fe-zoom" class="fe-dim"></span>
            </footer>`;
        const slot = (name) => shell.querySelector(`[data-slot="${name}"]`);
        const put = (name, ...els) => els.forEach(el => { if (el) slot(name).appendChild(el); });

        put("level", $("ff-level-list"));
        // Reorder: every level in a list to drag (see openReorder).
        const reorder = document.createElement("button");
        reorder.type = "button";
        reorder.id = "ff-level-reorder";
        reorder.title = "Reorder the levels";
        reorder.setAttribute("aria-haspopup", "dialog");
        reorder.setAttribute("aria-expanded", "false");
        reorder.innerHTML = svgIcon('<path d="M8 6h12M8 12h12M8 18h12M3 5l1.5-1.5L6 5M3 19l1.5 1.5L6 19M4.5 3.5v17"/>', 15) + "<span>Reorder</span>";
        reorder.addEventListener("click", () => { openReorder().catch(() => {}); });
        put("level", reorder);
        const meta = document.querySelector(".ff-levelmeta");
        put("meta", meta);
        put("view", $("ff-guides-wrap"));
        put("danger", $("ff-level-discard"), $("ff-level-delete"));
        put("keep", $("ff-level-new"), $("ff-save"), $("ff-publish"), $("ff-unpublish"));
        put("play", $("ff-start"), $("ff-stop"));
        put("rail", $("ff-modes"));
        put("stage", document.querySelector(".ff-stage"));
        put("panel", document.querySelector(".ff-modebody"));
        put("status", $("ff-status"), $("ff-signin"), $("ff-hint"));
        // On the page before the relabelling: the lookups below are by id.
        document.body.appendChild(shell);
        document.body.classList.add("fe-on");

        // The tools as icons with their names under them.
        for (const b of document.querySelectorAll("#ff-modes button")) {
            const label = (TOOL_INFO[b.dataset.mode] || [b.textContent])[0];
            b.innerHTML = svgIcon(TOOL_ICONS[b.dataset.mode] || "") + `<span>${label}</span>`;
            b.title = label;
        }
        // Words on the buttons that only had words, and icons where they help.
        // A narrow window shows the icon alone, so each keeps its name on hover.
        const label = (id, html) => {
            const b = $(id);
            if (!b) return;
            if (!b.title) b.title = b.textContent.trim();
            b.innerHTML = html;
        };
        label("ff-start", svgIcon('<path d="M7 4v16l13-8z" fill="currentColor" stroke="none"/>', 14) + "<span>Play</span>");
        label("ff-stop", svgIcon('<rect x="5" y="5" width="14" height="14" rx="2" fill="currentColor" stroke="none"/>', 12) + "<span>Stop</span>");
        label("ff-save", svgIcon('<path d="M5 4h11l3 3v13H5z"/><path d="M8 4v5h7V4M8 20v-6h8v6"/>', 15) + "<span>Save</span>");
        label("ff-level-new", svgIcon('<path d="M12 5v14M5 12h14"/>', 15) + "<span>New</span>");
        label("ff-level-discard", svgIcon('<path d="M9 14L4 9l5-5"/><path d="M4 9h11a5 5 0 010 10h-3"/>', 15) + `<span>${$("ff-level-discard") ? $("ff-level-discard").textContent : "Discard"}</span>`);
        label("ff-level-delete", svgIcon('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>', 15) + "<span>Delete</span>");
        const guides = $("ff-guides-wrap");
        if (guides) guides.lastChild.textContent = " Guides";
        shellTool(Editor.state.mode || "room");

        /* The room as big as the stage holds it in WHOLE pixels — two, three
           times on a big screen — so a piece is easy to aim at. Clicks still
           land on the right tile: the room maps the pointer through its own
           size on the screen (pointerTile). */
        const fit = () => {
            const box = shell.querySelector(".fe-stage");
            const stage = shell.querySelector(".ff-stage");
            if (!box || !stage) return;
            const k = Math.max(1, Math.min(3, Math.floor(Math.min((box.clientWidth - 32) / 720, (box.clientHeight - 32) / 498))));
            stage.style.transform = k > 1 ? `scale(${k})` : "";
            const z = $("fe-zoom");
            if (z) z.textContent = `${k * 100}%`;
        };
        window.addEventListener("resize", fit);
        fit();
        // The tile under the pointer, in the status bar.
        if (canvas) {
            canvas.addEventListener("mousemove", (ev) => {
                const t = pointerTile(ev);
                const out = $("fe-tile");
                if (out) out.textContent = t ? `Tile ${t.x}, ${t.y}` : "";
            });
            canvas.addEventListener("mouseleave", () => { const out = $("fe-tile"); if (out) out.textContent = ""; });
        }
    }

    // The panel's heading follows the tool.
    function shellTool(mode) {
        const info = TOOL_INFO[mode];
        const name = document.getElementById("fe-tool-name");
        const about = document.getElementById("fe-tool-about");
        if (!info || !name) return;
        name.textContent = info[0];
        about.textContent = info[1];
    }

    function initEditor() {
        buildEditorShell();
        document.body.classList.add("is-editing");
        Editor.onChange(syncEditor);
        Furni.onSpriteLoad(() => { dirty = true; });

        document.addEventListener("keydown", (ev) => {
            if (/^(INPUT|TEXTAREA|SELECT)$/.test(ev.target.tagName || "")) return;
            if (ev.key === "r" || ev.key === "R") {
                /* R turns whatever is IN YOUR HAND first, and only then the
                   piece on the floor — which is the order Habbo works in, and
                   the order you want: while placing a row of chairs you are
                   turning the one you are holding, not the last one down. */
                if (Editor.state.brush) { Editor.rotateBrush(); renderEditorPanel(); }
                else if (!Editor.rotateSelected()) status("It will not turn there.", "bad");
                else status("", "");
                ev.preventDefault();
            }
            /* F for the switch, and the same hand-before-floor order as R. */
            if (ev.key === "f" || ev.key === "F") {
                if (Editor.state.brush) { Editor.cycleBrushState(); renderEditorPanel(); dirty = true; }
                else if (Editor.cycleSelectedState()) { renderEditorPanel(); dirty = true; }
                ev.preventDefault();
            }
            if (ev.key === "Delete" || ev.key === "Backspace") { Editor.deleteSelected(); ev.preventDefault(); }
            if (ev.key === "Escape") { Editor.setBrush(null); closePrecise(); renderEditorPanel(); dirty = true; }
        });

        document.getElementById("ff-furni-q").addEventListener("input", renderEditorPanel);
        document.getElementById("ff-drop-q").addEventListener("input", renderEditorPanel);
        document.getElementById("ff-move").addEventListener("click", () => {
            if (!Editor.state.selected) return;
            moving = !moving;
            setHint(Editor.state.mode, moving ? "Click the tile to move it to." : null);
            renderEditorPanel();
        });
        document.getElementById("ff-rotate").addEventListener("click", () => {
            if (!Editor.rotateSelected()) status("It will not turn there.", "bad");
        });
        document.getElementById("ff-delete").addEventListener("click", () => Editor.deleteSelected());

        document.getElementById("ff-brush-state").addEventListener("click", () => {
            Editor.cycleBrushState();
            renderEditorPanel();
            dirty = true;
        });
        document.getElementById("ff-state").addEventListener("click", () => {
            if (Editor.cycleSelectedState()) { renderEditorPanel(); dirty = true; }
        });
        document.getElementById("ff-brush-rotate").addEventListener("click", () => {
            Editor.rotateBrush();
            renderEditorPanel();
        });
        document.getElementById("ff-brush-drop").addEventListener("click", () => {
            Editor.setBrush(null);
            renderEditorPanel();
        });

        // ---- Precise Move
        document.getElementById("ff-precise").addEventListener("click", () => {
            if (precise.open) closePrecise(); else openPrecise();
        });
        document.getElementById("ff-precise-cancel").addEventListener("click", closePrecise);
        document.getElementById("ff-precise-save").addEventListener("click", savePrecise);
        for (const el of document.querySelectorAll("#ff-precise-panel input")) {
            el.addEventListener("input", previewPrecise);
            el.addEventListener("keydown", (ev) => {
                if (ev.key === "Enter") { savePrecise(); ev.preventDefault(); }
                if (ev.key === "Escape") { closePrecise(); ev.preventDefault(); }
            });
        }
        for (const b of document.querySelectorAll("#ff-precise-panel button[data-precise]")) {
            b.addEventListener("click", () => stepPrecise(b.dataset.precise, Number(b.dataset.step)));
        }

        // Modes.
        for (const b of document.querySelectorAll("#ff-modes button")) {
            b.addEventListener("click", () => setMode(b.dataset.mode));
        }

        // Splash: what falls past the title screen.
        document.getElementById("ff-splash-q").addEventListener("input", renderSplash);
        document.getElementById("ff-splash-add").addEventListener("click", () => {
            const max = (Lobby && Lobby.MAX_FURNI) || 10;
            if (!splashPick) return;
            if (splashFurni.includes(splashPick)) { status("That is already on the splash screen.", "bad"); return; }
            if (splashFurni.length >= max) { status(`Ten is the limit.`, "bad"); return; }
            if (!splashDrawable(splashPick)) {
                status("The title screen has no artwork for that one, so it would not appear.", "bad");
                return;
            }
            splashFurni.push(splashPick);
            splashPick = null;
            saveSplash();
        });
        document.getElementById("ff-splash-reset").addEventListener("click", () => {
            splashFurni = Lobby ? Lobby.DEFAULT_FURNI.slice() : [];
            saveSplash();
        });
        loadSplash();

        // Splash: the title screen's tips (see loadTips).
        document.getElementById("ff-tip-text").addEventListener("input", renderTips);
        document.getElementById("ff-tip-save").addEventListener("click", () => {
            const text = document.getElementById("ff-tip-text").value.replace(/\s+/g, " ").trim();
            const who = document.getElementById("ff-tip-who").value || "all";
            if (!text || !tipsList) return;
            const next = tipsList.slice();
            if (tipEditing >= 0) next[tipEditing] = { text, who };
            else {
                if (next.length >= TIP_MAX) { status(`${TIP_MAX} tips is the limit.`, "bad"); return; }
                next.push({ text, who });
            }
            saveTips(next, () => { tipEditing = -1; document.getElementById("ff-tip-text").value = ""; document.getElementById("ff-tip-who").value = "all"; });
        });
        document.getElementById("ff-tip-cancel").addEventListener("click", () => {
            tipForm(-1);
        });
        document.getElementById("ff-tips-reset").addEventListener("click", () => {
            if (!confirm("Put back the game's own tips? Your list will be lost.")) return;
            saveTips(null, () => { tipEditing = -1; });
        });
        loadTips();

        // Zones: the area is its own thing, its contents are another.
        document.getElementById("ff-zone-add").addEventListener("click", () => {
            Editor.addZone();
            status("Zone added. Drag on the room to shape it.", "good");
        });
        document.getElementById("ff-zone-delete").addEventListener("click", () => {
            const z = Editor.zone();
            if (z) Editor.removeZone(z.id);
        });
        document.getElementById("ff-zone-name").addEventListener("input", (ev) => {
            const z = Editor.zone();
            if (z) Editor.renameZone(z.id, ev.target.value);
        });
        document.getElementById("ff-item-add").addEventListener("click", () => {
            const z = Editor.zone();
            if (!z) { status("Select a zone first.", "bad"); return; }
            const cls = dropBrush;
            if (!cls) { status("Choose a furni to drop first.", "bad"); return; }
            /* Two different faults, and saying "no artwork" for both of them
               sent me looking at the pictures for a piece whose pictures were
               fine. Name the one that actually applies. */
            if (!Editor.playable(cls)) {
                status(Editor.spriteUrl(cls, 0, 0)
                    ? "Nothing records that furni's size, so the room cannot place it."
                    : `No game art for ${cls}. A round would leave it out.`, "bad");
                return;
            }
            Editor.addItem(cls,
                document.getElementById("ff-item-role").value,
                Number(document.getElementById("ff-item-count").value) || 1);
            status("Added to the zone.", "good");
        });

        /* The stored level keeps milliseconds; the panel shows seconds. `scale`
           is what one shown unit is worth in stored units, so the conversion
           lives in one place instead of at four call sites. */
        for (const [id, key, scale] of RULE_FIELDS) {
            document.getElementById(id).addEventListener("change", (ev) => {
                const shown = Number(ev.target.value);
                if (!Number.isFinite(shown)) return;
                Editor.state.level.rules[key] = Math.round(shown * scale);
                Editor.save();
                renderEditorPanel();
            });
        }
        document.getElementById("ff-level-name").addEventListener("change", (ev) => {
            Editor.state.level.name = ev.target.value.trim();
            Editor.save();
        });
        document.getElementById("ff-level-order").addEventListener("change", (ev) => {
            Editor.state.level.order = Number(ev.target.value) || 0;
            Editor.save();
        });

        /* Save and Publish both go to the SERVER — the local copy is only a
           crash net, kept alongside. An earlier build had Save write to this
           browser and Publish write to the server, which meant the obvious
           button was the one that did not actually keep your work anywhere
           anybody else could see. Save now means saved; Publish means saved
           and in the run. */
        /* `publish`: true publishes, false unpublishes, and undefined - plain
           Save - leaves the level exactly as published as it already was. See
           RoomEditor.saveServer for why that third case had to exist. The
           status line names which of the three happened, and for a plain Save
           whether the level is live, because "Saved" alone never said whether
           players could now see the change. */
        async function toServer(publish) {
            try {
                status(publish === true ? "Publishing…"
                    : publish === false ? "Unpublishing…" : "Saving…", "busy");
                const saved = await Editor.saveServer(publish);
                const live = saved.published === true;
                sayWithArt(publish === true ? `Published “${saved.name}”. It is in the run.`
                    : publish === false ? `Unpublished “${saved.name}”. Players no longer get it.`
                        : `Saved “${saved.name}”: ${live ? "published, so players get this version." : "still a draft."}`);
                syncPublishButtons();
                await refreshLevelList();
                document.getElementById("ff-level-list").value = saved.id;
            } catch (e) {
                Editor.save();      // keep it locally even when the server said no
                if (e && e.changed) { await changedOnServer(publish); return; }
                /* "Unauthorized" on its own tells a builder nothing they can
                   act on. The one cause worth naming is the common one: the
                   admin session has lapsed, and signing in again fixes it. */
                /* A request that never got an answer throws the browser's own
                   "Failed to fetch", which read as "Failed to fetch Your work
                   is safe…" (18 Nov 2026): said as the server not answering. */
                const why = /unauthor/i.test(e.message || "")
                    ? "Not signed in as admin. Sign in on the admin page, then Save again."
                    : offlineSay(e, "Couldn't reach the server.");
                status(`${why} Your work is safe in this browser meanwhile.`, "bad");
            }
        }
        /* A SAVE REFUSED BECAUSE THE SERVER'S COPY MOVED ON (30 Sept 2026).

           The only way out used to be "load it again", which replaces the
           draft - and every draft opened before the 30 Sept retune hits
           this. So first the draft is put somewhere safe (the clipboard, and
           the console whatever the clipboard says), and then the builder is
           offered the merge: the server's newer rules and version with this
           draft's room edits on top (RoomEditor.mergeOntoServer). Cancel
           writes nothing and keeps the draft in this browser as it was. */
        async function changedOnServer(publish) {
            const L = Editor.state.level;
            const text = Editor.draftJson();
            console.log(`Fallin' Furni: draft of “${L.name || L.id}” as it stood when the save was refused:\n` + text);
            let copied = false;
            try { await navigator.clipboard.writeText(text); copied = true; } catch { /* the console has it */ }
            const kept = copied ? "A copy of this draft is on your clipboard and in the console."
                : "A copy of this draft is in the console.";
            const ok = window.confirm(
                `“${L.name || L.id}” has been changed on the server since this draft was opened. ${kept}\n\n` +
                "OK: keep the server's newer rules, put this draft's room on top of them " +
                "(name, layout, floor, walls, start, decor and drop zones), then save.\n" +
                "Cancel: save nothing and keep the draft here as it is.");
            if (!ok) {
                status(`Not saved: the server's copy is newer. ${kept}`, "bad");
                return;
            }
            try {
                status("Merging onto the server's copy…", "busy");
                const saved = await Editor.mergeOntoServer(publish);
                syncEditor();
                status(`Saved “${saved.name}”: this draft's room on the server's newer rules` +
                    `${saved.published === true ? ", published." : ", still a draft."}`, "good");
                syncPublishButtons();
                await refreshLevelList();
                document.getElementById("ff-level-list").value = saved.id;
            } catch (e) {
                Editor.save();
                status(`${offlineSay(e, "Couldn't merge with the server's copy.")} ${kept}`, "bad");
            }
        }
        document.getElementById("ff-save").addEventListener("click", () => toServer());
        document.getElementById("ff-publish").addEventListener("click", () => toServer(true));
        /* UNPUBLISH asks first. It is the one button in this bar that changes
           what players get without changing the level, and a level taken out
           mid-meet is a run that is suddenly a level shorter. */
        const unpub = document.getElementById("ff-unpublish");
        if (unpub) unpub.addEventListener("click", () => {
            const L = Editor.state.level;
            if (!L || !L.published) return;
            if (!window.confirm(`Take “${L.name || "this level"}” out of the run? It stays saved as a draft.`)) return;
            toServer(false);
        });

        document.getElementById("ff-level-new").addEventListener("click", () => {
            Editor.setLevel({ name: "New level", order: (Editor.state.level.order || 0) + 1 });
            setMode("room");
            status("New level. Name it, then Save.", "good");
        });

        // Choosing from the list IS loading it; a separate Load button was a
        // step that did nothing but sit between you and the level.
        document.getElementById("ff-level-list").addEventListener("change", async (ev) => {
            const id = ev.target.value;
            if (!id) return;
            // The unsaved draft's line goes with the draft.
            for (const o of [...ev.target.options]) if (!o.value) o.remove();
            try { await Editor.loadServer(id); sayWithArt("Loaded."); }
            catch (e) { status(offlineSay(e, "Couldn't load it: the server didn't answer."), "bad"); }
        });

        /* SCRAP THE WORK, not the level.

           What that means depends on whether this level exists on the server.
           A level that has been saved goes back to its saved state — the
           edits since are what you are throwing away. One that has never been
           saved has no state to go back to, so it goes entirely.

           Both clear the localStorage draft as well, or the scrapped work
           comes straight back on the next reload. */
        document.getElementById("ff-level-discard").addEventListener("click", async () => {
            const L = Editor.state.level;
            const saved = Boolean(L.id);
            const what = saved
                ? `Throw away unsaved changes to “${L.name || "this level"}” and go back to the saved version?`
                : `Scrap “${L.name || "this level"}”? It has never been saved, so it will be gone.`;
            if (!confirm(what)) return;

            Editor.discardDraft();
            if (!saved) {
                Editor.setLevel({ name: "New level" });
                setMode("room");
                status("Scrapped. Starting fresh.", "good");
                return;
            }
            try {
                await Editor.loadServer(L.id);
                sayWithArt("Back to the last saved version.");
            } catch (e) {
                status(offlineSay(e, "Couldn't reload the saved version."), "bad");
            }
        });

        document.getElementById("ff-level-delete").addEventListener("click", async () => {
            const L = Editor.state.level;
            if (!L.id) {
                status("This level was never saved. Use Discard changes to scrap it.", "bad");
                return;
            }
            if (!confirm(`Delete “${L.name || L.id}” from the site for good? This cannot be undone.`)) return;
            try {
                await Editor.deleteServer(L.id);
                Editor.discardDraft();
                Editor.setLevel({ name: "New level" });
                setMode("room");
                await refreshLevelList();
                status("Level deleted.", "good");
            } catch (e) { status(offlineSay(e, "Couldn't delete: the server didn't answer."), "bad"); }
        });
        document.getElementById("ff-export").addEventListener("click", async () => {
            try {
                await navigator.clipboard.writeText(JSON.stringify(Editor.save(), null, 2));
                status("Level JSON copied.", "good");
            } catch { status("Couldn't reach the clipboard.", "bad"); }
        });

        status("Loading the furni catalogue…", "busy");
        Editor.load().then((counts) => {
            Editor.restore();
            syncEditor();
            setMode("room");
            // The furni the picker offers: since 26 Oct 2026 the client's art alone, not the catalogue's count.
            sayWithArt(`Editor ready: ${counts.placeable} furni with artwork.`);
            refreshLevelList();
        }).catch(() => status("Couldn't load the furni catalogue.", "bad"));
    }

    /* ---- dragging out a zone

       Only in zone mode, and no modifier key: dragging across the room IS how
       you draw a drop zone, which is what somebody would try first. It used to
       need alt held down, which nobody would guess and nothing said.

       Releasing shapes the SELECTED zone if there is one, and makes a new one
       if there is not — so redrawing a rectangle and drawing your first are
       the same gesture. */
    let dragFrom = null, dragArea = null;

    function beginDrag(t) { dragFrom = t; dragArea = { x: t.x, y: t.y, w: 1, h: 1 }; }

    function extendDrag(t) {
        if (!dragFrom) return;
        dragArea = {
            x: Math.min(dragFrom.x, t.x), y: Math.min(dragFrom.y, t.y),
            w: Math.abs(t.x - dragFrom.x) + 1, h: Math.abs(t.y - dragFrom.y) + 1
        };
        dirty = true;
    }

    function endDrag() {
        if (!dragFrom || !dragArea) { dragFrom = null; dragArea = null; return; }
        // A click, not a drag: leave it to the click handler.
        if (dragArea.w === 1 && dragArea.h === 1) { dragFrom = null; dragArea = null; return; }
        const z = Editor && Editor.zone();
        if (z) { Editor.setZoneArea(z.id, dragArea); status("Zone reshaped.", "good"); }
        else if (Editor) { Editor.addZone(dragArea); status("Zone drawn. Now add what falls into it.", "good"); }
        dragFrom = null; dragArea = null;
        dirty = true;
    }

    // ---- pickers, persistence, lookup

    function patternsFor(kind) { return (window.RoomPatterns && window.RoomPatterns[kind]) || []; }

    function buildPicker(kind, selectId, swatchId, patternKey, colourKey) {
        const select = document.getElementById(selectId);
        const swatches = document.getElementById(swatchId);
        const groups = patternsFor(kind);
        if (!select || !groups.length) return;

        select.innerHTML = "";
        for (const g of groups) {
            const o = document.createElement("option");
            o.value = g.id;
            o.textContent = g.id.replace(/_/g, " ").replace(/\b\w/g, c => c.toUpperCase());
            select.appendChild(o);
        }

        function renderSwatches() {
            const g = groups.find(x => x.id === state[patternKey]) || groups[0];
            if (!g.colours.some(c => c.id === state[colourKey])) {
                state[colourKey] = g.colours[0] && g.colours[0].id;
            }
            swatches.innerHTML = "";
            for (const c of g.colours) {
                const b = document.createElement("button");
                b.type = "button";
                b.className = "ff-swatch" + (c.id === state[colourKey] ? " is-on" : "");
                b.style.background = c.rgb;
                b.title = c.rgb;
                b.setAttribute("aria-label", g.id + " " + c.rgb);
                b.addEventListener("click", () => {
                    state[colourKey] = c.id;
                    dirty = true; persist(); renderSwatches();
                });
                swatches.appendChild(b);
            }
        }

        select.value = state[patternKey];
        select.addEventListener("change", () => {
            state[patternKey] = select.value;
            state[colourKey] = null;
            dirty = true; persist(); renderSwatches();
        });
        renderSwatches();
        return renderSwatches;
    }

    let refreshFloorSwatches = null, refreshWallSwatches = null;
    function syncPickers() {
        /* The builder's panel only (scan 18 Nov evening): a player's page
           has the same pickers, hidden, and they were rebuilt at every level -
           listeners 373 to 1043 over eight rounds - for nobody to see. */
        if (!Editor) return;
        const f = document.getElementById("ff-floor-pattern");
        const w = document.getElementById("ff-wall-pattern");
        const l = document.getElementById("ff-layout");
        if (f) f.value = state.floorPattern;
        if (w) w.value = state.wallPattern;
        if (l) l.value = state.model;
        const note = document.getElementById("ff-layout-note");
        if (note && window.RoomLayouts) {
            const m = window.RoomLayouts.get(state.model);
            const shaped = m.mask.some(r => r.includes("x"));
            note.textContent = m.painted
                ? `${m.cols}×${m.rows}, ${m.tiles} walkable tiles. A public room: its floor and walls are painted, so there is nothing to pick.`
                : `${m.cols}×${m.rows}, ${m.tiles} tiles` +
                  (shaped ? ", not a rectangle, so some of the grid is outside the room." : "");

            /* A PAINTED ROOM HAS NOTHING TO CHOOSE. The Library's floor and
               walls are one bitmap somebody drew in 2005; offering a wallpaper
               picker beside it promises something the renderer will ignore.
               The layout and the start tile stay: both are still the level's. */
            const room = document.querySelector('.ff-mode[data-mode="room"]');
            const keep = new Set(["Layout", "Start tile"]);
            if (room) {
                room.querySelectorAll("h3, .ff-select, .ff-swatches").forEach(el => {
                    if (el.id === "ff-layout" || keep.has(el.textContent)) return;
                    el.hidden = !!m.painted;
                });
            }
            // Painting the grid only means anything where it was guessed.
            const walkBtn = document.getElementById("ff-mode-walk");
            if (walkBtn) walkBtn.hidden = !m.painted;
            if (!m.painted && Editor && Editor.state.mode === "walk") setMode("room");
        }
        renderWalkPanel();
        const at = document.getElementById("ff-start-at");
        if (at && Editor && Editor.state.level) {
            const s = Editor.state.level.start;
            at.textContent = pickingStart
                ? "Click a tile in the room…"
                : `${s.x}, ${s.y}`;
        }
        const pick = document.getElementById("ff-start-pick");
        if (pick) pick.textContent = pickingStart ? "Cancel" : "Pick on the room";
        const dirSel = document.getElementById("ff-start-dir");
        if (dirSel && Editor && Editor.state.level) {
            dirSel.value = String(((Number(Editor.state.level.startDir) || 0) % 8 + 8) % 8);
        }

        // The Rules tab's soundtrack and coffee.
        const L = Editor && Editor.state.level;
        const musicSel = document.getElementById("ff-music");
        if (musicSel && L) {
            const tracks = window.FFAudio && FFAudio.tracks ? FFAudio.tracks() : [];
            if (!musicSel.options.length) {
                musicSel.add(new Option("Automatic", ""));
                for (const t of tracks) musicSel.add(new Option(t.name, t.id));
            }
            // "Automatic" says which tune that is for this level.
            const auto = tracks.find(t => t.id === autoTrackFor(L));
            musicSel.options[0].text = auto ? `${auto.name} (automatic)` : "Automatic";
            musicSel.value = L.music || "";
        }
        syncPowerPanel(L);
    }

    /* THE POWER-UPS PANEL, on the Rules tab: a block per kind — when it
       drops, which machine (brain freeze takes any ice cream machine), which
       way it faces, and its tile. Built the first time, kept in step after. */
    function buildPowerPanel() {
        const host = document.getElementById("ff-powerups");
        if (!host || host.childElementCount) return host;
        const nth = (n) => n + ([, "st", "nd", "rd"][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] || "th");
        for (const [kind, def] of Object.entries(POWERS())) {
            const box = document.createElement("div");
            box.className = "ff-power";
            box.dataset.kind = kind;
            const h = document.createElement("h4");
            h.innerHTML = `<img src="${def.icon || `assets/avatar/handitem-${kind}.png`}" alt=""> ${def.name}`;
            const what = document.createElement("p");
            what.className = "ff-hint";
            what.textContent = `${def.furniName}: ${def.does}.`;
            const after = document.createElement("select");
            after.className = "ff-select";
            after.dataset.role = "after";
            after.setAttribute("aria-label", `When the ${def.furniName} drops`);
            after.add(new Option(`No ${def.name.toLowerCase()}`, ""));
            after.add(new Option("As the round starts", "0"));
            for (let n = 1; n <= 12; n++) after.add(new Option(`After the ${nth(n)} seat lands`, String(n)));
            after.addEventListener("change", () => setPowerAfter(kind, after.value));
            box.append(h, what, after);
            if (def.anyOf) {
                const cls = document.createElement("select");
                cls.className = "ff-select";
                cls.dataset.role = "cls";
                cls.setAttribute("aria-label", `Which ${def.furniName}`);
                fillMachines(cls, def);
                cls.addEventListener("change", () => setPowerClass(kind, cls.value));
                box.append(cls);
            }
            const facing = document.createElement("select");
            facing.className = "ff-select";
            facing.dataset.role = "facing";
            facing.setAttribute("aria-label", "Which way it faces");
            facing.add(new Option("Facing front right", "2"));
            facing.add(new Option("Facing front left", "4"));
            facing.addEventListener("change", () => setPowerFacing(kind, facing.value));
            const at = document.createElement("p");
            at.className = "ff-sel";
            at.dataset.role = "at";
            const row = document.createElement("div");
            row.className = "ff-btn-row";
            const pick = document.createElement("button");
            pick.type = "button";
            pick.dataset.role = "pick";
            pick.addEventListener("click", () => {
                pickingPower = pickingPower === kind ? null : kind;
                if (pickingPower) {
                    moving = false;
                    pickingStart = false;
                    status(`Click the tile the ${def.furniName} should drop on.`, "busy");
                }
                syncPickers();
                dirty = true;
            });
            row.append(pick);
            box.append(facing, at, row);
            host.append(box);
        }
        return host;
    }

    /* Every machine the catalogue names that a power-up may be — brain
       freeze's, every colour of ice cream machine. Filled again if the
       catalogue had not arrived the first time. */
    function fillMachines(sel, def) {
        const rows = (Editor && Editor.search ? Editor.search("Ice Cream Machine", 400) : [])
            .filter(r => def.anyOf.test(r.className) && r.name);
        if (!rows.length && sel.options.length) return;
        sel.innerHTML = "";
        // One of each name: the catalogue has a few colours twice over.
        const seen = new Set();
        for (const r of rows) {
            if (seen.has(r.className) || seen.has(r.name)) continue;
            seen.add(r.className); seen.add(r.name);
            sel.add(new Option(r.name, r.className));
        }
        if (!sel.options.length) sel.add(new Option(def.furniName, def.classes[0]));
    }

    function syncPowerPanel(L) {
        const host = buildPowerPanel();
        if (!host || !L) return;
        for (const sel of host.querySelectorAll('[data-role="cls"]')) {
            if (sel.options.length < 2) fillMachines(sel, POWERS()[sel.closest(".ff-power").dataset.kind] || {});
        }
        const blocked = Furni.blockedTiles(state.furni);
        for (const box of host.querySelectorAll(".ff-power")) {
            const kind = box.dataset.kind;
            const def = POWERS()[kind] || {};
            const p = powerOf(L, kind);
            const q = (role) => box.querySelector(`[data-role="${role}"]`);
            q("after").value = p ? String(p.after) : "";
            if (q("cls")) { q("cls").value = p ? p.cls : (def.classes || [""])[0]; q("cls").disabled = !p; }
            q("facing").value = p ? String(p.facing || 2) : "2";
            q("facing").disabled = !p;
            let say = `No ${(def.name || "").toLowerCase()} on this level.`, warn = false;
            if (pickingPower === kind) say = "Click a tile in the room…";
            else if (p) {
                /* The tile in front (green on the room) is where the player
                   is walked to, and nothing falls there. It has to be floor
                   with nothing standing on it to be any use. */
                const f = frontOf(p);
                const usable = Iso.has(f.x, f.y) && !blocked.has(Iso.key(f.x, f.y));
                /* ANOTHER POWER-UP IN THE WAY (14 Nov 2026, the scan's M2):
                   Level 48's potion faced the ice cream machine, so its
                   "front" was the machine's own tile. Only decor was asked
                   about; the other power-ups are now too - their tiles, and
                   the tiles in front of them. */
                const clash = (L.powerups || []).find(o => o !== p &&
                    ((o.x === f.x && o.y === f.y) || (frontOf(o).x === f.x && frontOf(o).y === f.y) ||
                     (frontOf(o).x === p.x && frontOf(o).y === p.y)));
                const clashName = clash ? ((POWERS()[clash.kind] || {}).name || "another power-up").toLowerCase() : "";
                say = `On ${p.x}, ${p.y}` + (!usable
                    ? `: the tile in front (${f.x}, ${f.y}) is not free floor, so players will use whichever side is nearest. Pick another tile.`
                    : clash
                        ? `: it is in the way of the ${clashName} (its tile or the tile in front of it). Pick another tile, or turn one of them.`
                        : `: players stand on ${f.x}, ${f.y} (green), kept clear of falling furni.`);
                warn = !usable || Boolean(clash);
            }
            q("at").textContent = say;
            q("at").classList.toggle("is-warn", warn);
            q("pick").textContent = pickingPower === kind ? "Cancel" : "Pick on the room";
            q("pick").disabled = !p;
        }
    }

    function renderWalkPanel() {
        const layout = Iso.layout;
        const count = document.getElementById("ff-walk-count");
        if (count) {
            count.textContent = (layout && layout.painted)
                ? `${layout.tiles} walkable of ${layout.cols * layout.rows}`
                : "";
        }
        const add = document.getElementById("ff-walk-add");
        if (add) add.textContent = walkPaint ? "Painting: ON" : "Painting: OFF";
        if (refreshFloorSwatches) refreshFloorSwatches();
        if (refreshWallSwatches) refreshWallSwatches();
    }

    /* CHANGING THE SHAPE MOVES EVERYTHING THAT WAS IN IT.

       A level's decor, its drop zones and its start tile were all placed
       against the old room, and the new one can be smaller or have a hole
       where they stood. `Levels.normalise` already clamps every one of those
       to the level's own model — so the honest way to change layout is to set
       it and put the level back through normalise, rather than to move the
       walls and leave the contents where they were.

       It is LOSSY on purpose, and says so. Going from the 8x13 room to the 5x7
       one cannot keep a chair at (7,12); there is nowhere for it to be. The
       count is reported rather than the change refused, because a builder
       trying layouts on for size wants to see them, and undo is one more
       change of the same picker. */
    function setLayoutFromPicker(id) {
        if (!Editor || !Editor.state.level) { state.model = id; applyLayout(id); dirty = true; return; }
        const before = Editor.state.level;
        const decorBefore = (before.decor || []).length;
        const next = Levels.normalise({ ...before, model: id });
        const lost = decorBefore - (next.decor || []).length;
        Editor.setLevel(next);
        Editor.save();
        syncEditor();
        status(lost
            ? `Layout: ${Levels && window.RoomLayouts ? window.RoomLayouts.get(id).name : id}. ${lost} piece${lost === 1 ? "" : "s"} of decor had nowhere to go and ${lost === 1 ? "was" : "were"} dropped.`
            : `Layout: ${window.RoomLayouts ? window.RoomLayouts.get(id).name : id}.`,
            lost ? "bad" : "good");
    }

    /* The room belongs to the LEVEL when there is one, so a picker change goes
       into the level rather than into a separate store. Without an editor it
       is just this browser's preference. */
    function persist() {
        if (Editor && Editor.state.level) { Editor.setRoom(state); Editor.save(); return; }
        try {
            localStorage.setItem(STORE_KEY, JSON.stringify({
                floorPattern: state.floorPattern, floorColour: state.floorColour,
                wallPattern: state.wallPattern, wallColour: state.wallColour,
                name: state.name,
                /* And the look that name was last seen in (4 Nov 2026), so a
                   returning player wears their own habbo from the first frame
                   and through a lookup that fails: Habbo Origins does go
                   offline for its maintenance breaks. */
                figure: state.name ? state.figure : null,
                hotel: state.hotel,
                /* And the hotel that name was FOUND on (30 Sept 2026): the
                   picker can move on and its lookup fail, and the name kept
                   is still the old hotel's - without this a reload filed
                   its runs under the picker's. */
                nameHotel: state.nameHotel
            }));
        } catch { /* a blocked localStorage is not a reason to stop */ }
    }

    function restore() {
        try {
            const v = JSON.parse(localStorage.getItem(STORE_KEY) || "null");
            if (!v) return;
            for (const k of ["floorPattern", "floorColour", "wallPattern", "wallColour", "name"]) {
                if (v[k] !== undefined && v[k] !== null) state[k] = v[k];
            }
            // It goes into an address: nothing but the shape a figure has.
            if (state.name && typeof v.figure === "string" && /^[a-z0-9.-]{1,255}$/i.test(v.figure)) state.figure = v.figure;
            // An entry from before the picker has no hotel: it was COM.
            state.hotel = hotelCode(v.hotel);
            state.nameHotel = v.nameHotel ? hotelCode(v.nameHotel) : state.hotel;
        } catch { /* ignore a corrupt entry */ }
    }

    /* A player's status line lives on the TITLE SCREEN, which is hidden the
       moment a round starts — so everything said during play ("Round 2 of 2",
       "On the board", "Run over") was being written into a display:none
       element. While the title is down, it goes to the play bar instead, which
       is the only line a player can still see.

       Both are written rather than one or the other: the title's copy is what
       greets them when the round ends and it comes back up. */
    /* `kind`: good, busy, bad — or "error", for the few things that stop a
       PLAYER from playing (the name lookup down, levels or furni that would
       not load, a round that would not start). Only those reach the player's
       line under the name box (25 Oct 2026, the owner's: red/green text there
       "carries little to no context"): "Round started.", "Playing as …", the
       run's board result — said elsewhere already, or nothing to act on —
       clear it instead. The builder's bar shows everything. */
    /* The builder's "loaded" or "saved", and after it what a round would
       leave out of this level for want of the client's art (26 Oct 2026,
       RoomEditor.missingArt and leaveOutNoArt). */
    function sayWithArt(text) {
        const missing = Editor && Editor.missingArt ? Editor.missingArt() : [];
        if (!missing.length) { status(text, "good"); return; }
        /* (4 Dec 2026, the owner's, from the bug scan): since 20 Nov a decor
           piece with a near twin (DECOR_TWIN, below) is drawn as the twin in
           a round, not left out, but this still said "left out". Said
           apart now, so the line matches what a player sees. */
        const twinned = missing.filter(c => DECOR_TWIN[c] && Furni.librarySprite(DECOR_TWIN[c], 0, 0));
        const gone = missing.filter(c => !twinned.includes(c));
        const parts = [];
        if (twinned.length) parts.push(`${twinned.map(c => `${c} is drawn as ${DECOR_TWIN[c]}`).join(", ")} in a round`);
        if (gone.length) parts.push(`${gone.join(", ")} ${gone.length > 1 ? "are" : "is"} left out of the round`);
        status(`${text} No game art: ${parts.join("; ")}. Replace ${missing.length > 1 ? "them" : "it"} to keep the room as built.`, "bad");
    }

    function status(text, kind) {
        if (statusEl) {
            const show = Editor || kind === "error" || kind === "note";
            const cls = kind === "error" ? "bad" : kind;
            // Under anything else, a player still needs telling they won't be seen.
            const art = !show && figureArtDown;
            statusEl.textContent = art ? FIGURE_ART_LINE : show ? (text || "") : "";
            statusEl.className = "ff-status" + (art ? " is-bad" : show && cls ? " is-" + cls : "");
        }
        if (Editor) return;
        const title = document.getElementById("ff-title");
        const hint = document.getElementById("ff-hint");
        if (!hint || !title) return;
        if (title.dataset.state === "playing") {
            hint.textContent = text || "";
            hint.className = "ff-inline-hint" + (kind ? " is-" + kind : "");
        } else {
            hint.textContent = "Click a tile to walk there.";
            hint.className = "ff-inline-hint";
        }
    }

    /* SAID TO THE PLAYER, over the room, while a round is on.

       status() above writes to #ff-hint during play - and #ff-hint lives in
       the builder's bar, which is display:none for a player. So the handful of
       things a player genuinely needed told mid-run ("A life gone - 2 left",
       "The room did not finish loading - playing anyway") were being written
       somewhere nobody could see them.

       This is their line: a small box in the room's bottom edge, in the HUD's
       own dress, that says one thing and then goes. It is a live region, so a
       screen reader hears it as well. It goes through status() too, so the
       builder - who has no use for it, and never sees it - keeps exactly the
       status line it always had.

       Kept deliberately to the in-round messages. "Round 3 of 10" is already
       on the readout, and the run's verdict ("Not your best", "On the board")
       is said on the run-end panel's own board line, which this would only
       sit on top of. */
    const SAY_MS = 4500;
    let sayTimer = 0;

    function tell(text, kind) {
        status(text, kind);
        if (Editor) return;
        const el = document.getElementById("ff-say");
        if (!el) return;
        clearTimeout(sayTimer);
        /* Emptied rather than `hidden` when there is nothing to say - the
           stylesheet makes an empty one invisible. A live region that is
           display:none at the moment its text arrives is not in the
           accessibility tree yet, and is not read out. */
        el.textContent = text || "";
        el.className = "ff-say" + (kind ? " is-" + kind : "");
        if (text) sayTimer = setTimeout(hideSay, SAY_MS);
    }

    function hideSay() {
        clearTimeout(sayTimer);
        const el = document.getElementById("ff-say");
        if (el) el.textContent = "";
    }

    /* WHICH LOOKUP IS THE CURRENT ONE. Two of them can be in the air at once
       and the answers do not have to come back in the order they were asked.

       The page opens one on load, unawaited, for the name it remembered from
       last time — and the box is pre-filled with that same name, so typing
       over it and pressing Play starts a SECOND lookup while the first is
       still out. Whichever HTTP response landed last won, and the figure that
       got drawn was whoever that happened to be: type your own name into a
       browser that remembers somebody else, and you play the round wearing
       their avatar, with the status line cheerfully naming them.

       Nothing about the request was wrong — room-figure.js keys its cache on
       the name and returns the right person every time. It is purely that
       nothing here said which answer was still wanted.

       So each call takes a ticket and a late one is dropped on the floor. */
    let lookupSeq = 0;

    /* WHAT THE LOOKUP FOUND, for Play to act on (30 Sept 2026): "found",
       "missing" (Habbo says there is nobody by that name), "failed" (we could
       not ask), or "stale" (a newer lookup has taken over). A mistyped name
       used to go straight on into the round as the default avatar, and the
       "No Origins habbo by that name" line was hidden with the title before
       anyone could read it. */
    /* ONE LOOKUP PER NAME AND HOTEL (30 Sept 2026). Play used to ask Habbo
       again even for the name the page had just found - and the page asks
       for the remembered name on load, so the commonest Play of all (the
       name already in the box, untouched) sat on "Looking up…" for a second
       answer it already had. `lastFound` is the hotel and name of the habbo
       being worn, set only by a lookup Habbo answered and cleared by
       anything that takes them off; `pendingLookup` is the one in the air,
       so asking for the same pair while it is out shares its answer rather
       than sending a second request. */
    let lastFound = null;
    let pendingLookup = null;
    const lookupKey = (name, hotel) => hotelCode(hotel) + ":" + String(name || "").trim().toLowerCase();

    /* The same look again, which for a returning player is the usual answer
       (see persist), keeps the pictures it already has. */
    function wear(figure, who, hotel) {
        const changed = figure !== state.figure;
        state.figure = figure;
        state.name = who;
        state.nameHotel = hotelCode(hotel);
        if (changed) {
            sprites.clear();
            preload(figure);
        }
        dirty = true;
    }

    /* THE ONE WAY TO SAY A LOOKUP FAILED (4 Nov 2026), on the title and over
       the room alike. Says what the player will be: their own remembered look,
       the stand-in they chose, or that they have a choice to make. */
    function lookupFailedLine() {
        // A choice to make comes first: Play waits on it.
        if (state.figure === DEFAULT_FIGURE) return "Habbo is having a break, so we can't find your look. Pick a stand-in:";
        // Habbo's pictures gone as well: that is the part they will see.
        if (figureArtDown) return FIGURE_ART_LINE;
        if (isStandIn(state.figure)) return "Habbo is having a break, so you're wearing a stand-in.";
        return "Habbo is having a break, so you're wearing your look from last time.";
    }

    /* THE ROW OF STAND-INS on the title, for a lookup that failed with no look
       of the player's own to fall back on. Built the first time it is needed,
       so nobody pays for the six small sheets until then. Pictures from our
       own copies, so the row works with Habbo's imaging service down too. */
    let standInRow = null;

    function syncStandInRow(show) {
        const box = document.getElementById("ff-standins");
        if (!box) return;
        box.hidden = !show;
        if (!show) return;
        if (!standInRow) {
            standInRow = STAND_INS.map(s => {
                const b = document.createElement("button");
                b.type = "button";
                b.className = "ff-standin";
                b.title = s.label;
                b.setAttribute("aria-label", "Stand-in: " + s.label);
                const pic = document.createElement("span");
                pic.className = "ff-standin-pic";
                pic.style.backgroundImage = `url("${standInUrl(s.id, "s")}")`;
                b.appendChild(pic);
                b.addEventListener("click", () => chooseStandIn(s));
                box.appendChild(b);
                return { b, s };
            });
        }
        for (const { b, s } of standInRow) {
            b.setAttribute("aria-pressed", s.figure === state.figure ? "true" : "false");
        }
    }

    /* A stand-in goes on as any look does. The name stays what it was: nobody
       has confirmed the one in the box, so a player with no remembered name
       plays as a guest, as they would for any lookup that failed. The next
       lookup Habbo answers puts their own look back. */
    function chooseStandIn(s) {
        wear(s.figure, state.name, state.nameHotel);
        persist();
        syncStandInRow(true);
        status(lookupFailedLine(), "note");
    }

    /* AN EMPTY BOX IS NOBODY (30 Sept 2026). The box starts filled with the
       remembered name and the page is already wearing that habbo, so
       clearing the box and pressing Play went on playing - and logging the
       run - as the name just deleted. Any lookup still out is dropped too,
       or its answer would dress the player again after the fact. */
    function wearNobody() {
        ++lookupSeq;
        pendingLookup = null;
        lastFound = null;
        syncStandInRow(false);
        if (state.name || state.figure !== DEFAULT_FIGURE) {
            wear(DEFAULT_FIGURE, "", state.hotel);
            persist();
        }
    }

    function lookup(name, hotel) {
        const clean = String(name || "").trim();
        if (!clean) return Promise.resolve("stale");
        const key = lookupKey(clean, hotel);
        if (pendingLookup && pendingLookup.key === key) return pendingLookup.promise;
        const promise = askHabbo(clean, hotelCode(hotel), key);
        pendingLookup = { key, promise };
        const done = () => { if (pendingLookup && pendingLookup.promise === promise) pendingLookup = null; };
        promise.then(done, done);
        return promise;
    }

    async function askHabbo(clean, hotel, key) {
        const mine = ++lookupSeq;
        status("Looking up " + clean + "…", "busy");

        /* ON A LEASH (30 Sept 2026), like the levels and the furni. Play
           now waits on this answer, so a request that never came back left
           "Looking up…" up with Play held down for good. room-figure gives
           Habbo six seconds; twelve covers that and a cold start. An abort
           is "failed", and the round goes ahead as it does for any other. */
        const ctl = typeof AbortController === "function" ? new AbortController() : null;
        const leash = ctl ? setTimeout(() => ctl.abort(), 12000) : 0;
        try {
            // The hotel goes too: room-figure.js asks that hotel's own API.
            const res = await fetch("/.netlify/functions/room-figure?name=" + encodeURIComponent(clean) +
                "&hotel=" + encodeURIComponent(hotel),
                ctl ? { signal: ctl.signal } : undefined);
            const data = await res.json().catch(() => ({}));
            clearTimeout(leash);
            if (mine !== lookupSeq) return "stale"; // somebody asked again since
            /* The leash can land while the BODY is being read (30 Sept 2026):
               the .catch above turns that into {} on a 200, which read as
               "no such habbo" and undressed the player over a slow answer. */
            if (ctl && ctl.signal.aborted) throw new Error("timed out");
            if (!res.ok || !data.figureString) {
                /* A REFUSED NAME TAKES THE OLD AVATAR OFF, and that is the
                   other half of the same complaint. The only way to be wearing
                   somebody is to have looked them up, so keeping them after
                   the player has asked to be someone else and been told no
                   leaves them playing as a stranger they never chose. Being
                   nobody in particular is the honest answer to "I do not know
                   who that is".

                   Only for an answer that really means the name is wrong: 404
                   no such habbo, 400 not a habbo name at all, or an ok reply
                   with no figure in it. A 502 is Habbo being unreachable and a
                   429 is our own rate limit — neither says anything about the
                   player, and neither is a reason to undress them. */
                const missing = res.status === 404 || res.status === 400 || res.ok;
                if (missing) {
                    lastFound = null;
                    wear(DEFAULT_FIGURE, "", hotel);
                    persist();
                }
                /* A failure's own words only: a 502's `error` is the server's
                   sentence for the same thing, and this is the one wording. */
                if (missing) {
                    syncStandInRow(false);
                    status(data.error || `No Habbo by that name on Origins ${hotel}. You'll play as a guest.`, "error");
                    return "missing";
                }
                syncStandInRow(needsStandIn());
                status(lookupFailedLine(), "note");
                return "failed";
            }
            syncStandInRow(false);
            wear(data.figureString, data.name || clean, hotel);
            lastFound = key;
            // The hotel named only when it is not the usual one.
            status("Playing as " + state.name + (hotel === "COM" ? "." : ` on Origins ${hotel}.`), "good");
            persist();
            return "found";
        } catch {
            clearTimeout(leash);
            if (mine !== lookupSeq) return "stale";
            syncStandInRow(needsStandIn());
            status(lookupFailedLine(), "note");
            return "failed";
        }
    }

    // Nobody's own look to wear: the row is up, to choose or to change a choice.
    function needsStandIn() {
        return state.figure === DEFAULT_FIGURE || isStandIn(state.figure);
    }

    // Where on the canvas, in its own pixels, the pointer is.
    function pointerPixel(ev) {
        const r = canvas.getBoundingClientRect();
        return {
            px: (ev.clientX - r.left) * (canvas.width / r.width),
            py: (ev.clientY - r.top) * (canvas.height / r.height)
        };
    }

    function pointerTile(ev) {
        const { px, py } = pointerPixel(ev);
        /* Walkable mode reaches the HOLES too — it is the tool that decides
           where they are, and a grid whose empty squares cannot be clicked can
           only ever be made smaller.

           So does the start picker, for a different reason: it has something
           to SAY about a tile with no floor on it. Without this a click
           outside the walkable area returned nothing at all, so the picker sat
           there armed and silent and looked broken, when the answer was "not
           there". Everywhere else a hole is not a tile. */
        if (Editor && (Editor.state.mode === "walk" || pickingStart || pickingPower)) return Iso.tileAtRaw(px, py);
        return Iso.tileAt(px, py);
    }

    // ---- play

    function currentLevel() {
        if (Editor && Editor.state.level) return Editor.save();
        return Levels.normalise({ ...Levels.fromRoomOpts(state), model: state.model });
    }

    /* Resolving a class to its metadata and artwork.

       In the builder both come from the editor, which has the whole catalogue
       loaded. A PLAYER has neither, so the run loads just the classes its
       levels actually use — see `loadLevelFurni`. Same two lookups either way;
       only where they are filled from differs. */
    const playerMeta = new Map();

    function metaFor(c) {
        if (Editor) return Editor.metaFor(c);
        return playerMeta.get(c) || Furni.libraryMeta(c) || {};
    }
    /* { url, flip } — see RoomEditor.spriteFor. A player resolves the same
       question against the handful of sprite grids their levels pulled in, by
       the same rule, so a rotation looks identical in the game and in the
       editor that authored it. */
    /* THE CLIENT'S ART AND NOTHING ELSE (26 Oct 2026, the owner's: "only
       use real furni sprite images from the game"). This fell back to
       FurniIndex's pictures for a class js/furni-library.js does not carry;
       now such a class never reaches a round (leaveOutNoArt, below), and
       this has nothing to fall back to. */
    function urlFor(c, st, r) {
        if (Editor) return Editor.spriteFor(c, st, r);
        return Furni.librarySprite(c, st || 0, r || 0) || { url: null, flip: false };
    }

    /* A CLASS THE CLIENT'S ART CANNOT DRAW IS LEFT OUT OF THE ROUND (26 Oct
       2026). Not drawn from another site any more, and not dropped in
       invisible either — an unseen seat is a round nobody can finish. So
       a level arrives without it: decor and drop-zone pieces of that class
       are taken out, and a power-up's machine goes back to its standard one
       (or the power-up goes, if that has no art either). The editor says
       "No game art for ..." so a level is not built with one
       (js/room-editor.js). In place, on the levels as fetched, before
       anything is built from them. */
    /* NEAR TWINS FOR DECOR WITH NO ART (20 Nov 2026, the scan). Two
       published levels carried a decoration the client cannot draw, which
       quietly went missing from the room: Level 4's Club sofa (between two
       cabin tables, among armas dividers) and the Golden Gothic Chapel's
       Old Christmas Tree. Each is drawn as the nearest piece the client
       DOES have, same footprint and the same sit/no-sit: the Pirate's
       Bench (cabin_bench_armas, 2x1, sittable, the room's own armas set)
       and Christmas Tree 1 (tree3, 1x1). Decor only - a seat in a drop zone
       with no art is still left out, as below. The stored levels still name
       the originals; swapping them in the level editor makes this a no-op. */
    const DECOR_TWIN = { club_sofa: "cabin_bench_armas", tree2: "tree3" };
    function leaveOutNoArt(levels) {
        const has = (c) => Boolean(c && Furni.librarySprite(c, 0, 0));
        const gone = new Set();
        const keep = (c) => { if (has(c)) return true; if (c) gone.add(c); return false; };
        const POW = (Levels.POWERUPS || {});
        for (const lv of levels) {
            if (Array.isArray(lv.decor)) for (const d of lv.decor) {
                const twin = d && !has(d.className) && DECOR_TWIN[d.className];
                if (twin && has(twin)) d.className = twin;
            }
            if (Array.isArray(lv.decor)) lv.decor = lv.decor.filter(d => keep(d.className));
            for (const z of lv.zones || []) if (Array.isArray(z.items)) z.items = z.items.filter(i => keep(i.className));
            if (Array.isArray(lv.powerups)) {
                lv.powerups = lv.powerups.filter(p => {
                    if (keep(p.cls)) return true;
                    const std = POW[p.kind] && POW[p.kind].classes && POW[p.kind].classes[0];
                    if (!has(std)) return false;
                    p.cls = std;
                    return true;
                });
            }
        }
        /* Said to whoever can act on it (27 Oct 2026, the live audit): the
           editor and the dev server. It was in every player's console on
           every load, about levels they cannot change. */
        if (gone.size && (EDITING || location.hostname === "localhost")) console.warn("Fallin' Furni: no game art for " + [...gone].sort().join(", ") + " - left out of the rounds.");
        return gone;
    }

    /* Metadata for exactly the classes these levels use.

       FURNIDATA IS NOT OPTIONAL. It is the only thing on the page that knows
       whether a furni can be SAT ON — Furni.libraryMeta answers the footprint
       from the local library and returns sit:0 for everything, always, by
       construction. RoomDrop asks `meta.sit` when it works out the sequence,
       so without this fetch every seat in every level is an obstacle, the
       sequence is empty, and the round cannot be played at all. Measured
       across the fifty published levels: 109 seat classes, all 109 of them
       sittable on furnidata's word alone. It stays unconditional.

       THE ARTWORK IS THE LIBRARY'S ALONE (26 Oct 2026). A second request
       here fetched FurniIndex's sprite grids for the classes
       js/furni-library.js does not carry; it went with the owner's "only
       use real furni sprite images from the game", and those classes are
       now taken out of the levels first (leaveOutNoArt). */
    /* RETURNS WHETHER THE FURNIDATA ARRIVED, and the callers act on it.

       It used to be `.then(r => r.json()).catch(() => ({ items: {} }))`,
       which turned a 502 — or any answer at all that parsed — into "no furni
       known". Every piece then came out `sit: false`, the sequence was empty,
       and an empty sequence is a round already won: a whole run cleared by
       standing still, on to the board. So the status is checked, and so is
       the answer: it has to know most of the classes asked for (315 of 321
       across the fifty published levels; the misses are a handful of
       library-only pieces furnidata never had). Less than half is a broken
       answer, not a thin one, and it is treated like no answer.

       ONLY THE CLASSES THE LEVELS USE are asked for now, by name, the same
       way the catalogue request used to be — 34KB instead of 1.32MB
       of all 15,291 records. The editor is unaffected: it has its own
       unfiltered fetch in js/room-editor.js and never comes through here.
       Sorted, so every player asks the identical URL and the edge copy
       (see furni-meta.js) serves all of them. If the list ever grows past
       what a URL comfortably carries, the whole file is asked for instead —
       slower, never wrong. */
    const META_QUERY_MAX = 6000;
    const MIN_META_COVERAGE = 0.5;

    async function loadLevelFurni(levels) {
        /* The library first (see furniLibrary): leaveOutNoArt reads it, and
           without it every piece would read as having no art. No library is
           no furni, said as a furnidata failure is, with Retry. */
        if (!(await furniLibrary())) return false;
        leaveOutNoArt(levels);
        const wanted = new Set();
        for (const lv of levels) for (const c of Levels.furniUsed(lv)) wanted.add(c);
        if (!wanted.size) return true;

        const classList = [...wanted].sort().map(encodeURIComponent).join(",");
        const metaUrl = classList.length <= META_QUERY_MAX
            ? "/.netlify/functions/furni-meta?classes=" + classList
            : "/.netlify/functions/furni-meta";

        /* Both on a 15-second leash (28 Sept 2026): a request that never
           answered left "Loading the furni…" up for good with no Retry. An
           abort takes the same path as any other failure below. */
        /* The leash holds until the BODY is read, not just the headers: a
           connection that stalls mid-body hung the same way. */
        const leashed = (url, read) => {
            const ctl = typeof AbortController === "function" ? new AbortController() : null;
            const timer = ctl ? setTimeout(() => ctl.abort(), 15000) : 0;
            return fetch(url, ctl ? { signal: ctl.signal } : undefined)
                .then(read)
                .finally(() => clearTimeout(timer));
        };
        const meta = await leashed(metaUrl, r => (r.ok ? r.json() : null))
            .catch(() => null);
        const items = meta && meta.items && typeof meta.items === "object" ? meta.items : null;
        if (!items) return false;
        let known = 0;
        for (const c of wanted) if (items[c]) known++;
        if (known < wanted.size * MIN_META_COVERAGE) return false;
        for (const c of wanted) if (items[c]) playerMeta.set(c, items[c]);
        return true;
    }

    /* How many ways a class turns, for the random facing a drop lands at:
       the client's artwork's answer, the only art a round now holds. */
    function rotationsOf(c) {
        if (Editor) return Editor.rotationCount(c);
        return Furni.rotationsOf(c) || 1;
    }

    const gameOpts = () => ({ metaFor, urlFor, rotationsOf, playerTile: () => state.pos });

    /* ---- the title screen, and what is behind it

       The published levels, fetched once at load. A player's Play then starts
       instantly instead of going to the network at the moment they press it —
       and, more to the point, the first level is already ON SCREEN behind the
       title, so pressing Play reveals a room rather than building one. */
    let published = null;

    /* AND FETCHED AGAIN BEFORE A SCORED RUN ONCE IT IS OLD (31 Oct 2026, the
       bug scan). ff-scores.js judges a run by the levels as they were when
       its token was given, so a tab left open across an edit to a level (a
       shorter clock, say) played the old version and had its run refused.
       Play on a list more than LEVELS_STALE_MS old asks for it again first:
       the same list changes nothing, a changed one is played (its furni
       records fetched again only if it uses other furni), and a failed ask
       plays what is here, as before. `publishedRaw` and `publishedFurni` are
       the list as it arrived, before leaveOutNoArt trims it. */
    const LEVELS_STALE_MS = 10 * 60 * 1000;
    let publishedAt = 0, publishedRaw = null, publishedFurni = "";
    const furniKey = (levels) => {
        const s = new Set();
        for (const lv of levels) for (const c of Levels.furniUsed(lv)) s.add(c);
        return [...s].sort().join(",");
    };
    async function fetchLevels() {
        const got = await Levels.fetchPublished();
        if (got) { publishedAt = Date.now(); publishedRaw = JSON.stringify(got); publishedFurni = furniKey(got); }
        return got;
    }
    async function freshenLevels() {
        if (Editor || !published || !published.length || Date.now() - publishedAt < LEVELS_STALE_MS) return;
        const wasRaw = publishedRaw, wasFurni = publishedFurni;
        const fresh = await fetchLevels();
        if (!fresh || !fresh.length || publishedRaw === wasRaw) return;
        published = fresh;
        // Without the library every piece reads as artless: loadLevelFurni waits for it.
        if (publishedFurni === wasFurni && window.FurniLibrary) leaveOutNoArt(published);
        else furniLoaded = loadLevelFurni(published);
    }

    /* THE FURNIDATA HAS TO BE IN BEFORE A ROUND STARTS, and having the LEVELS
       is not the same thing as having it.

       `prepare` sets `published` and only then fetches the furni records, so
       between those two there is a window where the levels are loaded and
       every furni in them is still an unknown. A piece built in that window
       gets `{}` for its meta, which means `sit: false` and a 1x1 footprint —
       so a chair lands as a 1x1 obstacle, never joins the sequence, and blocks
       a tile for the rest of the round. Silently: nothing is missing on
       screen, the seat simply is not one. Caught with a round that scored
       "7 of 7" on a level that drops eight chairs.

       `startRound` guarded on `published` alone, which is exactly the wrong
       half. The Play button is disabled while the title says "loading" and
       that hid it, but a disabled button is a courtesy, not a lock — anything
       that submits the form another way walks straight past it. This is the
       lock: the promise for the furni, awaited before a round is built,
       whoever asked for it and however. */
    let furniLoaded = null;

    /* The first level, dressed but not running: its floor, its wallpaper, its
       decor, and the avatar standing where the level starts. No round, no
       clock, nothing falling. */
    function previewLevel(level) {
        // Position AND facing: see showStart.
        showStart(level);
        Object.assign(state, Levels.toRoomOpts(level));
        applyLayout(state.model);
        state.furni = (level.decor || []).map(d => Furni.make(d.className, d.x, d.y, {
            meta: metaFor(d.className), rotation: d.rotation, state: d.state,
            lift: Number(d.z) || 0, role: "decor",
            ...urlFor(d.className, d.state, d.rotation)
        }));
        refreshBlocked();
        dirty = true;
    }

    /* Which furni falls past the title screen, from the site's settings.

       Quiet on failure on purpose: a settings endpoint that is slow, cold or
       simply down should cost the player nothing, and the game already has a
       sensible pair of its own. The only thing a failure loses is the
       builder's choice. */
    async function loadLobbyFurni() {
        if (!Lobby) return;
        try {
            // Shares the request the page already made — see the note in
            // fallinfurni.html's <head> and _settingsPromise in js/api.js.
            const data = typeof Api !== "undefined" ? await Api.getSiteSettings() : null;
            if (!data) return;
            if (Array.isArray(data.lobbyFurni) && data.lobbyFurni.length) {
                Lobby.setFurni(data.lobbyFurni);
                Lobby.preload(() => { dirty = true; });
                dirty = true;
            }
        } catch { /* the default pair keeps falling */ }
    }

    /* The game is closed for maintenance. Set on <body> by the head script
       AFTER its settings request answers, which is usually after this file has
       already drawn the title - so it is read at the moment it matters rather
       than cached at startup. */
    const gameClosed = () => document.body.hasAttribute("data-ff-closed");

    /* THE TIPS TICKER (27 Oct 2026, the owner's: "on the splash screen,
       including the coming soon version, above the control buttons display
       the power up tips on a ticker, changing them every 6 seconds, add in
       some generic how-to-play tips too"). The power-ups' own tips from
       RoomLevels.POWERUPS, then the general ones, in turn from a random one,
       one every TIP_MS. It keeps time only while the title is up. */
    const TIP_MS = 6000;
    const TIP_FADE_MS = 900;            // css/fallinfurni.css .ff-tips-text; slowed at the owner's ask
    /* The how-to-play tips, the owner's pick and wording (27 Oct 2026),
       now his to edit (3 Nov 2026): the level editor's Splash tab saves a
       list to the site's settings (settings.ffTips), which replaces this one
       whole, power-up tips included. Until he saves one, this is the list.

       WHO SEES A TIP:
         all        everyone;
         mouse      not on a touch screen (a finger taps rather than clicks,
                    and has no Escape key: 30 Oct 2026, the bug scan);
         touch      only on a touch screen;
         signedout  only somebody not signed in (checked as each tip comes
                    up, since signing in happens while the title is up);
         window     only inside the homepage's window, where F enlarges
                    (not the phone's window, which fills the screen);
         page       anywhere but that window. */
    const TIP_WHO = {
        all: "Everyone",
        mouse: "Mouse and keyboard only",
        touch: "Touch screens only",
        signedout: "Signed-out players only",
        window: "In the homepage's window only",
        page: "Outside the homepage's window only"
    };
    const TIP_MAX = 40, TIP_MAX_LEN = 140;      // netlify/functions/settings.js cleanFfTips
    const DEFAULT_TIPS = () => Object.values(POWERS()).map(p => p.tip).filter(Boolean).map(text => ({ text, who: "all" })).concat([
        { text: "Sit on every seat in the order it landed.", who: "all" },
        { text: "The wrong seat costs you 10 points and your streak.", who: "all" },
        { text: "Not everything that falls is a seat. Some furni is just in the way.", who: "all" },
        { text: "Click a tile to walk there.", who: "mouse" },
        { text: "Tap a tile to walk there.", who: "touch" },
        { text: "One wrong seat resets your streak.", who: "all" },
        { text: "Clear 10 levels to earn a life back.", who: "all" },
        { text: "Sign in with Discord to put your runs on the leaderboard.", who: "signedout" },
        { text: "Double-click a power-up to walk over and grab it.", who: "mouse" },
        { text: "Double-tap a power-up to walk over and grab it.", who: "touch" },
        { text: "Each power-up can be used once a round.", who: "all" },
        { text: "Press F to enlarge the game, M to switch the music on or off.", who: "window" },
        { text: "Press M to switch the music on or off.", who: "page" },
        { text: "Press Escape to pause.", who: "mouse" },
        { text: "Look up before you sit down.", who: "all" },
        { text: "Fifty rooms. Three lives. One run.", who: "all" }
    ]);
    const inWindow = (() => { try { return window.parent !== window && Boolean(window.parent.FFWindow) && !window.parent.FFWindow.isPhone; } catch (e) { return false; } })();
    const byTouch = (() => { try { return window.matchMedia("(pointer: coarse)").matches; } catch (e) { return false; } })();
    const tipForDevice = (t) => t.who === "mouse" ? !byTouch : t.who === "touch" ? byTouch
        : t.who === "window" ? inWindow : t.who === "page" ? !inWindow : true;
    /* NOT A LINE THE TITLE IS ALREADY SAYING (scan 18 Nov evening): the
       tagline tip came up under the tagline, and signed out the leaderboard
       tip came up under the sign-in line with the same sentence. Checked as
       each tip comes up, since the sign-in line comes and goes (it is hidden
       while the game is closed, and then the tip is the only place saying it).
       A signed-out tip is always some form of "sign in", which that line says. */
    const tipSay = (s) => String(s || "").replace(/\s+/g, " ").trim().toLowerCase().replace(/[.!]+$/, "");
    const tipOnTitle = (t) => {
        const who = document.getElementById("ff-title-who");
        if (t.who === "signedout" && who && who.offsetHeight) return true;
        const sub = document.querySelector("#ff-title .ff-title-sub");
        return Boolean(sub && sub.offsetHeight && tipSay(sub.textContent) === tipSay(t.text));
    };
    const tipFits = (t) => (t.who !== "signedout" || !(window.Account && Account.current)) && !tipOnTitle(t);
    // undefined until the settings answer: null is the game's own list.
    let savedTips;
    const tipsHere = () => (Array.isArray(savedTips) ? savedTips : DEFAULT_TIPS()).filter(tipForDevice);
    let tipsTimer = 0;
    /* HOW TO PLAY (15 Nov 2026, the owner's). The button beside Play puts
       .is-how on the title: the CSS slides its top half up and its tips and
       options down, grows the card empty from the middle, then fades the
       words in (and the reverse on the way out). Shut by Got it, X, Escape
       or a click on the title outside the card. Wired once. */
    function howToPlay() {
        const title = document.getElementById("ff-title");
        const card = document.getElementById("ff-how");
        const open = document.getElementById("ff-how-open");
        if (!title || !card || !open || card.dataset.wired) return;
        card.dataset.wired = "1";
        if (byTouch) {
            const walk = card.querySelector('[data-how="walk"]'), grab = card.querySelector('[data-how="grab"]');
            if (walk) walk.textContent = "Tap a tile to walk.";
            if (grab) grab.textContent = "Double-tap a coffee or ice cream to grab it.";
        }
        // What slides away can't be tabbed to while the card is up.
        const away = [title.querySelector(".ff-title-inner"), document.getElementById("ff-tips"), title.querySelector(".ff-title-opts")].filter(Boolean);
        const isOpen = () => title.classList.contains("is-how");
        const show = () => {
            if (isOpen()) return;
            title.classList.add("is-how");
            away.forEach(el => { el.inert = true; });
            // After the card has grown, so the focus ring doesn't ride the zoom.
            setTimeout(() => { if (isOpen()) document.getElementById("ff-how-ok").focus({ preventScroll: true }); }, 500);
        };
        const hide = () => {
            if (!isOpen()) return;
            title.classList.remove("is-how");
            away.forEach(el => { el.inert = false; });
            open.focus({ preventScroll: true });
        };
        open.addEventListener("click", show);
        document.getElementById("ff-how-ok").addEventListener("click", hide);
        document.getElementById("ff-how-x").addEventListener("click", hide);
        title.addEventListener("click", (ev) => { if (isOpen() && !card.contains(ev.target) && !open.contains(ev.target)) hide(); });
        // Leaving the title (Play, a round starting) never leaves it open behind.
        new MutationObserver(() => { if (title.dataset.state === "playing") hide(); }).observe(title, { attributes: true, attributeFilter: ["data-state"] });
        if (window.EscapeLayers) EscapeLayers.register({ elements: () => (isOpen() ? [card] : []), close: hide });
        else document.addEventListener("keydown", (ev) => { if (ev.key === "Escape" && isOpen()) { ev.preventDefault(); ev.stopPropagation(); hide(); } }, true);
        /* TAB STAYS IN THE CARD (scan 18 Nov evening): only the title behind
           it was inert, so Tab walked out past Got it into the site's header.
           It goes round the card's own buttons instead, either way. */
        document.addEventListener("keydown", (ev) => {
            if (ev.key !== "Tab" || !isOpen()) return;
            const stops = [...card.querySelectorAll("button, a[href], input, [tabindex]:not([tabindex='-1'])")].filter(el => !el.disabled && el.offsetParent !== null);
            if (!stops.length) return;
            const at = stops.indexOf(document.activeElement);
            const next = ev.shiftKey ? (at <= 0 ? stops.length - 1 : at - 1) : (at < 0 || at === stops.length - 1 ? 0 : at + 1);
            ev.preventDefault();
            stops[next].focus({ preventScroll: true });
        }, true);
    }

    function startTips() {
        const el = document.getElementById("ff-tips");
        if (!el || tipsTimer || el.dataset.started) return;
        el.dataset.started = "1";
        const text = el.querySelector(".ff-tips-text");
        let tips = [], i = 0;
        // The next tip from i on that this player should see; -1 if none.
        const nextFit = (from) => {
            for (let n = 0; n < tips.length; n++) {
                const k = (from + n) % tips.length;
                if (tipFits(tips[k])) return k;
            }
            return -1;
        };
        const show = () => {
            const k = nextFit(i);
            if (k < 0) { el.hidden = true; return; }
            i = k;
            text.textContent = tips[i].text;
            el.hidden = false;
            placeTips();
        };
        const begin = () => {
            tips = tipsHere();
            if (!tips.length) { el.hidden = true; return; }
            i = Math.floor(Math.random() * tips.length);
            show();
            if (tipsTimer) return;
            tipsTimer = setInterval(() => {
                const title = document.getElementById("ff-title");
                if (!title || title.dataset.state === "playing" || tips.length < 2) return;
                text.classList.add("is-out");
                setTimeout(() => {
                    i = (i + 1) % tips.length;
                    show();
                    text.classList.remove("is-out");
                }, TIP_FADE_MS);
            }, TIP_MS);
        };
        window.addEventListener("resize", placeTips);
        const inner = el.parentElement && el.parentElement.querySelector(".ff-title-inner");
        if (inner && window.ResizeObserver) new ResizeObserver(placeTips).observe(inner);
        /* The page's one settings request (js/api.js), usually answered by
           now. Waited for briefly so a saved list doesn't flash the old one
           first; a slow or failed answer starts the game's own list. */
        const read = (typeof Api !== "undefined" && Api.getSiteSettings) ? Promise.resolve(Api.getSiteSettings()).catch(() => null) : Promise.resolve(null);
        let begun = false;
        const go = () => { if (!begun) { begun = true; begin(); } };
        read.then((data) => {
            savedTips = data && Array.isArray(data.ffTips) ? data.ffTips : null;
            if (begun) { tips = tipsHere(); i = Math.min(i, Math.max(0, tips.length - 1)); if (tips.length) show(); else el.hidden = true; }
            go();
        });
        setTimeout(go, 1500);
    }

    /* HALFWAY BETWEEN THE TITLE'S LAST LINE AND THE OPTIONS (the owner's:
       "halfway up between the buttons and the 'on the board as...' text").
       That gap changes with what the title shows — signed in or not, a
       board or none, Coming Soon — so it is measured rather than set: the
       bottom of the last line with something in it, the top of the
       options, and the tip centred between them. Measured on the screen
       and put back into the title's own pixels, since the whole stage may
       be scaled to fit (--ff-fit). With no room between them it stands
       aside (`is-crowded`) rather than sit on either. */
    function placeTips() {
        const el = document.getElementById("ff-tips");
        const title = el && el.parentElement;
        if (!title || el.hidden || !title.offsetHeight) return;
        const inner = title.querySelector(".ff-title-inner");
        const opts = title.querySelector(".ff-title-opts");
        const box = title.getBoundingClientRect();
        const scale = box.height / title.offsetHeight || 1;
        let last = null;
        for (const c of [...inner.children].reverse()) {
            if (c.offsetHeight && c.textContent.trim() && getComputedStyle(c).visibility !== "hidden") { last = c; break; }
        }
        if (!last) return;
        const above = last.getBoundingClientRect().bottom;
        const below = opts && opts.offsetHeight ? opts.getBoundingClientRect().top : box.bottom - 12 * scale;
        const h = el.offsetHeight * scale;
        el.classList.toggle("is-crowded", below - above < h + 8 * scale);
        el.style.bottom = "auto";
        el.style.top = `${Math.round(((above + below) / 2 - h / 2 - box.top) / scale)}px`;
    }

    function titleState(name, note) {
        const el = document.getElementById("ff-title");
        if (!el) return;
        startTips();
        howToPlay();
        if (name) el.dataset.state = name;
        const load = document.getElementById("ff-title-load");
        if (load && note !== undefined) load.textContent = note || "";
        const play = document.getElementById("ff-title-play");
        /* Unreachable disables Play too: there is nothing to play, and the
           Retry beside the message is the one button that can change that.

           A CLOSED game is not written in here any more (28 Sept 2026). The
           page's gate can close the game on a slow settings answer and open it
           again when the real one arrives — and nothing re-ran this, so Play
           stayed disabled on an open game until a reload. The CSS already
           hides the form while the game is closed, and the submit handler
           checks gameClosed() itself. */
        /* And EMPTY (30 Sept 2026): no levels published is nothing to
           play either, and Play used to stay pressable over it and fail on
           the round it could not build. */
        if (play) play.disabled = name === "loading" || name === "unreachable" || name === "empty";
    }

    const hideTitle = () => titleState("playing");
    /* WHAT THE CANVAS IS CALLED UNDER THE TITLE (30 Sept 2026): the hotel
       view, not the last room played. beginLevel names the canvas after its
       level ("The Library: …"), and nothing took that off again, so a screen
       reader went on announcing a room that was no longer there. */
    const TITLE_LABEL = "The hotel view, with furni falling past it";
    const showTitle = () => {
        Sound.music("ambient");
        const cv = canvas || document.getElementById("ff-canvas");
        if (cv) cv.setAttribute("aria-label", TITLE_LABEL);
        // Idle again: its focus ring back (see beginLevel; 10 Oct 2026).
        if (cv) cv.classList.remove("is-playing");
        // null is a fetch that failed, not an empty game - see prepare().
        titleState(published === null ? "unreachable"
            : published.length ? "ready" : "empty");
        renderWho();
        refreshBoard();
    };

    /* ---- THE LOADING BAR (25 Oct 2026). See .ff-boot in the CSS.

       The bar is the WEIGHTED SUM of the real work, each part a fraction:

           levels    the published levels                      2
           furni     the furnidata for every piece in them      2
           hotel     the hotel view and what falls past it      3
           avatar    the figure's 48 sprites                    2
           fonts     the page's typefaces                       1

       — and what is DRAWN eases toward that sum a few per cent a frame, never
       backwards and never past it. The work arrives in lumps (one answer
       carries every level); the bar does not. When everything is in it runs
       out to the end, holds a beat, and fades into the title.

       The parts a player can live without — the art, the figure, the fonts —
       stop being waited for after EXTRA_LEASH_MS: a slow image host should
       not hold the game shut. Levels and furnidata are the game, and a
       failure there ends the loading at once so the title can say so and
       offer Retry. */
    const Boot = (() => {
        const WEIGHTS = { levels: 2, furni: 2, hotel: 3, avatar: 2, fonts: 1 };
        /* The first SCRIPT_SHARE of the bar is the game's own files arriving,
           counted by the inline script beside #ff-boot in fallinfurni.html;
           everything above shares out the rest. */
        const SCRIPT_SHARE = 0.4;
        const EXTRA_LEASH_MS = 8000;
        const done = {};
        const polls = {};
        let shown = 0, raf = 0, started = 0, ended = false, gone = false;
        const els = {};

        function target() {
            let sum = 0, all = 0;
            const leashed = performance.now() - started > EXTRA_LEASH_MS;
            for (const k of Object.keys(WEIGHTS)) {
                let f = done[k] || 0;
                if (polls[k]) { try { f = Math.max(f, polls[k]() || 0); } catch { /* counts as nothing yet */ } }
                if (leashed && k !== "levels" && k !== "furni") f = 1;
                sum += WEIGHTS[k] * Math.max(0, Math.min(1, f));
                all += WEIGHTS[k];
            }
            return ended ? 1 : SCRIPT_SHARE + (1 - SCRIPT_SHARE) * (sum / all);
        }

        function frame() {
            raf = 0;
            if (gone || !els.root) return;
            const t = target();
            // A few per cent of the gap a frame, and a little creep so the
            // last stretch of any part does not crawl.
            if (shown < t) shown = Math.min(t, shown + Math.max((t - shown) * 0.09, 0.004));
            els.fill.style.transform = `scaleX(${shown.toFixed(4)})`;
            els.root.setAttribute("aria-valuenow", String(Math.round(shown * 100)));
            if (shown >= 0.999 && (ended || t >= 0.999)) {
                gone = true;
                setTimeout(() => {
                    els.root.classList.add("is-done");
                    setTimeout(() => { els.root.hidden = true; }, 320);
                }, 160);
                return;
            }
            raf = requestAnimationFrame(frame);
        }

        return {
            start() {
                els.root = document.getElementById("ff-boot");
                els.fill = document.getElementById("ff-boot-fill");
                if (!els.root || !els.fill) return;
                started = performance.now();
                // From where the files left it, which by now is all of them.
                window.__ffBootTaken = true;
                shown = SCRIPT_SHARE * (window.__ffBootScripts || 1);
                if (document.fonts && document.fonts.ready) {
                    document.fonts.ready.then(() => { done.fonts = 1; }, () => { done.fonts = 1; });
                } else done.fonts = 1;
                if (!raf) raf = requestAnimationFrame(frame);
            },
            set(part, fraction) { done[part] = fraction; },
            poll(part, fn) { polls[part] = fn; },
            /* Finish now, whatever is outstanding: a failure the title has to
               show, or the builder's page, which never loads like a player's. */
            end() { ended = true; if (!raf && !gone && els.root) raf = requestAnimationFrame(frame); },
            /* Looked up HERE as well (25 Oct 2026): the builder's page calls
               this without start() ever running, and with only start()
               finding the element the loading screen stayed up over the
               editor's room for good — the owner's "doesn't load rooms". */
            hide() {
                gone = true;
                const root = els.root || document.getElementById("ff-boot");
                if (root) root.hidden = true;
            }
        };
    })();

    /* Everything a player needs, before they are asked for anything: the
       levels, the furni artwork those levels use, and the first room drawn.
       Whatever this cannot do quietly is said on the title screen rather than
       discovered when Play does nothing. */
    function furniFailed() {
        published = null;
        furniLoaded = null;
        /* Said once, by the status line just under the name box (18 Nov
           2026): the title's own note said the first half of the same
           sentence again two lines further down. */
        titleState("unreachable", "");
        status("Couldn't load the furni. Check your connection and press Try again.", "error");
    }

    let carryAsked = false;
    async function prepare() {
        renderWho();
        if (window.Account) window.Account.ready().then(renderWho);
        // Once, however many times prepare() runs (Retry calls it again).
        if (!carryAsked) { carryAsked = true; carryRunOn().catch(() => {}); }
        /* And on every later answer (28 Sept 2026): a nickname set from the
           console, or a sign-in or out, changes what this line says. Once,
           however many times prepare() runs (Retry calls it again). */
        if (window.Account && window.Account.onChange && !whoWatched) {
            whoWatched = true;
            window.Account.onChange(renderWho);
        }
        refreshBoard();

        // The loading bar says it now (Boot); the title's line is kept for
        // the things that went wrong.
        titleState("loading", "");
        published = await fetchLevels();
        Boot.set("levels", 1);
        /* NULL IS "COULD NOT ASK", not "nobody has published anything" - see
           fetchPublished. The two used to be the same empty list, so a dropped
           connection told the player the game had no levels in it. This one
           says what actually happened and offers the Retry that fixes it. */
        if (published === null) {
            Boot.end();
            // Once, in the status line below (see furniFailed).
            titleState("unreachable", "");
            status("Couldn't reach the levels. Check your connection and press Try again.", "error");
            return;
        }
        if (!published.length) {
            Boot.end();
            titleState("empty", "");
            status("No levels have been published yet.", "error");
            return;
        }
        furniLoaded = loadLevelFurni(published);
        /* NO FURNIDATA IS NO GAME, and it is said the way no levels is said:
           the unreachable state, with Retry and Play held down. Played on
           regardless, every seat was an obstacle and every round won itself
           (see loadLevelFurni). `published` goes back to null so that every
           later showTitle() also lands on "unreachable" rather than "ready",
           and so startRound's own guard fetches both again if it is reached
           some other way. */
        if (!(await furniLoaded)) {
            Boot.end();
            furniFailed();
            return;
        }
        Boot.set("furni", 1);

        /* No room is built here any more. The title screen is the hotel view,
           so what has to be ready is the hotel view and the seats falling past
           it — the level's own room is built behind the room loader when a
           round starts, which is where Habbo builds it too. */
        titleState("ready", "");
    }

    /* ---- Discord, and the board

       Identity comes from js/account.js — the same Discord session the daily
       games use — and it buys exactly one thing: a name on the leaderboard.
       The game is playable signed out, so nothing here gates Play. */
    let runStartedAt = 0;
    let whoWatched = false;

    function renderWho() {
        const el = document.getElementById("ff-title-who");
        if (!el) return;
        const acct = window.Account;
        const me = acct && acct.current;
        el.innerHTML = "";
        if (me) {
            /* The name the board will show: the nickname when there is one
               (28 Sept 2026). Without one, a "set a nickname" button sits
               between the name and "sign out", opening the Console's Profile
               on the field (Account.editNickname — this page carries the
               console too). renderWho runs again on every Account change
               (see showTitle), so the button goes once a nickname is set. */
            /* NO NICKNAME, NOT ON THE BOARD (10 Oct 2026). This said "On the
               board as <Discord display name>" to a player without one, and
               both boards leave them off until they choose one (withoutBanned
               in _bans.js) - a promise the board did not keep, in the one
               name a nickless player's is never shown by. So: the nickname,
               or what it takes to get one. */
            if (me.nick) {
                el.append(`On the board as ${me.nick}. `);
            } else if (!me.nickLocked && acct.canNick && acct.canNick() && acct.editNickname) {
                // Not over a nickname the admins have locked (29 Sept 2026):
                // the Profile would only say it is locked, as the
                // first-sign-in prompt already knows (wantsNickPrompt in
                // js/account.js).
                const nickBtn = document.createElement("button");
                nickBtn.type = "button";
                nickBtn.className = "ff-linkish";
                nickBtn.textContent = "Set a nickname";
                nickBtn.addEventListener("click", () => acct.editNickname());
                el.appendChild(nickBtn);
                el.append(" to appear on the leaderboard. ");
            } else {
                el.append("Set a nickname to appear on the leaderboard. ");
            }
            const out = document.createElement("button");
            out.type = "button";
            out.className = "ff-linkish";
            out.textContent = "sign out";
            out.addEventListener("click", async () => { await acct.signOut(); renderWho(); });
            el.appendChild(out);
        } else {
            const inBtn = document.createElement("button");
            inBtn.type = "button";
            inBtn.className = "ff-linkish";
            inBtn.textContent = "Sign in with Discord";
            inBtn.addEventListener("click", () => acct && acct.signIn());
            el.appendChild(inBtn);
            el.append(" to put your run on the leaderboard.");
        }
    }

    const asClock = (ms) => {
        const s = Math.round(ms / 1000);
        return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
    };

    /* THE LATEST ASK WINS (30 Sept 2026), as with `lookupSeq`. Several of
       these can be out at once — the title coming back, and the board being
       redrawn after a run was recorded — and an older answer landing last
       drew the board as it stood BEFORE the run it had just said was on it. */
    let boardSeq = 0;

    async function refreshBoard() {
        const box = document.getElementById("ff-board");
        const list = document.getElementById("ff-board-list");
        if (!box || !list) return;
        const mine = ++boardSeq;
        /* Ten seconds, body and all (16 Dec 2026, the bug scan): a network
           that hung kept the board waiting for good. Abort lands in the catch. */
        const ctl = typeof AbortController === "function" ? new AbortController() : null;
        const leash = ctl ? setTimeout(() => ctl.abort(), 10000) : 0;
        try {
            const res = await fetch("/.netlify/functions/ff-scores", { credentials: "same-origin", signal: ctl ? ctl.signal : undefined });
            if (!res.ok) throw new Error(String(res.status));
            const data = await res.json();
            clearTimeout(leash);
            if (mine !== boardSeq) return;          // a newer ask is out
            list.innerHTML = "";
            /* EVERY row the server sends, not the first eight. The list has a
               height and scrolls now, so a board that grows is a longer scroll
               rather than a truncated table — and nobody sitting at position
               nine has to be told they are not on it. */
            for (const row of (data.top || [])) {
                const li = document.createElement("li");
                /* The score leads, because the score is what the table is
                   ordered by — a board sorted on one number and captioned
                   with another is a board nobody can read. Levels and the
                   clock stay behind it: they are how the score was made, and
                   the clock still breaks a tie. */
                const points = Number(row.points) || 0;
                li.innerHTML = `<span>${escapeText(row.name)}</span>` +
                    `<em><b>${points.toLocaleString("en-GB")} pts</b> · ` +
                    `${row.levels} ${row.levels === 1 ? "level" : "levels"} · ${asClock(row.ms)}</em>`;
                list.appendChild(li);
            }
            boards.best = (data.top || []).length > 0;
            renderMeet(data.tournament);
        } catch {
            clearTimeout(leash);
            if (mine !== boardSeq) return;
            boards.best = false;    // no board is better than a broken one
            renderMeet(null);
        }
    }

    /* ONE BOARD AT A TIME (18 Nov 2026, the owner's: with Launch Week and
       Best runs both up, the title overflowed - its heading cut off at the
       top and the list running under Music/Sound/Volume). With both to show,
       tabs above them pick one: the tournament while it is live, Best runs
       once it has finished, and whichever the player picked after that,
       until the page is reloaded. Each board's own heading steps aside for
       the tabs (the CSS); with one board there are no tabs. */
    const boards = { best: false, meet: false, live: false, pick: null };
    function syncBoards() {
        const best = document.getElementById("ff-board");
        const meet = document.getElementById("ff-meet-board");
        const tabs = document.getElementById("ff-board-tabs");
        if (!best || !meet) return;
        const both = boards.best && boards.meet;
        const view = !both ? null : (boards.pick || (boards.live ? "meet" : "best"));
        best.hidden = !boards.best || view === "meet";
        meet.hidden = !boards.meet || view === "best";
        if (!tabs) return;
        tabs.hidden = !both;
        tabs.classList.toggle("is-live", boards.live);
        for (const [el, tab] of [[best, "ff-tab-best"], [meet, "ff-tab-meet"]]) {
            if (both) { el.setAttribute("role", "tabpanel"); el.setAttribute("aria-labelledby", tab); }
            else { el.removeAttribute("role"); el.removeAttribute("aria-labelledby"); }
        }
        for (const b of tabs.querySelectorAll("button[data-board]")) {
            const on = b.dataset.board === view;
            b.classList.toggle("is-on", on);
            b.setAttribute("aria-selected", on ? "true" : "false");
            b.tabIndex = on ? 0 : -1;
        }
    }
    function watchBoardTabs() {
        const tabs = document.getElementById("ff-board-tabs");
        if (!tabs) return;
        const pick = (b) => {
            if (!b) return;
            boards.pick = b.dataset.board;
            syncBoards();
        };
        tabs.addEventListener("click", (e) => pick(e.target.closest("button[data-board]")));
        // The tab pattern's arrow keys: across to the other one, focus with it.
        tabs.addEventListener("keydown", (e) => {
            if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
            const other = tabs.querySelector("button[data-board]:not(.is-on)");
            if (other) { e.preventDefault(); pick(other); other.focus(); }
        });
    }

    /* The tournament board, when the server says there is one.

       ENTIRELY SERVER-LED. The dates, the name and whether it is still
       running are all decided in netlify/functions/ff-scores.js and arrive
       in the same response as the scores — nothing here knows when launch
       week is, and nothing here has to be edited when it ends. A page that
       carried its own copy of the dates would be a page that kept saying
       "running" after the endpoint had stopped accepting runs, which is
       the one thing a leaderboard must not do.

       SHOWN EVEN WHEN EMPTY, unlike the all-time board above, and only
       while running. An empty all-time board means something has gone
       wrong; an empty tournament board on the first morning means nobody
       has played yet, which is an invitation rather than a fault — it is
       the one moment when being top of it costs a single run. Once the
       meet has ended an empty board is just an empty board, so it goes. */
    function renderMeet(meet) {
        const box = document.getElementById("ff-meet-board");
        const list = document.getElementById("ff-meet-list");
        const name = document.getElementById("ff-meet-name");
        const flag = document.getElementById("ff-meet-flag");
        const note = document.getElementById("ff-meet-note");
        if (!box || !list) return;

        const rows = (meet && meet.top) || [];
        if (!meet || (!meet.running && !rows.length)) {
            boards.meet = false;
            boards.live = false;
            syncBoards();
            return;
        }

        if (name) name.textContent = meet.name || "Tournament";
        if (flag) flag.textContent = meet.running ? "LIVE" : "FINISHED";
        box.classList.toggle("is-live", Boolean(meet.running));
        // The same on its tab, for when the tabs stand in for the heading.
        const tabName = document.getElementById("ff-tab-meet-name");
        const tabFlag = document.getElementById("ff-tab-meet-flag");
        if (tabName) tabName.textContent = meet.name || "Tournament";
        if (tabFlag) tabFlag.textContent = meet.running ? "LIVE" : "FINISHED";
        // Live again or over since the last look: back to the default board.
        if (boards.meet && boards.live !== Boolean(meet.running)) boards.pick = null;

        if (note) {
            note.textContent = meet.running
                ? (rows.length
                    ? "Your best run this week. Ends " + meetEnds(meet.to) + "."
                    : "Nobody has played yet. Ends " + meetEnds(meet.to) + ".")
                : "Final standings.";
        }

        list.innerHTML = "";
        for (const row of rows) {
            const li = document.createElement("li");
            const points = Number(row.points) || 0;
            li.innerHTML = `<span>${escapeText(row.name)}</span>` +
                `<em><b>${points.toLocaleString("en-GB")} pts</b> · ` +
                `${row.levels} ${row.levels === 1 ? "level" : "levels"} · ${asClock(row.ms)}</em>`;
            list.appendChild(li);
        }
        boards.meet = true;
        boards.live = Boolean(meet.running);
        syncBoards();
    }

    /* "Friday 23 October" — en-GB like every other date the site writes
       (see longDate in js/oddoneout.js). The date is the server's: the week
       follows settings.ffLaunchAt (see launchWeek in ff-scores.js), so
       nothing here names a day of its own.

       THE LAST DAY INSIDE THE WINDOW, IN UTC. ff-scores.js ends the week at
       midnight UTC after its seventh day, exclusive, so `to` itself is 00:00
       on the day after. Formatted as it stood, in the reader's own zone,
       that once printed "Sunday 11 October" in Britain (BST is UTC+1) and
       "Saturday 10 October" further west - the same deadline, two different
       days. So the day named is the one holding the window's last
       millisecond, read in UTC, which is the zone the server's dates are
       written in: every reader is told the same day, and it is true for all
       of them. */
    function meetEnds(iso) {
        const d = new Date(Date.parse(iso) - 1);
        if (isNaN(d.getTime())) return "soon";
        return d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
    }

    const escapeText = (s) => String(s || "").replace(/[<>&"]/g, c => (
        { "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" }[c]
    ));

    /* ---- THE BOARD READS ITSELF OUT when nobody is doing anything.

       A leaderboard that only ever shows its first screenful hides everybody
       below the fold, and the title screen is exactly where you would expect
       to be able to read the whole thing without touching anything. So after
       twenty seconds of stillness it scrolls, slowly, down and back up again,
       pausing at each end.

       IT GIVES WAY IMMEDIATELY. Any pointer move, key, wheel or touch anywhere
       on the page stops it where it is and starts the twenty seconds again -
       including a scroll of the list itself, which is the one that matters: a
       reader dragging the list must not be fighting it.

       TELLING OUR OWN SCROLL FROM THE READER'S is the whole difficulty, and
       the obvious way does not work. A flag set around the assignment to
       scrollTop is already back to false by the time the event arrives,
       because `scroll` is dispatched asynchronously — so the crawl saw its own
       movement as a reader touching the list, stopped itself, and waited
       another twenty seconds. Measured: it advanced three pixels every
       twenty-two seconds instead of fourteen a second.

       So it compares POSITIONS instead. `lastSet` is the value we assigned;
       if that is where the list is when the event arrives, the event is ours.

       Wall time, not the game clock: this has nothing to do with a round and
       must not freeze when one pauses. */
    const BOARD_IDLE_MS = 20000;
    const BOARD_SPEED = 14;             // px a second, about a name every 1.4s
    const BOARD_END_PAUSE_MS = 2200;

    const board = { idleAt: 0, at: 0, dir: 1, holdUntil: 0, lastSet: -1, running: false };

    function boardActivity() {
        board.idleAt = performance.now();
        board.running = false;
    }

    function watchBoardActivity() {
        const list = document.getElementById("ff-board-list");
        for (const ev of ["pointermove", "pointerdown", "keydown", "wheel", "touchstart"]) {
            document.addEventListener(ev, boardActivity, { passive: true });
        }
        if (list) {
            list.addEventListener("scroll", () => {
                // Where we last put it? Then this is our own crawl arriving.
                if (Math.abs(list.scrollTop - board.lastSet) < 1.5) return;
                boardActivity();
            }, { passive: true });
        }
        board.idleAt = performance.now();
    }

    function stepBoard(wallNow) {
        const list = document.getElementById("ff-board-list");
        const box = document.getElementById("ff-board");
        if (!list || !box || box.hidden) return;

        // Only on the title screen, and only when there is something to scroll.
        const showing = !Editor && !game;
        const over = list.scrollHeight - list.clientHeight;
        if (!showing || over <= 1) { board.running = false; return; }

        if (!board.running) {
            if (wallNow - board.idleAt < BOARD_IDLE_MS) return;
            // Pick up from wherever the reader left it, and go the long way.
            board.at = list.scrollTop;
            board.dir = board.at >= over - 1 ? -1 : 1;
            board.holdUntil = 0;
            board.running = true;
            board.lastAt = wallNow;
        }

        const dt = Math.min(200, wallNow - (board.lastAt || wallNow));
        board.lastAt = wallNow;
        if (wallNow < board.holdUntil) return;

        board.at += board.dir * BOARD_SPEED * dt / 1000;
        if (board.at >= over) { board.at = over; board.dir = -1; board.holdUntil = wallNow + BOARD_END_PAUSE_MS; }
        else if (board.at <= 0) { board.at = 0; board.dir = 1; board.holdUntil = wallNow + BOARD_END_PAUSE_MS; }

        list.scrollTop = board.at;
        board.lastSet = list.scrollTop;   // as the browser rounded it
    }

    /* Send a finished run. Signed out is not an error — the endpoint says so
       and the page stays quiet about it, because nothing was promised. */
    /* POINTS ARE WHAT THE BOARD RANKS ON, so points are what it is sent.

       Levels and the clock still go with them and still matter — the server
       checks a claimed time against how fast the furni can physically fall,
       and a tie on points is broken by whoever was quicker. But the figure
       that orders the table is the one the player watched climb all run. */
    /* Says what became of the run, on the run-end panel. A run that ends is a
       run the player wants ON the board, and the one line that answers that
       was going into the status bar UNDERNEATH the panel covering it. */
    /* KEPT AS WELL AS WRITTEN. The run is now submitted as its last round
       ends, while the round-end panel is up and the run-end panel is not yet
       built - and showRunEnd used to blank this line as it opened, which
       would now wipe an answer that arrived first. So the verdict is held
       here, showRunEnd draws whatever is held, and a new run clears it. */
    let boardLine = null;

    // `again`: what a Try again button after the words does (KEPT UNTIL THE BOARD ANSWERS).
    function boardSays(text, offerSignIn, again) {
        boardLine = text ? { text, offerSignIn, again } : null;
        renderBoardLine();
    }

    function tryAgainButton(again) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "ff-linkish";
        btn.textContent = "Try again";
        btn.addEventListener("click", again);
        return btn;
    }

    function renderBoardLine() {
        const el = document.getElementById("ff-runend-board");
        if (!el) return;
        el.innerHTML = "";
        if (!boardLine) return;
        const { text, offerSignIn } = boardLine;
        if (offerSignIn) {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "ff-linkish";
            btn.textContent = "Sign in with Discord";
            btn.addEventListener("click", signInKeepingRun);
            el.appendChild(btn);
            el.append(" " + text);
        } else {
            el.textContent = text;
            if (boardLine.again) el.append(" ", tryAgainButton(boardLine.again));
        }
    }

    /* THE RUN GOES THROUGH SIGNING IN WITH THE PLAYER (4 Nov 2026). "Sign in to
       put this run on the leaderboard" left the page and lost the run. Nothing
       about it has to be lost: a signed-out run's token is bound to nobody and
       is not spent by the "signed-out" answer, and its log went in as it ended
       (ff-scores.js checks both, as for any run). So the score waits in this
       tab while Discord is asked, and goes when the game's page is back; from
       the homepage's window that means back at /fallinfurni, which opens it. */
    const CARRY_KEY = "mazerats_ff_carry";
    const CARRY_MS = 2.5 * 60 * 60 * 1000;      // from the run's end
    let runToCarry = null;

    function signInKeepingRun() {
        if (!window.Account) return;
        if (runToCarry) keepRun(runToCarry);
        window.Account.signIn(hostWindow() ? "/fallinfurni" : undefined);
    }

    /* KEPT UNTIL THE BOARD ANSWERS (18 Dec 2026, the bug scan). One request
       that failed as a run ended, the score or the log it is checked against,
       lost the whole run. Now both are kept: sent once more by themselves a
       few seconds later, then a Try again after the words on the run-end
       panel (and on the title, if the player has gone back to it). Meanwhile
       the run waits in this tab as one going through a sign-in does, so a
       reload sends it. Only an answer that will not change lets it go: on the
       board, short of your best, refused, already sent.

       Sending twice is harmless: the server spends a run's token once, hands
       it back when its own write failed, and keeps the first log it is given.
       A run that is somebody's (`who`, the account signed in as it ended) is
       sent for nobody else; one played signed out goes to whoever signs in to
       save it, as the server allows (readRun in ff-scores.js).

       held: { body, points, levelsCleared, ms, at, who, log: { payload, state }, tries, pass }
       pass: the run's token and its renewing (RENEWING), made again from the
       body for a run that was kept.
       log.state: "out" on its way, "in", "lost" (to be sent again), "refused" */
    const RETRY_MS = 4000;
    const SCORE_LIMIT_MS = 20000;    // the server may wait some five seconds for the log itself
    const whoNow = () => {
        const p = window.Account && window.Account.current;
        return p ? String(p.publicId || p.id || "signed-in") : null;
    };

    function keptRun() {
        try {
            const h = JSON.parse(sessionStorage.getItem(CARRY_KEY) || "null");
            return h && typeof h === "object" && h.body && h.body.run ? h : null;
        } catch (e) { return null; /* unreadable: no run */ }
    }

    // Which run a token is for: a renewed one (RENEWING) is the same run.
    const sameRun = (a, b) => a === b || (tokenClaims(a) || {}).rid === (tokenClaims(b) || { rid: null }).rid;

    function keepRun(held) {
        if (!held.body.run) return;      // no token: the board could never take it
        const was = keptRun();
        // Another run of theirs waiting here that scored more: the board keeps only a best, so it stays.
        if (was && !sameRun(was.body.run, held.body.run) && (was.who || null) === held.who && Number(was.points) > held.points
            && Date.now() - was.at < CARRY_MS) return;
        const log = held.log && held.log.payload
            ? (held.log.state === "in" || held.log.state === "refused" ? { state: held.log.state } : { payload: held.log.payload, state: "lost" }) : null;
        try {
            sessionStorage.setItem(CARRY_KEY, JSON.stringify({
                body: held.body, points: held.points, levelsCleared: held.levelsCleared, ms: held.ms, at: held.at, who: held.who, log
            }));
        } catch (e) { /* private mode: this page still has it */ }
    }

    function dropRun(held) {
        const was = keptRun();
        if (!was || !sameRun(was.body.run, held.body.run)) return;
        try { sessionStorage.removeItem(CARRY_KEY); } catch (e) { /* it would only be refused as spent */ }
    }

    /* One go at it. The log first unless it is in, as the board looks it up;
       on the first go one still on its way is left to land (the server waits
       for it). { res, data } once answered for good, or { again: true } with
       `res` if there was one. */
    async function tryRun(held) {
        held.tries = (held.tries || 0) + 1;
        const log = held.log;
        /* Renewed first if its token is running out (RENEWING). One already
           dead that couldn't be is kept to try again, as a run the board
           couldn't be reached for is; and no log is sent on a dead token,
           which would be filed as nobody's and never found. Signed out, the
           score still goes, for the "Sign in" its answer brings. */
        const pass = held.pass || (held.pass = { token: held.body.run || null });
        // Closing: nothing may be awaited before the request goes.
        const got = passDue(pass) && !(held.closing && held.tries === 1) ? await renewPass(pass) : "ok";
        const dead = (got === "later" || got === "signed-out") && passOver(pass);
        if (pass.token) {
            held.body.run = pass.token;
            if (log && log.payload) log.payload.run = pass.token;
        }
        if (dead && got === "later") return { again: true, res: pass.heard ? {} : undefined };
        if (!dead && log && log.payload && (log.state === "lost" || (log.state === "out" && held.tries > 1))) {
            log.state = await sendRunLog(log.payload);
            if (log.state === "lost") return { again: true };
        }
        const logWasSettled = !log || log.state === "in" || log.state === "refused";
        const ctl = typeof AbortController === "function" ? new AbortController() : null;
        const timer = ctl ? setTimeout(() => ctl.abort(), SCORE_LIMIT_MS) : 0;
        try {
            const res = await fetch("/.netlify/functions/ff-scores", {
                method: "POST",
                credentials: "same-origin",
                // keepalive: this goes as the last round ends, and the
                // player may well close the tab on the panel straight after.
                keepalive: true,
                headers: { "Content-Type": "application/json" },
                ...(ctl ? { signal: ctl.signal } : {}),
                // No `habbo`: the server stopped storing it (it was never
                // rendered anywhere, and it was the one field on this request
                // whose contents came from the page rather than the session).
                /* `rounds` and `ids` are the per-level breakdown the server
                   now checks the totals against — see ff-scores.js. */
                body: JSON.stringify(held.body)
            });
            const data = await res.json().catch(() => null);
            /* Run out, though this page's reckoning said not (a clock that was
               put back): renewed and sent again, once. The log went on the
               dead token too, so it is sent again with the new one. */
            if (data && data.reason === "stale-run" && !pass.no && !pass.staleTried) {
                pass.staleTried = pass.due = true;
                if (log && log.payload) log.state = "lost";
                clearTimeout(timer);
                return tryRun(held);
            }
            // 401 is a session ended elsewhere: its cookie is cleared, so the next go is answered "signed-out".
            const again = (res.ok && !data) || res.status >= 500 || [401, 408, 429].includes(res.status)
                || Boolean(data && data.reason === "no-run-log" && !logWasSettled);
            return { res, data: data || {}, again };
        } catch (e) {
            return { again: true };
        } finally { clearTimeout(timer); }
    }

    /* Sent, and once more by itself if it has to be (`quiet` false: a press
       of Try again is one go). `say` is given the answer, once. */
    async function sendHeld(held, say, quiet) {
        if (held.busy) return;
        held.busy = true;
        let out;
        try {
            out = await tryRun(held);
            if (out.again && quiet) {
                keepRun(held);
                await new Promise(r => setTimeout(r, RETRY_MS));
                out = await tryRun(held);
            }
        } finally { held.busy = false; }
        if (out.again) keepRun(held); else dropRun(held);
        say(out);
    }

    // The words for a run still not in, and what its Try again does.
    const notSavedYet = (out, what) => out.res
        ? `The leaderboard couldn't save ${what} just now.`
        : `Couldn't reach the leaderboard. ${what === "this run" ? "This" : "That"} run isn't saved yet.`;

    // The line on the title about a run from before (#ff-title-carried).
    function titleSays(text, again) {
        const el = document.getElementById("ff-title-carried");
        if (!el) return;
        el.textContent = text;
        if (text && again) el.append(" ", tryAgainButton(again));
        el.hidden = !text;
    }

    function sayOnTitle(held) {
        return (out) => {
            const pts = Number(held.points || 0).toLocaleString("en-GB");
            const data = out.data || {};
            const again = () => {
                const p = whoNow();
                if (held.who && p && p !== held.who) { titleSays("That run was played on another account, so it can't be saved to this one."); return; }
                titleSays("Sending that run again…");
                const play = document.getElementById("ff-title-play");
                if (play) play.focus({ preventScroll: true });
                sendHeld(held, sayOnTitle(held), false);
            };
            if (out.again) { titleSays(notSavedYet(out, "that run"), again); return; }
            let line = "That run couldn't be entered on the leaderboard.";
            if (out.res.status === 400 && data.error) line = `The leaderboard refused that run: ${data.error}.`;
            else if (data.hidden === "no-nick" && (data.recorded || data.tournamentRecorded || data.reason === "not-your-best")) line = `${pts} points. Set a nickname to appear on the leaderboard.`;
            else if (data.recorded) line = `Your run is on the board: ${pts} points.`;
            else if (data.reason === "not-your-best" && data.tournamentRecorded) line = `${pts} points: a new best this week.`;
            else if (data.reason === "not-your-best" && data.best) line = `${pts} points. Your best, ${Number(data.best.points || 0).toLocaleString("en-GB")}, still stands.`;
            else if (data.reason === "already-submitted") line = "That run has already been sent to the leaderboard.";
            // The session had lapsed after all: it waits, for a sign-in later in this tab.
            else if (data.reason === "signed-out") { keepRun(held); line = "Sign in with Discord to save your last run to the leaderboard."; }
            titleSays(line);
            if (data.recorded || data.tournamentRecorded || data.reason === "already-submitted") refreshBoard();
        };
    }

    async function carryRunOn() {
        const held = keptRun();
        if (!held || !window.Account) return;
        await window.Account.ready();
        // Past its token's life: let go, however the last go at it went.
        if (!(Date.now() - held.at < CARRY_MS)) { dropRun(held); return; }
        // Came back without signing in: it waits, for a sign-in later in this tab. The same for another account's.
        const who = whoNow();
        if (!who || (held.who && held.who !== who)) return;
        held.who = who;
        held.tries = 0;
        // Let go only once the board has answered (KEPT UNTIL THE BOARD ANSWERS): it went before it was sent.
        await sendHeld(held, sayOnTitle(held), true);
    }

    /* ------------------------------------------------------- THE RUN LOG

       Separate from submitRun, and sent whatever happened. submitRun is the
       leaderboard: it only speaks for signed-in players, refuses a run that
       cleared nothing, and keeps only somebody's best. This goes to
       ff-runs.js, which keeps all of them — because the runs that did NOT go
       well are the ones that say which level is too long and which seat is
       too confusing, and those are exactly the runs the board throws away.

       runRecorded is a guard, not an optimisation. A run can reach here twice:
       once when it ends, and again from the pagehide handler if the player
       then closes the tab on the end screen. Two rows for one run would
       quietly double every number in the panel. */
    let runRecorded = false;

    /* THE RUN, LEVEL BY LEVEL — one list, for the log and the board both.

       The leaderboard now checks a run level by level against the run log
       for the same token (see ff-scores.js), so the two must be built from
       the same numbers. They used to be put together separately, at
       different moments; this is the one place that does it now, and
       reportRun hands the SAME list to both. */
    function runLevels(theRun, outcome) {
        /* results holds one entry per level that ENDED. A run abandoned in
           the middle of a round has that round missing from it, which is the
           one level anybody would most want to see — the player walked out of
           it. So it is taken from the live game and marked as a quit. */
        /* ONLY A ROUND STILL RUNNING IS A QUIT. The tab can also close on the
           round-end panel, where the round in hand has already been won or
           lost but not yet folded into `results` (that happens on the
           button). Marking it won:false/why:"quit" logged a won final round
           as a walk-out. An ended round goes in as it ended, timed at the
           moment it ended - `summary` reads the live clock, which has run on
           for as long as the panel was up. */
        const levels = (theRun.results || []).slice();
        const g = theRun.game;
        if (g) {
            try {
                if (g.state === Game.WON || g.state === Game.LOST) {
                    levels.push(g.summary(roundEndedAt || gameNow()));
                } else if (outcome === "abandoned") {
                    levels.push({ ...g.summary(gameNow()), won: false, why: "quit" });
                }
            } catch (e) { /* mid-teardown; the finished rounds are enough */ }
        }
        return levels;
    }

    /* The board's half of that list: the rounds the score is MADE of. A
       retried round was never banked (see RoomGame.createRun), so it is in
       the log and not in the sum. Times in whole milliseconds of play. */
    const scoredRounds = (levels) => levels.filter(l => !l.retried).map(l => ({
        id: String(l.id || ""),
        ms: Math.max(0, Math.round((Number(l.seconds) || 0) * 1000)),
        // How long a brain freeze held the clock (see FREEZE_MS in ff-scores).
        frozen: Math.max(0, Math.round(Number(l.frozen) || 0)),
        points: Math.round(Number(l.points) || 0),
        won: l.won === true
    }));

    /* THE RUN ENDED, one way or another: log it, and put it to the board.

       Every ending comes through here now — the last round settling, Quit,
       and the tab closing — so all three do the same two things. Closing the
       tab used to LOG the run and never SUBMIT it, while Quit did both: a
       player who cleared nine levels and closed the tab mid-tenth was off
       the board, and one who pressed Quit instead was on it with the same
       run.

       `settled` is RoomGame's verdict when the run is over on its own
       (points include the life bonus, which `score()` does not have yet);
       without one, the run is being walked out of and is worth what it has
       banked so far plus the round in hand, exactly as Quit always sent.

       `unloading` is the pagehide case: nothing can be awaited, so the log
       and the score go out together on keepalive requests and ff-scores
       waits a moment for the log to land (see THE RUN LOG in ff-scores.js). */
    function reportRun(theRun, outcome, opts) {
        const o = opts || {};
        if (!theRun || !runStartedAt) return;
        const levels = runLevels(theRun, outcome);
        const done = o.settled || null;
        const points = done ? done.points : theRun.score();
        const cleared = done ? done.cleared : theRun.cleared();
        const log = recordRun(theRun, outcome, levels, points, o.unloading, done);
        if (runSubmitted) return;
        runSubmitted = true;
        submitRun(cleared, points, o.endedAt || 0, {
            rounds: scoredRounds(levels),
            ids: (theRun.levels || []).map(l => String((l && l.id) || "")),
            /* And the VERSION of each, as ff-levels.js served it: the board
               judges every round by the level as it was played, so an owner
               editing one mid-run does not refuse this run for numbers it
               never saw (see LEVELS AS PLAYED in ff-scores.js). A level from
               before versions has no rev, which is version 0. */
            revs: (theRun.levels || []).map(l => (l && Number.isInteger(l.rev) && l.rev >= 0 ? l.rev : 0)),
            log, unloading: !!o.unloading
        });
    }

    /* Returns the log as sent, { payload, state, done }: `done` settles when
       it has been ANSWERED (or has given up), which submitRun waits on — the
       board looks the log up. Null when there is none. */
    function recordRun(theRun, outcome, levels, points, unloading, settled) {
        if (!theRun || runRecorded || !runStartedAt) return null;
        runRecorded = true;
        // A run the console has had its hands on is nobody's result — see
        // debugTainted. Not logged either: it would skew the level stats.
        // A level-select run is practice, and the same applies.
        if (debugTainted || practiceFrom !== null) return null;

        /* THE LAST ROUND'S LIFE (29 Nov 2026, the bug scan). A settled run is
           logged as its last round ends (settleRun), before `advance` has
           taken the life that round lost or paid the one a tenth clear earns,
           so a run lost on its last life went to the Warren as "2 spent,
           1 left". Counted here as `advance` is about to count it (see
           `settled` in js/room-game.js); after `advance` there is no game in
           hand and the run's own numbers already say it. */
        let livesSpent = theRun.livesSpent || 0, livesWon = theRun.livesWon || 0, livesLeft = theRun.lives || 0;
        if (settled && theRun.game) {
            if (settled.result === "lost") { livesSpent++; livesLeft = Math.max(0, livesLeft - 1); }
            else if (settled.cleared % Game.LIFE_EVERY === 0) { livesWon++; livesLeft++; }
        }

        const payload = {
            outcome,
            cleared: theRun.cleared(),
            points,
            ms: Math.round(gameNow() - runStartedAt),
            livesSpent,
            livesWon,
            livesLeft,
            levels,
            /* THE RUN'S TOKEN, so the board can find this row: a score is
               only taken if the run log for the same token agrees with it,
               level for level. Null for a run whose token never came back,
               which is logged as it always was and simply never scored. */
            run: runPass && runPass.token,
            /* THE NAME IN THE BOX, so a signed-out run is somebody rather than
               another tally on one "Anonymous" line. `state.name` is only ever
               set from a lookup Habbo ANSWERED — a refused name clears it — so
               an honest client sends a real Origins habbo here or nothing.

               The server cannot know that, and does not pretend to: it checks
               the shape and treats the value as the player's own claim. It is
               never a login, never ranks anybody, and never leaves the admin
               panel. The leaderboard still takes its name from the Discord
               session alone, which is what stopped this field being a stored
               XSS hole the last time it existed (see ff-scores.js). */
            habbo: state.name || null,
            // Which hotel that habbo is on (30 Sept 2026): the same name on
            // Origins ES is somebody else. Null with no name.
            hotel: state.name ? state.nameHotel : null,
            w: window.innerWidth,
            h: window.innerHeight,
            touch: navigator.maxTouchPoints > 0
        };

        /* THE TOKEN MAY STILL BE ON ITS WAY, on a slow connection — the
           request goes out as Play is pressed and is not awaited. Waited for
           here unless the page is going away, when nothing can be; a log sent
           without it would be a run the board could never find. */
        const log = { payload, state: "out", done: null };
        const pass = runPass;
        const send = () => sendRunLog(payload).then((state) => { log.state = state; });
        /* Renewed first if it is running out (RENEWING). Still dead after
           that, a log the board will want waits for tryRun, which sends it
           once the run is renewed; one it won't goes as it is. */
        const wanted = (settled ? settled.cleared : theRun.cleared()) > 0;
        const ready = async () => {
            if (runToken && pass && !pass.token) await runToken;
            const got = passDue(pass) ? await renewPass(pass) : "ok";
            payload.run = (pass && pass.token) || null;
            if (wanted && (got === "later" || got === "signed-out") && passOver(pass)) { log.state = "lost"; return; }
            return send();
        };
        log.done = !unloading && pass && ((!pass.token && runToken) || passDue(pass)) ? ready() : send();
        return log;
    }

    function sendRunLog(payload) {
        const body = JSON.stringify(payload);
        /* A KEEPALIVE FETCH, so a run that ends because the tab is closing
           still arrives — an ordinary fetch is cancelled when the page goes
           away, which is the exact moment an abandoned run needs reporting.
           It used to be sendBeacon first, which is as durable but answers
           nothing; the board now waits for the log (it looks the row up by
           token), so this has to be a request whose END can be seen. The
           beacon stays as the fallback for a browser that refuses the fetch
           outright. There is no failure path worth telling the player about:
           a missing row in a statistics panel is not news to them.
           How it went is answered, though (18 Dec 2026, the bug scan), since
           without it the board takes no score: "in" (a duplicate too),
           "refused" (it never will be), or "lost", which tryRun sends again. */
        const url = "/.netlify/functions/ff-runs";
        const ctl = typeof AbortController === "function" ? new AbortController() : null;
        const timer = ctl ? setTimeout(() => ctl.abort(), 10000) : 0;
        try {
            return fetch(url, {
                method: "POST", credentials: "same-origin", keepalive: true,
                headers: { "Content-Type": "application/json" }, body,
                ...(ctl ? { signal: ctl.signal } : {})
            }).then(async (res) => {
                if (res.status >= 500 || res.status === 408 || res.status === 429) return "lost";
                if (res.status !== 200) return "refused";
                const d = await res.json().catch(() => null);
                return !d ? "lost" : d.recorded || d.reason === "duplicate" ? "in" : "refused";
            }).catch(() => "lost").finally(() => clearTimeout(timer));
        } catch (e) {
            clearTimeout(timer);
            try {
                if (navigator.sendBeacon) navigator.sendBeacon(url, new Blob([body], { type: "application/json" }));
            } catch (e2) { /* private mode, a blocked beacon, no network */ }
            return Promise.resolve("lost");
        }
    }

    /* The tab closing mid-round is an abandoned run like any other.

       EXCEPT WHEN THE PAGE IS ONLY BEING PUT AWAY. `persisted` is true when
       the browser is keeping the page whole in its back/forward cache - the
       player followed a link, or went Back, and pressing Forward will put them
       straight back into the round, frozen exactly where it was (the tab was
       hidden, so the clock stopped with it). Reporting that as abandoned set
       runRecorded, and when the run then really ended the ending was dropped
       as a duplicate: the log said "quit" about a run that was won.

       So a persisted pagehide records nothing. The cost is a page the browser
       later evicts from the cache without ever showing it again - that run goes
       unreported, the same as a crashed tab. One missing row is the lesser
       fault; a wrong one poisons the panel's numbers for a run that finished. */
    /* A RUN WHOSE RESULT IS ALREADY SETTLED is not abandoned by closing the
       tab on it: the last round ended, the panel said so, and the player
       simply did not press the button. It is logged as what it was. */
    /* AND IT GOES TO THE BOARD AS WELL AS THE LOG, the same as Quit — see
       reportRun. A settled run was already submitted when it settled, and
       runSubmitted keeps this from sending it twice. */
    window.addEventListener("pagehide", (ev) => {
        if (ev.persisted) return;
        /* A score still waiting on the log goes NOW - see unsentScore. First,
           and whatever `run` is: it belongs to a run that already settled. */
        flushUnsentScore();
        if (!run) return;
        const done = run.settled();
        reportRun(run, done ? (done.result === "finished" ? "won" : "lost") : "abandoned",
            { settled: done, endedAt: roundEndedAt || 0, unloading: true });
    });

    /* ---- THE RUN TOKEN, asked for when Play is pressed.

       ff-scores.js will only put a run on the board if it comes back with the
       token issued at its start — that is how the server knows the run took
       as long as it says (see THE RUN TOKEN there). Asked for without being
       awaited, so Play is never held up by it, and a failure is simply a
       null: the game plays exactly the same, and the run goes unentered.

       `runToken` is the promise, not the answer, so a run that ends before
       the request has come back (it cannot, realistically, but a stalled
       connection is a stalled connection) still waits for it. */
    let runToken = null;
    /* The same token once it has come back, and as last renewed — for the
       places that cannot wait on a promise: the run log's body, and anything
       sent from pagehide, where an await may never get its turn. One object a
       run, null for practice: { token, got, due, no, heard } (RENEWING). */
    let runPass = null;

    /* RENEWING (26 Dec 2026, the bug scan; the owner's yes), as Pura Panic
       does (js/pura-panic.js). A token is good for three hours, so a run left
       paused for longer couldn't go on the leaderboard. Now, with a quarter
       of an hour left, it is quietly renewed: while the page is open
       (keepPassFresh), when it comes back from sleep, and before the log and
       the score go. The same run, for up to a day from its start (renewRun in
       ff-scores.js). One that fails is asked for again, and the run goes on
       either way. When a token runs out is reckoned from when this page was
       given it, so a computer clock that is out does not matter. */
    const RENEW_AHEAD = 15 * 60 * 1000;
    const RENEW_LIMIT_MS = 10000;

    // A token's claims, read and never trusted (the server checks everything).
    function tokenClaims(token) {
        try {
            const c = JSON.parse(atob(String(token).split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
            return c && typeof c === "object" ? c : null;
        } catch (e) { return null; }
    }
    // When it runs out, on this computer's clock.
    function passEnds(p) {
        const c = tokenClaims(p.token);
        if (!c || !Number.isFinite(c.exp)) return Infinity;
        return p.got && Number.isFinite(c.iat) ? p.got + (c.exp - c.iat) * 1000 : c.exp * 1000;
    }
    const passOver = (p) => Boolean(p && p.token) && (p.due === true || passEnds(p) <= Date.now());
    const passDue = (p) => Boolean(p && p.token && !p.no) && (p.due === true || passEnds(p) - Date.now() < RENEW_AHEAD);

    /* "ok" with a fresh token; "no", and never asked again; "signed-out" of
       the account it was started on; "later" for anything that may pass. */
    function renewPass(p) {
        if (p.renewing) return p.renewing;
        const ask = (async () => {
            const ctl = typeof AbortController === "function" ? new AbortController() : null;
            const timer = ctl ? setTimeout(() => ctl.abort(), RENEW_LIMIT_MS) : 0;
            p.heard = false;
            try {
                const res = await fetch("/.netlify/functions/ff-scores?action=renew", {
                    method: "POST", credentials: "same-origin",
                    headers: { "Content-Type": "application/json" },
                    ...(ctl ? { signal: ctl.signal } : {}),
                    body: JSON.stringify({ run: p.token })
                });
                const d = await res.json().catch(() => null);
                p.heard = true;
                if (res.ok && d && typeof d.token === "string" && d.token) {
                    p.token = d.token; p.got = Date.now(); p.due = false;
                    // The last of its day: there is no more to ask for.
                    if (passEnds(p) - Date.now() < RENEW_AHEAD) p.no = "too-old";
                    return "ok";
                }
                if (res.status === 403) { p.no = "refused"; return "no"; }
                if (!res.ok || !d) return "later";
                // A server from before renewing answers something else: sent as it is, then.
                if (d.token !== null) return "no";
                if (d.reason === "signed-out") return "signed-out";
                // Shut, it may open again; anything else is its last word.
                if (d.reason === "closed") return "later";
                p.no = d.reason || "unavailable";
                return "no";
            } catch (e) { return "later"; }
            finally { clearTimeout(timer); }
        })();
        p.renewing = ask;
        ask.finally(() => { p.renewing = null; });
        return ask;
    }

    // Once a minute, and as the page comes back to the front or the connection does.
    function keepPassFresh() {
        const look = () => { if (run && !runSubmitted && passDue(runPass)) renewPass(runPass); };
        setInterval(look, 60000);
        document.addEventListener("visibilitychange", () => { if (!document.hidden) look(); });
        window.addEventListener("pageshow", look);
        window.addEventListener("online", look);
    }

    // Once per run: the board is told when the result settles, and only then.
    let runSubmitted = false;
    /* A LEVEL-SELECT RUN (25 Oct 2026): the index it started from, or null for
       an ordinary run from level one. Such a run is practice — it starts
       wherever the player liked, so it is nobody's result — and it sends
       nothing: no run token, no run log, no score. See openSelector. */
    let practiceFrom = null;
    /* A SCORE THAT HAS BEEN DECIDED BUT NOT YET SENT: { body, sent }, or null.

       submitRun waits — for the token, then for up to LOG_WAIT_MS on the run
       log — before it sends the score, and runSubmitted is set before it
       starts. So a tab closed on the last round's panel during that wait
       (which is exactly when people close it: the run is over) lost the
       score outright. pagehide came round, reportRun saw runSubmitted, and
       returned; the await it was waiting on never got its turn. The run's
       best result of the evening was simply never sent.

       So the body is kept here from the moment it is known, and pagehide
       sends it at once if it is still here, the same way the unloading path
       sends everything: keepalive, with the token as it stands. `sent` is
       shared with submitRun, so whichever gets there first is the only one
       that sends. */
    let unsentScore = null;

    function flushUnsentScore() {
        const p = unsentScore;
        if (!p || p.sent) return;
        p.sent = true;
        unsentScore = null;
        try {
            fetch("/.netlify/functions/ff-scores", {
                method: "POST", credentials: "same-origin", keepalive: true,
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ ...p.body, run: (p.pass && p.pass.token) || null })
            }).catch(() => {});
        } catch (e) { /* a browser that refuses keepalive; nothing else can be done now */ }
    }

    /* WHEN RUNS START TO COUNT, if this run began before they do: the token
       says so (see ?action=start in ff-scores.js) when the game's switch has
       been opened ahead of its launch date. The board refuses such a run at
       its end with the same date, and the page says "Runs count from …"
       rather than that the game is not open — which the player, having just
       played it, knows to be false. */
    let runCountsFrom = null;
    const RUN_START_MS = 25000;

    function requestRunToken() {
        runCountsFrom = null;
        /* Given up on after RUN_START_MS (22 Dec 2026): unanswered, the results
           waited on it without a word. Without a token the run isn't scored, so
           it is far longer than an answer takes. */
        const stop = window.AbortController ? new AbortController() : null;
        const timer = stop ? setTimeout(() => stop.abort(), RUN_START_MS) : 0;
        return fetch("/.netlify/functions/ff-scores?action=start", {
            method: "POST", credentials: "same-origin", signal: stop ? stop.signal : undefined
        })
            .then(r => (r.ok ? r.json() : null))
            .then(d => {
                if (d && typeof d.countsFrom === "string") runCountsFrom = d.countsFrom;
                return d && typeof d.token === "string" ? d.token : null;
            })
            .catch(() => null)
            .then(t => { clearTimeout(timer); return t; });
    }

    /* The launch as the player's own clock reads it: a moment, not a day,
       since the switch and the date can be hours apart on the same one. */
    function countsFromText(iso) {
        const d = new Date(Date.parse(iso));
        if (isNaN(d.getTime())) return null;
        return d.toLocaleString("en-GB", {
            weekday: "long", day: "numeric", month: "long",
            hour: "2-digit", minute: "2-digit", timeZoneName: "short"
        });
    }

    /* SUBMITTED THE MOMENT THE RESULT IS KNOWN, not when a button is pressed.

       It used to go from nextRound, so it only happened if the player pressed
       "Finish the run" or "See how you did". Somebody who read the round-end
       panel and closed the tab had played a whole run and was not on the
       board. The tick calls this as every round ends; it does nothing until
       RoomGame's `settled` says the run cannot go on, and nothing twice. */
    /* AND THE LOG GOES WITH IT, at the same moment. It used to wait for the
       button after the last round, but the board now checks the score
       against the log (see reportRun), so the log has to be there first. */
    function settleRun() {
        if (!run || runSubmitted) return;
        const done = run.settled();
        if (!done) return;
        reportRun(run, done.result === "finished" ? "won" : "lost", { settled: done });
    }

    /* How long the board waits for the run log to be answered before it
       sends the score anyway. ff-scores.js waits a little for the log in its
       turn, so this only has to cover the ordinary case. */
    const LOG_WAIT_MS = 5000;

    // `endedAt` is the game-clock moment the run's last round ended, for a
    // caller that runs later than that (Quit, pressed on the round-end panel).
    /* `extra` carries what reportRun worked out: the rounds the score is made
       of, the ids of the levels this run was dealt (the server checks the
       rounds against THOSE, not against whatever is published by the time
       the run ends), and the log's promise. */
    async function submitRun(levelsCleared, points, endedAt, extra) {
        const x = extra || {};
        if (!runStartedAt) return;
        /* THE CONSOLE TOUCHED THIS PAGE, so this run is not a result. See
           debugTainted — said plainly rather than silently dropped, so the
           owner testing with ?debug is not left wondering why the board did
           not move. */
        if (debugTainted) {
            boardSays("This run was played with the debug console open, so it stays off the leaderboard.", false);
            return;
        }
        if (practiceFrom !== null) {
            boardSays("Level-select runs are practice, so they stay off the leaderboard.", false);
            return;
        }
        /* A run that cleared nothing still ENDED, and the player is owed the
           same sentence as anyone else. The board will not take it — it ranks
           runs, and this one got nowhere — so say that rather than nothing,
           which reads exactly like a leaderboard that broke. */
        if (!levelsCleared) {
            boardSays("No levels cleared, so there is nothing to put on the board yet.", false);
            return;
        }
        /* The same clock as ever — game time since Play, pauses taken out —
           read as the last round ends rather than at the button, so the time
           spent reading the round-end panel is no longer counted. */
        const ms = Math.round((endedAt || gameNow()) - runStartedAt);
        // This run's token. If a new run starts while it is out, the answer
        // below belongs to the old one and is dropped rather than written
        // over the new run's panel.
        const tokenFor = runToken, pass = runPass;
        /* THE SCORE, READY TO GO, held where pagehide can reach it — see
           unsentScore. Put there before the first await, because it is the
           awaits that the tab can close during. */
        const pending = {
            body: {
                levels: levelsCleared, ms, points, run: null,
                rounds: x.rounds || [], ids: x.ids || [], revs: x.revs || [],
                /* The hotel of the habbo worn (30 Sept 2026), one of three
                   fixed codes - the name itself still stays off this
                   request (see below). Null with no name. */
                hotel: state.name ? state.nameHotel : null
            },
            sent: false,
            /* THIS run's token, as soon as it is known — not runPass at
               the moment of sending, which belongs to whatever run is
               current by then. */
            pass
        };
        unsentScore = pending;
        /* Unloading, nothing may be awaited before the request is made: the
           page can be gone before an await's turn comes round. The token is
           long back by then in practice, so the settled copy is used. */
        // Said if there is a wait at all, and taken off if nothing below says how it went.
        const SENDING = "Sending this run…";
        const waiting = x.unloading ? 0 : setTimeout(() => { if (runToken === tokenFor && !boardLine) boardSays(SENDING, false); }, 600);
        const sent = () => { clearTimeout(waiting); if (runToken === tokenFor && boardLine && boardLine.text === SENDING) boardSays("", false); };
        if (!x.unloading && tokenFor) await tokenFor;
        const token = pass && pass.token;
        /* The log first, bounded: the board looks the log up by token and
           refuses a score whose log disagrees, so sending the score ahead of
           it would only make the server wait. A log that never answers does
           not hold the score up past LOG_WAIT_MS. */
        if (!x.unloading && x.log) {
            await Promise.race([x.log.done, new Promise(r => setTimeout(r, LOG_WAIT_MS))]);
        }
        // The tab began closing during the wait, and pagehide sent it.
        if (pending.sent) { sent(); return; }
        pending.sent = true;
        if (unsentScore === pending) unsentScore = null;
        // Kept until the board answers for good, and sent again if it has to be (KEPT UNTIL THE BOARD ANSWERS).
        const held = {
            body: { ...pending.body, run: token }, points, levelsCleared, ms,
            at: Date.now(), who: whoNow(), log: x.log || null, tries: 0, pass, closing: !!x.unloading
        };
        let failed = false;
        const say = (out) => {
            const { res } = out, data = out.data || {};
            // Still this run's, and its panel the one up: otherwise the title says how a failed one went.
            const panel = document.getElementById("ff-runend");
            const current = runToken === tokenFor;
            if (out.again && token) {
                failed = true;
                const line = notSavedYet(out, "this run");
                titleSays(notSavedYet(out, "that run"), () => {
                    titleSays("Sending that run again…");
                    const play = document.getElementById("ff-title-play");
                    if (play) play.focus({ preventScroll: true });
                    sendAgain();
                });
                if (!current) return;
                status(line, "bad");
                boardSays(line, false, () => {
                    boardSays("Sending this run again…", false);
                    // The button pressed is gone with its line.
                    const go = document.getElementById("ff-runend-again");
                    if (go) go.focus({ preventScroll: true });
                    sendAgain();
                });
                return;
            }
            // Nothing to send again without a token, and no answer to read below.
            if (!res) {
                if (!current) return;
                const line = "Couldn't reach the leaderboard. This run wasn't saved.";
                status(line, "bad");
                boardSays(line, false);
                return;
            }
            if (failed) {
                if (current && panel && !panel.hidden) titleSays("");
                else sayOnTitle(held)(out);
            }
            /* Kept from the answer on, not only by this panel's own Sign in
               (26 Dec 2026, the second scan): signing in from the site's
               header, or a reload, lost it. A sign-in in this tab sends it. */
            if (data.reason === "signed-out" && token) keepRun(held);
            if (!current) return;
            /* KEPT, BUT ON NO BOARD (10 Oct 2026; `hidden` in ff-scores.js).
               A player without a nickname has their best stored and shown on
               neither board until they choose one, so "On the board" and "a
               new best this week" were both untrue. Said before those, and
               without data.best's name, which the server leaves out. */
            if (data.hidden === "no-nick" && (data.recorded || data.tournamentRecorded || data.reason === "not-your-best")) {
                const line = data.recorded
                    ? `${points.toLocaleString("en-GB")} points, ${levelsCleared} cleared in ${asClock(ms)}. Set a nickname to appear on the leaderboard.`
                    : `${points.toLocaleString("en-GB")} points. Set a nickname to appear on the leaderboard.`;
                status("Set a nickname to appear on the leaderboard.", "busy");
                boardSays(line, false);
            } else if (data.recorded) {
                const line = `On the board: ${points.toLocaleString("en-GB")} points, ${levelsCleared} cleared in ${asClock(ms)}.`;
                status(line, "good");
                boardSays(line, false);
                refreshBoard();
            } else if (data.reason === "signed-out") {
                status("Sign in with Discord to save runs to the leaderboard.", "bad");
                // Without a token there is nothing the board could take later.
                runToCarry = token ? held : null;
                boardSays(token
                    ? `to put this run, ${points.toLocaleString("en-GB")} points, on the leaderboard.`
                    : "to put your next run on the leaderboard.", true);
            } else if (data.reason === "not-your-best" && data.tournamentRecorded) {
                /* Short of the all-time best, but the week's board took it
                   (30 Sept 2026; tournamentRecorded in ff-scores.js). That
                   is a run on a board, so it is said as one and the board
                   redrawn — not "your best still stands". */
                const line = `${points.toLocaleString("en-GB")} points: a new best this week. Your all-time best, ${Number((data.best && data.best.points) || 0).toLocaleString("en-GB")}, still stands.`;
                status(`New best this week: ${points.toLocaleString("en-GB")} points.`, "good");
                boardSays(line, false);
                refreshBoard();
            } else if (data.reason === "not-your-best" && data.best) {
                boardSays(`${points.toLocaleString("en-GB")} points. Your best, ${Number(data.best.points || 0).toLocaleString("en-GB")}, still stands.`, false);
                /* A run that did not beat your own said NOTHING, which reads
                   exactly like a leaderboard that failed to save. Say what is
                   still standing instead. */
                status(`Not your best: ${Number(data.best.points || 0).toLocaleString("en-GB")} points still stands.`, "busy");
            } else if (data.reason === "closed") {
                /* An admin testing the game while it is shut. The server keeps
                   those runs off the public board; this just says so plainly.
                   OR the game open ahead of its launch date, when the server
                   says from when runs count — see runCountsFrom. */
                const from = countsFromText(data.countsFrom || runCountsFrom || "");
                boardSays(from
                    ? `Runs count from ${from}, so this one stays off the leaderboard.`
                    : "The game isn't open yet, so this run stays off the leaderboard.", false);
            } else if (data.reason === "no-run-token" || data.reason === "stale-run"
                || data.reason === "no-run-log") {
                /* The start request never came back (or the run is a day old:
                   RENEWING). Nothing is broken and nothing is
                   lost from the game, so this is one quiet sentence, not an
                   error in the status bar. */
                boardSays("This run couldn't be entered on the leaderboard.", false);
            } else if (data.reason === "already-submitted") {
                // Only reachable by a duplicate send; the first answer stands,
                // or never came and the run was in all along (18 Dec 2026).
                if (held.tries > 1) {
                    boardSays("This run has already been sent to the leaderboard.", false);
                    refreshBoard();
                }
            } else if (res.status === 403 && (data.banned || data.nickRequired)) {
                /* Banned, or the nickname the admins asked to change (29
                   Sept 2026). The run has ended by now, so the window that
                   says why (Account.writeRefused in js/account.js) opens
                   over the round-end panel rather than over play, and the
                   board line says plainly the run did not go on. */
                boardSays("This run couldn't be entered on the leaderboard.", false);
                if (window.Account && typeof window.Account.writeRefused === "function") {
                    window.Account.writeRefused(403, data, "play");
                }
            } else if (res.status === 400 && data.error) {
                /* REFUSED, and the server says why - a run faster than the
                   furni can fall, more points than the levels pay. That is
                   the one answer a player can do nothing about, but it is
                   still an answer, and silence read as the board being down.
                   The reason is the server's own sentence, set as text. */
                const line = `The leaderboard refused this run: ${data.error}.`;
                status(line, "bad");
                boardSays(line, false);
            } else if (!res.ok) {
                const line = "The leaderboard couldn't save this run just now, so it wasn't recorded.";
                status(line, "bad");
                boardSays(line, false);
            }
        };
        function sendAgain() {
            const p = whoNow();
            if (held.who && p && p !== held.who) {
                // Left kept, for the account it was played on.
                const line = "run was played on another account, so it can't be saved to this one.";
                titleSays("That " + line);
                if (runToken === tokenFor) boardSays("This " + line, false);
                return;
            }
            sendHeld(held, say, false);
        }
        // Without a token the board can never take it, so there is nothing to send again.
        await sendHeld(held, say, Boolean(token));
        sent();
    }

    /* ---- between rounds

       What just happened, held still, with one button to go on. Works for a
       run of published levels and for the builder testing a single level —
       the difference is only what the button then does. */
    function showRoundEnd(now) {
        const box = document.getElementById("ff-round");
        if (!box || !game) return;
        // The round's own line is about the round that just ended.
        hideSay();

        const won = game.state === Game.WON;
        const prog = game.progress();
        const level = run ? run.level() : (Editor ? Editor.state.level : null);
        const secs = (level && level.rules && level.rules.seconds) || 0;
        const left = game.secondsLeft(now);
        const hasNext = Boolean(run && won && run.index + 1 < run.levels.length);
        /* The sting for how it went, then the level's tune from the next
           room while the result is read. The last level cleared plays its
           sting into the winning version, which showRunEnd starts. A round
           lost powers down into the sad version, lives left or not (27 Oct
           2026, the owner's: "instead of saying 'ROUND LOST' it should say
           'GAME OVER'", with the slow sad music and a powering-down sting). */
        if (!Editor) Sound.sting(won ? "clear" : "lost", won
            ? { track: Sound.levelTrack(), muffled: true } : { track: "sad" });

        document.getElementById("ff-round-title").textContent =
            won ? "Round complete" : "Game over";
        document.getElementById("ff-round-why").textContent = game.message || "";

        /* Seconds TAKEN rather than left: "you did it in 12s" is the number a
           player repeats, and the penalty is called out separately because
           otherwise it silently inflates that time with no explanation. */
        const taken = Math.max(0, secs - left - game.penalty);
        const rows = [
            ["Level", (level && level.name) || "-"],
            ["Seats", `${prog.done} of ${prog.total}`],
            ["Time", `${taken.toFixed(1)}s of ${secs}s`]
        ];
        if (game.penalty) rows.push(["Penalties", `+${game.penalty}s`]);
        // What the clock itself was worth — shown on its own line so a fast
        // round can be seen to have paid for being fast.
        if (game.speed) rows.push(["Speed bonus", `+${game.speed.toLocaleString("en-GB")}`]);
        /* Points, and the streak that earned them. The streak is shown even
           when it is short, because the number a player wants after a bad
           round is the one that tells them what went wrong — "best run: 3"
           after eleven seats says it plainly. */
        rows.push(["Points", (run ? run.score() : game.score).toLocaleString("en-GB")]);
        if (game.best > 1) rows.push(["Best streak", `${game.best} in a row`]);
        if (run) rows.push(["Levels cleared", String(run.cleared())]);
        /* LIVES, on a losing round, because the count shown here is the one
           BEFORE the loss is taken — advance() spends it, and advance does not
           run until the button is pressed. Saying "2 left" over a screen that
           still reads 3 would be a lie for as long as the screen is up, so it
           says what is about to happen instead. */
        /* And on a win that earns one back (30 Sept 2026), the same way
           round: advance() adds the life, so the count here is still the one
           before it. cleared() already includes this round - see room-game.js. */
        const earnsLife = Boolean(run && won && run.cleared() % Game.LIFE_EVERY === 0);
        if (run) {
            rows.push(["Lives", won
                ? earnsLife ? `${run.lives + 1}: one more for ${Game.LIFE_EVERY} cleared` : String(run.lives)
                : run.lives > 1
                    ? `${run.lives}: this costs one`
                    : "your last one"]);
        }

        const dl = document.getElementById("ff-round-stats");
        dl.innerHTML = "";
        for (const [k, v] of rows) {
            const dt = document.createElement("dt"); dt.textContent = k;
            const dd = document.createElement("dd"); dd.textContent = v;
            dl.append(dt, dd);
        }

        const go = document.getElementById("ff-round-go");
        // A loss the run can absorb is not the end of it: the button puts the
        // same level back up, and should say so.
        const retrying = Boolean(run && !won && run.lives > 1);
        go.textContent = hasNext ? "Next level"
            : won ? (run ? "Finish the run" : "Play again")
                : retrying ? "Try again"
                    : (run ? "See how you did" : "Try again");
        box.dataset.outcome = won ? "won" : "lost";
        box.hidden = false;
        /* THE FOCUS GOES WITH THE PANEL, as it does for the pause cover. It
           was left wherever it was - usually the canvas or the pause button,
           now underneath this - so a keyboard or screen-reader player had a
           result on screen and no way of knowing it was there or reaching
           its button without tabbing through the page. preventScroll for the
           reason given at the pause cover: the panel sits mid-room. */
        go.focus({ preventScroll: true });
    }

    const hideRoundEnd = () => {
        const box = document.getElementById("ff-round");
        if (box) box.hidden = true;
        roundEndedAt = 0;
    };

    /* ---- THE WHOLE RUN, level by level.

       A round's result cannot be recovered once the run has moved on — the
       score is folded into the bank and the next round is built over the top —
       so RoomGame.createRun freezes a summary as each one ends and this reads
       them back. Nothing is recomputed here.

       Every row is a level PLAYED. A run that fell over on level three has
       three rows, and the third is marked: "how far did I get" is the question
       this screen is answering, and an empty row for a level never reached
       would answer it worse than no row at all. */
    // `quit`: ended from the pause menu's Submit & Quit, which says so.
    /* `levels`, there, is the list the board was sent (runLevels), the round
       walked out of included. From results alone the HUD said 22, the Total 0
       and the table was empty, while the board got the 22. */
    function showRunEnd(theRun, cleared, quit, levels) {
        const box = document.getElementById("ff-runend");
        if (!box || !theRun) return;
        if (quit) Sound.music("ambient");
        else if (cleared) Sound.music("win");
        else Sound.sting("over", { track: "sad" });
        // submitRun's verdict, if it has answered already - it is sent as the
        // last round ends, before this panel exists. Blank until then, and
        // never the last run's: startRound clears it. See boardLine.
        renderBoardLine();
        const rows = levels || theRun.results || [];

        document.getElementById("ff-runend-title").textContent =
            cleared ? "Run complete" : "Run over";
        box.dataset.outcome = cleared ? "won" : "lost";

        const last = rows[rows.length - 1];
        /* `rows.length` counts attempts, and a retried level is two of them.
           "All 11 levels cleared" after a ten-level run is the kind of wrong
           that makes a player distrust the rest of the table. */
        const won = theRun.results.filter(r => r.won).length;
        const spent = theRun.livesSpent || 0;
        const whyLost = (w) => (w === "restart" ? "restarted" : "out of time");
        document.getElementById("ff-runend-why").textContent = quit
            ? `Quit on ${(theRun.level() || {}).name || "this level"}: ${won} ${won === 1 ? "level" : "levels"} cleared.`
            : cleared
            ? `All ${won} ${won === 1 ? "level" : "levels"} cleared` +
              (spent ? `, and ${spent === 1 ? "a life" : spent + " lives"} spent getting there.` : ".")
            : last
                ? `${last.name}: ${whyLost(last.why)}, and no lives left.`
                : "";
        if (quit) document.getElementById("ff-runend-title").textContent = "Run ended";
        /* Lost (not quit, not won): said to the homepage around this frame,
           or this page on its own (the GTA skin's WASTED, 19 Nov 2026). */
        if (!quit && !cleared) {
            try {
                const host = window.parent !== window ? window.parent.document : document;
                host.dispatchEvent(new CustomEvent("mazerats:game-over", { detail: { game: "Fallin' Furni", line: `${won} ${won === 1 ? "level" : "levels"} cleared` } }));
            } catch (e) { /* another site's frame, or an old browser */ }
        }

        const tbody = document.getElementById("ff-runend-rows");
        tbody.innerHTML = "";
        let seats = 0, seatsOf = 0, seconds = 0, points = 0, streak = 0;

        for (const r of rows) {
            /* A RETRIED ROUND IS IN THE TABLE BUT NOT IN THE TOTALS. It was
               never banked — the level was played again and paid for again —
               so adding its points here would report a score the player was
               never given, and the seats and seconds belong to an attempt
               that was overwritten. It stays as a row because "this is where
               a life went" is exactly what this screen is for. */
            if (!r.retried) {
                seats += r.seats; seatsOf += r.seatsOf;
                seconds += r.seconds; points += r.points;
                if (r.streak > streak) streak = r.streak;
            }

            const tr = document.createElement("tr");
            if (!r.won) tr.className = r.retried ? "is-lost is-retried" : "is-lost";
            const cells = [
                r.name,
                `${r.seats}/${r.seatsOf}`,
                // The penalty is inside the clock either way; saying so is the
                // difference between "I was slow" and "I sat on the wrong one".
                r.penalty ? `${r.seconds.toFixed(1)}s +${r.penalty}s` : `${r.seconds.toFixed(1)}s`,
                r.streak > 1 ? String(r.streak) : "-",
                // Struck through rather than blank: a player should see what
                // the attempt was worth AND that it was not kept.
                r.retried ? "-" : r.points.toLocaleString("en-GB")
            ];
            cells.forEach((text, i) => {
                const cell = document.createElement(i === 0 ? "th" : "td");
                if (i === 0) cell.scope = "row";
                cell.textContent = text;
                tr.appendChild(cell);
            });
            tbody.appendChild(tr);
        }

        /* "BANKED", NOT "TOTAL", WHEN A TRY WAS REPLAYED (20 Nov 2026, the
           scan). Three lost tries at Level 1 showed three 20.0s rows over a
           "Total 0/7 20.0s", which read as wrong: the sum is of the rounds
           kept, so the row says so whenever a retried row sits above it. */
        const totalCell = document.getElementById("ff-runend-seats");
        const totalLabel = totalCell && totalCell.previousElementSibling;
        if (totalLabel) {
            const anyRetried = rows.some(r => r.retried);
            totalLabel.textContent = anyRetried ? "Banked" : "Total";
            if (anyRetried) totalLabel.title = "The tries that were kept: a level played again counts once, its last try";
            else totalLabel.removeAttribute("title");
        }
        document.getElementById("ff-runend-seats").textContent = `${seats}/${seatsOf}`;
        document.getElementById("ff-runend-time").textContent = `${seconds.toFixed(1)}s`;
        document.getElementById("ff-runend-streak").textContent = streak > 1 ? String(streak) : "-";
        /* THE LIFE BONUS. `points` above is the sum of the banked rounds, and
           run.score() is that same sum plus this — so it is added here rather
           than recomputed, and the two figures cannot drift apart. */
        const bonus = theRun.bonus || 0;
        const bonusRow = document.getElementById("ff-runend-bonus-row");
        if (bonusRow) {
            bonusRow.hidden = !bonus;
            if (bonus) {
                document.getElementById("ff-runend-bonus-label").textContent =
                    `${theRun.lives} ${theRun.lives === 1 ? "life" : "lives"} left`;
                document.getElementById("ff-runend-bonus").textContent = "+" + bonus.toLocaleString("en-GB");
            }
        }
        document.getElementById("ff-runend-points").textContent = (points + bonus).toLocaleString("en-GB");

        box.hidden = false;
        // Onto its primary button, for the same reason as showRoundEnd - and
        // this panel replaces that one, whose button just vanished from under
        // the focus.
        const again = document.getElementById("ff-runend-again");
        if (again) again.focus({ preventScroll: true });
    }

    function hideRunEndPanel() {
        const box = document.getElementById("ff-runend");
        if (box) box.hidden = true;
    }

    /* THE TITLE SCREEN'S OWN SCALE (30 Sept 2026). The hotel view draws its
       falling furni at RoomIso's tile size, and RoomIso keeps whatever the
       last round set: after the Library - the one half-scale room - the
       thrones behind the logo fell at half size until the next round. So the
       default layout goes back up before the lobby is reset. applyLayout
       rather than Iso.setLayout, so the page's own idea of the room (and the
       figure's sprite size) goes back with it. */
    function restoreTitleLayout() {
        const L = window.RoomLayouts;
        if (L && L.DEFAULT) applyLayout(L.DEFAULT);
        else if (Iso.setLayout) Iso.setLayout(null);
    }

    function hideRunEnd() {
        hideRunEndPanel();
        // Back to the hotel view; no room is kept behind the title.
        restoreTitleLayout();
        if (Lobby) Lobby.reset();
        showTitle();
        dirty = true;
    }

    /* The ONE place a run moves between levels.

       `game` is repointed at the run's new round. Missing that is what broke
       level two: `run.advance` builds the next game inside the run, and the
       page went on drawing and ticking the finished one. */
    function nextRound() {
        const now = gameNow();
        hideRoundEnd();

        if (!run) {
            // The builder testing one level, or a player replaying it.
            startRound().catch(e => status(`Couldn't start the round: ${e.message}`, "error"));
            return;
        }

        // Before advance, which lets go of the round `settled` reads. A no-op
        // when the tick has already sent it, which it will have.
        settleRun();
        const what = run.advance(now);
        /* "retry" is a LOST round the run absorbed with a life. The same level
           is put back up, so this is the "next" path with a different sentence
           — the one thing the player needs told is what it cost. */
        if (what === "next" || what === "retry") {
            game = run.game;
            const earned = what === "next" &&
                run.livesWon && run.cleared() % Game.LIFE_EVERY === 0;
            /* Set BEFORE beginLevel, which starts the loader that reads it.
               loadRoom only takes it after the loader's own await, so after
               would work today - but "works because of a timing" is how the
               last three bugs in this file were made. */
            pendingCallout = what === "retry" ? { kind: "lost" }
                : earned ? { kind: "won" } : null;
            beginLevel(run.level());
            /* And in words, on the player's own line, for how many are left -
               which a "-1" does not say - and for a screen reader, which the
               callout (a picture of a heart) is hidden from. */
            if (what === "retry") {
                tell(`A life gone: ${run.lives} left. ${run.level().name} again.`, "bad");
            } else if (earned) {
                tell(`${run.progressLabel()}: an extra life for ${Game.LIFE_EVERY} cleared.`, "good");
            } else {
                status(run.progressLabel(), "good");
            }
        } else {
            if (what === "finished") status("Every round cleared.", "good");
            else status("Run over.", "bad");
            /* THE BOARD HAS ALREADY BEEN TOLD. settleRun sent the run as its
               last round ended (see there); the call above, before advance,
               is only the backstop for a run that got here some other way.
               The verdict is held in boardLine, so showRunEnd shows it
               whichever of the two finished first.

               The breakdown is shown BEFORE the run is thrown away — it is the
               only thing holding the per-round summaries. The title screen
               comes back when the player closes it. */
            showRunEnd(run, what === "finished");
            // A no-op when settleRun has already reported it, which it will have.
            reportRun(run, what === "finished" ? "won" : "lost");
            game = null; run = null;
        }
        renderHud(now);
        dirty = true;
    }

    /* ---- LOADING A ROOM, the way the client does.

       hh_room.cct puts up `room_loader.window` — a small box holding
       `gen_loaderbar` and `general_loader_text`, the text being "Loading room"
       — while the room's casts come down, and takes it away when they are
       there. Ours has the same job and the same shape: the pieces of the level
       are already requested, and this waits for them with something to look at
       rather than letting the room fill in under the player.

       THE CLOCK DOES NOT RUN WHILE IT IS UP. `loading` freezes the tick the
       same way a hidden tab does, and the time spent is added to `pausedFor`
       afterwards, so a round that took two seconds to load still starts with
       its full time on it. Both halves are needed: without the freeze the
       first furni falls behind the loader; without the pause the round is
       short by however long the load took. */
    let loading = false;
    /* A tile tapped while `loading` was up - see the canvas click handler.
       Walked to once the clock is running again, never before. */
    let queuedTap = null;
    /* What the next count-in should open with, if anything: a life lost or a
       life won, set by nextRound as it puts the next room up. See lifeBeat. */
    let pendingCallout = null;

    /* THE MOMENT THE CLOCK STARTS AGAIN, whichever way the freeze ended - the
       count-in finishing, or the loader failing and the game going on without
       it. A queued tap is walked to only when nothing else is still holding
       the clock (a hidden tab, the rotate gate, the pause cover): walked to
       while frozen, its step would be stamped on a clock about to be wound back
       again, which is the very jump the queue exists to prevent. */
    function releaseQueuedTap() {
        const t = queuedTap;
        queuedTap = null;
        if (!t || frozen() || !game || game.state !== Game.RUNNING) return;
        walkTo(t.x, t.y);
    }

    const loaderEls = {};

    function roomLoader(on, fraction) {
        if (!loaderEls.root) {
            loaderEls.root = document.getElementById("ff-loader");
            loaderEls.fill = document.getElementById("ff-loader-fill");
            loaderEls.text = document.getElementById("ff-loader-text");
        }
        if (!loaderEls.root) return;
        loaderEls.root.hidden = !on;
        if (loaderEls.fill) {
            loaderEls.fill.style.width = `${Math.round(Math.max(0, Math.min(1, fraction || 0)) * 100)}%`;
        }
    }

    /* The bar has to be honest AND it has to move, and those pull opposite
       ways. Three terms settle it:

         ready   how many of the room's sprites are actually in
         paced   elapsed against a typical load, so a slow one still creeps
                 rather than sitting at whatever fraction arrived first
         sweep   elapsed against the minimum dwell, which CAPS the other two

       The cap is the part worth having. Coming back to a room whose furni is
       already in memory, `ready` is 1 on the first frame, and a bar that hits
       100% in 70ms and then sits there for the rest of the dwell reads as a
       flicker rather than a load. Capping it makes the bar fill over the
       dwell, and it still cannot reach the end before the room really is
       there, because `ready` holds it back when there is something to wait
       for. */
    const LOADER_MIN_MS = 420;          // long enough to read, short enough not to grate
    const LOADER_PACE_MS = 1400;

    /* When the loader's freeze opened, while it is open, so the failure path
       in beginLevel can close it. That path set `loading = false` and never
       called pauseSpanEnd, so the whole stretch the loader had been up for
       was left ON the round clock - a room that failed to load cost the
       player that many seconds of their round, exactly what the freeze is
       there to prevent. */
    let loadSpanFrom = 0;

    async function loadRoom() {
        const started = performance.now();
        /* A tab already hidden when this begins: close that span here so the
           two pauses MEET rather than overlap. From this line the freeze is
           the loader's, and it runs to the bottom of this function. */
        if (hiddenAt) { pauseSpanEnd(hiddenAt); hiddenAt = 0; }
        loading = true;
        loadSpanFrom = started;
        // A tap from the round before is not an instruction for this one.
        queuedTap = null;
        roomLoader(true, 0);

        const urls = spriteUrlsInRoom();
        const ready = () => urls.length
            ? urls.filter(u => { const s = Furni.sprite(u); return s.ready || s.failed; }).length / urls.length
            : 1;

        await new Promise((resolve) => {
            const step = () => {
                const elapsed = performance.now() - started;
                const paced = Math.min(0.95, elapsed / LOADER_PACE_MS);
                const sweep = Math.min(1, elapsed / LOADER_MIN_MS);
                roomLoader(true, Math.min(Math.max(ready(), paced), sweep));
                if (ready() >= 1 && elapsed >= LOADER_MIN_MS) { resolve(); return; }
                if (elapsed > 4000) { resolve(); return; }
                setTimeout(step, 40);
            };
            step();
        });

        roomLoader(true, 1);
        roomLoader(false, 1);

        /* THE COUNT-IN RUNS INSIDE THE SAME FREEZE as the loader.

           `loading` stays true across it and `pausedFor` is added once at the
           end, so three seconds of counting costs the round nothing — the same
           accounting the loader already needed, for the same reason. Doing it
           after the unfreeze would start the clock and drop the first furni
           behind the number.

           ONE PAINT FIRST, by hand. `loading` returns out of `tick` before
           anything is drawn, which the loader could afford because its panel
           covers the canvas — the count cannot, because the room behind it is
           the entire point. Without this the numbers land over whatever the
           canvas last held, which on the first level of a run is the hotel
           view you just pressed Play on. */
        dirty = true;
        draw(gameNow());
        /* THE LIFE CALLOUT, if this room is a retry or the reward for a tenth
           clear, goes up as the count's opening beat - inside the same freeze,
           so it costs the round nothing either, and BEFORE the 3 rather than
           over it, so the two never share the screen. */
        const callout = pendingCallout;
        pendingCallout = null;
        await countIn(callout);

        loading = false;
        pauseSpanEnd(started);
        // Closed: a throw from here on must not make the catch close it again.
        loadSpanFrom = 0;
        /* Still frozen — the player switched away while it loaded, or turned
           the phone upright, or has the round paused. Open a fresh span from
           here so that freeze carries on, rather than leaving the round
           running unwatched.

           `frozen()` rather than `document.hidden`: the tab was only ever one
           of the reasons, and a room that finished loading behind the rotate
           gate had the gate's freeze dropped on the floor here. */
        hiddenAt = frozen() ? performance.now() : 0;
        lastPaint = 0;
        dirty = true;
        figureArtCheck();
        releaseQueuedTap();
    }

    /* Three, two, one — over a room that is already drawn and standing still.

       That is the whole point of it. The level's furni, its walls and the
       avatar's starting tile are all up, and the count is the moment you get
       to look at them before the first piece falls. It is not a loading
       screen; the loading already happened. */
    const COUNT_MS = 700;
    /* The life beat is held longer than a number: it is two things to read
       (the heart, and which way the count went) rather than one digit the
       player already expects, and it is news rather than ritual. */
    const LIFE_BEAT_MS = 1100;

    /* ---- A LIFE GONE, A LIFE WON - said over the room, in the count's voice.

       Both used to be one line in the builder's play bar, which a player never
       sees: a player's first sign of a lost life was the heart missing from the
       readout, and an extra life was never announced at all. So each is now a
       beat of its own at the head of the count-in - the same 72px amber, the
       same hard shadow, the same landing - with the readout's own heart in the
       readout's own red in front of "+1" or "-1".

       It rides the count-in rather than having an element of its own so that
       it inherits everything the count already gets right: it sits inside the
       loader's freeze (so it is never play time - see loadRoom), it is under
       the pause button and over the room, it takes no taps, it honours reduced
       motion, and it is gone when the count is. A separate overlay would have
       had to re-earn each of those, and would have flashed the scrim off and
       on again between the two.

       "-1" is an ASCII hyphen, not U+2212: Silkscreen is the digits' face and
       has no minus sign, so the real one would fall back to a system font in
       the middle of a pixel numeral. The heart is set in the HUD's own face -
       it is the glyph the readout draws, and U+2665 is on the list of
       characters checked safe in Volter (see the note at the top of the
       window's type rules in css/fallinfurni.css). */
    function lifeBeat(n, callout) {
        n.textContent = "";
        const heart = document.createElement("span");
        heart.className = "ff-countin-heart ff-heart";
        heart.textContent = "♥︎";
        n.append(heart, callout.kind === "lost" ? "-1" : "+1");
        n.classList.add(callout.kind === "lost" ? "is-life-lost" : "is-life-won");
    }

    /* A POWER-UP'S INTRODUCTION (the owner's: level 6 is the first round
       with the coffee; "before the countdown begins have some text appear …
       'Grab a coffee to walk quicker!' Have this onscreen whilst the countdown
       plays out too"). Each power-up's tip (POWERUPS.tip) on the first level
       of the run that has that kind — worked out from the levels, so it
       follows the power-up if it moves — and, in the builder, on any level
       with one, to see it. The kinds to introduce, in the level's order. */
    const TIP_LEAD_MS = 2000;           // the tip alone, before the 3
    const kindsOf = (lv) => ((lv && lv.powerups) || []).map(p => p.kind);
    function powerTips() {
        const lv = game && game.level;
        return kindsOf(lv).filter(kind =>
            !run || run.levels.findIndex(l => kindsOf(l).includes(kind)) === run.index);
    }
    /* AND THE BOBBA DOORMAT'S (13 Nov 2026, the owner's: "Avoid Bobba
       Doormats to avoid getting stuck!" with Volter's skull at the left), on
       the same terms: the first level of the run that drops one. */
    const hasMat = (lv) => ((lv && lv.zones) || []).some(z =>
        (z.items || []).some(it => it.role === "poi" && (it.count || 0) > 0));
    const BOBBA_TIP = "Avoid Bobba Doormats to avoid getting stuck!";
    function hazardTips() {
        const lv = game && game.level;
        if (!hasMat(lv)) return [];
        return !run || run.levels.findIndex(hasMat) === run.index ? ["bobba"] : [];
    }

    /* THE TIP NEVER CROSSES THE FIGURE (14 Nov 2026, the scan's L7: Level
       5's start tile put "Avoid Bobba Doormats…" straight across it). The
       tip sits at its usual 66% unless that covers the figure on its start
       tile; then just under the figure's feet, or else just over its head -
       the first of those that is clear of the figure and the count's numeral
       and inside the stage. */
    function placeCountinTip(tipEl, numEl) {
        tipEl.style.top = "";
        const host = tipEl.offsetParent;
        if (tipEl.hidden || !canvas || !host) return;
        const cr = canvas.getBoundingClientRect();
        const hr = host.getBoundingClientRect();
        if (!cr.width || !hr.height) return;
        const k = cr.width / canvas.width;
        const at = avatarAt(gameNow());
        const sz = avatarSizing();
        const sp = avatarSprite(state.figure, at.dir, at.action, at.frame);
        const iw = sp && sp.ready && sp.img ? sp.img.naturalWidth : FIGURE_W;
        const ih = sp && sp.ready && sp.img ? sp.img.naturalHeight : FIGURE_H;
        const fig = {
            left: cr.left + (at.sx - iw * sz.scale / 2) * k,
            right: cr.left + (at.sx + iw * sz.scale / 2) * k,
            top: cr.top + (at.sy - ih * sz.scale + sz.footPad) * k,
            bottom: cr.top + (at.sy + sz.footPad) * k
        };
        /* Layout sizes, not the box on screen: the tip and the numeral are
           mid-animation (scaled) as this runs, and the homepage window may
           scale the whole stage (s). */
        const s = hr.height / host.offsetHeight || 1;
        const tipH = tipEl.offsetHeight * s;
        const tipW = Math.max(0, ...[...tipEl.children].map(c => c.offsetWidth)) * s;
        const mid = hr.left + hr.width / 2;
        const left = mid - tipW / 2, right = mid + tipW / 2;
        const num = numEl && numEl.offsetHeight ? {
            left: mid - numEl.offsetWidth * s / 2, right: mid + numEl.offsetWidth * s / 2,
            top: hr.top + hr.height / 2 - numEl.offsetHeight * s / 2,
            bottom: hr.top + hr.height / 2 + numEl.offsetHeight * s / 2
        } : null;
        const PAD = 6 * s;
        const hits = (top, box) => box && top < box.bottom + PAD && top + tipH > box.top - PAD &&
            left < box.right + PAD && right > box.left - PAD;
        const fits = (top) => top >= hr.top + PAD && top + tipH <= hr.bottom - PAD;
        const usual = hr.top + hr.height * 0.66;
        if (!hits(usual, fig)) return;
        for (const top of [fig.bottom + PAD, fig.top - PAD - tipH]) {
            if (fits(top) && !hits(top, fig) && !hits(top, num)) {
                tipEl.style.top = `${Math.round((top - hr.top) / s)}px`;
                return;
            }
        }
    }

    function countIn(callout) {
        const root = document.getElementById("ff-countin");
        const n = document.getElementById("ff-countin-n");
        if (!root || !n) return Promise.resolve();

        const beats = ["3", "2", "1", "Go"];
        if (callout) beats.unshift(callout);
        const tipEl = document.getElementById("ff-countin-tip");
        const tips = tipEl ? hazardTips().concat(powerTips()) : [];
        const tip = tips.length > 0;
        if (tipEl) {
            // A line each: the hand item, and what to do with it.
            tipEl.innerHTML = "";
            for (const kind of tips) {
                const line = document.createElement("p");
                if (kind === "bobba") {
                    // U+00AA, which Volter draws as a skull (see Volter Glyphs in css/style.css).
                    const skull = document.createElement("span");
                    skull.className = "ff-countin-skull";
                    skull.textContent = "\u00AA";
                    skull.setAttribute("aria-hidden", "true");
                    const text = document.createElement("span");
                    text.textContent = BOBBA_TIP;
                    line.append(skull, text);
                    tipEl.appendChild(line);
                    continue;
                }
                const def = POWERS()[kind] || {};
                const img = document.createElement("img");
                // The panel's badge where there is one (28 Oct 2026, the
                // owner's: the brain freeze's snowflake, not the ice cream).
                img.src = def.tipBadge || def.badge || def.icon || `assets/avatar/handitem-${kind}.png`;
                if (def.tipBadge) img.className = "is-tip-badge";
                else if (def.badge) img.className = "is-badge";
                img.alt = "";
                const span = document.createElement("span");
                span.textContent = def.tip || "";
                line.append(img, span);
                tipEl.appendChild(line);
            }
        }
        return new Promise((resolve) => {
            let i = 0;
            root.hidden = false;
            if (tipEl) tipEl.hidden = !tip;
            if (tipEl && tip) placeCountinTip(tipEl, n);
            /* HELD WHILE THE TAB IS HIDDEN (30 Sept 2026). The count ran on
               timers, which carry on in a background tab, so switching away
               on "3" came back to a round already under way. A beat that
               comes due while hidden waits for the tab to be seen again and
               then shows the beat that was up when it left, in full, so the
               player gets the look at the room the count is there for. */
            const later = (ms) => setTimeout(() => {
                if (!document.hidden) { step(); return; }
                i = Math.max(0, i - 1);
                const back = () => {
                    if (document.hidden) return;
                    document.removeEventListener("visibilitychange", back);
                    step();
                };
                document.addEventListener("visibilitychange", back);
            }, ms);
            const step = () => {
                n.classList.remove("is-life-lost", "is-life-won");
                if (i >= beats.length) {
                    root.hidden = true;
                    if (tipEl) tipEl.hidden = true;
                    resolve();
                    return;
                }
                const word = beats[i++];
                if (typeof word === "object") { if (word.kind === "won") Sound.sfx("life"); }
                else Sound.sfx("count", word === "Go");
                if (typeof word === "object") {
                    lifeBeat(n, word);
                    n.classList.remove("is-go");
                    n.style.animation = "none";
                    void n.offsetWidth;
                    n.style.animation = "";
                    later(LIFE_BEAT_MS);
                    return;
                }
                n.textContent = word;
                n.classList.toggle("is-go", word === "Go");
                /* Restarting the animation needs the element out of the
                   document's animation list and back in; toggling the class
                   alone re-uses the running one and the second number does not
                   move. */
                n.style.animation = "none";
                void n.offsetWidth;
                n.style.animation = "";
                later(word === "Go" ? COUNT_MS * 0.7 : COUNT_MS);
            };
            // The tip on its own first, with the machine's twinkle; then the
            // count runs under it.
            if (tip) {
                n.textContent = "";
                Sound.sfx("coffeeAppear");
                later(TIP_LEAD_MS);
            } else {
                step();
            }
        });
    }

    /* Every part file the room is waiting on — what is standing in it AND
       everything that is going to fall into it.

       It used to be only the first: `state.furni` at load time is the level's
       decor, because nothing has dropped yet. So the loader waited for the
       scenery and let the round start with none of the falling pieces'
       artwork requested, and a piece whose sprite had not arrived when it
       dropped fell and landed INVISIBLE — a seat the player was supposed to
       watch land, and put in order, that never appeared.

       Every class still in the round's queue, at every rotation it can land
       in (the facing is only rolled as it drops; see js/room-drop.js). A
       throwaway piece is made per facing so the parts are resolved by the
       same code that will draw them. */
    function spriteUrlsInRoom() {
        const urls = [];
        const collect = (f) => {
            const parts = Furni.partsOf(f, gameNow());
            if (parts) for (const p of parts) urls.push(p.url);
            else if (f.url) urls.push(f.url);
        };
        for (const f of state.furni) collect(f);
        const queue = (game && game.round && game.round.queue) || [];
        const seen = new Set();
        for (const entry of queue) {
            if (!entry || !entry.className || seen.has(entry.className)) continue;
            seen.add(entry.className);
            const c = entry.className;
            const turns = Math.max(1, rotationsOf(c) | 0);
            for (let r = 0; r < turns; r++) {
                try {
                    collect(Furni.make(c, 0, 0, { meta: metaFor(c), rotation: r, state: 0, ...urlFor(c, 0, r) }));
                } catch (e) { /* a piece that cannot be built cannot be drawn either */ }
            }
        }
        return [...new Set(urls.filter(Boolean))];
    }

    /* Put the player and the room where the level says, clear the readout, and
       put the room loader up while the level's furni arrives.

       Not awaited: `loadRoom` sets its own flag synchronously, so the round is
       frozen from this line onwards and unfreezes itself when the room is
       there. The builder is spared it — they are testing the same level over
       and over with everything already in memory, and half a second of
       "Loading room" each time is friction rather than atmosphere. */
    function beginLevel(level) {
        /* A LEVEL NEVER OPENS PAUSED. Nothing should be able to get here with
           the cover up — a round cannot end while it is frozen, so the panel
           whose button leads here cannot have been reached — but a pause that
           outlived its round would freeze the next one behind a cover with no
           button on it, and that is a dead game rather than a wrong number.
           Cleared through the same span the button uses, never by assignment,
           so the clock stays balanced either way. */
        if (paused) { paused = false; freezeChanged(); }
        // Position AND facing: see showStart.
        showStart(level);
        Object.assign(state, Levels.toRoomOpts(level));
        figureArtRetry();
        applyLayout(state.model);
        labelRoom(Iso.layout, level && level.name);
        syncPickers();
        state.furni = game.renderList();
        refreshBlocked();
        // The last round's "Oh Bobba!" goes with it (see syncBobbaPop).
        syncBobbaPop(gameNow());
        dirty = true;
        /* THE ROOM TAKES THE KEYS AS IT OPENS (10 Oct 2026). The arrows are
           listened for on the canvas, and nothing ever put the focus there:
           Enter on Play, Next level or Try again hid the button it was
           pressed on, the focus fell to <body>, and the arrows did nothing
           until the room was clicked - every round. Not in the builder, whose
           keys belong to its own panel; preventScroll, so a page scrolled to
           the board is not yanked back up to the room. */
        /* And no ring round it while a run is on (10 Oct 2026): a focus put
           there by the page is not one the player moved, and the amber
           outline framed the room for every keyboard player. .is-playing
           comes off in showTitle, so Tabbing to the idle canvas still shows
           it (see #ff-canvas:focus-visible in css/fallinfurni.css). */
        if (!Editor && canvas) {
            canvas.classList.add("is-playing");
            /* Not from behind another game (27 Oct 2026, the night scan): a
               room that finished loading after the player had gone to Pura
               Panic or Scout's Trail pulled the focus into this frame, and
               that game's keys with it, while it stayed the front one. */
            if (!behindGame) canvas.focus({ preventScroll: true });
        }
        /* NOT AWAITED, so a throw inside it becomes an unhandled rejection
           and the freeze it set is never lifted: `loading` stays true, the
           tick returns before drawing anything, and the game sits on "Loading
           room" for ever with nothing in the console. That is exactly what a
           stray `now` in spriteUrlsInRoom did, and the fault was invisible
           because the only symptom was a loader that never went away.

           A room that failed to preload is still a playable room — the
           sprites arrive as they arrive — so this unfreezes and says so
           rather than leaving the game bricked. */
        // The level's own tune, open (it was muffled between rounds).
        if (!Editor) Sound.music(Sound.levelTrack(), false);
        if (!Editor) {
            loadRoom().catch((e) => {
                console.error("Fallin' Furni: the room loader failed", e);
                loading = false;
                /* Close the loader's span, as the success path does - see
                   loadSpanFrom - and, as there, open a fresh one if something
                   else (a hidden tab, the rotate gate, the pause) is still
                   holding the clock. */
                if (loadSpanFrom) { pauseSpanEnd(loadSpanFrom); loadSpanFrom = 0; }
                hiddenAt = frozen() ? performance.now() : 0;
                roomLoader(false, 1);
                // The count, and any life beat at its head, go with it.
                pendingCallout = null;
                const count = document.getElementById("ff-countin");
                if (count) count.hidden = true;
                lastPaint = 0;
                dirty = true;
                tell("The room did not finish loading. Playing anyway.", "bad");
                releaseQueuedTap();
            });
        }
    }


    /* Whether a player's Play has to stop here (29 Sept 2026): a ban, or a
       nickname the admins asked to change. Account.mayPlay (js/account.js)
       shows the window saying why and answers false; for anyone signed out
       and unbanned, or signed in in good standing, it answers true and this
       costs nothing. Never in the builder, whose Start tests a level and
       writes nothing to the board. */
    function playLocked() {
        if (Editor) return false;
        const A = window.Account;
        return !!(A && typeof A.mayPlay === "function" && !A.mayPlay());
    }

    /* In the builder, Start plays the level being edited — that is the point of
       having the button there. For a player it starts the RUN: the published
       levels in order, each one a round, dropping faster and landing further
       away as they go. */
    /* ---- THE LEVEL SELECTOR (25 Oct 2026, the owner's: "a level selector
       screen from the main splash screen, accessed by typing 'selector11'
       into the username box").

       A list of every published level over the title screen; pressing one
       starts a run there. Runs started this way are practice (practiceFrom)
       and never reach the board. The title's own form, boards and lines are
       hidden while it is up (`data-select` on #ff-title, see the CSS), and
       Back puts them back. */
    const SELECTOR_CODE = "selector11";

    async function openSelector() {
        const title = document.getElementById("ff-title");
        const panel = document.getElementById("ff-select");
        const list = document.getElementById("ff-select-list");
        if (!title || !panel || !list) return;
        if (!published) {
            status("Loading levels…", "busy");
            published = await fetchLevels();
            if (published && published.length) furniLoaded = loadLevelFurni(published);
        }
        if (!published || !published.length) {
            status("Couldn't reach the levels. Check your connection and press Try again.", "error");
            return;
        }
        status("", "");
        list.textContent = "";
        published.forEach((level, i) => {
            const li = document.createElement("li");
            const b = document.createElement("button");
            b.type = "button";
            const n = document.createElement("b");
            n.textContent = String(i + 1);
            b.append(n, level.name || `Level ${i + 1}`);
            b.addEventListener("click", () => {
                if (playLocked()) return;
                closeSelector();
                startRound({ from: i }).catch(e => status(`Couldn't start the round: ${e.message}`, "error"));
            });
            li.appendChild(b);
            list.appendChild(li);
        });
        panel.hidden = false;
        title.setAttribute("data-select", "");
        const first = list.querySelector("button");
        if (first) first.focus();
    }

    function closeSelector() {
        const title = document.getElementById("ff-title");
        const panel = document.getElementById("ff-select");
        if (panel) panel.hidden = true;
        if (title) title.removeAttribute("data-select");
    }

    /* `opts.from`, a level's index, starts a level-select run there — see
       practiceFrom. Without it a run starts at the first level, as ever. */
    async function startRound(opts) {
        const from = opts && Number.isInteger(opts.from) ? opts.from : null;
        // See ONE RUN STARTING AT A TIME, below.
        if (!Editor && (startingRun || loading)) return;
        hideRoundEnd();
        hideRunEndPanel();
        resetHud();
        if (Editor) {
            const level = currentLevel();
            /* Counted through Levels, not off a `drops` array — the flat list
               that used to be there became `zones` and this line went on
               reading a property that no longer existed, so Play threw inside
               an async handler and looked simply dead. */
            if (!Levels.totalDrops(level)) {
                status("Nothing falls yet. Draw a drop zone and add some furni to it.", "bad");
                setMode("zones");
                return;
            }
            run = null;
            game = Game.createGame(level, gameOpts());
            game.start(gameNow());
            beginLevel(level);
            /* Worth saying before the round rather than after it: these pieces
               will fall and block and never be part of the sequence, which
               looks like the game losing track of them. */
            const miscast = Levels.miscastItems(level, metaFor);
            if (miscast.length) {
                const n = miscast.reduce((sum, m) => sum + m.item.count, 0);
                status(`Round started, but ${n} falling ${n === 1 ? "piece has" : "pieces have"} a seat role and cannot be sat on. ${n === 1 ? "It" : "They"} will behave as obstacles.`, "bad");
            } else {
                status("Round started.", "good");
            }
            return;
        }

        /* ONE RUN STARTING AT A TIME (14 Nov 2026, the scan's L5). Two starts
           at once - an input event and a form submit together - each opened a
           room loader's freeze span, and the game clock read about -2s for the
           first seconds of the round. A start while one is already on its way,
           or while a room is loading, is ignored. */
        if (startingRun || loading) return;
        startingRun = true;
        try { await startRun(from); } finally { startingRun = false; }
    }
    let startingRun = false;

    async function startRun(from) {
        /* Already loaded by `prepare` at page load, so this does not touch the
           network — the room behind the title screen IS the first level. Only
           a reload that somehow raced it falls back to fetching here. */
        // (31 Oct 2026) unless it is old, for a scored run: see LEVELS_STALE_MS
        if (from === null) await freshenLevels();
        if (!published) {
            status("Loading levels…", "busy");
            published = await fetchLevels();
            if (published && published.length) furniLoaded = loadLevelFurni(published);
        }
        // See `furniLoaded`: the levels being in says nothing about the
        // furnidata, and a round built without it drops chairs that are not
        // seats. Costs nothing once it has settled.
        // And a furnidata request that FAILED is the same refusal prepare()
        // gives it - see furniFailed.
        if (furniLoaded && !(await furniLoaded)) {
            furniFailed();
            return;
        }
        if (published === null) {
            status("Couldn't reach the levels. Check your connection and press Try again.", "error");
            showTitle();
            return;
        }
        if (!published.length) {
            status("No levels have been published yet.", "error");
            showTitle();
            return;
        }
        hideTitle();
        practiceFrom = from !== null ? Math.max(0, Math.min(published.length - 1, from)) : null;
        /* The token first and the clock straight after, so the server's
           stamp can only ever be LATER than the page's start - the side
           ff-scores.js's tolerance is written for. Not awaited: see
           requestRunToken. A practice run asks for none. */
        const tokenReq = practiceFrom === null ? requestRunToken() : Promise.resolve(null);
        runToken = tokenReq;
        // One a run: a slow answer for an old run goes to that run's.
        const pass = runPass = practiceFrom === null ? { token: null, got: 0 } : null;
        if (pass) tokenReq.then((t) => { pass.token = t; pass.got = Date.now(); });
        runSubmitted = false;
        boardLine = null;
        runStartedAt = gameNow();
        // A new run is a new row: whatever the last one did, this one is
        // unreported until it ends.
        runRecorded = false;
        run = Game.createRun(published, gameOpts());
        if (practiceFrom !== null) run.index = practiceFrom;
        game = run.startRound(gameNow());
        beginLevel(run.level());
        status(run.progressLabel(), "good");
    }

    function stopRound() {
        hideRoundEnd();
        /* THE PAUSE DIES WITH THE ROUND, and this is the case where leaving it
           alive is unrecoverable rather than merely wrong: `frozen` would stay
           true over a title screen that has no pause button on it to press, so
           the furni behind the logo would stop falling and nothing on the page
           could start it again. Cleared through the span, as everywhere. */
        if (paused) { paused = false; freezeChanged(); }
        if (game) game.stop();
        game = null; run = null;
        hideSay();
        queuedTap = null;
        playTestMusic(false);
        if (Editor) syncEditor();
        else {
            // Back to the title, which is the hotel view rather than a room.
            restoreTitleLayout();
            if (Lobby) Lobby.reset();
            showTitle();
        }
        resetHud();
        renderHud(gameNow());
        dirty = true;
    }

    async function init() {
        /* FIRST, before anything is read, drawn or fetched. A visitor asking
           for the editor is either an owner or is shown the door — there is no
           state in which the page has started loading builder content and then
           discovers it should not have. */
        if (EDITING) {
            const verdict = await admitEditor();
            if (!verdict.ok) { refuseEditor(verdict); return; }
            /* The editor's own file only for the builder's page, and only once
               the server has said owner (16 Dec 2026, the bug scan): every
               player used to download it for nothing. */
            const [libIn, editorIn] = await Promise.all([furniLibrary(), loadScript("js/room-editor.js?v=2")]);
            if (!libIn || !editorIn || !window.RoomEditor) { refuseEditor({ ok: false, why: "files" }); return; }
            Editor = window.RoomEditor;
        } else {
            /* The furni library (1.5MB) is fetched from here rather than by a
               script tag, so the page draws its loading screen first; whatever
               needs it waits for furniLibrary() (16 Dec 2026, the bug scan). */
            furniLibrary();
        }

        canvas = document.getElementById("ff-canvas");
        if (!canvas) return;
        /* The builder and the player each have their own line for messages.
           Chosen by which of them we ARE, not by which element exists: the
           editor's panel is only hidden for a player, never removed, so a
           plain `||` sent every message a player should see — "No levels have
           been published yet" among them — into an invisible aside. */
        statusEl = document.getElementById(Editor ? "ff-status" : "ff-play-status")
            || document.getElementById("ff-status");
        canvas.width = Iso.WIDTH;
        canvas.height = Iso.HEIGHT;
        ctx = canvas.getContext("2d");
        ctx.imageSmoothingEnabled = false;

        restore();
        Iso.preloadStencils(() => { dirty = true; });
        /* A FURNI SPRITE ARRIVING IS A REASON TO REPAINT, for a player too.
           This was registered only in initEditor, so in a real round a piece
           whose artwork came in after it had started to fall stayed
           invisible until something else happened to dirty the frame — and a
           seat you cannot see land is a seat you cannot put in order. */
        Furni.onSpriteLoad(() => { dirty = true; });
        if (!Editor) { document.body.classList.remove("is-editing"); setHint(null); }

        canvas.addEventListener("mousemove", (ev) => {
            const t = pointerTile(ev);
            const changed = (!!t !== !!state.hover) ||
                (t && state.hover && (t.x !== state.hover.x || t.y !== state.hover.y));
            if (changed) { state.hover = t; dirty = true; }
            if (t && dragFrom) extendDrag(t);
            // Drag to paint a run of tiles. `walkPaint` is fixed for the whole
            // drag, so dragging back over a tile does not undo it.
            if (t && walkDragging && Editor && Editor.state.mode === "walk") {
                paintWalkable(t, walkPaint);
            }
            /* NO CURSOR IS SET HERE. This used to write a `pointer` inline
               whenever the mouse was over a tile, which is what a web page
               does over something clickable and is not what a Habbo room
               does: the room keeps the plain arrow and says what is under the
               pointer with the tile outline instead. The inline style also
               beat the stylesheet, so the rule on #ff-canvas never got a look
               in. The builder still wants a pointer, and asks for it in
               css/fallinfurni.css under body.is-editing. */
        });
        canvas.addEventListener("mouseleave", () => { state.hover = null; endDrag(); dirty = true; });

        // Dragging draws a zone, and only in zone mode — no modifier to guess.
        canvas.addEventListener("mousedown", (ev) => {
            if (!Editor) return;
            if (game && game.state === Game.RUNNING) return;
            if (Editor.state.mode === "walk") { walkDragging = true; return; }
            if (Editor.state.mode !== "zones") return;
            const t = pointerTile(ev);
            if (t) beginDrag(t);
        });
        window.addEventListener("mouseup", () => { walkDragging = false; endDrag(); });

        /* Ctrl-click deletes a furni, and on a Mac ctrl-click is also how you
           open a context menu — so without this the menu covers the room at
           the exact moment the piece disappears. Suppressed only while the
           decorate tab is actually open: right-clicking the room at any other
           time is nothing to do with us, and taking the browser's menu away
           from someone who wanted it is its own small rudeness. */
        canvas.addEventListener("contextmenu", (ev) => {
            const playing = game && game.state === Game.RUNNING;
            if (Editor && !playing && Editor.state.mode === "decor") ev.preventDefault();
        });

        canvas.addEventListener("click", (ev) => {
            /* The cover is over the canvas and eats this anyway; the guard is
               here so that staying still while paused does not depend on one
               element's z-index continuing to sit where it sits. */
            if (paused) return;
            /* The tap that asked for fullscreen is spent on that; see
               fullscreenTapAt. A second is far longer than a tap's click
               follows its pointerdown and far shorter than a deliberate
               second tap. */
            /* Armed only once fullscreen has really come in (see
               fullscreenAskAt), so a refused request costs no tap. Any click
               clears the ask as well: the asking tap's click has now been
               and gone, and a fullscreen arriving after it must not eat the
               next one. */
            fullscreenAskAt = 0;
            if (fullscreenTapAt && performance.now() - fullscreenTapAt < 1000) {
                fullscreenTapAt = 0;
                return;
            }
            fullscreenTapAt = 0;
            const t = pointerTile(ev);
            const playing = game && game.state === Game.RUNNING;
            /* A double-click on the Mochamaster fetches the coffee — asked
               BEFORE the tile is, because the top of the machine stands over
               the wall where there is no floor tile at all. */
            if (playing && !loading) {
                const { px, py } = pointerPixel(ev);
                if (powerClick(t, px, py)) return;
            }
            if (!t) return;
            if (Editor && !playing) { editorClick(t, ev); return; }
            /* NOT WHILE THE ROOM IS LOADING OR COUNTING IN. The count-in lets
               taps through (it is pointer-events: none so it never eats one),
               and a walk started then stamped its step with a `gameNow` from
               BEFORE loadRoom wound the clock back by the whole freeze - so
               when the round began the step looked seconds old and the avatar
               jumped up to six tiles down its route in one frame.

               Kept rather than dropped: a player tapping on "1" is telling us
               where they want to go, so the tile is held and walked to the
               moment the round actually starts. Only the latest one counts. */
            if (loading) { queuedTap = t; return; }
            // Walking somewhere else calls off a trip to the Mochamaster.
            power.want = null;
            walkTo(t.x, t.y);
        });

        /* ---- THE ARROW KEYS WALK ONE TILE.

           The game was mouse-and-touch only. The canvas takes the focus
           (tabindex below) and an arrow key walks to the neighbouring tile —
           the same walkTo a click makes, so a seat is sat on, furni blocks
           and a queued step waits for the count-in exactly as a tap would.

           The keys follow the GRID, not the screen. A room is drawn at 45
           degrees, so a screen-straight "up" is a grid diagonal, and four
           diagonals alone only ever reach half the tiles (x + y keeps its
           parity). Up is the grid's NE, right its SE, down SW, left NW —
           each key moves along one edge of the diamond. Held down, the key
           repeats, and each repeat re-aims from wherever the step in flight
           is going; nothing here queues more than one tile. */
        canvas.tabIndex = 0;
        const ARROW = {
            ArrowUp: { dx: 0, dy: -1 }, ArrowRight: { dx: 1, dy: 0 },
            ArrowDown: { dx: 0, dy: 1 }, ArrowLeft: { dx: -1, dy: 0 }
        };
        canvas.addEventListener("keydown", (ev) => {
            const d = ARROW[ev.key];
            if (!d || ev.altKey || ev.ctrlKey || ev.metaKey) return;
            ev.preventDefault();            // the page does not scroll under it
            if (paused || behindGame) return;
            if (!game || game.state !== Game.RUNNING) return;
            const t = { x: state.pos.x + d.dx, y: state.pos.y + d.dy };
            if (!Iso.has(t.x, t.y)) return;
            if (loading) { queuedTap = t; return; }
            // Walking somewhere else calls off a trip to the Mochamaster.
            power.want = null;
            walkTo(t.x, t.y);
        });

        if (Editor) refreshFloorSwatches = buildPicker("floors", "ff-floor-pattern", "ff-floor-colours", "floorPattern", "floorColour");
        if (Editor) refreshWallSwatches = buildPicker("walls", "ff-wall-pattern", "ff-wall-colours", "wallPattern", "wallColour");

        /* The layout picker. Filled from RoomLayouts rather than from a list
           written out here, so adding a model to the extractor's SHIP list is
           the only edit needed to offer it. */
        const layoutSel = document.getElementById("ff-layout");
        if (layoutSel && window.RoomLayouts) {
            for (const m of window.RoomLayouts.MODELS) {
                const opt = document.createElement("option");
                opt.value = m.id;
                opt.textContent = `${m.name}: ${m.cols}×${m.rows}`;
                layoutSel.appendChild(opt);
            }
            layoutSel.value = state.model;
            layoutSel.addEventListener("change", () => setLayoutFromPicker(layoutSel.value));
        }

        const startBtn = document.getElementById("ff-start-pick");
        if (startBtn) startBtn.addEventListener("click", () => {
            pickingStart = !pickingStart;
            /* Arming this puts the room in one mode for one click, so anything
               else that was armed is stood down — two armed tools waiting for
               the same click is how a click does the wrong one. */
            if (pickingStart) {
                moving = false;
                pickingPower = null;
                status("Click the tile the player should start on.", "busy");
            }
            syncPickers();
            dirty = true;
        });

        const dirSel = document.getElementById("ff-start-dir");
        if (dirSel) dirSel.addEventListener("change", () => setStartDir(dirSel.value));

        // The Rules tab's soundtrack and coffee (25 Oct 2026).
        const musicSel = document.getElementById("ff-music");
        if (musicSel) musicSel.addEventListener("change", () => setLevelMusic(musicSel.value));
        const musicPlay = document.getElementById("ff-music-play");
        if (musicPlay) musicPlay.addEventListener("click", () => previewMusic(!musicPreview));
        // The power-ups' controls are built, with their listeners, by
        // buildPowerPanel.

        const walkAdd = document.getElementById("ff-walk-add");
        if (walkAdd) walkAdd.addEventListener("click", () => { walkPaint = !walkPaint; renderWalkPanel(); });

        const walkReset = document.getElementById("ff-walk-reset");
        if (walkReset) walkReset.addEventListener("click", () => {
            const layout = Iso.layout;
            const src = window.RoomPublic && window.RoomPublic.get(layout && layout.id);
            if (!src || !src.derived) { status("Nothing to go back to.", "bad"); return; }
            layout.mask = src.derived.slice();
            layout.tiles = layout.mask.join("").split("").filter(c => c !== "x").length;
            renderWalkPanel();
            refreshBlocked();
            status("Back to the grid guessed from the artwork.", "good");
            dirty = true;
        });

        /* COPIED AS THE FILE IT GOES IN, not as a bare grid. The thing that
           makes a mask useless is being one row out, so what lands on the
           clipboard is the whole entry with the room's id on it, ready to drop
           into js/room-masks.js with nothing to retype. */
        const walkCopy = document.getElementById("ff-walk-copy");
        if (walkCopy) walkCopy.addEventListener("click", async () => {
            const layout = Iso.layout;
            if (!layout || !layout.painted) return;
            const text = `        ${layout.id}: [\n` +
                layout.mask.map(r => `            ${JSON.stringify(r)},`).join("\n") +
                `\n        ],\n`;
            const note = document.getElementById("ff-walk-note");
            try {
                await navigator.clipboard.writeText(text);
                status(`Copied: ${layout.tiles} tiles. Paste it into js/room-masks.js.`, "good");
            } catch {
                // A clipboard a browser will not give up is not a dead end.
                if (note) note.textContent = "Couldn't reach the clipboard. It is in the console instead.";
                status("Copy blocked; written to the console.", "bad");
            }
            console.log("RoomMasks entry for " + layout.id + ":\n" + text);
        });

        /* WHAT DOES THIS GRID ACTUALLY PLAY LIKE. The two things a painted
           mask gets wrong are islands nobody can reach and tiles that look
           walkable and are not, and both are invisible until somebody plays
           it. This says so before it ships. */
        const walkCheck = document.getElementById("ff-walk-check");
        if (walkCheck) walkCheck.addEventListener("click", () => {
            const layout = Iso.layout;
            const note = document.getElementById("ff-walk-note");
            if (!layout || !layout.painted || !note) return;
            const L = window.RoomLayouts;
            const tiles = L.tileList(layout);
            if (!tiles.length) { note.textContent = "No walkable tiles at all."; return; }
            const start = (Editor && Editor.state.level && Editor.state.level.start) || tiles[0];
            const from = Iso.has(start.x, start.y) ? start : tiles[0];
            const seen = window.RoomDrop.reachableFrom(from, new Set());
            const cut = tiles.filter(t => !seen.has(Iso.key(t.x, t.y)));
            note.textContent = cut.length
                ? `${cut.length} of ${tiles.length} tiles cannot be reached from the start ` +
                  `(${from.x},${from.y}): e.g. ${cut.slice(0, 4).map(t => t.x + "," + t.y).join("  ")}`
                : `All ${tiles.length} tiles reachable from the start (${from.x},${from.y}).`;
            status(cut.length ? "Some tiles are cut off." : "Every tile is reachable.",
                cut.length ? "bad" : "good");
        });

        const nameInput = document.getElementById("ff-name");
        if (state.name) nameInput.value = state.name;
        /* THE HOTEL PICKER (30 Sept 2026), beside the name. Changing it with
           a name in the box asks that hotel about the same name straight
           away, as the page does for the remembered name on load - so what is
           worn and what is said below the box follow the picker, not Play. */
        const hotelInput = document.getElementById("ff-hotel");
        if (hotelInput) {
            hotelInput.value = state.hotel;
            hotelInput.addEventListener("change", () => {
                state.hotel = hotelCode(hotelInput.value);
                persist();
                if (nameInput.value.trim()) lookup(nameInput.value, state.hotel);
            });
        }
        /* One button, one action. The name is looked up and the round starts
           — asking someone to press Load and then hunt for Play is two steps
           where the player only ever wanted one. An empty name plays as the
           default figure rather than refusing. */
        document.getElementById("ff-name-form").addEventListener("submit", async (ev) => {
            ev.preventDefault();
            /* CSS hides the form while the game is closed, so this is the
               backstop: a form can still be submitted with the keyboard, and
               the attribute may land after the page has settled. */
            if (gameClosed()) return;
            if (playLocked()) return;
            const play = document.getElementById("ff-title-play");
            if (play) play.disabled = true;
            try {
                const typed = nameInput.value.trim();
                /* The level selector's way in (see openSelector): the code is
                   not a name, so it is never looked up or remembered — the
                   box goes back to whoever was being worn. */
                if (typed.toLowerCase() === SELECTOR_CODE) {
                    nameInput.value = state.name || "";
                    await openSelector();
                    return;
                }
                let found = "";
                if (!typed) wearNobody();
                // Already found and still worn: no second lookup (see lastFound).
                else if (state.name && lastFound === lookupKey(typed, state.hotel)) found = "found";
                else found = await lookup(typed, state.hotel);
                /* Overtaken while Play waited (30 Sept 2026) - the picker
                   changed, and its own lookup is the one that counts. Waited
                   for too, or the round began in whatever was worn and the
                   newer answer re-dressed the player mid-round. */
                if (found === "stale" && pendingLookup) found = await pendingLookup.promise;
                /* A NAME HABBO DOES NOT KNOW STOPS HERE (30 Sept 2026), with
                   the title still up so "No Origins habbo by that name" can be
                   read, and the box focused to fix the typo. Going on meant
                   playing as the default avatar with the reason hidden.
                   A lookup that merely FAILED is not the player's fault, so
                   that one still plays - saying so once the round is up. */
                if (found === "missing") {
                    // (27 Oct 2026: not from behind another game, as beginLevel)
                    if (!behindGame) { nameInput.focus(); nameInput.select(); }
                    return;
                }
                /* Unless they have no look yet (4 Nov 2026): the title stays up
                   with the stand-ins, and choosing one then Play goes on. */
                if (found === "failed" && state.figure === DEFAULT_FIGURE) {
                    const first = document.querySelector("#ff-standins .ff-standin");
                    if (first && !behindGame) first.focus();
                    return;
                }
                await startRound();
                if (found === "failed" && run) tell(lookupFailedLine(), "bad");
            } catch (e) {
                status(`Couldn't start the round: ${e.message}`, "error");
            } finally {
                /* Only back on over a title that can be played (30 Sept
                   2026): titleState holds Play down while the levels or furni
                   are unreachable, and this used to lift it regardless. */
                const title = document.getElementById("ff-title");
                if (play && title && title.dataset.state === "ready") play.disabled = false;
            }
        });

        const selectBack = document.getElementById("ff-select-back");
        if (selectBack) selectBack.addEventListener("click", closeSelector);
        /* ESCAPE IS BACK on the level select (18 Nov 2026), as it shuts How
           to play: in the homepage's window it went on to the window and
           closed the whole game instead. */
        if (window.EscapeLayers) {
            const selectPanel = document.getElementById("ff-select");
            EscapeLayers.register({
                elements: () => (selectPanel && !selectPanel.hidden ? [selectPanel] : []),
                close: () => {
                    closeSelector();
                    if (nameInput && !behindGame) nameInput.focus({ preventScroll: true });
                }
            });
        }
        /* The code opens the selector AS IT IS TYPED (25 Oct 2026, the
           owner's: typing it "doesn't bring it up" — it waited for Play,
           which nothing said). Play still works too; see the submit handler. */
        nameInput.addEventListener("input", () => {
            if (nameInput.value.trim().toLowerCase() !== SELECTOR_CODE) return;
            if (gameClosed()) return;
            nameInput.value = state.name || "";
            openSelector().catch(() => {});
        });

        /* startRound is async, so a throw inside it becomes an unhandled
           rejection and the button just appears to do nothing. Say so instead. */
        document.getElementById("ff-start").addEventListener("click", () => {
            if (musicPreview) previewMusic(false);
            startRound().then(() => { if (game) playTestMusic(true); })
                .catch((e) => status(`Couldn't start the round: ${e.message}`, "error"));
        });
        document.getElementById("ff-stop").addEventListener("click", stopRound);

        document.getElementById("ff-round-go").addEventListener("click", nextRound);
        document.getElementById("ff-runend-close").addEventListener("click", () => {
            hideRunEnd();
            // Its button has gone from under the focus (24 Dec 2026), as at quitRun.
            focusTitle();
        });
        document.getElementById("ff-runend-again").addEventListener("click", () => {
            if (playLocked()) return;
            hideRunEnd();
            // A practice run plays again from the level it was started at.
            startRound(practiceFrom !== null ? { from: practiceFrom } : undefined)
                .catch(e => status(`Couldn't start the round: ${e.message}`, "error"));
        });
        document.getElementById("ff-round-quit").addEventListener("click", () => {
            // Abandoning a run still records how far it got — including the
            // round just won, which `run.index` has not counted yet.
            /* Through the same once-per-run guard as settleRun, with the
               run's real score. This used to send no points at all - the
               server stored 0 against the run's one-use token, and the
               answer then threw on `points.toLocaleString()` and said the
               board could not be reached - and it sent again for a run
               settleRun had already put on the board. Timed at the round's
               end, as settleRun's is, not at the moment Quit was pressed. */
            if (run) {
                // A run already settled was not abandoned, as in pagehide —
                // which now does exactly this too (see reportRun).
                const done = run.settled();
                reportRun(run, done ? (done.result === "finished" ? "won" : "lost") : "abandoned",
                    { settled: done, endedAt: roundEndedAt || 0 });
            }
            hideRoundEnd();
            stopRound();
            focusTitle();
        });

        const guideBox = document.getElementById("ff-guides");
        if (guideBox) guideBox.addEventListener("change", () => {
            guides = guideBox.checked;
            dirty = true;
        });

        if (Editor) initEditor();

        /* ?debug=1 exposes the live round, read-only, for checking the game
           from the console — which round is running, what has landed, which
           seat is wanted next. Opt-in and never present otherwise: the run is
           built inside RoomGame.createRun, so there is no way to reach it from
           outside, and "play it and watch" is not a test. */
        /* AND ONLY FOR AN OWNER, or on the builder's own machine.

           This used to be built for anybody who put ?debug on the address,
           and it is not a read-only window whatever the note above says: it
           hands out the live round and the page's own `state`, and two
           setters that change how fast the figure walks and how soon a seat
           counts. A run played at setWalkMs(80) is six times quicker than
           anybody else's and passed every check the leaderboard makes,
           because every one of those checks is about what a run COULD take,
           and a faster figure really can. A public speed hack, one query
           string long.

           So the object is built only once the same check that opens the
           editor has said "owner" (admitEditor — the server's answer, not the
           URL's), or on localhost, where the builder works. Not awaited:
           the game starts without it and it turns up when the answer does.

           AND A RUN IT HAS TOUCHED IS NEVER SCORED. Anything that hands out a
           live reference or changes a timing taints the page for good — a
           reference taken once can be used in any later run — and a tainted
           run is refused before it is sent. See debugTainted. */
        if (new URLSearchParams(location.search).has("debug")) {
            const local = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
            (local ? Promise.resolve({ ok: true }) : admitEditor())
                .then((verdict) => { if (verdict && verdict.ok) exposeDebug(); })
                .catch(() => { /* no debug; the game is unaffected */ });
        }

        /* The loading bar, for a player; the builder's page has its own
           business and never waits behind it. The figure's progress is the
           share of its sprites that have arrived (or failed — they are not
           coming), and the hotel view's comes from RoomLobby.progress. */
        // Before the lobby's music: behind another game it is held from the start.
        watchFront();
        if (Editor || EDITING) Boot.hide();
        else {
            Boot.start();
            Boot.poll("avatar", () => {
                if (!sprites.size) return 0;
                let n = 0;
                for (const e of sprites.values()) if (e.ready || e.failed) n++;
                return n / sprites.size;
            });
            Boot.poll("hotel", () => (Lobby && Lobby.progress ? Lobby.progress() : 1));
            /* The lobby's music, waiting for the first click or key — a
               browser plays nothing before one (see wake in js/ff-audio.js). */
            Sound.music("ambient");
        }
        preload(state.figure);
        // The hotel view and the furni that falls past it, before anything
        // else — it is the first thing on screen. Which furni is a site
        // setting the builder picks; until it answers, the game's own default
        // pair is what falls, so the title screen is never empty waiting.
        if (Lobby && !Editor) {
            Lobby.preload(() => { dirty = true; });
            loadLobbyFurni();
            /* The backdrops above come at once; the furni that falls past
               them once the library is in (furniLibrary): until then the
               lobby's pool has none of it, and nothing falls. Dealt again
               when it arrives (still behind the loading bar, which waits for
               the library), so the screen starts full as before. */
            furniLibrary().then((ok) => {
                if (!ok) return;
                Lobby.preload(() => { dirty = true; });
                if (!game) Lobby.reset();
                dirty = true;
            });
        }
        if (state.name) lookup(state.name, state.hotel);
        watchBoardActivity();
        watchBoardTabs();
        watchVisibility();
        if (!Editor) keepPassFresh();
        wirePause();
        watchOrientation();
        requestAnimationFrame(tick);

        /* A player's room is built now, not when they press Play. Deliberately
           not awaited: the loop is already painting, so the room appears
           behind the title as its pieces arrive. */
        if (!Editor) prepare();

        /* RETRY, for a levels request that failed. prepare() is the whole of
           "get this page ready to play", so a second try is simply running it
           again - it resets the title to "loading" first, which also stops a
           second press landing while the first is still out. */
        const retry = document.getElementById("ff-title-retry");
        if (retry && !Editor) retry.addEventListener("click", () => {
            published = null;
            status("", "");
            prepare();
        });
    }

    /* ---- THE CONSOLE HANDLE, for an owner or localhost only. See the gate
       in init, which is the only caller.

       `debugTainted` is set by anything here that can change how a run
       plays — a live reference handed out, a timing changed, a round skipped
       — and it is never cleared: a reference taken in one run is still in the
       console for the next. submitRun and recordRun both refuse a tainted
       page. The read-only numbers (walkMs, acceptMs, loading) and the life
       preview touch nothing and taint nothing. */
    let debugTainted = false;

    function exposeDebug() {
        const taint = () => { debugTainted = true; };
        window.FallinFurni = {
            get game() { taint(); return game; },
            get run() { taint(); return run; },
            get state() { taint(); return state; },
            nextRound() { taint(); return nextRound(); },
            /* Walk speed, live. Lower is faster; the limbs follow because
               the cycle is one stride per tile. Tell me the number that
               matches Habbo and it becomes the default. */
            get walkMs() { return WALK_MS; },
            /* The wait between sitting and the seat counting. Same reason
               as walkMs: the right number is the one that feels right, and
               that is found by trying them. */
            get acceptMs() { return ACCEPT_MS; },
            setAcceptMs(ms) {
                taint();
                const n = Number(ms);
                if (Number.isFinite(n) && n >= 0 && n <= 1500) ACCEPT_MS = n;
                return ACCEPT_MS;
            },
            get walkFrameMs() { return WALK_FRAME_MS; },
            /* The power-ups: their state, and dropping the level's now rather
               than at their moment — to look at one without waiting a round
               for it. Taints the run, as anything here that changes play
               does. */
            get power() { taint(); return power; },   // a live reference: writable, so it taints
            // The game's clock (pauses taken out), which power.until is on.
            get now() { return gameNow(); },
            dropPowerups() {
                taint();
                const list = (game && game.round && game.round.powerups) || [];
                for (const p of list) { p.after = 0; p.tryAt = 0; }
                return list;
            },
            /* Whether the room loader has the paint loop frozen. Exposed
               because a stuck `loading` looks exactly like a dead game —
               no repaint, no readout, no error — and there is otherwise
               no way to tell it from one. */
            get loading() { return loading; },
            /* The life callout, on demand - "won" or "lost" - played as it
               is in a round: the beat, then 3-2-1-Go. Display only: it
               touches no clock and no run, so it can be fired over the
               title screen to look at the thing without losing a life. */
            previewLife(kind) {
                return countIn({ kind: kind === "lost" ? "lost" : "won" });
            },
            setWalkMs(ms) {
                taint();
                const n = Number(ms);
                if (Number.isFinite(n) && n >= 80 && n <= 2000) WALK_MS = n;
                return WALK_MS;
            },
            // Whether this page's runs are off the board, and why not.
            get tainted() { return debugTainted; }
        };
    }

    /* ------------------------------------------ THE CONSOLE'S ARCHIVE, LENT

       The console on this page is the same as the homepage's, and its Add
       Maze Info form and Missing Pieces list (js/console-info.js) read the
       archive through window.MissingPieces - which js/home.js provides, and
       this page does not load. Without it the form could only offer "a maze
       that isn't listed" and the list sat on "Loading..." forever.

       So a small stand-in, with the same shape as home.js's. Nothing is
       fetched until somebody opens one of those two pages (ready() and
       archiveReady() are the only things that ask), so a player who never
       touches the console pays nothing for it. The flags are the same
       edge-cached read home.js makes. A maze's name in the list cannot open
       its window here - there is no archive window on this page - so it goes
       to the homepage's address for that window instead, which opens it. */
    if (!window.MissingPieces) {
        let records = null;             // [{ type, id, name }] once read
        let flags = null;               // Map "type:id" -> flag, once read
        const trail = new Map();        // Map "type:id" -> leads waiting
        let archiveReq = null;
        let flagsReq = null;
        const listeners = [];
        const byName = (a, b) => (typeof compareNames === "function"
            ? compareNames(a.name, b.name) : String(a.name).localeCompare(String(b.name)));

        const archiveReady = () => {
            if (!archiveReq) {
                archiveReq = Promise.all([Api.getRooms(), Api.getEvents()])
                    .then(([rooms, events]) => {
                        records = [
                            ...(rooms || []).map(r => ({ type: "maze", id: r.id, name: r.name || r.id })),
                            ...(events || []).map(e => ({ type: "event", id: e.id, name: e.title || e.id }))
                        ].filter(r => r.id).sort(byName);
                    })
                    // A failed read is asked again next time, not remembered.
                    .catch(() => { archiveReq = null; });
            }
            return archiveReq;
        };

        const loadFlags = () => {
            if (!flagsReq) {
                /* ON A TEN-SECOND LEASH (30 Sept 2026), like _getWithFallback
                   in api.js. The request is only forgotten when it settles,
                   so one that hung never did — and every later ask waited on
                   it for good. Aborting it lands in the catch below, which
                   forgets it, and the next ask tries again. */
                const leash = typeof AbortController === "undefined" ? null : new AbortController();
                const timer = leash ? setTimeout(() => leash.abort(), 10000) : null;
                flagsReq = fetch("/.netlify/functions/dead-ends", { headers: { Accept: "application/json" }, signal: leash ? leash.signal : undefined })
                    .then(res => { if (!res.ok) throw new Error(String(res.status)); return res.json(); })
                    .finally(() => { if (timer) clearTimeout(timer); })
                    .then(data => {
                        flags = new Map((data.flags || []).map(f => [`${f.type}:${f.id}`, f]));
                        (data.trail || []).forEach(t => trail.set(`${t.type}:${t.id}`, t.leads));
                        listeners.forEach(fn => { try { fn(); } catch (e) { /* a listener's own problem */ } });
                    })
                    .catch(() => { flagsReq = null; });
            }
            return flagsReq;
        };

        const gapsOf = (type, id) => (typeof DeadEnds === "undefined" || !flags
            ? [] : DeadEnds.gapsOf(type, flags.get(`${type}:${id}`) || null));

        window.MissingPieces = {
            ready: () => Promise.all([archiveReady(), loadFlags()]),
            loaded: () => !!records && !!flags,
            archiveReady,
            archiveLoaded: () => !!records,
            records: () => (records || []).slice(),
            // Oldest mark first, as on the homepage, so old asks do not sink.
            missing() {
                if (!records || !flags) return [];
                return records
                    .map(r => ({ r, pieces: gapsOf(r.type, r.id), flag: flags.get(`${r.type}:${r.id}`) || null }))
                    .filter(e => e.pieces.length)
                    .sort((a, b) => String(a.flag.markedAt || "").localeCompare(String(b.flag.markedAt || ""))
                        || byName(a.r, b.r))
                    .map(e => ({
                        type: e.r.type, id: e.r.id, name: e.r.name, pieces: e.pieces,
                        note: (e.flag && e.flag.note) || "",
                        waiting: trail.get(`${e.r.type}:${e.r.id}`) || 0
                    }));
            },
            gapsOf,
            noteLead(type, id) {
                const k = `${type}:${id}`;
                trail.set(k, (trail.get(k) || 0) + 1);
            },
            openRecord(type, id) {
                const url = `/home#${type === "event" ? "event" : "maze"}-${encodeURIComponent(id)}`;
                // The error reports' "visitor is leaving" window, as for a link (26 Oct 2026).
                if (window.MazeErrors && typeof MazeErrors.leaving === "function") MazeErrors.leaving(url);
                location.href = url;
            },
            onChange(fn) { if (typeof fn === "function") listeners.push(fn); }
        };
    }

    // init is async now (it may have to ask the server who you are), so its
    // failures would otherwise vanish into an unhandled rejection.
    // Said on the loading screen, as for a file that never came (fallinfurni.html's head).
    const start = () => {
        if (window.__ffBroken) return;
        init().catch((e) => {
            console.error("Fallin' Furni failed to start:", e);
            if (window.__ffLoadFailed) window.__ffLoadFailed();
        });
    };
    // This file ran to its end; the same script asks.
    window.__ffGameJs = true;

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", start);
    } else {
        start();
    }
})();
