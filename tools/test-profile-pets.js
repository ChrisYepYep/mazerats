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
const rows = { player_state: [], players: [{ id: "42", joinedAt: "2026-10-02T00:00:00Z", nick: "Tester", nickKey: "tester" }] };
const hit = (row, q) => Object.entries(q || {}).every(([k, v]) => v && typeof v === "object" ? true : String(row[k]) === String(v));
const chain = list => ({ sort() { return this; }, limit() { return this; }, project() { return this; }, skip() { return this; }, toArray: async () => list, async *[Symbol.asyncIterator]() { yield* list; } });
const collection = name => new Proxy({
    find: () => chain(name === "players" ? rows.players : []),
    aggregate: () => chain([]),
    findOne: async q => (rows[name] || []).find(r => hit(r, q)) || null,
    countDocuments: async () => 0,
    updateOne: async (q, u) => {
        if (name !== "player_state") return {};
        let row = rows.player_state.find(r => hit(r, q));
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

    console.log(failures ? `\n${failures} FAILED\n` : "\nall passed\n");
    process.exit(failures ? 1 : 0);
})();
