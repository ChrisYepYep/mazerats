/* What a "day" is for the daily games, and the requests they share.

   THE DAY IS NO LONGER DEALT HERE. It used to be: this file carried the
   seed arithmetic and the shuffle, both games dealt their day in the
   browser from the edge-cached /rooms list, and the server re-dealt it at
   submission to check what came back. That made the answers readable from
   the page, made tomorrow's rooms visible to anybody who set their device's
   clock forward, and scored correct picks as wrong whenever the archive was
   edited mid-day. The day is now dealt once on the server, stored, and
   handed to the page without its answers (netlify/functions/_deal.js);
   each pick is sent as it is made and the server says whether it was right.

   What is left here is the calendar, corrected to the server's clock, and
   the requests both games make: the deal, each move, the finished day, and
   the boards. */
window.Daily = (function () {
    "use strict";

    /* How far this device's clock is from the server's, in ms, as last
       measured. Every deal reply carries the server's `now`, and the
       difference is kept (and remembered, so the menu is right before a game
       has been opened this visit). A device whose clock is wrong by a day no
       longer thinks it is a different day from everybody else — which,
       while the day was read off the device alone, broke the game for an
       honest player with a wrong clock and showed tomorrow's rooms to a
       dishonest one. The server decides which day is open either way; this
       only makes the page agree with it. */
    const OFFSET_KEY = "mazerats_clock_offset";
    let clockOffset = 0;
    try { clockOffset = Number(localStorage.getItem(OFFSET_KEY)) || 0; } catch (e) { clockOffset = 0; }

    function setServerNow(ms) {
        if (!Number.isFinite(ms)) return;
        clockOffset = ms - Date.now();
        // Under a minute is network latency, not a wrong clock; not worth a
        // write, and storing it would only move today() by jitter.
        if (Math.abs(clockOffset) < 60000) clockOffset = 0;
        try { localStorage.setItem(OFFSET_KEY, String(clockOffset)); } catch (e) { /* private mode */ }
    }

    // The server's idea of now, as near as this page can tell.
    function now() {
        return Date.now() + clockOffset;
    }

    /* The date in UTC, so the day turns over at the same instant for
       everybody rather than at each player's local midnight. Two people
       comparing grids in a channel are then always talking about the same
       puzzle, whichever side of the world they are on. */
    function today() {
        return new Date(now()).toISOString().slice(0, 10);
    }

    // mulberry32 — small, fast, and good enough that consecutive days do not
    // visibly rhyme.
    function seededRandom(seed) {
        let a = seed >>> 0;
        return function () {
            a |= 0; a = (a + 0x6D2B79F5) | 0;
            let t = Math.imul(a ^ (a >>> 15), 1 | a);
            t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }

    /* The seed arithmetic, the shuffle, the featured-day salt and the
       archive filters (existedBefore, isHallway) that used to follow here
       are gone from the browser: they existed so the page could deal the
       day, and the page no longer does. Their one copy is on the server —
       netlify/functions/_daily.js and _deal.js — where the featured-day
       salt (js/featured-days.js) is still applied, now under a secret. */

    // Yesterday's key, for deciding whether a streak survived.
    function dayBefore(iso) {
        const d = new Date(iso + "T00:00:00Z");
        d.setUTCDate(d.getUTCDate() - 1);
        return d.toISOString().slice(0, 10);
    }

    /* Has an administrator given this player their day back?

       A game's day lives in this browser, which no server can reach into, so
       a reset is left here as a ticket for the game to collect: the page
       asks on the way in, clears its own stored day if there is one waiting,
       and tells the server the ticket is spent. Whichever device they open
       it on next is where it lands.

       Never throws and never blocks the game. A player who is not signed in
       has no ticket by definition, and an endpoint that is having a bad
       afternoon must not be the reason somebody cannot play — so anything
       going wrong here is read as "no reset waiting", which is true far more
       often than not. */
    // Each request gets the same 10s cap api.js's _getWithFallback gives its
    // first attempt. Without one a stalled request never settled, so the
    // game waiting on this sat on "Dealing…" (or never started) for good;
    // an abort throws into the catch below and reads as "no reset waiting".
    // The timer is cleared only after the body is read, since res.json()
    // can stall just as well as the headers.
    const CLAIM_TIMEOUT_MS = 10000;
    async function fetchWithTimeout(url, init, readBody) {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), CLAIM_TIMEOUT_MS);
        try {
            const res = await fetch(url, Object.assign({}, init, { signal: controller.signal }));
            const body = readBody && res.ok ? await res.json() : null;
            return { res, body };
        } finally {
            clearTimeout(timeout);
        }
    }

    async function claimReset(game) {
        /* Not asked at all for somebody known to be signed out (1 Oct
           2026): the answer is always "none", and asking cost a function
           run and a database connection on every open of either game by
           every signed-out visitor — most of launch day's opens. Asked
           whenever the sign-in is unknown or unsure, as before. */
        if (window.Account && Account.known && !Account.unsure && !player()) return false;
        try {
            const { res, body } = await fetchWithTimeout("/.netlify/functions/daily-games?mine=1", { credentials: "same-origin" }, true);
            if (!res.ok) return false;
            /* Only a ticket for TODAY clears anything (30 Sept 2026). A
               reset gives back the day it was made on, and a ticket claimed
               days later used to wipe whatever day this page was in the
               middle of, which nobody had reset. A ticket for another day
               is spent and nothing else happens. The server says each
               ticket's day (`tickets`; a server from before says only
               `games`, which are today's). */
            const tickets = body && Array.isArray(body.tickets) ? body.tickets
                : (body && Array.isArray(body.games) ? body.games.map(g => ({ game: g, day: today() })) : []);
            const ticket = tickets.find(t => t && t.game === game);
            if (!ticket) return false;
            const current = ticket.day === today();
            // Spend it BEFORE clearing, so a failure here cannot leave a
            // ticket that wipes the player's day again on every open.
            const { res: spent } = await fetchWithTimeout("/.netlify/functions/daily-games?mine=1", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                credentials: "same-origin",
                body: JSON.stringify({ game })
            }, false);
            if (!current) return false;
            // fetch only throws on a network failure; a 4xx/5xx came back
            // as "spent" all the same, so the day was cleared while the
            // ticket stayed, to clear it again on the next open.
            if (!spent.ok) return false;
            /* The reset deleted the day's clock on the server (forgetDay in
               netlify/functions/_speed.js), so this page's memory of having
               started it is now wrong. start() remembers a start per game
               and day for the whole visit, and a page that was not reloaded
               used to replay the reset day without sending one: the server
               found no clock at round 0, wrote the replay as noClock, and
               the day the reset was meant to give back earned no speed
               bonus at all. So every start this page remembers for the game
               is forgotten here, whatever the day (28 Sept 2026). Since
               31 Oct 2026 a reset day that was already begun is replayed
               without the speed bonus on purpose (the answers are known by
               then; daily-games.js notes it), so this now only keeps the
               page's starts in step with the server's. */
            forgetStarts(game);
            return true;
        } catch (e) {
            return false;
        }
    }

    /* ---------- the leaderboards ----------

       Odd One Out reads from the shared board endpoint — which served
       Ratrospect too, until that game was dropped — and, from here down,
       shares the drawing of it: same spans, same rows, same look as Guess
       the Maze, which is where the classes come from. Daily games with
       subtly different boards would be several things to keep in step for
       no gain to anybody reading them.

       What each game passes in is what it DID — which tile was picked,
       which name was guessed. Never a score: the server judges each move
       against the day it dealt and works the points out for itself. See
       netlify/functions/daily-scores.js. */
    const SCORES_URL = "/.netlify/functions/daily-scores";

    const escapeHtml = str => String(str == null ? "" : str)
        .replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

    /* Every request the games make, with the same 10s cap as the reset
       claim above. The submit, the boards and the moves all used to be a
       bare fetch, so a request the network swallowed never settled: the
       board said "Fetching the scores…" for good, and Guess the Maze's
       submitIfOwed never ran again because the POST it was waiting on never
       finished. An abort is a failure like any other now.

       Answers { status, body }: status 0 for no answer at all (offline,
       timed out), and the body parsed whenever there is one, errors
       included, because a refusal's reason is worth reading. Never throws. */
    const REQUEST_TIMEOUT_MS = CLAIM_TIMEOUT_MS;
    async function request(url, init) {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
        try {
            const res = await fetch(url, Object.assign({ credentials: "same-origin" }, init, { signal: controller.signal }));
            let body = null;
            try { body = await res.json(); } catch (e) { body = null; }
            /* A 403 saying the player is banned, or must choose a new
               nickname before playing (29 Sept 2026): the window that says
               so is js/account.js's (Account.writeRefused), shown here once
               for every request the games make, so neither game has to
               know. The games still see the refusal and treat it as they
               treat any other a pick or guess could not survive. */
            if (res.status === 403 && body && (body.banned || body.nickRequired || body.signInToPlay || body.nickToPlay)
                && window.Account && typeof Account.writeRefused === "function") {
                try { Account.writeRefused(403, body, "play"); } catch (e) { /* the refusal stands either way */ }
            }
            /* A session the server has revoked — "Sign out on every device"
               on another device, or a forget (1 Oct 2026): the answer cleared
               the cookie, and the page is told, once a minute at most, so it
               stops showing a player who is no longer signed in. */
            if (res.status === 401 && window.Account && typeof Account.sessionEnded === "function") {
                try { Account.sessionEnded(); } catch (e) { /* the refusal stands */ }
            }
            return { status: res.status, body };
        } catch (e) {
            return { status: 0, body: null };
        } finally {
            clearTimeout(timeout);
        }
    }

    const post = (url, data) => request(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data)
    });

    /* The day's deal, from the server: the pictures to play (and for Guess
       the Maze the names offered), never the answers. `day` is only passed
       to carry on with a day begun before midnight; without it the server
       says which day it is. The reply's `now` corrects this page's clock
       (setServerNow). `url` is Guess the Maze's own endpoint.

       Answers the reply's body, or null when the server could not be
       reached or would not deal — the games then say so and offer a retry,
       as they did when the archive could not be read. */
    async function deal(game, day, url) {
        const qs = url ? `?deal=1` : `?game=${encodeURIComponent(game)}&deal=1`;
        const { status, body } = await request((url || SCORES_URL) + qs + (day ? `&day=${encodeURIComponent(day)}` : ""), {
            headers: { Accept: "application/json" }
        });
        if (body && Number.isFinite(body.now)) setServerNow(body.now);
        /* A practice run from before launch that the server has set aside
           (PRACTICE BEFORE LAUNCH in netlify/functions/_speed.js; 30 Sept
           2026): the start this page remembers was the practice run's, so
           it is forgotten, and the real day's start is sent when it begins
           — without that, round 0 would go out with no clock behind it and
           the real day would be untimed. */
        if (status === 200 && body && body.practiceOver) forgetStarts(game);
        // The filed figures for the menu (THE MENU SAYS WHAT THE BOARDS SAY,
        // below): a day on file brings them, and a day the server read and
        // found not on file drops them.
        if (status === 200 && body && typeof body.day === "string") {
            if (body.score && Number.isFinite(body.score.points)) rememberFiled(game, body.day, body.score);
            else if (Array.isArray(body.progress)) forgetFiled(game);
        }
        return status === 200 && body && Array.isArray(body.rounds) ? body : null;
    }

    /* One move — a tile picked, a name guessed — sent the moment it is made,
       and the server's verdict back. `data` is the game's own part of it
       ({ tile } or { guess }). Every move is a signed-in player's, recorded
       (the daily games need an account with a nickname); the `anon`,
       `untimed` and `replay` options that served a day begun signed out
       went with signed-out play (10 Oct 2026).

       A move waits for the day's start to have landed,
       or the server would find no clock and time nothing. A move the server
       calls too fast (MIN_MOVE_MS in netlify/functions/_speed.js) is sent
       again once the time it names has passed — a genuinely quick player
       loses nothing but that fraction of a second. A request that fell over
       is tried once more straight away.

       Answers { status, body } like request: 200 with the verdict, or
       whatever the last attempt got. */
    async function move(game, day, round, data, opts) {
        const o = opts || {};
        const key = game + ":" + day;
        if (startsInFlight.has(key)) await startsInFlight.get(key);
        // The same for a room's own clock (begin, below).
        const asked = key + ":" + round;
        if (startsInFlight.has(asked)) await startsInFlight.get(asked);
        /* A round 0 move whose start this page never saw land
           sends the start again first, and waits for it. The start used to
           be tried once, as the first pictures came up, and a request that
           fell over there made the WHOLE day untimed: the server, finding
           no start when the first move arrived, wrote the day as noClock
           (rowForMove in netlify/functions/_speed.js) and no round of it
           could earn a bonus. Only round 0, because only round 0 can still
           be timed — a start that lands after it has been played would
           find the untimed row already there and change nothing. start()
           itself does nothing signed out, or when the server has already
           refused it (a closed day), so this cannot loop. */
        if (round === 0 && !startConfirmed.has(key)) await start(game, day, o.url);
        const payload = Object.assign({ game, day, action: "move", round }, data);
        let reply = { status: 0, body: null };
        for (let attempt = 0; attempt < 4; attempt++) {
            reply = await post(o.url || SCORES_URL, payload);
            if (reply.status === 429 && reply.body && reply.body.retryInMs > 0) {
                await new Promise(resolve => setTimeout(resolve, Math.min(reply.body.retryInMs, 3000) + 50));
                continue;
            }
            if (reply.status === 0 && attempt === 0) continue;
            break;
        }
        /* The move landed on a practice run the launch cut has passed, and
           the server has set the run aside (409 "practice-over"). Its start
           goes from this page's memory too, as in deal() above; the game
           reads the day again on any 409 and starts it fresh. */
        if (reply.status === 409 && reply.body && reply.body.reason === "practice-over") forgetStarts(game);
        return reply;
    }

    /* PRACTISED, ON THIS DEVICE — gone (10 Oct 2026). This page used to
       remember a launch-day run it had played SIGNED OUT before the cut
       (mazerats_daily_practised) and own up to it with `practised: true`
       on its signed-in start, so the real day earned no speed bonus. There
       is no signed-out play to have practised any more; the server knows a
       signed-in practice run from its own records (NO SPEED BONUS AFTER
       PRACTICE in netlify/functions/_speed.js). A key left in storage is
       never read again. */

    /* Whether a move's verdict was given after practice time (1 Oct 2026).
       Every verdict before the cut says so (`practiceUntil`; `practice`
       on the signed-out verdicts there used to be), so one carrying
       neither landed after it.
       Both games ask this of a day's FIRST verdict: a day dealt at 07:59
       and played from 08:00 was marked practice by the deal and kept the
       mark, so a real, filed launch day was carded "isn't on the boards",
       shared as "(practice)" and left out of the streak. */
    const afterPractice = body => Boolean(body) && typeof body.practice !== "string" && typeof body.practiceUntil !== "string";

    /* refusedAsSignedIn and replay() lived here: a day begun signed out,
       its moves sent again as recorded ones once the player had signed in
       part-way. Signed-out play is gone (10 Oct 2026), and both with it. */

    /* ---------- the speed bonus, as the games show it ----------

       The most a round's bonus can be: 36, a point for every second under
       37 a right answer took, and no round can be answered in under a
       second (ROUND_BONUS_SECONDS and MIN_MOVE_MS in
       netlify/functions/_speed.js, where HOW BIG IT IS has the arithmetic).
       Written here once, for both games' rules, and compared with the
       server's figure by tools/check-daily-parity.js. */
    const SPEED_BONUS_MAX = 36;

    /* The line under a finished day's points, saying what the speed bonus
       made of it. Pure — every case is decided from what is passed in, so
       the parity check can run it — and the same for both games.

       `score` is the day as the SERVER filed it ({ points, bonus }): the
       finishing submission's answer, or the deal's `score` on a reload. It
       is the only source of a bonus, because only the server keeps the
       time. The card's big number stays the base points — the unit the
       card's own streak and best-day figures count in (statsFor in
       netlify/functions/player-data.js) — and this line carries the bonus
       and the total beside it, the total being the number the boards and
       the Profile rank and show. So every number on the card is labelled
       with what it counts, and the total matches the board underneath.

         filed, with a bonus      "50 + 161 speed bonus = 211 on the boards"
         filed, no bonus, practised first (`practised`, 1 Oct 2026)
                                  "No speed bonus today: you played these
                                   rounds in practice before the site
                                   opened."
         filed, no bonus          "No speed bonus this time."
         not filed yet            nothing, until the submission answers
         a practice run           practiceLine below, whatever else is
                                  known (`practice`, 30 Sept 2026)

       Two lines went with signed-out play (10 Oct 2026): "No speed bonus:
       this day began signed out." (`mode: "anon"`) and, signed out, "Sign
       in before you play to earn a speed bonus as well." */
    function bonusLine(opts) {
        const o = opts || {};
        if (o.practice) return practiceLine(o.practice, o.day, o.now);
        const s = o.score;
        if (s && Number.isFinite(Number(s.points))) {
            const points = Number(s.points) || 0;
            const bonus = Number(s.bonus) || 0;
            if (bonus > 0) return `${points} + ${bonus} speed bonus = ${points + bonus} on the boards`;
            // Filed with no clock because the day was practised first (NO
            // SPEED BONUS AFTER PRACTICE in netlify/functions/_speed.js).
            if (s.practised) return "No speed bonus today: you played these rounds in practice before the site opened.";
            return "No speed bonus this time.";
        }
        return "";
    }

    /* A PRACTICE RUN (30 Sept 2026): a day played before the site opened
       (PRACTICE BEFORE LAUNCH in netlify/functions/_speed.js). It is not on
       the boards, and on launch day itself the real rounds start fresh at
       the cut — so the card says which, in place of the bonus line.
       `until` is the cut as an ISO string (the deal's `practiceUntil`, kept
       with the day), `day` the day played, `at` the time to read it at
       (the server's now by default). Pure given `at`, for the parity check.

         before the cut, launch day   "A practice run: nothing counts until
                                       the site opens at 08:00 UTC, when
                                       today's rounds start fresh."
         before the cut, earlier day  "A practice run: nothing counts until
                                       the site opens, so this one isn't on
                                       the boards."
         after the cut                "A practice run from before the site
                                       opened, so it isn't on the boards.
                                       Reopen the game to play today's
                                       rounds for real." */
    function practiceLine(until, day, at) {
        const cut = typeof until === "string" ? Date.parse(until) : NaN;
        const when = Number.isFinite(at) ? at : now();
        if (Number.isFinite(cut) && when >= cut) {
            return "A practice run from before the site opened, so it isn't on the boards. Reopen the game to play today's rounds for real.";
        }
        if (Number.isFinite(cut) && day === new Date(cut).toISOString().slice(0, 10)) {
            return `A practice run: nothing counts until the site opens at ${new Date(cut).toISOString().slice(11, 16)} UTC, when today's rounds start fresh.`;
        }
        return "A practice run: nothing counts until the site opens, so this one isn't on the boards.";
    }

    /* The rule both splashes add, in the site's plain words, from the real
       numbers. `each` is what a right answer scores ("10", or Guess the
       Maze's "10 on the first view").
       20 Nov 2026, the scan: "when you're signed in" dropped; nobody can
       play signed out since 10 Oct. */
    function bonusRule(each, verb) {
        return `Right answers score ${each}, plus a speed bonus of up to ${SPEED_BONUS_MAX} for ${verb} quickly.`;
    }

    /* ---------- the result as it is pasted ----------

       One share text for both games (30 Sept 2026). The two used to be
       written separately and had drifted: Guess the Maze said how many
       rooms were found and its points, Odd One Out gave its points over
       fifty and no name for the site — so two results pasted one under the
       other from the same menu read like two different sites' output. Now
       both are built here, in the same four lines:

         Maze Rats · Odd One Out
         30 Sept 2026 — 4/5 · 187 pts incl. speed
         🟩🟩🟥🟩🟩
         https://mazerats.net/odd

       `right`/`of` is what the game counts a day in (rooms found, imposters
       spotted); `points` is the total the boards rank by, speed bonus
       included, which only the server knows — so a game passes
       shareScore(served, base), which falls back to the base points, and
       no label, when no filed figure has come back (signed out, not
       answered yet, a practice run), rather than a figure the page does not
       have. `speed` adds the label — see shareScore. The address is the site's own,
       not location.origin, so a result copied on a preview or from
       localhost still points somewhere a friend can open. Pure, so the
       parity check and node can run it. */
    const SHARE_SITE = "https://mazerats.net";

    function shareDate(day) {
        return new Date(day + "T00:00:00Z")
            .toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
    }

    /* A practice run's `served` (the server answering with the figures of
       a day it did not file) is not a filed day, so it counts as nothing
       here: the base points, unlabelled. */
    const isFiled = served => Boolean(served && !served.practice && Number.isFinite(Number(served.points)));

    function dayTotal(served, base) {
        if (isFiled(served)) return (Number(served.points) || 0) + (Number(served.bonus) || 0);
        return base;
    }

    /* THE LABEL (30 Sept 2026, Chris's call). A pasted total with the speed
       bonus in it read as a bigger base score than the game can give — 187
       from five rounds worth 10 each — so it says so: "187 pts incl. speed".
       Only once the day is filed with a bonus on it; before then no bonus
       is known, and a filed day that earned none is its base points
       anyway, so both are plain "40 pts". shareScore works out which, from
       the same two things dayTotal reads. */
    function shareScore(served, base) {
        const speed = isFiled(served) && (Number(served.bonus) || 0) > 0;
        return { points: dayTotal(served, base), speed };
    }

    /* `practice` adds " (practice)" after the date (1 Oct 2026): a practice
       run pasted looked exactly like a real result, though it was on no
       board. */
    /* `misses` (Guess the Maze only, 16 Nov 2026) adds "(2 misses)" after
       the rooms found, so "5/5" cannot be read as flawless. */
    function shareText(o) {
        const missed = Number.isFinite(o.misses) ? ` (${o.misses === 0 ? "no misses" : o.misses === 1 ? "1 miss" : `${o.misses} misses`})` : "";
        return `Maze Rats · ${o.game}\n` +
            `${shareDate(o.day)}${o.practice ? " (practice)" : ""} · ${o.right}/${o.of}${missed} · ${o.points} pts${o.speed ? " incl. speed" : ""}\n` +
            `${o.grid}\n` +
            `${SHARE_SITE}/${o.path}`;
    }

    /* When the clipboard says no — it needs a secure context and
       permission, and has neither guaranteed — the text goes in a
       selectable box after the button, to be copied by hand. A box beats a
       button that silently does nothing. The same box every time: each
       failed press used to insert a new one, so a player pressing again
       (as anybody would when nothing seemed to happen) grew a column of
       identical boxes. Styled by .guess-share-fallback in css/style.css. */
    function shareFallback(btn, text) {
        const holder = btn.parentElement || btn;
        let box = holder.querySelector(".guess-share-fallback");
        if (!box) {
            box = document.createElement("textarea");
            box.className = "guess-share-fallback";
            box.readOnly = true;
            box.setAttribute("aria-label", "Your result, to copy");
            btn.insertAdjacentElement("afterend", box);
        }
        box.value = text;
        box.select();
        return box;
    }

    /* Posts a finished day. Silent by design — whether a score reached a
       board is not something to interrupt somebody's result with, and the
       board underneath is the confirmation.

       Just the game and the day: the server scores it from the moves it
       recorded. (It sent the picks too, `moves`, for a day played signed
       out; 10 Oct 2026.) Answers { ok, body, retry, final } — see filed()
       below for what each means, and for why `final`, not "not retry", is
       what marks a day posted. */
    async function submit(game, day) {
        const { status, body } = await post(SCORES_URL, { game, day });
        const out = Object.assign({ body }, filed(status, body, day));
        if (out.ok && body) rememberFiled(game, day, body);
        return out;
    }

    /* THE MENU SAYS WHAT THE BOARDS SAY (16 Nov 2026, the bug scan: the side
       menu and the opening view said "Done: 42 points" for a day every board
       showed as 218). The total — room points plus speed bonus — is only
       ever known from the server's answer, which the games kept in memory,
       so the menu, which reads storage before either game has been opened,
       had only the base points. Now the filed figures are kept here, per
       game, for the day and the account they are for: from a finishing
       submission's answer (submit above, and Guess the Maze's own POST) and
       from a deal that brings the filed day back (deal above), and dropped
       when a deal says the day is not on file (an admin's reset). `filedTotal`
       reads them back for the menu: the total, or null when there is none to
       say (not filed yet, a practice run, another account's day). */
    const FILED_KEY = "mazerats_daily_filed_v1";
    /* Who is playing: the account, else this browser's Guest Rat (25 Nov
       2026; Account.playing in js/account.js), else null. */
    const player = () => (window.Account ? Account.current || Account.guest || null : null);
    const whoKey = () => { const p = player(); return p ? String(p.publicId || p.id || "") : ""; };
    function readFiled() {
        try { const v = JSON.parse(localStorage.getItem(FILED_KEY) || "null"); return v && typeof v === "object" ? v : {}; } catch (e) { return {}; }
    }
    function rememberFiled(game, day, score) {
        const who = whoKey();
        if (!who || typeof day !== "string" || !score) return;
        const all = readFiled();
        if (score.practice || !Number.isFinite(Number(score.points))) delete all[game];
        else all[game] = { day, who, points: Number(score.points) || 0, bonus: Number(score.bonus) || 0 };
        try { localStorage.setItem(FILED_KEY, JSON.stringify(all)); } catch (e) { /* the base points stand */ }
    }
    function forgetFiled(game) {
        const all = readFiled();
        if (!all[game]) return;
        delete all[game];
        try { localStorage.setItem(FILED_KEY, JSON.stringify(all)); } catch (e) { /* nothing to forget with */ }
    }
    function filedTotal(game, day) {
        const f = readFiled()[game];
        const who = whoKey();
        if (!f || !who || f.who !== who || f.day !== (day || today())) return null;
        return f.points + f.bonus;
    }

    /* How long after a day a finished day of it may still be filed: the
       server takes a finished day late when every move was recorded before
       the day closed (LATE FILING in netlify/functions/daily-scores.js),
       for as long as it still has the moves — two days, the life of a row
       in daily_starts (_speed.js). Past that, nothing can file it. */
    const LATE_FILE_DAYS = 2;
    function fileable(day) {
        if (typeof day !== "string") return false;
        let earliest = today();
        for (let i = 0; i < LATE_FILE_DAYS; i++) earliest = dayBefore(earliest);
        return day >= earliest && day <= today();
    }

    /* What a finishing submission's answer means for the day, for both
       games (Guess the Maze posts to its own endpoint and asks this too):

         ok      the day is on file — just now, or already
         retry   worth sending again soon: no answer, or a server that
                 could not give one
         final   the day is settled, filed or not, and should be marked
                 posted so it is never sent again

       FINAL IS NARROWER THAN "NOT RETRY", which is what the games used to
       mark posted on. Three answers that are not worth an immediate retry
       can still end with the day filed, and marking them posted lost the
       day for good:
         - signed out (a 401 for a session revoked; a lapsed one is the
           403 below): signing in again files it;
         - 409 "unfinished": the server's record is behind the page's, and
           the game reads the day again to finish it (see refreshDay in
           either game);
         - 400 "That day is not open" while the day is still fileable: a
           server from before LATE FILING, or a clock a moment out; the
           next open tries again, until fileable() says no more.
       Any other refusal (a bad request, a day with nothing to deal) will
       be refused again and is final.

       AND TWO 403s THAT LIFT (30 Sept 2026): a nickname the admins turned
       down (`nickRequired`, gone once a new one is chosen) and a ban with a
       cool-down (`banned.until`). Both refuse the finishing POST, and both
       were final, so a day finished before the refusal and filed after it
       was marked posted and never sent again, though the server would take
       it the moment the refusal lifted. A permanent ban is still final. The
       game's own gate (Account.mayPlay) keeps the window shut meanwhile, so
       the retry is simply the next open after it lifts. */
    function filed(status, body, day) {
        const b = body || {};
        const ok = Boolean(status === 200 && (b.recorded || b.reason === "already"));
        if (ok) return { ok, retry: false, final: true };
        // A practice run, answered and deliberately not filed (30 Sept
        // 2026): settled, and never worth sending again.
        if (status === 200 && b.practice) return { ok: false, retry: false, final: true, practice: true };
        const retry = status === 0 || status >= 500 || status === 429;
        /* Signed out mid-round, or the nickname cleared (4 Oct 2026, the
           quick scan): the day waits to be filed once they sign in again or
           choose one, as a rejected nickname's does — it is not lost. */
        const lifts = status === 403 && (Boolean(b.nickRequired) || Boolean(b.signInToPlay) || Boolean(b.nickToPlay) ||
            Boolean(b.banned && typeof b.banned === "object" && b.banned.until));
        // (A 200 `reason: "signed-out"` was the old signed-out answer,
        // never sent since 4 Oct; dropped 10 Oct 2026.)
        const later = retry ||
            status === 401 ||
            (lifts && fileable(day)) ||
            (status === 409 && b.reason === "unfinished") ||
            (status === 400 && /not open/i.test(String(b.error || "")) && fileable(day));
        return { ok, retry, final: !later };
    }

    /* Starts the clock for the day's speed bonus. The server keeps the time
       — the page never sends one and never shows one — so all this does is
       say "a signed-in player has just gone into today's first round", and
       the server writes down when it heard. Only the first call for a day
       ever counts there (see netlify/functions/_speed.js), so a reload or a
       second device changes nothing.

       Each game calls it on the way into its first round and only while no
       round has been played: a day already under way has its clock (or
       none) on file, and starting one half-way through would time only the
       rounds left.

       Signed out it sends nothing; there is nobody to time. Once per game
       and day per visit, unless the request fell over, in which case the
       next call tries again. `url` is for Guess the Maze, which keeps its
       own endpoint; every other game starts through this one. Silent and
       never throws, like submit.

       Kept while in flight, so a move made before the start has landed
       waits for it (see move) — the round marks that used to follow it are
       gone: a round's end is now the move that finished it, recorded with
       the pick. */
    const startSent = new Set();
    const startsInFlight = new Map();
    // The starts the server has said it has (a 200), which move() reads to
    // know whether round 0 is going out with a clock behind it.
    const startConfirmed = new Set();
    // Round 0 as each start's reply handed it out, per "game:day" (see
    // opening below).
    const openings = new Map();
    // Every round's pictures as a recorded start's reply handed them out
    // (Odd One Out), per "game:day".
    const wholeDays = new Map();
    function start(game, day, url) {
        const key = game + ":" + day;
        if (startSent.has(key) || !window.Account) return startsInFlight.get(key) || Promise.resolve();
        startSent.add(key);
        const job = (async () => {
            try { await Account.ready(); } catch (e) { startSent.delete(key); return; }
            if (!player()) { startSent.delete(key); return; }
            const { status, body } = await post(url || SCORES_URL, { game, day, action: "start" });
            /* Only a start the server says it RECORDED (30 Sept 2026), so
               round 0's move sends it again otherwise. */
            if (status === 200 && body && body.started) startConfirmed.add(key);
            if (status === 200 && body && body.next) openings.set(key, body.next);
            // Odd One Out's whole day, which only a recorded start hands out
            // (18 Nov 2026; see startedRounds below).
            if (status === 200 && body && body.started && Array.isArray(body.rounds)) wholeDays.set(key, body.rounds);
            /* A refusal (a closed day, say) will be refused again; only a
               server that could not answer is worth another go — and a
               session that lapsed after the page loaded (401, or 403 "sign
               in to play"), which signing in again in another tab lifts.
               That used to come back 200 { started: false } and was let go
               the same way (10 Oct 2026). */
            if (status === 0 || status >= 500 || status === 401 ||
                (status === 403 && body && (body.signInToPlay || body.nickToPlay))) startSent.delete(key);
        })().catch(() => { startSent.delete(key); });
        startsInFlight.set(key, job);
        job.then(() => { if (startsInFlight.get(key) === job) startsInFlight.delete(key); });
        return job;
    }

    /* ONE ROUND AT A TIME (30 Sept 2026). The deal reply no longer hands
       out every round's pictures before the day has started — that let a
       player study all five and then answer each at the one-second floor
       for nearly the whole speed bonus. A round's pictures now arrive in
       the reply that ends the round before it (`next` on a move's answer;
       on Guess the Maze, which stops on each answer, in the reply to
       begin() below), round 0's in the start's, and a deal reply carries only the rounds
       the server's record says this player has reached (null for the rest)
       — see ONE ROUND AT A TIME in netlify/functions/_deal.js. Each game
       keeps the rounds it has been handed with its saved day.

       opening() is round 0: from the start's reply (start above), or, if
       that one fell over, by sending the start once more here. Answers the
       round ({ round: 0, ... }) or null. (The second ask also answered a
       signed-out page the round, unrecorded, until 10 Oct 2026.) */
    /* WHY ROUND 0 WAS REFUSED (30 Nov 2026 scan, the owner's fix-all): the
       last start reply that handed out no round 0, per "game:day", for
       openingRefusal below. A null round 0 used to be all a game heard, so a
       lapsed sign-in, a closed day or a lock all read "couldn't be dealt
       just now, try again" instead of the game's own answer for each. */
    const openingRefusals = new Map();
    async function opening(game, day, url) {
        const key = game + ":" + day;
        openingRefusals.delete(key);
        if (!openings.has(key)) await start(game, day, url);
        if (openings.has(key)) return openings.get(key);
        const { status, body } = await post(url || SCORES_URL, { game, day, action: "start" });
        if (status === 200 && body && body.next) {
            openings.set(key, body.next);
            if (body.started) startConfirmed.add(key);
        }
        if (status === 200 && body && body.started && Array.isArray(body.rounds)) wholeDays.set(key, body.rounds);
        if (!openings.has(key)) openingRefusals.set(key, { status, body });
        return openings.get(key) || null;
    }
    /* The { status, body } of the start that left opening() with no round 0
       — the same shape as begin()'s answer, read the same way — or null. */
    function openingRefusal(game, day) {
        return openingRefusals.get(game + ":" + day) || null;
    }

    /* THE WHOLE DAY ONCE THE CLOCK IS RUNNING (18 Nov 2026, the bug scan).
       Odd One Out's deal carries no pictures before the day's start is on
       file — from 16 Nov it carried all twenty, so the day could be studied
       before the clock started — and the start's reply carries every round
       (`rounds`), which the game loads whole behind its bar before round 1
       (see THE WHOLE DAY'S PICTURES in js/oddoneout.js). Answers that list
       for a start opening() has had answered, or null (a server from
       before, which sends only `next`: the game then reads the deal). */
    function startedRounds(game, day) {
        return wholeDays.get(game + ":" + day) || null;
    }

    /* A room after the first, asked for as the player goes on to it (Guess
       the Maze; THE ANSWER SCREEN IS NOT ON THE CLOCK in
       netlify/functions/_speed.js): the server starts its clock and answers
       its picture and names as `next`. Safe to send twice, since only the
       first counts. Kept in flight, so a move waits for it as for the start.
       Answers { status, body }. */
    function begin(game, day, round, url) {
        const key = game + ":" + day + ":" + round;
        if (startsInFlight.has(key)) return startsInFlight.get(key);
        const job = post(url || SCORES_URL, { game, day, action: "begin", round });
        startsInFlight.set(key, job);
        job.then(() => { if (startsInFlight.get(key) === job) startsInFlight.delete(key); });
        return job;
    }

    /* A round handed out (`next`), put into the game's list of rounds if
       that slot is still empty. Answers whether it was. */
    function takeRound(rounds, next) {
        if (!Array.isArray(rounds) || !next || !Number.isInteger(next.round)) return false;
        if (next.round < 0 || next.round >= rounds.length || rounds[next.round]) return false;
        const copy = Object.assign({}, next);
        delete copy.round;
        rounds[next.round] = copy;
        return true;
    }

    /* Fills the empty slots of `into` from `from` (a saved copy of the same
       day's rounds), in place. */
    function mergeRounds(into, from) {
        if (!Array.isArray(into) || !Array.isArray(from)) return;
        for (let i = 0; i < into.length && i < from.length; i++) {
            if (!into[i] && from[i] && typeof from[i] === "object") into[i] = from[i];
        }
    }

    /* Forgets every start this page remembers for one game, on any day —
       for claimReset, after an admin reset has deleted the clock on the
       server. The keys are "game:day", so the prefix is the game and the
       colon (28 Sept 2026). */
    function forgetStarts(game) {
        const prefix = game + ":";
        for (const key of Array.from(openings.keys())) if (key.startsWith(prefix)) openings.delete(key);
        for (const key of Array.from(wholeDays.keys())) if (key.startsWith(prefix)) wholeDays.delete(key);
        for (const key of Array.from(startSent)) if (key.startsWith(prefix)) startSent.delete(key);
        for (const key of Array.from(startConfirmed)) if (key.startsWith(prefix)) startConfirmed.delete(key);
        for (const key of Array.from(startsInFlight.keys())) if (key.startsWith(prefix)) startsInFlight.delete(key);
    }

    /* A time taken, as a board writes it: "1:42", or "1:02:05" past the
       hour. Only ever drawn on a single day's board, small, beside the
       total it helped earn. Published so Guess the Maze writes it the
       same way. */
    function clock(ms) {
        if (!Number.isFinite(ms) || ms < 0) return "";
        const s = Math.floor(ms / 1000);
        const h = Math.floor(s / 3600);
        const m = Math.floor((s % 3600) / 60);
        const ss = String(s % 60).padStart(2, "0");
        return h ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
    }

    /* The score cell: the total, and on a single day's board the time
       beside it in smaller type. Only a day's rows carry `ms` (see
       daily-scores.js), so a week or a month shows the total alone. */
    function scoreCell(row) {
        const t = clock(row.ms);
        // A day's row with no time still keeps the time's room (`ms` is there
        // and null), so every total on the board ends on the same line.
        return `<span class="guess-board-score">${escapeHtml(row.points)}${t || row.ms === null
            ? ` <span class="guess-board-time"${t ? ` title="Time taken"` : ""}>${t}</span>` : ""}</span>`;
    }

    /* How many rounds a row got right, beside its name, and the line saying
       what the order is: a 172 under a 118 reads as a mistake otherwise (see
       RIGHT ANSWERS FIRST in netlify/functions/guess-scores.js). The cell
       holds the grid or pill the row already had, so it stays one column. */
    function rightCell(row, also) {
        const right = Number.isFinite(row.solved)
            ? `<span class="guess-board-games" title="Rounds right">${row.solved} <span>right</span></span>` : "";
        return `<span class="guess-board-extras">${also || ""}${right}</span>`;
    }
    const orderLine = range => `Most rounds right first, then points${range === "day" ? ", then the faster time" : ""}.`;

    /* Guess the Maze's version of both (16 Nov 2026, the owner's call): the
       rooms found AND the wrong names it took, "5 found · 2 misses", so a
       day with misses can no longer read as a perfect one — "5 right" meant
       named within three guesses. `misses` comes with every row of its
       boards (MISSES in netlify/functions/guess-scores.js); a row without
       it (an answer cached from before) shows the rooms found alone. And
       the order line says what the board now ranks by: rooms found, then
       the 10/6/3 room points, then the total with the speed bonus. Drawn by
       the game's own board and by the Leaderboards window alike. */
    const missWord = n => (n === 0 ? "no misses" : n === 1 ? "1 miss" : `${n} misses`);
    function foundCell(row, also) {
        if (!Number.isFinite(row.solved)) return `<span class="guess-board-extras">${also || ""}</span>`;
        const m = Number.isFinite(row.misses) ? row.misses : null;
        const words = `${row.solved} found${m === null ? "" : ", " + missWord(m)}`;
        const misses = m === null ? ""
            : ` <span aria-hidden="true">·</span> <b class="${m ? "is-missed" : "is-clean"}">${m === 0 ? "no" : m}</b> <span>${m === 1 ? "miss" : "misses"}</span>`;
        return `<span class="guess-board-extras has-found">${also || ""}<span class="guess-board-games guess-board-found" title="${escapeHtml(words)}: rooms found, and wrong names on the way">${row.solved} <span>found</span>${misses}</span></span>`;
    }
    /* A Guess the Maze day as five cells beside the name, in the share
       grid's own colours (green first view, yellow second, orange third,
       red not found; .guess-board-cell.g1-g3 in css/style.css) — they were
       three dark olives nobody could tell apart — each with its own title,
       and kept at phone widths (.is-rooms). Says how each room went and
       nothing about what was in it, as the share grid does. */
    function roomsGrid(grid) {
        if (!Array.isArray(grid) || !grid.length) return "";
        const how = n => (n >= 1 && n <= 3 ? `found on view ${n}` : "not found");
        const cells = grid.map((n, i) => {
            const cls = n >= 1 && n <= 3 ? `is-won g${n}` : "is-lost";
            return `<span class="guess-board-cell ${cls}" title="Room ${i + 1}: ${how(n)}"></span>`;
        }).join("");
        const said = grid.map((n, i) => `room ${i + 1} ${how(n)}`).join(", ");
        return `<span class="guess-board-grid is-rooms" role="img" aria-label="${escapeHtml(said)}">${cells}</span>`;
    }
    const foundOrderLine = range => `Most rooms found first, then room points (10, 6 or 3 a room), then the total with speed${range === "day" ? ", then the faster time" : ""}.`;

    /* What a span of a game's board covers, in the Leaderboards window's words
       (spanLine in js/leaderboards.js), so a board reads the same on the
       results card and in the window: "Wednesday 4 November.", "Since Monday
       2 November.", "Every day since the game began." */
    function spanLine(range, data) {
        const on = iso => new Date(iso + "T00:00:00Z")
            .toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
        if (range === "week" && data.weekFrom) return `Since ${on(data.weekFrom)}.`;
        if (range === "month" && data.monthFrom) return `Since ${on(data.monthFrom)}.`;
        if (range === "day" && data.date) return `${on(data.date)}.`;
        return "Every day since the game began.";
    }

    /* Real players with a finished day since Monday (25 Nov 2026, the
       owner's), when the server says there are enough to be worth saying
       (playersThisWeek in netlify/functions/daily-scores.js). */
    const weekLine = data => (data && Number.isInteger(data.playersWeek) ? ` ${data.playersWeek} people have played this week.` : "");

    const RANGES = [
        { key: "day", label: "Today", empty: "Nobody has finished today yet." },
        { key: "week", label: "This week", empty: "No scores this week yet." },
        { key: "month", label: "This month", empty: "No scores this month yet." },
        { key: "allTime", label: "All time", empty: "No scores recorded yet." }
    ];

    /* Someone else's day, as five squares. Safe beside a name because it
       says how each round went and nothing about what was in it. */
    function miniGrid(grid) {
        if (!Array.isArray(grid) || !grid.length) return "";
        const cells = grid.map(n => `<span class="guess-board-cell ${n ? "is-won g1" : "is-lost"}"></span>`).join("");
        const solved = grid.filter(Boolean).length;
        return `<span class="guess-board-grid" role="img" aria-label="${solved} of ${grid.length} right">${cells}</span>`;
    }

    /* How many of the day's games a row's points came from.

       Only ever drawn on the combined board, where it is the thing that
       stops the ranking being misread: without it, a player on 60 and a
       player on 180 look like one is three times better, when in fact one
       played a single game well and the other played both.

       Out of DAILY_GAME_COUNT, not a written-in 3: it said "/3" long after
       a third game was dropped and only two daily games were left (Guess
       the Maze and Odd One Out, the two the combined board adds up). This
       file keeps no list of the games to count, so the number is here,
       beside the one place it is drawn; js/leaderboards.js draws the same
       pill with its own "/2". */
    const DAILY_GAME_COUNT = 2;
    function gamesPill(n) {
        if (!n) return "";
        return `<span class="guess-board-games" title="${n} of ${DAILY_GAME_COUNT} games played">${n}<span aria-hidden="true">/${DAILY_GAME_COUNT}</span></span>`;
    }

    /* The number beside each row, with ties sharing one: 1, 1, 3.

       Numbered by position, two players on the same points were first and
       second, and which was which came down to the order the database
       handed them back in — a ranking nobody earned. Standard competition
       ranking instead: level players share a place, and the next place
       along skips by however many shared the last. The list is already
       sorted, so a row only has to look at the one above it.

       LEVEL MEANS LEVEL ON WHAT THE BOARD RANKS BY. The daily boards put
       rounds right first and points second (see board() in
       netlify/functions/guess-scores.js), so two rows only tie when both
       their `solved` and their points match — a 4-right day on more points
       sits below a 5-right day, and must not share its place. A board
       whose rows carry no `solved` (Fallin' Furni's) ties on points alone,
       as it always did.

       AND ON THE TIME, where a row has one (4 Nov 2026, the bug scan): a
       day's board is ordered by the faster time among players level on
       points, so numbering them joint first read as if the order meant
       nothing. Compared in whole seconds, as the board writes it, so two
       rows showing the same time share a place. Rows with no time (a span's)
       are level as before.

       AND ON THE ROOM POINTS for Guess the Maze (`byBase`, 16 Nov 2026): its
       boards rank the 10/6/3 before the total (THEN THE ROOM POINTS in
       netlify/functions/guess-scores.js), so two of its rows on the same
       total but different room points are not level either.

       Published so Guess the Maze numbers its own board the same way. */
    function ranks(list, byBase) {
        const out = [];
        const secs = r => (Number.isFinite(r.ms) ? Math.floor(r.ms / 1000) : null);
        const level = (a, b) => a.points === b.points && (a.solved == null ? null : a.solved) === (b.solved == null ? null : b.solved) && secs(a) === secs(b)
            && (!byBase || (a.base == null ? null : a.base) === (b.base == null ? null : b.base));
        (list || []).forEach((row, i) => {
            out.push(i > 0 && level(row, list[i - 1]) ? out[i - 1] : i + 1);
        });
        return out;
    }

    /* Whether a board row is the signed-in player's own (29 Sept 2026).

       The boards no longer send the Discord id: a row's `id` is a public
       one (publicIdOf in netlify/functions/_publicid.js), and `me` hands the
       player their own as Account.current.publicId. The raw id is still
       tried second, for a board answer from before the deploy that the edge
       or the browser is still holding — a Discord id and a public id can
       never be mistaken for each other (digits only, and 17 to 20 of them,
       against 16 characters of base64url), so the fallback cannot match
       somebody else's row. `who` is Account.current, or null. Published as
       Daily.isMine for the other boards. */
    function isMine(row, who) {
        if (!row || !row.id || !who) return false;
        return (Boolean(who.publicId) && row.id === who.publicId) || row.id === who.id;
    }

    function rows(list, who, empty) {
        if (!list || !list.length) return `<li class="guess-board-empty">${escapeHtml(empty)}</li>`;
        const place = ranks(list);
        return list.map((row, i) => `
            <li class="guess-board-row${isMine(row, who) ? " is-me" : ""}">
                <span class="guess-board-rank" aria-hidden="true">${place[i]}</span>
                ${row.avatar
                    ? `<img class="guess-board-face" src="${escapeHtml(row.avatar)}" alt="" aria-hidden="true" loading="lazy">`
                    : `<span class="guess-board-face is-blank" aria-hidden="true"></span>`}
                <span class="guess-board-name">${escapeHtml(row.name || "Someone")}</span>
                ${rightCell(row, row.games ? gamesPill(row.games) : miniGrid(row.grid))}
                ${scoreCell(row)}
            </li>`).join("");
    }

    /* Past the fifteen-second edge cache, for the one fetch that needs it.

       The boards sit behind BOARD_CDN_CACHE, which is right for everybody
       idly opening the results — and wrong for the player who has just
       submitted, because the copy the edge is holding was made before their
       row existed, so the board they are shown is the one board on the site
       guaranteed not to have them on it. `mine` is the way past (1 Oct
       2026): the endpoint reads the board now for a signed-in player whose
       day was filed a moment ago, and sends anybody else to the cached copy
       — see BOARD_VARY in netlify/functions/daily-scores.js. It was a
       throwaway `fresh=<time>`, a new cache key that anybody could add to
       skip the cache on every request; the edge ignores that now. Only
       ever passed straight after a submit. */
    function boardUrl(base, fresh) {
        return fresh ? `${base}&mine=1` : base;
    }

    /* WHAT NEXT, under the board on a finished day (25 Nov 2026, the
       owner's): the other daily game if it has not been played today, else
       the week's scores across both. "Played" is this browser's word first
       (the status the side menu reads), then the server's, since the other
       game may have been finished on another device; asked once a day a
       game, and an answer that cannot be had leaves the offer to play, which
       opens that game's own results if it was done after all.

       Answers an element to put under the board. `close` shuts the game
       it is in, so the other opens in its place; the Leaderboards window
       opens over it, and closing that comes back to the card. */
    const OTHER = {
        odd: { game: "guess", label: "Play Guess the Maze", status: "GuessStatus", open: "openGuessGame", url: "/.netlify/functions/guess-scores" },
        guess: { game: "odd", label: "Play Odd One Out", status: "OddOneOutStatus", open: "openOddOneOut", url: "" }
    };
    const playedAsked = new Map();   // "who:game:day" -> promise of true/false
    function playedToday(o) {
        try {
            const s = typeof window[o.status] === "function" ? window[o.status]() : null;
            if (s && s.finished) return Promise.resolve(true);
        } catch (e) { /* the server is asked instead */ }
        if (!player()) return Promise.resolve(false);
        const key = whoKey() + ":" + o.game + ":" + today();
        if (!playedAsked.has(key)) {
            playedAsked.set(key, deal(o.game, undefined, o.url || undefined).then(d => {
                // Only a yes is worth keeping: a no is true until they play.
                if (!d || !d.filed) playedAsked.delete(key);
                return Boolean(d && d.filed);
            }));
        }
        return playedAsked.get(key);
    }
    function nextUp(game, close) {
        const o = OTHER[game];
        const el = document.createElement("div");
        el.className = "daily-next";
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "guess-btn";
        btn.hidden = true;
        el.appendChild(btn);
        let done = false;
        btn.addEventListener("click", () => {
            if (done) { if (window.Leaderboards) window.Leaderboards.open("all", "week"); return; }
            if (typeof close === "function") close();
            if (typeof window[o.open] === "function") window[o.open]();
        });
        const refresh = () => playedToday(o).catch(() => false).then(played => {
            done = played;
            btn.textContent = done ? "This Week's Leaderboard" : o.label;
            btn.hidden = false;
        });
        refresh();
        return { el, refresh };
    }

    /* Draws the board into a host element and keeps it there: one fetch
       brings all four spans, so the tabs are a redraw rather than a round
       trip. Never throws — a board that will not load is a disappointment,
       not a failure of the game, and the day's own result is already on
       screen either way. */
    function boards(host, game, opts) {
        if (!host) return;
        const o = opts || {};
        let data = null;
        let range = "day";

        /* This game's board only. The board of every game added together
           sat beside it and made the card two boards wide; it lives in the
           Leaderboards window now (js/leaderboards.js, "All dailies"). */
        host.innerHTML = `<div class="guess-boards-own"></div>`;
        const panel = host.querySelector(".guess-boards-own");
        if (typeof o.close === "function") host.appendChild(nextUp(game, o.close).el);
        /* The day the board is FOR is the day that was played, which the
           game passes in — not today(), which a round finished a minute past
           midnight has already moved on from. */
        const forDay = o.day || today();

        // The whole account, not its id: rows() matches on the public id
        // first (see isMine).
        const me = player;

        function draw() {
            if (!data) {
                panel.innerHTML = `<p class="guess-board-note">Fetching the scores…</p>`;
                return;
            }
            if (data === "failed") {
                panel.innerHTML = `<p class="guess-board-note">The scoreboard couldn't be reached just now.</p>`;
                return;
            }
            /* Signed in with no nickname, the line that says which name the
               score went up under, and a way to choose another (28 Sept
               2026). Account.nickHintHtml draws it, answers its button and
               takes it away again once a nickname is set. Not for a day
               the game says was played unlisted (opts.listed === false),
               which went up under no name at all. */
            /* Nothing at all for a practice run (30 Sept 2026): it goes on
               no board, so the nickname line has nothing to offer it. The
               signed-out "Your N points are saved on this device. Sign in
               with Discord to be listed" went with signed-out play (10 Oct
               2026): nobody signed out finishes a day now. */
            // A Guest Rat is told who they are and what their streak is
            // kept in instead (25 Nov 2026; Account.guestNoteHtml).
            const invite = o.practice || !me() ? "" : !Account.current
                ? (Account.guestNoteHtml ? Account.guestNoteHtml() : "")
                : (o.listed !== false && Account.nickHintHtml ? Account.nickHintHtml() : "");
            const spec = RANGES.find(r => r.key === range) || RANGES[0];
            const focused = panel.contains(document.activeElement) ? document.activeElement : null;
            const hadRange = focused && focused.dataset ? focused.dataset.range : null;
            const tabs = RANGES.map(r => `
                <button type="button" class="guess-board-range${r.key === range ? " is-on" : ""}"
                        data-range="${r.key}" aria-pressed="${r.key === range}">${escapeHtml(r.label)}</button>`).join("");

            panel.innerHTML = `
                ${invite}
                <div class="guess-board">
                    <div class="guess-board-ranges" role="group" aria-label="Which span the board covers">${tabs}</div>
                    <p class="guess-board-span">${escapeHtml(spanLine(range, data))} ${orderLine(range)}${weekLine(data)}</p>
                    <ol class="guess-board-list">${rows(data[range], me(), spec.empty)}</ol>
                </div>`;

            /* The panel is rewritten on every switch, which took the pressed
               tab — and the keyboard's place with it — away, so focus fell
               to <body> and a keyboard player was sent back to the top of
               the page after every span they picked (30 Sept 2026). The
               same tab in the new markup gets it back. */
            const back = hadRange && panel.querySelector(`.guess-board-range[data-range="${hadRange}"]`);
            if (back) back.focus({ preventScroll: true });
            panel.querySelectorAll(".guess-board-range").forEach(btn => {
                btn.addEventListener("click", () => { range = btn.dataset.range; draw(); });
            });
        }

        draw();
        // Through request(), so a stalled read ends in "could not be
        // reached" after ten seconds rather than "Fetching…" for good.
        request(boardUrl(`${SCORES_URL}?game=${encodeURIComponent(game)}&day=${encodeURIComponent(forDay)}`, o.fresh), {
            headers: { Accept: "application/json" }
        }).then(({ status, body }) => {
            data = status === 200 && body ? body : "failed";
            draw();
        });
    }

    /* Counted for the site's own usage numbers (js/track.js; 30 Sept 2026):
       a daily game opened, finished, or its result copied. `what` is
       "open", "finish" or "share", sent as the event "daily-<what>" with
       the game ("odd", "guess") as its label — nothing about the player,
       their day or their score. The names are on the endpoint's list
       (EVENT_NAMES in netlify/functions/track.js), which drops any other.
       Nothing happens when Track is not there: opted out (Do Not Track,
       Global Privacy Control) or not loaded. Never throws. */
    function track(what, game) {
        try {
            if (window.Track && typeof Track.event === "function") Track.event("daily-" + what, game);
        } catch (e) { /* usage numbers never get in the way of a game */ }
    }

    /* THE LOADING BAR (4 Oct 2026, the owner's: a game that took a few
       seconds to deal, with nothing on screen, "feels like it's broken").
       A solid block sliding along a track, centred in the deck — the same
       .daily-loading slot js/daily-loader.js has always used for the file
       downloading — while the game file arrives and while the day is
       dealt. `waiting(deck, true)` puts it up and hides the sheets under
       it (so a splash whose Play cannot work yet is never pressed);
       `waiting(deck, false)` takes it down. */
    function loadingHtml(label) {
        return `<div class="daily-loading daily-wait" role="status">` +
            `<span class="visually-hidden">${label || "Loading"}</span>` +
            `<span class="daily-bar" aria-hidden="true"><span></span></span></div>`;
    }
    function waiting(deck, on, label) {
        if (!deck) return;
        deck.classList.toggle("is-waiting", !!on);
        const had = deck.querySelector(":scope > .daily-wait");
        if (!on) { if (had) had.remove(); return; }
        if (!had) deck.insertAdjacentHTML("beforeend", loadingHtml(label));
    }
    /* A BAR THAT FILLS (5 Nov 2026, the owner's; Guess the Maze): --fill on
       the element, 0 to 1, which CSS turns into the bar's width. `value` is
       what is known so far, and never goes back. `creepTo`, for a wait that
       can't be measured (a file downloading, the server dealing), keeps it
       edging towards that mark more and more slowly, so it never stands still
       and never claims to have finished. null clears it. */
    const fills = new WeakMap();
    function fill(el, value, creepTo) {
        if (!el) return;
        let f = fills.get(el);
        if (f) { clearInterval(f.timer); f.timer = 0; }
        if (value === null) {
            fills.delete(el);
            el.style.removeProperty("--fill");
            return;
        }
        if (!f) { f = { v: 0, timer: 0 }; fills.set(el, f); }
        f.v = Math.max(f.v, Math.min(1, value));
        const paint = () => el.style.setProperty("--fill", f.v.toFixed(3));
        paint();
        if (creepTo == null || creepTo <= f.v) return;
        f.timer = setInterval(() => {
            f.v += (creepTo - f.v) * 0.05;
            paint();
            if (!el.isConnected || creepTo - f.v < 0.002) { clearInterval(f.timer); f.timer = 0; }
        }, 100);
    }
    // The bar waiting() put up, filling rather than sliding from now on.
    function progress(deck, value, creepTo) {
        const bar = deck && deck.querySelector(":scope > .daily-wait .daily-bar");
        if (!bar) return;
        bar.classList.add("is-progress");
        fill(bar, value, creepTo);
    }
    // Takes a filling bar down full, rather than from wherever it had reached.
    function finishWaiting(deck) {
        const bar = deck && deck.querySelector(":scope > .daily-wait .daily-bar.is-progress");
        if (!bar) { waiting(deck, false); return Promise.resolve(); }
        fill(bar, 1);
        return new Promise(resolve => setTimeout(() => { waiting(deck, false); resolve(); }, 170));
    }

    /* A board's Habbo head that cannot be drawn (Habbo's imaging down; see
       habbo-outline.js) becomes the blank disc rather than a broken picture.
       Images do not bubble their errors, so on the capture phase, once for
       every board on the page (the games' and js/leaderboards.js's). */
    document.addEventListener("error", e => {
        const img = e.target;
        if (!img || img.tagName !== "IMG" || !img.classList.contains("guess-board-face")) return;
        const blank = document.createElement("span");
        blank.className = "guess-board-face is-blank";
        blank.setAttribute("aria-hidden", "true");
        img.replaceWith(blank);
    }, true);

    /* isHallway lived here too, for the games to keep hallways out of the
       day they dealt. The server deals now, and its copy (isHallway in
       netlify/functions/_daily.js) is the one that decides; js/home.js keeps
       the archive's own reading of the tag, as it always did. */

    /* THE STREAK STRIP (2 Nov 2026, the owner's pick of three mock-ups),
       on both games' results cards between the grid and the figures: a
       pixel flame, the streak and the best run, and the last five weeks,
       Monday to Sunday, of that game's own UTC days. A brighter square is
       more rooms found (or imposters spotted), a dot is a perfect day,
       black is a day missed, dotted is a day still to come, and days before
       the site opened are left blank. Its colours are css/streak.css's,
       all palette variables, so every palette and dark mode recolour it.

       The days come from the account (`recent` in statsFor, in
       netlify/functions/player-data.js), or from the device's own count
       when the account's figures cannot be read: that list starts on the
       first day the device noted (`recentFrom`), and the days before it are
       blank rather than claimed missed.

       The strip is one long-lived element per game, put into the card's
       slot each time the card is written, so a card redrawn while the stamp
       is playing (the filed day's recount arriving) does not cut it short.
       `arm(day)` is the day just finished: the strip shows it still dashed,
       and the streak one short, until `play()` once the results sheet is on
       screen stamps the square down and counts the streak up by one. With
       reduced motion it simply shows the final state. */
    const LAUNCH_DAY = "2026-10-03";
    const STRIP_WEEKS = 5;
    const RECENT_KEEP = STRIP_WEEKS * 7;
    // The results sheet's slide (.guess-sheet, 0.44s) and a beat after it.
    const STAMP_AFTER_MS = 480;
    const STAMP_COUNT_MS = 380;
    const STAMP_DONE_MS = 1300;
    const FLAME = ["...K...", "..KYK..", "..KYYK.", ".KYOYK.", ".KYOOYK", "KYOOROK", "KYORROK", "KOORROK", ".KORRK.", "..KKK.."];
    const FLAME_INK = { K: "#000", Y: "#f3cf6b", O: "#e08a2e", R: "#b5412a" };
    let flameSvg = "";
    function flame() {
        if (flameSvg) return flameSvg;
        let rects = "";
        FLAME.forEach((row, y) => [...row].forEach((c, x) => {
            if (FLAME_INK[c]) rects += `<rect x="${x}" y="${y}" width="1" height="1" fill="${FLAME_INK[c]}"/>`;
        }));
        flameSvg = `<svg class="daily-streak-flame" width="14" height="20" viewBox="0 0 7 10" shape-rendering="crispEdges" aria-hidden="true" focusable="false">${rects}</svg>`;
        return flameSvg;
    }

    function shiftDay(iso, n) {
        const d = new Date(iso + "T00:00:00Z");
        d.setUTCDate(d.getUTCDate() + n);
        return d.toISOString().slice(0, 10);
    }
    const dayLabel = (iso, opts) => new Date(iso + "T00:00:00Z").toLocaleDateString("en-GB", Object.assign({ timeZone: "UTC" }, opts));

    /* A finished day noted in a record's `recent`, as the server lists it:
       for the page's own count, before (or instead of) the server's. */
    function noteRecent(s, day, solved, rounds) {
        if (!s || !day) return;
        const had = Array.isArray(s.recent);
        if (!had) s.recentFrom = day;
        const list = (had ? s.recent : []).filter(r => r && r.day !== day);
        list.push({ day, solved: Number(solved) || 0, rounds: Number(rounds) || 5 });
        list.sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0));
        s.recent = list.slice(-RECENT_KEEP);
    }

    // 0 for a day played with nothing found, then 1 to 5 by the share found.
    const levelOf = r => (r.solved > 0 ? Math.max(1, Math.min(5, Math.ceil((r.solved / (r.rounds || 5)) * 5))) : 0);

    function streakStrip(game) {
        const verb = game === "odd" ? "spotted" : "found";
        const el = document.createElement("div");
        el.className = "daily-streak daily-streak--" + game;
        let latest = null;
        let armed = null;
        let busy = false;

        function draw(stats, day) {
            latest = { stats: stats || {}, day: day || today() };
            if (!busy) paint();
        }

        /* Alive only if the last day played is today or yesterday (UTC),
           the server's rule (statsFor) and the splash's (liveStreak).
           With a guard (scan 18 Nov evening): the day just finished
           (`armed`, or one the list has) is a day played, so a recount
           that arrives without it cannot read 0 under it. The streak is
           then at least 1, never more than the figures say beyond that. */
        function liveOf(s, t) {
            let n = s.lastDay === t || s.lastDay === dayBefore(t) ? Number(s.streak) || 0 : 0;
            const f = latest && latest.day;
            const justDone = f && (f === t || f === dayBefore(t)) &&
                (armed === f || (Array.isArray(s.recent) && s.recent.some(r => r && r.day === f)));
            if (justDone && n < 1) n = 1;
            return n;
        }

        function paint() {
            if (!latest) return;
            const s = latest.stats;
            const focus = latest.day;
            const t = today();
            if (armed && armed !== focus) armed = null;
            const list = Array.isArray(s.recent) ? s.recent : null;
            const played = new Map((list || []).filter(r => r && r.day).map(r => [r.day, r]));
            const live = liveOf(s, t);
            const pending = armed === focus && played.has(focus);
            const shown = pending ? Math.max(0, live - 1) : live;
            const best = Math.max(Number(s.best) || 0, live);

            let html = `<div class="daily-streak-top">${flame()}<strong class="daily-streak-n">${shown}</strong>` +
                `<span class="daily-streak-lab">day streak</span>` +
                `<span class="daily-streak-best">Best <b>${best}</b></span></div>`;

            if (list) {
                /* Blank before the player's first day, not missed: a new
                   player's first card was 30 black squares. The list only
                   goes back as far as the strip, so a player with more days
                   on record than it holds (`days`) was here before it, and
                   the days since launch are theirs to have missed. */
                const days = list.filter(r => r && r.day).map(r => r.day).sort();
                const first = Number(s.days) > days.length ? LAUNCH_DAY : (days[0] || t);
                const from = [LAUNCH_DAY, s.recentFrom || LAUNCH_DAY, first].sort().pop();
                const monday = shiftDay(t, -((new Date(t + "T00:00:00Z").getUTCDay() + 6) % 7) - 7 * (STRIP_WEEKS - 1));
                let cells = `<span class="daily-streak-utc" title="Days run midnight to midnight UTC">UTC</span>` +
                    "MTWTFSS".split("").map(c => `<span class="daily-streak-dow">${c}</span>`).join("");
                let on = 0, missed = 0, weeks = 0;
                for (let w = 0; w < STRIP_WEEKS; w++) {
                    const mon = shiftDay(monday, w * 7);
                    /* A week wholly before the first day that counts is
                       left out rather than drawn as a dated row of nothing
                       (scan 18 Nov evening): a new player's card was four
                       empty weeks and looked broken. The week of today is
                       never before it, so there is always one row. */
                    if (shiftDay(mon, 6) < from) continue;
                    weeks++;
                    cells += `<span class="daily-streak-wk">${dayLabel(mon, { day: "numeric", month: "short" })}</span>`;
                    for (let i = 0; i < 7; i++) {
                        const d = shiftDay(mon, i);
                        const r = played.get(d);
                        const name = dayLabel(d, { weekday: "short", day: "numeric", month: "short" });
                        let cls, title, stamp = "";
                        if (d < from) { cls = "is-pre"; title = ""; }
                        else if (d > t) { cls = "is-future"; title = name + ": still to come"; }
                        else if (r) {
                            on++;
                            cls = `is-on l${levelOf(r)}${r.solved >= (r.rounds || 5) ? " is-perfect" : ""}${d === focus ? " is-focus" : ""}`;
                            title = `${name}: ${r.solved} of ${r.rounds || 5} ${verb}`;
                            if (pending && d === focus) { stamp = ` data-final="daily-streak-c ${cls}"`; cls = "is-open"; }
                        } else if (d === t) { cls = "is-open"; title = name + ": still to come"; }
                        else { missed++; cls = "is-miss"; title = name + ": missed"; }
                        cells += `<span class="daily-streak-c ${cls}"${title ? ` title="${title}"` : ""}${stamp}></span>`;
                    }
                }
                html += `<div class="daily-streak-cal" role="img" aria-label="The last ${weeks === 1 ? "week" : ["", "", "two", "three", "four", "five"][weeks] + " weeks"} in UTC days: ${on} played, ${missed} missed">${cells}</div>` +
                    `<p class="daily-streak-key" aria-hidden="true"><span><i class="l2"></i>fewer</span>` +
                    `<span><i class="l5"></i>all five ${verb}</span><span><i class="is-miss"></i>missed</span></p>`;
            }
            el.innerHTML = html;
        }

        function arm(day) {
            armed = day || null;
        }

        /* Called once the results sheet is coming on screen: waits for its
           slide, then stamps. Does nothing unless a day is armed and drawn
           played; an armed day whose card is not on screen yet waits for
           the next call. */
        function play() {
            setTimeout(stamp, STAMP_AFTER_MS);
        }
        function stamp() {
            if (busy || !latest || !armed || armed !== latest.day) return;
            const cell = el.querySelector("[data-final]");
            if (!cell || !el.isConnected || !el.getClientRects().length) return;
            armed = null;
            if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
                paint();
                return;
            }
            busy = true;
            cell.className = cell.getAttribute("data-final") + " is-stamping";
            cell.removeAttribute("data-final");
            setTimeout(() => {
                const live = liveOf(latest.stats, today());
                const n = el.querySelector(".daily-streak-n");
                if (!n) return;
                n.textContent = String(live);
                n.classList.add("is-bump");
                n.insertAdjacentHTML("afterend", `<span class="daily-streak-plus" aria-hidden="true">+1</span>`);
            }, STAMP_COUNT_MS);
            setTimeout(() => { busy = false; paint(); }, STAMP_DONE_MS);
        }

        return { el, draw, arm, play };
    }

    return {
        today, now, setServerNow, seededRandom, dayBefore, request,
        claimReset, deal, move, afterPractice, submit, filed, fileable, start, opening, openingRefusal, startedRounds, begin, takeRound, mergeRounds,
        forgetStarts, track, loadingHtml, waiting, fill, progress, finishWaiting,
        clock, scoreCell, rightCell, orderLine, spanLine, weekLine, player, nextUp, boards, ranks, isMine,
        foundCell, foundOrderLine, roomsGrid, rememberFiled, filedTotal,
        SPEED_BONUS_MAX, bonusLine, practiceLine, bonusRule,
        shareDate, dayTotal, shareScore, shareText, shareFallback,
        streakStrip, noteRecent
    };
})();
