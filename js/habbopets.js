/* /habbopets (10 Dec 2026, the owner's): pick a breed and a colour for a
   Habbo Origins dog, cat or croc and see it, drawn from the game's own art
   (js/habbopets-data.js) the way the game's "Pet Class" draws it:

     - three parts, tail, body and head, hung on the offsets below;
     - each pixel a grey from the breed's palette, multiplied by the colour;
     - directions 4, 5 and 6 are 2, 1 and 0 mirrored.

   The choice lives in the address after the #, so a link shows the same pet.
   After the # and not in a query: Umami counts every new address as a page
   view, and it is told to ignore that part (data-exclude-hash). */
(function () {
    "use strict";

    const DATA = window.HABBO_PETS;
    const root = document.getElementById("hp-app");
    if (!DATA || !root) return;

    /* ---- what can be picked ---- */

    // The game has no names for its colours, only the codes: these are ours.
    const COLOURS = [
        ["ff7b3a", "Orange"], ["ff9763", "Light orange"], ["ffcdb3", "Peach"],
        ["f59500", "Amber"], ["fbbd5c", "Light amber"], ["fee4b2", "Cream"],
        ["edd400", "Yellow"], ["f5e759", "Light yellow"], ["fbf8b1", "Pale yellow"],
        ["84a95f", "Green"], ["b0c993", "Light green"], ["dbefc7", "Pale green"],
        ["65b197", "Teal"], ["91c7b5", "Light teal"], ["c5edde", "Mint"],
        ["7f89b2", "Blue"], ["98a1c5", "Light blue"], ["cad2ec", "Pale blue"],
        ["a47fb8", "Purple"], ["c09ed5", "Lilac"], ["dbc7e9", "Pale lilac"],
        ["bd7e9d", "Plum"], ["da9dbd", "Rose"], ["ecc6db", "Pale pink"],
        ["dd7b7d", "Red"], ["f08b90", "Coral"], ["f9babf", "Pink"],
        ["ababab", "Grey"], ["d4d4d4", "Light grey"], ["ffffff", "White"],
        ["d98961", "Brown"], ["dfa281", "Light brown"], ["f1d2c2", "Beige"],
        ["d5b35f", "Gold"], ["dac480", "Sand"]
    ].map(([hex, name]) => ({ hex, name, weight: 1 }));

    /* The crocs' list names each ordinary colour three times and the first two
       once; its own notes call those two rare. Hence the weights. */
    const CROC_COLOURS = [
        ["fcfad3", "White", 1], ["eaa7af", "Pink", 1],
        ["86bc40", "Leaf green", 3], ["e8ce25", "Yellow", 3], ["8e8839", "Olive", 3],
        ["888f67", "Khaki", 3], ["5e9414", "Forest green", 3], ["84ce84", "Mint green", 3],
        ["96e75a", "Apple green", 3], ["88e70d", "Lime", 3], ["b99105", "Mustard", 3],
        ["c8d71d", "Citrus", 3], ["838851", "Moss", 3], ["c08337", "Brown", 3],
        ["83a785", "Sage", 3]
    ].map(([hex, name, weight]) => ({ hex, name, weight, rare: weight === 1 }));

    const PETS = {
        dog: { one: "dog", head: "dog", tail: "short", colours: COLOURS, shade: i => i, start: [1, 29] },
        cat: { one: "cat", head: "cat", tail: "long", colours: COLOURS, shade: i => i, start: [6, 0] },
        croc: { one: "croc", head: "croco", tail: "flat", colours: CROC_COLOURS, shade: () => 25, start: [2, 2] }
    };

    /* `offsets` names the row of OFFSETS the head and tail hang on; `head`,
       `tail` and `body` the action each part is drawn in. */
    const POSES = [
        { id: "stand", name: "Stand", body: "std", offsets: "std" },
        { id: "walk", name: "Walk", body: "wlk", offsets: "std", frames: 4 },
        { id: "sit", name: "Sit", body: "sit", offsets: "sit" },
        { id: "lie", name: "Lie down", body: "lay", offsets: "lay" },
        { id: "sleep", name: "Sleep", body: "lay", offsets: "slp", head: "slp", asleep: true },
        { id: "beg", name: "Beg", body: "beg", offsets: "beg", head: "beg" },
        { id: "pounce", name: "Pounce", body: "rdy", offsets: "rdy" },
        { id: "jump", name: "Jump", body: "jmp", offsets: "jmp", frames: 4 },
        { id: "dead", name: "Play dead", body: "ded", offsets: "ded", head: "ded", tail: "ded", asleep: true }
    ];
    const FRAME_MS = 170;

    /* Where the head and the tail hang, from the game's offset.dogcat.large
       and offset.croco.large: for directions 0, 1, 2, 3 and 7. */
    const DOGCAT = {
        hd: {
            std: [[36, -21], [38, -18], [37, -18], [32, -15], [32, -20]],
            sit: [[36, -21], [38, -18], [37, -18], [32, -14], [32, -17]],
            lay: [[36, -13], [38, -11], [37, -12], [32, -8], [32, -11]],
            slp: [[36, -11], [38, -9], [37, -10], [32, -6], [32, -9]],
            rdy: [[35, -17], [38, -11], [37, -7], [32, -11], [32, -17]],
            beg: [[24, -24], [25, -27], [26, -28], [32, -26], [32, -24]],
            ded: [[40, -3], [38, 1], [37, 5], [32, 8], [32, -7]],
            jmp2: [[36, -33], [38, -30], [37, -30], [32, -27], [32, -32]],
            jmp3: [[36, -25], [38, -22], [37, -22], [32, -19], [32, -24]]
        },
        tl: {
            std: [[21, -10], [20, -12], [23, -19], [32, -23], [32, -10]],
            sit: [[21, -2], [22, -1], [23, -6], [32, -19], [32, -3]],
            lay: [[21, 1], [18, -1], [23, -10], [32, -15], [32, 0]],
            slp: [[21, 1], [18, -1], [23, -10], [32, -15], [32, 0]],
            rdy: [[21, -10], [20, -12], [23, -19], [32, -23], [32, -11]],
            beg: [[21, -2], [22, -1], [23, -5], [32, -14], [32, 1]],
            ded: [[23, 2], [18, 1], [23, -19], [32, -20], [32, -10]],
            jmp2: [[21, -16], [20, -18], [23, -25], [32, -28], [32, -16]],
            jmp3: [[21, -20], [20, -22], [23, -29], [32, -33], [32, -20]]
        }
    };
    const CROCO = {
        hd: Object.assign({}, DOGCAT.hd, {
            sit: [[34, -21], [37, -19], [37, -20], [32, -19], [32, -17]],
            lay: [[37, -14], [38, -13], [39, -13], [32, -10], [32, -11]],
            slp: [[36, -13], [39, -11], [39, -10], [32, -7], [32, -9]],
            rdy: [[35, -17], [39, -13], [38, -10], [32, -11], [32, -17]],
            beg: [[23, -30], [26, -31], [28, -31], [32, -29], [32, -26]]
        }),
        tl: Object.assign({}, DOGCAT.tl, {
            sit: [[20, 1], [22, -1], [23, -6], [32, -17], [32, -3]],
            lay: [[19, 2], [18, -1], [23, -10], [32, -15], [32, 0]],
            slp: [[19, 2], [18, -1], [23, -10], [32, -15], [32, 0]],
            rdy: [[21, -10], [20, -12], [23, -19], [32, -24], [32, -11]],
            beg: [[21, 1], [22, -1], [23, -5], [32, -14], [32, 1]]
        })
    };

    const FLIP = [0, 1, 2, 3, 2, 1, 0, 7];
    /* The game's own canvas for a pet is 62 square, and cuts off a paw or a tail
       that hangs below it; ours has room for them, and is as wide as a tile, so
       a mirrored pet turns about the tile's middle. */
    const BASE = 62, SIZE = 64, TALL = 74;
    /* Where that canvas stands on a floor tile (the game's Pet Class): the
       tile's middle is under its column 32 and row 44, and in a room every part
       is then drawn 8 higher (pLocFix), which puts the four feet around the
       middle. The shadow is not raised. */
    const MIDDLE = { x: 32, y: 44 }, RAISED = 8;
    const STAGE = { w: 80, h: 78, x: 8, y: 9 };

    /* ---- drawing ---- */

    const charAt = {};
    for (let i = 0; i < DATA.chars.length; i++) charAt[DATA.chars[i]] = i;
    const bytes = hex => [0, 2, 4].map(i => parseInt(hex.substr(i, 2), 16));

    // One colour per palette entry, for a breed's palette worn in a colour.
    const tables = new Map();
    function colourTable(shade, hex) {
        const key = shade + hex;
        if (tables.has(key)) return tables.get(key);
        const tint = bytes(hex), greys = DATA.shades[shade], out = [];
        for (let i = 0; i < DATA.chars.length; i++) {
            const red = DATA.reds[DATA.chars[i]];
            const g = parseInt(greys.substr(i * 2, 2), 16);
            out.push((red ? bytes(red) : [g, g, g]).map((v, c) => Math.round(v * tint[c] / 255)));
        }
        if (tables.size > 80) tables.clear();
        tables.set(key, out);
        return out;
    }

    const part = (action, what, model, dir, frame) =>
        DATA.parts[action + "_" + what + "_" + model + "_" + dir + "_" + frame];

    function bodyFrame(pose, dir, frame) {
        // The stand-ins the game's memberalias.index names for these two.
        if (pose.body === "wlk" && frame % 2 === 0) return part("std", "bd", "round", dir, 0);
        if (pose.body === "jmp" && frame < 2) return part(frame ? "sit" : "rdy", "bd", "round", dir, 0);
        return part(pose.body, "bd", "round", dir, frame);
    }
    function headPart(pet, act, dir) {
        if (act === "slp" && pet.head !== "croco") act = "eyb";
        if (act === "beg" && pet.head !== "croco") act = "tng";
        return part(act, "hd", pet.head, dir, 0);
    }
    function offsetRow(pose, frame) {
        if (pose.offsets !== "jmp") return pose.offsets;
        return ["rdy", "sit", "jmp2", "jmp3"][frame];
    }

    /* The pet as palette entries (-1 nothing),
       which is the same whatever breed and colour it wears. */
    function compose(petId, pose, direction, frame, blink) {
        const pet = PETS[petId], dir = FLIP[direction], flipped = dir !== direction;
        const table = petId === "croc" ? CROCO : DOGCAT, row = offsetRow(pose, frame);
        const at = Math.min(dir + 1, 5) - 1;
        const grid = new Int16Array(SIZE * TALL).fill(-1);
        const head = [headPart(pet, blink && !pose.head ? "eyb" : (pose.head || "std"), dir), table.hd[row][at]];
        const body = [bodyFrame(pose, dir, frame), [0, 0]];
        const tail = [part(pose.tail || "std", "tl", pet.tail, dir, 0), table.tl[row][at]];
        // Back to front (Pet Class, arrangeParts).
        const order = direction === 7 ? [head, body, tail]
            : direction === 6 || direction === 0 ? [body, head, tail]
            : [tail, body, head];
        for (const [sprite, off] of order) {
            if (!sprite) continue;
            const [w, h, rx, ry, px] = sprite;
            const left = off[0] - rx, top = BASE - ry - 10 + off[1];
            for (let y = 0; y < h; y++) {
                for (let x = 0; x < w; x++) {
                    const c = px[y * w + x];
                    if (c === " ") continue;
                    const X = flipped ? SIZE - 1 - (left + x) : left + x, Y = top + y;
                    if (X >= 0 && X < SIZE && Y >= 0 && Y < TALL) grid[Y * SIZE + X] = charAt[c];
                }
            }
        }
        return grid;
    }

    function bounds(grid) {
        let l = SIZE, r = -1, t = TALL, b = -1;
        grid.forEach((v, i) => {
            if (v < 0) return;
            const x = i % SIZE, y = (i - x) / SIZE;
            if (x < l) l = x;
            if (x > r) r = x;
            if (y < t) t = y;
            if (y > b) b = y;
        });
        return { x: l, y: t, w: r - l + 1, h: b - t + 1 };
    }

    // `grid` painted on `ctx` with the canvas's corner at (dx, dy), `scale` times its size.
    function paint(ctx, grid, colours, dx, dy, scale) {
        for (let i = 0; i < grid.length; i++) {
            if (grid[i] < 0) continue;
            const x = i % SIZE, y = (i - x) / SIZE, c = colours[grid[i]];
            ctx.fillStyle = "rgb(" + c[0] + "," + c[1] + "," + c[2] + ")";
            ctx.fillRect((x + dx) * scale, (y + dy) * scale, scale, scale);
        }
    }

    /* ---- the choice ---- */

    const state = { pet: "dog", pose: POSES[0], direction: 4, frame: 0, blink: false };
    // Each pet keeps its own breed and colour, so a look at the crocs doesn't lose the cat.
    const picked = {};
    for (const id in PETS) picked[id] = { breed: PETS[id].start[0], colour: PETS[id].start[1] };

    const slug = s => s.toLowerCase().replace(/['’]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    const breedName = (pet = state.pet) => DATA.breeds[pet][picked[pet].breed];
    const colour = (pet = state.pet) => PETS[pet].colours[picked[pet].colour];
    const address = () => "#" + state.pet + "/" + slug(breedName()) + "/" + slug(colour().name);

    function readAddress() {
        let bits;
        try { bits = decodeURIComponent(location.hash.slice(1)).toLowerCase().split("/"); } catch (e) { return false; }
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
    // A path as well as the #: <base href="/"> would take a bare "#..." to the landing page.
    // Once the choosing pauses: browsers refuse a page that changes it too often,
    // as an arrow key held down would.
    let writing = null;
    const writeAddress = () => { clearTimeout(writing); writing = setTimeout(writeNow, 250); };
    const writeNow = () => {
        try { history.replaceState(history.state, "", location.pathname + location.search + address()); } catch (e) { /* only the address */ }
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

    const thumbs = { grids: {}, box: {} };
    function thumb(canvas, petId, breed, hex) {
        if (!thumbs.grids[petId]) {
            thumbs.grids[petId] = compose(petId, POSES[0], 4, 0, false);
            thumbs.box[petId] = bounds(thumbs.grids[petId]);
        }
        const box = thumbs.box[petId];
        canvas.width = box.w;
        canvas.height = box.h;
        paint(canvas.getContext("2d"), thumbs.grids[petId], colourTable(PETS[petId].shade(breed), hex), -box.x, -box.y, 1);
    }

    /* The three sets of buttons are radio groups: one stop for the Tab key,
       and the arrows move through them, up and down by what is above and below. */
    function radios(host, onPick) {
        host.addEventListener("click", e => {
            const b = e.target.closest("[role=radio]");
            if (b && host.contains(b)) onPick(Number(b.dataset.i));
        });
        host.addEventListener("keydown", e => {
            const all = [...host.querySelectorAll("[role=radio]")], now = all.indexOf(document.activeElement);
            if (now < 0 || e.ctrlKey || e.metaKey || e.altKey) return;
            let to = null;
            if (e.key === "ArrowRight") to = (now + 1) % all.length;
            else if (e.key === "ArrowLeft") to = (now - 1 + all.length) % all.length;
            else if (e.key === "Home") to = 0;
            else if (e.key === "End") to = all.length - 1;
            else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                const me = all[now].getBoundingClientRect(), down = e.key === "ArrowDown";
                let best = Infinity;
                all.forEach((b, i) => {
                    const r = b.getBoundingClientRect(), dy = down ? r.top - me.top : me.top - r.top;
                    if (dy < 2) return;
                    const far = dy * 10 + Math.abs(r.left + r.width / 2 - me.left - me.width / 2);
                    if (far < best) { best = far; to = i; }
                });
                if (to === null) { e.preventDefault(); return; }
            } else return;
            e.preventDefault();
            onPick(to);
            const b = host.querySelector('[role=radio][aria-checked="true"]');
            if (b) b.focus();
        });
    }
    function mark(host, index) {
        host.querySelectorAll("[role=radio]").forEach(b => {
            const on = Number(b.dataset.i) === index;
            b.setAttribute("aria-checked", String(on));
            b.tabIndex = on ? 0 : -1;
        });
    }
    function radio(className, index, label) {
        const b = document.createElement("button");
        b.type = "button";
        b.className = className;
        b.dataset.i = index;
        b.setAttribute("role", "radio");
        if (label) { b.setAttribute("aria-label", label); b.title = label; }
        return b;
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
    document.addEventListener("keydown", e => {
        if (e.key === "Escape" && !overlay.hidden) { e.preventDefault(); closeSave(); }
    });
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

    window.addEventListener("hashchange", () => {
        if (!readAddress()) return;
        clearTimeout(writing);
        buildPet();
        show(true);
        animate();
    });

    readAddress();
    buildPet();
    show(true);
    animate();
    root.classList.add("is-ready");
})();
