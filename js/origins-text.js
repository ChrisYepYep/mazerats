/* ===========================================================
   Maze Rats: the text format of an Origins News draft (16 Dec 2026).

   The Warren's Origins News drafter (js/admin-origins.js) stores an
   article's text in this small format and never as HTML. This file turns it
   into the markup Habbo's own news pages are made of (WordPress blocks:
   <p>, <h2>/<h3>, <ul>/<ol>, <figure>, inline <img>), escaping everything
   else, so what the drafter shows is what Habbo would post, and "Copy
   article" hands over markup they can paste.

     a blank line              a new paragraph (one line break is a <br>)
     ## words / ### words      a heading (### is the big white one)
     - item / 1. item          a bullet or numbered list
     ---                       the dotted divider
     **bold** *italic* __underline__
     [words](https://...)      a link
     ![note](picture)          a picture, inline in the line it sits in;
                               alone on its line it is a full-width figure.
                               {left} or {right} straight after it floats it.

   A picture is one uploaded through the drafter ("origins/" in the image
   store) or one of Habbo's own (images.habbo.com, www.habbo.com's imager).
   Anything else is shown as its text, never fetched. The server checks the
   same rule (PICTURE in netlify/functions/origins-drafts.js reads it here).

   Loaded in the browser as window.OriginsText, and by the server as a module.
   =========================================================== */
(function (root) {
    "use strict";

    const esc = s => String(s == null ? "" : s)
        .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;").replace(/'/g, "&#39;");

    const UPLOAD = "/.netlify/functions/image?key=origins/";
    const SAFE_KEY_TAIL = /^[a-z0-9][a-z0-9/._-]*$/;
    /* A picture this format will draw. Relative uploads of our own, or
       https from Habbo's two picture hosts. */
    function pictureOk(url) {
        const u = String(url || "");
        if (u.startsWith(UPLOAD)) {
            const tail = u.slice(UPLOAD.length);
            return SAFE_KEY_TAIL.test(tail) && !tail.includes("..");
        }
        return /^https:\/\/(images\.habbo\.com|www\.habbo\.com\/habbo-imaging)\/[^\s"'<>()]+$/i.test(u);
    }
    const linkOk = url => /^https?:\/\/[^\s"'<>]+$/i.test(String(url || ""));

    // ![note](url){left}  [words](url)  **b**  __u__  *i*
    const INLINE = /!\[([^\]\n]*)\]\(([^)\s]+)\)(\{(?:left|right)\})?|\[([^\]\n]+)\]\(([^)\s]+)\)|\*\*(.+?)\*\*|__(.+?)__|\*([^*\n]+?)\*/g;

    /* absolute: the site's own address in front of an upload, for markup
       that leaves this page (the clipboard). */
    function inline(text, opts) {
        const o = opts || {};
        let out = "", last = 0, m;
        const rx = new RegExp(INLINE.source, "g");
        const s = String(text);
        while ((m = rx.exec(s))) {
            out += esc(s.slice(last, m.index));
            last = rx.lastIndex;
            if (m[2] !== undefined) {
                if (!pictureOk(m[2])) { out += esc(m[0]); continue; }
                const src = (o.absolute && m[2].startsWith("/")) ? o.absolute + m[2] : m[2];
                const align = m[3] ? ` class="align-${m[3].slice(1, -1)}"` : "";
                out += `<img src="${esc(src)}" alt="${esc(m[1])}"${align}>`;
            } else if (m[5] !== undefined) {
                out += linkOk(m[5]) ? `<a href="${esc(m[5])}" target="_blank" rel="noopener noreferrer">${inline(m[4], o)}</a>` : esc(m[0]);
            } else if (m[6] !== undefined) out += `<strong>${inline(m[6], o)}</strong>`;
            else if (m[7] !== undefined) out += `<u>${inline(m[7], o)}</u>`;
            else out += `<em>${inline(m[8], o)}</em>`;
        }
        return out + esc(s.slice(last));
    }

    const LONE_PICTURE = /^!\[[^\]\n]*\]\([^)\s]+\)$/;

    function toHtml(text, opts) {
        const lines = String(text || "").replace(/\r\n?/g, "\n").split("\n");
        const out = [];
        let para = [], list = null;
        const flushPara = () => {
            if (!para.length) return;
            const joined = para.map(l => inline(l, opts)).join("<br>");
            const lone = para.length === 1 && LONE_PICTURE.test(para[0]);
            out.push(lone && pictureOk(/\(([^)\s]+)\)$/.exec(para[0])[1])
                ? `<figure class="wp-block-image size-full">${joined}</figure>`
                : `<p>${joined}</p>`);
            para = [];
        };
        const flushList = () => {
            if (!list) return;
            out.push(`<${list.tag} class="wp-block-list">${list.items.map(i => `<li>${inline(i, opts)}</li>`).join("")}</${list.tag}>`);
            list = null;
        };
        for (const raw of lines) {
            const line = raw.replace(/\s+$/, "");
            const t = line.trim();
            let m;
            if (!t) { flushPara(); flushList(); continue; }
            if ((m = /^(#{2,3})\s+(.+)$/.exec(t))) {
                flushPara(); flushList();
                const tag = m[1].length === 2 ? "h2" : "h3";
                out.push(`<${tag} class="wp-block-heading">${inline(m[2], opts)}</${tag}>`);
                continue;
            }
            if (/^-{3,}$/.test(t)) { flushPara(); flushList(); out.push('<hr class="wp-block-separator">'); continue; }
            if ((m = /^[-*]\s+(.+)$/.exec(t)) || (m = /^\d+[.)]\s+(.+)$/.exec(t))) {
                flushPara();
                const tag = /^\d/.test(t) ? "ol" : "ul";
                if (list && list.tag !== tag) flushList();
                if (!list) list = { tag, items: [] };
                list.items.push(m[1]);
                continue;
            }
            if (list) {
                // A line straight under a list item, not itself an item, carries on that item.
                list.items[list.items.length - 1] += " " + t;
                continue;
            }
            para.push(t);
        }
        flushPara(); flushList();
        return out.join("\n");
    }

    // Every picture address the text names, valid or not (the server checks each).
    function pictures(text) {
        const found = [];
        const rx = /!\[[^\]\n]*\]\(([^)\s]+)\)/g;
        let m;
        while ((m = rx.exec(String(text || "")))) found.push(m[1]);
        return found;
    }

    // The words alone, for the plain-text half of the clipboard.
    function plain(text) {
        return String(text || "")
            .replace(/!\[([^\]\n]*)\]\([^)\s]+\)(\{(?:left|right)\})?/g, "")
            .replace(/\[([^\]\n]+)\]\(([^)\s]+)\)/g, "$1 ($2)")
            .replace(/\*\*(.+?)\*\*/g, "$1").replace(/__(.+?)__/g, "$1").replace(/\*([^*\n]+?)\*/g, "$1")
            .replace(/^#{2,3}\s+/gm, "")
            .replace(/[ \t]+$/gm, "")
            .replace(/\n{3,}/g, "\n\n")
            .trim();
    }

    const api = { esc, inline, toHtml, pictures, pictureOk, plain, UPLOAD };
    if (typeof module === "object" && module.exports) module.exports = api;
    else root.OriginsText = api;
})(typeof window !== "undefined" ? window : this);
