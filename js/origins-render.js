/* ===========================================================
   Maze Rats: an Origins News draft drawn as origins.habbo.com would show
   it (16 Dec 2026). Shared by the Warren's drafter (js/admin-origins.js)
   and the preview link (js/origins-preview.js); the look is
   css/origins-article.css, the text js/origins-text.js.

     OriginsRender.pageHtml(draft, view, opts)   the <body>'s markup
        view "article"  the article's own page
        view "list"     the Community list with this draft first
        opts.others     drafts to fill the list with (the Warren's own)
        opts.ribbon     the "Draft mock-up" marker (preview link, PNG)
     OriginsRender.docHtml(...)                  a whole document, for an
                                                 <iframe srcdoc>
     OriginsRender.toPng(draft, view, opts)      a PNG of the page at 1280
                                                 wide, its whole height
     OriginsRender.copyArticle(draft)            the article onto the
                                                 clipboard, as rich text and
                                                 plain text
   =========================================================== */
(function () {
    "use strict";
    if (typeof OriginsText === "undefined") return;
    const T = OriginsText;
    const esc = T.esc;

    const CATEGORIES = ["Campaigns & Activities", "Special Offers", "Fansites", "Safety & Security", "Habbo Updates", "Builders At Work", "Ambassadors", "Artist at Work"];
    const CSS_URL = "/css/origins-article.css?v=1";
    const WIDTH = 1280;
    const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

    // "2026-12-15" -> "Dec 15, 2026", as Habbo writes it. No date: today.
    function fmtDate(ymd) {
        const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd || "");
        const d = m ? { y: +m[1], mo: +m[2] - 1, d: +m[3] } : (() => { const n = new Date(); return { y: n.getFullYear(), mo: n.getMonth(), d: n.getDate() }; })();
        return `${MONTHS[d.mo]} ${d.d}, ${d.y}`;
    }

    const header = d => (d && d.header) || {};

    function articleMain(d) {
        const h = header(d);
        const body = T.toHtml(d.body || "");
        const top = d.headerInBody !== false && h.image
            ? `<figure class="wp-block-image size-full"><img src="${esc(h.image)}" alt=""></figure>\n` : "";
        return `<main class="oa-article"><article>
            <header class="oa-head">
                <h1 class="oa-head-title">${esc(d.title || "Untitled")}</h1>
                <aside class="oa-head-info"><span class="oa-cat">${esc(d.category || CATEGORIES[0])}</span><time class="oa-date">${esc(fmtDate(d.date))}</time></aside>
                ${d.summary ? `<p class="oa-head-summary">${esc(d.summary)}</p>` : ""}
            </header>
            <div class="oa-body">${top}${body || (top ? "" : '<p class="oa-empty-body">The article\'s text goes here.</p>')}</div>
        </article></main>`;
    }

    function itemHtml(d, cls) {
        const h = header(d);
        return `<article class="oa-item ${cls}">
            <a class="oa-thumb">${h.thumb ? `<img src="${esc(h.thumb)}" alt="">` : '<span class="oa-thumb-none"></span>'}</a>
            <a><h2 class="oa-item-title">${esc(d.title || "Untitled")}</h2></a>
            <aside class="oa-item-info"><time class="oa-date">${esc(fmtDate(d.date))}</time><a class="oa-cat">${esc(d.category || CATEGORIES[0])}</a></aside>
            <p class="oa-item-summary">${esc(d.summary || "")}</p>
        </article>`;
    }

    function listMain(d, others) {
        const fill = (others || []).filter(o => o && o.id !== d.id).slice(0, 3);
        while (fill.length < 2) fill.push({ title: "Other news", summary: "The hotel's other articles carry on down the page here.", date: "", category: CATEGORIES[0] });
        const cats = ["Everything", ...CATEGORIES].map((c, i) => `<li><a class="${i === 0 ? "is-on" : ""}">${esc(c)}</a></li>`).join("");
        return `<main class="oa-list-main">
            <ul class="oa-cats">${cats}</ul>
            ${itemHtml(d, "is-this")}
            ${fill.map(o => itemHtml(o, "is-other")).join("")}
        </main>`;
    }

    function pageHtml(d, view, opts) {
        const o = opts || {};
        const main = view === "list" ? listMain(d, o.others) : articleMain(d);
        return `
<div class="oa-top"><div class="oa-top-in">
    <div class="oa-login">
        <div class="oa-login-row"><span class="oa-input">Email</span><span class="oa-input">Password</span><span class="oa-btn-go">Let's go!</span></div>
        <a class="oa-forgot">I've forgotten my password</a>
    </div>
    <a class="oa-play"><span class="oa-play-text">Play</span></a>
</div></div>
<div class="oa-section">
    <div class="oa-left">
        <a class="oa-logo" aria-label="Habbo Hotel: Origins"></a>
        <div class="oa-box oa-checkin"><img src="/assets/origins/enter-hotel.gif" alt="" width="105" height="106"><br><a class="oa-y-link">Check-In!</a></div>
        <div class="oa-box oa-issue">
            <p class="oa-issue-title">New to Habbo Hotel: Origins?</p>
            <p>Become a part of one the world's largest online communities. Join Habbo Hotel: Origins now!</p>
            <p><b>How To Get Started:</b></p>
            <ol><li><a class="oa-y-link">Check-In!</a></li><li><p>Follow the on screen registration instructions during which you will choose your clothes, a name for your Habbo, input your  valid email address, agree to the terms and conditions - you will become a Habbo!</p></li></ol>
        </div>
        <div class="oa-links"><a>Terms of Service</a> <a>Privacy Policy</a> <a>Digital Services Act</a> <a>Sulake</a></div>
    </div>
    <div class="oa-mains">
        <nav class="oa-nav"><ul><li><a>Home</a></li><li><a>Help</a></li><li><a>Shop</a></li><li class="is-on"><a>Community</a></li></ul></nav>
        <section class="oa-home${view === "list" ? " oa-list" : ""}">${main}</section>
        <footer class="oa-footer"><p>© 2004 -  Sulake Oy. HABBO is a registered trademark of Sulake Oy in the European Union, the USA, Japan, the People's Republic of China and various other jurisdictions. All rights reserved.</p></footer>
    </div>
    <div class="oa-right"><div class="oa-box oa-ad"><img src="/assets/origins/right-ad.gif" alt="" width="160" height="600"></div></div>
</div>
${o.ribbon ? `<div class="oa-draft-ribbon">${esc(o.ribbon)}</div>` : ""}`;
    }

    function docHtml(d, view, opts) {
        return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><base href="${esc(location.origin)}/"><link rel="stylesheet" href="${CSS_URL}"><title>${esc(d.title || "Draft")}</title></head><body class="oa">${pageHtml(d, view, opts)}</body></html>`;
    }

    // ---------- the PNG ----------

    const blobToDataUrl = blob => new Promise((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(r.result);
        r.onerror = () => reject(new Error("Couldn't read a picture."));
        r.readAsDataURL(blob);
    });
    // A fetch that gives up after 20s, as the waits around it do (16 Dec 2026 scan).
    function fetchLimited(url, init) {
        if (typeof AbortController === "undefined") return fetch(url, init);
        const ctl = new AbortController();
        const timer = setTimeout(() => ctl.abort(), 20000);
        return fetch(url, { ...(init || {}), signal: ctl.signal }).finally(() => clearTimeout(timer));
    }
    const dataCache = new Map();
    function inlineUrl(url) {
        if (!url) return Promise.resolve(null);
        if (/^data:/i.test(url)) return Promise.resolve(url);   // the header while unsaved
        const abs = new URL(url, location.origin).href;
        if (new URL(abs).origin !== location.origin) return Promise.resolve(null);   // Habbo's: not ours to fetch (connect-src)
        if (!dataCache.has(abs)) {
            dataCache.set(abs, fetchLimited(abs, { credentials: "same-origin" })
                .then(r => (r.ok ? r.blob() : null)).then(b => (b ? blobToDataUrl(b) : null))
                .catch(() => null));
        }
        return dataCache.get(abs).then(v => { if (v === null) dataCache.delete(abs); return v; });
    }
    async function inlineCss() {
        const css = await fetchLimited(CSS_URL).then(r => { if (!r.ok) throw new Error("The page's styles couldn't be read."); return r.text(); });
        const urls = [...new Set([...css.matchAll(/url\("?(\/[^")]+)"?\)/g)].map(m => m[1]))];
        let out = css;
        for (const u of urls) {
            const data = await inlineUrl(u);
            if (data) out = out.split(u).join(data);
        }
        return out;
    }

    /* Waits for every picture in a document (ok or failed) and its fonts, but
       no longer than 20s (16 Dec 2026 scan: one picture that never finished
       left Save PNG waiting for ever). After that the page is drawn with what
       has arrived; a picture still out is counted as missing below. */
    function settled(doc) {
        const imgs = [...doc.images].map(img => (img.complete ? null : new Promise(r => { img.onload = img.onerror = r; })));
        let timer = 0;
        const limit = new Promise(r => { timer = setTimeout(r, 20000); });
        return Promise.race([Promise.all([...imgs, doc.fonts ? doc.fonts.ready : null]), limit])
            .finally(() => clearTimeout(timer));
    }

    /* The page measured in a hidden frame of the same width, then drawn from
       an SVG <foreignObject> with everything it needs inside it (the sheet,
       the fonts and every picture as data), which a canvas may read back.
       Habbo-hosted pictures in the text cannot be fetched from here, so they
       are left out: { blob, missing } says how many. */
    async function toPng(d, view, opts) {
        const frame = document.createElement("iframe");
        frame.setAttribute("aria-hidden", "true");
        frame.tabIndex = -1;
        frame.style.cssText = `position:fixed;left:-${WIDTH + 100}px;top:0;width:${WIDTH}px;height:900px;border:0;visibility:hidden`;
        frame.srcdoc = docHtml(d, view, opts);
        document.body.appendChild(frame);
        try {
            await new Promise((resolve, reject) => { frame.onload = resolve; setTimeout(() => reject(new Error("The page took too long to draw.")), 20000); });
            const fdoc = frame.contentDocument;
            await settled(fdoc);
            const height = Math.ceil(fdoc.documentElement.scrollHeight);
            const css = await inlineCss();
            const body = fdoc.body.cloneNode(true);
            let missing = 0;
            for (const img of body.querySelectorAll("img")) {
                const data = await inlineUrl(img.getAttribute("src"));
                if (data) img.setAttribute("src", data);
                else { missing++; img.removeAttribute("src"); img.style.visibility = "hidden"; }
            }
            const style = fdoc.createElement("style");
            style.textContent = css + "\nhtml,body{width:" + WIDTH + "px;height:" + height + "px;overflow:hidden}";
            body.insertBefore(style, body.firstChild);
            const xhtml = new XMLSerializer().serializeToString(body);
            const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${height}"><foreignObject x="0" y="0" width="100%" height="100%">`
                + `<html xmlns="http://www.w3.org/1999/xhtml" style="margin:0">${xhtml.replace(/^<body xmlns="http:\/\/www\.w3\.org\/1999\/xhtml"/, "<body")}</html></foreignObject></svg>`;
            const img = new Image();
            img.decoding = "sync";
            await new Promise((resolve, reject) => {
                img.onload = resolve;
                img.onerror = () => reject(new Error("The page couldn't be turned into a picture."));
                img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
            });
            // A beat for the fonts inside the picture to come in.
            await new Promise(r => setTimeout(r, 250));
            const canvas = document.createElement("canvas");
            canvas.width = WIDTH;
            canvas.height = height;
            const ctx = canvas.getContext("2d");
            ctx.drawImage(img, 0, 0);
            const blob = await new Promise((resolve, reject) => canvas.toBlob(b => (b ? resolve(b) : reject(new Error("The picture couldn't be saved."))), "image/png"));
            return { blob, missing, width: WIDTH, height };
        } finally {
            frame.remove();
        }
    }

    // ---------- the clipboard ----------

    /* As rich text (a document or an email keeps the bold, the lists and the
       pictures) and as plain text. Pictures as full addresses. */
    function articleHtmlForCopy(d) {
        const origin = location.origin;
        const abs = u => (u && u.startsWith("/") ? origin + u : u);
        const h = header(d);
        return [
            `<h1>${esc(d.title || "")}</h1>`,
            `<p><em>${esc(d.category || CATEGORIES[0])} · ${esc(fmtDate(d.date))}</em></p>`,
            d.summary ? `<p><strong>Summary:</strong> ${esc(d.summary)}</p>` : "",
            h.image ? `<p><strong>Header picture:</strong> <a href="${esc(abs(h.image))}">${esc(abs(h.image))}</a></p>` : "",
            h.thumb ? `<p><strong>List thumbnail (120×120):</strong> <a href="${esc(abs(h.thumb))}">${esc(abs(h.thumb))}</a></p>` : "",
            "<hr>",
            d.headerInBody !== false && h.image ? `<figure><img src="${esc(abs(h.image))}" alt=""></figure>` : "",
            T.toHtml(d.body || "", { absolute: origin })
        ].filter(Boolean).join("\n");
    }
    function articleTextForCopy(d) {
        const h = header(d);
        const abs = u => (u && u.startsWith("/") ? location.origin + u : u);
        return [
            d.title || "",
            `${d.category || CATEGORIES[0]} · ${fmtDate(d.date)}`,
            d.summary ? `Summary: ${d.summary}` : "",
            h.image ? `Header picture: ${abs(h.image)}` : "",
            h.thumb ? `List thumbnail (120x120): ${abs(h.thumb)}` : "",
            "",
            T.plain(d.body || "")
        ].filter((l, i, a) => l || a[i - 1]).join("\n");
    }
    async function copyArticle(d) {
        const html = articleHtmlForCopy(d);
        const plain = articleTextForCopy(d);
        if (navigator.clipboard && window.ClipboardItem) {
            await navigator.clipboard.write([new ClipboardItem({
                "text/html": new Blob([html], { type: "text/html" }),
                "text/plain": new Blob([plain], { type: "text/plain" })
            })]);
            return;
        }
        await navigator.clipboard.writeText(plain);
    }

    window.OriginsRender = { CATEGORIES, WIDTH, fmtDate, pageHtml, docHtml, toPng, copyArticle, articleHtmlForCopy };
})();
