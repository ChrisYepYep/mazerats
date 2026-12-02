/* netlify/functions/_not-tracked.js: the owner's Discord-linked account
   (ChrisYepYep, by its id) is left out, and nobody else is: not anybody on
   his network, not somebody who merely calls themselves ChrisYepYep.

     node tools/test-not-tracked.js
*/
process.env.SESSION_SECRET = process.env.SESSION_SECRET || "test-secret";
const jwt = require("jsonwebtoken");
const P = require("../netlify/functions/_player");
const NT = require("../netlify/functions/_not-tracked");

const HIM = [...NT.OWNER_PLAYER_IDS][0];
// A request from an address, optionally carrying a signed-in player's cookie.
const cookieFor = id => P.COOKIE + "=" + jwt.sign({ sub: id, name: "ChrisYepYep" }, process.env.SESSION_SECRET, { expiresIn: 3600, audience: P.AUDIENCE });
const req = (ip, playerId) => ({ headers: { "x-nf-client-connection-ip": ip, ...(playerId ? { cookie: cookieFor(playerId) } : {}) } });

let failures = 0;
const check = (label, got, want) => {
    const ok = got === want;
    if (!ok) failures++;
    console.log(`${ok ? "  ok  " : " FAIL "} ${label}${ok ? "" : `  (got ${got}, want ${want})`}`);
};

(async () => {
    check("his account is ChrisYepYep's Discord id", HIM, "782534308081696769");
    check("a stranger is tracked", await NT.isNotTracked(null, req("8.8.8.8")), false);
    check("signed in as him, anywhere, is not tracked", await NT.isNotTracked(null, req("5.6.7.8", HIM)), true);
    check("his id given directly is not tracked", await NT.isNotTracked(null, null, HIM), true);
    check("somebody named ChrisYepYep is tracked (names prove nothing)", await NT.isNotTracked(null, req("8.8.8.8", "999"), "999"), false);
    check("somebody else on the same network as him is tracked", await NT.isNotTracked(null, req("5.6.7.8", "222")), false);
    check("a guest on the same network is tracked", await NT.isNotTracked(null, req("5.6.7.8")), false);
    const ids = await NT.notTrackedIds(null);
    check("the Warren's figures leave out his id", ids.has(HIM), true);
    check("and only his", ids.size, 1);
    console.log(failures ? `\n${failures} FAILED\n` : "\nall passed\n");
    process.exit(failures ? 1 : 0);
})();
