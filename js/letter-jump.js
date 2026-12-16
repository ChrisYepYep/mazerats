/* Type-to-jump, site-wide — pressing a single letter (while not typing into
   a text field elsewhere on the page) scrolls every currently-visible
   .chrome-list on the page to its first entry whose name starts with that
   letter, same convention as a native file picker's list view. Originally
   admin-only and hardcoded to the rooms list; generalized here to run on
   any page that loads this script and react to every list on it (admin's
   rooms/events/admins lists, the homepage's browse and featured lists) —
   whichever ones are actually visible at the time, so a hidden tab's list
   is left alone. Reads whatever's actually rendered right now, so it
   respects each list's current search/sort — jumping to "the first M"
   means the first one in view, not necessarily alphabetically first if the
   list isn't sorted by name. */
document.addEventListener("keydown", e => {
    // No `key` at all (30 Sept 2026): Chrome's autofill fires a keydown with
    // none when it fills the sign-in box, and reading .length threw.
    if (typeof e.key !== "string" || e.key.length !== 1 || !/[a-z]/i.test(e.key)) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const active = document.activeElement;
    // contenteditable too: typing into an editable region is typing, even
    // though the element doing it is a <div>.
    if (active && (active.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName))) return;

    /* Not while something is open over the page. The lists behind a window
       are still "visible" by the offsetParent test below — the overlay
       covers them, it does not hide them — so a letter pressed inside a
       daily game or a maze's own window used to scroll the archive
       underneath it, and the player closed the window to find themselves
       somewhere else entirely.

       Two markers, because the site's windows do not all set the same one:
       the daily games and the progress window add body.modal-open, while
       the maze modal and the image lightbox only put .open on their own
       overlay. Either is enough to mean "the page behind is not what the
       keyboard is talking to". */
    if (document.body && document.body.classList.contains("modal-open")) return;
    if (document.querySelector(".modal-overlay.open, .lightbox-overlay.open")) return;
    /* The Habbo Console sets neither marker: it is shown by switching its
       own inline display, so letters typed while reading it (or pressed on
       one of its buttons) went on scrolling the archive behind it. Checked
       both ways — shown at all, or holding focus — since either means the
       keyboard is talking to the console. getClientRects rather than
       offsetParent, which reads null for a position: fixed box even when
       it is on screen. */
    const consoleModal = document.getElementById("console-modal");
    if (consoleModal && (consoleModal.getClientRects().length > 0 || consoleModal.contains(active))) return;
    // Your Profile too (4 Oct 2026): a floating window like the console,
    // shown by its own .open, which neither marker above sees.
    const profile = document.getElementById("progress-overlay");
    if (profile && (profile.classList.contains("open") || profile.contains(active))) return;
    // Pura Panic too (6 Oct 2026): its keys are letters (Z, X, P, W, A, S, D).
    const pura = document.getElementById("pura-overlay");
    if (pura && (pura.classList.contains("open") || pura.contains(active))) return;
    /* And the homepage's other game windows (30 Oct 2026, the bug scan):
       Scout's Trail takes P, M and F, Fallin' Furni's window F, and both
       scrolled the archive behind them. */
    for (const id of ["ff-overlay", "rr-overlay"]) {
        const w = document.getElementById(id);
        if (w && (w.classList.contains("open") || w.contains(active))) return;
    }
    /* And the Hallway (16 Dec 2026 scan): it slides the archive away rather
       than hiding it, so the lists still pass the offsetParent test and a
       letter pressed with the focus outside its frame scrolled them. */
    if (document.documentElement.classList.contains("hallway-open")) return;

    const letter = e.key.toLowerCase();
    /* Matched on the same reading of the name the sort uses (sortableName
       in js/site.js), not on the raw rendered text — otherwise the two
       disagree about where a name lives. "A Horrible Maze" sorts under H,
       so H is the key that has to find it, and a name opening with one of
       the font's picture glyphs has to be reachable by its first real
       letter rather than by nothing at all.

       Guarded because letter-jump.js is loaded by pages that may not have
       site.js; falling back to the raw text is the old behaviour. */
    const readable = typeof sortableName === "function"
        ? (text => sortableName(text))
        : (text => text);

    /* A jump, not a glide, for anyone who has asked for less motion. The
       rest of the site honours prefers-reduced-motion (the gallery swaps
       rather than slides, the carousel never advances), and this was the
       one scroll that animated regardless — a smooth run down a long list
       on every key press. Read per press, so switching the setting takes
       effect without a reload. */
    const reduceMotion = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    const behavior = reduceMotion ? "auto" : "smooth";

    document.querySelectorAll(".chrome-list").forEach(list => {
        if (list.offsetParent === null) return;
        const match = Array.from(list.querySelectorAll(":scope > .chrome-list-row")).find(row => {
            const h3 = row.querySelector("h3");
            return h3 && readable(h3.textContent.trim()).toLowerCase().startsWith(letter);
        });
        if (match) match.scrollIntoView({ behavior, block: "nearest" });
    });
});
