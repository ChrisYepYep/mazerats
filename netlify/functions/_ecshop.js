/* /ecshop's furni list (17 Dec 2026, the owner's): every furni Habbo Origins
   names, by its real class name, for an EC furni request.

   WHY NOT PRODUCT CODES. ec.origins.tools builds its list from product_*_name
   texts, and a product code is not a class name: "a5 rare_dragonlamp" is the
   product, rare_dragonlamp*4 the furni, so its list asks for things that don't
   exist. Origins' own client texts (origins-gamedata.habbo.com/external_texts,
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
   copy's extras carried over. The texts are not optional.

   Refreshed every hour (ecshop-refresh.js) and by ecshop-data.js when the
   stored copy is over two hours old, so a missed schedule mends itself on
   the next visit. The texts are read every time; furnidata (7MB, and only
   sizes) every FURNIDATA_EVERY_MS, its last answer carried between. */

const { blobStore } = require("./_blobs.js");

const TEXTS = "https://origins-gamedata.habbo.com/external_texts/1";
const FURNIDATA = "https://origins.habbo.com/gamedata/furnidata_json/1";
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

/* One full build. prev is the stored copy (or null). Throws only when the
   texts can't be had and there is nothing stored to fall back on. */
async function build(prev, { timeoutMs = 8000, fresh = false } = {}) {
    const now = Date.now();
    const [texts, fd, fiIndex, fiCat] = await Promise.allSettled([
        fetchWith(TEXTS, timeoutMs),
        (!fresh && prev && prev.furnidataAt && now - prev.furnidataAt < FURNIDATA_EVERY_MS)
            ? Promise.reject(new Error("not due"))
            : fetchWith(FURNIDATA, timeoutMs, "json"),
        fetchWith(FI_INDEX, timeoutMs, "json"),
        require("./furni-catalogue.js").getCatalogue({ wait: false })
    ]);
    if (texts.status !== "fulfilled") throw new Error("Origins texts: " + (texts.reason && texts.reason.message));
    const named = parseTexts(texts.value);
    if (named.size < 500) throw new Error(`Origins texts named only ${named.size} furni; not trusting it`);

    const prevByClass = new Map(((prev && prev.items) || []).map(i => [i.c, i]));
    const dims = fd.status === "fulfilled" ? parseFurnidata(fd.value) : null;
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
        furnidataAt: fd.status === "fulfilled" ? now : ((prev && prev.furnidataAt) || 0),
        sources: {
            texts: "ok",
            furnidata: fd.status === "fulfilled" || (fd.reason && fd.reason.message === "not due") ? "ok" : "kept",
            furniindex: fiCat.status === "fulfilled" ? "ok" : "kept"
        },
        firstSeen,
        originsNamed,
        changes: changes.slice(0, KEEP_CHANGES),
        items
    };
}

function openStore() {
    try { return blobStore(STORE); } catch (e) { return null; }
}

async function load() {
    const store = openStore();
    if (!store) return null;
    const s = await store.get(KEY, { type: "json" }).catch(() => null);
    return s && s.v === 1 && Array.isArray(s.items) ? s : null;
}

async function refresh(opts) {
    const prev = await load();
    const next = await build(prev, opts);
    const store = openStore();
    if (store) await store.setJSON(KEY, next);
    return next;
}

module.exports = { build, load, refresh, parseTexts, isPlaceholder, DAY_MS };
