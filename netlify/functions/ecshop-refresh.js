/* ecshop-refresh: /ecshop's furni list re-read from Habbo Origins every hour
   (17 Dec 2026, the owner's; it was daily at 18:00 UTC). See _ecshop.js.

   A SCHEDULED function (netlify.toml), never called over HTTP: Netlify runs
   scheduled functions on the published site only. If a run is missed,
   ecshop-data.js rebuilds the list itself once the copy is two hours old. */

const { refresh } = require("./_ecshop.js");

exports.handler = async () => {
    try {
        const s = await refresh({ timeoutMs: 20000, catalogue: "due" });
        const last = s.changes[0] && s.changes[0].at === s.checkedAt ? s.changes[0] : null;
        console.log("ecshop-refresh:", s.items.length, "furni;", JSON.stringify(s.sources),
            last ? `added ${last.added.length}, removed ${last.removed.length}, renamed ${last.renamed.length}, released ${last.released.length}` : "no changes");
        return { statusCode: 200, body: "" };
    } catch (e) {
        console.error("ecshop-refresh failed -", e.message);
        return { statusCode: 500, body: "" };
    }
};
