/* /ecshop's furni list, as the page reads it (17 Dec 2026). See _ecshop.js
   for where it comes from.

   GET: the stored copy, without the firstSeen bookkeeping. When there is no
   copy yet, or the hourly refresh (ecshop-refresh.js) has missed and the
   copy is over two hours old, this builds one first; a failed build
   with a copy in hand serves the copy. The page asks again every few
   minutes and on coming back to the tab, so a new copy reaches an open page
   without a reload; ?v= is the page's last checkedAt, answered 204 when
   nothing has changed, so those asks cost almost nothing. A ?v= answer is
   never kept (18 Dec 2026, the bug scan): the page asks once straight after
   its first draw, as the plain address can be an hour behind at the edge. */

const { loadOrWarm, refresh } = require("./_ecshop.js");
const { SECURITY_HEADERS } = require("./_headers");
const { roleOf, canWrite } = require("./_auth");

/* PULL DATA (17 Dec 2026, the owner's): a signed-in Warren owner or admin can
   have the list re-read from Habbo Origins now rather than at the next hour,
   from the button in /ecshop's New furni added box. POST, with the Warren's
   x-admin-token:
     { action: "can" }   -> { canPull }   whether to light the button
     { action: "pull" }  -> { added: [class…], removed, renamed, released, data }
   A pull reads everything fresh, furnidata and the FurniIndex catalogue
   included, and is logged like any other admin write (canWrite). The reads
   run side by side with 8s at most, inside a function's ten seconds. Anyone else gets 401 for a pull. */
const PULLERS = ["owner", "admin"];
const json = (status, body) => ({
    statusCode: status,
    headers: { ...SECURITY_HEADERS, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" },
    body: JSON.stringify(body)
});

async function handlePost(event) {
    let body;
    try { body = JSON.parse(event.body || "{}"); } catch (e) { return json(400, { error: "Invalid request body" }); }
    if (!body || typeof body !== "object") return json(400, { error: "Invalid request body" });   // "null" parses
    if (body.action === "can") {
        const role = await roleOf(event).catch(() => null);
        return json(200, { canPull: PULLERS.includes(role) });
    }
    if (body.action !== "pull") return json(400, { error: "Unknown action" });
    const role = await roleOf(event).catch(() => null);
    if (!PULLERS.includes(role) || !(await canWrite(event, "site"))) {
        return json(401, { error: "Only a signed-in Warren admin can pull data." });
    }
    let next;
    try {
        building = building || refresh({ timeoutMs: 8000, fresh: true, catalogue: "now" }).finally(() => { building = null; });
        next = await building;
    } catch (e) {
        console.warn("ecshop-data: pull failed -", e.message);
        if (e.shrunk) {
            return json(502, { error: `Habbo Origins sent a much shorter list than usual (${e.shrunk.n} furni, not ${e.shrunk.had}), so it wasn't used. If it stays that size for a day, it will be.` });
        }
        return json(502, { error: "Couldn't reach Habbo Origins just now. Try again in a minute." });
    }
    const last = next.changes[0] && next.changes[0].at === next.checkedAt ? next.changes[0] : null;
    return json(200, {
        added: last ? last.added : [], removed: last ? last.removed : [],
        renamed: last ? last.renamed : [], released: last ? last.released : [],
        data: publicCopy(next)
    });
}

const STALE_MS = 2 * 60 * 60 * 1000;
let building = null;   // one build at a time per container
/* When a visitor's build last failed: for a few minutes after it the stored
   copy is served at once, not after another 7s wait on Origins (20 Dec 2026, the bug scan). */
let failedAt = 0;
const RETRY_MS = 3 * 60 * 1000;

/* ?views=<classname>: the pictures FurniIndex has of one furni, for the
   picture viewer, when the list carries none (furni FurniIndex draws but has
   no page for: about 2,000). The page can't ask FurniIndex itself, the
   site's connect-src doesn't name it. Only classnames on the list are looked
   up, so this is no open proxy; answers are cached a day at the CDN. */
const FI_FURNIDATA = "https://api.furniindex.com/furnidata/";
async function handleViews(cls) {
    const headers = { ...SECURITY_HEADERS, "Content-Type": "application/json; charset=utf-8", "X-Robots-Tag": "noindex" };
    let state;
    try { state = await loadOrWarm(); } catch (e) {
        console.warn("ecshop-data: the stored list couldn't be read -", e.message);
        return { statusCode: 503, headers: { ...headers, "Cache-Control": "no-store" }, body: JSON.stringify({ error: "Couldn't read the furni list just now." }) };
    }
    const known = state && state.items && state.items.some(i => i.c === cls);
    if (!known) return { statusCode: 404, headers: { ...headers, "Cache-Control": "no-store" }, body: JSON.stringify({ error: "Not on the list." }) };
    let v = null;
    try {
        const ctrl = new AbortController();
        const t = setTimeout(() => ctrl.abort(), 6000);
        const res = await fetch(FI_FURNIDATA + encodeURIComponent(cls).replace(/%2A/g, "*"), {
            headers: { "User-Agent": "Mozilla/5.0 (compatible; MazeRats/1.0; +https://mazerats.net)" }, signal: ctrl.signal
        }).finally(() => clearTimeout(t));
        if (res.ok) {
            const vis = (await res.json()).visualizations || {};
            const grid = g => {
                if (!g || !g.available) return null;
                const out = {};
                for (const [s, st] of Object.entries(g.states || {})) {
                    const rots = ((st && st.rotations) || g.rotations || []).map(Number).filter(Number.isFinite);
                    if (rots.length) out[s] = rots;
                }
                return Object.keys(out).length ? out : null;
            };
            const L = grid(vis.large), S = grid(vis.small);
            if (L || (vis.icon && vis.icon.available)) {
                v = {};
                if (L) v.L = L;
                if (!S) v.S = null; else if (JSON.stringify(S) !== JSON.stringify(L)) v.S = S;
                if (vis.icon && vis.icon.available) v.i = 1;
            }
        } else if (res.status !== 404) {
            throw new Error("FurniIndex answered " + res.status);
        }
    } catch (e) {
        return { statusCode: 502, headers: { ...headers, "Cache-Control": "no-store" }, body: JSON.stringify({ error: "FurniIndex didn't answer." }) };
    }
    return {
        statusCode: 200,
        headers: { ...headers, "Cache-Control": "public, max-age=3600", "Netlify-CDN-Cache-Control": "public, s-maxage=86400" },
        body: JSON.stringify({ v })
    };
}

function publicCopy(s) {
    const { firstSeen, originsNamed, autoCodes, ...rest } = s;
    return rest;
}

exports.handler = async (event) => {
    if (event.httpMethod === "POST") return handlePost(event);
    if (event.httpMethod !== "GET") {
        return { statusCode: 405, headers: { ...SECURITY_HEADERS, Allow: "GET, POST" }, body: "" };
    }
    const q = event.queryStringParameters || {};
    if (q.views) return handleViews(q.views);
    const unavailable = () => ({
        statusCode: 503,
        headers: { ...SECURITY_HEADERS, "Content-Type": "application/json", "Cache-Control": "no-store" },
        body: JSON.stringify({ error: "Couldn't read Habbo Origins' furni list just now. Try again in a minute." })
    });
    let state;
    try { state = await loadOrWarm(); } catch (e) {
        // A failed read isn't "no copy yet": building one here would save over the good one.
        console.warn("ecshop-data: the stored list couldn't be read -", e.message);
        return unavailable();
    }
    // A copy from before the product codes (21 Dec 2026) is as good as stale.
    const old = state && (Date.now() - state.checkedAt > STALE_MS || !(state.sources && state.sources.products));
    if (!state || (old && Date.now() - failedAt > RETRY_MS)) {
        try {
            building = building || refresh({ timeoutMs: 7000 }).finally(() => { building = null; });
            state = await building;
            if (!state.sources.products) failedAt = Date.now();   // no codes: don't ask again on every visit
        } catch (e) {
            failedAt = Date.now();
            console.warn("ecshop-data: build failed -", e.message);
            if (!state) return unavailable();
        }
    }
    const v = q.v;
    const headers = {
        ...SECURITY_HEADERS,
        "Content-Type": "application/json; charset=utf-8",
        ...(v ? { "Cache-Control": "no-store", "Netlify-CDN-Cache-Control": "no-store" } : {
            "Cache-Control": "public, max-age=0, must-revalidate",
            "Netlify-CDN-Cache-Control": "public, s-maxage=300, stale-while-revalidate=3600"
        }),
        "X-Robots-Tag": "noindex"
    };
    if (v && String(state.checkedAt) === v) return { statusCode: 204, headers, body: "" };
    return { statusCode: 200, headers, body: JSON.stringify(publicCopy(state)) };
};

exports.handler = require("./_errors").withErrorReporting("ecshop-data", exports.handler);
