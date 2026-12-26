/* THE HABBO PETS WINDOW (11 Dec 2026, the owner's: "build it into a window
   that pops up on the home page"). /habbopets is the homepage with it open
   (netlify.toml, through share.js), and the quiet link in the homepage's
   footer opens it too. Fetched the first time it is wanted (openHabboPets in
   js/home.js).

   What is in it is a page of its own in a frame, /habbopets/view
   (habbopets.html): the owner's word is that it wears the classic look only,
   and in a frame no palette, skin or dark mode of the homepage's can reach
   it. The frame holds the whole window, its titlebar included; out here is
   the dark behind it and the address.

   The pet in view is after the # in the address, as it always was. The page
   in the frame says when that changes (picked) and is told when the address
   does. */
(function () {
    "use strict";
    if (window.HabboPetsWindow) return;

    const ADDRESS = "/habbopets", VIEW = "/habbopets/view";
    const TOKEN = "habbopets";
    const onPath = () => /^\/habbopets\/?$/.test(location.pathname);

    const overlay = document.createElement("div");
    overlay.className = "modal-overlay hpw-overlay";
    overlay.id = "habbopets-overlay";
    overlay.innerHTML = `
        <div class="hpw-window" id="habbopets-window" role="dialog" aria-modal="true" aria-label="Habbo Origins Pets" tabindex="-1">
            <div class="hpw-wait">
                <p class="hpw-wait-text" role="status">Loading…</p>
                <button type="button" class="btn hpw-wait-close" hidden>Close</button>
            </div>
        </div>`;
    const win = overlay.firstElementChild, wait = win.firstElementChild;
    const waitText = wait.querySelector(".hpw-wait-text"), waitClose = wait.querySelector(".hpw-wait-close");
    /* A way out on touch too (13 Dec 2026, the bug scan): a phone has no
       Escape, and the failed window had no close button. */
    waitClose.addEventListener("click", () => close());

    let frame = null, opener = null, ownsEntry = false, basePath = "/home";
    // Closed by its X after open() pushed an entry: history.back() lands later, as a popstate.
    let pendingBack = false, reopen = false;

    const isOpen = () => overlay.classList.contains("open");

    /* Everything about its size and place. Waited for before the first open,
       or the window would be drawn once without it. */
    const styled = new Promise(done => {
        const css = document.createElement("link");
        css.rel = "stylesheet";
        css.href = "/css/habbopets-window.css?v=2";
        css.onload = css.onerror = () => done();
        document.head.appendChild(css);
    });

    function fill() {
        frame = document.createElement("iframe");
        frame.className = "hpw-frame";
        frame.title = "Habbo Origins Pets";
        frame.src = VIEW + (onPath() ? location.hash : "");
        waitText.textContent = "Loading…";
        waitClose.hidden = true;
        wait.hidden = false;
        frame.addEventListener("load", () => {
            if (!frame) return;
            // A page that isn't the pets (the connection dropped): no window on it to close.
            let ready = false;
            try { ready = !!frame.contentDocument.getElementById("hp-app"); } catch (e) { /* not ours */ }
            if (!ready) {
                waitText.textContent = "The pets couldn't be loaded just now. Close this window and try again.";
                waitClose.hidden = false;
                if (isOpen() && (document.activeElement === win || document.activeElement === document.body)) waitClose.focus({ preventScroll: true });
                return;
            }
            wait.hidden = true;
            frame.classList.add("is-ready");
            if (isOpen() && (document.activeElement === win || document.activeElement === document.body)) focusIn();
        });
        win.appendChild(frame);
    }
    function focusIn() {
        try {
            frame.contentWindow.focus();
            frame.contentDocument.getElementById("hp-main").focus({ preventScroll: true });
        } catch (e) { /* not loaded */ }
    }

    function show(fromAddress, owned) {
        if (!fromAddress) {
            basePath = location.pathname + location.search + location.hash;
            try {
                history.pushState({ habbopets: TOKEN }, "", ADDRESS);
                ownsEntry = true;
            } catch (e) { ownsEntry = false; }
        } else {
            basePath = "/home";
            ownsEntry = !!owned;
        }
        if (!overlay.isConnected) document.body.appendChild(overlay);
        overlay.classList.add("open");
        document.body.classList.add("modal-open");
        if (window.PageMeta) window.PageMeta.set("habbopets", "Habbo Origins Pets | Maze Rats", "https://mazerats.net" + ADDRESS);
        fill();
        win.focus({ preventScroll: true });
    }

    async function open(opts) {
        const o = opts || {};
        if (isOpen()) { focusIn(); return; }
        opener = document.activeElement;
        await styled;
        if (isOpen()) return;
        if (o.fromAddress && !onPath()) return;     // gone back while it loaded
        if (pendingBack) { reopen = true; return; }
        show(o.fromAddress, o.owned);
    }

    function close(opts) {
        if (!isOpen()) return;
        overlay.classList.remove("open");
        // Not while another window is still open under it, as in js/articles.js.
        if (!document.querySelector(".modal-overlay.open")) document.body.classList.remove("modal-open");
        if (frame) { frame.remove(); frame = null; }
        if (window.PageMeta) window.PageMeta.restore("habbopets");
        if (!(opts && opts.fromHistory)) {
            if (ownsEntry) { pendingBack = true; history.back(); }
            else { try { history.replaceState(null, "", basePath); } catch (e) { /* a sandboxed frame */ } }
        }
        ownsEntry = false;
        const back = opener;
        opener = null;
        if (back && back !== document.body && back.isConnected && typeof back.focus === "function") back.focus({ preventScroll: true });
    }

    window.addEventListener("popstate", () => {
        if (pendingBack) {
            pendingBack = false;
            if (reopen) { reopen = false; show(false); }
            return;
        }
        if (onPath()) {
            if (!isOpen()) open({ fromAddress: true, owned: !!(history.state && history.state.habbopets === TOKEN) });
        } else if (isOpen()) close({ fromHistory: true });
    });
    // Another pet typed or pasted into the address bar.
    window.addEventListener("hashchange", () => {
        if (!isOpen() || !onPath() || !frame) return;
        // Typing one makes an entry of the browser's own over ours, and closing can't step back off that.
        ownsEntry = !!(history.state && history.state.habbopets === TOKEN);
        try { frame.contentWindow.HabboPetsShow(location.hash); } catch (e) { /* not loaded */ }
    });

    let pressedOn = null;
    overlay.addEventListener("pointerdown", e => { pressedOn = e.target; });
    overlay.addEventListener("click", e => { if (pressedOn === e.target && (e.target === overlay || e.target === win)) close(); });
    if (window.EscapeLayers) {
        window.EscapeLayers.register({ elements: () => (isOpen() ? [overlay] : []), close: () => close() });
    }

    window.HabboPetsWindow = {
        open, close,
        // From the page in the frame (js/habbopets.js): the pet now in view, "#cat/titchy-tiger/red".
        picked(hash) {
            if (!isOpen() || !onPath()) return;
            try { history.replaceState(history.state, "", ADDRESS + location.search + hash); } catch (e) { /* only the address */ }
        },
        // An Escape pressed in the frame that it had no use for: whichever window is in front out here.
        escape() {
            window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", code: "Escape", bubbles: true, cancelable: true }));
        }
    };
})();
