/* Reviewing a Missing Pieces lead (netlify/functions/dead-end-leads.js, PATCH)
   when somebody else has just dealt with it. No database and no network: the
   handler is run against an in-memory collection.

     node tools/test-dead-end-review.js
*/
const path = require("path");
const Module = require("module");
process.env.SESSION_SECRET = "test";

const FN = path.join(__dirname, "..", "netlify", "functions");
const copy = v => JSON.parse(JSON.stringify(v));
let LEAD = null, deleted = 0, onWrite = null;
const hit = q => LEAD && Object.entries(q).every(([k, v]) => v && typeof v === "object" ? ("$ne" in v ? LEAD[k] !== v.$ne : true) : LEAD[k] === v);
const put = u => Object.entries(u.$set || {}).forEach(([k, v]) => { if (!k.includes("$[]")) LEAD[k] = v; });
const leads = {
    createIndex: async () => {},
    findOne: async q => hit(q) ? copy(LEAD) : null,
    updateOne: async (q, u) => { if (onWrite) { const f = onWrite; onWrite = null; f(); } const ok = hit(q); if (ok) put(u); return { matchedCount: ok ? 1 : 0, modifiedCount: ok ? 1 : 0 }; },
    findOneAndUpdate: async (q, u) => { if (!hit(q)) return null; const was = copy(LEAD); put(u); return was; }
};
const other = { createIndex: async () => {}, findOne: async () => ({ id: "m1" }), updateOne: async () => ({}), updateMany: async () => ({}), deleteOne: async () => ({}), deleteMany: async () => ({}) };
const real = Module._load;
Module._load = function (request, parent, ...rest) {
    if (parent && path.dirname(parent.filename) === FN) {
        if (request === "./_db") return { ensureIndex: async () => {}, ensureUniqueIndex: async () => {}, getDb: async () => ({ collection: n => n === "dead_end_leads" ? leads : other }) };
        if (request === "./_errors") return { withErrorReporting: (n, f) => f };
        if (request === "./_images") return new Proxy({}, { get: () => async () => { deleted++; return true; } });
        if (request === "./_auth") return { ...real.call(this, request, parent, ...rest), isAuthorized: () => true, hasAccount: async () => true, canWrite: async () => true, usernameFromToken: () => "Tess" };
    }
    return real.call(this, request, parent, ...rest);
};
const { handler } = require(path.join(FN, "dead-end-leads.js"));

let failures = 0;
const check = (what, got, want) => {
    const ok = JSON.stringify(got) === JSON.stringify(want);
    if (!ok) failures++;
    console.log(`${ok ? "ok  " : "FAIL"} ${what}${ok ? "" : ` — got ${JSON.stringify(got)}, wanted ${JSON.stringify(want)}`}`);
};
const lead = (status, more) => { deleted = 0; LEAD = { id: "l1", type: "maze", recordId: "m1", status, reviewNote: "from before", images: [{ key: "q/1.png" }], items: [], ...more }; };
const review = async body => { const r = await handler({ httpMethod: "PATCH", headers: {}, queryStringParameters: {}, body: JSON.stringify({ id: "l1", ...body }) }); return { status: r.statusCode, body: JSON.parse(r.body) }; };

(async () => {
    lead("accepted", { credited: "Sam" });
    let r = await review({ status: "rejected", seen: "new", note: "" });
    check("rejecting a lead accepted meanwhile is a 409", [r.status, r.body.moved, r.body.status], [409, true, "accepted"]);
    check("and nothing is deleted or changed", [deleted, LEAD.status, LEAD.images.length, LEAD.reviewNote], [0, "accepted", 1, "from before"]);

    lead("new");
    onWrite = () => { LEAD.status = "accepted"; };
    r = await review({ status: "rejected", seen: "new", note: "" });
    check("accepted between the read and the write: the same", [r.status, deleted, LEAD.status, LEAD.images.length], [409, 0, "accepted", 1]);

    lead("new");
    r = await review({ status: "rejected", seen: "new", note: "spam" });
    check("an ordinary reject goes through", [r.status, LEAD.status, LEAD.images, LEAD.reviewNote, deleted > 0], [200, "rejected", [], "spam", true]);
    r = await review({ status: "new", seen: "rejected" });
    check("Reopen keeps the note", [r.status, LEAD.status, LEAD.reviewNote], [200, "new", "spam"]);
    r = await review({ status: "accepted", seen: "new", note: "" });
    check("a note sent empty clears it", [r.status, LEAD.status, LEAD.reviewNote], [200, "accepted", ""]);
    r = await review({ status: "accepted", seen: "new", note: "" });
    check("accepting again still finishes a half-done accept", [r.status, r.body.alreadyAccepted], [200, true]);

    lead("accepted");
    r = await review({ status: "rejected" });
    check("a page that sends no \`seen\` works as before", [r.status, LEAD.status], [200, "rejected"]);

    console.log(failures ? `\n${failures} FAILED\n` : "\nall passed\n");
    process.exit(failures ? 1 : 0);
})();
