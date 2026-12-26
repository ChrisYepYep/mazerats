/* Lost Property (8 Nov 2026, the owner's, second round). hustle sits somewhere in the Hallway, wherever he's placed in the editor's Lost Property tab;
   walk up to him and he asks you to find a Furni Index item lost round the Hallway, half hidden by the furniture. The server picks what and where
   (netlify/functions/hallway-lost.js), keeps the clock and counts the clues. Pick it up, then hand it in at the Lost Property desk, whose book is
   your record of what you've turned in. Leave the Hallway mid-search and the search ends, no points and no miss: go back to hustle for another.
   What you've handed in is kept in the browser, or on the account when signed in (progress.js). Also here: the site's own window for the
   things that open on the Hallway, and the arm that carries things. */
(function () {
    "use strict";
    /* ---------- where hustle sits (29 Nov 2026, his: "Every hour or two he sits in a different place"): one clock for everybody. Time from
       EPOCH is cut into stretches of 60 to 120 whole minutes, each stretch's length and seat drawn from its number by a fixed hash, never the
       same seat twice running. Pure arithmetic on the time, so every page agrees without asking anything; tools/test-hallway-lost.js checks
       it in node (module.exports). The server doesn't check where a search starts, so it needn't know. ---------- */
    const HUSTLE_EPOCH = Date.UTC(2026, 10, 1), hash32 = n => { let h = (n ^ 0x5bd1e995) >>> 0; h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0; h = Math.imul(h ^ (h >>> 12), 0x297a2d39) >>> 0; return (h ^ (h >>> 15)) >>> 0; };
    let schedMemo = null;
    /* the stretch `t` falls in, and the seat (0 to n-1) for it: { seat, from, to } */
    function hustleSlot(t, n) {
        n = Math.max(1, n | 0); if (!(t >= HUSTLE_EPOCH)) return { seat: 0, from: -Infinity, to: HUSTLE_EPOCH, i: -1 };
        let m = schedMemo && schedMemo.n === n && schedMemo.from <= t ? schedMemo : { n, i: 0, from: HUSTLE_EPOCH, seat: hash32(1e6) % n };
        for (;;) { const to = m.from + (60 + hash32(m.i) % 61) * 60e3; if (t < to) { schedMemo = m; return { seat: m.seat, from: m.from, to, i: m.i }; } const i = m.i + 1; m = { n, i, from: to, seat: n > 1 ? (m.seat + 1 + hash32(i + 2e6) % (n - 1)) % n : 0 }; }
    }
    if (typeof module !== "undefined" && module.exports) module.exports = { hustleSlot, HUSTLE_EPOCH };
    const LIVE = typeof window !== "undefined" && window.HallwayLive; if (!LIVE) return;
    const PLAY = !!window.HALLWAY_PLAY;
    /* the first spots, by the tile next to the furniture that half hides them, kept for a map saved before the Lost Property tab */
    const OLD_SPOTS = [["Ground", 58, 46], ["Ground", 75, 15], ["Ground", 83, 15], ["Ground", 91, 15], ["Floor 1", 71, -10], ["Floor 1", 151, -16], ["Floor 2", 60, -21], ["Ground", 94, -7], ["Ground", 73, 3], ["Ground", 86, 3], ["Floor 1", 36, -1], ["Floor 2", 20, 15], ["Floor 2", 26, 5], ["Floor 2", 26, 8], ["Ground", 78, 2], ["Ground", 67, 0], ["Floor 1", 83, -12], ["Ground", 71, 4], ["Ground", 74, 15], ["Ground", 82, 15], ["Ground", 84, 5], ["Ground", 58, 38]];
    const today = () => new Date().toISOString().slice(0, 10);
    const prog = () => window.HallwayProgress, ROUND = "hallway-lost-round", CARRY = "hallway-carrying", VISITOR = "hallway-visitor";
    /* the clock and the points: the board's come from the server, on its clock; these are what the page shows meanwhile, worked out the same way */
    const LIMIT_MS = 15 * 60e3, START_WAIT_MS = 3000, GRACE_MS = 20e3, MIN_SECS = 20, LOSTFN = "/.netlify/functions/hallway-lost";      // GRACE_MS: the server's GRACE_SECS
    const pointsFor = (secs, hints) => { const s = Math.max(MIN_SECS, secs); if (s * 1000 > LIMIT_MS + GRACE_MS) return 0; return Math.round((100 + 900 * Math.max(0, 1 - Math.min(s * 1000, LIMIT_MS) / LIMIT_MS)) / 10) * 10 + 150 * Math.max(0, 3 - (hints | 0)); };
    const visitor = () => { try { return localStorage.getItem(VISITOR) || undefined; } catch (e) { return undefined; } };
    /* every search goes through the server on the site, signed in or not; the editor on its own has no server, so it chooses for itself */
    const adminHeader = () => { try { const t = localStorage.getItem("mazerats_admin_token"); return t ? { "x-admin-token": t } : {}; } catch (e) { return {}; } };      // an admin walking it before it opens still saves (10 Nov scan, server finding 7)
    const lostPost = body => { if (!PLAY) return Promise.resolve(null); return fetch(LOSTFN, { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json", Accept: "application/json", ...adminHeader() }, body: JSON.stringify({ ...body, v: visitor() }) }).then(r => r.json().catch(() => ({})).then(j => r.ok ? j : { error: j.error || "status " + r.status, status: r.status, noSwaps: !!j.noSwaps, onlyOne: !!j.onlyOne, closed: !!j.closed, wait: +j.wait || 0 })).catch(() => ({ error: "offline" })); };      // closed and wait too (29 Nov launch scan): the desk's 409 "closed" was read as the search ended, handed in "Not counted"
    /* "ask for a different one": a few times a search, on the same clock, as the server allows (9 Nov scan, finding 2) */
    const MAX_SWAPS = 2;
    let carryPts = 0;
    let things = null, imgs = new Map(); const thingImg = f => { let i = imgs.get(f); if (!i) { i = new Image(); let tries = 0; i.onload = () => LIVE.wake(); i.onerror = () => { if (++tries <= 6) setTimeout(() => { i.src = "art/ideas/lost/" + f + "?r=" + tries; }, 1500 * tries); }; i.src = "art/ideas/lost/" + f; imgs.set(f, i); } return i; };
    if (PLAY && window.HallwayProgress) HallwayProgress.load();
    /* the list of things; asked for again before a search if it didn't come (scan 18 Nov evening: with no list, hustle said nothing was
       missing while the server had already started the clock) */
    let thingsAsk = null;
    const loadThings = () => thingsAsk || (thingsAsk = fetch("art/ideas/lost.json").then(r => r.ok ? r.json() : Promise.reject(new Error(String(r.status)))).then(j => { things = j.filter(t => t && t.name && t.name.trim()); restore(); }).catch(() => { if (!things) things = []; thingsAsk = null; }));
    loadThings();
    /* only ducks and Habloon coins (29 Nov 2026): every duck first, then coins. The server says how many ducks are left with each search and
       hand-in; until it has, the page goes by its own record */
    const ducks = () => (things || []).filter(t => t.kind === "duck"), isCoin = t => !!t && t.kind === "coin";
    let ducksLeftSrv = null;
    const shelfSet = () => new Set(((prog() && prog().get().lost) || {}).shelf || []);
    /* by the server's count where it has given one, else this page's shelf (29 Nov 2026 launch scan, his) */
    function allDucksIn() { if (ducksLeftSrv !== null) return ducksLeftSrv === 0; const d = ducks(), have = shelfSet(); return d.length > 0 && d.every(t => have.has(t.k)); }
    const COIN_WEIGHT = { copper: 60, silver: 30, gold: 10 };
    let round = null, carrying = null;
    const KIND_OF = k => k === "sofa" || k === "ghsofa" ? "sofa" : k === "chair" || k === "ghchair" ? "chair" : /table/.test(k) ? "table" : /^ero/.test(k) ? "planter" : null;
    const tilesOf = p => window.FurniParts && FurniParts.tiles ? FurniParts.tiles(p) : [[p.x, p.y]];
    function kindAt(l, x, y) { let best = null, bd = 9; for (const p of (l.props || [])) { const kind = KIND_OF(p.k); if (!kind) continue; for (const [tx, ty] of tilesOf(p)) { const d = Math.max(Math.abs(tx - x), Math.abs(ty - y)); if (d <= 1 && (d < bd || (d === bd && best === "planter" && kind !== "planter"))) { bd = d; best = kind; } } } return best; }
    /* the spots, as the editor's Lost Property tab saves them in the map: { level, x, y, skip } (skip: the things that don't show well there) */
    /* both maps' floors and spots (12 Nov 2026, the Events Gallery): the server deals a spot from either, so a round may be in the other one */
    const rootOf = map => LIVE.root || map, allLevels = map => { const r = rootOf(map); return r ? [...(r.levels || []), ...((r.gallery && r.gallery.levels) || [])] : []; };
    const levelOf = (map, raw) => allLevels(map).find(q => raw.level !== undefined && raw.level !== null ? q.id === raw.level : q.name === raw.name);
    function mapSpots() { const map = LIVE.map; if (!map) return []; const r = rootOf(map); return [...(r.lostSpots || OLD_SPOTS), ...((r.gallery && r.gallery.lostSpots) || [])].map(s => { const raw = Array.isArray(s) ? { name: s[0], x: s[1], y: s[2] } : s, l = raw && levelOf(map, raw); if (!l || l.k < 0) return null; return { l, x: raw.x, y: raw.y, skip: raw.skip || [], raw }; }).filter(Boolean); }
    /* a spot can be under a table, a chair or a sofa (8 Nov 2026, his): you can't stand there, so it's picked up from a free tile beside it */
    const underFurni = spot => !LIVE.tileFree(spot.l)(spot.x, spot.y);
    const reachFrom = spot => { if (!underFurni(spot)) return [[spot.x, spot.y]]; const free = LIVE.tileFree(spot.l), out = []; for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) if (free(spot.x + i, spot.y + j)) out.push([spot.x + i, spot.y + j]); return out; };
    /* a spot nobody can pick up is never used (9 Nov scan, content finding 1: G 96,-8, under a table with a chair on every side). The server's
       spotsOf skips the same ones, worked out from the map (_hallway-map.js pickUpFrom); here the engine can also say whether the free tile is
       reached at all */
    const canPickUp = spot => { const r = LIVE.editorApi && LIVE.editorApi().lostSpotReachable; return r ? r(spot.l, spot.x, spot.y) : reachFrom(spot).length > 0; };
    /* small steps only where there are some (9 Nov scan, content finding 2: 11 spots with nothing near were told "I sat on some small steps"):
       a tile within 2 that a flight lifts. Anywhere else hint 2 says the neutral "I wandered about a bit" */
    const nearSteps = spot => { if (!(spot.l.steps || []).length || !LIVE.tileZ) return false; for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) { const x = spot.x + i, y = spot.y + j, z = LIVE.nodeZ(spot.l, x, y); if (z !== undefined && z !== LIVE.tileZ(spot.l, x, y)) return true; } return false; };
    const kindOf = spot => kindAt(spot.l, spot.x, spot.y) || (nearSteps(spot) ? "steps" : null);
    /* how much of a thing shows at a spot, with whatever stands in front of it cut away: null until the pictures are in */
    const vis = document.createElement("canvas"); vis.width = 33; vis.height = 56; const vg = vis.getContext("2d", { willReadFrequently: true });
    /* xmas: with Christmas on or off, whichever is showing now (24 Dec 2026, the bug scan: a tree covered a whole place, measured without it) */
    function showsAt(spot, thing, xmas) { if (xmas !== undefined && !!window.hallwayXmas !== !!xmas) { const was = window.hallwayXmas; window.hallwayXmas = !!xmas; try { return showsAt(spot, thing); } finally { window.hallwayXmas = was; } } const im = thingImg(thing.f); if (!im.complete || !im.naturalWidth) return null; const z = LIVE.nodeZ(spot.l, spot.x, spot.y) || 0, p = LIVE.mapPoint(spot.x + .5, spot.y + .5, z), x0 = Math.round(p[0]) - 16, y0 = Math.round(p[1]) - 50, count = () => { const d = vg.getImageData(0, 0, 33, 56).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 127) n++; return n; };
        vg.clearRect(0, 0, 33, 56); vg.drawImage(im, 16 - (im.naturalWidth >> 1), 50 - im.naturalHeight + 3); const all = count(); if (!all) return null; LIVE.as({ x: spot.x, y: spot.y, z, l: spot.l, dir: 2, frame: 0, st: null, under: underFurni(spot) }, () => LIVE.cutInFront(vg, x0, y0)); return count() / all; }
    const shuffled = list => { const o = [...list]; for (let i = o.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; } return o; };
    /* per tab (10 Nov scan, server finding 13): a second Hallway tab read it and cancelled the first tab's search */
    const saveRound = () => { try { if (round) sessionStorage.setItem(ROUND, "1"); else sessionStorage.removeItem(ROUND); } catch (e) { /* this visit only */ } };
    /* the other Hallway tabs (29 Nov 2026 launch scan, his). The server keeps one search a player, and a second tab asking hustle gets the same
       one back, so: a tab that closes doesn't end it while another tab still has it on or carries its find; a find, a swap or a miss in one
       tab ends it quietly in the others (hustle gives it back if asked); and only one tab counts a miss */
    const TAB = Math.random().toString(36).slice(2), tabs = new Map(), chan = (() => { try { return typeof BroadcastChannel === "function" ? new BroadcastChannel("hallway-lost") : null; } catch (e) { return null; } })();
    const busyHere = () => !!(round || (carrying && carryMeta));
    const tellTabs = (what, t0) => { if (!chan) return; try { chan.postMessage({ from: TAB, what, busy: what !== "bye" && busyHere(), t0: t0 || (round ? round.t0 : 0) }); } catch (e) { /* alone, then */ } };
    const otherTabBusy = () => [...tabs.values()].some(b => b);
    const sameSearch = t0 => !!round && Math.abs((t0 || 0) - round.t0) < 15e3;      // each tab's t0 is the server's, give or take the trip
    if (chan) chan.onmessage = e => { const m = e.data; if (!m || m.from === TAB) return; if (m.what === "bye") tabs.delete(m.from); else tabs.set(m.from, !!m.busy); if (m.what === "who") tellTabs("here");
        if ((m.what === "found" || m.what === "swap" || m.what === "missed") && sameSearch(m.t0)) { round = null; saveRound(); tick(); LIVE.wake(); } };
    tellTabs("who");
    const MISSED = "hallway-lost-missed";      // the t0 of the last search a miss was counted for, by any tab
    const missCounted = t0 => { try { const was = +localStorage.getItem(MISSED); if (was && Math.abs(was - t0) < 15e3) return true; localStorage.setItem(MISSED, String(t0)); } catch (e) { /* this tab only */ } return false; };
    /* the editor on its own: a thing you haven't found, at a spot that suits it */
    /* by the server's rules (hallway-lost.js choose): a duck not yet handed in while there are any, then coins, copper 60, silver 30, gold 10 */
    function chooseHere(notK, swap) { const sp = mapSpots().filter(s => LIVE.map.levels.includes(s.l)).filter(canPickUp), have = shelfSet(), rnd = list => list[Math.floor(Math.random() * list.length)]; if (!sp.length) return null;
        const left = ducks().filter(t => !have.has(t.k));
        if (left.length) { let pool = left.filter(t => t.k !== notK); if (!pool.length && !swap) pool = left; if (!pool.length) return null; for (const t of shuffled(pool)) { const fit = sp.filter(s => !s.skip.includes(t.k)); if (fit.length) return { thing: t, spot: rnd(fit) }; } return { thing: rnd(pool), spot: rnd(sp) }; }
        const coins = (things || []).filter(isCoin); if (!coins.length) return null; let n = Math.random() * coins.reduce((s, t) => s + (COIN_WEIGHT[t.coin] || 0), 0), t = coins[0]; for (const c of coins) { n -= COIN_WEIGHT[c.coin] || 0; if (n < 0) { t = c; break; } }
        const fit = sp.filter(s => !s.skip.includes(t.k)); return { thing: t, spot: rnd(fit.length ? fit : sp) }; }
    /* a search from the server's answer */
    function fromServer(r) { const map = LIVE.map, thing = things && things.find(t => t.k === r.k), l = map && levelOf(map, { level: r.spot.level, name: r.spot.name }); if (typeof r.ducksLeft === "number") ducksLeftSrv = r.ducksLeft; if (!thing || !l) return null; if (r.v) { try { localStorage.setItem(VISITOR, r.v); } catch (e) { /* only this visit */ } } if (r.name) myName = r.name; return { thing, spot: { l, x: r.spot.x, y: r.spot.y, skip: [] }, hints: r.hints | 0, t0: Date.now() - (LIMIT_MS - (typeof r.left === "number" ? r.left : LIMIT_MS)), swapsLeft: typeof r.swapsLeft === "number" ? r.swapsLeft : MAX_SWAPS, resumed: !!r.resumed, shelf: r.shelf }; }
    /* a duck the server has as handed in and this shelf hasn't (26 Dec 2026, the bug scan): its answer was lost on the way, and it's never
       sent for again, so the shelf could never be filled. Put on it at the next search */
    function fillShelf(ks) {
        const p = prog(), lost = p && p.get() && p.get().lost; if (!lost || !Array.isArray(ks)) return;
        const have = shelfSet(), missing = ks.filter(k => typeof k === "string" && !have.has(k)); if (!missing.length) return;
        p.save({ lost: { ...lost, day: lost.day || today(), shelf: [...(lost.shelf || []), ...missing] } });
    }
    let myName = null;
    async function newSearch(swap) {
        let pick;
        /* the server isn't asked until this page knows the things it might name: a start without the list spent the clock, and a swap */
        if (PLAY && !(things && things.length)) { await loadThings(); if (!(things && things.length)) return "nolist"; }
        if (PLAY) { const r = await lostPost({ act: swap ? "swap" : "start" }); if (!r || r.error) { if (r && r.onlyOne && round) { round.onlyOne = true; return "onlyone"; } if (r && r.noSwaps && round) { round.swapsLeft = 0; return "noswaps"; } return r && r.status === 429 ? "busy" : r && (r.error === "offline" || r.status >= 500) ? "offline" : null; } pick = fromServer(r);      // out of reach isn't "nothing missing" (15 Nov scan, live L7)
            /* a thing this page's list doesn't know (the two lists drifted apart): swapped for one it does, on the same clock (10 Nov scan, server finding 21) */
            if (!pick && r.swapsLeft > 0) { const r2 = await lostPost({ act: "swap" }); if (r2 && !r2.error) pick = fromServer(r2); } }
        else { const was = swap && wanted(); if (was && was.swapsLeft === 0) return "noswaps"; const c = chooseHere(was && was.thing.k, !!swap); if (!c && was && ducks().filter(t => !shelfSet().has(t.k)).length === 1 && !isCoin(was.thing)) { was.onlyOne = true; return "onlyone"; } if (c) pick = { ...c, hints: 0, t0: was ? was.t0 : Date.now() + START_WAIT_MS, swapsLeft: was ? (was.swapsLeft === undefined ? MAX_SWAPS : was.swapsLeft) - 1 : MAX_SWAPS }; }
        if (!pick) return null; if (PLAY) fillShelf(pick.shelf); round = pick; saveRound(); tellTabs(swap ? "swap" : "start"); window.hwTrack(swap ? "hallway_lost_swap" : "hallway_lost_start"); thingImg(pick.thing.f); tick(); LIVE.wake(); return pick;
    }
    /* coming back: a search you left has ended (his: go back to hustle). What you were carrying you still have. */
    function restore() { let polls = 0; const wait = setInterval(() => { if (!LIVE.map) { if (++polls > 600) clearInterval(wait); return; } clearInterval(wait);
        /* not a search this page has just started (29 Nov launch scan): with the list late, restore() runs from the start's own loadThings(), and a quick start was cancelled */
        try { if (sessionStorage.getItem(ROUND) && !round) { sessionStorage.removeItem(ROUND); if (!otherTabBusy()) lostPost({ act: "cancel" }); }      /* not while another tab still has it */ try { localStorage.removeItem(ROUND); } catch (e) { /* the old shared flag */ } const c = localStorage.getItem(CARRY), t = c && things.find(q => q.k === c); if (t) { setCarry(t); carryPts = +localStorage.getItem(CARRY + "-pts") || 0; try { const m = JSON.parse(localStorage.getItem(CARRY + "-at") || "null"); carryMeta = m && m.k === t.k && m.at && m.t0 ? m : null; carrySaved = !!carryMeta; } catch (e) { carryMeta = null; } } } catch (e) { /* start afresh */ } tick(); }, 200); }
    /* leaving: the search ends on the server too */
    /* not when the page is only being kept for Back and Forward (e.persisted): brought back, it's still mid-search, and so is the server
       (scan 18 Nov evening). If it's thrown away instead, the next visit's restore() ends the search */
    addEventListener("pagehide", e => { if (e.persisted) return; tellTabs("bye"); if (!round || !PLAY || otherTabBusy()) return; try { const b = new Blob([JSON.stringify({ act: "cancel", v: visitor() })], { type: "application/json" }); navigator.sendBeacon(LOSTFN, b); try { sessionStorage.removeItem(ROUND); } catch (e) { /* restore() sends a second cancel, which is harmless */ } } catch (e) { /* it ends when they next start one */ } });
    function setCarry(t) { carrying = t; window.HallwayCarry.item = t ? thingImg(t.f) : null; try { if (t) localStorage.setItem(CARRY, t.k); else localStorage.removeItem(CARRY); } catch (e) { /* only this visit */ } LIVE.wake(); }
    const wanted = () => round;

    /* ---------- what's in front of what: on your own floor, whatever's nearer the camera; across floors, the floor above is in front ---------- */
    function inFront(l, x, y) { const w = LIVE.walker; if (!w) return false; const wl = LIVE.floor || w.l; if (l === wl) return x + y > w.x + w.y; return (l.k || 0) > (wl.k || 0); }

    /* ---------- the thing on the floor: half hidden by whatever's in front of it, and seen from any floor (his: "it should always show") ---------- */
    const cv = document.createElement("canvas"); cv.width = 33; cv.height = 56; const g = cv.getContext("2d", { willReadFrequently: true });
    let preview = null, thingKey = "";          // the editor's Lost Property tab: { spot, thing } to look at
    function showing() { if (preview) return preview; if (carrying || !round) return null; return round; }
    function where(t) { const z = LIVE.nodeZ(t.spot.l, t.spot.x, t.spot.y) || 0, p = LIVE.mapPoint(t.spot.x + .5, t.spot.y + .5, z); return { z, X: Math.round(p[0]), Y: Math.round(p[1]) }; }
    /* a thing on the map that's showing: a search in the Hallways was drawn on the Events Gallery's floor at the same spot (28 Nov scan) */
    const onThisMap = l => !!(LIVE.map && LIVE.map.levels.includes(l));
    function drawThing(c, ox, oy, nearer) {
        const t = showing(); if (!t || !onThisMap(t.spot.l)) return; const im = thingImg(t.thing.f); if (!im.complete || !im.naturalWidth) return; if (inFront(t.spot.l, t.spot.x, t.spot.y) !== nearer) return;
        const q = where(t), x0 = q.X - 16, y0 = q.Y - 50, m = LIVE.mood(), key = [x0, y0, t.spot.l.id, im.src, LIVE.tileGen, m ? m.a + m.b + (Math.round((+m.f || 0) * 40) / 40) : "-", nearer].join("|");
        /* cut and tinted once for its spot, the map and the light as they are, not every frame (10 Nov scan) */
        if (key !== thingKey) { thingKey = key; g.clearRect(0, 0, 33, 56); g.imageSmoothingEnabled = false; g.drawImage(im, 16 - (im.naturalWidth >> 1), 50 - im.naturalHeight + 3);
            LIVE.as({ x: t.spot.x, y: t.spot.y, z: q.z, l: t.spot.l, dir: 2, frame: 0, st: null, under: underFurni(t.spot) }, () => { LIVE.cutInFront(g, x0, y0); LIVE.tint(g); }); }
        c.save(); c.translate(ox, oy); c.scale(LIVE.zoom, LIVE.zoom); c.imageSmoothingEnabled = false; c.drawImage(cv, x0, y0); c.restore();
    }

    /* ---------- hustle, sitting where he's been put (map.hustle: { level, x, y }, a chair or sofa tile). Before he's been put anywhere,
       the seat nearest the Lost Property desk. His look is saved in art/npc/hustle, so it never changes ---------- */
    const SEAT_LIFT = 3;
    const seatAt = (l, x, y) => (l.props || []).find(p => (p.k === "chair" || p.k === "sofa" || p.k === "barstool" || p.k === "ghsofa" || p.k === "ghchair") && tilesOf(p).some(t => t[0] === x && t[1] === y)) || null;
    const facing = p => { const r = window.FurniParts ? FurniParts.rotOf(p) : (p.rot || 0); return p.k === "sofa" || p.k === "ghsofa" || p.k === "ghchair" ? (r ? 2 : 4) : [2, 4, 6, 0][r & 3]; };
    /* his seats (29 Nov 2026): map.hustleSeats [{ level, x, y }], picked in the editor's Lost Property tab, one at a time by hustleSlot. With
       none, map.hustle, his one seat from before; with neither, the seat nearest the desk. A seat whose chair has gone is left out. */
    let seatKey = "", seatWas = null, seatsOk = [], held = null, forced = null, goingToHim = false;
    const seatOf = (map, h) => { const l = h && map.levels.find(q => q.id === h.level), p = l && seatAt(l, h.x, h.y); return p ? { l, x: h.x, y: h.y, p, dir: facing(p) } : null; };
    function scheduledSeat() {
        const map = LIVE.map; if (!map) return null; const h = map.hustle, list = Array.isArray(map.hustleSeats) ? map.hustleSeats : [], key = JSON.stringify(h || null) + JSON.stringify(list) + map.levels.map(l => (l.props || []).length + "/" + (l.wallItems || []).length).join();
        if (key !== seatKey || (seatWas && !map.levels.includes(seatWas.l))) { seatKey = key; seatsOk = list.map(q => seatOf(map, q)).filter(Boolean); seatWas = seatOf(map, h);
            if (!seatWas) { let best = null, bd = 1e9; for (const d of desks()) for (const p of (d.l.props || [])) { if (p.k !== "chair" && p.k !== "sofa") continue; for (const [x, y] of tilesOf(p)) { const dd = Math.hypot(x - d.front[0], y - d.front[1]); if (dd < bd) { bd = dd; best = { l: d.l, x, y, p, dir: facing(p) }; } } } seatWas = best; } }
        if (forced !== null && seatsOk[forced]) return seatsOk[forced];      // the editor's "sit him here to look"
        return seatsOk.length ? seatsOk[hustleSlot(Date.now(), seatsOk.length).seat] : seatWas;
    }
    /* he doesn't get up mid-conversation: while you're talking to him, walking up to him, or waiting on his answer, he stays where he was, and
       moves once you've gone. A search or a find carried is his clock's business, not his seat's, so nothing else minds where he is */
    const nearSeat = s => { const w = LIVE.walker; if (!s || !w) return false; const wl = w.seat ? w.seat.l : w.l; return wl === s.l && Math.max(Math.abs(Math.round(w.x) - s.x), Math.abs(Math.round(w.y) - s.y)) <= 1; };
    function hustleSeat() {
        const s = scheduledSeat(), map = LIVE.map;
        if (held && held !== s && map && map.levels.includes(held.l) && seatAt(held.l, held.x, held.y) && (repliesBox || busy || goingToHim || (talked && nearSeat(held)))) return held;
        held = s; return s;
    }
    const npcCv = document.createElement("canvas"); npcCv.width = 33; npcCv.height = 56; const ng = npcCv.getContext("2d", { willReadFrequently: true });
    const npcImg = (dir, act) => { const f = "art/npc/hustle/s-" + dir + "-" + act + "-0.png"; let i = imgs.get(f); if (!i) { i = new Image(); i.onload = () => LIVE.wake(); LIVE.loadPic(i, f); imgs.set(f, i); } return i; };
    let lastHead = null, hustleHit = null, npcKey = "";
    function drawHustle(c, ox, oy, nearer) {
        const s = hustleSeat(); if (!s) { lastHead = null; hustleHit = null; npcKey = ""; return; } if (inFront(s.l, s.x, s.y) !== nearer) return;
        let im = npcImg(s.dir, "sit"); if (!im.complete || !im.naturalWidth) im = npcImg(s.dir, "std"); if (!im.complete || !im.naturalWidth) return;
        const z = (LIVE.nodeZ(s.l, s.x, s.y) || 0) + SEAT_LIFT, p = LIVE.mapPoint(s.x + .5, s.y + .5, z), X = Math.round(p[0]), Y = Math.round(p[1]), x0 = X - 16, y0 = Y - 50;
        /* cut and tinted once for where he sits, the map as it is and the light as it is, not every frame (10 Nov scan: 2.5ms of every frame) */
        const m = LIVE.mood(), key = [x0, y0, s.l.id, im.src, LIVE.tileGen, m ? m.a + m.b + (Math.round((+m.f || 0) * 40) / 40) : "-", nearer].join("|");
        if (key !== npcKey) { npcKey = key; ng.clearRect(0, 0, 33, 56); ng.drawImage(im, 0, 0);
            LIVE.as({ x: s.x, y: s.y, z, l: s.l, dir: s.dir, frame: 0, st: null, seat: { x: s.x, y: s.y, l: s.l, dir: s.dir, p: s.p } }, () => { LIVE.cutInFront(ng, x0, y0); LIVE.tint(ng); });
            hustleHit = { x0, y0, a: ng.getImageData(0, 0, 33, 56).data, s }; }
        c.save(); c.translate(ox, oy); c.scale(LIVE.zoom, LIVE.zoom); c.imageSmoothingEnabled = false; c.drawImage(npcCv, x0, y0); c.restore();
        lastHead = [X, y0 + 14];
    }
    const onHustle = (px, py) => { const h = hustleHit; if (!h) return false; const x = Math.floor(px - h.x0), y = Math.floor(py - h.y0); if (x < 0 || y < 0 || x >= 33 || y >= 56) return false; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const X = x + i, Y = y + j; if (X >= 0 && Y >= 0 && X < 33 && Y < 56 && h.a[(Y * 33 + X) * 4 + 3] > 100) return true; } return false; };
    /* the tiles you can talk to him from: next to his seat, or the seat beside his */
    const nextTo = s => { const free = LIVE.tileFree(s.l), out = []; for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) { const x = s.x + i, y = s.y + j; if (free(x, y)) out.push([x, y]); } return out; };
    const byHustle = () => { const s = hustleSeat(), w = LIVE.walker; if (!s || !w || w.walking) return false; const wl = w.seat ? w.seat.l : w.l; if (wl !== s.l) return false; return Math.max(Math.abs(Math.round(w.x) - s.x), Math.abs(Math.round(w.y) - s.y)) <= 1; };

    let layerErrors = 0; const safe = fn => (c, ox, oy) => { try { fn(c, ox, oy); } catch (e) { if (++layerErrors <= 3) console.error("Lost Property:", e); } };
    LIVE.add({ under: safe((c, ox, oy) => { drawThing(c, ox, oy, false); drawHustle(c, ox, oy, false); }), over: safe((c, ox, oy) => { drawThing(c, ox, oy, true); drawHustle(c, ox, oy, true); placeBubbles(); }), still: true });

    /* ---------- picking it up. On the site the find goes to the server at the DESK, not here (15 Nov 2026): the desk is shut for a search's first
       minute (HANDIN_MIN_SECS in hallway-lost.js; two minutes until 1 Dec 2026, the owner's, not announced), so the server can only hold to that if the find is posted
       there. What's carried keeps what the desk will need: the thing, where it was, and when its search began. The points shown till then are
       the page's own reckoning; the desk's answer replaces them ---------- */
    function pick() {
        const t = showing(); if (!t || t === preview) return; const secs = Math.round((Date.now() - (t.t0 || Date.now())) / 1000); carryPts = pointsFor(PLAY ? Math.max(secs, 60) : secs, t.hints); round = null; saveRound();      // no hand-in before one minute (two until 1 Dec 2026), so never more than that pays
        carryMeta = { k: t.thing.k, at: { level: t.spot.l.id, x: t.spot.x, y: t.spot.y }, t0: t.t0 || Date.now(), hints: t.hints | 0 }; setCarry(t.thing); window.hwTrack("hallway_lost_found");
        say("You", "Got it! That's " + the(t.thing) + ".", false, 5000); flash("Found it!", fmt(secs * 1000) + " to find" + (t.hints ? ", " + t.hints + (t.hints === 1 ? " clue" : " clues") : ", no clues") + ". Hand it in at the desk.");
        saveCarryPts(); tellTabs("found", t.t0); tick();
    }
    let carryMeta = null, carrySaved = false;      // carrySaved: the browser took it, so its going means another tab handed it in
    const saveCarryPts = () => { try { if (carrying) { localStorage.setItem(CARRY + "-pts", String(carryPts)); if (carryMeta) { localStorage.setItem(CARRY + "-at", JSON.stringify(carryMeta)); carrySaved = true; } } else { carrySaved = false; localStorage.removeItem(CARRY + "-pts"); localStorage.removeItem(CARRY + "-at"); } } catch (e) { /* this visit */ } };

    /* THE SAME FIND IN TWO TABS (26 Dec 2026, the bug scan). A second tab opened while something's carried carries it too. Handed in by one,
       the other let go of it only on a reload: its own hand-in said "Not counted", and cleared whatever the first had picked up since.
       Now it lets go as soon as the browser's copy isn't its own, and leaves that copy alone */
    function handedElsewhere() {
        if (!carrying || !carryMeta || !carrySaved || handing) return false;
        try { const m = JSON.parse(localStorage.getItem(CARRY + "-at") || "null"); if (m && m.t0 === carryMeta.t0) return false; } catch (e) { return false; }
        carryPts = 0; carryMeta = null; carrySaved = false; carrying = null; window.HallwayCarry.item = null; tellTabs("here"); tick(); LIVE.wake(); return true;
    }
    if (PLAY) addEventListener("storage", e => { if (e.key === CARRY + "-at") handedElsewhere(); });

    LIVE.onClick((px, py) => {
        const t = showing(); if (t && t !== preview && t.thing && onThisMap(t.spot.l)) { const q = where(t), hw = (t.thing.w >> 1) + 3; if (Math.abs(px - q.X) <= hw && py <= q.Y + 5 && py >= q.Y - t.thing.h - 4) { const w = LIVE.walker, from = reachFrom(t.spot).sort((a, b) => Math.hypot(a[0] - w.x, a[1] - w.y) - Math.hypot(b[0] - w.x, b[1] - w.y)); if (!w.walking && w.l === t.spot.l && from.some(([x, y]) => Math.round(w.x) === x && Math.round(w.y) === y)) { pick(); return true; } for (const [x, y] of from) if (LIVE.walkTo(t.spot.l, x, y, pick)) return true;
            /* boxed in by furniture: from a seat beside it, sitting down (9 Nov 2026, his) */
            const api = LIVE.editorApi && LIVE.editorApi(), seats = api && api.lostSeatsBeside ? api.lostSeatsBeside(t.spot.l, t.spot.x, t.spot.y) : [];
            if (w.seat && !w.walking && seats.some(([x, y]) => w.seat.l === t.spot.l && w.seat.x === x && w.seat.y === y)) { pick(); return true; }
            for (const [x, y] of seats.sort((a, b) => Math.hypot(a[0] - w.x, a[1] - w.y) - Math.hypot(b[0] - w.x, b[1] - w.y))) if (LIVE.sitOn && LIVE.sitOn(t.spot.l, x, y, pick)) return true; } }
        /* hustle: walk up to him */
        if (onHustle(px, py)) { if (repliesBox || busy) return true; talked = false; if (byHustle()) { talk(); return true; } const s = hustleSeat(), w = LIVE.walker, near = nextTo(s).sort((a, b) => Math.hypot(a[0] - w.x, a[1] - w.y) - Math.hypot(b[0] - w.x, b[1] - w.y)); for (const [x, y] of near) if (LIVE.walkTo(s.l, x, y, () => { goingToHim = false; if (byHustle()) talk(); })) { goingToHim = true; return true; } return true; }
        /* the desk's book (29 Nov 2026, his: only the book opens Lost Property): your record, or, carrying something, the way to hand it in.
           The rest of the desk is the floor behind it, which can be walked (editor.js stairLevels "behind the Lost Property counter") */
        const desk = deskAt(px, py); if (desk && onBook(desk, px, py)) { if (!carrying) { ledger(); return true; } if (standingAt(desk)) { handIn(desk, true); return true; } const f = desk.front; if (LIVE.walkTo(desk.l, f[0], f[1], () => handIn(desk, true))) return true; return false; }
        if (desk) { const b = behind(desk, px); if (b && LIVE.walkTo(b.S, b.x, b.y)) return true; }
        return false;
    });
    /* Enter at the desk (1 Dec 2026, the owner's: walking by keyboard, editor.js useAhead): stood at the counter facing it, the book, as a
       click on it does: your record, or, carrying something, the hand-in */
    if (LIVE.onUse) LIVE.onUse((l, x, y, fx, fy) => {
        for (const desk of desks(LIVE.floor)) { if (!standingAt(desk) || (desk.q.axis === "y" ? fx !== x - 1 : fy !== y - 1)) continue; if (!carrying) ledger(); else handIn(desk, true); return true; }
        return false;
    });
    /* and his chair is his: an arrow towards it turns you to him rather than sitting you in it */
    if (LIVE.onTaken) LIVE.onTaken((l, x, y) => { const s = hustleSeat(); return !!s && s.l === l && s.x === x && s.y === y; });
    function desks(only) { const map = LIVE.map, out = []; if (!map) return out; const def = (window.WALL_ITEMS || []).find(i => i.id === "i_desk"); if (!def) return out; for (const l of (only ? [only] : map.levels)) for (const q of (l.wallItems || [])) { if (q.k !== "i_desk") continue; const o = Math.round(q.at - def.snapAt), tile = (back, along) => q.axis === "y" ? [q.line - back, o + along] : [o + along, q.line - back]; out.push({ l, q, o, front: tile(-0, 1), fronts: [0, 1, 2, 3, 4].map(k => tile(0, k)) }); } return out; }
    function deskAt(px, py) {
        if (!LIVE.floor) return null;
        for (const d of desks(LIVE.floor)) { const q = d.q, z = LIVE.nodeZ(d.l, d.front[0], d.front[1]) || 0, a = q.axis === "y" ? LIVE.mapPoint(q.line, d.o, z) : LIVE.mapPoint(d.o, q.line, z), b = q.axis === "y" ? LIVE.mapPoint(q.line, d.o + 5, z) : LIVE.mapPoint(d.o + 5, q.line, z), lo = Math.min(a[0], b[0]), hi = Math.max(a[0], b[0]); if (px < lo - 4 || px > hi + 4) continue; const t = (px - a[0]) / (b[0] - a[0]), y = a[1] + (b[1] - a[1]) * t; if (py > y + 4 || py < y - 72) continue; return d; }
        return null;
    }
    /* the open book on the counter, in the desk's own terms: t tiles along it from its start, up pixels over its floor line. Measured on the
       drawn desk (29 Nov 2026): the book runs from 2.4 to 4.1 tiles along, 28 to 40 over the floor line. 30 Nov 2026 (his: it didn't always
       open): the box hugged the book, so a click on its edge or on the counter just in front walked you behind the desk instead. Now it
       takes the counter round the book too, short of the bell */
    const BOOK = { t0: 1.9, t1: 4.6, up0: 20, up1: 50 };
    function onBook(d, px, py) { const q = d.q, z = LIVE.nodeZ(d.l, d.front[0], d.front[1]) || 0, a = q.axis === "y" ? LIVE.mapPoint(q.line, d.o, z) : LIVE.mapPoint(d.o, q.line, z), b = q.axis === "y" ? LIVE.mapPoint(q.line, d.o + 5, z) : LIVE.mapPoint(d.o + 5, q.line, z);
        const t = (px - a[0]) / (b[0] - a[0]) * 5, up = a[1] + (b[1] - a[1]) * t / 5 - py; return t >= BOOK.t0 && t <= BOOK.t1 && up >= BOOK.up0 && up <= BOOK.up1; }
    /* the floor behind the counter that a click on the desk's body stands for: editor.js's stairLevels "behind the Lost Property counter",
       two tiles back from the wall line, 2 to 5 along. The tile nearest along to where it was clicked */
    function behind(d, px) { const S = (LIVE.graphLevels || []).find(r => r.stair && r.stair.lost && r.stair.low === d.l && r.stair.lost.line === d.q.line && r.stair.lost.o === d.o && r.stair.lost.axis === d.q.axis); if (!S) return null;
        const z = LIVE.nodeZ(d.l, d.front[0], d.front[1]) || 0, a = d.q.axis === "y" ? LIVE.mapPoint(d.q.line, d.o, z) : LIVE.mapPoint(d.o, d.q.line, z), b = d.q.axis === "y" ? LIVE.mapPoint(d.q.line, d.o + 5, z) : LIVE.mapPoint(d.o + 5, d.q.line, z);
        const along = Math.max(2, Math.min(5, Math.floor((px - a[0]) / (b[0] - a[0]) * 5))), t = d.q.axis === "y" ? [d.q.line - 2, d.o + along] : [d.o + along, d.q.line - 2];
        return S.tiles.has(t + "") ? { S, x: t[0], y: t[1] } : null; }
    const standingAt = d => { const w = LIVE.walker; return !!w && !w.walking && d.fronts.some(t => t[0] === Math.round(w.x) && t[1] === Math.round(w.y)) && w.l === d.l; };
    /* handing it in: the bell, the book, the points banked */
    /* the desk shut (15 Nov 2026, the owner's words): once per visit to the desk, or again when it's clicked */
    const SEARCH_KEPT_MS = 2 * 86400e3;
    const HANDIN_MIN_MS = 60e3;     // one minute since 1 Dec 2026 (was two), the owner's
    let shutNote = null, shutShown = false, handing = false, deskDown = false;
    function deskClosed(wait) {
        if (shutNote && shutNote.isConnected) return; shutShown = true;
        shutNote = flash("The Lost Property desk is currently closed.", "Come back in " + fmt(wait) + ".", "is-note");
    }
    async function handIn(desk, clicked) {
        if (!carrying || handing) return;
        if (handedElsewhere()) { flash("Already handed in", "You took it to the desk in another tab."); return; }
        const hadAll = allDucksIn();      // before the desk's answer, which says how many are left now
        let pts = carryPts || 0, note = null, refused = false, onRecord = false;
        /* on the site: the desk is shut for the search's first minute, and then the server counts it. A thing carried from before this (no
           carryMeta) was counted when it was picked up, the old way, and is just handed in */
        if (PLAY && carryMeta) {
            const wait = HANDIN_MIN_MS - (Date.now() - carryMeta.t0);
            if (wait > 0) { if (clicked || !shutShown) deskClosed(wait); return; }
            /* standing at the desk after a failed try: not asked again every 300ms, only on a click or the next visit to the desk (18 Nov scan) */
            if (deskDown && !clicked) return;
            /* and the account's totals read again first, so another tab's hand-ins aren't added over (29 Nov 2026 launch scan); still "handing" meanwhile */
            /* (30 Nov scan) read BEFORE the desk's answer, not after: the server adds this hand-in to the account's record as it takes it
               (hallway-lost.js recordAdd), so a copy read after it already had it and the +1 / +points below counted it twice */
            handing = true; let r; try { const P = prog(); if (P && P.refresh) await P.refresh(); if (!carryMeta) return; r = await lostPost({ act: "found", k: carryMeta.k, at: carryMeta.at }); } finally { handing = false; }
            if (!carrying) return;
            if (r && r.closed) { deskDown = true; deskClosed(r.wait || 1000); return; }
            /* the server down or busy (a 5xx, or too many asks) isn't the search ending: the thing is kept, to try again. A 503 had handed it in
               "Not counted" and lost its points, though the search was still open on the server (18 Nov scan) */
            if (r && (r.error === "offline" || r.status >= 500 || r.status === 429)) { deskDown = true; flash("Can't reach Lost Property", "Hold on to it and try the desk again in a moment."); return; }
            /* signed out, or the Hallway shut for maintenance mid-search, isn't the search ending either: kept, and said why (scan 18 Nov evening) */
            if (r && (r.status === 401 || r.status === 403)) { deskDown = true; flash("Lost Property can't take it just now", r.status === 401 ? "You've been signed out. Hold on to it, sign in again, then try the desk." : "Hold on to it and try the desk again later."); return; }
            deskDown = false;
            if (r && r.capped) { pts = 0; note = ["Today's limit reached", "Handed in, but this one won't go on the board"]; }
            /* (1 Dec scan) the desk refused it: nothing went on the record server-side, so nothing goes on the page's record or shelf either */
            else if (r && r.error) { pts = 0; refused = true; note = ["Not counted", "Handed in, but its search had ended"]; }
            else if (r && r.late) { pts = 0; note = ["Not counted", "Handed in, but its search had run out of time"]; }
            else if (r && typeof r.points === "number") pts = r.points;
            if (r && typeof r.ducksLeft === "number") ducksLeftSrv = r.ducksLeft;
            /* asked again after a lost answer (26 Dec 2026): the account's record, read just before, already has this one in its totals */
            onRecord = !!(r && r.repeat && prog() && prog().signedIn);
        }
        ding(); const p = prog(), st = p && p.get(), lost = (st && st.lost) || { shelf: [] }, total = (lost.streak || 0) + (onRecord ? 0 : 1), got = carrying;
        /* a coin is counted by kind, as many as are handed in (29 Nov 2026, his: "The record counts each kind") */
        const coins = { ...(lost.coins || {}) }; if (isCoin(got) && !onRecord) coins[got.k] = (coins[got.k] || 0) + 1;
        if (p && !refused) p.save({ lost: { day: today(), streak: total, shelf: [...new Set([...(lost.shelf || []), got.k])], points: (lost.points || 0) + (onRecord ? 0 : pts), best: Math.max(lost.best || 0, pts), missed: lost.missed || 0, coins, told: !!lost.told } });
        carryPts = 0; carryMeta = null; setCarry(null); saveCarryPts(); tellTabs("here"); window.hwTrack("hallway_lost_handed");
        say("You", "Here's " + the(got) + ", for Lost Property.");
        const lastDuck = !hadAll && !isCoin(got) && allDucksIn();
        if (note) flash(note[0], note[1]); else flash(pts ? "+" + pts + " points" : "Handed in", lastDuck ? "That's every missing duck back in Lost Property. Go and tell hustle." : cap(the(got)) + " is back in Lost Property. That's " + total + " you've brought back."); tick();
    }

    /* ---------- speech bubbles, as the game's: white, rounded, the speaker's name first, the newest at the bottom, the old ones pushed up.
       Each sits over its own speaker: yours over your Habbo, hustle's over hustle. The chat goes when you walk away ---------- */
    let bubbleBox = null; const bubbles = [];
    /* life: gone after that many ms, whatever else is said (29 Nov 2026, his: the "Got it!" bubble stayed up till the desk) */
    function say(who, text, chat, life) { if (life) setTimeout(() => { const i = bubbles.findIndex(q => q.text === text && q.life); if (i >= 0) { bubbles[i].el.remove(); bubbles.splice(i, 1); if (bubbleBox && !bubbles.length && !repliesBox) bubbleBox.hidden = true; LIVE.wake(); } }, life); sayNow(who, text, chat, life); }
    function sayNow(who, text, chat, life) { const stage = document.getElementById("stage") || document.body; if (!bubbleBox) { bubbleBox = document.createElement("div"); bubbleBox.className = "hw-bubbles"; bubbleBox.setAttribute("aria-live", "polite"); stage.appendChild(bubbleBox); } const b = document.createElement("div"); b.className = "hw-bubble"; const n = document.createElement("b"); n.textContent = who + ": "; b.append(n, document.createTextNode(text)); bubbleBox.appendChild(b); bubbles.push({ el: b, at: performance.now(), who: who === H ? "npc" : "you", chat: chat !== false, text, life: !!life }); while (bubbles.length > 3) bubbles.shift().el.remove(); placeBubbles(); LIVE.wake(); }
    function dropChat() { for (let i = bubbles.length - 1; i >= 0; i--) if (bubbles[i].chat) { bubbles[i].el.remove(); bubbles.splice(i, 1); } if (bubbleBox && !bubbles.length) bubbleBox.hidden = true; }
    const youHead = () => { const w = LIVE.walker; if (!w || w.l !== LIVE.floor && !(w.l && w.l.stair) && !w.seat) return null; const p = LIVE.mapPoint(w.x + .5, w.y + .5, w.z); return [Math.round(p[0]), Math.round(p[1]) - 44 + (w.seat ? 8 : 0)]; };
    function placeBubbles() {
        if (!bubbleBox) return; const now = performance.now(); while (!repliesBox && bubbles.length && now - bubbles[0].at > 30000) bubbles.shift().el.remove();
        const heads = { npc: lastHead, you: youHead() }, last = bubbles[bubbles.length - 1], anchor = last ? heads[last.who] || heads.npc || heads.you : heads.npc;
        if (!bubbles.length && !repliesBox || !anchor) { bubbleBox.hidden = true; return; } bubbleBox.hidden = false;
        const v = LIVE.view(), cvs = document.getElementById("view"), r = cvs.getBoundingClientRect(), hostR = bubbleBox.parentNode.getBoundingClientRect(), sx = r.width / v.w * LIVE.zoom, sy = r.height / v.h * LIVE.zoom, sc = LIVE.zoom >= 2 && v.w >= 760 ? 2 : 1;
        const toX = h => r.left - hostR.left + (h[0] - v.x0) * sx, toY = h => r.top - hostR.top + (h[1] - v.y0) * sy, lo = r.left - hostR.left + 4, hi = r.left - hostR.left + r.width - 4;
        bubbleBox.style.transform = "translate(-50%, -100%) scale(" + sc + ")";
        const ax = Math.max(lo + 150 * sc, Math.min(hi - 150 * sc, toX(anchor))); bubbleBox.style.left = Math.round(ax) + "px";
        /* each bubble slides over to its own speaker, kept on screen */
        for (const q of bubbles) { const h = heads[q.who] || anchor, half = q.el.offsetWidth * sc / 2, x = Math.max(lo + half, Math.min(hi - half, toX(h))); q.el.style.transform = "translateX(" + Math.round((x - ax) / sc) + "px)"; }
        /* kept above the walk's bar where it runs along the bottom (a phone): clamped to the stage alone, the answers went under it (29 Nov visual scan, R7) */
        const bar = document.getElementById("playBar"), br = bar && bar.getBoundingClientRect(), floorY = br && br.height && br.top > hostR.top + hostR.height / 2 ? Math.min(hostR.height, br.top - hostR.top) : hostR.height;
        const rh = repliesBox ? repliesBox.offsetHeight + 6 : 0, bh = bubbleBox.offsetHeight * sc, bottom = Math.min(Math.max(toY(anchor) - rh, r.top - hostR.top + bh + 6), floorY - rh - 8); bubbleBox.style.top = Math.round(bottom) + "px";
        if (repliesBox) { const half = repliesBox.offsetWidth / 2, x = Math.max(lo + half, Math.min(hi - half, toX(anchor))); repliesBox.style.left = Math.round(x) + "px"; repliesBox.style.top = Math.round(bottom + 4) + "px"; }
    }
    let repliesBox = null;
    function replies(list) { closeReplies(); repliesBox = document.createElement("div"); repliesBox.className = "hw-replies hw-replies-under"; repliesBox.setAttribute("role", "group"); repliesBox.setAttribute("aria-label", "Reply to hustle"); repliesBox.addEventListener("pointerdown", e => e.stopPropagation()); for (const [text, fn] of list) { const b = document.createElement("button"); b.type = "button"; b.className = "mr-btn btn small"; b.textContent = text; b.addEventListener("click", () => { if (busy) return; busy = true; closeReplies(); say("You", text); setTimeout(() => { busy = false; fn(); }, 500); }); repliesBox.appendChild(b); } (document.getElementById("stage") || document.body).appendChild(repliesBox); placeBubbles(); const first = repliesBox.querySelector("button"); if (first && !matchMedia("(pointer: coarse)").matches && !document.querySelector(".hw-sheet")) first.focus({ preventScroll: true }); }      /* not from under an open window ("Lost Property record" opens it, then asks again): the focus went behind it (29 Nov) */
    function closeReplies() { if (repliesBox) { repliesBox.remove(); repliesBox = null; } }
    const ding = () => { let A; try { if (localStorage.getItem("hallway-music") === "0") return; const C = window.AudioContext || window.webkitAudioContext; A = ding.a || (ding.a = new C()); if (A.state !== "running") A.resume().catch(() => {}); } catch (e) { return; } const t = A.currentTime + .01; for (const [f, v] of [[2093, .09], [3136, .05], [4186, .02]]) { const o = A.createOscillator(), h = A.createGain(); o.type = "sine"; o.frequency.value = f; h.gain.setValueAtTime(0, t); h.gain.linearRampToValueAtTime(v, t + .003); h.gain.exponentialRampToValueAtTime(.0005, t + 1.1); o.connect(h); h.connect(A.destination); o.start(t); o.stop(t + 1.15); }
        /* put to rest once it has rung (1 Dec 2026, the bug scan), as the paper rustle is: a running engine keeps a phone's audio awake */
        clearTimeout(ding.rest); ding.rest = setTimeout(() => { if (A.state === "running") A.suspend().catch(() => {}); }, 1500); };
    const PROPER = /^(christmas|xmas|valentine'?s?|easter|halloween|habbo|habbos|santa|rudolph|london|paris|egypt|egyptian|japanese|chinese|tiki|dragon's|habloons?|quackzar|glukko|deepgrove|nigiri|wasabi|donburi)$/i;
    function nice(name) { return String(name || "").split(" ").map(w => PROPER.test(w) ? w.charAt(0).toUpperCase() + w.slice(1).toLowerCase() : w.toLowerCase()).join(" "); }
    /* "the rubber duck", "a bronze Habloon" (there's more than one of each coin), and a duck with a name of his own just by it ("Quackzar the genie") */
    const OWN_NAME = /^quackzar\b/i, the = t => isCoin(t) ? "a " + nice(t.name) : OWN_NAME.test(t.name) ? nice(t.name) : "the " + nice(t.name), cap = s => s.charAt(0).toUpperCase() + s.slice(1);
    /* his lines come in a few ways each, never the same one twice running (29 Nov 2026, his: "It can't always say the same thing every time
       you go back to him"). His all-ducks words are his own and stay as they are */
    const lastSaid = new Map(), vary = (key, list) => { let i = Math.floor(Math.random() * list.length); if (list.length > 1 && i === lastSaid.get(key)) i = (i + 1 + Math.floor(Math.random() * (list.length - 1))) % list.length; lastSaid.set(key, i); return list[i]; };
    const H = "hustle", asking = t => vary("asking", [
        "It's " + the(t.thing) + ". It's somewhere in the Hallway. Hand it in at the Lost Property desk when you find it.",
        "This time it's " + the(t.thing) + ". It's somewhere in the Hallway. Bring it to the Lost Property desk when you find it.",
        "We're missing " + the(t.thing) + ". It's in the Hallway somewhere. Hand it in at the Lost Property desk once you've got it.",
        "I've lost " + the(t.thing) + ". It'll be somewhere in the Hallway. The Lost Property desk will take it when you find it."]);
    const vincentAbout = () => { const m = LIVE.root || LIVE.map; return !!(m && Array.isArray(m.vincentSeats) && m.vincentSeats.length); };
    const totalIn = () => { const p = prog(), l = p && p.get().lost; return (l && l.streak) || 0; };
    async function startSearch() { busy = true; try { const t = await newSearch(false); if (t === "busy") { say(H, "Lots of people asking just now. Try me again in a little while."); return; } if (t === "offline" || t === "nolist") { say(H, "I can't reach the Lost Property office just now. Try me again in a little while."); return; } if (!t) { say(H, "Actually, I can't think of anything missing right now. Come back in a bit."); return; } say(H, t.resumed ? vary("resumed", ["You're still looking for one, remember?", "You've already got one on the go!", "Hang on, you're still on one."]) + " " + asking(t) : vary("thanks", ["Thank you!", "Brilliant, thank you!", "You're a star.", "Oh, thank you!"]) + " " + asking(t)); chatMenu(); } finally { busy = false; } }
    const DOING = { sofa: "I was having a sit-down on one of the sofas before it went.", chair: "I sat down on a chair for a bit, to look at my notes.", table: "I put my things down on a table for a minute.", planter: "I stopped to look at the plants on the way.", steps: "I sat on some small steps to catch my breath." };
    const floorWords = l => l.k === 0 ? "the Ground floor" : l.name;
    /* a clue, counted: { n, floor, kind, door } or { error: "ended" | "blank" }. hustle words it as his memory; Vincent (live-vincent.js, 29 Nov
       2026) asks the same way, so a clue from him counts the same, and words it as what he saw */
    async function clueFacts(t) {
        /* on the site a clue is only given once the server has counted it (scan 18 Nov evening: a failed ask still showed it, and the
           no-clue bonus was kept) */
        const r = await lostPost({ act: "hint" }); if (PLAY && !(r && typeof r.hints === "number")) return { error: r && r.status === 409 ? "ended" : "blank" };
        t.hints = r && typeof r.hints === "number" ? r.hints : (t.hints || 0) + 1; if (t.hints <= 3) window.hwTrack("hallway_lost_clue"); const sp = t.spot;
        let best = null, bd = 1e9; for (const d of (sp.l.doors || [])) { const nm = d.name || (LIVE.doorName && LIVE.doorName(d)); if (!nm || d.spare) continue; const dx = (d.axis === "x" ? d.at : d.line) - sp.x, dy = (d.axis === "x" ? d.line : d.at) - sp.y, dd = Math.hypot(dx, dy); if (dd < bd) { bd = dd; best = nm; } }
        return { n: t.hints, floor: floorWords(sp.l), kind: kindOf(sp), door: best && bd <= 12 ? best : null, ...spotFacts(t) };
    }
    /* Vincent's clues (30 Nov 2026, his design): { area, near: { what, rel, tell }, landmark: { name, d } } and the rest, worked out from the
       map (live-vincent.js spotFacts); also for his summary, which isn't a clue and isn't counted */
    function spotFacts(t) { const C = window.HallwayClues, sp = t && t.spot; if (!C || !sp || !sp.l) return {}; try { return C.spotFacts(LIVE.root || LIVE.map, { level: sp.l.id, x: sp.x, y: sp.y }, { xmas: !!window.hallwayXmas }) || {}; } catch (e) { console.error("Vincent's clues:", e); return {}; } }
    async function clue(t) {
        const f = await clueFacts(t); if (f.error) return f.error === "ended" ? "I'm not sure that search is still on. Come and ask me again." : "Sorry, my mind's gone blank. Ask me again in a moment.";
        if (f.n === 1) return "I'm fairly sure I was on " + f.floor + " when I lost it.";
        if (f.n === 2) return DOING[f.kind] || "I wandered about a bit, I'll be honest.";
        if (f.n === 3) return f.door ? "Oh, and I remember walking past the door to " + f.door + "." : "I didn't go far from where I sat, I'm sure of that.";
        return "That's honestly all I can remember. It's there somewhere!";
    }
    const NOT_NOW = ["Not right now", () => say(H, vary("notnow", ["No problem. I'll be sat here.", "No worries. You know where I am.", "Fair enough. Come back any time.", "That's fine. I'm not going anywhere. Well, not far."]))];
    /* no clues from hustle, and no "What was it again?" (29 Nov 2026, his: "Only vincent can give clues"; what it is, he says each time you come back) */
    const onIt = () => vary("onit", ["Good luck. Mind the rats.", "Good luck!", "Thanks! The clock's ticking.", "Off you go then. Good luck!"].concat(vincentAbout() ? ["Good luck. If you get stuck, Vincent might have seen something.", "If you're stuck, find Vincent. He's always wandering about, he might have seen it."] : []));
    function chatMenu() { const list = []; if (round && !carrying) { list.push(["I'm on it", () => say(H, onIt())]); if (round.swapsLeft !== 0 && !round.onlyOne) list.push(["Ask for a different one"      /* not once he's said it's the only one left (30 Nov scan, item 37) */, async () => { busy = true; const again = await newSearch(true).finally(() => { busy = false; }); if (again === "noswaps") say(H, "No, that's the last one I can swap. Keep looking for that one, the clock's still going."); else if (again === "onlyone") say(H, "That's the only one still missing, I'm afraid. Keep looking for it, the clock's still going."); else if (again === "offline" || again === "nolist") say(H, "I can't reach the Lost Property office just now. Keep looking for that one."); else if (again && again !== "busy") say(H, "Fine, forget that one. " + asking(again) + (again.swapsLeft === 0 ? " That's the last swap, mind." : "")); else say(H, "I can't think of another just now. Keep looking for that one."); chatMenu(); }]); } list.push(["Lost Property record", () => { ledger(); chatMenu(); }]); replies(list); }
    let talked = false, busy = false;
    function talk() {
        if (busy) return; talked = true;
        /* you turn to him, unless you're sat down */
        { const s = hustleSeat(), w = LIVE.walker; if (s && w && !w.seat) { const dx = Math.sign(s.x - Math.round(w.x)), dy = Math.sign(s.y - Math.round(w.y)), D = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]].findIndex(([a, b]) => a === dx && b === dy); if (D >= 0) { w.dir = D; LIVE.wake(); } } }
        if (carrying) { say(H, vary("carrying", ["You found " + the(carrying) + "! Don't give it to me, it goes back to Lost Property. Hand it in at the desk.", "Oh, " + the(carrying) + "! That's not mine to keep. Take it to the Lost Property desk.", "Nice find! " + cap(the(carrying)) + " goes back to the Lost Property desk, not to me.", "You've got it! Hand " + the(carrying) + " in at the Lost Property desk."])); replies([["Will do", () => say(H, vary("willdo", ["Thank you!", "Cheers!", "Much appreciated."]))], ["Lost Property record", () => ledger()]]); return; }
        if (round) { say(H, vary("anyluck", ["Any luck?", "How's the search going?", "Back already?", "Found it yet?", "Still looking?"]) + " " + asking(round)); chatMenu(); return; }
        /* every duck handed in (29 Nov 2026, his words): the first time you come up to him after that, he thanks you, and if you ask, tells you
           about the coins. Once heard, it's kept (progress, lost.told) */
        if (allDucksIn() && !told()) { markTold(); say(H, "You've found all the missing ducks and handed them into the Lost Property desk! Thank you!");
            replies([["You're welcome!", () => {}], ["Anything else missing?", () => { say(H, "Everything is safely back in the Index, but if you'd like to help us keep the lights on, I hear you can find some Habloon coins scattered around the hallway."); busy = true; setTimeout(() => { busy = false; say(H, "Hand those in at the Lost Property desk once you've found them"); coinMenu(); }, 1600); }]]); return; }
        if (allDucksIn()) { say(H, vary("coins", ["Back again? There are still Habloon coins scattered around the hallway.", "More Habloon coins have turned up round the Hallway, if you're looking.", "Fancy hunting for another Habloon coin?", "Hello again! There's always another Habloon coin about somewhere."])); coinMenu(); return; }
        say(H, totalIn() ? vary("back", ["Back again? More of the Furni Index items have gone missing in the Maze Rats Hallway!", "Oh, it's you again! Something else has gone missing round the Hallway.", "Good to see you! I've lost another one, I'm afraid.", "You again! Fancy finding another one for me?"]) : vary("hello", ["Hello! Some of the Furni Index items have gone missing round the Maze Rats Hallway. Could you find one and hand it in at Lost Property?", "Hi there! Things from the Furni Index keep going missing round the Hallway. Could you find one for Lost Property?", "Oh, hello! Some Furni Index items have wandered off round the Maze Rats Hallway. Could you help me find one?"]));
        replies([["Of course, what's missing?", startSearch], ["Lost Property record", () => { ledger(); replies([["Of course, what's missing?", startSearch], NOT_NOW]); }], NOT_NOW]);
    }
    const COIN_ASK = "I'll look for one";
    function coinMenu() { replies([[COIN_ASK, startSearch], ["Lost Property record", () => { ledger(); replies([[COIN_ASK, startSearch], NOT_NOW]); }], NOT_NOW]); }
    const told = () => { const p = prog(), l = p && p.get().lost; return !!(l && l.told); };
    function markTold() { const p = prog(); if (!p) return; const l = p.get().lost || {}; p.save({ lost: { ...l, day: l.day || today(), shelf: l.shelf || [], told: true } }); }
    /* walking up to hustle starts it; walking off ends the chat. Walking up to the desk with something hands it in */
    setInterval(() => { const w = LIVE.walker; if (!w || document.hidden || preview) return; const near = byHustle();
        if (near && !talked && !busy) talk();
        if (!near && w.walking && (repliesBox || bubbles.some(q => q.chat))) { closeReplies(); dropChat(); }
        if (!near && !w.walking) { const s = hustleSeat(); if (!s || Math.abs(s.x - w.x) + Math.abs(s.y - w.y) > 3 || s.l !== w.l) talked = false; }
        if (w.walking) { shutShown = false; deskDown = false; }      // the closed desk speaks again on the next visit, and a failed hand-in is tried again
        else goingToHim = false;      // arrived, or the walk to him was given up for another
        if (carrying && !w.walking) { const d = desks(w.l).find(standingAt); if (d) handIn(d); }
    }, 300);

    /* ---------- the clock on screen, and what happens when it runs out ---------- */
    const fmt = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); };
    let hud = null, hudKey = "", lateWarned = 0;
    /* what's left of a carried find's search, on the site (null in the editor alone, or for a find carried from before the desk counted it) */
    const carryLeft = () => PLAY && carrying && carryMeta && carryMeta.t0 ? LIMIT_MS - (Date.now() - carryMeta.t0) : null;
    function tick() {
        const t = round, stage = document.getElementById("stage") || document.body;
        /* out of time: it's gone, a miss, and hustle will have another */
        /* after the server's 20 seconds' grace too, as it does (scan 18 Nov evening: "Time's up" at 15:00 while it still held the search open, so
           asking hustle in that gap gave back the same search and a second miss) */
        if (t && !carrying && t.t0 && Date.now() - t.t0 > LIMIT_MS + GRACE_MS) { const name = the(t.thing), p = prog(), st = p && p.get(), lost = (st && st.lost) || {}, first = !missCounted(t.t0); if (p && first) p.save({ lost: { ...lost, day: lost.day || today(), shelf: lost.shelf || [], missed: (lost.missed || 0) + 1 } }); round = null; saveRound(); tellTabs("missed", t.t0); if (first) window.hwTrack("hallway_lost_missed"); LIVE.wake(); flash("Time's up", "Too slow: " + name + " went missing for good. Ask hustle for another."); }
        /* carried past the days the desk keeps a search (hallway-lost.js OPEN_TTL_DAYS): it's forgotten there, so it couldn't go on the shelf as
           the clock promised (24 Dec 2026). Let go, and said, once you've walked in */
        if (carrying && carryLeft() !== null && Date.now() - carryMeta.t0 > SEARCH_KEPT_MS) { if (window.hallwayArrivalGate && window.hallwayArrivalGate.held) return; const name = the(carrying); carryPts = 0; carryMeta = null; setCarry(null); saveCarryPts(); tellTabs("here"); flash("That search is over", cap(name) + " was too late to hand in, so it's gone. Ask hustle for another."); }
        const now = round, waiting = !!now && !carrying && now.t0 > Date.now(), show = !!(now || carrying) && !waiting && !document.body.classList.contains("hw-screensaver");
        /* a new search's clock starts 3 seconds after hustle names the thing (the server's START_WAIT_MS): the timer comes in then (30 Nov 2026, his) */
        if (waiting) { clearTimeout(tick.wait); tick.wait = setTimeout(tick, now.t0 - Date.now() + 30); }
        if (!show) { if (hud) hud.hidden = true; return; }
        if (!hud) { hud = document.createElement("button"); hud.type = "button"; hud.className = "hw-lost-hud"; hud.setAttribute("aria-label", "Lost Property: open your record"); hud.addEventListener("pointerdown", e => e.stopPropagation()); hud.addEventListener("click", () => ledger()); stage.appendChild(hud); }
        hud.hidden = false; const thing = carrying || now.thing, key = thing.k + (carrying ? "c" : "");
        if (key !== hudKey) { hudKey = key; hud.replaceChildren(); const i = document.createElement("img"); i.src = "art/ideas/lost/" + (thing.F || thing.f); if (thing.F) { i.className = "big"; i.width = thing.FW; i.height = thing.FH; } i.alt = "";      /* the client's full-size picture, not the small one blown up (30 Nov 2026, his) */ const w = document.createElement("span"); w.className = "hw-lost-hud-words"; const a = document.createElement("small"), b = document.createElement("b"); w.append(a, b); hud.append(i, w); }
        const [small, big] = hud.querySelectorAll(".hw-lost-hud-words > *");
        /* carrying: the search's clock still runs on the server till it's handed in, so it's shown (scan 18 Nov evening: the points alone, and a
           slow walk back, or a find carried into the next visit, was handed in "Not counted" with no warning) */
        if (carrying) { hud.classList.add("got"); const left = carryLeft();
            if (left === null) { small.textContent = "Hand it in at Lost Property"; big.textContent = carryPts ? carryPts + " pts" : nice(thing.name); hud.classList.remove("low", "very-low", "late"); return; }
            if (left <= -GRACE_MS) { small.textContent = "Out of time: hand it in anyway"; big.textContent = "0 pts"; /* short: the name, drawn twice the size, ran out of the box */ hud.classList.remove("low", "very-low"); hud.classList.add("late");
                if (lateWarned !== carryMeta.t0) { lateWarned = carryMeta.t0; flash("Out of time", "The search for " + the(thing) + " has run out. Hand it in for your shelf, but it won't score."); } return; }
            small.textContent = fmt(left) + " left to hand in"; big.textContent = carryPts ? carryPts + " pts" : nice(thing.name); hud.classList.remove("late"); hud.classList.toggle("low", left < 120e3); hud.classList.toggle("very-low", left < 30e3); return; }
        hud.classList.remove("got"); intro(now); const left = LIMIT_MS - (Date.now() - now.t0); small.textContent = "Find " + the(thing); big.textContent = fmt(left); hud.classList.toggle("low", left < 120e3); hud.classList.toggle("very-low", left < 30e3);
    }
    /* a new search's clock comes in big in the middle of the screen, holds a moment, then goes to its corner (29 Nov 2026, his). Once per
       search: a swap keeps its clock (the same start, give or take), so it doesn't come in again. Whole-number scales, so its pixel font
       stays sharp; none under reduced motion */
    let introKey = null;
    function intro(t) {
        const k = Math.round((t.t0 || 0) / 5000); if (k === introKey) return; introKey = k;
        if (!hud.animate || matchMedia("(prefers-reduced-motion: reduce)").matches || Date.now() - t.t0 > 10e3) return;
        /* measured once the thing's picture is in: till then the box is narrower, and it grows from its right edge, so the middle moved */
        const pic = hud.querySelector("img"); if (pic && !(pic.complete && pic.naturalWidth)) { hud.style.opacity = "0"; let done = false; const go = () => { if (done) return; done = true; hud.style.opacity = ""; flyIn(); }; pic.addEventListener("load", go, { once: true }); pic.addEventListener("error", go, { once: true }); setTimeout(go, 800); return; }
        flyIn();
    }
    function flyIn() {
        if (!hud || hud.hidden) return;
        const st =(document.getElementById("stage") || document.body).getBoundingClientRect(), r = hud.getBoundingClientRect(); if (!r.width) return;
        const S = Math.max(1, Math.min(3, Math.floor(Math.min(st.width * .6, innerWidth * .92) / Math.max(r.width, 215)))), cx = (Math.max(0, st.left) + Math.min(st.right, innerWidth)) / 2, cy = (Math.max(0, st.top) + Math.min(st.bottom, innerHeight)) / 2, dx = Math.round(cx - (r.left + r.width / 2)), dy = Math.round(cy - (r.top + r.height / 2)), at = `translate(${dx}px, ${dy}px) scale(${S})`;
        hud.style.transformOrigin = "50% 50%";
        /* in the middle it's a whole box, bordered and rounded all round, and takes on the corner's flush edges as it goes. It comes in,
           holds for 2 seconds, then goes (30 Nov 2026, his) */
        const cs = getComputedStyle(hud), edge = { borderWidth: [cs.borderTopWidth, cs.borderRightWidth, cs.borderBottomWidth, cs.borderLeftWidth].join(" "), borderRadius: [cs.borderTopLeftRadius, cs.borderTopRightRadius, cs.borderBottomRightRadius, cs.borderBottomLeftRadius].join(" ") }, whole = { borderWidth: "1px", borderRadius: "8px" };
        hud.animate([{ transform: at + " scale(.85)", opacity: 0, offset: 0, easing: "ease-out", ...whole }, { transform: at, opacity: 1, offset: .12, ...whole }, { transform: at, opacity: 1, offset: .69, easing: "cubic-bezier(.6, 0, .25, 1)", ...whole }, { transform: "none", opacity: 1, offset: 1, ...edge }], { duration: 3500 });
    }
    setInterval(() => { if (!document.hidden) tick(); }, 1000);
    /* a moment's note in the middle of the screen: the points for a find, or time running out */
    function flash(title, sub, cls) { const stage = document.getElementById("stage") || document.body, f = document.createElement("div"); f.className = "hw-lost-flash" + (cls ? " " + cls : ""); f.setAttribute("role", "status"); const b = document.createElement("b"), s = document.createElement("span"); b.textContent = title; s.textContent = sub || ""; f.append(b, s); stage.appendChild(f); setTimeout(() => f.classList.add("out"), 6000); setTimeout(() => f.remove(), 6600); /* long enough to read (29 Nov 2026, his) */ return f; }

    /* ---------- the Lost Property window: the search on now, your record, every thing there is to find, and this week's best ---------- */
    function ledger() {
        const st = prog().get(), lost = st.lost || { shelf: [] }, body = document.createElement("div"); body.className = "hw-ledger hw-lp";
        const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
        const img = (th, scale) => { const i = el("img"); i.src = "art/ideas/lost/" + th.f; i.alt = th.name; if (th.w && th.h) { i.width = th.w * scale; i.height = th.h * scale; } return i; };
        /* the search on now */
        const now = el("div", "hw-lp-now"), t = wanted(), shown = carrying || (t && t.thing);
        const pic = el("div", "hw-lp-pic"); if (shown) pic.appendChild(img(shown, 2)); else pic.appendChild(el("span", "hw-lp-q", "?")); now.appendChild(pic);
        const words = el("div", "hw-lp-words"), live = el("div", "hw-lp-live"); now.appendChild(words);
        let timer = 0;
        if (carrying) { const left = carryLeft(); words.append(el("small", "", "Found it!"), el("b", "", cap(the(carrying))), el("p", "", left !== null && left <= -GRACE_MS ? "Its search has run out of time: hand it in at the desk for your shelf, but it won't score." : "Hand it in at the Lost Property desk for its " + (carryPts || 0) + " points" + (left !== null ? ", within " + fmt(left) + "." : "."))); }
        else if (t) { words.append(el("small", "", "You're looking for"), el("b", "", cap(the(t.thing))), live); const upd = () => { const left = LIMIT_MS - (Date.now() - t.t0), secs = Math.round((Date.now() - t.t0) / 1000); live.replaceChildren(el("span", "hw-lp-clock" + (left < 120e3 ? " low" : ""), fmt(left) + " left"), el("span", "", "Clues used: " + Math.min(3, t.hints || 0) + " of 3"), el("span", "", "Worth " + pointsFor(secs, t.hints) + " points")); }; upd(); timer = setInterval(upd, 1000); }
        else if (allDucksIn()) words.append(el("b", "", "Find hustle in the Hallway"), el("p", "", "Every missing duck is back! Now help hustle keep the lights on: find the Habloon coins scattered round the hallway and hand them in at the desk. The fewer clues you use, the bigger your score."));      // coins only, once every duck is in (29 Nov 2026, his)
        else words.append(el("b", "", "Find hustle in the Hallway"), el("p", "", "Help hustle hunt for missing Lost Property in the hallway! Track him down - the fewer clues you use, the bigger your score."));
        body.appendChild(now);
        /* your record */
        const stats = el("div", "hw-lp-stats"); for (const [n, v] of [["Points", lost.points || 0], ["Best find", lost.best || 0], ["Handed in", lost.streak || 0], ["Ran out of time", lost.missed || 0]]) { const s = el("div", "hw-lp-stat"); s.append(el("b", "", String(v)), el("small", "", n)); stats.appendChild(s); } body.appendChild(stats);
        /* two tabs: your shelf, and the week's board */
        const tabs = el("div", "hw-lp-tabs"), shelfTab = el("button", "on", "Your shelf"), boardTab = el("button", "", "This week's best"), pane = el("div", "hw-lp-pane"); shelfTab.type = boardTab.type = "button"; tabs.setAttribute("role", "tablist"); for (const b of [shelfTab, boardTab]) b.setAttribute("role", "tab"); tabs.append(shelfTab, boardTab); body.append(tabs, pane);
        /* the site's pixel scrollbar (29 Nov 2026, his): on the shelf; on a phone, where the whole window scrolls as a sheet, on the window
           instead, and the shelf runs its full length inside it, so there's one bar, not two */
        const sheet = matchMedia("(max-width: 700px), (pointer: coarse)").matches; if (sheet) pane.classList.add("hw-lp-pane-flat"); else if (window.CustomScrollbar) CustomScrollbar.attach(pane);
        let asked = 0;      // the board's answer lands only if its tab is still the one picked (scan 18 Nov evening)
        const select = on => { asked++; for (const b of [shelfTab, boardTab]) { b.classList.toggle("on", b === on); b.setAttribute("aria-selected", String(b === on)); } };
        const showShelf = () => { select(shelfTab); pane.replaceChildren();
            /* the ducks, one slot each, and then the coins, each kind with how many you've handed in (29 Nov 2026) */
            const all = ducks(), have = new Set(lost.shelf || []), count = all.filter(q => have.has(q.k)).length, duckHead = el("p", "hw-lp-count", "Ducks collected: " + count + " of " + all.length);
            const coinRow = el("div", "hw-lp-coins"), had = lost.coins || {}; for (const th of (things || []).filter(isCoin)) { const n = had[th.k] || 0, c = el("div", "hw-lp-coin" + (n ? " got" : "")), i = img(th, 1); c.title = th.name + ": " + n; c.append(i, el("b", "", "× " + n)); coinRow.appendChild(c); }
            const shelf = el("div", "hw-lp-shelf"); for (const th of all) { const got = have.has(th.k), slot = el("div", "hw-lp-slot" + (got ? " got" : "")), i = img(th, 1); if (!got) i.alt = "Not found yet"; slot.title = got ? th.name : "Not found yet"; slot.appendChild(i); shelf.appendChild(slot); }
            if (st.key) { const slot = el("div", "hw-lp-slot got key"), i = el("img"); i.src = "art/wall/i_key.png"; i.alt = "The Caretaker's key"; slot.title = "The Caretaker's key"; slot.appendChild(i); shelf.appendChild(slot); }
            /* the coins come after every duck, so they show once they're part of it, and then first, as they're what's being looked for */
            const coinsOn = allDucksIn() || Object.values(had).some(n => n > 0), coinHead = el("p", "hw-lp-count", "Habloon coins handed in: " + Object.values(had).reduce((a, n) => a + (+n || 0), 0));
            /* every duck in (29 Nov 2026, his): said over the shelf, which stays on show */
            const done = all.length > 0 && count === all.length ? el("div", "hw-lp-done", "All ducks found!") : null;
            if (coinsOn) pane.append(coinHead, coinRow, ...(done ? [done] : []), duckHead, shelf); else pane.append(...(done ? [done] : []), duckHead, shelf); };
        const showBoard = () => { select(boardTab); const mine = asked, still = () => mine === asked && boardTab.classList.contains("on"); pane.replaceChildren(el("p", "hw-lp-count", "Loading the board..."));
            /* the Visitor's token in a header, out of the address and the logs (9 Nov scan, finding 11) */
            fetch(LOSTFN, { credentials: "same-origin", headers: { Accept: "application/json", ...(visitor() ? { "X-Hallway-Visitor": visitor() } : {}) } }).then(r => r.ok ? r.json() : Promise.reject(new Error(String(r.status)))).then(b => {
                if (!still()) return; pane.replaceChildren(el("p", "hw-lp-count", "Points for everything found this week. " + resetText()));
                if (!b.rows.length) pane.appendChild(el("p", "hw-lp-empty", "Nobody's on the board yet this week. Be the first."));
                else { const tb = el("table", "hw-lp-board"), hd = el("tr"); for (const h of ["#", "Mazer", "Points", "Found", "Best"]) hd.appendChild(el("th", "", h)); tb.appendChild(hd); for (const r of b.rows) { const tr = el("tr"); for (const v of [r.rank, r.name || "A Mazer", r.points, r.finds, r.best]) tr.appendChild(el("td", "", String(v))); tb.appendChild(tr); } pane.appendChild(tb); }
                const p = prog(); pane.appendChild(el("p", "hw-lp-you", b.me ? "You: #" + b.me.rank + " with " + b.me.points + " points, as " + b.me.name : "Find something this week to get on the board." + (p && p.signedIn ? "" : " Signed out, you go on it as a Visitor with a number of your own; sign in with a nickname to use your name.")));
            }).catch(() => { if (still()) pane.replaceChildren(el("p", "hw-lp-empty", "The board couldn't be reached just now.")); }); };
        shelfTab.addEventListener("click", showShelf); boardTab.addEventListener("click", showBoard); showShelf();
        const w = openWindow("Lost Property", body); w.back.classList.add("hw-lp-window"); if (sheet && window.CustomScrollbar) CustomScrollbar.attach(w.back.querySelector(".hw-sheet-body"));
        if (timer) { const stop = setInterval(() => { if (!w.back.isConnected) { clearInterval(timer); clearInterval(stop); } }, 1000); }
    }

    /* the board's week runs Monday to Sunday in UTC (hallway-lost.js weekOf), so its reset is said as that, and in the visitor's own clock
       when that's another hour: "Monday 00:00 UTC" alone was "Monday to Sunday" before, wrong by an hour in UK summer (16 Dec 2026 scan) */
    function resetText() {
        const now = new Date(), next = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + ((8 - now.getUTCDay()) % 7 || 7)));
        let mine = "";
        if (next.getTimezoneOffset()) { try { mine = " (" + next.toLocaleString(undefined, { weekday: "long", hour: "numeric", minute: "2-digit" }) + " your time)"; } catch (e) { mine = ""; } }
        return "Resets Monday 00:00 UTC" + mine + ".";
    }

    /* ---------- the site's window, on the Hallway; a bottom sheet on a phone ---------- */
    function openWindow(title, content) {
        const stage = document.getElementById("stage") || document.body, back = document.createElement("div"), win = document.createElement("div"), bar = document.createElement("div"), h = document.createElement("h2"), x = document.createElement("button"), xi = document.createElement("img"), frame = document.createElement("div");
        back.className = "mr-overlay hw-sheet"; back.setAttribute("role", "dialog"); back.setAttribute("aria-modal", "true"); back.setAttribute("aria-label", title); win.className = "mr-window"; bar.className = "mr-titlebar"; frame.className = "mr-frame hw-sheet-body"; h.textContent = title; x.className = "mr-close"; x.type = "button"; x.setAttribute("aria-label", "Close"); xi.src = "art/rooms/modal_topclose_x.png"; xi.alt = ""; x.appendChild(xi); bar.append(h, x);
        if (typeof content === "string") frame.innerHTML = content; else frame.appendChild(content); win.append(bar, frame); back.appendChild(win); stage.appendChild(back);
        const before = document.activeElement, shut = () => { back.remove(); document.removeEventListener("keydown", key, true); const to = before && before.isConnected ? before : !matchMedia("(pointer: coarse)").matches && document.querySelector(".hw-replies button"); if (to && to.focus && to !== document.body) to.focus({ preventScroll: true }); }, newest = () => [...document.querySelectorAll(".hw-sheet")].pop() === back, key = e => { if (e.key === "Escape") { if (!newest()) return; e.stopImmediatePropagation(); shut(); return; }      // only the newest window (scan 18 Nov evening: the one underneath went first)
            /* Tab stays inside, as aria-modal says, as the picker's does (15 Nov scan, live L8); only the newest window's, when two are open */
            if (e.key !== "Tab" || !newest()) return;
            const all = [...win.querySelectorAll("button, a[href], input, select, textarea, [tabindex]:not([tabindex='-1'])")].filter(q => !q.disabled && q.offsetParent !== null); if (!all.length) return; const i = all.indexOf(document.activeElement);
            if (e.shiftKey && i <= 0) { e.preventDefault(); all[all.length - 1].focus(); } else if (!e.shiftKey && (i === all.length - 1 || i < 0)) { e.preventDefault(); all[0].focus(); } };
        document.addEventListener("keydown", key, true); x.addEventListener("click", shut); back.addEventListener("pointerdown", e => e.stopPropagation()); back.addEventListener("click", e => { if (e.target === back) shut(); });
        /* opened from the keyboard, the X has the focus, ringed; opened with the mouse or a finger, the window itself has it, so no ring sits on the X
           (29 Nov visual scan, R9) and Tab still goes to the X first */
        if (lastWasKey) x.focus(); else { win.tabIndex = -1; win.style.outline = "none"; win.focus({ preventScroll: true }); }
        return { shut, back };
    }
    let lastWasKey = false;
    window.addEventListener("keydown", e => { if (!/^(Shift|Control|Alt|Meta)$/.test(e.key)) lastWasKey = true; }, true);
    window.addEventListener("pointerdown", () => { lastWasKey = false; }, true);
    window.HallwayWindow = { open: openWindow };

    /* ---------- carrying: the hand-item frames show the holding arm in bare skin; here it takes the sleeve's colours from the empty-handed frame, and the cup comes out ---------- */
    const lum = c => c[0] * .3 + c[1] * .59 + c[2] * .11, isSkin = c => c[0] > 150 && c[0] > c[1] + 15 && c[1] > c[2] + 8 && c[1] > 90 && c[2] < 170 && c[2] > 60, isCup = c => c[2] > c[0] + 12 && c[2] > 110;
    const fixed = new Map(), work = document.createElement("canvas"); work.width = 33; work.height = 56; const wx = work.getContext("2d", { willReadFrequently: true });
    const read = im => { wx.clearRect(0, 0, 33, 56); wx.drawImage(im, 0, 0); return wx.getImageData(0, 0, 33, 56); };
    function fixFrame(cur, ref) {
        const a = read(cur), r = read(ref).data, d = a.data, W = 33, H = 56, at = (b, x, y) => { const p = (y * W + x) * 4; return b[p + 3] > 128 ? [b[p], b[p + 1], b[p + 2]] : null; }, hist = new Map();
        for (let y = 20; y < 44; y++) for (let x = 0; x < W; x++) { const c = at(r, x, y); if (!c || isSkin(c) || lum(c) < 18 || lum(c) > 190) continue; const k = c.join(); hist.set(k, (hist.get(k) || 0) + 1); }
        const tones = [...hist.entries()].sort((p, q) => q[1] - p[1]).slice(0, 3).map(e => e[0].split(",").map(Number)).sort((p, q) => lum(p) - lum(q)); let cx = 0, cy = 0, n = 0; const cup = [];
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const c = at(d, x, y); if (c && isCup(c)) { cx += x; cy += y; n++; cup.push([x, y]); } } if (n) { cx /= n; cy /= n; }
        if (tones.length) for (let y = 16; y < H; y++) for (let x = 0; x < W; x++) { const c = at(d, x, y); if (!c || !isSkin(c)) continue; const q = at(r, x, y); if (q && isSkin(q)) continue; if (n && Math.hypot(x - cx, y - cy) < 4.2) continue; const t = tones[lum(c) > 190 ? tones.length - 1 : lum(c) > 150 ? Math.min(1, tones.length - 1) : 0], p = (y * W + x) * 4; d[p] = t[0]; d[p + 1] = t[1]; d[p + 2] = t[2]; }
        const withCup = document.createElement("canvas"), empty = document.createElement("canvas"); withCup.width = empty.width = W; withCup.height = empty.height = H; withCup.getContext("2d").putImageData(a, 0, 0);
        for (const [x, y] of cup) d[(y * W + x) * 4 + 3] = 0;
        for (const [x, y] of cup) for (const [e, f] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + e, Y = y + f; if (X < 0 || Y < 0 || X >= W || Y >= H) continue; const p = (Y * W + X) * 4; if (d[p + 3] && lum([d[p], d[p + 1], d[p + 2]]) < 40 && !at(r, X, Y)) d[p + 3] = 0; }
        empty.getContext("2d").putImageData(a, 0, 0); return { withCup, empty, hand: n ? [Math.round(cx), Math.round(cy)] : null };
    }
    /* where the hand is when the frame doesn't say; facing away you partly hide what you carry */
    const HANDS = { 2: [24, 36], 3: [24, 36], 4: [9, 36], 5: [9, 36], 6: [10, 35], 7: [10, 35], 0: [23, 35], 1: [23, 35] };
    window.HallwayCarry = {
        item: null,
        draw(c, img, name, dir, avatarImg) {
            const base = name.replace("-crr", "").replace("-drk", ""), ref = avatarImg(base); if (!ref.complete || !ref.naturalWidth) { c.drawImage(img, 0, 0); return; }
            const key = img.src + "|" + ref.src; let f = fixed.get(key); if (!f) { try { f = fixFrame(img, ref); } catch (e) { f = { withCup: img, empty: img, hand: null }; } if (fixed.size > 200) fixed.clear(); fixed.set(key, f); }
            const it = this.item; if (!it || !name.includes("-crr-") || !it.complete || !it.naturalWidth) { c.drawImage(f.withCup, 0, 0); return; }
            const hd = f.hand || HANDS[dir] || HANDS[2], back = dir === 6 || dir === 0 || dir === 7 || dir === 1, put = () => c.drawImage(it, hd[0] - (it.naturalWidth >> 1), hd[1] - it.naturalHeight + 3);
            if (back) put(); c.drawImage(f.empty, 0, 0); if (!back) put();
        }
    };
    window.HallwayLost = {
        wanted: () => round, talk, newSearch, get carrying() { return carrying; }, get round() { return round; }, desks, ledger, pick, handIn, hustleSeat, mapSpots, showsAt, thingImg, OLD_SPOTS, kindOf,
        get things() { return things; }, setPreview(p) { preview = p; LIVE.wake(); }, get preview() { return preview; },
        /* his seats (29 Nov 2026): which is his now and until when, and the editor's "sit him here" (null: back to the clock) */
        /* every seat he's on from now till `ms` from now (29 Nov 2026 launch scan, his: Vincent never sits where hustle is or is about to move to) */
        hustleSeatsSoon(ms) { const out = [], now = hustleSeat(); if (now) out.push(now); scheduledSeat(); if (seatsOk.length && forced === null) for (let t = Date.now(), end = t + (ms || 0); ; ) { const s = hustleSlot(t, seatsOk.length); out.push(seatsOk[s.seat]); if (s.to > end) break; t = s.to; } return out; },
        hustleSlot, allDucksIn, get seats() { scheduledSeat(); return seatsOk; }, seatNow() { scheduledSeat(); return seatsOk.length ? hustleSlot(Date.now(), seatsOk.length) : null; }, forceSeat(i) { forced = i === null || i === undefined ? null : i; LIVE.wake(); },
        /* for Vincent (live-vincent.js, 29 Nov 2026): a counted clue for the search on now, a thing's name as hustle says it, and the clock */
        clueFacts, spotFacts, nameOf: t => the(t), LIMIT_MS, GRACE_MS,
        /* for the lift key (live-key.js, 29 Nov 2026): the same speech bubble over your Habbo, the same flash, and the same pick-up rules */
        say, flash, reachFrom: spot => reachFrom(spot), underFurni: spot => underFurni(spot)
    };
})();
