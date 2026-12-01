/* The Hallway, for the Warren's Activity page (30 Nov 2026, the owner's: "build in a lost
   property section into the activity section, with plenty of data that is displayed
   intuitively, cleanly, and professionally"). Read by admin-activity.js, owner only, in the
   same answer as the rest of the page, over the same period.

   Where each figure comes from, and what it can and can't say:

   THE VISITOR LOG (site_events, js/track.js): every hallway_* interaction, with the
   client's own time (track.js keeps the order a batch happened in). Counted per day, and
   per visit (one browser tab). A Lost Property SEARCH is put back together from one visit's
   events in order: it starts at hallway_lost_start and ends at the hand-in, the miss, the
   next start, or the end of the visit; the clues and swaps between belong to it. That gives
   how long a find took (start to hand-in), how many clues it used, and from those the
   points it would have scored (pointsFor, the same sum as hallway-lost.js; the server's own
   clock can differ by a few seconds). A search taken up again after leaving restarts at
   the new visit's start, so those times read a little short. Anyone sending Do Not Track
   or GPC isn't in the log at all, so these are a sample, never the whole.

   THE GAME'S OWN RECORDS (hallway-lost.js, hallway-progress.js), not the visitor log:
     hallway_lost       one row per player per week: points, finds, best. The board, the
                        all-time finders, signed-in against Visitors, who came back.
                        Weeks, not days: a period takes in every week it overlaps.
     hallway_lost_seen  what each player has handed in, ever: which ducks are found most
                        and least, and who has all of them. A Visitor's list goes after
                        56 idle days, and one folded into an account counts there only.
     hallway_lost_open  the searches running right now.
     hallway_progress   signed-in players only: coins by kind, the lift key, the hunts.

   NAMES as the in-game board gives them: a player by their nickname now (players.nick),
   else the name their row was saved under; a Visitor as "Visitor 042". Banned players are
   left off the board, as the game leaves them off, and marked in the all-time list. */

const THINGS = require("./_hallway-lost-things.json");

const LIMIT_SECS = 15 * 60;
const GRACE_SECS = 20;
const MIN_SECS = 20;
const MAX_EVENTS = 200000;          // the visitor log's Hallway rows read at most, newest kept
const MAX_WEEK_ROWS = 50000;
const MAX_SEEN_ROWS = 50000;
const MAX_PROGRESS_ROWS = 50000;
const TOP = 20;

const DUCKS = THINGS.filter(t => t.kind === "duck");
const COINS = THINGS.filter(t => t.kind === "coin");

const LOST = {
    start: "hallway_lost_start", swap: "hallway_lost_swap", clue: "hallway_lost_clue",
    found: "hallway_lost_found", handed: "hallway_lost_handed", missed: "hallway_lost_missed"
};
const ARCADE = {
    hallway_arcade_ff: "Fallin' Furni", hallway_arcade_pura: "Pura Panic", hallway_arcade_guess: "Guess the Maze",
    hallway_arcade_odd: "Odd One Out", hallway_arcade_scout: "Scout's Trail", hallway_arcade_quiz: "Quiz Night"
};
const OTHER = ["hallway-open", "hallway_key_found", "hallway_gallery_enter", "hallway_gallery_placard",
    "hallway_arrow", "hallway_scrap", "hallway_clue", "hallway_hunt_done"];
const NAMES = [...Object.values(LOST), ...Object.keys(ARCADE), ...OTHER];

/* The points for a find taking `secs` with `hints` clues: hallway-lost.js's pointsFor, which
   tools/test-hallway-stats.js checks this against. */
function pointsFor(secs, hints) {
    const s = Math.max(MIN_SECS, secs);
    if (s > LIMIT_SECS + GRACE_SECS) return 0;
    const speed = Math.max(0, 1 - Math.min(s, LIMIT_SECS) / LIMIT_SECS);
    return Math.round((100 + 900 * speed) / 10) * 10 + 150 * Math.max(0, 3 - Math.max(0, hints | 0));
}

/* The week a time falls in, Monday to Sunday UTC, by its Monday (hallway-lost.js weekOf). */
function weekOf(ms) {
    const d = new Date(ms), back = (d.getUTCDay() + 6) % 7, mon = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - back);
    const iso = t => new Date(t).toISOString().slice(0, 10);
    return { week: iso(mon), from: iso(mon), to: iso(mon + 6 * 864e5) };
}

const dayKey = d => new Date(d).toISOString().slice(0, 10);
const isVisitor = id => String(id || "").startsWith("visitor:");
const median = list => {
    if (!list.length) return 0;
    const s = list.slice().sort((a, b) => a - b), m = Math.floor(s.length / 2);
    return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2);
};
const num = v => (typeof v === "number" && isFinite(v) && v > 0 ? v : 0);

/* Every day of the period, quiet ones included, as _visitor-stats.js lays them out. */
function daysOf(since, keepDays, firstSeen, now) {
    const end = new Date(now); end.setUTCHours(0, 0, 0, 0);
    const start = new Date(since || (firstSeen ? firstSeen + "T00:00:00Z" : end));
    start.setUTCHours(0, 0, 0, 0);
    const earliest = new Date(end.getTime() - (keepDays - 1) * 864e5);
    if (start < earliest) start.setTime(earliest.getTime());
    const out = [];
    for (const d = new Date(start); d <= end; d.setUTCDate(d.getUTCDate() + 1)) out.push(dayKey(d));
    return out;
}

/* One visit's Lost Property events, in order, into searches. */
function searchesOf(events) {
    const out = [];
    let cur = null;
    const close = (how, at) => {
        if (!cur) return;
        cur.outcome = how;
        if (how === "handed") cur.secs = Math.max(0, Math.round((at - cur.t0) / 1000));
        out.push(cur);
        cur = null;
    };
    const orphan = { handed: 0, missed: 0, clues: 0 };
    for (const e of events) {
        const at = new Date(e.at).getTime();
        if (e.name === LOST.start) { close("left", at); cur = { t0: at, day: dayKey(at), clues: 0, swaps: 0, found: false }; }
        else if (!cur) { if (e.name === LOST.handed) orphan.handed++; else if (e.name === LOST.missed) orphan.missed++; else if (e.name === LOST.clue) orphan.clues++; }
        else if (e.name === LOST.clue) cur.clues++;
        else if (e.name === LOST.swap) cur.swaps++;
        else if (e.name === LOST.found) cur.found = true;
        else if (e.name === LOST.handed) close("handed", at);
        else if (e.name === LOST.missed) close("missed", at);
    }
    close("left", 0);
    return { searches: out, orphan };
}

const FIND_BANDS = [[0, 180, "Under 3 min"], [180, 300, "3–5 min"], [300, 480, "5–8 min"], [480, 660, "8–11 min"], [660, 900, "11–15 min"], [900, Infinity, "Over 15 min (late)"]];

async function hallwayStats(db, eventsCollection, since, keepDays, now = Date.now()) {
    const window = since ? { at: { $gte: since } } : {};
    const sinceWeek = since ? weekOf(since.getTime()).week : null;
    const wk = weekOf(now);

    /* ---- the visitor log */
    const rows = await db.collection(eventsCollection).aggregate([
        { $match: { ...window, name: { $in: NAMES } } },
        { $sort: { at: -1 } },
        { $limit: MAX_EVENTS },
        { $project: { _id: 0, at: 1, name: 1, session: 1 } }
    ], { allowDiskUse: true }).toArray();
    const truncated = rows.length >= MAX_EVENTS;
    rows.reverse();

    const dayN = new Map();             // day -> { name -> events }
    const visitsByName = new Map();     // name -> Set(session)
    const hallwayVisitsByDay = new Map();   // day -> Set(session)
    const bySession = new Map();
    let firstDay = null;
    for (const r of rows) {
        const d = dayKey(r.at);
        if (!firstDay || d < firstDay) firstDay = d;
        const m = dayN.get(d) || new Map(); dayN.set(d, m); m.set(r.name, (m.get(r.name) || 0) + 1);
        if (!r.session) continue;
        if (!visitsByName.has(r.name)) visitsByName.set(r.name, new Set());
        visitsByName.get(r.name).add(r.session);
        // a visit to the Hallway: opened it, or did anything in it
        if (!hallwayVisitsByDay.has(d)) hallwayVisitsByDay.set(d, new Set());
        hallwayVisitsByDay.get(d).add(r.session);
        if (Object.values(LOST).includes(r.name)) {
            if (!bySession.has(r.session)) bySession.set(r.session, []);
            bySession.get(r.session).push(r);
        }
    }
    const count = name => { let n = 0; for (const m of dayN.values()) n += m.get(name) || 0; return n; };
    const visits = name => (visitsByName.get(name) || new Set()).size;
    const allVisits = new Set(); for (const s of hallwayVisitsByDay.values()) for (const x of s) allVisits.add(x);

    const searches = [], orphan = { handed: 0, missed: 0, clues: 0 };
    for (const list of bySession.values()) {
        const r = searchesOf(list);
        searches.push(...r.searches);
        orphan.handed += r.orphan.handed; orphan.missed += r.orphan.missed; orphan.clues += r.orphan.clues;
    }
    const handedS = searches.filter(s => s.outcome === "handed");
    const timed = handedS.map(s => s.secs);
    const pts = handedS.map(s => pointsFor(s.secs, s.clues));

    const days = daysOf(since, keepDays, firstDay, now).map(d => {
        const m = dayN.get(d) || new Map();
        return {
            day: d, visits: (hallwayVisitsByDay.get(d) || new Set()).size,
            started: m.get(LOST.start) || 0, found: m.get(LOST.found) || 0, handed: m.get(LOST.handed) || 0,
            missed: m.get(LOST.missed) || 0, clues: m.get(LOST.clue) || 0, swaps: m.get(LOST.swap) || 0
        };
    });

    const byClues = [0, 1, 2, 3].map(c => {
        const list = searches.filter(s => (c === 3 ? s.clues >= 3 : s.clues === c));
        const h = list.filter(s => s.outcome === "handed");
        return {
            clues: c, searches: list.length, handed: h.length,
            medianSecs: median(h.map(s => s.secs)),
            medianPoints: median(h.map(s => pointsFor(s.secs, s.clues)))
        };
    });
    const bySwaps = [0, 1, 2].map(c => {
        const list = searches.filter(s => (c === 2 ? s.swaps >= 2 : s.swaps === c));
        return { swaps: c, searches: list.length, handed: list.filter(s => s.outcome === "handed").length };
    });
    const findTimes = FIND_BANDS.map(([lo, hi, label]) => ({ label, n: timed.filter(t => t >= lo && t < hi).length }));
    const outcomes = { handed: handedS.length, missed: searches.filter(s => s.outcome === "missed").length, left: searches.filter(s => s.outcome === "left").length };
    const visitFunnel = { started: visits(LOST.start), found: 0, handed: 0, missed: 0 };
    for (const list of bySession.values()) {
        const names = new Set(list.map(e => e.name));
        if (!names.has(LOST.start)) continue;
        if (names.has(LOST.found)) visitFunnel.found++;
        if (names.has(LOST.handed)) visitFunnel.handed++;
        if (names.has(LOST.missed)) visitFunnel.missed++;
    }

    /* ---- the game's records */
    const lostCol = db.collection("hallway_lost");
    const [allWeekRows, allSeenRows, allProgRows, openRows, bans, quietIds] = await Promise.all([
        lostCol.find({ points: { $gt: 0 } }, { projection: { _id: 0, playerId: 1, name: 1, week: 1, points: 1, finds: 1, best: 1, at: 1 } }).limit(MAX_WEEK_ROWS).toArray(),
        db.collection("hallway_lost_seen").find({}, { projection: { _id: 0, playerId: 1, ks: 1, foldedInto: 1 } }).limit(MAX_SEEN_ROWS).toArray(),
        db.collection("hallway_progress").find({}, { projection: { _id: 0, playerId: 1, key: 1, "lost.coins": 1, "lost.points": 1, "lost.streak": 1, "lost.missed": 1, hunts: 1 } }).limit(MAX_PROGRESS_ROWS).toArray(),
        // Who, not only how many, so the owner's own can be left out as everywhere else here (1 Dec 2026, the bug scan).
        db.collection("hallway_lost_open").find({ cancelled: { $in: [0, null] }, t0: { $gt: now - (LIMIT_SECS + GRACE_SECS) * 1000 } }, { projection: { _id: 0, playerId: 1 } }).limit(5000).toArray(),
        require("./_bans").accountBans(db).catch(() => ({ byPlayer: new Map() })),
        require("./_not-tracked").notTrackedIds(db)
    ]);
    /* The owner's own players and Visitors left out of these figures (30 Nov 2026, his; see _not-tracked.js). Not out of this week's
       board below, which is shown as the game shows it. */
    const mine = r => quietIds.has(String(r && r.playerId));
    const openNow = openRows.filter(r => !mine(r)).length;
    const weekRows = allWeekRows.filter(r => !mine(r)), seenRows = allSeenRows.filter(r => !mine(r)), progRows = allProgRows.filter(r => !mine(r));
    const banned = id => !isVisitor(id) && bans.byPlayer && bans.byPlayer.has(String(id));

    // Nicknames as they are now, for every player named below.
    const ids = [...new Set(allWeekRows.filter(r => !isVisitor(r.playerId)).map(r => String(r.playerId)))];
    const nicks = new Map();
    if (ids.length) {
        for (const p of await db.collection("players").find({ id: { $in: ids } }, { projection: { _id: 0, id: 1, nick: 1 } }).toArray()) {
            if (typeof p.nick === "string" && p.nick) nicks.set(String(p.id), p.nick);
        }
    }
    const nameOf = r => (isVisitor(r.playerId) ? r.name : nicks.get(String(r.playerId)) || r.name) || "Someone";

    // This week's board, as the game shows it: banned players off it, the top TOP.
    const board = allWeekRows.filter(r => r.week === wk.week && !banned(r.playerId))
        .sort((a, b) => b.points - a.points || (b.best || 0) - (a.best || 0) || String(a.at || "").localeCompare(String(b.at || "")))
        .slice(0, TOP)
        .map((r, i) => ({ rank: i + 1, name: nameOf(r), visitor: isVisitor(r.playerId), points: r.points, finds: r.finds || 0, best: r.best || 0 }));

    // Every player's weeks: all time, and the period's.
    const per = new Map();
    for (const r of weekRows) {
        const id = String(r.playerId);
        const p = per.get(id) || { id, row: r, points: 0, finds: 0, best: 0, weeks: new Set(), inPeriod: false, periodFinds: 0, periodPoints: 0, firstWeek: r.week };
        p.points += num(r.points); p.finds += num(r.finds); p.best = Math.max(p.best, num(r.best)); p.weeks.add(r.week);
        if (r.week < p.firstWeek) p.firstWeek = r.week;
        if (!sinceWeek || r.week >= sinceWeek) { p.inPeriod = true; p.periodFinds += num(r.finds); p.periodPoints += num(r.points); }
        if (String(r.at || "") > String(p.row.at || "")) p.row = r;
        per.set(id, p);
    }
    const all = [...per.values()];
    const top = all.slice().sort((a, b) => b.finds - a.finds || b.points - a.points).slice(0, TOP).map((p, i) => ({
        rank: i + 1, name: nameOf(p.row), visitor: isVisitor(p.id), banned: banned(p.id),
        finds: p.finds, points: p.points, best: p.best, weeks: p.weeks.size
    }));
    const inP = all.filter(p => p.inPeriod);
    const who = {
        players: inP.filter(p => !isVisitor(p.id)).length,
        visitors: inP.filter(p => isVisitor(p.id)).length,
        playerFinds: inP.filter(p => !isVisitor(p.id)).reduce((n, p) => n + p.periodFinds, 0),
        visitorFinds: inP.filter(p => isVisitor(p.id)).reduce((n, p) => n + p.periodFinds, 0),
        points: inP.reduce((n, p) => n + p.periodPoints, 0),
        // came back from an earlier week, against new in this period (weeks, as the records keep them)
        returning: sinceWeek ? inP.filter(p => p.firstWeek < sinceWeek).length : all.filter(p => p.weeks.size > 1).length,
        newcomers: sinceWeek ? inP.filter(p => p.firstWeek >= sinceWeek).length : all.filter(p => p.weeks.size === 1).length,
        everyone: all.length,
        multiWeek: all.filter(p => p.weeks.size > 1).length
    };

    // Ducks and coins handed in, ever, from each player's list (a Visitor folded into an account counts there).
    const seen = seenRows.filter(r => r && Array.isArray(r.ks) && !r.foldedInto);
    const tally = new Map();
    let allDucks = 0, anyDuck = 0;
    const ducksPerPlayer = [];
    for (const r of seen) {
        const ks = new Set(r.ks);
        let n = 0;
        for (const t of DUCKS) if (ks.has(t.k)) { n++; tally.set(t.k, (tally.get(t.k) || 0) + 1); }
        for (const t of COINS) if (ks.has(t.k)) tally.set(t.k, (tally.get(t.k) || 0) + 1);
        if (n) { anyDuck++; ducksPerPlayer.push(n); }
        if (n === DUCKS.length && DUCKS.length) allDucks++;
    }
    const DUCK_BANDS = [[1, 5, "1–5"], [6, 15, "6–15"], [16, 30, "16–30"], [31, DUCKS.length - 1, "31–" + (DUCKS.length - 1)], [DUCKS.length, DUCKS.length, "All " + DUCKS.length]];
    const coins = COINS.map(t => ({ k: t.k, name: t.name, coin: t.coin, n: 0, players: 0 }));
    let keyHolders = 0, progressPlayers = 0;
    const hunts = new Map();
    for (const p of progRows) {
        progressPlayers++;
        if (p.key === true) keyHolders++;
        const c = p.lost && p.lost.coins;
        if (c && typeof c === "object") for (const row of coins) { const n = num(c[row.k]); if (n) { row.n += n; row.players++; } }
        if (p.hunts && typeof p.hunts === "object") for (const [id, h] of Object.entries(p.hunts)) {
            const e = hunts.get(id) || { id, started: 0, done: 0 };
            e.started++; if (h && h.done) e.done++;
            hunts.set(id, e);
        }
    }

    return {
        keepDays,
        week: wk,
        truncated,
        lost: {
            totals: {
                started: count(LOST.start), found: count(LOST.found), handed: count(LOST.handed), missed: count(LOST.missed),
                clues: count(LOST.clue), swaps: count(LOST.swap),
                // Held to 100 (1 Dec 2026, the bug scan): a search begun before the range and handed in during it counted a hand-in with no start.
                findRate: count(LOST.start) ? Math.min(100, Math.round((count(LOST.handed) / count(LOST.start)) * 1000) / 10) : 0,
                medianFindSecs: median(timed), timedFinds: timed.length,
                medianPoints: median(pts), openNow,
                searches: searches.length, outcomes, orphanHanded: orphan.handed
            },
            visitFunnel,
            byDay: days.map(d => ({ day: d.day, started: d.started, found: d.found, handed: d.handed, missed: d.missed, clues: d.clues, swaps: d.swaps })),
            findTimes,
            byClues,
            bySwaps,
            clueVisits: visits(LOST.clue),
            swapVisits: visits(LOST.swap)
        },
        ducks: {
            total: DUCKS.length,
            players: anyDuck,
            allDucks,
            medianPerPlayer: median(ducksPerPlayer),
            perPlayer: DUCK_BANDS.map(([lo, hi, label]) => ({ label, n: ducksPerPlayer.filter(n => n >= lo && n <= hi).length })),
            rows: DUCKS.map(t => ({ k: t.k, name: t.name, players: tally.get(t.k) || 0 })).sort((a, b) => b.players - a.players || a.name.localeCompare(b.name)),
            coinsSeen: COINS.map(t => ({ k: t.k, name: t.name, players: tally.get(t.k) || 0 }))
        },
        coins: { rows: coins, players: progressPlayers },
        board: { ...wk, rows: board },
        top,
        who,
        hallway: {
            byDay: days.map(d => ({ day: d.day, visits: d.visits })),
            visits: allVisits.size,
            opened: visits("hallway-open"),
            key: { events: count("hallway_key_found"), visits: visits("hallway_key_found"), holders: keyHolders },
            vincent: { clues: count(LOST.clue), visits: visits(LOST.clue) },
            gallery: { enter: visits("hallway_gallery_enter"), enterEvents: count("hallway_gallery_enter"), placard: visits("hallway_gallery_placard"), placardEvents: count("hallway_gallery_placard") },
            arcade: Object.entries(ARCADE).map(([name, label]) => ({ label, n: visits(name), events: count(name) })),
            hunts: { scraps: count("hallway_scrap"), scrapVisits: visits("hallway_scrap"), clues: count("hallway_clue"), done: count("hallway_hunt_done"), doneVisits: visits("hallway_hunt_done"), byHunt: [...hunts.values()].sort((a, b) => b.started - a.started) },
            arrows: { events: count("hallway_arrow"), visits: visits("hallway_arrow") },
            signedInPlayers: progressPlayers
        }
    };
}

module.exports = { hallwayStats, pointsFor, weekOf, searchesOf, DUCKS, COINS, NAMES };
