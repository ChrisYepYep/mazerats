/* /ecshop's furni list, as the page reads it (17 Dec 2026). See _ecshop.js
   for where it comes from.

   GET: the stored copy, without the firstSeen bookkeeping. When there is no
   copy yet, or the daily refresh (ecshop-refresh.js, 18:00 UTC) has missed
   and the copy is over 26 hours old, this builds one first; a failed build
   with a copy in hand serves the copy. The page asks again every few
   minutes and on coming back to the tab, so a new copy reaches an open page
   without a reload; ?v= is the page's last checkedAt, answered 204 when
   nothing has changed, so those asks cost almost nothing. */

const { load, refresh } = require("./_ecshop.js");
const { SECURITY_HEADERS } = require("./_headers");

const STALE_MS = 26 * 60 * 60 * 1000;
let building = null;   // one build at a time per container

function publicCopy(s) {
    const { firstSeen, ...rest } = s;
    return rest;
}

exports.handler = async (event) => {
    if (event.httpMethod !== "GET") {
        return { statusCode: 405, headers: { ...SECURITY_HEADERS, Allow: "GET" }, body: "" };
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
