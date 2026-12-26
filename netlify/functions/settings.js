/* /.netlify/functions/settings — site-wide settings: which state the
   welcome page's button is in (enter | coming-soon | maintenance) and what
   Maintenance says, each game's own state (Fallin' Furni, Pura Panic,
   Scout's Trail), the palette and the seasonal skin with its dates, the
   title screen's furni, and the two launch dates. (It said "the About
   blurb" here, which has never been stored in this document; 26 Oct
   2026.) GET is public; PUT requires an admin session and updates
   whichever fields are present in the request body, leaving the others
   untouched. Stored as a single document with a fixed _id, since there's
   only ever one. */
const { getDb } = require("./_db");
const { isAuthorized, hasAccount, canWrite, refuseWrite, UNAUTHORIZED, AUTH_UNAVAILABLE, isAuthUnavailable } = require("./_auth");
const { SECURITY_HEADERS } = require("./_headers");
const { cachedJson, GATE_CDN_CACHE } = require("./_cache");
const { maintenanceKickAt } = require("./_maintenance");
// The landing page's custom spotlights (29 Nov 2026): see _custom-spotlights.js.
const { publicSpotlights, showingSpotlights, spotlightsChangeAt, saveSpotlight, deleteSpotlight } = require("./_custom-spotlights");
// The Christmas pop-ups' and the Year in Review's words, dates and options (19 Dec 2026), as the pages read them.
const Festive = require("../../js/festive.js");
const { hiddenAmong } = require("./_hidden");

const json = (statusCode, data) => ({
    statusCode,
    headers: SECURITY_HEADERS,
    body: JSON.stringify(data)
});

const VALID_STATES = ["enter", "coming-soon", "maintenance"];
const DEFAULT_STATE = "enter";

/* FALLIN' FURNI'S OWN STATE, separate from the site's.

   The game page is public whatever the rest of the site is doing, so the
   landing state cannot speak for it — closing the site does not close the
   game, and closing the game should not close the site.

   THREE VALUES NOW. This said two, on the reasoning that a game page has
   nothing to be "coming soon" about: it is either playable or it is being
   worked on. That turned out to be wrong in the one case that matters, which
   is a game that has not launched yet — "Maintenance, back soon!" tells a
   first-time visitor that something they have never seen is temporarily
   broken, which is both untrue and a worse first impression than saying it
   is not open yet.

   The two closed states are identical in every mechanical respect: the way
   in is taken away, an admin still plays, the editor is untouched. They
   differ only in what the notice says, which is the whole point of having
   both.

   Defaults to live, so a site that has never touched this setting behaves
   exactly as it did before the setting existed. */
/* WHAT MAINTENANCE SAYS (4 Oct 2026, the owner's). The welcome button's
   wording while the site is in Maintenance, chosen in the Warren beside the
   switch: "Maintenance, Back in 5!", "Maintenance, Back Soon" or
   "Maintenance, Back Later" (js/welcome.js, MAINTENANCE_LABELS). Kept
   whatever the state, so it is ready the next time Maintenance is switched
   on. "soon" is what the button always said, and is the default. */
const VALID_MAINTENANCE_NOTES = ["5", "soon", "later"];
const MAINTENANCE_MESSAGE_MAX = 400;
/* The popup's message (30 Nov 2026). Sent to visitors only during Maintenance,
   to the Warren always (settingsReply). */
const maintenanceMessageOf = doc => (doc && typeof doc.maintenanceMessage === "string" ? doc.maintenanceMessage : "");
const DEFAULT_MAINTENANCE_NOTE = "soon";

const VALID_FF_STATES = ["live", "coming-soon", "maintenance", "beta"];
const DEFAULT_FF_STATE = "live";

/* BETA (27 Oct 2026, the owner's: "when the game is in its beta state, it
   shows as coming soon to normal users still, but selected users can access
   it by a secret code"). The Warren sends "beta"; it is STORED as
   fallinFurniState "coming-soon" with fallinFurniBeta: true beside it, and
   said the same way. So every page and function that already shuts the game
   for Coming Soon goes on shutting it without learning a new word — and that
   includes a deployed site running code from before Beta existed, which
   reads the same database as the dev server and would have taken an unknown
   word for open (the game page's gate does). Only the game page (to listen
   for the code) and the Warren (to light its Beta button) read the flag.
   Who gets in is ff-beta.js's: a player the Warren has marked a beta
   tester. A stored "beta" (none was ever written) still reads as Beta. */
const ffStateOf = (doc) => {
    const s = (doc && doc.fallinFurniState) || DEFAULT_FF_STATE;
    return s === "beta" ? "coming-soon" : s;
};
const ffBetaOf = (doc) => Boolean(doc && (doc.fallinFurniState === "beta"
    || (doc.fallinFurniState === "coming-soon" && doc.fallinFurniBeta === true)));

/* PURA PANIC: "maintenance" or "live" (6 Oct 2026, the owner's). In
   maintenance the game is in the Games menu saying so, as Fallin' Furni is
   when shut, and its window tells a player it is being worked on; an admin
   signed in to the Warren still plays it, and its board takes no scores.
   Live, anyone plays and the board is open. It was "hidden" (no menu row at
   all) before it had a name in the menu; a stored "hidden" reads as
   maintenance. See pura-scores.js. */
const VALID_PURA_STATES = ["maintenance", "live"];
const DEFAULT_PURA_STATE = "maintenance";
const puraState = (doc) => (doc && doc.puraPanicState === "live") ? "live" : DEFAULT_PURA_STATE;

/* RAT RACE: "maintenance" or "live" (11 Oct 2026), exactly as Pura Panic:
   in maintenance its menu row says so and only an admin signed in to the
   Warren plays it. */
// hidden (13 Oct 2026): out of the menu altogether, playable by admins (for testing on the live site in secret)
const VALID_RAT_STATES = ["maintenance", "live", "hidden"];
const DEFAULT_RAT_STATE = "maintenance";
const ratState = (doc) => (doc && VALID_RAT_STATES.includes(doc.ratRaceState)) ? doc.ratRaceState : DEFAULT_RAT_STATE;

/* THE HALLWAY (6 Nov 2026, the owner's): hidden, coming soon, maintenance or
   live. Hidden until he says otherwise. Whatever the state, an admin signed
   in to the Warren can walk it (js/hallway.js). */
const VALID_HALLWAY_STATES = ["hidden", "coming-soon", "maintenance", "live"];
const DEFAULT_HALLWAY_STATE = "hidden";
/* the Christmas Hallway (29 Nov 2026, his): a switch of its own in the Warren, off unless he turns it on; it followed the site's skin before */
/* "ONE MORE THING..." (18 Dec 2026, the owner's; js/xmas-popup.js): the new EC
   hosts announced after the Christmas show, on or off in the Warren. Kept in
   the settings and nowhere in the code, which is public. A visitor is given
   the names only while it is on, and nothing else decides it: no date (the
   owner's: it "should always play if its switched on"). */
const ONE_MORE_MAX = 8, ONE_MORE_NAME = 24;
const oneMoreHosts = (doc) => (doc && Array.isArray(doc.oneMoreHosts) ? doc.oneMoreHosts.filter(n => typeof n === "string" && n) : []);
// The colour each is written in (19 Dec 2026), kept beside them in the same order; one never given has its place's own (js/festive.js).
const oneMoreColours = (doc) => oneMoreHosts(doc).map((n, i) => Festive.hostColour(doc.oneMoreColours && doc.oneMoreColours[i], i));
function oneMoreOf(doc, admin) {
    const hosts = oneMoreHosts(doc), colours = oneMoreColours(doc), on = !!(doc && doc.oneMoreOn === true) && hosts.length > 0;
    // at: when the names were last saved, sent back as oneMoreBase so an older tab cannot save over newer ones (20 Dec 2026, the owner's).
    if (admin) return { on, hosts, colours, at: doc && typeof doc.oneMoreAt === "string" ? doc.oneMoreAt : "" };
    return on ? { on, hosts, colours } : { on: false, hosts: [], colours: [] };
}
const hallwayXmasOf = (doc) => !!(doc && doc.hallwayXmas === true);
const hallwayState = (doc) => (doc && VALID_HALLWAY_STATES.includes(doc.hallwayState)) ? doc.hallwayState : DEFAULT_HALLWAY_STATE;

/* WHICH PALETTE THE SITE WEARS.

   "classic" is the brown the archive has always been, and is what everyone
   gets unless this is deliberately changed. Every other name is a palette in
   css/theme-<name>.css, generated from that same stylesheet and the same
   pixel art by tools/themes.js — purple, the three Halloween ones
   (pumpkin, witch, crimson) and Christmas's frost.

   This list is the gate: a name that is not on it is refused, so a typo or a
   stale bookmark cannot put the site into a theme whose stylesheet does not
   exist. Adding a palette means adding it here, in THEMES in tools/themes.js,
   and as a button in warren.html.

   Site-wide and stored here, rather than a per-visitor preference kept in
   the browser, because it is a decision about how the archive LOOKS to
   everybody — the same kind of setting as the landing state. A visitor
   cannot choose it and nothing is remembered about them for it.

   Defaults to classic, so a database that has never heard of this setting
   renders exactly the site it rendered before it existed. */
const VALID_THEMES = ["classic", "purple", "pumpkin", "witch", "crimson", "frost", "vice"];
const DEFAULT_THEME = "classic";

/* THE SEASONAL SKIN (25 Oct 2026): decorations worn over whichever palette
   is on (snow and lights for Christmas, slime for Halloween). One at a time,
   as <html data-skin="<name>">; js/skin-wear.js puts it on, and adding a skin
   means its name here, in SKINS there, and in js/admin-skin.js.

   skin is the MANUAL OVERRIDE: "off" is none whatever the dates say, a
   skin's name is that skin for everybody now, and "auto" (the default, so a
   database that has never heard of this wears nothing) follows the dates.

   skinSchedule is those dates: up to MAX_SKIN_WINDOWS windows, each
       { skin, from: "YYYY-MM-DDTHH:mm", to: "YYYY-MM-DDTHH:mm",
         zone: "local" | "utc", yearly: true | false, theme?: <palette> | null }
   theme is the palette worn alongside while the window is on. Left out, it
   is the skin's own default (PAIRED in js/skin-wear.js: Halloween wears
   Witching Hour, Christmas wears Frost); null keeps the site's palette; a
   name is that palette.
   Wall-clock stamps rather than instants, on purpose: "local" means each
   visitor's own midnight, which no single instant can say. A yearly window
   ignores its years and may run across New Year, so its end only has to
   differ from its start; any other window has to end after it starts.
   A yearly window may not start or end on 29 February (26 Oct 2026): in the
   three years out of four without one, js/skin-wear.js reads it as 1 March,
   so "29 Feb to 1 Mar" became a window from 1 March to 1 March of the next
   year — the skin on for a whole year. */
const VALID_SKINS = ["xmas", "halloween", "gta"];
const SKIN_MODES = ["auto", "off"].concat(VALID_SKINS);
const DEFAULT_SKIN = "auto";
const MAX_SKIN_WINDOWS = 20;
const SKIN_STAMP = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;

function realStamp(v) {
    // Text only (30 Oct 2026): ["2026-10-25T00:00"] stringifies to a stamp,
    // passed, and was stored as a list for every page to read.
    if (typeof v !== "string") return false;
    const m = SKIN_STAMP.exec(v);
    if (!m) return false;
    const [y, mo, d, h, mi] = m.slice(1).map(Number);
    const t = new Date(Date.UTC(y, mo - 1, d, h, mi));
    return t.getUTCFullYear() === y && t.getUTCMonth() === mo - 1 && t.getUTCDate() === d && h < 24 && mi < 60;
}
// The cleaned list, or a string saying what is wrong with it.
function cleanSkinSchedule(list) {
    if (!Array.isArray(list)) return "skinSchedule must be a list of date windows";
    if (list.length > MAX_SKIN_WINDOWS) return `At most ${MAX_SKIN_WINDOWS} date windows`;
    const out = [];
    for (let i = 0; i < list.length; i++) {
        const w = list[i] || {}, n = `Window ${i + 1}: `;
        if (!VALID_SKINS.includes(w.skin)) return n + "skin must be one of: " + VALID_SKINS.join(", ");
        if (!realStamp(w.from) || !realStamp(w.to)) return n + "from and to must be dates and times (YYYY-MM-DDTHH:mm)";
        const zone = w.zone === "utc" ? "utc" : "local";
        const yearly = w.yearly === true;
        if (yearly && (w.from.slice(5, 10) === "02-29" || w.to.slice(5, 10) === "02-29")) return n + "a yearly window can't start or end on 29 February";
        if (yearly ? w.to.slice(5) === w.from.slice(5) : w.to <= w.from) return n + (yearly ? "it starts and ends at the same moment" : "it ends before it starts");
        const clean = { skin: w.skin, from: w.from, to: w.to, zone, yearly };
        /* The palette worn with it while it is on. Left out, the skin's own
           default (Halloween's is Witching Hour; see PAIRED in
           js/skin-wear.js); null or "" for the site's own palette whatever
           the skin; or a palette's name. */
        if (w.theme !== undefined) {
            const theme = w.theme === null || w.theme === "" ? null : w.theme;
            if (theme !== null && !VALID_THEMES.includes(theme)) return n + "palette must be one of: " + VALID_THEMES.join(", ");
            clean.theme = theme;
        }
        out.push(clean);
    }
    return out;
}
const skinOf = (doc) => (doc && SKIN_MODES.includes(doc.skin)) ? doc.skin : DEFAULT_SKIN;
const scheduleOf = (doc) => (doc && Array.isArray(doc.skinSchedule)) ? doc.skinSchedule : [];
/* The Halloween skin's goo (28 Oct 2026, the owner's: an option to take all
   the goo and slime away). On unless switched off, so a database that has
   never heard of it wears the skin as it was. js/skin-halloween.js reads it
   through SkinWear.option; the Warren's skins card sets it. */
const gooOf = (doc) => !(doc && doc.halloweenGoo === false);
/* The Christmas skin's advent calendar (18 Nov 2026, the owner's: "needs to be
   removed from the christmas skin, just hidden for now incase i want to add it
   back"). OFF unless switched on, so it stays hidden until the Warren's skins
   card ticks it. js/skin-wear.js loads the calendar only when it is on. */
const adventOf = (doc) => !!(doc && doc.xmasAdvent === true);
/* THE STYLE TAB (20 Nov 2026, the owner's): visitors pick a skin for
   themselves on the homepage. Per skin, two switches:
       users    it is in the visitors' list at all
       anyDate  outside its own dates too (off: only while its dates are on)
   Vice City is pickable all year; Halloween and Christmas only while their
   dates are on. A skin the database has never been told about takes these
   defaults, and Classic (no skin) is always in the list while any skin is.
   js/skin-wear.js decides what is worn (a window that starts after a pick
   overrides it); the Warren's skins card sets these. */
const SKIN_PICK_DEFAULTS = {
    gta: { users: true, anyDate: true },
    halloween: { users: true, anyDate: false },
    xmas: { users: true, anyDate: false }
};
function skinPicksOf(doc) {
    const saved = (doc && doc.skinPicks && typeof doc.skinPicks === "object") ? doc.skinPicks : {};
    const out = {};
    for (const s of VALID_SKINS) {
        const d = SKIN_PICK_DEFAULTS[s] || { users: false, anyDate: false };
        const v = saved[s] && typeof saved[s] === "object" ? saved[s] : {};
        out[s] = {
            users: typeof v.users === "boolean" ? v.users : d.users,
            anyDate: typeof v.anyDate === "boolean" ? v.anyDate : d.anyDate
        };
    }
    return out;
}
// A save names one skin's switches or more, each a boolean; the rest stay as stored.
function cleanSkinPicks(body) {
    if (!body || typeof body !== "object" || Array.isArray(body)) return null;
    const out = {};
    for (const [s, v] of Object.entries(body)) {
        if (!VALID_SKINS.includes(s) || !v || typeof v !== "object") return null;
        for (const [k, b] of Object.entries(v)) {
            if ((k !== "users" && k !== "anyDate") || typeof b !== "boolean") return null;
            out["skinPicks." + s + "." + k] = b;
        }
    }
    return Object.keys(out).length ? out : null;
}

/* Which furni falls past Fallin' Furni's title screen. A site-wide choice
   rather than a per-level one — the title screen is not a level — so it
   lives here with the other two settings rather than in a level document.

   An EMPTY list means "whatever the game ships with", which is how it
   behaves before anyone has ever set it. Ten is the cap the builder is given;
   it is enforced here as well as in the page, because the page is not where
   trust lives.

   Class names only, checked against the same shape the furni casts use, so a
   stored value can never be anything but a name the game could look up. */
const MAX_LOBBY_FURNI = 10;
const CLASS_NAME = /^[A-Za-z0-9_]{1,64}$/;

/* The tips on Fallin' Furni's title screen (3 Nov 2026, the owner's: edit,
   remove or add them from the level editor's Splash tab). null means the
   game's own list (DEFAULT_TIPS in js/fallinfurni.js); a saved list replaces
   it whole, power-up tips included. Each tip says who sees it, since some
   only make sense on a phone, with a mouse, signed out, or in the
   homepage's window. Plain text: the game shows it with textContent. */
const FF_TIP_WHO = ["all", "mouse", "touch", "signedout", "window", "page"];
const MAX_FF_TIPS = 40;
const MAX_FF_TIP_LEN = 140;
function cleanFfTips(value) {
    if (value === null) return null;
    if (!Array.isArray(value)) return "ffTips must be a list of tips, or null for the game's own";
    if (value.length > MAX_FF_TIPS) return `At most ${MAX_FF_TIPS} tips`;
    const out = [];
    for (const t of value) {
        if (!t || typeof t !== "object" || typeof t.text !== "string") return "Each tip needs its text";
        const text = t.text.replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, " ").replace(/\s+/g, " ").trim();
        if (!text) return "A tip can't be empty";
        if (text.length > MAX_FF_TIP_LEN) return `A tip can be at most ${MAX_FF_TIP_LEN} characters`;
        const who = FF_TIP_WHO.includes(t.who) ? t.who : "all";
        if (!out.some(o => o.text === text && o.who === who)) out.push({ text, who });
    }
    return out;
}
const ffTipsOf = (doc) => (doc && Array.isArray(doc.ffTips)) ? doc.ffTips : null;

/* When the site opens, as an instant in time, for the countdown on the
   landing page (see js/welcome.js).

   A SETTING RATHER THAN THE LAUNCH EVENT'S OWN DATE, which was the obvious
   alternative and is worse. The events collection is the archive's record
   of things that happened in the hotel; "when does this website open" is
   not one of those, and reading it from whichever upcoming event happens
   to be soonest would put a countdown to somebody's maze night on the
   front door. It is also a thing that gets nudged by an hour the evening
   before, which should not mean editing an archive record.

   Stored as an ISO instant and always in UTC, like every other date on the
   site — the countdown is to a moment, not to a wall clock, and everyone
   watching it is in a different place.

   An empty string is a real value meaning "no date yet": the gate then
   says Coming Soon exactly as it always did. That is the default, and it
   is what the landing page falls back to whenever the stored value cannot
   be parsed — a countdown is a decoration on the gate, and a broken one
   must never be able to take the gate down with it. */
function cleanLaunchAt(value) {
    const raw = String(value == null ? "" : value).trim();
    if (!raw) return "";
    const when = new Date(raw);
    if (isNaN(when.getTime())) return null;      // null means "reject this"
    return when.toISOString();
}

/* THE HOMEPAGE MENU'S LAYOUT (30 Oct 2026, the owner's: "give me the
   ability to reorder the menu tab on the homepage, and hide menu options",
   then "the ability to move things out of folds, and a drag to reorder").
   Set in the Warren's Controls (js/admin-menu.js), worn by the menu itself
   (applyMenuLayout in js/home.js).

     top       the menu from top to bottom: each item is a fold ("archive",
               "games") or a row out on its own, so a row can stand above,
               between or below the folds
     folds     each fold's rows, in order
     hidden    rows nobody sees
     admins    rows only a signed-in admin sees (the way Scout's Trail is
               shown while Hidden), for trying a row before it goes public
     open      the folds that start open on a page load (they start shut)

   A row placed nowhere goes back where js/home.js writes it. Rows are named
   by fixed ids (MENU_ROWS), never by their words, so a row's wording can
   change without losing its place. null puts the menu back as written. */
const MENU_FOLDS = ["archive", "games"];
const MENU_ROWS = {
    // "articles" (2 Nov 2026): the Articles list, for admins until a layout places it (ADMINS_FIRST in js/home.js).
    // "hallway" (7 Nov 2026): the same, the admin-only row for The Hallway; js/admin-menu.js offers it, so it must pass here.
    archive: ["home", "mazes", "events", "timeline", "furni", "whats-new", "guides", "articles", "hallway", "missing-pieces"],
    games: ["guess", "odd", "fallin-furni", "pura", "scout", "leaderboards"],
    // "review" (18 Dec 2026): the Year in Review, for admins until a layout places it (ADMINS_FIRST in js/home.js).
    loose: ["review", "profile", "alt-codes"]
};
const MENU_ALL = [].concat(MENU_ROWS.archive, MENU_ROWS.games, MENU_ROWS.loose);
function cleanMenuLayout(value) {
    if (value === null) return null;
    if (!value || typeof value !== "object" || Array.isArray(value)) return "menuLayout must be an object, or null to reset it";
    const placed = [];
    const rows = (list, what) => {
        if (list === undefined) return [];
        if (!Array.isArray(list)) return `menuLayout.${what} must be a list`;
        const out = [];
        for (const raw of list) {
            const id = String(raw || "");
            if (!MENU_ALL.includes(id)) return `Not a menu row: ${id.slice(0, 40)}`;
            if (placed.includes(id)) return `The menu row ${id} is in two places`;
            placed.push(id);
            out.push(id);
        }
        return out;
    };
    if (!Array.isArray(value.top)) return "menuLayout.top must be a list";
    const top = [];
    for (const raw of value.top) {
        const id = String(raw || "");
        if (MENU_FOLDS.includes(id)) {
            if (top.includes(id)) return `The ${id} fold is in two places`;
            top.push(id);
            continue;
        }
        const one = rows([id], "top");
        if (typeof one === "string") return one;
        top.push(id);
    }
    if (MENU_FOLDS.some(f => !top.includes(f))) return "menuLayout.top must place both folds, archive and games";
    const folds = {};
    const given = value.folds && typeof value.folds === "object" ? value.folds : {};
    for (const f of MENU_FOLDS) {
        const list = rows(given[f], "folds." + f);
        if (typeof list === "string") return list;
        folds[f] = list;
    }
    const plain = (list, what) => {
        if (list === undefined) return [];
        if (!Array.isArray(list)) return `menuLayout.${what} must be a list`;
        const out = [];
        for (const raw of list) {
            const id = String(raw || "");
            if (!MENU_ALL.includes(id)) return `Not a menu row: ${id.slice(0, 40)}`;
            if (!out.includes(id)) out.push(id);
        }
        return out;
    };
    const hidden = plain(value.hidden, "hidden");
    if (typeof hidden === "string") return hidden;
    const admins = plain(value.admins, "admins");
    if (typeof admins === "string") return admins;
    const open = Array.isArray(value.open) ? [...new Set(value.open.map(String))] : [];
    if (open.some(f => !MENU_FOLDS.includes(f))) return "menuLayout.open may only name archive and games";
    return { top, folds, hidden, admins: admins.filter(id => !hidden.includes(id)), open };
}
// Only the shape cleanMenuLayout writes: anything else is the menu as written.
const menuLayoutOf = doc => (doc && doc.menuLayout && typeof doc.menuLayout === "object" && Array.isArray(doc.menuLayout.top)) ? doc.menuLayout : null;
// The last menu save's stamp, "" for never (31 Oct 2026; see menuLayoutBase in write).
const menuStampOf = doc => (doc && typeof doc.menuLayoutAt === "string") ? doc.menuLayoutAt : "";
const menuConflict = doc => json(409, {
    error: "Someone else has changed the homepage menu since this page read it.",
    menuLayout: menuLayoutOf(doc),
    menuLayoutAt: menuStampOf(doc)
});
/* RECENTLY ADDED, BY HAND (12 Dec 2026, the owner's). The homepage's opening
   view fills Recently added with the newest four on What's New by itself;
   this is the Warren's say over it (Controls › Recently added, js/admin-recent.js):

     pins     [{ key, at }] in order: each takes a place ahead of the
              automatic ones until unpinned, whatever its age. at is when it
              was pinned, for the card to show.
     hidden   [key]: never on Recently added (still on What's New).
     shown    [key]: in its place even when the spotlight shows it (12 Dec).
     skipAbove  false: nothing is skipped for being in the spotlight.
     kinds    which kinds fill the places by themselves (pins: any).

   A key is "maze:<id>", "event:<id>", "guide:<id>" or "article:<id>", as
   recordKey in js/home.js. One the homepage can't find is skipped there. */
const RECENT_SLOTS = 4;
const RECENT_KEY = /^(maze|event|guide|article):[^\s<>"'`\\]{1,160}$/;
function cleanRecentAdded(value) {
    if (!value || typeof value !== "object" || Array.isArray(value)) return "recentAdded must be { pins, hidden }";
    const pins = [], hidden = [];
    if (value.pins !== undefined && !Array.isArray(value.pins)) return "recentAdded.pins must be a list";
    for (const p of value.pins || []) {
        const key = String((p && p.key) || "");
        if (!RECENT_KEY.test(key)) return `Not something Recently added can show: ${key.slice(0, 60)}`;
        if (pins.some(x => x.key === key)) continue;
        const at = p && typeof p.at === "string" && !isNaN(Date.parse(p.at)) && p.at.length <= 40 ? p.at : new Date().toISOString();
        pins.push({ key, at });
    }
    if (pins.length > RECENT_SLOTS) return `Recently added has ${RECENT_SLOTS} places: unpin one first.`;
    if (value.hidden !== undefined && !Array.isArray(value.hidden)) return "recentAdded.hidden must be a list";
    for (const raw of value.hidden || []) {
        const key = String(raw || "");
        if (!RECENT_KEY.test(key)) return `Not something Recently added can show: ${key.slice(0, 60)}`;
        // Pinned wins: a key can't be both.
        if (!hidden.includes(key) && !pins.some(x => x.key === key)) hidden.push(key);
    }
    if (hidden.length > 500) return "At most 500 hidden from Recently added";
    // shown [key]: shown in its place even while the spotlight (or On now) shows it too.
    if (value.shown !== undefined && !Array.isArray(value.shown)) return "recentAdded.shown must be a list";
    const shown = [];
    for (const raw of value.shown || []) {
        const key = String(raw || "");
        if (!RECENT_KEY.test(key)) return `Not something Recently added can show: ${key.slice(0, 60)}`;
        if (!shown.includes(key) && !hidden.includes(key)) shown.push(key);
    }
    if (shown.length > 500) return "At most 500 shown anyway";
    // skipAbove: leave out what the spotlight or On now already shows (the default).
    if (value.skipAbove !== undefined && typeof value.skipAbove !== "boolean") return "recentAdded.skipAbove must be true or false";
    // kinds: which kinds fill the places left by themselves (pins are any kind).
    if (value.kinds !== undefined && !Array.isArray(value.kinds)) return "recentAdded.kinds must be a list";
    const kinds = value.kinds === undefined ? RECENT_KINDS.slice() : RECENT_KINDS.filter(k => value.kinds.includes(k));
    if (value.kinds !== undefined && value.kinds.some(k => !RECENT_KINDS.includes(k))) return "recentAdded.kinds: maze, event, guide or article";
    return { pins, hidden, shown, skipAbove: value.skipAbove !== false, kinds };
}
const RECENT_KINDS = ["maze", "event", "guide", "article"];
const recentOf = doc => {
    const r = doc && doc.recentAdded;
    if (!(r && Array.isArray(r.pins) && Array.isArray(r.hidden))) return { pins: [], hidden: [], shown: [], skipAbove: true, kinds: RECENT_KINDS.slice() };
    return { pins: r.pins, hidden: r.hidden, shown: Array.isArray(r.shown) ? r.shown : [],
        skipAbove: r.skipAbove !== false, kinds: Array.isArray(r.kinds) ? r.kinds : RECENT_KINDS.slice() };
};
const recentStampOf = doc => (doc && typeof doc.recentAddedAt === "string") ? doc.recentAddedAt : "";
/* What a visitor is given of it (24 Dec 2026, the bug scan): a hidden event's key was in the public answer, and a key
   is the event's name. `away` is the hidden events it names (recentAway, asked as the document is read). With one taken
   out the stamp goes too: a Warren page given this answer (its account lookup failed) then has its next save refused
   with the whole lists, and can't save the short ones over them. */
const recentEventId = key => (String(key).startsWith("event:") ? String(key).slice(6) : "");
const recentAway = (db, doc) => {
    const r = recentOf(doc);
    return hiddenAmong(db, [...r.pins.map(p => p && p.key), ...r.hidden, ...r.shown].map(recentEventId));
};
const recentReply = (doc, away) => {
    const r = recentOf(doc);
    if (!away.size) return { recentAdded: r, recentAddedAt: recentStampOf(doc) };
    const open = key => !away.has(recentEventId(key));
    return { recentAdded: { ...r, pins: r.pins.filter(p => open(p && p.key)), hidden: r.hidden.filter(open), shown: r.shown.filter(open) }, recentAddedAt: "" };
};
const recentConflict = doc => json(409, {
    error: "Someone else has changed Recently added since this page read it.",
    conflict: true,
    recentAdded: recentOf(doc),
    recentAddedAt: recentStampOf(doc)
});
/* The Christmas pop-ups and the Year in Review (19 Dec 2026, the owner's; js/festive.js): only what differs from the
   words written there, or null. festiveDays are the days one opens by itself, so a page knows whether to fetch it. */
const festiveOf = doc => (doc && doc.festive && typeof doc.festive === "object" ? Festive.changes(Festive.merge(doc.festive)) : null);
const festiveStampOf = doc => (doc && typeof doc.festiveAt === "string") ? doc.festiveAt : "";
const festiveReply = doc => ({ festive: festiveOf(doc), festiveAt: festiveStampOf(doc), festiveDays: Festive.days(Festive.merge(doc && doc.festive)) });
const festiveConflict = doc => json(409, { error: "Someone else has changed these since this page read them.", conflict: true, ...festiveReply(doc) });
// And the skins' dates, the same way (see skinScheduleBase in write).
const skinStampOf = doc => (doc && typeof doc.skinScheduleAt === "string") ? doc.skinScheduleAt : "";
const skinConflict = doc => json(409, {
    error: "Someone else has changed the skin dates since this page read them.",
    conflict: true,
    skinSchedule: scheduleOf(doc),
    skinScheduleAt: skinStampOf(doc)
});

/* THE SETTINGS, KEPT FOR A MOMENT (2 Oct 2026). The gate's poll asks with
   ?fresh=<time bucket> on purpose (js/welcome.js), so anybody can ask with a
   ?fresh of their own and miss the edge every time — on the endpoint every
   page asks. Each warm instance now answers from the document it read in
   the last SETTINGS_MEMO_MS, without touching the database. A few seconds
   on top of a ten-second poll bucket and a twenty-second edge copy changes
   nothing anybody can see; this instance's own save forgets it at once. */
const SETTINGS_MEMO_MS = 3000;
let settingsMemo = null;
/* WHEN THE DATABASE IS SLOW OR AWAY (26 Dec 2026, the opening rush), the same
   document stands in for SETTINGS_KEPT_MS, once a read has taken
   SETTINGS_SLOW_MS or failed: a page that got no answer took the site to be
   shut, and showed Maintenance. No older than the edge's own copy may be
   (GATE_CDN_CACHE: 20 seconds and 60 more), and a save here still forgets it. */
const SETTINGS_SLOW_MS = 2500, SETTINGS_KEPT_MS = 80000;
let settingsSaves = 0;

function settingsReply(event, doc, away, admin = false) {
    /* Through the edge, on the short gate policy — see GATE_CDN_CACHE in
       _cache.js for why this one is twenty seconds and not sixty. This
       is the most-requested endpoint on the site by a wide margin (every
       page asks once, and before this every page asked three times), and
       it was the only hot public read with no cache header at all. */
    /* Keyed at the edge on `fresh` alone (2 Oct 2026): the gate's poll
       asks with ?fresh=<time bucket> (js/welcome.js) and each bucket is
       meant to be a copy of its own; any other parameter is not, and no
       longer makes one. See rooms.js. */
    const changesAt = admin ? null : spotlightsChangeAt(doc);
    const res = cachedJson(event, {
        landingState: (doc && doc.landingState) || DEFAULT_STATE,
        lobbyFurni: (doc && Array.isArray(doc.lobbyFurni)) ? doc.lobbyFurni : [],
        ffTips: ffTipsOf(doc),
        fallinFurniState: ffStateOf(doc),
        fallinFurniBeta: ffBetaOf(doc),
        puraPanicState: puraState(doc),
        ratRaceState: ratState(doc),
        hallwayState: hallwayState(doc),
        hallwayXmas: hallwayXmasOf(doc),
        oneMore: oneMoreOf(doc, admin),
        maintenanceNote: (doc && doc.maintenanceNote) || DEFAULT_MAINTENANCE_NOTE,
        /* To a visitor only while Maintenance is on, when the popup can show (1 Dec 2026, the bug scan: one written
           ahead was public the moment it was saved); to the Warren always, to fill its box. */
        maintenanceMessage: admin || (doc && doc.landingState === "maintenance") ? maintenanceMessageOf(doc) : "",
        // When an open archive page is moved to the landing page (30 Oct
        // 2026): see js/maintenance-warn.js. "" outside Maintenance.
        maintenanceKickAt: maintenanceKickAt(doc),
        theme: (doc && doc.theme) || DEFAULT_THEME,
        palette: (doc && doc.palette) || null,
        launchAt: (doc && doc.launchAt) || "",
        ffLaunchAt: (doc && doc.ffLaunchAt) || "",
        skin: skinOf(doc),
        skinSchedule: scheduleOf(doc),
        // When the dates were last saved: the Warren's card sends it back as skinScheduleBase.
        skinScheduleAt: skinStampOf(doc),
        halloweenGoo: gooOf(doc),
        xmasAdvent: adventOf(doc),
        // Which skins visitors may pick on the homepage's Style tab (20 Nov 2026).
        skinPicks: skinPicksOf(doc),
        // The homepage menu's order and hidden rows (30 Oct 2026; null is as written).
        menuLayout: menuLayoutOf(doc),
        // When it was last saved (31 Oct 2026): the Warren's card sends it back as menuLayoutBase.
        menuLayoutAt: menuStampOf(doc),
        // Recently added's pins and hidden (12 Dec 2026), and when last saved: whole to the Warren only.
        ...recentReply(doc, admin ? new Set() : away),
        ...festiveReply(doc),
        /* The landing page's custom spotlights (29 Nov 2026; _custom-spotlights.js): to a visitor only the ones showing now
           (30 Nov 2026, the bug scan), to the Warren every one, on or off (asked with its token, see allSpotlightsFor). */
        spotlights: admin ? publicSpotlights(doc) : showingSpotlights(doc),
        // When to ask again, within ten minutes of a slide starting or ending (26 Dec 2026; spotlightsChangeAt).
        ...(changesAt ? { changesAt } : {})
    }, admin ? { cache: false } : { cdn: GATE_CDN_CACHE });
    if (admin) {
        // Never kept by the edge or anyone else: it names spotlights visitors are not shown.
        delete res.headers["Netlify-CDN-Cache-Control"];
        res.headers = { ...res.headers, "Cache-Control": "private, no-store" };
        return res;
    }
    res.headers = { ...res.headers, "Netlify-Vary": "query=fresh" };
    return res;
}

/* Whether a GET is the Warren's, which is given every custom spotlight: an
   x-admin-token for a live account (any role, as every Warren read is). A
   lookup that fails is a visitor's answer, never an error. */
async function allSpotlightsFor(event) {
    const h = event.headers || {};
    if (!h["x-admin-token"] || !isAuthorized(event)) return false;
    try { return await hasAccount(event); } catch (e) { return false; }
}

// Aged from when it was asked for, and not kept if a save here came between.
async function readForMemo(open) {
    const at = Date.now(), saves = settingsSaves;
    const db = open || await getDb();
    const doc = await db.collection("settings").findOne({ _id: "site" });
    const read = { at, doc, away: await recentAway(db, doc) };
    if (saves === settingsSaves && !(settingsMemo && settingsMemo.at > at)) settingsMemo = read;
    return read;
}

exports.handler = async (event) => {
    const admin = event.httpMethod === "GET" ? await allSpotlightsFor(event) : false;
    if (event.httpMethod === "GET" && settingsMemo && Date.now() - settingsMemo.at < SETTINGS_MEMO_MS) {
        return settingsReply(event, settingsMemo.doc, settingsMemo.away, admin);
    }
    const held = event.httpMethod === "GET" && settingsMemo && Date.now() - settingsMemo.at < SETTINGS_KEPT_MS ? settingsMemo : null;
    if (held) {
        let timer;
        const slow = new Promise(resolve => { timer = setTimeout(() => resolve(held), SETTINGS_SLOW_MS); });
        const kept = await Promise.race([readForMemo().catch(e => { console.error("settings: read failed; the last copy stands in", e); return held; }), slow]);
        clearTimeout(timer);
        return settingsReply(event, kept.doc, kept.away, admin);
    }

    let db;
    try {
        db = await getDb();
    } catch (e) {
        console.error("settings: database connection failed", e);
        // 503, as every other endpoint answers an unreachable database: it
        // is an outage to retry, not a fault (30 Sept 2026).
        return json(503, { error: "Database connection failed" });
    }
    const settings = db.collection("settings");

    if (event.httpMethod === "GET") {
        let read;
        try {
            read = await readForMemo(db);
        } catch (e) {
            console.error("settings: read failed", e);
            return json(503, { error: "Settings couldn't be read just now." });
        }
        return settingsReply(event, read.doc, read.away, admin);
    }

    /* The write half inside one try, as the GET above already is. The save
       and its read-back had nothing around them, so a database that dropped
       mid-save answered with Lambda's errorType and stack trace; and canWrite
       now throws when the account lookup cannot be made (lookUpRole in
       _auth.js), which has to reach the admin page as a 503 it retries, not
       as the 401 that signs it out. */
    try {
        const res = await write(event, settings, db);
        /* A save on this instance is read back as saved — see
           SETTINGS_MEMO_MS. After the save, and only a save (30 Oct 2026):
           forgotten before it, any stranger's refused PUT emptied the memo
           (a free database read for the next ?fresh GET), and a GET
           answered during the save put the old document back for the memo's
           three seconds. */
        if (res && res.statusCode === 200) { settingsMemo = null; settingsSaves++; }
        return res;
    } catch (e) {
        console.error("settings: write failed", e);
        /* Only the tagged lookup failure is an outage to retry; anything
           else is a fault, and answering it as "unavailable" hid it. */
        if (isAuthUnavailable(e)) return AUTH_UNAVAILABLE;
        return json(500, { error: "The settings couldn't be saved." });
    }
};

async function write(event, settings, db) {
    if (!isAuthorized(event)) return UNAUTHORIZED;
    // canWrite, not isAuthorized: a viewer is a real logged-in account and
    // passes isAuthorized quite correctly — it just isn't allowed to change
    // anything. See _auth.js. refuseWrite words the refusal, and answers a
    // deleted account's token with the 401 it has earned.
    if (!(await canWrite(event))) return await refuseWrite(event);

    if (event.httpMethod === "PUT") {
        let body;
        try {
            body = JSON.parse(event.body || "{}");
        } catch (e) {
            return json(400, { error: "Invalid request body" });
        }
        // "null" parses too, and body.landingState then threw a 500.
        if (!body || typeof body !== "object") return json(400, { error: "Invalid request body" });
        /* A CUSTOM SPOTLIGHT saved or deleted (29 Nov 2026; the Warren's
           Controls, see _custom-spotlights.js): its own request, nothing
           else in it, answered with the whole list as now stored and the
           one item. Its own write too (over the list it read), never a
           part of the $set below. */
        /* RECENTLY ADDED saved (12 Dec 2026): on its own, over the copy it
           was read with when it sends recentAddedBase, as the menu is. */
        if (Object.prototype.hasOwnProperty.call(body, "recentAdded")) {
            if (Object.keys(body).some(k => k !== "recentAdded" && k !== "recentAddedBase")) {
                return json(400, { error: "Send a Recently added change on its own." });
            }
            const cleaned = cleanRecentAdded(body.recentAdded);
            if (typeof cleaned === "string") return json(400, { error: cleaned });
            const base = body.recentAddedBase;
            if (base !== undefined && (typeof base !== "string" || base.length > 40)) {
                return json(400, { error: "recentAddedBase must be the recentAddedAt it was read with" });
            }
            const set = { recentAdded: cleaned, recentAddedAt: new Date().toISOString() };
            const was = base === undefined ? null : await settings.findOne({ _id: "site" }, { projection: { recentAdded: 1, recentAddedAt: 1 } });
            if (base !== undefined && recentStampOf(was) !== base) return recentConflict(was);
            if (was) {
                // Only over the copy it was checked against; null matches one never saved.
                const done = await settings.updateOne({ _id: "site", recentAddedAt: base || null }, { $set: set });
                if (done && done.matchedCount === 0) {
                    return recentConflict(await settings.findOne({ _id: "site" }, { projection: { recentAdded: 1, recentAddedAt: 1 } }));
                }
            } else {
                await settings.updateOne({ _id: "site" }, { $set: set }, { upsert: true });
            }
            return json(200, { recentAdded: set.recentAdded, recentAddedAt: set.recentAddedAt });
        }
        /* THE CHRISTMAS POP-UPS AND THE YEAR IN REVIEW saved (19 Dec 2026): the same way, on its own and over the copy it was read with. */
        if (Object.prototype.hasOwnProperty.call(body, "festive")) {
            if (Object.keys(body).some(k => k !== "festive" && k !== "festiveBase")) return json(400, { error: "Send these on their own." });
            const cleaned = Festive.clean(body.festive);
            if (typeof cleaned === "string") return json(400, { error: cleaned });
            const base = body.festiveBase;
            if (typeof base !== "string" || base.length > 40) return json(400, { error: "festiveBase must be the festiveAt it was read with" });
            const set = { festive: Festive.changes(cleaned), festiveAt: new Date().toISOString() };
            const was = await settings.findOne({ _id: "site" }, { projection: { festive: 1, festiveAt: 1 } });
            if (festiveStampOf(was) !== base) return festiveConflict(was);
            if (was) {
                // Only over the copy it was checked against; null matches one never saved.
                const done = await settings.updateOne({ _id: "site", festiveAt: base || null }, { $set: set });
                if (done && done.matchedCount === 0) return festiveConflict(await settings.findOne({ _id: "site" }, { projection: { festive: 1, festiveAt: 1 } }));
            } else {
                await settings.updateOne({ _id: "site" }, { $set: set }, { upsert: true });
            }
            return json(200, festiveReply(set));
        }
        const spotSave = Object.prototype.hasOwnProperty.call(body, "spotlightSave");
        const spotDelete = Object.prototype.hasOwnProperty.call(body, "spotlightDelete");
        if (spotSave || spotDelete) {
            if (Object.keys(body).length !== 1) return json(400, { error: "Send a spotlight change on its own." });
            const out = spotSave ? await saveSpotlight(settings, body.spotlightSave) : await deleteSpotlight(settings, body.spotlightDelete);
            if (out.error) return json(out.status || 400, { error: out.error, ...(out.current ? { current: out.current } : {}) });
            const doc = await settings.findOne({ _id: "site" });
            const list = publicSpotlights(doc);
            return json(200, { spotlights: list, spotlight: list.find(s => s.id === out.item.id) || publicSpotlights({ spotlights: [out.item] })[0] || null, deleted: spotDelete });
        }
        const update = {};
        if (body.landingState !== undefined) {
            if (!VALID_STATES.includes(body.landingState)) {
                return json(400, { error: "landingState must be one of: " + VALID_STATES.join(", ") });
            }
            update.landingState = body.landingState;
            /* THE MOMENT MAINTENANCE BEGAN (30 Oct 2026), stamped when the
               switch goes TO it, not when Maint. is pressed again, so the
               two-minute warning on open pages (js/maintenance-warn.js) is
               not started over by a second press. */
            /* Or when there is no stamp to keep (30 Oct 2026): a site already
               in Maintenance when this was deployed had none, and pressing
               Maint. again never gave it one, so the Warren showed no
               countdown and each tab counted its own two minutes. */
            if (body.landingState === "maintenance") {
                const was = await settings.findOne({ _id: "site" }, { projection: { landingState: 1, maintenanceAt: 1 } });
                if (!was || was.landingState !== "maintenance" || !Number.isFinite(Date.parse(was.maintenanceAt))) {
                    update.maintenanceAt = new Date().toISOString();
                }
            }
        }
        if (body.fallinFurniState !== undefined) {
            if (!VALID_FF_STATES.includes(body.fallinFurniState)) {
                return json(400, { error: "fallinFurniState must be one of: " + VALID_FF_STATES.join(", ") });
            }
            // Beta is Coming Soon with a flag (see BETA above); any other state clears it.
            update.fallinFurniState = body.fallinFurniState === "beta" ? "coming-soon" : body.fallinFurniState;
            update.fallinFurniBeta = body.fallinFurniState === "beta";
        }
        if (body.puraPanicState !== undefined) {
            if (!VALID_PURA_STATES.includes(body.puraPanicState)) {
                return json(400, { error: "puraPanicState must be one of: " + VALID_PURA_STATES.join(", ") });
            }
            update.puraPanicState = body.puraPanicState;
        }
        if (body.ratRaceState !== undefined) {
            if (!VALID_RAT_STATES.includes(body.ratRaceState)) {
                return json(400, { error: "ratRaceState must be one of: " + VALID_RAT_STATES.join(", ") });
            }
            update.ratRaceState = body.ratRaceState;
        }
        if (body.hallwayXmas !== undefined) {
            if (typeof body.hallwayXmas !== "boolean") return json(400, { error: "hallwayXmas must be true or false" });
            update.hallwayXmas = body.hallwayXmas;
        }
        // "One more thing..." (see oneMoreOf): its names, and its switch, which needs a name to announce.
        if (body.oneMoreHosts !== undefined || body.oneMoreColours !== undefined || body.oneMoreOn !== undefined) {
            const was = await settings.findOne({ _id: "site" }, { projection: { oneMoreOn: 1, oneMoreHosts: 1, oneMoreColours: 1, oneMoreAt: 1 } });
            if (body.oneMoreColours !== undefined && body.oneMoreHosts === undefined) return json(400, { error: "The colours are saved with their names." });
            if (body.oneMoreOn !== undefined && typeof body.oneMoreOn !== "boolean") return json(400, { error: "oneMoreOn must be true or false" });
            if (body.oneMoreHosts !== undefined) {
                if (!Array.isArray(body.oneMoreHosts) || body.oneMoreHosts.some(n => typeof n !== "string")) return json(400, { error: "oneMoreHosts must be a list of names" });
                const given = body.oneMoreColours;
                if (given !== undefined && (!Array.isArray(given) || given.length !== body.oneMoreHosts.length || !given.every(Festive.isColour))) return json(400, { error: "oneMoreColours must be a #rrggbb colour for each name" });
                const tidy = body.oneMoreHosts.map(n => n.replace(/[\u0000-\u001f\u007f<>]/g, "").trim()), names = [...new Set(tidy.filter(Boolean))];
                if (names.length > ONE_MORE_MAX) return json(400, { error: `At most ${ONE_MORE_MAX} names.` });
                const long = names.find(n => n.length > ONE_MORE_NAME);
                if (long) return json(400, { error: `"${long.slice(0, 40)}" is too long for a name.` });
                /* Saved over since this page read them (another tab, or another
                   admin): refused, with theirs (20 Dec 2026). A Warren from before
                   sends no base and is let through. */
                const base = body.oneMoreBase;
                if (base !== undefined) {
                    if (typeof base !== "string" || base.length > 40) return json(400, { error: "oneMoreBase must be the at it was read with" });
                    if ((was && typeof was.oneMoreAt === "string" ? was.oneMoreAt : "") !== base) {
                        return json(409, { error: "Someone else has changed the names since this page read them.", conflict: true, oneMore: oneMoreOf(was, true) });
                    }
                }
                update.oneMoreHosts = names;
                // Always a new stamp, even for two saves in the same millisecond, or the older tab's would still match.
                const prevAt = was && typeof was.oneMoreAt === "string" ? Date.parse(was.oneMoreAt) : NaN;
                update.oneMoreAt = new Date(Math.max(Date.now(), Number.isFinite(prevAt) ? prevAt + 1 : 0)).toISOString();
                // Sent without colours (a Warren open since before there were any): each name keeps the one it had.
                const had = oneMoreHosts(was), hues = oneMoreColours(was);
                update.oneMoreColours = names.map((n, i) => Festive.hostColour(given ? given[tidy.indexOf(n)] : hues[had.indexOf(n)], i));
            }
            if (body.oneMoreOn !== undefined) update.oneMoreOn = body.oneMoreOn;
            const next = { ...was, ...update };
            if (next.oneMoreOn === true && !oneMoreHosts(next).length) {
                return json(400, { error: body.oneMoreOn ? "Add the names first, then switch it on." : "Switch it off before clearing the names." });
            }
        }
        if (body.hallwayState !== undefined) {
            if (!VALID_HALLWAY_STATES.includes(body.hallwayState)) {
                return json(400, { error: "hallwayState must be one of: " + VALID_HALLWAY_STATES.join(", ") });
            }
            update.hallwayState = body.hallwayState;
        }
        /* The Maintenance popup's own words (30 Nov 2026, the owner's: a custom
           message that pops up in the middle of the page when the countdown
           starts; js/maintenance-warn.js). Plain text, newlines kept, up to
           MAINTENANCE_MESSAGE_MAX; empty means no popup, only the bar. Saved
           whatever the switch is on, so it can be written first. */
        if (body.maintenanceMessage !== undefined) {
            if (body.maintenanceMessage !== null && typeof body.maintenanceMessage !== "string") {
                return json(400, { error: "maintenanceMessage must be text" });
            }
            update.maintenanceMessage = String(body.maintenanceMessage || "").replace(/\r\n?/g, "\n").replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, "").trim();
            // Cut by character, not by UTF-16 unit, so an emoji at the end is not split in half (1 Dec 2026).
            update.maintenanceMessage = Array.from(update.maintenanceMessage).slice(0, MAINTENANCE_MESSAGE_MAX).join("");
        }
        if (body.maintenanceNote !== undefined) {
            if (!VALID_MAINTENANCE_NOTES.includes(body.maintenanceNote)) {
                return json(400, { error: "maintenanceNote must be one of: " + VALID_MAINTENANCE_NOTES.join(", ") });
            }
            update.maintenanceNote = body.maintenanceNote;
        }
        if (body.theme !== undefined) {
            if (!VALID_THEMES.includes(body.theme)) {
                return json(400, { error: "theme must be one of: " + VALID_THEMES.join(", ") });
            }
            update.theme = body.theme;
        }
        /* A CUSTOM PALETTE IS ITS OWN FIELD rather than another value of
           `theme`, and the separation is doing real work: a theme is a
           generated stylesheet that ships with the site and can be named in
           advance, while a palette is a row in a database that did not exist
           when this list was written. Overloading one field would mean either
           validating `theme` against the database on every save, or not
           validating it at all. They also stack — a palette is painted over
           whichever theme is on, so "purple, but with my own amber" needs
           both to be sayable at once. Empty string clears it. */
        if (body.palette !== undefined) {
            const p = String(body.palette || "").trim().toLowerCase();
            if (p && !/^[a-z0-9-]{1,40}$/.test(p)) {
                return json(400, { error: "That is not a palette name." });
            }
            /* And one that exists (28 Sept 2026). The Controls panel now
               puts palettes live from a list it read when it was opened, so
               a palette deleted in another tab since then is an ordinary
               click away — and setting it would point every visitor's page
               at a 404. One indexed read, on an admin write. */
            if (p && db && !(await db.collection("palettes").findOne({ id: p }, { projection: { _id: 1 } }))) {
                return json(404, { error: "That palette has been deleted. Pick another." });
            }
            update.palette = p || null;
        }
        if (body.launchAt !== undefined) {
            const when = cleanLaunchAt(body.launchAt);
            if (when === null) {
                return json(400, { error: "launchAt must be a date, or empty to clear it" });
            }
            update.launchAt = when;
        }
        /* FALLIN' FURNI'S OWN LAUNCH, separate from the site's because the
           game opens later than the site does. It does not open the game —
           fallinFurniState still does that, by hand — it only says when the
           game's leaderboards start counting and when Launch Week begins
           (see readGate in ff-scores.js). Same shape and same rules as
           launchAt: an ISO instant, or "" for "no date yet". */
        if (body.ffLaunchAt !== undefined) {
            const when = cleanLaunchAt(body.ffLaunchAt);
            if (when === null) {
                return json(400, { error: "ffLaunchAt must be a date, or empty to clear it" });
            }
            update.ffLaunchAt = when;
        }
        if (body.skin !== undefined) {
            if (!SKIN_MODES.includes(body.skin)) {
                return json(400, { error: "skin must be one of: " + SKIN_MODES.join(", ") });
            }
            update.skin = body.skin;
        }
        /* THE DATES SAVED OVER AN OLDER COPY: this list holds the 1 December
           switch-on, and the card sends all of it, so a Warren left open could
           put back dates somebody had since changed. Stamped and refused as
           the menu is below; a PUT without a base saves as before. */
        let skinBase;
        if (body.skinSchedule !== undefined) {
            const cleaned = cleanSkinSchedule(body.skinSchedule);
            if (typeof cleaned === "string") return json(400, { error: cleaned });
            if (body.skinScheduleBase !== undefined) {
                if (typeof body.skinScheduleBase !== "string" || body.skinScheduleBase.length > 40) {
                    return json(400, { error: "skinScheduleBase must be the skinScheduleAt the dates were read with" });
                }
                const was = await settings.findOne({ _id: "site" }, { projection: { skinSchedule: 1, skinScheduleAt: 1 } });
                if (skinStampOf(was) !== body.skinScheduleBase) return skinConflict(was);
                skinBase = { exists: !!was, at: body.skinScheduleBase };
            }
            update.skinSchedule = cleaned;
            update.skinScheduleAt = new Date().toISOString();
        }
        if (body.halloweenGoo !== undefined) {
            if (typeof body.halloweenGoo !== "boolean") return json(400, { error: "halloweenGoo must be true or false" });
            update.halloweenGoo = body.halloweenGoo;
        }
        if (body.xmasAdvent !== undefined) {
            if (typeof body.xmasAdvent !== "boolean") return json(400, { error: "xmasAdvent must be true or false" });
            update.xmasAdvent = body.xmasAdvent;
        }
        if (body.skinPicks !== undefined) {
            const picks = cleanSkinPicks(body.skinPicks);
            if (!picks) return json(400, { error: "skinPicks must be { <skin>: { users?: true|false, anyDate?: true|false } }" });
            Object.assign(update, picks);
        }
        /* THE MENU SAVED OVER AN OLDER COPY (31 Oct 2026, the bug scan): the
           Warren's card sends the whole layout, so two admins, or two tabs,
           undid each other without a word. Each save is stamped
           menuLayoutAt; the card sends the stamp it read as menuLayoutBase,
           and a stamp that has moved on since is answered 409 with the
           layout now stored, for the card to offer. A PUT without a base
           (any other caller) saves as before. The stamp is a string or
           nothing: it goes into the update's filter below. */
        let menuBase;
        if (body.menuLayout !== undefined) {
            const cleaned = cleanMenuLayout(body.menuLayout);
            if (typeof cleaned === "string") return json(400, { error: cleaned });
            if (body.menuLayoutBase !== undefined) {
                if (typeof body.menuLayoutBase !== "string" || body.menuLayoutBase.length > 40) {
                    return json(400, { error: "menuLayoutBase must be the menuLayoutAt the layout was read with" });
                }
                const was = await settings.findOne({ _id: "site" }, { projection: { menuLayout: 1, menuLayoutAt: 1 } });
                if (menuStampOf(was) !== body.menuLayoutBase) return menuConflict(was);
                menuBase = { exists: !!was, at: body.menuLayoutBase };
            }
            update.menuLayout = cleaned;
            update.menuLayoutAt = new Date().toISOString();
        }
        if (body.lobbyFurni !== undefined) {
            if (!Array.isArray(body.lobbyFurni)) {
                return json(400, { error: "lobbyFurni must be an array of furni class names" });
            }
            // De-duplicated, because the title screen draws one of each and a
            // name listed twice would only bias which one turns up.
            const seen = [];
            for (const raw of body.lobbyFurni) {
                const name = String(raw || "").trim();
                if (!CLASS_NAME.test(name)) {
                    return json(400, { error: `Not a furni class name: ${name.slice(0, 40)}` });
                }
                if (!seen.includes(name)) seen.push(name);
            }
            if (seen.length > MAX_LOBBY_FURNI) {
                return json(400, { error: `At most ${MAX_LOBBY_FURNI} furni on the title screen` });
            }
            update.lobbyFurni = seen;
        }
        if (body.ffTips !== undefined) {
            const cleaned = cleanFfTips(body.ffTips);
            if (typeof cleaned === "string") return json(400, { error: cleaned });
            update.ffTips = cleaned;
        }
        if (Object.keys(update).length === 0) {
            return json(400, { error: "Nothing to update" });
        }
        if ((menuBase && menuBase.exists) || (skinBase && skinBase.exists)) {
            /* Only over the copy it was checked against: a save landing
               between that read and this write is a conflict too. No upsert
               here, since the document is there (an upsert that missed
               would try to make a second "site"). null matches a document
               saved before the stamp was kept. */
            const only = { _id: "site" };
            if (menuBase && menuBase.exists) only.menuLayoutAt = menuBase.at || null;
            if (skinBase && skinBase.exists) only.skinScheduleAt = skinBase.at || null;
            const done = await settings.updateOne(only, { $set: update });
            if (done && done.matchedCount === 0) {
                const now = await settings.findOne({ _id: "site" }, { projection: { menuLayout: 1, menuLayoutAt: 1, skinSchedule: 1, skinScheduleAt: 1 } });
                return skinBase && skinBase.exists ? skinConflict(now) : menuConflict(now);
            }
        } else {
            await settings.updateOne(
                { _id: "site" },
                { $set: update },
                { upsert: true }
            );
        }
        const doc = await settings.findOne({ _id: "site" });
        return json(200, {
            landingState: (doc && doc.landingState) || DEFAULT_STATE,
            lobbyFurni: (doc && Array.isArray(doc.lobbyFurni)) ? doc.lobbyFurni : [],
            ffTips: ffTipsOf(doc),
            fallinFurniState: ffStateOf(doc),
            fallinFurniBeta: ffBetaOf(doc),
            puraPanicState: puraState(doc),
            ratRaceState: ratState(doc),
        hallwayState: hallwayState(doc),
        hallwayXmas: hallwayXmasOf(doc),
        oneMore: oneMoreOf(doc, true),
            maintenanceNote: (doc && doc.maintenanceNote) || DEFAULT_MAINTENANCE_NOTE,
            // Whatever the switch is on, to the Warren that wrote it.
            maintenanceMessage: maintenanceMessageOf(doc),
            maintenanceKickAt: maintenanceKickAt(doc),
            theme: (doc && doc.theme) || DEFAULT_THEME,
            // Answered alongside the theme, now that the Controls panel
            // sets them together and lights one of the two from the reply.
            palette: (doc && doc.palette) || null,
            // The two launch dates too (30 Sept 2026), so the answer to a
            // save is the whole document as the GET would give it rather
            // than all of it but the two fields the date pickers write.
            launchAt: (doc && doc.launchAt) || "",
            ffLaunchAt: (doc && doc.ffLaunchAt) || "",
            // The skin and its dates (25 Oct 2026), for the Warren's skins card.
            skin: skinOf(doc),
            skinSchedule: scheduleOf(doc),
            skinScheduleAt: skinStampOf(doc),
            halloweenGoo: gooOf(doc),
            xmasAdvent: adventOf(doc),
            skinPicks: skinPicksOf(doc),
            menuLayout: menuLayoutOf(doc),
            menuLayoutAt: menuStampOf(doc),
            recentAdded: recentOf(doc),
            recentAddedAt: recentStampOf(doc),
            ...festiveReply(doc),
            spotlights: publicSpotlights(doc)
        });
    }

    return json(405, { error: "Method not allowed" });
}

/* Failures reported to /warren's Errors tab (28 Sept 2026): see
   withErrorReporting in _errors.js. Last, so it wraps the handler as finally
   defined above; what the handler answers is unchanged. */
exports.handler = require("./_errors").withErrorReporting("settings", exports.handler);
