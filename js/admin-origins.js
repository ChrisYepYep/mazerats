/* ===========================================================
   Maze Rats: the Warren's Origins News section (16 Dec 2026, the owner's:
   "help me draft official Habbo Origins articles before I send them off to
   be posted on the Habbo Origins website ... include the header image some
   articles/events have too, and look like the official website").

   A list of drafts and an editor. The editor's right half is the article as
   origins.habbo.com would show it (css/origins-article.css in a frame, drawn
   by js/origins-render.js), as its own page or as the first item of the
   Community list, updated as you type.

   THE HEADER PICTURE is made here: upload a picture (the source), pan and
   zoom it into Habbo's 660x260, and optionally lay a title and a stamp (a
   logo, say) over it. The finished picture and the 120x120 list thumbnail
   cut from it are drawn on canvases and uploaded when the draft is saved,
   so the stored header.image/header.thumb are exactly the files to hand
   over. The settings are kept, so it can be changed later.

   HAND-OFF: copy the article (rich text + plain), download the header,
   thumbnail and text pictures, save the page as a PNG, and a private
   preview link (origins-preview.html?k=<key>, the last saved version).

   Stored by netlify/functions/origins-drafts.js; pictures in the "origins/"
   image folder (upload.js). Shares admin.js's session, upload and dialogs.
   =========================================================== */
(function () {
    "use strict";

    const panel = document.querySelector('.admin-panel[data-panel="origins"]');
    if (!panel || typeof Api === "undefined" || typeof OriginsText === "undefined" || typeof OriginsRender === "undefined") return;

    const T = OriginsText, R = OriginsRender, esc = T.esc;
    const URL_ = "/.netlify/functions/origins-drafts";
    const app = panel.querySelector("#od-app");
    const addBtn = panel.querySelector("#od-add");
    /* The header is the picture at its own size (16 Dec 2026, the owner's):
       never cropped, scaled or padded. HW/HH follow the picture loaded. */
    let HW = 660, HH = 260;
    const TH = 120;
    const IMAGE_PREFIX = "/.netlify/functions/image?key=";
    const STATUS_LABEL = { draft: "Draft", sent: "Sent to Habbo", posted: "Posted" };
    const HEADER_DEFAULTS = {
        zoom: 1, x: 0, y: 0, sharp: true, bg: "#000000",
        text: "", font: "condensed", size: 40, fill: "#ffffff", outline: "#000000", outlineW: 2, shadow: true, upper: true,
        tx: 0.97, ty: 0.12, align: "right",
        stampOn: true, sx: 0.03, sy: 0.05, sScale: 1,
        thumbZoom: 1, thumbX: 0.5, thumbY: 0.5
    };
    const FONTS = {
        condensed: s => `${s}px "OA Ubuntu Condensed", "Arial Narrow", sans-serif`,
        ubuntu: s => `bold ${s}px "OA Ubuntu", sans-serif`,
        volter: s => `bold ${s}px "Volter Goldfish", monospace`
    };

    const token = () => {
        if (typeof window.AdminToken === "function") return window.AdminToken() || "";
        try { return localStorage.getItem("mazerats_admin_token") || ""; } catch (e) { return ""; }
    };
    const call = (url, method, body) => Api._write(url, method, token(), body);
    const ask = (html, opts) => (typeof window.AdminConfirm === "function" ? window.AdminConfirm(html, opts) : Promise.resolve(false));
    const tell = text => (typeof window.AdminAlert === "function" ? window.AdminAlert(esc(text)) : Promise.resolve());
    function sessionGone(err) {
        if (!err || err.status !== 401) return false;
        if (typeof window.AdminLockOut === "function") window.AdminLockOut();
        return true;
    }
    /* View-only accounts (16 Dec 2026 scan): Edit still opens a draft to read,
       preview, download and save as PNG, but every button that writes is
       greyed, as the other sections do; only the server's refusal said no. */
    function canWrite() {
        let r = "";
        try { r = typeof window.AdminRole === "function" ? String(window.AdminRole() || "") : ""; } catch (e) { r = ""; }
        if (r) return r === "owner" || r === "admin";
        return !document.body.classList.contains("is-viewer");
    }
    const WRITE_BUTTONS = "[data-od-del], [data-od-save], [data-od-save-close], [data-od-delete], [data-od-link-reset]";
    function applyRole() {
        const ok = canWrite();
        app.querySelectorAll(WRITE_BUTTONS).forEach(b => {
            b.disabled = !ok;
            if (ok) b.removeAttribute("title"); else b.title = "View-only accounts can't change drafts.";
        });
    }
    const keyOf = url => (typeof url === "string" && url.startsWith(IMAGE_PREFIX + "origins/") ? url.slice(IMAGE_PREFIX.length) : null);
    const slug = s => (String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "").slice(0, 50) || "article");

    /* The faces the header's title may be drawn in: the Origins page's own
       (css/origins-article.css declares them for the frame, which is
       another document) and the site's Volter. */
    const fontsReady = (() => {
        const jobs = [];
        if (window.FontFace && document.fonts) {
            [["OA Ubuntu Condensed", "/assets/origins/ubuntu-condensed.woff2", {}],
             ["OA Ubuntu", "/assets/origins/ubuntu-bold.woff2", { weight: "700" }]].forEach(([name, url, desc]) => {
                const f = new FontFace(name, `url(${url})`, desc);
                document.fonts.add(f);
                jobs.push(f.load().catch(() => null));
            });
            jobs.push(document.fonts.load('bold 16px "Volter Goldfish"').catch(() => null));
        }
        return Promise.all(jobs);
    })();

    // ---------- state ----------
    let drafts = [];
    let editing = null;      // the draft in the editor
    let stored = null;       // as last saved (null: never saved)
    let snapshot = "";
    let saving = false;
    let headerDirty = false; // the header picture needs drawing and uploading again
    let headerUp = "";       // the header (headerState) whose pictures this edit has uploaded
    let view = "article";
    let actualSize = false;   // the preview at 100%, scrolling sideways, rather than fitted
    let session = 0;
    const uploaded = new Set();   // picture addresses uploaded in this edit
    const imgs = { source: null, stamp: null };
    let live = { header: "", thumb: "" };   // the canvases as data, for the preview while unsaved

    const blank = () => ({
        id: "", title: "", category: R.CATEGORIES[0], date: "", summary: "", body: "", notes: "",
        status: "draft", postedUrl: "", headerInBody: true,
        header: { image: "", thumb: "", source: "", stamp: lastStamp(), settings: { ...HEADER_DEFAULTS } }
    });
    // A new draft starts with the stamp the last one used (a logo is usually the same every time).
    function lastStamp() {
        const d = drafts.find(x => x.header && x.header.stamp);
        return d ? d.header.stamp : "";
    }
    const formState = d => JSON.stringify({
        title: d.title, category: d.category, date: d.date, summary: d.summary, body: d.body, notes: d.notes,
        status: d.status, postedUrl: d.postedUrl, headerInBody: d.headerInBody,
        source: d.header.source, stamp: d.header.stamp, settings: d.header.settings
    });
    const isDirty = () => !!editing && (formState(editing) !== snapshot || headerDirty);
    // What the header picture is drawn from.
    const headerState = d => JSON.stringify([d.header.source, d.header.stamp, d.header.settings]);

    // ---------- the list ----------
    /* 16 Dec 2026 scan: a read still out when + New draft or Edit was pressed
       used to answer into the editor, renderList() wiping it and whatever was
       typed (or, failing, its error replacing it). The list is only drawn, and
       the Loading line only shown, while no draft is open. */
    let reads = 0;
    async function load() {
        const mine = ++reads;
        if (!editing) app.innerHTML = '<p class="admin-empty">Loading…</p>';
        try {
            const list = await call(URL_ + "?full=1", "GET");
            if (mine !== reads) return;
            drafts = Array.isArray(list) ? list : [];
            if (!editing) renderList();
        } catch (err) {
            if (mine !== reads || sessionGone(err) || editing) return;
            app.innerHTML = `<p class="admin-empty admin-form-error" role="alert">${esc(err.message)} <button type="button" class="admin-action-pill" data-od-retry>Try again</button></p>`;
            app.querySelector("[data-od-retry]").addEventListener("click", load);
        }
    }

    function ago(iso) {
        const ms = Date.now() - Date.parse(iso || "");
        if (!Number.isFinite(ms)) return "";
        const m = Math.round(ms / 60000);
        if (m < 1) return "just now";
        if (m < 60) return `${m} min ago`;
        const h = Math.round(m / 60);
        if (h < 24) return `${h}h ago`;
        return new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
    }

    function renderList() {
        editing = null;
        addBtn.hidden = false;
        if (!drafts.length) {
            app.innerHTML = '<div class="od-empty"><p>No drafts yet.</p><p class="admin-hint">Press <strong>+ New draft</strong> to write one. You\'ll see it as it will look on origins.habbo.com while you write.</p></div>';
            return;
        }
        app.innerHTML = `<div class="od-list">${drafts.map(d => `
            <div class="od-row" data-id="${esc(d.id)}">
                <span class="od-row-thumb">${d.header && d.header.thumb ? `<img src="${esc(d.header.thumb)}" alt="">` : ""}</span>
                <button type="button" class="od-row-main" data-od-open="${esc(d.id)}">
                    <span class="od-row-title">${esc(d.title)}</span>
                    <span class="od-row-meta">${esc(d.category)} · ${d.date ? esc(R.fmtDate(d.date)) : "No date set"} · saved ${esc(ago(d.updatedAt))}${d.updatedBy ? ` by ${esc(d.updatedBy)}` : ""}</span>
                </button>
                <span class="od-pill od-pill-${esc(d.status)}">${esc(STATUS_LABEL[d.status] || d.status)}</span>
                ${d.status === "posted" && d.postedUrl ? `<a class="admin-action-pill" href="${esc(d.postedUrl)}" target="_blank" rel="noopener">On Habbo</a>` : ""}
                <button type="button" class="admin-action-pill" data-od-open="${esc(d.id)}">Edit</button>
                <button type="button" class="admin-action-pill admin-pill-danger" data-od-del="${esc(d.id)}">Delete</button>
            </div>`).join("")}</div>`;
        applyRole();
    }

    app.addEventListener("click", async e => {
        const open = e.target.closest("[data-od-open]");
        if (open && !editing) {
            const d = drafts.find(x => x.id === open.dataset.odOpen);
            if (d) openEditor(d);
            return;
        }
        const del = e.target.closest("[data-od-del]");
        if (del && !editing && canWrite()) {
            const d = drafts.find(x => x.id === del.dataset.odDel);
            if (!d) return;
            if (!(await ask(`Delete the draft "${esc(d.title)}"? Its preview link stops working. This can't be undone.`, { danger: true }))) return;
            try {
                await call(`${URL_}?id=${encodeURIComponent(d.id)}`, "DELETE");
                drafts = drafts.filter(x => x.id !== d.id);
                cleanUp(picturesOf(d), new Set());
                if (!editing) renderList();   // one opened while the delete was out stays open
            } catch (err) {
                if (!sessionGone(err)) tell(err.message);
            }
        }
    });
    addBtn.addEventListener("click", () => { if (!editing) openEditor(null); });

    // ---------- pictures kept tidy ----------
    function picturesOf(d) {
        const out = new Set();
        if (!d) return out;
        const h = d.header || {};
        [h.image, h.thumb, h.source, h.stamp].forEach(u => { if (keyOf(u)) out.add(u); });
        T.pictures(d.body).forEach(u => { if (keyOf(u)) out.add(u); });
        return out;
    }
    /* Deletes what is no longer pointed at. The server refuses a picture any
       draft still uses (upload.js isInUse), so a stamp shared by two drafts
       stays. Background work: a failure leaves a file behind, nothing more. */
    function cleanUp(candidates, keep) {
        for (const u of candidates) {
            if (keep.has(u)) continue;
            const k = keyOf(u);
            if (k) Api.deleteImage(token(), k).catch(() => {});
        }
    }

    // ---------- the editor ----------
    function openEditor(d) {
        session++;
        uploaded.clear();
        stored = d ? JSON.parse(JSON.stringify(d)) : null;
        editing = d ? JSON.parse(JSON.stringify(d)) : blank();
        editing.header = editing.header || {};
        editing.header.settings = { ...HEADER_DEFAULTS, ...(editing.header.settings || {}) };
        headerDirty = false;
        headerUp = "";
        snapshot = formState(editing);
        imgs.source = imgs.stamp = null;
        live = { header: "", thumb: "" };
        addBtn.hidden = true;
        renderEditor();
        loadHeaderImages().then(() => { drawHeader(); renderPreview(); });
    }

    function loadImage(url) {
        return new Promise(resolve => {
            if (!url) return resolve(null);
            const img = new Image();
            img.onload = () => resolve(img);
            img.onerror = () => resolve(null);
            img.src = url;
        });
    }
    async function loadHeaderImages() {
        const mine = session;
        const [s, st] = await Promise.all([loadImage(editing.header.source), loadImage(editing.header.stamp)]);
        if (mine !== session) return;
        imgs.source = s;
        imgs.stamp = st;
        await fontsReady;
    }

    const field = (label, inner, cls) => `<label class="admin-field ${cls || ""}"><span>${label}</span>${inner}</label>`;

    function renderEditor() {
        const d = editing, s = d.header.settings;
        const catOpts = R.CATEGORIES.map(c => `<option${c === d.category ? " selected" : ""}>${esc(c)}</option>`).join("");
        const fontOpts = [["condensed", "Ubuntu Condensed (the site's headings)"], ["ubuntu", "Ubuntu Bold"], ["volter", "Volter (Habbo pixel)"]]
            .map(([v, l]) => `<option value="${v}"${s.font === v ? " selected" : ""}>${l}</option>`).join("");
        app.innerHTML = `
        <div class="od-editor">
            <div class="od-bar">
                <button type="button" class="admin-action-pill" data-od-back>&larr; All drafts</button>
                <strong class="od-bar-title">${d.id ? esc(stored ? stored.title : d.title) : "New draft"}</strong>
                <span class="od-bar-status admin-hint" role="status" data-od-status></span>
                <button type="button" class="admin-action-pill admin-pill-solid" data-od-save>Save</button>
                <button type="button" class="admin-action-pill" data-od-save-close>Save &amp; close</button>
            </div>
            <div class="od-cols">
                <div class="od-form">
                    <fieldset class="od-card">
                        <legend>The article</legend>
                        ${field("Title", `<input type="text" maxlength="140" data-f="title" value="${esc(d.title)}" placeholder="e.g. The Survival Trials">`, "od-wide")}
                        <div class="od-two">
                            ${field("Category", `<select data-f="category">${catOpts}</select>`)}
                            ${field("Goes up on", `<input type="date" data-f="date" value="${esc(d.date)}">`)}
                        </div>
                        ${field("Summary (under the title, and in the Community list)", `<textarea rows="3" maxlength="500" data-f="summary">${esc(d.summary)}</textarea>`, "od-wide")}
                        <div class="od-two">
                            ${field("Where it's at", `<select data-f="status">${Object.keys(STATUS_LABEL).map(k => `<option value="${k}"${d.status === k ? " selected" : ""}>${STATUS_LABEL[k]}</option>`).join("")}</select>`)}
                            ${field("Its address on Habbo, once posted", `<input type="url" data-f="postedUrl" value="${esc(d.postedUrl)}" placeholder="https://origins.habbo.com/community/article/…">`)}
                        </div>
                    </fieldset>

                    <fieldset class="od-card">
                        <legend>Header picture <span class="admin-hint">shown at its own size; Habbo's are 660 × 260</span></legend>
                        <div class="od-hdr-stage${d.header.source ? " has-pic" : ""}">
                            <canvas class="od-hdr-canvas" width="${HW}" height="${HH}" data-od-hdr></canvas>
                            <div class="od-hdr-empty" data-od-hdr-empty ${d.header.source ? "hidden" : ""}>
                                <label class="admin-action-pill admin-pill-solid">Upload a picture<input type="file" class="admin-gallery-thumb-file" accept="image/png,image/jpeg,image/gif,image/webp" data-od-up="source"></label>
                                <span class="admin-hint">or drop one here. No header picture is fine too.</span>
                            </div>
                        </div>
                        <p class="admin-hint od-hdr-tip" ${d.header.source ? "" : "hidden"} data-od-hdr-tip>Used exactly as uploaded. Drag a title or stamp to move it.</p>
                        <div class="od-hdr-tools" ${d.header.source ? "" : "hidden"} data-od-hdr-tools>
                            <div class="od-row-tools">
                                <label class="admin-action-pill">Replace picture<input type="file" class="admin-gallery-thumb-file" accept="image/png,image/jpeg,image/gif,image/webp" data-od-up="source"></label>
                                <button type="button" class="admin-action-pill admin-pill-danger" data-od-unsource>Remove</button>
                                <span class="admin-hint" data-od-hdr-size></span>
                            </div>
                            <details class="od-sub" ${s.text ? "open" : ""}>
                                <summary>Title on the picture</summary>
                                <textarea rows="2" maxlength="80" data-s="text" placeholder="Leave empty for none. A new line breaks it.">${esc(s.text)}</textarea>
                                <div class="od-sliders">
                                    <label class="od-select"><span>Font</span><select data-s="font">${fontOpts}</select></label>
                                    <label class="od-slider"><span>Size</span><input type="range" min="8" max="120" step="1" data-s="size" value="${s.size}"></label>
                                    <label class="od-colour"><span>Colour</span><input type="color" data-s="fill" value="${esc(s.fill)}"></label>
                                    <label class="od-colour"><span>Outline</span><input type="color" data-s="outline" value="${esc(s.outline)}"></label>
                                    <label class="od-slider od-slider-short"><span>Outline width</span><input type="range" min="0" max="8" step="1" data-s="outlineW" value="${s.outlineW}"></label>
                                    <label class="od-check"><input type="checkbox" data-s="shadow"${s.shadow ? " checked" : ""}> Shadow</label>
                                    <label class="od-check"><input type="checkbox" data-s="upper"${s.upper ? " checked" : ""}> Capitals</label>
                                    <label class="od-select"><span>Lines up</span><select data-s="align">${["left", "center", "right"].map(a => `<option value="${a}"${s.align === a ? " selected" : ""}>${a === "center" ? "centred" : a}</option>`).join("")}</select></label>
                                </div>
                            </details>
                            <details class="od-sub" ${d.header.stamp ? "open" : ""}>
                                <summary>Stamp (a logo laid on the picture)</summary>
                                <div class="od-row-tools">
                                    <label class="admin-action-pill">${d.header.stamp ? "Replace stamp" : "Upload a stamp"}<input type="file" class="admin-gallery-thumb-file" accept="image/png,image/gif,image/webp" data-od-up="stamp"></label>
                                    ${d.header.stamp ? `<label class="od-check"><input type="checkbox" data-s="stampOn"${s.stampOn ? " checked" : ""}> Show it</label>
                                    <label class="od-slider"><span>Size</span><input type="range" min="0.1" max="4" step="0.05" data-s="sScale" value="${s.sScale}"></label>
                                    <button type="button" class="admin-action-pill admin-pill-danger" data-od-unstamp>Remove</button>` : '<span class="admin-hint">A transparent PNG works best. New drafts start with the last stamp used.</span>'}
                                </div>
                            </details>
                            <div class="od-thumb-row">
                                <canvas class="od-thumb-canvas" width="${TH}" height="${TH}" data-od-thumb></canvas>
                                <div>
                                    <p class="admin-hint"><strong>List thumbnail</strong> (120 × 120), cut from the header. Drag it to choose the part.</p>
                                    <label class="od-slider"><span>Zoom</span><input type="range" min="1" max="4" step="0.01" data-s="thumbZoom" value="${Math.max(1, s.thumbZoom)}"></label>
                                </div>
                            </div>
                            <label class="od-check"><input type="checkbox" data-f="headerInBody"${d.headerInBody !== false ? " checked" : ""}> Show the header picture at the top of the article, as Habbo does</label>
                        </div>
                        <span class="admin-hint" data-od-up-status></span>
                    </fieldset>

                    <fieldset class="od-card">
                        <legend>Text</legend>
                        <div class="od-toolbar" role="toolbar" aria-label="Formatting">
                            <button type="button" data-fmt="bold" title="Bold"><b>B</b></button>
                            <button type="button" data-fmt="italic" title="Italic"><i>I</i></button>
                            <button type="button" data-fmt="under" title="Underline"><u>U</u></button>
                            <button type="button" data-fmt="h3" title="Big heading">Heading</button>
                            <button type="button" data-fmt="h2" title="Small heading">Subheading</button>
                            <button type="button" data-fmt="ul" title="Bullet list">• List</button>
                            <button type="button" data-fmt="ol" title="Numbered list">1. List</button>
                            <button type="button" data-fmt="link" title="Link">Link</button>
                            <button type="button" data-fmt="hr" title="Divider">Divider</button>
                            <label class="od-tb-pic">Picture<input type="file" class="admin-gallery-thumb-file" accept="image/png,image/jpeg,image/gif,image/webp" data-od-up="body"></label>
                            <button type="button" data-fmt="left" title="Float the picture at the caret left">Pic left</button>
                            <button type="button" data-fmt="right" title="Float the picture at the caret right">Pic right</button>
                        </div>
                        <textarea class="od-body" rows="18" maxlength="30000" data-f="body" placeholder="Write the article. A blank line starts a new paragraph.">${esc(d.body)}</textarea>
                        <details class="od-help"><summary>Formatting help</summary>
                            <p class="admin-hint">A blank line starts a paragraph; one line break stays a line break. **bold**, *italic*, __underline__. "### " starts a big white heading, "## " a smaller dark one. "- " a bullet, "1. " a numbered list. "---" the dotted divider. [words](https://…) a link. A picture goes in as ![](address): alone on its line it is full width, inside a line it sits in the text like Habbo's little pictures do; {left} or {right} after it floats it. Drop pictures on the text to upload them at the caret. Pictures from images.habbo.com can be pasted in as addresses too.</p>
                        </details>
                    </fieldset>

                    <fieldset class="od-card">
                        <legend>Notes <span class="admin-hint">only seen here, never in the preview link</span></legend>
                        <textarea rows="3" maxlength="4000" data-f="notes" placeholder="Who it goes to, what's still to check…">${esc(d.notes)}</textarea>
                    </fieldset>

                    <fieldset class="od-card od-send">
                        <legend>Send it off</legend>
                        <div class="od-row-tools">
                            <button type="button" class="admin-action-pill admin-pill-solid" data-od-copy>Copy article</button>
                            <button type="button" class="admin-action-pill" data-od-dl="header">Download header</button>
                            <button type="button" class="admin-action-pill" data-od-dl="thumb">Download thumbnail</button>
                            <button type="button" class="admin-action-pill" data-od-dl="body">Download text pictures</button>
                        </div>
                        <div class="od-row-tools">
                            <button type="button" class="admin-action-pill" data-od-png="article">Save page as PNG</button>
                            <button type="button" class="admin-action-pill" data-od-png="list">Save list as PNG</button>
                            <label class="od-check"><input type="checkbox" data-od-mark checked> Mark it "draft mock-up"</label>
                        </div>
                        <div class="od-link" data-od-link></div>
                        <p class="admin-hint" data-od-send-status role="status"></p>
                    </fieldset>
                    ${d.id ? '<p><button type="button" class="admin-action-pill admin-pill-danger" data-od-delete>Delete this draft</button></p>' : ""}
                </div>
                <div class="od-preview">
                    <div class="od-preview-bar">
                        <div class="od-seg" role="tablist">
                            <button type="button" role="tab" data-view="article" aria-selected="${view === "article"}">Article page</button>
                            <button type="button" role="tab" data-view="list" aria-selected="${view === "list"}">Community list</button>
                        </div>
                        <span class="admin-hint">As it would look on origins.habbo.com</span>
                        <label class="od-check od-actual"><input type="checkbox" data-od-actual${actualSize ? " checked" : ""}> Actual size</label>
                    </div>
                    <div class="od-frame-wrap" data-od-wrap><iframe class="od-frame" title="The article as it would look on Habbo Origins" data-od-frame></iframe></div>
                </div>
            </div>
        </div>`;
        wireEditor();
        renderLink();
        applyRole();
        renderPreview(true);
    }

    const $ = sel => app.querySelector(sel);
    const setStatus = (text, bad) => {
        const el = $("[data-od-status]");
        if (el) { el.textContent = text; el.classList.toggle("admin-form-error", !!bad); }
    };
    const setSendStatus = (text, bad) => {
        const el = $("[data-od-send-status]");
        if (el) { el.textContent = text; el.classList.toggle("admin-form-error", !!bad); }
    };

    function renderLink() {
        const el = $("[data-od-link]");
        if (!el) return;
        if (!editing.id || !editing.previewKey) {
            el.innerHTML = '<p class="admin-hint">Save the draft to get a private preview link you can send to whoever posts it.</p>';
            return;
        }
        const url = `${location.origin}/origins-preview.html?k=${editing.previewKey}`;
        el.innerHTML = `
            <label class="admin-field od-wide"><span>Preview link (anyone with it sees the last saved version, no notes)</span>
                <input type="text" readonly value="${esc(url)}" data-od-link-url></label>
            <div class="od-row-tools">
                <button type="button" class="admin-action-pill" data-od-link-copy>Copy link</button>
                <a class="admin-action-pill" href="${esc(url)}" target="_blank" rel="noopener">Open it</a>
                <button type="button" class="admin-action-pill" data-od-link-reset>Reset link</button>
            </div>`;
        applyRole();
    }

    // ---------- the header picture ----------
    const S = () => editing.header.settings;
    /* The canvas takes the picture's own size. */
    function sizeToSource(canvas) {
        const i = imgs.source;
        if (i) { HW = i.naturalWidth; HH = i.naturalHeight; }
        if (canvas.width !== HW) canvas.width = HW;
        if (canvas.height !== HH) canvas.height = HH;
        const stage = canvas.closest(".od-hdr-stage");
        if (stage) stage.classList.toggle("has-pic", !!i);
        const size = $("[data-od-hdr-size]");
        if (size) size.textContent = i ? `${HW} × ${HH}${HW === 660 && HH === 260 ? ", Habbo's size" : ""}` : "";
    }

    function textLayout(ctx) {
        const s = S();
        const raw = s.upper ? s.text.toUpperCase() : s.text;
        const lines = raw.split("\n").filter((l, i, a) => l || a.length === 1);
        ctx.font = FONTS[s.font](s.size);
        const lh = Math.round(s.size * 1.05);
        const w = Math.max(0, ...lines.map(l => ctx.measureText(l).width));
        const ax = s.tx * HW, ay = s.ty * HH;
        const x0 = s.align === "left" ? ax : s.align === "right" ? ax - w : ax - w / 2;
        return { lines, lh, w, h: lh * lines.length, ax, ay, x0 };
    }
    function stampRect() {
        const s = S(), st = imgs.stamp;
        if (!st || !s.stampOn) return null;
        return { x: s.sx * HW, y: s.sy * HH, w: st.naturalWidth * s.sScale, h: st.naturalHeight * s.sScale };
    }

    function composeHeader(canvas) {
        const s = S(), ctx = canvas.getContext("2d");
        sizeToSource(canvas);
        ctx.save();
        ctx.clearRect(0, 0, HW, HH);
        if (imgs.source) ctx.drawImage(imgs.source, 0, 0);
        const r = stampRect();
        if (r) {
            ctx.imageSmoothingEnabled = false;
            ctx.drawImage(imgs.stamp, r.x, r.y, r.w, r.h);
        }
        if (s.text.trim()) {
            const L = textLayout(ctx);
            ctx.textBaseline = "top";
            ctx.textAlign = s.align;
            ctx.lineJoin = s.font === "volter" ? "miter" : "round";
            ctx.miterLimit = 2;
            L.lines.forEach((line, i) => {
                const y = L.ay + i * L.lh;
                if (s.shadow) {
                    ctx.fillStyle = "rgba(0,0,0,.45)";
                    if (s.outlineW) { ctx.strokeStyle = "rgba(0,0,0,.45)"; ctx.lineWidth = s.outlineW * 2; ctx.strokeText(line, L.ax, y + Math.max(2, s.size / 14)); }
                    ctx.fillText(line, L.ax, y + Math.max(2, s.size / 14));
                }
                if (s.outlineW) { ctx.strokeStyle = s.outline; ctx.lineWidth = s.outlineW * 2; ctx.strokeText(line, L.ax, y); }
                ctx.fillStyle = s.fill;
                ctx.fillText(line, L.ax, y);
            });
        }
        ctx.restore();
    }
    function composeThumb(canvas, headerCanvas) {
        const s = S(), ctx = canvas.getContext("2d");
        const side = Math.min(HH, HW) / Math.max(1, s.thumbZoom);
        let cx = s.thumbX * HW, cy = s.thumbY * HH;
        cx = Math.min(HW - side / 2, Math.max(side / 2, cx));
        cy = Math.min(HH - side / 2, Math.max(side / 2, cy));
        ctx.clearRect(0, 0, TH, TH);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(headerCanvas, cx - side / 2, cy - side / 2, side, side, 0, 0, TH, TH);
    }

    function drawHeader() {
        const hc = $("[data-od-hdr]"), tc = $("[data-od-thumb]");
        if (!hc) return;
        composeHeader(hc);
        if (tc) composeThumb(tc, hc);
        if (imgs.source) {
            live.header = hc.toDataURL("image/png");
            live.thumb = tc ? tc.toDataURL("image/png") : "";
        } else live = { header: "", thumb: "" };
    }

    let previewTimer = 0;
    function headerChanged() {
        headerDirty = true;
        drawHeader();
        clearTimeout(previewTimer);
        previewTimer = setTimeout(() => renderPreview(), 120);
        markDirty();
    }

    // Header picture as the preview should show it: the canvases while unsaved.
    function previewDraft() {
        const d = { ...editing, header: { ...editing.header } };
        if (headerDirty || !d.header.image) {
            d.header.image = live.header || "";
            d.header.thumb = live.thumb || "";
        }
        return d;
    }

    // ---------- the preview ----------
    let frameReady = false;
    function renderPreview(fresh) {
        const frame = $("[data-od-frame]");
        if (!frame) return;
        const d = previewDraft();
        const others = drafts.filter(x => x.id !== editing.id);
        if (fresh || !frameReady || !frame.contentDocument || !frame.contentDocument.body || !frame.contentDocument.body.classList.contains("oa")) {
            frameReady = false;
            frame.onload = () => {
                frameReady = true;
                const doc = frame.contentDocument;
                doc.addEventListener("load", sizeFrame, true);   // each picture as it arrives
                if (doc.fonts) doc.fonts.ready.then(sizeFrame);
                sizeFrame();
            };
            frame.srcdoc = R.docHtml(d, view, { others });
            return;
        }
        frame.contentDocument.body.innerHTML = R.pageHtml(d, view, { others });
        sizeFrame();
    }
    function sizeFrame() {
        const frame = $("[data-od-frame]"), wrap = $("[data-od-wrap]");
        if (!frame || !wrap || !frame.contentDocument) return;
        const scale = actualSize ? 1 : Math.min(1, wrap.clientWidth / R.WIDTH) || 0.5;
        wrap.classList.toggle("is-actual", actualSize);
        const doc = frame.contentDocument;
        frame.style.height = "900px";
        const h = Math.max(600, doc.documentElement.scrollHeight);
        frame.style.width = R.WIDTH + "px";
        frame.style.height = h + "px";
        frame.style.transform = `scale(${scale})`;
        wrap.style.height = Math.ceil(h * scale) + "px";
    }
    window.addEventListener("resize", () => { if (editing) sizeFrame(); });

    // ---------- the form's wiring ----------
    function markDirty() {
        setStatus(isDirty() ? "Unsaved changes" : (stored ? "Saved" : ""));
    }

    let typingTimer = 0;
    function wireEditor() {
        const form = $(".od-form");
        form.addEventListener("input", e => {
            const t = e.target;
            if (t.dataset.f) {
                editing[t.dataset.f] = t.type === "checkbox" ? t.checked : t.value;
                clearTimeout(typingTimer);
                typingTimer = setTimeout(() => renderPreview(), 180);
                markDirty();
                return;
            }
            if (t.dataset.s) {
                const s = S();
                const k = t.dataset.s;
                s[k] = t.type === "checkbox" ? t.checked : t.type === "range" ? Number(t.value) : t.value;
                headerChanged();
                return;
            }
        });
        form.addEventListener("change", e => {
            const t = e.target;
            if (t.dataset.f || t.dataset.s) t.dispatchEvent(new Event("input", { bubbles: true }));
            if (t.matches("[data-od-up]") && t.files && t.files[0]) {
                upload(t.dataset.odUp, t.files[0]);
                t.value = "";
            }
        });
        form.addEventListener("click", e => {
            const b = e.target.closest("button");
            if (!b) return;
            if (b.matches("[data-od-unsource]")) { editing.header.source = ""; imgs.source = null; showHeaderTools(); headerChanged(); }
            else if (b.matches("[data-od-unstamp]")) { editing.header.stamp = ""; imgs.stamp = null; headerChanged(); rerenderKeepingScroll(); }
            else if (b.dataset.fmt) format(b.dataset.fmt);
            else if (b.matches("[data-od-copy]")) copyArticle();
            else if (b.dataset.odDl) downloadPictures(b.dataset.odDl);
            else if (b.dataset.odPng) savePng(b.dataset.odPng, b);
            else if (b.matches("[data-od-link-copy]")) copyText($("[data-od-link-url]").value, "Link copied.");
            else if (b.matches("[data-od-link-reset]")) resetLink();
            else if (b.matches("[data-od-delete]")) deleteCurrent();
        });

        app.querySelector("[data-od-back]").addEventListener("click", close);
        app.querySelector("[data-od-save]").addEventListener("click", () => save(false));
        app.querySelector("[data-od-save-close]").addEventListener("click", () => save(true));
        app.querySelector(".od-seg").addEventListener("click", e => {
            const b = e.target.closest("[data-view]");
            if (!b || b.dataset.view === view) return;
            view = b.dataset.view;
            app.querySelectorAll(".od-seg [data-view]").forEach(x => x.setAttribute("aria-selected", String(x === b)));
            renderPreview();
        });

        app.querySelector("[data-od-actual]").addEventListener("change", e => { actualSize = e.target.checked; sizeFrame(); });
        wireHeaderDrag();
        wireThumbDrag();
        wireDrops();
    }

    function showHeaderTools() {
        const on = !!editing.header.source;
        const empty = $("[data-od-hdr-empty]"), tools = $("[data-od-hdr-tools]"), tip = $("[data-od-hdr-tip]");
        if (empty) empty.hidden = on;
        if (tools) tools.hidden = !on;
        if (tip) tip.hidden = !on;
    }
    // Some parts of the form are drawn from state (the stamp's buttons): redraw it, keeping the place.
    function rerenderKeepingScroll() {
        const scroller = panel.closest(".admin-stage") || document.scrollingElement;
        const top = scroller ? scroller.scrollTop : 0;
        // The box being typed in keeps its place too (a new draft's first save redraws).
        const at = document.activeElement;
        const was = at && app.contains(at) && at.dataset.f ? { f: at.dataset.f, a: at.selectionStart, b: at.selectionEnd, top: at.scrollTop } : null;
        renderEditor();
        drawHeader();
        const box = was && $(`[data-f="${was.f}"]`);
        if (box) {
            box.focus({ preventScroll: true });
            try { if (was.a != null) box.setSelectionRange(was.a, was.b); } catch (e) { /* not a text box */ }
            box.scrollTop = was.top;
        }
        if (scroller) scroller.scrollTop = top;
    }

    function canvasPoint(canvas, e) {
        const r = canvas.getBoundingClientRect();
        return { x: (e.clientX - r.left) * (canvas.width / r.width), y: (e.clientY - r.top) * (canvas.height / r.height) };
    }
    function wireHeaderDrag() {
        const c = $("[data-od-hdr]");
        let drag = null;
        c.addEventListener("pointerdown", e => {
            if (!imgs.source && !imgs.stamp && !S().text) return;
            const p = canvasPoint(c, e), s = S();
            let what = "pic";
            if (s.text.trim()) {
                const L = textLayout(c.getContext("2d"));
                if (p.x >= L.x0 - 6 && p.x <= L.x0 + L.w + 6 && p.y >= L.ay - 6 && p.y <= L.ay + L.h + 6) what = "text";
            }
            const r = stampRect();
            if (what === "pic" && r && p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h) what = "stamp";
            if (what === "pic") return;    // the picture itself stays put
            drag = { what, p, s0: { ...s } };
            try { c.setPointerCapture(e.pointerId); } catch (err) { /* a pointer the browser no longer knows */ }
            c.classList.add("is-dragging");
        });
        c.addEventListener("pointermove", e => {
            const p = canvasPoint(c, e);
            if (!drag) {
                // The cursor says what a drag would move.
                const s = S();
                let cur = "default";
                if (s.text.trim()) {
                    const L = textLayout(c.getContext("2d"));
                    if (p.x >= L.x0 - 6 && p.x <= L.x0 + L.w + 6 && p.y >= L.ay - 6 && p.y <= L.ay + L.h + 6) cur = "move";
                }
                const r = stampRect();
                if (cur !== "move" && r && p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h) cur = "move";
                c.style.cursor = cur;
                return;
            }
            const dx = p.x - drag.p.x, dy = p.y - drag.p.y, s = S(), o = drag.s0;
            if (drag.what === "text") { s.tx = Math.min(1, Math.max(0, o.tx + dx / HW)); s.ty = Math.min(1, Math.max(0, o.ty + dy / HH)); }
            else { s.sx = Math.min(1, Math.max(0, o.sx + dx / HW)); s.sy = Math.min(1, Math.max(0, o.sy + dy / HH)); }
            headerChanged();
        });
        const end = () => { drag = null; c.classList.remove("is-dragging"); };
        c.addEventListener("pointerup", end);
        c.addEventListener("pointercancel", end);
        c.tabIndex = 0;
    }
    function wireThumbDrag() {
        const c = $("[data-od-thumb]");
        if (!c) return;
        let drag = null;
        c.addEventListener("pointerdown", e => {
            drag = { x: e.clientX, y: e.clientY, tx: S().thumbX, ty: S().thumbY };
            try { c.setPointerCapture(e.pointerId); } catch (err) { /* a pointer the browser no longer knows */ }
        });
        c.addEventListener("pointermove", e => {
            if (!drag) return;
            const s = S();
            const r = c.getBoundingClientRect();
            const side = Math.min(HH, HW) / Math.max(1, s.thumbZoom);    // header pixels the thumbnail shows
            const per = side / r.width;
            s.thumbX = Math.min(1, Math.max(0, drag.tx - (e.clientX - drag.x) * per / HW));
            s.thumbY = Math.min(1, Math.max(0, drag.ty - (e.clientY - drag.y) * per / HH));
            headerChanged();
        });
        const end = () => { drag = null; };
        c.addEventListener("pointerup", end);
        c.addEventListener("pointercancel", end);
    }

    function wireDrops() {
        const zones = [[$(".od-hdr-stage"), "source"], [$(".od-body"), "body"]];
        for (const [el, which] of zones) {
            if (!el) continue;
            el.addEventListener("dragover", e => {
                if (e.dataTransfer && [...e.dataTransfer.types].includes("Files")) { e.preventDefault(); el.classList.add("od-drop"); }
            });
            el.addEventListener("dragleave", () => el.classList.remove("od-drop"));
            el.addEventListener("drop", e => {
                el.classList.remove("od-drop");
                const files = [...(e.dataTransfer ? e.dataTransfer.files : [])].filter(f => /^image\//.test(f.type) || !f.type);
                if (!files.length) return;
                e.preventDefault();
                if (which === "body") (async () => { for (const f of files) await upload("body", f); })();
                else upload(which, files[0]);
            });
        }
    }

    // ---------- uploads ----------
    async function upload(which, file) {
        if (typeof window.AdminUpload !== "function") return tell("Uploads aren't available on this page.");
        const mine = session;
        const status = $("[data-od-up-status]");
        const say = t => { if (status) status.textContent = t; };
        say("Uploading…");
        if (which === "body") setStatus("Uploading a picture…");
        try {
            const res = await window.AdminUpload(slug(editing.title || "draft"), file, "origins");
            if (mine !== session) { const k = keyOf(res.url); if (k) Api.deleteImage(token(), k).catch(() => {}); return; }
            uploaded.add(res.url);
            say(res.notice || "");
            if (which === "body") {
                insertAtCaret(`![](${res.url})`, true);
                setStatus(res.notice || "Picture added.");
                return;
            }
            const img = await loadImage(res.url);
            if (mine !== session) return;
            editing.header[which] = res.url;
            if (which === "source") {
                imgs.source = img;
                showHeaderTools();
                headerChanged();
            } else {
                imgs.stamp = img;
                S().stampOn = true;
                rerenderKeepingScroll();
                headerChanged();
            }
        } catch (err) {
            if (sessionGone(err)) return;
            say("");
            tell(err.message || "The upload didn't work.");
        }
    }

    // ---------- the text box ----------
    function insertAtCaret(text, ownLine) {
        const ta = $(".od-body");
        const v = ta.value, a = ta.selectionStart, b = ta.selectionEnd;
        let ins = text;
        if (ownLine) {
            const before = v.slice(0, a), after = v.slice(b);
            if (before && !before.endsWith("\n\n")) ins = (before.endsWith("\n") ? "\n" : "\n\n") + ins;
            if (!after.startsWith("\n")) ins += "\n\n";
        }
        ta.setRangeText(ins, a, b, "end");
        ta.focus();
        ta.dispatchEvent(new Event("input", { bubbles: true }));
    }
    function format(kind) {
        const ta = $(".od-body");
        const v = ta.value, a = ta.selectionStart, b = ta.selectionEnd, sel = v.slice(a, b);
        const wrap = (l, r, ph) => {
            const inner = sel || ph;
            ta.setRangeText(l + inner + r, a, b, "select");
            ta.setSelectionRange(a + l.length, a + l.length + inner.length);
        };
        const lineStart = v.lastIndexOf("\n", a - 1) + 1;
        const lineEndAt = v.indexOf("\n", b);
        const lineEnd = lineEndAt === -1 ? v.length : lineEndAt;
        const prefixLines = fn => {
            const block = v.slice(lineStart, lineEnd).split("\n").map(fn).join("\n");
            ta.setRangeText(block, lineStart, lineEnd, "select");
        };
        if (kind === "bold") wrap("**", "**", "bold words");
        else if (kind === "italic") wrap("*", "*", "italic words");
        else if (kind === "under") wrap("__", "__", "underlined words");
        else if (kind === "h3" || kind === "h2") {
            const mark = kind === "h3" ? "### " : "## ";
            prefixLines(l => mark + l.replace(/^#{2,3}\s+/, ""));
        } else if (kind === "ul") prefixLines(l => (/^- /.test(l) ? l.slice(2) : "- " + l));
        else if (kind === "ol") { let n = 0; prefixLines(l => (/^\d+\.\s/.test(l) ? l.replace(/^\d+\.\s/, "") : `${++n}. ${l}`)); }
        else if (kind === "hr") insertAtCaret("---", true);
        else if (kind === "link") {
            const url = window.prompt("Link to (https://…)", "https://");
            if (!url || !/^https?:\/\//i.test(url)) return;
            ta.setRangeText(`[${sel || "link words"}](${url})`, a, b, "end");
        } else if (kind === "left" || kind === "right") {
            // The picture on the caret's line: give it {left}/{right}, or take it off.
            const line = v.slice(lineStart, lineEnd);
            const m = /!\[[^\]\n]*\]\([^)\s]+\)(\{(?:left|right)\})?/.exec(line);
            if (!m) return tell("Put the caret on a line with a picture first.");
            const tag = `{${kind}}`;
            const next = m[1] === tag ? m[0].replace(tag, "") : m[0].replace(/\{(?:left|right)\}$/, "") + tag;
            ta.setRangeText(line.replace(m[0], next), lineStart, lineEnd, "end");
        }
        ta.focus();
        ta.dispatchEvent(new Event("input", { bubbles: true }));
    }

    // ---------- saving ----------
    const canvasBlob = c => new Promise((resolve, reject) => c.toBlob(b => (b ? resolve(b) : reject(new Error("The header couldn't be drawn."))), "image/png"));

    async function save(andClose) {
        if (saving || !canWrite()) return;
        if (!editing.title.trim()) { setStatus("It needs a title.", true); const t = $('[data-f="title"]'); if (t) t.focus(); return; }
        if (editing.status === "posted" && editing.postedUrl && !/^https:\/\/origins\.habbo\.com\//i.test(editing.postedUrl)) {
            setStatus("The posted address has to be an origins.habbo.com one.", true);
            return;
        }
        saving = true;
        const mine = session;
        setStatus("Saving…");
        try {
            /* What this save sends, taken now (22 Dec 2026 scan): the boxes stay
               open while it is out, and what was typed meanwhile was counted
               as saved, then dropped without a question on leaving. */
            const sent = formState(editing), sentHeader = headerState(editing);
            const d = JSON.parse(JSON.stringify(editing));
            // Not drawn and sent again for a second try: the first's are up already (26 Dec 2026, the bug scan).
            if (headerDirty && sentHeader !== headerUp) {
                if (editing.header.source) {
                    setStatus("Saving the header picture…");
                    drawHeader();
                    const name = slug(editing.title);
                    const hc = $("[data-od-hdr]"), tc = $("[data-od-thumb]");
                    const [hb, tb] = await Promise.all([canvasBlob(hc), canvasBlob(tc)]);
                    const [hr, tr] = await Promise.all([
                        window.AdminUpload(name, new File([hb], `${name}-header`, { type: "image/png" }), "origins"),
                        window.AdminUpload(name, new File([tb], `${name}-thumb`, { type: "image/png" }), "origins")
                    ]);
                    if (mine !== session) return;
                    uploaded.add(hr.url); uploaded.add(tr.url);
                    editing.header.image = d.header.image = hr.url;
                    editing.header.thumb = d.header.thumb = tr.url;
                    headerUp = sentHeader;
                } else {
                    editing.header.image = d.header.image = "";
                    editing.header.thumb = d.header.thumb = "";
                    headerUp = "";
                }
            }
            const body = {
                id: editing.id || undefined,
                title: d.title, category: d.category, date: d.date, summary: d.summary,
                body: d.body, notes: d.notes, status: d.status, postedUrl: d.postedUrl,
                headerInBody: d.headerInBody !== false,
                header: { image: d.header.image, thumb: d.header.thumb, source: d.header.source, stamp: d.header.stamp, settings: d.header.settings },
                _baseRev: editing.id ? (stored ? stored.rev : undefined) : undefined
            };
            // A new one is made once, however often it is sent (AdminOnce, js/admin.js).
            const saved = await (editing.id ? call(URL_, "PUT", body) : window.AdminOnce.make(editing, _once => call(URL_, "POST", { ...body, _once })));
            if (mine !== session) return;
            // What this save no longer points at: the old header files, replaced pictures.
            // One added since this save set off is still wanted, and still unsaved.
            const kept = picturesOf(saved), now = picturesOf(editing);
            cleanUp(new Set([...picturesOf(stored), ...uploaded]), new Set([...kept, ...now]));
            [...uploaded].forEach(u => { if (kept.has(u) || !now.has(u)) uploaded.delete(u); });
            const i = drafts.findIndex(x => x.id === saved.id);
            if (i === -1) drafts.unshift(saved); else drafts[i] = saved;
            drafts.sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
            stored = JSON.parse(JSON.stringify(saved));
            const wasNew = !editing.id;
            editing.id = saved.id;
            editing.rev = saved.rev;
            editing.previewKey = saved.previewKey;
            editing.updatedAt = saved.updatedAt;
            headerDirty = headerState(editing) !== sentHeader;
            snapshot = sent;
            if (andClose && !isDirty()) { renderList(); return; }
            if (wasNew) rerenderKeepingScroll(); else renderLink();
            if (isDirty()) { setStatus("Saved, but not what you changed since. Press Save again for that."); return; }
            setStatus("Saved " + new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));
        } catch (err) {
            if (sessionGone(err)) { setStatus("Sign in again, then press Save.", true); return; }
            /* Somebody else's save, or their delete (26 Dec 2026, the bug scan):
               the drafts are read again, so that leaving and opening it once
               more brings theirs. The list kept its old copy, and every save
               after was refused until the page was reloaded. */
            if (err.status === 409) setStatus("Someone else saved this draft since you opened it, so yours was not saved. What you typed is still here: copy what you need, then go back and open it again to see their version.", true);
            else if (err.status === 404) setStatus("This draft was deleted after you opened it, so it can't be saved. What you typed is still here: copy what you need, then go back.", true);
            else setStatus(err.message || "That didn't save.", true);
            if (err.reread || err.status === 409 || err.status === 404) load();
        } finally {
            saving = false;
        }
    }

    async function close() {
        if (saving) return;
        if (isDirty() && !(await ask("Leave this draft without saving your changes?", { danger: true }))) return;
        // Pictures uploaded in an edit that was never saved.
        cleanUp(uploaded, picturesOf(stored));
        uploaded.clear();
        session++;
        renderList();
    }

    async function deleteCurrent() {
        if (!editing.id || !canWrite()) return;
        if (!(await ask(`Delete the draft "${esc(editing.title)}"? Its preview link stops working. This can't be undone.`, { danger: true }))) return;
        // Held here (26 Dec 2026, the bug scan): Back pressed while it was out left no draft open, and its row stayed.
        const id = editing.id, mine = session, had = picturesOf(stored);
        try {
            await call(`${URL_}?id=${encodeURIComponent(id)}`, "DELETE");
            drafts = drafts.filter(x => x.id !== id);
            if (mine !== session) {
                cleanUp(had, new Set());
                if (!editing && token()) renderList();
                return;
            }
            cleanUp(new Set([...picturesOf(stored), ...uploaded]), new Set());
            uploaded.clear();
            session++;
            renderList();
        } catch (err) {
            if (!sessionGone(err)) tell(err.message);
        }
    }

    async function resetLink() {
        if (!canWrite()) return;
        if (!(await ask("Make a new preview link? The old one stops working for everyone who has it."))) return;
        try {
            const res = await call(URL_, "PUT", { id: editing.id, resetPreviewKey: true });
            editing.previewKey = res.previewKey;
            if (stored) stored.previewKey = res.previewKey;
            const d = drafts.find(x => x.id === editing.id);
            if (d) d.previewKey = res.previewKey;
            renderLink();
            setSendStatus("New link made. The old one no longer opens it.");
        } catch (err) {
            if (!sessionGone(err)) setSendStatus(err.message, true);
        }
    }

    // ---------- sending it off ----------
    function downloadBlob(blob, name) {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = name;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    }
    async function copyText(text, done) {
        try { await navigator.clipboard.writeText(text); setSendStatus(done); }
        catch (e) { setSendStatus("The clipboard said no. Select the text and copy it yourself.", true); }
    }
    async function copyArticle() {
        if (headerDirty || isDirty()) {
            setSendStatus("Save first, so the copy has your latest changes and the pictures have addresses.", true);
            return;
        }
        try {
            await R.copyArticle(editing);
            const local = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
            setSendStatus("Copied, with its formatting. Paste it into an email or a doc." + (local ? " (Picture addresses point at this computer while you're on localhost, so send the downloaded pictures with it.)" : ""));
        } catch (e) {
            setSendStatus("The clipboard said no: " + (e.message || e), true);
        }
    }
    async function downloadPictures(which) {
        const name = slug(editing.title);
        const hc = $("[data-od-hdr]"), tc = $("[data-od-thumb]");
        if (which === "header" || which === "thumb") {
            if (!editing.header.source) return setSendStatus("There's no header picture yet.", true);
            drawHeader();
            // Named by its real size: the header is the picture at its own size (16 Dec 2026 scan).
            downloadBlob(await canvasBlob(which === "header" ? hc : tc), `${name}-${which === "header" ? `header-${hc.width}x${hc.height}` : `thumbnail-${TH}x${TH}`}.png`);
            setSendStatus("");
            return;
        }
        const pics = T.pictures(editing.body).filter(T.pictureOk);
        if (!pics.length) return setSendStatus("There are no pictures in the text.", true);
        let n = 0, skipped = 0;
        for (const url of pics) {
            if (!url.startsWith("/")) { skipped++; continue; }   // Habbo's own: they have it already
            try {
                const blob = await fetch(url).then(r => { if (!r.ok) throw new Error(); return r.blob(); });
                const ext = (blob.type.split("/")[1] || "png").replace("jpeg", "jpg");
                downloadBlob(blob, `${name}-picture-${++n}.${ext}`);
                await new Promise(r => setTimeout(r, 350));   // browsers drop downloads fired all at once
            } catch (e) { skipped++; }
        }
        setSendStatus(`${n} picture${n === 1 ? "" : "s"} downloaded` + (skipped ? `, ${skipped} skipped (Habbo's own, or couldn't be read).` : "."));
    }
    async function savePng(which, btn) {
        btn.disabled = true;
        setSendStatus("Drawing the page…");
        try {
            drawHeader();
            const mark = $("[data-od-mark]");
            const { blob, missing } = await R.toPng(previewDraft(), which, {
                others: drafts.filter(x => x.id !== editing.id),
                ribbon: mark && mark.checked ? "Draft mock-up, not yet on Habbo Origins" : ""
            });
            downloadBlob(blob, `${slug(editing.title)}-${which === "list" ? "community-list" : "article"}.png`);
            setSendStatus("Saved." + (missing ? ` ${missing} picture${missing === 1 ? " was" : "s were"} left blank in it (pictures kept on Habbo's own site can't be drawn from here).` : ""));
        } catch (e) {
            setSendStatus(e.message || "The PNG couldn't be made.", true);
        } finally {
            btn.disabled = false;
        }
    }

    window.addEventListener("beforeunload", e => { if (isDirty()) { e.preventDefault(); e.returnValue = ""; } });

    /* Another account signing in over a lock-out, or a log out (16 Dec 2026
       scan; called by resetAccountPanels in admin.js, as the other panels'
       resets are): a draft left open, typing and all, was handed to whoever
       signed in next, to save under their name. Closed without deleting its
       uploads (they were the last account's), and read afresh next showing. */
    window.AdminOrigins = {
        isDirty,
        reset() {
            session++;
            reads++;
            uploaded.clear();
            editing = null;
            stored = null;
            headerDirty = false;
            drafts = [];
            addBtn.hidden = false;
            // The next showing reads again (the observer below), so the list goes now.
            app.innerHTML = "";
        }
    };

    /* Read when the section is first opened (admin.js loads this file then),
       and again each time it is shown while the list is up, so another
       admin's save turns up. */
    load();
    // The role is known only after sign-in: grey or ungrey when admin.js sets body.is-viewer.
    let viewer = document.body.classList.contains("is-viewer");
    new MutationObserver(() => {
        const now = document.body.classList.contains("is-viewer");
        if (now === viewer) return;
        viewer = now;
        applyRole();
    }).observe(document.body, { attributes: true, attributeFilter: ["class"] });
    new MutationObserver(() => {
        // A first read refused by an expired session too, once signed in again (22 Dec 2026 scan).
        if (!panel.hidden && !editing && token()) load();
        if (!panel.hidden && editing) sizeFrame();
    }).observe(panel, { attributes: true, attributeFilter: ["hidden"] });
})();
