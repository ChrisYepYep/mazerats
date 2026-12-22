/* What this visitor has found in the Hallway. Guests keep it in the browser; signed-in players keep it on their account (netlify/functions/hallway-progress.js) and carry on from any device. A guest who signs in has what they found merged in. It only ever adds, here and on the server, so two devices can't undo anything. */
(function () {
    "use strict";
    const KEY = "hallway-progress", FN = "/.netlify/functions/hallway-progress";
    const blank = () => ({ scraps: [], key: false, lost: { day: "", streak: 0, shelf: [], points: 0, best: 0, missed: 0, coins: {}, told: false }, hunts: {} });
    const union = (a, b) => [...new Set([...(a || []), ...(b || [])])];
    function merge(a, b) {
        const out = { scraps: union(a.scraps, b.scraps), key: !!(a.key || b.key), lost: { ...a.lost }, hunts: { ...a.hunts } };
        const al = a.lost || {}, bl = b.lost || {};
        out.lost = { day: (bl.day || "") >= (al.day || "") ? bl.day || "" : al.day || "", streak: Math.max(al.streak || 0, bl.streak || 0), shelf: union(al.shelf, bl.shelf) };
        /* Lost Property's totals only go up */
        for (const k of ["points", "best", "missed"]) out.lost[k] = Math.max(al[k] || 0, bl[k] || 0);
        /* the Habloon coins handed in, by kind, and hustle's thanks for every duck (29 Nov 2026): counts only go up, told stays told */
        const ac = al.coins || {}, bc = bl.coins || {}; out.lost.coins = {}; for (const k of new Set([...Object.keys(ac), ...Object.keys(bc)])) { const n = Math.max(+ac[k] || 0, +bc[k] || 0); if (n > 0) out.lost.coins[k] = n; }
        out.lost.told = !!(al.told || bl.told);
        for (const [id, h] of Object.entries(b.hunts || {})) { const o = out.hunts[id] || { found: [], done: false }; out.hunts[id] = { found: union(o.found, h.found), done: !!(o.done || h.done), ...(o.place || h.place ? { place: o.place || h.place } : {}) }; }
        return out;
    }
    const readLocal = () => { try { const v = JSON.parse(localStorage.getItem(KEY)); return v && typeof v === "object" ? merge(blank(), v) : blank(); } catch (e) { return blank(); } };
    /* added to what's there, not written over it (29 Nov launch scan): with two tabs open, the one that saved last threw away what the other had
       found (the key, a duck, its points) */
    const writeLocal = v => { try { const had = localStorage.getItem(KEY); localStorage.setItem(KEY, JSON.stringify(had ? merge(readLocal(), v) : v)); } catch (e) { /* private mode: it lasts this visit */ } };

    let state = readLocal(), signedIn = false, ready = null;
    const listeners = new Set(), tell = () => { for (const f of listeners) { try { f(state); } catch (e) { console.error(e); } } };
    /* what another tab finds shows here too, as a guest (signed in, the account has it) */
    if (typeof addEventListener === "function") addEventListener("storage", e => { if (e.key !== KEY || !e.newValue || signedIn) return; const was = JSON.stringify(state); state = merge(state, readLocal()); if (JSON.stringify(state) !== was) tell(); });
    /* WHO'S HERE CAN CHANGE WHILE THE HALLWAY IS OPEN (22 Dec 2026 scan): the header's Sign out, in this tab or another, or a session that
       ran out. The page went on as the account: its saves were refused over and over, nothing found after that was kept anywhere, and if
       somebody else then signed in, the next save put the first account's shelf and scraps on theirs. Now the account's progress leaves
       the page and it's a guest's, with what the browser has. `who` is the account's public id, as the server says it with each answer;
       `gen` goes up at each change, so an answer still on its way for the old account is dropped. */
    let who = null, gen = 0;
    function leaveAccount() {
        if (!signedIn) return; gen++; signedIn = false; who = null; ready = null; fresh = null;
        clearTimeout(catchTimer); clearTimeout(retryTimer); owed = false; retries = 0; idle = 0;
        state = readLocal(); tell();
    }
    /* an answer for a different account than the one the page holds: that one's, from the start */
    function otherAccount(v) { if (!signedIn || !v || !v.who || !who || v.who === who) return false; leaveAccount(); signedIn = true; who = v.who; state = merge(blank(), v); tell(); return true; }
    async function post(part) {
        const asked = gen;
        const adminHeader = () => { try { const t = localStorage.getItem("mazerats_admin_token"); return t ? { "x-admin-token": t } : {}; } catch (e) { return {}; } };      // an admin walking it before it opens still saves (10 Nov scan, server finding 7)
        const r = await fetch(FN, { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json", Accept: "application/json", ...adminHeader() }, body: JSON.stringify(part) });
        if (asked !== gen) throw new Error("hallway progress: signed out since");
        if (r.status === 401) leaveAccount();
        if (!r.ok) throw new Error("hallway progress: " + r.status);
        const v = await r.json(); if (asked !== gen || otherAccount(v)) throw new Error("hallway progress: another account since");
        return v;
    }
    /* who's here: 401 is a guest, and anything else going wrong leaves what's in the browser, untouched */
    /* (16 Dec 2026 scan) A dropped answer or a 5xx is asked again after 5, 15 and 45 s: since 16 Dec the server says 401 to a guest before it
       asks the database, so a 5xx is a signed-in player whose record couldn't be reached. They were taken for a guest for the whole visit,
       what they found went into the browser's guest copy and never reached their account. Signed in on a later try, what was found
       meanwhile is merged in and sent, and the browser's copy cleared, as at any sign-in. */
    let loadTries = 0;
    const loadAgain = () => { if (loadTries >= 3) return; const ms = [5000, 15000, 45000][loadTries++]; setTimeout(() => { if (signedIn) return; ready = null; load(); }, ms); };
    function load() {
        if (ready) return ready;
        ready = (async () => {
            let r; try { r = await fetch(FN, { credentials: "same-origin", headers: { Accept: "application/json" } }); } catch (e) { loadAgain(); return state; }
            const unsure = r.status >= 500 || r.status === 429;
            let online; try { online = await r.json(); } catch (e) { if (unsure) loadAgain(); return state; }
            setClock(online);
            if (!r.ok) { if (unsure) loadAgain(); return state; }
            signedIn = true; who = online.who || null;
            /* the lift key isn't carried over from a guest's browser (29 Nov 2026, his: they find it again): the server only takes it from the
               spot it lies on now, so a carried one was refused and then lost on the next visit, kept for this one only. Signed in, it's the account's */
            const had = { ...state, key: false }, both = merge(online, had);
            state = both; tell();
            /* anything found as a guest goes up once, then the browser's copy is done with. Only the guest's own clues of a hunt the server
               is still behind on stay in it till they're caught up, so a reload carries on from them; nothing of the account's goes in
               (13 Dec scan: the next guest on that computer saw it, and the next account to sign in had it merged in) */
            if (JSON.stringify(both) !== JSON.stringify(merge(blank(), online))) { try { const v = await post(both); state = merge(state, v); keepGuestHunts(had, v); tell(); catchUp(v); } catch (e) { /* kept in the browser for next time */ } } else { try { localStorage.removeItem(KEY); } catch (e) { /* fine */ } }
            return state;
        })();
        return ready;
    }
    /* The server takes a hunt's clues one a save, at least 8 seconds after the one before (9 Nov 2026 scan, finding 4), so a guest's hunt
       merged at sign-in, or two clues found close together, leave it behind what's been found here. While it is, the hunts it's behind on
       go again every CATCH_UP_MS. Done when it has them all. A guest's own clues merged at sign-in are kept in the browser meanwhile
       (keepGuestHunts); ones found signed in are kept in this page only (13 Dec scan: the browser is shared with whoever comes next). */
    const CATCH_UP_MS = 9000, HUNT_CLUE = /^c\d+$/; let catchTimer = 0, idle = 0;
    function behind(v) {
        const out = {};
        for (const [id, h] of Object.entries(state.hunts || {})) { const s = v && v.hunts && v.hunts[id]; if (!s || s.done) continue; const mine = (h.found || []).filter(k => HUNT_CLUE.test(k)); if (mine.some(k => !(s.found || []).includes(k))) out[id] = { found: mine, n: (s.found || []).length }; }
        return out;
    }
    /* after the sign-in merge: the browser's copy keeps only the hunts the server is behind on, with only the clues the guest found here */
    function keepGuestHunts(guest, v) {
        try {
            const b = behind(v), hunts = {};
            for (const id of Object.keys(b)) { const g = ((guest.hunts || {})[id] || {}).found || [], mine = g.filter(k => HUNT_CLUE.test(k)); if (mine.length) hunts[id] = { found: mine }; }
            if (Object.keys(hunts).length) localStorage.setItem(KEY, JSON.stringify({ hunts })); else localStorage.removeItem(KEY);
        } catch (e) { /* this visit only */ }
    }
    function catchUp(v) {
        clearTimeout(catchTimer); const b = behind(v), ids = Object.keys(b);
        if (!ids.length) { idle = 0; return; }
        catchTimer = setTimeout(() => {
            post({ hunts: Object.fromEntries(ids.map(id => [id, { found: b[id].found }])) }).then(r => {
                state = merge(state, r); tell();
                /* the server didn't move at all three times running (a hunt taken off the map, say): leave it for the next visit */
                const moved = ids.some(id => r.hunts && r.hunts[id] && ((r.hunts[id].found || []).length > b[id].n || r.hunts[id].done));
                idle = moved ? 0 : idle + 1; if (idle < 3) catchUp(r);
                /* only the hunts that have caught up leave the browser's copy, not the whole of it (scan 18 Nov evening: that threw away a copy
                   kept from an earlier failed save too) */
                const still = behind(r), caught = ids.filter(id => !still[id]);
                if (caught.length) { try { const had = JSON.parse(localStorage.getItem(KEY) || "null"); if (had && typeof had === "object") { const hs = { ...(had.hunts || {}) }; for (const id of caught) delete hs[id]; const rest = { ...had, hunts: hs }; if (!Object.keys(hs).length) delete rest.hunts; if (Object.keys(rest).length) localStorage.setItem(KEY, JSON.stringify(rest)); else localStorage.removeItem(KEY); } } catch (e) { /* fine */ } }
            }).catch(unsaved);
        }, CATCH_UP_MS);
    }
    /* A signed-in save that fails is kept in this page and the whole of it sent again later in the visit (13 Dec scan: it used to go into the
       browser's guest copy, where the next guest on that computer saw the account's progress and the next account to sign in had it merged).
       Only a guest's progress is ever written to the browser. Tries again after 10 s, 20 s, 40 s... (up to 2 minutes apart, six times), with
       the next save, and when the tab comes back into view. */
    let owed = false, retryTimer = 0, retries = 0;
    function unsaved() {
        if (!signedIn) return;      // signed out since: not the next person's to send
        owed = true; clearTimeout(retryTimer); if (retries >= 6) return;
        retryTimer = setTimeout(() => { retryTimer = 0; if (owed) { retries++; flush(); } }, Math.min(120000, 10000 * 2 ** retries));
    }
    const sent = (v, hunts) => { state = merge(state, v); tell(); if (hunts) catchUp(v); };
    /* the key goes only with the spot it was picked up from (takeKey), so not here */
    function flush() { owed = false; clearTimeout(retryTimer); post({ ...state, key: false }).then(v => { if (!owed) retries = 0; sent(v, true); }).catch(unsaved); }
    function save(part) {
        state = merge(state, merge(blank(), { ...state, ...part, hunts: part.hunts || {}, scraps: part.scraps || [], lost: part.lost || state.lost, key: !!part.key }));
        tell();
        if (signedIn) { if (owed) { retries = 0; flush(); } else post(part).then(v => sent(v, !!part.hunts)).catch(unsaved); }
        else writeLocal(state);
        return state;
    }
    /* the server's clock (29 Nov 2026 launch scan): where the lift key lies is worked out from the time, and the server checks a pick-up
       against its own, so a PC clock a few minutes out showed the key where the server never had it. Its `now`, with any answer that has one */
    let clockOffset = 0;
    function setClock(v) { if (v && typeof v.now === "number" && isFinite(v.now)) clockOffset = v.now - Date.now(); }
    /* the lift key, picked up from `at` (29 Nov 2026 launch scan, his: a refused key doesn't count). A guest keeps it in the browser as before;
       signed in, it's only theirs once the server has said yes: { ok } | { refused } | { error } */
    async function takeKey(at) {
        await load();
        if (!signedIn) { save({ key: true }); return { ok: true }; }
        let v; try { v = await post({ key: true, keyAt: at }); } catch (e) { return { error: true }; }
        setClock(v); state = merge(state, merge(blank(), { ...v, key: false })); if (v && v.key === true && !v.keyRefused) state.key = true; tell();
        /* (30 Nov scan) not taken and not refused is the server unable to read the map just now (hallway-progress.js says keyRefused only
           when it could check): "try again", not "it's moved on", which hid the key till it moved */
        return state.key ? { ok: true } : v && v.keyRefused ? { refused: true } : { error: true };
    }
    /* the account's copy again (29 Nov 2026 launch scan): signed in on two tabs, each added its own hand-ins to its own old totals, and the
       server keeps the larger, so the other tab's were lost. Read before a total is added to, and when the tab comes back into view */
    let fresh = null;
    function refresh() {
        if (!signedIn) return Promise.resolve(state); if (fresh) return fresh;
        const asked = gen, mine = fresh = Promise.race([(async () => { try { const r = await fetch(FN, { credentials: "same-origin", headers: { Accept: "application/json" } }); if (asked !== gen) return state; if (r.status === 401) leaveAccount(); if (!r.ok) return state; const v = await r.json(); if (asked !== gen) return state; setClock(v); if (otherAccount(v)) return state; state = merge(state, v); tell(); } catch (e) { /* what's here will do */ } return state; })(), new Promise(res => setTimeout(() => res(state), 4000))]).finally(() => { if (fresh === mine) fresh = null; });
        return mine;
    }
    if (typeof document !== "undefined" && document.addEventListener) document.addEventListener("visibilitychange", () => { if (!document.hidden && signedIn) refresh().then(() => { if (signedIn && owed) { retries = 0; flush(); } }); });      // who's here first, then what's owed (22 Dec 2026 scan)
    /* js/account.js says so to every tab when somebody signs out or the account changes, this page among them (22 Dec 2026 scan) */
    const heard = () => { if (signedIn) { fresh = null; refresh(); } };      // asked now, not an answer from before it
    try {
        if (typeof BroadcastChannel === "function") new BroadcastChannel("mazerats-account").onmessage = e => { if (e && e.data && (e.data.type === "signout" || e.data.type === "change")) heard(); };
        else if (typeof addEventListener === "function") addEventListener("storage", e => { if (e.key === "mazerats_signed_out" || e.key === "mazerats_account_who") heard(); });
    } catch (e) { /* the next save finds out */ }
    window.HallwayProgress = { load, save, takeKey, refresh, get clockOffset() { return clockOffset; }, get: () => state, get signedIn() { return signedIn; }, onChange(f) { listeners.add(f); return () => listeners.delete(f); }, _merge: merge, _blank: blank };
})();
