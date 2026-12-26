/* THE CHRISTMAS POP-UP (18 Dec 2026, the owner's: "Create a nice pop-up to
   be triggered for anyone visiting the website on Christmas eve and
   Christmas Day", option A of the mock-ups with A2's words, the owner's own
   picture, the festoon lights laid over it "so they can have their
   animation", and "When the user clicks 'Pass the mince pies' the window can
   close and lots of fireworks fill the window"; then "Fireworks both days",
   and the show made into the year in review, below).

   Loaded by js/skin-wear.js only on the days a message is on, so it costs
   nothing the rest of the year. THE WORDS, DATES AND OPTIONS are in
   js/festive.js, and the Warren's Controls change them (19 Dec 2026). Each
   message once in each browser unless set otherwise, by the visitor's own
   calendar; on the homepage and the landing page only, and never over
   anything else that is open (a window, a game, the Hallway): it waits for
   that to be shut.

   THE PICTURE is assets/img/xmas-popup.png, 1290x744, shown at 430x248: to
   change it, save over that file. Its top 30px or so sit under the lights.

   The lights are the Christmas skin's own (SiteSkins.xmas.art.festoon), so
   js/skin-xmas.js is fetched for them when another look is being worn;
   without it the window simply has none.

   An admin's "Pretend it's" one of those days shows it on every load and
   remembers nothing. XmasPopup.open("day"), ("eve") or ("soon") opens it any
   time, and XmasPopup.review() plays the show.

   THE YEAR IN REVIEW HAS A WINDOW OF ITS OWN (20 Dec 2026, the owner's: "the
   christmas pop up should never start the year in review show, instead the
   year in review pop up comes up separately after the christmas pop up").
   Where a day has both, the Christmas one is first and the other opens once
   that is closed and its fireworks are over (Festive.queue, look()). Each is
   remembered apart, so neither stands in the other's way.

   THE SHOW ALSO HAS A MENU ROW AND AN ADDRESS, /review2026 (js/home.js,
   openYearReview). The row is Shown, Admins only or Hidden in the Warren's
   menu card, with no dates on it. The address always works, so it can be
   shared first: it opens the window with the Start button, as a browser plays
   no sound until something is pressed. */
(function () {
    "use strict";
    if (window.XmasPopup) return;

    const SEEN_KEY = "mazerats_xmas_popup";         // { day: "2026/1/" }: each message as last shown (stamp in js/festive.js)
    const DRAFT_KEY = "mazerats_festive_draft";     // the Warren's unsaved words, for its Preview buttons (js/admin-festive.js)
    const PICTURE = "/assets/img/xmas-popup.png?v=1", REVIEW_PICTURE = "/assets/img/review-popup.webp?v=1";
    const picOf = (kind) => conf.messages[kind].picture || (kind === "review" ? REVIEW_PICTURE : PICTURE);
    const Festive = window.Festive;
    let conf = Festive.merge(null);
    /* The Warren's Preview: this page shows its draft, opens the message asked
       for and remembers nothing. js/skin-wear.js took the asking out of the
       address; without a draft in this browser there is nothing to show. */
    let drafting = "";
    try {
        const asked = window.__festivePreview, d = asked && JSON.parse(localStorage.getItem(DRAFT_KEY) || "null");
        if (d && Festive.KINDS.includes(asked) && Date.now() - d.at < 864e5) { drafting = asked; conf = Festive.merge(d.festive); }
    } catch (e) { /* none */ }
    const take = (s) => { if (s && !s.fromCache && !drafting) conf = Festive.merge(s.festive); };
    let askedAt = Date.now() - performance.now();      // as old as the page: these came with it (22 Dec 2026, the bug scan)
    const ready = typeof Api !== "undefined" && Api.getSiteSettings ? Promise.race([Api.getSiteSettings().then(take, () => {}), new Promise((ok) => setTimeout(ok, 6000))]) : Promise.resolve();
    const reduceMq = matchMedia("(prefers-reduced-motion: reduce)");
    /* "Play the light show anyway" (20 Dec 2026, the owner's yes to idea 34):
       a visitor whose computer asks for less motion (every Windows PC with
       animation effects off) can have the light show all the same, and it is
       remembered. Only the Year in Review's show: the rest of the site still does as asked. */
    const ANYWAY = "xp-motion-anyway";
    const anyway = () => { try { return localStorage.getItem(ANYWAY) === "1"; } catch (e) { return false; } };
    const setAnyway = (on) => { try { if (on) localStorage.setItem(ANYWAY, "1"); else localStorage.removeItem(ANYWAY); } catch (e) { /* this visit only, then */ } };
    const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

    // ---------- when ----------
    const today = () => (window.SkinWear && SkinWear.today ? SkinWear.today() : new Date());
    const previewing = () => !!(window.SkinWear && SkinWear.source && SkinWear.source() === "preview");
    const stamp = (kind, d) => kind + " " + Festive.stamp(conf, kind, d);
    const shownHere = new Set();                    // for a browser that keeps nothing, and for a preview
    const record = () => { try { const r = JSON.parse(localStorage.getItem(SEEN_KEY)); return r && typeof r === "object" ? r : {}; } catch (e) { return {}; } };
    const seen = (kind, d) => {
        if (shownHere.has(stamp(kind, d))) return true;
        if (previewing() || Festive.againOf(conf, kind) === "always") return false;
        return record()[kind] === Festive.stamp(conf, kind, d);
    };
    // The first of the day's that this browser has not had.
    const next = (d) => Festive.queue(conf, d).find((k) => !seen(k, d)) || null;
    const remember = (kind, d) => {
        if (drafting) return;
        shownHere.add(stamp(kind, d));
        if (!previewing()) try { localStorage.setItem(SEEN_KEY, JSON.stringify(Object.assign(record(), { [kind]: Festive.stamp(conf, kind, d) }))); } catch (e) { /* private mode: once a page */ }
    };
    const OURS = /^\/(home\/?|home\.html|index\.html)?$/;
    const onPage = () => conf.pages === "both" || (conf.pages === "home") === /^\/home/.test(location.pathname);
    const isUp = (n) => !n.hidden && n.getClientRects().length > 0 && getComputedStyle(n).visibility !== "hidden";
    // Nothing else open, and the page itself up.
    function clear() {
        const root = document.documentElement, loader = document.getElementById("site-loader");
        return document.visibilityState === "visible" && OURS.test(location.pathname)
            && !root.classList.contains("hallway-open") && !root.classList.contains("ff-embed") && !root.dataset.gameFront
            && !document.body.classList.contains("modal-open") && !(loader && isUp(loader))
            && ![...document.querySelectorAll('.modal-overlay.open, [role="dialog"], dialog[open]')].some(isUp);
    }

    // ---------- the window ----------
    let ui = null;

    // The lights over the picture, breathing at the skin's own twelve a second.
    let artAsked = null;
    function festoonArt() {
        const got = () => (window.SiteSkins && SiteSkins.xmas && SiteSkins.xmas.art && SiteSkins.xmas.art.festoon) || null;
        if (got()) return Promise.resolve(got());
        if (!artAsked) artAsked = new Promise((ok) => {
            const s = document.createElement("script");
            s.src = "/js/skin-xmas.js?v=2";
            s.onload = () => ok(got()); s.onerror = () => ok(null);
            document.head.appendChild(s);
        });
        return artAsked;
    }
    function hangLights() {
        const mine = ui;
        festoonArt().then((festoon) => {
            if (!festoon || !mine || ui !== mine) return;
            let width = 0, paint = null;
            const hang = () => {
                const w = mine.scene.clientWidth;
                if (!w || w === width) return;
                width = w;
                mine.scene.querySelectorAll(".xp-lights").forEach((c) => c.remove());
                const F = festoon(w, 1225);
                const canvas = (h, top) => {
                    const c = el("canvas", "xp-lights"); c.width = w; c.height = h;
                    c.style.cssText = "top:" + top + "px;width:" + w + "px;height:" + h + "px";
                    mine.scene.appendChild(c); return c.getContext("2d");
                };
                const glow = canvas(F.AH, -F.AT), bulbs = canvas(F.H, 0);
                paint = (t) => { F.ambient(glow, t); F.draw(bulbs, t); };
                paint(reduceMq.matches ? null : performance.now() / 1000);
            };
            hang();
            mine.clock = setInterval(() => {
                if (document.hidden) return;
                hang();
                if (paint && !reduceMq.matches) paint(performance.now() / 1000);
            }, 83);
        });
    }

    // What Escape does in the show while it is up: { el, press }, for the site's front-window rule (below).
    let showEscape = null;
    function onKey(e) {
        if (!ui) return;
        if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); shut(); return; }
        if (e.key !== "Tab") return;
        const [first, last] = [ui.close, ui.other || ui.go];
        if (e.shiftKey ? document.activeElement !== last : document.activeElement === last || !ui.win.contains(document.activeElement)) { e.preventDefault(); (e.shiftKey ? last : first).focus(); }
    }

    function open(kind) {
        if (ui) return;
        if (!conf.messages[kind]) kind = "day";
        clearTimeout(waiting); waiting = 0;
        const W = conf.messages[kind], shows = kind === "review";
        const overlay = el("div", "modal-overlay open xp-overlay"), win = el("div", "modal xp-window" + (shows ? " is-review" : ""));
        win.setAttribute("role", "dialog"); win.setAttribute("aria-modal", "true");
        win.setAttribute("aria-labelledby", "xp-title"); win.setAttribute("aria-describedby", "xp-words"); win.tabIndex = -1;
        const bar = el("div", "chrome-titlebar"), title = el("h2", null, W.title); title.id = "xp-title";
        const close = el("button", "chrome-close"); close.type = "button"; close.setAttribute("aria-label", "Close");
        const x = el("img"); x.src = "/assets/img/modal_topclose_x.png"; x.alt = ""; close.appendChild(x);
        bar.append(title, close);
        const frame = el("div", "chrome-frame xp-frame"), scene = el("div", "xp-scene"), pic = el("img", "xp-pic");
        pic.src = picOf(kind); pic.alt = ""; pic.width = 430; pic.height = 248; pic.draggable = false;
        scene.appendChild(pic);
        const words = el("div", "xp-words"); words.id = "xp-words";
        words.append(el("p", "xp-head", W.head), ...Festive.paragraphs(W.text).map((p) => el("p", "xp-text", p)));
        if (W.sign) words.append(el("p", "xp-sign", W.sign));
        const go = el("button", "view-switch-btn xp-go", W.button); go.type = "button";
        const foot = el("div", "xp-foot"); foot.appendChild(go);
        // Less motion asked for: the show comes on cards, or as lights if this says so.
        let other = null;
        if (shows && reduceMq.matches) {
            other = el("button", "xp-anyway", anyway() ? "Show it on cards instead" : "Play the light show anyway"); other.type = "button";
            other.addEventListener("click", () => { setAnyway(!anyway()); shut(true); celebrate(); });
            foot.appendChild(other);
        }
        frame.append(scene, words, foot);
        win.append(bar, frame); overlay.appendChild(win);

        const had = document.body.classList.contains("modal-open");
        ui = { kind, overlay, win, close, go, other, scene, had, clock: 0, back: document.activeElement };
        document.body.appendChild(overlay);
        document.body.classList.add("modal-open");
        close.addEventListener("click", () => shut());
        go.addEventListener("click", () => { shut(shows); if (shows) celebrate(); else if (W.does === "fireworks") fireworks(); });
        // A press that began outside the window and ended there, so dragging out of it does not shut it.
        let pressed = false;
        overlay.addEventListener("pointerdown", (e) => { pressed = e.target === overlay; });
        overlay.addEventListener("click", (e) => { if (pressed && e.target === overlay) shut(); });
        document.addEventListener("keydown", onKey, true);
        if (conf.lights) hangLights();
        // The year in review's pages and first pictures, so the button has them ready.
        if (shows) getReview().then((R) => { if (R) { fetchPics(R, 0, 3); fetchHeads(R); } });
        // And the countdown's sound, needed a second in when the opening lines are left empty (20 Dec 2026, the bug scan).
        if (shows && conf.show.countdown && typeof fetch === "function") fetch(SUSPENSE.src).catch(() => {});
        win.focus({ preventScroll: true });
    }

    // /review2026 is the homepage again once its show, or its window, is done with.
    const ADDRESS = /^\/review2026\/?$/;
    function leaveAddress() {
        if (!ADDRESS.test(location.pathname)) return;
        history.replaceState(null, "", "/home");
        if (window.PageMeta) window.PageMeta.restore("review2026");
    }

    function shut(showNext) {
        if (!ui) return;
        if (showNext !== true) leaveAddress();
        const u = ui; ui = null;
        clearInterval(u.clock);
        document.removeEventListener("keydown", onKey, true);
        if (!u.had) document.body.classList.remove("modal-open");
        u.overlay.classList.add("closing");
        setTimeout(() => u.overlay.remove(), reduceMq.matches ? 0 : 180);
        if (u.back && u.back.isConnected && u.back !== document.body) u.back.focus({ preventScroll: true });
        // Whatever else the day has, after a moment, or once the fireworks this set off are over.
        if (showNext !== true) waiting = setTimeout(() => (drafting ? followDraft(u.kind) : look()), Math.max(1200, conf.wait * 1000));
    }

    // ---------- the year in review ----------
    /* 18 Dec 2026, the owner's: "See if you can make the firework show into a
       'year in review' covering major events and new mazes in 2026." Its
       own window's button (and its menu row) sets off this: sparks write the year, a rocket climbs to each
       card and bursts, and the card opens out of it, month by month, to a
       finale that writes the next year.

       The order, the grouping and the line under each are written here. The
       names, the pictures and whose they are come from the archive itself, so
       a record renamed or given a new picture is right here too; one that has
       gone is left out, and a scene left with none is skipped. The counts at
       the end are counted from the archive.

       as: a shorter or plainer name. pics: which of its pictures, if not the
       one on its card ("Some of the images used aren't great ... like for
       matthew's events use the room pictures"): "entrance", "finish" or "g2"
       for the third in its gallery, another record's as "maze its-id g2", or a
       file of the site's. Rooms on black suit the drones best. part: the piece
       of the picture to use, [x, y, width, height] from 0 to 1.
       title: one of the bigger ones, which has its name to itself in large
       letters before its picture: the lettering of its own banner, cut out to
       assets/img/review-<title>.png. over: a small line above that. bars: how
       long it is up, if not three. short: its name in lights, where the
       picture says the rest of it. lamps: the colours of the searchlights
       with it (LAMPS, below). sky: a sky of its own behind it (SKY_ART, below).
       beams: "narrow" for searchlights half as wide while it is up. line is said by the cards and not by the
       drones. not: ones the archive dates to the year that were not in it.

       No archive to read, and the button sets off plain fireworks. For next year's, write its scenes and change the year. */
    const REVIEW = {
        year: 2026,
        not: ["the-nuts-with-friends-maze", "the-great-holiday-duck-out"],
        scenes: [
            { when: "January", line: "Donnie Santini came back, and he needed our help.", cards: [["event", "lost-in-creation"]] },
            { when: "February and March", line: "Rounds of functional furni madness, all for a jade gift.", cards: [["event", "testing-facility-a", { as: "Testing Facility A and B", pics: ["g0", "event testing-facility-b g0"], bars: 5 }]] },
            { when: "March", line: "Two new mazes opened their doors.", cards: [["maze", "snake-maze", { pics: ["g1"], bars: 4 }], ["maze", "a-functional-maze", { pics: ["entrance"], bars: 4 }]] },
            { when: "May", line: "The Little Maze reopened, now with 100 rooms.", cards: [["event", "the-little-maze-100", { title: "little-maze-100", lamps: [2, 5, 2, 4], pics: ["maze the-little-maze g1"], part: [0.02, 0, 0.8, 0.84] }]] },
            { when: "June", line: "Deep within the Alhambra, the Emir demanded his tea.", cards: [["event", "sands-serpents", { pics: ["entrance"] }]] },
            { when: "July", line: "A new maze, and this one takes teamwork.", cards: [["maze", "laberinto-cooperativo", { pics: ["entrance"] }]] },
            { when: "August", line: "One for your ears, and one for your furni knowledge.", cards: [["event", "liminal-labyrinth-an-audio-experience", { title: "liminal-labyrinth", lamps: [3, 8, 9, 10, 11], beams: "narrow", over: "An Audio Experience", pics: ["maze liminal-labyrinth g33"], part: [0.02, 0, 0.8, 0.84] }], ["event", "the-lost-index", { pics: ["g12"], part: [0.065, 0, 0.755, 0.85] }]] },
            { when: "August", line: "Spidercides' 100th EC event, and a trip back to the Testing Facility.", cards: [["event", "the-lost-relic", { pics: ["finish"] }], ["event", "testing-facility-sep-a", { pics: ["g0"] }]] },
            { when: "October", line: "Mazerats.net opened, with a party and a vault full of vermin.", cards: [["event", "mazerats-net-launch", { beside: ["MAZE RATS", "LAUNCH"], pics: ["/assets/img/rat_sit.png"], part: [0, 0, 1, 1] }], ["maze", "vermins-vault", { title: "vermins-vault", lamps: [6, 5, 7, 5], pics: ["g7"], part: [0.02, 0, 0.8, 0.83] }]] },
            { when: "Halloween", line: "Secrets to uncover, and a mask to escape.", cards: [["event", "the-secrets-of-glukko", { pics: ["g16"], part: [0.02, 0, 0.98, 0.97], lamps: [1, 6], sky: "halloween" }], ["event", "quackface-escape-the-mask", { short: "Quackface", pics: ["/assets/img/review-quackface.png"], part: [0, 0, 1, 1], lamps: [3, 0, 3, 6], bars: 4, sky: "halloween" }]] },
            { when: "December", line: "Two more new mazes, just in time for Christmas.", cards: [["maze", "theme-maze", { pics: ["g6"] }], ["maze", "spheal-mansion-maze", { pics: ["entrance"], part: [0.0185, 0, 0.9815, 1] }]] },      // its left edge has the screenshot's own arrows on it
            { when: "December", line: "Then Frostmere rose, and brought plenty of snow with it.", cards: [["event", "the-rise-of-frostmere", { title: "frostmere", lamps: [4, 5], pics: ["g9"], sky: "aurora" }]] }
        ]
    };
    /* The soundtrack (the owner's, who has permission to use it): DJ Fuse's
       Habbo Hotel Theme, and where things happen in it, in seconds: the drop
       out of its quiet opening, the finale (64 bars on), the last chords, and
       the end. The show keeps these times whether or not it can be heard. */
    // The bars from 19.02 to 37.02 are played twice, so that there is time for everything (they join on the beat, in the same key).
    /* Opus copies (20 Dec 2026, idea 29): a browser that can't play AAC
       (Chromium on Linux, Windows N editions) watched the show in silence.
       There, each sound is its .ogg beside it: the same audio, encoded to
       Opus from the m4a, lined up to the sample. Everyone else keeps the m4a. */
    const NO_AAC = (() => { try { const a = document.createElement("audio"); return !a.canPlayType('audio/mp4; codecs="mp4a.40.2"') && !!a.canPlayType('audio/ogg; codecs="opus"'); } catch (e) { return false; } })();
    const sound = (src) => (NO_AAC ? src.replace(".m4a", ".ogg") : src);
    const MUSIC = { src: sound("/assets/sounds/year-in-review.m4a?v=2"), volume: 0.5, bpm: 160, drop: 13.02, finale: 127.02, drumsStop: 139.02, outro: 139.8, end: 149, more: 148.5, moreEnd: 203.9 };
    /* From MUSIC.more the file starts the track again, for "One more thing...",
       under the last two seconds of the first time round (the owner's: no
       silence between them); without that part the show ends before it is heard.
       its opening and first ten bars or so, then straight to its last
       "H A B B O", cut on the O as the track itself does, into a long reverb.
       HITS: when each letter is sung, from MUSIC.more. */
    const HITS = [43.02, 43.79, 44.53, 45.09, 45.68];
    /* How loud the track's bass, middle and treble are on every beat, 0 to 9,
       measured from the file: the searchlights follow them. The first beat is
       at 0.27s. Measure it again if the track is ever changed. */
    const BEATS = [
        "0000000000000000000000000000000000336452814171757454737253315381824554454257243310416554724240745254737253315381824554454257243310416554724240745241527244325380814062548130515565455560615767731097608487879897736697874797997294785066978999956795977467939797778676540051726383405363543251725132626262435053633253635446351342654950004043744341637182406374813370556546554142000000000000000000000000000000000000000000000000000000000000336452814171757454737253315381824554454257243310416554724240745241527244325380810000000000000000000000000000000000",
        "0000000000000000000030003400302466677667777708264767765777770726478778988960845509763547477876564767765777770726478778988960845509763547477876564778563758556637788768886897675516866878787470320925255956251587692514889625257967343598563425688524247586352578764084540976352738677636377856375856563788877978778776451696899888638045696876577777082647677657777708264687789889709033086751220000000000000000000000000000000030003400302466677667777708264767765777770726478778988960845509763547477876564778563758556637787090330876310000000000000000000000",
        "0000000000000000000000000000004001975767576757675767576757675767579510012356607632986767576757675767576757675767579510012356607632986767576757675767576757676767579757675767576757675767575099998297577757675767676757675767577757975767676757675767576767675767575650763297676757676767576757675767576757675767576757675795000000405077549757675767576757675767576757675796100123515076321000000000000000000000000000000000000000000000004001975767576757675767576757675767579510012356607632986767576757675767576757676767575150764210000000000000000000000000"
    ];
    // One of a record's pictures (pics, above), or the one it is known by.
    function pictureOf(r, which) {
        const one = (x) => (x && x.image) || "", g = Array.isArray(r.gallery) ? r.gallery : [];
        const asked = which === "entrance" || which === "finish" ? one(r[which]) : /^g\d+$/.test(which || "") ? one(g[+which.slice(1)]) : "";
        const s = asked || r.thumb || one(r.entrance) || one(g[0]);
        return !s ? "" : "/.netlify/images?" + new URLSearchParams({ url: /^(https?:|\/)/.test(s) ? s : "/" + s, w: "960", q: "85" });
    }
    // Names carry the hotel's odd glyphs, which only its own font draws.
    const plain = (s) => String(s || "").replace(/[ªÕ*]/g, "").replace(/\[\s*\]/g, "").replace(/\s+/g, " ").trim();
    let reviewAsked = null;
    function getReview() {
        if (typeof Api === "undefined" || !Api.getRooms || !Api.getEvents) return Promise.resolve(null);
        if (!reviewAsked) reviewAsked = Promise.all([Api.getRooms(), Api.getEvents()]).then(([rooms, events]) => {
            const find = { maze: rooms || [], event: events || [] }, of = (v) => String(v || "").startsWith(REVIEW.year + "-");
            const scenes = REVIEW.scenes.map((s) => ({
                when: s.when, line: s.line,
                cards: s.cards.map(([kind, id, o = {}]) => {
                    const get = (k, i) => find[k].find((x) => x && x.id === i), r = get(kind, id);
                    if (!r) return null;
                    const pics = (o.pics || [""]).map((p) => {
                        if (p.startsWith("/")) return p;
                        const [k, i, w] = p.split(" "), other = w && get(k, i);
                        return w ? (other ? pictureOf(other, w) : "") : pictureOf(r, p);
                    }).filter(Boolean).map((src) => ({ src, part: o.part }));
                    return { id: kind + " " + id, kind, name: o.as || plain(r.title || r.name), by: plain(r.host || r.creator), pics, over: o.over, beside: o.beside, short: o.short, lamps: o.lamps, sky: o.sky, beams: o.beams, bars: o.bars || 3, title: o.title && `/assets/img/review-${o.title}.png` };
                }).filter(Boolean)
            })).filter((s) => s.cards.length);
            return scenes.length < 4 ? null : { scenes, mazes: find.maze.filter((r) => of(r.added) && !REVIEW.not.includes(r.id)).length, events: find.event.filter((r) => of(r.date) && !REVIEW.not.includes(r.id)).length };
        }).catch(() => { reviewAsked = null; return null; });   // asked again at the next press
        return reviewAsked;
    }
    // Fetched a few scenes ahead, so a card never opens empty.
    const fetched = new Map();
    const fetchPic = (src) => { if (src && !fetched.has(src)) { const i = new Image(); i.src = src; fetched.set(src, i); } };
    /* The hosts' own Habbo heads, beside their names (20 Dec 2026, the owner's):
       the small head the Profiles window draws, from this site, as the drones
       have to read its pixels. One not found leaves the name by itself. */
    const heads = new Map();
    const hostsOf = (by) => by.split(/,|&/).map((n) => n.trim()).filter(Boolean).slice(0, 3);
    const headsOf = (c) => (c.by ? hostsOf(c.by).map((n) => heads.get(n)).filter((i) => i && i.complete && i.naturalWidth) : []);
    function fetchHeads(R) {
        for (const s of R.scenes) for (const c of s.cards) for (const n of c.by ? hostsOf(c.by) : []) {
            if (heads.has(n) || !Api.getHabboProfile) continue;
            heads.set(n, null);
            Api.getHabboProfile(n).then((p) => {
                const figure = p && p.avatar && new URL(p.avatar, location.href).searchParams.get("figure");
                if (!figure) return;
                const i = new Image(); i.src = "/.netlify/functions/habbo-outline?" + new URLSearchParams({ figure, kind: "head-colour", v: "2" }); heads.set(n, i);
            }).catch(() => { /* the name alone */ });
        }
    }
    const fetchPics = (R, from, n) => R.scenes.slice(from, from + n).forEach((s) => s.cards.forEach((c) => { fetchPic(c.title); c.pics.forEach((p) => fetchPic(p.src)); }));
    const RAT = "/assets/img/review-santa-rat.png", EC = "/assets/img/review-ec.png";
    // "#rrggbb" as a drone's light, 0 to 1 each. A dark one is brightened: against the night it would not be seen.
    function lightOf(hex) {
        const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255), top = Math.max(...c);
        return top >= 0.6 ? c : top < 0.02 ? [0.6, 0.6, 0.6] : c.map((v) => v * 0.6 / top);
    }
    /* The new EC hosts to announce after it all, or null: switched on, and
       named, in the Warren (oneMoreOf in netlify/functions/settings.js). That
       switch alone decides it, whatever the date. */
    function moreOf(s) {
        const o = s && s.oneMore;
        return o && o.on === true && Array.isArray(o.hosts) && o.hosts.length ? { hosts: o.hosts.slice(0, 8).map(String), colours: o.hosts.slice(0, 8).map((h, i) => lightOf(Festive.hostColour(o.colours && o.colours[i], i))) } : null;
    }
    /* The Warren's switches as they are now, not as they were when the page was
       opened, so one just switched off does not play in a tab left open. Given
       long enough for a phone on a slow line: too short a wait lost the ending. */
    function switches() {
        const now = fetch("/.netlify/functions/settings?fresh=" + Math.floor(Date.now() / 10000)).then((r) => { if (!r.ok) throw new Error("settings " + r.status); return r.json(); })
            .catch(() => (typeof Api !== "undefined" && Api.getSiteSettings ? Api.getSiteSettings() : null));
        return Promise.race([now, new Promise((ok) => setTimeout(() => ok(null), 8000))]).catch(() => null);
    }

    // ---------- the light show ----------
    /* 18 Dec 2026, the owner's: "Make the names of the events and mazes into
       fireworks or a drone show. Same with the images you're using too." Then:
       a little further apart "to make it look more realistic", a subtle sway,
       each one's host in drones too, and no text made of anything else.

       Thousands of drones, each with a place and a colour in what is being
       shown. They rise from the ground, fly across from the last picture, or
       burst out of a rocket. Drawn with WebGL, which moves them all at once;
       where there is none, makeLights gives null and the review shows its
       pictures on cards instead. */
    const MOVES = { rise: { dur: 2.3, lag: 1.1, burst: 0 }, across: { dur: 1.3, lag: 0.45, burst: 0 }, quick: { dur: 0.85, lag: 0.3, burst: 0 }, snap: { dur: 0.26, lag: 0.06, burst: 0 }, burst: { dur: 0.9, lag: 0.45, burst: 1 }, stars: { dur: 4.2, lag: 1.6, burst: 0 }, starsSoon: { dur: 2.5, lag: 0.8, burst: 0 }, gather: { dur: 2, lag: 0.8, burst: 0 }, join: { dur: 1.4, lag: 0.5, burst: 0 } };
    function makeLights(host) {
        const cv = el("canvas", "xp-lightshow"); cv.setAttribute("aria-hidden", "true");
        /* failIfMajorPerformanceCaveat (20 Dec 2026, the owner's yes to the
           scan's idea 31): WebGL drawn in software, by the processor, gives
           none, so that machine gets the cards rather than a show at a few frames a second. */
        const gl = cv.getContext("webgl", { alpha: true, antialias: false, premultipliedAlpha: true, failIfMajorPerformanceCaveat: true });
        if (!gl) return null;
        const V = `attribute vec3 a, b; attribute vec4 ca, cb, m; attribute vec2 s;
uniform float now, fall, pulse, dpr; uniform vec2 res; varying vec4 c;
void main() {
  // Each drone's own flight (m): when it set out, how long it takes, how late it may leave, and whether it is out of a rocket.
  float t = now - m.x, dur = m.y, lag = m.z, burst = m.w;
  float k = clamp((t - s.x * lag) / dur, 0.0, 1.0);
  float e = burst > 0.5 ? 1.0 - pow(1.0 - k, 4.0) : k * k * (3.0 - 2.0 * k), way = sin(k * 3.14159), own = min(0.8, b.z / dpr * 0.11);
  vec2 d = b.xy - a.xy, p = a.xy + d * e, q = b.xy / dpr;
  p += burst > 0.5 ? vec2(0.0, way * 26.0 * s.y * dpr) : vec2(-d.y, d.x) * way * (s.y - 0.5) * 0.4;
  // On the air: the whole flight drifts, a slow wave passes through it, and each drone hunts a little for its place (less in small words, which must be read).
  p += dpr * vec2(sin(now * 0.7) * 4.0 + sin(now * 1.1 + q.y * 0.010 + q.x * 0.004) * 2.4 + sin(now * 2.3 + s.y * 40.0) * own,
                  cos(now * 0.55) * 3.0 + cos(now * 0.9 + q.x * 0.011) * 2.8 + cos(now * 2.0 + s.x * 40.0) * own);
  p += (vec2((s.x - 0.5) * 220.0, (s.y - 0.6) * 200.0) * fall + vec2(0.0, 420.0 * fall * fall)) * dpr;
  c = mix(ca, cb, e);
  c.rgb *= 1.16 + 0.12 * sin(now * 4.0 + s.y * 40.0) + 0.22 * pulse;
  c.a *= max(0.0, 1.0 - fall / (0.5 + 0.5 * s.x)) * (burst > 0.5 ? smoothstep(0.0, 0.25, t - s.x * 0.3) * mix(0.4, 1.0, e) : 1.0);
  gl_PointSize = c.a < 0.01 ? 0.0 : mix(a.z, b.z, e) * (2.1 + 0.2 * pulse);
  gl_Position = vec4(p / res * 2.0 - 1.0, 0.0, 1.0); gl_Position.y *= -1.0;
}`, F = `precision mediump float; varying vec4 c;
void main() {
  float r = length(gl_PointCoord - 0.5) * 2.0, h = max(0.0, 1.0 - r), i = (smoothstep(0.40, 0.24, r) + 0.30 * h * h) * c.a;
  vec3 o = c.rgb * i; gl_FragColor = vec4(o, max(o.r, max(o.g, o.b)));
}`;
        const small = Math.min(innerWidth, innerHeight) < 600, PIC = small ? 9000 : 15000, N = small ? 14000 : 23000;
        const A = new Float32Array(N * 3), B = new Float32Array(N * 3), CA = new Float32Array(N * 4), CB = new Float32Array(N * 4), M = new Float32Array(N * 4).fill(1), S = new Float32Array(N * 2);
        for (let i = 0; i < S.length; i++) S[i] = Math.random();
        /* The program and its buffers, made from the arrays as they are: again
           when a context the GPU dropped comes back (a phone put away, a driver
           reset), so the drones go on where they were (20 Dec 2026, the bug scan). */
        const buf = {}, u = {};
        let ended = false;
        function build() {
            const prog = gl.createProgram();
            for (const [kind, src] of [[gl.VERTEX_SHADER, V], [gl.FRAGMENT_SHADER, F]]) {
                const sh = gl.createShader(kind); gl.shaderSource(sh, src); gl.compileShader(sh); gl.attachShader(prog, sh);
            }
            gl.linkProgram(prog);
            if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false;
            gl.useProgram(prog); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
            for (const [name, data, size] of [["a", A, 3], ["b", B, 3], ["ca", CA, 4], ["cb", CB, 4], ["m", M, 4], ["s", S, 2]]) {
                const at = gl.getAttribLocation(prog, name); buf[name] = gl.createBuffer();
                gl.bindBuffer(gl.ARRAY_BUFFER, buf[name]); gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
                gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, size, gl.FLOAT, false, 0, 0);
            }
            for (const n of ["now", "fall", "pulse", "dpr", "res"]) u[n] = gl.getUniformLocation(prog, n);
            gl.viewport(0, 0, cv.width, cv.height);
            return true;
        }
        if (!build()) return null;
        cv.addEventListener("webglcontextlost", (e) => { if (!ended) e.preventDefault(); });       // so that it may come back
        cv.addEventListener("webglcontextrestored", () => { if (!ended) build(); });
        host.appendChild(cv);
        const send = (name, data) => { gl.bindBuffer(gl.ARRAY_BUFFER, buf[name]); gl.bufferSubData(gl.ARRAY_BUFFER, 0, data); };
        let dpr = 1, now = 0, fell = -1, cap = N, pic = PIC, sharp = 2;
        const size = () => { dpr = Math.min(sharp, devicePixelRatio || 1); cv.width = Math.round(innerWidth * dpr); cv.height = Math.round(innerHeight * dpr); gl.viewport(0, 0, cv.width, cv.height); };
        size();

        const read = (c) => { const q = c.getContext("2d", { willReadFrequently: true }); return q.getImageData(0, 0, c.width, c.height).data; };
        /* What drones a picture takes, and where: { w, h, dots: [x, y, size,
           r, g, b] }, from the middle of its top edge, in page pixels. Black is
           the night sky, so a room on black floats there with no box round it;
           it is cut to what is lit, its name plate in the corner is left out,
           and a dark one is brightened. part: [x, y, w, h] of it, 0 to 1. */
        function fromPicture(img, wide, tall, part, most, fine) {
            const [px, py, pw, ph] = part || [0, 0, 1, 1], iw = img.naturalWidth * pw, ih = img.naturalHeight * ph;
            const ask = (cols, rows, x, y, w, h) => {
                const c = el("canvas"); c.width = cols; c.height = rows;
                const q = c.getContext("2d", { willReadFrequently: true }); q.imageSmoothingQuality = "high";
                q.drawImage(img, img.naturalWidth * px + x * iw, img.naturalHeight * py + y * ih, w * iw, h * ih, 0, 0, cols, rows); return read(c);
            };
            const n = 160, m = Math.max(1, Math.round(n * ih / iw)), d = ask(n, m, 0, 0, 1, 1), top = [];
            const bright = (d, i) => (d[i + 3] > 100 ? Math.max(d[i], d[i + 1], d[i + 2]) : 0);
            let lit = 0; for (let i = 0; i < n * m; i++) if (bright(d, i * 4) > 26) lit++;
            const floats = lit < n * m * 0.8, plate = (x, y) => floats && !part && ((x < 0.3 && y > 0.845) || (x < 0.035 && y < 0.1));
            let x0 = n, x1 = 0, y0 = m, y1 = 0; lit = 0;
            for (let y = 0; y < m; y++) for (let x = 0; x < n; x++) {
                const v = bright(d, (y * n + x) * 4);
                if (v <= 26 || plate(x / n, y / m)) continue;
                lit++; top.push(v); x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1); y0 = Math.min(y0, y); y1 = Math.max(y1, y + 1);
            }
            if (!lit) return { w: 0, h: 0, dots: [] };
            const gain = Math.max(1, Math.min(1.9, 235 / top.sort((a, b) => a - b)[Math.floor(top.length * 0.93)])) / 255;
            const bx = x0 / n, by = y0 / m, bw = (x1 - x0) / n, bh = (y1 - y0) / m, k = Math.min(wide / (bw * iw), tall / (bh * ih)), w = bw * iw * k, h = bh * ih * k;
            const gap = Math.max((innerWidth < 600 ? 2.7 : 4.2) * (fine || 1), Math.sqrt(w * h * lit / ((x1 - x0) * (y1 - y0)) / Math.min(pic, most)));
            const cols = Math.max(1, Math.floor(w / gap)), rows = Math.max(1, Math.floor(h / gap)), p = ask(cols, rows, bx, by, bw, bh), dots = [];
            for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
                const i = (y * cols + x) * 4;
                if (bright(p, i) > 24 && !plate(bx + x / cols * bw, by + y / rows * bh)) dots.push([(x + 0.5) * gap - w / 2, (y + 0.5) * gap, gap, p[i] * gain, p[i + 1] * gain, p[i + 2] * gain]);
            }
            return { w, h, dots };
        }
        // A small pixel picture, a drone to each pixel, a little larger than it so that they close up; its black lines are a dim blue, and anything else dark is brightened.
        function fromPixels(img, tall) {
            const c = el("canvas"); c.width = img.naturalWidth; c.height = img.naturalHeight; c.getContext("2d").drawImage(img, 0, 0);
            const d = read(c), at = [];
            for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) { const i = (y * c.width + x) * 4; if (d[i + 3] > 100) at.push([x, y, d[i], d[i + 1], d[i + 2]]); }
            if (!at.length) return { w: 0, h: 0, dots: [] };
            const x0 = Math.min(...at.map((p) => p[0])), y0 = Math.min(...at.map((p) => p[1])), wide = Math.max(...at.map((p) => p[0])) - x0 + 1, high = Math.max(...at.map((p) => p[1])) - y0 + 1, gap = tall / high;
            return { w: wide * gap, h: tall, dots: at.map(([x, y, ...rgb]) => {
                const top = Math.max(...rgb), k = (top < 100 ? 100 / top : 1.1) / 255, ink = top < 12;
                return [(x - x0 + 0.5) * gap - wide * gap / 2, (y - y0 + 0.5) * gap, gap * 1.2, ...(ink ? [0.1, 0.13, 0.24] : rgb.map((v) => Math.min(1, v * k)))];
            }) };
        }
        // And for words, as large as fit, on the number of lines that suits them best.
        function fromWords(text, wide, tall, rgb, most, lines, grain) {
            const q = el("canvas").getContext("2d"), font = (px) => `900 ${px}px Montserrat, sans-serif`, words = text.split(" ");
            q.font = font(100);
            let best = null;
            for (let n = 1; n <= Math.min(lines || 1, words.length); n++) {
                // Break into n lines, as even as can be.
                const set = [], aim = q.measureText(text).width / n; let line = "";
                for (const w of words) {
                    const longer = line ? line + " " + w : w;
                    if (line && set.length < n - 1 && q.measureText(longer).width > aim * 1.12) { set.push(line); line = w; } else line = longer;
                }
                set.push(line);
                const px = Math.min(most, tall / (set.length * 1.05), 100 * wide / Math.max(...set.map((l) => q.measureText(l).width)));
                if (!best || px > best.px * 1.08) best = { px, set };
            }
            const gap = Math.max(innerWidth < 600 ? 1.45 : 2, best.px / (grain || 19)), h = best.set.length * best.px * 1.05, fine = 4;
            const cols = Math.ceil(wide / gap), rows = Math.ceil(h / gap), c = el("canvas"); c.width = cols * fine; c.height = rows * fine;
            const g = c.getContext("2d", { willReadFrequently: true }); g.font = font(best.px / gap * fine); g.textAlign = "center"; g.textBaseline = "middle";
            best.set.forEach((l, i) => g.fillText(l, c.width / 2, (i + 0.54) * best.px * 1.05 / gap * fine));
            const d = read(c), dots = [];
            for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
                let on = 0;
                for (let j = 0; j < fine; j++) for (let i = 0; i < fine; i++) if (d[((y * fine + j) * c.width + x * fine + i) * 4 + 3] > 127) on++;
                if (on < 7) continue;
                const lift = Math.random() > 0.85 ? 0.35 : 0;
                dots.push([(x + 0.5) * gap - wide / 2, (y + 0.5) * gap, gap, ...rgb.map((v) => Math.min(1, v + lift))]);
            }
            q.font = font(100);
            return { w: wide, h, dots, px: best.px, measure: (t) => q.measureText(t).width * best.px / 100 };
        }
        // Where a drone is now becomes where it sets out from.
        function settle(i) {
            const [set, dur, lag, burst] = M.subarray(i * 4, i * 4 + 4), k = Math.max(0, Math.min(1, (now - set - S[i * 2] * lag) / dur)), e = burst ? 1 - Math.pow(1 - k, 4) : k * k * (3 - 2 * k);
            for (let j = 0; j < 3; j++) A[i * 3 + j] += (B[i * 3 + j] - A[i * 3 + j]) * e;
            for (let j = 0; j < 4; j++) CA[i * 4 + j] += (CB[i * 4 + j] - CA[i * 4 + j]) * e;
        }
        /* Send the drones to their places (list, in page pixels): "burst" out of
           `from`, "rise" from the ground, or "across" or "quick" from where they
           are. "stars" is across, slowly, the ones with no place going out on
           the way. "now" is for a window that has changed size. With keep the list is in
           an order of its own that only ever grows, and the ones already in
           place, or on their way to it, are left to it: sent again, they stopped
           dead in the air and set off a second time (19 Dec 2026). "gather" and
           "join" are out of the night sky: the stars come down into it, with
           more of them lighting up on the way. */
        function form(list, how, from, keep) {
            const gone = fell >= 0 || !CB.some((v, i) => i % 4 === 3 && v);
            if (gone && (how === "across" || how === "quick")) how = "rise";
            const sky = how === "gather" || how === "join", go = MOVES[how] || MOVES.across;
            // Dealt out at random, so a picture comes together everywhere at once; then as many as there are drones (cap: fewer on a slow device, picked evenly).
            if (!keep) for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
            if (list.length > cap) list = list.slice(0, cap);
            for (let i = 0; i < N; i++) {
                const p = list[i], a = i * 3, c = i * 4;
                if (keep && !gone && how !== "now" && how !== "burst") {
                    if (p && CB[c + 3] && B[a] === Math.fround(p[0] * dpr) && B[a + 1] === Math.fround(p[1] * dpr) && CB[c] === Math.fround(p[3]) && CB[c + 1] === Math.fround(p[4]) && CB[c + 2] === Math.fround(p[5])) continue;
                    if (!p && sky) continue;          // a star not needed yet
                }
                settle(i);
                /* Let go already (Watch Again's fallen stars and frame): every
                   one counts as dark, so all come down out of the sky as on the
                   first play, not lit up again where they fell (20 Dec 2026, the bug scan). */
                if (sky && fell >= 0) CA[c + 3] = 0;
                M[c] = now; M[c + 1] = go.dur; M[c + 2] = go.lag; M[c + 3] = go.burst;
                if (p) {
                    B[a] = p[0] * dpr; B[a + 1] = p[1] * dpr; B[a + 2] = p[2] * dpr; CB[c] = p[3]; CB[c + 1] = p[4]; CB[c + 2] = p[5]; CB[c + 3] = 1;
                    // One that was dark sets out from where another one is, not from nowhere.
                    if (sky) { if (CA[c + 3] < 0.05) { A[a] = B[a] + (Math.random() - 0.5) * cv.width * 0.9; A[a + 1] = B[a + 1] - (0.1 + 0.5 * Math.random()) * cv.height; A[a + 2] = B[a + 2] * 0.6; CA[c] = CB[c]; CA[c + 1] = CB[c + 1]; CA[c + 2] = CB[c + 2]; } }
                    else if (how !== "burst" && CA[c + 3] < 0.05 && i) { const o = Math.floor(Math.random() * i); A[a] = A[o * 3]; A[a + 1] = A[o * 3 + 1]; A[a + 2] = B[a + 2]; }
                } else { B[a] = A[a]; B[a + 1] = A[a + 1] + 60 * dpr; B[a + 2] = A[a + 2]; CB[c] = CA[c]; CB[c + 1] = CA[c + 1]; CB[c + 2] = CA[c + 2]; CB[c + 3] = 0; }
                if (how === "burst") { A[a] = from.x * dpr; A[a + 1] = from.y * dpr; A[a + 2] = B[a + 2]; CA[c] = 1; CA[c + 1] = 0.85; CA[c + 2] = 0.5; CA[c + 3] = p ? 1 : 0; }
                if (how.startsWith("stars") && !p) { B[a] = Math.random() * cv.width; B[a + 1] = Math.random() * cv.height; }
                if (how === "rise") { A[a] = B[a] * 0.7 + cv.width * 0.3 * S[i * 2 + 1]; A[a + 1] = cv.height + (20 + 120 * S[i * 2]) * dpr; A[a + 2] = B[a + 2]; CA[c] = 0.7; CA[c + 1] = 0.85; CA[c + 2] = 1; CA[c + 3] = p ? 1 : 0; }
            }
            if (how === "now") { A.set(B); CA.set(CB); }
            send("a", A); send("b", B); send("ca", CA); send("cb", CB); send("m", M);
            fell = -1;
        }
        return {
            fromPicture, fromPixels, fromWords, form, size, get room() { return cap; },
            /* Fewer drones, and a coarser screen, for a device that can't keep
               up (20 Dec 2026, idea 31): k of them, at most 1.5 pixels to the
               page's. Asked during the opening lines, before any have a place. */
            less(k) {
                cap = Math.round(N * k); pic = Math.round(PIC * k);
                if (sharp > 1.5) { sharp = 1.5; size(); }
            },
            get fewer() { return cap < N; },
            fall: () => { if (fell < 0) fell = now; },          // let go of the picture: the lights drop away as sparks
            draw(dt, pulse) {
                now += dt;
                gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
                gl.uniform1f(u.now, now);
                gl.uniform1f(u.fall, fell < 0 ? 0 : now - fell);
                gl.uniform1f(u.pulse, pulse); gl.uniform1f(u.dpr, dpr); gl.uniform2f(u.res, cv.width, cv.height);
                gl.drawArrays(gl.POINTS, 0, cap);
            },
            stop: () => { ended = true; const x = gl.getExtension("WEBGL_lose_context"); if (x) x.loseContext(); }
        };
    }

    // ---------- the page, out of the way ----------
    /* The owner's: "have the main content of the homepage slide down
       (including the footer etc, it should stop snowing during the show. The
       background image fades to a night sky image (no moon)." The archive and
       everything under it go down out of the window and the top bar up, over
       the sky fading in behind them (.xp-sky); once they are out, html.xp-away
       rests the snow (js/skin-xmas.js asks for it). Transforms only, so
       nothing is laid out again and the page comes back just as it was. */
    function clearStage() {
        const root = document.documentElement, sky = el("div", "xp-sky"); sky.setAttribute("aria-hidden", "true");
        document.body.appendChild(sky);
        root.style.setProperty("--xp-down", Math.round(scrollY + innerHeight + 80) + "px");
        sky.getBoundingClientRect();                    // so its fade has somewhere to start from
        // xp-moving carries the slide, there and back, and only then (20 Dec 2026, the bug scan: always on, it slowed the Hallway).
        root.classList.add("xp-moving", "xp-show");     // the sky itself waits for night()
        const away = setTimeout(() => root.classList.add("xp-away"), reduceMq.matches ? 0 : 1500);
        const night = (on) => root.classList.toggle("xp-night", on);
        return { night, back() {
            clearTimeout(away);
            root.classList.remove("xp-show", "xp-away", "xp-night");
            setTimeout(() => { sky.remove(); if (!root.classList.contains("xp-show")) { root.style.removeProperty("--xp-down"); root.classList.remove("xp-moving"); } }, reduceMq.matches ? 0 : 1500);
        } };
    }

    /* The button's show: the review if its pages are in, or plain fireworks.
       A visitor who asks for less motion gets the review on cards that simply
       change, and no plain show. */
    // song: one already started inside the press, by the menu row, which has to fetch this file first.
    /* THE FIREWORKS' SOUND (the owner's: "subtle ... shouldn't out weigh the
       soundtrack ... in time to the fireworks on screen"): a soft, distant
       boom as each one bursts, from the side of the window it is on, rolling
       away into an echo ("less like a snare drum, more like a boom with
       reverb"). Made here, so there is nothing
       to fetch. bang()'s level goes from 0 to 1 with the music playing at that
       moment, so they stay under it in the quiet parts as well. */
    const newAir = () => { const A = window.AudioContext || window.webkitAudioContext; try { return A ? new A() : null; } catch (e) { return null; } };
    function makeBangs(air) {
        const rate = air.sampleRate, out = air.createGain(), squash = air.createDynamicsCompressor();
        out.gain.value = 0; squash.threshold.value = -26; squash.ratio.value = 6; out.connect(squash); squash.connect(air.destination);
        const made = (seconds, fill) => {
            const b = air.createBuffer(1, Math.round(rate * seconds), rate), d = b.getChannelData(0); fill(d);
            let top = 0; for (const v of d) top = Math.max(top, Math.abs(v));
            for (let i = 0; i < d.length; i++) d[i] /= top || 1;
            return b;
        };
        // A boom heard from a way off: a low note that sinks, and a soft roll of air under it. Nothing sharp in it, so it is never a drum.
        const boom = () => made(2.2, (d) => {
            const deep = 44 + Math.random() * 12; let a = 0, b = 0, c = 0, turn = 0;
            for (let i = 0; i < d.length; i++) {
                const t = i / rate, cut = 0.006 + 0.026 * Math.exp(-t * 6);
                a += ((Math.random() * 2 - 1) - a) * cut; b += (a - b) * cut; c += (b - c) * 0.05;
                turn += 6.283 * (deep + 44 * Math.exp(-t * 9)) / rate;
                d[i] = (1 - Math.exp(-t * 110)) * ((Math.sin(turn) * 0.5 + Math.sin(turn * 2) * 0.16) * Math.exp(-t * 4.5) + c * 7 * Math.exp(-t * 2.4));
            }
            for (let i = 0, n = Math.round(rate * 0.4); i < n; i++) d[d.length - 1 - i] *= i / n;
        });
        // And the night around it: a long, dark echo, different at each ear.
        const room = air.createConvolver(), wet = air.createGain(), ring = air.createBuffer(2, Math.round(rate * 3.4), rate);
        for (let ear = 0; ear < 2; ear++) {
            const d = ring.getChannelData(ear); let low = 0;
            for (let i = 0; i < d.length; i++) { const t = i / rate; low += ((Math.random() * 2 - 1) - low) * (0.02 + 0.1 * Math.exp(-t * 2.5)); d[i] = low * Math.min(1, t / 0.05) * Math.exp(-t * 1.9); }
        }
        room.buffer = ring; wet.gain.value = 1.1; room.connect(wet); wet.connect(out);
        const booms = [boom(), boom(), boom(), boom()];
        let last = -1, busy = 0;
        const play = (buffer, side, gain, speed) => {
            const s = air.createBufferSource(), g = air.createGain(); s.buffer = buffer; s.playbackRate.value = speed; g.gain.value = gain; s.connect(g);
            if (air.createStereoPanner) { const p = air.createStereoPanner(); p.pan.value = side; g.connect(p); p.connect(out); } else g.connect(out);
            g.connect(room);
            busy++; s.onended = () => { busy--; }; s.start();
        };
        return {
            // side: -1 to 1. A row of them at once is a few booms, not a wall of noise.
            bang(side, size, level) {
                if (air.state !== "running" || busy > 12 || air.currentTime - last < 0.07) return;
                last = air.currentTime;
                const g = (0.022 + 0.075 * level) * Math.min(1, 0.6 + 0.4 * size);
                play(booms[Math.floor(Math.random() * 4)], side * 0.6, g, 0.85 + Math.random() * 0.3);
            },
            level: (v, over) => { const g = out.gain, now = air.currentTime; g.cancelScheduledValues(now); g.setTargetAtTime(v, now, over || 0.03); },
            close: () => { const p = air.state !== "closed" && air.close(); if (p && p.catch) p.catch(() => {}); }
        };
    }
    /* THE VOICES (19 Dec 2026, the owner's): a clip said over a part of the
       show. Sands and Serpents' own clip, Liminal Labyrinth's own narrator, and the trailer of Quackface:
       Escape the Mask from 1:11. Each file is two layers, the voice clean and a
       huge hall of it underneath, so the words are still heard; the soundtrack
       keeps its own volume under them. Played through the fireworks' own sound,
       which the press on the button has already allowed. */
    const VOICES = {
        "event sands-serpents": { src: sound("/assets/sounds/review-sands.m4a?v=3"), at: 0.6 },          // the owner's own clip (21 Dec 2026), the same hall under it
        "event liminal-labyrinth-an-audio-experience": { src: sound("/assets/sounds/review-liminal.m4a?v=3"), at: 0.8 },
        "event quackface-escape-the-mask": { src: sound("/assets/sounds/review-quackface.m4a?v=3"), at: 0.5 }
    };
    /* The countdown's sound: a low chord swelling under a deep beat on each of
       the five, and a hall that rings on for a few seconds into the quiet
       start of the soundtrack. Made for this; the first beat is SUSPENSE.lead
       in. Played through the same part as the voices, at the music's level. */
    // Every colour there is, turning from one to the next (h 0-1): the countdown's, and the EC hosts' at the end.
    const rainbow = (h) => [0, 8, 4].map((k) => { const x = (k + h * 12) % 12; return 0.56 - 0.44 * Math.max(-1, Math.min(x - 3, 9 - x, 1)); });
    const SUSPENSE = { src: sound("/assets/sounds/review-countdown.m4a?v=3"), lead: 1, beats: [0, 1.2, 2.4, 3.6, 4.9], long: 6.5 };      // a little over a second each, and the 1 is held (the owner's: "for suspense")
    /* THE HEARTBEAT under the opening lines (21 Dec 2026, the owner's: "a
       low heart beat type bass", timed to the words): one lub-dub, made here
       rather than fetched, a falling low sine pushed a little into
       harmonics so a laptop or phone speaker carries it too. The overture plays it
       through the voices, so it follows the volume, Mute and Pause. */
    function heartbeat(air) {
        const rate = air.sampleRate, len = Math.round(rate * 0.95), b = air.createBuffer(1, len, rate), d = b.getChannelData(0);
        const thump = (at, loud, hi, lo) => { let ph = 0; for (let i = Math.round(at * rate); i < len; i++) {
            const t = i / rate - at, f = lo + (hi - lo) * Math.exp(-t / 0.05); ph += 6.2832 * f / rate;
            d[i] += loud * Math.min(1, t / 0.008) * Math.exp(-t / 0.11) * (Math.sin(ph) + 0.22 * Math.sin(2 * ph) * Math.exp(-t / 0.04));
        } };
        thump(0, 1, 74, 40); thump(0.26, 0.72, 82, 44);
        for (let i = 0; i < len; i++) d[i] = Math.tanh(d[i] * 2.2) * 0.74 * Math.min(1, (len - i) / (rate * 0.1));
        return b;
    }
    /* And under it a held bass note (21 Dec 2026, the owner's: "a longer
       sustain of the bass so it's constantly rumbling"; the first go was
       mostly noise, and sounded like hiss): a low E, two voices a quarter of
       a hertz apart so it slowly swells and ebbs, with a few soft overtones
       for small speakers. No noise in it. Four seconds that loop without a
       seam: every part turns a whole number of times in four seconds. */
    function rumble(air) {
        const rate = air.sampleRate, len = rate * 4, b = air.createBuffer(1, len, rate), d = b.getChannelData(0);
        for (let i = 0; i < len; i++) {
            const k = 6.2832 * i / rate; let v = 0;
            for (let h = 1; h <= 5; h++) v += (Math.sin(k * 41.25 * h) + Math.sin(k * 41.5 * h + h)) * 0.5 / Math.pow(h, 1.6);
            d[i] = Math.tanh(v * 0.75 * (0.82 + 0.18 * Math.sin(k * 0.5))) * 0.42;
        }
        return b;
    }
    /* A PHONE'S SPEAKER (21 Dec 2026, the owner's, on an iPhone: "the
       suspense intro audio (all of it) is much quieter than the main
       soundtrack"). The heartbeat, the held E and the countdown's chord live
       at 40-80Hz, under what a phone can play, so most of them was never
       heard. On a touch screen, the part of them under 150Hz is also pushed
       through a soft clip into its overtones, and those (200Hz-1.6kHz) are
       laid in beside it: the ear hears the low note from them. A limiter
       after, as the two together go over the top. Only those three sounds:
       the voices stay as they are. Measured through a phone-like speaker
       (all under 300Hz gone): the opening lines went from 29dB under the
       drop to 9dB under, about level with the song's own quiet start, and
       the countdown from 20dB to 6dB. */
    function phoneLift(air, from, to) {
        const lo = air.createBiquadFilter(); lo.type = "lowpass"; lo.frequency.value = 150;
        const drive = air.createGain(); drive.gain.value = 5;
        const clip = air.createWaveShaper(), n = 1024, curve = new Float32Array(n);
        for (let i = 0; i < n; i++) { const x = i / (n - 1) * 2 - 1; curve[i] = Math.tanh(x * 3 + 0.3 * x * x); }          // the square term adds the even overtones
        clip.curve = curve; clip.oversample = "4x";
        const hi1 = air.createBiquadFilter(), hi2 = air.createBiquadFilter(), top = air.createBiquadFilter(), mix = air.createGain();
        hi1.type = hi2.type = "highpass"; hi1.frequency.value = hi2.frequency.value = 190; top.type = "lowpass"; top.frequency.value = 1600;
        mix.gain.value = 0.5;
        from.connect(lo); lo.connect(drive); drive.connect(clip); clip.connect(hi1); hi1.connect(hi2); hi2.connect(top); top.connect(mix); mix.connect(to);
    }
    const smallSpeaker = () => { try { return matchMedia("(pointer: coarse)").matches; } catch (e) { return false; } };
    function makeVoices(air, sources) {
        const out = air.createGain(), pre = air.createGain(), deep = air.createGain(), clips = {}; let on = null, bed = null;
        out.gain.value = 0; out.connect(air.destination); pre.connect(out);
        let lifted = false;
        if (smallSpeaker()) try {
            const both = air.createGain(), stop = air.createDynamicsCompressor();
            stop.threshold.value = -4; stop.knee.value = 2; stop.ratio.value = 20; stop.attack.value = 0.002; stop.release.value = 0.12;
            const trim = air.createGain(); trim.gain.value = 0.82;          // the limiter adds a gain of its own
            phoneLift(air, deep, both); deep.connect(both); both.connect(stop); stop.connect(trim); trim.connect(pre); lifted = true;
        } catch (e) { /* plain, then */ }
        if (!lifted) deep.connect(pre);
        const DEEP = new Set(["heartbeat", "rumble", "countdown"]), into = (id) => (DEEP.has(id) ? deep : pre);
        for (const [id, src] of Object.entries(sources)) if (typeof src === "function") { try { clips[id] = src(air); } catch (e) { /* without it */ } } else fetch(src).then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
            .then((b) => new Promise((ok, no) => air.decodeAudioData(b, ok, no))).then((b) => { clips[id] = b; }).catch(() => { /* the show without it */ });
        return {
            // True if it was there to play.
            say(id, v = 1) {
                if (!clips[id] || air.state !== "running") return false;
                this.hush();
                const s = air.createBufferSource(), g = air.createGain(); g.gain.value = v; s.buffer = clips[id]; s.connect(g); g.connect(into(id)); s.start(); on = { s, g };
                return true;
            },
            // One that loops under the others until let go, rising to v over the seconds given.
            bed(id, v, over) {
                if (!clips[id] || air.state !== "running") return;
                this.unbed(0.3);
                const s = air.createBufferSource(), g = air.createGain(), t = air.currentTime; s.buffer = clips[id]; s.loop = true;
                g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v * 0.6, t + 1.2); g.gain.linearRampToValueAtTime(v, t + Math.max(1.3, over || 0));
                s.connect(g); g.connect(into(id)); s.start(); bed = { s, g };
            },
            unbed(over = 1.2) { if (!bed) return; const t = air.currentTime; bed.g.gain.cancelScheduledValues(t); bed.g.gain.setValueAtTime(bed.g.gain.value, t); bed.g.gain.linearRampToValueAtTime(0, t + over); try { bed.s.stop(t + over + 0.1); } catch (e) { /* over already */ } bed = null; },
            hush() { if (!on) return; on.g.gain.setTargetAtTime(0, air.currentTime, 0.15); try { on.s.stop(air.currentTime + 1); } catch (e) { /* over already */ } on = null; },
            level: (v, over) => { out.gain.cancelScheduledValues(air.currentTime); out.gain.setTargetAtTime(v * 1.15, air.currentTime, over || 0.03); }
        };
    }
    /* One show at a time from the press on (20 Dec 2026, the bug scan): a
       double press got to here twice before either had made the show, and the
       second song and AudioContext were never closed. */
    let starting = false;
    function celebrate({ song: begun, air = newAir() } = {}) {
        if (show || starting) { if (begun) begun.pause(); if (air) air.close(); return; }
        starting = true;
        if (air && air.state !== "running") air.resume().catch(() => {});
        // Watched, however it was come by: the window that offers it does not follow it.
        remember("review", today());
        // Started and stopped inside the press itself, or some browsers would not let it play a moment later.
        const song = begun || (typeof Audio !== "undefined" ? new Audio(MUSIC.src) : null);
        if (song && !begun) { song.volume = 0; const p = song.play(); if (p) p.then(() => { if (!song.wanted) song.pause(); }, () => {}); }
        let gone = false;
        const instead = () => {
            starting = false; if (air) air.close();
            /* Less motion asked for has no fireworks to give instead, and the
               press did nothing at all (26 Dec 2026, the second scan): the
               window comes back and says so, its button there to try again. */
            if (reduceMq.matches) {
                open("review");
                if (ui) ui.win.querySelector(".xp-words").append(el("p", "xp-text", "The show couldn't be loaded just now. Please try again in a moment."));
                return;
            }
            leaveAddress(); fireworks();
        };
        const late = setTimeout(() => { gone = true; instead(); }, 9000);     // a slow archive does not hold the button up
        // And the lettering the drones are drawn from, or the first words could come out in a stand-in (20 Dec 2026, the bug scan).
        const font = document.fonts && document.fonts.load ? document.fonts.load("900 100px Montserrat").catch(() => {}) : null;
        Promise.all([getReview(), switches(), font]).then(([all, s]) => {
            if (gone) return;
            clearTimeout(late);
            take(s);
            // Less the parts the Warren leaves out.
            const R = all && Object.assign({}, all, { scenes: all.scenes.map((x) => Object.assign({}, x, { cards: x.cards.filter((c) => !conf.show.hide.includes(c.id)) })).filter((x) => x.cards.length) });
            if (R && R.scenes.length) { starting = false; review(R, song, moreOf(s), air); } else instead();
        });
    }

    /* The stops, and when each starts in the music (seconds). The quiet
       opening has two titles; the year bursts on the drop; the cards share
       out the bars from there to the finale; the year is counted up there,
       then next year bursts; and the rat says happy holidays with the last
       chords, once the drums have stopped. Each card has a stop to itself in lights; on
       cards a scene's two share one. A stop that begins with a rocket sets it
       off early, so that the burst is on the beat. */
    const CLIMB = 0.62;
    const GOLD = [1, 0.8, 0.36], MINT = [0.42, 1, 0.58], ICE = [0.62, 0.82, 1], PALE = [0.94, 0.96, 1];
    function plan(R, inLights, more) {
        const bar = 60 / MUSIC.bpm * 4, cards = [];
        for (const s of R.scenes) {
            if (inLights) s.cards.forEach((c, i) => {
                if (c.title) cards.push({ kind: "title", s, c, how: "burst", bars: 3 });
                cards.push({ kind: "light", s, c, how: i > 0 || c.title ? "across" : "burst", bars: c.bars });
            });
            else cards.push({ kind: "cards", s, how: "burst", bars: s.cards.length * 3 });
        }
        const from = MUSIC.drop + bar * 3, bars = Math.round((MUSIC.finale - from) / bar), all = cards.reduce((n, x) => n + x.bars, 0);
        let n = 0;
        cards.forEach((x) => { x.start = from + Math.round(n * bars / all) * bar - (x.how === "burst" ? CLIMB : 0); n += x.bars; });
        const words = (text, line, start, how, more) => Object.assign({ kind: "words", text, line, start, how }, more);
        return [
            words("Maze Rats", "presents", 0, "rise", { intro: 1 }),
            words(conf.show.opening, conf.show.openingLine, 7.5, "across", { intro: 2 }),
            words(String(REVIEW.year), "What a year to be lost in a maze", MUSIC.drop - CLIMB, "burst"),
            ...cards,
            ...(conf.show.counts ? [words(`${R.events} Events`, `and ${R.mazes} New Mazes`, MUSIC.finale - CLIMB, "burst", { volleys: 1, rows: [[`${R.events} Events`, GOLD, 0.24], [`${R.mazes} New Mazes`, MINT, 0.24]] })] : []),
            words("See You in " + (REVIEW.year + 1), "More mazes to come", MUSIC.finale + (conf.show.counts ? bar * 3 : 0) - CLIMB, "burst", { volleys: 3, rows: [["See You in", PALE, 0.13], [String(REVIEW.year + 1), GOLD, 0.4]] }),
            words(conf.show.farewell, conf.show.farewellLine, MUSIC.outro, "across", { outro: true, rows: [[conf.show.farewell, GOLD, 0.15], ...(conf.show.farewellLine ? [[conf.show.farewellLine, PALE, 0.065]] : [])] }),
            /* "ONE MORE THING..." (the owner's): the music starts again, the
               icon bursts on the drop, gets smaller and goes to the left, the
               names come up beside it one at a time, a toast to the new year, and
               the drones spell H A B B O as it is sung, over mazerats.net. */
            ...(more ? [
                { kind: "more", step: "title", start: MUSIC.more },
                { kind: "more", step: "icon", start: MUSIC.more + 13.02 - CLIMB },
                { kind: "more", step: "hosts", start: MUSIC.more + 16.02, hosts: more.hosts, colours: more.colours },
                { kind: "more", step: "toast", start: MUSIC.more + 35.52 - CLIMB },
                { kind: "more", step: "habbo", start: MUSIC.more + HITS[0] - 0.2 }
            ] : [])
        ];
    }

    function review(R, song, more, air) {
        if (show) { if (song) song.pause(); if (air) air.close(); return; }
        const still = reduceMq.matches && !anyway(), had = document.body.classList.contains("modal-open"), back = document.activeElement;
        const stage = el("div", "xp-review"); stage.tabIndex = -1;
        stage.setAttribute("role", "dialog"); stage.setAttribute("aria-modal", "true"); stage.setAttribute("aria-label", REVIEW.year + " in review");
        const sky = still ? null : makeLights(stage), stops = plan(R, !!sky, more), last = stops.length - 1, theEnd = more ? MUSIC.moreEnd : MUSIC.end;
        if (sky) stage.classList.add("is-lights");
        const body = el("div", "xp-scenes"), said = el("p", "xp-said"); said.setAttribute("aria-live", "polite");
        // Small buttons in the corner and nothing else ("Just have a small X in the top right corner, and a pause button"; then "a volume control ... to the left of the pause button").
        const icon = (d) => `<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="${d}"/></svg>`;
        const PAUSE = icon("M3 2h4v12H3zM9 2h4v12H9z"), PLAY = icon("M4 2h2v1h2v1h2v1h2v1h1v4h-1v1h-2v1H8v1H6v1H4z"), CROSS = icon("M2 2h3v2h2v2h2V4h2V2h3v3h-2v2h-2v2h2v2h2v3h-3v-2H9v-2H7v2H5v2H2v-3h2V9h2V7H4V5H2z");
        const button = (pic, label, fn) => { const b = el("button", "xp-ctl-btn"); b.type = "button"; b.innerHTML = pic; b.setAttribute("aria-label", label); b.addEventListener("click", fn); return b; };
        const hold = button(PAUSE, "Pause", () => { held = !held; hold.innerHTML = held ? PLAY : PAUSE; hold.setAttribute("aria-label", held ? "Play" : "Pause"); sing(); });
        const shutIt = button(CROSS, "Close the year in review", () => finish());
        /* The speaker mutes, and its slider comes out beside it. An iPhone lets
           no page set its volume, only mute, so there it has no slider. */
        const start = conf.show.volume / 100;
        let loud = start;
        const bangs = song && air && conf.show.booms ? makeBangs(air) : null, clips = {};
        if (conf.show.countdown) clips.countdown = SUSPENSE.src;
        if (conf.show.lines && conf.show.lines.trim()) { clips.heartbeat = heartbeat; clips.rumble = rumble; }
        if (conf.show.voices) for (const s of R.scenes) for (const c of s.cards) if (VOICES[c.id]) clips[c.id] = VOICES[c.id].src;
        const voices = song && air && Object.keys(clips).length ? makeVoices(air, clips) : null;
        const ON = icon("M1 6h3V5h1V4h1V3h2v10H6v-1H5v-1H4v-1H1zM10 6h1v4h-1zM12 4h1v8h-1z"), OFF = icon("M1 6h3V5h1V4h1V3h2v10H6v-1H5v-1H4v-1H1zM10 6h1v1h-1zM11 7h1v1h-1zM12 8h1v1h-1zM13 9h1v1h-1zM14 10h1v1h-1zM14 6h1v1h-1zM13 7h1v1h-1zM11 9h1v1h-1zM10 10h1v1h-1z");
        const vol = el("div", "xp-vol"), bar = el("input", "xp-vol-bar"), speaker = button(ON, "Mute", () => { song.muted = !song.muted; if (!song.muted && !loud) loud = start; level(); });
        bar.type = "range"; bar.min = 0; bar.max = 100; bar.step = 5; bar.setAttribute("aria-label", "Volume");
        /* Where the music's volume cannot be set (an iPhone: it plays at full),
           the booms and voices are mixed for full too, or they came out about
           6dB under it (20 Dec 2026, the bug scan). */
        let settable = true, music = null;
        function level() {
            const v = song.muted ? 0 : loud, mix = song.muted ? 0 : settable ? loud : 1;
            if (!done) { song.volume = loud; if (music) music.gain.setTargetAtTime(v, air.currentTime, 0.03); if (bangs) bangs.level(mix); if (voices) voices.level(mix); }
            bar.value = Math.round(v * 100); bar.style.setProperty("--v", bar.value + "%");
            speaker.innerHTML = v ? ON : OFF; speaker.setAttribute("aria-label", v ? "Mute" : "Turn the sound on");
        }
        bar.addEventListener("input", () => { loud = bar.value / 100; song.muted = !loud; level(); });
        bar.addEventListener("pointerup", () => stage.focus({ preventScroll: true }));      // so the arrow keys go back to the show
        /* THE CONTROLS IN A MENU (20 Dec 2026, the owner's: "put the volume,
           pause, and X close button inside a burger menu ... slide out when
           pressed"). Shut, its items are out of the Tab order (inert). */
        const ctl = el("div", "xp-ctl"), menu = el("div", "xp-menu");
        const BURGER = icon("M2 3h12v2H2zM2 7h12v2H2zM2 11h12v2H2z");
        const opener = button(BURGER, "Show the controls", () => fold(!ctl.classList.contains("is-open")));
        opener.setAttribute("aria-expanded", "false"); opener.classList.add("xp-burger");
        function fold(open) {
            ctl.classList.toggle("is-open", open); menu.inert = !open;
            opener.setAttribute("aria-expanded", String(open)); opener.setAttribute("aria-label", open ? "Hide the controls" : "Show the controls");
        }
        // Tried at a half, as an iPhone keeps it at 1 whatever is asked: at a Warren volume of 100 that passed (20 Dec 2026, the bug scan).
        if (song) {
            song.volume = 0.5; settable = Math.abs(song.volume - 0.5) < 0.01;
            /* An iPhone (Safari 16.4 on, where the show also asks to be heard
               on silent): the music through a volume of the show's own, so it
               has a slider and fades out on closing, not stopping dead (20 Dec
               2026, the owner's). Older ones keep the plain song, which the
               silent switch does not mute. */
            if (!settable && air && navigator.audioSession) {
                try { const from = air.createMediaElementSource(song); music = air.createGain(); from.connect(music); music.connect(air.destination); settable = true; } catch (e) { music = null; }
            }
            song.volume = loud; if (settable) vol.append(bar); vol.append(speaker); menu.append(vol);
            // Loaded while the opening lines are up, not when the drop asks for it (idea 21/30).
            song.preload = "auto";
        }
        /* Full screen (20 Dec 2026, idea 33): the browser's bars out of the
           way, on a computer, an Android phone or an iPad. Not offered where
           it can't be had (an iPhone). Left again when the show ends. */
        const root = document.documentElement, fsAsk = root.requestFullscreen || root.webkitRequestFullscreen;
        const fsNow = () => document.fullscreenElement || document.webkitFullscreenElement || null;
        const FULL = icon("M1 1h5v2H3v3H1zM10 1h5v5h-2V3h-3zM1 10h2v3h3v2H1zM13 10h2v5h-5v-2h3z"), SMALL = icon("M4 1h2v5H1V4h3zM10 1h2v3h3v2h-5zM1 10h5v5H4v-3H1zM10 10h5v2h-3v3h-2z");
        let wentFull = false;
        const full = fsAsk && document.fullscreenEnabled !== false && document.webkitFullscreenEnabled !== false ? button(FULL, "Full screen", () => {
            if (fsNow()) { const x = document.exitFullscreen || document.webkitExitFullscreen; if (x) Promise.resolve(x.call(document)).catch(() => {}); }
            else { wentFull = true; Promise.resolve(fsAsk.call(root)).catch(() => { wentFull = false; }); }
        }) : null;
        const fsShown = () => { if (!full) return; const on = !!fsNow(); full.innerHTML = on ? SMALL : FULL; full.setAttribute("aria-label", on ? "Leave full screen" : "Full screen"); };
        if (full) { document.addEventListener("fullscreenchange", fsShown); document.addEventListener("webkitfullscreenchange", fsShown); }
        menu.append(hold, ...(full ? [full] : []), shutIt); fold(false);
        // A press anywhere else on the show puts it away again.
        stage.addEventListener("pointerdown", (e) => { if (!ctl.contains(e.target)) fold(false); });
        ctl.append(menu, opener);
        const tabs = [opener, ...menu.querySelectorAll("button, input")];
        const dim = el("div", "xp-dim"); stage.prepend(dim);
        stage.append(body, ctl, said);

        let at = -1, pos = 0, nudged = 0, tab = -1, held = false, done = false, scene = null, redraw = null, starry = false, cues = [], stars = [], resting = null;
        const F = fireworks({ stage, still, tick, gone: closed, held: () => held, clock: () => pos,
            bang: (side, size) => { const b = Math.floor(Math.max(0, pos - 0.27) * MUSIC.bpm / 60); if (bangs && playing()) bangs.bang(side, size, BEATS.reduce((n, s) => n + (+s[b] || 0), 0) / 27); }, size: () => { if (sky) { sky.size(); if (redraw) redraw(); } } });
        if (!conf.show.beams) F.beams = () => {};
        const page = clearStage(), bringBack = page.back;
        const playing = () => song && !song.paused && !song.error && !song.seeking && song.readyState > 2;
        // The music follows the show: on, unless it is paused, over or out of sight.
        /* The screen stays on (20 Dec 2026, the bug scan): music does not keep a
           phone awake, and it locked part way through. Let go when it is hidden,
           so asked for again on coming back; as the quiz does. */
        let awake = null;
        function stayAwake() {
            if (awake || done || document.hidden || !navigator.wakeLock) return;
            awake = navigator.wakeLock.request("screen").then((l) => {
                if (done) { l.release().catch(() => {}); return; }
                awake = l; l.addEventListener("release", () => { if (awake === l) awake = null; });
            }, () => { awake = null; });
        }
        function sing() {
            stayAwake();
            if (!song) return;
            const on = !held && !done && !document.hidden;
            song.wanted = on && pos >= 0 && !resting;      // not before it starts, nor after
            if (air && !done) { const p = on ? air.resume() : air.suspend(); if (p && p.catch) p.catch(() => {}); }
            if (song.wanted) { song.volume = loud; if (music) { music.gain.cancelScheduledValues(air.currentTime); music.gain.value = song.muted ? 0 : loud; } const p = song.play(); if (p) p.catch(() => {}); } else song.pause();
            if (media) try { media.playbackState = held ? "paused" : "playing"; } catch (e) { /* not this one */ }
        }
        /* THE LOCK SCREEN (20 Dec 2026, idea 28): the show's name and picture
           on a phone's lock screen and in the computer's media controls, and
           their play and pause work the show's own. Taken away when it ends. */
        const media = song && navigator.mediaSession && typeof MediaMetadata === "function" ? navigator.mediaSession : null;
        const onMedia = (fn) => { for (const [k, f] of [["play", () => { if (held && !done) hold.click(); }], ["pause", () => { if (!held && !done) hold.click(); }], ["stop", () => finish()]]) try { media.setActionHandler(k, fn ? f : null); } catch (e) { /* not offered */ } };
        if (media) {
            try { media.metadata = new MediaMetadata({ title: `Our ${REVIEW.year} in Review`, artist: "Maze Rats", album: "mazerats.net", artwork: [{ src: new URL("/assets/img/og-review2026.jpg?v=1", location.href).href, sizes: "1200x630", type: "image/jpeg" }] }); } catch (e) { /* the page's title, then */ }
            onMedia(true);
        }
        /* Paused or played from outside (the lock screen, headphones taken
           out): the show pauses or plays with it, not on in silence (20 Dec
           2026, the owner's). Its own pauses happen when it does not want the song. */
        if (song) {
            song.addEventListener("pause", () => { if (song.wanted && !done && !held && !song.ended && !document.hidden) hold.click(); });
            song.addEventListener("play", () => { if (held && !done && !resting && pos >= 0) hold.click(); });
        }
        // Something to do a while into this stop, in the show's own time, so that it waits while the show is paused.
        const cue = (fn, after) => { if (still) fn(); else cues.push({ at: pos + after, fn }); };

        function card(c) {
            const b = el("figure", "xp-card is-" + c.kind), p = el("div", "xp-card-pic"), src = c.pics[0] && c.pics[0].src;
            if (src) { const i = el("img"); i.src = src; i.alt = ""; i.draggable = false; i.onerror = () => p.remove(); p.style.setProperty("--pic", `url("${src}")`); p.appendChild(i); b.appendChild(p); }
            const f = el("figcaption");
            f.append(el("span", "xp-card-kind", c.kind === "maze" ? "New maze" : "Event"), el("span", "xp-card-name", c.name));
            if (c.by) { const by = el("span", "xp-card-by", "by " + c.by); for (const h of headsOf(c)) { const i = h.cloneNode(); i.alt = ""; i.className = "xp-card-head"; by.append(i); } f.append(by); }
            b.appendChild(f); return b;
        }
        // "Hosted by" and whoever it was, their head at the end of it.
        function hostInLights(c, wide, size) {
            const text = credit(c);
            if (!text) return null;
            const faces = headsOf(c).map((i) => sky.fromPixels(i, size * 2.8)), sp = size * 0.45, room = faces.reduce((n, f) => n + f.w + sp, 0);
            const p = sky.fromWords(text, wide - room, size * 1.3, PALE, size), w = p.measure(text), all = w + room, h = Math.max(p.h, ...faces.map((f) => f.h)), dots = p.dots.map((d) => [d[0] + (w - all) / 2, d[1] + (h - p.h) / 2, ...d.slice(2)]);
            let x = w - all / 2;
            for (const f of faces) { for (const d of f.dots) dots.push([d[0] + x + sp + f.w / 2, d[1] + (h - f.h) / 2, ...d.slice(2)]); x += sp + f.w; }
            return { w: all, h, dots };
        }
        const credit = (c) => (c.by ? (c.kind === "maze" ? "New maze by " : "Hosted by ") + c.by : c.kind === "maze" ? "New maze" : "");
        // One thing under another, down the middle of the window.
        function stack(parts, gap) {
            const tall = parts.reduce((n, p) => n + p.h, 0) + gap * (parts.length - 1), out = [];
            let y = Math.max(8, (innerHeight - tall) / 2);
            for (const p of parts) { for (const d of p.dots) out.push([d[0] + innerWidth / 2, d[1] + y, d[2], d[3], d[4], d[5]]); y += p.h + gap; }
            return out;
        }
        // The picture to the right and a little smaller, its words one over the other to the left, each as wide as the first (the owner's, for the launch).
        function besideInLights(c, img, part, wide, tall) {
            const pic = sky.fromPicture(img, wide * 0.3, tall, part, 9000), sp = wide * 0.06, room = wide - pic.w - sp;
            const ink = (p) => { let l = Infinity, r = -Infinity; for (const d of p.dots) { l = Math.min(l, d[0] - d[2] / 2); r = Math.max(r, d[0] + d[2] / 2); } return [l, r]; };
            const lines = []; let across = 0, h = 0;
            for (const text of c.beside) {
                let p = sky.fromWords(text, room, tall, GOLD, lines.length ? lines[0].px : 999, 1), [l, r] = ink(p);
                if (lines.length) for (let i = 0; i < 2; i++) { p = sky.fromWords(text, room * 1.1, tall, GOLD, p.px * across / (r - l), 1); [l, r] = ink(p); } else across = r - l;
                p.left = l; lines.push(p); h += p.h;
            }
            const dots = [], all = across + sp + pic.w, high = Math.max(h, pic.h); let y = (high - h) / 2;
            for (const p of lines) { for (const d of p.dots) dots.push([d[0] - p.left - all / 2, d[1] + y, d[2], d[3], d[4], d[5]]); y += p.h; }
            for (const d of pic.dots) dots.push([d[0] + all / 2 - pic.w / 2, d[1] + (high - pic.h) / 2, d[2], d[3], d[4], d[5]]);
            return { w: all, h: high, dots };
        }
        // The month, the picture, the name and whose it is.
        function cardInLights(s, c, n) {
            const W = innerWidth, H = innerHeight, narrow = W < 600, short = H < 480, wide = Math.min(W * (narrow ? 0.92 : 0.86), 1080), gap = Math.max(8, Math.min(24, H * 0.028));
            const when = sky.fromWords(s.when, wide, 60, ICE, short ? 22 : narrow ? 28 : Math.min(40, H * 0.05));
            const name = sky.fromWords(c.short || c.name, wide, short ? 54 : narrow ? 130 : Math.min(230, H * 0.25), c.kind === "maze" ? MINT : GOLD, short ? 50 : narrow ? 60 : Math.min(112, H * 0.135), short ? 1 : 2);
            const host = hostInLights(c, wide, short ? 20 : narrow ? 24 : Math.min(42, H * 0.052));
            const words = [when, name, host].filter(Boolean), p = c.pics[n], img = p && fetched.get(p.src);
            if (!img || !img.complete || !img.naturalWidth) return stack(words, gap);
            if (c.beside) return stack([when, besideInLights(c, img, p.part, Math.min(wide, 1000), H * (short ? 0.5 : 0.46)), host].filter(Boolean), gap * 1.4);
            const left = H - Math.max(16, H * 0.07) - words.reduce((a, w) => a + w.h, 0) - gap * words.length;
            words.splice(1, 0, sky.fromPicture(img, wide, Math.max(60, left), p.part, sky.room - words.reduce((a, w) => a + w.dots.length, 0)));
            return stack(words, gap);
        }
        // One of the bigger ones' name by itself, in its own lettering.
        function titleInLights(c) {
            const W = innerWidth, H = innerHeight, wide = Math.min(W * 0.9, 1120), img = fetched.get(c.title), over = c.over && sky.fromWords(c.over, wide, H * 0.1, [0.16, 1, 0.5], W < 600 ? 26 : Math.min(50, H * 0.07));
            const name = img && img.complete && img.naturalWidth ? sky.fromPicture(img, wide, H * 0.62, [0, 0, 1, 1], sky.room, W < 600 ? 1 : 1.25) : sky.fromWords(c.name, wide, H * 0.5, c.kind === "maze" ? MINT : GOLD, H * 0.22, 3);
            return stack([over, name].filter(Boolean), Math.max(16, H * 0.05));
        }
        function wordsInLights(stop) {
            const W = innerWidth, H = innerHeight, narrow = W < 600, wide = Math.min(W * 0.88, 1100), gap = Math.max(14, H * 0.05);
            if (stop.rows) {
                const rows = stop.rows.map(([text, rgb, size]) => sky.fromWords(text, wide, H * size * 1.05, rgb, narrow ? 999 : H * size, 1)), img = stop.outro && fetched.get(RAT);
                if (img && img.complete && img.naturalWidth) rows.unshift(sky.fromPicture(img, wide, H * (narrow ? 0.42 : 0.56), [0, 0, 1, 1], 9000));
                return stack(rows, gap * 0.8);
            }
            const year = /^\d+$/.test(stop.text);
            return stack([
                sky.fromWords(stop.text, wide, H * 0.45, GOLD, Math.min(year ? 300 : 170, H * (year ? 0.36 : 0.24)), narrow ? 3 : 2),
                sky.fromWords(stop.line, wide, H * 0.2, PALE, narrow ? 27 : Math.min(44, H * 0.06), narrow ? 2 : 1)
            ], gap);
        }
        // The end of it: the drones leave the rat and spread out over the sky, and stay there as stars.
        function toStars(soon) {
            starry = true; redraw = null;
            const n = innerWidth < 600 ? 420 : 900;
            stars = Array.from({ length: n }, () => { const b = 0.45 + 0.55 * Math.random(); return [Math.random() * innerWidth, Math.random() * innerHeight * 0.96, 1.1 + Math.random() * 1.5, b * 0.92, b * 0.96, b]; });
            sky.form(stars, soon ? "starsSoon" : "stars");
            /* Turned or resized while they are up: the same stars over the new
               window (20 Dec 2026, the bug scan: they stayed in the old one). */
            let w0 = innerWidth, h0 = innerHeight;
            redraw = () => {
                const kx = innerWidth / w0, ky = innerHeight / h0; w0 = innerWidth; h0 = innerHeight;
                for (const p of stars) { p[0] *= kx; p[1] *= ky; }
                sky.form(stars, "now");
            };
        }
        // "One more thing...": each step of it, as the drones have it so far.
        function moreInLights(step, stop, so) {
            const W = innerWidth, H = innerHeight, narrow = W < 600, wide = Math.min(W * 0.88, 1100), icon = fetched.get(EC), there = icon && icon.complete && icon.naturalWidth;
            /* Words put down with their left edge at x; parts: how they come in,
               part by part, each in full before the next, so the drones already
               in place keep it and only the new part's are flying. */
            const put = (out, p, x, y, parts) => {
                const l = -p.measure(p.text) / 2; let from = -Infinity;
                for (const upTo of parts || [null]) {
                    const to = upTo == null ? Infinity : l + p.measure(upTo);
                    for (const d of p.dots) if (d[0] >= from && d[0] < to) out.push([d[0] - l + x, d[1] + y, d[2], d[3], d[4], d[5]]);
                    from = to;
                }
            };
            const words = (text, w, tall, rgb, most) => Object.assign(sky.fromWords(text, w, tall, rgb, most, 1), { text });
            const out = [];
            if (step === "title") {
                const rows = [words("ONE MORE", wide, H * 0.3, GOLD, H * 0.26), words("THING...", wide, H * 0.3, GOLD, H * 0.26)], gap = H * 0.03, px = Math.min(rows[0].px, rows[1].px);
                const [a, b] = rows.map((p) => words(p.text, wide, H * 0.3, GOLD, px)), y = (H - a.h - b.h - gap) / 2;
                put(out, a, (W - a.measure(a.text)) / 2, y, ["ONE", "ONE MORE"].slice(0, so));
                if (so > 2) put(out, b, (W - b.measure(b.text)) / 2, y + a.h + gap, ["THING", "THING.", "THING..", "THING..."].slice(0, so - 2));
            } else if (step === "icon") {
                if (!there) return stack([sky.fromWords("New EC Hosts", wide, H * 0.4, GOLD, H * 0.2, 2)], 0);
                return stack([sky.fromPicture(icon, wide, H * (narrow ? 0.4 : 0.66), [0, 0, 1, 1], sky.room, narrow ? 1.1 : 1.3)], 0);
            } else if (step === "hosts") {
                // The icon to the left, and to its right "New EC Hosts!", then each name in its place (the owner's: one at a time), all one size.
                const all = Math.min(W * 0.92, 1060), side = there ? Math.min(all * (narrow ? 0.27 : 0.3), H * 0.5) : 0, sp = there ? all * (narrow ? 0.05 : 0.07) : 0, room = all - side - sp;
                const row = H * 0.24, size = Math.min(...["New EC", "Hosts!", ...stop.hosts].map((h) => words(h, room, row, PALE, row * 0.85).px));
                /* After the last name: all of them back, the last moving down for the others above it (so n + 1),
                   then in the countdown's every colour (n + 2) (21 Dec 2026, the owner's). */
                const n = stop.hosts.length, every = so > n, rowAll = Math.min(row, H * 0.8 / n), sizeAll = every ? Math.min(...stop.hosts.map((h) => words(h, room, rowAll, PALE, rowAll * 0.85).px)) : 0;
                const say = every ? stop.hosts.map((h, i) => words(h, room, rowAll, stop.colours[i], sizeAll)) : so ? [words(stop.hosts[so - 1], room, row, stop.colours[so - 1], size)] : ["New EC", "Hosts!"].map((t) => words(t, room, row, ICE, size));
                const widest = Math.max(...["New EC", "Hosts!", ...stop.hosts].map((t) => say[0].measure(t))), x0 = (W - side - sp - widest) / 2, x = x0 + side + sp;
                if (there) { const p = sky.fromPicture(icon, side, side * 1.2, [0, 0, 1, 1], 5000, 0.85); for (const d of p.dots) out.push([d[0] + x0 + side / 2, d[1] + (H - p.h) / 2, d[2], d[3], d[4], d[5]]); }
                const from = out.length;
                say.forEach((p, i) => put(out, p, x, H / 2 + (i - say.length / 2) * p.h));
                if (so > n + 1) for (let j = from; j < out.length; j++) { const d = out[j]; d.splice(3, 3, ...rainbow((d[0] / W * 0.6 + d[1] / H * 0.9 + Math.random() * 0.12) % 1)); }
            } else if (step === "habbo") {
                const each = [[1, 0.3, 0.42], [1, 0.62, 0.2], [1, 0.85, 0.3], [0.36, 1, 0.5], [0.4, 0.8, 1]], p = words("HABBO", wide, H * 0.6, PALE, H * 0.46), site = words("mazerats.net", wide, H * 0.2, PALE, p.px * 0.36), y = (H - p.h - site.h) / 2, x = (W - p.measure("HABBO")) / 2, l = -p.measure("HABBO") / 2, ends = [1, 2, 3, 4, 5].map((i) => l + p.measure("HABBO".slice(0, i)));
                const by = [[], [], [], [], []];
                for (const d of p.dots) { let i = ends.findIndex((e) => d[0] < e); if (i < 0) i = 4; by[i].push([d[0] - l + x, d[1] + y, d[2], ...each[i].map((v) => Math.min(1, v + (Math.random() > 0.85 ? 0.35 : 0)))]); }
                const all = by.slice(0, so).flat();
                if (so > 4) put(all, site, (W - site.measure(site.text)) / 2, y + p.h);          // the site's own name under it, with the O
                return all;
            } else return stack([sky.fromWords("Here's to Another", wide, H * 0.2, PALE, H * 0.12, 1), sky.fromWords("Exciting Year!", wide, H * 0.34, GOLD, H * 0.25, narrow ? 2 : 1)], H * 0.05);
            return out;
        }
        // The searchlights swing straight up from wherever they are, violet and blue, and then hardly move (the owner's).
        const hush = () => { F.upright(true); F.lamps([6, 5]); F.beams(0.55, 6); };
        function oneMore(stop) {
            const mine = scene, step = stop.step, T = MUSIC.more - stop.start; let so = 0;
            const make = () => moreInLights(step, stop, so), put = (how) => { if (sky && scene === mine && !done) sky.form(make(), how, null, true); };
            const on = (t, fn) => cue(fn, T + t);          // at a moment of the music, from MUSIC.more
            const side = (k) => { const w = innerWidth, y = innerHeight * (0.22 + 0.4 * Math.random()); F.pop(w * k, y); F.pop(w * (1 - k), y); };
            if (sky) redraw = () => { if (so || (step !== "title" && step !== "habbo")) sky.form(make(), "now", null, true); };
            const icon = fetched.get(EC);
            if (sky && icon && !icon.complete && (step === "icon" || step === "hosts")) icon.addEventListener("load", () => { if (pos > stop.start + CLIMB) put("quick"); }, { once: true });
            let names = null;
            const named = (h, i, c) => { const p = el("p", c, h); p.style.color = "rgb(" + stop.colours[i].map((v) => Math.round(v * 255)) + ")"; return p; };
            if (!sky) {
                scene.classList.add("is-words", "is-in");
                const pic = () => { const i = el("img", "xp-ec"); i.src = EC; i.alt = ""; return i; };
                if (step === "icon") scene.append(pic());
                else if (step === "hosts") { const r = el("div", "xp-hosts"), l = el("div"); names = l; l.append(el("p", "xp-when", "New EC Hosts!")); if (still) l.append(...stop.hosts.map((h, i) => named(h, i, "xp-host is-in")));      // with no movement, all of them at once
                     r.append(pic(), l); scene.append(r); }
                else scene.append(el("p", "xp-year is-long", step === "title" ? "One More Thing..." : step === "toast" ? "Here's to Another Exciting Year!" : "HABBO")); if (!sky && step === "habbo") scene.append(el("p", "xp-line", "mazerats.net"));
            }
            if (step === "title") {
                // Dark and quiet again, the lights still straight up, a word at a time, then a dot a bar up to the drop.
                // The drones come out of the stars they became (the owner's: they "don't smoothly enter the screen"), the first of them before its beat.
                F.rate(1e9); F.beams(0.55, 6); F.lamps([6, 5]);
                [0.2, 2.6, 4.1, 5.7, 7.2, 8.7].forEach((t, i) => on(t, () => { so = i + 1; put(i ? "join" : "gather"); F.beams(0.55 + i * 0.06, 6); }));
                on(10.9, () => F.rate(420, true, 0.7));
                said.textContent = "One more thing...";
            } else if (step === "icon") {
                F.rate(260, true); F.beams(1, 6); F.lamps([2, 1]);
                if (sky) { sky.fall(); const x = innerWidth / 2, y = innerHeight * 0.45; F.at(x, y, () => { if (scene === mine && !done) sky.form(make(), "burst", { x, y }, true); }); }
                on(13.02, () => side(0.12));
                said.textContent = "";
            } else if (step === "hosts") {
                F.rate(1100, true, 0.8); F.beams(0.6, 6); F.lamps([2, 1, 2, 6]);
                put("across");
                // One every two bars, sooner if there are many, each where the last one was.
                const beat = 60 / MUSIC.bpm, gap = Math.min(8, Math.floor(12.5 / beat / stop.hosts.length)) * beat;
                stop.hosts.forEach((h, i) => {
                    on(19.02 - 0.3 + i * gap, () => { so = i + 1; put("quick"); if (names && !still) { const p = named(h, i, "xp-host"); names.replaceChildren(p); void p.offsetWidth; p.classList.add("is-in"); } });
                    on(19.02 + i * gap + 0.1, () => { side(0.07); F.beams(1, 6); said.textContent = still ? "New EC hosts: " + stop.hosts.join(", ") + "." : (i ? "" : "New EC hosts: ") + h + "."; });     // all at once with less motion, as the cues are (20 Dec 2026, the bug scan)
                    on(19.02 + i * gap + 1, () => F.beams(0.6, 6));
                });
                // A bar after the last: the others come back above it; a bar on, all of them in every colour. The toast is two bars or more after that.
                const n = stop.hosts.length, bar = 4 * beat, lastAt = 19.02 + (n - 1) * gap;
                if (n > 1) on(lastAt + bar, () => { so = n + 1; put("across"); if (names && !still) names.replaceChildren(...stop.hosts.map((h, i) => named(h, i, "xp-host is-in"))); said.textContent = "New EC hosts: " + stop.hosts.join(", ") + "."; });
                on(lastAt + (n > 1 ? 2 : 1) * bar, () => { so = n + 2; put("across"); side(0.1); F.beams(1, 6); });
                on(lastAt + (n > 1 ? 2 : 1) * bar + 1, () => F.beams(0.6, 6));
            } else if (step === "toast") {
                F.rate(170); F.beams(1, 6); F.lamps(null);
                if (sky) arrive("burst", make);
                for (let i = 0; i < 3; i++) on(35.52 + i * 2.25, () => F.volley());          // two bars later than it was, for the hosts all together (21 Dec 2026)
                on(41.6, () => F.rate(1e9));
                said.textContent = "Here's to another exciting year!";
            } else {
                F.rate(1e9); F.beams(0.9, 6);
                if (sky) sky.form([], "snap");
                HITS.forEach((t, i) => {
                    on(t - 0.16, () => { so = i + 1; put("snap"); });
                    on(t, () => { F.lamps([[0], [1], [2], [3], [4, 5]][i]); side(0.1 + i * 0.03); });
                });
                // The O: everything at once, then the dark, and the drones go up to be stars while it rings out.
                const O = HITS[4];
                on(O - CLIMB, () => { for (const k of [0.2, 0.35, 0.5, 0.65, 0.8]) F.at(innerWidth * k, innerHeight * (0.14 + 0.1 * Math.random()), () => {}); });
                on(O + 0.5, () => F.beams(0.35, 6)); on(O + 1.8, hush);          // and it ends as it was before all this (19 Dec 2026, the owner's)
                if (sky) on(O + 3.9, () => toStars());
                said.textContent = "H A B B O. mazerats.net";
            }
        }
        // A rocket up into the sky, and the drones out of its burst.
        function arrive(how, make) {
            const mine = scene;
            if (how !== "burst") { sky.form(make(), how); return; }
            sky.fall();
            const x = innerWidth / 2, y = innerHeight * 0.4;
            F.at(x, y, () => { if (scene === mine && !done) sky.form(make(), "burst", { x, y }); });
        }
        function go(n, byItself) {
            if (done || n < 0) return;
            if (n > last) { if (resting || !conf.show.stay) finish(); else rest(); return; }
            const stop = stops[n], s = stop.s;
            wake(); if (at < 0) opened();
            at = n; cues = []; redraw = null; starry = false;
            // One still ringing is left to, unless the show was stepped on.
            if (voices && !byItself) voices.hush();
            if (voices) voices.unbed();          // the rumble, if the countdown never came to let it go
            const voice = voices && s && (stop.kind === "light" && stop.c.title ? null : stop.c ? stop.c.id : (s.cards.find((c) => VOICES[c.id]) || {}).id);
            if (voice && VOICES[voice]) cue(() => voices.say(voice), VOICES[voice].at);
            if (!byItself) { pos = stop.start; if (song && song.readyState > 0) song.currentTime = pos; }
            else if (!n && song && song.readyState > 0 && song.currentTime > 0.3) song.currentTime = 0;
            if (song && !song.wanted) sing();
            F.release(); F.upright(stop.step === "title");
            F.narrow(!!(stop.c && stop.c.beams === "narrow"));
            F.sky(stop.c ? stop.c.sky : stop.kind === "cards" ? (s.cards.find((c) => c.sky) || {}).sky : null); F.lamps(stop.c ? stop.c.lamps : stop.intro ? [5, 4, 6] : stop.outro ? [0, 3, 2] : null);
            fetchPics(R, s ? R.scenes.indexOf(s) : 0, 4);
            if (scene) { const o = scene; o.classList.add("is-out"); setTimeout(() => o.remove(), still ? 0 : 320); }
            scene = el("div", "xp-scene-one"); body.appendChild(scene);
            if (stop.kind === "more") oneMore(stop);
            else if (stop.kind === "title") {
                const c = stop.c, mine = scene, img = fetched.get(c.title), make = () => titleInLights(c);
                F.rate(420, true); F.beams(0.95, 6); arrive(stop.how, make);
                redraw = () => sky.form(make(), "now");
                if (img && !img.complete) img.addEventListener("load", () => { if (scene === mine && !done) sky.form(make(), "quick"); }, { once: true });
                said.textContent = `${s.when}. ${c.name}.`;
            } else if (stop.kind === "light") {
                const c = stop.c, mine = scene; let shown = 0;
                const make = () => cardInLights(s, c, shown);
                F.rate(innerWidth < 700 ? 2200 : 950, true); F.beams(0.6);
                arrive(stop.how, make);
                redraw = () => sky.form(make(), "now");
                c.pics.forEach((p, i) => {
                    // A picture still on its way joins the name when it lands.
                    const img = fetched.get(p.src);
                    if (img && !img.complete) img.addEventListener("load", () => { if (scene === mine && !done && shown === i) sky.form(make(), "quick"); }, { once: true });
                    if (i) cue(() => { shown = i; sky.form(make(), "quick"); }, CLIMB + i * stop.bars * 240 / MUSIC.bpm / c.pics.length);
                });
                said.textContent = `${s.when}. ${c.kind === "maze" ? "New maze" : "Event"}: ${c.name}${c.by ? " by " + c.by : ""}.`;
            } else if (stop.kind === "cards") {
                const row = el("div", "xp-cards"), cards = s.cards.map(card);
                scene.append(el("p", "xp-when", s.when), row, el("p", "xp-line", s.line)); row.append(...cards);
                F.rate(650); F.beams(0.6);
                scene.classList.add("is-in");
                cards.forEach((c, i) => cue(() => {
                    const r = c.getBoundingClientRect();
                    F.at(r.left + r.width / 2, r.top + r.height / 2, () => c.classList.add("is-in"));
                }, i * 0.26));
                said.textContent = `${s.when}. ${s.cards.map((c) => `${c.kind === "maze" ? "New maze" : "Event"}: ${c.name}${c.by ? " by " + c.by : ""}`).join(". ")}. ${s.line}`;
            } else {
                const begin = () => {
                    if (sky) { arrive(stop.how, () => wordsInLights(stop)); redraw = () => sky.form(wordsInLights(stop), "now"); return; }
                    scene.classList.add("is-words", "is-in");
                    scene.append(el("p", "xp-year" + (stop.text.length > 4 ? " is-long" : ""), stop.text), el("p", "xp-line", stop.line));
                };
                /* The opening, before the drums: the searchlights come up one
                   after another and a few small fireworks begin, more of them
                   towards the drop. */
                if (stop.intro === 1) { F.rate(1e9); F.beams(0); cue(() => F.beams(0.6, 2), 0.8); cue(() => F.rate(1500, true, 0.5), 2.6); cue(() => F.beams(0.75, 4), 4.2); cue(begin, 1.9); }
                else begin();
                if (stop.intro === 2) { F.rate(850, true, 0.65); F.beams(0.9, 6); cue(() => F.rate(420, true, 0.8), 2.8); cue(() => F.beams(0.15), 4.6); }
                else if (stop.outro) { F.rate(1500, true, 0.6); F.beams(0.7, 6); cue(() => F.rate(1e9), more ? 4 : 5.5); if (sky) cue(() => toStars(!!more), more ? 5.3 : 6.6);
                    // Something is coming, or it is over: either way the show is left as hush() has it.
                    cue(hush, 4.4);
                }
                else if (!stop.intro) { F.rate(stop.volleys ? 170 : 380); F.beams(1, 6); }
                for (let i = 0; i < (stop.volleys || 0); i++) cue(() => F.volley(), CLIMB + i * 480 / MUSIC.bpm);       // every two bars
                said.textContent = `${stop.text}. ${stop.line}.`;
            }
        }
        /* BEFORE IT (20 Dec 2026, the owner's: "before the website background
           image fades out, have text appear that says 'Dim the lights...'",
           and a five second countdown in drones of every colour). The show's
           clock runs up to 0, where its first stop is: the page goes, each
           line has its moment over the maze background, night falls, and the
           five are counted down on it. The right arrow goes straight on. */
        const EACH = 2.5;
        function overture() {
            const lines = conf.show.lines.split("\n").map((l) => l.trim()).filter(Boolean), five = conf.show.countdown;
            const dusk = lines.length ? 1.2 + lines.length * EACH : 0, first = dusk + (five ? 2 : 0), all = five ? first + SUSPENSE.long : dusk ? dusk + 1.2 : 0;
            at = -1; pos = -all; cues = []; redraw = null; starry = false;
            const on = (t, fn) => cues.push({ at: t - all, fn });
            F.sky(null); F.narrow(false);
            // Held at nightfall, if what the show starts with is not in yet (the loading bar, above).
            gate = { at: dusk - all, waited: 0 };
            F.rate(1e9); F.beams(0); F.lamps([7, 1, 2, 3, 4, 5, 6, 0]);
            if (scene) scene.remove();
            scene = el("div", "xp-scene-one is-in"); body.appendChild(scene);
            page.night(!dusk); dim.classList.toggle("is-on", !!dusk);
            lines.forEach((text, i) => {
                const p = el("p", "xp-before", text), t = 1.2 + i * EACH;
                on(t, () => { scene.replaceChildren(p); void p.offsetWidth; p.classList.add("is-in"); said.textContent = text; });
                on(t + EACH - 0.65, () => p.classList.remove("is-in"));
                // A beat as each line comes up, and only then (21 Dec 2026, the owner's), growing a little line by line.
                on(t, () => { if (voices) { if (!i) voices.bed("rumble", 0.55, dusk - t); voices.say("heartbeat", 0.62 + 0.38 * (i + 1) / lines.length); } });
            });
            if (lines.length) on(dusk, () => { if (voices) voices.say("heartbeat", 1); });          // and the last as night falls
            on(dusk, () => { scene.replaceChildren(); page.night(true); dim.classList.remove("is-on"); });
            if (!five) return;
            on(first - SUSPENSE.lead, () => { if (voices) { voices.say("countdown"); voices.unbed(1.5); } F.upright(true); F.beams(0.18, 6); });
            for (let i = 0; i < 5; i++) on(first + SUSPENSE.beats[i] - (!sky ? 0 : i ? 0.35 : 1.7), () => {      // the five has to come down out of the sky first
                const make = () => countInLights(5 - i);
                F.beams(0.3 + i * 0.15, 6); said.textContent = String(5 - i);
                if (sky) { sky.form(make(), i ? "snap" : "join"); redraw = () => sky.form(make(), "now"); }
                else scene.replaceChildren(el("p", "xp-year", String(5 - i)));
            });
        }
        // One of the five, and a ring round it that loses a fifth each time: every colour there is, turning on from one to the next.
        function countInLights(n) {
            const W = innerWidth, H = innerHeight, r = Math.min(W * 0.4, H * 0.38), p = sky.fromWords(String(n), r * 2, r * 1.5, PALE, r * 1.35, 1, 32), dots = [];
            for (const d of p.dots) dots.push([d[0] + W / 2, d[1] + (H - p.h) / 2, d[2], ...rainbow((d[0] / r * 0.35 + d[1] / p.h * 0.5 + n * 0.23 + 2 + Math.random() * 0.12) % 1)]);
            const gap = W < 600 ? 4 : 6, round = Math.floor(6.283 * r / gap);
            for (let k = 0; k < 3; k++) for (let i = 0; i < round * n / 5; i++) { const a = i / round * 6.283 - 1.571, R = r + k * gap; dots.push([W / 2 + Math.cos(a) * R, H / 2 + Math.sin(a) * R, gap * 0.95, ...rainbow((i / round + n * 0.2) % 1)]); }
            return dots;
        }
        // However the opening is left: night, and nothing of it still up.
        function opened() {
            page.night(true); dim.classList.remove("is-on"); redraw = null;
            if (sky) sky.fall();
        }
        /* AFTER IT (the owner's): the night sky and the slow upright lights
           stay for half a minute with WATCH AGAIN in the middle, its words and
           its frame in drones out of the stars and a real button under them.
           Left alone, the website comes back by itself. */
        function rest() {
            resting = { left: conf.show.stay }; cues = []; at = last + 1;
            if (voices) { voices.hush(); voices.unbed(0.4); }
            hushSong(); if (song) song.wanted = false;      // so that stepping back starts it again
            F.rate(1e9); hush(); F.sky(null); F.narrow(false);
            if (sky && !starry) toStars(true);
            if (scene) { const o = scene; o.classList.add("is-out"); setTimeout(() => o.remove(), still ? 0 : 320); }
            scene = el("div", "xp-scene-one is-in");
            const b = el("button", "xp-again" + (sky ? " is-lights" : "")); b.type = "button";
            b.append(el("span", "xp-again-mark"), el("span", null, "Watch Again"));
            b.addEventListener("click", again);
            body.appendChild(scene); scene.appendChild(b); tabs.unshift(b); tab = -1;
            said.textContent = "The end. Watch again?";
            if (!sky) return;
            const make = () => {
                const W = innerWidth, H = innerHeight, px = Math.max(24, Math.min(54, W * 0.062, H * 0.1)), p = sky.fromWords("Watch Again", W * 0.8, px * 1.3, PALE, px, 1), mark = px * 0.62, sp = px * 0.5;
                const tw = p.measure("Watch Again"), w = mark + sp + tw + px * 1.9, h = px * 2.3, x0 = (W - w) / 2, y0 = (H - h) / 2, gap = Math.max(2.6, px / 10), dots = [];
                const r0 = body.getBoundingClientRect();
                b.style.cssText = `left:${x0 - r0.left}px;top:${y0 - r0.top}px;width:${w}px;height:${h}px`;
                const left = x0 + px * 0.95;
                for (const d of p.dots) dots.push([d[0] + left + mark + sp + tw / 2, d[1] + (H - p.h) / 2, d[2], d[3], d[4], d[5]]);
                // A play mark before the words.
                const fine = Math.max(2, px / 19);
                for (let x = 0; x < mark; x += fine) for (let y = -mark / 2 * (1 - x / mark); y <= mark / 2 * (1 - x / mark); y += fine) dots.push([left + x, H / 2 + y, fine, ...GOLD]);
                // The frame, two drones thick, with its corners cut as the site's own buttons are.
                for (let k = 0; k < 2; k++) {
                    const o = k * gap, cut = gap * 2;
                    for (let x = x0 + cut; x <= x0 + w - cut; x += gap) dots.push([x, y0 + o, gap, ...GOLD], [x, y0 + h - o, gap, ...GOLD]);
                    for (let y = y0 + cut; y <= y0 + h - cut; y += gap) dots.push([x0 + o, y, gap, ...GOLD], [x0 + w - o, y, gap, ...GOLD]);
                }
                return dots;
            };
            const up = make(), mine = resting;
            // The stars keep their places, and more come down to be the button.
            const come = () => { if (resting === mine && !done) { sky.form(stars.concat(up), "join", null, true); b.classList.add("is-in"); } };
            come();
            redraw = () => sky.form(stars.concat(make()), "now");
        }
        function wake() {
            if (!resting) return;
            resting = null; const b = tabs.shift(); tab = -1;
            if (document.activeElement === b) stage.focus({ preventScroll: true });
        }
        function again() {
            if (done || !resting) return;
            wake(); if (sky) sky.fall();
            if (held) hold.click();
            F.upright(false);
            if (song && song.readyState > 0) song.currentTime = 0;
            overture(); sing();
        }
        // The music out over a moment, wherever it is.
        let fading = 0;
        function hushSong() {
            if (!song || song.paused) return;
            if (music) music.gain.cancelScheduledValues(air.currentTime);
            const v = music ? music.gain.value : song.volume, t0 = performance.now(); clearInterval(fading);
            fading = setInterval(() => {
                if (!done && !resting) { clearInterval(fading); return; }
                const k = (performance.now() - t0) / 700, g = Math.max(0, v * (1 - k));
                if (music) music.gain.value = g; else song.volume = g;
                if (k >= 1) { clearInterval(fading); song.pause(); }
            }, 40);
        }
        /* THE LOADING BAR (20 Dec 2026, the owner's yes to idea 21: "in the
           background ... to improve loading"). Everything is fetched from the
           press of Start, behind the opening lines. Only if the music or the
           first scenes' pictures are still not in when night falls, before the
           countdown, does the show wait there, with a thin bar; at most 12
           seconds, then it goes on as it would have. A phone that will not
           load music until it plays (an iPhone) is not waited for. */
        const loadBar = el("div", "xp-load"), loadFill = el("div", "xp-load-fill");
        loadBar.setAttribute("role", "progressbar"); loadBar.setAttribute("aria-label", "Loading the show"); loadBar.append(loadFill);
        let gate = null;
        function gateReady() {
            const imgs = [];
            for (const s of R.scenes.slice(0, 2)) for (const c of s.cards) for (const src of [c.title, c.pics[0] && c.pics[0].src]) { const i = src && fetched.get(src); if (i) imgs.push(i); }
            const pics = imgs.filter((i) => i.complete).length;
            let tune = 1, tuneOk = true;
            if (song && !song.error && song.networkState === 2 && song.readyState < 3) {
                tuneOk = false;
                const b = song.buffered; tune = b && b.length ? Math.min(1, b.end(b.length - 1) / 20) : 0;
            }
            return { ok: tuneOk && pics === imgs.length, part: (tune * 2 + pics) / (2 + imgs.length) };
        }
        // Whether the clock may go on to `to`: false holds it at the gate.
        function gatePass(to, ms) {
            if (!gate || to < gate.at) return true;
            const r = gateReady();
            if (r.ok || gate.waited > 12) { clearGate(); return true; }
            gate.waited += ms / 1000;
            if (gate.waited > 0.5 && !loadBar.isConnected) stage.append(loadBar);
            loadFill.style.width = Math.round(8 + r.part * 92) + "%";
            return false;
        }
        function clearGate() { gate = null; loadBar.remove(); }
        /* How fast this device draws (idea 31), over the opening lines: one
           that can't keep up gets fewer drones before any of them has a place. */
        const frames = [];
        let measured = false;
        function measure(ms) {
            if (!sky || document.hidden || pos >= 0) return;
            frames.push(ms);
            if (frames.length < 50) return;
            measured = true;
            const mid = frames.slice(10).sort((a, b) => a - b)[20];        // the middle one, past the first few (the page still settling)
            if (mid > 30) { sky.less(mid > 45 ? 0.35 : 0.55); if (redraw) redraw(); }
        }
        // Called by the show every frame. The music keeps the time while it plays; without it, a hidden tab waits.
        function tick(ms) {
            let pulse = 0;
            if (!done && !held) {
                if (!measured) measure(ms);
                if (gatePass(pos + ms / 1000, ms)) pos += ms / 1000;
                else pos = gate.at;
                if (playing()) {
                    const off = song.currentTime - pos;
                    if (Math.abs(off) < 0.6) pos += off * 0.15;
                    /* The show fell behind (slow frames, which gain it at most 50ms
                       each): it catches up with the music, which is not sent back
                       (20 Dec 2026, the bug scan: on a slow phone it jumped back every 2.5s). */
                    else if (off > 0) pos = song.currentTime;
                    // It stuck while the show went on (a slow connection): bring it level, but do not keep trying.
                    else if (performance.now() - nudged > 2500) { nudged = performance.now(); song.currentTime = pos; }
                    // The lights beat with the drums.
                    if ((pos >= MUSIC.drop && pos < MUSIC.drumsStop) || (pos >= MUSIC.more + 13.02 && pos < MUSIC.more + HITS[0])) pulse = Math.exp(-((pos - MUSIC.drop) % (60 / MUSIC.bpm)) * 8);
                }
                for (const c of cues.filter((c) => pos >= c.at)) { cues.splice(cues.indexOf(c), 1); c.fn(); }
                if (resting) { resting.left -= ms / 1000; if (resting.left <= 0) finish(); }
                else if (pos >= (at < last ? stops[at + 1].start : theEnd)) go(at + 1, true);
            }
            if (sky) sky.draw(ms / 1000, pulse);
            return pulse;
        }
        function finish() {
            if (done) return;
            done = true; F.end(); bringBack();
            if (sky && !starry) sky.fall();
            if (bangs) bangs.level(0, 0.2);
            if (voices) voices.level(0, 0.2);
            hushSong();
        }
        function closed() {
            // Its entry taken back, if it is still the one we are on; the homepage's own address once that has landed.
            removeEventListener("popstate", onPop);
            if (pushedEntry && history.state && history.state.xpShow) { addEventListener("popstate", () => leaveAddress(), { once: true }); history.back(); }
            else leaveAddress();
            /* Whatever else the day has, as the window's X does (20 Dec 2026, the
               bug scan): come by /review2026 on Christmas Day, the message never
               opened on that visit once Start was pressed. */
            if (!waiting) waiting = setTimeout(() => (drafting ? followDraft("review") : look()), Math.max(1200, conf.wait * 1000));
            if (!done) { bringBack(); if (song) song.pause(); }
            done = true;
            if (air) { if (bangs) bangs.close(); else air.close(); }
            showEscape = null;
            if (session) try { session.type = was || "auto"; } catch (e) { /* as it was */ }
            if (awake && awake.release) awake.release().catch(() => {});
            awake = null;
            if (media) { onMedia(false); try { media.metadata = null; media.playbackState = "none"; } catch (e) { /* gone with the page */ } }
            if (full) { document.removeEventListener("fullscreenchange", fsShown); document.removeEventListener("webkitfullscreenchange", fsShown); }
            // Full screen only if the show asked for it: one the visitor was in already stays.
            if (wentFull && fsNow()) { const x = document.exitFullscreen || document.webkitExitFullscreen; if (x) Promise.resolve(x.call(document)).catch(() => {}); }
            clearGate();
            if (sky) sky.stop();
            document.removeEventListener("keydown", key, true); document.removeEventListener("visibilitychange", sing);
            if (!had) document.body.classList.remove("modal-open");
            if (back && back.isConnected && back !== document.body) back.focus({ preventScroll: true });
        }
        // The arrow keys still step through it.
        // Escape shuts the menu first, if it is out.
        const escape = () => { if (ctl.classList.contains("is-open")) { fold(false); opener.focus({ preventScroll: true }); } else finish(); };
        function key(e) {
            if (e.target === bar && /^(Arrow|Home|End|Page)/.test(e.key)) { e.stopPropagation(); return; }
            const act = { Escape: escape, ArrowRight: () => go(at + 1), ArrowLeft: () => go(at - 1) }[e.key];
            if (act) { e.preventDefault(); e.stopPropagation(); act(); return; }
            if (e.key !== "Tab") return;
            // Kept count of here: the site's own windows may already have moved the focus by now.
            // Less the menu's, while it is shut.
            const can = tabs.filter((t) => !t.closest("[inert]"));
            e.preventDefault(); tab = tab < 0 && e.shiftKey ? can.length - 1 : (tab + (e.shiftKey ? -1 : 1) + can.length) % can.length; can[tab].focus();
        }
        document.body.classList.add("modal-open");
        /* BACK CLOSES IT (21 Dec 2026, the owner's yes to idea 35), as
           Fallin' Furni's window does: the show pushes an entry for the
           phone's or the browser's Back to take away, rather than Back
           leaving the page. Closed any other way, it takes the entry back
           itself (closed, above), so the history is as it was. */
        let pushedEntry = false;
        if (!(history.state && history.state.xpShow)) { try { history.pushState(Object.assign({}, history.state, { xpShow: 1 }), ""); pushedEntry = true; } catch (e) { /* Back leaves the page, then */ } }
        const onPop = () => { if (!done && !(history.state && history.state.xpShow)) finish(); };
        addEventListener("popstate", onPop);
        /* Heard on an iPhone set to silent, as the music is: without it the
           countdown, before the music starts, was not (20 Dec 2026, the bug scan; Safari 16.4 on). */
        const session = navigator.audioSession, was = session && session.type;
        if (session) try { session.type = "playback"; } catch (e) { /* as it was */ }
        showEscape = { el: stage, press: escape };
        document.addEventListener("keydown", key, true); document.addEventListener("visibilitychange", sing);
        stage.focus({ preventScroll: true });
        fetchPic(RAT); if (more) fetchPic(EC);
        fetchPics(R, 0, 2);       // the first scenes now, for the loading gate; the rest four scenes ahead as it goes
        if (song) level();
        fetchHeads(R);
        overture(); sing();
    }

    // ---------- the fireworks ----------
    /* One canvas over the whole page, on a night sky that fades in and out
       with it so they show on a light page too. Drawn in square sparks, as
       the site's art is. By themselves they last about nine seconds, presses
       go through to the page, and the first one (or Escape) ends them; none
       at all for a visitor who asks for less motion.

       With `by` (the review, above) they go on until told to end, and are
       told what to do: rate() how often a rocket goes up by itself (and whether only at the
       edges, clear of a picture, and how big), beams() how bright the
       searchlights are and how many of them (6 is all), lamps() their colours, upright() stills them, pop() a burst with no rocket, at() one
       to a place and what to do when it bursts, write() words in sparks, and
       release() lets those fall. */
    const COLOURS = [[255, 74, 90], [82, 224, 110], [255, 206, 70], [120, 200, 255], [255, 255, 255], [255, 140, 56], [255, 128, 210]];
    const SHOW_FOR = 6600, MOST = 4800;
    /* The themed skies (fireworks' sky(), below), each drawn on the fireworks'
       canvas behind its searchlights: draw(ctx, layer, w, h, dt, by), with
       layer.a from 0 to 1 as it fades in and out, layer.t its own clock and
       layer.own its own things. Square pixels, as the site's art is. */
    const SKIES = true;
    const skyRnd = (a, b) => a + Math.random() * (b - a);
    const skyArt = {};
    const glowOf = (key, rgb, stops) => skyArt[key] || (skyArt[key] = (() => {
        const c = el("canvas"); c.width = c.height = 64; const q = c.getContext("2d"), g = q.createRadialGradient(32, 32, 0, 32, 32, 32);
        stops.forEach(([at, alpha]) => g.addColorStop(at, `rgba(${rgb},${alpha})`)); q.fillStyle = g; q.fillRect(0, 0, 64, 64); return c;
    })());
    // An aurora's curtain, one colour: bright along its foot, fading up into the night.
    const curtainOf = (rgb) => skyArt["curtain" + rgb] || (skyArt["curtain" + rgb] = (() => {
        const c = el("canvas"); c.width = 1; c.height = 128; const q = c.getContext("2d"), g = q.createLinearGradient(0, 0, 0, 128);
        g.addColorStop(0, `rgba(${rgb},0)`); g.addColorStop(0.5, `rgba(${rgb},0.25)`); g.addColorStop(0.88, `rgba(${rgb},1)`); g.addColorStop(0.94, `rgba(${rgb},0.55)`); g.addColorStop(1, `rgba(${rgb},0)`);
        q.fillStyle = g; q.fillRect(0, 0, 1, 128); return c;
    })());
    const BAT = [
        ["X.............X", "XX...........XX", ".XXX..X.X..XXX.", "..XXXXXXXXXXX..", "....XXXXXXX....", "......X.X......"],
        [".....X...X.....", "...XXXXXXXXX...", ".XXXXXXXXXXXXX.", "XXX...XXX...XXX", "X.............X", "..............."],
        ["......X.X......", "....XXXXXXX....", "..XXXXXXXXXXX..", ".XXX..XXX..XXX.", "XX...........XX", "X.............X"]
    ];
    const SKY_ART = {
        /* Frostmere: three curtains of green, teal and violet, drifting and
           rippling across the top of the sky. Drawn small and spread out
           smoothly over the window, so there are no strips in it (21 Dec 2026, the owner's). */
        aurora: { draw(ctx, L, w, h) {
            const o = L.own, cols = 320, rows = 180;
            if (!o.c) { o.c = el("canvas"); o.c.width = cols; o.c.height = rows; o.q = o.c.getContext("2d"); }
            const q = o.q, t = L.t;
            q.globalCompositeOperation = "source-over"; q.clearRect(0, 0, cols, rows); q.globalCompositeOperation = "lighter";
            const BANDS = [["90,255,170", 0.15, 0.07, 3.1, 0.22, 0.32, 0.62, 0], ["70,200,255", 0.09, 0.05, 5.3, -0.16, 0.24, 0.42, 2], ["176,120,255", 0.21, 0.04, 7.9, 0.29, 0.18, 0.3, 4]];
            for (const [rgb, y, amp, f, sp, tall, most, k] of BANDS) {
                const art = curtainOf(rgb);
                for (let x = 0; x < cols; x++) {
                    const u = x / cols;
                    const top = rows * (y + amp * Math.sin(u * f + t * sp + k) + 0.02 * Math.sin(u * f * 3.1 - t * 0.5 + k)) - rows * tall * 0.6;
                    const high = rows * tall * (0.75 + 0.25 * Math.sin(u * 7 + t * 0.6 + k));
                    q.globalAlpha = most * (0.55 + 0.3 * Math.sin(u * 9 - t * 0.9 + k * 2) + 0.15 * Math.sin(u * 23 + t * 0.4 + k)) * Math.min(1, u * 5, (1 - u) * 5);
                    q.drawImage(art, x, top, 1, high);
                }
            }
            ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = L.a; ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high";
            ctx.drawImage(o.c, 0, 0, w, h);
        } },
        /* Halloween: bats of lights, as the drones are (21 Dec 2026, the owner's:
           no moon), flapping across the sky in orange and purple. */
        halloween: { draw(ctx, L, w, h, dt) {
            if (!L.own.bats) L.own.bats = Array.from({ length: w < 600 ? 5 : 8 }, (x, i) => ({ x: skyRnd(-0.1, 1.1), y: skyRnd(0.06, 0.4), v: skyRnd(0.035, 0.065) * (Math.random() > 0.5 ? 1 : -1), p: skyRnd(0, 6.28), s: skyRnd(0.75, 1.25), f: skyRnd(6, 8.5), c: i % 3 === 2 ? "176,96,255" : "255,140,40" }));
            ctx.globalCompositeOperation = "lighter";
            for (const b of L.own.bats) {
                b.x += b.v * dt; if (b.x > 1.15) b.x = -0.15; if (b.x < -0.15) b.x = 1.15;
                const cell = Math.max(3, 4.2 * b.s * Math.min(1.4, w / 900 + 0.45)), wing = Math.floor(L.t * b.f + b.p) % 4, art = BAT[wing === 3 ? 1 : wing];
                const x0 = b.x * w, y0 = (b.y + 0.02 * Math.sin(L.t * 1.6 + b.p)) * h, glow = glowOf("bat" + b.c, b.c, [[0, 0.9], [0.3, 0.35], [1, 0]]);
                art.forEach((row, j) => { for (let i = 0; i < row.length; i++) if (row[i] === "X") {
                    const x = x0 + (b.v < 0 ? 14 - i : i) * cell, y = y0 + j * cell;
                    ctx.globalAlpha = L.a * 0.85; ctx.drawImage(glow, x - cell * 1.1, y - cell * 1.1, cell * 2.2, cell * 2.2);
                    ctx.globalAlpha = L.a; ctx.fillStyle = "rgb(255,236,210)"; ctx.fillRect(x - cell * 0.16, y - cell * 0.16, cell * 0.32, cell * 0.32);
                } });
            }
        } }
    };
    let show = null;
    function fireworks(by) {
        if (show || (reduceMq.matches && !by)) return;
        const box = el("div", "xp-fireworks" + (by ? " is-review" : "")), cv = el("canvas"), still = !!(by && by.still);
        cv.setAttribute("aria-hidden", "true"); box.appendChild(cv);
        if (by) box.appendChild(by.stage);
        document.body.appendChild(box);
        const ctx = cv.getContext("2d");
        let w = 0, h = 0, frame = 0, last = 0, t = 0, next = 0, every = 140, sides = false, big = 1, finale = false, over = false;
        const size = () => { w = cv.width = innerWidth; h = cv.height = innerHeight; if (by && show) by.size(); if (show && by) hang(); };
        size();
        const rnd = (a, b) => a + Math.random() * (b - a), pick = (a) => a[Math.floor(Math.random() * a.length)];
        const rockets = [], sparks = [], flashes = [];
        let words = [];
        // A soft round glow in each colour, drawn once.
        const glows = COLOURS.map(([r, g, b]) => {
            const c = el("canvas"); c.width = c.height = 128; const q = c.getContext("2d"), gr = q.createRadialGradient(64, 64, 0, 64, 64, 64);
            gr.addColorStop(0, `rgba(${r},${g},${b},.32)`); gr.addColorStop(.35, `rgba(${r},${g},${b},.15)`); gr.addColorStop(1, `rgba(${r},${g},${b},0)`);
            q.fillStyle = gr; q.fillRect(0, 0, 128, 128); return c;
        });
        const css = COLOURS.map((c) => "rgb(" + c.join(",") + ")");
        const scale = () => Math.max(0.6, Math.min(1.25, Math.min(w, h) / 760));

        // to: { y, G, then }, for a rocket sent somewhere.
        function launch(x, to) {
            if (still) { if (to && to.then) to.then(); return; }
            const G = (to && to.G) || 620, top = to ? to.y : rnd(h * 0.1, h * 0.5), vy = -Math.sqrt(2 * G * Math.max(60, h - top));
            rockets.push({ x: x != null ? x : sides && w > 700 ? (Math.random() > 0.5 ? rnd(w * 0.03, w * 0.16) : rnd(w * 0.84, w * 0.97)) : rnd(w * 0.06, w * 0.94), y: h + 4, vx: to ? 0 : rnd(-40, 40), vy, G, c: Math.floor(Math.random() * COLOURS.length), then: to && to.then });
        }
        const volley = () => { const n = w < 600 ? 6 : 12; for (let i = 0; i < n; i++) launch(w * (i + 0.5) / n); };
        /* The searchlights ("More lights shining from the bottom of the page
           ... in different colours. to the music"): a row of them along the
           foot of the window. They swing to a new place on the beat, trade
           colours on the bar, take up a new dance every four bars, and are as
           bright as the part of the music they follow (BEATS): the outer ones
           the bass, the next the middle, the inner ones the treble. Each
           change is eased and none goes dark between beats, so the row never
           flashes. */
        const LAMPS = [[255, 52, 84], [255, 138, 34], [255, 206, 60], [60, 236, 110], [40, 214, 240], [64, 112, 255], [160, 76, 255], [255, 70, 196],
            // Greens, for Liminal Labyrinth (21 Dec 2026, the owner's): emerald, mint, lime and a sea green, beside 3 above.
            [24, 190, 92], [130, 255, 170], [170, 250, 90], [40, 200, 160]];
        const TURNS = [[7, 5], [4, 2], [3, 6], [1, 5, 1, 7], [4, 7], [2, 6], [0, 2], [3, 5]], row = [];
        let lampsOf = null, slim = 1, slimTo = 1, lit = [0, 0, 0], asked = [0, 6], up = false, raised = 0;      // up: all pointing straight up, barely drifting, and steady; raised: how far there they are, 0 to 1
        function hang() {
            const n = w < 600 ? 8 : 14;
            if (row.length === n) return;
            row.length = 0;
            for (let i = 0; i < n; i++) row.push({ u: (i - (n - 1) / 2) / ((n - 1) / 2), in: Math.min(i, n - 1 - i) / (n / 2), now: 0, to: 0 });
            beams(...asked);
        }
        function beams(level, n = 6) { asked = [level, n]; for (const b of row) b.to = b.in < n / 6 ? level : 0; }
        const beamArt = {};
        const beamOf = (c) => beamArt[c] || (beamArt[c] = (() => {
            const b = el("canvas"); b.width = 96; b.height = 256; const q = b.getContext("2d"), im = q.createImageData(96, 256), [r, g, bl] = LAMPS[c];
            for (let y = 0; y < 256; y++) for (let x = 0; x < 96; x++) {
                const up = 1 - y / 255, half = 0.07 + 0.93 * up, off = Math.abs((x - 47.5) / 48) / half, i = (y * 96 + x) * 4, hot = Math.max(0, 1 - up * 5) * 90 * (1 - Math.min(1, off));
                im.data[i] = r + hot; im.data[i + 1] = g + hot; im.data[i + 2] = bl + hot;
                im.data[i + 3] = off >= 1 ? 0 : 255 * Math.pow(1 - off * off, 2) * Math.pow(1 - up, 1.2) * (0.5 + 0.3 * (1 - half));
            }
            q.putImageData(im, 0, 0);
            const g2 = el("canvas"); g2.width = g2.height = 96; const p = g2.getContext("2d"), gr = p.createRadialGradient(48, 48, 0, 48, 48, 48);
            gr.addColorStop(0, `rgba(${LAMPS[c]},.6)`); gr.addColorStop(0.4, `rgba(${LAMPS[c]},.2)`); gr.addColorStop(1, `rgba(${LAMPS[c]},0)`); p.fillStyle = gr; p.fillRect(0, 0, 96, 96);
            return { beam: b, foot: g2 };
        })());
        // Where lamp i leans on beat b, and how much of its light it has.
        const DANCES = [
            (b, i, u) => [u * (b % 4 < 2 ? 0.72 : 0.12), 1],                                                        // the fan opens and shuts
            (b, i, u) => [0.5 * Math.sin(b * Math.PI / 8) - u * 0.15, (i + b) % 4 === 0 ? 1 : 0.5],                  // all together, a light running along them
            (b, i) => [(i + (b >> 1)) % 2 ? 0.44 : -0.44, 1],                                                        // crossing swords
            (b, i, u) => [0.52 * Math.sin(b * Math.PI / 4 + u * 3), (Math.round(Math.abs(u) * 3) + 4 - b % 4) % 4 === 0 ? 1 : 0.55]   // a wave, lit from the middle out
        ];
        const dance = (b, i, u) => DANCES[((b >> 4) % 4 + 4) % 4](b, i, u);
        // Drawn a third of the size and then made larger: they are soft anyway, and it is far less work for a slow machine.
        const air = el("canvas"), lc = air.getContext("2d"), LESS = 3;
        function searchlights(dt) {
            const aw = Math.ceil(w / LESS), ah = Math.ceil(h / LESS);
            if (air.width !== aw || air.height !== ah) { air.width = aw; air.height = ah; }
            lc.setTransform(1, 0, 0, 1, 0, 0); lc.globalAlpha = 1; lc.clearRect(0, 0, aw, ah); lc.scale(1 / LESS, 1 / LESS); lc.globalCompositeOperation = "lighter";
            const beat = Math.max(0, (by.clock() - 0.27) * MUSIC.bpm / 60), since = Math.round((MUSIC.drop - 0.27) * MUSIC.bpm / 60);
            raised = Math.max(0, Math.min(1, raised + (up ? dt / 3.2 : -dt / 0.7)));
            const drift = by.clock() * 0.22, rise = raised * raised * (3 - 2 * raised), mix = (a, b) => a + (b - a) * rise, b = Math.floor(beat) - since, k = Math.min(1, (beat % 1) * 1.7), e = k * k * (3 - 2 * k), bar = Math.floor(b / 4), k2 = Math.min(1, ((beat - since) / 4 - bar) * 3.2);
            lit = lit.map((v, j) => { const to = (+BEATS[j][Math.floor(beat)] || 0) / 9; return v + (to - v) * Math.min(1, dt * (to > v ? 12 : 5)); });
            const cols = (n) => lampsOf || TURNS[((n >> 2) % TURNS.length + TURNS.length) % TURNS.length], colour = (i, n) => { const c = cols(n); return c[(((i + n) % c.length) + c.length) % c.length]; };
            slim += (slimTo - slim) * Math.min(1, dt * 2.5);      // narrower or wider over a moment, not at once
            const long = Math.hypot(w, h) * 0.98, wide = Math.max(90, long * 0.15) * slim, foot = Math.max(120, long * 0.17) * (0.5 + 0.5 * slim);
            row.forEach((p, i) => {
                p.now += (p.to - p.now) * Math.min(1, dt * 1.8);
                if (p.now < 0.01) return;
                const [a0, g0] = dance(b - 1, i, p.u), [a1, g1] = dance(b, i, p.u), x = w * (0.5 + p.u * 0.49), out = Math.abs(p.u);
                const loud = lit[out > 0.66 ? 0 : out > 0.33 ? 1 : 2], on = p.now * mix((g0 + (g1 - g0) * e) * (0.5 + 0.5 * loud), 0.75), lean = mix(a0 + (a1 - a0) * e, 0.07 * Math.sin(drift + i * 0.8));
                // On the way up each one's colour turns slowly into its next; otherwise they trade on the bar.
                const was = up ? p.had : colour(i, bar - 1), is = colour(i, up ? 0 : bar), turn = up ? rise : k2;
                if (!up) p.had = k2 > 0.5 ? is : was;
                for (const [c, part] of was == null || was === is || turn >= 1 ? [[is, 1]] : [[was, 1 - turn], [is, turn]]) {
                    const art = beamOf(c);
                    lc.globalAlpha = Math.min(1, on * part); lc.drawImage(art.foot, x - foot / 2, h - foot * 0.42, foot, foot);
                    lc.save(); lc.translate(x, h + 24); lc.rotate(lean); lc.drawImage(art.beam, -wide / 2, -long, wide, long); lc.restore();
                }
            });
            ctx.globalAlpha = 1; ctx.drawImage(air, 0, 0, aw * LESS, ah * LESS);
        }
        /* THEMED SKIES (20 Dec 2026, the owner's yes to idea 5, "be prepared to
           revert"): behind a scene, a sky of its own. An aurora over Frostmere,
           bats at Halloween. (21 Dec 2026, his notes: the moon,
           the Alhambra's lanterns and Liminal's flicker went; Liminal has narrow green searchlights instead, beams:.) Each fades in with
           its scene and out with it; none flashes. The scene's cards say which
           (sky:, in REVIEW). To take them out, set SKIES to false. */
        const layers = {};          // name: { a: how much of it is up, to: where it is going, t: its own clock }
        let skyAsked = null;
        function sky(name) {
            skyAsked = SKIES && name && SKY_ART[name] ? name : null;
            for (const k in layers) layers[k].to = 0;
            if (skyAsked) (layers[skyAsked] || (layers[skyAsked] = { a: 0, to: 0, t: 0, own: {} })).to = 1;
        }
        function skies(dt) {
            for (const k in layers) {
                const L = layers[k];
                L.a += Math.sign(L.to - L.a) * Math.min(Math.abs(L.to - L.a), dt / 1.6); L.t += dt;
                if (L.a <= 0 && !L.to) { if (SKY_ART[k].off) SKY_ART[k].off(L, by); delete layers[k]; continue; }
                ctx.save(); SKY_ART[k].draw(ctx, L, w, h, dt, by); ctx.restore();
            }
        }
        function burst(x, y, c) {
            const k = scale() * big, n = Math.random(), kind = n < 0.03 ? "star" : n < 0.11 ? "ring" : n < 0.27 ? "willow" : n < 0.5 ? "two" : "ball", c2 = (c + 1 + Math.floor(Math.random() * (COLOURS.length - 1))) % COLOURS.length;
            flashes.push({ x, y, c, r: 300 * k, life: 0.75, age: 0 });
            if (by && by.bang) by.bang(Math.max(-1, Math.min(1, x / w * 2 - 1)), big);
            const spark = (a, v, col, life, drag, fall) => { if (sparks.length < MOST) sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, c: col, age: 0, life: life * rnd(0.8, 1.15), drag, fall, s: Math.random() > 0.7 ? 4 : 3, tw: Math.random() > 0.6 }); };
            const turn = rnd(0, 6.28);
            if (kind === "ring") {
                for (let i = 0; i < 80; i++) spark(turn + i / 80 * 6.283, 330 * k, c, 1.3, 1.9, 90);
                for (let i = 0; i < 60; i++) spark(rnd(0, 6.283), rnd(20, 170) * k, c2, 1.1, 1.9, 90);
            } else if (kind === "willow") {
                for (let i = 0; i < 150; i++) spark(rnd(0, 6.283), Math.sqrt(Math.random()) * 300 * k, 2, 2.1, 1.5, 150);
            } else if (kind === "star") {
                for (let i = 0; i < 120; i++) { const a = i / 120 * 6.283, p = Math.abs(((a * 5 / 6.283) % 1) - 0.5) * 2; spark(turn + a, (150 + 230 * p) * k, c, 1.35, 1.9, 80); }
            } else {
                for (let i = 0; i < 170; i++) { const r = Math.sqrt(Math.random()); spark(rnd(0, 6.283), r * 380 * k, kind === "two" && r < 0.6 ? c2 : c, 1.5, 1.9, 110); }
            }
        }
        // Words in sparks, filling the box given: each flies out from the middle to its own place and twinkles there.
        function write(text, r) {
            const c = el("canvas"); c.width = Math.max(1, Math.round(r.width)); c.height = Math.max(1, Math.round(r.height));
            const q = c.getContext("2d", { willReadFrequently: true });
            q.font = "900 100px Montserrat, sans-serif";
            q.font = `900 ${Math.floor(Math.min(c.height * 1.2, 100 * c.width * 0.96 / q.measureText(text).width))}px Montserrat, sans-serif`;
            q.textAlign = "center"; q.textBaseline = "middle"; q.fillText(text, c.width / 2, c.height * 0.54);
            const d = q.getImageData(0, 0, c.width, c.height).data, gap = c.width > 420 ? 7 : 5;
            for (let y = 0; y < c.height; y += gap) for (let x = 0; x < c.width; x += gap) if (d[(y * c.width + x) * 4 + 3] > 120)
                words.push({ x: r.left + x, y: r.top + y, fx: r.left + c.width / 2, fy: r.top + c.height / 2, age: -rnd(0, 0.25), go: rnd(0.6, 1), c: Math.random() > 0.82 ? 4 : 2, s: gap - 2, p: rnd(0, 6.28) });
        }
        function release() {
            for (const p of words) if (p.age > 0.2 && sparks.length < MOST) sparks.push({ x: p.x, y: p.y, vx: rnd(-40, 40), vy: rnd(-60, 20), c: p.c, age: 0, life: rnd(0.5, 1.1), drag: 1, fall: 260, s: p.s, tw: true });
            words = [];
        }

        function end() {
            if (over) return;
            over = true;
            box.classList.add("is-going");
            setTimeout(stop, 700);
        }
        function stop() {
            cancelAnimationFrame(frame); removeEventListener("resize", size);
            document.removeEventListener("pointerdown", early, true); document.removeEventListener("keydown", key, true);
            box.remove(); show = null;
            if (by) by.gone();
        }
        // Not the second half of a double press on the button itself.
        const early = () => { if (t > 900) end(); };
        const key = (e) => { if (e.key === "Escape") end(); };

        function step(now) {
            frame = requestAnimationFrame(step);
            /* At most about 60 a second (20 Dec 2026, idea 31): a 120 or 144Hz
               screen drew every frame it was offered, twice the work for nothing
               anybody sees. A frame too soon after the last is skipped. */
            if (last && now - last < 12) return;
            const ms = last ? Math.min(50, now - last) : 16, dt = ms / 1000; last = now; t += ms;
            if (document.documentElement.classList.contains("hallway-open")) { stop(); return; }
            // While it fades too: its clock has stopped (done), and the lights are falling.
            if (by) by.tick(ms);
            if (still) return;
            if (!over && !(by && by.held()) && (by || t < SHOW_FOR) && t >= next) { launch(); if (!by && Math.random() > 0.6) launch(); next = t + every * rnd(0.65, 1.35) * (w < 600 ? 1.7 : 1); }
            if (!by && !over && !finale && t >= SHOW_FOR) { finale = true; volley(); }

            ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1; ctx.clearRect(0, 0, w, h);
            if (by) skies(dt);
            ctx.globalCompositeOperation = "lighter";
            if (by) searchlights(dt);
            /* The glows share one brightness between them, and each comes up
               over a moment: bursts landing together added up to a white
               flash across the page, which is no good for anyone and unsafe
               for some. */
            const dim = Math.min(1, 2 / Math.max(1, flashes.length));
            for (let i = flashes.length - 1; i >= 0; i--) {
                const f = flashes[i]; f.age += dt;
                if (f.age >= f.life) { flashes.splice(i, 1); continue; }
                ctx.globalAlpha = dim * Math.min(1, f.age / 0.15) * (1 - f.age / f.life); ctx.drawImage(glows[f.c], f.x - f.r, f.y - f.r, f.r * 2, f.r * 2);
            }
            for (let i = rockets.length - 1; i >= 0; i--) {
                const r = rockets[i]; r.vy += r.G * dt; r.x += r.vx * dt; r.y += r.vy * dt;
                if (r.vy > -60) { rockets.splice(i, 1); burst(r.x, r.y, r.c); if (r.then) r.then(); continue; }
                ctx.fillStyle = "#ffe9b0";
                for (let j = 0; j < 7; j++) { ctx.globalAlpha = 1 - j / 7; ctx.fillRect(Math.round(r.x - r.vx * j * 0.012), Math.round(r.y - r.vy * j * 0.012), 3, 3); }
            }
            for (const p of words) {
                p.age += dt;
                if (p.age < 0) continue;
                const k = Math.min(1, p.age / p.go), e = 1 - Math.pow(1 - k, 3);
                ctx.fillStyle = css[p.c]; ctx.globalAlpha = k < 1 ? 0.9 : 0.78 + 0.22 * Math.sin(p.age * 5 + p.p);
                ctx.fillRect(Math.round(p.fx + (p.x - p.fx) * e), Math.round(p.fy + (p.y - p.fy) * e), p.s, p.s);
            }
            // Sparks, each with two fainter ones where it has just been.
            let keep = 0;
            for (let i = 0; i < sparks.length; i++) {
                const p = sparks[i]; p.age += dt;
                if (p.age >= p.life) continue;
                const d = Math.exp(-p.drag * dt); p.vx *= d; p.vy = p.vy * d + p.fall * dt; p.x += p.vx * dt; p.y += p.vy * dt;
                sparks[keep++] = p;
                const left = 1 - p.age / p.life;
                let a = left < 0.5 ? left * 2 : 1;
                if (p.tw && left < 0.45) a *= Math.random();          // a crackle as it dies
                ctx.fillStyle = css[p.c];
                ctx.globalAlpha = a; ctx.fillRect(Math.round(p.x), Math.round(p.y), p.s, p.s);
                ctx.globalAlpha = a * 0.6; ctx.fillRect(Math.round(p.x - p.vx * 0.025), Math.round(p.y - p.vy * 0.025), 3, 3);
                ctx.globalAlpha = a * 0.35; ctx.fillRect(Math.round(p.x - p.vx * 0.055), Math.round(p.y - p.vy * 0.055), 2, 2);
            }
            sparks.length = keep;
            if (finale && !rockets.length && sparks.length < 60) end();
        }
        show = { end };
        if (by) hang();
        addEventListener("resize", size);
        if (!by) { document.addEventListener("pointerdown", early, true); document.addEventListener("keydown", key, true); }
        const n = by ? 0 : w < 600 ? 3 : 6;
        for (let i = 0; i < n; i++) launch(w * (i + 0.5) / n + rnd(-40, 40));
        next = 450;
        frame = requestAnimationFrame(step);
        return { end, volley, write, release, sky, rate: (ms, edges, size) => { every = ms; sides = !!edges; big = size || 1; next = t + ms * rnd(0.3, 1); },
            pop: (x, y) => { if (!still) burst(x, y, Math.floor(Math.random() * COLOURS.length)); }, beams, upright: (on) => { up = on; }, lamps: (list) => { lampsOf = list || null; }, narrow: (on) => { slimTo = on ? 0.42 : 1; }, at: (x, y, then) => launch(x, { y, G: 2300, then }) };
    }

    // ---------- shown by itself ----------
    let waiting = 0;
    function look() {
        clearTimeout(waiting); waiting = 0;
        if (drafting || !onPage()) return;
        const d = today(), kind = next(d);
        if (!kind || ui) return;
        if (show || !clear()) { waiting = setTimeout(look, 700); return; }
        // A page left open a while asks the Warren's switches again before it opens anything.
        if (Date.now() - askedAt > 3e5) { askedAt = Date.now(); switches().then((s) => { take(s); look(); }); return; }
        // The picture and the lights first, so it opens whole; then looked at once more.
        const pic = new Image(); pic.src = picOf(kind);
        Promise.all([pic.decode().catch(() => {}), conf.lights ? festoonArt() : 0, document.fonts ? document.fonts.load("700 29px Caveat").catch(() => {}) : 0]).then(() => {
            if (ui) return;
            if (show || !clear()) { clearTimeout(waiting); waiting = setTimeout(look, 700); return; }
            if (next(d) !== kind) { look(); return; }
            remember(kind, d);
            open(kind);
        });
    }
    // /review2026: its window, once the page is up. And the Warren's Preview, the same way.
    function arriveByLink() {
        if (window.PageMeta) window.PageMeta.set("review2026", "Our 2026 in Review | Maze Rats", "https://mazerats.net/review2026");
        ready.then(() => whenUp("review"));
    }
    function whenUp(kind) {
        const t0 = Date.now(), loader = document.getElementById("site-loader");
        (function wait() {
            if (ui) return;
            if (show || (loader && loader.isConnected && isUp(loader) && Date.now() - t0 < 15000)) { setTimeout(wait, 200); return; }
            if (kind === "review") remember("review", today());
            open(kind);
        })();
    }
    // A Christmas message's Preview goes on to the Year in Review's window where visitors' would: on one of its days, and it is on.
    function followDraft(kind) {
        const m = conf.messages[kind], on = (s) => Festive.queue(conf, new Date(conf.messages.review.year, s.slice(0, 2) - 1, +s.slice(3), 12)).includes("review");
        if (kind !== "review" && (on(m.from) || on(m.to))) whenUp("review");
    }
    /* In the site's own front-window rule (22 Dec 2026, the bug scan): with the console open behind, Escape shut that, unseen,
       and left the window or the show in front up. */
    if (window.EscapeLayers) EscapeLayers.register({ elements: () => (showEscape ? [showEscape.el] : ui ? [ui.overlay] : []), close: () => (showEscape ? showEscape.press() : shut()) });
    window.XmasPopup = { open, close: shut, fireworks, review: celebrate, look, arrive: arriveByLink };
    const begin = () => { if (drafting) whenUp(drafting); else ready.then(() => { waiting = setTimeout(look, Math.max(900, conf.wait * 1000)); }); };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", begin, { once: true }); else begin();
})();
