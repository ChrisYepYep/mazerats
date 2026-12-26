/* CUSTOM SPOTLIGHTS (29 Nov 2026, the owner's: "do we need to add custom
   spotlights with custom links?" — yes). A slide on the landing page's
   spotlight that is not an event or an article: a picture of its own, the
   spotlight's caption, colour and dates exactly as an event has them
   (checkSpotlight in _spotlight.js), and a link — a site path such as
   /hallway, or a full http(s) address, which the page opens in a new tab.

   Kept in the settings document as `spotlights`, a short list, because the
   landing page already reads /settings on every load (js/welcome.js): the
   slides arrive with it and cost no request of their own, through the same
   edge copy and gate the settings already have. Written only by
   settings.js (spotlightSave / spotlightDelete, the Warren's Controls) and
   by events.js (the spotlight order, which ranks these beside events).

   Each item:
     id                 the server's, 12 lowercase letters and digits
     name               what the Warren lists it as, and what a screen
                        reader hears before the caption (an event's title)
     thumb              the picture: an uploaded image's address, a site
                        path or an http(s) URL (safeImageRef in _url.js)
     link               a path starting with one "/", or http(s)://…
     spotlight          on or off (an event's tick)
     spotlightFrom … spotlightCaptionAtHome   as an event's (_spotlight.js)
     spotlightOrder     its place in the order (set by events.js only)
     updatedAt          when it was last saved

   The whole list is rewritten on every change, so each change is made over
   the copy it read: spotlightsAt is stamped on every write and the write
   only lands if the stamp is still the one read; a change that lost the
   race is made again over the newer list (changeSpotlights). */
const crypto = require("crypto");
const { checkSpotlight, SPOTLIGHT_FIELDS } = require("./_spotlight");
const { safeImageRef } = require("./_url");
const { isSafeKey } = require("./_keys");

const MAX_CUSTOM_SPOTLIGHTS = 20;
const NAME_MAX = 60;
const LINK_MAX = 500;
const THUMB_MAX = 1000;
const ID_RX = /^[a-z0-9]{6,24}$/;
// How the pages and the order tell these from events: "spot:<id>".
const ORDER_PREFIX = "spot:";

/* A link the page may follow: a path on this site starting with ONE "/"
   ("//host" is another site, "/\host" too in a browser), or an http(s)
   address with a host. Nothing else — javascript:, data:, mailto:, a bare
   word. No spaces, quotes, angle brackets, backslashes or control
   characters anywhere. Returns the link as it will be stored, or null. */
function cleanLink(value) {
    if (typeof value !== "string") return null;
    const v = value.trim();
    if (!v || v.length > LINK_MAX) return null;
    if (/[\s<>"'`\\\u0000-\u001f\u007f]/.test(v)) return null;
    if (v[0] === "/") return v[1] === "/" ? null : v;
    if (!/^https?:\/\//i.test(v)) return null;
    try {
        const u = new URL(v);
        if ((u.protocol !== "http:" && u.protocol !== "https:") || !u.hostname) return null;
        if (u.username || u.password) return null;
    } catch (e) {
        return null;
    }
    return v;
}
const isOutsideLink = link => /^https?:\/\//i.test(link || "");

/* THE PICTURE IS THE SITE'S OWN (30 Nov 2026, the owner's, from the bug
   scan): an uploaded picture (/.netlify/functions/image?key=…) or a path on
   the site (/assets/…). A picture on another website never showed: the
   pages load it through Netlify's resizer, which fetches no outside site
   this one hasn't listed, and the security policy shows none but Habbo's,
   FurniIndex's and Discord's, so the slide was silently dropped. Not the
   resizer's own address either, which would be another site's picture by
   the back door. Returns the picture as stored, or "". */
// The Warren's own wording (js/admin.js), so the two say the same.
const OUTSIDE_PICTURE = "The picture has to be uploaded: a picture from another website can't be shown on the landing page. Save it to your computer, then drop it on the box below the address, or click the box to choose it.";
function sitePicture(value) {
    const v = safeImageRef(value);
    if (!v || /^[a-z][a-z0-9+.-]*:/i.test(v) || v.startsWith("//")) return "";
    const path = v.startsWith("/") ? v : "/" + v;
    if (/^\/\.netlify\/images\b/i.test(path)) return "";
    const upload = /^\/\.netlify\/functions\/image\?key=([^&#]+)$/.exec(path);
    if (upload) return isSafeKey(upload[1]) ? path : "";
    if (/^\/\.netlify\//i.test(path)) return "";
    return path;
}

// The stored list, only items in a shape the page can read.
function storedList(doc) {
    const list = doc && Array.isArray(doc.spotlights) ? doc.spotlights : [];
    return list.filter(s => s && typeof s === "object" && typeof s.id === "string" && ID_RX.test(s.id) &&
        typeof s.thumb === "string" && s.thumb && typeof s.link === "string" && cleanLink(s.link) !== null);
}

// What the settings answer carries: every item (the Warren lists the ones
// switched off too), with only these fields.
function publicSpotlights(doc) {
    return storedList(doc).map(s => {
        const out = {
            id: s.id,
            name: typeof s.name === "string" ? s.name : "",
            thumb: s.thumb,
            link: s.link,
            spotlight: s.spotlight === true
        };
        for (const k of SPOTLIGHT_FIELDS) if (k !== "spotlight" && typeof s[k] === "string") out[k] = s[k];
        if (Number.isInteger(s.spotlightOrder)) out.spotlightOrder = s.spotlightOrder;
        if (typeof s.updatedAt === "string") out.updatedAt = s.updatedAt;
        return out;
    });
}

/* What a VISITOR's settings answer carries (30 Nov 2026, the owner's, from
   the bug scan): only the ones switched on and inside their dates now, the
   landing page's own test (spotlightLive in js/welcome.js). The whole list,
   switched-off and not-yet-started ones and their links included, went to
   anybody who read /settings. The Warren asks with its token for all of
   them (settings.js). */
const spotTime = v => { const t = typeof v === "string" && v ? Date.parse(v) : NaN; return isNaN(t) ? null : t; };
function showingSpotlights(doc, now = Date.now()) {
    return publicSpotlights(doc).filter(s => {
        if (s.spotlight !== true) return false;
        const from = spotTime(s.spotlightFrom), until = spotTime(s.spotlightUntil);
        return (from === null || from <= now) && (until === null || now < until);
    });
}

/* WHEN THE ANSWER ABOVE NEXT CHANGES BY ITSELF (26 Dec 2026, the bug scan): a
   page left open asks again then, where a slide due at 19:00 came up to three
   minutes late. A waiting slide is not given away: nothing is said until ten
   minutes before, and then only the time. (Always saying "ask in ten minutes"
   would make every answer a new one, and cost the 304s; the pages ask every
   three minutes anyway, so none misses the ten.) An ISO time, or null. */
const CHANGE_AHEAD_MS = 10 * 60 * 1000;
function spotlightsChangeAt(doc, now = Date.now()) {
    let next = null;
    for (const s of publicSpotlights(doc)) {
        if (s.spotlight !== true) continue;
        const from = spotTime(s.spotlightFrom), until = spotTime(s.spotlightUntil);
        if (until !== null && until <= now) continue;
        const at = from !== null && from > now ? from : until;
        if (at !== null && (next === null || at < next)) next = at;
    }
    return next !== null && next - now <= CHANGE_AHEAD_MS ? new Date(next).toISOString() : null;
}

/* One item as sent by the Warren, checked and put in its stored shape over
   the stored copy (an edit may send only what it changes: the on/off
   switch sends { id, spotlight }). Returns { item } or { error }. */
function cleanItem(body, previous) {
    if (!body || typeof body !== "object" || Array.isArray(body)) return { error: "A spotlight should be sent as an object." };
    const has = k => Object.prototype.hasOwnProperty.call(body, k);
    const base = previous || {
        name: "", thumb: "", link: "", spotlight: true,
        spotlightFrom: "", spotlightUntil: "", spotlightCaption: "", spotlightColour: "",
        spotlightCaptionAt: "bottom", spotlightCaptionAtHome: "bottom"
    };
    const item = { id: base.id };
    item.name = base.name || "";
    if (has("name")) {
        if (typeof body.name !== "string") return { error: "The spotlight's name should be text." };
        item.name = body.name.replace(/\s+/g, " ").trim();
    }
    if (!item.name) return { error: "Give the spotlight a name, such as The Hallway. The Warren lists it by it, and screen readers say it." };
    if (item.name.length > NAME_MAX) return { error: `The spotlight's name is at most ${NAME_MAX} characters.` };
    if (/[<>]/.test(item.name)) return { error: "The spotlight's name can't have < or > in it." };

    item.thumb = base.thumb || "";
    if (has("thumb")) {
        const raw = typeof body.thumb === "string" ? body.thumb.trim() : "";
        const safe = sitePicture(raw);
        if (raw && (!safe || raw.length > THUMB_MAX)) return { error: OUTSIDE_PICTURE };
        item.thumb = safe;
    }
    if (!item.thumb) return { error: "A spotlight needs a picture. Upload one." };

    item.link = base.link || "";
    if (has("link")) {
        const link = cleanLink(body.link);
        if (link === null) return { error: "The link should be a page on the site starting with / (such as /hallway), or a full address starting with https://." };
        item.link = link;
    }
    if (!item.link) return { error: "A spotlight needs a link: a page on the site such as /hallway, or a full https:// address." };

    // The spotlight's own fields, as an event has them, checked together so
    // an end is held after the start as it will be stored.
    const spot = {};
    for (const k of SPOTLIGHT_FIELDS) spot[k] = has(k) ? body[k] : base[k];
    if (spot.spotlight === undefined) spot.spotlight = true;
    for (const k of ["spotlightFrom", "spotlightUntil", "spotlightCaption", "spotlightColour"]) if (spot[k] === undefined) spot[k] = "";
    const problem = checkSpotlight(spot);
    if (problem) return { error: problem };
    Object.assign(item, spot);
    if (Number.isInteger(base.spotlightOrder)) item.spotlightOrder = base.spotlightOrder;
    return { item };
}

const newId = () => crypto.randomBytes(9).toString("base64").replace(/[^a-z0-9]/gi, "").toLowerCase().slice(0, 12).padEnd(12, "0");
const newStamp = () => new Date().toISOString() + "~" + crypto.randomBytes(3).toString("hex");

/* A change to the list, made over the copy it read (see the top). mutate
   gets a copy of the stored list and returns { list } (the new one, plus
   anything to hand back) or { error, status }. Tried a few times if another
   change lands between the read and the write. */
async function changeSpotlights(settings, mutate) {
    for (let tries = 0; tries < 4; tries++) {
        const doc = await settings.findOne({ _id: "site" }, { projection: { spotlights: 1, spotlightsAt: 1 } });
        const out = mutate(storedList(doc).map(s => Object.assign({}, s)));
        if (!out || out.error) return out || { error: "Nothing changed.", status: 400 };
        const set = { spotlights: out.list, spotlightsAt: newStamp() };
        if (!doc) {
            await settings.updateOne({ _id: "site" }, { $set: set }, { upsert: true });
            return out;
        }
        const was = typeof doc.spotlightsAt === "string" ? doc.spotlightsAt : null;
        const done = await settings.updateOne({ _id: "site", spotlightsAt: was }, { $set: set });
        if (done && done.matchedCount > 0) return out;
    }
    return { error: "The spotlights were being changed somewhere else at the same moment. Try again.", status: 409 };
}

/* Save one: a new one without an id (the server names it), or an edit. An
   edit from the form says which copy it opened (base, that one's updatedAt;
   22 Dec 2026): saved since by somebody else, it is refused with the one that
   stands (`current`), where the last save used to win without a word. The
   on/off switch sends no base: it changes only itself. */
function saveSpotlight(settings, body) {
    const id = body && typeof body.id === "string" && body.id ? body.id : "";
    if (id && !ID_RX.test(id)) return Promise.resolve({ error: "That isn't a spotlight's id.", status: 400 });
    return changeSpotlights(settings, list => {
        const at = id ? list.findIndex(s => s.id === id) : -1;
        if (id && at < 0) return { error: "That spotlight has been deleted since this page read it. Reload the Warren.", status: 404 };
        if (!id && list.length >= MAX_CUSTOM_SPOTLIGHTS) return { error: `There can be at most ${MAX_CUSTOM_SPOTLIGHTS} custom spotlights. Delete one first.`, status: 400 };
        if (at >= 0 && typeof body.base === "string" && body.base !== (list[at].updatedAt || "")) {
            return { error: "Someone else has changed this spotlight since you opened it.", status: 409, current: publicSpotlights({ spotlights: [list[at]] })[0] };
        }
        const { item, error } = cleanItem(body, at >= 0 ? list[at] : null);
        if (error) return { error, status: 400 };
        if (!id) {
            let fresh = newId();
            while (list.some(s => s.id === fresh)) fresh = newId();
            item.id = fresh;
        }
        item.updatedAt = new Date().toISOString();
        if (at >= 0) list[at] = item;
        else list.push(item);
        return { list, item };
    });
}

function deleteSpotlight(settings, id) {
    if (typeof id !== "string" || !ID_RX.test(id)) return Promise.resolve({ error: "That isn't a spotlight's id.", status: 400 });
    return changeSpotlights(settings, list => {
        const at = list.findIndex(s => s.id === id);
        if (at < 0) return { error: "That spotlight has already been deleted.", status: 404 };
        const [gone] = list.splice(at, 1);
        return { list, item: gone };
    });
}

/* The order's half for these (events.js, THE SPOTLIGHT'S ORDER): places
   maps an id (without "spot:") to its place in the whole list; every other
   item loses any place it had. One deleted meanwhile is simply not there. */
function orderSpotlights(settings, places) {
    return changeSpotlights(settings, list => {
        list.forEach(s => {
            if (places.has(s.id)) s.spotlightOrder = places.get(s.id);
            else delete s.spotlightOrder;
        });
        return { list };
    });
}

module.exports = {
    MAX_CUSTOM_SPOTLIGHTS, NAME_MAX, LINK_MAX, ORDER_PREFIX, ID_RX,
    cleanLink, isOutsideLink, cleanItem, storedList, publicSpotlights, showingSpotlights, spotlightsChangeAt, sitePicture,
    changeSpotlights, saveSpotlight, deleteSpotlight, orderSpotlights
};
