/* The atlas editor's typed boxes, Undo, and hiding several at once (js/admin-wizard.js, 26 Dec 2026).

     node tools/test-wizard-admin.js

   Runs the page's own functions, cut out of the file, with small stand-ins for the map and the server.
   Nothing is sent anywhere. --file=<path> tests another copy. */
"use strict";
const fs = require("fs"), path = require("path"), assert = require("assert");
const file = (process.argv.find(a => a.startsWith("--file=")) || "").slice(7) || path.join(__dirname, "..", "js", "admin-wizard.js");
const src = fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n");
/* a function of the module: from its line to the closing brace at the same depth */
const fn = name => {
    const m = new RegExp(`^    (async )?function ${name}\\(`, "m").exec(src);
    if (!m) return "";
    return src.slice(m.index, src.indexOf("\n    }\n", m.index) + 7);
};
const line = start => { const i = src.indexOf(start); return i < 0 ? "" : src.slice(i, src.indexOf("\n", i)); };
const carried = /const CARRIED = \[[\s\S]*?\];/.exec(src)[0];
const names = ["bandValue", "carriedOf", "remember", "takeTheirs", "load", "find", "markMoved", "snapOf", "noteUndo", "noteTyped", "keepInUndo", "undo", "followRoom", "setBend", "bendOf", "onInspectorInput", "onMultiAction"];

const make = () => new Function(`
    let mode = "move", selected = null, picked = [], locked = false, drag = null, marquee = null, trailFrom = null, pendingStart = null, loadWaiting = null, deferredLoad = null;
    let saveCount = 0, positionsInFlight = false, failAt = 0, saves = 0, fresh = null;
    let data = { map: { minZoom: 1, maxZoom: 6 }, reveals: [],
        rooms: [{ id: "r", x: 10, y: 20, size: 1, rotation: 0 }, { id: "q", x: 60, y: 60, size: 1 }],
        paths: [{ id: "p", from: "r", to: "q", points: [[10, 20], [35, 40], [60, 60]] }],
        layers: [{ id: "l", x: 50, y: 50, w: 20, opacity: 1 }] };
    const pending = new Map(), unanswered = new Map(), undoStack = [], UNDO_LIMIT = 60, known = new Map(), said = [], NOT_FIELDS = ["id", "kind", "createdAt", "updatedAt"], els = { inspector: { querySelector: () => null } };
    const nothing = () => {}, updateDirty = nothing, restoreSelection = nothing, drawHandles = nothing, renderInspector = nothing, renderRoomList = nothing, renderSecretList = nothing, renderMapSettings = nothing, redrawTrail = nothing, applyLayerBox = nothing, select = nothing, sayTrailLocked = nothing, syncHandles = nothing;
    const view = { getMap: () => data.map, setData: nothing, render: nothing, applyBands: nothing, redrawLayer: nothing, elementFor: () => null };
    const say = (text, kind) => { said.push([text, kind]); };
    const ctx = { canWrite: () => true, token: () => "t", lockOut: nothing, api: { getWizardMapFresh: async () => fresh } };
    const isLocked = record => !record || record.locked !== false;
    const saveOneAnswer = async () => { if (++saves === failAt) { say("Couldn't save", "bad"); return { ok: false, err: { status: 500 } }; } saveCount++; return { ok: true }; };
    const saveOne = async (k, r) => (await saveOneAnswer(k, r)).ok;
    ${carried}
    ${["const round =", "const clamp =", "const copyOf =", "const listOf =", "const keyFor =", "const bandInverted =", "const BAND_INVERTED ="].map(line).join("\n")}
    ${src.slice(src.indexOf("    const alike = "), src.indexOf("\n    };", src.indexOf("    const alike = ")) + 7)}
    ${names.map(fn).join("\n")}
    for (const k of ["room", "path", "layer"]) for (const r of data[k + "s"]) { r.locked = false; remember(k, r); }
    const box = (field, type = "number", tagName = "INPUT") => ({ dataset: { set: field }, type, tagName, value: "", parentElement: { querySelector: () => null } });
    return {
        get data() { return data; }, pending, undoStack, said, undo, load, find, noteUndo, markMoved,
        keepInUndo: typeof keepInUndo === "function" ? keepInUndo : null,
        pick(kind, id) { selected = { kind, id }; picked = [selected]; }, pickAll(list) { picked = list; },
        box,
        put(el, value) { el.value = value; return onInspectorInput({ type: "input", target: el }); },
        change(el) { return onInspectorInput({ type: "change", target: el }); },
        async hideAll(n) { failAt = n; saves = 0; said.length = 0; onMultiAction("multi-hide"); await new Promise(r => setTimeout(r, 5)); },
        serve(f) { fresh = f; }, bump() { saveCount++; }
    };
`)();

const tests = {
    "5: a box being typed in is never written to"() {
        const t = make(); t.pick("room", "r");
        for (const field of ["x", "y"]) {
            const el = t.box(field);
            /* what a browser gives for 52.5: "52." reads as "52" */
            for (const [value, kept] of [["5", 5], ["52", 52], ["52.5", 52.5], ["", 52.5], ["150", 100], ["-3", 0], ["7", 7]]) {
                t.put(el, value);
                assert.strictEqual(el.value, value, `${field}: ${value} was changed to ${el.value}`);
                assert.strictEqual(t.find("room", "r")[field], kept);
            }
        }
    },
    "5: once left, the box shows what was kept"() {
        const t = make(); t.pick("room", "r"); const r = t.find("room", "r");
        const x = t.box("x"); t.put(x, "150"); t.change(x); assert.strictEqual(x.value, 100);
        t.put(x, ""); t.change(x); assert.strictEqual(x.value, 100);
        r.fromZoom = 4; const z = t.box("toZoom"); t.put(z, "3"); assert.strictEqual(z.value, "3"); t.change(z); assert.strictEqual(z.value, "");
        t.put(z, "99"); t.change(z); assert.strictEqual(z.value, 6);
    },
    "6: typed boxes have their own undo step"() {
        const t = make(); t.pick("room", "r"); const r = () => t.find("room", "r");
        t.noteUndo([{ kind: "room", id: "r" }]); r().x = 40; t.markMoved("room", "r");      // a drag
        const rot = t.box("rotation"); t.put(rot, "1"); t.put(rot, "15");
        t.put(t.box("size"), "2");
        assert.strictEqual(t.undoStack.length, 3, "a drag, a rotation and a size");
        t.undo(); assert.deepStrictEqual([r().x, r().rotation, r().size], [40, 15, 1]);
        t.undo(); assert.deepStrictEqual([r().x, r().rotation, r().size], [40, 0, 1]); assert(t.pending.has("room:r"));
        t.undo(); assert.deepStrictEqual([r().x, r().rotation, r().size], [10, 0, 1]); assert(!t.pending.has("room:r"));
    },
    "6: position, zoom band, bend and flip too"() {
        const t = make();
        t.pick("room", "r"); t.put(t.box("x"), "30"); assert.strictEqual(t.find("path", "p").points[0][0], 30);
        t.undo(); assert.strictEqual(t.find("room", "r").x, 10); assert.strictEqual(t.find("path", "p").points[0][0], 10, "its trail came back with it");
        t.put(t.box("fromZoom"), "2"); t.undo(); assert(t.find("room", "r").fromZoom == null);
        t.pick("path", "p"); const was = JSON.stringify(t.find("path", "p").points); t.put(t.box("bend", "range"), "8"); assert.notStrictEqual(JSON.stringify(t.find("path", "p").points), was);
        t.undo(); assert.strictEqual(JSON.stringify(t.find("path", "p").points), was);
        t.pick("layer", "l"); const f = t.box("flip", "select-one", "SELECT"); f.value = "x"; t.change(f); assert.strictEqual(t.find("layer", "l").flipX, true);
        t.undo(); assert(!t.find("layer", "l").flipX);
    },
    async "6: undoing a move keeps what was saved on the spot since"() {
        const t = make(); t.pick("layer", "l"); const l = () => t.find("layer", "l");
        t.noteUndo([{ kind: "layer", id: "l" }]); l().x = 70; t.markMoved("layer", "l");
        const b = t.box("blend", "select-one", "SELECT"); b.value = "multiply"; await t.change(b);
        t.undo(); assert.deepStrictEqual([l().x, l().blend], [50, "multiply"]);
        assert(/keepInUndo\("room", id, changes\)/.test(src), "the room form's save is told to Undo");
    },
    async "6: and what someone else changed, brought in by a reload"() {
        const t = make(); const r = () => t.find("room", "r");
        t.noteUndo([{ kind: "room", id: "q" }]); t.find("room", "q").x = 80; t.markMoved("room", "q");
        const fresh = JSON.parse(JSON.stringify(t.data)); fresh.rooms[1].x = 60; fresh.rooms[1].size = 3; t.pending.clear(); t.serve(fresh);
        await t.load(); t.undo(); assert.strictEqual(t.find("room", "q").size, 3); assert.strictEqual(t.find("room", "q").x, 60); assert(r());
    },
    async "7: a failed save's words stay"() {
        const t = make(); const all = [{ kind: "room", id: "r" }, { kind: "room", id: "q" }];
        for (const n of [1, 2]) { t.pickAll(all); t.data.rooms.forEach(r => { r.hidden = false; }); await t.hideAll(n); assert.deepStrictEqual(t.said, [["Couldn't save", "bad"]], `save ${n} failing`); assert.strictEqual(!!t.data.rooms[n - 1].hidden, false); }
        t.data.rooms.forEach(r => { r.hidden = false; }); await t.hideAll(0); assert.deepStrictEqual(t.said, [["2 hidden.", "good"]]);
        await t.hideAll(0); assert.deepStrictEqual(t.said, [["Nothing to change.", ""]]);
    }
};
(async () => {
    let bad = 0;
    for (const [name, f] of Object.entries(tests)) { try { await f(); console.log("ok   " + name); } catch (e) { bad++; console.log("FAIL " + name + "\n     " + String(e.message).split("\n").slice(0, 6).join("\n     ")); } }
    process.exit(bad ? 1 : 0);
})();
