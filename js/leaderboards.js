/* The Leaderboards window: every board on the site, in one place.

   Until this, a board was only ever seen at the end of a game — finish
   today's Guess the Maze and there it was, under your result. Somebody who
   wanted to know who was leading without playing first had nowhere to look,
   and a signed-in player had no way to find their own name again once the
   results had closed. This is that place.

   It reads the same endpoints the games' own boards do (guess-scores.js,
   daily-scores.js, ff-scores.js), and draws rows in the same markup and
   classes (.guess-board-* in css/style.css), so a board here and the board
   under a finished game are the same board and cannot disagree.

   Fallin' Furni gets a tab only once the game is open. Its board is a
   single all-time ranking of best runs, so the span switch is hidden for it.
   Pura Panic's the same (6 Oct 2026, the owner's): a tab once the Warren
   has it live, everyone's best game, all time (pura-scores.js).

   Opened from the side menu and from the console's Profile page, through
   window.Leaderboards.open(game). */
(function () {
    "use strict";

    const overlay = document.getElementById("boards-overlay");
    const body = document.getElementById("boards-body");
    const closeBtn = document.getElementById("boards-close");
    if (!overlay || !body) return;

    const GAMES = [
        { key: "all", label: "All dailies", url: "/.netlify/functions/daily-scores?game=all",
          span: "Guess the Maze and Odd One Out added together." },
        { key: "guess", label: "Guess the Maze", url: "/.netlify/functions/guess-scores?",
          play: () => window.openGuessGame },
        { key: "odd", label: "Odd One Out", url: "/.netlify/functions/daily-scores?game=odd",
          play: () => window.openOddOneOut },
        /* Its Play too (26 Oct 2026): the window home.js opens (the game's
           page on a phone). The tab, and so the button, is only there once
           the game is open — never while it is Coming Soon or in
           maintenance — so the Games menu's admins-only-while-Coming-Soon
           rule has nothing to decide here. */
        { key: "ff", label: "Fallin' Furni", url: "/.netlify/functions/ff-scores", ff: true,
          span: "Everyone's best run. Points first, then the faster time.",
          /* Counted as reached from here (27 Oct 2026, the overnight scan):
             called bare, the window's "ff-open" was labelled "other". */
          play: () => (ffOpen && typeof window.openFallinFurni === "function" ? () => window.openFallinFurni(false, "boards") : null) },
        { key: "pura", label: "Pura Panic", url: "/.netlify/functions/pura-scores", ff: true, pura: true,
          span: "Everyone's best game, all time.",
          play: () => window.openPuraPanic }
    ];

    const RANGES = [
        { key: "day", label: "Today", empty: "Nobody has finished today yet." },
        { key: "week", label: "This week", empty: "No scores this week yet." },
        { key: "month", label: "This month", empty: "No scores this month yet." },
        { key: "allTime", label: "All time", empty: "No scores recorded yet." }
    ];

    let game = "all";
    let range = "day";
    let ffOpen = false, puraOpen = false;
    const cache = {};   // game key -> data, "failed", or a pending promise
    let triggerEl = null;

    function esc(s) {
        return String(s == null ? "" : s).replace(/[&<>"']/g, c =>
            ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    }

    // Fallin' Furni's tab waits on the site's own word that the game is
    // open. Unlike the game's gate this fails CLOSED: a tab with an empty
    // board for a game nobody can play is worse than no tab.
    if (typeof Api !== "undefined" && Api.getSiteSettings) {
        Api.getSiteSettings()
            .then(s => {
                const state = s && s.fallinFurniState;
                ffOpen = !!s && !s.fromCache && state !== "coming-soon" && state !== "maintenance";
                puraOpen = !!s && !s.fromCache && s.puraPanicState === "live";
                if (overlay.classList.contains("open")) draw();
            })
            .catch(() => {});
    }

    function me() { return window.Account && Account.current ? Account.current : null; }

    // "Monday 22 September", for saying what a week or a month starts from.
    function niceDay(iso) {
        if (!iso) return "";
        const d = new Date(iso + "T00:00:00Z");
        return d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
    }

    /* Fetches only a board that has never been asked for. A "failed" board
       is left alone here on purpose: draw() calls this, and the failure
       path calls draw(), so retrying from here re-fetched a dead board in a
       tight loop and the error note was overwritten before anyone saw it.
       A failed board is retried only by retry() below: on open(), or when
       its game tab is picked. */
    /* Capped at ten seconds, like every other request the daily games make
       (see request in js/daily.js). A bare fetch that the network swallowed
       never settled, so the board sat on "Fetching the scores…" for good
       and — since a pending board is never re-asked for — stayed there
       until the page was reloaded. An abort lands in the catch and the
       board says it could not be reached, which the game tab can retry.
       The timer is cleared only once the body is read, because res.json()
       can stall as well as the headers. */
    const FETCH_TIMEOUT_MS = 10000;
    function fetchGame(key) {
        const g = GAMES.find(x => x.key === key);
        if (cache[key]) return;
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
        cache[key] = fetch(g.url, { headers: { Accept: "application/json" }, credentials: "same-origin", signal: controller.signal })
            .then(res => (res.ok ? res.json() : Promise.reject(new Error(String(res.status)))))
            .then(data => { cache[key] = data; })
            .catch(() => { cache[key] = "failed"; })
            .then(() => {
                clearTimeout(timer);
                if (overlay.classList.contains("open") && game === key) draw();
            });
    }

    // Clears a failed board so the next draw() asks again. Called only on
    // a deliberate act (picking the tab), never from draw() itself.
    function retry(key) {
        if (cache[key] === "failed") delete cache[key];
    }

    // Guess the Maze's rows tie on room points too (`byBase`; see ranks in
    // js/daily.js).
    function place(list) {
        return window.Daily && Daily.ranks ? Daily.ranks(list, game === "guess")
            : list.map((r, i) => i + 1);
    }

    function rowsHtml(list, isMe, empty, extra) {
        if (!list || !list.length) return `<li class="guess-board-empty">${esc(empty)}</li>`;
        const at = place(list);
        return list.map((row, i) => `
            <li class="guess-board-row${isMe(row) ? " is-me" : ""}">
                <span class="guess-board-rank" aria-hidden="true">${at[i]}</span>
                ${row.avatar
                    ? `<img class="guess-board-face" src="${esc(row.avatar)}" alt="" aria-hidden="true" loading="lazy">`
                    : `<span class="guess-board-face is-blank" aria-hidden="true"></span>`}
                <span class="guess-board-name">${esc(row.name || "Someone")}</span>
                ${extra(row)}
                <span class="guess-board-score">${esc(row.points)}${timeOf(row)}</span>
            </li>`).join("");
    }

    /* The time a day took, small, beside its total — only on a single day's
       board, where the daily endpoints send `ms` (a week's or a month's rows
       carry none, so they show the total alone). Fallin' Furni's rows carry
       an `ms` of their own, a run's length, which this board has never
       shown and does not start to here. Written as Daily.clock writes it
       when that is on the page; the copy below is for when it is not, since
       js/daily.js only arrives with a game. */
    function timeOf(row) {
        const g = GAMES.find(x => x.key === game);
        if (!g || g.ff || range !== "day") return "";
        // A day's row with no time still keeps the time's room, so every
        // total on the board ends on the same line.
        if (row.ms === null) return ` <span class="guess-board-time"></span>`;
        if (!Number.isFinite(row.ms) || row.ms < 0) return "";
        let t;
        if (window.Daily && Daily.clock) t = Daily.clock(row.ms);
        else {
            const s = Math.floor(row.ms / 1000), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
            const ss = String(s % 60).padStart(2, "0");
            t = h ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
        }
        return ` <span class="guess-board-time" title="Time taken">${esc(t)}</span>`;
    }

    // Out of the daily games in GAMES (the ones with a play button), so it
    // follows the list rather than a number that goes stale beside it.
    const DAILY_COUNT = GAMES.filter(g => g.play && !g.ff).length;
    // `is-count` (20 Nov 2026, the scan): style.css drops this pill under
    // 360px wide, where it and "10 right" left the name six letters.
    function gamesPill(n) {
        return n ? `<span class="guess-board-games is-count" title="${n} of ${DAILY_COUNT} games played">${n}<span aria-hidden="true">/${DAILY_COUNT}</span></span>` : "<span></span>";
    }

    function daysPill(n) {
        return n ? `<span class="guess-board-games" title="Days played">${n} <span>${n === 1 ? "day" : "days"}</span></span>` : "<span></span>";
    }

    function puraPill(row) {
        return row.level ? `<span class="guess-board-games" title="Level reached">Lv ${esc(row.level)}</span>` : "<span></span>";
    }

    function ffPill(row) {
        return row.levels ? `<span class="guess-board-games" title="Levels cleared">Lv ${esc(row.levels)}</span>` : "<span></span>";
    }

    /* "Play as a guest" under a daily board, for somebody signed out (30 Nov
       2026, the owner's): the game this board is for, or Guess the Maze for
       All dailies, opened as the game's own guest start opens it
       (Account.playAsGuest, then the game). Null where there is none. */
    function guestPlay(g) {
        if (!g || g.ff || !window.Account || typeof Account.playAsGuest !== "function") return null;
        const open = g.key === "all" ? window.openGuessGame : (g.play && g.play());
        return typeof open === "function" ? open : null;
    }

    function spanLine(g, data) {
        if (g.ff) return g.span;
        const base = g.span ? g.span + " " : "";
        if (range === "week" && data.weekFrom) return `${base}Since ${niceDay(data.weekFrom)}.`;
        if (range === "month" && data.monthFrom) return `${base}Since ${niceDay(data.monthFrom)}.`;
        if (range === "day" && data.date) return `${base}${niceDay(data.date)}.`;
        return base.trim() || "Every day since the game began.";
    }

    function boardHtml(g) {
        const data = cache[g.key];
        if (!data || typeof data.then === "function") return `<p class="guess-board-note">Fetching the scores…</p>`;
        if (data === "failed") return `<p class="guess-board-note">This board couldn't be reached just now. Try again in a moment.</p>`;

        // A Guest Rat finds their own row on the daily boards too (25 Nov
        // 2026); Pura Panic's and Fallin' Furni's answer by account.
        const who = me() || (!g.pura && !g.ff && window.Account && Account.guest) || null;
        let list, isMe, extra, empty;
        if (g.pura) {
            // Its rows carry a score where the others carry points.
            list = (data.top || []).map(r => ({ ...r, points: (Number(r.score) || 0).toLocaleString("en-GB") }));
            // No ids on its rows either: the player's own best is the row
            // with its name, score and moment.
            const you = data.you;
            isMe = row => !!(you && who && row.name === you.name && row.score === you.score && row.at === you.at);
            extra = puraPill;
            empty = "No games recorded yet.";
        } else if (g.ff) {
            list = data.top || [];
            // ff-scores returns no ids on its rows, so the player's own row is
            // found by the run it reports as theirs.
            const you = data.you;
            isMe = row => !!(you && who && row.name === you.name && row.points === you.points && row.ms === you.ms);
            extra = ffPill;
            empty = "No runs recorded yet.";
        } else {
            list = data[range] || [];
            // By id, never by name: a nickname can change between the day a
            // row was filed and today (28 Sept 2026), and two players can
            // share a Discord display name.
            //
            // By the PUBLIC id (29 Sept 2026): the boards stopped sending
            // the Discord one (netlify/functions/_publicid.js) and `me`
            // hands the player their own as who.publicId. The raw id second,
            // for a board answer cached from before the deploy; the two
            // shapes cannot collide (see isMine in js/daily.js, which is not
            // always on this page, hence the copy).
            isMe = row => !!(who && row && row.id &&
                ((who.publicId && row.id === who.publicId) || row.id === who.id));
            // With the rounds right, which decide the order: a 172 under a
            // 118 reads as a mistake otherwise.
            const pill = g.key === "all" ? (row => gamesPill(row.games))
                : range === "day" ? (() => "")
                    : (row => daysPill(row.days));
            extra = row => `<span class="guess-board-extras">${pill(row)}${Number.isFinite(row.solved)
                ? `<span class="guess-board-games" title="Rounds right">${row.solved} <span>right</span></span>` : ""}</span>`;
            /* Guess the Maze's rows say the rooms found AND the misses, with
               the day's grid on Today (16 Nov 2026, the owner's call; see
               foundCell in js/daily.js, drawn the same way under the game).
               The copy is for a window opened before js/daily.js arrived. */
            if (g.key === "guess") {
                extra = row => {
                    const grid = range === "day" && window.Daily && Daily.roomsGrid ? Daily.roomsGrid(row.grid) : pill(row);
                    if (window.Daily && Daily.foundCell) return Daily.foundCell(row, grid);
                    const m = Number.isFinite(row.misses) ? ` · ${row.misses === 0 ? "no" : row.misses} <span>${row.misses === 1 ? "miss" : "misses"}</span>` : "";
                    return `<span class="guess-board-extras has-found">${grid}${Number.isFinite(row.solved)
                        ? `<span class="guess-board-games guess-board-found" title="Rooms found, and wrong names on the way">${row.solved} <span>found</span>${m}</span>` : ""}</span>`;
                };
            }
            empty = (RANGES.find(r => r.key === range) || RANGES[0]).empty;
        }

        let foot = "";
        if (!who) {
            /* Pura Panic's own words (10 Oct 2026, the owner's): a visitor
               signed out can be on its board already, as their Habbo
               (proved by motto) or as a Guest Rat (pura-scores.js), so
               "sign in" is not the only way on. */
            foot = `<div class="guess-board-note guess-board-invite">
                        ${g.pura ? "Play as your Habbo or a Guest Rat, or sign in, to get on this board." : g.ff ? "Sign in and choose a nickname to get on the boards." : "Play as a guest, or sign in and choose a nickname, to get on the boards."}
                        <button type="button" class="guess-btn" data-boards-signin>Sign in with Discord</button>${guestPlay(g) ? `
                        <button type="button" class="guess-btn" data-boards-guest>Play as a guest</button>` : ""}
                    </div>`;
        } else if (me() && !who.nick) {
            // The boards are nickname holders only (4 Oct 2026), and that,
            // not a lack of points, is why they are not on it (5 Oct 2026,
            // the bug scan: they were told they had not played).
            foot = `<p class="guess-board-note boards-you">Choose a nickname to get on the boards. Your scores count from the moment you have one.</p>`;
        } else if (!list.some(isMe)) {
            // A board shorter than ten is everybody who scored, so being off
            // it means not having played, not having been beaten.
            foot = `<p class="guess-board-note boards-you">${list.length >= 10
                ? "You're not in the top 10 here yet."
                : "You're not on this board yet."}</p>`;
        }

        // Who a guest is, and what their streak is kept in.
        if (!me() && who && Account.guestNoteHtml) foot += Account.guestNoteHtml();

        const play = g.play && typeof g.play() === "function"
            ? `<button type="button" class="guess-btn boards-play" data-boards-play>Play ${esc(g.label)}</button>` : "";

        return `
            <p class="guess-board-span">${esc(spanLine(g, data))}${g.ff || g.pura ? "" : g.key === "guess"
                ? ` Most rooms found first, then room points (10, 6 or 3 a room), then the total with speed${range === "day" ? ", then the faster time" : ""}.`
                : ` Most rounds right first, then points${range === "day" && g.key !== "all" ? ", then the faster time" : ""}.`}${Number.isInteger(data.playersWeek) ? ` ${data.playersWeek} people have played this week.` : ""}</p>
            <ol class="guess-board-list">${rowsHtml(list, isMe, empty, extra)}</ol>
            ${foot}
            ${play}`;
    }

    function draw() {
        const games = GAMES.filter(g => (g.pura ? puraOpen : !g.ff || ffOpen));
        if (!games.some(g => g.key === game)) game = "all";
        const g = GAMES.find(x => x.key === game);
        fetchGame(game);

        const gameTabs = games.map(x => `
            <button type="button" class="guess-board-range${x.key === game ? " is-on" : ""}"
                    data-game="${x.key}" aria-pressed="${x.key === game}">${esc(x.label)}</button>`).join("");
        const rangeTabs = g.ff ? "" : `
            <div class="guess-board-ranges" role="group" aria-label="Which span the board covers">
                ${RANGES.map(r => `
                    <button type="button" class="guess-board-range${r.key === range ? " is-on" : ""}"
                            data-range="${r.key}" aria-pressed="${r.key === range}">${esc(r.label)}</button>`).join("")}
            </div>`;

        /* The whole body is rewritten, so a focused tab went with it and
           the keyboard fell to <body> — on every switch, and again when the
           board it asked for arrived (30 Sept 2026). The tab that had focus
           is found again in the new markup, by what it selects (a range tab
           now selected is the same button; a game tab picked is too). */
        const had = body.contains(document.activeElement) ? document.activeElement : null;
        const again = had && had.dataset
            ? (had.dataset.game ? `[data-game="${had.dataset.game}"]` : had.dataset.range ? `[data-range="${had.dataset.range}"]` : null)
            : null;
        body.innerHTML = `
            <div class="guess-board boards-board">
                <div class="guess-board-ranges boards-games" role="group" aria-label="Which game">${gameTabs}</div>
                ${rangeTabs}
                ${boardHtml(g)}
            </div>`;
        const back = again && body.querySelector(again);
        if (back) back.focus({ preventScroll: true });
    }

    body.addEventListener("click", e => {
        const gBtn = e.target.closest("[data-game]");
        if (gBtn) { game = gBtn.dataset.game; retry(game); draw(); return; }
        const rBtn = e.target.closest("[data-range]");
        if (rBtn) { range = rBtn.dataset.range; draw(); return; }
        if (e.target.closest("[data-boards-signin]")) { if (window.Account) Account.signIn(); return; }
        const guestBtn = e.target.closest("[data-boards-guest]");
        if (guestBtn) {
            const open = guestPlay(GAMES.find(x => x.key === game));
            if (!open || guestBtn.disabled) return;
            guestBtn.disabled = true;
            Account.playAsGuest().then(r => {
                if (r && r.ok) { close({ keepFocus: true }); open(); return; }
                guestBtn.disabled = false;
                if (r && r.shown) return;
                if (typeof Account.notice === "function") {
                    Account.notice({
                        title: "Play as a guest",
                        html: `<p class="notice-head">${esc((r && r.error) || "That didn't work. Try again in a minute.")}</p>`,
                        actions: [{ label: "OK", value: null, lead: true }]
                    });
                }
            });
            return;
        }
        if (e.target.closest("[data-boards-play]")) {
            const g = GAMES.find(x => x.key === game);
            const open = g && g.play && g.play();
            close({ keepFocus: true });
            if (typeof open === "function") open();
        }
    });

    // `span`: "day", "week", "month" or "allTime"; as it was left without one.
    function open(which, span) {
        if (which && GAMES.some(g => g.key === which)) game = which;
        if (span && RANGES.some(r => r.key === span)) range = span;
        if (window.Track && typeof Track.event === "function") Track.event("boards-open", game);
        if (!overlay.classList.contains("open")) triggerEl = document.activeElement;
        // A board a few minutes old is still worth a fresh look on reopening.
        Object.keys(cache).forEach(k => { if (cache[k] && typeof cache[k].then !== "function") delete cache[k]; });
        draw();
        overlay.classList.add("open");
        document.body.classList.add("modal-open");
        document.getElementById("boards-window").focus();
    }

    function close(opts) {
        overlay.classList.remove("open");
        /* Only when nothing else is open (10 Oct 2026), as js/guess.js and
           js/account.js's windows do: opened from the console over another
           window (a maze's, a guide), closing this took modal-open off the
           page while that one was still up. */
        if (!document.querySelector(".modal-overlay.open")) document.body.classList.remove("modal-open");
        const back = triggerEl;
        triggerEl = null;
        if ((opts && opts.keepFocus) || !back || !document.body.contains(back)) return;
        const landing = back.closest && back.closest("#side-menu") ? document.getElementById("side-spine") : back;
        if (landing && typeof landing.focus === "function") landing.focus({ preventScroll: true });
    }

    if (closeBtn) closeBtn.addEventListener("click", () => close());
    /* Only a press that starts AND ends on the backdrop closes it (10 Oct
       2026, the bug scan), as js/account.js's notice() does: a drag that
       began inside the window and let go outside it closed the boards. */
    let downOnBackdrop = false;
    overlay.addEventListener("pointerdown", e => { downOnBackdrop = e.target === overlay; });
    overlay.addEventListener("click", e => {
        if (e.target === overlay && downOnBackdrop) close();
        downOnBackdrop = false;
    });
    if (window.EscapeLayers) {
        window.EscapeLayers.register({
            elements: () => overlay.classList.contains("open") ? [overlay] : [],
            close: () => close()
        });
    }
    // Signing in or out changes whose row is picked out.
    if (window.Account) Account.onChange(() => { if (overlay.classList.contains("open")) draw(); });

    window.Leaderboards = { open, close };
})();
