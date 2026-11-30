/* netlify/functions/_not-tracked.js against a fake database: the owner's
   network, once he signs in, and his ChrisYepYep players are left out; nobody
   else is.

     node tools/test-not-tracked.js
*/
process.env.SESSION_SECRET = process.env.SESSION_SECRET || "test-secret";
const NT = require("../netlify/functions/_not-tracked");

const store = { not_tracked: [], players: [
    { id: "111", nick: "ChrisYepYep" },
    { id: "222", nick: "someone", habbo: { name: "chris yepyep" } },
    { id: "333", nick: "Rat", name: "Another Rat" }
] };
const matches = (doc, q) => Object.entries(q).every(([k, v]) => {
    if (k === "$or") return v.some(sub => matches(doc, sub));
    const val = k.split(".").reduce((o, p) => (o == null ? o : o[p]), doc);
    if (v instanceof RegExp) return typeof val === "string" && v.test(val);
    return val === v;
});
const db = {
    collection: name => ({
        createIndex: async () => {},
        find: (q = {}) => ({ limit: () => ({ toArray: async () => (store[name] || []).filter(d => matches(d, q)) }) }),
        updateOne: async (f, u) => {
            const rows = store[name] || (store[name] = []);
            const row = rows.find(d => d._id === f._id);
            if (row) Object.assign(row, u.$set); else rows.push({ _id: f._id, ...u.$set });
        }
    })
};
const req = ip => ({ headers: { "x-nf-client-connection-ip": ip } });

let failures = 0;
const check = (label, got, want) => {
    const ok = got === want;
    if (!ok) failures++;
    console.log(`${ok ? "  ok  " : " FAIL "} ${label}${ok ? "" : `  (got ${got}, want ${want})`}`);
};

(async () => {
    check("a stranger is tracked", await NT.isNotTracked(db, req("8.8.8.8")), false);
    check("a ChrisYepYep player is not (by nickname)", await NT.isNotTracked(db, req("8.8.8.8"), "111"), true);
    check("nor one whose Habbo name is his", await NT.isNotTracked(db, null, "222"), true);
    check("another player is", await NT.isNotTracked(db, null, "333"), false);
    await NT.rememberOwnerNetwork(db, req("81.2.3.4"));
    check("the network is stored as a hash, not the address", JSON.stringify(store.not_tracked).includes("81.2.3.4"), false);
    NT._reset();
    check("his network, once he has signed in there, is not tracked", await NT.isNotTracked(db, req("81.2.3.4")), true);
    check("an IPv6 address in his /64 neither", (await NT.rememberOwnerNetwork(db, req("2a00:1:2:3::5")), NT._reset(), await NT.isNotTracked(db, req("2a00:1:2:3:abcd::9"))), true);
    check("a neighbouring network is", await NT.isNotTracked(db, req("81.2.3.5")), false);
    await NT.rememberId(db, "visitor:abc");
    NT._reset();
    check("a Visitor id seen on his network is left out of the figures", (await NT.notTrackedIds(db)).has("visitor:abc"), true);
    check("...and his players with it", (await NT.notTrackedIds(db)).has("111"), true);
    check("...and nobody else", (await NT.notTrackedIds(db)).has("333"), false);
    console.log(failures ? `\n${failures} FAILED\n` : "\nall passed\n");
    process.exit(failures ? 1 : 0);
})();
