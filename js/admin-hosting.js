/* ===========================================================
   Maze Rats: the Warren's Image Hosting section (16 Dec 2026, the owner's:
   "a plain image upload function that will host images at a clean url ...
   also allow me to make folders within that image hosting section").

   Folders and pictures, Explorer-style: open a folder, upload into it
   (pick, drop or paste), copy a picture's link. Each picture is served at
   /i/<folder>/<name>.<ext> (netlify.toml); stored by
   netlify/functions/hosted-images.js. A folder can only be deleted empty.
   =========================================================== */
(function () {
    "use strict";

    const panel = document.querySelector('.admin-panel[data-panel="hosting"]');
    if (!panel) return;
    const app = panel.querySelector("#ih-app");
    const URL_ = "/.netlify/functions/hosted-images";
    const MAX_BYTES = 4 * 1024 * 1024;

    const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    const token = () => {
        if (typeof window.AdminToken === "function") return window.AdminToken() || "";
        try { return localStorage.getItem("mazerats_admin_token") || ""; } catch (e) { return ""; }
    };
    async function call(method, q, body) {
        const tok = token();
        const res = await fetch(URL_ + (q || ""), {
            method, headers: { "Content-Type": "application/json", "x-admin-token": tok },
            body: body !== undefined ? JSON.stringify(body) : undefined
        });
        const data = await res.json().catch(() => ({}));
        // The session ran out: the sign-in box, as every other section (22 Dec 2026 scan).
        if (res.status === 401 && tok === token() && typeof window.AdminLockOut === "function") window.AdminLockOut();
        if (!res.ok) { const e = new Error(data.error || "Request failed: " + res.status); e.status = res.status; throw e; }
        return data;
    }
    const ask = (html, opts) => (typeof window.AdminConfirm === "function" ? window.AdminConfirm(html, opts) : Promise.resolve(false));
    const prompt_ = (html, opts) => (typeof window.AdminPrompt === "function" ? window.AdminPrompt(html, opts) : Promise.resolve(null));
    const slug = v => String(v || "").toLowerCase().replace(/\.[a-z0-9]{2,5}$/, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40).replace(/-+$/, "");
    const size = n => n >= 1048576 ? (n / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(n / 1024)) + " KB";
    const full = url => location.origin + url;

    /* One folder at a time (16 Dec 2026, the bug scan): the server sends this
       folder's pictures a page at a time (`more` for older ones), every
       folder's path, and how many things each subfolder here holds. It used
       to send every picture there was and stop silently at 5,000. */
    let folders = [], images = [], counts = {}, here = "", status = "", busy = false, loaded = false;
    let more = false, warn = "", loading = 0, shared = new Set();
    let failed = false, queue = [];

    // quiet: read again behind the list already showing, which stays if the read fails.
    async function load(quiet) {
        const ask_ = ++loading, at = here;
        try {
            const d = await call("GET", "?full=1&path=" + encodeURIComponent(at));
            if (ask_ !== loading) return;          // a later folder was opened meanwhile
            if (quiet && busy) return;             // an upload is adding to the list itself
            failed = false;
            folders = d.folders || []; shared = new Set(d.shared || []); images = d.images || []; counts = d.counts || {}; more = Boolean(d.more);
            warn = [d.foldersCut ? "Only the first 2,000 folders are listed." : "",
                d.countsCut ? "Only the first 300 folders here show how much is in them." : ""].filter(Boolean).join(" ");
            loaded = true;
            draw();
        } catch (e) {
            if (ask_ !== loading) return;
            if (e.status === 404 && at) { here = ""; status = "That folder has gone."; return load(); }
            if (quiet === true) return;
            failed = true;
            app.innerHTML = `<p class="admin-empty" role="alert">${esc(e.message)}</p>`;
        }
    }
    async function loadMore(btn) {
        const last = images[images.length - 1];
        if (!last || !more) return;
        const at = here, ask_ = loading;
        btn.disabled = true; btn.textContent = "Loading…";
        try {
            const d = await call("GET", "?full=1&path=" + encodeURIComponent(at) + "&before=" + encodeURIComponent(last.createdAt) + "&file=" + encodeURIComponent(last.file));
            if (ask_ !== loading || here !== at) return;
            const have = new Set(images.map(i => i.file));
            images = images.concat((d.images || []).filter(i => !have.has(i.file)));
            more = Boolean(d.more);
            draw();
        } catch (e) { btn.disabled = false; btn.textContent = "Show older pictures"; say(e.message); }
    }
    function open(path) { here = path; status = ""; images = []; more = false; app.innerHTML = `<p class="admin-empty">Loading…</p>`; load(); }

    const childFolders = () => folders.filter(p => p.startsWith(here ? here + "/" : "") && p.split("/").length === (here ? here.split("/").length + 1 : 1));
    const imagesHere = () => images.filter(i => (i.folder || "") === here);
    const countIn = p => counts[p];

    function crumbs() {
        const parts = here ? here.split("/") : [];
        return `<nav class="ih-crumbs" aria-label="Folder">
            <button type="button" data-go="">Images</button>${parts.map((p, i) => `<span aria-hidden="true">/</span><button type="button" data-go="${esc(parts.slice(0, i + 1).join("/"))}">${esc(p)}</button>`).join("")}
        </nav>`;
    }

    function draw() {
        if (!loaded) return;
        const subs = childFolders(), pics = imagesHere();
        const depth = here ? here.split("/").length : 0;
        app.innerHTML = `
            <div class="ih-bar">
                ${crumbs()}
                <span class="ih-spacer"></span>
                ${here ? (shared.has(here)
                    ? `<button type="button" class="admin-action-pill admin-pill-solid" data-copy="/f/${esc(here)}" title="Anyone with the link sees every picture in this folder">Copy folder link</button><button type="button" class="admin-action-pill" data-share="off">Stop sharing</button>`
                    : `<button type="button" class="admin-action-pill" data-share="on" title="Make a link that shows every picture in this folder">Share folder</button>`) : ""}
                ${depth < 4 ? `<button type="button" class="admin-action-pill" data-act="folder">+ New folder</button>` : ""}
                <label class="admin-action-pill admin-pill-solid ih-upload">Upload pictures<input type="file" accept="image/png,image/jpeg,image/gif,image/webp" multiple hidden data-act="files"></label>
            </div>
            <div class="ih-drop" data-drop>
                <p class="ih-status" role="status">${esc(status)}</p>
                ${warn ? `<p class="ih-status" role="alert">${esc(warn)}</p>` : ""}
                ${!subs.length && !pics.length ? `<p class="ih-empty">${here ? "This folder is empty." : "Nothing hosted yet."} Drop pictures here, paste one, or press Upload pictures. PNG, JPG, GIF or WebP, up to 4MB.</p>` : ""}
                <div class="ih-list">
                    ${subs.map(p => {
                        const n = countIn(p), name = p.split("/").pop();
                        return `<div class="ih-row ih-folder">
                            <button type="button" class="ih-main" data-go="${esc(p)}">
                                <span class="ih-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="M3 6.5A1.5 1.5 0 0 1 4.5 5h4.2l2 2.2h8.8A1.5 1.5 0 0 1 21 8.7v9.8a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18.5z"/></svg></span>
                                <span class="ih-text"><span class="ih-name">${esc(name)}</span><span class="ih-meta">${shared.has(p) ? "Shared · " : ""}${n === undefined ? "Folder" : n ? (n >= 10000 ? "10,000+" : n) + (n === 1 ? " item" : " items") : "Empty"}</span></span>
                            </button>
                            ${n !== 0 ? "" : `<button type="button" class="admin-action-pill admin-pill-danger" data-delfolder="${esc(p)}">Delete</button>`}
                        </div>`;
                    }).join("")}
                    ${pics.map(i => `<div class="ih-row">
                        <a class="ih-thumb" href="${esc(i.url)}" target="_blank" rel="noopener"><img src="${esc(i.thumb || i.url)}" alt="" loading="lazy" decoding="async"></a>
                        <span class="ih-text">
                            <span class="ih-name">${esc(i.name)}.${esc(i.ext)}</span>
                            <span class="ih-meta"><span class="ih-url">${esc(full(i.url))}</span> · ${size(i.bytes)}</span>
                        </span>
                        <button type="button" class="admin-action-pill admin-pill-solid" data-copy="${esc(i.url)}">Copy link</button>
                        <button type="button" class="admin-action-pill admin-pill-danger" data-delfile="${esc(i.file)}">Delete</button>
                    </div>`).join("")}
                </div>
                ${more ? `<p class="ih-more" style="margin:14px 0 0;text-align:center"><button type="button" class="admin-action-pill" data-act="more">Show older pictures</button> <span class="ih-meta">Showing the newest ${pics.length}.</span></p>` : ""}
            </div>`;
    }

    function say(t) { status = t; const s = app.querySelector(".ih-status"); if (s) s.textContent = t; }

    const readAsDataUrl = f => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(new Error("Couldn't read " + f.name)); r.readAsDataURL(f); });
    function freeName(base, tried) {
        const taken = new Set(imagesHere().map(i => i.name).concat(tried || []));
        if (!taken.has(base)) return base;
        for (let n = 2; ; n++) { const s = (base.slice(0, 36) + "-" + n); if (!taken.has(s)) return s; }
    }
    /* A small JPEG copy for the list's thumbnail (16 Dec 2026), made here as
       the event albums' are (console-album.js): the list showed every
       picture full size. null when the browser can't draw it; the picture
       is then uploaded without one and listed as itself. */
    const SMALL_SIDE = 240;
    async function makeSmall(file) {
        const src = URL.createObjectURL(file);
        try {
            const img = new Image();
            img.src = src;
            await img.decode();
            const scale = Math.min(1, SMALL_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
            const cv = document.createElement("canvas");
            cv.width = Math.max(1, Math.round(img.naturalWidth * scale));
            cv.height = Math.max(1, Math.round(img.naturalHeight * scale));
            const ctx = cv.getContext("2d");
            ctx.fillStyle = "#ffffff";          // a JPEG has no transparency
            ctx.fillRect(0, 0, cv.width, cv.height);
            ctx.imageSmoothingQuality = "high";
            ctx.drawImage(img, 0, 0, cv.width, cv.height);
            const blob = await new Promise(r => cv.toBlob(r, "image/jpeg", 0.82));
            return blob ? await readAsDataUrl(blob) : null;
        } catch (e) {
            return null;
        } finally {
            URL.revokeObjectURL(src);
        }
    }
    async function upload(files) {
        const sent = [...files];
        files = sent.filter(f => f && /^image\//.test(f.type || "image/"));
        if (!files.length) { if (sent.length && !busy) say("Only pictures can go here: PNG, JPG, GIF or WebP."); return; }
        // Its buttons are hidden for a view-only account (css/warren.css); a drop or a paste says why.
        if (document.body.classList.contains("is-viewer")) { say("This account is view-only: it can copy links, but not upload."); return; }
        const add = files.map(f => ({ f, folder: here }));
        // Dropped or pasted while others are going up: they follow on (22 Dec 2026 scan; they were ignored without a word).
        if (busy) { queue.push(...add); return; }
        busy = true;
        queue = add;
        let done = 0, last = null;
        const errors = [];
        for (let i = 0; i < queue.length; i++) {
            const { f, folder } = queue[i];
            say(`Uploading ${i + 1} of ${queue.length}…`);
            if (f.size > MAX_BYTES) { errors.push(`${f.name}: over 4MB`); continue; }
            try {
                const [dataUrl, small] = await Promise.all([readAsDataUrl(f), makeSmall(f)]);
                /* Only this folder's loaded pages are known here, so a name
                   taken further down comes back as a 409: the next free
                   number is tried, a few times. */
                const tried = [];
                let rec = null;
                for (let go = 0; !rec; go++) {
                    const name = freeName(slug(f.name) || "picture", tried);
                    try { rec = await call("POST", "", { path: folder, name, dataUrl, ...(small ? { small } : {}) }); }
                    catch (er) { if (er.status !== 409 || go >= 5) throw er; tried.push(name); }
                }
                await ready(rec.thumb || rec.url);
                last = rec; done++;
                // Only this folder's pictures are held (paged): one for a folder since left is listed when it's opened again.
                if (here === folder) { images.unshift(rec); draw(); }
            } catch (e) { errors.push(`${f.name}: ${e.message}`); }
        }
        busy = false;
        if (queue.length === 1 && last && !errors.length) {
            const copied = await copy(last.url);
            say(copied ? `Uploaded and copied: ${full(last.url)}` : `Uploaded: ${full(last.url)}`);
        } else say(`${done} uploaded${errors.length ? ". Not uploaded: " + errors.join("; ") : "."}`);
    }
    /* A new picture can take a few seconds to be readable everywhere (the
       store is eventually consistent), so it is loaded off the page, retried,
       before the list shows it: a broken thumbnail there was reported to the
       Errors tab. Gives up after about ten seconds and lists it anyway. */
    function ready(url) {
        return new Promise(resolve => {
            let tries = 0;
            const go = () => {
                const img = new Image();
                img.onload = () => resolve(true);
                img.onerror = () => (++tries < 8 ? setTimeout(go, 1200) : resolve(false));
                img.src = url + (tries ? (url.includes("?") ? "&r=" : "?r=") + tries : "");
            };
            go();
        });
    }
    async function copy(url) {
        try { await navigator.clipboard.writeText(full(url)); return true; } catch (e) { return false; }
    }

    app.addEventListener("click", async e => {
        const b = e.target.closest("button");
        if (!b) return;
        if (b.dataset.go !== undefined) { open(b.dataset.go); return; }
        if (b.dataset.act === "more") { loadMore(b); return; }
        /* A folder's own link, /f/<folder> (17 Dec 2026): its pictures on one
           page for anyone who has it. Off until shared; subfolders aren't
           included and are shared on their own. */
        if (b.dataset.share) {
            const on = b.dataset.share === "on", at = here;
            if (!on && !(await ask(`Stop sharing “${esc(at.split("/").pop())}”? Its folder link will stop working. The pictures' own links keep working.`))) return;
            b.disabled = true;
            try {
                const d = await call("POST", "", { share: at, on });
                if (on) shared.add(at); else shared.delete(at);
                draw();
                if (on) say((await copy(d.url)) ? "Shared and copied: " + full(d.url) : "Shared: " + full(d.url));
                else say("No longer shared.");
            } catch (er) { b.disabled = false; say(er.message); }
            return;
        }
        if (b.dataset.copy) { say((await copy(b.dataset.copy)) ? "Copied " + full(b.dataset.copy) : "Couldn't copy. The link is " + full(b.dataset.copy)); return; }
        if (b.dataset.act === "folder") {
            const v = await prompt_("Letters, numbers and dashes. It becomes part of each picture's address.", { title: "New folder", label: "Folder name", maxlength: 40, placeholder: "e.g. christmas-2026" });
            const name = slug(v || "");
            if (!name) { if (v) say("A folder's name needs a letter or a number in it."); return; }
            const path = (here ? here + "/" : "") + name;
            try {
                await call("POST", "", { folder: path });
                if (!folders.includes(path)) { folders.push(path); if (!(path in counts)) counts[path] = 0; }
                folders.sort();
                draw(); say(`Made the folder “${name}”.`);
            }
            catch (er) { say(er.message); }
            return;
        }
        if (b.dataset.delfolder) {
            const p = b.dataset.delfolder;
            if (!(await ask(`Delete the empty folder “${esc(p.split("/").pop())}”?`, { danger: true }))) return;
            try { await call("DELETE", "?folder=" + encodeURIComponent(p)); folders = folders.filter(f => f !== p); delete counts[p]; draw(); }
            catch (er) { say(er.message); }
            return;
        }
        if (b.dataset.delfile) {
            const f = b.dataset.delfile;
            if (!(await ask(`Delete <b>${esc(f)}</b>? Anywhere it's linked will show a broken picture (within an hour, once caches let go). This can't be undone.`, { danger: true }))) return;
            try { await call("DELETE", "?file=" + encodeURIComponent(f)); images = images.filter(i => i.file !== f); draw(); say("Deleted " + f + "."); }
            catch (er) { say(er.message); }
        }
    });
    app.addEventListener("change", e => {
        if (e.target.matches('[data-act="files"]')) { upload(e.target.files); e.target.value = ""; }
    });
    app.addEventListener("dragover", e => { if (e.dataTransfer && [...e.dataTransfer.types].includes("Files")) { e.preventDefault(); app.classList.add("ih-over"); } });
    app.addEventListener("dragleave", e => { if (!app.contains(e.relatedTarget)) app.classList.remove("ih-over"); });
    app.addEventListener("drop", e => { e.preventDefault(); app.classList.remove("ih-over"); upload(e.dataTransfer.files); });
    // A picture pasted while this section is open.
    document.addEventListener("paste", e => {
        if (panel.hidden || e.target.closest("input, textarea, [contenteditable]")) return;
        const files = [...(e.clipboardData && e.clipboardData.files || [])].filter(f => /^image\//.test(f.type));
        if (files.length) { e.preventDefault(); upload(files); }
    });

    app.innerHTML = `<p class="admin-empty">Loading…</p>`;
    load();
    // A list that couldn't be read (an expired session, a dropped connection) is asked for again when the section is next shown.
    new MutationObserver(() => {
        if (panel.hidden || !token()) return;
        if (failed) { failed = false; load(); }
        // And what another admin has added since (26 Dec 2026).
        else if (loaded && !busy) load(true);
    }).observe(panel, { attributes: true, attributeFilter: ["hidden"] });
    window.AdminHostingReload = load;
    // Pictures still going up: js/admin.js asks before the page is left or logged out of (22 Dec 2026).
    window.AdminHosting = { isBusy: () => busy };
})();
