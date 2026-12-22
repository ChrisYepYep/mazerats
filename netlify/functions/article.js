/* /.netlify/functions/article — reads a Habbo Origins article and hands back
   the parts of it this site shows.

   Why it exists: an event's write-up usually already exists, on Habbo's own
   site, and linking out to it means the visitor leaves. This fetches the
   article once, when an admin asks for it, and the result is stored on the
   event like any other field — so the site serves it from its own database
   afterwards, does not depend on Habbo being reachable, and fetches nothing
   per visitor.

   Admin-only and write-gated: it takes a URL and fetches it, which is the
   shape of an open proxy if left standing in the road. The allowlist below
   is the real guard; the auth check is the fence around it. */
const { isAuthorized, canWrite, refuseWrite, UNAUTHORIZED, AUTH_UNAVAILABLE, isAuthUnavailable } = require("./_auth");
const { SECURITY_HEADERS } = require("./_headers");

const json = (statusCode, data) => ({
    statusCode,
    headers: SECURITY_HEADERS,
    body: JSON.stringify(data)
});

/* The only shape of URL this will fetch. Host and path both, and the path
   matters most: origins.habbo.com serves an API and a game client under the
   same host, and "any URL on that host" would still be a proxy into
   endpoints this has no business reaching. */
const ARTICLE_URL = /^https:\/\/origins\.habbo\.com\/community\/article\/(\d+)(?:\/[A-Za-z0-9-]*)?\/?$/;

/* Habbo's article pages are an Angular shell — the HTML a plain fetch gets
   back has no article in it at all. The content comes from a prerender in
   front of the app, which decides what to send by user agent, and it only
   sends the rendered page to a link-preview crawler.

   Which is what this is: it expands one link, once, into a preview the site
   then holds. So it says who it is first and what it is doing second, and
   the "like Twitterbot" is the part the prerender matches on — the same
   convention as "like Gecko", and there for the same reason. */
const UA = "Mozilla/5.0 (compatible; MazeRatsBot/1.0; +https://mazerats.net; link-preview like Twitterbot)";

/* THE PRERENDER IS GONE (3 Oct 2026). Every article page now comes back as
   the bare 6KB shell whatever the user agent — Twitterbot, Discordbot,
   facebookexternalhit and Googlebot alike — so the import above stopped
   finding an article for any link, old or new.

   The app itself never used the prerender: it reads each article from a
   plain file on Habbo's image host, named from the id and the slug
   (article.service in Habbo's scripts.js: habboWebNewsUrl + "articles/" +
   id + "_" + slug-with-underscores + ".html"). That file is the same
   <article> markup extract() already reads, so it is fetched instead. Two
   parts of it are left for the app to fill in, and are filled in here:
   the date, an Angular template around a millisecond time (articleDate),
   and the category, a translation key (CATEGORY_NAMES). The page link is
   still what the admin pastes and what is stored; only the fetch moves.

   The file needs the slug, so a link with only the id cannot be read. */
const ARTICLE_FILE = /^https:\/\/images\.habbo\.com\/origins-habbo-web-news\/en\/origins\/articles\/\d+_[A-Za-z0-9_]+\.html$/;
function articleFileUrl(pageUrl) {
    const m = /\/community\/article\/(\d+)\/([A-Za-z0-9-]+)\/?$/.exec(pageUrl);
    return m ? `https://images.habbo.com/origins-habbo-web-news/en/origins/articles/${m[1]}_${m[2].replace(/-/g, "_")}.html` : "";
}

/* Habbo's own English names for its news categories, from the app's
   translation file (images.habbo.com/habbo-web-l10n/ous.json). A key not
   here is spelled out from the key itself. */
const CATEGORY_NAMES = {
    NEWS_CATEGORY_SAFETY: "Safety & Security",
    NEWS_CATEGORY_FANSITES: "Fansites",
    NEWS_CATEGORY_BAW: "Builders At Work",
    NEWS_CATEGORY_TECHNICAL_UPDATES: "Habbo Updates",
    NEWS_CATEGORY_COMPETITIONS: "Competitions & Polls",
    NEWS_CATEGORY_EVENTS: "Events & Celeb visits",
    NEWS_CATEGORY_AMBASSADORS: "Ambassadors",
    NEWS_CATEGORY_FURNITURE_NEWS: "Furni",
    NEWS_CATEGORY_CREDIT_PROMO: "Special Offers",
    NEWS_CATEGORY_CAMPAIGNS: "Campaigns",
    NEWS_CATEGORY_CAMPAIGNS_ACTIVITIES: "Campaigns & Activities",
    NEWS_CATEGORY_ARTIST_AT_WORK: "Artist at Work"
};
function categoryName(key) {
    if (!key) return "";
    if (CATEGORY_NAMES[key]) return CATEGORY_NAMES[key];
    return key.replace(/^NEWS_CATEGORY_/, "").toLowerCase().split("_").filter(Boolean)
        .map(w => w[0].toUpperCase() + w.slice(1)).join(" ");
}

/* "{{ 1787726457000 | date: 'mediumDate' }}" in the site's own form,
   "26 Aug 2026". UTC, so the day does not depend on where the function
   happens to run. "Aug 26, 2026", Habbo's US form that every article already
   stored has, is turned round too (cleanArticle runs on each public read, so
   old copies change without a re-save). Other text is left as it was. */
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
function articleDate(text) {
    const us = /^\s*([A-Z][a-z]{2})[a-z]*\.?\s+(\d{1,2}),\s*(\d{4})\s*$/.exec(text || "");
    if (us && MONTHS.includes(us[1])) return `${Number(us[2])} ${us[1]} ${us[3]}`;
    const m = /\{\{\s*(\d{10,14})\s*\|\s*date\b[^}]*\}\}/.exec(text || "");
    if (!m) return text || "";
    const d = new Date(Number(m[1]));
    return isNaN(d) ? "" : `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/* Well inside a ten-second function limit (4 Nov 2026; it was twelve, which
   never fired on such a limit, so a slow Habbo meant the platform's bare error
   and not "Habbo took too long to answer"). */
const FETCH_TIMEOUT_MS = 8000;

/* Redirects are followed by hand, and only so far.

   This used to fetch with redirect: "follow", which checked the URL it was
   GIVEN against ARTICLE_URL and then went wherever the answer pointed — so
   the allowlist guarded the first hop and nothing after it. Anything on
   origins.habbo.com that redirects (a login bounce, a moved page, an open
   redirect somewhere on the host) turned this into a fetch of any address
   at all, from inside Netlify, with the body handed back to the caller. Now
   every Location is resolved and held to the same pattern before it is
   followed, and a chain longer than MAX_REDIRECTS is refused outright. */
const MAX_REDIRECTS = 3;

/* And no page is read past this. A real article is a few hundred KB; a
   response that keeps streaming would otherwise be buffered whole into a
   function with a fixed memory ceiling. */
const MAX_BODY_BYTES = 2 * 1024 * 1024;

/* The article page, fetched under both rules above. Throws an Error with
   `userMessage` for a refusal worth explaining; anything else (the abort,
   a network failure) is left for the caller to word. */
async function fetchArticle(url, signal) {
    let current = url;
    for (let hop = 0; ; hop++) {
        const res = await fetch(current, {
            headers: { "user-agent": UA, "accept": "text/html" },
            signal,
            redirect: "manual"
        });
        if (res.status >= 300 && res.status < 400) {
            const location = res.headers.get("location");
            if (!location) return res;
            if (hop >= MAX_REDIRECTS) throw refusal("That article link redirects too many times.");
            let next;
            try {
                next = new URL(location, current).href;
            } catch (e) {
                throw refusal("That article link redirects somewhere unreadable.");
            }
            if (!ARTICLE_URL.test(next) && !ARTICLE_FILE.test(next)) throw refusal("That article link redirects away from Habbo's articles, so it was not followed.");
            // Nothing of the redirect's own body is wanted.
            if (res.body && res.body.cancel) await res.body.cancel().catch(() => {});
            current = next;
            continue;
        }
        return res;
    }
}

function refusal(message) {
    const err = new Error(message);
    err.userMessage = message;
    return err;
}

// The body as text, refused once it passes MAX_BODY_BYTES.
async function readCapped(res) {
    const declared = Number(res.headers.get("content-length"));
    if (declared > MAX_BODY_BYTES) throw refusal("That page is far larger than an article should be.");
    if (!res.body || !res.body.getReader) return (await res.text()).slice(0, MAX_BODY_BYTES);
    const reader = res.body.getReader();
    const chunks = [];
    let total = 0;
    for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.byteLength;
        if (total > MAX_BODY_BYTES) {
            await reader.cancel().catch(() => {});
            throw refusal("That page is far larger than an article should be.");
        }
        chunks.push(Buffer.from(value));
    }
    return Buffer.concat(chunks).toString("utf8");
}

/* ---------- pulling the article out of the page ----------

   By pattern rather than by parser: there is no HTML parser in this repo,
   the page is one known shape, and everything below either matches that
   shape or gives up and says so. Nothing here trusts what it finds — see
   sanitiseHtml, which rebuilds the body rather than passing it through. */

function firstMatch(html, re) {
    const m = re.exec(html);
    return m ? m[1] : "";
}

// Tags stripped, whitespace collapsed. For the short fields (title, date,
// category) that are plain text on the page anyway.
function plain(html) {
    return html.replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim();
}

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: "\"", "#39": "'", apos: "'", nbsp: " " };

function decodeEntities(text) {
    return text.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (whole, name) => {
        const key = name.toLowerCase();
        if (Object.prototype.hasOwnProperty.call(ENTITIES, key)) return ENTITIES[key];
        if (key[0] === "#") {
            const code = key[1] === "x" ? parseInt(key.slice(2), 16) : parseInt(key.slice(1), 10);
            return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : whole;
        }
        return whole;
    });
}

const escapeHtml = str => String(str).replace(/[&<>"']/g, c =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[c]));

/* Absolute, and http(s) only. A relative path on the article resolves
   against Habbo; anything carrying a scheme this does not know —
   javascript:, data:, vbscript: — is dropped rather than corrected. */
function safeUrl(raw, base) {
    if (!raw) return "";
    let resolved;
    try {
        resolved = new URL(decodeEntities(raw).trim(), base);
    } catch (e) {
        return "";
    }
    return (resolved.protocol === "http:" || resolved.protocol === "https:") ? resolved.href : "";
}

/* What an article body is allowed to be, once it is in our page.

   The list is short on purpose. It is what Habbo's own articles actually
   use — headings, paragraphs, emphasis, lists, links, images — and nothing
   else, because everything else is either a styling hazard in a 500px
   modal or a security one. */
const ALLOWED = {
    p: [], h3: [], h4: [], h5: [], h6: [],
    strong: [], b: [], em: [], i: [], u: [], s: [],
    br: [], hr: [], ul: [], ol: [], li: [], blockquote: [],
    a: ["href"],
    img: ["src", "alt", "width", "height"]
};
const VOID_TAGS = new Set(["br", "hr", "img"]);
// Dropped along with everything inside them, rather than unwrapped.
const DROP_WHOLE = new Set(["script", "style", "iframe", "object", "embed", "svg", "math", "noscript", "template", "head"]);
/* Kept, under another name (26 Oct 2026). The article's own title is the
   modal's, so a heading inside the body is one level down from it whatever
   the source calls it; an <h2> used to be unwrapped to bare text, which
   took "THE SECRETS OF GLUKKO" from a heading to a run-on line. A caption
   is a paragraph of its own. */
const RENAME = { h1: "h3", h2: "h3", figcaption: "p" };

/* MARKUP THAT IS NOT AN ELEMENT (26 Oct 2026, The Secrets of Glukko).
   Habbo's article files now come out of WordPress's block editor, which
   leaves a comment either side of every block — <!-- wp:paragraph -->,
   <!-- wp:image {"id":5161,…} --> — 66 of them in that one article. The
   tag pattern below only knows elements, so each comment fell through as
   TEXT and was escaped: the page showed the comments themselves, a screen
   of "<!-- wp:separator -->" between the paragraphs.

   So everything that is markup but not an element goes before anything is
   read: comments (an unclosed one to the end, as a browser reads it),
   CDATA, <!DOCTYPE …> and other <!…> declarations, and <?…?> processing
   instructions. Not just WordPress's: any editor's or exporter's leavings
   of this kind, which is the point — the next change of Habbo's tooling
   should not need this file changed again.

   And the same once more on the TEXT, after its entities are decoded
   (STRAY_MARKUP in sanitiseHtml): an article saved while the bug above was
   live holds those comments escaped, as text, and is cleaned on its next
   pass through here — a re-save, or events.js's read.

   No run in these patterns may cross a "<" unless it ends at the end of
   the text (27 Oct 2026, the overnight scan): "[^>]*>" was tried afresh
   from every "<!" with no ">" after it, each try to the end, so 320KB of
   "<!a" took 14 seconds — and events.js runs this on a public read. */
const NOT_ELEMENTS = /<!--[\s\S]*?(?:--!?>|$)|<!\[CDATA\[[\s\S]*?(?:\]\]>|$)|<![^<>]*>|<\?[\s\S]*?(?:\?>|$)/g;
const STRAY_MARKUP = /<!--[\s\S]*?(?:-->|$)|<!\[CDATA\[[\s\S]*?(?:\]\]>|$)|<![a-zA-Z][^<>]*>|<\?[^<]*?\?>/g;

/* Rebuilds the body from scratch against ALLOWED.

   Rebuilding is the point, and it is what makes a regex safe to reach for
   here. Nothing from the source is echoed into the output as markup: tags
   are re-emitted from their names, attributes only if they are on the list
   and only after their values have been through safeUrl or escapeHtml, and
   text is escaped. An attribute this does not recognise cannot survive, so
   there is nothing for a crafted one to survive as. */
function sanitiseHtml(html, base) {
    const out = [];
    const open = [];          // tags emitted and still owed a close
    let dropDepth = 0;        // inside a DROP_WHOLE element
    let dropTag = "";
    let i = 0;
    // See NOT_ELEMENTS: comments and the like are not content.
    html = String(html || "").replace(NOT_ELEMENTS, "");
    const text_ = (t) => escapeHtml(decodeEntities(t).replace(STRAY_MARKUP, ""));

    /* No "<" in a tag's unquoted part (27 Oct 2026). With it allowed, every
       "<a" in a run of them with no ">" after scanned to the end of the body
       before giving up, so 320KB of "<a" took 35 seconds; now each one stops
       at the next "<". A "<" there is never real markup anyway: the text it
       falls into is escaped and shown, as it would have been. */
    const TAG = /<\/?([a-zA-Z][a-zA-Z0-9-]*)((?:[^<>"']|"[^"]*"|'[^']*')*)>/g;
    let m;
    while ((m = TAG.exec(html)) !== null) {
        const text = html.slice(i, m.index);
        i = TAG.lastIndex;
        if (!dropDepth && text) out.push(text_(text));

        const closing = m[0][1] === "/";
        const raw = m[1].toLowerCase();
        const name = Object.prototype.hasOwnProperty.call(RENAME, raw) ? RENAME[raw] : raw;
        const attrSrc = m[2] || "";

        if (dropDepth) {
            if (raw === dropTag) dropDepth += closing ? -1 : 1;
            continue;
        }
        if (DROP_WHOLE.has(raw)) {
            if (!closing && !m[0].endsWith("/>")) { dropDepth = 1; dropTag = raw; }
            continue;
        }
        if (!Object.prototype.hasOwnProperty.call(ALLOWED, name)) continue;   // unwrap

        if (closing) {
            // Only close what was actually opened, and only in order.
            const at = open.lastIndexOf(name);
            if (at === -1) continue;
            while (open.length > at) out.push("</" + open.pop() + ">");
            continue;
        }

        const attrs = [];
        const ATTR = /([a-zA-Z-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g;
        let a;
        while ((a = ATTR.exec(attrSrc)) !== null) {
            const key = a[1].toLowerCase();
            if (!ALLOWED[name].includes(key)) continue;
            const value = a[2] !== undefined ? a[2] : a[3] !== undefined ? a[3] : a[4];
            if (key === "href" || key === "src") {
                const url = safeUrl(value, base);
                if (url) attrs.push(key + "=\"" + escapeHtml(url) + "\"");
            } else if (key === "width" || key === "height") {
                const n = parseInt(value, 10);
                if (Number.isFinite(n) && n > 0 && n <= 4000) attrs.push(key + "=\"" + n + "\"");
            } else {
                attrs.push(key + "=\"" + escapeHtml(decodeEntities(value)) + "\"");
            }
        }
        // Every link in here leaves the site, so every link says so.
        if (name === "a") {
            if (!attrs.some(x => x.startsWith("href="))) continue;   // an anchor to nowhere is just text
            attrs.push("target=\"_blank\"", "rel=\"noopener noreferrer\"");
        }
        // And an image whose source did not survive safeUrl is not an image.
        // Left in, it renders as a broken-picture icon in the middle of the
        // article — worse than the nothing it actually is.
        if (name === "img" && !attrs.some(x => x.startsWith("src="))) continue;

        const tag = "<" + name + (attrs.length ? " " + attrs.join(" ") : "") + ">";
        out.push(tag);
        if (!VOID_TAGS.has(name)) open.push(name);
    }
    const tail = html.slice(i);
    if (!dropDepth && tail) out.push(text_(tail));
    while (open.length) out.push("</" + open.pop() + ">");

    return out.join("")
        /* Long runs of breaks cut to three FIRST (27 Oct 2026, the overnight
           scan): the end-of-paragraph pattern below was tried from every
           <br> of a long run and read to its end each time, so 320,000
           characters of them took six seconds. Three, and the space after
           the last kept, because every step below reads three exactly as it
           reads more — so the result is what it always was. */
        .replace(/<br>(?:\s*<br>){3,}/g, "<br><br><br>")
        /* A line break at the very start or end of a paragraph (26 Oct 2026):
           WordPress's block comments sat on lines of their own, and with
           them gone each paragraph opened and closed on a <br>, a blank line
           inside every one. */
        .replace(/<p>(?:\s*<br>)+/g, "<p>")
        .replace(/(?:<br>\s*)+<\/p>/g, "</p>")
        // And after a rule or a picture, which end their own line.
        .replace(/(<hr>|<img\b[^>]*>)(?:\s*<br>)+/g, "$1")
        // Empty paragraphs are how the source spaces itself out; they are
        // noise once this is set in our own type.
        .replace(/<p>\s*(?:<br>\s*)*<\/p>/g, "")
        .replace(/(?:<br>\s*){3,}/g, "<br><br>")
        .trim();
}

/* WHAT STILL LOOKS LIKE CODE in a cleaned body (26 Oct 2026): the import's
   own check on its work, so the next change on Habbo's side is caught by
   the admin who pressed Add Article, in the Warren, rather than by
   visitors reading a page of it. Read off the visible text only — the
   tags this file writes itself are not suspects. Each pattern is a kind of
   leftover seen or likely: markup that came through as text, a template
   placeholder the app was meant to fill ({{ … }}), a WordPress block name,
   a shortcode. A list of short descriptions; empty is clean. */
/* No run crosses the next opener (27 Oct 2026, the overnight scan): see
   NOT_ELEMENTS. "[^>]*" from every "<" of a text with no ">" took 24
   seconds over 320KB. */
const LEFTOVERS = [
    [/<\/?[a-zA-Z!?][^<>]*>/, "HTML tags shown as text"],
    [/\{\{[^{]*?\}\}/, "unfilled {{ }} placeholders"],
    [/\bwp:[a-z]/i, "WordPress block markers"],
    [/\[\/?(?:caption|gallery|embed|video|audio|playlist)\b[^[\]]*\]/i, "[shortcodes]"]
];
function leftovers(body) {
    const visible = decodeEntities(String(body || "").replace(/<[^<>]*>/g, " "));
    return LEFTOVERS.filter(([re]) => re.test(visible)).map(([, what]) => what);
}

/* What is inside the <div> that `opener` matches, up to ITS closing tag and
   no further.

   Counting the nesting rather than reading to the end of the <article>,
   because the article element holds more than the article: Habbo's own
   "Related news" and "Latest news" lists sit in a .news-footer after the
   body, and a capture that ran to the end swept both of them in — the piece
   ended with a menu of five other articles set in our own type. */
function innerHtmlOfDiv(html, opener) {
    const start = opener.exec(html);
    if (!start) return "";
    const from = start.index + start[0].length;
    const DIV = /<(\/?)div\b[^>]*>/gi;
    DIV.lastIndex = from;
    let depth = 1;
    let m;
    while ((m = DIV.exec(html)) !== null) {
        depth += m[1] ? -1 : 1;
        if (depth === 0) return html.slice(from, m.index);
    }
    // Unbalanced. Everything that is left is still the body's best guess.
    return html.slice(from);
}

function extract(html, base) {
    const article = firstMatch(html, /<article[^>]*>([\s\S]*?)<\/article>/i);
    if (!article) return null;

    /* And if that box is ever renamed (26 Oct 2026): the article element
       itself, less its header (the title, date and banner, read separately
       below) and from Habbo's "Related news" footer on. A body the admin
       can see and judge — the import's leftovers check says if it is off —
       rather than none at all and a refusal. */
    let bodyHtml = innerHtmlOfDiv(article, /<div[^>]+class="[^"]*\bnews-article\b[^"]*"[^>]*>/i);
    if (!bodyHtml.trim()) {
        const foot = /<div[^>]+class="[^"]*\bnews-footer\b/i.exec(article);
        bodyHtml = (foot ? article.slice(0, foot.index) : article)
            .replace(/<header\b[\s\S]*?<\/header>/gi, "")
            .replace(/<h1\b[\s\S]*?<\/h1>/gi, "");
    }

    /* The banner. Found by picking out the <img> whose attributes mention
       news-header__image and then reading its src, rather than matching the
       two in one pattern — the source writes them in either order, and a
       regex that assumes one is a regex that quietly returns nothing on the
       day it meets the other. */
    const heroTag = (article.match(/<img\b[^>]*>/gi) || [])
        .find(tag => /\bnews-header__image\b/.test(tag)) || "";
    const heroSrc = firstMatch(heroTag, /\ssrc="([^"]+)"/i);

    return {
        title: decodeEntities(plain(firstMatch(article, /<h1[^>]+class="[^"]*\bnews-header__title\b[^"]*"[^>]*>([\s\S]*?)<\/h1>/i))),
        // The file leaves both of these for the app (see THE PRERENDER IS GONE).
        date: articleDate(plain(firstMatch(article, /<time[^>]*>([\s\S]*?)<\/time>/i))),
        category: decodeEntities(plain(firstMatch(article, /<a[^>]+class="[^"]*\bnews-header__category__link\b[^"]*"[^>]*>([\s\S]*?)<\/a>/i)))
            || categoryName(firstMatch((article.match(/<a\b[^>]*>/gi) || [])
                .find(tag => /\bnews-header__category__link\b/.test(tag)) || "", /\stranslate="([A-Z0-9_]+)"/i)),
        summary: decodeEntities(plain(firstMatch(article, /<p[^>]+class="[^"]*\bnews-header__summary\b[^"]*"[^>]*>([\s\S]*?)<\/p>/i))),
        image: safeUrl(heroSrc, base),
        body: sanitiseHtml(bodyHtml, base)
    };
}

exports.handler = async (event) => {
    if (event.httpMethod !== "POST") return json(405, { error: "Method not allowed" });
    if (!isAuthorized(event)) return UNAUTHORIZED;
    /* canWrite throws when the account lookup cannot be made (lookUpRole
       in _auth.js): answered as a 503 to retry, not a stack trace and not
       the 401 that would sign the admin page out. */
    /* And ONLY that: anything else thrown here is a fault, not an outage,
       and gets the generic 500 below rather than a "try again" that would
       never come right. */
    let allowed;
    try {
        allowed = await canWrite(event);
    } catch (e) {
        if (isAuthUnavailable(e)) return AUTH_UNAVAILABLE;
        console.error("article: permission check failed", e);
        return json(500, { error: "Something went wrong with that request." });
    }
    // refuseWrite, not READ_ONLY: a deleted account's token is a 401.
    if (!allowed) {
        try {
            return await refuseWrite(event);
        } catch (e) {
            return AUTH_UNAVAILABLE;
        }
    }

    let body;
    try {
        body = JSON.parse(event.body || "{}");
    } catch (e) {
        return json(400, { error: "Invalid request body" });
    }
    // "null" parses too, and body.url then threw — an unhandled 500.
    if (!body || typeof body !== "object") return json(400, { error: "Invalid request body" });

    const url = String(body.url || "").trim();
    if (!ARTICLE_URL.test(url)) {
        return json(400, { error: "That is not a Habbo Origins article link. It should look like https://origins.habbo.com/community/article/1234/its-title" });
    }

    // The article's own file, not the page (see THE PRERENDER IS GONE).
    const fileUrl = articleFileUrl(url);
    if (!fileUrl) {
        return json(400, { error: "That link has no title on the end. Open the article on Habbo's site and copy the full address, like https://origins.habbo.com/community/article/1234/its-title" });
    }

    let html;
    /* The timer covers the whole read — every hop and the body — rather
       than only until the first headers arrived, which is where it used to
       be cleared: a server that answered promptly and then trickled the
       body could hold the function to the platform's limit. */
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    try {
        const res = await fetchArticle(fileUrl, controller.signal);
        /* A 404 for the file is a link whose title part has been mistyped
           or shortened — the id alone does not find it. */
        if (res.status === 404) return json(404, { error: "Habbo has no article at that address. Check the link is copied in full, title and all, from the article's own page." });
        if (!res.ok) return json(502, { error: "Habbo answered " + res.status + " for that article." });
        html = await readCapped(res);
    } catch (e) {
        return json(502, {
            error: e.userMessage
                ? e.userMessage
                : e.name === "AbortError"
                    ? "Habbo took too long to answer."
                    : "Couldn't reach Habbo to read that article."
        });
    } finally {
        clearTimeout(timer);
    }

    const parsed = extract(html, url);
    /* No <article> means the shell came back rather than the rendered page,
       which is what a changed prerender would look like. Worth saying
       plainly: it is the one failure here that needs a person rather than a
       retry. */
    if (!parsed || !parsed.title) {
        return json(502, { error: "That page came back without an article in it. Habbo may have changed how these pages are served." });
    }

    /* `warnings` (26 Oct 2026): what still looks like code once cleaned, or
       a body with no text, for the Warren to say before anything is saved.
       Never stored: cleanArticle keeps only the fields it lists. */
    const warnings = leftovers(parsed.body);
    if (!plain(parsed.body)) warnings.push("no article text");
    return json(200, Object.assign({}, parsed, { url, fetchedAt: new Date().toISOString(), warnings }));
};

/* Exported so both halves can be run over a saved page rather than over the
   network, which is how the sanitiser was checked against the things it is
   there to stop — script and style blocks, event handlers, javascript: and
   data: URLs, broken-out attribute quotes, mis-nested tags:

     node -e "const {sanitiseHtml} = require('./netlify/functions/article');
              console.log(sanitiseHtml('<p onclick=alert(1)>hi</p>', 'https://origins.habbo.com/'))"
*/
/* An article as it arrives in an event SAVE, made fit to store.

   The handler above sanitises what it fetches, but it only ever hands the
   result back to the admin page — the page then sends it on to events.js
   inside the event, and that is the copy that gets stored and later set as
   innerHTML in every visitor's modal. So the save path could be given any
   body at all by anybody holding a token, and the sanitiser was never in
   the way. Run again here, on the way in, it is the one that counts.

   Idempotent over its own output, so a body that went through extract()
   comes out the same. The url must be http(s) or it is dropped, as are the
   hero image and every link inside; the plain-text fields are coerced to
   short strings, since the page writes some of them into markup too.
   Anything that is not an object is not an article.

   The body is cut at ARTICLE_BODY_MAX first (27 Oct 2026). events.js runs
   this on public reads as well as saves, and nothing else bounded what a
   token-holder's save could store; the longest real article is a few tens
   of KB, so the cap only ever meets something that is not one. */
const ARTICLE_TEXT_MAX = 500;
const ARTICLE_BODY_MAX = 300 * 1024;
/* One article's link to this site put right (22 Dec 2026, the owner's, for
   this one only): Habbo published The Great Holiday Duck-Out's "Submit your
   entry here" going to a Google search for the address it shows. Here, so the
   stored copy needs no edit and reading the article in again keeps it. */
const LINK_FIXES = { 5592: ["https://www.google.com/search?q=https://mazerats.net/home%23submit-entry", "https://mazerats.net/home#submit-entry"] };
function fixLinks(body, url) {
    const m = ARTICLE_URL.exec(url || ""), fix = m && LINK_FIXES[m[1]];
    return fix ? body.split(`href="${fix[0]}"`).join(`href="${fix[1]}"`) : body;
}
function cleanArticle(article) {
    if (!article || typeof article !== "object" || Array.isArray(article)) return null;
    const str = (v) => (typeof v === "string" ? v : "").slice(0, ARTICLE_TEXT_MAX);
    const url = safeUrl(typeof article.url === "string" ? article.url : "");
    const base = url || "https://origins.habbo.com/";
    // Only the fields extract() and the handler produce: nothing else is
    // rendered, so nothing else has any business being stored.
    return {
        url,
        title: str(article.title),
        date: articleDate(str(article.date)),
        category: str(article.category),
        summary: str(article.summary),
        image: safeUrl(typeof article.image === "string" ? article.image : "", base),
        body: fixLinks(sanitiseHtml(typeof article.body === "string" ? article.body.slice(0, ARTICLE_BODY_MAX) : "", base), url),
        fetchedAt: str(article.fetchedAt)
    };
}

module.exports.extract = extract;
module.exports.sanitiseHtml = sanitiseHtml;
module.exports.safeUrl = safeUrl;
module.exports.cleanArticle = cleanArticle;
module.exports.leftovers = leftovers;

/* Failures reported to /warren's Errors tab (28 Sept 2026): see
   withErrorReporting in _errors.js. Last, so it wraps the handler as finally
   defined above; what the handler answers is unchanged. */
exports.handler = require("./_errors").withErrorReporting("article", exports.handler);
