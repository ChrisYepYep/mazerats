/* /ecshop's furni list (17 Dec 2026, the owner's): every furni Habbo Origins
   names, by its real class name, for an EC furni request.

   THE EC FORM TAKES PRODUCT CODES (21 Dec 2026). This page used to give class
   names, and staff's tool refused them: "a5 rare_dragonlamp" is the product,
   rare_dragonlamp*4 the furni. The list is still furni by class name, as that
   is what has a picture and a name; each now carries the code to ask for in pc
   (see _ecshop-codes.js, which also says how a furni and its code are matched).
   Origins' own client texts (origins-gamedata.habbo.com/external_texts,
   the file the game itself loads) name each furni under its class:
     furni_<class>_name / _desc       floor furni
     wallitem_<class>_name / _desc    wall furni
     poster_<n>_name / _desc          posters, whose class is poster_<n>
                                      (FurniIndex spells them the same way)
   That is the list. It is the whole of what the client knows about, released
   or not, so each furni is marked:
     r  released   FurniIndex has a page for it, with its release date(s)
     u  unlisted   not on FurniIndex (yet: they don't list everything)
     t  test       a placeholder name ("ads_nokia_logo name", the class itself)
   and "new" is when it first appeared in the texts, which this keeps.

   Size and category come from Origins' furnidata (origins.habbo.com/gamedata),
   pictures and dates from the site's FurniIndex catalogue (furni-catalogue.js).
   Both are extras: if either fails the list is still built, with the last
   copy's extras carried over. The hourly run and PULL DATA also bring that
   catalogue up to date (furniIndexCatalogue). The texts are not optional.

   Refreshed every hour (ecshop-refresh.js) and by ecshop-data.js when the
   stored copy is over two hours old, so a missed schedule mends itself on
   the next visit. The texts are read every time; furnidata (7MB, and only
   sizes) every FURNIDATA_EVERY_MS, its last answer carried between. */

const { blobStore } = require("./_blobs.js");
const { parseProducts, giveCodes } = require("./_ecshop-codes.js");
const { readEdits, autoOf, snapshot, editsOn, applyEdits, behind } = require("./_ecshop-edits.js");

const TEXTS = "https://origins-gamedata.habbo.com/external_texts/1";
const FURNIDATA = "https://origins.habbo.com/gamedata/furnidata_json/1";
const PRODUCTS = "https://origins.habbo.com/gamedata/productdata_json/1";
const FI_INDEX = "https://api.furniindex.com/furnidata/index.json";
const FI_PICTURES = "https://api.furniindex.com/furni/";
// Origins sits behind a WAF that refuses a faked browser; this is what _furnidata.js sends.
const UA = { "User-Agent": "Mozilla/5.0 (compatible; MazeRats/1.0; +https://mazerats.net)" };

const STORE = "ecshop";
const KEY = "catalogue.json";
const DAY_MS = 24 * 60 * 60 * 1000;
const NEW_FOR_MS = 7 * DAY_MS;         // how long a furni counts as recently added
const FURNIDATA_EVERY_MS = 6 * 60 * 60 * 1000;
const KEEP_CHANGES = 40;               // change log entries kept
const SHRINK_KEY = "shrink.json";      // a much shorter list, waiting to be believed: see shrinkStands
const SHRINK_TO = 0.8;                 // under this share of the stored list is "much shorter"
const CATALOGUE_WAIT_MS = 7500;        // the FurniIndex catalogue's refresh has 7s of its own
const CATALOGUE_OLD_MS = 2 * DAY_MS;   // older than this, its daily refresh is failing

async function fetchWith(url, ms, as = "text") {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), ms);
    try {
        const res = await fetch(url, { headers: UA, signal: ctrl.signal });
        if (!res.ok) throw new Error(`${url} answered ${res.status}`);
        return as === "json" ? await res.json() : await res.text();
    } finally {
        clearTimeout(t);
    }
}

/* The texts file: one key=value a line, # for a comment. A key can appear
   twice (rare_dragonlamp*1010 does); the last non-empty value wins. */
function parseTexts(text) {
    const out = new Map();
    for (const raw of String(text).split(/\r?\n/)) {
        if (!raw || raw[0] === "#") continue;
        const eq = raw.indexOf("=");
        if (eq < 1) continue;
        const key = raw.slice(0, eq).trim();
        const value = raw.slice(eq + 1).trim();
        let m = key.match(/^(furni|wallitem)_(.+)_(name|desc)$/);
        let cls, kind, field;
        if (m) { cls = m[2]; kind = m[1] === "wallitem" ? "w" : "f"; field = m[3]; }
        else if ((m = key.match(/^(poster_\d+)_(name|desc)$/))) { cls = m[1]; kind = "w"; field = m[2]; }
        else continue;
        const rec = out.get(cls) || { c: cls, n: "", d: "", k: kind };
        if (value || !rec[field[0]]) rec[field[0]] = value;
        out.set(cls, rec);
    }
    return out;
}

/* furnidata_json: classname -> { k, cat, x, y }, and a lower-cased lookup for case slips.

   Origins' own furni (category "origins", 292 on 17 Dec 2026) carry their
   name and description here too, and some are named nowhere else: the texts
   file has no line for custom_book (Bound Book), writable_book or
   habbo_statue. Those keep on / od. */
function parseFurnidata(fd) {
    const map = new Map();
    const add = (list, k) => {
        for (const f of list || []) {
            if (!f || !f.classname || map.has(f.classname)) continue;
            const rec = { k, cat: f.category || "", x: f.xdim || 0, y: f.ydim || 0 };
            if (f.category === "origins" && f.name) { rec.on = String(f.name).trim(); rec.od = String(f.description || "").trim(); }
            map.set(f.classname, rec);
        }
    };
    add(fd && fd.roomitemtypes && fd.roomitemtypes.furnitype, "f");
    add(fd && fd.wallitemtypes && fd.wallitemtypes.furnitype, "w");
    return map;
}

function isPlaceholder(name, cls) {
    if (!name) return true;
    if (name.trim() === cls) return true;              // exact: "Camera" for camera is a real name
    const n = name.trim().toLowerCase();
    if (/ name$/.test(n)) return true;                  // "ads_nokia_logo name"
    if (/^[a-z0-9_*]+$/.test(n) && n.includes("_")) return true;   // a raw identifier
    return false;
}

const lower = s => String(s || "").toLowerCase();

/* Every picture FurniIndex draws of a furni, for /ecshop's picture viewer:
   { L: { state: [rotations] }, S: the same for the small size (left out
   when it matches L, null when there is none), i: 1 when there is an icon }.
   Read back from the catalogue's own sprite grids, so the viewer only ever
   asks for pictures FurniIndex says it has. */
function viewsOf(fi) {
    const grid = rows => {
        const out = {};
        for (const row of rows || []) for (const u of row || []) {
            const m = /\/r(\d+)\/s(\d+)(?:\/|$)/.exec(u || "");
            if (m) (out[m[2]] = out[m[2]] || []).push(+m[1]);
        }
        return Object.keys(out).length ? out : null;
    };
    const L = grid(fi.largeImages), S = grid(fi.smallImages);
    if (!L && !fi.icon) return null;
    const v = {};
    if (L) v.L = L;
    if (!S) v.S = null;
    else if (JSON.stringify(S) !== JSON.stringify(L)) v.S = S;
    if (fi.icon && /furniindex\.com/.test(fi.icon)) v.i = 1;
    return v;
}

/* The site's FurniIndex catalogue (18 Dec 2026, the bug scan). It only
   refreshes itself for a caller that waits, and nothing did so on a
   schedule, so new releases never got here by themselves.
     "due"  the hourly run: wait for a refresh when the copy is a day old
     "now"  a pull: refresh it whatever its age
     else   a visitor's load: the copy in hand, at once
   A refresh that fails or takes too long gives the copy in hand. */
async function furniIndexCatalogue(how) {
    const { getCatalogue } = require("./furni-catalogue.js");
    if (how !== "due" && how !== "now") return getCatalogue({ wait: false });
    let t;
    try {
        return await Promise.race([
            getCatalogue({ force: how === "now" }),
            new Promise((_, no) => { t = setTimeout(() => no(new Error("took too long")), CATALOGUE_WAIT_MS); })
        ]);
    } catch (e) {
        console.warn("ecshop: the FurniIndex catalogue wasn't refreshed -", e.message);
        return { ...(await getCatalogue({ wait: false })), kept: true };
    } finally {
        clearTimeout(t);
    }
}

/* One full build. prev is the stored copy (or null). Throws when the texts
   can't be had or can't be trusted; mayShrink(n) says whether a much shorter
   list is to be believed. */
async function build(prev, { timeoutMs = 8000, fresh = false, catalogue = "", mayShrink = null } = {}) {
    const now = Date.now();
    const [texts, fd, fiIndex, fiCat, pd] = await Promise.allSettled([
        fetchWith(TEXTS, timeoutMs),
        (!fresh && prev && prev.furnidataAt && now - prev.furnidataAt < FURNIDATA_EVERY_MS)
            ? Promise.reject(new Error("not due"))
            : fetchWith(FURNIDATA, timeoutMs, "json"),
        fetchWith(FI_INDEX, timeoutMs, "json"),
        furniIndexCatalogue(catalogue),
        fetchWith(PRODUCTS, timeoutMs, "json")
    ]);
    if (texts.status !== "fulfilled") throw new Error("Origins texts: " + (texts.reason && texts.reason.message));
    const named = parseTexts(texts.value);
    if (named.size < 500) throw new Error(`Origins texts named only ${named.size} furni; not trusting it`);

    /* An answer cut short would drop the rest of the furni and log them all as
       new an hour later (18 Dec 2026, the bug scan). fo: not from the texts. */
    const had = ((prev && prev.items) || []).filter(i => !i.fo).length;
    if (named.size < had * SHRINK_TO && !(mayShrink && await mayShrink(named.size))) {
        const e = new Error(`Origins texts named only ${named.size} furni where there were ${had}; not trusting it yet`);
        e.shrunk = { n: named.size, had };
        throw e;
    }

    const prevByClass = new Map(((prev && prev.items) || []).map(i => [i.c, i]));
    // A furnidata with few furni in it, or without most of the sizes already known, is a failed read: the old sizes stay.
    let dims = fd.status === "fulfilled" ? parseFurnidata(fd.value) : null;
    if (dims) {
        const sized = ((prev && prev.items) || []).filter(i => i.x);
        const kept = sized.filter(i => dims.has(i.c)).length;
        if (dims.size < 500 || kept < sized.length * SHRINK_TO) {
            console.warn(`ecshop: furnidata named ${dims.size} furni and ${kept} of ${sized.length} sizes held; keeping the old ones`);
            dims = null;
        }
    }
    const dimsLower = dims ? new Map([...dims].map(([c, v]) => [lower(c), v])) : null;

    /* Origins' furnidata names (see parseFurnidata): fill a texts entry with no
       name, and add the ones the texts leave out altogether. Kept between the
       6-hourly furnidata reads like the sizes are. */
    let originsNamed = (prev && prev.originsNamed) || {};
    if (dims) {
        originsNamed = {};
        for (const [c, v] of dims) if (v.on) originsNamed[c] = [v.on, v.od, v.k];
    }
    {
        const textsLower = new Map([...named.keys()].map(c => [lower(c), c]));
        for (const [c, [n, d, k]] of Object.entries(originsNamed)) {
            const have = named.get(c) || named.get(textsLower.get(lower(c)));
            if (have) {
                if (isPlaceholder(have.n, have.c)) have.n = n;
                if (!have.d) have.d = d;
            } else {
                named.set(c, { c, n, d, k: k || "f" });
            }
        }
    }

    // FurniIndex: what it lists (with a page), and every classname it holds pictures for.
    const fiList = new Map();
    if (fiCat.status === "fulfilled") {
        for (const it of fiCat.value.items || []) if (it.className) fiList.set(lower(it.className), it);
    }
    let held = null;
    if (fiIndex.status === "fulfilled") {
        const names = fiIndex.value.classNames || fiIndex.value.classnames || [];
        held = new Set(names.map(lower));
    }

    // The furni FurniIndex lists that the texts don't name (7 on 17 Dec 2026: easel_2, wf_box…) still go in.
    const namedLower = new Set([...named.keys()].map(lower));
    for (const [lc, it] of fiList) {
        if (namedLower.has(lc)) continue;
        /* FurniIndex's own misspellings of a furni Origins does name
           (furni_chair_plasto_lm1, rare_parasol*1012_): not a second furni. */
        if (namedLower.has(lc.replace(/^furni_/, "").replace(/_+$/, ""))) continue;
        // FurniIndex's own placeholder ("furni_easel_2_name") is no name at all.
        const n = /_name$/.test(it.name || "") ? "" : (it.name || "");
        const d = /_desc$/.test(it.motto || "") ? "" : (it.motto || "");
        named.set(it.className, { c: it.className, n, d, k: "", fiOnly: 1 });
    }

    const firstSeen = Object.assign({}, prev && prev.firstSeen);
    const trackingSince = (prev && prev.trackingSince) || now;
    const items = [];
    for (const rec of named.values()) {
        const c = rec.c, lc = lower(c);
        const old = prevByClass.get(c);
        const dim = dims ? (dims.get(c) || dimsLower.get(lc)) : (old && { k: old.k, cat: old.cat, x: old.x, y: old.y });
        const fi = fiCat.status === "fulfilled" ? fiList.get(lc) : null;
        const item = { c, n: rec.n || "", d: rec.d || "" };
        item.k = (dim && dim.k) || rec.k || "f";
        if (dim && dim.cat) item.cat = dim.cat;
        if (dim && dim.x) { item.x = dim.x; item.y = dim.y; }
        if (fi) {
            item.u = fi.url;
            const dates = (fi.releaseDates && fi.releaseDates.length ? fi.releaseDates : (fi.releaseDate ? [fi.releaseDate] : []));
            if (dates.length) item.rd = dates;
            const pic = (fi.largeImages && fi.largeImages[0] && fi.largeImages[0][0]) || fi.icon;
            if (pic) item.p = pic;
            const v = viewsOf(fi);
            if (v) item.v = v;
            if (!item.n && !/_name$/.test(fi.name || "")) item.n = fi.name || "";
            if (!item.d && !/_desc$/.test(fi.motto || "")) item.d = fi.motto || "";
        } else if (fiCat.status !== "fulfilled" && old) {
            // FurniIndex unreachable today: keep yesterday's extras.
            for (const f of ["u", "rd", "p", "v"]) if (old[f]) item[f] = old[f];
        }
        if (!item.p && (held ? held.has(lc) : old && old.p)) item.p = (old && old.p) || FI_PICTURES + encodeURIComponent(c) + "/icon";
        item.s = item.u ? "r" : (isPlaceholder(rec.n, c) ? "t" : "u");
        if (rec.fiOnly) item.fo = 1;
        if (!firstSeen[c]) firstSeen[c] = now;
        item.fs = firstSeen[c];
        items.push(item);
    }
    items.sort((a, b) => (a.n || a.c).localeCompare(b.n || b.c) || a.c.localeCompare(b.c));

    // The product codes. A failed or cut-off read keeps the last copy's.
    let products = pd.status === "fulfilled" ? parseProducts(pd.value) : null;
    if (products && products.size < 5000) {
        console.warn(`ecshop: productdata named only ${products.size} products; keeping the old codes`);
        products = null;
    }
    let autoCodes;
    if (products) { giveCodes(items, products); autoCodes = snapshot(items); }
    else autoCodes = autoOf(prev);
    // Then the ones put in by hand, which win (_ecshop-edits.js). Read last, so one saved while this ran is in.
    let edits;
    try { edits = await readEdits(); } catch (e) {
        console.warn("ecshop: the hand-made codes couldn't be read, keeping the last copy's -", e.message);
        edits = editsOn(prev);
    }
    applyEdits(items, autoCodes, edits);
    const hadCodes = !!(prev && prev.sources && prev.sources.products);

    // What changed since the stored copy, for the page's "What changed" list.
    const changes = ((prev && prev.changes) || []).slice();
    let changed = !prev;
    if (prev) {
        const nowSet = new Set(items.map(i => i.c));
        const added = items.filter(i => !prevByClass.has(i.c)).map(i => i.c);
        const removed = [...prevByClass.keys()].filter(c => !nowSet.has(c));
        const renamed = items.filter(i => prevByClass.has(i.c) && prevByClass.get(i.c).n !== i.n).map(i => i.c);
        const released = items.filter(i => prevByClass.has(i.c) && i.s === "r" && prevByClass.get(i.c).s !== "r").map(i => i.c);
        if (added.length || removed.length || renamed.length || released.length) {
            changes.unshift({ at: now, added, removed, renamed, released });
        }
        changed = JSON.stringify(prev.items) !== JSON.stringify(items);
    }

    return {
        v: 1,
        checkedAt: now,
        builtAt: changed ? now : prev.builtAt,
        trackingSince,
        newForMs: NEW_FOR_MS,
        furnidataAt: dims ? now : ((prev && prev.furnidataAt) || 0),
        sources: {
            texts: "ok",
            // "" until the codes have been read once: ecshop-data.js builds again.
            products: products ? "ok" : hadCodes ? "kept" : "",
            furnidata: dims || (fd.reason && fd.reason.message === "not due") ? "ok" : "kept",
            furniindex: fiCat.status === "fulfilled" && !fiCat.value.kept && now - (fiCat.value.fetchedAt || 0) < CATALOGUE_OLD_MS ? "ok" : "kept"
        },
        firstSeen,
        originsNamed,
        autoCodes,
        changes: changes.slice(0, KEEP_CHANGES),
        items
    };
}

function openStore() {
    try { return blobStore(STORE); } catch (e) { return null; }
}

/* The stored copy, or null when there isn't one. A read that FAILS throws
   (18 Dec 2026, the bug scan): it used to look like "there is none", and a
   list built from nothing was then saved over the good one, history and all.
   Strong first, so a load straight after a pull sees the pull. */
let warm = null;       // the last good copy this container read or saved
async function loadFrom(store) {
    if (!store) return null;
    let s;
    try { s = await store.get(KEY, { type: "json", consistency: "strong" }); }
    catch (e) { s = await store.get(KEY, { type: "json" }); }
    if (!(s && s.v === 1 && Array.isArray(s.items))) return null;
    return (warm = s);
}
const load = () => loadFrom(openStore());

// For readers only, never before a save: the last copy in memory stands in for a failed read.
async function loadOrWarm() {
    try { return await load(); } catch (e) {
        if (!warm) throw e;
        console.warn("ecshop: the stored list couldn't be read, serving the last one -", e.message);
        return warm;
    }
}

/* A much shorter list is believed once the same answer (within 2%) has stood
   for a day with no full one in between, so a real clear-out at Habbo still
   gets through by itself. */
async function shrinkStands(store, prev, n) {
    if (!store) return false;
    const now = Date.now();
    const s = await store.get(SHRINK_KEY, { type: "json" }).catch(() => null);
    if (s && s.at > prev.checkedAt && Math.abs(s.n - n) <= s.n * 0.02) return now - s.at >= DAY_MS;
    await store.setJSON(SHRINK_KEY, { n, at: now }).catch(() => {});
    return false;
}

async function refresh(opts) {
    const store = openStore();
    const prev = await loadFrom(store);
    const next = await build(prev, { ...opts, mayShrink: n => shrinkStands(store, prev, n) });
    if (store) {
        await store.setJSON(KEY, next);
        warm = next;
        // A hand-made code saved between the build's read of them and this write.
        if (next.sources.products) {
            const edits = await readEdits().catch(() => null);
            if (edits && behind(next.items, edits)) return applyCodesNow().catch(() => next);
        }
    }
    return next;
}

/* A hand-made code saved or undone (ecshop-codes.js): put on the stored list
   now rather than at the next hour. checkedAt moves by a millisecond, as open
   pages take a copy whose checkedAt is newer and the list itself wasn't
   re-read. A copy with no codes yet is built afresh, edits and all.
   The codes are read again after the write: with two saves at once, the slower
   one's list could otherwise leave out the other's code until the next hour. */
async function applyCodesNow() {
    const store = openStore();
    let edits = await readEdits();
    for (let go = 1; ; go++) {
        const state = await loadFrom(store);
        if (!state || !(state.sources && state.sources.products)) return refresh({ timeoutMs: 7000 });
        const auto = autoOf(state);
        applyEdits(state.items, auto, edits);
        state.autoCodes = auto;
        state.checkedAt += 1;
        if (store) await store.setJSON(KEY, state);
        edits = await readEdits();
        if (go === 4 || !behind(state.items, edits)) return state;
    }
}

/* Every code Habbo publishes, to catch a mistyped one; remembered an hour per
   instance. null when it can't be had. */
let codesHeld = null;
async function publishedCodes() {
    if (codesHeld && Date.now() - codesHeld.at < 60 * 60 * 1000) return codesHeld.map;
    try {
        const map = parseProducts(await fetchWith(PRODUCTS, 5000, "json"));
        if (map.size < 5000) return null;
        codesHeld = { at: Date.now(), map };
        return map;
    } catch (e) { return null; }
}

module.exports = { applyCodesNow, publishedCodes, build, load, loadOrWarm, refresh, parseTexts, isPlaceholder, DAY_MS };
