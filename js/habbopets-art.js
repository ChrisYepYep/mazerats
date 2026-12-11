/* The Habbo Origins pets, drawn (11 Dec 2026; out of js/habbopets.js, where it
   was written on 10 Dec): what can be picked and how a pet is put together
   from the game's own art (js/habbopets-data.js), the way the game's
   "Pet Class" draws it:

     - three parts, tail, body and head, hung on the offsets below;
     - each pixel a grey from the breed's palette, multiplied by the colour;
     - directions 4, 5 and 6 are 2, 1 and 0 mirrored.

   For both places a pet is picked: the Habbo Pets window (js/habbopets.js, in
   its frame) and the Profiles window (js/profile-pets.js). */
(function () {
    "use strict";

    const DATA = window.HABBO_PETS;
    if (!DATA) return;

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

    const slug = s => s.toLowerCase().replace(/['’]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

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

    window.HabboPetArt = {
        DATA, PETS, POSES, FLIP, FRAME_MS, SIZE, MIDDLE, RAISED, STAGE,
        slug, compose, bounds, paint, colourTable, thumb, radios, mark, radio
    };
})();
