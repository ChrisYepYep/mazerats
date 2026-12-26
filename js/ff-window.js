/* Fallin' Furni's window on the homepage (25 Oct 2026, the owner's: "move
   the game into the mazerats website, so it opens as a window on the
   homepage … housed in a window the same style as pura panic's (like the
   console), with a dark mode as well").

   ----------------------------------------------------------------------
   THE GAME IS ITS OWN PAGE, IN A FRAME

   The console window here is Pura Panic's — .console-frame and
   .profile-console-frame, so the border art, the grip, the close box and
   every theme's recolouring come from the site's own rules — and on its
   screen is the game's page, /fallinfurni/play?embed=1, in a frame.

   Why a frame and not the game's script in this page: the game assumes it
   owns its document — keys on `document`, classes on <body>, its own
   fullscreen, its own pause on a hidden tab — and five thousand lines of it
   were measured (22 Sep) to need each of those scoped by hand. In a frame
   every one of them is already scoped. And nothing of the game is fetched
   until the window is opened: the homepage carries this file and nothing
   else.

   Embedded, the page shows its stage and nothing else (html.ff-embed in
   css/fallinfurni.css), and sends its links to the whole tab.

   ----------------------------------------------------------------------
   LOADING

   The window opens at once with "Loading..." and an empty bar on its
   screen, drawn exactly as the game draws its own; the frame stays out of
   sight until the game's page says its loading screen is up (booting),
   and the game's bar carries on from there — the files, then the levels,
   the art and the figure (Boot in js/fallinfurni.js).

   ----------------------------------------------------------------------
   ENLARGE, and the lights

   ENLARGE (25 Oct 2026, the owner's: it "replaces full screen … we'll now
   enlarge the game 2x within the browser page"): the button on the grip,
   the game's own Enlarge buttons on its title and pause menu, or F inside
   the game, doubles the whole window — two times, so the Origins art stays
   sharp, or the most that fits on a screen too small for two. Remembered on
   this browser. The bulb dims the site behind the window and turns
   the frame a deep grey, as Pura Panic's does, remembered on this
   browser.

   ----------------------------------------------------------------------
   ON A PHONE (28 Oct 2026, the owner's: "opening fallin furni on mobile
   should feel as seamless as it does on desktop")

   A phone was sent off to the game's own page, /fallinfurni/play: a new
   page, its own loading, its own idea of the screen. Now it gets this same
   window, opened over the homepage the way it opens on a desk, with the
   frame's chrome taken away (#ff-overlay.is-phone in css/ff-window.css):
   the game fills the screen, scaled to fit it, with a close box in the
   corner. The phone's Back button closes it, as it would close a page.

   Upright, with a game to play, the window shows its own "Turn your screen
   sideways" over the game and the round underneath stands still
   (FFRotateGate in js/fallinfurni.js); the game's page cannot tell, since
   its frame is always 720 x 498 whichever way up the phone is. Its button
   closes the window. Sideways, the first tap asks for fullscreen where the
   browser has it (Android), once per turn of the phone, and never again
   once the player has left it. */
(function () {
    "use strict";

    const GAME_W = 720, GAME_H = 498;
    const FRAME_W = GAME_W + 22 + 2, FRAME_H = GAME_H + 28 + 14 + 2;
    const SRC = "/fallinfurni/play?embed=1";
    const DARK_KEY = "mazerats_ff_dark";
    const BIG_KEY = "mazerats_ff_big";

    let root = null, frame = null, screen = null, iframe = null, dim = null;
    let dark = false, opener = null, scale = 1, big = false;
    let phone = false, rotateShut = false;
    let fitW = 0, fitH = 0;
    // The text box in the game that has the focus, if one has (see fit).
    const typingIn = () => {
        try {
            const el = iframe && iframe.contentDocument && iframe.contentDocument.activeElement;
            return el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA") ? el : null;
        } catch (e) { return null; }
    };

    const isOpen = () => Boolean(root && root.classList.contains("open"));

    // A finger and a short edge under 600: what the homepage sent to the game's page before.
    const isPhone = () => {
        try {
            return window.matchMedia("(pointer: coarse)").matches && Math.min(window.screen.width, window.screen.height) < 600;
        } catch (e) { return false; }
    };
    const isPortrait = () => (window.matchMedia
        ? window.matchMedia("(orientation: portrait)").matches
        : window.innerHeight > window.innerWidth);
    // The left-pointing chevron on the gate's button, one pixel to a pixel like the bulb.
    const BACK = ["...##", "..##.", ".##..", "##...", ".##..", "..##.", "...##"];

    // The bulb and the enlarge box, one pixel to a pixel, as Pura's bulb is drawn.
    const BULB = ["..###..", ".#...#.", "#.....#", "#.....#", ".#...#.", "..###..", "..###..", "..###.."];
    const FULL = ["###.###", "#.....#", "#.....#", ".......", "#.....#", "#.....#", "###.###"];
    function pixelSvg(rows, px) {
        const w = rows[0].length, h = rows.length, k = px || 1;
        let rects = "";
        rows.forEach((r, y) => [...r].forEach((c, x) => { if (c === "#") rects += `<rect x="${x}" y="${y}" width="1" height="1"/>`; }));
        return `<svg width="${w * k}" height="${h * k}" viewBox="0 0 ${w} ${h}" fill="currentColor" shape-rendering="crispEdges" aria-hidden="true">${rects}</svg>`;
    }

    function build() {
        if (root) return;
        /* NOT SEEN UNTIL ITS SHEET HAS COME (4 Nov 2026). The first opening is
           the first this file's styles are asked for, and until they landed
           the frame's insides stood at their browser sizes: a 304 x 154 game,
           jumping to 720 x 498 when they did. Measured, 0.18 of layout shift
           on a slow sheet, most of the /fallinfurni figure. Three seconds
           at most: a window without its dress beats no window. */
        let reveal = paintChrome;
        if (!document.querySelector('link[data-ff-window]')) {
            const l = document.createElement("link");
            l.rel = "stylesheet";
            l.href = "css/ff-window.css?v=4";
            l.setAttribute("data-ff-window", "");
            reveal = () => {
                if (!root || !root.style.visibility) return;
                root.style.visibility = "";
                paintChrome();
                // A hidden window could not take the focus when it was opened.
                const a = document.activeElement;
                if (isOpen() && !otherFront() && (!a || a === document.body)) {
                    (iframe && screen.classList.contains("is-booted") ? iframe : frame).focus({ preventScroll: true });
                }
            };
            l.onload = reveal;
            l.onerror = reveal;
            setTimeout(reveal, 3000);
            document.head.appendChild(l);
        }
        root = document.createElement("div");
        root.className = "profile-console ff-console";
        root.id = "ff-overlay";
        if (reveal !== paintChrome) root.style.visibility = "hidden";
        root.innerHTML = `
            <div class="console-frame profile-console-frame ff-frame" id="ff-console" role="dialog" aria-labelledby="ff-console-title" tabindex="-1">
                <div class="console-border" aria-hidden="true"></div>
                <div class="console-top-pattern"><h2 class="console-title" id="ff-console-title">Fallin' Furni</h2></div>
                <span class="ff-console-beta">BETA</span>
                <button type="button" class="ff-console-btn ff-console-full" id="ff-console-full" aria-label="Enlarge" aria-pressed="false" title="Enlarge (F)">${pixelSvg(FULL)}</button>
                <button type="button" class="ff-console-btn ff-console-light" id="ff-console-light" aria-label="Lights off" aria-pressed="false">${pixelSvg(BULB)}</button>
                <button type="button" class="console-close-btn" id="ff-console-close" aria-label="Close"></button>
                <div class="console-screen ff-console-screen">
                    <div class="ff-console-wait" aria-hidden="true">
                        <p>Loading…</p>
                        <div class="ff-console-bar"><i></i></div>
                    </div>
                    <div class="ff-console-wait ff-console-failed" role="alert">
                        <p>Couldn't load <button type="button" class="ff-console-retry">Try again</button></p>
                    </div>
                </div>
            </div>`;
        /* The phone's own close box and rotate screen, outside the frame so
           its scale does not reach them. */
        phone = isPhone();
        if (phone) {
            root.classList.add("is-phone");
            root.insertAdjacentHTML("beforeend", `
                <button type="button" class="ff-phone-close" aria-label="Close Fallin' Furni"><i aria-hidden="true"></i></button>
                <div class="ff-phone-rotate" role="alertdialog" aria-hidden="true" aria-labelledby="ff-phone-rotate-say" aria-describedby="ff-phone-rotate-sub">
                    <div class="ff-phone-rotate-inner">
                        <div class="ff-phone-rotate-phone" aria-hidden="true"><i class="ff-phone-rotate-body"></i><i class="ff-phone-rotate-arrow"></i></div>
                        <p class="ff-phone-rotate-say" id="ff-phone-rotate-say">Turn your screen sideways</p>
                        <p class="ff-phone-rotate-sub" id="ff-phone-rotate-sub">Fallin' Furni needs the long edge of your screen.</p>
                    </div>
                    <button type="button" class="view-switch-btn ff-phone-rotate-back">${pixelSvg(BACK, 2)}<span>Back to Maze Rats</span></button>
                </div>`);
        }
        document.body.appendChild(root);
        frame = root.querySelector("#ff-console");
        screen = root.querySelector(".ff-console-screen");
        dim = document.createElement("div");
        dim.className = "ff-console-dim";
        dim.hidden = true;
        document.body.insertBefore(dim, root);

        if (phone) {
            root.querySelector(".ff-phone-close").addEventListener("click", close);
            root.querySelector(".ff-phone-rotate-back").addEventListener("click", close);
            wirePhone();
        }
        root.querySelector("#ff-console-close").addEventListener("click", close);
        root.querySelector("#ff-console-light").addEventListener("click", () => setDark(!dark));
        root.querySelector("#ff-console-full").addEventListener("click", toggleEnlarge);
        root.querySelector(".ff-console-retry").addEventListener("click", () => { dropGame(); loadGame(); });
        /* F ENLARGES FROM THE WINDOW TOO (26 Oct 2026), not only from inside
           the game: with the focus on the frame or its buttons it did
           nothing. One press, one toggle, as the game's own F; never from a
           text box, never while another game is in front. */
        root.addEventListener("keydown", e => {
            if ((e.key !== "f" && e.key !== "F") || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
            const el = e.target;
            if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable)) return;
            if (otherFront()) return;
            e.preventDefault();
            toggleEnlarge();
        });
        try { dark = localStorage.getItem(DARK_KEY) === "1"; } catch (e) { /* private mode */ }
        try { big = localStorage.getItem(BIG_KEY) === "1"; } catch (e) { /* private mode */ }
        /* The BETA pill as the game's switch was last seen (fallinfurni.html
           keeps it under mazerats_ff_state), until the game's page says what
           it is now (gameState). */
        let lastState = null;
        try { lastState = localStorage.getItem("mazerats_ff_state"); } catch (e) { /* private mode */ }
        gameState(lastState || "coming-soon");
        syncBig();
        setDark(dark, true);
        if (!phone) wireDrag();
        window.addEventListener("resize", () => { fit(); clamp(); syncRotate(); });
        if (window.EscapeLayers) {
            /* Not over a round's result in a run (30 Oct 2026; FFHoldsEscape
               in js/fallinfurni.js), with the focus out here on the frame. */
            window.EscapeLayers.register({ elements: () => (isOpen() ? [root] : []), close: () => { if (!gameHoldsEscape()) close(); } });
        }
    }

    /* SMALLER ON A SMALL SCREEN, TWICE THE SIZE ENLARGED. The game is 720 x
       498 of pixel art and the frame round it 744 x 542; a browser window
       narrower or shorter than that gets the whole window scaled down to
       fit, rather than a frame hanging off the edge. Enlarged, it is two
       times — or the most the screen has room for, if that is less. */
    /* A phone has no frame round the game: the game alone, as big as the
       screen allows (up or down; the art is drawn pixelated either way),
       in the middle of it. */
    function fit() {
        if (!root) return;
        if (phone) {
            const w = window.innerWidth, h = window.innerHeight;
            /* THE KEYBOARD IS NOT A SMALLER SCREEN (28 Oct 2026). Typing a
               name on the title, the keyboard takes most of a sideways
               phone, and fitted to what was left the whole game shrank to
               a strip with the box in it too small to read. While a box in
               the game has the focus, the same width keeps the same size,
               and the game slides up instead, so the box sits in the middle
               of what the keyboard leaves. */
            const field = typingIn();
            if (field && w === fitW) {
                const seen = window.visualViewport ? window.visualViewport.height : h;
                const r = field.getBoundingClientRect();
                const mid = (r.top + r.height / 2) * scale;
                const top = Math.round(Math.min(0, Math.max(seen - GAME_H * scale, seen / 2 - mid)));
                frame.style.top = (seen < fitH - 40 ? top : Math.round((fitH - GAME_H * scale) / 2)) + "px";
                return;
            }
            fitW = w; fitH = h;
            scale = Math.min(w / GAME_W, h / GAME_H);
            frame.style.transform = `scale(${scale})`;
            frame.style.left = Math.round((w - GAME_W * scale) / 2) + "px";
            frame.style.top = Math.round((h - GAME_H * scale) / 2) + "px";
            shareFit();
            return;
        }
        scale = Math.min(big ? 2 : 1, (window.innerWidth - 16) / FRAME_W, (window.innerHeight - 16) / FRAME_H);
        // Any scale but one, up as well as down: this read `scale < 1`,
        // so Enlarge made the room for a bigger window and left the game
        // its old size in the middle of it (the owner's, 25 Oct).
        frame.style.transform = scale !== 1 ? `scale(${scale})` : "";
        root.style.width = Math.round(FRAME_W * scale) + "px";
        root.style.height = Math.round(FRAME_H * scale) + "px";
    }

    function place() {
        if (phone) return;
        root.style.left = Math.max(0, Math.round((window.innerWidth - root.offsetWidth) / 2)) + "px";
        root.style.top = Math.max(0, Math.round((window.innerHeight - root.offsetHeight) / 2)) + "px";
    }
    /* Back into view if any of it is off the screen; where it was dragged
       otherwise. Never dragged, it stays in the middle at any size (26 Dec
       2026, as Pura Panic's window does): a small browser left it in the
       corner for good. */
    let dragged = false;
    function clamp() {
        if (!isOpen() || phone) return;
        if (!dragged) { place(); return; }
        const r = root.getBoundingClientRect();
        if (r.left < 0 || r.top < 0 || r.right > window.innerWidth || r.bottom > window.innerHeight) { place(); dragged = false; }
    }

    // Dragged by its frame, as Pura Panic's and the Profiles window are.
    function wireDrag() {
        let pointer = null, dx = 0, dy = 0;
        frame.addEventListener("pointerdown", e => {
            if (e.pointerType === "mouse" && e.button !== 0) return;
            if (e.target.closest("button, a, .console-screen")) return;
            pointer = e.pointerId;
            frame.classList.add("is-dragging");
            const r = root.getBoundingClientRect();
            dx = e.clientX - r.left; dy = e.clientY - r.top;
            try { frame.setPointerCapture(e.pointerId); } catch (err) { /* gone */ }
            e.preventDefault();
            /* (27 Oct 2026) and the keys go to the game: the preventDefault
               kept the focus where it was, in Pura Panic's or Scout's window,
               so the game came forward and heard nothing. */
            if (iframe) iframe.focus(); else frame.focus({ preventScroll: true });
        });
        window.addEventListener("pointermove", e => {
            if (pointer === null || e.pointerId !== pointer) return;
            dragged = true;
            root.style.left = Math.min(Math.max(0, window.innerWidth - root.offsetWidth), Math.max(0, e.clientX - dx)) + "px";
            root.style.top = Math.min(Math.max(0, window.innerHeight - root.offsetHeight), Math.max(0, e.clientY - dy)) + "px";
        });
        const end = e => {
            if (pointer === null || (e && e.pointerId !== pointer)) return;
            pointer = null;
            frame.classList.remove("is-dragging");
        };
        window.addEventListener("pointerup", end);
        window.addEventListener("pointercancel", end);
    }

    function open() {
        const first = !root;
        build();
        if (!isOpen()) opener = document.activeElement;
        root.classList.add("open");
        fit();
        if (first) place(); else clamp();
        if (dim) dim.hidden = !dark;
        paintChrome();
        if (!iframe) loadGame();
        // Opened again with the game already up: straight to it (see booting).
        if (iframe && screen.classList.contains("is-booted")) iframe.focus({ preventScroll: true });
        else frame.focus({ preventScroll: true });
        watchFront(true);
        bringForward();
        if (phone) {
            document.documentElement.classList.add("ff-phone-open");
            if (dim) dim.hidden = true;
            // An entry for the phone's Back button to take away (see wirePhone).
            if (!(history.state && history.state.ffPhone)) {
                try { history.pushState(Object.assign({}, history.state, { ffPhone: 1 }), ""); } catch (e) { /* Back leaves the page, then */ }
            }
            syncRotate();
        }
        // The tab and the address name the game while it is open.
        if (window.PageMeta) window.PageMeta.set("fallinfurni", "Fallin' Furni | Maze Rats", "https://mazerats.net/fallinfurni");
    }

    /* The frame comes in hidden and is shown when the game's page says its
       own loading screen is up (booting, below) — or when it has loaded,
       whichever is first — so the swap from this window's "Loading..." to
       the game's is never a blank.

       A PAGE THAT DID NOT LOAD IS NOT SHOWN (26 Oct 2026). A frame's load
       event fires for the browser's own error page too (offline, the server
       down), and for an error page the server sends; either went on the
       screen as the game. Loaded means the game's page is there — its
       loading screen, in a document this page can read — and anything else
       is "Couldn't load" with a Retry. */
    function loadGame() {
        screen.classList.remove("is-booted", "is-failed");
        iframe = document.createElement("iframe");
        iframe.className = "ff-console-game";
        iframe.title = "Fallin' Furni";
        iframe.allow = "fullscreen; autoplay";
        iframe.src = SRC;
        const mine = iframe;
        /* AND ON A LEASH (4 Nov 2026): a page that hangs fires neither of those,
           and "Loading..." stayed up for good. Once the game's own loading
           screen is up, what is taking so long is the game's to say. */
        setTimeout(() => {
            if (iframe !== mine || screen.classList.contains("is-booted")) return;
            dropGame();
            screen.classList.add("is-failed");
        }, 30000);
        iframe.addEventListener("load", () => {
            if (iframe !== mine) return;
            let ok = false;
            try { ok = Boolean(mine.contentDocument && mine.contentDocument.getElementById("ff-boot")); } catch (e) { /* the browser's error page */ }
            if (!ok) { dropGame(); screen.classList.add("is-failed"); return; }
            booting();
            if (phone) watchGame(mine);
            // Not into the frame while another game is in front: it would come forward.
            if (!otherFront()) mine.focus();
        });
        screen.appendChild(iframe);
    }

    function dropGame() {
        if (!iframe) return;
        try { iframe.src = "about:blank"; } catch (e) { /* going anyway */ }
        iframe.remove();
        iframe = null;
        screen.classList.remove("is-booted");
    }

    // Called by the game's page (fallinfurni.html) the moment its loading screen is drawn.
    function booting() {
        if (screen) screen.classList.add("is-booted");
        /* THE KEYS GO TO THE GAME once it is on the screen (27 Oct 2026).
           Opening left the focus on this page's frame, so until the player
           clicked into the room every key landed here: typed on the Coming
           Soon screen, which has nothing to click, the beta code never
           reached the game and its F flicked the window to Enlarge. Only
           while the focus is still the window's own, so somebody who has
           moved on to something else on the page keeps their place. */
        const a = document.activeElement;
        if (isOpen() && iframe && (!a || a === document.body || root.contains(a))) iframe.focus({ preventScroll: true });
    }

    /* ---- THE PHONE (see ON A PHONE at the top).

       The rotate screen is up when the phone is upright and there is a game
       to play: not while the game is closed (its COMING SOON shows, scaled,
       either way up, as the game's page did — the owner's, 27 Oct), and not
       while the game's page is still asking whether it is (data-ff-gate). */
    function gameShut() {
        try {
            const doc = iframe && iframe.contentDocument;
            if (!doc || !doc.body) return true;
            return doc.documentElement.hasAttribute("data-ff-gate") || doc.body.hasAttribute("data-ff-closed");
        } catch (e) { return true; }
    }
    function syncRotate() {
        if (!phone || !root) return;
        const shut = isOpen() && isPortrait() && !gameShut();
        root.classList.toggle("is-rotate", shut);
        const gate = root.querySelector(".ff-phone-rotate");
        gate.setAttribute("aria-hidden", String(!shut));
        frame.inert = shut;
        if (shut && !gate.contains(document.activeElement)) gate.querySelector("button").focus({ preventScroll: true });
        // Upright ends a turn: the next time it goes sideways may ask again.
        if (isPortrait()) fullAsked = false;
        if (shut !== rotateShut) {
            rotateShut = shut;
            /* Lifted, the gate's Back button had the focus and it fell to
               the page (30 Oct 2026, the bug scan): back into the game. */
            if (!shut && iframe) {
                const a = document.activeElement;
                if (!a || a === document.body || root.contains(a)) iframe.focus({ preventScroll: true });
            }
            // The round stands still behind the gate, and goes on when it lifts.
            try { if (iframe && iframe.contentWindow && iframe.contentWindow.FFRotateGate) iframe.contentWindow.FFRotateGate(shut); } catch (e) { /* not loaded */ }
        }
    }
    // The game's answer to "is it open" arrives after its page has loaded.
    /* THE GAME IS TOLD ITS SCALE ON A PHONE (scan 18 Nov evening). Scaled
       from out here, it could not know its buttons came out 15-20px tall
       (or that Coming Soon was half size upright), so it could not grow
       their reach as its own page does. html.ff-phone-win and --ff-fit are
       what its page sets for itself there (body.ff-immersive in
       css/fallinfurni.css). */
    function shareFit() {
        try {
            const d = iframe && iframe.contentDocument;
            if (!d || !d.documentElement) return;
            d.documentElement.classList.toggle("ff-phone-win", phone);
            if (phone) d.documentElement.style.setProperty("--ff-fit", String(scale));
        } catch (e) { /* not ours to read */ }
    }

    function watchGame(f) {
        shareFit();
        try {
            const doc = f.contentDocument;
            const mo = new MutationObserver(syncRotate);
            mo.observe(doc.documentElement, { attributes: true, attributeFilter: ["data-ff-gate"] });
            mo.observe(doc.body, { attributes: true, attributeFilter: ["data-ff-closed"] });
            // A box taking the focus or giving it up: the game keeps its size or gets it back (see fit).
            const refit = () => setTimeout(fit, 0);
            doc.addEventListener("focusin", refit);
            doc.addEventListener("focusout", refit);
        } catch (e) { /* not ours to read */ }
        syncRotate();
    }

    /* FULLSCREEN, asked for and never relied on (iPhones have none): from
       the first tap on the game once it is sideways, which the game's page
       passes up (tapped, called from inside the frame, whose tap counts as
       this page's too). Once per turn of the phone; a player who leaves it
       is not put back in it. */
    let fullAsked = false, fullRefused = false, fullOurs = false;
    function tapped() {
        if (!phone || !isOpen() || rotateShut || isPortrait() || gameShut()) return;
        if (fullAsked || fullRefused || document.fullscreenElement || document.webkitFullscreenElement) return;
        const req = root.requestFullscreen || root.webkitRequestFullscreen;
        if (!req) return;
        fullAsked = true;
        let asking;
        try { asking = Promise.resolve(req.call(root, { navigationUI: "hide" })); }
        catch (e) { asking = Promise.reject(e); }
        asking.then(() => {
            fullOurs = true;
            const o = window.screen.orientation;
            if (o && o.lock) Promise.resolve(o.lock.call(o, "landscape")).catch(() => {});
        }).catch(() => { fullAsked = false; });
    }
    function leaveFullscreen() {
        if (!fullOurs || !(document.fullscreenElement || document.webkitFullscreenElement)) return;
        fullOurs = false;
        const exit = document.exitFullscreen || document.webkitExitFullscreen;
        if (exit) Promise.resolve(exit.call(document)).catch(() => {});
    }

    function wirePhone() {
        const changed = () => {
            if (document.fullscreenElement || document.webkitFullscreenElement) return;
            if (fullOurs) fullRefused = true;
            fullOurs = false;
            fit();
        };
        document.addEventListener("fullscreenchange", changed);
        document.addEventListener("webkitfullscreenchange", changed);
        if (window.matchMedia) {
            const mq = window.matchMedia("(orientation: portrait)");
            const turn = () => { fit(); syncRotate(); };
            if (mq.addEventListener) mq.addEventListener("change", turn);
            else if (mq.addListener) mq.addListener(turn);
        }
        // An iPhone keeps the page its size under the keyboard; what is left to see is this.
        if (window.visualViewport) window.visualViewport.addEventListener("resize", () => { if (isOpen()) fit(); });
        /* BACK CLOSES IT. Opening pushed an entry; Back takes it away and
           closes the window. Closing it any other way takes the entry back
           too, so Back afterwards leaves the homepage as it would have. */
        window.addEventListener("popstate", () => {
            if (isOpen() && !(history.state && history.state.ffPhone)) close(true);
            // Opened by arriving at /fallinfurni: the homepage's own address back.
            if (!isOpen() && /^\/fallinfurni\/?$/.test(location.pathname)) {
                try { history.replaceState(history.state, "", "/home" + location.search + location.hash); } catch (e) { /* stays */ }
            }
        });
    }

    /* ---- ONE GAME IN FRONT (26 Oct 2026). Pura Panic and Scout's Trail
       open as windows over the homepage too, and only the front one plays.
       Opening this window, or a press or the focus anywhere in it, makes it
       the front one: `data-game-front` on <html> says "ff" and
       "mazerats:game-front" goes out naming it. Closed while in front, it
       clears both. When the event names another game, the game in the frame
       pauses its round as its Pause does and goes silent, and its keys and
       this window's F are ignored (FFGameFront in js/fallinfurni.js, which
       reads `data-game-front` for itself). It does not resume by itself
       when brought forward again: the player resumes it. A press inside
       the frame never reaches this page, so the game calls front() itself. */
    const GAME = "ff";
    const otherFront = () => {
        const g = document.documentElement.dataset.gameFront;
        return Boolean(g) && g !== GAME;
    };
    function bringForward() {
        if (!isOpen() || document.documentElement.dataset.gameFront === GAME) return;
        document.documentElement.dataset.gameFront = GAME;
        document.dispatchEvent(new CustomEvent("mazerats:game-front", { detail: { game: GAME } }));
    }
    function tellGame() {
        try { if (iframe && iframe.contentWindow && iframe.contentWindow.FFGameFront) iframe.contentWindow.FFGameFront(); } catch (e) { /* not loaded */ }
    }
    function watchFront(on) {
        const how = on ? "addEventListener" : "removeEventListener";
        document[how]("mazerats:game-front", tellGame);
        root[how]("pointerdown", bringForward, true);
        root[how]("focusin", bringForward);
    }

    /* Escape inside the game, that the game had no use for: the homepage's
       EscapeLayers decides, as for an Escape pressed out here, so the front
       window closes and only that. */
    function escape() {
        if (!isOpen()) return;
        window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", code: "Escape", bubbles: true, cancelable: true }));
    }

    /* Closing ends the game: the frame goes, and with it the run (the game's
       page reports a run left mid-way as it does when its tab is closed) and
       every sound. Opened again, it starts at its title. */
    function close(fromBack) {
        if (!isOpen()) return;
        if (phone) {
            leaveFullscreen();
            document.documentElement.classList.remove("ff-phone-open");
            root.classList.remove("is-rotate");
            frame.inert = false;
            rotateShut = false;
            fullAsked = false;
        }
        dropGame();
        // The sound the Games row started for it (primeFFAudio in js/home.js) goes with it.
        if (window.FFAudioCtx) {
            try { window.FFAudioCtx.close(); } catch (e) { /* closed already */ }
            window.FFAudioCtx = null;
        }
        screen.classList.remove("is-failed");
        watchFront(false);
        if (document.documentElement.dataset.gameFront === GAME) {
            delete document.documentElement.dataset.gameFront;
            document.dispatchEvent(new CustomEvent("mazerats:game-front", { detail: { game: null } }));
        }
        root.classList.remove("open");
        if (dim) dim.hidden = true;
        if (opener && typeof opener.focus === "function" && document.contains(opener)) opener.focus({ preventScroll: true });
        opener = null;
        if (window.PageMeta) window.PageMeta.restore("fallinfurni");
        // Closed with its own buttons: the entry opening pushed goes too (see wirePhone).
        if (phone && fromBack !== true && history.state && history.state.ffPhone) {
            history.back();
            return;
        }
        if (/^\/fallinfurni\/?$/.test(location.pathname)) {
            try { history.replaceState(history.state, "", "/home" + location.search + location.hash); } catch (e) { /* stays */ }
        }
    }

    function toggleEnlarge() {
        big = !big;
        try { localStorage.setItem(BIG_KEY, big ? "1" : "0"); } catch (e) { /* private mode */ }
        syncBig();
        if (isOpen()) { fit(); place(); dragged = false; }
        // The game's own buttons say so too.
        try { if (iframe && iframe.contentWindow && iframe.contentWindow.FFOptionsSync) iframe.contentWindow.FFOptionsSync(); } catch (e) { /* not loaded */ }
        if (iframe) iframe.focus();
    }

    function syncBig() {
        const btn = root && root.querySelector("#ff-console-full");
        if (!btn) return;
        btn.setAttribute("aria-pressed", String(big));
        btn.setAttribute("aria-label", big ? "Normal size" : "Enlarge");
        btn.title = big ? "Normal size (F)" : "Enlarge (F)";
    }

    /* The bulb and the enlarge box in the frame's colours as they stand —
       read off the page, so they follow the lights and the site's themes. */
    function paintChrome() {
        if (!root) return;
        const ink = getComputedStyle(root.querySelector("#ff-console-title")).color;
        const fill = getComputedStyle(frame).backgroundColor;
        root.querySelectorAll(".ff-console-btn").forEach(b => { b.style.color = ink; b.style.backgroundColor = fill; });
        const pill = root.querySelector(".ff-console-beta");
        pill.style.background = ink;
        pill.style.color = fill;
    }

    /* BETA ON THE GRIP ONLY WHILE THE GAME IS NOT OUT (30 Oct 2026, the
       owner's): Coming Soon, which is how Beta is said too, keeps it;
       Live and Maintenance lose it. Told by the game's page from its own
       settings answer. */
    function gameHoldsEscape() {
        try { return Boolean(iframe && iframe.contentWindow && iframe.contentWindow.FFHoldsEscape && iframe.contentWindow.FFHoldsEscape()); }
        catch (e) { return false; }
    }

    function gameState(s) {
        const pill = root && root.querySelector(".ff-console-beta");
        if (pill) pill.hidden = s !== "coming-soon";
    }

    function setDark(on, quiet) {
        dark = Boolean(on);
        root.classList.toggle("is-dark", dark);
        if (dim) dim.hidden = !(dark && isOpen());
        const bulb = root.querySelector("#ff-console-light");
        bulb.setAttribute("aria-pressed", String(dark));
        bulb.setAttribute("aria-label", dark ? "Lights on" : "Lights off");
        paintChrome();
        if (!quiet) { try { localStorage.setItem(DARK_KEY, dark ? "1" : "0"); } catch (e) { /* private mode */ } }
    }

    /* toggleFullscreen is the first version's name for the same button,
       kept for a game page loaded before this one. */
    window.FFWindow = {
        open, close, booting, toggleEnlarge, toggleFullscreen: toggleEnlarge,
        front: bringForward, escape, tapped, gameState,
        get isOpen() { return isOpen(); },
        get isPhone() { return phone; },
        get isEnlarged() { return big; }
    };
})();
