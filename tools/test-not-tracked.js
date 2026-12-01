/* netlify/functions/_not-tracked.js against a fake database: the owner's
   IPv6 network and his accounts (learned from his Warren sign-ins) are left
   out; nobody else is, not a shared IPv4 address, not somebody who merely
   calls themselves ChrisYepYep.

     node tools/test-not-tracked.js
*/
process.env.SESSION_SECRET = process.env.SESSION_SECRET || "test-secret";
const jwt = require("jsonwebtoken");
const P = require("../netlify/functions/_player");
const NT = require("../netlify/functions/_not-tracked");

const store = { not_tracked: [], players: [
    { id: "111", nick: "ChrisYepYep" },
    { id: "999", nick: "ChrisYepYep", name: "ChrisYepYep" }     // an imitator
] };
const db = {
    collection: name => ({
        createIndex: async () => {},
        find: () => ({ limit: () => ({ toArray: async () => (store[name] || []).map(d => ({ ...d })) }) }),
        updateOne: async (f, u) => {
            const rows = store[name] || (store[name] = []);
            const row = rows.find(d => d._id === f._id);
            if (row) Object.assign(row, u.$set); else rows.push({ _id: f._id, ...u.$set });
        }
    })
};
// A request from an address, optionally carrying a signed-in player's cookie.
const cookieFor = id => P.COOKIE + "=" + jwt.sign({ sub: id, name: "x" }, process.env.SESSION_SECRET, { expiresIn: 3600, audience: P.AUDIENCE });
const req = (ip, playerId) => ({ headers: { "x-nf-client-connection-ip": ip, ...(playerId ? { cookie: cookieFor(playerId) } : {}) } });

let failures = 0;
const check = (label, got, want) => {
    const ok = got === want;
    if (!ok) failures++;
    console.log(`${ok ? "  ok  " : " FAIL "} ${label}${ok ? "" : `  (got ${got}, want ${want})`}`);
};

(async () => {
    check("a stranger is tracked", await NT.isNotTracked(db, req("8.8.8.8")), false);
    check("somebody named ChrisYepYep is tracked (names prove nothing)", await NT.isNotTracked(db, req("8.8.8.8", "999"), "999"), false);

    // His Warren sign-in from an IPv4 address, signed in as player 111 in the same browser.
    await NT.rememberOwnerNetwork(db, req("81.2.3.4", "111"));
    NT._reset();
    check("his account, learned from the Warren sign-in, is not tracked anywhere", await NT.isNotTracked(db, req("5.6.7.8", "111")), true);
    check("his IPv4 address is never remembered (it may be shared)", await NT.isNotTracked(db, req("81.2.3.4")), false);
    check("nothing stored names an address", JSON.stringify(store.not_tracked).includes("81.2.3.4"), false);

    // His Warren sign-in from IPv6.
    await NT.rememberOwnerNetwork(db, req("2a00:1:2:3::5"), { network: true });
    NT._reset();
    check("his IPv6 /64 is not tracked", await NT.isNotTracked(db, req("2a00:1:2:3:abcd::9")), true);
    check("a neighbouring /64 is", await NT.isNotTracked(db, req("2a00:1:2:4::9")), false);
    // Somebody else at his home, signed in as themselves: left out while there, but not remembered as his.
    check("anyone on his network is left out while there", await NT.isNotTracked(db, req("2a00:1:2:3::77", "222")), true);
    await new Promise(r => setTimeout(r, 20));
    NT._reset();
    check("but is not remembered as his, so counts elsewhere", (await NT.notTrackedIds(db)).has("222"), false);
    check("a session check learns no network", (await NT.rememberOwnerNetwork(db, req("2a00:9:9:9::1"), { network: false }), NT._reset(), await NT.isNotTracked(db, req("2a00:9:9:9::2"))), false);
    check("the imitator is not", (await NT.notTrackedIds(db)).has("999"), false);
    await NT.rememberId(db, "visitor:abc");
    NT._reset();
    check("a Visitor id remembered is left out of the figures", (await NT.notTrackedIds(db)).has("visitor:abc"), true);
    console.log(failures ? `\n${failures} FAILED\n` : "\nall passed\n");
    process.exit(failures ? 1 : 0);
})();
