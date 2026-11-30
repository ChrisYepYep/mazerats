/* One-off: a fresh start for Lost Property (30 Nov 2026, his: "reset the scoreboard" and "reset what items I've found (ChrisYepYep)").

   --board week   empties this week's board: every row of the week in progress (hallway_lost), Visitors and players alike.
   --board all    empties every week's board, so the Warren's all-time finders start again too.
   --player NAME  one player's own Lost Property, by nickname or player id: their record's lost part (Handed in, points, best find, misses,
                  coins, the shelf of what they've found, all back to nothing), the server's list of what they've found (hallway_lost_seen,
                  which decides which ducks are still to find), and any search they have open. Their scraps, key and hunts are kept.
   Either or both. Nothing else is touched.

   Close every Hallway tab the player has open first: a page that's open still holds the old totals, and the record keeps the larger of
   what it has and what a page sends, so its next save would put them back.

   Dry run (the default; reads only, prints what would go):
       node tools/reset-lost-property.js --board week --player ChrisYepYep
   Then, to write:
       node tools/reset-lost-property.js --board week --player ChrisYepYep --apply */
"use strict";

const weekOf = ms => { const d = new Date(ms), day = (d.getUTCDay() + 6) % 7, mon = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - day * 864e5; return new Date(mon).toISOString().slice(0, 10); };
const FRESH = { day: "", streak: 0, shelf: [], points: 0, best: 0, missed: 0, coins: {}, told: false };

/* reads only: { board: { filter, rows }, player: { id, name, lost, seen, open } | { missing } } */
async function plan(db, { board, player, now = Date.now() }) {
    const out = {};
    if (board) {
        if (board !== "week" && board !== "all") throw new Error("--board is week or all");
        const filter = board === "week" ? { week: weekOf(now) } : {};
        out.board = { which: board === "week" ? "the week of " + weekOf(now) : "every week", filter, rows: await db.collection("hallway_lost").find(filter, { projection: { _id: 0, playerId: 1, name: 1, week: 1, points: 1, finds: 1 } }).toArray() };
    }
    if (player) {
        let p = await db.collection("players").findOne({ id: String(player) }, { projection: { _id: 0, id: 1, nick: 1 } });
        if (!p) { const re = new RegExp("^" + String(player).replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "$", "i"); const all = await db.collection("players").find({ nick: re }, { projection: { _id: 0, id: 1, nick: 1 } }).toArray(); if (all.length > 1) throw new Error("More than one player is called " + player + ": give the id"); p = all[0]; }
        if (!p) out.player = { missing: player };
        else {
            const id = String(p.id), doc = await db.collection("hallway_progress").findOne({ playerId: id }), seen = await db.collection("hallway_lost_seen").findOne({ playerId: id }), open = await db.collection("hallway_lost_open").findOne({ playerId: id });
            out.player = { id, name: p.nick || id, lost: doc && doc.lost, rev: doc && doc.rev, hasDoc: !!doc, seen: (seen && seen.ks) || [], open: open ? { k: open.k, t0: open.t0 } : null };
        }
    }
    return out;
}

async function apply(db, p, now = new Date()) {
    const done = {};
    if (p.board) done.board = (await db.collection("hallway_lost").deleteMany(p.board.filter)).deletedCount;
    if (p.player && !p.player.missing) {
        const id = p.player.id;
        if (p.player.hasDoc) { const r = await db.collection("hallway_progress").updateOne({ playerId: id, rev: p.player.rev === undefined ? { $exists: false } : p.player.rev }, { $set: { lost: { ...FRESH, coins: {} }, updatedAt: now.toISOString() }, $inc: { rev: 1 } }); done.record = r.matchedCount ? "reset" : "changed meanwhile: run it again"; }
        done.seen = (await db.collection("hallway_lost_seen").deleteMany({ playerId: id })).deletedCount;
        done.open = (await db.collection("hallway_lost_open").deleteMany({ playerId: id })).deletedCount;
    }
    return done;
}

function show(p) {
    if (p.board) { console.log(`Board, ${p.board.which}: ${p.board.rows.length} row(s) would go`); for (const r of p.board.rows) console.log(`    ${r.week}  ${r.name || r.playerId}${String(r.playerId).startsWith("visitor:") ? " (Visitor)" : ""}: ${r.points || 0} pts, ${r.finds || 0} finds`); }
    if (p.player) {
        if (p.player.missing) { console.log("No player called " + p.player.missing); return; }
        const l = p.player.lost || {};
        console.log(`${p.player.name} (${p.player.id}): record ${p.player.hasDoc ? `Handed in ${l.streak || 0}, ${l.points || 0} pts, best ${l.best || 0}, missed ${l.missed || 0}, coins ${JSON.stringify(l.coins || {})}, shelf ${(l.shelf || []).length} thing(s)` : "none"} -> all nothing`);
        console.log(`    found list (server): ${p.player.seen.length} thing(s)${p.player.seen.length ? ": " + p.player.seen.join(", ") : ""} -> gone`);
        console.log(`    open search: ${p.player.open ? p.player.open.k + ", started " + new Date(p.player.open.t0).toISOString() : "none"}${p.player.open ? " -> ended" : ""}`);
    }
}

module.exports = { plan, apply, weekOf };

if (require.main === module) {
    (async () => {
        const arg = k => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined; };
        const board = arg("--board"), player = arg("--player"), write = process.argv.includes("--apply");
        if (!board && !player) { console.error("Say what to reset: --board week|all and/or --player NAME (see the top of this file)."); process.exit(2); }
        require("./_env.js").loadEnv(["MONGODB_URI"]);
        const { getDb } = require("../netlify/functions/_db.js"), db = await getDb();
        const p = await plan(db, { board, player }); show(p);
        if (!write) { console.log("\nDry run: nothing written. Add --apply to do it."); process.exit(0); }
        console.log("\nDone:", JSON.stringify(await apply(db, p))); process.exit(0);
    })().catch(e => { console.error(e.message || e); process.exit(1); });
}
