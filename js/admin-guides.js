/* ===========================================================
   Maze Rats — the Guides panel in /warren

   Writes the guides the homepage's Guides window reads (js/guides.js).
   Stored by netlify/functions/guides.js.

   A guide is edited as a form: title, category, summary, thumbnail,
   draft or published, and an ordered list of sections, each a heading,
   text in the small format js/guide-text.js renders (the format is spelt
   out under every section's text box), and an optional picture. Sections can be added, moved and removed. Preview draws the
   guide with the same renderer and the same styles the homepage uses.

   PICTURES are uploaded into the "guides/" image folder (upload.js) the
   moment they are picked, like the maze form's, but nothing is ever
   deleted before a save succeeds: a picture replaced or removed is only
   cleared from storage once the guide has been saved without it, and one
   uploaded during an edit that is then cancelled is cleared on cancel.
   Pictures shipped with the site (assets/img/guides/) are never touched.

   THE STARTER GUIDE (js/guides-starter.js) is offered at the top of the
   panel while it is missing, so the first guide can be put on the site
   with one press and then edited here like any other.

   A file of its own, like js/admin-dead-ends.js: it shares the session
   token (read from the same localStorage key), Api's authenticated fetch,
   and admin.js's upload (window.AdminUpload), and nothing else.
   =========================================================== */
(function () {
    "use strict";

    const panel = document.querySelector('.admin-panel[data-panel="guides"]');
    if (!panel || typeof Api === "undefined" || typeof GuideText === "undefined") return;

    const TOKEN_KEY = "mazerats_admin_token";
    const URL_ = "/.netlify/functions/guides";
    const listEl = panel.querySelector("#guides-list");
    const formEl = panel.querySelector("#guides-form");
    const starterEl = panel.querySelector("#guides-starter");
    const previewEl = panel.querySelector("#guides-preview");
    const addBtn = panel.querySelector("#guides-add-btn");

    const SUGGESTED_CATEGORIES = ["Getting Started", "Techniques", "Building", "Events"];
    const IMAGE_PREFIX = "/.netlify/functions/image?key=";

    let mounted = false;
    let guides = [];
    /* Every address a deleted guide answered to (28 Sept 2026), read with
       the list (see load). The server keeps them reserved so an old link
       says the guide is gone rather than opening a different one, and the
       Address field now knows it too. A delete from here reloads the list,
       which brings the new ones with it. */
    let retiredAddresses = [];
    let editing = null;        // the guide in the form, or null
    let stored = null;          // the same guide as last saved (null for a new one)
    let snapshot = "";          // editing as it was opened, for "unsaved changes?"
    const uploaded = new Set(); // image keys uploaded during this edit
    const parked = new Map();   // guide id -> uploads of a refused (409) save, see submit
    /* Which edit is open, counted. An upload is slow and the form can move on
       while it runs: saved, cancelled, the guide deleted, or another guide
       opened. Each upload remembers the session it started in and, if that
       session has ended by the time the picture arrives, deletes the picture
       instead of putting it on whatever is open now. */
    let session = 0;
    let uploading = 0;          // uploads still running in this session
    /* A save in flight. Until it answers, the form stays put: cancelling or
       opening another guide would delete this edit's uploads while the save
       may be storing them, and a picture picked now would miss the save. */
    let saving = false;

    const esc = GuideText.esc;
    // This tab's own session from js/admin.js (3 Oct 2026), not whatever
    // another tab last stored — see window.AdminToken there. The stored
    // copy is only the fallback for a page without it.
    const token = () => {
        if (typeof window.AdminToken === "function") return window.AdminToken() || "";
        try { return localStorage.getItem(TOKEN_KEY) || ""; } catch (e) { return ""; }
    };
    const call = (url, method, body) => Api._write(url, method, token(), body);

    /* A 401: the 48-hour session ran out while the panel was open.

       This used to replace the list with a "Sign in again" button that
       reloaded the page — which threw away the guide being written, the
       one thing the admin was trying to save when they found out. admin.js
       now lends its own lockOut (window.AdminLockOut): the sign-in box goes
       up over the page, the form stays exactly as it was underneath, and
       once signed back in, Save simply works (the token is read fresh from
       storage on every request). The reload is kept only as the fallback
       for a page where admin.js did not load. */
    function sessionGone(err) {
        if (!err || err.status !== 401) return false;
        if (typeof window.AdminLockOut === "function") {
            window.AdminLockOut();
            return true;
        }
        listEl.innerHTML = '<p class="admin-empty">Your session has expired. <button type="button" class="ctl-btn" data-g-reload>Sign in again</button></p>';
        const b = listEl.querySelector("[data-g-reload]");
        // Leaving: what fails as the page reloads is not a site error (26 Oct 2026; js/error-report.js).
        if (b) b.addEventListener("click", () => { if (window.MazeErrors && typeof MazeErrors.leaving === "function") MazeErrors.leaving(); location.reload(); });
        return true;
    }

    /* The page's own boxes, not the browser's confirm() and alert() (30
       Sept 2026): window.AdminConfirm and AdminAlert, lent by admin.js.
       Both take markup, so titles and headings are escaped going in.
       Without admin.js a question answers No — nothing is deleted or
       thrown away unasked — and a problem is written into the list. */
    function ask(html, opts) {
        return typeof window.AdminConfirm === "function" ? window.AdminConfirm(html, opts) : Promise.resolve(false);
    }
    function tell(text) {
        if (typeof window.AdminAlert === "function") return window.AdminAlert(esc(text));
        listEl.insertAdjacentHTML("afterbegin", `<p class="admin-empty admin-form-error">${esc(text)}</p>`);
        return Promise.resolve();
    }

    const keyOf = src => (typeof src === "string" && src.startsWith(IMAGE_PREFIX + "guides/")) ? src.slice(IMAGE_PREFIX.length) : null;

    // Every uploaded picture a guide points at.
    function keysIn(g) {
        if (!g) return new Set();
        return new Set([keyOf(g.thumb), ...(g.sections || []).flatMap(s => [keyOf(s.image), keyOf(s.revealImage)])].filter(Boolean));
    }

    /* Background clean-up, never a lockOut — see deleteImageSafe in
       js/admin.js. A 409 ({ inUse: true }) is the server keeping a picture
       another record still uses, and a 503 is it keeping one because it
       could not check; both are the right outcome and are left alone
       without a word. Anything else is swallowed as before. */
    function forget(keys) {
        keys.forEach(k => {
            Api.deleteImage(token(), k).catch(err => {
                if (err && (err.status === 409 || err.status === 503 || (err.data && err.data.inUse))) return; // kept: leave it
            });
        });
    }

    // The UTC day, as the Warren's other panels say a date.
    function when(iso) {
        const d = new Date(iso);
        return isNaN(d) ? "" : d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
    }

    // "1 section", not "1 sections" (1 Oct 2026).
    const sectionCount = n => n + (n === 1 ? " section" : " sections");

    // ------------------------------------------------------------ loading

    /* Counted, so a read still out when the account changed (see reset)
       is dropped rather than drawing the last account's guides. */
    let loadGen = 0;

    async function load() {
        const gen = ++loadGen;
        listEl.innerHTML = '<p class="admin-empty">Loading…</p>';
        try {
            /* &retired=1 (28 Sept 2026): the deleted guides' addresses come
               back beside the list — { records, retired } — for the Address
               field, which now treats them as taken, as the server does (see
               retiredAddresses). A bare list is a server from before that,
               and is read as it always was. */
            const data = await call(`${URL_}?full=1&retired=1`, "GET");
            if (gen !== loadGen) return;
            if (Array.isArray(data)) {
                guides = data;
            } else {
                guides = Array.isArray(data && data.records) ? data.records : [];
                retiredAddresses = Array.isArray(data && data.retired) ? data.retired : [];
            }
            renderList();
            renderStarter();
        } catch (err) {
            if (gen !== loadGen) return;
            if (sessionGone(err)) {
                // The sign-in box is up; what is left here once it is done
                // is a way to try the list again, not a "Loading…" forever.
                // (Without admin.js's lockOut, sessionGone has already put
                // its reload button here, and that stays.)
                if (typeof window.AdminLockOut !== "function") return;
                listEl.innerHTML = '<p class="admin-empty">Your session expired before the guides loaded. <button type="button" class="ctl-btn" data-g-retry>Load them again</button></p>';
                const b = listEl.querySelector("[data-g-retry]");
                if (b) b.addEventListener("click", load);
                return;
            }
            // With a way to try again (18 Nov 2026, the scan): the list is read once a page.
            listEl.innerHTML = `<p class="admin-empty">Couldn't load the guides: ${esc(err.message)} <button type="button" class="ctl-btn" data-g-retry>Try again</button></p>`;
            const again = listEl.querySelector("[data-g-retry]");
            if (again) again.addEventListener("click", load);
        }
    }

    // ------------------------------------------------------------ the list

    /* The starter counts as added under its own id OR a numbered copy of
       it (28 Sept 2026). Deleting a guide retires its id, so a starter
       deleted and added again comes back as "maze-fundamentals-2"; the
       old exact-id check then kept offering it, and every click added
       one more copy. The id is escaped, as it goes into a RegExp. */
    function starterAdded(s) {
        const own = new RegExp("^" + String(s.id).replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "(?:-\\d+)?$");
        return guides.some(g => g && typeof g.id === "string" && own.test(g.id));
    }

    function renderStarter() {
        const s = window.GUIDES_STARTER;
        if (!s || starterAdded(s)) { starterEl.innerHTML = ""; return; }
        starterEl.innerHTML = `
            <div class="guides-starter">
                <p><strong>${esc(s.title)}</strong> is ready to add: ${sectionCount(s.sections.length)} on the basic tricks, written from markeh's Tutorial Maze, with its room pictures.</p>
                <div class="admin-row-actions">
                    <button type="button" class="admin-action-pill admin-pill-solid" data-starter="published">Add and publish</button>
                    <button type="button" class="admin-action-pill" data-starter="draft">Add as a draft</button>
                </div>
            </div>`;
    }

    starterEl.addEventListener("click", async e => {
        const b = e.target.closest("[data-starter]");
        if (!b || !window.GUIDES_STARTER) return;
        starterEl.querySelectorAll("button").forEach(x => { x.disabled = true; });
        try {
            await call(URL_, "POST", { ...window.GUIDES_STARTER, status: b.dataset.starter });
            await load();
        } catch (err) {
            if (sessionGone(err)) return;
            starterEl.querySelectorAll("button").forEach(x => { x.disabled = false; });
            tell(`Couldn't add the starter guide: ${err.message}`);
        }
    });

    function renderList() {
        if (!guides.length) {
            listEl.innerHTML = '<p class="admin-empty">No guides yet. Add the starter guide above, or write one with + New Guide.</p>';
            return;
        }
        listEl.innerHTML = guides.map(g => `
            <div class="chrome-list-row admin-row guides-admin-row" data-id="${esc(g.id)}">
                <div class="row-info">
                    <h3>${esc(g.title)}</h3>
                    <p class="row-creator">
                        <span class="guides-admin-status is-${g.status === "published" ? "live" : "draft"}">${g.status === "published" ? "Published" : "Draft"}</span>
                        ${g.category ? esc(g.category) + " · " : ""}${sectionCount((g.sections || []).length)}
                        ${g.updatedAt ? " · edited " + esc(when(g.updatedAt)) + (g.updatedBy ? " by " + esc(g.updatedBy) : "") : ""}
                    </p>
                    <p class="row-creator">/guides/${esc(g.slug || g.id)}</p>
                </div>
                <div class="admin-row-actions">
                    <button type="button" class="btn admin-edit-btn" data-g-edit aria-label="Edit ${esc(g.title || "this guide")}">Edit</button>
                    ${g.status === "published" ? `<a class="btn" href="/guides/${esc(encodeURIComponent(g.slug || g.id))}?fresh=1" target="_blank" rel="noopener" aria-label="View ${esc(g.title || "this guide")} on the site">View</a>` : ""}
                    <button type="button" class="btn admin-delete-btn" data-g-delete aria-label="Delete ${esc(g.title || "this guide")}">Delete</button>
                </div>
            </div>`).join("");
    }

    listEl.addEventListener("click", e => {
        const row = e.target.closest("[data-id]");
        if (!row) return;
        const g = guides.find(x => x.id === row.dataset.id);
        if (!g) return;
        if (e.target.closest("[data-g-edit]")) openEditor(g);
        else if (e.target.closest("[data-g-delete]")) removeGuide(g);
    });

    // A second press while the first is out would only be told it has gone, though it worked.
    const deletesOut = new Set();
    async function removeGuide(g) {
        if (deletesOut.has(g.id)) return;
        if (!await ask(`Delete the guide "${esc(g.title)}"? It comes off the site at once, and its uploaded pictures are deleted. This can't be undone.`, { danger: true })) return;
        deletesOut.add(g.id);
        try {
            await call(`${URL_}?id=${encodeURIComponent(g.id)}`, "DELETE");
            /* The server deletes only the record; its pictures are cleared
               here (see netlify/functions/guides.js). If the guide was open
               in the form, that includes the pictures uploaded in this edit
               and not yet saved: nothing will ever point at them now. Any
               still uploading are deleted as they arrive (see upload). */
            const doomed = keysIn(g);
            // A refused save's pictures, waiting for an edit that will
            // never come now.
            if (parked.has(g.id)) {
                parked.get(g.id).forEach(k => doomed.add(k));
                parked.delete(g.id);
            }
            if (editing && editing.id === g.id) {
                uploaded.forEach(k => doomed.add(k));
                closeEditor(true);
            }
            forget(doomed);
            await load();
        } catch (err) {
            if (!sessionGone(err)) tell(`Couldn't delete it: ${err.message}`);
        } finally {
            deletesOut.delete(g.id);
        }
    }

    // ------------------------------------------------------------ the form

    const blankSection = () => ({ heading: "", body: "", image: "", reveal: false, revealImage: "", revealText: "" });
    const hasContent = s => !!(s.heading.trim() || s.body.trim() || s.image || s.revealImage);

    // The Address field's handle and the state it keeps across redraws.
    let address = null;
    let addressState = {};

    function copyOf(g) {
        return {
            id: g ? g.id : "",
            title: g ? g.title || "" : "",
            category: g ? g.category || "" : "",
            summary: g ? g.summary || "" : "",
            thumb: g ? g.thumb || "" : "",
            status: g ? g.status || "draft" : "draft",
            order: g ? g.order || 0 : 0,
            sections: g && Array.isArray(g.sections) && g.sections.length
                ? g.sections.map(s => ({
                    heading: s.heading || "", body: s.body || "", image: s.image || "",
                    reveal: s.reveal === true, revealImage: s.revealImage || "", revealText: s.revealText || ""
                }))
                : [blankSection()]
        };
    }

    // The address lives in the Address field's own state, not in `editing`.
    const addressMoved = () => typeof addressState.value === "string"
        && addressState.value !== (stored ? stored.slug || "" : addressState.value);
    /* What the Address field would save, as it was when the form opened.
       addressMoved only compared the text in the field with the stored
       address, which cannot see a NEW guide's address at all (there is no
       stored one, so it compared the field with itself) nor a "Follow the
       name" pressed on an address that was set by hand. The payload is what
       the save sends, so comparing it catches both — the same check the
       maze form's formSnapshot makes in js/admin.js. */
    let addressSnapshot = "";
    const addressPayload = () => address ? JSON.stringify(address.payload()) : "";
    const dirty = () => !!editing && (JSON.stringify(editing) !== snapshot || addressMoved()
        || addressPayload() !== addressSnapshot);

    async function openEditor(g) {
        if (saving) return;
        if (editing && dirty() && !await ask("Discard your unsaved changes to this guide? Anything you have added or edited since opening it will be lost.", { danger: true })) return;
        // The box waits; a save begun meanwhile (it can't be clicked, but
        // Enter in a field could have queued one) keeps the form.
        if (saving) return;
        // Every way out of an edit clears `uploaded` only after deleting what
        // it holds (or after a save has kept it), so it is empty here.
        if (editing) discardUploads();
        newSession();
        // A refused save's pictures become this edit's to keep or clear.
        if (g && parked.has(g.id)) {
            parked.get(g.id).forEach(k => uploaded.add(k));
            parked.delete(g.id);
        }
        stored = g || null;
        editing = copyOf(g);
        openSecs.clear();
        // One section (a new guide's blank one): open. More: all closed, the outline beside them.
        if (editing.sections.length === 1) openSecs.add(editing.sections[0]);
        addressState = {};
        snapshot = JSON.stringify(editing);
        renderForm();
        // Taken once the field is wired — renderForm is what wires it.
        addressSnapshot = addressPayload();
        formEl.classList.add("is-open");
        addBtn.style.display = "none";
        previewEl.hidden = true;
        formEl.scrollIntoView({ behavior: "smooth", block: "start" });
    }

    // Pictures uploaded during an edit that is being thrown away.
    function discardUploads() {
        const keep = keysIn(stored);
        forget([...uploaded].filter(k => !keep.has(k)));
        uploaded.clear();
    }

    // An upload still running from the edit being left deletes its picture
    // when it lands, and no longer counts against the next edit's Save.
    function newSession() {
        session++;
        uploading = 0;
    }

    /* skipUploads: the caller has already dealt with this edit's uploads
       (kept by a save, or deleted along with the guide). */
    function closeEditor(skipUploads) {
        if (!skipUploads) discardUploads();
        uploaded.clear();
        newSession();
        editing = null;
        stored = null;
        address = null;
        openSecs.clear();
        formEl.classList.remove("is-open");
        formEl.innerHTML = "";
        previewEl.hidden = true;
        addBtn.style.display = "";
    }

    function picHtml(which, src) {
        return `
            <div class="guides-pic" data-pic="${which}">
                ${src ? `<img src="${esc(src)}" alt="">` : `<span class="guides-pic-empty">No picture: drop one here</span>`}
                <div class="guides-pic-actions">
                    <!-- Not [hidden]: a hidden input cannot take focus, so
                         this could only ever be reached with a mouse. The
                         class the maze form's thumbnails use hides it from
                         sight while leaving it in the Tab order; the label
                         shows the focus (.guides-pic-upload:focus-within). -->
                    <label class="admin-action-pill guides-pic-upload">${src ? "Replace" : "Upload picture"}
                        <input type="file" class="admin-gallery-thumb-file" accept="image/png,image/jpeg,image/gif,image/webp" data-upload="${which}">
                    </label>
                    ${src ? `<button type="button" class="admin-action-pill admin-pill-danger" data-unpic="${which}">Remove</button>` : ""}
                    <span class="guides-pic-status" data-pic-status="${which}"></span>
                </div>
            </div>`;
    }

    // Everything js/guide-text.js renders (1 Oct 2026): headings, dividers,
    // underline, strike and console links were missing from this.
    const FORMAT_HELP = `Text format: a blank line starts a new paragraph · **bold** · *italic* · __underline__ · ~~crossed out~~ · "## " a heading and "### " a subheading (own line) · "---" a divider · "- " starts a bullet · "1. " a numbered list · "> " a tip box · [words](https://...) links out (https addresses only) · [words](maze:maze-id), [words](event:event-id) or [words](guide:guide-id) link inside the site · [words](console:entry) opens Event Submission.`;

    /* SECTIONS FOLD (12 Dec 2026, the owner's). Each section is a row that
       opens and closes; closed, it shows its heading, a little copy of its
       picture and its first words. Several can be open at once, but adding
       a section closes the open ones, so the new one is the one in front.
       Which are open is kept here, by the section itself (not its number,
       which a move changes), and is not part of the guide, so opening one
       is not an unsaved change. A side outline (outlineHtml) lists them
       all, to jump to one or drag it into place. */
    const openSecs = new Set();
    const firstWords = s => {
        const t = (GuideText.plain ? GuideText.plain(s.body || "") : s.body || "").replace(/\s+/g, " ").trim();
        return t.length > 110 ? t.slice(0, 108).trimEnd() + "…" : t;
    };
    const liveHtml = body => body.trim() ? GuideText.render(body, { level: 5 }) : "";
    const isRevealOn = s => s.reveal && s.image && s.revealImage;

    function outlineHtml() {
        const list = editing.sections;
        return `
            <nav class="guides-outline" aria-label="The guide's sections">
                <div class="guides-outline-head"><span>Sections</span><span class="guides-outline-count">${list.length}</span></div>
                <ol class="guides-outline-list">${list.map((s, i) => `
                    <li class="guides-outline-item${openSecs.has(s) ? " is-open" : ""}" data-outline="${i}" draggable="true" title="Drag to move it">
                        <span class="guides-drag" aria-hidden="true">&#9776;</span>
                        <button type="button" class="guides-outline-go" data-jump-section="${i}">
                            <span class="guides-outline-num">${i + 1}</span>
                            <span class="guides-outline-title${s.heading.trim() ? "" : " is-empty"}">${s.heading.trim() ? esc(s.heading) : "No heading"}</span>
                            ${isRevealOn(s) ? `<span class="guides-tag" title="A Reveal">Reveal</span>` : s.image ? `<span class="guides-tag" title="Has a picture">Pic</span>` : ""}
                        </button>
                    </li>`).join("")}
                </ol>
                <div class="guides-outline-actions">
                    <button type="button" class="admin-action-pill" data-add-section>+ Add a section</button>
                    <span class="guides-outline-folds">
                        <button type="button" class="guides-textlink" data-open-all>Open all</button>
                        <button type="button" class="guides-textlink" data-close-all>Close all</button>
                    </span>
                </div>
            </nav>`;
    }

    function sectionHtml(s, i, n) {
        const open = openSecs.has(s);
        const words = firstWords(s);
        const head = `
                <div class="guides-edit-section-head">
                    <span class="guides-drag" data-drag-section draggable="true" title="Drag to move this section" aria-hidden="true">&#9776;</span>
                    <button type="button" class="guides-sec-toggle" data-toggle-section aria-expanded="${open}" aria-controls="guides-sec-body-${i}">
                        <span class="guides-chev" aria-hidden="true"></span>
                        <span class="guides-edit-section-num">Section ${i + 1}</span>
                        <span class="guides-sec-title${s.heading.trim() ? "" : " is-empty"}">${s.heading.trim() ? esc(s.heading) : "No heading"}</span>
                    </button>
                    <span class="guides-edit-section-tools">
                        <button type="button" class="btn" data-move="-1" ${i === 0 ? "disabled" : ""} aria-label="Move section ${i + 1} up">&#9650;</button>
                        <button type="button" class="btn" data-move="1" ${i === n - 1 ? "disabled" : ""} aria-label="Move section ${i + 1} down">&#9660;</button>
                        <button type="button" class="btn" data-dup-section title="Copy this section, pictures and all, as the next one">Duplicate</button>
                        <button type="button" class="btn admin-delete-btn" data-remove-section>Remove</button>
                    </span>
                </div>`;
        if (!open) {
            return `
            <div class="guides-edit-section is-closed" data-section="${i}">${head}
                <div class="guides-sec-summary" data-toggle-section title="Open this section (or drop a picture on it)">
                    ${s.image ? `<img class="guides-sec-thumb" src="${esc(s.image)}" alt="">` : `<span class="guides-sec-thumb is-empty">No picture</span>`}
                    <span class="guides-sec-words${words ? "" : " is-empty"}">${words ? esc(words) : "No text yet"}</span>
                    ${isRevealOn(s) ? `<span class="guides-tag">Reveal</span>` : ""}
                </div>
            </div>`;
        }
        const fmt = window.AdminFormatting;
        return `
            <div class="guides-edit-section is-open" data-section="${i}">${head}
                <div class="guides-sec-body" id="guides-sec-body-${i}">
                <label class="admin-field"><span>Heading</span>
                    <input type="text" maxlength="120" data-f="heading" value="${esc(s.heading)}"></label>
                <div class="admin-field admin-fmt-field"><span>Text</span>
                    ${fmt ? fmt.bar(fmt.FULL, `section ${i + 1}'s text`) : ""}
                    <textarea rows="8" maxlength="8000" data-f="body" aria-label="Section ${i + 1}'s text">${esc(s.body)}</textarea>
                    <div class="guides-live"${s.body.trim() ? "" : " hidden"}>
                        <span class="admin-fmt-preview-label">How it reads</span>
                        <div class="guide-body guides-live-text" data-live>${liveHtml(s.body)}</div>
                    </div>
                </div>
                <div class="admin-field"><span>Picture (shown beside the text)</span>${picHtml(`s${i}`, s.image)}</div>
                <label class="guides-reveal-switch"><input type="checkbox" data-reveal ${s.reveal ? "checked" : ""}>
                    <span><b>Reveal</b>: show this picture first, and a second one over it when it's clicked</span></label>
                ${s.reveal ? `
                    <div class="guides-reveal-fields">
                        <div class="admin-field"><span>Revealed picture (fitted into the first one's frame)</span>${picHtml(`r${i}`, s.revealImage)}</div>
                        <label class="admin-field"><span>Text under the "?" (leave empty for "${esc(GuideText.REVEAL_TEXT)}")</span>
                            <input type="text" maxlength="60" data-f="revealText" value="${esc(s.revealText)}" placeholder="${esc(GuideText.REVEAL_TEXT)}"></label>
                        ${!s.image || !s.revealImage ? `<p class="admin-hint">${!s.image ? "Upload the first picture above too: " : ""}The reveal shows once both pictures are in.</p>` : ""}
                    </div>` : ""}
                </div>
            </div>`;
    }

    function renderForm() {
        const g = editing;
        const cats = [...new Set([...guides.map(x => x.category).filter(Boolean), ...SUGGESTED_CATEGORIES])];
        formEl.innerHTML = `
            <h3 class="admin-form-title">${g.id ? `Edit "${esc(stored ? stored.title : g.title)}"` : "New Guide"}</h3>
            <label class="admin-field"><span>Title</span>
                <input type="text" maxlength="120" data-g="title" value="${esc(g.title)}" required></label>
            ${window.AddressField ? window.AddressField.html("guides", stored ? stored.slug || "" : "") : ""}
            <label class="admin-field"><span>Category</span>
                <input type="text" maxlength="40" data-g="category" value="${esc(g.category)}" list="guides-cat-list" placeholder="e.g. Getting Started">
                <datalist id="guides-cat-list">${cats.map(c => `<option value="${esc(c)}">`).join("")}</datalist></label>
            <label class="admin-field"><span>Status</span>
                <select data-g="status">
                    <option value="draft"${g.status === "draft" ? " selected" : ""}>Draft (only visible here)</option>
                    <option value="published"${g.status === "published" ? " selected" : ""}>Published (on the site)</option>
                </select></label>
            <label class="admin-field"><span>List position (lower comes first)</span>
                <input type="number" step="1" data-g="order" value="${esc(g.order)}"></label>
            <label class="admin-field guides-wide"><span>Summary (shown on the guide's card and at the top of the guide)</span>
                <textarea rows="3" maxlength="600" data-g="summary">${esc(g.summary)}</textarea></label>
            <div class="admin-field guides-wide"><span>Thumbnail (on the guide's card and beside its summary; leave empty to use the first section picture)</span>${picHtml("thumb", g.thumb)}</div>
            <div class="guides-wide guides-edit-sections">
                <p class="admin-subheading">Sections</p>
                <details class="guides-fmt-help"><summary>Formatting help</summary><p class="admin-hint">${esc(FORMAT_HELP)} The buttons over each section's text write these for you; drop a picture on a section (or on any picture box) to upload it there.</p></details>
                <div class="guides-sec-layout">
                    ${outlineHtml()}
                    <div data-sections>${g.sections.map((s, i) => sectionHtml(s, i, g.sections.length)).join("")}</div>
                </div>
            </div>
            <p class="admin-form-error guides-wide" style="display:none;"></p>
            <div class="admin-form-actions guides-wide guides-form-actions">
                <button type="submit" class="admin-action-pill admin-pill-solid">Save</button>
                <button type="submit" class="admin-action-pill" data-save-close>Save &amp; Close</button>
                <button type="button" class="admin-action-pill" data-preview>Preview</button>
                <button type="button" class="admin-action-pill admin-cancel-btn">${stored ? "Close" : "Cancel"}</button>
                <span class="admin-hint guides-saved" role="status"></span>
            </div>`;
        if (window.AdminFormatting) window.AdminFormatting.wire(formEl);
        /* The address (/guides/<slug>), which follows the title unless set by
           hand (js/admin-address.js). Its state lives in addressState, so
           the redraws this form does as sections come and go keep it. */
        address = window.AddressField ? window.AddressField.wire(formEl, {
            titleInput: formEl.querySelector('[data-g="title"]'),
            current: stored ? stored.slug || "" : "",
            manual: stored ? stored.slugManual : undefined,
            prefix: "guides",
            state: addressState,
            taken: slug => {
                const other = guides.find(x => (!stored || x.id !== stored.id)
                    && (x.slug === slug || x.id === slug || (Array.isArray(x.slugAliases) && x.slugAliases.includes(slug))));
                return other ? other.title || other.id : "";
            },
            // A deleted guide's too (28 Sept 2026) — see retiredAddresses.
            retired: slug => window.AddressField.retiredCheck(retiredAddresses)(slug)
        }) : null;
    }

    function showError(msg) {
        const el = formEl.querySelector(".admin-form-error");
        if (!el) return;
        el.textContent = msg || "";
        el.style.display = msg ? "block" : "none";
    }

    /* Enter in a one-line field (the title, the category, a section heading,
       the list position) does not save the guide. It used to: this is a
       form with a submit button, so Enter anywhere in it submitted — and a
       save closes the form, half-way through writing the next section.
       Save is the Save button; a textarea's Enter is a new line and is left
       alone. The same guard as the maze form's (js/admin.js). */
    formEl.addEventListener("keydown", e => {
        if (e.key !== "Enter" || e.isComposing) return;
        const t = e.target;
        if (!t || t.tagName !== "INPUT") return;
        // A picture's file input is the exception: Enter there opens the
        // picker, which is the keyboard's way to upload at all.
        if (/^(submit|button|reset|image|file)$/i.test(t.type)) return;
        e.preventDefault();
    });

    // Typing updates the guide in memory without redrawing the form, so the
    // caret stays where it is.
    formEl.addEventListener("input", e => {
        if (!editing) return;
        const t = e.target;
        if (t.dataset.g) editing[t.dataset.g] = t.dataset.g === "order" ? Number(t.value) || 0 : t.value;
        const sec = t.closest("[data-section]");
        if (sec && t.dataset.f) {
            const i = Number(sec.dataset.section);
            editing.sections[i][t.dataset.f] = t.value;
            if (t.dataset.f === "body") {
                const live = sec.querySelector("[data-live]");
                if (live) {
                    clearTimeout(live._t);
                    live._t = setTimeout(() => {
                        live.innerHTML = liveHtml(t.value);
                        live.parentNode.hidden = !t.value.trim();
                    }, 120);
                }
            }
            if (t.dataset.f === "heading") {
                const h = t.value.trim();
                const put = el => { if (el) { el.textContent = h || "No heading"; el.classList.toggle("is-empty", !h); } };
                put(sec.querySelector(".guides-sec-title"));
                put(formEl.querySelector(`[data-outline="${i}"] .guides-outline-title`));
            }
        }
    });
    formEl.addEventListener("change", e => {
        const t = e.target;
        if (t.dataset.g === "status" && editing) editing.status = t.value;
        if (t.hasAttribute("data-reveal") && editing) {
            const sec = t.closest("[data-section]");
            if (sec) editing.sections[Number(sec.dataset.section)].reveal = t.checked;
            redrawKeepingScroll();
        }
        if (t.dataset.upload && t.files && t.files[0]) {
            upload(t.dataset.upload, t.files[0]);
            // So picking the same file again (after a refused try) still counts.
            t.value = "";
        }
    });

    const setPic = (which, src) => {
        if (which === "thumb") editing.thumb = src;
        else editing.sections[Number(which.slice(1))][which[0] === "r" ? "revealImage" : "image"] = src;
    };

    /* The picture goes to the slot it was picked for, found again by the
       section itself rather than by its number, since sections can be moved
       or removed while the upload runs. */
    async function upload(which, file) {
        if (!editing) return;
        if (saving) {
            const s = formEl.querySelector(`[data-pic-status="${which}"]`);
            if (s) s.textContent = "Saving - pick it again once the save is done.";
            return;
        }
        const mine = session;
        const section = which === "thumb" ? null : editing.sections[Number(which.slice(1))];
        // Where the picture belongs now, or null if nowhere any more.
        const slotNow = () => {
            if (mine !== session || !editing) return null;
            if (which === "thumb") return "thumb";
            const i = editing.sections.indexOf(section);
            return i >= 0 ? `${which[0]}${i}` : null;
        };
        const status = formEl.querySelector(`[data-pic-status="${which}"]`);
        if (status) status.textContent = "Uploading…";
        uploading++;
        try {
            if (typeof window.AdminUpload !== "function") throw new Error("the uploader is not ready - reload the page");
            const result = await window.AdminUpload(editing.id || editing.title || "guide", file, "guides");
            const slot = slotNow();
            if (!slot) {
                // The edit it was for has ended (saved, cancelled, deleted,
                // or another guide opened), or its section was removed:
                // nothing will ever point at this picture, so it goes now.
                forget([result.key]);
                return;
            }
            uploaded.add(result.key);
            setPic(slot, result.url);
            redrawKeepingScroll();
            const after = formEl.querySelector(`[data-pic-status="${slot}"]`);
            if (after && result.notice) after.textContent = result.notice;
        } catch (err) {
            if (mine !== session) return; // that form is gone; nothing to tell it
            if (sessionGone(err)) return;
            const slot = slotNow();
            const now = slot && formEl.querySelector(`[data-pic-status="${slot}"]`);
            if (now) now.textContent = `Couldn't upload: ${err.message}`;
        } finally {
            if (mine === session) uploading--;
        }
    }

    /* KEEPING FOCUS TOO (1 Oct 2026). The redraw replaced every field and
       button, and whatever had focus went with it, to <body>: a picture
       landing while the admin typed in another section's text took the
       caret away mid-word (the keys after it went nowhere), and Up, Down,
       Remove and a picture's Remove left a keyboard user at the top of the
       page after every press. The control is found again in the redrawn
       form by what it is and by its SECTION (not the section's number,
       which a move changes), with the caret where it was; a control the
       redraw took away hands focus to the nearest one left. `fallback`
       (a section index) is for a section that has gone. */
    const FOCUS_KEYS = ["data-toggle-section", "data-jump-section", "data-dup-section", "data-open-all", "data-close-all", "data-reveal", "data-g", "data-f", "data-address-input", "data-move", "data-remove-section", "data-upload", "data-unpic", "data-add-section", "data-preview"];
    function focusSpot() {
        const a = document.activeElement;
        if (!a || !formEl.contains(a) || a === formEl) return null;
        const secEl = a.closest("[data-section]");
        const key = FOCUS_KEYS.find(k => a.hasAttribute(k));
        if (!key) return null;
        // A picture's controls are named by slot ("s3"), which a move renumbers.
        const pic = secEl && (key === "data-upload" || key === "data-unpic");
        const value = pic ? null : a.getAttribute(key);
        return {
            section: secEl ? editing.sections[Number(secEl.getAttribute("data-section"))] : null,
            sectionIndex: secEl ? Number(secEl.getAttribute("data-section")) : -1,
            inSection: !!secEl, key, value, pre: pic ? (a.getAttribute(key) || "")[0] : "",
            sel: typeof a.selectionStart === "number" ? [a.selectionStart, a.selectionEnd] : null
        };
    }
    function restoreFocus(spot, fallback) {
        let el = null;
        const at = i => formEl.querySelector(`[data-section="${i}"]`);
        if (spot) {
            const i = spot.inSection ? editing.sections.indexOf(spot.section) : -1;
            const root = spot.inSection ? at(i) : formEl;
            const sel = spot.value === null ? (spot.pre ? `[${spot.key}^="${spot.pre}"]` : `[${spot.key}]`) : `[${spot.key}="${spot.value}"]`;
            el = root && root.querySelector(sel);
            if (el && el.disabled && spot.key === "data-move") el = root.querySelector(`[data-move="${-Number(spot.value)}"]:not([disabled])`) || root.querySelector('[data-f="heading"]');
            if (!el && root && spot.key === "data-unpic") el = root.querySelector(spot.value === null ? (spot.pre ? `[data-upload^="${spot.pre}"]` : "[data-upload]") : `[data-upload="${spot.value}"]`);
            if (!el && root && root !== formEl) el = root.querySelector('[data-f="heading"]');
        }
        if (!el && typeof fallback === "number") {
            const sec = at(Math.min(fallback, editing.sections.length - 1));
            el = sec && sec.querySelector('[data-f="heading"]');
        }
        if (!el || typeof el.focus !== "function") return;
        el.focus({ preventScroll: true });
        if (spot && spot.sel && el.setSelectionRange && (spot.key === "data-g" || spot.key === "data-f" || spot.key === "data-address-input")) {
            try { el.setSelectionRange(spot.sel[0], spot.sel[1]); } catch (e) { /* a number field has no caret */ }
        }
    }

    // `spot`: taken by a caller that reorders the sections first.
    /* The workshop's stage too (26 Oct 2026, the bug scan). Since the Warren
       became a workshop (css/warren.css) the page itself no longer scrolls
       on a wide screen — .wr-stage does — so window.scrollY was always 0
       and this kept nothing. The window is still kept, for the narrow
       layout, where the page scrolls again. */
    function redrawKeepingScroll(fallback, spot = focusSpot()) {
        const y = window.scrollY;
        const stage = formEl.closest(".wr-stage");
        const top = stage ? stage.scrollTop : 0;
        renderForm();
        window.scrollTo(0, y);
        if (stage) stage.scrollTop = top;
        restoreFocus(spot, fallback);
    }

    /* A section just opened or added, brought into view in the workshop's
       stage. From the outline or Add, the caret goes to its heading; from
       its own toggle (keepFocus), the toggle keeps the focus. */
    function showSection(i, keepFocus) {
        const el = formEl.querySelector(`[data-section="${i}"]`);
        if (!el) return;
        el.scrollIntoView({ behavior: "smooth", block: keepFocus ? "nearest" : "start" });
        if (keepFocus) return;
        const h = el.querySelector('[data-f="heading"]');
        if (h) h.focus({ preventScroll: true });
    }

    formEl.addEventListener("click", async e => {
        if (!editing) return;
        const t = e.target;
        const sec = t.closest("[data-section]");
        const i = sec ? Number(sec.dataset.section) : -1;
        if (t.closest("[data-add-section]")) {
            const fresh = blankSection();
            openSecs.clear();
            openSecs.add(fresh);
            editing.sections.push(fresh);
            redrawKeepingScroll();
            showSection(editing.sections.length - 1);
        } else if (t.closest("[data-toggle-section]") && i >= 0) {
            const s = editing.sections[i];
            if (openSecs.has(s)) openSecs.delete(s); else openSecs.add(s);
            redrawKeepingScroll();
            if (openSecs.has(s)) showSection(i, true);
        } else if (t.closest("[data-jump-section]")) {
            const j = Number(t.closest("[data-jump-section]").dataset.jumpSection);
            openSecs.add(editing.sections[j]);
            redrawKeepingScroll();
            showSection(j);
        } else if (t.closest("[data-open-all]")) {
            editing.sections.forEach(s => openSecs.add(s));
            redrawKeepingScroll();
        } else if (t.closest("[data-close-all]")) {
            openSecs.clear();
            redrawKeepingScroll();
        } else if (t.closest("[data-dup-section]") && i >= 0) {
            const src = editing.sections[i];
            const copy = { ...src, heading: src.heading.trim() ? `${src.heading.trim()} (copy)`.slice(0, 120) : "" };
            openSecs.clear();
            openSecs.add(copy);
            editing.sections.splice(i + 1, 0, copy);
            redrawKeepingScroll();
            showSection(i + 1);
        } else if (t.closest("[data-move]") && i >= 0) {
            const j = i + Number(t.closest("[data-move]").dataset.move);
            if (j < 0 || j >= editing.sections.length) return;
            const list = editing.sections;
            const spot = focusSpot();
            [list[i], list[j]] = [list[j], list[i]];
            redrawKeepingScroll(undefined, spot);
        } else if (t.closest("[data-remove-section]") && i >= 0) {
            const s = editing.sections[i];
            const ed = editing;
            if (hasContent(s) && !await ask(`Remove section ${i + 1}${s.heading ? ` ("${esc(s.heading)}")` : ""}? ${s.image && s.revealImage ? "Its pictures are" : "Its picture is"} deleted when you save.`, { danger: true })) return;
            // Answered after a wait: still this edit, and still that section.
            if (editing !== ed || editing.sections[i] !== s) return;
            const spot = focusSpot();
            editing.sections.splice(i, 1);
            openSecs.delete(s);
            if (!editing.sections.length) { const b = blankSection(); openSecs.add(b); editing.sections.push(b); }
            // Focus to the heading of the section that took its place (see
            // restoreFocus), not to its Remove button.
            redrawKeepingScroll(i, spot);
        } else if (t.closest("[data-unpic]")) {
            setPic(t.closest("[data-unpic]").dataset.unpic, "");
            redrawKeepingScroll();
        } else if (t.closest("[data-preview]")) {
            preview();
        } else if (t.closest(".admin-cancel-btn")) {
            if (saving) return;
            if (dirty() && !await ask("Discard your unsaved changes to this guide? Anything you have added or edited since opening it will be lost.", { danger: true })) return;
            if (saving || !editing) return;
            closeEditor();
        }
    });

    formEl.addEventListener("submit", async e => {
        e.preventDefault();
        if (!editing) return;
        if (!editing.title.trim()) { showError("A guide needs a title."); return; }
        /* A picture still on its way would miss this save, and then be
           deleted as belonging to an edit that had ended. */
        if (uploading > 0) {
            showError(`${uploading === 1 ? "A picture is" : `${uploading} pictures are`} still uploading. Save again once it says it's done.`);
            return;
        }
        const addressProblem = address && address.problem();
        if (addressProblem) { showError(addressProblem); return; }
        /* SAVE STAYS, SAVE & CLOSE CLOSES (12 Dec 2026), as in Articles.
           Ctrl+S is Save. */
        const closing = !!(e.submitter && e.submitter.hasAttribute("data-save-close"));
        const btns = [...formEl.querySelectorAll('button[type="submit"]')];
        const btn = { set disabled(v) { btns.forEach(b => { b.disabled = v; }); } };
        btn.disabled = true;
        saving = true;
        showError("");
        const body = { ...editing, sections: editing.sections.filter(hasContent) };
        const wasOpen = body.sections.map(s => openSecs.has(s));
        if (address) Object.assign(body, address.payload());
        try {
            let saved;
            if (stored) {
                body.id = stored.id;
                // The save count the form was opened at (see the conflict
                // check in netlify/functions/guides.js). A guide from before
                // rev existed has none, which the server counts as 0. The
                // updatedAt goes too, for a server that predates rev.
                body._baseRev = Number(stored.rev) || 0;
                body._baseUpdatedAt = stored.updatedAt || "";
                saved = await call(URL_, "PUT", body);
            } else {
                delete body.id;
                saved = await call(URL_, "POST", body);
            }
            // Pictures the guide no longer uses: the ones it had before and
            // the ones uploaded this time, less whatever the saved copy keeps.
            const keep = keysIn(saved);
            forget([...new Set([...keysIn(stored), ...uploaded])].filter(k => !keep.has(k)));
            uploaded.clear();
            if (closing) {
                closeEditor(true);
                await load();
                return;
            }
            keepEditing(saved, wasOpen);
            await load();
        } catch (err) {
            btn.disabled = false;
            if (sessionGone(err)) return;
            /* Somebody else saved this guide after the form opened. The
               form stays open with the edit in it — nothing typed is lost —
               but it is not saved over their work either. The list is
               re-read so that Cancel and Edit again opens the guide as it
               now is: before this, the list kept its old copy, the reopened
               form carried the same old rev, and every retry was refused
               again until the whole page was reloaded. The same answer the
               maze form gives (refreshAfterConflict in js/admin.js). */
            if (err.status === 409) {
                /* The pictures this edit uploaded are parked against the
                   guide rather than left in `uploaded`, where Cancel — the
                   very step this message asks for — deleted them, so
                   "copy anything you need" could never cover a picture.
                   The next edit of the guide takes them on as its own
                   (openEditor), and its Save or Cancel clears whatever it
                   does not use. Uploads made after this point are this
                   form's again, and go on Cancel as usual. */
                if (stored) {
                    const p = parked.get(stored.id) || new Set();
                    uploaded.forEach(k => p.add(k));
                    parked.set(stored.id, p);
                    uploaded.clear();
                }
                showError("Someone else saved this guide since you opened it. Your edits are still here: copy any text you need, then Cancel and Edit it again to see their version. Pictures you uploaded are kept until that next edit is saved or cancelled: right-click one to save a copy, then upload it again.");
                saving = false;
                await load();
                return;
            }
            /* Deleted by another admin after this form opened (2 Oct 2026):
               the server's "Guide not found", every retry, said nothing of
               why, or that the words were still here to keep. The list is
               re-read so the deleted guide leaves it. */
            if (err.status === 404 && stored) {
                showError("This guide was deleted after you opened it, so it can't be saved. Your text is still here: copy what you need, then Cancel. Pictures you uploaded go when you Cancel: right-click one to save a copy first.");
                saving = false;
                await load();
                return;
            }
            showError(err.message || "Couldn't save the guide.");
        } finally {
            saving = false;
        }
    });

    /* DRAGGING (12 Dec 2026, the owner's).

       A picture FILE dropped on a picture box goes into that box (the
       thumbnail, a section's picture, or its revealed picture); dropped
       anywhere else on a section, open or closed, it is that section's
       picture. Only the first picture of a drop is used; a box that has one
       already has it replaced, as Replace does.

       A SECTION is dragged by its ☰ handle, in the outline or on its own
       head, and dropped above or below another. */
    const PIC_TYPES = /^image\/(png|jpeg|gif|webp)$/;
    const hasFiles = e => !!(e.dataTransfer && Array.from(e.dataTransfer.types || []).includes("Files"));
    function dropSpot(target) {
        const box = target.closest && target.closest(".guides-pic[data-pic]");
        if (box && formEl.contains(box)) return { el: box, which: box.dataset.pic };
        const sec = target.closest && target.closest("[data-section]");
        if (sec && formEl.contains(sec)) {
            const own = sec.querySelector('.guides-pic[data-pic^="s"]');
            return { el: own || sec, which: `s${sec.dataset.section}` };
        }
        return null;
    }
    let dragFrom = -1;
    const clearDrag = () => {
        formEl.querySelectorAll(".is-drop-target, .is-drop-before, .is-drop-after, .is-dragging")
            .forEach(x => x.classList.remove("is-drop-target", "is-drop-before", "is-drop-after", "is-dragging"));
    };
    function sectionSpot(e) {
        const row = e.target.closest && e.target.closest("[data-outline], [data-section]");
        if (!row || !formEl.contains(row)) return null;
        const i = Number(row.dataset.outline !== undefined ? row.dataset.outline : row.dataset.section);
        const r = row.getBoundingClientRect();
        return { row, i, after: e.clientY > r.top + r.height / 2 };
    }
    formEl.addEventListener("dragstart", e => {
        const handle = e.target.closest && e.target.closest("[data-drag-section], [data-outline]");
        if (!editing || !handle) return;
        const row = handle.closest("[data-outline], [data-section]");
        dragFrom = Number(row.dataset.outline !== undefined ? row.dataset.outline : row.dataset.section);
        e.dataTransfer.effectAllowed = "move";
        try { e.dataTransfer.setData("text/plain", `section ${dragFrom + 1}`); } catch (err) { /* old browser */ }
        const sec = formEl.querySelector(`[data-section="${dragFrom}"]`);
        if (sec && handle.hasAttribute("data-drag-section")) e.dataTransfer.setDragImage(sec, 24, 18);
        row.classList.add("is-dragging");
    });
    formEl.addEventListener("dragover", e => {
        if (!editing) return;
        if (hasFiles(e)) {
            e.preventDefault();
            const spot = dropSpot(e.target);
            e.dataTransfer.dropEffect = spot ? "copy" : "none";
            formEl.querySelectorAll(".is-drop-target").forEach(x => { if (!spot || x !== spot.el) x.classList.remove("is-drop-target"); });
            if (spot) spot.el.classList.add("is-drop-target");
            return;
        }
        if (dragFrom < 0) return;
        const spot = sectionSpot(e);
        formEl.querySelectorAll(".is-drop-before, .is-drop-after").forEach(x => x.classList.remove("is-drop-before", "is-drop-after"));
        if (!spot) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
        spot.row.classList.add(spot.after ? "is-drop-after" : "is-drop-before");
    });
    formEl.addEventListener("dragleave", e => {
        const to = e.relatedTarget;
        if (!to || !(to instanceof Node) || !formEl.contains(to)) clearDrag();
    });
    formEl.addEventListener("dragend", () => { dragFrom = -1; clearDrag(); });
    formEl.addEventListener("drop", e => {
        if (!editing) return;
        if (hasFiles(e)) {
            e.preventDefault();
            const spot = dropSpot(e.target);
            clearDrag();
            if (!spot) return;
            const files = Array.from(e.dataTransfer.files || []);
            const pic = files.find(f => PIC_TYPES.test(f.type));
            if (!pic) {
                const st = formEl.querySelector(`[data-pic-status="${spot.which}"]`);
                if (st) st.textContent = "Only PNG, JPEG, GIF or WebP pictures can go here.";
                return;
            }
            // A closed section opens, so the picture is seen arriving.
            if (spot.which[0] === "s") {
                const s = editing.sections[Number(spot.which.slice(1))];
                if (s && !openSecs.has(s)) { openSecs.add(s); redrawKeepingScroll(); }
            }
            upload(spot.which, pic);
            return;
        }
        if (dragFrom < 0) return;
        e.preventDefault();
        const spot = sectionSpot(e);
        const from = dragFrom;
        dragFrom = -1;
        clearDrag();
        if (!spot) return;
        let to = spot.i + (spot.after ? 1 : 0);
        if (to > from) to--;
        if (to === from) return;
        const [moved] = editing.sections.splice(from, 1);
        editing.sections.splice(to, 0, moved);
        redrawKeepingScroll();
    });
    /* A picture let go of just outside a box would have the browser open
       it in place of the Warren, the guide being written with it. While a
       guide is open, a drop anywhere outside the form does nothing. */
    window.addEventListener("dragover", e => {
        if (editing && !panel.hidden && hasFiles(e) && !formEl.contains(e.target)) { e.preventDefault(); e.dataTransfer.dropEffect = "none"; }
    });
    window.addEventListener("drop", e => {
        if (editing && !panel.hidden && hasFiles(e) && !formEl.contains(e.target)) e.preventDefault();
    });

    /* After a Save that stays: the form is the saved guide now (a new one
       becomes an edit, with its rev for the next save), drawn again where it
       was, with the same sections open and the box being typed in keeping
       its caret. */
    function keepEditing(saved, wasOpen) {
        const spot = focusSpot();
        const openIdx = (wasOpen || []).map((o, i) => (o ? i : -1)).filter(i => i >= 0);
        stored = saved;
        editing = copyOf(saved);
        openSecs.clear();
        openIdx.forEach(i => { if (editing.sections[i]) openSecs.add(editing.sections[i]); });
        if (spot && spot.section) {
            // The same section in the new copy, by its place among the kept ones.
            const before = (wasOpen || []).length;
            spot.section = before ? editing.sections[Math.min(spot.sectionIndex, editing.sections.length - 1)] : null;
        }
        addressState = {};
        redrawKeepingScroll(undefined, spot);
        snapshot = JSON.stringify(editing);
        addressSnapshot = addressPayload();
        const said = formEl.querySelector(".guides-saved");
        if (said) said.textContent = `Saved at ${new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}.`;
    }

    // Ctrl+S (Cmd+S on a Mac) is Save, not the browser's "save this page".
    formEl.addEventListener("keydown", e => {
        if (!editing || !(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || String(e.key).toLowerCase() !== "s") return;
        e.preventDefault();
        const b = formEl.querySelector('button[type="submit"]:not([data-save-close])');
        if (b && !b.disabled && typeof formEl.requestSubmit === "function") formEl.requestSubmit(b);
    });

    addBtn.addEventListener("click", () => openEditor(null));

    // ------------------------------------------------------------ preview

    /* The guide as the homepage will draw it: the same text renderer and the
       same classes (css/style.css, "guides"), in a box under the form. */
    function preview() {
        const g = editing;
        const sections = g.sections.filter(hasContent);
        const thumb = GuideText.thumbOf({ thumb: g.thumb, sections });
        previewEl.innerHTML = `
            <div class="guides-preview-bar">
                <span class="admin-subheading">Preview</span>
                <button type="button" class="admin-action-pill" data-close-preview>Close preview</button>
            </div>
            <div class="guides-body">
                <header class="guide-head${thumb ? " has-thumb" : ""}">
                    <div class="guide-head-text">
                        ${g.category ? `<span class="guides-pill">${esc(g.category)}</span>` : ""}
                        <h3 class="guide-title">${esc(g.title || "Untitled guide")}</h3>
                        ${g.summary ? `<div class="guide-summary">${GuideText.render(g.summary, { level: 4 })}</div>` : ""}
                    </div>
                    ${thumb ? `<span class="guide-thumb guide-head-thumb"><img src="${esc(thumb)}" alt=""></span>` : ""}
                </header>
                ${sections.map(s => `
                    <section class="guide-section">
                        ${s.heading ? `<h4 class="guide-section-title">${esc(s.heading)}</h4>` : ""}
                        ${GuideText.isReveal(s) ? GuideText.revealFigure(s, (src, alt, cls) => `<img class="${cls}" src="${esc(src)}" alt="">`) : s.image ? `<figure class="guide-figure"><img class="guide-img" src="${esc(s.image)}" alt=""></figure>` : ""}
                        <div class="guide-body">${GuideText.render(s.body, { level: 5 })}</div>
                    </section>`).join("")}
            </div>`;
        previewEl.hidden = false;
        previewEl.scrollIntoView({ behavior: "smooth", block: "start" });
    }

    GuideText.wireReveals(previewEl);
    previewEl.addEventListener("click", e => {
        if (e.target.closest("[data-close-preview]")) previewEl.hidden = true;
        // Links in a preview are for reading, not following.
        if (e.target.closest("a")) e.preventDefault();
    });

    // Leaving /warren with a guide half-written.
    window.addEventListener("beforeunload", e => {
        if (dirty()) { e.preventDefault(); e.returnValue = ""; }
    });

    // ------------------------------------------------------------ mount

    function maybeMount() {
        if (mounted || panel.hidden || !token()) return;
        mounted = true;
        load();
    }
    new MutationObserver(maybeMount).observe(panel, { attributes: true, attributeFilter: ["hidden"] });
    maybeMount();

    /* ------------------------------------------------------------ for admin.js

       What the rest of /warren needs to ask of this editor. Logging out
       closed the maze and event forms with a question and this one with
       none — it was never asked — so a half-written guide went with the
       session. And mounting was once per page, so the list (drafts
       included) stayed on screen for whoever signed in next on the tab.

         isDirty()           unsaved changes in the open guide
         isSaving()          a save still in flight
         refuseWhileSaving() the same, saying so in the form
         close()             throw the open edit away, deleting its uploads
                             and any refused save's parked ones — while the
                             token is still valid, so before it is dropped
         reset()             forget the last account's list and edit, and
                             load again as whoever is signed in now */
    window.AdminGuides = {
        isDirty: () => !!dirty(),
        isSaving: () => saving,
        refuseWhileSaving() {
            if (!saving) return false;
            showError("Still saving - wait for it to finish.");
            return true;
        },
        close() {
            if (editing) closeEditor();
            const leftover = [];
            parked.forEach(set => set.forEach(k => leftover.push(k)));
            parked.clear();
            if (leftover.length) forget(leftover);
        },
        reset() {
            loadGen++;
            // Another account's pictures: left, not deleted with this one's
            // token — see resetAccountPanels in js/admin.js.
            parked.clear();
            if (editing) closeEditor(true);
            guides = [];
            retiredAddresses = [];
            listEl.innerHTML = "";
            starterEl.innerHTML = "";
            previewEl.hidden = true;
            mounted = false;
            maybeMount();
        }
    };
})();
