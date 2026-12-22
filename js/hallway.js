/* The Hallway on the homepage (6 Nov 2026).

   HOW IT OPENS. From the menu tab, with no new page: the archive slides up out
   of the way, the fellow fansites down, the footer settles at the foot of the
   screen, and the hallway fills the space between the top bar and the footer.
   The same again backwards when you leave, by the entrance, the Leave button
   or the browser's Back. Its address is /hallway, and arriving there straight
   away shows the hallway with nothing to watch slide.

   WHO GETS IN. The Warren's switch, settings.hallwayState:
     hidden        no menu row; the address goes back to the archive
     coming-soon   a screen saying so
     maintenance   a screen saying so
     live          everybody walks it
   An admin the server has vouched for walks it in EVERY state, with a small
   label saying what visitors get. This is the same front-door check as Scout's
   Trail's: it decides what the site offers, it isn't a lock on the art.

   THE WALK ITSELF is the hallway editor's own code on its own page, in a frame
   (assets/hallway/app/play.html, made by tools/hallway-editor/publish.js), with
   the pictures drawn ahead of time. So what's walked here is pixel for pixel
   what was laid out, and it only changes when a new version is published. As
   with Fallin' Furni, nothing of it is fetched until it's opened. */
(function () {
    "use strict";
    const PATH = /^\/hallway\/?$/;
    const PLAY = "/assets/hallway/app/play.html";
    const NOTES = {
        "coming-soon": ["The Hallway", "The hallway isn't open yet. Soon you'll be able to walk the archive, door by door."],
        maintenance: ["The Hallway", "The hallway is closed for a little while. Back soon."]
    };
    const LABELS = { hidden: "Hidden", "coming-soon": "Coming soon", maintenance: "Maintenance" };
    const root = document.documentElement;
    let stage = null, frame = null, opened = false, opening = false, pushed = false, headWatch = null, closing = 0, openGen = 0;

    const settings = () => (typeof Api !== "undefined" && Api.getSiteSettings) ? Api.getSiteSettings().catch(() => null) : Promise.resolve(null);
    const isAdmin = () => window.hallwayAdminCheck ? Promise.resolve(window.hallwayAdminCheck()).catch(() => false) : Promise.resolve(false);
    /* Only a real answer counts: the fallback settings don't know this switch, so they read as Hidden. */
    /* the Warren's Christmas Hallway switch (29 Nov 2026, his: on or off by hand, off by default; it followed the site's skin before), passed to the page as ?xmas=1 */
    let xmasOn = false;
    const stateOf = s => (s && !s.fromCache && ["coming-soon", "maintenance", "live"].includes(s.hallwayState)) ? s.hallwayState : "hidden";

    /* The hallway fills from the bottom of the top bar to the top of the footer, whatever size they are */
    /* Full screen, whether F11 (the window fills the screen) or the page asking for it: the footer goes (8 Nov 2026, his) */
    const fullNow = () => !!document.fullscreenElement || matchMedia("(display-mode: fullscreen)").matches || (Math.abs(innerHeight - screen.height) <= 1 && Math.abs(innerWidth - screen.width) <= 1);
    document.addEventListener("fullscreenchange", () => place());
    function place() {
        root.classList.toggle("hallway-full", fullNow());
        const head = document.querySelector(".site-header"), foot = document.querySelector("body > .site-footer");
        root.style.setProperty("--hallway-top", Math.max(0, head ? Math.round(head.getBoundingClientRect().bottom) : 0) + "px");
        if (!foot) return;
        /* Measured with its own transform taken out, so this doesn't chase itself */
        const was = getComputedStyle(foot).transform, m = was && was !== "none" ? new DOMMatrixReadOnly(was).m42 : 0, r = foot.getBoundingClientRect(), naturalTop = r.top - m, h = Math.round(r.height);
        root.style.setProperty("--hallway-footer-y", Math.round(innerHeight - h - naturalTop) + "px");
        root.style.setProperty("--hallway-bottom", (innerWidth <= 760 || innerHeight <= 500 ? 0 : h) + "px");
    }

    /* The site's own window (the same classes as every other, so it wears every palette, dark mode and skin) */
    /* the Hallway's own mark (9 Nov 2026, his pick "G3": script Maze Rats tucked into a gold HALLWAY), on its loader and closed screens */
    const logo = (w = 240) => { const i = document.createElement("img"); i.className = "hallway-logo"; i.src = "/assets/img/hallway-logo-" + w + ".png"; i.srcset = "/assets/img/hallway-logo-" + w + ".png 1x, /assets/img/hallway-logo-" + w + "@2x.png 2x"; i.width = w; i.height = w === 420 ? 245 : 140; i.alt = "Maze Rats Hallway"; i.decoding = "async"; i.addEventListener("error", () => i.remove()); return i; };
    function note(title, words) {
        /* a window over the page that has to be answered, so a screen reader is told so and the keyboard starts on it (14 Nov scan) */
        const n = document.createElement("div"); n.className = "modal hallway-note"; n.setAttribute("role", "dialog"); n.setAttribute("aria-modal", "true"); n.setAttribute("aria-labelledby", "hallway-note-title");
        const bar = document.createElement("div"); bar.className = "chrome-titlebar";
        const h = document.createElement("h2"); h.id = "hallway-note-title"; h.textContent = title;
        bar.append(h);      // no close: this window can't be closed, only left by its button (10 Nov 2026, his)
        const frame = document.createElement("div"); frame.className = "chrome-frame";
        const body = document.createElement("div"); body.className = "hallway-note-body";
        const p = document.createElement("p"); p.className = "hallway-note-words"; p.textContent = String(words).replace(/([.!?])\s+(?=[A-Z])/g, "$1\n"); body.appendChild(p);
        const b = document.createElement("button"); b.type = "button"; b.className = "guess-btn guess-btn--lead"; b.textContent = "Back to the archive"; b.addEventListener("click", () => close()); body.appendChild(b);
        /* the fan-site statement, as on the Hallway's own splash, under a rule and quieter than the note (9 Nov 2026, his) */
        /* the splash's notes too, word for word, under a rule, then the fan-site statement (10 Nov 2026, his: they were missing here) */
        for (const [i, t] of ["Maze Rats Hallway is a single player experience, any Habbos you see around the hallways are non-playable characters designed for ambient game mechanics.", "Your Habbo Origins username is only used to show your Habbo's look, and is only remembered on this device."].entries()) { const q = document.createElement("p"); q.className = i ? "hallway-note-small" : "hallway-note-legal"; q.textContent = t; body.appendChild(q); }
        const legal = document.createElement("p"); legal.className = "hallway-note-small"; legal.textContent = "Maze Rats is independent and not affiliated with, sponsored, supported, or endorsed by Sulake Oy or its affiliates. Any Habbo trademarks or intellectual property used here are done so in accordance with the Habbo Fan Site Policy."; body.appendChild(legal);
        frame.appendChild(body); n.append(bar, frame);
        return n;
    }

    /* Behind a closed screen: the hallway as it's published now, whichever copy the walk would use, drawn from the same
       pictures at 3x on whole pixels and centred on the statue. So it can't go out of date, and it follows the statue if that moves. */
    const FN = "/.netlify/functions/hallway", PIC_W = 300, PIC_H = 200, TILE = 512, STOREY = 163, CLOSED_WIDE = 1000;      // PIC_*: the least it draws; CLOSED_WIDE: from here on, 2x
    async function closedPicture(into, gen) {
        /* 5 s at most each: a function that hangs counts as down (15 Nov scan, server 4) */
        const read = url => fetch(url, { cache: "no-cache", ...(AbortSignal.timeout ? { signal: AbortSignal.timeout(5000) } : {}) }).then(r => r.ok ? r.json() : null).catch(() => null);
        const [here, there] = await Promise.all([read("/assets/hallway/manifest.json"), read(FN + "?what=live")]);
        let online = !!(there && there.online), man = online ? there : here; if (!man || !man.tiles) return;
        let map = await read(online ? FN + "?what=map&v=" + encodeURIComponent(man.version || "") : "/assets/hallway/map.json");
        /* the Warren's copy without its map: the deployed copy, as the walk does (play.js, 15 Nov scan, server 3) */
        if ((!map || !Array.isArray(map.levels)) && online && here && here.tiles) { online = false; man = here; map = await read("/assets/hallway/map.json"); }
        if (!map || !Array.isArray(map.levels)) return;
        let at = null;
        for (const l of map.levels) for (const p of l.props || []) if (p.k === "statue") at = { x: p.x + 1, y: p.y + 1, z: l.k * STOREY + 45 };      // on 2 x 2 tiles, about 110px tall: its middle, not its feet
        if (!at && map.entrance) { const e = map.entrance, l = map.levels.find(q => q.id === e.level); at = { x: e.axis === "x" ? e.at + 4 : e.line, y: e.axis === "x" ? e.line : e.at + 4, z: ((l && l.k) || 0) * STOREY + 45 }; }
        if (!at) return;
        /* 2x in a wide window, 1x in a narrow one, so about the same stretch of the hallway shows either way (14 Nov 2026, his; it was 3x
           everywhere), the picture as big as the window needs at that size */
        const K = innerWidth >= CLOSED_WIDE ? 2 : 1, PW = Math.max(PIC_W, Math.ceil(innerWidth / K) + 32), PH = Math.max(PIC_H, Math.ceil(innerHeight / K) + 32);
        const x0 = Math.round((at.x - at.y) * 16 - PW / 2), y0 = Math.round((at.x + at.y) * 8 - at.z - PH * .3);      // the statue a third of the way down, clear above the note (10 Nov scan, live 12: the note covered it)
        const c = document.createElement("canvas"); c.className = "hallway-closed-picture"; c.width = PW; c.height = PH; c.style.width = PW * K + "px"; c.style.height = PH * K + "px"; c.setAttribute("aria-hidden", "true");
        const g = c.getContext("2d"), jobs = [];
        for (let ty = Math.floor(y0 / TILE); ty <= Math.floor((y0 + PH) / TILE); ty++) for (let tx = Math.floor(x0 / TILE); tx <= Math.floor((x0 + PW) / TILE); tx++) {
            const name = man.tiles["dusk|" + tx + "," + ty] || man.tiles["day|" + tx + "," + ty]; if (!name) continue;      // in the evening light (14 Nov 2026, his)
            jobs.push(new Promise(done => { const i = new Image(); i.onload = () => { g.drawImage(i, tx * TILE - x0, ty * TILE - y0); done(); }; i.onerror = done; i.src = online ? FN + "?tile=" + name : "/assets/hallway/tiles/" + name; }));
        }
        await Promise.all(jobs);
        /* Only for the opening that asked: closed and opened again quickly, the same stage is reused, and a late picture
           from the first time stacked on the second's, the faded hallway showing through twice as strong (9 Nov scan, finding 3) */
        if (gen !== openGen || !into.isConnected) return;
        const olds = into.querySelectorAll(".hallway-closed-picture"); if (olds.length) c.classList.add("is-in");      // redrawn for a new size: straight in, no dip to dark and back
        for (const old of olds) old.remove();
        into.prepend(c); void c.offsetWidth; c.classList.add("is-in");
    }
    /* the Hallway's card on its oak plaque above, as the screensaver has it, and the window under it, the two together in the middle and scrolling
       if the screen is short, so nothing is cut off (10 Nov 2026, his: the disclaimer was half hidden) */
    function closedScreen(title, words) { stage.classList.add("is-closed"); const stack = document.createElement("div"); stack.className = "hallway-closed-stack";
        const card = document.createElement("img"); card.className = "hallway-closed-plaque"; card.src = "/assets/img/hallway-plaque-420.png"; card.srcset = "/assets/img/hallway-plaque-420.png 1x, /assets/img/hallway-plaque-420@2x.png 2x"; card.width = 420; card.height = 248; card.alt = "Maze Rats Hallway"; card.addEventListener("error", () => card.replaceWith(logo()));
        stack.append(card, note(title, words)); stage.appendChild(stack); closedPicture(stage, openGen).catch(() => { /* the plain dark is fine */ });
        /* the keyboard on its one button, and Escape leaves as it does (14 Nov scan) */
        const back = stack.querySelector(".hallway-note .guess-btn"); if (back) { try { back.focus({ preventScroll: true }); } catch (e) { /* no focus to give */ } } }
    /* Escape on a closed screen goes back to the archive, as its button does; while walking, the frame has the keyboard and its own Escape */
    addEventListener("keydown", e => { if (e.key === "Escape" && opened && stage && stage.classList.contains("is-closed") && !e.defaultPrevented) { e.preventDefault(); close(); } });
    /* turned or resized, the faded hallway behind a closed screen is drawn again at the new size (and 1x or 2x), replacing the old one (14 Nov scan) */
    let closedResize = 0;
    addEventListener("resize", () => { clearTimeout(closedResize); closedResize = setTimeout(() => { if (opened && stage && stage.classList.contains("is-closed")) closedPicture(stage, openGen).catch(() => { /* keeps the old one */ }); }, 250); });

    function build(instant) {
        openGen++;
        clearTimeout(closing);
        if (!stage) { stage = document.createElement("div"); stage.id = "hallway-stage"; document.body.appendChild(stage); }
        stage.textContent = ""; stage.classList.remove("is-leaving", "is-in", "is-closed");
        root.classList.toggle("hallway-instant", !!instant);
        place();
        root.classList.add("hallway-open");
        /* What's slid away is out of the keyboard's way and a screen reader's too */
        for (const e of document.querySelectorAll("body > main, body > .fellow-fansites")) e.inert = true;
        void stage.offsetWidth;
        stage.classList.add("is-in");
        const head = document.querySelector(".site-header");
        if (head && window.ResizeObserver && !headWatch) { headWatch = new ResizeObserver(place); headWatch.observe(head); }
        addEventListener("resize", place);
    }

    function startWalk(state) {
        /* The site's own loading screen, as the archive opens with (9 Nov 2026, his: "more styled to maze rats website"): the MAZE RATS
           wordmark over the maze, the label in Volter, and the bar that fills in whole blocks (home.html's .site-loader, its classes reused) */
        const load = document.createElement("div"); load.className = "hallway-loader";
        const box = document.createElement("div"); box.className = "site-loader-inner";
        const mark = logo(420); mark.classList.add("hallway-logo-loader");        // the Hallway's mark where the site's wordmark would be
        const words = document.createElement("p"); words.className = "site-loader-label"; words.setAttribute("role", "status"); words.textContent = "LOADING THE HALLWAY";
        const bar = document.createElement("div"); bar.className = "site-loader-track"; const fill = document.createElement("div"); fill.className = "site-loader-fill"; bar.appendChild(fill);
        /* in whole 8px blocks, never half a block, as the site's bar */
        const fillTo = pct => { const inner = bar.clientWidth - 4 || 232; fill.style.width = (pct >= 100 ? inner : Math.min(inner, Math.floor(inner * pct / 100 / 8) * 8)) + "px"; };
        box.append(mark, words, bar); load.appendChild(box); stage.appendChild(load);
        /* arriving straight at /hallway, the site's own loader stood over this one the whole time and a second after (10 Nov scan, live 1): it goes */
        { const site = document.getElementById("site-loader"); if (site) { site.style.transition = "opacity .25s"; site.style.opacity = "0"; setTimeout(() => { site.style.display = "none"; }, 260); } }
        /* It fills as the page says things have arrived, and still creeps on a slow line rather than looking stuck.
           The page can't say anything until its own scripts are in, which is 20 seconds on a slow phone line, so until
           then the bar counts what has arrived in the frame itself: the same count over the same 42 the page uses once
           it's running, so the two agree. Each new arrival is a sign of life for the stall timer below (9 Nov scan, finding 1) */
        const f = frame = document.createElement("iframe");
        let shown = 0, seen = 0; const creep = setInterval(() => {
            try { const n = f.contentWindow.performance.getEntriesByType("resource").length; if (n > seen) { seen = n; f._told = Math.max(f._told || 0, Math.min(.95, n / 42)); f._alive(); } } catch (e) { /* not there yet */ }
            const aim = Math.max(f._told ? f._told * 100 : 0, 24); shown += (aim - shown) * .12; fillTo(shown);
        }, 120);
        /* not open to everyone yet: a DEV MODE pill in the site's top bar, not a note over the hallway (8 Nov, his) */
        if (state !== "live" && !document.querySelector(".hallway-dev-pill")) {
            const pill = document.createElement("span"); pill.className = "header-badge header-state-pill hallway-dev-pill"; pill.textContent = "DEV MODE | HALLWAY";
            pill.title = `${LABELS[state] || state}: only admins can walk it`;
            const after = document.querySelector(".site-header .brand-group .header-badge"), group = document.querySelector(".site-header .brand-group");
            if (after) after.after(pill); else if (group) group.appendChild(pill);
        }
        /* the screensaver's test switches (?ssdebug=1, ?sscap=60, 29 Nov 2026) reach the page inside; nothing else in the address does */
        const sw = new URLSearchParams(); try { const q = new URLSearchParams(location.search); for (const k of ["ssdebug", "sscap", "ssstep", "ssspeed", "ssdim"]) if (/^\d{1,3}$/.test(q.get(k) || "")) sw.set(k, q.get(k)); } catch (e) { /* none */ }
        if (xmasOn) sw.set("xmas", "1");
        f.title = "The Hallway"; f.src = PLAY + (sw.toString() ? "?" + sw : ""); f.allow = "autoplay; fullscreen";
        f.addEventListener("load", () => { f._alive(); try { f.contentWindow.focus(); } catch (e) { /* it asks for the keyboard itself on a click */ } watchCover(f); });
        f.dataset.creep = String(creep);
        const turn = document.createElement("div"); turn.className = "hallway-turn"; turn.textContent = "Turn your phone sideways for more room";
        /* 20 Nov 2026, the scan: the strip sat over an open Menu drawer and hid its last row. It steps out of the way while a drawer or
           window is open in the walk (the page in the frame is ours, so it's watched from here) */
        const watchCover = fr => { try {
            const d = fr.contentDocument; if (!d || !d.body) return;
            const covered = () => turn.classList.toggle("is-covered", !!d.querySelector(".play-menu.is-open, .mr-overlay:not([hidden]), .hw-clue:not([hidden])"));
            let due = false; new MutationObserver(() => { if (due) return; due = true; Promise.resolve().then(() => { due = false; if (turn.isConnected) covered(); }); })
                .observe(d.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["class", "hidden"] });
            covered();
        } catch (e) { /* not ours to look into: the strip just fades as before */ } };
        /* Never stuck: 30 seconds with no sign of life, three minutes in all without "ready", or the page saying it couldn't
           start, gets a note with a way back. The 30 seconds used to count from the start, which on a slow line killed it
           while it was still arriving, every time (9 Nov scan, finding 1) */
        const STALL = 30000, CAP = 180000;
        const trouble = () => { clearInterval(creep); clearTimeout(f._late); clearTimeout(f._cap); if (frame !== f || f.classList.contains("is-ready")) return; load.remove(); f.remove(); closedScreen("The hallway wouldn't open", "Something didn't load. Try again in a little while."); };
        f._alive = () => { clearTimeout(f._late); f._late = setTimeout(trouble, STALL); };
        f._late = setTimeout(trouble, STALL); f._cap = setTimeout(trouble, CAP); f._trouble = trouble;
        f._ready = () => { clearInterval(creep); clearTimeout(f._late); clearTimeout(f._cap); fillTo(100); f.classList.add("is-ready"); setTimeout(() => load.remove(), 450); try { f.focus(); f.contentWindow.focus(); } catch (e) { /* as above */ } };
        /* in only once all of the above is set up (30 Nov 2026, the Warren: "f._alive is not a function" on an iPhone): Safari can fire the
           frame's first load as it goes in, before _alive and watchCover existed */
        stage.appendChild(f); stage.appendChild(turn);
    }

    const HALLWAY_TITLE = "The Maze Rats Hallway | Maze Rats", ARCHIVE_TITLE = "Maze Rats | A Habbo Hotel Maze Room Archive";
    let titleBefore = "";
    /* open: from the menu tab. arrived: already at /hallway, nothing to slide. */
    async function open(arrived) {
        if (opened || opening) return;
        opening = true;
        const s = await settings(), state = stateOf(s), admin = state === "live" ? false : await isAdmin(); xmasOn = !!(s && !s.fromCache && s.hallwayXmas === true);
        opening = false;
        if (state === "hidden" && !admin) {
            if (PATH.test(location.pathname)) { try { history.replaceState(history.state, "", "/home" + location.search + location.hash); } catch (e) { /* stays */ } }
            return;
        }
        opened = true;
        /* The tab's name with it (1 Dec 2026, the bug scan): it stayed the archive's while the Hallway was open, and the Hallway's after
           leaving one arrived at directly. */
        titleBefore = /Hallway/.test(document.title) ? ARCHIVE_TITLE : document.title;
        /* held as the site's windows hold theirs (site.js PageMeta; 22 Dec 2026, the bug scan): having arrived straight at /hallway, an event
           opened from its placard and closed again put the archive's title back on the tab with the Hallway still open */
        if (window.PageMeta) PageMeta.set("hallway", HALLWAY_TITLE, "https://mazerats.net/hallway");
        document.title = HALLWAY_TITLE;
        if (!arrived && !PATH.test(location.pathname)) { try { history.pushState({ hallway: 1 }, "", "/hallway"); pushed = true; } catch (e) { /* no address, still opens */ } }
        else if (history.state && history.state.hallway) pushed = true;      // come back to by Forward: the entry behind it is still the archive
        build(!!arrived);
        if (state === "live" || admin) startWalk(state);
        else { const [t, w] = NOTES[state]; closedScreen(t, w); }
        if (window.Track && Track.event) Track.event("hallway-open", state);
    }

    function close(fromHistory) {
        if (!opened) return;
        opened = false; openGen++;
        if (!fromHistory) {
            if (pushed) { pushed = false; try { history.back(); } catch (e) { /* stays */ } }
            else if (PATH.test(location.pathname)) { try { history.replaceState(history.state, "", "/home" + location.search + location.hash); } catch (e) { /* stays */ } }
        } else pushed = false;
        if (window.PageMeta) PageMeta.restore("hallway");
        if (!window.PageMeta || /Hallway/.test(document.title)) document.title = titleBefore || ARCHIVE_TITLE;
        root.classList.remove("hallway-instant", "hallway-open");
        for (const e of document.querySelectorAll(".hallway-dev-pill")) e.remove();
        /* a closed screen's note on its way out counts as shut for the site's focus trap, or it made the page inert again behind it and
           the keyboard fell back to nothing (15 Nov scan, live L14) */
        if (stage) for (const n of stage.querySelectorAll(".hallway-note")) n.classList.add("closing");
        for (const e of document.querySelectorAll("body > main, body > .fellow-fansites")) e.inert = false;
        /* the keyboard back on the page: the spine if it's built, or the header's first link, or the page itself (15 Nov scan, live L14: it
           was left nowhere after a closed screen, or arriving straight at /hallway before the spine was there) */
        const spine = document.getElementById("side-spine"), main = document.querySelector("body > main"), to = (spine && spine.offsetParent !== null ? spine : null) || document.querySelector(".site-header a[href]") || main;
        if (to) { if (to === main && !main.hasAttribute("tabindex")) main.setAttribute("tabindex", "-1"); try { to.focus({ preventScroll: true }); } catch (e) { /* nowhere to put it */ } }
        if (frame) { clearInterval(+frame.dataset.creep); clearTimeout(frame._late); clearTimeout(frame._cap); }
        removeEventListener("resize", place);
        if (headWatch) { headWatch.disconnect(); headWatch = null; }
        if (stage) {
            stage.classList.add("is-leaving");
            const st = stage;
            closing = setTimeout(() => { st.textContent = ""; st.classList.remove("is-in", "is-leaving"); st.remove(); if (stage === st) stage = null; frame = null; }, 700);
        }
    }

    /* The Back button closes it, as it would a page; Forward brings it back */
    addEventListener("popstate", () => {
        if (opened && !PATH.test(location.pathname)) close(true);
        else if (!opened && PATH.test(location.pathname)) open(true);
    });
    /* What the page in the frame says. Only ours. */
    addEventListener("message", e => {
        if (e.origin !== location.origin || !frame || e.source !== frame.contentWindow || !e.data) return;
        if (e.data.hallway === "progress") { frame._told = Math.max(frame._told || 0, Number(e.data.progress) || 0); if (frame._alive) frame._alive(); }
        if (e.data.hallway === "ready" && frame._ready) frame._ready();
        if (e.data.hallway === "failed" && frame._trouble) frame._trouble();
        if (e.data.hallway === "leave") close();
    });

    window.Hallway = { open: () => open(false), close: () => close(), get isOpen() { return opened; } };
    if (PATH.test(location.pathname)) {
        /* home.js sets the admin check as it starts; this script comes after it */
        if (document.readyState === "loading") addEventListener("DOMContentLoaded", () => open(true)); else open(true);
    }
})();
