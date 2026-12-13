/* Habbo Pets (10 Dec 2026, the owner's): pick a breed and a colour for a
   Habbo Origins dog, cat or croc and see it. The drawing is
   js/habbopets-art.js's. This is the page in the homepage's Habbo Pets window
   (js/habbopets-window.js), which keeps the address for it.

   The choice lives in the address after the #, so a link shows the same pet.
   After the # and not in a query: Umami counts every new address as a page
   view, and it is told to ignore that part (data-exclude-hash). */
(function () {
    "use strict";

    // The window on the homepage this page is in. Opened on its own, it goes there.
    const host = (() => { try { return window.parent !== window && window.parent.HabboPetsWindow; } catch (e) { return null; } })();
    if (window.top === window) { location.replace("/habbopets" + location.hash); return; }

    const DATA = window.HABBO_PETS;
    const root = document.getElementById("hp-app");
    if (!DATA || !root) return;

    const {
        PETS, POSES, FLIP, FRAME_MS, SIZE, MIDDLE, RAISED, STAGE,
        slug, compose, bounds, paint, colourTable, thumb, radios, mark, radio
    } = window.HabboPetArt;

    /* ---- the choice ---- */

    const state = { pet: "dog", pose: POSES[0], direction: 4, frame: 0, blink: false };
    // Each pet keeps its own breed and colour, so a look at the crocs doesn't lose the cat.
    const picked = {};
    for (const id in PETS) picked[id] = { breed: PETS[id].start[0], colour: PETS[id].start[1] };

    const breedName = (pet = state.pet) => DATA.breeds[pet][picked[pet].breed];
    const colour = (pet = state.pet) => PETS[pet].colours[picked[pet].colour];
    const address = () => "#" + state.pet + "/" + slug(breedName()) + "/" + slug(colour().name);

    function readAddress(hash) {
        let bits;
        try { bits = decodeURIComponent(hash.slice(1)).toLowerCase().split("/"); } catch (e) { return false; }
        // Not ours ("#", "#hp-main" from the skip link): leave the pet as it is.
        const id = Object.prototype.hasOwnProperty.call(PETS, bits[0]) ? bits[0] : null;
        if (!id) return false;
        state.pet = id;
        const b = DATA.breeds[id].findIndex(n => slug(n) === bits[1]);
        const c = PETS[id].colours.findIndex(x => slug(x.name) === bits[2] || x.hex === bits[2]);
        if (b > -1) picked[id].breed = b;
        if (c > -1) picked[id].colour = c;
        return true;
    }
    // Once the choosing pauses: browsers refuse a page that changes it too often,
    // as an arrow key held down would.
    let writing = null;
    const writeAddress = () => { clearTimeout(writing); writing = setTimeout(writeNow, 250); };
    const writeNow = () => {
        if (host) host.picked(address());
    };

    /* ---- the page ---- */

    const $ = id => document.getElementById(id);
    const stage = $("hp-stage"), stageCtx = stage.getContext("2d");
    stage.width = STAGE.w;
    stage.height = STAGE.h;
    const still = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : { matches: false };
    const status = $("hp-status");

    function drawFloor(ctx) {
        // One floor tile, 64 by 32, under the pet.
        const css = getComputedStyle(stage);
        const ink = name => css.getPropertyValue(name).trim();
        const cx = STAGE.x + MIDDLE.x, cy = STAGE.y + MIDDLE.y;
        for (let y = 0; y < 16; y++) {
            const half = 2 + y * 2;
            ctx.fillStyle = ink("--hp-tile-edge") || "#8a7652";
            ctx.fillRect(cx - half, cy - 16 + y, half * 2, 1);
            ctx.fillRect(cx - half, cy + 15 - y, half * 2, 1);
        }
        for (let y = 1; y < 16; y++) {
            const half = y * 2;
            ctx.fillStyle = ink("--hp-tile") || "#b7a075";
            ctx.fillRect(cx - half, cy - 16 + y, half * 2, 1);
            ctx.fillRect(cx - half, cy + 15 - y, half * 2, 1);
        }
        // Its thickness: the two sides that face us.
        for (let x = 0; x < 32; x++) {
            const y = cy + (x >> 1);
            ctx.fillStyle = ink("--hp-tile-left") || "#7d6a48";
            ctx.fillRect(cx - 32 + x, y + 1, 1, 4);
            ctx.fillStyle = ink("--hp-tile-right") || "#665638";
            ctx.fillRect(cx + 31 - x, y + 1, 1, 4);
        }
    }

    function drawShadow(ctx) {
        const [w, h, rx, ry, px] = DATA.parts.std_sd_001_0_0;
        ctx.fillStyle = "rgba(0, 0, 0, 0.16)";
        const flipped = FLIP[state.direction] !== state.direction;
        for (let i = 0; i < w * h; i++) {
            if (px[i] === " ") continue;
            const x = i % w - rx;
            ctx.fillRect(STAGE.x + (flipped ? SIZE - 1 - x : x), STAGE.y + MIDDLE.y - ry + Math.floor(i / w), 1, 1);
        }
    }

    function drawStage() {
        const c = colour();
        stageCtx.clearRect(0, 0, STAGE.w, STAGE.h);
        drawFloor(stageCtx);
        drawShadow(stageCtx);
        paint(stageCtx, compose(state.pet, state.pose, state.direction, state.frame, state.blink),
            colourTable(PETS[state.pet].shade(picked[state.pet].breed), c.hex), STAGE.x, STAGE.y - RAISED, 1);
    }

    /* Walk and Jump step through the game's four frames; the rest blink now and
       then, as the game's do. Not while the tab is hidden, nor for anyone who
       asked for less motion: they get a step of the walk, standing still. */
    let timer = null;
    function animate() {
        clearTimeout(timer);
        state.blink = false;
        state.frame = state.pose.frames ? (still.matches ? (state.pose.id === "jump" ? 2 : 1) : 0) : 0;
        drawStage();
        if (still.matches || document.hidden) return;
        if (state.pose.frames) {
            timer = setTimeout(function step() {
                state.frame = (state.frame + 1) % state.pose.frames;
                drawStage();
                timer = setTimeout(step, FRAME_MS);
            }, FRAME_MS);
        } else if (!state.pose.asleep) {
            timer = setTimeout(function blink() {
                state.blink = !state.blink;
                drawStage();
                timer = setTimeout(blink, state.blink ? 160 : 2200 + Math.random() * 3200);
            }, 2400);
        }
    }
    document.addEventListener("visibilitychange", animate);
    if (still.addEventListener) still.addEventListener("change", animate);

    // How often the shop's own roll gives exactly this pet.
    function odds() {
        const pet = PETS[state.pet];
        const total = pet.colours.reduce((n, c) => n + c.weight, 0) * DATA.breeds[state.pet].length;
        return Math.round(total / colour().weight);
    }

    const coloursHost = $("hp-colours"), breedsHost = $("hp-breeds"), posesHost = $("hp-poses");

    POSES.forEach((p, i) => {
        const b = radio("hp-pose", i);
        b.textContent = p.name;
        posesHost.appendChild(b);
    });

    // Redrawn only when the pet changes; a new colour repaints the breeds' pictures.
    function buildPet() {
        const id = state.pet, pet = PETS[id];
        document.querySelectorAll("[data-pet]").forEach(b => {
            const on = b.dataset.pet === id;
            b.classList.toggle("active", on);
            b.setAttribute("aria-pressed", String(on));
        });
        root.dataset.showing = id;
        coloursHost.textContent = "";
        pet.colours.forEach((c, i) => {
            const b = radio("hp-swatch" + (c.rare ? " is-rare" : ""), i, c.name + (c.rare ? " (rare)" : ""));
            b.style.setProperty("--swatch", "#" + c.hex);
            coloursHost.appendChild(b);
        });
        breedsHost.textContent = "";
        DATA.breeds[id].forEach((name, i) => {
            const b = radio("hp-breed", i);
            if (id !== "croc") b.appendChild(document.createElement("canvas"));
            const s = document.createElement("span");
            s.textContent = name;
            b.appendChild(s);
            breedsHost.appendChild(b);
        });
        $("hp-colour-count").textContent = pet.colours.length;
        $("hp-breed-count").textContent = DATA.breeds[id].length;
        $("hp-croc-note").hidden = id !== "croc";
        $("hp-rare-note").hidden = id !== "croc";
    }

    function show(repaint) {
        const id = state.pet, c = colour();
        mark(coloursHost, picked[id].colour);
        mark(breedsHost, picked[id].breed);
        mark(posesHost, POSES.indexOf(state.pose));
        $("hp-name").textContent = breedName();
        $("hp-colour-name").textContent = c.name;
        $("hp-colour-hex").textContent = "#" + c.hex.toUpperCase();
        $("hp-chip").style.setProperty("--swatch", "#" + c.hex);
        $("hp-odds").textContent = "1 in " + odds();
        stage.setAttribute("aria-label", c.name + " " + breedName() + ", a " + PETS[id].one + ": " + state.pose.name.toLowerCase());
        if (repaint && id !== "croc") {
            breedsHost.querySelectorAll("canvas").forEach((cv, i) => thumb(cv, id, i, c.hex));
        }
    }

    function pickPet(id) {
        if (id === state.pet) return;
        state.pet = id;
        buildPet();
        show(true);
        animate();
        writeAddress();
    }

    radios(coloursHost, i => { picked[state.pet].colour = i; show(true); animate(); writeAddress(); });
    radios(breedsHost, i => { picked[state.pet].breed = i; show(false); animate(); writeAddress(); });
    radios(posesHost, i => { state.pose = POSES[i]; show(false); animate(); });

    document.querySelectorAll("[data-pet]").forEach(b => {
        // A small portrait on each tab: its starting breed in its starting colour.
        const cv = b.querySelector("canvas"), id = b.dataset.pet;
        if (cv) thumb(cv, id, PETS[id].start[0], PETS[id].colours[PETS[id].start[1]].hex);
        b.addEventListener("click", () => pickPet(b.dataset.pet));
    });

    const turn = by => { state.direction = (state.direction + by + 8) % 8; drawStage(); };
    $("hp-turn-left").addEventListener("click", () => turn(1));
    $("hp-turn-right").addEventListener("click", () => turn(-1));

    // A roll of the shop's own dice: the breeds even, the colours by their weights.
    $("hp-random").addEventListener("click", () => {
        const pet = PETS[state.pet], mine = picked[state.pet], was = mine.breed + "/" + mine.colour;
        do {
            mine.breed = Math.floor(Math.random() * DATA.breeds[state.pet].length);
            let roll = Math.random() * pet.colours.reduce((n, c) => n + c.weight, 0);
            mine.colour = pet.colours.findIndex(c => (roll -= c.weight) < 0);
        } while (mine.breed + "/" + mine.colour === was);
        show(true);
        animate();
        writeAddress();
        say(colour().name + " " + breedName());
    });

    let sayTimer = null;
    function say(text) {
        status.textContent = text;
        clearTimeout(sayTimer);
        sayTimer = setTimeout(() => { status.textContent = ""; }, 2600);
    }
    // The button answers for itself for a moment.
    function answer(button, text) {
        const label = button.dataset.label || (button.dataset.label = button.textContent);
        button.textContent = text;
        clearTimeout(button._back);
        button._back = setTimeout(() => { button.textContent = label; }, 1800);
        say(text);
    }
    const counted = (name) => { if (window.Track) window.Track.event(name, state.pet); };

    $("hp-share").addEventListener("click", async e => {
        const b = e.currentTarget, link = location.origin + "/habbopets" + address();
        try {
            await navigator.clipboard.writeText(link);
        } catch (err) {
            // No clipboard (an older browser, or it said no): the old way.
            const t = document.createElement("textarea");
            t.value = link;
            t.setAttribute("readonly", "");
            t.style.cssText = "position:fixed;top:0;left:0;opacity:0";
            document.body.appendChild(t);
            t.select();
            let ok = false;
            try { ok = document.execCommand("copy"); } catch (e2) { /* as below */ }
            t.remove();
            b.focus();
            if (!ok) { answer(b, "Couldn't copy"); return; }
        }
        answer(b, "Link copied");
        counted("pets-share");
    });

    /* ---- saving ---- */

    /* An animated GIF of some frames, looping for ever, see-through behind the
       pet. Nothing is lost to the format: a pet wears at most 66 colours and a
       GIF holds 256, so each is kept exactly. `box` is the part of the canvas
       to keep, the same for every frame so the pet doesn't jitter. */
    function makeGif(grids, box, colours, scale, ms) {
        const BITS = 7, CLEAR_PIXEL = 127;      // 128 colours, the last of them see-through
        const w = box.w * scale, h = box.h * scale, out = [];
        const u16 = n => out.push(n & 255, n >> 8);
        const text = t => { for (const c of t) out.push(c.charCodeAt(0)); };
        text("GIF89a");
        u16(w); u16(h);
        out.push(0xf0 | (BITS - 1), CLEAR_PIXEL, 0);
        for (let i = 0; i < 1 << BITS; i++) out.push(...(colours[i] || [0, 0, 0]));
        out.push(0x21, 0xff, 11);
        text("NETSCAPE2.0");
        out.push(3, 1, 0, 0, 0);                // loop for ever
        for (const grid of grids) {
            out.push(0x21, 0xf9, 4, 0x09);      // clear this frame away before the next; has a see-through colour
            u16(Math.round(ms / 10));
            out.push(CLEAR_PIXEL, 0, 0x2c);
            u16(0); u16(0); u16(w); u16(h);
            out.push(0, BITS);
            const px = new Uint8Array(w * h);
            for (let y = 0; y < h; y++) {
                const row = (box.y + Math.floor(y / scale)) * SIZE + box.x;
                for (let x = 0; x < w; x++) {
                    const v = grid[row + Math.floor(x / scale)];
                    px[y * w + x] = v < 0 ? CLEAR_PIXEL : v;
                }
            }
            const data = lzw(px, BITS);
            for (let i = 0; i < data.length; i += 255) {
                const block = data.slice(i, i + 255);
                out.push(block.length, ...block);
            }
            out.push(0);
        }
        out.push(0x3b);
        return new Blob([new Uint8Array(out)], { type: "image/gif" });
    }

    // GIF's own compression (LZW, codes growing from bits + 1 to 12 bits).
    function lzw(px, bits) {
        const CLEAR = 1 << bits, END = CLEAR + 1, out = [];
        let table = new Map(), next = END + 1, size = bits + 1, hold = 0, held = 0;
        const emit = code => {
            hold |= code << held;
            held += size;
            while (held >= 8) { out.push(hold & 255); hold >>>= 8; held -= 8; }
        };
        emit(CLEAR);
        let run = px[0];
        for (let i = 1; i < px.length; i++) {
            const key = run << 8 | px[i], known = table.get(key);
            if (known !== undefined) { run = known; continue; }
            emit(run);
            if (next === 4096) {
                emit(CLEAR);
                table = new Map();
                next = END + 1;
                size = bits + 1;
            } else {
                if (next >= 1 << size) size++;
                table.set(key, next++);
            }
            run = px[i];
        }
        emit(run);
        emit(END);
        if (held) out.push(hold & 255);
        return out;
    }

    const savePng = (grid, box, colours, scale) => new Promise(done => {
        const cv = document.createElement("canvas");
        cv.width = box.w * scale;
        cv.height = box.h * scale;
        paint(cv.getContext("2d"), grid, colours, -box.x, -box.y, scale);
        cv.toBlob(done, "image/png");
    });

    /* The Save Image window (the owner's): how many times the game's own size,
       with the picture itself above, moving if it will. Walk and Jump, the
       poses that move, are a GIF of all their frames; the rest are a PNG. */
    const overlay = $("hp-save-overlay"), saveWindow = $("hp-save-window"), opener = $("hp-save");
    const saveCanvas = $("hp-save-canvas"), saveGo = $("hp-save-go");
    const sizeButtons = [...document.querySelectorAll("#hp-save-sizes [data-scale]")];
    // The biggest whole size the window has room for: 8x is shown at half its size.
    const SHOWN = 4;
    let shot = null, shotScale = 3, shotTimer = null;

    function takeShot() {
        const pose = state.pose, moving = !!pose.frames, grids = [];
        for (let f = 0; f < (pose.frames || 1); f++) grids.push(compose(state.pet, pose, state.direction, f, false));
        const all = grids.map(bounds), x = Math.min(...all.map(o => o.x)), y = Math.min(...all.map(o => o.y));
        return {
            moving, grids,
            box: { x, y, w: Math.max(...all.map(o => o.x + o.w)) - x, h: Math.max(...all.map(o => o.y + o.h)) - y },
            colours: colourTable(PETS[state.pet].shade(picked[state.pet].breed), colour().hex),
            title: colour().name + " " + breedName() + ", " + pose.name.toLowerCase(),
            name: slug(colour().name + " " + breedName() + (moving ? " " + pose.name : ""))
        };
    }

    function drawShot(frame) {
        const ctx = saveCanvas.getContext("2d");
        ctx.clearRect(0, 0, saveCanvas.width, saveCanvas.height);
        paint(ctx, shot.grids[frame], shot.colours, -shot.box.x, -shot.box.y, 1);
    }

    function sizeShot(scale) {
        shotScale = scale;
        sizeButtons.forEach(b => b.setAttribute("aria-pressed", String(Number(b.dataset.scale) === scale)));
        const { w, h } = shot.box, shown = Math.min(scale, SHOWN);
        saveCanvas.style.width = w * shown + "px";
        saveCanvas.style.height = h * shown + "px";
        $("hp-save-size").textContent = w * scale + " x " + h * scale + " pixels" + (shown < scale ? ", shown at half size" : "");
    }

    function openSave() {
        shot = takeShot();
        saveCanvas.width = shot.box.w;
        saveCanvas.height = shot.box.h;
        saveCanvas.setAttribute("aria-label", shot.title);
        sizeShot(shotScale);
        // "Saved" was about the last picture.
        clearTimeout(saveGo._back);
        if (saveGo.dataset.label) saveGo.textContent = saveGo.dataset.label;
        saveWindow.style.transform = "";
        drag.x = drag.y = 0;
        let frame = shot.moving && still.matches ? (state.pose.id === "jump" ? 2 : 1) : 0;
        drawShot(frame);
        if (shot.moving && !still.matches) {
            shotTimer = setInterval(() => { frame = (frame + 1) % shot.grids.length; drawShot(frame); }, FRAME_MS);
        }
        overlay.hidden = false;
        saveWindow.focus();
    }
    function closeSave() {
        if (overlay.hidden) return;
        clearInterval(shotTimer);
        overlay.hidden = true;
        opener.focus();
    }

    opener.addEventListener("click", openSave);
    $("hp-save-close").addEventListener("click", closeSave);
    sizeButtons.forEach(b => b.addEventListener("click", () => sizeShot(Number(b.dataset.scale))));
    /* Tab kept inside the Save Image window while it is open (13 Dec 2026,
       the bug scan): it is aria-modal, but this frame page has no site.js
       FocusTrap, so Tab walked out onto the pet page behind it. */
    document.addEventListener("keydown", e => {
        if (e.key !== "Tab" || overlay.hidden || e.defaultPrevented) return;
        const stops = [...saveWindow.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')]
            .filter(el => !el.disabled && !el.hidden && el.getClientRects().length);
        if (!stops.length) { e.preventDefault(); saveWindow.focus(); return; }
        const first = stops[0], last = stops[stops.length - 1], at = document.activeElement;
        const inside = saveWindow.contains(at);
        if (e.shiftKey && (!inside || at === first || at === saveWindow)) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && (!inside || at === last)) { e.preventDefault(); first.focus(); }
    });
    document.addEventListener("keydown", e => {
        if (e.key !== "Escape" || e.defaultPrevented) return;
        e.preventDefault();
        if (!overlay.hidden) closeSave();
        else if (host) host.escape();
    });
    $("hp-close").addEventListener("click", e => { if (host) { e.preventDefault(); host.close(); } });
    // Pressed and let go outside the window: a drag that ends out there isn't a press.
    let pressedOutside = false;
    overlay.addEventListener("pointerdown", e => { pressedOutside = e.target === overlay; });
    overlay.addEventListener("click", e => { if (pressedOutside && e.target === overlay) closeSave(); });

    // Dragged by the yellow, as the Console is, and kept on the page.
    const saveFrame = saveWindow.querySelector(".console-frame");
    const drag = { id: null, x: 0, y: 0 };
    saveFrame.addEventListener("pointerdown", e => {
        if ((e.pointerType === "mouse" && e.button !== 0) || e.target.closest("button, .console-screen")) return;
        const r = saveWindow.getBoundingClientRect();
        Object.assign(drag, { id: e.pointerId, fromX: e.clientX - drag.x, fromY: e.clientY - drag.y, homeX: r.left - drag.x, homeY: r.top - drag.y, w: r.width, h: r.height });
        saveFrame.classList.add("is-dragging");
        try { saveFrame.setPointerCapture(e.pointerId); } catch (err) { /* already gone */ }
        e.preventDefault();
    });
    saveFrame.addEventListener("pointermove", e => {
        if (drag.id !== e.pointerId) return;
        const held = (v, home, size, room) => Math.max(-home, Math.min(Math.max(-home, room - size - home), v));
        drag.x = held(e.clientX - drag.fromX, drag.homeX, drag.w, innerWidth);
        drag.y = held(e.clientY - drag.fromY, drag.homeY, drag.h, innerHeight);
        saveWindow.style.transform = "translate(" + Math.round(drag.x) + "px, " + Math.round(drag.y) + "px)";
    });
    ["pointerup", "pointercancel"].forEach(t => saveFrame.addEventListener(t, e => {
        if (drag.id !== e.pointerId) return;
        drag.id = null;
        saveFrame.classList.remove("is-dragging");
    }));

    saveGo.addEventListener("click", async () => {
        const { moving, grids, box, colours, name } = shot, scale = shotScale;
        const blob = moving ? makeGif(grids, box, colours, scale, FRAME_MS) : await savePng(grids[0], box, colours, scale);
        if (!blob) { answer(saveGo, "Couldn't save"); return; }
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = name + "-" + scale + "x" + (moving ? ".gif" : ".png");
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 10000);
        answer(saveGo, "Saved");
        counted("pets-save");
    });

    // Another pet asked for in the homepage's address bar (js/habbopets-window.js).
    window.HabboPetsShow = hash => {
        if (!readAddress(hash)) return;
        clearTimeout(writing);
        buildPet();
        show(true);
        animate();
    };

    readAddress(location.hash);
    buildPet();
    show(true);
    animate();
    root.classList.add("is-ready");
})();
