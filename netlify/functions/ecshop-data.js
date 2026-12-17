/* /ecshop's furni list, as the page reads it (17 Dec 2026). See _ecshop.js
   for where it comes from.

   GET: the stored copy, without the firstSeen bookkeeping. When there is no
   copy yet, or the hourly refresh (ecshop-refresh.js) has missed and the
   copy is over two hours old, this builds one first; a failed build
   with a copy in hand serves the copy. The page asks again every few
   minutes and on coming back to the tab, so a new copy reaches an open page
   without a reload; ?v= is the page's last checkedAt, answered 204 when
   nothing has changed, so those asks cost almost nothing. */

const { load, refresh } = require("./_ecshop.js");
const { SECURITY_HEADERS } = require("./_headers");
const { roleOf, canWrite } = require("./_auth");

/* PULL DATA (17 Dec 2026, the owner's): a signed-in Warren owner or admin can
   have the list re-read from Habbo Origins now rather than at the next hour,
   from the button in /ecshop's New furni added box. POST, with the Warren's
   x-admin-token:
     { action: "can" }   -> { canPull }   whether to light the button
     { action: "pull" }  -> { added: [class…], removed, renamed, released, data }
   A pull reads everything fresh, furnidata included, and is logged like any
   other admin write (canWrite). Anyone else gets 401 for a pull. */
const PULLERS = ["owner", "admin"];
const json = (status, body) => ({
    statusCode: status,
    headers: { ...SECURITY_HEADERS, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" },
    body: JSON.stringify(body)
});

async function handlePost(event) {
    let body;
    try { body = JSON.parse(event.body || "{}"); } catch (e) { return json(400, { error: "Invalid request body" }); }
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
        building = building || refresh({ timeoutMs: 9000, fresh: true }).finally(() => { building = null; });
        next = await building;
    } catch (e) {
        console.warn("ecshop-data: pull failed -", e.message);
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

function publicCopy(s) {
    const { firstSeen, ...rest } = s;
    return rest;
}

exports.handler = async (event) => {
    if (event.httpMethod === "POST") return handlePost(event);
    if (event.httpMethod !== "GET") {
        return { statusCode: 405, headers: { ...SECURITY_HEADERS, Allow: "GET, POST" }, body: "" };
    }
    let state = await load();
    if (!state || Date.now() - state.checkedAt > STALE_MS) {
        try {
            building = building || refresh({ timeoutMs: 7000 }).finally(() => { building = null; });
            state = await building;
        } catch (e) {
            console.warn("ecshop-data: build failed -", e.message);
            if (!state) {
                return {
                    statusCode: 503,
                    headers: { ...SECURITY_HEADERS, "Content-Type": "application/json", "Cache-Control": "no-store" },
                    body: JSON.stringify({ error: "Couldn't read Habbo Origins' furni list just now. Try again in a minute." })
                };
            }
        }
    }
    const v = (event.queryStringParameters || {}).v;
    const headers = {
        ...SECURITY_HEADERS,
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "public, max-age=0, must-revalidate",
        "Netlify-CDN-Cache-Control": "public, s-maxage=300, stale-while-revalidate=3600",
        "X-Robots-Tag": "noindex"
    };
    if (v && String(state.checkedAt) === v) return { statusCode: 204, headers, body: "" };
    return { statusCode: 200, headers, body: JSON.stringify(publicCopy(state)) };
};

exports.handler = require("./_errors").withErrorReporting("ecshop-data", exports.handler);
