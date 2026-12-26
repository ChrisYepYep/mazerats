/* An event album's own page, /submission/<token> (11 Dec 2026, the owner's):
   album.html, filled from netlify/functions/event-albums.js. Everything in it
   came from a stranger and is set as text, never markup.

   Also a shared Image Hosting folder, /f/<folder> (17 Dec 2026, the owner's:
   "allow me to link to a folder to show all the images in it"): the same
   grid and viewer, its list from hosted-images.js ?shared=. */
(function () {
    "use strict";
    const FN = "/.netlify/functions/event-albums";
    const $ = id => document.getElementById(id);
    const title = $("album-title"), facts = $("album-facts"), grid = $("album-grid"), until = $("album-until"), copyBtn = $("album-copy");
    const m = /^\/submission\/([A-Za-z0-9]{16})\/?$/.exec(location.pathname);
    const token = m && m[1];
    const fm = !m && /^\/f\/([a-z0-9-]+(?:\/[a-z0-9-]+){0,3})\/?$/.exec(location.pathname);
    const folder = fm ? fm[1] : null;
    let shared = [];
    const pic = (n, small) => folder ? (small && shared[n - 1].thumb) || shared[n - 1].url : `${FN}?a=${token}&n=${n}${small ? "&small=1" : ""}`;
    const day = iso => { const t = Date.parse(iso); return Number.isFinite(t) ? new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) : ""; };

    function nothing(head, words, again) {
        title.textContent = head;
        facts.textContent = words;
        $("album-again").hidden = !again;
        document.title = `${head} | Maze Rats`;
    }

    async function loadFolder() {
        const bar = document.querySelector(".chrome-titlebar h2");
        if (bar) bar.textContent = "Shared Folder";
        let res, data = {};
        try {
            res = await fetch("/.netlify/functions/hosted-images?shared=" + encodeURIComponent(folder), { headers: { Accept: "application/json" } });
            data = await res.json().catch(() => ({}));
        } catch (e) { res = null; }
        if (res && res.status === 404) { nothing("No shared folder here", "The link may be wrong, or the folder may no longer be shared."); return; }
        if (!res || !res.ok || !Array.isArray(data.images)) { nothing("The folder couldn't be opened", "Check your connection and try again in a moment.", true); return; }
        shared = data.images.filter(i => i && typeof i.url === "string" && i.url.startsWith("/i/"));
        count = shared.length;
        name = data.name || folder.split("/").pop();
        title.textContent = name;
        document.title = `${name} | Maze Rats`;
        facts.textContent = count ? `${count} picture${count === 1 ? "" : "s"}${data.cut ? " (the first 1,000)" : ""}` : "This folder is empty.";
        copyBtn.hidden = false;
        tiles();
        reopen();
    }

    async function load() {
        $("album-again").hidden = true;
        if (folder) return loadFolder();
        if (!token) { nothing("No submission here", "Check the link: it should end in sixteen letters and numbers."); return; }
        let res, data = {};
        try {
            res = await fetch(`${FN}?a=${token}`, { headers: { Accept: "application/json" } });
            data = await res.json().catch(() => ({}));
        } catch (e) { res = null; }
        if (res && res.status === 410) { nothing("This submission has been deleted", "Pictures are kept for 60 days after their event ends."); return; }
        if (res && res.status === 404) { nothing("No submission here", "The link may be wrong, or the submission may have been taken down."); return; }
        if (!res || !res.ok || !data.count) { nothing("The submission couldn't be opened", "Check your connection and try again in a moment.", true); return; }
        draw(data);
    }

    let count = 0, name = "";
    function draw(a) {
        count = a.count;
        name = a.name;
        title.textContent = `${a.name}'s submission`;
        /* Where the entry stands (16 Dec 2026, the owner's): pending,
           approved, then its place or the event's wheel-winner line, as the
           server words it. Nothing for a rejected entry. */
        const standing = $("album-standing");
        const said = typeof a.standing === "string" ? a.standing.trim() : "";
        standing.hidden = !said;
        standing.textContent = said;
        standing.className = "album-standing" + (said === "ENTRY PENDING" ? " is-pending" : said === "ENTRY APPROVED" ? " is-approved" : said === "REJECTED" ? " is-rejected" : said ? " is-result" : "");
        const reason = $("album-reason");
        const why = said === "REJECTED" && typeof a.reason === "string" ? a.reason.trim() : "";
        reason.hidden = !why;
        reason.textContent = why;
        document.title = `${a.name}'s submission | Maze Rats`;
        facts.textContent = [a.event, `${a.count} picture${a.count === 1 ? "" : "s"}`, `Sent ${day(a.sentAt || a.createdAt)}`].filter(Boolean).join(" · ");
        until.textContent = `This submission will be deleted on ${day(a.deletesAt)}. Save anything you'd like to keep before then.`;
        until.hidden = copyBtn.hidden = false;
        tiles();
        reopen();
    }
    function tiles() {
        grid.textContent = "";
        for (let n = 1; n <= count; n++) {
            const li = document.createElement("li");
            const b = document.createElement("button");
            b.type = "button";
            b.setAttribute("aria-label", `Picture ${n} of ${count}`);
            const img = document.createElement("img");
            img.alt = "";
            img.loading = n > 12 ? "lazy" : "eager";
            img.decoding = "async";
            img.onerror = () => { img.remove(); b.textContent = "Couldn't load"; };
            img.src = pic(n, true);
            b.appendChild(img);
            b.addEventListener("click", () => {
                // Or the browser puts the page back where it was, not at the picture last looked at.
                history.scrollRestoration = "manual";
                mark(n, "pushState");
                open(n);
            });
            li.appendChild(b);
            grid.appendChild(li);
        }
    }

    // ---- one picture, full size ----

    const box = $("album-viewer"), big = $("album-big"), counter = $("album-counter");
    const prev = $("album-prev"), next = $("album-next"), shut = $("album-shut");
    let at = 0;
    const isOpen = () => at > 0;

    /* BACK CLOSES THE PICTURE (26 Dec 2026, the owner's): one step in the
       history while one is open, naming it, moved with the arrows rather than
       added to. X, Escape and a press outside go back over that step, so no
       Back is left that does nothing; Forward, or a reload with one open,
       opens it again. */
    const stepAt = () => { const n = history.state && history.state.albumPicture; return Number.isInteger(n) && n >= 1 && n <= count ? n : 0; };
    let leaving = 0;            // a close on its way back over the step
    function mark(n, how) {
        // Safari refuses too many in a row: the picture still opens, without its step.
        try { history[how](Object.assign({}, history.state, { albumPicture: n }), ""); } catch (e) { /* close() copes */ }
    }
    function leave() {
        if (!isOpen() || leaving) return;
        if (!stepAt()) { close(); return; }
        leaving = setTimeout(close, 1000);      // no answer from the browser
        history.back();
    }
    window.addEventListener("popstate", () => {
        const n = stepAt();
        if (!n) { if (isOpen()) close(); }
        else if (isOpen()) show(n);
        else open(n);
        history.scrollRestoration = "auto";
    });
    // Reloaded, or come back to, with one open.
    function reopen() { if (stepAt() && !isOpen()) open(stepAt()); }

    function show(n) {
        at = n;
        // The little one first, in its place, until the full one has come.
        const full = new Image();
        big.classList.add("is-loading");
        big.src = pic(n, true);
        big.alt = folder ? `Picture ${n} of ${count} in ${name}` : `Picture ${n} of ${count} from ${name}'s submission`;
        full.onload = () => { if (at === n) { big.src = full.src; big.classList.remove("is-loading"); } };
        full.onerror = () => { if (at === n) { big.classList.remove("is-loading"); counter.textContent = `${n} of ${count}: couldn't load this one full size`; } };
        counter.textContent = `${n} of ${count}`;
        full.src = pic(n, false);
        if (n < count) new Image().src = pic(n + 1, false);
    }
    const step = by => {
        if (count < 2 || leaving) return;
        show((at - 1 + by + count) % count + 1);
        if (stepAt()) mark(at, "replaceState");
    };

    function open(n) {
        prev.hidden = next.hidden = count < 2;
        box.classList.add("open");
        document.documentElement.classList.add("album-viewing");
        show(n);
        shut.focus({ preventScroll: true });
    }
    function close() {
        clearTimeout(leaving);
        leaving = 0;
        if (!isOpen()) return;
        const back = grid.children[at - 1];
        at = 0;
        box.classList.remove("open");
        document.documentElement.classList.remove("album-viewing");
        big.removeAttribute("src");
        // At the picture last looked at, not the one first pressed.
        if (back) { const b = back.querySelector("button"); b.focus({ preventScroll: true }); back.scrollIntoView({ block: "nearest" }); }
    }
    prev.addEventListener("click", () => step(-1));
    next.addEventListener("click", () => step(1));
    shut.addEventListener("click", leave);
    box.addEventListener("click", e => { if (e.target === box) leave(); });
    document.addEventListener("keydown", e => {
        if (!isOpen() || e.ctrlKey || e.metaKey || e.altKey) return;
        if (e.key === "Escape") leave();
        else if (e.key === "ArrowLeft") step(-1);
        else if (e.key === "ArrowRight") step(1);
        else if (e.key === "Tab") {
            const stops = [shut, prev, next].filter(b => !b.hidden);
            const i = stops.indexOf(document.activeElement);
            stops[(i + (e.shiftKey ? -1 : 1) + stops.length) % stops.length].focus();
        } else return;
        e.preventDefault();
    });
    // A sideways swipe, one finger only: two are a pinch.
    let from = null;
    box.addEventListener("touchstart", e => { from = e.touches.length === 1 ? e.touches[0] : null; }, { passive: true });
    box.addEventListener("touchend", e => {
        const to = e.changedTouches[0];
        if (from && !(window.visualViewport && visualViewport.scale > 1.05)) {
            const dx = to.clientX - from.clientX, dy = to.clientY - from.clientY;
            if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) step(dx < 0 ? 1 : -1);
        }
        from = null;
    });

    let backTo = 0;
    copyBtn.addEventListener("click", async () => {
        let ok = false;
        try { await navigator.clipboard.writeText(location.origin + (folder ? "/f/" + folder : "/submission/" + token)); ok = true; } catch (e) { /* the address bar has it */ }
        copyBtn.textContent = ok ? "Copied" : "Copy it from the address bar";
        clearTimeout(backTo);
        backTo = setTimeout(() => { copyBtn.textContent = "Copy link"; }, 2500);
    });
    $("album-again").addEventListener("click", () => {
        // load() hides the button, which would drop the focus.
        $("album-main").focus({ preventScroll: true });
        load();
    });
    load();
})();
