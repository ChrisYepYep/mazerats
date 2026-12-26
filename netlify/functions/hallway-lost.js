/* /.netlify/functions/hallway-lost — Lost Property: what's lost, where, the
   clock, and the weekly board (8 Nov 2026, the owner's: a 15-minute limit to
   find each thing and a score, with a leaderboard; then "Server should pick ...
   i don't want people ruining it with exploits", and guests on the board as
   "Visitor 001" etc., "randomly generated though, not going up from 1").

   GET [X-Hallway-Visitor: token]  this week's board: the top 20, and your own row.
                                (?v=token too, from pages older than 9 Nov.)
                                { week, from, to, rows: [...], me }
   POST {act: "start", v?}      hustle asks you to find something. THIS picks
                                the thing and its spot from the published map's
                                spots, preferring things you haven't found, and
                                starts the clock on its own time. One search
                                open per player; asked again while it's still
                                open, it hands back that one, clock running
                                (resumed: true). Once it's over, a new one.
                                { k, spot: {level, x, y}, left, limit, hints, swapsLeft, ducksLeft, v? }
                                Since 29 Nov 2026 only ducks and Habloon coins
                                go missing: a duck you haven't handed in while
                                there are any, then only coins (choose()).
                                A start also says `shelf`: every duck handed
                                in so far, for a page whose shelf missed one.
   POST {act: "swap", v?}       "ask for a different one": another thing, on
                                the same clock, MAX_SWAPS times a search; then
                                409 { noSwaps: true }.
   POST {act: "hint", v?}       a clue was asked for: counted here. { hints }
   POST {act: "found", k, at: {level, x, y}, v?}
                                you handed it in at the desk (posted at the
                                desk since 15 Nov 2026, not on picking it up).
                                Not in the search's first HANDIN_MIN_SECS:
                                409 { closed: true, wait: ms }, the search
                                kept open. Only the thing this search
                                was sent for, only at the spot this function
                                put it, only once; the points are worked out
                                here from its own clock and its own count of
                                clues.
                                Asked again (the answer was lost on its way),
                                it gets the first answer back with repeat:
                                true, and nothing is counted twice.
   POST {act: "cancel", v?}     you left the Hallway: the search ends, no
                                points and no miss (his: come back and ask
                                hustle again).

   WHO. Signed in with a nickname: the player, under their nickname, as the
   daily games are. Anybody else (signed out, or signed in with no nickname
   yet) plays as a Visitor: a token this function signs, holding a random id
   and a random number, shown as "Visitor 042". A number is drawn at random
   from those no Visitor has (three digits while any are free, then four),
   so the numbers say nothing about how many came before. New Visitors are
   capped per network per hour (NEW_PER_HOUR); a browser keeps its token.

   WHAT'S STILL TAKEN ON TRUST. The page has to be told where the thing is to
   draw it, so a script could read the spot and post a find. What it can't do
   is choose an easy thing (a swap or a fresh start doesn't restart the clock,
   and swaps are few), see the spot before the clock starts, skip the
   clue count (clues are counted here), find
   something it wasn't sent for, or put more than DAY_CAP finds a day on the
   board. Since 15 Nov 2026 it can't post a find in a search's first
   minute (HANDIN_MIN_SECS, two minutes until 1 Dec 2026, the owner's answer to the scan's finding 7):
   the desk is closed until then, which the page tells the player only if
   they get there early.

   POINTS: 100 for finding it at all, up to 900 more for speed (all of it at
   once, none at the 15-minute limit), and 150 for each of the three clues you
   didn't need: 1430 at most.

   One row per player per week in `hallway_lost`; the open search in
   `hallway_lost_open`; what each has found, for choosing, in
   `hallway_lost_seen`; Visitor numbers in `hallway_lost_visitors`. */
const crypto = require("crypto");
const { getDb, ensureUniqueIndex, ensureTtlIndex } = require("./_db");
const { playerFrom, signToken, verifyToken } = require("./_player");
const { SECURITY_HEADERS } = require("./_headers");
const { writeRefusal, withoutBanned, netHashFor } = require("./_bans");
const { publicLists } = require("./_publicid");
const { publishedMap, standableOn, pickUpFrom, _reset: resetMap } = require("./_hallway-map");
const THINGS = require("./_hallway-lost-things.json");

const COLLECTION = "hallway_lost";
/* every search, as it goes, for the Warren's Hallway section (30 Nov 2026; _hallway-search-log.js) */
const LOG = require("./_hallway-search-log");
// The log's calls, doing nothing: for the owner's own searches (see quiet, in the handler).
const QUIET_LOG = Object.fromEntries(Object.keys(LOG).filter(k => typeof LOG[k] === "function").map(k => [k, async () => {}]));
const LIMIT_SECS = 15 * 60;
const GRACE_SECS = 20;          // the page's clock and this one can differ by a few seconds; sent as `grace` with `left` (scan 18 Nov evening), so the page can keep the same clock while a find is carried
const MIN_SECS = 20;
const START_WAIT_MS = 3000;     // a new search's clock starts 3 seconds after hustle names the thing, so it can be read first (30 Nov 2026, his)
const HANDIN_MIN_SECS = 60;     // the desk takes nothing in a search's first minute (15 Nov 2026, the owner's; two minutes until 1 Dec 2026, his call)
const DAY_CAP = 20;
const TOP = 20;
const MAX_BODY = 2048;
const NEW_PER_HOUR = 10;
const MAX_SWAPS = 2;            // "ask for a different one", per search (9 Nov scan, finding 2)
const VISITOR_AUDIENCE = "mazerats-hallway-visitor";
const ID = /^[\w .:'-]{1,60}$/;

const json = (statusCode, data) => ({ statusCode, headers: { ...SECURITY_HEADERS, "Cache-Control": "no-store" }, body: JSON.stringify(data) });

function sameOrigin(event) {
    const h = event.headers || {};
    const origin = h.origin || h.Origin;
    if (!origin) return true;
    const host = h["x-forwarded-host"] || h.host || h.Host || "";
    try { return new URL(origin).host === host; } catch (e) { return false; }
}

/* The week a time falls in: Monday to Sunday, UTC, named by its Monday. */
function weekOf(ms) {
    const d = new Date(ms), day = (d.getUTCDay() + 6) % 7, mon = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - day);
    const iso = t => new Date(t).toISOString().slice(0, 10);
    return { week: iso(mon), from: iso(mon), to: iso(mon + 6 * 864e5) };
}

/* The points for a find taking `secs`, with `hints` clues asked for. */
function pointsFor(secs, hints) {
    const s = Math.max(MIN_SECS, secs);
    if (s > LIMIT_SECS + GRACE_SECS) return 0;
    const speed = Math.max(0, 1 - Math.min(s, LIMIT_SECS) / LIMIT_SECS);
    return Math.round((100 + 900 * speed) / 10) * 10 + 150 * Math.max(0, 3 - Math.max(0, hints | 0));
}

/* ---- the spots: the published map's, as the editor's Lost Property tab saves them ----
   map.lostSpots: [{ level, x, y, skip: [k...] }], level a floor's id; the first
   spots were [floorName, x, y]. Basement floors never count. Kept for a minute.
   A spot nobody can pick up is never dealt (9 Nov scan, Hallway content finding 1: G 96,-8 was under a table with a chair on every side,
   so every search sent there could only end as a miss): it has to be standable, or have a free tile beside it, by the same rule as the
   page's reachFrom (live-lost.js), worked out from the map here (_hallway-map.js pickUpFrom). So a map edit can't make another one. */
const OLD_SPOTS = [["Ground", 58, 46], ["Ground", 75, 15], ["Ground", 83, 15], ["Ground", 91, 15], ["Floor 1", 71, -10], ["Floor 1", 151, -16], ["Floor 2", 60, -21], ["Ground", 94, -7], ["Ground", 73, 3], ["Ground", 86, 3], ["Floor 1", 36, -1], ["Floor 2", 20, 15], ["Floor 2", 26, 5], ["Floor 2", 26, 8], ["Ground", 78, 2], ["Ground", 67, 0], ["Floor 1", 83, -12], ["Ground", 71, 4], ["Ground", 74, 15], ["Ground", 82, 15], ["Ground", 84, 5], ["Ground", 58, 38]];
function spotsOf(map) {
    if (!map) return [];                // no map to be read just now: nothing is dealt (10 Nov scan, server finding 3), never the old fixed spots
    const levels = map && Array.isArray(map.levels) ? map.levels.filter(q => q && typeof q === "object") : [], out = [], frees = new Map();      // a null floor threw on every start (15 Nov scan, finding 9)
    const list = map && Array.isArray(map.lostSpots) ? map.lostSpots : OLD_SPOTS;
    for (const s of list) {
        const raw = Array.isArray(s) ? { name: s[0], x: s[1], y: s[2] } : s;
        if (!raw || !Number.isInteger(raw.x) || !Number.isInteger(raw.y)) continue;
        if (raw.noReach) continue;            // the editor found nobody can get there (10 Nov scan, server finding 10)
        const l = levels.length ? levels.find(q => raw.level != null ? q.id === raw.level : q.name === raw.name) : null;      // null goes by name, as the page does
        if (levels.length && (!l || l.k < 0)) continue;
        if (l) { if (!frees.has(l)) frees.set(l, standableOn(map, l)); if (!pickUpFrom(map, l, raw.x, raw.y, frees.get(l)).length) continue; }
        out.push({ level: l ? l.id : null, name: l ? l.name : raw.name, x: raw.x, y: raw.y, skip: Array.isArray(raw.skip) ? raw.skip.map(String) : [] });
    }
    return out;
}
/* worked out once per map read (publishedMap keeps one for a minute), not on every start */
let spotMemo = { map: undefined, spots: [] };
const liveSpots = async () => { const m = await publishedMap(); if (!m) return []; if (spotMemo.map !== m) spotMemo = { map: m, spots: spotsOf(m) }; return spotMemo.spots; };
/* COVERED AT CHRISTMAS (24 Dec 2026, the bug scan). With the Hallway's Christmas on, these are behind a tree, presents or tinsel: nothing put
   there shows enough to be found, and the owner's ticks were measured without them. Never dealt while it's on. Named by place, so once a spot is
   moved its line here does nothing; a spot added since is measured both ways by the editor (lost-editor.js measure). */
const XMAS_COVERED = [["F1", 19, 27], ["F2", 176, -19], ["F3", 133, -31]];
const uncovered = (spots, xmas) => { if (!xmas) return spots; const open = spots.filter(s => !XMAS_COVERED.some(([l, x, y]) => s.level === l && s.x === x && s.y === y)); return open.length ? open : spots; };
const sameSpot = (a, b) => !!a && !!b && a.x === b.x && a.y === b.y && (a.level === b.level || a.level === null || b.level === null);

/* What to send them for (29 Nov 2026, his: "Only Habloon coins and ducks are hidden" and "NO coins until a player has found every duck"):
   - while any duck is still to be found, a duck they haven't handed in, never the one they were just sent for (unless it's the last one
     and this is a fresh start, not a swap), at a spot that suits it (skip lists the things that don't show well there). If no spot suits
     any of the ducks left, any spot will do: a duck is never held back by the skip lists.
   - once every duck is in, only coins: copper 60, silver 30, gold 10 in a hundred, the same kind as last time allowed (a swap moves it to
     another spot instead), at a spot that suits it.
   { k, spot } or null. `swap`: this is "ask for a different one", so it has to differ from `notK` (a duck) or `notSpot` (a coin). */
const DUCKS = THINGS.filter(t => t.kind === "duck"), COINS = THINGS.filter(t => t.kind === "coin");
const COIN_WEIGHT = { copper: 60, silver: 30, gold: 10 };
const ducksLeft = seen => DUCKS.filter(t => !seen.has(t.k)).length;
function choose(spots, seen, notK, swap, notSpot) {
    const r = n => crypto.randomInt(n);
    const shuffle = list => list.map(x => [r(1e9), x]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
    const left = DUCKS.filter(t => !seen.has(t.k));
    if (left.length) {
        let pool = left.filter(t => t.k !== notK); if (!pool.length && !swap) pool = left;
        if (!pool.length || !spots.length) return null;
        for (const t of shuffle(pool)) { const fit = spots.filter(s => !s.skip.includes(t.k)); if (fit.length) return { k: t.k, spot: fit[r(fit.length)] }; }
        const t = pool[r(pool.length)]; return { k: t.k, spot: spots[r(spots.length)] };
    }
    if (!COINS.length || !spots.length) return null;
    const total = COINS.reduce((s, t) => s + (COIN_WEIGHT[t.coin] || 0), 0);
    let n = r(total), coin = COINS[0]; for (const t of COINS) { n -= COIN_WEIGHT[t.coin] || 0; if (n < 0) { coin = t; break; } }
    let fit = spots.filter(s => !s.skip.includes(coin.k)); if (!fit.length) fit = spots;
    if (swap && notSpot) { const other = fit.filter(s => !sameSpot(s, notSpot)); if (other.length) fit = other; else { const any = spots.filter(s => !sameSpot(s, notSpot)); if (!any.length) return null; fit = any; } }
    return { k: coin.k, spot: fit[r(fit.length)] };
}

/* ---- Visitors ---- */
function signVisitor(v, n) {
    if (!process.env.SESSION_SECRET) return null;
    // Its own key (13 Dec 2026, the bug scan: ONE KEY PER KIND OF TOKEN in _player.js).
    return signToken("visitor", { v, n }, { audience: VISITOR_AUDIENCE });
}
function readVisitor(token) {
    if (!token || typeof token !== "string" || token.length > 400 || !process.env.SESSION_SECRET) return null;
    try {
        // Or SESSION_SECRET itself, for a Visitor from before (verifyToken's LEGACY): it has no expiry, and keeps its number.
        const c = verifyToken("visitor", token, { audience: VISITOR_AUDIENCE, algorithms: ["HS256"] });
        return c && typeof c.v === "string" && /^[a-f0-9]{16}$/.test(c.v) && Number.isInteger(c.n) && c.n >= 0 ? { v: c.v, n: c.n } : null;
    } catch (e) { return null; }
}
const visitorName = n => "Visitor " + String(n).padStart(n < 1000 ? 3 : 4, "0");
const OPEN_TTL_DAYS = 2;
let capsIndex = false, tidyIndexes = false;
async function newVisitor(db, event) {
    const net = netHashFor(event), hour = Math.floor(Date.now() / 3600000);
    if (net) {
        try {
            const caps = db.collection(COLLECTION + "_caps");
            if (!capsIndex) { capsIndex = true; await caps.createIndex({ at: 1 }, { expireAfterSeconds: 2 * 3600 }).catch(() => {}); }      // once per warm instance, not every new Visitor (15 Nov scan, finding 10)
            const r = await caps.findOneAndUpdate({ _id: net + ":" + hour }, { $inc: { n: 1 }, $setOnInsert: { at: new Date(hour * 3600000) } }, { upsert: true, returnDocument: "after" });
            const doc = r && r.value !== undefined ? r.value : r;
            if (doc && doc.n > NEW_PER_HOUR) return "busy";
        } catch (e) { console.error("hallway-lost: couldn't count new visitors", e); }
    }
    const v = crypto.randomBytes(8).toString("hex"), n = await drawNumber(db, v);
    return n ? { v, n } : null;
}
/* (9 Nov scan, finding 3) Numbers used to be held for all time, and drawn by trial: 30 tries at three digits, then 10 at four. Past the
   first ~1000 Visitors every new one cost 30 failed inserts, and the whole space ran out at about 9,900, locking every signed-out player
   out of Lost Property for good. Now it's a few tries per size and then a bigger size, and a size found full is skipped for a while on
   this instance. (From then until 3 Dec 2026 a number also came back after 56 idle days, which the next note undoes.) */
/* NUMBERS ARE NEVER REUSED (3 Dec 2026, the owner's: "visitor's stay on the scoreboard, we just remove any data attached to it after 60
   days if non-active; visitor number's can't be used by different users"). The number's row has no expiry now, so a number is only ever
   one Visitor's and the board's "Visitor 123" always means the same person; a Visitor coming back after any time keeps theirs. What they've
   found (the _seen row) still goes VISITOR_IDLE_DAYS after their last find. The old TTL index on the numbers is dropped once per warm
   instance. A sixth digit is there for when five run out. */
const VISITOR_IDLE_DAYS = 60, TRIES = 6, SIZES = [[1, 1000], [1000, 10000], [10000, 100000], [100000, 1000000]], fullUntil = new Map();
let visitorIndexes = false;
async function visitorsCol(db) {
    const col = db.collection(COLLECTION + "_visitors");
    await ensureUniqueIndex(col, ["n"]);
    if (!visitorIndexes) {
        visitorIndexes = true;
        try {
            const ttl = (await col.indexes()).find(i => i.expireAfterSeconds != null);
            if (ttl) await col.dropIndex(ttl.name);
        } catch (e) { console.error("hallway-lost: visitors' old TTL index", e); }
        await col.createIndex({ v: 1 }).catch(() => {});
    }
    return col;
}
async function drawNumber(db, v) {
    const col = await visitorsCol(db), now = Date.now();
    for (let s = 0; s < SIZES.length; s++) {
        if ((fullUntil.get(s) || 0) > now && s < SIZES.length - 1) continue;
        for (let i = 0; i < TRIES; i++) {
            const n = crypto.randomInt(SIZES[s][0], SIZES[s][1]);
            try { await col.insertOne({ n, v, at: new Date() }); return n; }
            catch (e) { if (!(e && e.code === 11000)) throw e; }
        }
        fullUntil.set(s, now + 10 * 60e3);
    }
    return 0;
}
/* a Visitor starting a search: `at` notes when they last played; a number whose row is gone (only ever by hand) gets a new one */
async function keepVisitor(db, had) {
    const col = await visitorsCol(db), r = await col.findOneAndUpdate({ v: had.v, n: had.n }, { $set: { at: new Date() } }, { returnDocument: "after" });
    const doc = r && r.value !== undefined ? r.value : r;
    if (doc) return { kept: true, v: had.v, n: had.n };
    const n = await drawNumber(db, had.v);
    return n ? { v: had.v, n } : null;
}

/* A GUEST'S DUCKS FOLLOW THEM IN (29 Nov 2026 launch scan, his approval). Played as a Visitor, then signed in: the shelf came with them
   (progress.js) but what the server had counted as found didn't, so hustle sent them for ducks already on it. On a signed-in start, the
   Visitor this browser sends (its own signed token, so nobody else's id can be named) has its found list added to the account's. A
   Visitor's finds go into one account only: the first to take them (`foldedInto`), so a token passed round can't fill other accounts. */
async function foldVisitor(db, pid, tok) {
    const had = readVisitor(tok); if (!had) return;
    const seenCol = db.collection(COLLECTION + "_seen"), vid = "visitor:" + had.v;
    const vrow = await seenCol.findOne({ playerId: vid }, { projection: { _id: 0, ks: 1, foldedInto: 1 } });
    if (!vrow || !Array.isArray(vrow.ks) || !vrow.ks.length || (vrow.foldedInto && vrow.foldedInto !== pid)) return;
    const claim = await seenCol.updateOne({ playerId: vid, foldedInto: { $in: [null, pid] } }, { $set: { foldedInto: pid } });
    if (!claim.matchedCount) return;
    /* no `at` on a player's row: theirs never expires (below) */
    await seenCol.updateOne({ playerId: pid }, { $addToSet: { ks: { $each: vrow.ks.filter(k => typeof k === "string" && ID.test(k)).slice(0, 400) } }, $unset: { at: "" } }, { upsert: true });
}

/* A GUEST'S SEARCH FOLLOWS THEM IN TOO (30 Nov 2026 scan, his approval: item 36). Started as a Visitor, signed in, then handed in: the search
   was filed under the Visitor and the desk looked under the account, so it was "Not counted". On any ask from a signed-in player with no
   search running of their own, the search still running under the Visitor this browser sends (its own signed token) moves to the account,
   on its own clock, clues and swaps. Taken off the Visitor in one step (findOneAndDelete), so it can only ever move once.
   ONLY ONE STARTED BEFORE THIS SIGN-IN (1 Dec 2026, the owner's; bug scan hallway-server #1). A signed-in player could start several
   searches signed out, see where each was, and send the token of the easiest: a free re-roll. Now the search must have begun (its clock
   start less the START_WAIT_MS lead-in) before this session was signed (`iat`, whole seconds, so up to a second's slack). A real guest
   who signs in mid-search always meets this; a search started on a Visitor token after the session began stays the Visitor's, and the
   player simply has no search. A session that can't say when it began carries nothing. */
async function carrySearch(db, opens, pid, pname, tok, now, iat) {
    const had = readVisitor(tok); if (!had) return;
    if (typeof iat !== "number" || !Number.isFinite(iat)) return;
    const live = now - (LIMIT_SECS + GRACE_SECS) * 1000, signedBy = (iat + 1) * 1000 + START_WAIT_MS;
    const mine = await opens.findOne({ playerId: pid }, { projection: { _id: 0, t0: 1 } });
    if (mine && mine.t0 > live) return;      // their own search is on: that one stands
    const waiting = await opens.findOne({ playerId: "visitor:" + had.v }, { projection: { _id: 0, t0: 1 } });
    if (!waiting || !(waiting.t0 > live) || !(waiting.t0 < signedBy)) return;      // run out, or started after the sign-in: it stays the Visitor's
    const gone = await opens.findOneAndDelete({ playerId: "visitor:" + had.v, t0: { $gt: live, $lt: signedBy } });
    const v = gone && (gone.value !== undefined ? gone.value : gone); if (!v || !v.k || !v.spot) return;
    const row = { k: v.k, spot: v.spot, t0: v.t0, hints: v.hints || 0, swaps: v.swaps || 0, cancelled: v.cancelled || 0, at: v.at || new Date(v.t0) };
    await opens.updateOne({ playerId: pid }, { $set: { playerId: pid, ...row } }, { upsert: true });
    await LOG.logMove(db, "visitor:" + had.v, pid, pname, v.t0);
    /* And the guest's finds with it (1 Dec 2026, the bug scan): they were folded in only on a signed-in start, so a guest who signed
       in carrying a duck and went straight to the desk was told how many ducks were left without the ones found as a guest. */
    await foldVisitor(db, pid, tok).catch(e => console.error("hallway-lost: guest's finds", e));
}

/* A SIGNED-IN PLAYER'S RECORD, ADDED TO HERE (29 Nov 2026 launch scan, his approval). Their Lost Property record (hallway_progress
   lost.points, best, streak = how many brought back, coins by kind) was sent by the page as running totals, and the server keeps the
   larger: with two tabs open each added its own finds to what it had read, so one tab's finds were lost. Now each hand-in is added here,
   on the server's own count, the moment it's taken, as the page shows it (points only when they count: none late or past the day's cap).
   The page's totals still merge by "the larger wins", so they can never take this down, and never double it: the page saves after the
   desk's answer, by which time this is in. Since 1 Dec 2026 (the owner's) the page's totals are taken only on an account's first Lost
   Property save (a guest's browser coming in at sign-in); after that this count alone stands (hallway-progress.js mergeInto). `rev` goes up too, so a progress save that read the row before this retries rather than
   writing over it (hallway-progress.js). A failure here is logged, never the hand-in's: the board has it. */
const COIN_KS = ["CF_1_coin_bronze", "CF_5_coin_silver", "CF_10_coin_gold"];
/* The thing goes on the shelf here too (26 Dec 2026): only the page put it there, after the answer, so an answer lost on its way left the
   duck off the shelf for good, never to be sent for again. */
async function recordAdd(db, pid, k, points) {
    const inc = { "lost.streak": 1, rev: 1, ...(points > 0 ? { "lost.points": points } : {}), ...(COIN_KS.includes(k) ? { ["lost.coins." + k]: 1 } : {}) };
    const u = { $inc: inc, ...(points > 0 ? { $max: { "lost.best": points } } : {}), $addToSet: { "lost.shelf": k }, $set: { updatedAt: new Date().toISOString() } };
    const prog = db.collection("hallway_progress");
    try {
        try { await prog.updateOne({ playerId: pid }, u, { upsert: true }); }
        catch (e) { if (!(e && e.code === 11000)) throw e; await prog.updateOne({ playerId: pid }, u); }      // made at the same moment by a progress save: add to that one
    } catch (e) { console.error("hallway-lost: couldn't add to the player's record", e); }
}

/* Who's playing: { id, name, token? } — a nicknamed player, or a Visitor (minted if `mint`). */
async function whoIs(db, event, body, mint) {
    const player = playerFrom(event);
    if (player) {
        const row = await db.collection("players").findOne({ id: String(player.id) }, { projection: { _id: 0, nick: 1 } });
        if (row && typeof row.nick === "string" && row.nick) {
            if (mint) await foldVisitor(db, String(player.id), body && body.v).catch(e => console.error("hallway-lost: guest's finds", e));
            return { id: String(player.id), name: row.nick, player: true };
        }
    }
    const had = readVisitor(body && body.v);
    if (had && mint) {
        const again = await keepVisitor(db, had);
        /* (10 Nov scan, server finding 19) no number to be had: not the old one, which may be another Visitor's now */
        if (!again) return null;
        if (!again.kept) { const token = signVisitor(again.v, again.n); if (!token) return null; return { id: "visitor:" + had.v, name: visitorName(again.n), player: false, token }; }
    }
    if (had) return { id: "visitor:" + had.v, name: visitorName(had.n), player: false };
    if (!mint) return null;
    const made = await newVisitor(db, event);
    if (made === "busy") return "busy";
    if (!made) return null;
    const token = signVisitor(made.v, made.n);
    if (!token) return null;
    return { id: "visitor:" + made.v, name: visitorName(made.n), player: false, token };
}

let boardIndex = false;
async function board(db, wk, meId) {
    const col = db.collection(COLLECTION);
    /* (10 Nov scan, server finding 11) the board's read and sort, by week, without scanning every week ever */
    if (!boardIndex) { boardIndex = true; await col.createIndex({ week: 1, points: -1, best: -1, at: 1 }).catch(e => console.error("hallway-lost: board index", e)); }
    const raw = await col.find({ week: wk.week, points: { $gt: 0 } }, { projection: { _id: 0, playerId: 1, name: 1, points: 1, finds: 1, best: 1 } }).sort({ points: -1, best: -1, at: 1 }).limit(TOP + 15).toArray();
    const rows = raw.map(r => ({ id: r.playerId, name: r.name || "", points: r.points, finds: r.finds || 0, best: r.best || 0 }));
    const isVisitor = r => String(r.id).startsWith("visitor:");
    const [players] = await withoutBanned(db, [rows.filter(r => !isVisitor(r))]);
    const keep = new Set(players.map(r => r.id)), kept = rows.filter(r => isVisitor(r) || keep.has(r.id)), top = kept.slice(0, TOP);
    let me = null;
    if (meId) {
        const mine = await col.findOne({ playerId: meId, week: wk.week }, { projection: { _id: 0, points: 1, finds: 1, best: 1, name: 1 } });
        if (mine && mine.points > 0) {
            /* ranked as the board is (9 Nov scan, finding 9): on it, your place in it; below it, the players above you the board would
               show, so banned players (and players with no nickname, whom the board leaves off too) don't push you down */
            const at = top.findIndex(r => r.id === meId);
            let rank;
            if (at >= 0) rank = at + 1;
            else {
                const ups = await col.find({ week: wk.week, points: { $gt: mine.points } }, { projection: { _id: 0, playerId: 1 } }).limit(5000).toArray();
                const upRows = ups.map(r => ({ id: r.playerId })), upVisitors = upRows.filter(isVisitor).length;
                const [upPlayers] = await withoutBanned(db, [upRows.filter(r => !isVisitor(r))]);
                rank = upVisitors + upPlayers.length + 1;
            }
            me = { name: mine.name || "", points: mine.points, finds: mine.finds || 0, best: mine.best || 0, rank };
        }
    }
    const [pub] = await publicLists(db, [top.filter(r => !isVisitor(r)).map(r => ({ ...r }))]);
    const pubById = new Map(top.filter(r => !isVisitor(r)).map((r, i) => [r.id, pub[i]]));
    /* each player under the nickname they have now, not the one they had at their last find (10 Nov scan, server finding 12) */
    const nickIds = top.filter(r => !isVisitor(r)).map(r => String(r.id)).concat(me && meId && !isVisitor({ id: meId }) ? [String(meId)] : []), nicks = new Map();
    if (nickIds.length) { try { for (const p of await db.collection("players").find({ id: { $in: nickIds } }, { projection: { _id: 0, id: 1, nick: 1 } }).toArray()) if (typeof p.nick === "string" && p.nick) nicks.set(String(p.id), p.nick); } catch (e) { console.error("hallway-lost: nicknames", e); } }
    if (me && nicks.has(String(meId))) me.name = nicks.get(String(meId));
    const out = top.map((r, i) => isVisitor(r) ? { name: r.name, points: r.points, finds: r.finds, best: r.best, id: null, avatar: null, visitor: true, rank: i + 1 } : { ...pubById.get(r.id), name: nicks.get(String(r.id)) || r.name, rank: i + 1 });
    return { ...wk, rows: out, me };
}

async function handler(event) {
    if (event.httpMethod !== "GET" && event.httpMethod !== "POST") return json(405, { error: "Method not allowed" });
    if (event.httpMethod === "POST") {
        if (!sameOrigin(event)) return json(403, { error: "Not from this site" });
        if (String(event.body || "").length > MAX_BODY) return json(413, { error: "Too large" });
    }
    let db;
    try { db = await getDb(); } catch (e) { console.error("hallway-lost: database connection failed", e); return json(503, { error: "Database connection failed" }); }
    const now = Date.now(), wk = weekOf(now);

    if (event.httpMethod === "GET") {
        try {
            /* the Visitor's token in a header, not the address, where request logs keep it (9 Nov scan, finding 11); the old ?v= is no
               longer read (1 Dec 2026): no page from before then can still be open */
            const h = event.headers || {}, tok = h["x-hallway-visitor"] || h["X-Hallway-Visitor"];
            const who = await whoIs(db, event, { v: tok }, false);
            return json(200, await board(db, wk, who && who !== "busy" ? who.id : null));
        } catch (e) { console.error("hallway-lost: board read failed", e); return json(500, { error: "Couldn't read the board" }); }
    }

    let body;
    try { body = JSON.parse(event.body || "{}"); } catch (e) { return json(400, { error: "Invalid request body" }); }
    if (!body || typeof body !== "object" || Array.isArray(body)) return json(400, { error: "Invalid request body" });
    const act = body.act;
    if (!["start", "swap", "hint", "found", "cancel"].includes(act)) return json(400, { error: "Invalid request" });
    const k = typeof body.k === "string" && ID.test(body.k) ? body.k : null;
    if (act === "found" && (!k || !body.at || typeof body.at !== "object")) return json(400, { error: "Invalid request" });

    const player = playerFrom(event);
    /* banned players and networks, revoked sessions: the games' gate (a Visitor has no account, so only the network counts) */
    /* only while the Hallway is open, or for an admin walking it before then (10 Nov scan, server finding 7: _hallway-open.js) */
    const open = await require("./_hallway-open").hallwayOpen(db, event);
    if (open === null) return json(503, { error: "Couldn't save just now" });
    if (!open) return json(403, { error: "The Hallway isn't open yet" });
    const refusal = await writeRefusal(db, event, player ? player.id : null, { game: true });
    if (refusal) return refusal;

    let who;
    try { who = await whoIs(db, event, body, act === "start"); } catch (e) { console.error("hallway-lost: who", e); return json(503, { error: "Couldn't start just now" }); }
    if (who === "busy") return json(429, { error: "Too many new visitors from here just now. Try again later." });
    if (!who) return json(act === "start" ? 503 : 409, { error: act === "start" ? "Couldn't start just now" : "No search open" });

    /* The owner's own searches are not logged (30 Nov 2026, his; see _not-tracked.js): signed in as his Discord-linked ChrisYepYep
       account (by id, never by name or network), the search log is skipped. The game itself (finds, points, hunts) is kept as for anybody. */
    const NT = require("./_not-tracked");
    const quiet = await NT.isNotTracked(db, event, who.id);
    const log = quiet ? QUIET_LOG : LOG;
    /* WHOSE RECORD A HAND-IN GOES ON (18 Dec 2026, the bug scan): the signed-in account's, nickname or not. With no nickname they play as a
       Visitor, and only a nicknamed player's record was added to, so their points, best, count and coins stopped at the first hand-in (the
       page's own totals are taken once: hallway-progress.js). The board row, the search and the found list stay the Visitor's. A nickname
       chosen later brings over only which things were found (foldVisitor), never totals, so nothing counts twice. A banned account or an
       ended session was refused above (writeRefusal), as for anybody signed in. */
    const acct = player ? String(player.id) : null;
    const id = who.id, opens = db.collection(COLLECTION + "_open"), col = db.collection(COLLECTION), seenCol = db.collection(COLLECTION + "_seen");
    /* The search a hand-in took off the open list, until its board row is written (1 Dec scan): see the catch at the end. */
    let taken = null, boardDone = false;
    try {
        await ensureUniqueIndex(opens, ["playerId"]);
        await ensureUniqueIndex(col, ["playerId", "week"]);
        await ensureUniqueIndex(seenCol, ["playerId"]);
    } catch (e) { console.error("hallway-lost: unique index unavailable", e); return json(503, { error: "Couldn't save just now" }); }
    /* signed in mid-search: the Visitor's search comes with them (carrySearch, 30 Nov 2026) */
    if (who.player) await carrySearch(db, opens, id, who.name, body.v, now, player && player.iat).catch(e => console.error("hallway-lost: guest's search", e));
    /* (15 Nov scan, server finding 10) rows nobody tidied: an open search goes OPEN_TTL_DAYS after its start, and what a player has found
       VISITOR_IDLE_DAYS after a Visitor's last find. Once per warm instance. */
    if (!tidyIndexes) {
        tidyIndexes = true;
        await opens.createIndex({ at: 1 }, { expireAfterSeconds: OPEN_TTL_DAYS * 86400 }).catch(e => console.error("hallway-lost: open searches' TTL index", e));
        await ensureTtlIndex(db, seenCol, "at", VISITOR_IDLE_DAYS * 86400).catch(e => console.error("hallway-lost: seen TTL index", e));
    }

    try {
        /* (9 Nov scan, finding 2) Re-rolling was free: start and swap each put a new thing at a new spot on a new clock, so a script could
           roll until the spot was a step away. Now the clock is the search's, not the thing's: a swap keeps it running, and there are only
           MAX_SWAPS of them a search (counted on the open row); a start while a search is still open hands back that same search, on its
           own clock, rather than a fresh one. */
        if (act === "start" || act === "swap") {
            const was = await opens.findOne({ playerId: id }, { projection: { _id: 0, k: 1, spot: 1, t0: 1, hints: 1, swaps: 1, cancelled: 1 } });
            const live = was && was.t0 && now - was.t0 <= (LIMIT_SECS + GRACE_SECS) * 1000 ? was : null;
            /* what they've handed in: ducks first, then coins (29 Nov 2026). ducksLeft goes back with every search, so the page knows which */
            const seenRow = await seenCol.findOne({ playerId: id }, { projection: { _id: 0, ks: 1, foldedInto: 1 } }), seen = new Set((seenRow && seenRow.ks) || []);
            const answer = (o, extra) => { const out = { k: o.k, spot: o.spot, left: Math.max(0, LIMIT_SECS * 1000 - (now - o.t0)), limit: LIMIT_SECS, grace: GRACE_SECS, name: who.name, hints: o.hints || 0, swapsLeft: Math.max(0, MAX_SWAPS - (o.swaps || 0)), ducksLeft: ducksLeft(seen), ...(extra || {}) }; if (who.token) out.v = who.token; return json(200, out); };
            /* The ducks they've handed in, from the row just read (26 Dec 2026): the page adds any its shelf is missing.
               A Visitor's not once they've been taken into an account, unless it's this one, or they'd land on whoever uses this browser next.
               Signed in with no nickname they play as the Visitor, so its list is what they're dealt from, and what's on it is never sent for again */
            const onShelf = () => !who.player && seenRow && seenRow.foldedInto && seenRow.foldedInto !== acct ? [] : DUCKS.filter(t => seen.has(t.k)).map(t => t.k);
            if (act === "swap" && (!live || live.cancelled)) return json(409, { error: "No search open" });
            /* a search given up is taken up again on its own clock, the same thing at the same spot (10 Nov scan, server finding 4: start,
               cancel, start re-rolled the thing, the spot and the clock as often as anyone liked) */
            if (act === "start" && live && live.k && live.spot) { if (live.cancelled) await opens.updateOne({ playerId: id, t0: live.t0 }, { $set: { cancelled: 0 } }); await log.logResume(db, id, live.t0, now); return answer(live, { resumed: true, shelf: onShelf() }); }
            if (act === "swap" && (live.swaps || 0) >= MAX_SWAPS) return json(409, { error: "No more swaps for this one", noSwaps: true, swapsLeft: 0 });
            const pick = choose(uncovered(await liveSpots(), await require("./_hallway-open").hallwayXmas(db)), seen, was && was.k, act === "swap", act === "swap" && live ? live.spot : null);
            /* (29 Nov launch scan) a swap with nothing else to give (the last duck still out, or a coin with one spot to put it) isn't the
               server being down: it was a 503, and the page had hustle say he couldn't reach the office. Now it's "no swaps", the swap not spent */
            if (!pick && act === "swap") return json(409, { error: "Nothing else to swap it for", noSwaps: true, onlyOne: true, swapsLeft: Math.max(0, MAX_SWAPS - (live.swaps || 0)) });
            if (!pick) return json(503, { error: "Nothing to find just now" });
            const spot = { level: pick.spot.level, name: pick.spot.name, x: pick.spot.x, y: pick.spot.y };
            /* a fresh start clears the last search's `cancelled` (15 Nov scan, server finding 1: leave mid-search, come back after the 15
               minutes, and the new search was born cancelled, so its first find was refused); `at` is the row's date for its TTL (finding 10) */
            const row = act === "swap" ? { k: pick.k, spot, t0: live.t0, hints: 0, swaps: (live.swaps || 0) + 1 } : { k: pick.k, spot, t0: now + START_WAIT_MS, hints: 0, swaps: 0, cancelled: 0, at: new Date(now) };
            /* a swap only lands on the search it was asked of: two at once can't both spend the same swap */
            const f = act === "swap" ? { playerId: id, t0: live.t0, swaps: live.swaps ? live.swaps : { $in: [0, null] } } : { playerId: id };
            const r = await opens.updateOne(f, { $set: { playerId: id, ...row } }, { upsert: act === "start" });
            if (act === "swap" && !r.matchedCount) return json(409, { error: "No more swaps for this one", noSwaps: true, swapsLeft: 0 });
            if (act === "swap") await log.logSwap(db, id, live.t0, row.k, row.spot, now); else await log.logStart(db, who, row, now);
            return answer(row, act === "start" ? { shelf: onShelf() } : null);
        }
        if (act === "hint") {
            /* (29 Nov launch scan) only the search that's on: a clue asked for after leaving (cancelled) or after the clock ran out was counted
               against a search that wasn't running. Taken up again by a start, it's running again and counts */
            const r = await opens.findOneAndUpdate({ playerId: id, cancelled: { $in: [0, null] }, t0: { $gt: now - (LIMIT_SECS + GRACE_SECS) * 1000 } }, { $inc: { hints: 1 } }, { returnDocument: "after" });
            const o = r && r.value !== undefined ? r.value : r;
            if (!o) return json(409, { error: "No search open" });
            await log.logClue(db, id, o.t0, now);
            return json(200, { hints: o.hints });
        }
        if (act === "cancel") {
            await opens.updateOne({ playerId: id }, { $set: { cancelled: now } });
            await log.logCancel(db, id, now);
            return json(200, { ok: true });
        }
        /* found: only the search that's open, at the spot it was put, and only once */
        const at = { level: body.at.level === null || typeof body.at.level === "string" ? body.at.level : undefined, x: body.at.x, y: body.at.y };
        const open = await opens.findOne({ playerId: id, k });
        /* HANDED IN ALREADY, AND ASKED AGAIN (26 Dec 2026). The answer was lost on its way, or is still on it: the retry was told "No search
           open for that" and the page said it wasn't counted, though it was. Each hand-in's answer is kept on the player's found row, the
           last one only, and given again. Read only when no search is open for it, so an ordinary hand-in costs nothing more.
           Not once another search has begun: a coin swapped away can be the same kind at the same spot as the last one handed in. */
        const again = async () => {
            const [r, newer] = await Promise.all([seenCol.findOne({ playerId: id }, { projection: { _id: 0, ks: 1, last: 1 } }), opens.findOne({ playerId: id }, { projection: { _id: 0, k: 1 } })]), l = r && r.last;
            if (newer || !l || l.k !== k || !l.answer || !sameSpot(l.spot, at)) return json(409, { error: "No search open for that" });
            return json(200, { ...l.answer, ducksLeft: ducksLeft(new Set(r.ks || [])), repeat: true });
        };
        if (!open) return await again();
        if (!open.t0 || open.cancelled) return json(409, { error: "No search open for that" });
        if (!sameSpot(open.spot, at)) return json(409, { error: "That isn't where it was" });
        /* the desk is shut for the first HANDIN_MIN_SECS of a search (15 Nov 2026, the owner's, not announced): the search stays open and the
           page says when to come back. A script posting the moment it starts gets nothing until then. */
        const wait = HANDIN_MIN_SECS * 1000 - (now - open.t0);
        if (wait > 0) return json(409, { error: "The desk is closed", closed: true, wait });
        const gone = await opens.findOneAndDelete({ playerId: id, k, t0: open.t0 });
        const o = gone && (gone.value !== undefined ? gone.value : gone);
        if (!o) return await again();
        taken = o;
        const secs = Math.round((now - o.t0) / 1000), points = pointsFor(secs, o.hints), today = new Date(now).toISOString().slice(0, 10);
        const was = points ? await col.findOne({ playerId: id, week: wk.week }, { projection: { _id: 0, day: 1, dayFinds: 1 } }) : null;
        const dayFinds = was && was.day === today ? (was.dayFinds || 0) : 0, capped = !!points && dayFinds >= DAY_CAP;
        const answer = !points ? { points: 0, secs, late: true, week: wk.week } : { points, secs, hints: o.hints, ...(capped ? { capped: true } : {}), week: wk.week };
        const last = { k, spot: o.spot, answer };
        /* `at` (the 60-day expiry) on a Visitor's row only (29 Nov launch scan, his approval): a signed-in player away for two months lost
           their found list, and was sent for ducks already on their shelf */
        const kept = await seenCol.findOneAndUpdate({ playerId: id }, who.player ? { $addToSet: { ks: k }, $set: { last }, $unset: { at: "" } } : { $addToSet: { ks: k }, $set: { last, at: new Date(now) } }, { upsert: true, returnDocument: "after", projection: { _id: 0, ks: 1 } });
        /* how many ducks are still out, now this one's in: at 0 the page has hustle thank them, and coins come next (29 Nov 2026) */
        const seenNow = kept && (kept.value !== undefined ? kept.value : kept), left = ducksLeft(new Set((seenNow && seenNow.ks) || [k]));
        if (!points) { if (acct) await recordAdd(db, acct, k, 0); await log.logEnd(db, id, o.t0, "late", secs, 0, now); return json(200, { ...answer, ducksLeft: left }); }
        if (capped) { if (acct) await recordAdd(db, acct, k, 0); await log.logEnd(db, id, o.t0, "capped", secs, 0, now); return json(200, { ...answer, ducksLeft: left }); }
        await col.updateOne({ playerId: id, week: wk.week }, {
            $inc: { points, finds: 1 }, $max: { best: points },
            $set: { name: who.name, day: today, dayFinds: dayFinds + 1, at: new Date(now).toISOString() }
        }, { upsert: true });
        boardDone = true;
        /* after the board, not before (4 Dec 2026, the bug scan): a board write that failed put the search back for the page to try
           again (the catch below), and the record had already been added to, so the retry added the same find to it a second time.
           recordAdd never throws (it logs its own failure), so nothing after the board can put the search back now */
        if (acct) await recordAdd(db, acct, k, points);
        await log.logEnd(db, id, o.t0, "handed", secs, points, now);
        return json(200, { ...answer, ducksLeft: left });
    } catch (e) {
        console.error("hallway-lost: write failed", e);
        /* A hand-in that failed after its search was taken off the open list put the search back (1 Dec 2026, the bug scan): the
           page keeps the thing and tries the desk again, and that retry was told "No search open for that", losing the find and its
           points through no fault of the player's. Only when the board row was never written, so a retry cannot count it twice. */
        if (taken && !boardDone) {
            const { _id, ...row } = taken;
            await opens.updateOne({ playerId: id }, { $setOnInsert: row }, { upsert: true }).catch(err => console.error("hallway-lost: could not put the search back", err));
        }
        return json(500, { error: "Couldn't save that" });
    }
}

exports.handler = handler;
exports._for = { pointsFor, weekOf, spotsOf, uncovered, choose, visitorName, signVisitor, readVisitor, VISITOR_AUDIENCE, LIMIT_SECS, THINGS, DUCKS, COINS, COIN_WEIGHT, resetSpots: () => { resetMap(); spotMemo = { map: undefined, spots: [] }; } };
exports.handler = require("./_errors").withErrorReporting("hallway-lost", exports.handler);
