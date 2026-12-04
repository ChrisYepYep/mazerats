#!/usr/bin/env node
/* Checks that the browser and the server agree about the daily games.
 *
 * ----------------------------------------------------------------------
 * WHAT IT USED TO GUARD, AND WHY THAT IS GONE
 *
 * The games used to deal their day in the browser (js/daily.js) while the
 * score endpoints re-dealt the same day on the server to check what came
 * back (netlify/functions/_daily.js). They agreed because they ran the same
 * seed arithmetic, and this file compared the seeds the two produced — the
 * one check that could catch the silent failure of the two sides dealing
 * different days, where every correct answer is scored wrong and nothing
 * errors. It caught a real one: the featured-day salt added to one side
 * only would have done exactly that on launch day.
 *
 * The day is now dealt ONCE, on the server, and stored
 * (netlify/functions/_deal.js); the page is handed it without its answers,
 * and each move is judged against the stored copy. There is no second
 * dealer left to drift, so comparing seeds would be comparing a function
 * with itself.
 *
 * ----------------------------------------------------------------------
 * WHAT IT GUARDS NOW
 *
 * What the two sides still both hold, and what would silently break if
 * they stopped holding it the same way:
 *
 *   1. THE NUMBERS. The page shows the points a round was worth and the
 *      server decides them; Guess the Maze's POINTS (and so its number of
 *      tries) and Odd One Out's POINTS_EACH are written on both sides, and
 *      so is the midnight grace. A mismatch is a results card that
 *      disagrees with the board under it.
 *
 *   2. THE DEAL ITSELF. Dealt from a fixture archive: deterministic for a
 *      seed, one imposter per Odd One Out round, the answer among each
 *      round's five names, no hallway and no maze catalogued on the day.
 *      And the copy the page is SENT carries none of the answers — the
 *      point of dealing on the server is lost the moment one leaks back
 *      into the page. That includes the pictures' addresses: a stored path
 *      names the maze's folder, so the page must get signed deal-image
 *      addresses (netlify/functions/deal-image.js) and never a raw path.
 *
 *   3. THE SEED IS SECRET. With SESSION_SECRET set, a day is not dealt
 *      from the public seed anybody could compute, and a featured day's
 *      salt still rerolls it.
 *
 *   4. THE PAGE STILL DOES NOT DEAL. Neither game may reach for seed
 *      arithmetic or the archive filters again: a page dealing its own day
 *      is a page playing a day the server never stored.
 *
 *   5. THE CALENDAR. js/daily.js is RUN (not parsed — parsing would be a
 *      third implementation) with a fake clock, to check that today()
 *      follows the clock, and follows the server's clock once told it.
 *      The same run checks the speed-bonus line the results cards print
 *      (Daily.bonusLine), and section 1 holds the most a round can earn,
 *      as the splashes print it, to the server's.
 *
 *     node tools/check-daily-parity.js
 *
 * Exits non-zero and says what is wrong.
 */
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const ROOT = path.join(__dirname, "..");
const read = rel => fs.readFileSync(path.join(ROOT, rel), "utf8");

let checked = 0;
let recentCheck = null;          // handed from section 2 to the async 2b
function fail(msg) {
    console.error("MISMATCH: " + msg);
    process.exitCode = 1;
}
function check(ok, msg) {
    checked++;
    if (!ok) fail(msg);
}

/* A constant as the source writes it: `const NAME = <literal>;`, read as
   JSON after the arithmetic of a duration is worked out. Deliberately
   narrow — only numbers, arrays of numbers and `a * b * c` products — so a
   constant rewritten into something this cannot read fails loudly here
   rather than being compared wrongly. */
function constant(rel, name) {
    const m = read(rel).match(new RegExp(`const ${name}\\s*=\\s*([^;]+);`));
    if (!m) { fail(`${rel} has no \`const ${name}\` this check can read`); return undefined; }
    const text = m[1].trim();
    if (/^[\d\s*]+$/.test(text)) return text.split("*").reduce((n, x) => n * Number(x.trim()), 1);
    try { return JSON.parse(text); } catch (e) { fail(`${rel}: ${name} is not a literal (${text})`); return undefined; }
}

const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/* ---- 1. the numbers ---- */
{
    const pagePoints = constant("js/guess.js", "POINTS");
    const serverPoints = constant("netlify/functions/guess-scores.js", "POINTS");
    check(eq(pagePoints, serverPoints), `Guess the Maze POINTS — page ${JSON.stringify(pagePoints)} vs server ${JSON.stringify(serverPoints)}`);
    const tries = constant("js/guess.js", "TRIES");
    check(Array.isArray(serverPoints) && tries === serverPoints.length,
        `Guess the Maze TRIES (${tries}) must be the length of the server's POINTS — the server ends a round on that many guesses`);
    check(constant("js/guess.js", "ROUNDS") === constant("netlify/functions/guess-scores.js", "ROUNDS"), "Guess the Maze ROUNDS differ");

    const oddPage = constant("js/oddoneout.js", "POINTS_EACH");
    const oddServer = constant("netlify/functions/daily-scores.js", "POINTS_EACH");
    check(oddPage === oddServer, `Odd One Out POINTS_EACH — page ${oddPage} vs server ${oddServer}`);
    check(constant("js/oddoneout.js", "ROUNDS") === constant("netlify/functions/daily-scores.js", "ROUNDS"), "Odd One Out ROUNDS differ");

    /* The most a round's speed bonus can be, as the notes say it: 36, not
       the formula's 37, because no round can end sooner than MIN_MOVE_MS
       after it began (see HOW BIG IT IS in _speed.js). The notes in
       _speed.js, guess-scores.js and js/guess.js said 37 and 185 for a
       while; this fails if the two constants move and leave "36" behind. */
    const speed = require(path.join(ROOT, "netlify", "functions", "_speed.js"));
    const bestRound = speed.roundBonusFor(speed.MIN_MOVE_MS);
    check(bestRound === 36, `the best round bonus is now ${bestRound}, not 36 — update the notes in _speed.js, guess-scores.js and js/guess.js`);
    check(/up to 36 for each room/.test(read("js/guess.js")), "js/guess.js no longer says the bonus is up to 36 a room");
    // And the figure both games' splashes print (Daily.bonusRule).
    const pageBest = constant("js/daily.js", "SPEED_BONUS_MAX");
    check(pageBest === bestRound, `the splashes say the speed bonus is up to ${pageBest} a round, the server's best is ${bestRound}`);

    const grace = constant("js/guess.js", "DAY_GRACE_MS");
    const serverGrace = require(path.join(ROOT, "netlify", "functions", "_daily.js")).GRACE_MS;
    check(grace === serverGrace, `the midnight grace — page ${grace}ms vs server ${serverGrace}ms`);
}

/* ---- 2 & 3. the deal ---- */
{
    const had = process.env.SESSION_SECRET;
    process.env.SESSION_SECRET = "parity-check-secret";
    const deals = require(path.join(ROOT, "netlify", "functions", "_deal.js"));
    const daily = require(path.join(ROOT, "netlify", "functions", "_daily.js"));

    const room = (id, tags, n, extra) => Object.assign({
        id, name: "Maze " + id, creator: "someone", tags,
        gallery: Array.from({ length: n }, (_, i) => ({ image: `/img/${id}/${i}.png` }))
    }, extra || {});
    const DAY = "2026-10-05";
    const ARCHIVE = [
        room("a", ["ice"], 5), room("b", ["ice"], 4), room("c", ["fire"], 6), room("d", ["fire"], 3),
        room("e", ["ice", "fire"], 4), room("f", ["dark"], 5), room("g", ["dark"], 4), room("h", [], 3),
        room("hall", ["Hallway"], 8),
        room("late", ["ice"], 8, { createdAt: DAY + "T13:00:00.000Z" }),
        room("early", ["dark"], 4, { createdAt: "2026-10-04T23:59:59.000Z" })
    ];
    const seedOf = (...parts) => deals.secretSeed(DAY, ...parts);

    const odd = deals.dealOdd(ARCHIVE, DAY, seedOf);
    const guess = deals.dealGuess(ARCHIVE, DAY, seedOf);
    check(eq(odd, deals.dealOdd(ARCHIVE.slice().reverse(), DAY, seedOf)),
        "Odd One Out deals differently from the same archive in a different order");
    check(eq(guess, deals.dealGuess(ARCHIVE.slice().reverse(), DAY, seedOf)),
        "Guess the Maze deals differently from the same archive in a different order");
    check(odd.length === 5 && guess.length === 5, `a full archive should deal five rounds (odd ${odd.length}, guess ${guess.length})`);

    const all = JSON.stringify([odd, guess]);
    check(!all.includes("/img/hall/") && !all.includes("Maze hall"), "a hallway was dealt");
    check(!all.includes("/img/late/") && !all.includes("Maze late"), "a maze catalogued during the day was dealt into it");

    odd.forEach((r, i) => {
        check(r.tiles.length === 4 && r.tiles.filter(t => t.odd).length === 1, `Odd One Out round ${i} must have four tiles, one of them odd`);
        check(r.tiles.filter(t => !t.odd).every(t => t.image.startsWith(`/img/${r.homeId}/`)), `Odd One Out round ${i}: a home tile is not from the home maze`);
        check(r.tiles.filter(t => t.odd).every(t => t.image.startsWith(`/img/${r.imposterId}/`)), `Odd One Out round ${i}: the odd tile is not the imposter's`);
    });
    guess.forEach((r, i) => {
        check(r.options.length === 5 && new Set(r.options).size === 5, `Guess the Maze round ${i} must offer five different names`);
        check(r.options.includes(r.name), `Guess the Maze round ${i}: the answer is not among its names`);
        check(Number.isInteger(r.crop) && r.crop >= 0, `Guess the Maze round ${i} has no crop seed`);
    });

    // What the page is sent.
    const sentOdd = deals.publicRounds("odd", odd, DAY);
    const sentGuess = deals.publicRounds("guess", guess, DAY);
    check(sentOdd.every(r => r.tiles.every(t => Object.keys(t).join() === "image")),
        "the Odd One Out deal sent to the page carries more than the pictures");
    check(!/"(odd|home|imposter|homeId|imposterId)"/.test(JSON.stringify(sentOdd)), "the Odd One Out deal sent to the page names an answer");
    // No crop seed since 4 Nov 2026: the server cuts the view, so the page has
    // no use for it (THE CROP in deal-image.js).
    check(sentGuess.every(r => Object.keys(r).sort().join() === "image,options,view"),
        "the Guess the Maze deal sent to the page carries more than picture, names and view");

    /* THE PICTURE ADDRESSES. A stored reference names the maze's folder
       (rooms/<id>/…), so the deal must send deal-image addresses and never
       one stored path — see "the picture addresses" in _deal.js. Every
       address must be signed for its own picture, and a publicRounds call
       without the day must refuse rather than fall back to raw paths. */
    const sentAll = JSON.stringify([sentOdd, sentGuess]);
    check(!sentAll.includes("/img/"), "the deal sent to the page carries a stored picture path — the address gives the answer away");
    const addresses = sentOdd.flatMap(r => r.tiles.map(t => t.image)).concat(sentGuess.map(r => r.image));
    check(addresses.every(a => a.startsWith(deals.IMAGE_FUNCTION + "?")), "a picture in the deal is not a deal-image address");
    check(new Set(addresses).size === addresses.length, "two pictures in the deal share one address");
    const addrOk = (game, rounds) => rounds.every((r, i) => (game === "odd" ? r.tiles.map(t => t.image) : [r.image]).every((a, j) => {
        const q = new URLSearchParams(a.split("?")[1]);
        const ref = deals.imageRefAt({ rounds: game === "odd" ? odd : guess }, game, i, j);
        // A Guess room goes out at its first view, signed for that view.
        const view = game === "guess" ? 0 : undefined;
        return q.get("g") === game && q.get("d") === DAY && q.get("r") === String(i) && q.get("t") === String(j) &&
            deals.imageSigMatches(game, DAY, i, j, ref, q.get("s"), view) &&
            !deals.imageSigMatches(game, "2026-10-06", i, j, ref, q.get("s"), view);
    }));
    check(addrOk("odd", sentOdd), "an Odd One Out picture address is not signed for its own day, round, tile and picture");
    check(addrOk("guess", sentGuess), "a Guess the Maze picture address is not signed for its own day, round and picture");

    /* ONLY THE CROP UNTIL THE ROOM IS OVER (4 Nov 2026; see _deal.js). A room
       still being guessed is sent its view's address and nothing that opens a
       wider one, and the whole room's address only once the room is over. */
    const firstRef = deals.imageRefAt({ rounds: guess }, "guess", 0, 0);
    const firstSig = new URLSearchParams(sentGuess[0].image.split("?")[1]).get("s");
    check(!deals.imageSigMatches("guess", DAY, 0, 0, firstRef, firstSig) && !deals.imageSigMatches("guess", DAY, 0, 0, firstRef, firstSig, 1),
        "a Guess the Maze view's signature also opens the whole room or a wider view");
    check(sentGuess.every(r => r.view === 0 && /[?&]v=0&/.test(r.image)), "a room handed out does not start at its first view");
    const staged = m => deals.guessPicture(DAY, 0, firstRef, deals.guessStage(m));
    check(/[?&]v=0&/.test(staged(null).image) && /[?&]v=1&/.test(staged({ guesses: ["x"], done: false }).image) && /[?&]v=2&/.test(staged({ guesses: ["x", "y"], done: false }).image),
        "a wrong guess does not widen a room by exactly one view");
    const over = staged({ guesses: ["x"], done: true });
    check(!/[?&]v=/.test(over.image) && over.view === deals.WHOLE_ROOM && deals.imageSigMatches("guess", DAY, 0, 0, firstRef, new URLSearchParams(over.image.split("?")[1]).get("s")),
        "a room over does not hand out the whole room");
    check(deals.publicRounds("guess", guess, DAY, 2, i => (i === 0 ? deals.WHOLE_ROOM : 0))[1].view === 0, "one room over hands out the next room whole");
    let refused = false;
    try { deals.publicRounds("odd", odd); } catch (e) { refused = true; }
    check(refused, "publicRounds without a day did not refuse — a caller that forgot it would send the raw paths");

    /* ONE ROUND AT A TIME (30 Sept 2026; see _deal.js). A deal reply hands
       out only the rounds reached — none before the start — keeping the
       day's length; the reply ending round r hands out r+1 and no further. */
    const held = deals.publicRounds("odd", odd, DAY, 0);
    check(held.length === odd.length && held.every(r => r === null), "a deal reply before the start still hands out pictures");
    const two = deals.publicRounds("guess", guess, DAY, 2);
    check(two.length === guess.length && two[1] && two[1].image === sentGuess[1].image && two.slice(2).every(r => r === null),
        "a deal reply for a player on room 2 hands out more (or other) than rooms 1 and 2");
    const nx = deals.nextRound("odd", odd, 0, DAY);
    check(nx && nx.round === 1 && eq(nx.tiles, sentOdd[1].tiles) && deals.nextRound("odd", odd, odd.length - 1, DAY) === null,
        "the round handed out after round 0 is not round 1 as the full deal addresses it, or the last round hands out another");
    const opening = deals.nextRound("guess", guess, -1, DAY);
    check(opening && opening.round === 0 && opening.image === sentGuess[0].image, "the start does not hand out room 1");
    const row = (moves) => ({ at: new Date(), moves });
    check(deals.reachedOf("odd", null, 5, false) === 0, "a day with no start hands out a round");
    check(deals.reachedOf("odd", row({}), 5, false) === 1, "a started day does not hand out round 0 alone");
    check(deals.reachedOf("odd", row({ r0: { tile: 1 }, r1: { tile: 2 } }), 5, false) === 3, "two picks made should hand out three rounds");
    check(deals.reachedOf("guess", row({ r0: { guesses: ["x"], done: false } }), 5, false) === 1, "a room still being guessed hands out the next");
    // The next room only once it has been asked for (THE ANSWER SCREEN IS NOT ON THE CLOCK in _speed.js).
    check(deals.reachedOf("guess", row({ r0: { guesses: ["x"], done: true } }), 5, false) === 1, "a room over hands out the next before it is asked for");
    check(deals.reachedOf("guess", Object.assign(row({ r0: { guesses: ["x"], done: true } }), { begun: { r1: new Date() } }), 5, false) === 2, "a room asked for is not handed out");
    check(deals.reachedOf("guess", row({ r0: { guesses: ["x"], done: true }, r1: { guesses: ["y"], done: false } }), 5, false) === 2, "a room with a guess on it is not handed out");
    check(deals.reachedOf("guess", row({ r0: { done: true, guesses: [] }, r1: { done: true, guesses: [] }, r2: { done: true, guesses: [] }, r3: { done: true, guesses: [] }, r4: { done: true, guesses: [] } }), 5, false) === 5, "a day with every room over does not hand out all of them");
    check(deals.reachedOf("odd", null, 5, true) === 5, "a filed day does not hand out every round");

    // The seed.
    check(seedOf("guess") !== daily.daySeed(DAY, "guess"), "with a secret set, the deal is still dealt from the public seed");
    process.env.SESSION_SECRET = "a-different-secret";
    const other = deals.secretSeed(DAY, "guess");
    process.env.SESSION_SECRET = "parity-check-secret";
    check(other !== seedOf("guess"), "the deal's seed does not depend on the secret");
    const featured = Object.keys(daily.FEATURED_DAYS)[0];
    if (featured) {
        const salted = deals.secretSeed(featured, "guess");
        const saved = daily.FEATURED_DAYS[featured];
        daily.FEATURED_DAYS[featured] = saved + "-reroll";
        check(deals.secretSeed(featured, "guess") !== salted, `a featured day's salt (${featured}) no longer rerolls its deal`);
        daily.FEATURED_DAYS[featured] = saved;
    }

    /* NO PICTURE TWICE IN A FORTNIGHT (4 Dec 2026, the owner's, from the bug
       scan; see dealGuess). With no recent pictures the deal is the one it
       always was; with some, none of them is dealt again; with every picture
       recent, the day is still dealt in full rather than short. */
    check(eq(deals.dealGuess(ARCHIVE, DAY, seedOf, []), guess), "an empty list of recent pictures changes the Guess the Maze deal");
    const seen = guess.map(r => r.image);
    const fresh = deals.dealGuess(ARCHIVE, DAY, seedOf, seen);
    check(fresh.length === 5 && fresh.every(r => !seen.includes(r.image)), "a picture dealt in the last fortnight was dealt again");
    check(eq(fresh, deals.dealGuess(ARCHIVE, DAY, seedOf, seen.slice().reverse())), "the order of the recent pictures changes the deal");
    const everything = ARCHIVE.flatMap(r => r.gallery.map(g => g.image));
    const worn = deals.dealGuess(ARCHIVE, DAY, seedOf, everything);
    check(worn.length === 5 && new Set(worn.map(r => r.id)).size === 5, "with every picture recent, Guess the Maze deals short or repeats a maze");
    const allButTwo = everything.filter(i => i !== "/img/a/0.png" && i !== "/img/c/1.png");
    const nearly = deals.dealGuess(ARCHIVE, DAY, seedOf, allButTwo).map(r => r.image);
    check(nearly.length === 5 && nearly.includes("/img/a/0.png") && nearly.includes("/img/c/1.png"),
        "with most pictures recent, the fresh ones left are not dealt first");
    check(deals.recentFrom("2026-03-01") === "2026-02-15" && deals.RECENT_DAYS === 14, "the fortnight before a day is counted wrongly");
    recentCheck = { deals, ARCHIVE, DAY, guess };

    if (had === undefined) delete process.env.SESSION_SECRET; else process.env.SESSION_SECRET = had;
}

/* ---- 2b. dealFor reads the fortnight before (4 Dec 2026) ----
   Against a fake daily_deals: a new Guess day skips the pictures stored for
   the 14 days before it (and only those), a stored day is handed back as it
   is, and Odd One Out never asks. Async, so the summary waits for it. */
async function checkDealForRecent() {
    if (!recentCheck) return;
    const { deals, ARCHIVE, DAY, guess } = recentCheck;
    const had = process.env.SESSION_SECRET;
    process.env.SESSION_SECRET = "parity-check-secret";
    deals._forgetMemo();
    const store = {
        rooms: ARCHIVE.map(r => JSON.parse(JSON.stringify(r))),
        daily_deals: [
            { game: "guess", day: "2026-10-04", rounds: guess.slice(0, 2) },                 // yesterday
            { game: "guess", day: "2026-09-21", rounds: guess.slice(2, 3) },                 // 14 days before
            { game: "guess", day: "2026-09-20", rounds: guess.slice(3, 4) },                 // 15 days before: free again
            { game: "odd", day: "2026-10-04", rounds: [{ image: guess[4].image }] }         // another game
        ]
    };
    const asked = [];
    const inRange = (v, q) => (typeof q !== "object" || q === null) ? v === q
        : (q.$gte === undefined || v >= q.$gte) && (q.$lt === undefined || v < q.$lt);
    const matches = (d, q) => Object.entries(q).every(([k, v]) => inRange(d[k], v));
    const db = { collection: name => ({
        find(q) { asked.push({ name, q }); return { toArray: async () => JSON.parse(JSON.stringify((store[name] || []).filter(d => matches(d, q)))) }; },
        async findOne(q) { const d = (store[name] || []).find(x => matches(x, q)); return d ? JSON.parse(JSON.stringify(d)) : null; },
        async insertOne(doc) { store[name].push(doc); }
    }) };
    const noIndex = async () => {};
    const dealt = await deals.dealFor(db, noIndex, "guess", DAY);
    const barred = guess.slice(0, 3).map(r => r.image);
    check(dealt.rounds.length === 5 && dealt.rounds.every(r => !barred.includes(r.image)),
        "dealFor dealt a Guess picture stored in the fortnight before");
    check(eq(dealt.rounds, deals.dealGuess(ARCHIVE, DAY, (...p) => deals.secretSeed(DAY, ...p), barred)),
        "dealFor's Guess deal is not dealGuess over the fortnight's stored pictures (a day 15 back, or another game, was counted)");
    const q = asked.find(a => a.name === "daily_deals" && a.q.day && a.q.day.$gte);
    check(q && q.q.game === "guess" && q.q.day.$gte === "2026-09-21" && q.q.day.$lt === DAY, "dealFor asked for the wrong days' pictures");
    deals._forgetMemo();
    const again = await deals.dealFor(db, noIndex, "guess", DAY);
    check(eq(again.rounds, dealt.rounds), "a stored Guess day was dealt again");
    asked.length = 0;
    await deals.dealFor(db, noIndex, "odd", DAY);
    check(!asked.some(a => a.name === "daily_deals"), "Odd One Out read recent days it does not use");
    deals._forgetMemo();
    if (had === undefined) delete process.env.SESSION_SECRET; else process.env.SESSION_SECRET = had;
}

/* ---- 4. the page still does not deal ---- */
for (const rel of ["js/guess.js", "js/oddoneout.js", "js/daily.js"]) {
    const src = read(rel).replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
    const found = src.match(/\b(daySeed|daySeedFor|seedFrom|Daily\.shuffle|existedBefore|isHallway|roomsForToday|getRooms)\b/);
    check(!found, `${rel} reaches for ${found && found[1]} — the page must play the server's deal, not deal its own`);
    /* And no longer plays signed out (10 Oct 2026): no `anon` move, no
       replay of one, no per-network cap to meet. */
    const anon = src.match(/\b(anon:\s*true|Daily\.replay|refusedAsSignedIn|adoptRecorded|anon-limit)\b|anon: /);
    check(!anon, `${rel} still has signed-out play in it (${anon && anon[0]})`);
}
{
    const speedSrc = read("netlify/functions/_speed.js").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
    check(!/\b(claimAnonMove|anonMoveLimit|recordClaimed)\b/.test(speedSrc),
        "netlify/functions/_speed.js still has the signed-out verdict cap or claimed-day writer");
    for (const rel of ["netlify/functions/daily-scores.js", "netlify/functions/guess-scores.js"]) {
        const src = read(rel).replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
        check(!/\b(scoreClaim|claimAnonMove|recordClaimed|practiceMark)\b|"signed-out"/.test(src),
            `${rel} still has a signed-out path (scoreClaim, an unrecorded verdict or a "signed-out" answer)`);
    }
}

/* ---- 5. the calendar ---- */
{
    const clock = { now: Date.parse("2026-10-05T23:59:30.000Z") };
    class FakeDate extends Date {
        constructor(...a) { if (a.length === 0) super(clock.now); else super(...a); }
        static now() { return clock.now; }
    }
    const store = {};
    const sandbox = {
        window: {}, document: { addEventListener() {} },
        localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } },
        fetch: () => Promise.reject(new Error("no network in the parity check")),
        AbortController, setTimeout, clearTimeout,
        Date: FakeDate, Math, JSON, console, Number, String
    };
    vm.createContext(sandbox);
    vm.runInContext(read("js/daily.js"), sandbox, { filename: "js/daily.js" });
    const Daily = sandbox.window.Daily;
    if (!Daily || typeof Daily.today !== "function" || typeof Daily.setServerNow !== "function") {
        fail("js/daily.js did not publish Daily.today and Daily.setServerNow");
    } else {
        check(Daily.today() === "2026-10-05", `Daily.today() does not follow the clock (saw ${Daily.today()})`);
        Daily.setServerNow(clock.now + 20000);           // latency, not a wrong clock
        check(Daily.today() === "2026-10-05", "Daily.today() moved on a 20-second difference, which is only latency");
        Daily.setServerNow(clock.now + 24 * 3600 * 1000);  // a device a day behind the server
        check(Daily.today() === "2026-10-06", `Daily.today() does not follow the server's clock once told it (saw ${Daily.today()})`);
        Daily.setServerNow(clock.now);
        check(Daily.today() === "2026-10-05", "Daily.today() did not come back when the clocks agreed again");

        /* The line under a finished day's points (Daily.bonusLine): the
           bonus and total only from a day the server filed, and nothing at
           all while the day's figures are still on their way. (Its two
           signed-out lines — "this day began signed out" and the invitation
           to sign in — went with signed-out play on 10 Oct 2026, and their
           checks with them; this now checks that neither comes back.) */
        const line = o => (typeof Daily.bonusLine === "function" ? Daily.bonusLine(o) : null);
        check(line({ score: { points: 50, bonus: 161 } }) === "50 + 161 speed bonus = 211 on the boards",
            "Daily.bonusLine does not show base + bonus = total for a filed day");
        check(line({ score: { points: 40, bonus: 0 } }) === "No speed bonus this time.",
            "Daily.bonusLine does not say a filed day earned no bonus");
        check(line({ score: { points: 40, bonus: 0 }, mode: "anon" }) === "No speed bonus this time.",
            "Daily.bonusLine still has a line for a day begun signed out");
        check(line({ score: null }) === "" && line({ score: null, signedIn: false }) === "",
            "Daily.bonusLine says something about a bonus the server has not reported yet");
        check(typeof Daily.bonusRule === "function" && /up to 36 /.test(Daily.bonusRule("10", "picking")),
            "Daily.bonusRule does not print the real most a round can earn");

        /* The pasted result both games share (Daily.shareText, 30 Sept
           2026): four lines, the site's own address, and the total the
           boards rank by once the server has filed the day — the base
           points before then (Daily.dayTotal). */
        /* And the total is LABELLED once it has a speed bonus in it (30
           Sept 2026): "187 pts incl. speed". Before the day is filed — no
           bonus known — and for a practice run, the base points, plain
           (Daily.shareScore). */
        if (typeof Daily.shareText !== "function" || typeof Daily.dayTotal !== "function" || typeof Daily.shareScore !== "function") {
            fail("js/daily.js did not publish Daily.shareText, Daily.dayTotal and Daily.shareScore");
        } else {
            check(Daily.dayTotal({ points: 40, bonus: 147 }, 40) === 187, "Daily.dayTotal does not add the filed bonus to the filed points");
            check(Daily.dayTotal(null, 40) === 40, "Daily.dayTotal does not fall back to the base points before the day is filed");
            check(Daily.dayTotal({ points: 40, bonus: 147, practice: "2026-10-03T08:00:00.000Z" }, 40) === 40,
                "Daily.dayTotal counts a practice run's figures as a filed day");
            const text = (served, base) => Daily.shareText(Object.assign({ game: "Odd One Out", day: "2026-10-03", right: 4, of: 5,
                grid: "GGRGG", path: "odd" }, Daily.shareScore(served, base))).split("\n");
            const shared = text({ points: 40, bonus: 147 }, 40);
            check(shared.length === 4 && shared[0] === "Maze Rats · Odd One Out" && shared[1] === "3 Oct 2026 · 4/5 · 187 pts incl. speed" &&
                shared[2] === "GGRGG" && shared[3] === "https://mazerats.net/odd",
                `Daily.shareText is not the four-line result with the labelled total (saw ${JSON.stringify(shared)})`);
            check(text(null, 40)[1] === "3 Oct 2026 · 4/5 · 40 pts",
                `Daily.shareText before the day is filed should be the base points unlabelled (saw ${JSON.stringify(text(null, 40)[1])})`);
            check(text({ points: 40, bonus: 0 }, 40)[1] === "3 Oct 2026 · 4/5 · 40 pts",
                "Daily.shareText labels a filed day that earned no speed bonus");
        }

        /* A PRACTICE RUN (30 Sept 2026; PRACTICE BEFORE LAUNCH in
           _speed.js): the card says so in place of the bonus line, and the
           finishing POST's answer is settled, never sent again. */
        const cut = "2026-10-03T08:00:00.000Z";
        const before = Date.parse(cut) - 60000, after = Date.parse(cut) + 60000;
        const pl = (day, at) => line({ score: { points: 40, bonus: 90 }, practice: cut, day, now: at });
        check(/practice run/i.test(pl("2026-10-03", before)) && /08:00 UTC/.test(pl("2026-10-03", before)) && /start fresh/.test(pl("2026-10-03", before)),
            `Daily.bonusLine on launch day before the cut should say it is practice and when the day starts fresh (saw ${JSON.stringify(pl("2026-10-03", before))})`);
        check(/practice run/i.test(pl("2026-10-02", before)) && !/08:00/.test(pl("2026-10-02", before)),
            "Daily.bonusLine on a day before launch day should say practice, without launch day's time");
        check(/practice run/i.test(pl("2026-10-03", after)) && /reopen/i.test(pl("2026-10-03", after)),
            "Daily.bonusLine after the cut should say the run was practice and how to play the real day");
        check(!/\d+ \+ \d+ speed bonus/.test(pl("2026-10-03", before)), "Daily.bonusLine shows a practice run's bonus as if it were on the boards");
        /* NO SPEED BONUS AFTER PRACTICE (1 Oct 2026; _speed.js): the real
           day of a player who practised it is filed with no bonus and
           `practised`, and the card says why; the pasted result of a
           practice run says "(practice)". */
        check(line({ score: { points: 50, bonus: 0, practised: true } }) ===
            "No speed bonus today: you played these rounds in practice before the site opened.",
            "Daily.bonusLine does not say a practised day earns no bonus");
        check(typeof Daily.shareText === "function" &&
            Daily.shareText({ game: "Odd One Out", day: "2026-10-03", right: 4, of: 5, points: 40, grid: "G", path: "odd", practice: true })
                .split("\n")[1] === "3 Oct 2026 (practice) · 4/5 · 40 pts",
            "Daily.shareText does not mark a practice run's result \"(practice)\"");
        const pf = Daily.filed(200, { recorded: false, reason: "practice", practice: cut, points: 40 }, "2026-10-03");
        check(pf.final && !pf.ok && pf.practice, "Daily.filed: a practice run is not settled as practice (final, not filed)");
        check(typeof Daily.track === "function" && typeof Daily.forgetStarts === "function",
            "js/daily.js did not publish Daily.track and Daily.forgetStarts");

        /* What a finishing POST's answer does to the day (Daily.filed):
           a refusal that lifts leaves it owed, anything settled is final. */
        const fin = (s, b) => Daily.filed(s, b, "2026-10-05").final;
        check(fin(200, { recorded: true }) && fin(200, { reason: "already" }), "Daily.filed: a filed day is not final");
        // (A 200 { reason: "signed-out" } was checked here too until the
        // server stopped sending it; 10 Oct 2026.)
        check(!fin(0, null) && !fin(503, {}) && !fin(401, {}) &&
            !fin(409, { reason: "unfinished" }), "Daily.filed: a day that can still be filed was marked final");
        check(!fin(403, { nickRequired: true }) && !fin(403, { banned: { level: "soft", until: "2026-10-06T00:00:00Z" } }) &&
            !fin(403, { signInToPlay: true }) && !fin(403, { nickToPlay: true }),
            "Daily.filed: a refusal that lifts (signing in again, a nickname, a cool-down) was marked final, losing the day");

        /* SIGNED-OUT PLAY IS GONE (10 Oct 2026): the daily games need an
           account with a nickname, and the server refuses every signed-out
           move. Nothing the page publishes may still serve a day played
           signed out. */
        check(typeof Daily.replay === "undefined" && typeof Daily.refusedAsSignedIn === "undefined",
            "js/daily.js still publishes Daily.replay or Daily.refusedAsSignedIn, which only served a day begun signed out");
        check(fin(403, { banned: { level: "hard", until: null } }) && fin(400, { error: "Bad moves" }),
            "Daily.filed: a refusal that stands was not marked final");
    }
}

/* ---- 6. the usage numbers (30 Sept 2026) ----
   Daily.track sends "daily-open", "daily-finish" and "daily-share", and the
   endpoint drops any name not on its list — so a name missing there is
   counted nowhere, silently. */
{
    const names = read("netlify/functions/track.js");
    for (const n of ["daily-open", "daily-finish", "daily-share"]) {
        check(names.includes(`"${n}"`), `netlify/functions/track.js does not accept "${n}", which Daily.track sends`);
    }
    for (const [rel, game] of [["js/oddoneout.js", "odd"], ["js/guess.js", "guess"]]) {
        const src = read(rel);
        for (const what of ["open", "finish", "share"]) {
            check(src.includes(`Daily.track("${what}", "${game}")`), `${rel} no longer counts "${what}" (Daily.track("${what}", "${game}"))`);
        }
    }
}

/* ---- 7. every name the pages count (26 Oct 2026, the bug scan) ----
   Section 6 for the daily games' three, now for every interaction name a
   page sends: Track.event("…"), data-track="…", dataset.track = "…", and
   Pura Panic's own count("…"). track.js drops a name it does not list,
   silently, so a feature added with a new name (the bat game's three were
   the latest) is counted nowhere until somebody notices the Activity page
   never shows it. Names built at run time ("daily-" + what) are section 6's. */
{
    const src = read("netlify/functions/track.js").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
    const list = (src.match(/EVENT_NAMES\s*=\s*new Set\(\[([\s\S]*?)\]\)/) || [])[1];
    check(Boolean(list), "netlify/functions/track.js has no EVENT_NAMES list this check can read");
    const accepted = new Set([...(list || "").matchAll(/"([^"]+)"/g)].map(m => m[1]));
    const sent = new Map();
    // A name ending in "-" is the start of one built at run time (section 6's).
    const note = (name, rel) => { if (!name.endsWith("-") && !sent.has(name)) sent.set(name, rel); };
    const files = fs.readdirSync(path.join(ROOT, "js")).filter(f => f.endsWith(".js") && !/^quiz/.test(f)).map(f => "js/" + f)
        .concat(fs.readdirSync(ROOT).filter(f => f.endsWith(".html") && f !== "quiz.html"));
    for (const rel of files) {
        const text = read(rel);
        for (const m of text.matchAll(/Track\.event\(\s*["']([a-z0-9-]+)["']/g)) note(m[1], rel);
        for (const m of text.matchAll(/data-track=["']([a-z0-9-]+)["']/g)) note(m[1], rel);
        for (const m of text.matchAll(/dataset\.track\s*=\s*["']([a-z0-9-]+)["']/g)) note(m[1], rel);
        if (rel === "js/pura-panic.js") for (const m of text.matchAll(/\bcount\(\s*"([a-z0-9-]+)"/g)) note(m[1], rel);
    }
    check(sent.size > 10, `only ${sent.size} counted names found in the pages — this check has stopped finding them`);
    for (const [name, rel] of sent) {
        check(accepted.has(name), `${rel} counts "${name}", which netlify/functions/track.js does not accept (EVENT_NAMES), so it is dropped`);
    }
}

checkDealForRecent().catch(e => fail("dealFor's fortnight check threw: " + (e && e.stack || e))).then(() => {
    if (process.exitCode) {
        console.error(`\n${checked} checks — see above.`);
    } else {
        console.log(`daily parity OK — ${checked} checks: points, grace, the deal and what the page is sent, the secret seed, the calendar.`);
    }
});
