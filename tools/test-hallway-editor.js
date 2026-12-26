/* The Hallway editor: putting back, nudging, deleting, dragging stairs and the stairs warning (tools/hallway-editor/editor.js, 26 Dec 2026).

     node tools/test-hallway-editor.js

   Runs the editor's own functions, cut out of the file, on small made-up maps. It never opens map.json and
   sends nothing. --file=<path> tests another copy. */
"use strict";
const fs = require("fs"), path = require("path"), assert = require("assert");
const DIR = path.join(__dirname, "hallway-editor");
const file = (process.argv.find(a => a.startsWith("--file=")) || "").slice(7) || path.join(DIR, "editor.js");
const src = fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n");
const window = {}; new Function("window", "globalThis", fs.readFileSync(path.join(DIR, "furni-parts.js"), "utf8"))(window, window);
/* a function or a const of the file; one that isn't there (an older copy) is left out */
const cut = name => {
    let m = new RegExp(`^function ${name}\\(`, "m").exec(src);
    if (m) { const line = src.slice(m.index, src.indexOf("\n", m.index)); return line.endsWith("}") ? line : src.slice(m.index, src.indexOf("\n}\n", m.index) + 2); }
    m = new RegExp(`^const ${name} =.*$`, "m").exec(src); return m ? m[0] : "";
};
const NAMES = ["HALF_OK", "halfOf", "setOffGrid", "splitHalf", "coverTiles", "fits", "TABLE_TOP", "RAISE", "GIFT_TOP", "tableUnder", "lampZAt", "raiseZAt", "landRaised", "isPlanterRun", "CORNER_STAYS",
    "joinPlanters", "pickUp", "carriedList", "asLifted", "putBack", "rootText", "nudgeSelected", "deleteAt", "deleteSelected", "pickChristmas", "liftLeft", "cellKey", "cells", "hasFloor", "byId", "thruLeft", "sideTurnRects",
    "landingRect", "landingOf", "placeable", "stairWallsOf", "onSeg", "onStairWall", "holes", "inRect", "stairFits", "halfKey", "beginMove", "moveSelected", "stairThings", "carryStairThings", "stairThrough", "snapshot", "dropSnapshot", "undo"];
const boxOf = (start, end) => { const i = src.indexOf(start); return i < 0 ? "" : src.slice(i, src.indexOf(end, i)); };
const HH = boxOf('hh.addEventListener("change"', ' row("Height on the wall"'), ZZ = boxOf('i.addEventListener("change", () => { snapshot(); const v = Math.max(0, Math.min(120', " f.append(n, i)");
const make = () => new Function("window", `
    const Parts = window.FurniParts, said = [], undoStack = [], redoStack = [], Z1 = 160;
    let map = { levels: [], stairs: [], lifts: [] }, root = map, level = null, selected = null, carry = null, parked = null, tableLampZ = null, halfHeld = false, ctrlNow = false, drag = null, hover = null, cellSets = new Map(), at = null, under = null, portalSelf = null, drags = 0;
    const nothing = () => {}, flash = t => { said.push(t); }, select = h => { selected = h; }, setFloor = l => { level = l; }, syncButtons = nothing, buildLevels = nothing, tidyAfterStairs = nothing, requestArt = nothing, paint = nothing;
    const changed = () => { parked = null; cellSets = new Map(); for (const l of map.levels) joinPlanters(l); };
    const restore = t => { carry = null; selected = null; root = map = JSON.parse(t); level = map.levels[0]; changed(); }, sayOtherMapStep = nothing;
    const tileIn = () => [0, 0], wallAt = () => at, wallTile = w => w.axis === "x" ? w.at : w.at - 1, railsNear = () => [], pickIn = () => under, doorName = d => d.name || null, floorPiece = () => null, HallwayGarland = window.HallwayGarland;
    ${NAMES.map(cut).join("\n")}
    return { said, undoStack, pickUp, putBack, nudgeSelected, deleteAt, rootText, undo, changed,
        stairThrough: typeof stairThrough === "function" ? stairThrough : () => "missing",
        load(m) { root = map = m; level = m.levels[0]; m.stairs = m.stairs || []; m.lifts = m.lifts || []; changed(); undoStack.length = 0; return level; },
        get map() { return map; }, get level() { return level; }, get carry() { return carry; }, pick(h) { selected = h; }, under(h) { under = h; },
        dragStair(st, stops) { const hit = { type: "stair", l: level, o: st }, d = beginMove(hit, 0, 0); for (const w of stops) { at = w; moveSelected(d, 0, 0); } changed(); },
        wallHeight(q, typed) { const hh = { value: typed, addEventListener: (n, f) => { hh.go = f; } }; ${HH} hh.go(); return hh.value; },
        floorHeight(o, typed) { const hit = { o }, i = { value: typed, addEventListener: (n, f) => { i.go = f; } }; ${ZZ} i.go(); return i.value; } };`)(window);

const text = v => JSON.stringify(v);
const floor = (x0, x1, y0, y1) => { const out = []; for (let x = x0; x < x1; x += 2) for (let y = y0; y < y1; y += 2) out.push(x / 2 + "," + y / 2); return out; };
const PLANTER = Object.keys(window.FurniParts.PLANTER_KINDS)[0];
/* one room below with its back wall on y 0 and its left wall on x 0, plenty of floor above, and stairs through either wall */
const house = (stair, below) => ({ levels: [{ id: "g", name: "Ground", k: 0, cells: floor(0, 60, 0, 60), ...below }, { id: "u", name: "Up", k: 1, cells: floor(-40, 80, -40, 80) }], stairs: [stair] });
const TURN = () => ({ kind: "turn", low: "g", up: "u", a: 10, b: 16, y: 0 });

const tests = {
    "Esc puts a planter run back with its corner, unturned, with no step left": () => {
        const T = make(), l = T.load({ levels: [{ id: "g", k: 0, cells: floor(-10, 30, -10, 30), props: [{ k: PLANTER, x: 0, y: 0, len: 6 }, { k: PLANTER, x: 0, y: 1, len: 5, rot: 1 }, { k: "table", x: 12, y: 12 }] }] });
        const before = text(T.map), corner = l.props.find(p => window.FurniParts.CORNERS[p.k]), run = l.props.find(p => !p.rot); assert(corner, "the two runs should have joined");
        T.pickUp({ type: "prop", l, o: run }); assert.strictEqual(T.rootText(), before, "the recovery copy while it's held");
        T.carry.p.rot = 1; T.putBack();
        assert.strictEqual(text(T.map), before); assert.strictEqual(T.undoStack.length, 0); assert(l.props.includes(corner) && l.props.includes(run), "the same pieces, not copies");
    },
    "Esc keeps what changed on that floor while a piece was held": () => {
        const T = make(), l = T.load({ levels: [{ id: "g", k: 0, cells: floor(0, 20, 0, 20), props: [{ k: "table", x: 2, y: 2 }, { k: "chair", x: 8, y: 8 }] }] });
        T.pickUp({ type: "prop", l, o: l.props[0] }); l.props.push({ k: "plant", x: 5, y: 5 }); T.putBack();
        assert.deepStrictEqual(l.props.map(p => p.k).sort(), ["chair", "plant", "table"]);
    },
    "arrow keys take a lamp down off its table and a present off its stack": () => {
        const T = make(), l = T.load({ levels: [{ id: "g", k: 0, cells: floor(0, 20, 0, 20), props: [{ k: "table", x: 2, y: 2 }, { k: "tablelamp", x: 2, y: 2, z: 18 }, { k: "gift1", x: 10, y: 10 }, { k: "gift5", x: 10, y: 10, z: 12 }] }] });
        const lamp = l.props[1], gift = l.props[3];
        T.pick({ type: "prop", l, o: lamp }); T.nudgeSelected(0, 6); assert.strictEqual(lamp.z, undefined); T.nudgeSelected(0, -6); assert.strictEqual(lamp.z, 18, "and up again onto it");
        T.pick({ type: "prop", l, o: gift }); T.nudgeSelected(3, 0); assert.strictEqual(gift.z, undefined);
        assert.strictEqual(T.undoStack.length, 3, "one step a press");
    },
    "the Delete tool takes a garland, not the door behind it": () => {
        window.hallwayXmas = true; window.HallwayGarland = { tileAt: () => ({ c: [0, 0] }) };
        try {
            const T = make(), l = T.load({ levels: [{ id: "g", k: 0, cells: floor(0, 20, 0, 20), garlands: [{ axis: "x", line: 0, a: 0, b: 4 }], doors: [{ axis: "x", line: 0, at: 0 }] }] });
            T.under({ type: "door", l, o: l.doors[0] }); T.deleteAt(0, 0);
            assert.strictEqual((l.garlands || []).length, 0); assert.strictEqual(l.doors.length, 1);
        } finally { delete window.hallwayXmas; delete window.HallwayGarland; }
    },
    "the Delete tool takes a staircase's sign off, and still leaves a door's": () => {
        const T = make(), st = TURN(), l = T.load(house(st, { doors: [{ axis: "x", line: 0, at: 30, name: "A" }] }));
        T.under({ type: "sign", l, o: l.doors[0] }); T.deleteAt(0, 0); assert.strictEqual(l.doors.length, 1); assert.strictEqual(T.undoStack.length, 0);
        T.under({ type: "sign", l, o: st }); T.deleteAt(0, 0); assert.strictEqual(st.noSign, true); assert.strictEqual(T.map.stairs.length, 1);
    },
    "the height boxes show the height that was kept": () => {
        const T = make(); T.load({ levels: [{ id: "g", k: 0, cells: [] }] }); const q = {}, o = {};
        assert.strictEqual(T.wallHeight(q, "999"), "140"); assert.strictEqual(q.h, 140);
        assert.strictEqual(T.floorHeight(o, "-5"), "0"); assert.strictEqual(T.floorHeight(o, "500"), "120"); assert.strictEqual(o.z, 120);
    },
    "dragged stairs take their panelling, garlands and festoons, and nothing beside them": () => {
        /* a turning flight at x 10 to 16: its walls are x 10 (y -6 to 0) and y -10 (x 6 to 16) */
        const T = make(), st = TURN(), l = T.load(house(st, {
            dadoTiles: ["y|10|-3", "x|-10|8", "x|0|9", "x|0|20", "y|0|5"], garlands: [{ axis: "x", line: -10, a: 6, b: 16 }, { axis: "x", line: 0, a: 2, b: 9 }], festoons: [{ axis: "y", line: 10, a: -6, b: 0, h: 90 }, { axis: "x", line: 0, a: 17, b: 25, h: 118 }],
            lamps: [{ axis: "y", line: 10, at: -2.5 }, { axis: "x", line: 0, at: 8.5 }], wallItems: [{ k: "i_x", axis: "x", line: -10, at: 9 }, { k: "i_y", axis: "x", line: 0, at: 18 }], props: [{ k: "chair", x: 12, y: -8 }, { k: "chair", x: 12, y: 3 }] }));
        const before = text(T.map);
        T.dragStair(st, [{ axis: "x", at: 16, line: 0 }, { axis: "x", at: 40, line: 0 }, { axis: "x", at: 30, line: 0 }]);
        assert.strictEqual(st.a, 30);
        assert.deepStrictEqual([...l.dadoTiles].sort(), ["x|-10|28", "x|0|20", "x|0|9", "y|0|5", "y|30|-3"]);
        assert.deepStrictEqual(l.garlands, [{ axis: "x", line: -10, a: 26, b: 36 }, { axis: "x", line: 0, a: 2, b: 9 }]);
        assert.deepStrictEqual(l.festoons, [{ axis: "y", line: 30, a: -6, b: 0, h: 90 }, { axis: "x", line: 0, a: 17, b: 25, h: 118 }]);
        assert.deepStrictEqual(l.lamps, [{ axis: "y", line: 30, at: -2.5 }, { axis: "x", line: 0, at: 8.5 }]);
        assert.deepStrictEqual(l.wallItems.map(q => q.at), [29, 18]); assert.deepStrictEqual(l.props.map(p => [p.x, p.y]), [[32, -8], [12, 3]]);
        assert.strictEqual(T.undoStack.length, 1); T.undo(); assert.strictEqual(text(T.map), before, "one Undo puts it all back");
    },
    "stairs through a left wall do the same": () => {
        const T = make(), st = { kind: "side", low: "g", up: "u", a: 10, b: 16, x: 0 }, l = T.load(house(st, { dadoTiles: ["x|10|-4", "y|0|8"], garlands: [{ axis: "x", line: 10, a: -10, b: 0 }] }));
        T.dragStair(st, [{ axis: "y", at: 26, line: 0 }]); assert.strictEqual(st.a, 20);
        assert.deepStrictEqual([...l.dadoTiles].sort(), ["x|20|-4", "y|0|8"]); assert.deepStrictEqual(l.garlands, [{ axis: "x", line: 20, a: -10, b: 0 }]);
    },
    "what the stairs pass over on the way stays where it is": () => {
        /* a room further back, whose left wall is where the flight's own wall comes for a moment */
        const T = make(), st = { kind: "straight", low: "g", up: "u", a: 10, b: 16, y: 0 }, l = T.load(house(st, { cells: [...floor(0, 60, 0, 60), ...floor(30, 34, -8, -4)], dadoTiles: ["y|10|-5", "y|30|-5"], lamps: [{ axis: "y", line: 30, at: -4.5 }] }));
        T.dragStair(st, [{ axis: "x", at: 30, line: 0 }, { axis: "x", at: 40, line: 0 }]); assert.strictEqual(st.a, 40);
        assert.deepStrictEqual([...l.dadoTiles].sort(), ["y|30|-5", "y|40|-5"]); assert.strictEqual(l.lamps[0].line, 30);
    },
    "a garland that runs on along a room's wall leaves that part, and a drag there and back changes nothing": () => {
        /* the room's back wall steps back to y -10 from x 16 on, in line with the flight's far wall */
        const cells = [...floor(0, 60, 0, 60), ...floor(16, 24, -10, 0)], g = { axis: "x", line: -10, a: 6, b: 22 };
        let T = make(), st = TURN(), l = T.load(house(st, { cells, garlands: [g] })); const before = text(T.map);
        T.dragStair(st, [{ axis: "x", at: 36, line: 0 }]); assert.deepStrictEqual(l.garlands, [{ axis: "x", line: -10, a: 32, b: 42 }, { axis: "x", line: -10, a: 16, b: 22 }]);
        T = make(); st = TURN(); T.load(house(st, { cells, garlands: [g] })); T.dragStair(st, [{ axis: "x", at: 36, line: 0 }, { axis: "x", at: 10, line: 0 }]); assert.strictEqual(text(T.map), before);
    },
    "stairs through a door, lift, tunnel or the entrance are named, and stairs beside them aren't": () => {
        const T = make(), st = TURN(), on = (below, more) => { const m = { ...house(st, below), ...more }; T.load(m); return T.stairThrough(m.levels[0], st); };
        assert.strictEqual(on({}), null);
        assert.strictEqual(on({ doors: [{ axis: "x", line: 0, at: 15, name: "Rat Run" }] }), "the door to Rat Run"); assert.strictEqual(on({ doors: [{ axis: "x", line: 0, at: 9, spare: true }] }), "a door");
        assert.strictEqual(on({ doors: [{ axis: "x", line: 0, at: 16 }, { axis: "x", line: 0, at: 8 }, { axis: "x", line: 2, at: 12 }, { axis: "y", line: 0, at: 12 }] }), null);
        assert.strictEqual(on({}, { lifts: [{ level: "g", x: 14, y: 0 }] }), "a lift"); assert.strictEqual(on({}, { lifts: [{ level: "g", x: 16, y: 0 }, { level: "u", x: 12, y: 0 }] }), null);
        assert.strictEqual(on({}, { tunnels: [{ level: "g", axis: "x", line: 0, at: 4 }] }), "a tunnel"); assert.strictEqual(on({}, { tunnels: [{ level: "g", axis: "x", line: 0, at: 2 }] }), null);
        assert.strictEqual(on({}, { entrance: { level: "g", axis: "x", line: 0, at: 12 } }), "the entrance");
    }
};
let bad = 0;
for (const [name, run] of Object.entries(tests)) { try { run(); console.log("ok   " + name); } catch (e) { bad++; console.log("FAIL " + name + "\n     " + String(e.message).split("\n").slice(0, 12).join("\n     ")); } }
console.log(bad ? `${bad} failed` : "all passed"); process.exitCode = bad ? 1 : 0;
