/* The Warren's Hallway section: what the search log says (30 Nov 2026, the owner's: "each player's set of hiding spots", "plus anything more
   you can think of"). Read by admin-hallway.js, owner only. From `hallway_lost_log` (_hallway-search-log.js, one row a search, complete:
   every search the server dealt, signed in or not, Do Not Track or not) and the published map (where the spots are, and the floors to draw
   them on).

   Over the period asked for (searches STARTED in it):
     totals    how searches ended, and the people who played
     spots     every hiding spot on the map, dealt or not: how often it was the one they were sent to, how often found there, missed,
               swapped away from, the typical time and clues, and a flag where it wants a look (never found, mostly missed, swapped away
               from, can't be reached)
     items     each duck and coin: dealt, found, typical time
     players   each player: searches, how they ended, clues, swaps, points, last played
     searches  the newest, in full: who, what, where, every swap, when each clue came, how it ended
     live      the searches on the clock now
     clueTimes when in a search clues are asked, by minute
     byHour    when searches start, by UTC hour
   Floors for the map: each floor's cells (2 by 2 tiles), so the page can draw the spots where they are. */

const THINGS = require("./_hallway-lost-things.json");
const { statusOf } = require("./_hallway-search-log");

const LIMIT_SECS = 15 * 60;
const MAX_ROWS = 20000;
const RECENT = 400;
const NAME = new Map(THINGS.map(t => [t.k, t]));

const median = list => { if (!list.length) return 0; const s = list.slice().sort((a, b) => a - b), m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2); };
const avg = list => (list.length ? Math.round((list.reduce((n, v) => n + v, 0) / list.length) * 10) / 10 : 0);
const keyOf = s => (s && s.level != null ? s.level : s && s.name) + "|" + (s && s.x) + "|" + (s && s.y);
const ENDED = new Set(["handed", "late", "capped", "missed", "left"]);
const FOUND = new Set(["handed", "late", "capped"]);

/* a spot that wants a look, and why (the first that fits) */
function flagOf(s) {
    if (s.unreachable) return { k: "unreachable", label: "Can't be reached", why: "Nobody can get to a tile beside it, so it's never dealt. Move it in the editor." };
    if (s.ended >= 3 && !s.found) return { k: "never", label: "Never found", why: "Sent there " + s.ended + " times and nobody found it. Check it can be seen and reached." };
    if (s.ended >= 4 && s.found / s.ended < 0.35) return { k: "hard", label: "Mostly missed", why: "Found " + Math.round((s.found / s.ended) * 100) + "% of the time. It may be hidden too well." };
    if (s.dealt >= 4 && s.swappedAway / s.dealt >= 0.5) return { k: "swapped", label: "Often swapped", why: "Half or more of those sent there asked for a different one." };
    if (s.found >= 3 && s.medianSecs >= 600) return { k: "slow", label: "Slow to find", why: "A typical find takes over 10 minutes." };
    return null;
}

async function logStats(db, since, now, map, opts = {}) {
    const q = since ? { t0: { $gte: since.getTime() } } : {};
    const [allRows, quietIds] = await Promise.all([
        db.collection("hallway_lost_log").find(q, { projection: { _id: 0 } }).sort({ t0: -1 }).limit(MAX_ROWS).toArray(),
        require("./_not-tracked").notTrackedIds(db)
    ]);
    // Not the owner's own searches (30 Nov 2026, his; see _not-tracked.js): any logged before he was left out.
    const rows = allRows.filter(r => !quietIds.has(String(r.playerId)));
    const truncated = allRows.length >= MAX_ROWS;

    /* players: a number each for the page, never their id */
    const pnum = new Map(), players = [];
    const playerOf = r => { let p = pnum.get(r.playerId); if (!p) { p = { n: players.length + 1, name: r.name || "Someone", visitor: !!r.visitor, searches: 0, handed: 0, late: 0, capped: 0, missed: 0, left: 0, live: 0, clues: 0, swaps: 0, points: 0, secs: [], last: 0, first: Infinity, spots: new Set(), items: new Set() }; pnum.set(r.playerId, p); players.push(p); } return p; };

    /* the map's spots, dealt or not */
    const spots = new Map();
    const levels = [];
    /* the map as _hallway-map.js publishedMap gives it: both maps' floors and spots in one list, the Events Gallery's also under .gallery */
    const gIds = new Set(((map && map.gallery && map.gallery.levels) || []).map(l => String(l && l.id)));
    const addLevels = list => { for (const l of list || []) if (l && l.id != null && Array.isArray(l.cells)) { const gallery = gIds.has(String(l.id)); levels.push({ id: String(l.id), name: (gallery ? "Events Gallery: " : "") + (l.name || ""), k: l.k | 0, gallery: !!gallery, cells: l.cells.filter(c => typeof c === "string").slice(0, 20000) }); } };
    if (map) addLevels(map.levels);
    const spotEntry = (s, fromMap) => {
        const k = keyOf(s); let e = spots.get(k);
        if (!e) { const l = levels.find(q => q.id === String(s.level)); e = { level: s.level == null ? null : String(s.level), name: (l && l.name) || s.name || "?", x: s.x, y: s.y, onMap: false, unreachable: false, dealt: 0, finalDealt: 0, ended: 0, found: 0, missed: 0, left: 0, swappedAway: 0, secs: [], clues: [], items: new Map(), last: 0 }; spots.set(k, e); }
        if (fromMap) e.onMap = true;
        return e;
    };
    const dealable = new Set((opts.dealable || []).map(keyOf));
    if (map) for (const raw of (map.lostSpots || [])) {
        if (!raw || !Number.isInteger(raw.x) || !Number.isInteger(raw.y)) continue;
        const l = levels.find(q => q.id === String(raw.level)); if (l && l.k < 0) continue;
        const e = spotEntry(raw, true); if (opts.dealable && !dealable.has(keyOf(raw)) && !(l && l.gallery)) e.unreachable = true;
    }

    const items = new Map(), itemOf = k => { let e = items.get(k); if (!e) { const t = NAME.get(k); e = { k, name: t ? t.name : k, kind: t ? t.kind : "?", dealt: 0, ended: 0, found: 0, missed: 0, swappedAway: 0, secs: [] }; items.set(k, e); } return e; };
    const totals = { searches: 0, handed: 0, late: 0, capped: 0, missed: 0, left: 0, live: 0, clues: 0, swaps: 0, resumes: 0, carried: 0, points: 0 };
    const findSecs = [], cluesPerEnded = [], clueTimes = new Array(15).fill(0), byHour = new Array(24).fill(0);
    const live = [], recent = [];

    for (const r of rows) {
        if (!r || !r.t0 || !Array.isArray(r.legs) || !r.legs.length) continue;
        const st = statusOf(r, now), p = playerOf(r), legs = r.legs, last = legs[legs.length - 1], clues = Array.isArray(r.clueAt) ? r.clueAt.length : 0;
        totals.searches++; totals[st] = (totals[st] || 0) + 1; totals.clues += clues; totals.swaps += r.swaps || 0; totals.resumes += r.resumes || 0; if (r.carriedFrom) totals.carried++;
        p.searches++; p[st]++; p.clues += clues; p.swaps += r.swaps || 0; p.last = Math.max(p.last, r.t0); p.first = Math.min(p.first, r.t0);
        byHour[new Date(r.t0).getUTCHours()]++;
        for (const s of r.clueAt || []) clueTimes[Math.min(14, Math.floor(s / 60))]++;
        legs.forEach((g, i) => {
            const e = spotEntry(g.spot || {}, false), it = itemOf(g.k), final = i === legs.length - 1;
            e.dealt++; it.dealt++; e.last = Math.max(e.last, g.at || r.t0); e.items.set(g.k, (e.items.get(g.k) || 0) + 1);
            p.spots.add(keyOf(g.spot)); p.items.add(g.k);
            if (!final) { e.swappedAway++; it.swappedAway++; return; }
            e.finalDealt++;
            if (!ENDED.has(st)) return;
            e.ended++; it.ended++; e.clues.push(clues);
            if (FOUND.has(st)) { e.found++; it.found++; if (r.secs) { e.secs.push(r.secs); it.secs.push(r.secs); } }
            else if (st === "missed") { e.missed++; it.missed++; } else e.left++;
        });
        if (FOUND.has(st)) { if (r.secs) { findSecs.push(r.secs); p.secs.push(r.secs); } totals.points += r.points || 0; p.points += r.points || 0; }
        if (ENDED.has(st)) cluesPerEnded.push(clues);
        const row = {
            p: p.n, name: p.name, visitor: !!r.visitor, t0: r.t0, status: st, k: last.k, spot: { level: last.spot && last.spot.level, name: (spotEntry(last.spot || {}, false)).name, x: last.spot && last.spot.x, y: last.spot && last.spot.y },
            swappedFrom: legs.slice(0, -1).map(g => ({ k: g.k, spot: { level: g.spot && g.spot.level, name: spotEntry(g.spot || {}, false).name, x: g.spot && g.spot.x, y: g.spot && g.spot.y } })),
            clueAt: r.clueAt || [], resumes: r.resumes || 0, cancels: r.cancels || 0, secs: r.secs || null, points: r.points || 0, carried: !!r.carriedFrom,
            mins: st === "live" ? Math.max(0, Math.floor((now - r.t0) / 60000)) : null
        };
        if (st === "live") live.push(row);
        if (recent.length < RECENT) recent.push(row);
    }

    const spotList = [...spots.values()].map(e => {
        const out = { level: e.level, name: e.name, x: e.x, y: e.y, onMap: e.onMap, unreachable: e.unreachable, dealt: e.dealt, finalDealt: e.finalDealt, ended: e.ended, found: e.found, missed: e.missed, left: e.left, swappedAway: e.swappedAway,
            findRate: e.ended ? Math.round((e.found / e.ended) * 100) : null, medianSecs: median(e.secs), avgClues: avg(e.clues), last: e.last || null,
            items: [...e.items.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, n]) => ({ k, n })) };
        out.flag = flagOf(out);
        return out;
    }).sort((a, b) => (b.flag ? 1 : 0) - (a.flag ? 1 : 0) || b.dealt - a.dealt || String(a.name).localeCompare(String(b.name)) || a.x - b.x || a.y - b.y);

    const itemList = THINGS.map(t => itemOf(t.k)).concat([...items.values()].filter(e => !NAME.has(e.k))).map(e => ({ k: e.k, name: e.name, kind: e.kind, dealt: e.dealt, ended: e.ended, found: e.found, missed: e.missed, swappedAway: e.swappedAway,
        findRate: e.ended ? Math.round((e.found / e.ended) * 100) : null, medianSecs: median(e.secs) }));

    const playerList = players.map(p => ({ n: p.n, name: p.name, visitor: p.visitor, searches: p.searches, handed: p.handed, late: p.late, capped: p.capped, missed: p.missed, left: p.left, live: p.live,
        clues: p.clues, swaps: p.swaps, points: p.points, medianSecs: median(p.secs), spots: p.spots.size, items: p.items.size, last: p.last, first: p.first === Infinity ? null : p.first,
        findRate: (p.searches - p.live) ? Math.round(((p.handed + p.late + p.capped) / (p.searches - p.live)) * 100) : null }))
        .sort((a, b) => b.last - a.last);

    const found = totals.handed + totals.late + totals.capped, ended = found + totals.missed + totals.left;
    return {
        totals: { ...totals, found, ended, findRate: ended ? Math.round((found / ended) * 100) : null, medianSecs: median(findSecs), avgClues: avg(cluesPerEnded),
            players: playerList.filter(p => !p.visitor).length, visitors: playerList.filter(p => p.visitor).length,
            spotsOnMap: spotList.filter(s => s.onMap).length, spotsDealt: spotList.filter(s => s.onMap && s.dealt).length, spotsFlagged: spotList.filter(s => s.flag).length },
        spots: spotList, items: itemList, players: playerList, searches: recent, live, clueTimes, byHour,
        levels, truncated, limitSecs: LIMIT_SECS
    };
}

module.exports = { logStats, flagOf };
