/* Pets on a profile (11 Dec 2026): netlify/functions/_pets.js, and a save of
   them through player-data.js and out again through profiles.js, against a
   make-believe database. Nothing real is read or written.

     node tools/test-profile-pets.js
*/
process.env.SESSION_SECRET = "test-secret";
const path = require("path");
const jwt = require("jsonwebtoken");

let failures = 0;
const check = (label, ok, got) => {
    if (!ok) failures++;
    console.log(`${ok ? "  ok  " : " FAIL "} ${label}${ok ? "" : "  (got " + JSON.stringify(got) + ")"}`);
};

// ---- the database that isn't there ----
const rows = { player_state: [], players: [{ id: "42", joinedAt: "2026-10-02T00:00:00Z", nick: "Tester", nickKey: "tester" },
    { id: "43", joinedAt: "2026-10-02T00:00:00Z", nick: "Friend", nickKey: "friend", profileIntroAt: "2026-10-05T00:00:00Z" }, { id: "45", joinedAt: "2026-10-02T00:00:00Z", nick: "New", nickKey: "new", profileIntroAt: "2026-10-05T00:00:00Z" }] };
const at = (row, k) => k.split(".").reduce((o, b) => (o ? o[b] : undefined), row);
const hit = (row, q) => Object.entries(q || {}).every(([k, v]) => Array.isArray(v) ? JSON.stringify(at(row, k)) === JSON.stringify(v) : v && typeof v === "object" ? true : String(row[k]) === String(v));
let playersDown = false, scans = 0, beforeWrite = null;
const chain = list => ({ sort() { return this; }, limit() { return this; }, project() { return this; }, skip() { return this; }, toArray: async () => list, async *[Symbol.asyncIterator]() { yield* list; } });
const collection = name => new Proxy({
    find: (q, o) => {
        if (name !== "players") return chain([]);
        // The ids alone are what profiles.js reads to know a link by; 45 joined since.
        if (Object.keys((o && o.projection) || {}).join() !== "_id,id") return chain(rows.players);
        scans++;
        return playersDown ? { toArray: async () => { throw new Error("down"); } } : chain(rows.players.filter(p => p.id !== "45"));
    },
    aggregate: () => chain([]),
    findOne: async q => (rows[name] || []).find(r => hit(r, q)) || null,
    countDocuments: async () => 0,
    updateOne: async (q, u, o) => {
        if (name !== "player_state") return {};
        if (beforeWrite) { beforeWrite(); beforeWrite = null; }
        let row = rows.player_state.find(r => hit(r, q));
        if (!row && !(o && o.upsert)) return { matchedCount: 0 };
        if (!row) rows.player_state.push(row = {});
        for (const [k, v] of Object.entries(u.$set || {})) {
            const bits = k.split(".");
            let at = row;
            while (bits.length > 1) at = at[bits[0]] || (at[bits[0]] = {}), bits.shift();
            at[bits[0]] = v;
        }
        return {};
    }
}, { get: (t, k) => t[k] || (k === "then" ? undefined : async () => ({})) });
const db = { collection };
const dbPath = path.resolve(__dirname, "../netlify/functions/_db.js");
const real = require(dbPath);
require.cache[dbPath].exports = { ...real, getDb: async () => db, ensureUniqueIndex: async () => {} };

const PETS = require("../netlify/functions/_pets");
const P = require("../netlify/functions/_player");
const cookie = P.COOKIE + "=" + jwt.sign({ sub: "42", name: "Tester" }, process.env.SESSION_SECRET, { expiresIn: 3600, audience: P.AUDIENCE });
const req = (method, body, q) => ({
    httpMethod: method, body: body ? JSON.stringify(body) : undefined, queryStringParameters: q || {},
    headers: { cookie, host: "localhost:8888", origin: "http://localhost:8888", "sec-fetch-site": "same-origin" }
});
const rex = { pet: "dog", breed: 3, colour: "ff7b3a", name: "Rex" };

(async () => {
    // ---- the page and the server offer the same things ----
    global.window = {};
    require("../js/habbopets-data.js");
    require("../js/habbopets-art.js");
    const art = window.HabboPetArt;
    for (const id in PETS.KINDS) {
        check(`${id}: as many breeds here as on the page`, art.DATA.breeds[id].length === PETS.KINDS[id].breeds, art.DATA.breeds[id].length);
        const there = art.PETS[id].colours.map(c => c.hex).sort().join(), here = [...PETS.KINDS[id].colours].sort().join();
        check(`${id}: the same colours`, there === here, there);
    }

    // ---- what is taken and what isn't ----
    const one = p => PETS.cleanPets([{ ...rex, ...p }]);
    check("a pet is taken", JSON.stringify(one({})) === JSON.stringify({ pets: [rex] }), one({}));
    check("spaces are tidied", one({ name: "  Sir   Rex " }).pets[0].name === "Sir Rex");
    check("15 characters are taken", !!one({ name: "Fifteen letters" }).pets);
    check("16 are not", /15/.test(one({ name: "Sixteen letters!" }).error));
    check("no name is not", !!one({ name: "   " }).error);
    check("only dots is not", !!one({ name: "..." }).error);
    check("markup is not", !!one({ name: "<b>Rex</b>" }).error);
    check("a swear is not", /allow/.test(one({ name: "Shitface" }).error || ""));
    check("a spaced out swear is not", /allow/.test(one({ name: "f u c k" }).error || ""));
    check("Admin is a fair name for a cat", !!one({ name: "Admin" }).pets, one({ name: "Admin" }));
    check("a croc in a dog's colour is not taken", !!one({ pet: "croc" }).error);
    check("a 13th croc breed is not taken", !!one({ pet: "croc", colour: "86bc40", breed: 12 }).error);
    check("an unknown animal is not taken", !!one({ pet: "constructor" }).error);
    check("a fourth pet is not taken", !!PETS.cleanPets([rex, rex, rex, rex]).error);
    check("something extra on a pet is dropped", !("evil" in one({ evil: 1 }).pets[0]));

    // ---- through the two functions ----
    const data = require("../netlify/functions/player-data").handler, profiles = require("../netlify/functions/profiles").handler;
    let r = await data(req("PUT", { profile: { pets: [rex, { ...rex, name: "Bob", pet: "cat" }] } }));
    check("a save answers with the pets", r.statusCode === 200 && JSON.parse(r.body).profile.pets.length === 2, [r.statusCode, r.body]);
    r = await data(req("PUT", { profile: { badge: "early-rat" } }));
    check("saving the badge leaves the pets be", JSON.parse(r.body).profile.pets.length === 2, r.body);
    r = await data(req("PUT", { profile: { pets: [{ ...rex, name: "Shitface" }] } }));
    check("a refused name is said in words", r.statusCode === 400 && /allow/.test(JSON.parse(r.body).error), r.body);
    r = await profiles(req("GET", null, { me: "1" }));
    check("the profile carries them", r.statusCode === 200 && JSON.parse(r.body).pets.map(p => p.name).join() === "Rex,Bob", [r.statusCode, r.body]);
    rows.player_state[0].profile.pets.push({ ...rex, name: "Shitface" });
    r = await profiles(req("GET", null, { me: "1" }));
    check("one the filter doesn't like is never sent", JSON.parse(r.body).pets.length === 2, r.body);
    r = await data(req("PUT", { profile: { pets: [] } }));
    check("the last one can be removed", JSON.parse(r.body).profile.pets.length === 0, r.body);

    // ---- a pet added on another device (26 Dec 2026) ----
    const tom = { ...rex, name: "Tom", pet: "cat" }, bob = { ...rex, name: "Bob" };
    const names = () => rows.player_state[0].profile.pets.map(p => p.name).join();
    r = await data(req("PUT", { profile: { pets: [rex], petsWere: [] } }));
    check("a save from the latest list is taken", r.statusCode === 200 && names() === "Rex", [r.statusCode, names()]);
    check("petsWere itself is not stored", !("petsWere" in rows.player_state[0].profile));
    await data(req("PUT", { profile: { pets: [rex, tom], petsWere: [rex] } }));
    r = await data(req("PUT", { profile: { pets: [rex, bob], petsWere: [rex] } }));
    check("one from an older list is refused, with the latest", r.statusCode === 409 && JSON.parse(r.body).pets.map(p => p.name).join() === "Rex,Tom", [r.statusCode, r.body]);
    check("and nothing is wiped", names() === "Rex,Tom", names());
    r = await data(req("PUT", { profile: { pets: [rex, tom], petsWere: [rex] } }));
    check("the same save sent twice is taken twice", r.statusCode === 200 && names() === "Rex,Tom", [r.statusCode, names()]);
    beforeWrite = () => { rows.player_state[0].profile.pets = [rex]; };
    r = await data(req("PUT", { profile: { pets: [rex, tom, bob], petsWere: [rex, tom] } }));
    check("a change landing between the read and the write is not wiped", r.statusCode === 409 && names() === "Rex", [r.statusCode, names()]);
    r = await data(req("PUT", { profile: { pets: [rex, bob] } }));
    check("a page from before this still saves", r.statusCode === 200 && names() === "Rex,Bob", [r.statusCode, names()]);
    r = await data(req("PUT", { profile: { pets: [rex], petsWere: "x" } }));
    check("a petsWere that is no list is refused", r.statusCode === 400, r.statusCode);

    // ---- profile links when the players can't be read (26 Dec 2026) ----
    const { publicIdOf } = require("../netlify/functions/_publicid");
    const link = id => profiles({ ...req("GET", null, { p: publicIdOf(id) }), headers: {} });
    const realNow = Date.now, quiet = console.error;
    let ahead = 0;
    Date.now = () => realNow() + ahead;
    console.error = () => {};
    playersDown = true;
    r = await link("43");
    check("players unreadable: the link says so", r.statusCode === 500, r.statusCode);
    const reads = scans;
    r = await link("43");
    check("and goes on saying so, never 'no such profile'", r.statusCode === 503, r.statusCode);
    check("without another read of every player", scans === reads, scans - reads);
    playersDown = false;
    ahead += 6000;
    const [a, b] = await Promise.all([link("43"), link("43")]);
    check("back a few seconds later, for two at once", a.statusCode === 200 && b.statusCode === 200, [a.statusCode, b.statusCode]);
    check("on one read", scans === reads + 1, scans - reads);
    r = await link("44");
    check("nobody's id is still a 404", r.statusCode === 404, r.statusCode);
    const cookie2 = P.COOKIE + "=" + jwt.sign({ sub: "45", name: "New" }, process.env.SESSION_SECRET, { expiresIn: 3600, audience: P.AUDIENCE });
    check("a new player's link is not known at first", (await link("45")).statusCode === 404);
    await profiles({ ...req("GET", null, { me: "1" }), headers: { cookie: cookie2 } });
    r = await link("45");
    check("a new player's link works once they've seen their profile", r.statusCode === 200, r.statusCode);
    Date.now = realNow;
    console.error = quiet;

    console.log(failures ? `\n${failures} FAILED\n` : "\nall passed\n");
    process.exit(failures ? 1 : 0);
})();
