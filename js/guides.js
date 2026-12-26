/* ===========================================================
   Maze Rats — the Guides window

   How-to guides for furni mazes, read in a window on the homepage rather
   than on a page of their own, so a guide is always a click away from the
   mazes it talks about (a link in a guide opens the maze itself).

   Two views in one window:
     LIST    every published guide as a card, with a category filter
     READER  one guide: its summary, a contents list, and its sections,
             each with the picture that shows it

   ADDRESSES. /guides is a rewrite to this page (netlify.toml), so it can
   be linked and shared; a single guide is /guides/<slug>, the slug
   following its title (netlify/functions/_slugs.js). That address is
   served by netlify/functions/share.js: this page, with the guide's own
   preview tags written in. The old /guides?g=<id> form still opens the
   guide, and is rewritten to the clean address. Opening the
   window from the menu pushes one history entry, so Back closes it, as it
   does for a maze; a guide opened from the list's cards adds one more, so
   Back returns to the list (1 Oct 2026), and moving between guides inside
   the reader replaces that entry rather than stacking more.

   The guides come from netlify/functions/guides.js, and are edited in the
   /warren Guides panel (js/admin-guides.js). Their text is rendered by
   js/guide-text.js, which escapes it first. js/home.js reads them through
   window.Guides to put them in What's New.
   =========================================================== */
(function () {
    "use strict";

    const overlay = document.getElementById("guides-overlay");
    const body = document.getElementById("guides-body");
    const win = document.getElementById("guides-window");
    const closeBtn = document.getElementById("guides-close");
    if (!overlay || !body || !win || typeof GuideText === "undefined") return;

    const URL_ = "/.netlify/functions/guides";
    const esc = GuideText.esc;

    let guides = [];            // published, as the server orders them
    let loaded = false;
    let failed = false;
    let loading = null;
    let asking = 0;             // requests still in flight (see draw)
    const listeners = [];

    let view = { id: null };    // null = the list
    let category = "";          // the list's filter; "" = all
    let ownsEntry = false;      // this window pushed the history entry it is on
    let pendingBack = false;    // a Back of our own is in flight
    let pendingPush = null;     // an address waiting for that Back to land
    let basePath = "/home";     // where closing returns the address to
    let triggerEl = null;
    let triggerKey = "";        // its data-focus-key, to find it by if the archive is redrawn under the window
    let retriedFor = null;      // a missing guide id already re-asked for, uncached
    let listPlace = null;       // { scroll, card }: where the list was when a card was opened
    let listBackPending = false; // "‹ All guides" has stepped Back and it has not landed
    let listBackTimer = null;
    let listBackLanded = 0;     // when it landed (see the click handler)

    // ------------------------------------------------------------ loading

    /* fresh: ask past the CDN's copy. The public list is cached at the edge
       for a minute and served stale for up to a day while it refreshes
       (netlify/functions/_cache.js), so a guide published a moment ago can
       be missing from it, and one just edited can show its old words. A
       query string the function ignores is a different cache key. */
    /* And on a 10s leash, like js/api.js's _getWithFallback. A request that
       hung never reached the catch below, so `loading` stayed set to a
       promise that would never settle: the window sat on its loading state,
       and every later open returned that same dead promise instead of
       asking again. The abort lands in the catch like any failure, which
       clears `loading` and draws the existing retry state. The timer is not
       cleared on the headers, so a body that stalls is covered as well.

       TWO ATTEMPTS, 10s then 15s — the pair _getWithFallback uses, and for
       its reason: the likeliest cause of a slow answer is a cold function,
       and the second ask usually finds it warm. With one 10s attempt a cold
       start on a phone was "Couldn't load the guides" and a Retry button,
       for a list that would have arrived a couple of seconds later. */
    const LOAD_ATTEMPTS = [10000, 15000];

    function fetchList(url) {
        const attempt = i => {
            const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
            const timer = controller ? setTimeout(() => controller.abort(), LOAD_ATTEMPTS[i]) : null;
            return fetch(url, {
                headers: { Accept: "application/json" },
                signal: controller ? controller.signal : undefined
            })
                .then(res => (res.ok ? res.json() : Promise.reject(new Error(String(res.status)))))
                .then(list => { clearTimeout(timer); return list; }, e => {
                    clearTimeout(timer);
                    if (i + 1 < LOAD_ATTEMPTS.length) return attempt(i + 1);
                    throw e;
                });
        };
        return attempt(0);
    }

    /* Only the NEWEST ask may change what the window knows (30 Sept 2026).
       A fresh ask can go out while an older one is still on its way (the
       second look for a missing guide, after a failed load left `loading`
       clear and a reopen asked again), and whichever answered LAST won: the
       CDN's older list landing after the fresh one put back the list that
       lacked the guide, and the window said it "isn't available". An older
       answer, or an older failure, is now ignored; the count of asks in
       flight still comes down for it. An older LIST is still taken while
       the window has none at all — the newer ask failing first left the
       window on "couldn't be loaded" with a good list thrown away. */
    let loadSeq = 0;

    function load(fresh) {
        if (loading && !fresh) return loading;
        failed = false;
        asking++;
        const seq = ++loadSeq;
        loading = fetchList(URL_ + (fresh ? `?fresh=${Date.now()}` : ""))
            .then(list => {
                if (seq !== loadSeq && loaded) return;
                guides = Array.isArray(list) ? list.filter(g => g && g.id) : [];
                loaded = true;
                listeners.forEach(fn => { try { fn(); } catch (e) { /* one listener is not the others' problem */ } });
            })
            .catch(() => { if (seq === loadSeq) { failed = true; loading = null; } })
            .then(() => { asking--; redraw(); });
        return loading;
    }

    /* A DRAFT'S LINK (12 Dec 2026, the owner's; as js/articles.js has it):
       /guides/<slug>?draft=<key> opens a draft here for whoever has the link.
       It is fetched on its own (?draft= on the guides function) and kept
       apart from `guides`, so no list, What's New or "More guides" shows it. */
    const draftAsked = (() => { try { return new URLSearchParams(location.search).get("draft") || ""; } catch (e) { return ""; } })();
    const drafts = new Map();   // id -> the guide its key opened
    function loadDraft(key) {
        if (!/^[a-f0-9]{24}$/.test(key)) return;
        asking++;
        /* On a leash, as the list's asks are (13 Dec 2026, the bug scan): one
           that hung kept `asking` up for good, so the window said "Loading
           the guide…" for ever instead of "isn't available". */
        const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
        const timer = controller ? setTimeout(() => controller.abort(), LOAD_ATTEMPTS[LOAD_ATTEMPTS.length - 1]) : null;
        fetch(`${URL_}?draft=${encodeURIComponent(key)}`, { headers: { Accept: "application/json" }, signal: controller ? controller.signal : undefined })
            .then(res => (res.ok ? res.json() : null))
            .then(g => { if (g && g.id) drafts.set(g.id, g); }, () => {})
            .then(() => { clearTimeout(timer); asking--; redraw(); });
    }
    const isDraft = g => !!(g && g.status !== "published");

    const isOpen = () => overlay.classList.contains("open");
    // A guide by its address or its id: view.id is whichever the address
    // named, until the list arrives to say which guide that is.
    const byId = key => (key ? guides.find(g => window.RecordAddress.matches(g, key))
        || [...drafts.values()].find(g => window.RecordAddress.matches(g, key)) || servedGuide(key) : null) || null;

    /* The guide the share function served this page for, when the address
       it was served at is the one being asked about (its
       <meta name="mazerats:record">, see netlify/functions/share.js). The
       guides list is edge-cached, so a guide renamed a moment ago is still
       listed under its old address and its new one found nothing; the id
       in the tag never changes. */
    function servedGuide(key) {
        const tag = document.querySelector('meta[name="mazerats:record"]');
        const m = tag && /^guide:(.+)$/.exec(tag.getAttribute("content") || "");
        const here = window.RecordAddress.parse(location.pathname);
        if (!m || !here || here.kind !== "guide" || here.key !== key) return null;
        return guides.find(g => g.id === m[1]) || null;
    }

    // ------------------------------------------------------------ helpers

    /* The UTC day (4 Nov 2026), the same one GuideText.wasUpdated decides
       "Updated" or "Added" by and What's New groups its log by. */
    function longDate(iso) {
        const d = new Date(iso);
        if (isNaN(d)) return "";
        return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
    }

    function categories() {
        const seen = [];
        guides.forEach(g => { if (g.category && !seen.includes(g.category)) seen.push(g.category); });
        return seen;
    }

    // A picture as the page shows it. Guide pictures are small pixel-art
    // screenshots, so they are drawn at their own size, never resampled
    // up by an image service. The list's cards pass in a whole-number
    // scale-down of it (GuideText.thumbSrc, 30 Sept 2026) rather than
    // the full upload; the guide itself shows the original.
    const pic = (src, alt, cls) => src
        ? `<img class="${cls}" src="${esc(src)}" alt="${esc(alt || "")}" loading="lazy" decoding="async">`
        : "";

    // ------------------------------------------------------------ drawing

    function listHtml() {
        if (!loaded) {
            return failed
                ? `<p class="guides-note">The guides couldn't be loaded just now. <button type="button" class="guides-textbtn" data-act="retry">Try again</button></p>`
                : `<p class="guides-note is-loading">Loading the guides…</p>`;
        }
        if (!guides.length) return `<p class="guides-note">There are no guides yet. Check back soon.</p>`;

        const cats = categories();
        /* A filter whose category has gone (30 Sept 2026): the list was
           read again past the cache and no published guide carries it now,
           or only one category is left. Kept, it filtered to nothing (or
           hid the uncategorised guides) — and with fewer than two categories
           the chips are not drawn, so there was no "All" to press. */
        if (category && (cats.length < 2 || !cats.includes(category))) category = "";
        const shown = guides.filter(g => !category || g.category === category);
        const chips = cats.length > 1 ? `
            <div class="guides-cats" role="group" aria-label="Guide category">
                <button type="button" class="guides-cat${category ? "" : " is-on"}" data-cat="" aria-pressed="${!category}">All</button>
                ${cats.map(c => `<button type="button" class="guides-cat${c === category ? " is-on" : ""}" data-cat="${esc(c)}" aria-pressed="${c === category}">${esc(c)}</button>`).join("")}
            </div>` : "";

        return `
            <p class="guides-intro">How furni mazes work, and how to get through them. Every trick here turns up somewhere in the archive.</p>
            ${chips}
            <ul class="guides-cards">
                ${shown.map(g => {
                    // No picture anywhere in the guide: the card is words only,
                    // rather than an empty box where a picture would be.
                    const thumb = GuideText.thumbOf(g);
                    return `
                    <li>
                        <a class="guides-card${thumb ? "" : " no-thumb"}" href="${esc(addressFor(g.id))}" data-guide="${esc(g.id)}">
                            ${thumb ? `<span class="guide-thumb guides-card-thumb">${pic(GuideText.thumbSrc(thumb, 150), "", "")}</span>` : ""}
                            <span class="guides-card-text">
                                ${g.category ? `<span class="guides-pill">${esc(g.category)}</span>` : ""}
                                <span class="guides-card-title">${esc(g.title)}</span>
                                <span class="guides-card-summary">${esc(GuideText.plain(g.summary))}</span>
                                <span class="guides-card-meta">${(g.sections || []).length} ${(g.sections || []).length === 1 ? "section" : "sections"}</span>
                            </span>
                        </a>
                    </li>`;
                }).join("")}
            </ul>`;
    }

    /* Under the title, before the summary (12 Dec 2026, the owner's): the
       category, the maze or event the guide is linked to (in the maze
       window's dashed "More by" chip, opening it as a maze named in the
       text does), and Draft on a draft opened by its link. */
    function linkedOf(g) {
        if (!g.linkId || (g.linkKind !== "maze" && g.linkKind !== "event")) return null;
        const AR = window.ArchiveRecords;
        const rec = AR && typeof AR.find === "function" ? AR.find(g.linkKind, g.linkId) : null;
        /* Gone from the archive since the guide was saved (13 Dec 2026, the
           bug scan): pressed, it left the site for "Not in the archive". Once
           the archive is in and it isn't there, no pill. Until then it is
           drawn, and redrawn when the archive lands (Guides.refresh). */
        if (!rec && AR && typeof AR.loaded === "function" && AR.loaded()) return null;
        const name = (rec && (rec.name || rec.title)) || g.linkTitle || (g.linkKind === "maze" ? "Linked maze" : "Linked event");
        return { kind: g.linkKind, id: g.linkId, name };
    }
    function pillsHtml(g) {
        const link = linkedOf(g);
        const parts = [
            g.category ? `<span class="guides-pill">${esc(g.category)}</span>` : "",
            link ? `<button type="button" class="tag tag-filter tag-by guide-linked-pill" data-guide-${link.kind}="${esc(link.id)}" aria-label="Open the linked ${link.kind}: ${esc(link.name)}" title="Open ${esc(link.name)}">${esc(link.name)}</button>` : "",
            isDraft(g) ? `<span class="guides-pill guides-draft-pill">Draft</span>` : ""
        ].filter(Boolean);
        return parts.length ? `<div class="guide-pills">${parts.join("")}</div>` : "";
    }

    function readerHtml(g) {
        const sections = g.sections || [];
        /* "In this guide" lists the sections that have a heading, and is
           drawn only when three or more do (1 Oct 2026): it counted every
           section but listed only the headed ones, so a guide of untitled
           sections showed an empty box. */
        const heads = sections.map((s, i) => [s, i]).filter(([s]) => s.heading);
        /* Headings typed inside the text sit under the guide's title (h3)
           and its section titles (h4), for a screen reader's outline (1 Oct
           2026): a section's "## " is an h5 and its "### " an h6, the
           summary's an h4 and h5. They look the same, styled by class. */
        // By the reader's day, as What's New decides it (js/guide-text.js).
        const updated = isDraft(g) ? "" : GuideText.wasUpdated(g)
            ? `Updated ${longDate(g.updatedAt)}` : (g.publishedAt ? `Added ${longDate(g.publishedAt)}` : "");
        // Beside the summary, framed like the section pictures.
        const thumb = GuideText.thumbOf(g);
        return `
            <nav class="guides-crumbs">
                <button type="button" class="modal-share-btn guides-back-btn" data-act="list"><span class="modal-share-label">All guides</span></button>
                <button type="button" class="modal-share-btn" data-act="copy" aria-label="Copy a link to ${esc(g.title)}"><span class="modal-share-label">Share</span></button>
            </nav>
            <header class="guide-head${thumb ? " has-thumb" : ""}">
                <div class="guide-head-text">
                    <h3 class="guide-title" id="guide-title">${esc(g.title)}</h3>
                    ${pillsHtml(g)}
                    ${g.summary ? `<div class="guide-summary">${GuideText.render(g.summary, { level: 4 })}</div>` : ""}
                    ${updated ? `<p class="guide-date">${esc(updated)}</p>` : ""}
                </div>
                ${thumb ? `<span class="guide-thumb guide-head-thumb">${pic(thumb, g.title, "")}</span>` : ""}
            </header>
            ${heads.length > 2 ? `
                <nav class="guide-contents" aria-label="In this guide">
                    <p class="guide-contents-title">In this guide</p>
                    <ol>${heads.map(([s, i]) =>
                        `<li><button type="button" class="guides-textbtn" data-jump="${i}">${esc(s.heading)}</button></li>`).join("")}</ol>
                </nav>` : ""}
            ${sections.map((s, i) => `
                <section class="guide-section" id="guide-section-${i}">
                    ${s.heading ? `<h4 class="guide-section-title">${esc(s.heading)}</h4>` : ""}
                    ${GuideText.isReveal(s) ? GuideText.revealFigure(s, pic) : s.image ? `
                        <figure class="guide-figure is-zoomable${s.plain ? " is-plain" : ""}" title="Click to see it bigger"
                            role="button" tabindex="0" aria-expanded="false" aria-label="${esc(s.heading ? `Picture: ${s.heading}, bigger` : "Picture, bigger")}">
                            ${pic(s.image, s.heading, "guide-img")}
                        </figure>` : ""}
                    <div class="guide-body${s.justify ? " is-justified" : ""}">${GuideText.render(s.body, { level: 5 })}</div>
                </section>`).join("")}
            ${moreHtml(g)}
            <p class="guides-copied" role="status" aria-live="polite"></p>`;
    }
    // "More guides", from the list (its own so patchReader can put it in when the list lands).
    function moreHtml(g) {
        const others = guides.filter(o => o.id !== g.id).slice(0, 3);
        return others.length ? `<aside class="guide-more">
                    <p class="guide-contents-title">More guides</p>
                    <ul>${others.map(o => `<li><a class="guide-link" href="${esc(addressFor(o.id))}" data-guide="${esc(o.id)}">${esc(o.title)}</a></li>`).join("")}</ul>
                </aside>` : "";
    }

    /* DRAWN ONCE, NOT AGAIN FOR THE SAME GUIDE (13 Dec 2026, the bug scan):
       a draft opened by its link was drawn when the draft came and again
       when the list read landed a moment later, which put an open Reveal
       back and the reader back at the top. A list (or draft) read landing,
       or the archive arriving, now redraws only if the guide shown has
       changed; if not, only the parts that hang on the list and the archive
       (the linked pill, "More guides") are written, and only if they differ. */
    let drawnGuide = null;      // the guide the reader was last built for, or null
    const drawnExtras = { pills: "", more: "" };    // what the reader last wrote for them
    const sameGuide = (x, y) => x === y || (!!x && !!y && JSON.stringify(x) === JSON.stringify(y));
    function patchReader(g) {
        const head = body.querySelector(".guide-head-text");
        if (!head) return false;
        const swap = (sel, part, html, place) => {
            if (drawnExtras[part] === html) return;
            drawnExtras[part] = html;
            const old = body.querySelector(sel);
            const hadFocus = !!old && old.contains(document.activeElement);
            if (old) {
                if (html) old.insertAdjacentHTML("afterend", html);
                old.remove();
            } else if (html) place(html);
            if (hadFocus) focusHeading(g);
        };
        swap(".guide-pills", "pills", pillsHtml(g), html => {
            const title = head.querySelector(".guide-title");
            if (title) title.insertAdjacentHTML("afterend", html);
        });
        swap(".guide-more", "more", moreHtml(g), html => {
            const note = body.querySelector(".guides-copied");
            if (note) note.insertAdjacentHTML("beforebegin", html);
        });
        return true;
    }
    function redraw() {
        if (!isOpen()) return;
        const g = view.id ? byId(view.id) : null;
        if (g && drawnGuide && sameGuide(g, drawnGuide) && patchReader(g)) return;
        draw();
    }

    /* opts.focus: the view changed from inside the window, so focus goes to
       the new view's heading. Rebuilding #guides-body otherwise drops focus
       to <body>, and a keyboard or screen-reader user is thrown out of the
       window. A redraw that swept away whatever had focus inside the body
       (the list arriving under "Try again", say) does the same. */
    function draw(opts) {
        const o = opts || {};
        const hadFocus = body.contains(document.activeElement);
        const g = view.id ? byId(view.id) : null;
        // A picture zoomed out of the old drawing goes with it (taken back below).
        const zoomed = [...body.querySelectorAll(".is-zoomed")];
        drawnGuide = null;
        if (view.id && loaded && !g) {
            if (retriedFor !== view.id) {
                // Not in the list we have, which may be the CDN's older copy
                // (a guide published a moment ago, or the /warren View link):
                // ask once more past the cache before saying it isn't there.
                retriedFor = view.id;
                body.innerHTML = `<p class="guides-note is-loading">Loading the guide…</p>`;
                load(true);
            } else if (asking) {
                // That second ask, sent again from "Try again", still going.
                body.innerHTML = `<p class="guides-note is-loading">Loading the guide…</p>`;
            } else if (failed) {
                /* The second ask never got an answer (30 Sept 2026). That
                   says nothing about whether the guide exists, so it is the
                   retry note, not "isn't available" — which, for a guide
                   published a moment ago on a flaky connection, was wrong. */
                body.innerHTML = `<p class="guides-note">Couldn't load that guide. <button type="button" class="guides-textbtn" data-act="retry-guide">Try again</button></p>`;
            } else {
                // A link to a guide that is not (or no longer) published.
                body.innerHTML = `<p class="guides-note">That guide isn't available. <button type="button" class="guides-textbtn" data-act="list">See all guides</button></p>`;
            }
        } else {
            body.innerHTML = g ? readerHtml(g) : listHtml();
            if (g) {
                drawnGuide = g;
                drawnExtras.pills = pillsHtml(g);
                drawnExtras.more = moreHtml(g);
            }
        }
        dropZooms(zoomed);
        // The guide's own look, on its window alone (GuideText.applyLook); the list wears the site's.
        GuideText.applyLook(overlay, g ? g.look || "" : "");
        win.setAttribute("aria-labelledby", g ? "guide-title" : "guides-title");
        if (isOpen()) {
            /* Not while the list that says which guide the address names is
               still on its way (1 Oct 2026). A pasted /guides/<slug> link
               opens the window at once, and this named it "Guides — Maze
               Rats" (canonical /guides) over the guide's own title, which
               share.js had written, until the list landed a moment later
               and put it back: the tab's title flickered. What the page was
               served with stands until then. Once a list is here, a guide
               it lacks is named as the Guides, as before. */
            if (g || !view.id || (loaded && !asking)) setMeta(g);
            // The address the guide was reached by (an old ?g= link, its id)
            // becomes its own, now the list has said which guide it names.
            if (g && onGuidesPath() && pendingPush === null && location.pathname + location.search !== addressFor(g.id)) {
                try { history.replaceState(history.state, "", addressFor(g.id)); } catch (e) { /* fine */ }
            }
        }
        if (o.focus || hadFocus) {
            // Back to the list from a card: that card, not the heading.
            const card = !g && o.card ? [...body.querySelectorAll("[data-guide]")].find(a => a.dataset.guide === o.card) : null;
            if (card) card.focus({ preventScroll: true });
            else focusHeading(g);
        }
    }

    /* A ZOOMED PICTURE GOES WITH ITS GUIDE (13 Dec 2026, the bug scan): on
       a phone, Back while one was zoomed closed the guide and left the
       dimmed page and the big picture over the homepage until tapped; a
       redraw under it did the same. Its figure is gone or hidden by then,
       so it is taken away at once, not flown back. */
    function dropZooms(figs) {
        (figs || [...body.querySelectorAll(".is-zoomed")]).forEach(fig => {
            try { if (fig._zoom) fig._zoom.close(); } catch (e) { /* one stuck picture is not the window's problem */ }
        });
    }

    function focusHeading(g) {
        const h = g ? document.getElementById("guide-title") : document.getElementById("guides-title");
        if (!h) return;
        if (!h.hasAttribute("tabindex")) h.setAttribute("tabindex", "-1");
        h.focus({ preventScroll: true });
    }

    /* The page's own title, canonical and og:url name the archive. While the
       window is open they name what it shows, so a bookmark, a share sheet or
       a crawler that runs the page gets the guide's address, not /home's.
       The archive's are put back on close (PageMeta in js/site.js). */
    /* "X | Maze Rats", as netlify/functions/share.js titles a guide's
       page (1 Oct 2026): it said "X — Maze Rats Guides", so the tab's title
       changed under the reader the moment the list arrived. */
    let metaHeld = false;       // this window has named the page (see draw)
    function setMeta(g) {
        if (!window.PageMeta) return;
        metaHeld = true;
        window.PageMeta.set("guides", g ? `${g.title} | Maze Rats` : "Guides | Maze Rats",
            "https://mazerats.net" + addressFor(g ? g.id : null));
    }

    /* Closed before it ever named the page (a pasted guide link shut
       before the list came, see draw): the page still has the guide's
       tags share.js served it with, and closing is what hands back the
       archive's. Naming it first gives PageMeta a hold to let go of. */
    function restoreMeta() {
        if (!window.PageMeta) return;
        if (!metaHeld) setMeta(null);
        window.PageMeta.restore("guides");
        metaHeld = false;
    }

    // ------------------------------------------------------------ address

    /* A guide's address, /guides/<slug>: the same one it is shared at, so a
       chat client unfurls it with the guide's own title and thumbnail (see
       netlify/functions/share.js). Before the list has arrived a guide is
       only known by what the address said, which is used as it stands. */
    function addressFor(key) {
        if (!key) return "/guides";
        const g = byId(key);
        // A draft keeps its key in the address, so a reload or a copied link still opens it.
        if (g && isDraft(g) && g.draftKey) return `${window.RecordAddress.of("guide", g)}?draft=${encodeURIComponent(g.draftKey)}`;
        return g ? window.RecordAddress.of("guide", g) : `/guides/${encodeURIComponent(key)}`;
    }

    // The guide the address names: /guides/<slug>, or the old ?g=<id>.
    function idFromAddress() {
        const p = window.RecordAddress.parse(location.pathname);
        if (p && p.kind === "guide") return p.key;
        try { return new URLSearchParams(location.search).get("g") || null; } catch (e) { return null; }
    }

    const onGuidesPath = () => /^\/guides(?:\/[^/]+)?\/?$/.test(location.pathname);

    function setAddress(id) {
        // A push still waiting on our own Back: rewriting the address now
        // would rewrite the entry being left, so the waiting push takes it.
        if (pendingPush !== null) { pendingPush = addressFor(id); return; }
        try { history.replaceState(history.state, "", addressFor(id)); } catch (e) { /* sandboxed: the window still works */ }
    }

    // Whether the entry the browser is on is one this window pushed. The
    // state object survives Back and Forward, so it answers for either.
    // This document's own token, not `true` (1 Oct 2026): the state also
    // outlives a reload, and an entry left by the page before it is not
    // ours to step back off — see the same fix in js/glyphs.js.
    const TOKEN = Math.random().toString(36).slice(2) + Date.now().toString(36);
    const isOurEntry = () => !!(history.state && history.state.guides === TOKEN);

    /* BACK FROM A GUIDE GOES TO THE LIST (1 Oct 2026, the owner's). A
       guide opened from the list's cards used to replace the list's entry,
       so Back (a phone's back gesture above all) closed the whole window
       instead of going back to the list. A card now pushes one more entry,
       marked step 2, and `below` says whether the list's entry under it is
       ours too. Moving from guide to guide inside the reader still
       replaces, so only one guide ever sits above the list. "‹ All guides"
       on that entry is a Back, and closing steps off both (or, over a
       pasted link's entry that is not ours, off ours and then rewrites
       the pasted one, as closing always has). */
    const onDeepEntry = () => isOurEntry() && history.state.step === 2;
    let pendingReplace = null;  // an address for the entry our Back lands on
    let pendingThen = null;     // what to run once that Back has landed
    function pushGuide(id) {
        try {
            history.pushState({ guides: TOKEN, step: 2, below: isOurEntry() }, "", addressFor(id));
        } catch (e) { setAddress(id); }
    }

    // ------------------------------------------------------------ open/close

    /* opts.focus: see draw(). opts.toList: back to the list from a guide
       (Back, or "‹ All guides"), which comes back where it was left, scrolled
       to the same place with focus on the card that was opened (1 Oct 2026).
       It used to come back at the top with focus on the heading, so a phone
       scrolled down again and a keyboard tabbed through every card again. */
    function show(id, opts) {
        const o = opts || {};
        view = { id: id || null };
        const place = !view.id && o.toList ? listPlace : null;
        if (!view.id) listPlace = null;
        draw(place ? Object.assign({}, o, { card: place.card }) : o);
        body.scrollTop = place ? place.scroll : 0;
    }

    /* opts.fromAddress: opened because the address says so (a pasted link,
       or Forward), so there is nothing of ours to push. Whether the entry is
       ours comes from its state: Forward onto an entry this window pushed
       earlier owns it, and closing steps back off it as a Back would,
       rather than rewriting it into a second /home that the next Back
       press seems to do nothing on. A pasted link's entry is the visitor's
       way into the site and is never ours. */
    /* THE WAY BACK TO A GUIDE (26 Dec 2026): left for an article it links
       to, its place goes with its own history entry, as an article's does
       (notePlace in js/articles.js). Needed only when that article leads to
       another guide, which takes this window over. */
    const places = new Map();
    function notePlace(link) {
        if (!view.id || pendingBack || pendingPush !== null || !onGuidesPath()) return;
        const key = `${TOKEN}-${places.size}`;
        places.set(key, { id: view.id, scroll: body.scrollTop, link: [...body.querySelectorAll("a")].indexOf(link), opener: triggerEl, openerKey: triggerKey });
        try { history.replaceState(Object.assign({}, history.state, { guidePlace: key }), "", location.href); } catch (e) { /* sandboxed */ }
    }
    function restorePlace() {
        const left = places.get(history.state && history.state.guidePlace);
        if (!left || !drawnGuide || byId(left.id) !== drawnGuide) return;
        body.scrollTop = left.scroll;
        triggerEl = left.opener;
        triggerKey = left.openerKey;
        const link = body.querySelectorAll("a")[left.link];
        if (link) link.focus({ preventScroll: true });
    }

    function open(id, opts) {
        const o = opts || {};
        if (!o.fromAddress) {
            // An article still open under the maze this was pressed in would cover this window: Back opens it again.
            if (window.Articles && window.Articles.isOpen()) window.Articles.close({ fromHistory: true, keepFocus: true });
            // Open, but under an article whose address this is: a step of its own, so closing comes back to the article.
            if (isOpen() && pendingPush === null && !onGuidesPath()) close({ fromHistory: true, keepFocus: true });
        }
        if (!isOpen()) {
            if (window.Track && typeof Track.event === "function") Track.event("guide-open", id ? String(id) : "list");
            listPlace = null;
            triggerEl = document.activeElement;
            triggerKey = (triggerEl && triggerEl.dataset && triggerEl.dataset.focusKey) || "";
            if (!o.fromAddress) {
                if (pendingBack) {
                    /* Closed and reopened before our history.back() has
                       landed: a push now would be the entry that Back pops.
                       It waits for the popstate instead (as js/home.js does
                       for the room window). */
                    pendingPush = addressFor(id);
                    ownsEntry = false;
                } else {
                    basePath = location.pathname + location.search + location.hash;
                    try {
                        history.pushState({ guides: TOKEN }, "", addressFor(id));
                        ownsEntry = true;
                    } catch (e) { ownsEntry = false; }
                }
            } else {
                basePath = "/home";
                ownsEntry = !!o.owned;
            }
            overlay.classList.add("open");
            document.body.classList.add("modal-open");
        } else {
            setAddress(id);
        }
        /* Asked for BEFORE the first draw (30 Sept 2026). After a failed
           load, drawing first showed "couldn't be loaded ... Try again" for
           the whole of the new attempt this open was already making, since
           load() is what clears `failed`; now the window says it is
           loading while it is. */
        load();
        show(id);
        // Back where the reader was, given back after a maze (see onClose).
        if (typeof o.scroll === "number") body.scrollTop = o.scroll;
        win.focus();
    }

    /* opts.fromHistory: the address has already moved on (Back), so only
       the window closes. opts.keepFocus: something else is opening in its
       place and will take focus itself. opts.handOff: the room window is
       opening in its place and takes over the entry this window pushed
       (see "guides" in js/home.js's syncModalHistory), so an entry of ours
       is left exactly as it is. An entry that is not ours is rewritten to
       the address underneath as usual. */
    function close(opts) {
        const o = opts || {};
        if (!isOpen()) return;
        overlay.classList.remove("open");
        // Not while another window is still open under it, as in js/articles.js.
        if (!document.querySelector(".modal-overlay.open")) document.body.classList.remove("modal-open");
        dropZooms();
        GuideText.applyLook(overlay, "");
        restoreMeta();
        listPlace = null;
        listBackPending = false;
        clearTimeout(listBackTimer);
        let deferred = false;
        if (!o.fromHistory) {
            if (pendingBack) {
                // Reopened and closed again while our Back is still in
                // flight: that Back already lands where closing wants to be.
                pendingPush = null;
            } else if (onDeepEntry() && !o.replace) {
                /* On a guide pushed from the list (see onDeepEntry). Off
                   both entries when the list's is ours; a hand-off waits
                   one Back, to the list's entry, and the room window then
                   replaces that, leaving the stack a hand-off from the
                   list would have. */
                const below = !!history.state.below;
                const steps = below && !o.handOff ? 2 : 1;
                /* The entry under this one is about to be rewritten (to the
                   address underneath, or into the room window's), so this
                   one, left in Forward, no longer sits on a list of ours
                   (1 Oct 2026). Kept as it was, Forward onto it and then
                   "‹ All guides" stepped Back onto the maze, opening it, or
                   onto /home, closing the window. Unmarked, it is a pasted
                   link's entry: the list is drawn in place. */
                if (!below || o.handOff) {
                    try { history.replaceState(null, "", location.pathname + location.search + location.hash); } catch (e) { /* fine */ }
                }
                if (!below) pendingReplace = basePath || "/home";
                if (o.handOff && typeof o.then === "function") { pendingThen = o.then; deferred = true; }
                pendingBack = true;
                history.go(-steps);
            } else if (ownsEntry && o.handOff) {
                // Left for the room window to replace.
            } else if (ownsEntry && !o.replace) {
                pendingBack = true;
                history.back();
            } else {
                try { history.replaceState(null, "", basePath || "/home"); } catch (e) { /* fine */ }
            }
        }
        ownsEntry = false;
        if (!deferred && typeof o.then === "function") o.then();
        let back = triggerEl;
        triggerEl = null;
        // The card it was opened from, drawn again meanwhile (18 Dec 2026, the bug scan): the same card in the new drawing.
        if (back && !document.body.contains(back) && triggerKey) {
            back = [...document.querySelectorAll("[data-focus-key]")].find(x => x.dataset.focusKey === triggerKey) || null;
        }
        if (o.keepFocus || !back || !document.body.contains(back)) return;
        const landing = back.closest && back.closest("#side-menu") ? document.getElementById("side-spine") : back;
        if (landing && typeof landing.focus === "function") landing.focus({ preventScroll: true });
    }

    window.addEventListener("popstate", () => {
        if (listBackPending) {
            listBackPending = false;
            clearTimeout(listBackTimer);
            listBackLanded = Date.now();
        }
        if (pendingBack) {
            pendingBack = false;
            // Landed on a pasted link's entry under a guide we pushed: it
            // becomes the address underneath, as a close from it would make it.
            if (pendingReplace !== null) {
                try { history.replaceState(null, "", pendingReplace); } catch (e) { /* fine */ }
                pendingReplace = null;
            }
            // A hand-off to the room window that waited for this Back, once
            // every other popstate listener (js/home.js's) has seen it land.
            const then = pendingThen;
            pendingThen = null;
            if (then) setTimeout(then, 0);
            // A reopen that was waiting on this Back gets its entry now that
            // the old one is gone, pushed from the entry it will return to.
            if (pendingPush !== null && isOpen()) {
                basePath = location.pathname + location.search + location.hash;
                try {
                    history.pushState({ guides: TOKEN }, "", pendingPush);
                    ownsEntry = true;
                } catch (e) { ownsEntry = false; }
            }
            pendingPush = null;
            return;
        }
        if (onGuidesPath()) {
            // Forward onto a guides address, or Back from one guide to the
            // list inside the window.
            if (!isOpen()) {
                open(idFromAddress(), { fromAddress: true, owned: isOurEntry() });
                restorePlace();
            }
            /* Back from an article opened over the guide (18 Dec 2026, the bug
               scan): the guide is still drawn under it, so it is left as it
               was, its place and any open Reveal picture too, as
               js/articles.js leaves an article under a maze. */
            else if (drawnGuide && sameGuide(byId(idFromAddress()), drawnGuide)) return;
            else show(idFromAddress(), { focus: true, toList: true });
        } else if (isOpen()) {
            close({ fromHistory: true });
        }
    });

    // ------------------------------------------------------------ clicks

    body.addEventListener("click", e => {
        const t = e.target;
        /* A double-tap on "‹ All guides" (1 Oct 2026). The second tap, while
           the first Back is in flight, was a second Back that closed the
           window; just after it lands, it hit whichever card the list had
           put under the finger and opened that guide. Both are ignored. */
        if (listBackPending) { e.preventDefault(); return; }
        const guideLink = t.closest("[data-guide]");
        if (guideLink && Date.now() - listBackLanded < 350) { e.preventDefault(); return; }
        if (guideLink) {
            if (e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1) return; // a new tab is the browser's
            e.preventDefault();
            // Where the list was, for the way back to it (see show).
            if (!view.id) listPlace = { scroll: body.scrollTop, card: guideLink.dataset.guide };
            // From the list, a step of its own so Back returns to the list;
            // from a guide's "More guides", in place (see onDeepEntry).
            if (!view.id && pendingPush === null && !pendingBack) pushGuide(guideLink.dataset.guide);
            else setAddress(guideLink.dataset.guide);
            show(guideLink.dataset.guide, { focus: true });
            return;
        }
        const inGuide = t.closest("[data-guide-guide]");
        if (inGuide) {
            if (e.metaKey || e.ctrlKey || e.shiftKey) return;
            e.preventDefault();
            setAddress(inGuide.dataset.guideGuide);
            show(inGuide.dataset.guideGuide, { focus: true });
            return;
        }
        // An article's link is opened by js/home.js, over this window.
        const toArticle = t.closest('a[href^="/article/"]');
        if (toArticle) {
            if (!(e.metaKey || e.ctrlKey || e.shiftKey)) notePlace(toArticle);
            return;
        }
        /* A maze or an event named in a guide opens where every maze opens:
           the room window, over the archive. The guide closes first without
           stepping back (the room window's entry would be raced by our
           Back), and hands its entry over: the room window REPLACES it with
           the maze's address (30 Sept 2026). Rewriting it to /home here and
           letting the room window push on top left /home twice in a row, so
           the Back after closing the maze seemed to do nothing. */
        const record = t.closest("[data-guide-maze], [data-guide-event]");
        if (record) {
            if (e.metaKey || e.ctrlKey || e.shiftKey) return;
            e.preventDefault();
            const kind = record.dataset.guideMaze ? "maze" : "event";
            const id = record.dataset.guideMaze || record.dataset.guideEvent;
            /* Where the reader was, so closing the maze or event gives the
               guide back there (12 Dec 2026, the owner's: a click outside
               it closed the guide "behind" it too). */
            const back = { id: view.id, scroll: body.scrollTop };
            const onClose = () => { if (!isOpen()) open(back.id, { scroll: back.scroll }); };
            // Run by close(): at once, or once its Back off a guide pushed
            // from the list has landed (1 Oct 2026).
            close({ handOff: true, keepFocus: true, then: () => {
                if (!(window.ArchiveRecords && window.ArchiveRecords.open(kind, id, { fromGuides: true, onClose }))) {
                    const to = window.RecordAddress.of(kind, { id });
                    // Leaving: what fails as the page goes is not a site error (26 Oct 2026; js/error-report.js).
                    if (window.MazeErrors && typeof MazeErrors.leaving === "function") MazeErrors.leaving(to);
                    location.href = to;
                }
            } });
            return;
        }
        // A section's picture: see toggleZoom.
        const figImg = t.closest(".guide-figure.is-zoomable .guide-img");
        if (figImg) {
            toggleZoom(figImg.closest(".guide-figure"));
            return;
        }
        const jump = t.closest("[data-jump]");
        if (jump) {
            const target = body.querySelector(`#guide-section-${Number(jump.dataset.jump)}`);
            if (target) {
                body.scrollTo({ top: target.offsetTop - body.offsetTop - 8, behavior: "smooth" });
                const h = target.querySelector(".guide-section-title");
                if (h) { h.setAttribute("tabindex", "-1"); h.focus({ preventScroll: true }); }
            }
            return;
        }
        const cat = t.closest("[data-cat]");
        if (cat) {
            category = cat.dataset.cat;
            draw();
            // The chips are redrawn with the list: focus goes back to the
            // one just pressed rather than to the heading, so arrowing along
            // the filters keeps its place.
            const again = [...body.querySelectorAll("[data-cat]")].find(b => b.dataset.cat === category);
            if (again) again.focus({ preventScroll: true });
            return;
        }
        const act = t.closest("[data-act]");
        if (!act) return;
        // On a guide pushed from the list, "‹ All guides" is Back: the
        // popstate below draws the list.
        if (act.dataset.act === "list") {
            if (onDeepEntry() && !pendingBack && pendingPush === null) {
                // Cleared by the popstate, or after a second if none comes.
                listBackPending = true;
                clearTimeout(listBackTimer);
                listBackTimer = setTimeout(() => { listBackPending = false; }, 1000);
                history.back();
            }
            else { setAddress(null); show(null, { focus: true, toList: true }); }
        }
        else if (act.dataset.act === "retry") { load(); draw({ focus: true }); }
        // Past the cache again: the cached list is the one that lacked it.
        else if (act.dataset.act === "retry-guide") { load(true); draw({ focus: true }); }
        else if (act.dataset.act === "copy") {
            const note = body.querySelector(".guides-copied");
            // The share address, so a pasted link unfurls as this guide.
            const link = location.origin + addressFor(view.id);
            /* The button itself answers, as a maze's Share does (js/home.js);
               the note below reads it out, and shows the address only when
               the copy failed. */
            const label = act.querySelector(".modal-share-label");
            const done = ok => {
                if (note) { note.textContent = ok ? "Link copied" : link; note.classList.toggle("visually-hidden", ok); }
                if (!label) return;
                label.textContent = ok ? "Copied" : "Copy this";
                act.classList.add("is-done");
                clearTimeout(act._shareTimer);
                act._shareTimer = setTimeout(() => { label.textContent = "Share"; act.classList.remove("is-done"); }, 2200);
            };
            if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(link).then(() => done(true), () => done(false));
            else done(false);
        }
    });

    /* A section's picture sits in a narrow column beside its text; pressing
       it shows it at full size across the section, and back again. The
       figure is a button (see readerHtml), so this works from the keyboard
       too, and says which way it is. */
    // Brought closer, over the guide (GuideText.zoomPicture in js/guide-text.js).
    function toggleZoom(fig) {
        GuideText.zoomPicture(fig);
    }

    body.addEventListener("keydown", e => {
        if (e.key !== "Enter" && e.key !== " ") return;
        const fig = e.target.closest && e.target.closest(".guide-figure.is-zoomable");
        if (!fig || e.target !== fig) return;
        e.preventDefault(); // Space would otherwise scroll the window
        toggleZoom(fig);
    });

    // A Reveal section's picture (js/guide-text.js, revealFigure).
    GuideText.wireReveals(body);

    if (closeBtn) closeBtn.addEventListener("click", () => close());
    /* Only a press that began on the backdrop: selecting text and letting go
       past the window is reported as a click on the overlay. */
    let pressedOn = null;
    overlay.addEventListener("pointerdown", e => { pressedOn = e.target; });
    overlay.addEventListener("click", e => { if (e.target === overlay && pressedOn === overlay) close(); });
    if (window.EscapeLayers) {
        window.EscapeLayers.register({
            elements: () => isOpen() ? [overlay] : [],
            close: () => close()
        });
    }

    // ------------------------------------------------------------ start

    /* ?fresh=1 comes from the /warren View link: an admin who has just saved
       wants the guide as saved, not the CDN's minute-old copy. It is taken
       off the address at once, so a link copied from here is the plain one. */
    let freshAsked = false;
    try { freshAsked = new URLSearchParams(location.search).has("fresh"); } catch (e) { /* old browser: no fresh copy */ }
    load(freshAsked);
    if (draftAsked && onGuidesPath()) loadDraft(draftAsked);
    // A pasted /guides (or /guides?g=...) link opens straight onto it.
    if (onGuidesPath()) {
        if (freshAsked) {
            try { history.replaceState(history.state, "", addressFor(idFromAddress())); } catch (e) { /* fine */ }
        }
        open(idFromAddress(), { fromAddress: true });
    }

    window.Guides = {
        open: (id, opts) => open(id || null, opts),
        close,
        // For js/articles.js: the article in front has closed (see its popstate).
        takeFocus() {
            if (!isOpen() || win.contains(document.activeElement)) return;
            restorePlace();
            if (!win.contains(document.activeElement)) win.focus({ preventScroll: true });
        },
        list: () => guides.slice(),
        loaded: () => loaded,
        onLoad(fn) { if (typeof fn === "function") listeners.push(fn); },
        // For js/home.js once the archive is in: an open guide's linked pill (see linkedOf).
        refresh() { if (isOpen() && view.id) redraw(); }
    };
})();
