/* Each day's deal for the daily games, dealt once on the server and kept.

   ----------------------------------------------------------------------
   WHY THE DEAL IS STORED

   Until this, nobody kept a day's deal at all. The page dealt it in the
   browser from the edge-cached /rooms list, and the score endpoints dealt it
   again from a live read of the rooms collection at the moment a score
   arrived, trusting the two shuffles to agree. They agreed only while the
   archive held still. existedBefore (in _daily.js) kept brand-new mazes out
   of a day already running, and that was the whole of the protection: a
   maze renamed at noon, a maze deleted, a tag edited, a picture added to a
   gallery — each of those re-dealt the day under everybody already playing,
   and so did a page holding an older copy of /rooms than the server read.
   Odd One Out then scored correct picks as wrong (the tile a player picked
   was the imposter in THEIR deal and a home-maze picture in the server's),
   and Guess the Maze only half coped through its answer cache.

   Now the first request for a day deals it and writes it to `daily_deals`,
   one document per (game, day) under a unique index. Every later request —
   the page asking what to play, a move being judged, a day being scored —
   reads that same document. An edit to the archive at noon changes
   tomorrow's deal, never today's.

   Two first requests can race: two containers, both finding no deal, both
   dealing one. The insert is what settles it. The unique index lets exactly
   one land; the loser's insert fails with a duplicate key and it re-reads
   the winner's, so both answer with the same deal even if they read the
   archive a moment apart and dealt different ones. Inserted rather than
   upserted, because an upsert would let the second writer's deal replace
   the first's — the very re-deal this exists to stop.

   ----------------------------------------------------------------------
   WHY THE SEED IS SECRET

   The seed used to be the date plus a salt that ships in the page
   (js/featured-days.js), and the shuffle ran in the browser — so tomorrow's
   rooms, and next month's, could be dealt by anybody willing to set their
   device clock forward, and the answers read off in advance. The seed is
   now an HMAC of the day under SESSION_SECRET, the secret every other
   signed thing on the site already uses (_auth.js, _player.js, track.js),
   so nothing outside the server can compute a future day. The featured-day
   salt is still stirred in, so a featured day still rerolls when the salt
   changes.

   If SESSION_SECRET is ever missing (a local setup without it), the seed
   falls back to the old public one rather than refusing to deal: the games
   still work, the deal is still stored and scored consistently, and the
   only thing lost is secrecy, which a missing secret has lost everywhere
   else on the site too. It says so in the log, once.

   The shuffle itself stays seeded and deterministic, and that is still
   worth having: two containers dealing the same day at the same moment deal
   the same thing, so the insert race above is usually a race between two
   identical deals. */
const crypto = require("crypto");
const { seededRandom, shuffle, daySeed, isHallway, existedBefore, FEATURED_DAYS } = require("./_daily");

const COLLECTION = "daily_deals";
const ROUNDS = 5;
const ODD_PER_ROUND = 4;        // three from the maze, one from elsewhere
const GUESS_OPTIONS = 5;        // names offered a round, one of them right
const RECENT_DAYS = 14;         // a Guess picture sits out this many days (NO PICTURE TWICE IN A FORTNIGHT)

/* ---------------------------------------------------- the seed */

let warnedNoSecret = false;

/* The seed for a draw, as a 32-bit number. The parts are joined exactly as
   daySeed joins them, so the string being signed reads the same as the one
   that used to be hashed in public — only the hashing changed. */
function secretSeed(day, ...parts) {
    const secret = process.env.SESSION_SECRET;
    if (!secret) {
        if (!warnedNoSecret) {
            warnedNoSecret = true;
            console.warn("_deal: SESSION_SECRET is not set, so the daily deals fall back to the public seed");
        }
        return daySeed(day, ...parts);
    }
    const salt = FEATURED_DAYS[day] ? ":" + FEATURED_DAYS[day] : "";
    return crypto.createHmac("sha256", secret)
        .update("daily-deal:" + parts.join(":") + ":" + day + salt)
        .digest()
        .readUInt32BE(0);
}

/* ---------------------------------------------------- dealing

   Both dealers are PURE: rooms and a seed function in, rounds out. That is
   what lets tools/check-daily-parity.js deal a fixture archive twice and
   check the answers, without a database or a secret. */

const ROOM_PROJECTION = { id: 1, name: 1, slug: 1, creator: 1, tags: 1, gallery: 1, createdAt: 1 };

const byId = (a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
const tagsOf = room => (room.tags || []).map(t => String(t).toLowerCase()).filter(Boolean);

/* Odd One Out: five rounds of four pictures, three from a home maze and one
   from an imposter that shares a tag with it where one can be found. The
   algorithm js/oddoneout.js ran in the browser, moved here unchanged apart
   from what it keeps: ids beside the names, so a round can still be traced
   to its mazes after one of them is renamed. */
function dealOdd(rooms, day, seedOf) {
    const pool = (rooms || [])
        // Hallways and mazes catalogued during the day are out, as they
        // always were — see isHallway and existedBefore in _daily.js.
        .filter(room => room && room.id && room.name && !isHallway(room))
        .filter(room => existedBefore(room, day))
        .map(room => ({
            id: room.id,
            name: room.name,
            tags: tagsOf(room),
            shots: (room.gallery || []).map(g => g && g.image).filter(Boolean)
        }))
        .filter(maze => maze.shots.length >= ODD_PER_ROUND - 1)
        // Sorted before the shuffle: the order going in decides what comes
        // out (see shuffle in _daily.js).
        .sort(byId);

    const shares = (a, b) => a.tags.some(t => t && b.tags.includes(t));
    const rounds = [];
    const usedHome = new Set();
    for (const home of shuffle(pool, seedOf("odd"))) {
        if (rounds.length >= ROUNDS) break;
        if (usedHome.has(home.id)) continue;

        const seed = seedOf("odd", home.id);
        const others = pool.filter(m => m.id !== home.id && m.shots.length);
        const related = others.filter(m => shares(home, m));
        const imposter = shuffle(related.length ? related : others, seed)[0];
        if (!imposter) continue;

        const mine = shuffle(home.shots, seed).slice(0, ODD_PER_ROUND - 1);
        if (mine.length < ODD_PER_ROUND - 1) continue;
        const theirs = shuffle(imposter.shots, seed)[0];

        const tiles = shuffle(
            mine.map(image => ({ image, odd: false })).concat([{ image: theirs, odd: true }]),
            seedOf("odd:tiles", home.id)
        );

        usedHome.add(home.id);
        rounds.push({ homeId: home.id, home: home.name, imposterId: imposter.id, imposter: imposter.name, tiles });
    }
    return rounds;
}

/* Guess the Maze: five room pictures from five different mazes where the
   archive allows it, each with the five names it is offered against — the
   right one and four decoys, all four sharing one tag with the answer
   where the archive allows it (see THE TAGS GAVE THE ANSWER AWAY). Moved from js/guess.js (pickDay and optionsFor), which had to
   deal it in the browser; the page now gets the picture and the five names
   and nothing that says which name is right. `crop` is the seed deal-image.js
   chooses where to cut the picture with, kept here with the rest of the deal;
   the page never sees it, since it no longer does the cutting. */
function dealGuess(rooms, day, seedOf, recent) {
    const live = (rooms || [])
        .filter(room => room && room.name && room.id && !isHallway(room))
        .filter(room => existedBefore(room, day))
        .sort(byId);

    const pool = [];
    live.forEach(room => {
        (room.gallery || []).forEach(g => {
            if (g && g.image) pool.push({ maze: room, image: g.image });
        });
    });
    // id then image, plain string comparison — see poolOrder's old note in
    // js/guess.js: a pool left in database order is not a reproducible one.
    pool.sort((a, b) => {
        if (a.maze.id !== b.maze.id) return a.maze.id < b.maze.id ? -1 : 1;
        if (a.image !== b.image) return a.image < b.image ? -1 : 1;
        return 0;
    });

    const rand = seededRandom(seedOf("guess"));
    const shuffled = pool.map(p => ({ p, k: rand() })).sort((a, b) => a.k - b.k).map(o => o.p);

    /* THE TAGS GAVE THE ANSWER AWAY (31 Oct 2026, the bug scan). The decoys
       used to be any four mazes sharing SOME tag with the answer, so the
       answer was the one name sharing a tag with all four others: read off
       the public /rooms list, without looking at the picture, that was right
       27.5% of the time against 20% by chance. Now one of the answer's tags
       is picked and all four decoys carry THAT tag, so every name shares it
       with every other. Only a tag with four other mazes to lend will do
       (`usable`); an answer with none (a small archive, a rare tag) gets four
       others with none first, then any.

       And the decoys are drawn as the answer was. An answer is a maze picked
       through its pictures, so one with eight is picked far more often than
       one with one, and then one of its usable tags is picked: drawn evenly,
       the decoys were the mazes with fewer pictures (the most pictures named
       the answer 40% of the time) and more tags. So each is weighted by its
       pictures over its usable tags, which leaves the five names looking
       alike in what /rooms says about them. Days already dealt are stored
       (WHY THE DEAL IS STORED, above) and keep their names.

       STILL A LITTLE GUESSABLE, SO NOW EVENED OUT ROUND BY ROUND (16 Nov
       2026, the bug scan: "the most pictures" was still right 24.7% of the
       time, and "the oldest" about as often). Weighting alone cannot fix it:
       a tag with only four other mazes to lend hands out the same four every
       time, and then the likeliest-looking of the five is simply the answer.
       So each round's five names are weighed as an outsider with /rooms
       would weigh them — how often each maze comes up as an answer at all
       (`answerShare`, the same first-five-mazes-from-the-pictures draw run
       over and over from a fixed seed), over its usable tags, times the
       chance of the other four being its decoys (`decoyOdds`) — and a round
       is kept only as often as its least likely-looking name would have
       been the answer (`keep`), else the next picture in the shuffle is
       tried. The decoys are weighted by that same answer share over usable
       tags. Measured over 7,500 rounds (leak-sim, the 16 Nov fix round):
       "the most pictures" 24.7% -> about 22.5%, "the oldest" 24% -> 21.4%,
       against 20% by chance; The Little Maze's share of answers 13% -> 9.5%.
       Not quite zero, because a round put back lets a maze with many
       pictures be offered again; a player would still need the list and a
       script. */
    const carrying = new Map();
    live.forEach(r => new Set(tagsOf(r)).forEach(t => carrying.set(t, (carrying.get(t) || 0) + 1)));
    const usableOf = new Map(live.map(r => [r.id, [...new Set(tagsOf(r))].filter(t => carrying.get(t) - 1 >= GUESS_OPTIONS - 1).sort()]));
    const usable = r => usableOf.get(r.id) || [];
    const pics = r => (r.gallery || []).filter(g => g && g.image).length;
    const answerShare = new Map(live.map(r => [r.id, 0]));
    {
        // Picking pictures at random and keeping the first five mazes is a
        // draw of five mazes without putting back, weighted by pictures —
        // the smallest -log(u)/pictures five.
        const rnd = seededRandom(0x5eed1e55);
        const withPics = live.filter(r => pics(r) > 0);
        for (let t = 0; t < 400; t++) {
            withPics.map(r => ({ r, k: -Math.log(rnd() || 1e-12) / pics(r) }))
                .sort((a, b) => a.k - b.k).slice(0, ROUNDS)
                .forEach(o => answerShare.set(o.r.id, answerShare.get(o.r.id) + 1));
        }
    }
    const weightOf = r => Math.max(0.5, answerShare.get(r.id)) / Math.max(1, usable(r).length);
    // `n` from `list` (in a fixed order), each kept with odds by weightOf:
    // the largest log(u)/w of a seeded u wins, a weighted draw without
    // putting back.
    const drawn = (list, n, seed) => {
        const rand = seededRandom(seed);
        return list.map(r => ({ r, k: Math.log(rand()) / weightOf(r) }))
            .sort((a, b) => b.k - a.k).slice(0, n).map(o => o.r);
    };
    // The chance of drawing exactly `set` from `pool` that way, over every
    // order it could come out in (four decoys: 24 orders).
    const decoyOdds = (set, pool) => {
        const total = pool.reduce((s, r) => s + weightOf(r), 0);
        const orders = (left, rest) => (!left.length ? 1 : left.reduce((sum, r, j) =>
            sum + weightOf(r) / rest * orders(left.filter((_, k) => k !== j), rest - weightOf(r)), 0));
        return orders(set, total);
    };

    // One round dealt around `answer`, and whether to keep it (see above).
    function roundFor(answer, i) {
        const others = live.filter(r => r.id !== answer.id);
        const seed = seedOf("guess:options", i, answer.id);
        const tags = usable(answer);
        let decoys, tag = null;
        if (tags.length) {
            tag = tags[seed % tags.length];
            decoys = drawn(others.filter(r => tagsOf(r).includes(tag)), GUESS_OPTIONS - 1, seed);
        } else {
            const rare = others.filter(r => !usable(r).length);
            decoys = drawn(rare, GUESS_OPTIONS - 1, seed);
            if (decoys.length < GUESS_OPTIONS - 1) {
                decoys = decoys.concat(drawn(others.filter(r => !rare.includes(r)), GUESS_OPTIONS - 1 - decoys.length, (seed ^ 0x9e3779b9) >>> 0));
            }
        }
        let keep = 1;
        if (tag && decoys.length === GUESS_OPTIONS - 1) {
            const five = [answer].concat(decoys);
            const carriers = live.filter(r => tagsOf(r).includes(tag));
            const like = five.map(s => {
                const u = usable(s);
                if (!u.includes(tag)) return 0;
                return weightOf(s) * decoyOdds(five.filter(r => r !== s), carriers.filter(r => r.id !== s.id));
            });
            // Kept as often as the least likely-looking of the five would
            // be, so every name in a kept round is as good a bet as the next.
            if (like[0] > 0) keep = Math.min(...like) / like[0];
        }
        return { decoys, seed, keep };
    }

    /* NO PICTURE TWICE IN A FORTNIGHT (4 Dec 2026, the owner's, from the bug
       scan). Nothing looked at earlier days, so the same picture came back
       within a week 70 times in 200 simulated days (about one day in three),
       and a regular got those rounds free. `recent` is every picture dealt
       in the last RECENT_DAYS stored days (dealFor reads them); the shuffle
       skips them. Mazes may still repeat: with about 40 of them that is
       unavoidable. If the fresh pictures run out (a tiny archive), the
       passes below fall back to recent ones rather than deal a short day.
       Stored days keep their deals; only days dealt from now on change. */
    const stale = new Set(recent || []);
    const chosen = [];
    const used = new Set();
    const accept = seededRandom((seedOf("guess:keep") ^ 0x27d4eb2f) >>> 0);
    for (const item of shuffled) {
        if (chosen.length >= ROUNDS) break;
        if (used.has(item.maze.id) || stale.has(item.image)) continue;
        const round = roundFor(item.maze, chosen.length);
        if (accept() >= round.keep) continue;
        used.add(item.maze.id);
        chosen.push({ ...item, round });
    }
    // Past the end of the shuffle (a tiny archive): the first unused
    // mazes with a fresh picture, kept whatever they weigh, then unused
    // mazes with any picture, then any picture not already chosen.
    const passes = [
        item => !used.has(item.maze.id) && !stale.has(item.image),
        item => !used.has(item.maze.id),
        item => !chosen.some(c => c.image === item.image && c.maze === item.maze)
    ];
    for (const ok of passes) {
        for (const item of shuffled) {
            if (chosen.length >= ROUNDS) break;
            if (!ok(item)) continue;
            used.add(item.maze.id);
            chosen.push({ ...item, round: roundFor(item.maze, chosen.length) });
        }
    }

    return chosen.map((pick, i) => {
        const answer = pick.maze;
        const { decoys, seed } = pick.round;
        const options = shuffle([answer].concat(decoys), (seed ^ 0x85ebca6b) >>> 0).map(r => r.name);
        return {
            id: answer.id,
            name: answer.name,
            slug: answer.slug || null,
            creator: answer.creator || "",
            image: pick.image,
            options,
            crop: seedOf("guess:crop", i)
        };
    });
}

const DEALERS = { odd: dealOdd, guess: dealGuess };

/* ---------------------------------------------------- the picture addresses

   THE PICTURE'S OWN ADDRESS WAS AN ANSWER. publicRounds used to send each
   tile and each Guess picture as it is stored, and an uploaded picture is
   stored under rooms/<the maze's id or draft id>/… — so in Odd One Out the
   imposter was simply the one tile of four whose folder differed from the
   other three, and a Guess picture could be looked up in the public /rooms
   list to find the maze it belongs to. No playing needed; reading the deal
   reply was enough.

   Every picture a deal hands out is now an address on deal-image.js
   instead, which says nothing about where the picture lives:

     /.netlify/functions/deal-image?g=<game>&d=<day>&r=<round>&t=<tile>&s=<sig>

   `t` is the tile's place in its round (always 0 for Guess the Maze, one
   picture a round), and the tiles are already shuffled by the dealer, so
   the place says nothing either. `s` is an HMAC under SESSION_SECRET —
   the secret secretSeed deals with — of those four AND the stored picture
   reference itself. Two things follow from signing the reference too:

     - nobody can mint an address, for a day or a round they were not
       handed, without the secret; and an address can only ever mean the
       one picture it was signed for;
     - if a stored deal is corrected (see the note on the memo below: a
       picture deleted mid-day, fixed by editing or deleting the day's
       document), the corrected tile gets a NEW address. The old one stops
       verifying rather than serving the new picture under a URL that the
       edge may already hold the old bytes for — which, with the long
       immutable cache deal-image asks for, would have been one tile of a
       round showing yesterday's correction and not today's.

   THE PICTURE'S SIZE WAS AN ANSWER TOO (28 Sept 2026). With the address
   hidden, the bytes behind it were still the archive's own, and most
   mazes' screenshots share one pixel size per maze: the imposter was the
   one tile of four with a different naturalWidth/naturalHeight in about
   59% of Odd One Out rounds, and a Guess picture's shape matched only the
   right name of the five in about 47%. deal-image now serves every picture
   through the image CDN at one fixed size, shape and format per game (ONE
   SIZE PER GAME in deal-image.js), so every tile of a round and every
   round of a day measures the same, and the re-encoded bytes are no longer
   the archive file's own, so its byte count cannot be looked up either.

   WHAT THIS DOES NOT STOP. The picture still shows what it shows:
   somebody determined can fetch every picture in the public archive, put
   it through the same CDN pass (or simply compare by eye), match the tile
   they were dealt against them, and learn which maze it came from. A
   served file's length also still loosely follows how busy its picture
   is, as any compressed picture's does — a room from another maze can be
   plainer or busier than the other three, which the eye sees as well.
   That is a real effort against a daily game worth a few points, and it is
   the honest limit of hiding an answer in a picture everybody has to be
   able to see. It raises the bar from "read the JSON" or "read the
   picture sizes" to "build an index of the archive"; it does not make the
   game unbeatable, and nothing short of serving altered pictures would.

   ONLY THE CROP UNTIL THE ROOM IS OVER (4 Nov 2026). Guess the Maze used to
   hand out the whole room and cut the view in the browser, so the network
   tab had the whole picture from the moment a room began. Now a room's
   address is for what the player may see at that moment and no more: `v` is
   the view (0, 1 or 2, deal-image.js cuts it on the server), signed with the
   rest so a view's address cannot be turned into a wider one or the whole
   room's. The room's first view goes out with the room, a wider one in the
   reply to the wrong guess that earned it, and the whole room's address,
   which has no `v`, only in the reply that ends the room (guessStage,
   below). Every player of a day gets the same addresses, so the edge answers
   them; see THE CROP in deal-image.js.

   If SESSION_SECRET is missing (a local setup without it) the addresses
   are signed with a fixed development key, and say so once in the log, as
   secretSeed does: the game still works, and what is lost is only what a
   missing secret has lost everywhere else on the site. deal-image still
   refuses a day outside its window whatever the signature says. */
const IMAGE_FUNCTION = "/.netlify/functions/deal-image";
const DEV_IMAGE_KEY = "mazerats-deal-image-no-secret";
let warnedNoImageSecret = false;

function imageKey() {
    const secret = process.env.SESSION_SECRET;
    if (secret) return secret;
    if (!warnedNoImageSecret) {
        warnedNoImageSecret = true;
        console.warn("_deal: SESSION_SECRET is not set, so the deal's picture addresses are signed with a development key");
    }
    return DEV_IMAGE_KEY;
}

/* The signature on one picture's address. Joined on newlines, which no
   stored image reference can contain (safeImageRef in _url.js refuses
   control characters), so no two different sets of fields can join into
   the same string. 128 bits of the HMAC, base64url so it sits in a query
   string untouched. `view` is a Guess the Maze view's number, and is left
   out for a whole picture. */
function imageSig(game, day, round, tile, image, view) {
    const fields = ["deal-image", game, day, round, tile, image];
    if (view != null) fields.push("v" + view);
    /* Odd One Out's tiles changed content on 16 Nov 2026 (only the visible
       square, padded: THE ODD TILE IS THE VISIBLE SQUARE in deal-image.js),
       and their old addresses are cached immutable for days, so every Odd
       address is signed with the version too and is new. Guess's are not. */
    if (game === "odd") fields.push("cut2");
    return crypto.createHmac("sha256", imageKey())
        .update(fields.join("\n"))
        .digest("base64url")
        .slice(0, 22);
}

function imageAddress(game, day, round, tile, image, view) {
    const qs = new URLSearchParams({ g: game, d: day, r: String(round), t: String(tile) });
    if (view != null) qs.set("v", String(view));
    qs.set("s", imageSig(game, day, round, tile, image, view));
    return IMAGE_FUNCTION + "?" + qs.toString();
}

/* How much of a Guess the Maze room may be seen: 0, 1 or 2 is that view's
   crop, one wider for each wrong guess, and WHOLE_ROOM is the room uncropped,
   once it is over. `m` is the room's move as _speed.js keeps it, { guesses,
   done }, or nothing before a guess. Pure. */
const CROP_VIEWS = 3;
const WHOLE_ROOM = CROP_VIEWS;
function guessStage(m) {
    if (!m) return 0;
    if (m.done) return WHOLE_ROOM;
    return Math.min(Array.isArray(m.guesses) ? m.guesses.length : 0, CROP_VIEWS - 1);
}

/* A room's picture at a stage, as the page is sent it: its address, and the
   stage, so the page knows whether it is holding a crop or the room. */
function guessPicture(day, round, image, stage) {
    return { image: imageAddress("guess", day, round, 0, image, stage >= WHOLE_ROOM ? null : stage), view: stage };
}

/* The stored picture reference an address names, or null if the deal has
   no such picture. Guess the Maze has one picture a round, so only tile 0
   exists there. */
function imageRefAt(deal, game, round, tile) {
    const r = deal && Array.isArray(deal.rounds) ? deal.rounds[round] : null;
    if (!r) return null;
    if (game === "odd") {
        const t = Array.isArray(r.tiles) ? r.tiles[tile] : null;
        return t && typeof t.image === "string" && t.image ? t.image : null;
    }
    if (game === "guess") return tile === 0 && typeof r.image === "string" && r.image ? r.image : null;
    return null;
}

/* Whether `sig` is the signature for this picture, compared in constant
   time so the comparison cannot be timed a character at a time. */
function imageSigMatches(game, day, round, tile, image, sig, view) {
    if (typeof sig !== "string" || typeof image !== "string") return false;
    const want = Buffer.from(imageSig(game, day, round, tile, image, view));
    const got = Buffer.from(sig);
    return got.length === want.length && crypto.timingSafeEqual(got, want);
}

/* What the page is sent: the pictures and, for Guess, the five names — and
   nothing that says which is right. Odd One Out's `odd` flags and both
   games' maze names and ids stay on the server until a move has been
   judged. Built field by field rather than by deleting the secret ones, so
   a field added to a stored round later is private until somebody decides
   otherwise.

   Each picture goes out as its deal-image address (see above), never as
   the stored reference. `day` is required for that, and a call without
   one THROWS rather than quietly falling back to the raw references — a
   caller that forgot the day would otherwise be the leak this closes.

   ONE ROUND AT A TIME (30 Sept 2026). This used to send every round's
   pictures in the deal reply, before the day's clock had started — so a
   player could open all five rounds' pictures from the network tab, work
   each one out at leisure, then press start and answer every round at the
   one-second floor for nearly the whole speed bonus. Now `upTo` says how
   many rounds are handed out (the rest go as null, so the page still knows
   how many rounds the day has), and the callers hand out round r+1 only in
   the reply that ends round r — round 0 in the reply to the start — and in
   a deal reply only the rounds the server's record says this player has
   reached (reachedOf, below). publicRound is one round, for those replies.
   Guess the Maze's room r+1 waits for the player to ask for it instead,
   which starts its clock (THE ANSWER SCREEN IS NOT ON THE CLOCK in _speed.js).

   WHAT THIS DID NOT STOP was a player who played the day through signed
   out first (every verdict answered, capped per network) and then again
   signed in. Signed-out verdicts went with signed-out play (10 Oct 2026),
   so every verdict is now a recorded move on one account; a second account
   is still a second account (see the top of daily-scores.js). */
function needDay(day) {
    if (typeof day !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(day)) {
        throw new Error("publicRounds needs the day, to sign the picture addresses");
    }
}

function publicRound(game, rounds, i, day, stage) {
    needDay(day);
    const r = (rounds || [])[i];
    if (!r) return null;
    if (game === "odd") {
        return { tiles: (r.tiles || []).map((t, j) => ({ image: imageAddress("odd", day, i, j, t.image) })) };
    }
    return Object.assign(guessPicture(day, i, r.image, stage || 0), { options: r.options.slice() });
}

/* `stageOf`, for Guess the Maze, says how far each room handed out has got
   (guessStage); a room with no word on it is at its first view. */
function publicRounds(game, rounds, day, upTo, stageOf) {
    needDay(day);
    const list = rounds || [];
    const n = upTo == null ? list.length : Math.max(0, Math.min(list.length, upTo));
    return list.map((r, i) => (i < n ? publicRound(game, list, i, day, stageOf ? stageOf(i) : 0) : null));
}

/* How many rounds a signed-in player's deal reply hands out, from their
   row in daily_starts (progressFor in _speed.js) and whether the day is
   filed. No row — the day not started — is none: round 0 comes with the
   start. Otherwise the rounds already over and the one in hand. A filed
   day, all of them (a day filed from a signed-out claim, while there were
   any — until 10 Oct 2026 — had no row). Pure.
   A round is over when it has a move (Odd One Out, one pick a round) or a
   finished one (Guess the Maze, up to three guesses). Guess the Maze's room
   after one that is over counts as in hand only once it has been asked for
   (`begun`; THE ANSWER SCREEN IS NOT ON THE CLOCK in _speed.js), or a deal
   read from the answer screen would hand it out with no clock running. */
function reachedOf(game, row, count, filed) {
    if (filed) return count;
    if (!row) return 0;
    const moves = (row && row.moves) || {};
    let over = 0;
    while (over < count) {
        const m = moves["r" + over];
        if (!m || (game === "guess" && !m.done)) break;
        over++;
    }
    if (game === "guess" && over > 0 && over < count && !moves["r" + over] && !(row.begun && row.begun["r" + over])) return over;
    return Math.min(count, over + 1);
}

/* The round after `round`, as the reply that ended `round` hands it out,
   with its number on it — or null when `round` was the last. */
function nextRound(game, rounds, round, day) {
    const i = round + 1;
    if (!(i < (rounds || []).length)) return null;
    return Object.assign({ round: i }, publicRound(game, rounds, i, day));
}

/* ---------------------------------------------------- the snapshot */

/* A warm container keeps the deals it has read — only a handful: today,
   the day just ended, per game — but only for MEMO_TTL_MS.

   It used to keep them for the life of the container, on the grounds that
   a deal is never edited once written. The code never edits one; a person
   can. A picture deleted from the archive mid-day leaves today's stored
   deal pointing at nothing, and the fix is to correct (or delete, so it is
   dealt again) the document in daily_deals — which every container that
   had already read the day then ignored until Netlify happened to recycle
   it, so the same day was judged against two different deals depending on
   which container answered. A minute is short enough that a correction
   reaches everybody before anyone has noticed two answers, and long enough
   that a busy day still reads the collection about once a minute per
   container rather than once a move. */
const memo = new Map();
const MEMO_MAX = 8;
const MEMO_TTL_MS = 60 * 1000;
function remember(key, doc) {
    memo.delete(key);          // re-inserted, so the oldest is still first out
    memo.set(key, { doc, at: Date.now() });
    while (memo.size > MEMO_MAX) memo.delete(memo.keys().next().value);
}
function recalled(key) {
    const hit = memo.get(key);
    if (!hit) return null;
    if (Date.now() - hit.at > MEMO_TTL_MS) { memo.delete(key); return null; }
    return hit.doc;
}

/* Every picture stored for `game` in the RECENT_DAYS days before `day`
   (4 Dec 2026, the owner's, from the bug scan: see NO PICTURE TWICE IN A
   FORTNIGHT in dealGuess). Days are "YYYY-MM-DD", so a string range picks
   them out. A day nobody opened was never dealt and holds nothing, which is
   right: nobody saw its pictures. Two containers racing to deal the same
   day read the same stored days, so they still deal the same thing. */
function recentFrom(day) {
    const d = new Date(day + "T00:00:00Z");
    d.setUTCDate(d.getUTCDate() - RECENT_DAYS);
    return d.toISOString().slice(0, 10);
}
async function recentPictures(col, game, day) {
    const docs = await col.find(
        { game, day: { $gte: recentFrom(day), $lt: day } },
        { projection: { _id: 0, "rounds.image": 1 } }
    ).toArray();
    return docs.flatMap(doc => (doc.rounds || []).map(r => r && r.image).filter(Boolean));
}

/* The day's deal: read if it was stored, dealt and stored if not.

   The CALLER decides whether the day is one a deal may be released for
   (dayIsOpen in _daily.js); this never looks at the clock, so it cannot be
   the thing that hands out tomorrow.

   A deal with no rounds is returned but NOT stored: an archive that read as
   empty is far more likely a bad moment than a real state, and storing it
   would fix the day at nothing to play. The next request deals again.

   ensureUniqueIndex throws if the index cannot be built, and that is left
   to throw: without the index two containers could each store a different
   deal for the same day, which is the whole failure being removed. */
async function dealFor(db, ensureUniqueIndex, game, day) {
    const dealer = DEALERS[game];
    if (!dealer) throw new Error("no such daily game: " + game);
    const key = game + ":" + day;
    const held = recalled(key);
    if (held) return held;

    const col = db.collection(COLLECTION);
    await ensureUniqueIndex(col, ["game", "day"]);

    let doc = await col.findOne({ game, day }, { projection: { _id: 0 } });
    if (!doc) {
        const rooms = await db.collection("rooms").find({}, { projection: ROOM_PROJECTION }).toArray();
        const recent = game === "guess" ? await recentPictures(col, game, day) : [];
        const rounds = dealer(rooms, day, (...parts) => secretSeed(day, ...parts), recent);
        if (!rounds.length) return { game, day, rounds: [] };
        const fresh = {
            game, day, rounds,
            // Which seed dealt it, for anyone reading the collection later
            // and wondering why a day looks nothing like its public seed.
            seed: process.env.SESSION_SECRET ? "secret" : "public",
            at: new Date().toISOString()
        };
        try {
            await col.insertOne(Object.assign({}, fresh));
            doc = fresh;
        } catch (e) {
            if (!(e && e.code === 11000)) throw e;
            // Somebody else stored the day first. Theirs is the deal.
            doc = await col.findOne({ game, day }, { projection: { _id: 0 } });
            if (!doc) throw e;
        }
    }
    remember(key, doc);
    return doc;
}

/* The day's deal ONLY IF IT IS ALREADY STORED — null otherwise, and never
   dealt here. For deal-image.js, which is reached by addresses a deal reply
   handed out, so the day it names has always been dealt by the time a
   genuine request arrives. Reading without dealing means no request for a
   picture, however it is made, can be what causes a day to be dealt. The
   same memo as dealFor, so a busy day's pictures cost about one read a
   minute per container rather than one per tile. */
async function storedDeal(db, game, day) {
    if (!DEALERS[game]) return null;
    const key = game + ":" + day;
    const held = recalled(key);
    if (held) return held;
    const doc = await db.collection(COLLECTION).findOne({ game, day }, { projection: { _id: 0 } });
    if (!doc) return null;
    remember(key, doc);
    return doc;
}

module.exports = {
    COLLECTION, ROUNDS, ROOM_PROJECTION, MEMO_TTL_MS, IMAGE_FUNCTION, RECENT_DAYS, recentFrom,
    secretSeed, dealOdd, dealGuess, publicRounds, publicRound, nextRound, reachedOf, dealFor, storedDeal,
    imageSig, imageAddress, imageRefAt, imageSigMatches, guessStage, guessPicture, CROP_VIEWS, WHOLE_ROOM,
    _forgetMemo: () => memo.clear()      // for the tests only
};
