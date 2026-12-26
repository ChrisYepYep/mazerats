/* The Warren's Daily, Discord posts (25 Dec 2026, the owner's): each day's finished daily games, whether each
   has been posted to the Discord, and a button to post it by hand. They post themselves; this is for when
   something was offline. The list and the posting are netlify/functions/daily-posts.js.

   Read the first time the tab is shown and on Refresh or a change of day; admin.js calls reset() when the
   account changes. */
(function () {
    "use strict";

    const URL_ = "/.netlify/functions/daily-posts";
    const TAB_KEY = "mazerats_admin_daily_tab";
    const GAMES = { guess: "Guess the Maze", odd: "Odd One Out" };
    const $ = id => document.getElementById(id);

    const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    const token = () => (typeof window.AdminToken === "function" && window.AdminToken()) || "";
    const ask = html => (typeof window.AdminConfirm === "function" ? window.AdminConfirm(html) : Promise.resolve(false));
    const tell = text => (typeof window.AdminAlert === "function" ? window.AdminAlert(esc(text)) : Promise.resolve());
    const named = (day, o) => new Date(day + "T12:00:00Z").toLocaleDateString("en-GB", { timeZone: "UTC", ...o });
    const time = iso => { const d = new Date(iso); return isNaN(d) ? "" : d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "UTC" }); };
    const plural = (n, one) => `${n} ${one}${n === 1 ? "" : "s"}`;

    let data = null, day = "", failed = "", posting = "", seq = 0;

    // As the Discord post and Copy result draw them.
    const squares = r => (r.grid || []).map(n => (!(n > 0) ? "🟥" : r.game === "odd" || n === 1 ? "🟩" : n === 2 ? "🟨" : "🟧")).join("");

    function dayWord(d) {
        const i = data.days.indexOf(d);
        return (i === 0 ? "Today, " : i === 1 ? "Yesterday, " : "") + named(d, { weekday: "long", day: "numeric", month: "short" });
    }

    // Every post the day has: { id, title, line, squares, post, can, wait, body, what }.
    function items() {
        const d = data.day, week = named(d, { weekday: "long" });
        const list = [];
        if (d === data.today) list.push({ id: "open", title: "Today's rounds are ready", line: "The new day's post", post: data.open.post, can: data.open.can, body: { kind: "open", day: d }, what: "the new day's post" });
        list.push({
            id: "final", title: `${week}'s top scores`, line: "The day's leaderboard", post: data.final.post, can: data.final.can,
            wait: d === data.today ? "Goes just after midnight UTC" : data.rows.length ? "Goes once the day has closed" : "Nobody to list", body: { kind: "final", day: d }, what: `${week}'s top scores`
        });
        data.rows.forEach(r => list.push({
            id: `${r.game}:${r.key}`, title: r.name, squares: squares(r), post: r.post, can: true,
            line: [GAMES[r.game], r.game === "guess" ? `${r.solved}/${r.of} rooms` : `${r.solved}/${r.of} spotted`, `${r.points} pts`, `finished ${time(r.at)}`].join(" · "),
            body: { kind: "done", game: r.game, day: d, key: r.key }, what: `${r.name}'s ${GAMES[r.game]}`
        }));
        return list;
    }

    function status(it) {
        if (!it.post) return it.can ? ["is-not", "Not posted"] : ["", it.wait || ""];
        const when = `${String(it.post.at).slice(0, 10) === data.day ? "" : named(String(it.post.at).slice(0, 10), { day: "numeric", month: "short" }) + ", "}${time(it.post.at)}`;
        if (it.post.how === "sending") return ["is-maybe", "Being posted now"];
        if (it.post.how === "unknown") return ["is-maybe", `May have posted ${when}: check the channel`];
        return ["is-sent", `Posted ${when}${it.post.by ? ` by ${it.post.by}` : ""}`];
    }

    function rowHtml(it) {
        const [cls, said] = status(it), going = posting === it.id;
        const label = going ? "Posting…" : it.post ? "Post again" : "Post";
        return `<div class="chrome-list-row admin-row dp-row">
            <div class="row-info">
                <h3>${esc(it.title)}</h3>
                <p class="row-creator">${esc(it.line)}${it.squares ? ` <span class="dp-squares" aria-hidden="true">${it.squares}</span>` : ""}</p>
                <p class="dp-status ${cls}">${esc(said)}</p>
            </div>
            ${it.can
                ? `<div class="admin-row-actions"><button type="button" class="btn admin-edit-btn" data-dp="${esc(it.id)}" aria-label="${esc(`${label}: ${it.what}`)}"${posting || !data.ready ? " disabled" : ""}>${label}</button></div>` : ""}
        </div>`;
    }

    function paint() {
        const list = $("dp-list"), note = $("dp-note"), pick = $("dp-day");
        if (!list) return;
        if (!data) {
            list.innerHTML = `<p class="admin-empty">${esc(failed || "Loading…")}</p>`;
            note.hidden = true;
            return;
        }
        pick.innerHTML = data.days.map(d => `<option value="${d}"${d === (day || data.day) ? " selected" : ""}>${esc(dayWord(d))}</option>`).join("");
        const why = failed || (data.ready ? "" : data.local
            ? "This is the local copy, which never posts. Use the Warren on the live site."
            : "No Discord channel is connected. DISCORD_DAILY_WEBHOOK has to be on Netlify, and the site deployed since it was added.");
        note.textContent = why;
        note.hidden = !why;
        const all = items(), left = data.rows.filter(r => !r.post).length;
        const count = data.rows.length
            ? `${plural(data.rows.length, "finished game")}, ${left ? `${left} not posted` : "all posted"}`
            : "No finished games by players with a nickname";
        list.innerHTML = all.filter(i => i.body.kind !== "done").map(rowHtml).join("")
            + `<p class="admin-hint dp-count">${esc(count)}${data.guests ? esc(` · ${plural(data.guests, "guest game")} left out`) : ""}</p>`
            + all.filter(i => i.body.kind === "done").map(rowHtml).join("");
    }

    function gone(err) {
        if (!err || err.status !== 401) return false;
        if (typeof window.AdminLockOut === "function") window.AdminLockOut();
        return true;
    }

    async function load() {
        const t = token(), mine = ++seq;
        if (!t) return;
        const btn = $("dp-refresh");
        btn.disabled = true;
        btn.textContent = "Reading…";
        try {
            const got = await Api._write(`${URL_}${day ? `?day=${day}` : ""}`, "GET", t);
            if (mine !== seq) return;
            data = got;
            failed = "";
        } catch (err) {
            if (mine !== seq) return;
            // A day that has dropped off the end of the week: back to today.
            if (err && err.status === 400 && day) { day = ""; return load(); }
            if (gone(err)) return;
            // Another day's list never stays up under this day's name.
            if (data && day && data.day !== day) data = null;
            failed = (err && err.message) || "Couldn't read the Discord posts. Press Refresh to try again.";
        } finally {
            if (mine === seq) { btn.disabled = false; btn.textContent = "Refresh"; }
        }
        paint();
    }

    async function send(id) {
        const it = data && !posting && items().find(i => i.id === id);
        if (!it) return;
        const t = token();
        if (it.post) {
            const [, said] = status(it);
            if (!(await ask(`Post ${esc(it.what)} again?<br><br><strong>${esc(said)}.</strong> This puts it in the channel a second time if it is already there.`))) return;
            if (posting || t !== token()) return;
        }
        posting = id;
        paint();
        let wrong = "";
        try {
            // `id` is what the Activity log shows it as: "final 2026-12-25".
            await Api._write(URL_, "POST", t, { ...it.body, again: Boolean(it.post), id: `${it.id} ${it.body.day}` });
        } catch (err) {
            if (t === token() && !gone(err)) wrong = (err && err.message) || "That couldn't be posted. Try again.";
        }
        posting = "";
        if (t !== token()) return;
        await load();
        if (wrong) tell(wrong);
    }

    function show(name) {
        document.querySelectorAll("[data-daily-tab]").forEach(b => {
            const on = b.dataset.dailyTab === name;
            b.classList.toggle("active", on);
            b.setAttribute("aria-selected", String(on));
        });
        document.querySelectorAll("[data-daily-pane]").forEach(p => { p.hidden = p.dataset.dailyPane !== name; });
        try { localStorage.setItem(TAB_KEY, name); } catch (e) { /* this visit only */ }
        if (name === "posts" && !data) { paint(); load(); }
    }
    const onPosts = () => { const p = document.querySelector('[data-daily-pane="posts"]'); return p && !p.hidden; };

    document.addEventListener("DOMContentLoaded", () => {
        if (!$("dp-list")) return;
        let saved = "";
        try { saved = localStorage.getItem(TAB_KEY) || ""; } catch (e) { /* none */ }
        document.querySelectorAll("[data-daily-tab]").forEach(b => b.addEventListener("click", () => show(b.dataset.dailyTab)));
        $("dp-day").addEventListener("change", e => { day = e.target.value; load(); });
        $("dp-refresh").addEventListener("click", load);
        $("dp-list").addEventListener("click", e => { const b = e.target.closest("[data-dp]"); if (b && !b.disabled) send(b.dataset.dp); });
        if (saved === "posts") show("posts");
    });

    window.AdminDailyPosts = {
        // The Daily section opened (admin.js): read, if this is the tab it opens on.
        open() { if (onPosts()) load(); },
        reset() {
            seq++; data = null; day = ""; failed = ""; posting = "";
            if ($("dp-list")) { $("dp-list").innerHTML = ""; $("dp-day").innerHTML = ""; $("dp-note").hidden = true; $("dp-refresh").disabled = false; $("dp-refresh").textContent = "Refresh"; }
        }
    };
})();
