/* One-off: take back the Lost Property hand-ins that were counted twice in players' own records (30 Nov 2026 scan, item 1b).

   WHAT WENT WRONG. From the 29 Nov deploy until the fix (live-lost.js, "read BEFORE the desk's answer") went live, a signed-in hand-in was
   added to the player's record twice: the server added it (hallway-lost.js recordAdd: lost.streak +1, lost.points +points, lost.coins +1 for
   a coin), then the page read that back and added its own +1 / +points / +1 coin on top, and its save won ("the larger wins"). So in
   hallway_progress.lost, for those hand-ins:
     - streak ("Handed in")  one too many each;
     - points                each find's points twice;
     - coins (by kind)       one too many each;
     - best and missed       NOT affected (best is the larger of the two, the same number; misses aren't touched by a hand-in).
   The weekly board (hallway_lost) was right all along: one row a player a week with that week's finds and points, and `at`, the time of
   their last find.

   WHAT THIS DOES, per signed-in player (Visitors have no record):
     - finds and points to take off: the board rows of the weeks from --since on whose last find (`at`) is at or after --since. A row of the
       week --since falls in can hold finds from before it too: those players are marked "mixed" in the dry run (the Hallway opened to
       everybody with that deploy, so a mixed row should only be a tester's; look at those before writing). Late hand-ins and ones past the
       day's cap of 20 were doubled in "Handed in" too but never reach the board, so those few aren't taken off.
     - coins: Habloon coins only began with that same deploy, so every coin handed in so far went through it: each kind is halved, rounded up.
     - never below what's certainly true: "Handed in" never under the player's finds on the board over all weeks, points never under their
       board points over all weeks (a hand-in whose page didn't read the account back wasn't doubled; this stops those going too low).
     - never up: a number is only ever lowered.
     - once: each record it changes is marked lost.repaired { at, streak, points, coins }, and a marked record is left alone after that.
     - each write is conditional on the record being as it was read (its rev), and moves rev on, so a save from the page meanwhile isn't
       written over (that player is listed as skipped: run it again).

   RUN IT after the fix is deployed, soon after (hand-ins after the fix count once; ones between the fix and this run would be taken off
   too, though the floors above limit that). A tab left open from before the fix can save its old, doubled totals again on its next hand-in
   (the larger wins); a dry run the next day shows any that did (they're already marked, so: --force on just those, by --only).

   Dry run (the default; reads only, prints each change):
       node tools/repair-lost-double-count.js --since 2026-11-29T15:20:00Z
   Then, to write:
       node tools/repair-lost-double-count.js --since 2026-11-29T15:20:00Z --apply
   --since   the time the 29 Nov deploy went live (Netlify's deploy list: the deploy of 34561221 / 782e903b), required.
   --only    a comma list of player ids, to look at or repair just those.
   --force   repair records already marked (with --only, for a tab that put the doubled totals back). */
"use strict";

const COIN_KS = ["CF_1_coin_bronze", "CF_5_coin_silver", "CF_10_coin_gold"];
const weekStart = w => Date.parse(w + "T00:00:00Z");
const num = v => (Number.isFinite(v) && v > 0 ? v : 0);

/* what to change: [{ playerId, name, from, to, minus, mixed, skipped? }]; reads only */
async function plan(db, { since, only, force }) {
    const sinceMs = Date.parse(since); if (!Number.isFinite(sinceMs)) throw new Error("--since needs a date and time, e.g. 2026-11-29T15:20:00Z");
    const board = await db.collection("hallway_lost").find({}).toArray(), progress = await db.collection("hallway_progress").find({}).toArray();
    const byPlayer = new Map();
    for (const r of board) {
        if (!r || typeof r.playerId !== "string" || r.playerId.startsWith("visitor:")) continue;
        const p = byPlayer.get(r.playerId) || { all: { finds: 0, points: 0 }, after: { finds: 0, points: 0 }, mixed: false, name: r.name, rows: [] };
        p.all.finds += num(r.finds); p.all.points += num(r.points);
        const at = Date.parse(r.at || ""), ws = weekStart(r.week || "");
        if (Number.isFinite(at) && at >= sinceMs && Number.isFinite(ws) && ws + 7 * 864e5 > sinceMs) {
            p.after.finds += num(r.finds); p.after.points += num(r.points); p.rows.push(r.week + ": " + num(r.finds) + " finds, " + num(r.points) + " pts, last " + r.at);
            if (ws < sinceMs) p.mixed = true;
        }
        byPlayer.set(r.playerId, p);
    }
    const out = [];
    for (const doc of progress) {
        if (!doc || typeof doc.playerId !== "string" || doc.playerId.startsWith("visitor:")) continue;
        if (only && !only.includes(doc.playerId)) continue;
        const lost = doc.lost || {}, b = byPlayer.get(doc.playerId) || { all: { finds: 0, points: 0 }, after: { finds: 0, points: 0 }, mixed: false, rows: [] };
        const coinsWere = lost.coins && typeof lost.coins === "object" ? lost.coins : {};
        if (!b.after.finds && !COIN_KS.some(k => num(coinsWere[k]) > 0)) continue;
        if (lost.repaired && !force) { out.push({ playerId: doc.playerId, name: b.name, skipped: "already repaired " + lost.repaired.at }); continue; }
        const from = { streak: num(lost.streak), points: num(lost.points), coins: Object.fromEntries(COIN_KS.filter(k => num(coinsWere[k])).map(k => [k, coinsWere[k]])) };
        const to = {
            streak: Math.min(from.streak, Math.max(b.all.finds, from.streak - b.after.finds)),
            points: Math.min(from.points, Math.max(b.all.points, from.points - b.after.points)),
            coins: Object.fromEntries(Object.entries(from.coins).map(([k, n]) => [k, Math.ceil(n / 2)]))
        };
        const minus = { streak: from.streak - to.streak, points: from.points - to.points, coins: Object.fromEntries(Object.entries(from.coins).map(([k, n]) => [k, n - to.coins[k]]).filter(([, n]) => n)) };
        if (!minus.streak && !minus.points && !Object.keys(minus.coins).length) continue;
        out.push({ playerId: doc.playerId, name: b.name, rev: doc.rev, from, to, minus, mixed: b.mixed, rows: b.rows });
    }
    return out;
}

/* writes the plan: { done, skipped: [playerId] } */
async function apply(db, list, now = new Date()) {
    const col = db.collection("hallway_progress"); let done = 0; const skipped = [];
    for (const p of list) {
        if (p.skipped) continue;
        const set = { "lost.streak": p.to.streak, "lost.points": p.to.points, "lost.repaired": { at: now.toISOString(), streak: p.minus.streak, points: p.minus.points, coins: p.minus.coins }, updatedAt: now.toISOString() };
        for (const [k, n] of Object.entries(p.to.coins)) set["lost.coins." + k] = n;
        const r = await col.updateOne({ playerId: p.playerId, rev: p.rev === undefined ? { $exists: false } : p.rev }, { $set: set, $inc: { rev: 1 } });
        if (r.matchedCount) done++; else skipped.push(p.playerId);
    }
    return { done, skipped };
}

function show(list) {
    if (!list.length) { console.log("Nothing to repair."); return; }
    for (const p of list) {
        if (p.skipped) { console.log(`${p.playerId} (${p.name || "?"}): ${p.skipped}, left alone`); continue; }
        const coins = Object.keys(p.from.coins).length ? `, coins ${JSON.stringify(p.from.coins)} -> ${JSON.stringify(p.to.coins)}` : "";
        console.log(`${p.playerId} (${p.name || "?"}): Handed in ${p.from.streak} -> ${p.to.streak}, points ${p.from.points} -> ${p.to.points}${coins}${p.mixed ? "   MIXED: its first week's row has finds from before --since too, check this one" : ""}`);
        for (const r of p.rows) console.log("      board " + r);
    }
}

module.exports = { plan, apply };

if (require.main === module) {
    (async () => {
        const arg = k => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined; };
        const since = arg("--since"), only = arg("--only") ? arg("--only").split(",").map(s => s.trim()).filter(Boolean) : null, force = process.argv.includes("--force"), write = process.argv.includes("--apply");
        if (!since) { console.error("Say when the 29 Nov deploy went live: --since 2026-11-29T15:20:00Z (see the top of this file)."); process.exit(2); }
        require("./_env.js").loadEnv(["MONGODB_URI"]);
        const { getDb } = require("../netlify/functions/_db.js"), db = await getDb();
        const list = await plan(db, { since, only, force }); show(list);
        if (!write) { console.log("\nDry run: nothing written. Add --apply to write these."); process.exit(0); }
        const r = await apply(db, list); console.log(`\nWritten: ${r.done}.` + (r.skipped.length ? ` Changed meanwhile, so skipped (run it again): ${r.skipped.join(", ")}` : ""));
        process.exit(0);
    })().catch(e => { console.error(e); process.exit(1); });
}
