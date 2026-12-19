/* THE CHRISTMAS POP-UPS AND THE YEAR IN REVIEW: their words, dates and options
   (19 Dec 2026, the owner's: "Build full controls for christmas and year review
   messages into the warren").

   What is written here is what the site says until something is changed in the
   Warren (Controls > Christmas and Year in Review, js/admin-festive.js). Only
   the changes are stored (the site setting `festive`), so one put back as it
   was is simply not kept, and an edit here reaches everything left alone.

   Read by js/xmas-popup.js (the pop-ups and the show), js/admin-festive.js,
   and netlify/functions/settings.js, which checks a save with clean() and
   stores changes(). One file for all three, as js/featured-days.js is. */
(function (root, make) {
    if (typeof module === "object" && module.exports) module.exports = make();
    else root.Festive = make();
})(typeof self !== "undefined" ? self : this, function () {
    "use strict";

    const REST = "Here's to good company and a great festive season. Whether you're celebrating with family, catching up with friends, or logging in to spend it with us online, we hope it's a wonderful one. Wishing you a cozy Christmas and a brilliant New Year from all of us at MazeRats.net.";
    const christmas = (from, to, head, text) => ({ on: true, from, to, title: "Happy Holidays", head, text, sign: "The Maze Rats Team", button: "Pass the mince pies", does: "review", picture: "" });
    const DEFAULTS = {
        on: true,              // the Christmas messages open by themselves
        pages: "both",         // both, home (the archive) or landing
        again: "once",         // once a message, daily, or always (every page load)
        round: 1,              // turned up by "Show again to everyone": seen before this one doesn't count
        wait: 1,               // seconds before one opens
        lights: true,          // the festoon lights over the picture
        messages: {
            soon: christmas("12-21", "12-23", "Christmas is nearly here!", "The fire's lit, the stockings are up and the mince pies are just out of the oven. Pull up a cushion and stay a while. Happy holidays from all of us at Mazerats.net."),
            eve: christmas("12-24", "12-24", "It's Christmas Eve!", "The fire's lit, the stockings are up, and we've left a bit of cheese out for Santa (just in case he gets lost in the hallway). " + REST),
            day: christmas("12-25", "12-25", "Merry Christmas!", "The wrapping paper's everywhere, the fire's roaring, and Santa definitely found the cheese (there's not a crumb left in the hallway). " + REST),
            box: christmas("12-26", "12-26", "Happy Boxing Day!", "The fire's still glowing, the leftovers are calling, and we're pretty sure Santa left a few crumbs in the hallway. " + REST),
            // The Year in Review's own: always at /review2026, and by itself on its dates only once switched on.
            review: { on: false, from: "12-27", to: "12-31", title: "Year in Review", head: "Our 2026 in lights", text: "Turn your sound up, dim the lights and get comfy. Here's our year of mazes and events, written across the night sky.", sign: "The Maze Rats Team", button: "Start the show", does: "review", picture: "" }
        },
        show: {
            volume: 50,        // where the music starts, 5 to 100
            booms: true,       // the fireworks' own sounds
            beams: true,       // the searchlights
            voices: true,      // the clips said over Liminal Labyrinth and Quackface
            counts: true,      // "16 Events and 5 New Mazes" near the end
            opening: "Our Year in Review", openingLine: "Grab a mince pie and get comfy",
            farewell: "Happy Holidays", farewellLine: "from the Maze Rats Team",
            hide: []           // parts left out, of PARTS
        }
    };
    const KINDS = Object.keys(DEFAULTS.messages), XMAS = KINDS.filter((k) => k !== "review");
    const PAGES = ["both", "home", "landing"], AGAIN = ["once", "daily", "always"], DOES = ["review", "fireworks", "close"];
    /* The show's parts, in order, as the Warren lists them. js/xmas-popup.js
       (REVIEW) has the scenes; tools/test-festive.js checks the two agree. */
    /* The colour each new EC host's name is written in after the show ("One more
       thing..."), picked in the Warren; until it is, the one of its place. */
    const HOST_COLOURS = ["#ffcc5c", "#6bff94", "#ff80c7", "#9ed1ff"];
    const isColour = (c) => typeof c === "string" && /^#[0-9a-f]{6}$/i.test(c);
    const hostColour = (c, i) => (isColour(c) ? c.toLowerCase() : HOST_COLOURS[i % HOST_COLOURS.length]);
    const PARTS = [
        ["event lost-in-creation", "January", "Lost in Creation"], ["event testing-facility-a", "February and March", "Testing Facility A and B"],
        ["maze snake-maze", "March", "Snake Maze"], ["maze a-functional-maze", "March", "A Functional Maze"],
        ["event the-little-maze-100", "May", "The Little Maze 100"], ["event sands-serpents", "June", "Sands & Serpents"],
        ["maze laberinto-cooperativo", "July", "Laberinto Cooperativo"], ["event liminal-labyrinth-an-audio-experience", "August", "Liminal Labyrinth"],
        ["event the-lost-index", "August", "The Lost Index"], ["event the-lost-relic", "August", "The Lost Relic"],
        ["event testing-facility-sep-a", "August", "Testing Facility (September)"], ["event mazerats-net-launch", "October", "Mazerats.net launch"],
        ["maze vermins-vault", "October", "Vermin's Vault"], ["event the-secrets-of-glukko", "Halloween", "The Secrets of Glukko"],
        ["event quackface-escape-the-mask", "Halloween", "Quackface"], ["maze theme-maze", "December", "Theme Maze"],
        ["maze spheal-mansion-maze", "December", "Spheal Mansion Maze"], ["event the-rise-of-frostmere", "December", "The Rise of Frostmere"]
    ].map(([id, when, name]) => ({ id, when, name }));
    const FEWEST = 6;          // parts the show needs: its music is a set length, shared between them
    const MOST = { title: 40, head: 60, text: 900, sign: 40, button: 32, opening: 32, openingLine: 40, farewell: 24, farewellLine: 32 };
    const BLANK = ["sign", "openingLine", "farewellLine"];      // the ones that may be left empty
    const CALLED = { title: "window title", head: "headline", text: "message", sign: "sign-off", button: "button", opening: "opening title", openingLine: "line under the opening title", farewell: "last words", farewellLine: "line under the last words" };
    const DAYS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

    const copy = (x) => JSON.parse(JSON.stringify(x));
    const isObject = (x) => !!x && typeof x === "object" && !Array.isArray(x);
    const isDay = (s) => { const m = /^(\d\d)-(\d\d)$/.exec(typeof s === "string" ? s : ""); return !!m && +m[1] >= 1 && +m[1] <= 12 && +m[2] >= 1 && +m[2] <= DAYS[m[1] - 1]; };
    // An uploaded picture, or one of the site's own.
    const isPicture = (s) => /^\/\.netlify\/functions\/image\?key=[\w.%\/-]{1,300}$/.test(s) && !s.includes("..") || /^\/assets\/img\/[\w\/-]+\.(png|webp|jpe?g|gif)(\?v=\w+)?$/i.test(s);
    const tidy = (s, lines) => String(s).replace(/\r\n?/g, "\n").replace(lines ? /[\u0000-\u0009\u000b-\u001f\u007f]/g : /[\u0000-\u001f\u007f]/g, " ").trim();

    /* Checks one value against what it may be. An Error says what is wrong
       with it, in words for the Warren. */
    function check(key, v, was) {
        const bad = (why) => new Error(why);
        if (MOST[key]) {
            if (typeof v !== "string") return bad(`The ${CALLED[key]} must be text.`);
            const s = tidy(v, key === "text");
            if (!s && !BLANK.includes(key)) return bad(`The ${CALLED[key]} can't be empty.`);
            return Array.from(s).length > MOST[key] ? bad(`The ${CALLED[key]} is too long: ${MOST[key]} characters at most.`) : s;
        }
        if (typeof was === "boolean") return typeof v === "boolean" ? v : bad(`${key} must be on or off.`);
        if (key === "from" || key === "to") return isDay(v) ? v : bad("Dates must be a real day and month.");
        if (key === "picture") return v === "" || (typeof v === "string" && isPicture(v)) ? v : bad("The picture has to be uploaded here.");
        const list = { pages: PAGES, again: AGAIN, does: DOES }[key];
        if (list) return list.includes(v) ? v : bad(`${key} must be one of: ${list.join(", ")}`);
        const span = { round: [1, 9999], wait: [0, 60], volume: [5, 100] }[key];
        if (span) return Number.isInteger(v) && v >= span[0] && v <= span[1] ? v : bad(`${key} must be a whole number from ${span[0]} to ${span[1]}.`);
        if (key === "hide") {
            if (!Array.isArray(v)) return bad("hide must be a list.");
            const out = PARTS.map((p) => p.id).filter((id) => v.includes(id));
            return PARTS.length - out.length < FEWEST ? bad(`The show needs at least ${FEWEST} of its parts.`) : out;
        }
        return bad("Not a setting: " + key);
    }
    function walk(value, base, onBad) {
        const out = {}, from = isObject(value) ? value : {};
        for (const key of Object.keys(base)) {
            if (from[key] === undefined) { out[key] = copy(base[key]); continue; }
            if (isObject(base[key])) { out[key] = walk(from[key], base[key], onBad); continue; }
            const v = check(key, from[key], base[key]);
            if (v instanceof Error) { onBad(v); out[key] = copy(base[key]); } else out[key] = v;
        }
        return out;
    }
    // What is stored, laid over what is written here: always whole, and anything unusable in it left out.
    const merge = (stored) => walk(stored, DEFAULTS, () => {});
    // A save, checked: the whole of it, or a string saying what is wrong.
    function clean(value) {
        if (!isObject(value)) return "The festive settings must be an object.";
        let wrong = "";
        const out = walk(value, DEFAULTS, (e) => { wrong = wrong || e.message; });
        return wrong || out;
    }
    // Only what differs from what is written here, or null.
    function changes(whole, base) {
        const from = base || DEFAULTS, out = {};
        for (const key of Object.keys(from)) {
            if (isObject(from[key])) { const c = changes(whole[key], from[key]); if (c) out[key] = c; }
            else if (JSON.stringify(whole[key]) !== JSON.stringify(from[key])) out[key] = copy(whole[key]);
        }
        return Object.keys(out).length ? out : null;
    }

    // ---------- when ----------
    const two = (n) => String(n).padStart(2, "0");
    const dayOf = (d) => two(d.getMonth() + 1) + "-" + two(d.getDate());
    // A run of days may go over the new year (27 December to 5 January).
    const covers = (from, to, day) => (from <= to ? day >= from && day <= to : day >= from || day <= to);
    const length = (m) => { const n = (s) => DAYS.slice(0, s.slice(0, 2) - 1).reduce((a, b) => a + b, 0) + +s.slice(3); return (n(m.to) - n(m.from) + 366) % 366; };
    const isOn = (F, kind) => F.messages[kind].on && (kind === "review" || F.on);
    // Which message a day gets, or null. Where two cover it, the one with the fewest days, as the more particular.
    function which(F, d) {
        const day = dayOf(d);
        return KINDS.filter((k) => isOn(F, k) && covers(F.messages[k].from, F.messages[k].to, day)).sort((a, b) => length(F.messages[a]) - length(F.messages[b]))[0] || null;
    }
    // The days anything opens by itself, for js/skin-wear.js to know whether to fetch the pop-up at all.
    const days = (F) => KINDS.filter((k) => isOn(F, k)).map((k) => [F.messages[k].from, F.messages[k].to]);
    // What a browser remembers having seen: this message, this year's run of it, this round (and this day, if it is daily).
    function stamp(F, kind, d) {
        const m = F.messages[kind], day = dayOf(d), year = d.getFullYear() - (m.from > m.to && day <= m.to ? 1 : 0);
        return [year, F.round, F.again === "daily" ? day : ""].join("/");
    }

    return { DEFAULTS, KINDS, XMAS, PARTS, FEWEST, MOST, merge, clean, changes, which, days, stamp, isOn, covers, dayOf, isDay, HOST_COLOURS, isColour, hostColour };
});
